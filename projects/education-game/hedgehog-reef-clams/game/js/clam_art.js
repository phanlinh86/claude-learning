// SC.ClamArt — code-drawn giant scallop clams that open on their hinge (warm shell-cream ridged valves, pearly inside with
// the picture on the lid's inner panel, a pearl in the bowl), the reef wall (sandstone-and-coral rock, one coral-rock ledge
// per row, a swaying crest of soft corals and sea fans), sea anemones (bloom), pearl bubbles, colour things (fish, shell,
// starfish, boat, ball, bucket), a bubble-and-shell cheer streamer and the star for Suri's Clam Pairs (character artist B).
// Contract: docs/DESIGN.md §1, §1.1, §3. Classic script; safe to require() in node: document / canvases are only touched
// lazily inside draw calls (no canvas → everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (aliases drawCard, drawClam, drawPod, drawStone) a giant scallop clam in its
//                                          w × h box, its BOTTOM at y = +h/2 (it rests on the ledge). DESIGN §1.1: the
//                                          closed clam fills the bottom ≈ 52 % of the box (shell width 0.96·w); the lid is
//                                          hinged at the back; θ = open·0.62π. The view looks down on the clam a little
//                                          (camera elevation E = 32°): the lid's outer ridged side shrinks toward the hinge
//                                          as it lifts (dark gap + glint inside), turns edge-on at θ = E, then its INNER
//                                          pearly side grows above the hinge; at open = 1 it stands past upright (its far
//                                          edge ≈ 0.1·h above the box; the panel swells ≤ 16 % as it turns), facing the child. The face box (0.62·w) fades in on the inner panel from
//                                          open 0.6 (FACE_OPEN) and is full from 0.72, squashing with the panel's tilt.
//                                          The outside is identical on every clam (no memory cue).
//   drawFace(ctx, w, h, face, opt)          the face alone on a pearly shell tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          (aliases drawReef, drawShop, drawStation, drawSite) NOT centred: the REEF WALL in
//                                          rect = layout.grid.building {x, y, w, h, roofH, pad, rows:[{y (= clam bottoms =
//                                          ledge top), x0, x1, pods?:[x…]}], cw?, pods?}: a crest of soft corals and sea fans
//                                          in the roofH band above rect.y (swaying with opt.t), a coral-rock ledge per row
//                                          with its TOP at row.y, rounded rock buttresses at the sides
//   drawAnemone(ctx, size, colour, b, t)    (alias drawLollipop) a sea anemone sprouting from the ledge: base (0,0) = the ledge
//                                          top, grows UP; b 0..1.2; tentacle tips in the pair colour (answer key | '#hex')
//   drawFern(ctx, x, y, size, b, mood, colour, t)  (alias drawSprout) = drawAnemone at (x, y)
//   drawPad(ctx, x, y, w, opt)              a soft contact shadow on the ledge top y under a clam of width w (opt.light)
//   drawThing(ctx, obj, colorKey, size)     fish | shell | starfish | boat | ball | bucket (+ the old butterfly, balloon, flower,
//                                          kite, cup, boot as fallbacks), fits a size × size box
//   drawButterfly(ctx, colorKey, size, ph)  (aliases drawPearl, drawBubble, drawSweet, drawSparkle) a shining PEARL BUBBLE:
//                                          a white pearl inside a clear bubble, a faint colour ring, highlight, sparkle
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; a cheer streamer of bubbles and little shells, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h)                          the clam's parts in local coords: {R, hinge, hy, E, shellW, closedTop, face, …}
//   lidTop(w, h, open)                      the screen y of the lid's far edge (tests / layout)
//   vineY(row, x, t, i, sway)               (aliases ledgeY, shelfY) the clam bottoms of the row = the ledge top = row.y
//   railY(row, cw)                          the ledge top = row.y
//
// drawLeaf opt: { light 0..1 (pearl-gold match halo + rim + sparkles), glow 0..1 (soft white-aqua hint halo), bloom 0..1.2
//   (the anemone, unless noFern), squash 0..1 (landing squash, anchored at the bottom), bounce px (the picture only), wiggle rad
//   (the whole clam shivers about its bottom centre), sprite(name, x, y, size), night 0..1 (dims the shell, the face panel stays
//   bright), mood/season 0..3, fern (anemone colour), noFern, t (s, sparkles), seed, alpha, lift 0..1 (the contact shadow
//   shrinks), shadow:false }. axis / fdir are accepted and ignored (every opening is the same hinge motion).
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring round the picture on the pearly panel) }
// drawTree tree: the world's w.building. Any of rock / rockDark, bark / barkDark, frame / frameDark only TINT the calm sandstone
//   (12 %); ledge / ledgeDark, rail / railDark tint the ledges; flag / flower → one soft crest accent; kind 'block' (finger
//   corals) | 'stack' (sea fans) | 'spire' (kelp + tube sponges) picks the crest mix; quarry / mesa / cliff, kapok / fig / palm map
//   to these. opt: { season (= mood 0..3 morning, noon, sunset, night), light 0..1 (cheer glow), night 0..1, t (crest sway) }.
// Bitmaps cached per (key, size bucket of 2 px, device scale): face contents and reef walls (≤ 4). Clams, crest, anemones,
// halos and glints are drawn live.
(function (SC) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var SEAINK = '#24384A';  // outlines (deep sea-ink, never pure black)
  var COCOA = SEAINK, NAVY = SEAINK;   // old names
  // the clam (DESIGN §3): warm shell-cream outside with coral-blush ribs, pearly cream inside with a pink-lilac-mint sheen
  var CLAM = { base: '#F3E2CC', rib: '#E7B9A6', shade: '#C99784', light: '#FFF6E8', line: SEAINK, deep: '#9E7466',
    edge: '#DDB7A2', inner: '#FFF6EC', innerShade: '#EDDCD2', pearl: '#FBF7F0', pearlShade: '#D9CFC8', gap: '#3B4658',
    sheenPink: '#F8DCE6', sheenLilac: '#E6DDF6', sheenMint: '#D6F0E6', trim: '#A9D8CF',
    // old card names (tests / shared code): icing = the outside, paper = the inside, mint / rose = the sheen
    icing: '#F3E2CC', paper: '#FFF6EC', mint: '#D6F0E6', rose: '#E7B9A6' };
  var CARD = CLAM, HULL = CLAM, STONE = CLAM;
  // the open lid's inner panel (the face sits on it)
  var PORT = { fill: '#FFF6EC', fill2: '#F7EADF', rim: CLAM.base, line: '#D8B9A8', deep: CLAM.shade, hi: '#FFFFFF', lit: '#FFF3D2' };
  var GEODE = PORT, UNDER = PORT;
  var GOLDGLOW = '#FFE08A', AMBER = GOLDGLOW, HINT = '#DDF8F4', HINTRIM = '#A6E6DE';
  // the anemone's column (never an answer colour; the tips take the pair colour)
  var FERN = { base: '#F2D4C6', dark: '#C9978A', light: '#FFF1E8' };
  var STICK = FERN;
  var SPROUT_STAR = { base: '#FFE08A', dark: '#C98F1C', light: '#FFF3C4' };
  var STEM = { base: '#6E8F3A', dark: '#46612A' };   // old flower-thing stems
  var GOLD = AMBER;
  var INK = { ink: SEAINK, soft: '#E4DAD2' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['fish', 'shell', 'starfish', 'boat', 'ball', 'bucket'];
  var OLD_THINGS = ['butterfly', 'balloon', 'flower', 'kite', 'cup', 'boot'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // count dots by n (never yellow/green on the cream)
  // reef rock (calm, DESIGN §3) — keyed tints; the wall never goes louder than these [base, dark]
  var ROCKS = { sandstone: ['#D9CAB2', '#A8977F'], rock: ['#C9BFB2', '#968B7E'], coral: ['#DCC3B4', '#AA9183'], shell: ['#DDCFB8', '#A99B84'] };
  var GINGERS = ROCKS, BARKS = ROCKS, STEELS = ROCKS;   // old names
  var ROCK0 = ROCKS.sandstone[0];
  var LEDGE = { base: '#C9A48E', top: '#F4E9D8', dark: '#8A6C5E', knob: '#E8BCAC', moss: '#8FB29A', mossDark: '#5F8A72', mossTip: '#B9D3BE' };
  var WAFER = LEDGE;   // old name
  var SAND = { base: '#EADBB8', dark: '#CDBB92', light: '#F6ECD4' };
  // crest soft corals / fans / sponges: muted pastels, all calmer than the answer colours
  var CREST = ['#EDB8A8', '#D4C6E6', '#A9D8CF', '#EEDCB0', '#F0C4AE', '#C9DDB8'];
  var CREST_DARK = ['#B9867A', '#9E8EB4', '#74A79E', '#B9A576', '#BC9078', '#93A983'];
  var KINDS = ['block', 'stack', 'spire'];
  var KIND_ALIAS = { kapok: 'block', fig: 'stack', palm: 'spire', mesa: 'block', quarry: 'stack', cliff: 'spire', lattice: 'block', modules: 'stack', mast: 'spire' };
  // mood tints for the reef (morning green-aqua, noon light, sunset peach, night deep blue) [tint, amount]
  var MOODS = ['morning', 'noon', 'sunset', 'night'];
  var MOOD_TINT = [['#BFE6DA', 0.16], ['#FFFFFF', 0.1], ['#F6C4A6', 0.2], ['#3A5878', 0.46]];
  var WALLS = [['#D5D8C4', '#C3CBB6'], ['#E3DCCB', '#D6CDB8'], ['#E5CDBC', '#D6B9A6'], ['#8C9AA6', '#7C8B99']];   // wall face per mood
  var FLAGS = ['#EDB8A8', '#A9D8CF', '#EEDCB0', '#D4C6E6', '#BFDDEA'];
  var BUNTING = ['#EFC2B4', '#F0DFB4', '#B4DDD3', '#D6CAE8', '#F3CAD6', '#C4DCEE'];   // streamer shells
  var CABLE = { base: '#CFE7E2', dark: '#8FB8B0' };   // the streamer's sea-glass cord
  var WOOD = { base: CABLE.base, dark: CABLE.dark, rope: CABLE.base, ropeDark: CABLE.dark };   // old name
  var PADGLOW = '#A9D8CF';
  var LIGHTS = ['#C8F4EC', '#F7D2EA', '#FFF0C0'];   // night polyp glows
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

  // ---- the sea things (DESIGN §5): each one clearly in the answer colour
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

  var THING_FN = { fish: thingFish, shell: thingShell, starfish: thingStarfish, boat: thingBoat, ball: thingBall, bucket: thingBucket,
    butterfly: thingButterfly, balloon: thingBalloon, flower: thingFlower, kite: thingKite, cup: thingCup, boot: thingBoot,
    scallop: thingShell, sailboat: thingBoat, beachball: thingBall, star: thingStarfish };
  function drawThing(ctx, obj, colorKey, size) {
    var fn = THING_FN[obj] || thingFish;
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

  // ================================================================ dots = glossy pearls-in-colour in compact layouts
  // n → [dot radius, step (centre spacing), positions in steps], all in units of the picture box width. Every layout fits a
  // circle of radius ≈ 0.37·box (the open lid's safe area, 0.08·w inside its rim); 6–12 use tight 2- / 3-row packings.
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
  // picture sizes inside the 0.62·w face box, measured on the open lid (tools/clam_sheet.js fit probe): dots / numbers / letters
  // keep ≥ 0.08·w from the lid rim, pictures ≥ ≈ 0.04·w (the lid's cream rim band is another 0.037·w)
  var THING_FIT = { fish: 0.92, shell: 1.0, starfish: 0.9, boat: 0.84, ball: 0.98, bucket: 0.86 };
  var SHAPE_FIT = { circle: 0.79, square: 0.7, triangle: 0.66, star: 0.78, heart: 0.84, rect: 0.8 };
  var STICKER_FIT = 0.9;
  function paintContent(ctx, bw, bh, face) {
    var k = face.scale == null ? 1 : num(face.scale, 1), kind = faceKind(face);
    if (parityOf(face)) k *= 0.85;   // room for the parity ring
    ctx.save();
    if (kind !== 'shape') ctx.scale(k, k);
    switch (kind) {
      case 'color': {
        var ob = face.obj || 'fish', sz = Math.min(bw, bh) * (THING_FIT[ob] || 0.9);   // per-thing fit on the open lid (fit probe)
        drawThing(ctx, ob, face.color || face.value, sz);
        break;
      }
      case 'shape': {
        var sh = face.shape || face.value; if (SHAPES.indexOf(sh) < 0) sh = 'circle';
        var ls = Math.min(bw, bh) * SHAPE_FIT[sh] * k;
        ctx.save(); if (sh === 'triangle') ctx.translate(0, -0.05 * ls);   // the lid narrows toward the hinge
        drawShapeSolid(ctx, sh, face.color || 'red', ls); ctx.restore();
        break;
      }
      case 'dots': drawBerries(ctx, face.n != null ? face.n : +face.value, bw, bh, face.color); break;
      case 'animal': case 'food': case 'home': break;   // sprite drawn live by opt.sprite (shadow painted below)
      default: {
        var str = String(face.text != null ? face.text : face.value != null ? face.value : face.n != null ? face.n : '?');
        var isText = kind === 'text' || str.length > 2;
        var px = isText ? 0.4 * bh : str.length === 2 ? 0.88 * bh : 0.92 * bh;
        px = fitFont(ctx, str, bw * (isText ? 1.05 : str.length === 2 ? 0.76 : 0.6), Math.round(px));
        centredText(ctx, str, 0.02 * bw, 0.03 * bh, INK.soft);
        centredText(ctx, str, 0, 0, INK.ink);
      }
    }
    ctx.restore();
    if (isSticker(kind)) {
      var A = stickerBox(bw, bh, k);
      var rb = 0.4 * A.size;
      var gb = ctx.createRadialGradient(0, A.y, rb * 0.2, 0, A.y, rb);
      gb.addColorStop(0, rgba('#EAF4EF', 0.95)); gb.addColorStop(1, rgba('#D9EBE4', 0.95));
      ctx.beginPath(); ctx.arc(0, A.y, rb, 0, Math.PI * 2); ctx.fillStyle = gb; ctx.fill();
      ctx.lineWidth = Math.max(1.2, 0.025 * A.size); ctx.strokeStyle = rgba('#9CC7BC', 0.75); ctx.stroke();
    }
  }
  // sticker box (animals / foods): sz = full box, ground = y of the sticker feet (stickers ≈ 110/128 of the box)
  function stickerBox(bw, bh, k) {
    var sz = Math.min(bw, bh) * STICKER_FIT, ground = 0.43 * sz;
    if (ground > bh * 0.5) ground = bh * 0.5;
    return { sz: sz, ground: ground, y: ground - 0.43 * sz * k - 0.03 * sz, size: sz * k };   // a little up: the lid is wider at the top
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

  // ================================================================ the clam: hinge geometry (DESIGN §1.1)
  // The clam is a scallop: two fan-shaped valves (apex = the hinge with its two "ears" at the back, a scalloped front edge,
  // NRIB radiating ribs). Seen from the front and a little above (camera elevation E), a point (u, v) of a valve (u across, v
  // forward from the hinge, unit = the valve length R) lands at
  //   bowl: x = u·ux·R,                y = hy + v·R·sin E
  //   lid:  x = u·ux·R·(1 − 0.04·sin θ·v)·(1 + 0.12·g), y = hy − v·R·(1 + 0.16·g)·sin(θ − E)   (θ = open·0.62π; g = 0 → 1 as the
  //         inner side turns to the child: a small cartoon swell so the picture can be big)
  // so the lid's outer side shrinks toward the hinge while θ < E and its inner side grows above the hinge for θ > E.
  var LIDMAX = Math.PI * 0.62, E = 32 * Math.PI / 180, GROW_V = 0.16, GROW_U = 0.12, PERSP = 0.04, SE = Math.sin(E), CE = Math.cos(E);
  var BETA = Math.PI / 3, NRIB = 11, PER = 6, FACE_OPEN = 0.6, FACE_FULL = 0.72;
  var SHAPE = (function () {   // the unit valve outline + where its front arc starts / ends
    var pts = [], i;
    var ear = [[0, -0.035], [-0.27, -0.042], [-0.45, -0.04], [-0.475, 0.04], [-0.41, 0.115], [-0.3, 0.175]];
    ear.forEach(function (p) { pts.push(p); });
    var a0 = pts.length, M = NRIB * PER;
    for (i = 0; i <= M; i++) {
      var a = -BETA + 2 * BETA * i / M, fr = (i / PER) % 1, s = clamp((Math.abs(a) - (BETA - 0.35)) / 0.35, 0, 1);
      var r = (1 + 0.03 * Math.sin(Math.PI * fr)) * (1 - 0.1 * s * s);
      pts.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    var a1 = pts.length - 1;
    for (i = ear.length - 1; i >= 1; i--) pts.push([-ear[i][0], ear[i][1]]);
    var umax = 0; pts.forEach(function (p) { umax = Math.max(umax, Math.abs(p[0])); });
    return { pts: pts, a0: a0, a1: a1, umax: umax, ribAt: function (k) { return a0 + k * PER; } };
  })();
  function geometry(w, h) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var R = 0.58 * h, T0 = 0.11 * h, hy = h / 2 - T0 - 1.03 * R * SE, ux = 0.48 * w / (SHAPE.umax * R);
    var fern = { x: 0.42 * w, y: h / 2, size: 0.6 * h };   // DESIGN §1: the anemone at (px + 0.42·w, py) on the ledge
    var fb = 0.62 * w, vF = 0.54, LF = R * (1 + GROW_V) * Math.sin(LIDMAX - E);
    var openTop = hy - 1.03 * LF;
    return {
      w: w, h: h, R: R, T0: T0, hy: hy, ux: ux, E: E, lidMax: LIDMAX, faceOpen: FACE_OPEN, faceFull: FACE_FULL,
      hinge: { x: 0, y: hy }, shellW: 2 * SHAPE.umax * ux * R, closedTop: hy - 0.045 * R * SE, openTop: openTop,
      stem: 0, r: 0.14 * w, rim: 0.04 * w, top: -h / 2, notch: -h / 2, tip: { x: 0, y: h / 2 },
      body: { cx: 0, cy: 0, rx: w / 2, ry: h / 2, w: w, h: h },
      bowl: { y0: hy, y1: hy + 1.03 * R * SE, bottom: h / 2 },
      // face: x / y = the picture centre on the fully open lid; cx / cy / w / h = the picture box
      face: { x: 0, y: hy - vF * LF, v: vF, cx: 0, cy: hy - vF * LF, w: fb, h: fb, safe: 0.23 * w },
      panel: { x: -0.48 * w, y: openTop, w: 0.96 * w, h: hy - openTop, r: 0.1 * w },
      pearl: { x: 0, y: hy + 0.5 * R * SE, r: 0.07 * w },
      thick: 0.035 * w,
      bottom: [0, h / 2], fern: fern, sprout: fern, anemone: fern, lollipop: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      shelf: { y: h / 2 }, ledge: { y: h / 2 }, pad: { x: 0, y: h / 2, rx: 0.4 * w },
      pivot: { x: 0, y: h / 2 }
    };
  }
  function lidAngle(open) { return clamp(num(open, 0), 0, 1.15) * LIDMAX; }
  // as the inner side turns toward the child the lid's panel swells a little (a cartoon cheat masked by the motion): its
  // length +GROW_V and width +GROW_U at full open, so the picture can be big
  function lidGrow(th) { var x = clamp((th - E) / (LIDMAX - E), 0, 1); return x * x * (3 - 2 * x); }
  function lidPt(G, th, u, v) {
    var g = lidGrow(th), k = (1 - PERSP * Math.max(0, Math.sin(th)) * Math.max(0, v)) * (1 + GROW_U * g);
    return [u * G.ux * G.R * k, G.hy - v * G.R * (1 + GROW_V * g) * Math.sin(th - E)];
  }
  function bowlPt(G, u, v) { return [u * G.ux * G.R, G.hy + v * G.R * SE]; }
  function lidTop(w, h, open) {   // the screen y of the lid's far edge (box-centred coords)
    var G = geometry(w, h), th = lidAngle(open);
    return lidPt(G, th, 0, 1.03)[1];
  }
  function pathPts(ctx, P, i0, i1) {
    i0 = i0 || 0; i1 = i1 == null ? P.length - 1 : i1;
    ctx.beginPath(); ctx.moveTo(P[i0][0], P[i0][1]);
    for (var i = i0 + 1; i <= i1; i++) ctx.lineTo(P[i][0], P[i][1]);
    ctx.closePath();
  }
  function bandPts(G, rim) {   // the bowl's ridged outer band under the front rim (bottom flattened on the ledge)
    var top = [], bot = [];
    for (var i = SHAPE.a0; i <= SHAPE.a1; i++) {
      var p = rim[i], uu = SHAPE.pts[i][0] / SHAPE.umax, T = G.T0 * Math.sqrt(Math.max(0, 1 - Math.pow(uu / 1.02, 2)));
      top.push(p); bot.push([p[0] * 0.975, Math.min(G.h / 2, p[1] + T)]);
    }
    return { top: top, bot: bot };
  }
  function bandPath(ctx, B, k0, k1) {   // the band between rim samples k0..k1 (all when omitted)
    k0 = k0 || 0; k1 = k1 == null ? B.top.length - 1 : k1;
    ctx.beginPath(); ctx.moveTo(B.top[k0][0], B.top[k0][1]);
    for (var i = k0 + 1; i <= k1; i++) ctx.lineTo(B.top[i][0], B.top[i][1]);
    for (var j = k1; j >= k0; j--) ctx.lineTo(B.bot[j][0], B.bot[j][1]);
    ctx.closePath();
  }
  function nightVeil(ctx, night, k) { if (night > 0.01) { ctx.fillStyle = rgba('#1C2E4C', (k || 0.3) * night); ctx.fill(); } }

  // ---- the bowl's outer band (ribs continue the lid's)
  function paintBand(ctx, G, B, lw, night) {
    bandPath(ctx, B); ctx.fillStyle = CLAM.base; ctx.fill();
    ctx.save(); bandPath(ctx, B); ctx.clip();
    for (var k = 0; k < NRIB; k++) {
      if (k % 2) { bandPath(ctx, B, k * PER, (k + 1) * PER); ctx.fillStyle = mix(CLAM.base, CLAM.rib, 0.55); ctx.fill(); }
    }
    var y0 = B.top[Math.floor(B.top.length / 2)][1], g = ctx.createLinearGradient(0, y0 - 0.02 * G.h, 0, G.h / 2);
    g.addColorStop(0, 'rgba(255,248,236,0.35)'); g.addColorStop(0.45, 'rgba(255,248,236,0)'); g.addColorStop(1, rgba(CLAM.deep, 0.45));
    ctx.fillStyle = g; ctx.fillRect(-G.w / 2, y0 - 0.05 * G.h, G.w, G.h / 2 - y0 + 0.06 * G.h);
    ctx.lineWidth = Math.max(0.8, 0.4 * lw); ctx.strokeStyle = rgba(CLAM.shade, 0.75);
    for (var j = 1; j < NRIB; j++) { var i = j * PER; ctx.beginPath(); ctx.moveTo(B.top[i][0], B.top[i][1]); ctx.lineTo(B.bot[i][0], B.bot[i][1]); ctx.stroke(); }
    bandPath(ctx, B); nightVeil(ctx, night, 0.32);
    ctx.restore();
    bandPath(ctx, B); ctx.lineWidth = lw; ctx.strokeStyle = CLAM.line; ctx.stroke();
  }
  // ---- the bowl's inside (dark while the lid is low, pearly once it is up) + the pearl
  function paintBowlInside(ctx, G, rim, th, lw, night) {
    var L = clamp((th - 0.05) / (E + 0.55), 0, 1), Ls = L * L * (3 - 2 * L);
    var back = G.hy, front = G.hy + 1.03 * G.R * SE;
    pathPts(ctx, rim);
    var g = ctx.createLinearGradient(0, back, 0, front);
    g.addColorStop(0, mix(CLAM.gap, CLAM.innerShade, 0.75 * Ls)); g.addColorStop(0.55, mix(CLAM.gap, CLAM.inner, Ls)); g.addColorStop(1, mix(mix(CLAM.gap, '#6E6170', 0.3), CLAM.inner, Ls));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); pathPts(ctx, rim); ctx.clip();
    if (Ls > 0.02) {   // the pearly sheen
      [[CLAM.sheenPink, -0.3, 0.45], [CLAM.sheenMint, 0.32, 0.6], [CLAM.sheenLilac, 0.05, 0.85]].forEach(function (s) {
        var p = bowlPt(G, s[1], s[2]), r = 0.3 * G.w, rg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
        rg.addColorStop(0, rgba(s[0], 0.85 * Ls)); rg.addColorStop(1, rgba(s[0], 0)); ctx.fillStyle = rg; ctx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r);
      });
      // the lid's shadow along the back of the bowl
      var sg = ctx.createLinearGradient(0, back, 0, back + 0.4 * (front - back));
      sg.addColorStop(0, rgba(CLAM.deep, 0.35)); sg.addColorStop(1, rgba(CLAM.deep, 0));
      ctx.fillStyle = sg; ctx.fillRect(-G.w / 2, back - 2, G.w, front - back);
    }
    // the pearl
    var P = G.pearl, pr = P.r;
    ell(ctx, P.x + 0.2 * pr, P.y + 0.75 * pr, 1.05 * pr, 0.38 * pr, 0); ctx.fillStyle = rgba(CLAM.deep, 0.3 + 0.2 * (1 - Ls)); ctx.fill();
    ctx.beginPath(); ctx.arc(P.x, P.y, pr, 0, Math.PI * 2);
    var pg = ctx.createRadialGradient(P.x - 0.35 * pr, P.y - 0.4 * pr, 0.05 * pr, P.x, P.y, pr);
    pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(0.55, mix(CLAM.gap, CLAM.pearl, 0.35 + 0.65 * Ls)); pg.addColorStop(1, mix(CLAM.gap, CLAM.pearlShade, 0.3 + 0.7 * Ls));
    ctx.fillStyle = pg; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.45 * lw); ctx.strokeStyle = rgba(mix(CLAM.line, CLAM.pearlShade, 0.4), 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(P.x, P.y, 0.72 * pr, Math.PI * 0.15, Math.PI * 0.65); ctx.lineWidth = Math.max(0.8, 0.18 * pr); ctx.strokeStyle = rgba(CLAM.sheenPink, 0.9 * Ls + 0.1); ctx.stroke();
    ell(ctx, P.x - 0.36 * pr, P.y - 0.38 * pr, 0.24 * pr, 0.15 * pr, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
    pathPts(ctx, rim); nightVeil(ctx, night, 0.3);
    ctx.restore();
    // the rim lip (shell thickness) along the front, then the outline
    ctx.beginPath(); ctx.moveTo(rim[SHAPE.a0][0], rim[SHAPE.a0][1]);
    for (var i = SHAPE.a0 + 1; i <= SHAPE.a1; i++) ctx.lineTo(rim[i][0], rim[i][1]);
    ctx.lineWidth = Math.max(1.6, 0.03 * G.w); ctx.strokeStyle = mix(CLAM.light, CLAM.gap, 0.25 * (1 - Ls)); ctx.stroke();
    pathPts(ctx, rim); ctx.lineWidth = Math.max(1, 0.7 * lw); ctx.strokeStyle = CLAM.line; ctx.stroke();
  }
  // ---- the lid's outer ridged side (θ < E)
  function paintLidOuter(ctx, G, lid, th, lw, night) {
    var apex = lid[0], k = th / E;
    // the lid's front edge (its shell thickness): a darker strip just under the front arc = the seam of the two valves
    var et = 0.024 * G.h;
    ctx.beginPath(); ctx.moveTo(lid[SHAPE.a0][0], lid[SHAPE.a0][1]);
    for (var i = SHAPE.a0 + 1; i <= SHAPE.a1; i++) ctx.lineTo(lid[i][0], lid[i][1]);
    for (var j = SHAPE.a1; j >= SHAPE.a0; j--) ctx.lineTo(lid[j][0] * 0.99, lid[j][1] + et * (0.4 + 0.6 * Math.cos((j - SHAPE.a0) / (SHAPE.a1 - SHAPE.a0) * Math.PI - Math.PI / 2)));
    ctx.closePath(); ctx.fillStyle = mix(CLAM.edge, CLAM.deep, 0.25); ctx.fill(); ctx.lineWidth = Math.max(1, 0.6 * lw); ctx.strokeStyle = CLAM.line; ctx.stroke();
    pathPts(ctx, lid); ctx.fillStyle = CLAM.base; ctx.fill();
    ctx.save(); pathPts(ctx, lid); ctx.clip();
    for (var r = 0; r < NRIB; r++) {   // alternate rib bands from the hinge
      if (!(r % 2)) continue;
      ctx.beginPath(); ctx.moveTo(apex[0], apex[1] + 0.005 * G.h);
      for (var q = SHAPE.ribAt(r); q <= SHAPE.ribAt(r + 1); q++) ctx.lineTo(lid[q][0], lid[q][1]);
      ctx.closePath(); ctx.fillStyle = mix(CLAM.base, CLAM.rib, 0.6); ctx.fill();
    }
    // growth lines parallel to the front edge
    ctx.lineWidth = Math.max(0.7, 0.32 * lw); ctx.strokeStyle = rgba(CLAM.shade, 0.45);
    [0.42, 0.64, 0.84].forEach(function (f) {
      ctx.beginPath();
      for (var i2 = SHAPE.a0; i2 <= SHAPE.a1; i2++) { var p = SHAPE.pts[i2], pp = lidPt(G, th, p[0] * f, p[1] * f); if (i2 === SHAPE.a0) ctx.moveTo(pp[0], pp[1]); else ctx.lineTo(pp[0], pp[1]); }
      ctx.stroke();
    });
    // rib grooves
    ctx.lineWidth = Math.max(0.8, 0.42 * lw); ctx.strokeStyle = rgba(CLAM.shade, 0.8);
    for (var b = 1; b < NRIB; b++) { var e = lid[SHAPE.ribAt(b)]; ctx.beginPath(); ctx.moveTo(apex[0], apex[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); }
    // ear lines
    ctx.lineWidth = Math.max(0.7, 0.3 * lw); ctx.strokeStyle = rgba(CLAM.shade, 0.6);
    [-1, 1].forEach(function (sd) {
      [0.03, 0.08].forEach(function (v) { var p0 = lidPt(G, th, sd * 0.14, v), p1 = lidPt(G, th, sd * 0.42, v - 0.005); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); });
    });
    // light from above: the back (near the hinge) lit, the front in soft shade; the lid darkens as it tilts edge-on
    var yA = apex[1], yF = lid[Math.round((SHAPE.a0 + SHAPE.a1) / 2)][1];
    if (Math.abs(yF - yA) > 0.5) {
      var g = ctx.createLinearGradient(0, yA, 0, yF);
      g.addColorStop(0, 'rgba(255,250,240,0.55)'); g.addColorStop(0.5, 'rgba(255,250,240,0)'); g.addColorStop(1, rgba(CLAM.deep, 0.28));
      ctx.fillStyle = g; ctx.fillRect(-G.w / 2, Math.min(yA, yF) - 2, G.w, Math.abs(yF - yA) + 4);
    }
    var hl = lidPt(G, th, -0.42, 0.5), hl2 = lidPt(G, th, -0.2, 0.75);   // a soft highlight streak
    ctx.beginPath(); ctx.moveTo(hl[0], hl[1]); ctx.lineTo(hl2[0], hl2[1]); ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, 0.035 * G.w); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
    if (k > 0.02) { pathPts(ctx, lid); ctx.fillStyle = rgba(CLAM.deep, 0.2 * k); ctx.fill(); }
    pathPts(ctx, lid); nightVeil(ctx, night, 0.32);
    ctx.restore();
    pathPts(ctx, lid); ctx.lineWidth = lw; ctx.strokeStyle = CLAM.line; ctx.stroke();
  }
  // ---- the lid's inner pearly side (θ > E) with the face
  function paintLidInner(ctx, G, lid, th, lw, night, light, face, open, opt) {
    var k1 = Math.sin(th - E), top = lid[Math.round((SHAPE.a0 + SHAPE.a1) / 2)][1], apex = lid[0];
    pathPts(ctx, lid);
    var g = ctx.createLinearGradient(0, apex[1], 0, top);
    g.addColorStop(0, CLAM.innerShade); g.addColorStop(0.35, CLAM.inner); g.addColorStop(1, '#FFFDF8');
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); pathPts(ctx, lid); ctx.clip();
    [[CLAM.sheenPink, -0.45, 0.75], [CLAM.sheenLilac, 0.5, 0.55], [CLAM.sheenMint, 0.0, 0.2]].forEach(function (s) {
      var p = lidPt(G, th, s[1], s[2]), r = 0.34 * G.w, rg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
      rg.addColorStop(0, rgba(s[0], 0.9)); rg.addColorStop(1, rgba(s[0], 0)); ctx.fillStyle = rg; ctx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r);
    });
    ctx.lineWidth = Math.max(0.6, 0.3 * lw); ctx.strokeStyle = rgba(CLAM.shade, 0.16);   // faint rib grooves seen through the nacre
    for (var b = 1; b < NRIB; b++) { var e = lid[SHAPE.ribAt(b)]; ctx.beginPath(); ctx.moveTo(apex[0], apex[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); }
    // the shell's edge thickness round the pearly panel (warm cream band with tiny scallops)
    pathPts(ctx, lid); ctx.lineWidth = Math.max(3, 0.075 * G.w); ctx.strokeStyle = CLAM.base; ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.022 * G.w); ctx.strokeStyle = rgba(CLAM.rib, 0.9); ctx.stroke();
    if (light > 0.01) { pathPts(ctx, lid); ctx.fillStyle = rgba(PORT.lit, 0.4 * light); ctx.fill(); }
    if (k1 < 0.55) { pathPts(ctx, lid); ctx.fillStyle = rgba(CLAM.deep, 0.5 * (1 - k1 / 0.55)); ctx.fill(); }   // still tilted away: in shade
    pathPts(ctx, lid); nightVeil(ctx, night, 0.06);
    ctx.restore();
    pathPts(ctx, lid); ctx.lineWidth = lw; ctx.strokeStyle = CLAM.line; ctx.stroke();
    // the hinge ligament between the ears
    rr(ctx, -0.07 * G.w, G.hy - 0.022 * G.h, 0.14 * G.w, 0.036 * G.h, 0.018 * G.h); ctx.fillStyle = mix(CLAM.deep, CLAM.gap, 0.3); ctx.fill();
    // the face
    var fa = clamp((num(open, 0) - FACE_OPEN) / (FACE_FULL - FACE_OPEN), 0, 1);
    if (face && fa > 0) {
      var c = lidPt(G, th, 0, G.face.v), gg = lidGrow(th);
      var kf = clamp(k1 * (1 + GROW_V * gg) / (Math.sin(LIDMAX - E) * (1 + GROW_V)), 0, 1.05);
      var kx = (1 - PERSP * Math.sin(th) * G.face.v) * (1 + GROW_U * gg) / ((1 - PERSP * Math.sin(LIDMAX) * G.face.v) * (1 + GROW_U));
      ctx.save();
      ctx.globalAlpha *= fa;
      ctx.translate(c[0], c[1]); ctx.scale(kx, kf);
      var par = parityOf(face);
      if (par) {
        var pc = par === 'odd' ? COLORS.blue : COLORS.orange;
        ctx.beginPath(); ctx.arc(0, 0, 0.37 * G.face.w, 0, Math.PI * 2); ctx.lineWidth = Math.max(3, 0.04 * G.w); ctx.strokeStyle = pc.base; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 0.37 * G.face.w - 0.03 * G.w, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.01 * G.w); ctx.strokeStyle = pc.dark; ctx.stroke();
      }
      drawContent(ctx, face, { cx: 0, cy: 0, w: G.face.w, h: G.face.h }, opt);
      ctx.restore();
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

  // ================================================================ public: the clam
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var o = clamp(num(open, 0), -0.25, 1.25), th = lidAngle(o);
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1), lift = clamp(num(opt.lift, 0), 0, 1);
    var wig = clamp(num(opt.wiggle, 0), -0.5, 0.5), t = num(opt.t, 0), mood = num(opt.mood != null ? opt.mood : opt.season, 0) | 0;
    var G = geometry(w, h), lw = Math.max(1.5, 0.026 * w);
    var rim = SHAPE.pts.map(function (p) { return bowlPt(G, p[0], p[1]); });
    var lid = SHAPE.pts.map(function (p) { return lidPt(G, th, p[0], p[1]); });
    var B = bandPts(G, rim), outer = th < E;
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (wig) { ctx.translate(0, h / 2); ctx.rotate(wig); ctx.translate(0, -h / 2); }
    if (squash > 0.001) { var ky = 1 - 0.5 * squash, kq = 1 + 0.42 * squash; ctx.translate(0, h / 2); ctx.scale(kq, ky); ctx.translate(0, -h / 2); }
    // ---- contact shadow on the ledge (shrinks while the clam is in the air)
    if (opt.shadow !== false) {
      ell(ctx, 0.02 * w, h / 2 - 0.005 * h, 0.47 * w * (1 - 0.35 * lift), 0.05 * h * (1 - 0.3 * lift), 0);
      ctx.fillStyle = 'rgba(36,56,74,' + (0.2 * (1 - 0.55 * lift)).toFixed(3) + ')'; ctx.fill();
    }
    // ---- halos + rim glow behind the shell
    var topY = Math.min(G.closedTop, lid[Math.round((SHAPE.a0 + SHAPE.a1) / 2)][1]), cy = (topY + h / 2) / 2, ry = (h / 2 - topY) / 2;
    if (glow > 0.01) halo(ctx, 0, cy, 0.68 * w, ry + 0.2 * h, HINT, glow);
    if (light > 0.01) halo(ctx, 0, cy, 0.7 * w, ry + 0.2 * h, GOLDGLOW, 0.95 * light);
    if (light > 0.01 || glow > 0.01) {
      var rc = light >= glow ? GOLDGLOW : HINTRIM, ra = Math.max(light, glow);
      [[0.11, 0.45], [0.06, 0.9]].forEach(function (L) {
        ctx.lineWidth = L[0] * w; ctx.strokeStyle = rgba(rc, L[1] * ra);
        bandPath(ctx, B); ctx.stroke(); pathPts(ctx, rim); ctx.stroke(); pathPts(ctx, lid); ctx.stroke();
      });
    }
    // ---- the shell, back to front
    if (!outer) paintLidInner(ctx, G, lid, th, lw, night, light, face, o, opt);
    paintBand(ctx, G, B, lw, night);
    paintBowlInside(ctx, G, rim, th, lw, night);
    if (outer) {
      paintLidOuter(ctx, G, lid, th, lw, night);
      // a peek: the glint of the pearl in the dark gap
      var mi = Math.round((SHAPE.a0 + SHAPE.a1) / 2), gap = rim[mi][1] - lid[mi][1];
      if (o > 0.03 && gap > 0.03 * h) {
        var gy = lid[mi][1] + 0.03 * h + 0.45 * (gap - 0.03 * h), gr = Math.min(0.075 * w, 0.42 * gap), tw = 0.75 + 0.25 * Math.sin(t * 7);
        sparkle4(ctx, 0.1 * w, gy, gr * tw, 0.2); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
        ctx.beginPath(); ctx.arc(0.1 * w, gy, gr * 0.25, 0, Math.PI * 2); ctx.fillStyle = rgba(HINT, 0.9); ctx.fill();
      }
    }
    // ---- match light: twinkles round the lit clam
    if (light > 0.01) {
      var sp = [[-0.5, 0.3], [0.5, 0.15], [-0.36, -0.1], [0.4, 0.42]];
      for (var q = 0; q < sp.length; q++) {
        var tw2 = 0.5 + 0.5 * Math.sin(t * 5 + q * 2.1 + num(opt.seed, 0));
        var sy = q === 2 ? topY + 0.06 * h : h / 2 - (h / 2 - topY) * (1 - sp[q][1]) ;
        sparkle4(ctx, sp[q][0] * w, sy, (0.045 + 0.035 * tw2) * w * light, 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * light).toFixed(3) + ')'; ctx.fill();
      }
    }
    ctx.restore();
    // ---- the anemone on the ledge at the lower right (not squashed, not shivering)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, G.fern.x, G.fern.y, G.fern.size, bloom, mood, opt.fern || (face && face.color), t);
      ctx.restore();
    }
  }

  // the face alone on a pearly shell tile (Talk-time pictures, title)
  function paintTile(ctx, w, h, parity) {
    var r = 0.16 * w, lw = Math.max(1.6, 0.026 * w);
    rr(ctx, -w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, r);
    var g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, CLAM.light); g.addColorStop(0.5, CLAM.base); g.addColorStop(1, mix(CLAM.base, CLAM.rib, 0.6));
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = CLAM.line; ctx.stroke();
    var ins = 0.075 * w, pw = w - 2 * ins, ph = h - 2 * ins;
    rr(ctx, -pw / 2, -ph / 2, pw, ph, r * 0.7);
    var pg = ctx.createLinearGradient(0, ph / 2, 0, -ph / 2); pg.addColorStop(0, CLAM.innerShade); pg.addColorStop(0.4, CLAM.inner); pg.addColorStop(1, '#FFFDF8');
    ctx.fillStyle = pg; ctx.fill();
    ctx.save(); ctx.clip();
    [[CLAM.sheenPink, -0.3, -0.3], [CLAM.sheenLilac, 0.35, -0.1], [CLAM.sheenMint, 0, 0.38]].forEach(function (s) {
      var rg = ctx.createRadialGradient(s[1] * w, s[2] * h, 0, s[1] * w, s[2] * h, 0.42 * w);
      rg.addColorStop(0, rgba(s[0], 0.85)); rg.addColorStop(1, rgba(s[0], 0)); ctx.fillStyle = rg; ctx.fillRect(-w / 2, -h / 2, w, h);
    });
    ctx.restore();
    rr(ctx, -pw / 2, -ph / 2, pw, ph, r * 0.7); ctx.lineWidth = Math.max(1, 0.012 * w); ctx.strokeStyle = PORT.line; ctx.stroke();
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
    var bw = w * (opt.plain ? 0.94 : 0.64), bh = h * (opt.plain ? 0.94 : 0.64);
    drawContent(ctx, face, { cx: 0, cy: 0, w: bw, h: bh }, opt);
    ctx.restore();
  }

  // ================================================================ the sea anemone (bloom)
  function drawAnemone(ctx, size, colour, b, t) {
    b = clamp(num(b, 0), 0, 1.3); if (b < 0.01) return;
    size = Math.max(4, num(size, 60));
    t = num(t, (typeof Date !== 'undefined' ? Date.now() / 1000 : 0));
    var c = (COLORS[colour] || isHex(colour)) ? col(colour) : COLORS.pink;
    var e = 1 - Math.pow(1 - Math.min(1, b), 2.2), over = Math.max(0, b - 1), pop = over > 0 ? Math.sin(over / 0.2 * Math.PI) * 0.1 : 0;
    var Hs = size * (0.04 + 0.15 * e), cw = size * 0.12 * (0.55 + 0.45 * e), lw = Math.max(1, 0.022 * size);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ell(ctx, 0.01 * size, 0.01 * size, 0.2 * size, 0.03 * size, 0); ctx.fillStyle = 'rgba(36,56,74,0.2)'; ctx.fill();
    // the column (a soft stalk, flaring at its foot and its top)
    ctx.beginPath(); ctx.moveTo(-cw * 1.15, 0.012 * size);
    ctx.quadraticCurveTo(-cw * 0.7, -Hs * 0.45, -cw * 0.95, -Hs);
    ctx.lineTo(cw * 0.95, -Hs);
    ctx.quadraticCurveTo(cw * 0.7, -Hs * 0.45, cw * 1.15, 0.012 * size); ctx.closePath();
    var g = ctx.createLinearGradient(-cw, 0, cw, 0); g.addColorStop(0, FERN.dark); g.addColorStop(0.35, FERN.light); g.addColorStop(1, FERN.base);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = mix(SEAINK, FERN.dark, 0.4); ctx.stroke();
    ctx.lineWidth = Math.max(0.6, 0.4 * lw); ctx.strokeStyle = rgba(FERN.dark, 0.6);
    [-0.4, 0.15, 0.6].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x * cw, -0.1 * Hs); ctx.lineTo(x * cw * 0.9, -0.85 * Hs); ctx.stroke(); });
    // tentacles: back row then front row, waving
    var n = 9, Lt0 = size * (0.14 + 0.32 * e) * (1 + pop), tw = Math.max(1.6, 0.05 * size * (0.6 + 0.4 * e));
    function tentacle(i, back) {
      var u = n > 1 ? i / (n - 1) : 0.5, a = (-1.35 + 2.7 * u) * (back ? 0.8 : 1), L = Lt0 * (1 - 0.3 * Math.abs(a)) * (back ? 0.85 : 1);
      var wv = Math.sin(t * 2.1 + i * 0.9 + (back ? 1.7 : 0)) * 0.32, x0 = Math.sin(a) * cw * 0.8, y0 = -Hs - 0.02 * size;
      var dx = Math.sin(a + wv * 0.6), dy = -Math.cos(a + wv * 0.6);
      var x1 = x0 + dx * L, y1 = y0 + dy * L, mx = x0 + Math.sin(a - wv) * L * 0.55, my = y0 - Math.cos(a - wv) * L * 0.55;
      var tc = back ? mix(c.base, FERN.dark, 0.25) : c.base, body = back ? mix(FERN.base, FERN.dark, 0.25) : FERN.base;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
      ctx.lineWidth = tw + 2 * lw; ctx.strokeStyle = mix(SEAINK, FERN.dark, 0.45); ctx.stroke();
      ctx.lineWidth = tw; ctx.strokeStyle = body; ctx.stroke();
      // the coloured outer half
      var hx = (mx + x1) / 2, hy = (my + y1) / 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo((hx + x1) / 2 + (mx - x0) * 0.05, (hy + y1) / 2, x1, y1);
      ctx.lineWidth = tw * 0.92; ctx.strokeStyle = tc; ctx.stroke();
      ctx.beginPath(); ctx.arc(x1, y1, tw * 0.62, 0, Math.PI * 2); ctx.fillStyle = tc; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.7 * lw) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
      ctx.beginPath(); ctx.arc(x1 - tw * 0.2, y1 - tw * 0.22, tw * 0.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    }
    for (var i = 0; i < n - 1; i++) tentacle(i + 0.5, true);
    // the oral disc
    ell(ctx, 0, -Hs - 0.01 * size, cw * 1.0, cw * 0.32, 0); ctx.fillStyle = mix(FERN.base, c.light, 0.35); ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = mix(SEAINK, FERN.dark, 0.4); ctx.stroke();
    for (var j = 0; j < n; j++) tentacle(j, false);
    // a little sparkle while it pops
    if (b > 0.6) {
      var tws = 0.5 + 0.5 * Math.sin(t * 4.2 + size * 0.05);
      sparkle4(ctx, 0.3 * size, -Hs - 0.85 * Lt0, 0.07 * size * (0.4 + 0.6 * tws), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tws).toFixed(3) + ')'; ctx.fill();
    }
    ctx.restore();
  }
  // base (x, y) = the ledge top beside the clam
  function drawFern(ctx, x, y, size, b, mood, colour, t) {
    b = clamp(num(b, 0), 0, 1.3); if (b < 0.01) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); drawAnemone(ctx, size, colour, b, t); ctx.restore();
  }

  // ================================================================ the pearl bubble (drawButterfly)
  function drawPearlBubble(ctx, colorKey, size, phase) {
    var s = Math.max(4, num(size, 40)), f = num(phase, 0), c = col(colorKey);
    var R = 0.42 * s, wob = 0.045 * Math.sin(f * 0.9), tw = 0.5 + 0.5 * Math.sin(f);
    ctx.save(); ctx.scale(1 + wob, 1 - wob);
    // the clear bubble
    var g = ctx.createRadialGradient(-0.2 * R, -0.25 * R, 0.1 * R, 0, 0, R);
    g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(0.75, 'rgba(215,245,250,0.16)'); g.addColorStop(1, 'rgba(200,240,248,0.5)');
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.9, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.09 * R); ctx.strokeStyle = rgba(c.light, 0.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.06 * R); ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.stroke();
    ctx.lineWidth = Math.max(0.6, 0.025 * R); ctx.strokeStyle = 'rgba(70,130,150,0.55)'; ctx.beginPath(); ctx.arc(0, 0, R * 1.03, 0, Math.PI * 2); ctx.stroke();
    // the pearl
    var pr = 0.46 * R, py = 0.1 * R;
    ell(ctx, 0.05 * R, py + 0.9 * pr, 0.7 * pr, 0.18 * pr, 0); ctx.fillStyle = 'rgba(70,90,110,0.18)'; ctx.fill();
    var pg = ctx.createRadialGradient(-0.35 * pr, py - 0.4 * pr, 0.05 * pr, 0, py, pr);
    pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(0.55, CLAM.pearl); pg.addColorStop(1, CLAM.pearlShade);
    ctx.beginPath(); ctx.arc(0, py, pr, 0, Math.PI * 2); ctx.fillStyle = pg; ctx.fill();
    ctx.lineWidth = Math.max(0.8, 0.07 * pr); ctx.strokeStyle = 'rgba(150,130,125,0.7)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, py, 0.7 * pr, Math.PI * 0.2, Math.PI * 0.75); ctx.lineWidth = Math.max(0.8, 0.16 * pr); ctx.strokeStyle = rgba(CLAM.sheenPink, 0.95); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, py, 0.7 * pr, Math.PI * 0.8, Math.PI * 1.1); ctx.strokeStyle = rgba(CLAM.sheenMint, 0.95); ctx.stroke();
    ell(ctx, -0.36 * pr, py - 0.38 * pr, 0.26 * pr, 0.16 * pr, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
    // the bubble's highlights
    ctx.beginPath(); ctx.arc(0, 0, 0.78 * R, Math.PI * 1.08, Math.PI * 1.42); ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, 0.1 * R); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0.52 * R, 0.46 * R, Math.max(0.8, 0.06 * R), 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    sparkle4(ctx, 0.66 * R, -0.66 * R, 0.3 * R * (0.4 + 0.6 * tw), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tw).toFixed(3) + ')'; ctx.fill();
    ctx.restore();
  }

  // ================================================================ public: the reef wall
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function firstHex() { for (var i = 0; i < arguments.length; i++) if (isHex(arguments[i])) return arguments[i]; return null; }
  function siteCols(tree, mood) {
    tree = tree || {};
    var base, dark, src = firstHex(tree.frame, tree.rock, tree.bark), srcD = firstHex(tree.frameDark, tree.rockDark, tree.barkDark);
    var keyed = typeof tree.frame === 'string' && !isHex(tree.frame) ? tree.frame : typeof tree.rock === 'string' && !isHex(tree.rock) ? tree.rock :
      typeof tree.bark === 'string' && !isHex(tree.bark) ? tree.bark : null;
    if (src) {   // the world's colour only TINTS the sandstone (the reef stays calm whatever the world picks)
      base = mix(src, ROCK0, 0.88); dark = srcD ? mix(srcD, ROCKS.sandstone[1], 0.85) : mix(base, '#5E5446', 0.35);
    } else if (keyed != null) { var p = pick(keyed, ROCKS, ROCKS.sandstone); base = p[0]; dark = p[1] || mix(base, '#5E5446', 0.35); }
    else { var keys = Object.keys(ROCKS), kk = keys[Math.abs(num(tree.seed, 0) | 0) % keys.length]; base = ROCKS[kk][0]; dark = ROCKS[kk][1]; }
    var se = clamp(num(mood, 0) | 0, 0, 3), mt = MOOD_TINT[se];
    base = mix(base, mt[0], mt[1]); dark = mix(dark, mt[0], mt[1] * 0.8);
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var railSrc = firstHex(tree.rail, tree.ledge), railDSrc = firstHex(tree.railDark, tree.ledgeDark);
    var rail = mix(railSrc ? mix(railSrc, LEDGE.base, 0.85) : LEDGE.base, mt[0], mt[1]);
    var railDark = mix(railDSrc ? mix(railDSrc, LEDGE.dark, 0.8) : LEDGE.dark, mt[0], mt[1] * 0.8);
    var flag = isHex(tree.flag) ? mix(tree.flag, '#F3E6D8', 0.6) : isPastel(tree.flower) ? tree.flower : null;
    var tint = function (cc, k) { return mix(cc, mt[0], mt[1] * (k == null ? 1 : k)); };
    var crest = CREST.map(function (cc) { return tint(cc, 0.8); }), crestDark = CREST_DARK.map(function (cc) { return tint(cc, 0.6); });
    if (flag) crest[0] = tint(mix(flag, crest[0], 0.4), 0.8);
    var T = {
      frame: base, frameLight: mix(base, '#FFFFFF', 0.3), frameDark: mix(base, dark, 0.55), dark: dark,
      rail: rail, railTop: mix(rail, '#FFFFFF', 0.4), railDark: railDark, railGrid: mix(rail, railDark, 0.45),
      pylon: mix(base, dark, 0.28), pylonLight: mix(base, '#FFFFFF', 0.22), pylonDark: mix(base, dark, 0.7),
      line: mix(SEAINK, dark, se === 3 ? 0.1 : 0.3), paper: WALLS[se][0], accent: WALLS[se][1], flag: flag, pad: PADGLOW,
      crest: crest, crestDark: crestDark, knob: tint(LEDGE.knob, 0.8), moss: tint(LEDGE.moss, 0.7), mossDark: tint(LEDGE.mossDark, 0.7), mossTip: tint(LEDGE.mossTip, 0.7),
      sand: tint(SAND.base, 0.8), sandDark: tint(SAND.dark, 0.8), sandLight: tint(SAND.light, 0.8),
      kind: kind, seed: num(tree.seed, 1) >>> 0, season: se, mood: se
    };
    // old names (tests / shared code)
    T.wall = T.frame; T.wallLight = T.frameLight; T.wallDark = T.frameDark; T.ledge = T.rail; T.ledgeTop = T.railTop; T.ledgeDark = T.railDark;
    T.pillar = T.pylon; T.pillarLight = T.pylonLight;
    return T;
  }
  function inferPods(R, row, idx, rect) {
    if (row.pods) return row.pods;
    if (rect && Array.isArray(rect.pods) && Array.isArray(rect.pods[idx])) return rect.pods[idx].filter(function (x) { return isFinite(+x); }).map(Number);
    // the world's grid: clams start at x + pad, gap = max(18, 0.16·cw)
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
    R.lift = 0;                                                            // the ledge top IS row.y (clams rest on it)
    R.th = num(rect.railH, 0) > 2 ? num(rect.railH, 0) : Math.max(7, 0.13 * R.cw);   // the ledge's front face
    R.back = 0.045 * R.cw; R.front = 0.015 * R.cw;                          // the top plane: row.y − back … row.y + front
    R.drip = 0.065 * R.cw;                                                 // sea moss hanging under the ledge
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
    // the wall top and the coral crest band (roofH) above rect.y
    R.aTop = R.y - R.roofH; R.aBot = R.y - 0.24 * R.roofH;
    R.wallTop = R.y - 0.5 * R.roofH;
    R.crestH = 1.2 * R.roofH + 0.12 * R.cw;
    R.crestTop = R.wallTop - R.crestH - 0.04 * R.cw;
    return R;
  }
  function pillarSpec(R, side) {   // rock buttress [outer x, inner x]; the inner edge never reaches a clam (clams start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(14, 0.85 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, wd: wd, top: R.wallTop };
  }
  // a lumpy rounded blob (boulder / coral head)
  function blobPath(ctx, cx, cy, rx, ry, q, n, jit) {
    n = n || 9; jit = jit == null ? 0.08 : jit;
    var P = [];
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, k = 1 + (q() - 0.5) * 2 * jit; P.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    ctx.beginPath(); ctx.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2);
    for (var j = 0; j < n; j++) { var A = P[j], Bp = P[(j + 1) % n]; ctx.quadraticCurveTo(A[0], A[1], (A[0] + Bp[0]) / 2, (A[1] + Bp[1]) / 2); }
    ctx.closePath();
  }
  function wallPath(ctx, x0, x1, top, bot, cw, seed) {
    var q = rng(seed), n = Math.max(3, Math.round((x1 - x0) / (1.05 * cw))), flare = 0.12 * cw;
    ctx.beginPath(); ctx.moveTo(x0 - flare, bot);
    ctx.bezierCurveTo(x0 - 0.02 * cw, bot - 0.25 * (bot - top), x0 - 0.06 * cw, top + 0.35 * cw, x0 + 0.05 * cw, top + 0.12 * cw);
    for (var i = 0; i < n; i++) {
      var xa = x0 + 0.05 * cw + (x1 - x0 - 0.1 * cw) * i / n, xb = x0 + 0.05 * cw + (x1 - x0 - 0.1 * cw) * (i + 1) / n;
      var pk = top - (0.04 + 0.1 * q()) * cw, yb = i === n - 1 ? top + 0.12 * cw : top + (0.02 + 0.05 * q()) * cw;
      ctx.bezierCurveTo(xa + 0.15 * (xb - xa), pk, xb - 0.25 * (xb - xa), pk, xb, yb);
    }
    ctx.bezierCurveTo(x1 + 0.06 * cw, top + 0.35 * cw, x1 + 0.02 * cw, bot - 0.25 * (bot - top), x1 + flare, bot);
    ctx.closePath();
  }
  function pock(ctx, x, y, r, T) {   // a little hole in the rock with a lit lower lip
    ell(ctx, x, y, r, 0.7 * r, 0); ctx.fillStyle = rgba(T.dark, 0.45); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + 0.15 * r, r * 1.05, 0.7 * r, 0, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = Math.max(0.6, 0.3 * r); ctx.strokeStyle = rgba(T.frameLight, 0.8); ctx.stroke();
  }
  function barnacle(ctx, x, y, r, T) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = mix(T.frameLight, '#FFFFFF', 0.3); ctx.fill();
    ctx.lineWidth = Math.max(0.5, 0.25 * r); ctx.strokeStyle = rgba(T.dark, 0.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 0.38 * r, 0, Math.PI * 2); ctx.fillStyle = rgba(T.dark, 0.6); ctx.fill();
  }
  function tubeSponge(ctx, x, yb, hgt, wd, c, cd, line, lw, q) {
    var n = 3;
    for (var i = 0; i < n; i++) {
      var hx = x + (i - 1) * wd * 0.95, hh = hgt * (i === 1 ? 1 : 0.62 + 0.2 * q()), tl = (i - 1) * 0.12;
      ctx.save(); ctx.translate(hx, yb); ctx.rotate(tl);
      rr(ctx, -wd / 2, -hh, wd, hh + 1, wd * 0.45); ctx.fillStyle = i === 1 ? c : mix(c, cd, 0.25); ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = line; ctx.stroke();
      ell(ctx, 0, -hh + 0.1 * wd, 0.36 * wd, 0.14 * wd, 0); ctx.fillStyle = cd; ctx.fill();
      ctx.restore();
    }
  }
  function brainCoral(ctx, x, yb, r, c, cd, line, lw) {   // a lumpy round dome with meandering grooves (no ridges fanning out)
    var q = rng(Math.round(r * 13) + 7);
    blobPath(ctx, x, yb - 0.5 * r, r, 0.62 * r, q, 10, 0.06);
    ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.6 * lw); ctx.strokeStyle = line; ctx.stroke();
    ctx.save(); blobPath(ctx, x, yb - 0.5 * r, r, 0.62 * r, rng(Math.round(r * 13) + 7), 10, 0.06); ctx.clip();
    ctx.lineWidth = Math.max(0.6, 0.08 * r); ctx.strokeStyle = rgba(cd, 0.75);
    for (var k = 0; k < 4; k++) {
      var px = x - 0.8 * r + q() * 1.6 * r, py = yb - (0.2 + 0.7 * q()) * r, a = q() * 6.28;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (var s2 = 0; s2 < 5; s2++) { a += (q() - 0.5) * 2.4; var nx = px + Math.cos(a) * 0.22 * r, ny = py + Math.sin(a) * 0.16 * r; ctx.quadraticCurveTo((px + nx) / 2 + Math.sin(a) * 0.08 * r, (py + ny) / 2, nx, ny); px = nx; py = ny; }
      ctx.stroke();
    }
    ell(ctx, x - 0.35 * r, yb - 0.85 * r, 0.25 * r, 0.1 * r, -0.3); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    ctx.restore();
  }
  function seagrass(ctx, x, yb, hgt, c, cd, sway, lw) {
    for (var i = 0; i < 4; i++) {
      var dx = (i - 1.5) * 0.12 * hgt, hh = hgt * (0.7 + 0.1 * ((i * 7) % 4)), bend = sway + (i - 1.5) * 0.12;
      ctx.beginPath(); ctx.moveTo(x + dx - 0.035 * hgt, yb);
      ctx.quadraticCurveTo(x + dx + bend * hh * 0.4, yb - hh * 0.55, x + dx + bend * hh, yb - hh);
      ctx.quadraticCurveTo(x + dx + bend * hh * 0.4 + 0.07 * hgt, yb - hh * 0.5, x + dx + 0.035 * hgt, yb);
      ctx.closePath(); ctx.fillStyle = i % 2 ? c : mix(c, cd, 0.3); ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.45 * lw); ctx.strokeStyle = cd; ctx.stroke();
    }
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = clamp(R.cw / 46, 1.5, 3), cw = R.cw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var last = R.rows.length ? Math.max.apply(null, R.rows.map(function (r) { return r.y; })) : R.y + 0.6 * R.h;
    var wx0 = PL.x0 + 0.15 * PL.wd, wx1 = PR.x1 - 0.15 * PR.wd, wtop = R.wallTop, wbot = R.ground + 1;
    // ---- 1. the wall: a big rounded sandstone rock
    wallPath(ctx, wx0, wx1, wtop, wbot, cw, T.seed + 5);
    var fg = ctx.createLinearGradient(0, wtop - 0.1 * cw, 0, wbot);
    fg.addColorStop(0, T.frameLight); fg.addColorStop(0.18, T.frame); fg.addColorStop(1, T.frameDark);
    ctx.fillStyle = fg; ctx.fill();
    ctx.save(); wallPath(ctx, wx0, wx1, wtop, wbot, cw, T.seed + 5); ctx.clip();
    var W = wx1 - wx0, H = wbot - wtop, i;
    for (i = 0; i < Math.round(W * H / (cw * cw) * 1.4) + 6; i++) {   // big soft blotches (low contrast)
      var bx = wx0 + q() * W, by = wtop + q() * H, br = (0.25 + 0.45 * q()) * cw;
      blobPath(ctx, bx, by, br, br * (0.5 + 0.3 * q()), q, 8, 0.15); ctx.fillStyle = q() < 0.5 ? rgba(T.dark, 0.1) : rgba('#FFFFFF', 0.1); ctx.fill();
    }
    ctx.lineWidth = Math.max(1, 0.012 * cw); ctx.strokeStyle = rgba(T.dark, 0.16);   // gentle strata
    for (var sy = wtop + 0.35 * cw; sy < wbot; sy += (0.38 + 0.2 * q()) * cw) {
      ctx.beginPath(); ctx.moveTo(wx0, sy);
      for (var sx = wx0; sx < wx1; sx += 0.5 * cw) ctx.quadraticCurveTo(sx + 0.25 * cw, sy + (q() - 0.5) * 0.08 * cw, sx + 0.5 * cw, sy + (q() - 0.5) * 0.04 * cw);
      ctx.stroke();
    }
    for (i = 0; i < Math.round(W * H / (cw * cw) * 2.2); i++) pock(ctx, wx0 + q() * W, wtop + 0.1 * cw + q() * H, (0.012 + 0.018 * q()) * cw, T);
    for (i = 0; i < 10; i++) {   // barnacle clusters near the sides
      var side = i % 2 ? -1 : 1, bxx = side < 0 ? wx0 + (0.1 + 0.25 * q()) * cw : wx1 - (0.1 + 0.25 * q()) * cw, byy = wtop + 0.3 * cw + q() * H * 0.8;
      for (var k = 0; k < 3; k++) barnacle(ctx, bxx + (q() - 0.5) * 0.09 * cw, byy + (q() - 0.5) * 0.06 * cw, (0.012 + 0.01 * q()) * cw, T);
    }
    // the top catches the light from the surface
    var tg = ctx.createLinearGradient(0, wtop - 0.15 * cw, 0, wtop + 0.4 * cw);
    tg.addColorStop(0, 'rgba(255,255,250,0.4)'); tg.addColorStop(1, 'rgba(255,255,250,0)');
    ctx.fillStyle = tg; ctx.fillRect(wx0 - cw, wtop - 0.3 * cw, W + 2 * cw, 0.7 * cw);
    ctx.restore();
    wallPath(ctx, wx0, wx1, wtop, wbot, cw, T.seed + 5); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 2. portrait: a calm lower reef fills a tall empty wall under the lowest ledge (nothing clam-like)
    var ix0 = PL.inner + 0.2 * R.pad, ix1 = PR.inner - 0.2 * R.pad;
    if (R.rows.length) {
      var ledgeBot = last + R.front + R.th + R.drip, room = R.ground - ledgeBot;
      if (room > 0.55 * cw) {
        var lq = rng(T.seed * 131 + 7), top2 = ledgeBot + 0.12 * cw;
        // a band of big low-contrast boulders along the foot
        var nb = Math.max(3, Math.round((ix1 - ix0) / (0.7 * cw)));
        for (i = 0; i < nb; i++) {
          var bxc = ix0 + (ix1 - ix0) * (i + 0.5) / nb + (lq() - 0.5) * 0.15 * cw, brx = (ix1 - ix0) / nb * (0.62 + 0.15 * lq()), bry = Math.min(0.45 * room, brx * (0.7 + 0.2 * lq()));
          blobPath(ctx, bxc, R.ground - bry * 0.55, brx, bry, lq, 10, 0.07);
          var bg = ctx.createLinearGradient(0, R.ground - 1.5 * bry, 0, R.ground); bg.addColorStop(0, mix(T.pylonLight, T.frame, 0.4)); bg.addColorStop(1, T.pylonDark);
          ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = Math.max(1, 0.7 * lw); ctx.strokeStyle = rgba(T.line, 0.7); ctx.stroke();
        }
        // coral heads, sponges and seagrass on the rock face (small, muted)
        var nCor = Math.max(2, Math.round((ix1 - ix0) / (0.9 * cw)));
        for (i = 0; i < nCor; i++) {
          var cx2 = ix0 + (ix1 - ix0) * (i + 0.5) / nCor + (lq() - 0.5) * 0.2 * cw, cy2 = top2 + lq() * Math.max(0, room - 0.9 * cw) + 0.3 * cw, ci = (i + T.seed) % CREST.length;
          if (i % 3 === 0) brainCoral(ctx, cx2, cy2, 0.16 * cw, T.crest[ci], T.crestDark[ci], rgba(T.line, 0.7), lw);
          else if (i % 3 === 1) tubeSponge(ctx, cx2, cy2, 0.22 * cw, 0.07 * cw, T.crest[(ci + 1) % 6], T.crestDark[(ci + 1) % 6], rgba(T.line, 0.7), lw, lq);
          else seagrass(ctx, cx2, cy2, 0.3 * cw, T.moss, T.mossDark, 0.08, lw);
        }
      }
    }
    // ---- 3. the coral-rock ledges (top exactly at row.y)
    R.rows.forEach(function (row, ri) {
      var e0 = Math.max(row.e0, PL.x0 + 0.3 * PL.wd), e1 = Math.min(row.e1, PR.x1 - 0.3 * PR.wd);
      var yb = row.y - R.back, yf = row.y + R.front, th = R.th, y1 = yf + th, rq = rng(T.seed * 17 + ri * 101 + 3);
      // the ledge's shadow on the wall
      var sg = ctx.createLinearGradient(0, y1, 0, y1 + 0.22 * cw);
      sg.addColorStop(0, rgba(T.dark, 0.55)); sg.addColorStop(1, rgba(T.dark, 0));
      ctx.fillStyle = sg; ctx.fillRect(e0 + 0.05 * cw, y1, e1 - e0 - 0.1 * cw, 0.26 * cw);
      // top plane
      rr(ctx, e0 + 0.03 * cw, yb, e1 - e0 - 0.06 * cw, yf - yb + 2, Math.min(3, R.back));
      ctx.fillStyle = T.railTop; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.7); ctx.strokeStyle = T.line; ctx.stroke();
      row.pods.forEach(function (px) { ell(ctx, px, row.y, 0.42 * cw, Math.max(1.5, 0.022 * cw), 0); ctx.fillStyle = rgba(T.dark, 0.3); ctx.fill(); });
      // the front face: rounded ends, a lumpy coral-rock underside
      var nbm = Math.max(4, Math.round((e1 - e0) / (0.2 * cw)));
      function front() {
        ctx.beginPath(); ctx.moveTo(e0 + 0.06 * cw, yf);
        ctx.lineTo(e1 - 0.06 * cw, yf);
        ctx.quadraticCurveTo(e1 + 0.02 * cw, yf + 0.1 * th, e1 - 0.02 * cw, yf + 0.75 * th);
        var lq2 = rng(T.seed * 17 + ri * 101 + 9);
        for (var j = nbm; j >= 1; j--) {
          var xa = e1 - 0.02 * cw - (e1 - e0 - 0.04 * cw) * (nbm - j) / nbm, xb = e1 - 0.02 * cw - (e1 - e0 - 0.04 * cw) * (nbm - j + 1) / nbm;
          ctx.quadraticCurveTo((xa + xb) / 2, y1 + (0.05 + 0.25 * lq2()) * th, xb, yf + (0.8 + 0.12 * lq2()) * th);
        }
        ctx.quadraticCurveTo(e0 - 0.02 * cw, yf + 0.1 * th, e0 + 0.06 * cw, yf);
        ctx.closePath();
      }
      front();
      var lg = ctx.createLinearGradient(0, yf, 0, y1 + 0.2 * th);
      lg.addColorStop(0, mix(T.rail, '#FFFFFF', 0.1)); lg.addColorStop(0.5, T.rail); lg.addColorStop(1, mix(T.rail, T.railDark, 0.8));
      ctx.fillStyle = lg; ctx.fill();
      ctx.save(); front(); ctx.clip();
      for (var p2 = 0; p2 < Math.round((e1 - e0) / (0.12 * cw)); p2++) pock(ctx, e0 + rq() * (e1 - e0), yf + (0.3 + 0.55 * rq()) * th, (0.01 + 0.012 * rq()) * cw, { dark: T.railDark, frameLight: T.railTop });
      for (var kn = 0; kn < Math.round((e1 - e0) / (0.22 * cw)); kn++) {   // little coral knobs
        var kx = e0 + 0.06 * cw + rq() * (e1 - e0 - 0.12 * cw), kyy = yf + (0.35 + 0.45 * rq()) * th, kr = (0.022 + 0.018 * rq()) * cw, kc = rq() < 0.5 ? T.knob : T.crest[(kn + T.seed) % 6];
        ctx.beginPath(); ctx.arc(kx, kyy, kr, 0, Math.PI * 2); ctx.fillStyle = kc; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.4 * lw); ctx.strokeStyle = rgba(T.line, 0.55); ctx.stroke();
        ctx.beginPath(); ctx.arc(kx - 0.3 * kr, kyy - 0.35 * kr, 0.3 * kr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
      }
      ctx.restore();
      front(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      // sea moss along the front lip
      ctx.beginPath(); ctx.moveTo(e0 + 0.07 * cw, yf - 0.5);
      for (var mx = e0 + 0.07 * cw; mx < e1 - 0.07 * cw; mx += 0.06 * cw) ctx.quadraticCurveTo(mx + 0.03 * cw, yf + (0.035 + 0.04 * rq()) * cw, Math.min(e1 - 0.07 * cw, mx + 0.06 * cw), yf + 0.008 * cw);
      ctx.lineTo(e1 - 0.07 * cw, yf - 0.5); ctx.closePath();
      ctx.fillStyle = T.moss; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.45 * lw); ctx.strokeStyle = T.mossDark; ctx.stroke();
      // moss tufts hanging from the underside
      for (var tx = e0 + 0.18 * cw; tx < e1 - 0.15 * cw; tx += (0.3 + 0.2 * rq()) * cw) {
        for (var st = 0; st < 3; st++) {
          var sx0 = tx + (st - 1) * 0.025 * cw, L = R.drip * (0.45 + 0.55 * rq());
          ctx.beginPath(); ctx.moveTo(sx0, y1 - 0.25 * th); ctx.quadraticCurveTo(sx0 + (st - 1) * 0.02 * cw, y1 + 0.5 * L, sx0 + (st - 1) * 0.012 * cw, y1 + L);
          ctx.lineWidth = Math.max(1.4, 0.022 * cw); ctx.strokeStyle = st === 1 ? T.moss : T.mossDark; ctx.stroke();
          ctx.beginPath(); ctx.arc(sx0 + (st - 1) * 0.012 * cw, y1 + L, Math.max(1, 0.014 * cw), 0, Math.PI * 2); ctx.fillStyle = T.mossTip; ctx.fill();
        }
      }
      // a sponge at each end, beyond the clams
      if (row.x0 - e0 > 0.18 * cw) tubeSponge(ctx, e0 + 0.15 * cw, yb + 1, 0.17 * cw, 0.055 * cw, T.crest[1], T.crestDark[1], T.line, lw, rq);
      if (e1 - row.x1 > 0.18 * cw) tubeSponge(ctx, e1 - 0.15 * cw, yb + 1, 0.14 * cw, 0.05 * cw, T.crest[4], T.crestDark[4], T.line, lw, rq);
    });
    // ---- 4. rounded rock buttresses at the sides: stacked boulders
    [PL, PR].forEach(function (P) {
      var bq = rng(T.seed * 53 + (P.side < 0 ? 1 : 2)), y = wtop + 0.1 * cw, list = [];
      while (y < wbot - 0.5 * P.wd) {
        var hb = Math.min(P.wd * (1.25 + 0.5 * bq()), wbot + 0.1 * P.wd - y), bw = P.wd * (1.55 + 0.3 * bq());
        var cx = (P.x0 + P.x1) / 2 - P.side * 0.2 * P.wd + (bq() - 0.5) * 0.15 * P.wd;
        if (P.side < 0) cx = Math.min(cx, P.inner - bw / 2 + 0.06 * P.wd); else cx = Math.max(cx, P.inner + bw / 2 - 0.06 * P.wd);
        list.push([cx, y + hb / 2, bw / 2, hb / 2]); y += hb * 0.82;
      }
      list.forEach(function (b, bi) {
        blobPath(ctx, b[0], b[1], b[2], b[3], bq, 9, 0.07);
        var g = ctx.createLinearGradient(b[0] - b[2], b[1] - b[3], b[0] + b[2], b[1] + b[3]);
        g.addColorStop(0, T.pylonLight); g.addColorStop(0.5, T.pylon); g.addColorStop(1, T.pylonDark);
        ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
        ell(ctx, b[0] - 0.3 * b[2], b[1] - 0.45 * b[3], 0.35 * b[2], 0.14 * b[3], -0.3); ctx.fillStyle = 'rgba(255,255,250,0.35)'; ctx.fill();
        if (bi % 2 === 0) {   // a patch of moss on its shoulder
          ctx.beginPath(); ctx.ellipse(b[0] + 0.1 * b[2], b[1] - 0.82 * b[3], 0.55 * b[2], 0.2 * b[3], 0, Math.PI, 0);
          ctx.fillStyle = T.moss; ctx.fill(); ctx.lineWidth = Math.max(0.6, 0.45 * lw); ctx.strokeStyle = T.mossDark; ctx.stroke();
        }
        if (bi % 3 === 1) barnacle(ctx, b[0] + 0.3 * b[2], b[1] + 0.2 * b[3], 0.1 * b[2], T);
      });
    });
    // ---- 5. a drift of sand round the foot
    var sx0 = wx0 - 0.3 * cw, sx1 = wx1 + 0.3 * cw, sh = 0.08 * cw;
    ctx.beginPath(); ctx.moveTo(sx0, wbot + 2);
    ctx.quadraticCurveTo(sx0 + 0.25 * cw, wbot - sh, sx0 + 0.6 * cw, wbot - sh * 0.8);
    for (var s2 = sx0 + 0.6 * cw; s2 < sx1 - 0.6 * cw; s2 += 0.5 * cw) ctx.quadraticCurveTo(s2 + 0.25 * cw, wbot - sh * (0.7 + 0.5 * q()), Math.min(sx1 - 0.6 * cw, s2 + 0.5 * cw), wbot - sh * 0.8);
    ctx.quadraticCurveTo(sx1 - 0.25 * cw, wbot - sh, sx1, wbot + 2); ctx.closePath();
    var sgd = ctx.createLinearGradient(0, wbot - sh, 0, wbot + 2); sgd.addColorStop(0, T.sandLight); sgd.addColorStop(1, T.sand);
    ctx.fillStyle = sgd; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.5 * lw); ctx.strokeStyle = rgba(T.sandDark, 0.9); ctx.stroke();
    for (i = 0; i < Math.round((sx1 - sx0) / (0.3 * cw)); i++) {
      ell(ctx, sx0 + 0.4 * cw + q() * (sx1 - sx0 - 0.8 * cw), wbot - (0.01 + 0.03 * q()) * cw, (0.012 + 0.012 * q()) * cw, 0.008 * cw + 0.5, 0);
      ctx.fillStyle = rgba(T.sandDark, 0.8); ctx.fill();
    }
  }
  // ---- the live coral crest on the wall top: soft finger corals, sea fans, kelp, tube sponges, brain corals
  function crestItems(R, T) {
    var q = rng(T.seed * 31 + 7), PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var x0 = PL.x0 + 0.3 * PL.wd, x1 = PR.x1 - 0.3 * PR.wd, out = [];
    var mixes = { block: ['finger', 'finger', 'fan', 'brain', 'kelp', 'finger', 'tube'], stack: ['fan', 'fan', 'finger', 'kelp', 'fan', 'brain', 'tube'],
      spire: ['kelp', 'tube', 'kelp', 'fan', 'finger', 'kelp', 'brain'] }[T.kind] || ['finger', 'fan', 'kelp'];
    var step = clamp(0.3 * R.cw, 22, 64), n = Math.max(3, Math.round((x1 - x0) / step));
    for (var i = 0; i < n; i++) {
      var x = x0 + (x1 - x0) * (i + 0.5) / n + (q() - 0.5) * 0.3 * step, type = mixes[(i * 3 + T.seed) % mixes.length];
      var hgt = R.crestH * (type === 'brain' ? 0.32 : type === 'tube' ? 0.5 : 0.62 + 0.38 * q());
      out.push({ x: x, y: R.wallTop + 0.06 * R.cw + q() * 0.03 * R.cw, h: hgt, type: type, c: (i + T.seed) % CREST.length, ph: q() * 6.28, q: q() });
    }
    out.sort(function (a, b) { return b.h - a.h; });
    return out;
  }
  function drawCrest(ctx, R, T, t, night, items) {
    var lw = clamp(R.cw / 50, 1.3, 2.6), line = T.line;
    var dim = function (cc) { return night > 0.01 ? mix(cc, '#1E2A4A', 0.35 * night) : cc; };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    (items || crestItems(R, T)).forEach(function (it) {
      var c = dim(T.crest[it.c]), cd = dim(T.crestDark[it.c]), sway = Math.sin(t * 0.9 + it.ph) * (it.type === 'kelp' ? 0.12 : 0.05);
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.type === 'brain' || it.type === 'tube' ? 0 : sway);
      var h = it.h;
      if (it.type === 'fan') {   // a sea fan: a lacy, irregular net of branching twigs (wider than tall, never shell-like)
        var tips = [];
        ctx.strokeStyle = cd;
        (function branch(x, y, a, L, d) {
          var x2 = x + Math.sin(a) * L, y2 = y - Math.cos(a) * L;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + x2) / 2 + Math.cos(a) * 0.08 * L, (y + y2) / 2, x2, y2);
          ctx.lineWidth = Math.max(0.8, (0.07 - 0.014 * d) * h); ctx.stroke();
          if (d < 4) { branch(x2, y2, a - 0.38 - 0.1 * (d % 2), L * 0.74, d + 1); branch(x2, y2, a + 0.34 + 0.1 * (d % 2), L * 0.7, d + 1); }
          else tips.push([x2, y2]);
        })(0, 0, 0, 0.3 * h, 0);
        ctx.lineWidth = Math.max(0.6, 0.018 * h); ctx.strokeStyle = rgba(c, 0.9);
        for (var ti = 0; ti + 1 < tips.length; ti++) { ctx.beginPath(); ctx.moveTo(tips[ti][0], tips[ti][1]); ctx.lineTo(tips[ti + 1][0], tips[ti + 1][1]); ctx.stroke(); }
        tips.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, 0.03 * h), 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); });
      } else if (it.type === 'finger') {   // soft finger coral: chubby round-tipped fingers with polyps
        var F = [[-0.5, 0.75], [-0.22, 0.95], [0.08, 1], [0.34, 0.85], [0.56, 0.62]];
        F.forEach(function (f, j) {
          var a = f[0] + Math.sin(t * 1.3 + it.ph + j) * 0.04, L = f[1] * h, ex = Math.sin(a) * L, ey = -Math.cos(a) * L;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(ex * 0.3, ey * 0.6, ex, ey);
          ctx.lineWidth = 0.2 * h + 2 * lw; ctx.strokeStyle = rgba(line, 0.65); ctx.stroke();
          ctx.lineWidth = 0.2 * h; ctx.strokeStyle = j % 2 ? c : mix(c, cd, 0.2); ctx.stroke();
        });
        F.forEach(function (f, j) {
          var L = f[1] * h; ctx.fillStyle = rgba('#FFFFFF', 0.65);
          for (var k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(Math.sin(f[0]) * L * k / 3.4, -Math.cos(f[0]) * L * k / 3.4, Math.max(0.8, 0.025 * h), 0, Math.PI * 2); ctx.fill(); }
        });
      } else if (it.type === 'kelp') {
        seagrass(ctx, 0, 0, h, dim(T.moss), dim(T.mossDark), 0, lw);
      } else if (it.type === 'tube') {
        tubeSponge(ctx, 0, 0, h, 0.2 * h, c, cd, rgba(line, 0.8), lw, rng(Math.round(it.q * 1000) + 1));
      } else {
        brainCoral(ctx, 0, 0.02 * h, 0.9 * h, c, cd, rgba(line, 0.8), lw);
      }
      ctx.restore();
    });
    ctx.restore();
  }
  function drawPolyps(ctx, R, T, t, items) {   // night: softly glowing polyps on the crest and the ledges
    var q = rng(T.seed * 97 + 5), pts = [];
    items.forEach(function (it) { if (it.type !== 'brain') pts.push([it.x + (q() - 0.5) * 0.4 * it.h, it.y - (0.4 + 0.5 * q()) * it.h]); });
    R.rows.forEach(function (row) { for (var i = 0; i < 4; i++) pts.push([row.e0 + q() * (row.e1 - row.e0), row.y + R.front + (0.3 + 0.5 * q()) * R.th]); });
    pts.forEach(function (p, i) {
      var a = 0.45 + 0.55 * Math.max(0, Math.sin(t * (1.1 + 0.3 * (i % 4)) + i * 1.9)), r = (0.06 + 0.03 * (i % 3)) * R.cw, c = LIGHTS[i % LIGHTS.length];
      var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
      g.addColorStop(0, rgba('#FFFFFF', 0.9 * a)); g.addColorStop(0.3, rgba(c, 0.75 * a)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r);
    });
  }
  function siteBounds(R) {
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var x0 = Math.min(R.x - 0.6 * R.pad, PL.x0 - 0.45 * R.cw), x1 = Math.max(R.x + R.w + 0.6 * R.pad, PR.x1 + 0.45 * R.cw);
    R.rows.forEach(function (r) { x0 = Math.min(x0, r.e0); x1 = Math.max(x1, r.e1); });
    var top = R.crestTop - 0.1 * R.cw - 12;
    var bx = Math.floor(x0 - 12), by = Math.floor(top);
    var bot = R.ground + 10;
    R.rows.forEach(function (r) { bot = Math.max(bot, r.y + R.front + R.th + R.drip + 0.24 * R.cw + 4); });
    return { x: bx, y: by, w: Math.ceil(x1 + 12 - bx), h: Math.ceil(bot - by) };
  }
  function paintSiteAt(c, R, T, night) {
    var Bd = siteBounds(R);
    c.save(); c.translate(-Bd.x, -Bd.y); paintSite(c, R, T); c.restore();
    if (night) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(30,42,74,0.5)'; c.fillRect(0, 0, Bd.w, Bd.h); c.restore(); }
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
  // the clams' bottom line of a row = the ledge top (flat)
  function vineY(row, x, t, i, sway) { return row ? num(row.y, 0) : 0; }
  function railY(row, cw) { return row ? num(row.y, 0) : 0; }
  function drawPad(ctx, x, y, w, opt) {   // a soft contact shadow on the ledge top under a clam
    opt = opt || {};
    x = num(x, 0); y = num(y, 0); w = Math.max(8, num(w, 120));
    var lt = clamp(num(opt.light, 0), 0, 1);
    ctx.save();
    if (lt > 0.01) {
      var g = ctx.createRadialGradient(x, y, 0.05 * w, x, y, 0.55 * w);
      g.addColorStop(0, rgba(GOLDGLOW, 0.45 * lt)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ell(ctx, x, y, 0.55 * w, 0.1 * w, 0); ctx.fill();
    }
    ell(ctx, x, y, 0.42 * w, Math.max(1.5, 0.025 * w), 0); ctx.fillStyle = 'rgba(36,56,74,0.2)'; ctx.fill();
    ctx.restore();
  }
  var crestCache = { key: null, items: null };
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var mood = clamp(num(opt.mood != null ? opt.mood : opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, mood);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1), t = num(opt.t, 0);
    var key = ['s', T.frame, T.dark, T.rail, T.flag, T.kind, T.seed, mood, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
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
        ctx.fillStyle = rgba('#1E2A4A', 0.32 * night); ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
      }
    }
    // live: the swaying crest (+ night polyps)
    var ck = key + '|c';
    if (crestCache.key !== ck) { crestCache.key = ck; crestCache.items = crestItems(R, T); }
    drawCrest(ctx, R, T, t, night, crestCache.items);
    if (mood === 3 || night > 0.5) drawPolyps(ctx, R, T, t, crestCache.items);
    if (light > 0.01) {   // cheer: a warm pearl-gold glow over the reef
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF4CC', 0.3 * light)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ the cheer streamer: bubbles and little shells
  function miniShell(ctx, s, c) {
    var cd = mix(c, SEAINK, 0.4);
    ctx.beginPath(); ctx.moveTo(0, 0.3 * s);
    for (var i = 0; i <= 12; i++) { var a = -1 + 2 * i / 12, r = 0.62 * s * (1 + 0.05 * Math.sin(Math.PI * ((i / 2) % 1))); ctx.lineTo(Math.sin(a) * r, 0.3 * s - Math.cos(a) * r); }
    ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.07 * s); ctx.strokeStyle = cd; ctx.stroke();
    ctx.lineWidth = Math.max(0.5, 0.04 * s); ctx.strokeStyle = rgba(cd, 0.6);
    for (var k = -2; k <= 2; k++) { var a2 = k * 0.36; ctx.beginPath(); ctx.moveTo(0, 0.3 * s); ctx.lineTo(Math.sin(a2) * 0.55 * s, 0.3 * s - Math.cos(a2) * 0.55 * s); ctx.stroke(); }
  }
  function drawGarland(ctx, x0, y0, x1, y1, t) {
    x0 = num(x0, 0); y0 = num(y0, 0); x1 = num(x1, x0 + 100); y1 = num(y1, y0); t = num(t, 0);
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), sag = len * (0.07 + 0.01 * Math.sin(t * 1.4));
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    var fs = clamp(len / 16, 9, 26), n = Math.max(3, Math.floor(len / (fs * 1.25)));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = Math.max(2.4, fs * 0.18); ctx.strokeStyle = WOOD.ropeDark; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, fs * 0.09); ctx.strokeStyle = WOOD.rope; ctx.stroke();
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, a = 1 - u;
      var px = a * a * x0 + 2 * a * u * mx + u * u * x1, py = a * a * y0 + 2 * a * u * my + u * u * y1;
      var sw = Math.sin(t * 2.6 + i * 0.9) * 0.18, bob = Math.sin(t * 2 + i * 1.3) * fs * 0.08;
      ctx.save(); ctx.translate(px, py + bob); ctx.rotate(sw);
      if (i % 2) {   // a bubble on a short thread
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, fs * 0.25); ctx.lineWidth = Math.max(0.8, fs * 0.05); ctx.strokeStyle = WOOD.ropeDark; ctx.stroke();
        var br = fs * 0.34, by = fs * 0.25 + br;
        ctx.beginPath(); ctx.arc(0, by, br, 0, Math.PI * 2); ctx.fillStyle = 'rgba(215,245,250,0.4)'; ctx.fill();
        ctx.lineWidth = Math.max(1, fs * 0.06); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
        ctx.lineWidth = Math.max(0.6, fs * 0.025); ctx.strokeStyle = 'rgba(70,130,150,0.6)'; ctx.beginPath(); ctx.arc(0, by, br * 1.04, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, by, br * 0.68, Math.PI * 1.1, Math.PI * 1.45); ctx.lineWidth = Math.max(1, fs * 0.07); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
      } else {
        ctx.translate(0, fs * 0.1); miniShell(ctx, fs * 0.75, BUNTING[(i / 2) % BUNTING.length]);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  SC.ClamArt = {
    YELLOW_LINE: YELLOW_LINE, NAVY: NAVY, COCOA: COCOA, SEAINK: SEAINK,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, OLD_THINGS: OLD_THINGS, CLAM: CLAM, CARD: CARD, HULL: HULL, PORT: PORT, STONE: STONE, GEODE: GEODE, UNDER: UNDER,
    AMBER: AMBER, GOLDGLOW: GOLDGLOW, HINT: HINT, FERN: FERN, STICK: STICK, SPROUT_STAR: SPROUT_STAR, PADGLOW: PADGLOW, LIGHTS: LIGHTS,
    ROCKS: ROCKS, GINGERS: GINGERS, STEELS: STEELS, BARKS: BARKS, LEDGE: LEDGE, WAFER: WAFER, SAND: SAND, CREST: CREST, CREST_DARK: CREST_DARK, WALLS: WALLS,
    KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, CABLE: CABLE, MOSS: MOSS, GOLD: GOLD, INK: INK, STEM: STEM,
    DOT_LAYOUTS: DOTS, MOODS: MOODS, SEASONS: MOODS, FACE_OPEN: FACE_OPEN, FACE_FULL: FACE_FULL, LID_MAX: LIDMAX, CAMERA: E,
    drawLeaf: drawLeaf, drawClam: drawLeaf, drawCard: drawLeaf, drawPod: drawLeaf, drawStone: drawLeaf, drawFace: drawFace,
    drawTree: drawTree, drawReef: drawTree, drawShop: drawTree, drawStation: drawTree, drawSite: drawTree,
    drawThing: drawThing, drawButterfly: drawPearlBubble, drawPearl: drawPearlBubble, drawBubble: drawPearlBubble, drawSweet: drawPearlBubble,
    drawSparkle: drawPearlBubble, drawDragonfly: drawPearlBubble,
    drawGarland: drawGarland, drawStreamer: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawAnemone: drawAnemone, drawLollipop: drawAnemone, drawFern: drawFern, drawSprout: drawFern, drawPad: drawPad, drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, lidTop: lidTop, vineY: vineY, ledgeY: vineY, shelfY: vineY, railY: railY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; crestCache = { key: null, items: null }; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, mood) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, mood), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the left / right rock buttresses (tests: never under a clam)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    _lidPoly: function (w, h, open) { var G = geometry(w, h), th = lidAngle(open); return SHAPE.pts.map(function (p) { return lidPt(G, th, p[0], p[1]); }); },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.SC = window.SC || {}) : (globalThis.SC = globalThis.SC || {}));
