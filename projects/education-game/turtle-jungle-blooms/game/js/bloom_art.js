// JB.BloomArt — code-drawn jungle flowers that BLOOM (a plump cream-peach bud in a green leaf cup whose 6 petals spring open
// around a round cream centre disc that carries the picture), the giant jungle tree (warm bark trunk, one flat mossy branch per
// row, a swaying crest of big canopy leaves, hanging lianas), fiddlehead ferns that unfurl, butterflies, colour things
// (butterfly, bird, ball, kite, umbrella, boat), a leaf-and-flower cheer garland and the star for Bin's Jungle Blooms
// (character artist B). Contract: docs/DESIGN.md §1, §1.1, §1.2, §3. Classic script; safe to require() in node: document /
// canvases are only touched lazily inside draw calls (no canvas → everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (aliases drawFlower, drawBud, drawCard, drawClam, drawPod, drawStone) a jungle flower
//                                          in its w × h box, its BOTTOM at y = +h/2 (it stands on the branch). DESIGN §1.1:
//                                          closed = a teardrop bud ≈ 0.62·w wide in the bottom ≈ 70 % of the box, standing in a
//                                          3-sepal leaf cup. Opening: every petal turns in 3-D from its closed direction to its
//                                          open one (the back petal folds backward over the top, the low ones tip away from the
//                                          child and tuck behind the cup), petals grow 0.36…0.46·h around C = (0, 0.10·h); the
//                                          cream centre disc (r 0.30·w) grows from open 0.35 and the picture (box 0.52·w) fades
//                                          in from FACE_OPEN 0.68, full at FACE_FULL 0.75. open overshoot ≤ 1.12 spreads a little
//                                          further. The outside is identical on every bud (no memory cue).
//   drawFace(ctx, w, h, face, opt)          the face alone on a cream petal tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          (aliases drawJungleTree, drawReef, drawShop, drawStation, drawSite) NOT centred: the
//                                          GIANT JUNGLE TREE in rect = layout.grid.building {x, y, w, h, roofH, pad, rows:[{y
//                                          (= flower bottoms = branch top), x0, x1, pods?:[x…]}], cw?, pods?}: a crest of big
//                                          canopy leaves in the roofH band above rect.y (swaying with opt.t), one mossy branch
//                                          per row with its flat TOP at row.y, the bark trunk behind, root flares at the foot
//   drawFiddlehead(ctx, size, colour, b, t) (aliases drawAnemone, drawLollipop) a fern unfurling from the branch: base (0,0) =
//                                          the branch top, grows UP; b 0..1.2; tip knob + leaflet tips in the pair colour
//   drawFern(ctx, x, y, size, b, mood, colour, t)  (alias drawSprout) = drawFiddlehead at (x, y)
//   drawPad(ctx, x, y, w, opt)              a soft contact shadow on the branch top y under a flower of width w (opt.light)
//   drawThing(ctx, obj, colorKey, size)     butterfly | bird | ball | kite | umbrella | boat (+ the old fish, shell, starfish,
//                                          bucket, balloon, flower, cup, boot as fallbacks), fits a size × size box
//   drawButterfly(ctx, colorKey, size, ph)  (aliases drawPearl, drawBubble, drawSweet, drawSparkle, drawDragonfly) a butterfly,
//                                          wings lightly tinted with the colour and outlined, flapping with ph (radians)
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; a liana garland of leaves and small pastel flowers, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h)                          the flower's parts in local coords: {C, discR, budW, closedTop, openTop, face, cup…}
//   lidTop(w, h, open)                      (alias flowerTop) the screen y of the flower's highest petal tip (tests / layout)
//   vineY(row, x, t, i, sway)               (aliases ledgeY, shelfY, branchY) the flower bottoms of the row = branch top = row.y
//   railY(row, cw)                          the branch top = row.y
//
// drawLeaf opt: { light 0..1 (sun-gold match halo + warm petals + sparkles), glow 0..1 (soft white-mint hint halo), droop 0..1
//   (mismatch: petals sag ≤ 0.25 rad, the disc dips), grow 0..1.1 (sprout scale about the bottom centre; default 1 — leave it
//   unset when the renderer scales itself), bloom 0..1.2 (the fern, unless noFern), squash 0..1 (landing squash, anchored at
//   the bottom), bounce px (the picture only), wiggle rad (the whole flower shivers about its bottom centre), sprite(name, x, y,
//   size), night 0..1 (cool misty tint, the disc stays bright), mood/season 0..3, fern (fern tip colour), noFern, t (s,
//   sparkles), seed, alpha, lift 0..1 (the contact shadow shrinks), shadow:false }. axis / fdir are accepted and ignored.
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring round the picture on the disc) }
// drawTree tree: the world's w.building. bark / barkDark, rock / rockDark, frame / frameDark only TINT the calm bark (12 %);
//   moss / ledge / rail tint the branch moss; flag / flower → one soft blossom accent in the crest; kind 'kapok' (broad leaves) |
//   'fig' (heart leaves + monstera) | 'palm' (palm fronds + banana) picks the crest mix (block / stack / spire, quarry / mesa /
//   cliff map to these). opt: { season (= mood 0..3 spring, summer, autumn, winter), light 0..1 (cheer glow), night 0..1 (cool
//   mist veil), t (crest sway) }.
// Bitmaps cached per (key, size bucket of 2 px, device scale): face contents, centre discs, closed buds and trees (≤ 4). Open
// petals, crest, ferns, halos and sparkles are drawn live.
(function (JB) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var FOREST = '#2E3A2C';  // outlines (deep forest-ink, never pure black)
  var SEAINK = FOREST, COCOA = FOREST, NAVY = FOREST, INKC = FOREST;   // old names
  // the flower (DESIGN §1.1): warm cream-peach petals with blush tips and soft veins, a lighter inner side, a cream disc
  var PET = { out: '#F7E3CF', tip: '#EBC0B3', vein: '#D9A894', inner: '#FFF1E2', shade: '#E2C2AC', deep: '#B98E7C', line: FOREST };
  var DISC = { fill: '#FFF6E4', fill2: '#F8EAD2', centre: '#FFFDF6', stamen: '#E9C46A', stamenDark: '#B98F2E', rim: '#EBD6B0',
    line: '#8E7B5A', lit: '#FFF3D2', hi: '#FFFFFF' };
  var CUP = { base: '#7FAF6A', shade: '#5E8E50', light: '#A6CA8F', stem: '#739F5E', stemDark: '#4F7A42', vein: '#B9D6A4' };
  // old names (tests / shared code): the "card" outside = the petals, its inside / panel = the centre disc
  var FLOWER = { base: PET.out, rib: PET.tip, shade: PET.shade, light: PET.inner, line: FOREST, deep: PET.deep, tip: PET.tip,
    vein: PET.vein, inner: PET.inner, disc: DISC.fill, stamen: DISC.stamen, cup: CUP.base, cupShade: CUP.shade,
    icing: PET.out, paper: DISC.fill, rose: PET.tip, mint: '#DDF8F4', trim: CUP.base };
  var CLAM = FLOWER, CARD = FLOWER, HULL = FLOWER, STONE = FLOWER;
  var PORT = { fill: DISC.fill, fill2: DISC.fill2, rim: DISC.rim, line: DISC.line, deep: PET.deep, hi: '#FFFFFF', lit: DISC.lit };
  var GEODE = PORT, UNDER = PORT;
  var GOLDGLOW = '#FFE08A', AMBER = GOLDGLOW, HINT = '#E4FAF2', HINTRIM = '#A8E6D2';
  // the fern (never answer green; the tips take the pair colour)
  var FERN = { base: '#7FA06E', dark: '#5F7F5A', light: '#A9C29A' };
  var STICK = FERN;
  var SPROUT_STAR = { base: '#FFE08A', dark: '#C98F1C', light: '#FFF3C4' };
  var STEM = { base: '#739F5E', dark: '#4F7A42' };   // flower-thing stems
  var GOLD = AMBER;
  var INK = { ink: FOREST, soft: '#E8DCC8' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['butterfly', 'bird', 'ball', 'kite', 'umbrella', 'boat'];
  var OLD_THINGS = ['fish', 'shell', 'starfish', 'bucket', 'balloon', 'flower', 'cup', 'boot'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // count dots by n (never yellow/green on the cream)
  // the jungle tree (calm, DESIGN §3) — keyed bark tints [base, dark]; the tree never goes louder than these
  var BARKS = { bark: ['#8A6A4E', '#6E523C'], kapok: ['#927259', '#715641'], fig: ['#86705A', '#6A5644'], teak: ['#8E6B50', '#6F513C'] };
  var ROCKS = BARKS, GINGERS = BARKS, STEELS = BARKS;   // old names
  var BARK0 = BARKS.bark[0], BARK_LIGHT = '#A88464', BARK_GROOVE = '#5E4634';
  var LEDGE = { base: '#8E6E52', top: '#9DB683', dark: '#6E523C', knob: '#A88464', moss: '#9DB683', mossDark: '#6F8F5E', mossTip: '#BCD0A6' };
  var WAFER = LEDGE, BRANCH = LEDGE;   // old name
  var SAND = { base: '#C9B08A', dark: '#A68E6A', light: '#DCC8A6' };   // earth at the foot (and the old bucket thing)
  var EARTH = SAND;
  // canopy crest leaves: muted jungle greens (sage, moss, fern, deep leaf), all calmer than the answer colours
  var CREST = ['#8FAE7E', '#A9C29A', '#7FA06E', '#9DB683', '#B3C79F', '#88A878'];
  var CREST_DARK = ['#5F7F5A', '#6F8F5E', '#55764F', '#6B8A5A', '#7E9A6A', '#5A7A50'];
  var BLOSSOM = ['#F2D0D6', '#F5E1C8', '#E3D8EC', '#F5D8C6', '#F0E4CF'];   // soft blossoms (crest accent, garland flowers)
  var KINDS = ['kapok', 'fig', 'palm'];
  var KIND_ALIAS = { block: 'kapok', stack: 'fig', spire: 'palm', mesa: 'kapok', quarry: 'fig', cliff: 'palm', lattice: 'kapok', modules: 'fig', mast: 'palm' };
  // season tints for the tree [tint, amount]: spring fresh, summer bright, autumn (rainy) darker cool grey-green, winter misty pale
  var MOODS = ['spring', 'summer', 'autumn', 'winter'];
  var MOOD_TINT = [['#E8F3DA', 0.1], ['#FFF4D6', 0.14], ['#6E7F7A', 0.2], ['#D5E2E2', 0.22]];
  var WALLS = [['#E6EEE2', '#CFE8E6'], ['#F4F0C8', '#CFE8E6'], ['#D9DEC8', '#A8BCC4'], ['#EEF2E8', '#D5E2E2']];   // sky / mist per season
  var FLAGS = BLOSSOM;
  var BUNTING = BLOSSOM;
  var CABLE = { base: '#9A8A5C', dark: '#5E5232' };   // the garland's liana
  var LIANA = CABLE;
  var WOOD = { base: CABLE.base, dark: CABLE.dark, rope: CABLE.base, ropeDark: CABLE.dark };   // old name
  var PADGLOW = '#BCD0A6';
  var LIGHTS = ['#FFF6D8', '#E4FAF2', '#FFF0C0'];   // dew glints (winter)
  var MOSS = LEDGE.moss, SNOW = ['#FFFFFF', '#D5E2EE'];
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
  // outline colour / width factor: yellow gets a darker, 1.5× outline so it reads on the cream underside (QA)
  var YELLOW_LINE = '#A87A00';
  function lineCol(c) { return c.base === PALETTE.yellow[0] ? YELLOW_LINE : c.dark; }
  function lineK(c) { return c.base === PALETTE.yellow[0] ? 1.5 : 1; }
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

  function thingBoot(ctx, c, s) {
    ctx.translate(-0.06 * s, 0.02 * s);
    function boot() {
      ctx.beginPath(); ctx.moveTo(-0.24 * s, -0.4 * s); ctx.lineTo(0.1 * s, -0.4 * s);
      ctx.lineTo(0.1 * s, 0.06 * s);
      ctx.bezierCurveTo(0.22 * s, 0.07 * s, 0.42 * s, 0.1 * s, 0.44 * s, 0.26 * s);
      ctx.quadraticCurveTo(0.45 * s, 0.38 * s, 0.34 * s, 0.38 * s);
      ctx.lineTo(-0.2 * s, 0.38 * s); ctx.quadraticCurveTo(-0.26 * s, 0.38 * s, -0.26 * s, 0.32 * s);
      ctx.closePath();
    }
    boot(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); boot(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.28); ctx.fillRect(0.0, -0.42 * s, 0.12 * s, 0.5 * s);
    ctx.beginPath(); ctx.moveTo(0.1 * s, 0.12 * s); ctx.quadraticCurveTo(0.36 * s, 0.14 * s, 0.46 * s, 0.3 * s); ctx.lineTo(0.46 * s, 0.4 * s); ctx.lineTo(0.1 * s, 0.4 * s); ctx.fill();
    ctx.fillStyle = c.dark; ctx.fillRect(-0.3 * s, 0.31 * s, 0.8 * s, 0.08 * s);
    ctx.restore();
    boot(); outline(ctx, c, s);
    rr(ctx, -0.28 * s, -0.47 * s, 0.42 * s, 0.11 * s, 0.04 * s); ctx.fillStyle = c.light; ctx.fill(); outline(ctx, c, s, 0.035);
    ctx.beginPath(); ctx.arc(0.13 * s, -0.415 * s, 0.05 * s, -Math.PI / 2 - 0.3, Math.PI / 2 + 0.3); ctx.lineWidth = Math.max(1.6, 0.035 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
    shine(ctx, -0.16 * s, -0.17 * s, 0.025 * s, 0.11 * s, 0, 0.7);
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
  // beach ball: the answer colour dominant, two narrow white bands and a white cap
  function thingBall(ctx, c, s) {
    var r = 0.42 * s;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    [-1, 1].forEach(function (sd) {   // two white lens-shaped gores
      ctx.beginPath(); ctx.moveTo(sd * 0.12 * r, -r * 1.05);
      ctx.quadraticCurveTo(sd * 0.75 * r, 0, sd * 0.12 * r, r * 1.05);
      ctx.quadraticCurveTo(sd * 0.48 * r, 0, sd * 0.12 * r, -r * 1.05); ctx.fill();
    });
    ctx.lineWidth = Math.max(1, 0.022 * s); ctx.strokeStyle = rgba(c.dark, 0.5);
    [-1, 1].forEach(function (sd) {
      ctx.beginPath(); ctx.moveTo(sd * 0.12 * r, -r * 1.05); ctx.quadraticCurveTo(sd * 0.75 * r, 0, sd * 0.12 * r, r * 1.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sd * 0.12 * r, -r * 1.05); ctx.quadraticCurveTo(sd * 0.48 * r, 0, sd * 0.12 * r, r * 1.05); ctx.stroke();
    });
    var g = ctx.createRadialGradient(-0.35 * r, -0.4 * r, 0.1 * r, 0, 0, 1.1 * r);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, rgba(c.dark, 0.35));
    ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
    ell(ctx, 0, -0.93 * r, 0.16 * r, 0.07 * r, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.02 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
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

  var THING_FN = { butterfly: thingButterfly, bird: thingBird, ball: thingBall, kite: thingKite, umbrella: thingUmbrella, boat: thingBoat,
    fish: thingFish, shell: thingShell, starfish: thingStarfish, bucket: thingBucket, balloon: thingBalloon, flower: thingFlower, cup: thingCup, boot: thingBoot,
    scallop: thingShell, sailboat: thingBoat, beachball: thingBall, star: thingStarfish, parrot: thingBird, brolly: thingUmbrella };
  function drawThing(ctx, obj, colorKey, size) {
    var fn = THING_FN[obj] || thingButterfly;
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
  // picture sizes inside the 0.52·w face box on the round centre disc (tools/bloom_sheet.js fit probe): everything stays
  // inside the ring of golden stamens (radius ≈ 0.27·w − dot)
  var THING_FIT = { butterfly: 0.84, bird: 0.95, ball: 1.04, kite: 0.86, umbrella: 0.84, boat: 0.9, fish: 0.92, shell: 0.96, starfish: 0.92, bucket: 0.86 };
  var SHAPE_FIT = { circle: 0.86, square: 0.76, triangle: 0.74, star: 0.84, heart: 0.82, rect: 0.8 };
  var STICKER_FIT = 0.87;
  function paintContent(ctx, bw, bh, face) {
    var k = face.scale == null ? 1 : num(face.scale, 1), kind = faceKind(face);
    if (parityOf(face)) k *= 0.85;   // room for the parity ring
    ctx.save();
    if (kind !== 'shape') ctx.scale(k, k);
    switch (kind) {
      case 'color': {
        var ob = face.obj || 'butterfly', sz = Math.min(bw, bh) * (THING_FIT[ob] || 0.9);   // per-thing fit on the disc (fit probe)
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
        px = fitFont(ctx, str, bw * (isText ? 0.98 : str.length === 2 ? 0.76 : 0.6), Math.round(px));
        centredText(ctx, str, 0.02 * bw, 0.03 * bh, INK.soft);
        centredText(ctx, str, 0, 0, INK.ink);
      }
    }
    ctx.restore();
    if (isSticker(kind)) {
      var A = stickerBox(bw, bh, k);
      // a soft sage ground shadow under the sticker's feet (the cream disc is its background)
      ell(ctx, 0, A.y + 0.4 * A.size, 0.3 * A.size, 0.05 * A.size, 0);
      ctx.fillStyle = rgba('#A9C29A', 0.45); ctx.fill();
    }
  }
  // sticker box (animals / foods): sz = full box, ground = y of the sticker feet (stickers ≈ 110/128 of the box)
  function stickerBox(bw, bh, k) {
    var sz = Math.min(bw, bh) * STICKER_FIT, ground = 0.43 * sz;
    if (ground > bh * 0.5) ground = bh * 0.5;
    return { sz: sz, ground: ground, y: ground - 0.43 * sz * k - 0.03 * sz, size: sz * k };   // a little up: room for the feet
  }
  function drawContent(ctx, face, box, opt) {
    var bounce = num(opt && opt.bounce, 0), wig = num(opt && opt.wiggle, 0);
    ctx.save();
    ctx.translate(box.cx, box.cy - bounce);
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

  // ================================================================ the flower: bloom geometry (DESIGN §1.1)
  // Every petal / sepal is a unit direction in 3-D (x right, y down, z toward the child). Closed it points up and leans in or
  // out a little (the bud); open it lies in the flower's plane at its angle α (the low petals tip away: their screen length
  // ×FY). In between the direction is the normalised lerp, so a petal that has to swing far (the back petal: up → down) folds
  // backward over the top and shrinks through edge-on instead of sweeping across the face — it reads as a real 3-D opening.
  var FACE_OPEN = 0.68, FACE_FULL = 0.75, DISC_OPEN = 0.35, FY = 0.68, NPET = 6;
  var C_Y = 0.10, DISC_R = 0.30, FACE_BOX = 0.52, DISC_BIG = 0.38, FACE_BIG = 0.70, PET_OPEN_L = 0.46, PET_OPEN_W = 0.34, BUD_BASE = 0.40, DROOP_MAX = 0.25;
  // [α°, closed screen angle (rad, + = right), closed z lean, closed length (·h), closed width (·w)]
  var PETALS = [[0, 0, 0.3, 0.5, 0.38], [60, 0.22, 0.14, 0.53, 0.36], [120, 0.44, -0.1, 0.45, 0.34],
    [180, 0, -0.35, 0.6, 0.56], [240, -0.44, -0.1, 0.45, 0.34], [300, -0.22, 0.14, 0.53, 0.36]];
  var ORDER = [3, 2, 4, 1, 5, 0];   // back to front
  // the 3 sepals of the leaf cup: [closed angle, closed z, open α (rad), length (·h), width (·w)]
  var SEPALS = [[-0.7, 0.1, -2.05, 0.26, 0.22], [0.7, 0.1, 2.05, 0.26, 0.22], [0, 0.12, Math.PI, 0.24, 0.24]];
  function v3(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z) || 1; return [x / l, y / l, z / l]; }
  function openDir(a) { var s = Math.sin(a), c = Math.cos(a), y = -c * (c < 0 ? FY : 1); return [s, y, -Math.sqrt(Math.max(0, 1 - s * s - y * y))]; }
  function closedDir(c, z) { return v3(Math.sin(c), -Math.cos(c), z); }
  function lerpDir(d0, d1, e) { return v3(d0[0] + (d1[0] - d0[0]) * e, d0[1] + (d1[1] - d0[1]) * e, d0[2] + (d1[2] - d0[2]) * e); }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function geometry(w, h) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var C = { x: 0, y: C_Y * h }, fb = FACE_BOX * w, discR = DISC_R * w;
    var fern = { x: 0.42 * w, y: h / 2, size: 0.6 * h };   // DESIGN §1: the fern at (px + 0.42·w, py) on the branch
    var openTop = C.y - PET_OPEN_L * h, closedTop = BUD_BASE * h - 0.6 * h;
    return {
      w: w, h: h, C: C, centre: C, discR: discR, petalLen: PET_OPEN_L * h, budW: 0.62 * w, shellW: 0.62 * w, openW: 0.98 * w,
      closedTop: closedTop, openTop: openTop, budBase: BUD_BASE * h, faceOpen: FACE_OPEN, faceFull: FACE_FULL, discOpen: DISC_OPEN,
      cup: { y: BUD_BASE * h + 0.04 * h, top: BUD_BASE * h - 0.17 * h, h: 0.25 * h },
      hy: BUD_BASE * h, hinge: { x: 0, y: BUD_BASE * h }, E: 0, lidMax: 0, R: PET_OPEN_L * h, T0: 0, ux: 1,
      stem: 0, r: discR, rim: 0.04 * w, top: -h / 2, notch: -h / 2, tip: { x: 0, y: h / 2 },
      body: { cx: 0, cy: 0, rx: w / 2, ry: h / 2, w: w, h: h },
      // face: x / y = the picture centre on the open disc; cx / cy / w / h = the picture box
      face: { x: 0, y: C.y, v: 0, cx: 0, cy: C.y, w: fb, h: fb, safe: 0.22 * w },
      disc: { x: 0, y: C.y, r: discR }, panel: { x: -discR, y: C.y - discR, w: 2 * discR, h: 2 * discR, r: discR },
      pearl: { x: 0, y: C.y, r: discR }, thick: 0.03 * w,
      bottom: [0, h / 2], fern: fern, sprout: fern, anemone: fern, lollipop: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      shelf: { y: h / 2 }, ledge: { y: h / 2 }, branch: { y: h / 2 }, pad: { x: 0, y: h / 2, rx: 0.4 * w },
      pivot: { x: 0, y: h / 2 }
    };
  }
  // one petal's screen pose at open e (base point, angle from up, apparent length, width, z, e)
  function petalPose(w, h, i, e, droop) {
    var P = PETALS[i], ee = clamp(e, 0, 1.15);
    var d = lerpDir(closedDir(P[1], P[2]), openDir(P[0] * Math.PI / 180), ee), pl = Math.sqrt(d[0] * d[0] + d[1] * d[1]);
    var th = Math.atan2(d[0], -d[1]);
    var L = lerp(P[3], PET_OPEN_L, Math.min(1, ee)) * h * (1 + 0.25 * Math.max(0, ee - 1)), W = lerp(P[4], PET_OPEN_W, Math.min(1, ee)) * w;
    if (droop > 0) {   // mismatch: the petals sag toward the ground
      var s = Math.sin(th);
      th += droop * DROOP_MAX * (s >= 0 ? 1 : -1) * Math.min(1, Math.abs(s) / 0.3);
      L *= 1 - 0.22 * droop * Math.max(0, Math.cos(th));
    }
    var bx = Math.sin(P[1]) * 0.05 * w * (1 - Math.min(1, ee)), by = lerp(BUD_BASE, C_Y, ee) * h + 0.05 * h * droop;
    return { x: bx, y: by, th: th, L: L * pl, W: W, z: d[2], e: ee };
  }
  function sepalPose(w, h, i, e, droop) {
    var S = SEPALS[i], ee = clamp(e, 0, 1.15);
    var d = lerpDir(closedDir(S[0], S[1]), openDir(S[2]), Math.min(1, ee) * 0.85), pl = Math.sqrt(d[0] * d[0] + d[1] * d[1]);
    var by = lerp(BUD_BASE + 0.04, C_Y + 0.1, ee) * h + 0.05 * h * droop;
    return { x: 0, y: by, th: Math.atan2(d[0], -d[1]), L: S[3] * h * pl, W: S[4] * w, z: d[2], e: ee };
  }
  function lidTop(w, h, open) {   // the screen y of the flower's highest petal tip (box-centred coords)
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var o = num(open, 0); if (!isFinite(o) || o < 0) o = 0;
    var top = Infinity;
    for (var i = 0; i < NPET; i++) { var P = petalPose(w, h, i, o, 0); top = Math.min(top, P.y - Math.cos(P.th) * P.L); }
    return top;
  }
  // a petal in its own frame: base at the origin, pointing up (−y), length L, width W; round 0 = a pointed bud petal, 1 = open
  function petalPath(ctx, L, W, round) {
    var hw = W / 2, wy = -(0.42 + 0.12 * round) * L, tw = hw * (0.3 + 0.32 * round), notch = 0.035 * L * round;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(hw * 0.55, -0.02 * L, hw, wy + 0.2 * L, hw, wy);
    ctx.bezierCurveTo(hw, wy - 0.28 * L, tw + 0.1 * hw, -0.97 * L, 0.12 * hw * round, -L);
    ctx.quadraticCurveTo(0, -L + notch * 2, -0.12 * hw * round, -L);
    ctx.bezierCurveTo(-tw - 0.1 * hw, -0.97 * L, -hw, wy - 0.28 * L, -hw, wy);
    ctx.bezierCurveTo(-hw, wy + 0.2 * L, -hw * 0.55, -0.02 * L, 0, 0);
    ctx.closePath();
  }
  function tintCool(c, night) { return night > 0.01 ? mix(c, '#C9DDE6', 0.28 * night) : c; }
  function drawPetal(ctx, P, S) {
    if (P.L < 0.6) return;
    var round = smooth((P.e - 0.15) / 0.6), L = P.L, W = P.W;
    var base = mix(PET.out, PET.inner, round), tip = mix(PET.tip, mix(PET.inner, PET.tip, 0.62), round);
    if (S.light > 0.01) { base = mix(base, '#FFF0C4', 0.35 * S.light); tip = mix(tip, GOLDGLOW, 0.4 * S.light); }
    base = tintCool(base, S.night); tip = tintCool(tip, S.night);
    var back = clamp(-P.z, 0, 1) * round;   // a petal tipped away from the child sits in a little shade
    ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.th);
    petalPath(ctx, L, W, round);
    var g = ctx.createLinearGradient(0, 0, 0, -L);
    g.addColorStop(0, mix(base, PET.shade, 0.55)); g.addColorStop(0.32, base); g.addColorStop(0.72, mix(base, tip, 0.45)); g.addColorStop(1, tip);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); petalPath(ctx, L, W, round); ctx.clip();
    // bud: overlapping petals — a soft shade along one edge so the layers read
    var sg = ctx.createLinearGradient(-W / 2, 0, W * 0.1, 0);
    sg.addColorStop(0, rgba(PET.deep, 0.32 * (1 - round) + 0.1)); sg.addColorStop(1, rgba(PET.deep, 0));
    ctx.fillStyle = sg; ctx.fillRect(-W / 2, -L, W * 0.6, L);
    if (back > 0.02) { ctx.fillStyle = rgba(PET.deep, 0.22 * back); ctx.fillRect(-W / 2, -L, W, L); }
    // soft veins
    ctx.lineWidth = Math.max(0.7, 0.3 * S.lw); ctx.strokeStyle = rgba(PET.vein, 0.75);
    ctx.beginPath(); ctx.moveTo(0, -0.08 * L); ctx.quadraticCurveTo(0.02 * W, -0.45 * L, 0, -0.8 * L); ctx.stroke();
    [-1, 1].forEach(function (sd) { ctx.beginPath(); ctx.moveTo(0, -0.12 * L); ctx.quadraticCurveTo(sd * 0.2 * W, -0.36 * L, sd * 0.24 * W, -0.66 * L); ctx.stroke(); });
    // a satin highlight
    ell(ctx, -0.16 * W, -0.52 * L, 0.07 * W, 0.17 * L, 0.12); ctx.fillStyle = 'rgba(255,255,255,' + (0.28 + 0.2 * round).toFixed(3) + ')'; ctx.fill();
    ctx.restore();
    petalPath(ctx, L, W, round); ctx.lineWidth = S.lw; ctx.strokeStyle = PET.line; ctx.stroke();
    ctx.restore();
  }
  function drawSepal(ctx, P, S) {
    if (P.L < 0.6) return;
    ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.th);
    petalPath(ctx, P.L, P.W, 0);
    var b = tintCool(CUP.base, S.night), d = tintCool(CUP.shade, S.night);
    var g = ctx.createLinearGradient(0, 0, 0, -P.L); g.addColorStop(0, d); g.addColorStop(0.55, b); g.addColorStop(1, mix(b, CUP.light, 0.5));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(0.7, 0.35 * S.lw); ctx.strokeStyle = rgba(CUP.vein, 0.8);
    ctx.beginPath(); ctx.moveTo(0, -0.1 * P.L); ctx.lineTo(0, -0.72 * P.L); ctx.stroke();
    petalPath(ctx, P.L, P.W, 0); ctx.lineWidth = S.lw; ctx.strokeStyle = PET.line; ctx.stroke();
    ctx.restore();
  }
  function paintDisc(ctx, R, lw, plain) {   // the cream centre disc + its ring of golden stamens (plain: a thin gold rim instead), centred
    ell(ctx, 0.02 * R, 0.07 * R, 1.02 * R, 1.0 * R, 0); ctx.fillStyle = rgba(PET.deep, 0.28); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(-0.25 * R, -0.3 * R, 0.05 * R, 0, 0, R);
    g.addColorStop(0, DISC.centre); g.addColorStop(0.62, DISC.fill); g.addColorStop(0.9, DISC.fill2); g.addColorStop(1, DISC.rim);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.85 * lw); ctx.strokeStyle = PET.line; ctx.stroke();
    if (plain) {
      ctx.beginPath(); ctx.arc(0, 0, 0.93 * R, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.035 * R); ctx.strokeStyle = rgba(DISC.stamen, 0.8); ctx.stroke();
      ell(ctx, -0.5 * R, -0.58 * R, 0.16 * R, 0.06 * R, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      return;
    }
    var n = 22, rr0 = 0.9 * R, dr = Math.max(1, 0.06 * R);
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + 0.07, x = Math.cos(a) * rr0, y = Math.sin(a) * rr0;
      ctx.beginPath(); ctx.arc(x, y, dr, 0, Math.PI * 2); ctx.fillStyle = DISC.stamen; ctx.fill();
      ctx.lineWidth = Math.max(0.5, 0.25 * dr); ctx.strokeStyle = DISC.stamenDark; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 0.3 * dr, y - 0.3 * dr, 0.35 * dr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, 0.8 * R, 0, Math.PI * 2); ctx.lineWidth = Math.max(0.6, 0.012 * R * 4); ctx.strokeStyle = rgba(DISC.rim, 0.9); ctx.stroke();
    ell(ctx, -0.42 * R, -0.5 * R, 0.2 * R, 0.08 * R, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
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
  // the stem, the two base leaves, the cup and the petals (no face, no halo) — the closed bud of this is cached
  function paintBody(ctx, w, h, e, S) {
    var lw = S.lw, i;
    var sep = SEPALS.map(function (_, k) { return sepalPose(w, h, k, e, S.droop); });
    var recY = sep[0].y;
    // stem from the branch to the receptacle
    ctx.beginPath(); ctx.moveTo(0, h / 2 + 0.01 * h); ctx.quadraticCurveTo(0.03 * w, (h / 2 + recY) / 2, 0, recY);
    ctx.lineWidth = 0.075 * w + 2 * lw; ctx.strokeStyle = PET.line; ctx.stroke();
    ctx.lineWidth = 0.075 * w; ctx.strokeStyle = tintCool(CUP.stem, S.night); ctx.stroke();
    // two little leaves at the foot, lying on the branch
    [-1, 1].forEach(function (sd) {
      ctx.save(); ctx.translate(sd * 0.03 * w, h / 2 - 0.015 * h); ctx.rotate(sd > 0 ? -0.32 : Math.PI + 0.32);
      leaflet(ctx, 0.25 * w, 0.42); ctx.fillStyle = tintCool(sd > 0 ? CUP.base : mix(CUP.base, CUP.shade, 0.35), S.night); ctx.fill();
      ctx.lineWidth = lw * 0.85; ctx.strokeStyle = PET.line; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.03 * w, 0); ctx.lineTo(0.2 * w, 0); ctx.lineWidth = Math.max(0.6, 0.3 * lw); ctx.strokeStyle = rgba(CUP.vein, 0.9); ctx.stroke();
      ctx.restore();
    });
    // the leaf cup behind (open: it peeks out between the low petals)
    for (i = 0; i < sep.length; i++) drawSepal(ctx, sep[i], S);
    for (i = 0; i < ORDER.length; i++) drawPetal(ctx, petalPose(w, h, ORDER[i], e, S.droop), S);
    // closed: the cup wraps the bud in front, then slips behind as the petals spread
    if (e < 0.3) for (i = 0; i < sep.length; i++) drawSepal(ctx, sep[i], S);
  }

  // ================================================================ public: the flower
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var e = clamp(num(open, 0), 0, 1.15);
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1), lift = clamp(num(opt.lift, 0), 0, 1);
    var droop = clamp(num(opt.droop, 0), 0, 1), grow = opt.grow == null ? 1 : clamp(num(opt.grow, 1), 0, 1.2);
    var wig = clamp(num(opt.wiggle, 0), -0.5, 0.5), t = num(opt.t, 0), mood = num(opt.mood != null ? opt.mood : opt.season, 0) | 0;
    var lw = Math.max(1.5, 0.026 * w), S = { lw: lw, light: light, night: night, droop: droop };
    if (grow < 0.01) return;
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (grow !== 1) { ctx.translate(0, h / 2); ctx.scale(grow, grow); ctx.translate(0, -h / 2); }
    if (wig) { ctx.translate(0, h / 2); ctx.rotate(wig); ctx.translate(0, -h / 2); }
    if (squash > 0.001) { var ky = 1 - 0.5 * squash, kq = 1 + 0.42 * squash; ctx.translate(0, h / 2); ctx.scale(kq, ky); ctx.translate(0, -h / 2); }
    // ---- contact shadow on the branch (shrinks while the flower is in the air)
    if (opt.shadow !== false) {
      ell(ctx, 0.02 * w, h / 2 - 0.005 * h, 0.3 * w * (1 - 0.35 * lift), 0.04 * h * (1 - 0.3 * lift), 0);
      ctx.fillStyle = 'rgba(46,58,44,' + (0.22 * (1 - 0.55 * lift)).toFixed(3) + ')'; ctx.fill();
    }
    // ---- halos behind the flower
    var k = smooth(e / 0.8), cy = lerp(0.1 * h, C_Y * h, k), rx = lerp(0.48 * w, 0.66 * w, k), ry = lerp(0.45 * h, 0.6 * h, k);
    if (glow > 0.01) halo(ctx, 0, cy, rx, ry, HINT, glow);
    if (light > 0.01) halo(ctx, 0, cy, rx * 1.04, ry * 1.04, GOLDGLOW, 0.95 * light);
    if (glow > 0.01 && light < glow) {   // a soft mint rim round the hint bud
      ell(ctx, 0, cy + 0.02 * h, rx * 0.72, ry * 0.7, 0); ctx.lineWidth = 0.04 * w; ctx.strokeStyle = rgba(HINTRIM, 0.55 * glow); ctx.stroke();
    }
    // ---- the body (the plain closed bud is a cached bitmap: the most common state on the tree)
    if (e < 0.001 && light < 0.01 && night < 0.01 && droop < 0.01) {
      cached(ctx, 'bud', w, h, function (c, W, H) { paintBody(c, W, H, 0, { lw: Math.max(1.5, 0.026 * W), light: 0, night: 0, droop: 0 }); }, Math.ceil(0.12 * w));
    } else paintBody(ctx, w, h, e, S);
    // ---- the centre disc and the picture
    var dk = smooth((e - DISC_OPEN) / (0.8 - DISC_OPEN)) * (1 + 0.35 * Math.max(0, e - 1));
    if (dk > 0.01) {
      var dy = C_Y * h + 0.05 * h * droop + 0.03 * h * (1 - smooth((e - DISC_OPEN) / 0.45)), R = DISC_R * w;
      var fa = clamp((e - FACE_OPEN) / (FACE_FULL - FACE_OPEN), 0, 1), big = face && fa > 0 && isBigFace(face) ? smooth(fa) : 0;
      var Rc = R + (DISC_BIG - DISC_R) * w * big;   // equations / long numbers / many dots: the disc swells, the stamen ring goes
      ctx.save(); ctx.translate(0, dy); ctx.scale(dk, dk);
      if (big < 1) {
        ctx.save(); if (big > 0) { ctx.globalAlpha *= 1 - big; ctx.scale(Rc / R, Rc / R); }
        cached(ctx, 'disc', 2 * R, 2 * R, function (c, W) { paintDisc(c, W / 2, Math.max(1.5, 0.026 * W / (2 * DISC_R))); }, Math.ceil(0.12 * R));
        ctx.restore();
      }
      if (big > 0) {
        var RB = DISC_BIG * w;
        ctx.save(); ctx.globalAlpha *= big; ctx.scale(Rc / RB, Rc / RB);
        cached(ctx, 'discBig', 2 * RB, 2 * RB, function (c, W) { paintDisc(c, W / 2, Math.max(1.5, 0.026 * W / (2 * DISC_BIG)), true); }, Math.ceil(0.12 * RB));
        ctx.restore();
      }
      if (light > 0.01) { ctx.beginPath(); ctx.arc(0, 0, 0.86 * Rc, 0, Math.PI * 2); ctx.fillStyle = rgba(DISC.lit, 0.45 * light); ctx.fill(); }
      if (night > 0.01) { ctx.beginPath(); ctx.arc(0, 0, Rc, 0, Math.PI * 2); ctx.fillStyle = rgba('#C9DDE6', 0.08 * night); ctx.fill(); }
      if (face && fa > 0) {
        ctx.save(); ctx.globalAlpha *= fa;
        var par = parityOf(face);
        if (par) {
          var pc = par === 'odd' ? COLORS.blue : COLORS.orange;
          ctx.beginPath(); ctx.arc(0, 0, 0.8 * Rc, 0, Math.PI * 2); ctx.lineWidth = Math.max(3, 0.035 * w); ctx.strokeStyle = pc.base; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, 0.8 * Rc - 0.022 * w, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.008 * w); ctx.strokeStyle = pc.dark; ctx.stroke();
        }
        var fb = (big > 0 ? FACE_BIG : FACE_BOX) * w;
        drawContent(ctx, face, { cx: 0, cy: 0, w: fb, h: fb }, opt);
        ctx.restore();
      }
      ctx.restore();
    } else if (e > 0.04) {
      // a peek: a warm gleam of light between the parting petals
      var tw = 0.75 + 0.25 * Math.sin(t * 7), gk = Math.sin(clamp(e / 0.4, 0, 1) * Math.PI * 0.5), gy2 = lerp(0.05 * h, C_Y * h, e);
      halo(ctx, 0, gy2, 0.2 * w * gk, 0.2 * w * gk, '#FFF3C4', 0.9 * gk);
      sparkle4(ctx, 0.06 * w, gy2 - 0.04 * h, 0.07 * w * gk * tw, 0.2); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
    }
    // ---- match light: twinkles round the lit flower
    if (light > 0.01) {
      var sp = [[-0.5, -0.05], [0.48, -0.25], [-0.32, -0.42], [0.42, 0.3], [0.05, -0.5]];
      for (var q = 0; q < sp.length; q++) {
        var tw2 = 0.5 + 0.5 * Math.sin(t * 5 + q * 2.1 + num(opt.seed, 0));
        sparkle4(ctx, sp[q][0] * w, sp[q][1] * h + 0.05 * h, (0.04 + 0.035 * tw2) * w * light, 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * light).toFixed(3) + ')'; ctx.fill();
      }
    }
    ctx.restore();
    // ---- the fern on the branch at the lower right (not squashed, not shivering)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, 0.42 * w, h / 2, 0.6 * h, bloom, mood, opt.fern || (face && face.color), t);
      ctx.restore();
    }
  }

  // the face alone on a cream petal tile (Talk-time pictures, title)
  function paintTile(ctx, w, h, parity) {
    var r = 0.2 * w, lw = Math.max(1.6, 0.026 * w);
    rr(ctx, -w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, r);
    var g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, PET.inner); g.addColorStop(0.55, PET.out); g.addColorStop(1, PET.tip);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = PET.line; ctx.stroke();
    // four little leaves tucked at the corners
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p, i) {
      ctx.save(); ctx.translate(p[0] * 0.36 * w, p[1] * 0.36 * h); ctx.rotate(Math.atan2(p[1], p[0]));
      leaflet(ctx, 0.12 * w, 0.45); ctx.fillStyle = i % 2 ? CUP.base : CUP.light; ctx.fill(); ctx.lineWidth = Math.max(1, 0.012 * w); ctx.strokeStyle = CUP.shade; ctx.stroke();
      ctx.restore();
    });
    var ins = 0.08 * w, pw = w - 2 * ins, ph = h - 2 * ins;
    rr(ctx, -pw / 2, -ph / 2, pw, ph, r * 0.75);
    var pg = ctx.createRadialGradient(-0.15 * pw, -0.2 * ph, 0.05 * pw, 0, 0, 0.75 * pw); pg.addColorStop(0, DISC.centre); pg.addColorStop(0.7, DISC.fill); pg.addColorStop(1, DISC.fill2);
    ctx.fillStyle = pg; ctx.fill(); ctx.lineWidth = Math.max(1, 0.014 * w); ctx.strokeStyle = DISC.rim; ctx.stroke();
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

  // ================================================================ the fiddlehead fern (bloom)
  // Each frond is a chain of N segments whose bend grows toward the tip (κ ∝ s³): tightly curled (≈ 1.4 turns) at b = 0 and
  // unrolling to a gentle hook at b = 1, the tip knob in the pair colour; the leaflets (pinnae) open from the base upward, the
  // ones near the tip tinted with the pair colour. Three fronds sprout one after another; b > 1 adds a springy overshoot.
  var FRONDS = [   // [lean (rad), length (·size), curl side (+1 = clockwise), start delay]
    [-0.08, 0.92, 1, 0], [-0.6, 0.6, -1, 0.12], [0.62, 0.5, 1, 0.26]];
  function frondPts(L, lean, side, u, sway) {
    var N = 26, pts = [[0, 0]], th = lean + sway, x = 0, y = 0, curl = 0.12 + 0.88 * (1 - u);
    for (var i = 0; i < N; i++) {
      var s = (i + 0.5) / N;
      th += side * (0.22 / N + curl * 34 * s * s * s / N);
      var seg = L / N * (1 - 0.6 * s * curl);
      x += Math.sin(th) * seg; y -= Math.cos(th) * seg;
      pts.push([x, y, th]);
    }
    pts[0][2] = lean + sway;
    return pts;
  }
  function drawFiddlehead(ctx, size, colour, b, t) {
    b = clamp(num(b, 0), 0, 1.3); if (!(b >= 0.01)) return;
    size = Math.max(4, num(size, 60));
    t = num(t, (typeof Date !== 'undefined' ? Date.now() / 1000 : 0));
    var c = (COLORS[colour] || isHex(colour)) ? col(colour) : COLORS.pink;
    var e = 1 - Math.pow(1 - Math.min(1, b), 2), over = Math.max(0, b - 1), pop = over > 0 ? Math.sin(over / 0.2 * Math.PI) * 0.08 : 0;
    var lw = Math.max(1, 0.024 * size);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ell(ctx, 0.02 * size, 0.01 * size, 0.2 * size * (0.4 + 0.6 * e), 0.03 * size, 0); ctx.fillStyle = 'rgba(46,58,44,0.2)'; ctx.fill();
    for (var f = 0; f < FRONDS.length; f++) {
      var F = FRONDS[f], u = clamp((e - F[3]) / (1 - F[3]), 0, 1);
      if (u <= 0.001) continue;
      var L = size * F[1] * (0.28 + 0.72 * u) * (1 + pop), sway = Math.sin(t * 1.6 + f * 1.9) * 0.04 * u;
      var P = frondPts(L, F[0], F[2], u, sway), N = P.length - 1, sw = Math.max(1.4, 0.055 * size * (0.6 + 0.4 * u));
      // pinnae (behind the stem): pairs of small leaflets opening from the base up
      for (var i = 3; i < N - 2; i += 3) {
        var s = i / N, open = smooth((u * 1.35 - s) / 0.35);
        if (open < 0.02) continue;
        var p = P[i], Lp = size * 0.22 * Math.pow(1 - s, 0.6) * open * (0.6 + 0.4 * u);
        if (Lp < 1) continue;
        var tint = mix(mix(FERN.base, FERN.light, 0.45), c.base, clamp((s - 0.3) * 1.2, 0, 0.55));
        [-1, 1].forEach(function (sd) {
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2] - Math.PI / 2 + sd * (Math.PI / 2 - 0.55));
          leaflet(ctx, Lp, 0.5); ctx.fillStyle = sd > 0 ? tint : mix(tint, FERN.dark, 0.2); ctx.fill();
          ctx.lineWidth = Math.max(0.6, 0.5 * lw); ctx.strokeStyle = rgba(FOREST, 0.85); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0.1 * Lp, 0); ctx.lineTo(0.75 * Lp, 0); ctx.lineWidth = Math.max(0.5, 0.3 * lw); ctx.strokeStyle = rgba(FERN.dark, 0.6); ctx.stroke();
          ctx.restore();
        });
      }
      // the stem: an inked outline then the tapered green
      for (var pass = 0; pass < 2; pass++) {
        for (var j = 0; j < N; j++) {
          var k = 1 - 0.55 * j / N;
          ctx.beginPath(); ctx.moveTo(P[j][0], P[j][1]); ctx.lineTo(P[j + 1][0], P[j + 1][1]);
          ctx.lineWidth = pass ? sw * k : sw * k + 1.6 * lw; ctx.strokeStyle = pass ? (j > N * 0.7 ? mix(FERN.base, FERN.light, 0.4) : FERN.base) : FOREST; ctx.stroke();
        }
      }
      // a light line along the stem
      ctx.beginPath(); ctx.moveTo(P[1][0] - 0.25 * sw, P[1][1]);
      for (var m = 2; m < Math.round(N * 0.6); m++) ctx.lineTo(P[m][0] - 0.25 * sw * Math.cos(P[m][2]), P[m][1] - 0.25 * sw * Math.sin(P[m][2]));
      ctx.lineWidth = Math.max(0.6, 0.25 * sw); ctx.strokeStyle = rgba(FERN.light, 0.9); ctx.stroke();
      // the tip knob in the pair colour
      var tp = P[N], kr = Math.max(1.4, sw * 0.62);
      ctx.beginPath(); ctx.arc(tp[0], tp[1], kr, 0, Math.PI * 2); ctx.fillStyle = c.base; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.7 * lw) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
      ctx.beginPath(); ctx.arc(tp[0] - 0.3 * kr, tp[1] - 0.3 * kr, 0.32 * kr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    }
    if (b > 0.6) {   // a little sparkle while it pops
      var tws = 0.5 + 0.5 * Math.sin(t * 4.2 + size * 0.05);
      sparkle4(ctx, 0.26 * size, -0.78 * size * e, 0.07 * size * (0.4 + 0.6 * tws), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tws).toFixed(3) + ')'; ctx.fill();
    }
    ctx.restore();
  }
  // base (x, y) = the branch top beside the flower
  function drawFern(ctx, x, y, size, b, mood, colour, t) {
    b = clamp(num(b, 0), 0, 1.3); if (!(b >= 0.01)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); drawFiddlehead(ctx, size, colour, b, t); ctx.restore();
  }

  // ================================================================ the butterfly (drawButterfly)
  function drawFlutter(ctx, colorKey, size, phase) {
    var s = Math.max(4, num(size, 40)), f = num(phase, 0), c = col(colorKey);
    var flap = 0.5 + 0.5 * Math.cos(f), k = 0.18 + 0.82 * flap;
    var tc = { base: mix(c.base, '#FFFFFF', 0.48), shade: mix(c.base, '#FFFFFF', 0.2), light: mix(c.base, '#FFFFFF', 0.75), dark: c.dark };
    ctx.save();
    ctx.translate(0, -0.03 * s * flap);
    butterflyBody(ctx, tc, s, k);
    ctx.restore();
  }

  // ================================================================ public: the giant jungle tree
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function firstHex() { for (var i = 0; i < arguments.length; i++) if (isHex(arguments[i])) return arguments[i]; return null; }
  function siteCols(tree, mood) {
    tree = tree || {};
    var base, dark, src = firstHex(tree.bark, tree.frame, tree.rock), srcD = firstHex(tree.barkDark, tree.frameDark, tree.rockDark);
    var keyed = [tree.bark, tree.frame, tree.rock].filter(function (v) { return typeof v === 'string' && !isHex(v); })[0];
    if (src) {   // the world's colour only TINTS the bark (the tree stays calm whatever the world picks)
      base = mix(src, BARK0, 0.88); dark = srcD ? mix(srcD, BARKS.bark[1], 0.85) : mix(base, '#3E3226', 0.25);
    } else if (keyed != null) { var p = pick(keyed, BARKS, BARKS.bark); base = p[0]; dark = p[1] || mix(base, '#3E3226', 0.25); }
    else { var keys = Object.keys(BARKS), kk = keys[Math.abs(num(tree.seed, 0) | 0) % keys.length]; base = BARKS[kk][0]; dark = BARKS[kk][1]; }
    var se = clamp(num(mood, 0) | 0, 0, 3), mt = MOOD_TINT[se];
    var tint = function (cc, k) { return mix(cc, mt[0], mt[1] * (k == null ? 1 : k)); };
    base = tint(base); dark = tint(dark, 0.8);
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var mossSrc = firstHex(tree.moss, tree.ledge, tree.rail);
    var moss = tint(mossSrc ? mix(mossSrc, LEDGE.moss, 0.85) : LEDGE.moss, 0.8);
    var flag = isHex(tree.flag) ? mix(tree.flag, '#F3E6D8', 0.62) : isPastel(tree.flower) ? mix(tree.flower, '#F3E6D8', 0.3) : null;
    var crest = CREST.map(function (cc) { return tint(cc, 0.9); }), crestDark = CREST_DARK.map(function (cc) { return tint(cc, 0.7); });
    var blossom = BLOSSOM.map(function (cc) { return tint(cc, 0.6); });
    if (flag) blossom[0] = tint(flag, 0.6);
    var T = {
      frame: base, frameLight: mix(base, BARK_LIGHT, 0.7), frameDark: mix(base, dark, 0.6), dark: dark, groove: tint(mix(BARK_GROOVE, dark, 0.3), 0.8),
      rail: mix(mix(base, BARK_LIGHT, 0.75), '#C9A27E', 0.2), railTop: moss, railDark: mix(dark, base, 0.25), railGrid: mix(base, dark, 0.45),
      pylon: mix(base, dark, 0.28), pylonLight: mix(base, BARK_LIGHT, 0.5), pylonDark: mix(base, dark, 0.75),
      line: mix(FOREST, dark, se === 3 ? 0.2 : 0.12), paper: WALLS[se][0], accent: WALLS[se][1], flag: flag, pad: PADGLOW,
      crest: crest, crestDark: crestDark, blossom: blossom, knob: tint(LEDGE.knob, 0.8),
      moss: moss, mossDark: tint(LEDGE.mossDark, 0.8), mossTip: tint(LEDGE.mossTip, 0.8),
      liana: tint(LIANA.base, 0.8), lianaDark: tint(LIANA.dark, 0.6), leaf: tint(FERN.base, 0.8), leafDark: tint(FERN.dark, 0.7),
      sand: tint(EARTH.base, 0.8), sandDark: tint(EARTH.dark, 0.8), sandLight: tint(EARTH.light, 0.8),
      kind: kind, seed: num(tree.seed, 1) >>> 0, season: se, mood: se
    };
    // old names (tests / shared code)
    T.wall = T.frame; T.wallLight = T.frameLight; T.wallDark = T.frameDark; T.ledge = T.rail; T.ledgeTop = T.railTop; T.ledgeDark = T.railDark;
    T.pillar = T.pylon; T.pillarLight = T.pylonLight; T.bark = T.frame; T.barkDark = T.dark; T.branch = T.rail;
    return T;
  }
  function inferPods(R, row, idx, rect) {
    if (row.pods) return row.pods;
    if (rect && Array.isArray(rect.pods) && Array.isArray(rect.pods[idx])) return rect.pods[idx].filter(function (x) { return isFinite(+x); }).map(Number);
    // the world's grid: flowers start at x + pad, gap = max(18, 0.16·cw)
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
    R.lift = 0;                                                            // the branch top IS row.y (flowers stand on it)
    R.th = num(rect.railH, 0) > 2 ? num(rect.railH, 0) : Math.max(8, 0.15 * R.cw);   // the branch's front face
    R.back = 0.045 * R.cw; R.front = 0.015 * R.cw;                          // the mossy top: row.y − back … row.y + front
    R.drip = 0.065 * R.cw;                                                 // moss / leaves hanging under the branch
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
    // the trunk top (hidden in the canopy) and the leaf crest band (roofH) above rect.y
    R.aTop = R.y - R.roofH; R.aBot = R.y - 0.24 * R.roofH;
    R.wallTop = R.y - 0.5 * R.roofH;
    R.crestH = 1.2 * R.roofH + 0.12 * R.cw;
    R.crestTop = R.wallTop - R.crestH - 0.04 * R.cw;
    return R;
  }
  function pillarSpec(R, side) {   // the trunk's side ribs [outer x, inner x]; the inner edge never reaches a flower (flowers start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(14, 0.85 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, wd: wd, top: R.wallTop };
  }
  // a lumpy rounded blob (canopy clump / moss patch)
  function blobPath(ctx, cx, cy, rx, ry, q, n, jit) {
    n = n || 9; jit = jit == null ? 0.08 : jit;
    var P = [];
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, k = 1 + (q() - 0.5) * 2 * jit; P.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    ctx.beginPath(); ctx.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2);
    for (var j = 0; j < n; j++) { var A = P[j], Bp = P[(j + 1) % n]; ctx.quadraticCurveTo(A[0], A[1], (A[0] + Bp[0]) / 2, (A[1] + Bp[1]) / 2); }
    ctx.closePath();
  }
  function trunkPath(ctx, x0, x1, top, bot, cw) {
    var flare = 0.34 * cw, waist = 0.05 * cw;
    ctx.beginPath(); ctx.moveTo(x0 - flare, bot);
    ctx.bezierCurveTo(x0 - 0.04 * cw, bot - 0.08 * cw, x0 + waist, bot - 0.45 * (bot - top), x0 + 0.02 * cw, top + 0.2 * cw);
    ctx.quadraticCurveTo(x0, top - 0.1 * cw, x0 + 0.2 * cw, top - 0.2 * cw);
    ctx.lineTo(x1 - 0.2 * cw, top - 0.2 * cw);
    ctx.quadraticCurveTo(x1, top - 0.1 * cw, x1 - 0.02 * cw, top + 0.2 * cw);
    ctx.bezierCurveTo(x1 - waist, bot - 0.45 * (bot - top), x1 + 0.04 * cw, bot - 0.08 * cw, x1 + flare, bot);
    ctx.closePath();
  }
  function knot(ctx, x, y, r, T) {   // a bark knot: an oval with rings
    ell(ctx, x, y, r, 1.35 * r, 0); ctx.fillStyle = rgba(T.groove, 0.55); ctx.fill();
    ctx.lineWidth = Math.max(0.8, 0.18 * r); ctx.strokeStyle = rgba(T.frameLight, 0.55);
    ell(ctx, x, y, 0.62 * r, 0.9 * r, 0); ctx.stroke();
    ell(ctx, x - 0.1 * r, y - 0.1 * r, 0.25 * r, 0.4 * r, 0); ctx.fillStyle = rgba(T.groove, 0.8); ctx.fill();
  }
  function leafShape(ctx, L, k) {   // a broad leaf from the origin along −y (a rounder leaflet)
    var wd = L * (k || 0.42);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wd * 0.9, -0.12 * L, wd * 1.05, -0.62 * L, 0, -L);
    ctx.bezierCurveTo(-wd * 1.05, -0.62 * L, -wd * 0.9, -0.12 * L, 0, 0);
    ctx.closePath();
  }
  function drawLeafy(ctx, L, k, c, cd, line, lw, veins) {   // a filled broad leaf with a midrib (+ side veins)
    leafShape(ctx, L, k); ctx.fillStyle = c; ctx.fill();
    ctx.save(); leafShape(ctx, L, k); ctx.clip();
    var g = ctx.createLinearGradient(-L * k, 0, L * k, 0); g.addColorStop(0, rgba(cd, 0.45)); g.addColorStop(0.5, rgba(cd, 0)); g.addColorStop(1, rgba('#FFFFFF', 0.12));
    ctx.fillStyle = g; ctx.fillRect(-L, -L, 2 * L, L);
    ctx.restore();
    ctx.lineWidth = Math.max(0.6, 0.4 * lw); ctx.strokeStyle = rgba(cd, 0.9);
    ctx.beginPath(); ctx.moveTo(0, -0.02 * L); ctx.quadraticCurveTo(0.03 * L, -0.5 * L, 0, -0.92 * L); ctx.stroke();
    if (veins) for (var v = 1; v <= 3; v++) {
      var yv = -v * 0.22 * L;
      ctx.beginPath(); ctx.moveTo(0, yv); ctx.quadraticCurveTo(0.2 * L * k * 2, yv - 0.04 * L, 0.36 * L * k * 2, yv - 0.12 * L); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, yv); ctx.quadraticCurveTo(-0.2 * L * k * 2, yv - 0.04 * L, -0.36 * L * k * 2, yv - 0.12 * L); ctx.stroke();
    }
    leafShape(ctx, L, k); ctx.lineWidth = lw; ctx.strokeStyle = line; ctx.stroke();
  }
  function liana(ctx, x, y0, y1, T, lw, cw, q, side) {   // a hanging liana down the trunk side with a few small leaves
    var n = Math.max(3, Math.round((y1 - y0) / (0.32 * cw))), amp = 0.06 * cw;
    ctx.beginPath(); ctx.moveTo(x, y0);
    for (var i = 1; i <= n; i++) {
      var ya = y0 + (y1 - y0) * (i - 0.5) / n, yb2 = y0 + (y1 - y0) * i / n;
      ctx.quadraticCurveTo(x + (i % 2 ? amp : -amp) * side, ya, x + (i === n ? 0.3 * amp * side : 0), yb2);
    }
    ctx.lineWidth = Math.max(2.4, 0.045 * cw) + 2 * lw * 0.6; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.lineWidth = Math.max(2.4, 0.045 * cw); ctx.strokeStyle = T.liana; ctx.stroke();
    for (var k = 1; k < n * 2; k++) {
      if (q() < 0.35) continue;
      var yy = y0 + (y1 - y0) * k / (2 * n), xx = x + Math.sin(k * Math.PI / 2) * amp * 0.5 * side;
      ctx.save(); ctx.translate(xx, yy); ctx.rotate((k % 2 ? 1 : -1) * (1.0 + 0.4 * q()) + Math.PI);
      drawLeafy(ctx, (0.08 + 0.05 * q()) * cw, 0.42, k % 3 ? T.leaf : T.moss, T.leafDark, T.line, Math.max(0.8, 0.6 * lw), false);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(x + 0.3 * amp * side, y1, Math.max(1.5, 0.028 * cw), 0, Math.PI * 2); ctx.fillStyle = T.leaf; ctx.fill();
  }
  function mushroom(ctx, x, y, s, T, lw) {
    rr(ctx, x - 0.12 * s, y - 0.55 * s, 0.24 * s, 0.55 * s, 0.1 * s); ctx.fillStyle = '#F1E6D2'; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 0.45 * s, y - 0.5 * s); ctx.quadraticCurveTo(x, y - 1.15 * s, x + 0.45 * s, y - 0.5 * s); ctx.closePath();
    ctx.fillStyle = mix('#D9A894', T.frame, 0.25); ctx.fill(); ctx.stroke();
    [[-0.18, -0.68], [0.12, -0.78], [0.25, -0.6]].forEach(function (d) { ctx.beginPath(); ctx.arc(x + d[0] * s, y + d[1] * s, 0.06 * s, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,248,236,0.85)'; ctx.fill(); });
  }
  function smallFern(ctx, x, y, s, T, lw, q) {   // a static little fern clump on the ground / roots
    for (var i = 0; i < 4; i++) {
      var a = -0.9 + 0.6 * i + (q() - 0.5) * 0.2, L = s * (0.7 + 0.3 * q());
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.15 * L, -0.5 * L, 0.05 * L, -L); ctx.lineWidth = Math.max(1, 0.05 * s); ctx.strokeStyle = T.leafDark; ctx.stroke();
      for (var j = 1; j < 6; j++) {
        var u = j / 6, px = 0.12 * L * Math.sin(u * 2.5), py = -u * L, pl = 0.22 * s * (1 - 0.7 * u);
        [-1, 1].forEach(function (sd) { ctx.save(); ctx.translate(px, py); ctx.rotate(sd * 1.1 - Math.PI / 2 + (sd > 0 ? 0 : 0)); ctx.scale(sd, 1); leaflet(ctx, pl, 0.4); ctx.fillStyle = j % 2 ? T.leaf : T.moss; ctx.fill(); ctx.restore(); });
      }
      ctx.restore();
    }
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = clamp(R.cw / 46, 1.5, 3), cw = R.cw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var last = R.rows.length ? Math.max.apply(null, R.rows.map(function (r) { return r.y; })) : R.y + 0.6 * R.h;
    var wx0 = PL.x0 + 0.15 * PL.wd, wx1 = PR.x1 - 0.15 * PR.wd, wtop = R.wallTop, wbot = R.ground + 1;
    var W = wx1 - wx0, H = wbot - wtop, i;
    // ---- 1. the trunk: warm bark, round (cylinder shading), vertical grooves, knots, moss patches
    trunkPath(ctx, wx0, wx1, wtop, wbot, cw);
    var fg = ctx.createLinearGradient(wx0 - 0.3 * cw, 0, wx1 + 0.3 * cw, 0);
    fg.addColorStop(0, T.frameDark); fg.addColorStop(0.12, T.frame); fg.addColorStop(0.38, T.frameLight); fg.addColorStop(0.62, T.frame); fg.addColorStop(0.9, T.frameDark); fg.addColorStop(1, T.dark);
    ctx.fillStyle = fg; ctx.fill();
    ctx.save(); trunkPath(ctx, wx0, wx1, wtop, wbot, cw); ctx.clip();
    var step = 0.2 * cw;
    for (var gx = wx0 - 0.2 * cw; gx < wx1 + 0.3 * cw; gx += step * (0.75 + 0.5 * q())) {   // bark grooves + lit ridges
      var ph = q() * 6.28, amp = (0.02 + 0.03 * q()) * cw;
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath(); ctx.moveTo(gx + (pass ? 0.03 * cw : 0), wtop - 0.3 * cw);
        for (var yy = wtop - 0.3 * cw; yy <= wbot; yy += 0.25 * cw) ctx.quadraticCurveTo(gx + (pass ? 0.03 * cw : 0) + Math.sin(ph + yy / cw * 2.2) * amp * 2, yy + 0.125 * cw, gx + (pass ? 0.03 * cw : 0) + Math.sin(ph + (yy + 0.25 * cw) / cw * 2.2) * amp, yy + 0.25 * cw);
        ctx.lineWidth = pass ? Math.max(0.8, 0.014 * cw) : Math.max(1.4, 0.028 * cw); ctx.strokeStyle = pass ? rgba(T.frameLight, 0.45) : rgba(T.groove, 0.55); ctx.stroke();
      }
    }
    var nk = Math.max(2, Math.round(W * H / (cw * cw) * 0.25));
    for (i = 0; i < nk; i++) knot(ctx, wx0 + (0.1 + 0.8 * q()) * W, wtop + (0.15 + 0.8 * q()) * H, (0.04 + 0.03 * q()) * cw, T);
    for (i = 0; i < Math.round(H / (0.6 * cw)) + 2; i++) {   // moss patches hugging the sides of the trunk
      var sd = i % 2 ? -1 : 1, mx = sd < 0 ? wx0 + 0.05 * cw : wx1 - 0.05 * cw, my = wtop + 0.3 * cw + q() * H * 0.9;
      blobPath(ctx, mx, my, (0.12 + 0.1 * q()) * cw, (0.2 + 0.15 * q()) * cw, q, 9, 0.2); ctx.fillStyle = rgba(T.moss, 0.85); ctx.fill();
      ctx.lineWidth = Math.max(0.6, 0.5 * lw); ctx.strokeStyle = rgba(T.mossDark, 0.8); ctx.stroke();
    }
    // the canopy's shade over the top of the trunk
    var tg = ctx.createLinearGradient(0, wtop - 0.2 * cw, 0, wtop + 0.6 * cw);
    tg.addColorStop(0, rgba(T.leafDark, 0.6)); tg.addColorStop(1, rgba(T.leafDark, 0));
    ctx.fillStyle = tg; ctx.fillRect(wx0 - cw, wtop - 0.3 * cw, W + 2 * cw, 0.9 * cw);
    ctx.restore();
    trunkPath(ctx, wx0, wx1, wtop, wbot, cw); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 2. portrait: a calm tree hollow, roots and ferns fill a tall empty trunk under the lowest branch
    var ix0 = PL.inner + 0.2 * R.pad, ix1 = PR.inner - 0.2 * R.pad;
    var ledgeBot = R.rows.length ? last + R.front + R.th + R.drip : R.y, room = R.ground - ledgeBot;
    if (R.rows.length && room > 0.75 * cw) {
      var lq = rng(T.seed * 131 + 7), hx = ix0 + (ix1 - ix0) * (0.3 + 0.4 * lq()), hy = ledgeBot + Math.min(0.55 * room, 0.2 * cw + 0.35 * room), hr = Math.min(0.26 * cw, 0.22 * room);
      ell(ctx, hx, hy, hr * 1.25, hr * 1.6, 0); ctx.fillStyle = T.pylonDark; ctx.fill(); ctx.lineWidth = lw * 1.6; ctx.strokeStyle = T.frameLight; ctx.stroke();
      ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      ell(ctx, hx, hy + 0.2 * hr, hr * 0.95, hr * 1.25, 0); ctx.fillStyle = mix(T.dark, '#3E3226', 0.35); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx, hy - 1.45 * hr, hr * 1.2, 0.35 * hr, 0, Math.PI, 0); ctx.fillStyle = T.moss; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.5 * lw); ctx.strokeStyle = T.mossDark; ctx.stroke();
      if (room > 1.4 * cw) for (i = 0; i < 2; i++) knot(ctx, ix0 + (ix1 - ix0) * (i ? 0.82 : 0.15), ledgeBot + room * (0.3 + 0.25 * i), 0.06 * cw, T);
    }
    // ---- 3. big roots spreading out from the foot of the trunk (+ low root humps along it)
    [-1, 1].forEach(function (sd) {
      var xe = sd < 0 ? wx0 : wx1;
      [[0.42, 0.75, 0.16], [0.24, 0.42, 0.1]].forEach(function (rt, k) {
        var top = wbot - rt[0] * cw, out = xe + sd * rt[1] * cw, x0r = xe - sd * (0.12 + 0.18 * k) * cw, thk = rt[2] * cw;
        ctx.beginPath(); ctx.moveTo(x0r, top);
        ctx.bezierCurveTo(xe + sd * 0.1 * cw, top - 0.02 * cw, out - sd * 0.25 * cw, wbot - thk, out, wbot);
        ctx.lineTo(x0r - sd * 0.1 * cw, wbot);
        ctx.quadraticCurveTo(x0r - sd * 0.02 * cw, wbot - 0.5 * (wbot - top), x0r, top); ctx.closePath();
        var rg = ctx.createLinearGradient(0, top, 0, wbot); rg.addColorStop(0, T.pylonLight); rg.addColorStop(1, T.pylon);
        ctx.fillStyle = rg; ctx.fill();
        ctx.beginPath(); ctx.moveTo(x0r, top);
        ctx.bezierCurveTo(xe + sd * 0.1 * cw, top - 0.02 * cw, out - sd * 0.25 * cw, wbot - thk, out, wbot);
        ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x0r + sd * 0.05 * cw, top + 0.06 * cw); ctx.quadraticCurveTo(out - sd * 0.3 * cw, wbot - 0.6 * thk, out - sd * 0.1 * cw, wbot - 0.1 * thk);
        ctx.lineWidth = Math.max(0.8, 0.014 * cw); ctx.strokeStyle = rgba(T.frameLight, 0.5); ctx.stroke();
      });
    });
    var nr = Math.max(2, Math.round(W / (1.1 * cw)));
    for (i = 1; i < nr; i++) {
      var rx = wx0 + W * i / nr + (q() - 0.5) * 0.2 * cw, rwid = (0.3 + 0.12 * q()) * cw, rh = (0.08 + 0.05 * q()) * cw;
      ctx.beginPath(); ctx.moveTo(rx - rwid, wbot); ctx.bezierCurveTo(rx - 0.5 * rwid, wbot - rh * 1.3, rx + 0.5 * rwid, wbot - rh * 1.3, rx + rwid, wbot);
      ctx.fillStyle = T.pylonLight; ctx.fill(); ctx.lineWidth = lw * 0.9; ctx.strokeStyle = T.line; ctx.stroke();
    }
    // ---- 4. hanging lianas down both sides (in the pad, beside the flowers)
    [[PL.inner - 0.25 * PL.wd, -1], [PR.inner + 0.25 * PR.wd, 1]].forEach(function (L, k) {
      var y1 = Math.min(wbot - 0.4 * cw, (R.rows.length ? R.rows[Math.min(R.rows.length - 1, k)].y : R.y + R.h * 0.5) + (0.25 + 0.2 * q()) * cw);
      liana(ctx, L[0], wtop + 0.05 * cw, y1, T, lw, cw, q, L[1]);
    });
    // ---- 5. the mossy branches (top flat at row.y), one per row, growing from alternate sides
    R.rows.forEach(function (row, ri) {
      var dir = ri % 2 ? -1 : 1, e0 = dir > 0 ? Math.max(row.e0, wx0 + 0.1 * cw) : row.e0, e1 = dir > 0 ? row.e1 : Math.min(row.e1, wx1 - 0.1 * cw);
      var yb = row.y - R.back, yf = row.y + R.front, th = R.th, y1 = yf + th, rq = rng(T.seed * 17 + ri * 101 + 3);
      var xb = dir > 0 ? e0 : e1, xt = dir > 0 ? e1 : e0, y1t = y1 - 0.22 * th;
      // the branch's shadow on the trunk
      var sg = ctx.createLinearGradient(0, y1, 0, y1 + 0.22 * cw);
      sg.addColorStop(0, rgba(T.groove, 0.7)); sg.addColorStop(1, rgba(T.groove, 0));
      ctx.fillStyle = sg; ctx.fillRect(Math.min(e0, e1) + 0.05 * cw, y1, Math.abs(e1 - e0) - 0.1 * cw, 0.2 * cw);
      function body() {
        ctx.beginPath(); ctx.moveTo(xb, yb - 0.12 * cw);
        ctx.quadraticCurveTo(xb + dir * 0.06 * cw, yb, xb + dir * 0.26 * cw, yb);
        ctx.lineTo(xt - dir * 0.45 * th, yb);
        ctx.quadraticCurveTo(xt + dir * 0.1 * th, yb + 0.05 * th, xt, (yb + y1t) / 2);
        ctx.quadraticCurveTo(xt - dir * 0.02 * th, y1t, xt - dir * 0.6 * th, y1t);
        ctx.quadraticCurveTo((xb + xt) / 2, y1 + 0.12 * th, xb + dir * 0.42 * cw, y1);
        ctx.quadraticCurveTo(xb + dir * 0.08 * cw, y1, xb, y1 + 0.16 * cw);
        ctx.closePath();
      }
      body();
      var lg = ctx.createLinearGradient(0, yb, 0, y1 + 0.1 * th);
      lg.addColorStop(0, mix(T.frameLight, '#FFF4E0', 0.2)); lg.addColorStop(0.5, T.rail); lg.addColorStop(1, T.railDark);
      ctx.fillStyle = lg; ctx.fill();
      ctx.save(); body(); ctx.clip();
      ctx.lineWidth = Math.max(0.8, 0.012 * cw); ctx.strokeStyle = rgba(T.groove, 0.45);   // the grain along the branch
      for (var gl = 0; gl < 3; gl++) {
        var gy = yf + (0.3 + 0.25 * gl) * th, gx0 = Math.min(e0, e1) + rq() * 0.3 * cw;
        ctx.beginPath(); ctx.moveTo(gx0, gy);
        for (var gxx = gx0; gxx < Math.max(e0, e1) - 0.2 * cw; gxx += 0.4 * cw) ctx.quadraticCurveTo(gxx + 0.2 * cw, gy + (rq() - 0.5) * 0.2 * th, gxx + 0.4 * cw, gy);
        ctx.stroke();
      }
      ctx.restore();
      body(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      // the cut ring at the tip end
      ell(ctx, xt - dir * 0.16 * th, (yb + y1t) / 2 + 0.05 * th, 0.2 * th, 0.36 * th, 0); ctx.fillStyle = rgba(T.frameLight, 0.6); ctx.fill();
      ctx.lineWidth = Math.max(0.6, 0.4 * lw); ctx.strokeStyle = rgba(T.groove, 0.6); ctx.stroke();
      // the moss on top (flat at yb, a soft lumpy lip hanging over the front)
      var m0 = Math.min(xb + dir * 0.12 * cw, xt - dir * 0.5 * th), m1 = Math.max(xb + dir * 0.12 * cw, xt - dir * 0.5 * th);
      ctx.beginPath(); ctx.moveTo(m0, yb);
      ctx.lineTo(m1, yb);
      ctx.quadraticCurveTo(m1 + 0.03 * cw, yf, m1 - 0.02 * cw, yf + 0.25 * th);
      for (var mx2 = m1 - 0.02 * cw; mx2 > m0 + 0.04 * cw; mx2 -= 0.07 * cw) ctx.quadraticCurveTo(mx2 - 0.035 * cw, yf + (0.3 + 0.35 * rq()) * th, Math.max(m0 + 0.02 * cw, mx2 - 0.07 * cw), yf + 0.12 * th);
      ctx.quadraticCurveTo(m0 - 0.03 * cw, yf, m0, yb); ctx.closePath();
      var mg = ctx.createLinearGradient(0, yb, 0, yf + 0.5 * th); mg.addColorStop(0, T.mossTip); mg.addColorStop(0.4, T.moss); mg.addColorStop(1, T.mossDark);
      ctx.fillStyle = mg; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = T.line; ctx.stroke();
      row.pods.forEach(function (px) { ell(ctx, px, row.y, 0.32 * cw, Math.max(1.5, 0.022 * cw), 0); ctx.fillStyle = rgba(T.mossDark, 0.55); ctx.fill(); });
      // little leaves sprouting from the moss in the gaps between the flowers and past the ends
      var gaps = [];
      var pods = row.pods.slice().sort(function (a, b) { return a - b; });
      for (var pi = 0; pi + 1 < pods.length; pi++) gaps.push((pods[pi] + pods[pi + 1]) / 2);
      if (pods.length) { gaps.push(pods[0] - 0.62 * cw); gaps.push(pods[pods.length - 1] + 0.62 * cw); }
      gaps.forEach(function (gx2, gi) {
        if (gx2 < m0 + 0.05 * cw || gx2 > m1 - 0.05 * cw) return;
        if (rq() < 0.35) return;
        [-1, 1].forEach(function (sd) {
          ctx.save(); ctx.translate(gx2 + sd * 0.01 * cw, yb + 1); ctx.rotate(sd * (0.5 + 0.25 * rq()));
          drawLeafy(ctx, (0.08 + 0.04 * rq()) * cw, 0.4, sd > 0 ? T.leaf : T.moss, T.leafDark, T.line, Math.max(0.8, 0.6 * lw), false);
          ctx.restore();
        });
      });
      // moss strands and little leaves hanging under the branch
      for (var tx = Math.min(e0, e1) + 0.25 * cw; tx < Math.max(e0, e1) - 0.2 * cw; tx += (0.32 + 0.22 * rq()) * cw) {
        var hl = R.drip * (0.5 + 0.5 * rq());
        ctx.beginPath(); ctx.moveTo(tx, y1 - 0.2 * th); ctx.quadraticCurveTo(tx + 0.02 * cw, y1 + 0.5 * hl, tx - 0.005 * cw, y1 + hl);
        ctx.lineWidth = Math.max(1.4, 0.02 * cw); ctx.strokeStyle = T.mossDark; ctx.stroke();
        ctx.save(); ctx.translate(tx - 0.005 * cw, y1 + hl * 0.55); ctx.rotate(Math.PI + (rq() - 0.5) * 0.8);
        drawLeafy(ctx, 0.45 * hl + 2, 0.42, T.moss, T.leafDark, rgba(T.line, 0.8), Math.max(0.6, 0.45 * lw), false);
        ctx.restore();
      }
    });
    // ---- 6. mossy earth at the foot, a couple of ferns and mushrooms beyond the trunk
    var sx0 = wx0 - 0.45 * cw, sx1 = wx1 + 0.45 * cw, sh = 0.08 * cw;
    ctx.beginPath(); ctx.moveTo(sx0, wbot + 2);
    ctx.quadraticCurveTo(sx0 + 0.25 * cw, wbot - sh, sx0 + 0.6 * cw, wbot - sh * 0.8);
    for (var s2 = sx0 + 0.6 * cw; s2 < sx1 - 0.6 * cw; s2 += 0.5 * cw) ctx.quadraticCurveTo(s2 + 0.25 * cw, wbot - sh * (0.7 + 0.5 * q()), Math.min(sx1 - 0.6 * cw, s2 + 0.5 * cw), wbot - sh * 0.8);
    ctx.quadraticCurveTo(sx1 - 0.25 * cw, wbot - sh, sx1, wbot + 2); ctx.closePath();
    var sgd = ctx.createLinearGradient(0, wbot - sh, 0, wbot + 2); sgd.addColorStop(0, T.moss); sgd.addColorStop(1, T.mossDark);
    ctx.fillStyle = sgd; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = T.line; ctx.stroke();
    smallFern(ctx, sx0 + 0.25 * cw, wbot - 0.02 * cw, 0.3 * cw, T, lw, q);
    smallFern(ctx, sx1 - 0.25 * cw, wbot - 0.02 * cw, 0.26 * cw, T, lw, q);
    mushroom(ctx, sx0 + 0.55 * cw, wbot - 0.03 * cw, 0.12 * cw, T, lw);
    mushroom(ctx, sx1 - 0.55 * cw, wbot - 0.03 * cw, 0.1 * cw, T, lw);
    // ---- 7. the canopy mass behind the crest (hides the trunk top)
    var nc = Math.max(4, Math.round((wx1 - wx0 + 0.8 * cw) / (0.38 * cw)));
    for (var pass2 = 0; pass2 < 2; pass2++) for (i = 0; i < nc; i++) {
      var cx = wx0 - 0.4 * cw + (wx1 - wx0 + 0.8 * cw) * (i + (pass2 ? 0.5 : 0.1)) / nc, cr = (0.2 + 0.08 * q()) * cw, cyy = wtop - 0.12 * cw - (pass2 ? 0 : 0.14 * cw);
      blobPath(ctx, cx, cyy, cr * 1.3, cr, q, 10, 0.1);
      ctx.fillStyle = pass2 ? T.crest[(i + T.seed) % T.crest.length] : T.crestDark[(i + 2) % T.crestDark.length]; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.7 * lw); ctx.strokeStyle = rgba(T.line, 0.75); ctx.stroke();
      if (pass2) { ell(ctx, cx - 0.35 * cr, cyy - 0.4 * cr, 0.4 * cr, 0.15 * cr, -0.3); ctx.fillStyle = 'rgba(255,255,240,0.22)'; ctx.fill(); }
    }
  }
  // ---- the live leaf crest on the canopy: broad leaves, heart leaves, monstera, palm fronds, banana leaves, one blossom sprig
  function crestItems(R, T) {
    var q = rng(T.seed * 31 + 7), PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var x0 = PL.x0 - 0.2 * R.cw, x1 = PR.x1 + 0.2 * R.cw, out = [];
    var mixes = { kapok: ['broad', 'heart', 'broad', 'palm', 'broad', 'heart', 'banana'], fig: ['heart', 'monstera', 'heart', 'broad', 'monstera', 'heart', 'broad'],
      palm: ['palm', 'banana', 'palm', 'broad', 'banana', 'palm', 'heart'] }[T.kind] || ['broad', 'heart', 'palm'];
    var step = clamp(0.34 * R.cw, 26, 70), n = Math.max(3, Math.round((x1 - x0) / step)), bl = Math.floor(n * (0.3 + 0.4 * q()));
    for (var i = 0; i < n; i++) {
      var x = x0 + (x1 - x0) * (i + 0.5) / n + (q() - 0.5) * 0.3 * step, type = i === bl ? 'blossom' : mixes[(i * 3 + T.seed) % mixes.length];
      var hgt = R.crestH * (type === 'blossom' ? 0.55 : 0.75 + 0.35 * q());
      out.push({ x: x, y: R.wallTop - 0.08 * R.cw + q() * 0.05 * R.cw, h: hgt, type: type, c: (i + T.seed) % CREST.length, ph: q() * 6.28, lean: (x - (x0 + x1) / 2) / (x1 - x0) * 0.9 + (q() - 0.5) * 0.3, q: q() });
    }
    out.sort(function (a, b) { return b.h - a.h; });
    return out;
  }
  function drawCrest(ctx, R, T, t, night, items) {
    var lw = clamp(R.cw / 50, 1.3, 2.6), line = T.line;
    var dim = function (cc) { return night > 0.01 ? mix(cc, '#C9DDE6', 0.25 * night) : cc; };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    (items || crestItems(R, T)).forEach(function (it) {
      var c = dim(T.crest[it.c]), cd = dim(T.crestDark[it.c]), sway = Math.sin(t * 0.9 + it.ph) * (it.type === 'palm' ? 0.08 : 0.05);
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.lean + sway);
      var h = it.h;
      if (it.type === 'broad' || it.type === 'heart') {
        var fan = it.type === 'heart' ? [[-0.55, 0.78], [0.5, 0.72], [0, 1]] : [[-0.6, 0.8], [0.55, 0.85], [-0.15, 1], [0.2, 0.9]];
        fan.forEach(function (f, j) {
          ctx.save(); ctx.rotate(f[0] + Math.sin(t * 1.3 + it.ph + j) * 0.03);
          if (it.type === 'heart') {   // a heart-shaped leaf on a short stalk
            var L = f[1] * h, k = 0.5;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -0.25 * L); ctx.lineWidth = Math.max(1, 0.03 * h); ctx.strokeStyle = cd; ctx.stroke();
            ctx.translate(0, -0.22 * L);
            ctx.beginPath(); ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-0.15 * L, 0.12 * L, -k * L, 0.02 * L, -k * L * 0.9, -0.35 * L);
            ctx.bezierCurveTo(-k * L * 0.75, -0.62 * L, -0.15 * L, -0.72 * L, 0, -0.8 * L);
            ctx.bezierCurveTo(0.15 * L, -0.72 * L, k * L * 0.75, -0.62 * L, k * L * 0.9, -0.35 * L);
            ctx.bezierCurveTo(k * L, 0.02 * L, 0.15 * L, 0.12 * L, 0, 0);
            ctx.closePath(); ctx.fillStyle = j % 2 ? c : mix(c, cd, 0.2); ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = line; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, -0.02 * L); ctx.quadraticCurveTo(0.02 * L, -0.4 * L, 0, -0.74 * L); ctx.lineWidth = Math.max(0.6, 0.4 * lw); ctx.strokeStyle = cd; ctx.stroke();
          } else drawLeafy(ctx, f[1] * h, 0.36, j % 2 ? c : mix(c, cd, 0.2), cd, line, lw, true);
          ctx.restore();
        });
      } else if (it.type === 'monstera') {   // a round split leaf (slits drawn in the leaf's shade)
        [[-0.4, 0.85], [0.35, 1]].forEach(function (f, j) {
          ctx.save(); ctx.rotate(f[0]);
          var L = f[1] * h;
          drawLeafy(ctx, L, 0.55, j ? c : mix(c, cd, 0.15), cd, line, lw, false);
          ctx.fillStyle = mix(cd, T.dark, 0.25);
          for (var s = 0; s < 3; s++) {
            var yy = -(0.3 + 0.2 * s) * L;
            [-1, 1].forEach(function (sd) {
              ctx.beginPath(); ctx.moveTo(sd * 0.58 * L * (0.95 - 0.25 * s) * 0.9, yy - 0.04 * L); ctx.lineTo(sd * 0.1 * L, yy); ctx.lineTo(sd * 0.58 * L * (0.95 - 0.25 * s) * 0.9, yy + 0.04 * L); ctx.closePath(); ctx.fill();
            });
          }
          ctx.restore();
        });
      } else if (it.type === 'palm') {   // an arching frond: a curved rachis with thin leaflets
        [-0.75, 0.7, 0].forEach(function (a0, j) {
          ctx.save(); ctx.rotate(a0 + Math.sin(t * 1.1 + it.ph + j) * 0.04);
          var L = h * (j === 2 ? 1 : 0.85), bend = (a0 < 0 ? -1 : 1) * 0.35 * L, pts = [];
          for (var k2 = 0; k2 <= 10; k2++) { var u = k2 / 10; pts.push([bend * u * u, -L * u * (1 - 0.25 * u * u)]); }
          for (k2 = 1; k2 < 10; k2++) {
            var P0 = pts[k2], dx = pts[k2 + 1][0] - pts[k2 - 1][0], dy = pts[k2 + 1][1] - pts[k2 - 1][1], an = Math.atan2(dy, dx), ll = 0.32 * h * (1 - 0.6 * k2 / 10);
            [-1, 1].forEach(function (sd) {
              ctx.save(); ctx.translate(P0[0], P0[1]); ctx.rotate(an + sd * 0.95);
              leaflet(ctx, ll, 0.26); ctx.fillStyle = sd > 0 ? c : mix(c, cd, 0.3); ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.55 * lw); ctx.strokeStyle = line; ctx.stroke();
              ctx.restore();
            });
          }
          ctx.beginPath(); ctx.moveTo(0, 0); pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
          ctx.lineWidth = Math.max(1.2, 0.035 * h); ctx.strokeStyle = cd; ctx.stroke();
          ctx.restore();
        });
      } else if (it.type === 'banana') {   // long oblong leaves with a few tears
        [-0.35, 0.3].forEach(function (a0, j) {
          ctx.save(); ctx.rotate(a0);
          var L = h * (j ? 1.05 : 0.9);
          drawLeafy(ctx, L, 0.24, j ? c : mix(c, cd, 0.2), cd, line, lw, false);
          ctx.lineWidth = Math.max(0.6, 0.4 * lw); ctx.strokeStyle = rgba(cd, 0.9);
          for (var s3 = 1; s3 < 5; s3++) { var yy3 = -s3 * 0.18 * L; ctx.beginPath(); ctx.moveTo(0, yy3); ctx.lineTo(0.22 * L * (j ? 1 : -1), yy3 - 0.08 * L); ctx.stroke(); }
          ctx.restore();
        });
      } else {   // blossom: a leafy sprig with a few small soft flowers (pastel, much calmer than the answers)
        drawLeafy(ctx, 0.7 * h, 0.38, c, cd, line, lw, false);
        ctx.save(); ctx.rotate(0.6); drawLeafy(ctx, 0.55 * h, 0.38, mix(c, cd, 0.2), cd, line, lw, false); ctx.restore();
        [[-0.12, -0.62, 0.17], [0.14, -0.78, 0.15], [0.02, -0.95, 0.13]].forEach(function (b, j) {
          miniFlower(ctx, b[0] * h, b[1] * h, b[2] * h, dim(T.blossom[(j + it.c) % T.blossom.length]), line, lw);
        });
      }
      ctx.restore();
    });
    ctx.restore();
  }
  function miniFlower(ctx, x, y, r, c, line, lw) {   // a small 5-petal blossom (garland / crest)
    var cd = mix(c, '#8A6A5E', 0.35);
    for (var p = 0; p < 5; p++) {
      var a = p * Math.PI * 2 / 5 - Math.PI / 2;
      ell(ctx, x + Math.cos(a) * 0.5 * r, y + Math.sin(a) * 0.5 * r, 0.42 * r, 0.3 * r, a);
      ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.45 * lw); ctx.strokeStyle = line; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, 0.28 * r, 0, Math.PI * 2); ctx.fillStyle = DISC.stamen; ctx.fill(); ctx.lineWidth = Math.max(0.5, 0.3 * lw); ctx.strokeStyle = cd; ctx.stroke();
  }
  function drawDew(ctx, R, T, t, items) {   // winter: soft dew glints twinkling on the crest leaves
    var q = rng(T.seed * 97 + 5);
    items.forEach(function (it, i) {
      if (i % 2) return;
      var x = it.x + (q() - 0.5) * 0.5 * it.h, y = it.y - (0.35 + 0.45 * q()) * it.h, a = 0.35 + 0.65 * Math.max(0, Math.sin(t * (1.3 + 0.3 * (i % 4)) + i * 1.9));
      sparkle4(ctx, x, y, (0.035 + 0.02 * (i % 3)) * R.cw * a, 0); ctx.fillStyle = rgba(LIGHTS[i % LIGHTS.length], 0.9 * a); ctx.fill();
    });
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
    if (night) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(200,218,228,0.3)'; c.fillRect(0, 0, Bd.w, Bd.h); c.restore(); }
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
  // the flowers' bottom line of a row = the branch top (flat)
  function vineY(row, x, t, i, sway) { return row ? num(row.y, 0) : 0; }
  function railY(row, cw) { return row ? num(row.y, 0) : 0; }
  function drawPad(ctx, x, y, w, opt) {   // a soft contact shadow on the branch top under a flower
    opt = opt || {};
    x = num(x, 0); y = num(y, 0); w = Math.max(8, num(w, 120));
    var lt = clamp(num(opt.light, 0), 0, 1);
    ctx.save();
    if (lt > 0.01) {
      var g = ctx.createRadialGradient(x, y, 0.05 * w, x, y, 0.55 * w);
      g.addColorStop(0, rgba(GOLDGLOW, 0.45 * lt)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ell(ctx, x, y, 0.55 * w, 0.1 * w, 0); ctx.fill();
    }
    ell(ctx, x, y, 0.32 * w, Math.max(1.5, 0.025 * w), 0); ctx.fillStyle = 'rgba(46,58,44,0.2)'; ctx.fill();
    ctx.restore();
  }
  var crestCache = { key: null, items: null };
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var mood = clamp(num(opt.mood != null ? opt.mood : opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, mood);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1), t = num(opt.t, 0);
    var key = ['s', T.frame, T.dark, T.moss, T.flag, T.kind, T.seed, mood, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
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
        ctx.fillStyle = rgba('#C8DAE4', 0.2 * night); ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
      }
    }
    // live: the swaying leaf crest (+ winter dew glints)
    var ck = key + '|c';
    if (crestCache.key !== ck) { crestCache.key = ck; crestCache.items = crestItems(R, T); }
    drawCrest(ctx, R, T, t, night, crestCache.items);
    if (mood === 3) drawDew(ctx, R, T, t, crestCache.items);
    if (light > 0.01) {   // cheer: a warm sun-gold glow over the tree
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF4CC', 0.3 * light)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ the cheer garland: a liana with leaves and small flowers
  function drawGarland(ctx, x0, y0, x1, y1, t) {
    x0 = num(x0, 0); y0 = num(y0, 0); x1 = num(x1, x0 + 100); y1 = num(y1, y0); t = num(t, 0);
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), sag = len * (0.07 + 0.01 * Math.sin(t * 1.4));
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    var fs = clamp(len / 16, 9, 26), n = Math.max(3, Math.floor(len / (fs * 1.1)));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = Math.max(2.4, fs * 0.2); ctx.strokeStyle = LIANA.dark; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, fs * 0.1); ctx.strokeStyle = LIANA.base; ctx.stroke();
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, a = 1 - u;
      var px = a * a * x0 + 2 * a * u * mx + u * u * x1, py = a * a * y0 + 2 * a * u * my + u * u * y1;
      var sw = Math.sin(t * 2.6 + i * 0.9) * 0.18, bob = Math.sin(t * 2 + i * 1.3) * fs * 0.08;
      ctx.save(); ctx.translate(px, py + bob); ctx.rotate(sw);
      if (i % 2) {   // a pair of leaves hanging from the vine
        [-0.5, 0.5].forEach(function (an, j) {
          ctx.save(); ctx.rotate(Math.PI + an);
          drawLeafy(ctx, fs * 0.75, 0.4, j ? CREST[(i + 1) % CREST.length] : CREST[i % CREST.length], CREST_DARK[i % CREST_DARK.length], FOREST, Math.max(0.8, fs * 0.06), false);
          ctx.restore();
        });
      } else {
        miniFlower(ctx, 0, fs * 0.32, fs * 0.42, BUNTING[(i / 2) % BUNTING.length], FOREST, Math.max(0.8, fs * 0.07));
      }
      ctx.restore();
    }
    ctx.restore();
  }

  JB.BloomArt = {
    YELLOW_LINE: YELLOW_LINE, NAVY: NAVY, COCOA: COCOA, SEAINK: SEAINK, FOREST: FOREST, INKC: INKC,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, OLD_THINGS: OLD_THINGS, PETAL: PET, DISC: DISC, CUP: CUP, FLOWER: FLOWER,
    CLAM: CLAM, CARD: CARD, HULL: HULL, PORT: PORT, STONE: STONE, GEODE: GEODE, UNDER: UNDER,
    AMBER: AMBER, GOLDGLOW: GOLDGLOW, HINT: HINT, HINTRIM: HINTRIM, FERN: FERN, STICK: STICK, SPROUT_STAR: SPROUT_STAR, PADGLOW: PADGLOW, LIGHTS: LIGHTS,
    BARKS: BARKS, ROCKS: ROCKS, GINGERS: GINGERS, STEELS: STEELS, LEDGE: LEDGE, WAFER: WAFER, BRANCH: BRANCH, SAND: SAND, EARTH: EARTH,
    CREST: CREST, CREST_DARK: CREST_DARK, BLOSSOM: BLOSSOM, WALLS: WALLS, LIANA: LIANA,
    KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, CABLE: CABLE, MOSS: MOSS, GOLD: GOLD, INK: INK, STEM: STEM,
    DOT_LAYOUTS: DOTS, MOODS: MOODS, SEASONS: MOODS, FACE_OPEN: FACE_OPEN, FACE_FULL: FACE_FULL, DISC_OPEN: DISC_OPEN, DROOP_MAX: DROOP_MAX, DISC_BIG: DISC_BIG, FACE_BIG: FACE_BIG, isBigFace: isBigFace,
    PETALS: PETALS, SEPALS: SEPALS, LID_MAX: 0, CAMERA: 0,
    drawLeaf: drawLeaf, drawFlower: drawLeaf, drawBud: drawLeaf, drawClam: drawLeaf, drawCard: drawLeaf, drawPod: drawLeaf, drawStone: drawLeaf, drawFace: drawFace,
    drawTree: drawTree, drawJungleTree: drawTree, drawReef: drawTree, drawShop: drawTree, drawStation: drawTree, drawSite: drawTree,
    drawThing: drawThing, drawButterfly: drawFlutter, drawPearl: drawFlutter, drawBubble: drawFlutter, drawSweet: drawFlutter,
    drawSparkle: drawFlutter, drawDragonfly: drawFlutter,
    drawGarland: drawGarland, drawStreamer: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawFiddlehead: drawFiddlehead, drawAnemone: drawFiddlehead, drawLollipop: drawFiddlehead, drawFern: drawFern, drawSprout: drawFern, drawPad: drawPad,
    drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, lidTop: lidTop, flowerTop: lidTop, vineY: vineY, ledgeY: vineY, shelfY: vineY, branchY: vineY, railY: railY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; crestCache = { key: null, items: null }; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, mood) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, mood), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the trunk's side ribs (tests: never under a flower)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    _petals: function (w, h, open, droop) { var out = []; for (var i = 0; i < NPET; i++) out.push(petalPose(Math.max(1, num(w, 120)), Math.max(1, num(h, w)), i, clamp(num(open, 0), 0, 1.15), clamp(num(droop, 0), 0, 1))); return out; },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.JB = window.JB || {}) : (globalThis.JB = globalThis.JB || {}));
