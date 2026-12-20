// SC.ClamArt — code-drawn square sugar-cookie cards that flip where you touch them (caramel-cookie rim, white icing back
// with a peppermint swirl, cream sugar-paper front with the face), the candy-shop display window (gingerbread frame, icing
// scallops, candy-cane pillars, mint-and-cream striped awning, one wafer shelf per row, a picture-only sign), lollipop
// sprouts, wrapped sweets, colour things, candy bunting and the star for Suri's Candy Cards (character artist B).
// Contract: docs/DESIGN.md §1–§3. Classic script; safe to require() in node: document / canvases are only touched lazily
// inside draw calls (no canvas → everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (aliases drawCard, drawPod, drawStone) a square sugar-cookie card filling the
//                                          w × h box (corner radius 0.14·w), its BOTTOM at y = +h/2 (it stands on the
//                                          shelf). Flip (DESIGN §1.1): k = cos(open·π); opt.axis 'x' (default) → scale(k,1),
//                                          'y' → scale(1,k) about the card centre, plus the perspective lean
//                                          shear = 0.18·sin(open·π)·fdir (axis x → y-skew 0.5·shear, the lifting edge rises;
//                                          axis y → x-skew 0.5·shear) and the cookie's edge thickness showing on the lifting
//                                          (near) edge. k ≥ 0 → the back (white icing panel + peppermint swirl, identical on
//                                          every card); k < 0 → the front (cream sugar-paper panel ≈ 0.80·w with the face,
//                                          drawn with |k| so text is never mirrored).
//   drawFace(ctx, w, h, face, opt)          the face alone on a cookie-rimmed cream tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          (aliases drawShop, drawStation, drawSite) NOT centred: the CANDY-SHOP WINDOW in
//                                          rect = layout.grid.building {x, y, w, h, roofH, pad, rows:[{y (= card bottoms =
//                                          shelf top), x0, x1, pods?:[x…]}], cw?, pods?}: awning band above rect.y (roofH),
//                                          a wafer shelf per row with its TOP at row.y, candy-cane pillars at the sides
//   drawLollipop(ctx, size, colour, b, t)   a lollipop popping up from the shelf: base (0,0) = the shelf top, grows UP; b 0..1.2
//                                          (stick grows, the swirl pops, a little bounce 1.0..1.2); colour = answer key | '#hex'
//   drawFern(ctx, x, y, size, b, season, colour, t)  (alias drawSprout) = drawLollipop at (x, y) (the old star-sprout call:
//                                          render passes (px + 0.40·w, py, 0.6·h, bloom, season, colour))
//   drawPad(ctx, x, y, w, opt)              a soft contact shadow on the shelf top y under a card of width w (opt.light)
//   drawThing(ctx, obj, colorKey, size)     butterfly | balloon | flower | kite | cup | boot, fits a size × size box
//   drawButterfly(ctx, colorKey, size, flap) (aliases drawSweet, drawSparkle) a WRAPPED SWEET zipping up with a sparkle
//                                          trail below it, length ≈ size; flap = phase (rad) → wrapper flutter / twinkle
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; candy pennants on a sagging ribbon, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h)                          the card's parts in local coords: {r, rim, panel, face, body, bottom, fern, pivot, …}
//   vineY(row, x, t, i, sway)               (aliases ledgeY, shelfY) the card bottoms of the row = the shelf top = row.y
//   railY(row, cw)                          the shelf top = row.y
//
// drawLeaf opt: { axis 'x'|'y' (flip axis, default 'x'), fdir ±1 (the touched / lifting side: axis x +1 = right edge,
//   axis y +1 = bottom edge; default +1), lift 0..1 (hop height fraction → the drop shadow drifts down and softens),
//   light 0..1 (candy-gold match halo + rim + sparkles), glow 0..1 (soft white-mint hint halo), bloom 0..1.2 (the lollipop,
//   unless noFern), squash 0..1 (landing squash, anchored at the bottom), bounce px / wiggle rad (the picture only),
//   sprite(name, x, y, size), night 0..1, season 0..3, fern (lollipop colour), noFern, t (s, sparkles), seed, alpha,
//   shadow:false (skip the drop shadow) }.
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring inside the cream panel on any kind) }
// drawTree tree: the world's w.building. Shop fields (any may be missing): frame / frameDark (gingerbread tint), rail /
//   railDark (wafer tint), flag (one soft accent for the wallpaper), kind, seed. Bao's names map onto them: rock / rockDark,
//   bark / barkDark → frame tint, ledge / ledgeDark → wafer tint. Every world colour only TINTS the calm candy palette.
//   kind 'block' (rose-striped canes, striped wallpaper, round sign) | 'stack' (mint canes, polka-dot wallpaper, arched sign)
//   | 'spire' (caramel canes, diamond wallpaper, cloud sign); quarry / mesa / cliff and kapok / fig / palm map to these.
// drawTree opt: { season 0..3 (spring blossoms, summer sun-warm, autumn toffee leaves, winter snow caps), light 0..1 (cheer
//   glow), night 0..1, t (sign sparkles) }. Shelves run 0.3·cw past row.x0 / row.x1 (clamped into the pillars), 0.11·cw thick.
// Bitmaps cached per (key, size bucket of 2 px, device scale from the context's Y axis): face contents, the card back, the
// front panel per parity, shop windows (≤ 4 bitmaps). Halos, rims, shadows, the edge band and the lollipops are drawn live.
(function (SC) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var COCOA = '#4A2E3A';  // outlines (warm cocoa, never pure black)
  var NAVY = COCOA;       // old name
  // the card (DESIGN §3): caramel-cookie rim, white icing back with a mint / rose peppermint swirl, cream sugar-paper front
  var CARD = { base: '#D9A066', shade: '#B98048', light: '#EFC48E', line: COCOA, deep: '#9A6838', dimple: '#B98048',
    icing: '#FFF8EE', icingShade: '#EADCCB', mint: '#9ED9C8', mintDark: '#5FA898', rose: '#F2B8B0', roseDark: '#C9837C',
    paper: '#FFF6E4', paperShade: '#F3E4C6', trim: '#9ED9C8', edge: '#A9733F' };
  var HULL = CARD;                                     // Popo's name (tests / shared code)
  // the open front: cream sugar paper (the face sits on it)
  var PORT = { fill: '#FFF6E4', fill2: '#FBEBD0', rim: CARD.base, line: '#C9A77E', deep: CARD.shade, hi: '#FFFFFF', lit: '#FFF1CC' };
  var STONE = HULL, GEODE = PORT, UNDER = PORT;   // Bao's / Lolo's names (render / tests may still read UNDER.fill)
  var GOLDGLOW = '#FFD86B', AMBER = GOLDGLOW, HINT = '#D6F5EC';
  // the lollipop stick + bow (never answer colours)
  var STICK = { base: '#FBF5EA', dark: '#BFA88C', line: '#8C6E58' };
  var FERN = { base: '#F7D6D0', dark: '#C9837C', light: '#FFF3DC' };   // the lollipop's bow (old name)
  var SPROUT_STAR = { base: '#FFD86B', dark: '#C98F1C', light: '#FFF3C4' };
  var STEM = { base: '#6E8F3A', dark: '#46612A' };   // flower-thing stems
  var GOLD = AMBER;
  var INK = { ink: '#3D2814', soft: '#EADCC2' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['butterfly', 'balloon', 'flower', 'kite', 'cup', 'boot'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // count dots by n (never yellow/green on the cream)
  // shop gingerbread (calm, DESIGN §3) — keyed tints; the frame never goes louder than these
  var GINGERS = { ginger: ['#D4AE88', '#A47D5B'], honey: ['#DDBA8E', '#A98A62'], cocoa: ['#C9A58A', '#957461'], almond: ['#DCC0A0', '#A99073'] };
  var ROCKS = GINGERS, BARKS = GINGERS, STEELS = GINGERS;   // Bao's / Lolo's / Popo's names
  var GINGER = GINGERS.ginger[0];
  var WAFER = { base: '#E6C690', top: '#F7E7C6', dark: '#B98E58', grid: '#C79E68', cream: '#FFF6E6' };
  var AWNING = { mint: '#9ED9C8', mintDark: '#6FB7A5', cream: '#FFF3DC', creamDark: '#E9D6B4' };
  var CANES = { block: ['#E8928F', '#C4706D'], stack: ['#86CDB8', '#5FA898'], spire: ['#DDA470', '#B07E4E'] };
  var KINDS = ['block', 'stack', 'spire'];
  var KIND_ALIAS = { kapok: 'block', fig: 'stack', palm: 'spire', mesa: 'block', quarry: 'stack', cliff: 'spire', lattice: 'block', modules: 'stack', mast: 'spire' };
  // the shop's interior wallpaper per season (spring rose, summer butter, autumn peach, winter powder) [paper, accent]
  var WALLS = [['#F3D9D6', '#EBC3BF'], ['#F4E3C6', '#EAD0A2'], ['#F2DCC8', '#E6C4A4'], ['#DDE7EF', '#C7D6E3']];
  var SEASON_TINT = [['#F6CFDC', 0.08], ['#F3E3A8', 0.08], ['#E7B27A', 0.08], ['#DCE6F0', 0.14]];
  var FLAGS = ['#F2B8B0', '#9ED9C8', '#F3DFA8', '#D2C2EC', '#BFE3F2'];
  var BUNTING = ['#F2B8A0', '#F0DCA8', '#A9D6C9', '#C9B6E8', '#F5C3D6', '#BFD8F0'];
  var CABLE = { base: '#F2D6CF', dark: '#B98A80' };   // the bunting ribbon
  var WOOD = { base: CABLE.base, dark: CABLE.dark, rope: CABLE.base, ropeDark: CABLE.dark };   // old name
  var PADGLOW = '#9ED9C8';
  var LIGHTS = ['#FFE7A8', '#C8F0E4', '#F7C1CF'];   // sign sparkles
  var MOSS = FERN.light, SNOW = ['#FFFFFF', '#D5E2EE'];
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

  var THING_FN = { butterfly: thingButterfly, balloon: thingBalloon, flower: thingFlower, kite: thingKite, cup: thingCup, boot: thingBoot };
  function drawThing(ctx, obj, colorKey, size) {
    var fn = THING_FN[obj] || thingBalloon;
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

  // ================================================================ dots = round jungle berries in a dice layout
  var DOTS = {
    1: [1, 1, [[0, 0]]],
    2: [2, 2, [[1, 0], [0, 1]]],
    3: [3, 3, [[2, 0], [1, 1], [0, 2]]],
    4: [2, 2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
    5: [3, 3, [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]],
    6: [2, 3, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]],
    7: [3, 3, [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]]],
    8: [2, 4, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3]]],
    9: [3, 3, [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]],
    10: [2, 5, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3], [0, 4], [1, 4]]],
    11: [3, 4, [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2], [0, 3], [2, 3], [1, 0.5], [1, 1.5], [1, 2.5]]],
    12: [3, 4, [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3]]]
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
    var L = DOTS[n], cols = L[0], rows = L[1], c = col(colorKey || DOT_COLORS[(n - 1) % DOT_COLORS.length]);
    var cw = bw / cols, ch = bh / rows;
    var r = Math.min(cw, ch) * 0.36;
    if (n === 2 || n === 3) r = bw * (n === 2 ? 0.19 : 0.15);   // diagonal layouts: stay inside the round geode
    r = Math.min(r, bw * (n === 1 ? 0.27 : n <= 3 ? 0.2 : n === 4 ? 0.19 : n <= 6 ? 0.15 : 0.12));
    var gx = n <= 3 ? r * (n === 3 ? 2.2 : 2.35) : Math.min(cw, r * 2.9), gy = n <= 3 ? r * (n === 3 ? 2.2 : 2.35) : Math.min(ch, r * 2.9);
    var x0 = -gx * (cols - 1) / 2, y0 = -gy * (rows - 1) / 2 + 0.06 * r;
    L[2].forEach(function (p) { ctx.save(); ctx.translate(x0 + p[0] * gx, y0 + p[1] * gy); drawBerry(ctx, r, c); ctx.restore(); });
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
  function paintContent(ctx, bw, bh, face) {
    var k = face.scale == null ? 1 : num(face.scale, 1), kind = faceKind(face);
    ctx.save();
    if (kind !== 'shape') ctx.scale(k, k);
    switch (kind) {
      case 'color': {
        var sz = Math.min(bw * 1.0, bh * 1.0);
        drawThing(ctx, face.obj || 'balloon', face.color || face.value, sz);
        break;
      }
      case 'shape': {
        var sh = face.shape || face.value; if (SHAPES.indexOf(sh) < 0) sh = 'circle';
        var ls = Math.min(bw, bh) * (sh === 'rect' ? 0.88 : sh === 'triangle' ? 0.84 : sh === 'star' ? 0.9 : sh === 'heart' ? 0.9 : 0.8) * k;
        drawShapeSolid(ctx, sh, face.color || 'red', ls);
        break;
      }
      case 'dots': drawBerries(ctx, face.n != null ? face.n : +face.value, bw, bh, face.color); break;
      case 'animal': case 'food': case 'home': break;   // sprite drawn live by opt.sprite (shadow painted below)
      default: {
        var str = String(face.text != null ? face.text : face.value != null ? face.value : face.n != null ? face.n : '?');
        var isText = kind === 'text' || str.length > 2;
        var px = isText ? 0.4 * bh : str.length === 2 ? 0.7 * bh : 0.88 * bh;
        px = fitFont(ctx, str, bw * (isText ? 1.12 : str.length === 2 ? 0.62 : 1.0), Math.round(px));
        centredText(ctx, str, 0.02 * bw, 0.03 * bh, INK.soft);
        centredText(ctx, str, 0, 0, INK.ink);
      }
    }
    ctx.restore();
    if (isSticker(kind)) {
      var A = stickerBox(bw, bh, k);
      var rb = 0.46 * A.size;
      var gb = ctx.createRadialGradient(0, A.y, rb * 0.2, 0, A.y, rb);
      gb.addColorStop(0, rgba('#F4E6CC', 0.9)); gb.addColorStop(1, rgba('#EAD7B6', 0.9));
      ctx.beginPath(); ctx.arc(0, A.y, rb, 0, Math.PI * 2); ctx.fillStyle = gb; ctx.fill();
      ctx.lineWidth = Math.max(1.2, 0.025 * A.size); ctx.strokeStyle = rgba('#C9A97E', 0.7); ctx.stroke();
      ell(ctx, 0, A.ground + 0.015 * A.sz, 0.34 * A.sz * k, 0.055 * A.sz * Math.max(0.7, k), 0);
      ctx.fillStyle = 'rgba(110,80,40,0.16)'; ctx.fill();
    }
  }
  // sticker box (animals / foods): sz = full box, ground = y of the sticker feet (stickers ≈ 110/128 of the box)
  function stickerBox(bw, bh, k) {
    var sz = Math.min(bw * 1.1, bh * 1.1), ground = 0.43 * sz;
    if (ground > bh * 0.5) ground = bh * 0.5;
    return { sz: sz, ground: ground, y: ground - 0.43 * sz * k, size: sz * k };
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

  // ================================================================ the wrapped sweet (drawButterfly): candy up, trail down
  function drawSweet(ctx, colorKey, size, flap) {
    var s = Math.max(4, num(size, 40)), f = num(flap, 0), c = col(colorKey);
    var tw = 0.5 + 0.5 * Math.sin(f), cy = -0.2 * s, rx = 0.17 * s, ry = 0.13 * s;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the sparkle trail: a soft tapering streak + glitter
    var wob = 0.03 * s * Math.sin(f * 0.7);
    ctx.beginPath(); ctx.moveTo(-0.09 * s, cy + 0.04 * s);
    ctx.quadraticCurveTo(-0.05 * s + wob, 0.16 * s, wob * 2, 0.52 * s);
    ctx.quadraticCurveTo(0.05 * s + wob, 0.16 * s, 0.09 * s, cy + 0.04 * s);
    ctx.closePath();
    var tg = ctx.createLinearGradient(0, cy, 0, 0.52 * s);
    tg.addColorStop(0, rgba(c.light, 0.85)); tg.addColorStop(0.5, rgba(c.light, 0.35)); tg.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = tg; ctx.fill();
    for (var i = 0; i < 3; i++) {
      var dy = (0.08 + 0.14 * i) * s, dx = (i % 2 ? 1 : -1) * (0.09 + 0.02 * i) * s * (0.6 + 0.4 * Math.sin(f + i * 2.1));
      sparkle4(ctx, dx, dy, Math.max(0.8, (0.05 - 0.01 * i) * s), 0);
      ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : mix(c.light, '#FFFFFF', 0.5), 0.9 - 0.2 * i); ctx.fill();
    }
    // the twisted wrapper ends (cellophane in a pale tint of the pair colour), fluttering
    var wrap = mix(c.light, '#FFFFFF', 0.35), wrapD = lineCol(c);
    [-1, 1].forEach(function (sd, j) {
      var fl = 1 + 0.22 * Math.sin(f * 1.3 + j * 1.7), x0 = sd * rx * 0.92, x1 = sd * (rx + 0.2 * s), hh = 0.12 * s * fl;
      ctx.beginPath();
      ctx.moveTo(x0, cy - 0.03 * s);
      ctx.quadraticCurveTo(x0 + sd * 0.06 * s, cy - 0.015 * s, x1, cy - hh);
      ctx.quadraticCurveTo(x1 + sd * 0.035 * s, cy - hh * 0.35, x1 - sd * 0.01 * s, cy);
      ctx.quadraticCurveTo(x1 + sd * 0.035 * s, cy + hh * 0.35, x1, cy + hh);
      ctx.quadraticCurveTo(x0 + sd * 0.06 * s, cy + 0.015 * s, x0, cy + 0.03 * s);
      ctx.closePath();
      ctx.fillStyle = wrap; ctx.fill();
      ctx.lineWidth = Math.max(1, 0.025 * s) * lineK(c); ctx.strokeStyle = wrapD; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + sd * 0.07 * s, cy); ctx.lineTo(x1 - sd * 0.02 * s, cy - hh * 0.55);
      ctx.moveTo(x0 + sd * 0.07 * s, cy); ctx.lineTo(x1 - sd * 0.02 * s, cy + hh * 0.55);
      ctx.lineWidth = Math.max(0.6, 0.012 * s); ctx.strokeStyle = rgba(c.base, 0.6); ctx.stroke();
      // the twist knot
      ell(ctx, sd * rx * 0.98, cy, 0.03 * s, 0.045 * s, 0); ctx.fillStyle = c.shade; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.018 * s); ctx.strokeStyle = wrapD; ctx.stroke();
    });
    // the sweet: a glossy oval with diagonal stripes
    ell(ctx, 0, cy, rx, ry, 0); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); ell(ctx, 0, cy, rx, ry, 0); ctx.clip();
    ctx.fillStyle = rgba('#FFFFFF', 0.55);
    for (var k = -3; k <= 3; k++) {
      var sx = k * 0.09 * s;
      poly(ctx, [[sx - 0.02 * s, cy - ry - 2], [sx + 0.025 * s, cy - ry - 2], [sx - 0.04 * s + 0.07 * s, cy + ry + 2], [sx - 0.085 * s + 0.07 * s, cy + ry + 2]]);
      ctx.fill();
    }
    ell(ctx, 0.04 * s, cy + 0.05 * s, rx, ry * 0.8, 0); ctx.fillStyle = rgba(c.dark, 0.22); ctx.fill();
    ctx.restore();
    ell(ctx, 0, cy, rx, ry, 0); ctx.lineWidth = Math.max(1, 0.03 * s) * lineK(c); ctx.strokeStyle = wrapD; ctx.stroke();
    ell(ctx, -0.07 * s, cy - 0.06 * s, 0.05 * s, 0.022 * s, -0.4); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
    // a twinkle
    sparkle4(ctx, 0.2 * s, cy - 0.16 * s, 0.07 * s * (0.5 + 0.7 * tw), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.45 + 0.5 * tw).toFixed(3) + ')'; ctx.fill();
    ctx.restore();
  }

  // ================================================================ card geometry (local coords, card centred in w × h)
  function geometry(w, h) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var m = Math.min(w, h), r = 0.14 * w, rim = 0.1 * m;
    var pw = w - 2 * rim, ph = h - 2 * rim;                       // the cream panel ≈ 0.80·w
    var fern = { x: 0.4 * w, y: h / 2, size: 0.6 * h };           // = world bloomDx 0.40; the lollipop's base on the shelf
    return {
      w: w, h: h, stem: 0, r: r, rim: rim, top: -h / 2, notch: -h / 2, tip: { x: 0, y: h / 2 },
      body: { cx: 0, cy: 0, rx: w / 2, ry: h / 2, w: w, h: h },
      panel: { x: -pw / 2, y: -ph / 2, w: pw, h: ph, r: 0.09 * w },
      icing: { w: 0.78 * w, h: 0.78 * h, r: 0.1 * w, bump: 0.035 * w },
      swirl: { r: 0.25 * m },
      // face: x / y = the panel centre; cx / cy / w / h = the picture box (centred there)
      face: { x: 0, y: 0, r: pw / 2, rx: pw / 2, ry: ph / 2, cx: 0, cy: 0, w: 0.62 * w, h: 0.62 * h },
      trim: { r: pw / 2 }, hatch: { r: pw / 2 },
      thick: 0.065 * w,                                           // the cookie's edge thickness (shows while turning)
      bottom: [0, h / 2], fern: fern, sprout: fern, lollipop: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      shelf: { y: h / 2 }, pad: { x: 0, y: h / 2, rx: 0.4 * w },
      pivot: { x: 0, y: h / 2 }
    };
  }

  // ---- the caramel-cookie rim (shared by the back, the front and the tile)
  function paintRim(c, W, H) {
    var r = 0.14 * W, lw = Math.max(2, 0.03 * W), m = Math.min(W, H);
    rr(c, -W / 2 + lw / 2, -H / 2 + lw / 2, W - lw, H - lw, r);
    var g = c.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2);
    g.addColorStop(0, CARD.light); g.addColorStop(0.42, CARD.base); g.addColorStop(1, CARD.shade);
    c.fillStyle = g; c.fill();
    // baked edge: a darker toasted ring just inside the outline + a soft top-left sheen
    c.save(); rr(c, -W / 2 + lw / 2, -H / 2 + lw / 2, W - lw, H - lw, r); c.clip();
    rr(c, -W / 2 + lw / 2, -H / 2 + lw / 2, W - lw, H - lw, r);
    c.lineWidth = 0.05 * W; c.strokeStyle = rgba(CARD.deep, 0.28); c.stroke();
    c.restore();
    c.beginPath(); c.moveTo(-W / 2 + 0.18 * W, -H / 2 + 0.045 * H); c.lineTo(W * 0.05, -H / 2 + 0.045 * H);
    c.lineCap = 'round'; c.lineWidth = Math.max(1.2, 0.02 * W); c.strokeStyle = 'rgba(255,240,214,0.75)'; c.stroke();
    // baked dimples round the rim band (deterministic)
    var q = rng(41), band = 0.05 * m;
    var spots = [];
    [0.16, 0.34, 0.55, 0.78].forEach(function (u, i) {
      spots.push([-W / 2 + u * W, -H / 2 + band], [W / 2 - band, -H / 2 + (u + 0.05) * H], [W / 2 - (u - 0.04) * W, H / 2 - band], [-W / 2 + band, H / 2 - (u + 0.02) * H]);
    });
    spots.forEach(function (p) {
      var rd = (0.009 + 0.006 * q()) * m, jx = (q() - 0.5) * 0.02 * m, jy = (q() - 0.5) * 0.02 * m;
      ell(c, p[0] + jx, p[1] + jy, rd, rd * 0.8, q() * 3); c.fillStyle = rgba(CARD.deep, 0.5); c.fill();
      ell(c, p[0] + jx - 0.3 * rd, p[1] + jy - 0.35 * rd, rd * 0.45, rd * 0.3, 0); c.fillStyle = rgba(CARD.light, 0.9); c.fill();
    });
    rr(c, -W / 2 + lw / 2, -H / 2 + lw / 2, W - lw, H - lw, r);
    c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = CARD.line; c.stroke();
  }
  // a scalloped icing panel (union of a rounded rect and bumps along its edge)
  function scallopShapes(W, H, r, b) {
    var out = [], per = 2 * (W + H - 4 * r) + 2 * Math.PI * r, n = Math.max(12, Math.round(per / (2.1 * b)));
    for (var i = 0; i < n; i++) {
      var d = per * i / n, x, y, L1 = W - 2 * r, L2 = H - 2 * r, arc = Math.PI * r / 2;
      // walk: top edge, TR corner, right edge, BR, bottom, BL, left, TL
      var segs = [[L1, function (u) { return [-W / 2 + r + u, -H / 2]; }],
        [arc, function (u) { var a = -Math.PI / 2 + u / r; return [W / 2 - r + Math.cos(a) * r, -H / 2 + r + Math.sin(a) * r]; }],
        [L2, function (u) { return [W / 2, -H / 2 + r + u]; }],
        [arc, function (u) { var a = u / r; return [W / 2 - r + Math.cos(a) * r, H / 2 - r + Math.sin(a) * r]; }],
        [L1, function (u) { return [W / 2 - r - u, H / 2]; }],
        [arc, function (u) { var a = Math.PI / 2 + u / r; return [-W / 2 + r + Math.cos(a) * r, H / 2 - r + Math.sin(a) * r]; }],
        [L2, function (u) { return [-W / 2, H / 2 - r - u]; }],
        [arc, function (u) { var a = Math.PI + u / r; return [-W / 2 + r + Math.cos(a) * r, -H / 2 + r + Math.sin(a) * r]; }]];
      for (var s = 0; s < segs.length; s++) { if (d <= segs[s][0] || s === segs.length - 1) { var p = segs[s][1](Math.min(d, segs[s][0])); x = p[0]; y = p[1]; break; } d -= segs[s][0]; }
      out.push([x, y]);
    }
    return out;
  }
  function icingPath(c, W, H, r, b, pts, dx, dy) {
    dx = dx || 0; dy = dy || 0;
    c.beginPath(); roundPolyRect(c, -W / 2 + dx, -H / 2 + dy, W, H, r);
    pts.forEach(function (p) { c.moveTo(p[0] + dx + b, p[1] + dy); c.arc(p[0] + dx, p[1] + dy, b, 0, Math.PI * 2); });
  }
  function roundPolyRect(c, x, y, w, h, r) {   // a rounded rect sub-path without beginPath
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  // ---- the card back (identical on every card): rim + scalloped white icing + peppermint swirl
  function paintBack(c, W, H) {
    paintRim(c, W, H);
    var m = Math.min(W, H), IW = 0.76 * W, IH = 0.76 * H, ir = 0.1 * W, b = 0.032 * W, lw = Math.max(1.2, 0.016 * W);
    var pts = scallopShapes(IW, IH, ir, b);
    // soft shadow under the icing (it sits on top of the cookie)
    icingPath(c, IW, IH, ir, b, pts, 0.008 * W, 0.016 * H); c.fillStyle = rgba(CARD.deep, 0.35); c.fill('nonzero');
    // outline trick: stroke the union then fill it on top (inner strokes covered)
    icingPath(c, IW, IH, ir, b, pts); c.lineWidth = 2 * lw; c.strokeStyle = rgba('#B48E6C', 0.85); c.stroke();
    icingPath(c, IW, IH, ir, b, pts);
    var g = c.createRadialGradient(-0.2 * W, -0.24 * H, 0.04 * W, 0, 0, 0.62 * W);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, CARD.icing); g.addColorStop(1, CARD.icingShade);
    c.fillStyle = g; c.fill('nonzero');
    // a piped inner line of tiny sugar pearls (mint / rose alternating)
    var pr = 0.29 * W, n = 20;
    for (var i = 0; i < n; i++) {
      var a = i * Math.PI * 2 / n;
      var x = Math.cos(a) * pr * 1.12, y = Math.sin(a) * pr * 1.12;
      var k = Math.max(Math.abs(x) / (0.3 * W), Math.abs(y) / (0.3 * H));   // push the ring onto a rounded square
      x /= Math.max(1, k * 0.98); y /= Math.max(1, k * 0.98);
      c.beginPath(); c.arc(x, y, Math.max(0.8, 0.011 * W), 0, Math.PI * 2); c.fillStyle = i % 2 ? CARD.mint : CARD.rose; c.fill();
    }
    // the peppermint swirl emblem
    var R = 0.22 * m;
    c.beginPath(); c.arc(0.006 * W, 0.016 * H, R * 1.04, 0, Math.PI * 2); c.fillStyle = 'rgba(150,110,90,0.18)'; c.fill();
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fillStyle = '#FFFFFF'; c.fill();
    var N = 8, span = Math.PI / N;
    for (var j = 0; j < N; j++) {
      var a0 = j * 2 * Math.PI / N - 0.3, a1 = a0 + span * 1.05, tw = 0.85;
      c.beginPath(); c.moveTo(0, 0);
      c.quadraticCurveTo(Math.cos(a0 - tw) * R * 0.62, Math.sin(a0 - tw) * R * 0.62, Math.cos(a0) * R, Math.sin(a0) * R);
      c.arc(0, 0, R, a0, a1);
      c.quadraticCurveTo(Math.cos(a1 - tw) * R * 0.62, Math.sin(a1 - tw) * R * 0.62, 0, 0);
      c.closePath();
      c.fillStyle = j % 2 ? CARD.mint : CARD.rose; c.fill();
    }
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.lineWidth = Math.max(1.2, 0.02 * W); c.strokeStyle = CARD.roseDark; c.stroke();
    c.beginPath(); c.arc(0, 0, 0.16 * R, 0, Math.PI * 2); c.fillStyle = '#FFFFFF'; c.fill();
    c.lineWidth = Math.max(0.8, 0.008 * W); c.strokeStyle = rgba(CARD.roseDark, 0.6); c.stroke();
    // glossy candy highlight
    c.beginPath(); c.arc(0, 0, 0.8 * R, Math.PI * 1.1, Math.PI * 1.42); c.lineCap = 'round';
    c.lineWidth = Math.max(1.4, 0.03 * W); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.stroke();
    // sugar sparkles on the icing
    sparkle(c, -0.27 * W, -0.27 * H, 0.03 * W, 0.95); sparkle(c, 0.28 * W, 0.26 * H, 0.022 * W, 0.8);
  }
  // ---- the card front panel (cream sugar paper), per parity
  function paintFront(c, W, H, parity) {
    paintRim(c, W, H);
    var rim = 0.1 * Math.min(W, H), pw = W - 2 * rim, ph = H - 2 * rim, r = 0.09 * W;
    rr(c, -pw / 2 + 0.006 * W, -ph / 2 + 0.014 * H, pw, ph, r); c.fillStyle = rgba(CARD.deep, 0.35); c.fill();
    rr(c, -pw / 2, -ph / 2, pw, ph, r);
    var g = c.createRadialGradient(-0.14 * W, -0.18 * H, 0.04 * W, 0, 0, 0.62 * Math.max(W, H));
    g.addColorStop(0, '#FFFCF4'); g.addColorStop(0.62, PORT.fill); g.addColorStop(1, PORT.fill2);
    c.fillStyle = g; c.fill();
    c.save(); rr(c, -pw / 2, -ph / 2, pw, ph, r); c.clip();
    // the rim's soft lip shadow along the top + paper speckles
    var sg = c.createLinearGradient(0, -ph / 2, 0, -ph / 2 + 0.07 * H);
    sg.addColorStop(0, rgba('#C8A77E', 0.32)); sg.addColorStop(1, rgba('#C8A77E', 0));
    c.fillStyle = sg; c.fillRect(-pw / 2, -ph / 2, pw, 0.07 * H);
    var q = rng(97);
    for (var i = 0; i < 18; i++) { c.beginPath(); c.arc((q() - 0.5) * pw, (q() - 0.5) * ph, Math.max(0.4, 0.004 * W), 0, Math.PI * 2); c.fillStyle = 'rgba(201,167,126,0.28)'; c.fill(); }
    c.restore();
    rr(c, -pw / 2, -ph / 2, pw, ph, r); c.lineWidth = Math.max(1, 0.012 * W); c.strokeStyle = PORT.line; c.stroke();
    if (parity) {
      var pc = parity === 'odd' ? COLORS.blue : COLORS.orange, ins = 0.045 * W;
      rr(c, -pw / 2 + ins, -ph / 2 + ins, pw - 2 * ins, ph - 2 * ins, r * 0.8);
      c.lineWidth = Math.max(4, 0.05 * W); c.strokeStyle = pc.base; c.stroke();
      rr(c, -pw / 2 + ins + 0.03 * W, -ph / 2 + ins + 0.03 * W, pw - 2 * ins - 0.06 * W, ph - 2 * ins - 0.06 * W, r * 0.6);
      c.lineWidth = Math.max(1, 0.01 * W); c.strokeStyle = pc.dark; c.stroke();
    }
  }

  function halo(ctx, rx, ry, cy, color, a, k) {
    a = clamp(a, 0, 1); if (a < 0.01) return;
    var r = Math.max(rx, ry) * (k || 1.4);
    var g = ctx.createRadialGradient(0, cy, r * 0.35, 0, cy, r);
    g.addColorStop(0, rgba(color, 0.6 * a)); g.addColorStop(0.55, rgba(color, 0.28 * a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, cy, r * rx / Math.max(rx, ry), r * ry / Math.max(rx, ry), 0, 0, Math.PI * 2); ctx.fill();
  }

  // ================================================================ the lollipop (bloom)
  function drawLollipop(ctx, size, colour, b, t) {
    b = clamp(num(b, 0), 0, 1.3); if (b < 0.01) return;
    size = Math.max(4, num(size, 60));
    t = num(t, (typeof Date !== 'undefined' ? Date.now() / 1000 : 0));
    var c = (COLORS[colour] || isHex(colour)) ? col(colour) : COLORS.pink;
    var e = 1 - Math.pow(1 - Math.min(1, b), 2.2), over = Math.max(0, b - 1);
    var Hs = size * (0.06 + 0.5 * e), lean = 0.2 * size * e, lw = Math.max(2, 0.065 * size);
    var tx = lean, ty = -Hs;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the paper stick, poked into the wafer
    ell(ctx, 0.01 * size, 0.012 * size, 0.07 * size, 0.018 * size, 0); ctx.fillStyle = 'rgba(122,78,58,0.22)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 0.02 * size); ctx.quadraticCurveTo(0.02 * size, -Hs * 0.55, tx, ty);
    ctx.lineWidth = lw + 2.2; ctx.strokeStyle = STICK.line; ctx.stroke();
    ctx.lineWidth = lw; ctx.strokeStyle = STICK.base; ctx.stroke();
    ctx.lineWidth = Math.max(0.6, lw * 0.3); ctx.strokeStyle = rgba(STICK.dark, 0.7);
    ctx.beginPath(); ctx.moveTo(lw * 0.2, 0.01 * size); ctx.quadraticCurveTo(0.02 * size + lw * 0.2, -Hs * 0.55, tx + lw * 0.2, ty); ctx.stroke();
    // the candy pops at the tip (back-out), with a little squash-bounce past 1.0
    var pk = backOut(clamp((b - 0.25) / 0.75, 0, 1));
    var rs = 0.2 * size * pk;
    if (rs > 0.6) {
      var sq = over > 0 ? Math.sin(over / 0.2 * Math.PI) * 0.12 : 0;
      var wob = 0.08 * Math.sin(t * 2.3 + size);
      var hx = tx + 0.15 * rs, hy = ty - 0.85 * rs;
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(wob); ctx.scale(1 + sq + 0.15 * over, 1 - sq + 0.15 * over);
      var gr = ctx.createRadialGradient(0, 0, rs * 0.4, 0, 0, rs * 1.9);
      gr.addColorStop(0, rgba(GOLDGLOW, 0.35)); gr.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, rs * 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, rs, 0, Math.PI * 2); ctx.fillStyle = mix(c.light, '#FFFFFF', 0.45); ctx.fill();
      // the swirl: a fat spiral in the pair colour
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, rs, 0, Math.PI * 2); ctx.clip();
      ctx.beginPath();
      var turns = 2.3, steps = 40;
      for (var i = 0; i <= steps; i++) {
        var u = i / steps, a = u * turns * Math.PI * 2 + t * 0.6, rr2 = rs * 1.02 * u;
        if (i) ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); else ctx.moveTo(0, 0);
      }
      ctx.lineWidth = Math.max(1.6, 0.3 * rs); ctx.strokeStyle = c.base; ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, rs, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.2, 0.1 * rs) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
      ell(ctx, -0.36 * rs, -0.4 * rs, 0.26 * rs, 0.12 * rs, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      ctx.restore();
      // a little rose-cream bow at the neck
      if (rs > 3) {
        var bx = tx, by = ty - 0.05 * rs, bs = 0.42 * rs;
        [-1, 1].forEach(function (sd) {
          ctx.beginPath(); ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + sd * bs * 1.1, by - bs * 0.8, bx + sd * bs * 1.05, by + bs * 0.05);
          ctx.quadraticCurveTo(bx + sd * bs * 0.6, by + bs * 0.4, bx, by); ctx.closePath();
          ctx.fillStyle = FERN.base; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.06 * rs); ctx.strokeStyle = FERN.dark; ctx.stroke();
        });
        ctx.beginPath(); ctx.arc(bx, by, Math.max(1, 0.14 * rs), 0, Math.PI * 2); ctx.fillStyle = FERN.dark; ctx.fill();
      }
      var tw = 0.5 + 0.5 * Math.sin(t * 4.2 + size * 0.05);
      sparkle4(ctx, hx + 0.95 * rs, hy - 0.8 * rs, rs * 0.32 * (0.4 + 0.6 * tw), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tw).toFixed(3) + ')'; ctx.fill();
    }
    ctx.restore();
  }
  // the old star-sprout call: base (x, y) = the shelf top beside the card
  function drawFern(ctx, x, y, size, b, season, colour, t) {
    b = clamp(num(b, 0), 0, 1.3); if (b < 0.01) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); drawLollipop(ctx, size, colour, b, t); ctx.restore();
  }

  // ================================================================ public: the card
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var o = clamp(num(open, 0), -0.25, 1.25);
    var th = o * Math.PI, k = Math.cos(th), sn = Math.sin(th), ak = Math.abs(k), asn = Math.abs(sn);
    var front = k < 0, axisY = opt.axis === 'y', fdir = num(opt.fdir, 1) < 0 ? -1 : 1;
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1), lift = clamp(num(opt.lift, 0), 0, 1);
    var season = num(opt.season, 0) | 0, t = num(opt.t, 0);
    var parity = parityOf(face);
    var G = geometry(w, h), r = G.r;
    var s = fdir * (k >= 0 ? 1 : -1);                 // the screen side of the lifting (near) edge
    var lean = 0.09 * asn;                            // 0.5 · 0.18 · sin(open·π)
    var kk = Math.max(ak, 0.025);
    var vw = axisY ? w : w * kk, vh = axisY ? h * kk : h;   // the projected card box
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    // ---- landing squash: anchored at the bottom, wider to keep the volume
    if (squash > 0.001) {
      var ky = 1 - 0.5 * squash, kq = 1 + 0.42 * squash;
      ctx.translate(0, h / 2); ctx.scale(kq, ky); ctx.translate(0, -h / 2);
    }
    // ---- the drop shadow on the shop wall (drifts down and softens as the card lifts)
    if (opt.shadow !== false) {
      var sdy = 0.03 * h + lift * 0.16 * h, sgr = 1 + 0.1 * lift, sa = 0.075 * (1 - 0.45 * lift);
      for (var L = 0; L < 3; L++) {
        var gx = vw * sgr + L * 0.05 * w, gy = vh * sgr + L * 0.05 * w;
        rr(ctx, 0.025 * w - gx / 2, sdy - gy / 2, gx, gy, Math.min(r + L * 0.025 * w, gx / 2, gy / 2));
        ctx.fillStyle = 'rgba(90,52,40,' + sa.toFixed(3) + ')'; ctx.fill();
      }
    }
    // ---- halos behind
    if (glow > 0.01) halo(ctx, vw / 2, vh / 2, 0, HINT, glow, 1.42);
    if (light > 0.01) halo(ctx, vw / 2, vh / 2, 0, GOLDGLOW, 0.9 * light, 1.4);
    // ---- the cookie's edge (thickness) on the near, lifting side
    var d = G.thick * asn;
    if (d > 0.4) {
      ctx.save(); ctx.lineJoin = 'round';
      var eg;
      if (!axisY) {
        var xe = s * ak * w / 2, yo = -lean * w / 2, bh = h - 0.9 * r;
        var ov = 0.05 * w;
        rr(ctx, Math.min(xe - s * ov, xe + s * d), yo - bh / 2, d + ov, bh, Math.min((d + ov) / 2, 0.08 * w));
        eg = ctx.createLinearGradient(xe, 0, xe + s * d, 0);
      } else {
        var ye = s * ak * h / 2, xo = lean * h / 2, bw = w - 0.9 * r;
        var ov2 = 0.05 * h;
        rr(ctx, xo - bw / 2, Math.min(ye - s * ov2, ye + s * d), bw, d + ov2, Math.min((d + ov2) / 2, 0.08 * w));
        eg = ctx.createLinearGradient(0, ye, 0, ye + s * d);
      }
      eg.addColorStop(0, CARD.base); eg.addColorStop(0.5, CARD.shade); eg.addColorStop(1, CARD.edge);
      ctx.fillStyle = eg; ctx.fill(); ctx.lineWidth = Math.max(1.2, 0.02 * w); ctx.strokeStyle = CARD.line; ctx.stroke();
      ctx.restore();
    }
    // ---- the card itself: flip scale about the centre + the perspective lean (lifting edge rises / leans)
    ctx.save();
    if (!axisY) ctx.transform(kk, -lean * s, 0, 1, 0, 0);
    else ctx.transform(1, 0, lean * s, kk, 0, 0);
    if (!front) cached(ctx, 'back', w, h, function (c, W, H) { paintBack(c, W, H); }, Math.ceil(0.04 * w));
    else {
      cached(ctx, 'front:' + (parity || ''), w, h, function (c, W, H) { paintFront(c, W, H, parity); }, Math.ceil(0.04 * w));
      if (light > 0.01) { rr(ctx, -G.panel.w / 2, -G.panel.h / 2, G.panel.w, G.panel.h, G.panel.r); ctx.fillStyle = rgba(PORT.lit, 0.45 * light); ctx.fill(); }
      if (face && k < -0.05) drawContent(ctx, face, { cx: 0, cy: 0, w: G.face.w, h: G.face.h }, opt);
    }
    // turning: the far side falls into shade, the near (lifting) side catches the light
    if (asn > 0.02) {
      ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, r); ctx.clip();
      var lg = axisY ? ctx.createLinearGradient(0, s * h / 2, 0, -s * h / 2) : ctx.createLinearGradient(s * w / 2, 0, -s * w / 2, 0);
      lg.addColorStop(0, rgba('#FFF4DE', 0.22 * asn)); lg.addColorStop(0.45, rgba('#FFF4DE', 0)); lg.addColorStop(1, rgba(CARD.deep, 0.3 * asn));
      ctx.fillStyle = lg; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
    if (night > 0.01) { rr(ctx, -w / 2, -h / 2, w, h, r); ctx.fillStyle = rgba('#2A3A66', 0.22 * night); ctx.fill(); }
    // ---- match light / hint rims
    if (light > 0.01) {
      rr(ctx, -w / 2, -h / 2, w, h, r); ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, 0.06 * w); ctx.strokeStyle = rgba(GOLDGLOW, light); ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.016 * w); ctx.strokeStyle = rgba('#FFFFFF', 0.75 * light); ctx.stroke();
      for (var q = 0; q < 4; q++) {   // twinkles at the corners of the lit card
        var tw = 0.5 + 0.5 * Math.sin(t * 5 + q * 2.1 + num(opt.seed, 0));
        sparkle(ctx, [-0.46, 0.48, 0.46, -0.44][q] * w, [-0.46, -0.42, 0.46, 0.4][q] * h, (0.045 + 0.035 * tw) * w * light, 0.95 * light);
      }
    }
    if (glow > 0.01) {
      rr(ctx, -w / 2, -h / 2, w, h, r); ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(5, 0.085 * w); ctx.strokeStyle = rgba(CARD.mint, 0.9 * glow); ctx.stroke();
      ctx.lineWidth = Math.max(2, 0.03 * w); ctx.strokeStyle = rgba('#FFFFFF', 0.95 * glow); ctx.stroke();
    }
    if (light > 0.01 || glow > 0.01) {   // keep the cocoa outline crisp over the rims
      rr(ctx, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r); ctx.lineWidth = Math.max(1.2, 0.018 * w); ctx.strokeStyle = rgba(CARD.line, 0.85); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // ---- the lollipop from the shelf at the lower right (not squashed, not flipped)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, G.fern.x, G.fern.y, G.fern.size, bloom, season, opt.fern || (face && face.color), t);
      ctx.restore();
    }
  }

  // the face alone on a cookie-rimmed cream tile (Talk-time pictures, title)
  function drawFace(ctx, w, h, face, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    face = face || { kind: 'number', value: '?' };
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    if (num(opt.glow, 0) > 0) halo(ctx, w / 2, h / 2, 0, HINT, clamp(opt.glow, 0, 1), 1.3);
    if (!opt.plain) {
      var parity = parityOf(face);
      cached(ctx, 'front:' + (parity || ''), w, h, function (c, W, H) { paintFront(c, W, H, parity); }, Math.ceil(0.04 * w));
    }
    var bw = w * (opt.plain ? 0.94 : 0.62), bh = h * (opt.plain ? 0.94 : 0.62);
    drawContent(ctx, face, { cx: 0, cy: 0, w: bw, h: bh }, opt);
    ctx.restore();
  }

  // ================================================================ public: the candy-shop window
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function firstHex() { for (var i = 0; i < arguments.length; i++) if (isHex(arguments[i])) return arguments[i]; return null; }
  function siteCols(tree, season) {
    tree = tree || {};
    var base, dark, src = firstHex(tree.frame, tree.rock, tree.bark), srcD = firstHex(tree.frameDark, tree.rockDark, tree.barkDark);
    var keyed = typeof tree.frame === 'string' && !isHex(tree.frame) ? tree.frame : typeof tree.rock === 'string' && !isHex(tree.rock) ? tree.rock :
      typeof tree.bark === 'string' && !isHex(tree.bark) ? tree.bark : null;
    if (src) {   // the world's colour only TINTS the gingerbread (the shop stays calm whatever the world picks)
      base = mix(src, GINGER, 0.88); dark = srcD ? mix(srcD, GINGERS.ginger[1], 0.8) : mix(base, '#6E4A36', 0.35);
    } else if (keyed != null) { var p = pick(keyed, GINGERS, GINGERS.ginger); base = p[0]; dark = p[1] || mix(base, '#6E4A36', 0.35); }
    else { var keys = Object.keys(GINGERS), kk = keys[Math.abs(num(tree.seed, 0) | 0) % keys.length]; base = GINGERS[kk][0]; dark = GINGERS[kk][1]; }
    var se = clamp(season | 0, 0, 3), st = SEASON_TINT[se];
    base = mix(base, st[0], st[1]); dark = mix(dark, st[0], st[1] * 0.6);
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var railSrc = firstHex(tree.rail, tree.ledge), railDSrc = firstHex(tree.railDark, tree.ledgeDark);
    var rail = railSrc ? mix(railSrc, WAFER.base, 0.85) : WAFER.base;
    var railDark = railDSrc ? mix(railDSrc, WAFER.dark, 0.8) : WAFER.dark;
    var flag = isHex(tree.flag) ? mix(tree.flag, '#FFF3DC', 0.6) : isPastel(tree.flower) ? tree.flower : null;
    var wall = WALLS[se], accent = flag ? mix(flag, wall[1], 0.6) : wall[1];
    var cane = CANES[kind];
    var T = {
      frame: base, frameLight: mix(base, '#FFFFFF', 0.35), frameDark: mix(base, dark, 0.45), dark: dark,
      rail: rail, railTop: mix(rail, '#FFFFFF', 0.45), railDark: railDark, railGrid: mix(rail, railDark, 0.45),
      pylon: '#FBF4EE', pylonLight: '#FFFFFF', pylonDark: '#E3D3C8', stripe: cane[0], stripeDark: cane[1],
      line: COCOA, paper: wall[0], accent: accent, flag: flag, pad: PADGLOW,
      awning: AWNING.mint, awningDark: AWNING.mintDark, cream: AWNING.cream, creamDark: AWNING.creamDark,
      kind: kind, seed: num(tree.seed, 1) >>> 0, season: se
    };
    // Bao's names (tests / shared code)
    T.wall = T.frame; T.wallLight = T.frameLight; T.wallDark = T.frameDark; T.ledge = T.rail; T.ledgeTop = T.railTop; T.ledgeDark = T.railDark;
    T.pillar = T.pylon; T.pillarLight = T.pylonLight; T.moss = MOSS;
    return T;
  }
  function inferPods(R, row, idx, rect) {
    if (row.pods) return row.pods;
    if (rect && Array.isArray(rect.pods) && Array.isArray(rect.pods[idx])) return rect.pods[idx].filter(function (x) { return isFinite(+x); }).map(Number);
    // the world's grid: cards start at x + pad, gap = max(18, 0.16·cw)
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
    R.lift = 0;                                                            // the shelf top IS row.y (cards stand on it)
    R.th = num(rect.railH, 0) > 2 ? num(rect.railH, 0) : Math.max(7, 0.13 * R.cw);   // the wafer's front face
    R.back = 0.03 * R.cw; R.front = 0.015 * R.cw;                          // the top plane: row.y − back … row.y + front
    R.drip = 0.065 * R.cw;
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
    // awning band and sign
    R.aTop = R.y - R.roofH; R.aBot = R.y - 0.24 * R.roofH;
    R.signW = clamp(2.7 * R.roofH, 56, 170); R.signH = clamp(1.15 * R.roofH, 26, 74);
    R.signBot = R.aTop + 0.08 * R.roofH;
    return R;
  }
  function pillarSpec(R, side) {   // [outer x, inner x]; the inner edge never reaches a card (cards start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(14, 0.85 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, wd: wd, top: R.y - 0.45 * R.roofH };
  }
  function awningSpan(R) {
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1), ov = 0.3 * R.pad;
    return { x0: PL.x0 - ov, x1: PR.x1 + ov, ins: 0.35 * R.pad };
  }
  function snowCap(ctx, x0, x1, y, s, q) {   // a little snow / sugar cap whose base is y
    var n = Math.max(2, Math.round((x1 - x0) / (s * 1.6)));
    ctx.beginPath(); ctx.moveTo(x0, y + s * 0.12);
    ctx.quadraticCurveTo(x0 - s * 0.1, y - s * 0.14, x0 + s * 0.25, y - s * 0.2);
    for (var i = 1; i <= n; i++) { var x = x0 + (x1 - x0) * i / n; ctx.quadraticCurveTo(x - (x1 - x0) / n / 2, y - s * (0.26 + 0.08 * q()), x - (i === n ? s * 0.25 : 0), y - s * 0.18); }
    ctx.quadraticCurveTo(x1 + s * 0.1, y - s * 0.14, x1, y + s * 0.12);
    for (var j = n; j >= 1; j--) {
      var xd = x0 + (x1 - x0) * (j - 0.5) / n, drip = q() < 0.4 ? s * (0.28 + 0.2 * q()) : s * 0.1;
      ctx.quadraticCurveTo(xd + s * 0.16, y + drip, xd, y + drip * 0.9); ctx.quadraticCurveTo(xd - s * 0.2, y + drip, x0 + (x1 - x0) * (j - 1) / n + 1, y + s * 0.1);
    }
    ctx.closePath();
    var g = ctx.createLinearGradient(0, y - s * 0.3, 0, y + s * 0.5);
    g.addColorStop(0, SNOW[0]); g.addColorStop(1, SNOW[1]);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(1, s * 0.05); ctx.strokeStyle = '#A9BCCF'; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function blossom(ctx, x, y, r, c, cd) {   // a 5-petal candy-floss blossom
    for (var i = 0; i < 5; i++) {
      var a = i * Math.PI * 2 / 5 - Math.PI / 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = Math.max(0.6, r * 0.08); ctx.strokeStyle = cd; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, r * 0.28, 0, Math.PI * 2); ctx.fillStyle = '#FFE7A8'; ctx.fill();
  }
  function toffeeLeaf(ctx, x, y, L, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    leaflet(ctx, L, 0.45); ctx.fillStyle = '#E7B27A'; ctx.fill(); ctx.lineWidth = Math.max(0.8, L * 0.06); ctx.strokeStyle = '#A9733F'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L * 0.85, 0); ctx.lineWidth = Math.max(0.5, L * 0.03); ctx.stroke();
    ctx.restore();
  }
  // ---- one candy-cane pillar
  function drawCane(ctx, R, T, P, lw) {
    var x0 = P.x0, x1 = P.x1, wd = x1 - x0, top = R.aBot - 2, bot = R.ground + 1, cx = (x0 + x1) / 2;
    ctx.save(); ctx.lineJoin = 'round';
    rr(ctx, x0 + 0.1 * wd, top, wd * 0.8, bot - top, wd * 0.3);
    var g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, T.pylonDark); g.addColorStop(0.3, T.pylonLight); g.addColorStop(1, T.pylonDark);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    var step = wd * 1.15, sl = wd * 0.7;
    for (var y = top - wd; y < bot + wd; y += step) {
      poly(ctx, [[x0, y], [x0, y + 0.38 * step], [x1, y + 0.38 * step - sl], [x1, y - sl]]);
      ctx.fillStyle = T.stripe; ctx.fill();
    }
    var sh = ctx.createLinearGradient(x0, 0, x1, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.28, 'rgba(255,255,255,0.55)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)');
    sh.addColorStop(0.75, rgba(T.stripeDark, 0)); sh.addColorStop(1, rgba(T.stripeDark, 0.35));
    ctx.fillStyle = sh; ctx.fillRect(x0, top, wd, bot - top);
    ctx.restore();
    rr(ctx, x0 + 0.1 * wd, top, wd * 0.8, bot - top, wd * 0.3); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // a gingerbread foot block with an icing rim
    var fh = Math.max(8, 0.55 * wd);
    rr(ctx, cx - 0.65 * wd, bot - fh, 1.3 * wd, fh + 1, 0.15 * wd);
    ctx.fillStyle = T.frameDark; ctx.fill(); ctx.lineWidth = lw * 0.9; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 0.6 * wd, bot - fh + 1.5); ctx.lineTo(cx + 0.6 * wd, bot - fh + 1.5);
    ctx.setLineDash([0.01, Math.max(3, 0.22 * wd)]); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, 0.13 * wd); ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  // ---- the picture-only sign (lollipop + cupcake)
  function signPath(ctx, kind, x, y, w, h) {
    ctx.beginPath();
    if (kind === 'stack') {   // an arch
      ctx.moveTo(x, y + h); ctx.lineTo(x, y + h * 0.45); ctx.quadraticCurveTo(x, y, x + w / 2, y); ctx.quadraticCurveTo(x + w, y, x + w, y + h * 0.45);
      ctx.lineTo(x + w, y + h); ctx.closePath();
    } else if (kind === 'spire') {   // a cloud of frosting bumps on top
      ctx.moveTo(x, y + h); ctx.lineTo(x, y + h * 0.4);
      var n = 4;
      for (var i = 0; i < n; i++) { var xa = x + w * i / n, xb = x + w * (i + 1) / n; ctx.quadraticCurveTo((xa + xb) / 2, y - h * 0.12, xb, y + h * (i === n - 1 ? 0.4 : 0.22)); }
      ctx.lineTo(x + w, y + h); ctx.closePath();
    } else roundPolyRect(ctx, x, y, w, h, Math.min(h, w) * 0.3);
  }
  function drawSign(ctx, R, T, lw) {
    var cx = R.x + R.w / 2, w = R.signW, h = R.signH, x = cx - w / 2, y = R.signBot - h;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    signPath(ctx, T.kind, x + 1.5, y + 2.5, w, h); ctx.fillStyle = 'rgba(90,52,40,0.2)'; ctx.fill();
    signPath(ctx, T.kind, x, y, w, h); ctx.fillStyle = T.frame; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    var b = Math.max(3, 0.12 * h);
    signPath(ctx, T.kind, x + b, y + b, w - 2 * b, h - 1.6 * b);
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#FFFDF8'); g.addColorStop(1, T.cream);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.5); ctx.strokeStyle = T.creamDark; ctx.stroke();
    // icons: a lollipop (left) and a cupcake (right)
    var s = Math.min(h - 2 * b, (w - 2 * b) / 2.2) * 1.05, iy = y + b + (h - 2.6 * b) / 2 + 0.06 * s;
    var lx = cx - 0.28 * w, kx = cx + 0.26 * w;
    // lollipop
    ctx.beginPath(); ctx.moveTo(lx, iy + 0.45 * s); ctx.lineTo(lx, iy); ctx.lineWidth = Math.max(2, 0.09 * s) + 1.6; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.lineWidth = Math.max(2, 0.09 * s); ctx.strokeStyle = STICK.base; ctx.stroke();
    var lr = 0.27 * s;
    ctx.beginPath(); ctx.arc(lx, iy - 0.12 * s, lr, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(lx, iy - 0.12 * s, lr, 0, Math.PI * 2); ctx.clip();
    ctx.beginPath();
    for (var i = 0; i <= 30; i++) { var u = i / 30, a = u * 2.2 * Math.PI * 2, rr2 = lr * u; if (i) ctx.lineTo(lx + Math.cos(a) * rr2, iy - 0.12 * s + Math.sin(a) * rr2); else ctx.moveTo(lx, iy - 0.12 * s); }
    ctx.lineWidth = Math.max(1.2, 0.09 * s); ctx.strokeStyle = CARD.rose; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(lx, iy - 0.12 * s, lr, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, lw * 0.55); ctx.strokeStyle = T.line; ctx.stroke();
    // cupcake
    var cy0 = iy + 0.45 * s, cwid = 0.5 * s;
    poly(ctx, [[kx - cwid / 2, cy0 - 0.3 * s], [kx + cwid / 2, cy0 - 0.3 * s], [kx + cwid * 0.38, cy0], [kx - cwid * 0.38, cy0]]);
    ctx.fillStyle = AWNING.mint; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.55); ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); for (var k = 1; k < 4; k++) { var xx = kx - cwid / 2 + cwid * k / 4; ctx.moveTo(xx, cy0 - 0.28 * s); ctx.lineTo(kx + (xx - kx) * 0.76, cy0 - 0.02 * s); }
    ctx.lineWidth = Math.max(0.6, lw * 0.3); ctx.strokeStyle = AWNING.mintDark; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx - cwid * 0.58, cy0 - 0.3 * s);
    ctx.quadraticCurveTo(kx - cwid * 0.62, cy0 - 0.52 * s, kx - cwid * 0.3, cy0 - 0.56 * s);
    ctx.quadraticCurveTo(kx - cwid * 0.1, cy0 - 0.78 * s, kx + cwid * 0.12, cy0 - 0.68 * s);
    ctx.quadraticCurveTo(kx + cwid * 0.6, cy0 - 0.64 * s, kx + cwid * 0.58, cy0 - 0.3 * s); ctx.closePath();
    ctx.fillStyle = CARD.rose; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(kx + 0.04 * s, cy0 - 0.76 * s, 0.075 * s, 0, Math.PI * 2); ctx.fillStyle = '#E58C8C'; ctx.fill(); ctx.stroke();
    ell(ctx, kx - cwid * 0.2, cy0 - 0.48 * s, 0.07 * s, 0.03 * s, -0.4); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    // icing pearls along the frame
    signPath(ctx, T.kind, x + b * 0.5, y + b * 0.5, w - b, h - b);
    ctx.setLineDash([0.01, Math.max(4, 0.5 * b + 3)]); ctx.lineWidth = Math.max(1.6, 0.45 * b); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  // ---- the lower candy counter (portrait): fills a tall empty wall under the lowest shelf. Calm on purpose: wide low
  // drawers + a glass case of round jars / macarons in soft pastels — nothing square and card-sized, so nothing looks tappable.
  var COUNTER_PASTEL = ['#F7D9E0', '#D3EEE3', '#FBEAC0', '#E0DAF3', '#D3E8F6'];
  function candyJar(ctx, x, yb, w, h, c, T, lw, q) {   // a round glass jar (base at yb) with a lid and soft candies inside
    var bw = w, bh = h * 0.78, by = yb - bh, rx = bw / 2;
    ell(ctx, x, yb, rx * 0.95, Math.max(1.5, 0.06 * bw), 0); ctx.fillStyle = 'rgba(122,78,58,0.14)'; ctx.fill();
    rr(ctx, x - rx, by, bw, bh, Math.min(rx, bh) * 0.55);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    ctx.save(); ctx.clip();
    var cr = Math.max(2, 0.13 * bw), fillTop = by + bh * 0.3;
    for (var yy = yb - cr * 0.7, rI = 0; yy > fillTop; yy -= cr * 1.5, rI++) for (var xx = x - rx + cr * (rI % 2 ? 1.6 : 0.8); xx < x + rx; xx += cr * 1.7) {
      ctx.beginPath(); ctx.arc(xx, yy, cr, 0, Math.PI * 2);
      var u = q(); ctx.fillStyle = u < 0.45 ? mix(c, T.line, 0.1) : u < 0.8 ? c : mix(c, '#FFFFFF', 0.5); ctx.fill();
      ctx.lineWidth = Math.max(0.5, 0.15 * cr); ctx.strokeStyle = rgba(mix(c, T.line, 0.35), 0.35); ctx.stroke();
    }
    var sh = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.22, 'rgba(255,255,255,0.6)'); sh.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh; ctx.fillRect(x - rx, by, bw, bh);
    ctx.restore();
    rr(ctx, x - rx, by, bw, bh, Math.min(rx, bh) * 0.55); ctx.lineWidth = Math.max(0.8, lw * 0.5); ctx.strokeStyle = rgba(T.line, 0.55); ctx.stroke();
    // neck + lid
    var lh = Math.max(3, h * 0.16), lw2 = bw * 0.62;
    rr(ctx, x - lw2 / 2, by - lh * 0.85, lw2, lh, lh * 0.4);
    ctx.fillStyle = mix(c, T.frame, 0.35); ctx.fill(); ctx.lineWidth = Math.max(0.8, lw * 0.5); ctx.strokeStyle = rgba(T.line, 0.55); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, by - lh * 0.95, Math.max(1.5, lh * 0.32), 0, Math.PI * 2); ctx.fillStyle = mix(c, '#FFFFFF', 0.3); ctx.fill(); ctx.stroke();
  }
  function macaron(ctx, x, yb, w, c, T, lw) {   // a little macaron lying on a shelf (base at yb)
    var h = w * 0.62, sh = h * 0.38;
    ell(ctx, x, yb, w * 0.46, Math.max(1, 0.05 * w), 0); ctx.fillStyle = 'rgba(122,78,58,0.14)'; ctx.fill();
    [[yb - sh * 0.5, 1], [yb - h + sh * 0.5, 1]].forEach(function (p) {
      ell(ctx, x, p[0], w / 2, sh / 2 + 0.5, 0); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = Math.max(0.7, lw * 0.4); ctx.strokeStyle = rgba(T.line, 0.45); ctx.stroke();
    });
    ctx.fillStyle = '#FFF8EE'; ctx.fillRect(x - w * 0.44, yb - h * 0.55, w * 0.88, h * 0.16);
    ell(ctx, x - w * 0.18, yb - h + sh * 0.35, w * 0.14, sh * 0.15, 0); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
  }
  function paintCounter(ctx, R, T, x0, x1, top, bot, lw, q) {
    var cw = R.cw, W = x1 - x0, H = bot - top;
    if (W < 40 || H < 10) return;
    var body = mix(T.frame, T.paper, 0.38), bodyD = mix(T.frame, T.frameDark, 0.25), slab = mix(WAFER.top, '#FFFFFF', 0.2);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // a. candy jars standing on the counter (only when there is room), set back against the wall
    var jarH = H > 0.95 * cw ? clamp(0.3 * H, 0.32 * cw, 0.52 * cw) : 0;
    var ct = Math.max(6, 0.075 * cw), slabY = top + jarH + (jarH ? 0.04 * cw : 0);
    if (jarH) {
      var nj = Math.max(2, Math.min(5, Math.round(W / (0.62 * cw)))), jw = Math.min(0.42 * cw, 0.6 * W / nj);
      for (var j = 0; j < nj; j++) {
        var jx = x0 + W * (j + 0.5) / nj + (j % 2 ? 0.04 : -0.04) * cw, hj = jarH * (j % 2 ? 0.86 : 1);
        if (j === Math.floor(nj / 2) && nj > 2) {   // a little macaron tower on a cake stand in the middle
          // a cake stand: foot + stem + plate, then a little pyramid of macarons resting on the plate
          var sw = 0.4 * cw, stH = Math.min(0.12 * cw, 0.22 * jarH), py = slabY - stH, mw0 = sw * 0.5, mh = mw0 * 0.62;
          ell(ctx, jx, slabY - 0.01 * cw, sw * 0.28, 0.025 * cw, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.8, lw * 0.5); ctx.strokeStyle = rgba(T.line, 0.5); ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; ctx.fillRect(jx - 0.025 * cw, py, 0.05 * cw, stH - 0.01 * cw); ctx.strokeRect(jx - 0.025 * cw, py, 0.05 * cw, stH - 0.01 * cw);
          ell(ctx, jx, py, sw * 0.62, 0.03 * cw, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.stroke();
          var mc = 0;
          [[-0.52, 0], [0.52, 0], [0, 1]].forEach(function (p) { macaron(ctx, jx + p[0] * mw0, py - 0.02 * cw - p[1] * mh * 0.95, mw0, COUNTER_PASTEL[(mc++ + T.seed) % 5], T, lw); });
        } else candyJar(ctx, jx, slabY, jw * (j % 2 ? 0.9 : 1), hj, COUNTER_PASTEL[(j + T.seed) % 5], T, lw, q);
      }
    }
    // b. the counter body
    var bTop = slabY + ct, bH = bot - bTop;
    var bg = ctx.createLinearGradient(0, bTop, 0, bot);
    bg.addColorStop(0, mix(body, '#FFFFFF', 0.12)); bg.addColorStop(1, mix(body, bodyD, 0.4));
    rr(ctx, x0 + 0.02 * cw, bTop - 2, W - 0.04 * cw, bot - bTop + 2, Math.min(6, 0.04 * cw)); ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = rgba(T.line, 0.6); ctx.stroke();
    var pad = Math.max(5, 0.06 * cw), cx0 = x0 + 0.02 * cw + pad, cx1 = x1 - 0.02 * cw - pad, y = bTop + pad;
    // c. a glass display case of macarons (tall bodies only)
    if (bH > 1.0 * cw) {
      var gH = Math.max(0.5 * cw, bH - 2 * pad - clamp(0.42 * bH, 0.4 * cw, 1.3 * cw)), gy1 = y + gH;   // drawers stay low; the case takes the rest
      rr(ctx, cx0, y, cx1 - cx0, gH, Math.min(8, 0.06 * cw));
      ctx.fillStyle = mix(T.paper, '#FFFFFF', 0.55); ctx.fill();
      ctx.save(); ctx.clip();
      var nsh = Math.max(1, Math.round(gH / (0.5 * cw))), rowH = gH / nsh;
      for (var s = 0; s < nsh; s++) {
        var sy = y + rowH * (s + 1) - 0.05 * cw;
        ctx.fillStyle = rgba(T.railDark, 0.25); ctx.fillRect(cx0, sy, cx1 - cx0, Math.max(2, 0.025 * cw));
        // stacks of two macarons, every third slot a small candy jar
        var mw = clamp(0.24 * cw, 12, 0.42 * rowH), nm = Math.max(3, Math.floor((cx1 - cx0 - 0.1 * cw) / (mw * 1.45)));
        for (var k = 0; k < nm; k++) {
          var mx = cx0 + (cx1 - cx0) * (k + 0.5) / nm, mcol = COUNTER_PASTEL[(k + s * 2 + T.seed) % 5];
          if (k % 3 === 1 && rowH > 0.4 * cw) candyJar(ctx, mx, sy, mw * 1.05, Math.min(0.8 * rowH, mw * 1.35), mcol, T, lw, q);
          else { macaron(ctx, mx, sy, mw, mcol, T, lw); if (rowH > 0.38 * cw) macaron(ctx, mx, sy - mw * 0.6, mw * 0.94, COUNTER_PASTEL[(k + s * 2 + T.seed + 2) % 5], T, lw); }
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      poly(ctx, [[cx0 + 0.1 * (cx1 - cx0), gy1], [cx0 + 0.1 * (cx1 - cx0) + 0.1 * cw, gy1], [cx0 + 0.1 * (cx1 - cx0) + 0.1 * cw + 0.5 * gH, y], [cx0 + 0.1 * (cx1 - cx0) + 0.5 * gH, y]]); ctx.fill();
      ctx.restore();
      rr(ctx, cx0, y, cx1 - cx0, gH, Math.min(8, 0.06 * cw)); ctx.lineWidth = Math.max(1.2, lw * 0.7); ctx.strokeStyle = bodyD; ctx.stroke();
      ctx.lineWidth = Math.max(0.8, lw * 0.4); ctx.strokeStyle = rgba(T.line, 0.45); ctx.stroke();
      y = gy1 + pad;
    }
    // d. wide, low drawers with round knobs (2 per row, never square)
    var left = bot - y - 0.6 * pad;
    if (left > 0.1 * cw) {
      var nr = clamp(Math.round(left / (0.38 * cw)), 1, 3), dh = (left - (nr - 1) * 0.5 * pad) / nr;   // low, wide drawers
      var ndc = (cx1 - cx0) > 2.2 * cw ? 3 : 2, dgap = 0.5 * pad, dw = (cx1 - cx0 - (ndc - 1) * dgap) / ndc;
      for (var r = 0; r < nr; r++) for (var c = 0; c < ndc; c++) {
        var dx = cx0 + c * (dw + dgap), dy = y + r * (dh + 0.5 * pad);
        rr(ctx, dx, dy, dw, dh, Math.min(dh * 0.35, 0.08 * cw));
        var dg = ctx.createLinearGradient(0, dy, 0, dy + dh);
        dg.addColorStop(0, mix(body, '#FFFFFF', 0.22)); dg.addColorStop(1, mix(body, bodyD, 0.15));
        ctx.fillStyle = dg; ctx.fill(); ctx.lineWidth = Math.max(0.8, lw * 0.45); ctx.strokeStyle = rgba(T.line, 0.4); ctx.stroke();
        // a dotted icing outline inside the drawer
        rr(ctx, dx + 0.18 * pad + 2, dy + 0.18 * pad + 2, dw - 0.36 * pad - 4, dh - 0.36 * pad - 4, Math.min(dh * 0.3, 0.07 * cw));
        ctx.setLineDash([0.01, Math.max(4, 0.04 * cw)]); ctx.lineWidth = Math.max(1.4, 0.018 * cw); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke(); ctx.setLineDash([]);
        // a round pastel knob
        var kr = clamp(0.16 * dh, 2.5, 0.05 * cw), kx = dx + dw / 2, ky = dy + dh / 2;
        ctx.beginPath(); ctx.arc(kx, ky, kr, 0, Math.PI * 2); ctx.fillStyle = COUNTER_PASTEL[(r * ndc + c + T.seed) % 5]; ctx.fill();
        ctx.lineWidth = Math.max(0.8, lw * 0.45); ctx.strokeStyle = rgba(T.line, 0.55); ctx.stroke();
        ell(ctx, kx - 0.3 * kr, ky - 0.35 * kr, 0.32 * kr, 0.18 * kr, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      }
    }
    // e. the counter-top slab: cream with a scalloped pastel icing rim
    rr(ctx, x0 - 0.01 * cw, slabY, W + 0.02 * cw, ct, Math.min(ct * 0.45, 5));
    var sg = ctx.createLinearGradient(0, slabY, 0, slabY + ct); sg.addColorStop(0, slab); sg.addColorStop(1, mix(WAFER.top, WAFER.base, 0.4));
    ctx.fillStyle = sg; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = rgba(T.line, 0.65); ctx.stroke();
    var nsc = Math.max(6, Math.round(W / Math.max(14, 0.12 * cw))), scw = W / nsc, scr = scw / 2;
    ctx.beginPath(); ctx.moveTo(x0, slabY + ct);
    for (var i = 0; i < nsc; i++) ctx.arc(x0 + scw * i + scr, slabY + ct, scr, Math.PI, 0, true);
    ctx.closePath(); ctx.fillStyle = mix(COUNTER_PASTEL[T.seed % 5], '#FFFFFF', 0.25); ctx.fill();
    ctx.lineWidth = Math.max(0.7, lw * 0.35); ctx.strokeStyle = rgba(T.line, 0.35); ctx.stroke();
    ctx.restore();
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = Math.max(1.6, Math.min(3.2, R.cw / 44)), cw = R.cw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1), A = awningSpan(R);
    var last = R.rows.length ? Math.max.apply(null, R.rows.map(function (r) { return r.y; })) : R.y + 0.6 * R.h;
    var plinth = clamp(R.ground - (last + R.front + R.th + R.drip + 8), 0.06 * cw, 0.32 * cw);
    var fx0 = PL.inner - 0.4 * PL.wd, fx1 = PR.inner + 0.4 * PR.wd, ftop = R.aBot - 0.1 * R.roofH;
    var ix0 = PL.inner + 0.3 * R.pad, ix1 = PR.inner - 0.3 * R.pad, itop = R.aBot, ibot = R.ground - plinth;
    // ---- 1. the gingerbread frame
    rr(ctx, fx0, ftop, fx1 - fx0, R.ground + 1 - ftop, Math.min(14, 0.1 * cw));
    var fg = ctx.createLinearGradient(0, ftop, 0, R.ground);
    fg.addColorStop(0, T.frameLight); fg.addColorStop(0.25, T.frame); fg.addColorStop(1, T.frameDark);
    ctx.fillStyle = fg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 2. the shop's interior: calm wallpaper + glass sheen
    rr(ctx, ix0, itop, ix1 - ix0, ibot - itop, Math.min(10, 0.07 * cw));
    var wg = ctx.createLinearGradient(0, itop, 0, ibot);
    wg.addColorStop(0, mix(T.paper, T.accent, 0.35)); wg.addColorStop(0.5, T.paper); wg.addColorStop(1, mix(T.paper, '#FFFFFF', 0.3));
    ctx.fillStyle = wg; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = rgba(T.accent, 0.55); ctx.strokeStyle = rgba(T.accent, 0.7); ctx.lineWidth = Math.max(1, 0.012 * cw);
    var sp = Math.max(18, 0.2 * cw), x, y;
    if (T.kind === 'block') { for (x = ix0 + sp * 0.25; x < ix1; x += sp) ctx.fillRect(x, itop, sp * 0.42, ibot - itop); }
    else if (T.kind === 'stack') {
      for (y = itop + sp * 0.5, j = 0; y < ibot; y += sp * 0.8, j++) for (x = ix0 + (j % 2 ? sp * 0.5 : 0); x < ix1 + sp; x += sp) {
        ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, 0.06 * sp), 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.beginPath();
      for (x = ix0 - (ibot - itop); x < ix1; x += sp) { ctx.moveTo(x, ibot); ctx.lineTo(x + (ibot - itop), itop); ctx.moveTo(x, itop); ctx.lineTo(x + (ibot - itop), ibot); }
      ctx.stroke();
    }
    var j;
    // the awning's shadow on the wall
    var ag = ctx.createLinearGradient(0, itop, 0, itop + 0.4 * R.roofH + 0.12 * cw);
    ag.addColorStop(0, 'rgba(90,52,40,0.26)'); ag.addColorStop(1, 'rgba(90,52,40,0)');
    ctx.fillStyle = ag; ctx.fillRect(ix0, itop, ix1 - ix0, 0.4 * R.roofH + 0.12 * cw);
    // glass sheen: two soft diagonal bands
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    var gh = ibot - itop;
    poly(ctx, [[ix0 + 0.1 * (ix1 - ix0), ibot], [ix0 + 0.1 * (ix1 - ix0) + 0.12 * cw, ibot], [ix0 + 0.1 * (ix1 - ix0) + 0.12 * cw + 0.6 * gh, itop], [ix0 + 0.1 * (ix1 - ix0) + 0.6 * gh, itop]]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    poly(ctx, [[ix0 + 0.1 * (ix1 - ix0) + 0.2 * cw, ibot], [ix0 + 0.1 * (ix1 - ix0) + 0.26 * cw, ibot], [ix0 + 0.1 * (ix1 - ix0) + 0.26 * cw + 0.6 * gh, itop], [ix0 + 0.1 * (ix1 - ix0) + 0.2 * cw + 0.6 * gh, itop]]); ctx.fill();
    ctx.restore();
    rr(ctx, ix0, itop, ix1 - ix0, ibot - itop, Math.min(10, 0.07 * cw)); ctx.lineWidth = Math.max(1, lw * 0.7); ctx.strokeStyle = T.line; ctx.stroke();
    // piped icing pearls round the window opening
    rr(ctx, ix0 - 0.09 * R.pad, itop - 0.09 * R.pad, ix1 - ix0 + 0.18 * R.pad, ibot - itop + 0.18 * R.pad, Math.min(12, 0.08 * cw));
    ctx.setLineDash([0.01, Math.max(5, 0.05 * cw)]); ctx.lineWidth = Math.max(2.4, 0.03 * cw); ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); ctx.setLineDash([]);
    // ---- 3. the plinth: candy buttons along the gingerbread base
    if (plinth > 10) {
      var nb = Math.max(3, Math.round((ix1 - ix0) / Math.max(40, 0.45 * cw)));
      for (var bi = 0; bi < nb; bi++) {
        var bx = ix0 + (ix1 - ix0) * (bi + 0.5) / nb, by = ibot + plinth * 0.55, br = Math.min(plinth * 0.22, 0.06 * cw);
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = FLAGS[(bi + T.seed) % FLAGS.length]; ctx.fill();
        ctx.lineWidth = Math.max(0.8, lw * 0.5); ctx.strokeStyle = T.line; ctx.stroke();
        ell(ctx, bx - 0.3 * br, by - 0.35 * br, 0.35 * br, 0.2 * br, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
      }
    }
    // ---- 3b. portrait: a calm candy counter fills a tall empty wall under the lowest shelf (landscape: nothing changes)
    if (R.rows.length) {
      var shelfBot = last + R.front + R.th;
      if (ibot - shelfBot > 0.35 * cw) {
        var cTop = shelfBot + R.drip + Math.min(0.1 * cw, 0.12 * (ibot - shelfBot));
        paintCounter(ctx, R, T, ix0 + 0.02 * cw, ix1 - 0.02 * cw, cTop, ibot, lw, rng(T.seed * 131 + 7));
      }
    }
    // ---- 4. wafer shelves (top exactly at row.y) with icing drips
    R.rows.forEach(function (row) {
      var e0 = Math.max(row.e0, PL.x0 + 0.3 * PL.wd), e1 = Math.min(row.e1, PR.x1 - 0.3 * PR.wd);
      var yb = row.y - R.back, yf = row.y + R.front, y1 = yf + R.th, th = R.th;
      // shadow on the wall under the shelf
      var sg = ctx.createLinearGradient(0, y1, 0, y1 + 0.2 * cw);
      sg.addColorStop(0, 'rgba(90,52,40,0.24)'); sg.addColorStop(1, 'rgba(90,52,40,0)');
      ctx.fillStyle = sg; ctx.fillRect(Math.max(e0, ix0), y1, Math.min(e1, ix1) - Math.max(e0, ix0), 0.2 * cw);
      // top plane
      rr(ctx, e0 + 0.02 * cw, yb, e1 - e0 - 0.04 * cw, yf - yb + 2, Math.min(3, R.back));
      ctx.fillStyle = T.railTop; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.7); ctx.strokeStyle = T.line; ctx.stroke();
      // contact shade under every card slot
      row.pods.forEach(function (px) { ell(ctx, px, row.y, 0.4 * cw, Math.max(1.5, 0.022 * cw), 0); ctx.fillStyle = 'rgba(122,78,58,0.16)'; ctx.fill(); });
      // the front face: two crisp wafer layers with a waffle grid + a cream filling stripe
      rr(ctx, e0, yf, e1 - e0, th, Math.min(th * 0.2, 4));
      var lg = ctx.createLinearGradient(0, yf, 0, y1);
      lg.addColorStop(0, mix(T.rail, '#FFFFFF', 0.25)); lg.addColorStop(1, mix(T.rail, T.railDark, 0.35));
      ctx.fillStyle = lg; ctx.fill();
      ctx.save(); ctx.clip();
      var gs = Math.max(5, 0.055 * cw);
      ctx.beginPath();
      for (var gx = e0 - th; gx < e1 + th; gx += gs) { ctx.moveTo(gx, yf); ctx.lineTo(gx + th, y1); ctx.moveTo(gx + th, yf); ctx.lineTo(gx, y1); }
      ctx.lineWidth = Math.max(1, 0.011 * cw); ctx.strokeStyle = rgba(T.railDark, 0.55); ctx.stroke();
      ctx.fillStyle = rgba('#FFFFFF', 0.35); ctx.fillRect(e0, yf + 1, e1 - e0, Math.max(1, th * 0.1));
      ctx.fillStyle = WAFER.cream; ctx.fillRect(e0, yf + th * 0.42, e1 - e0, th * 0.18);
      ctx.fillStyle = rgba(T.railDark, 0.5); ctx.fillRect(e0, yf + th * 0.4, e1 - e0, Math.max(0.8, th * 0.04));
      ctx.fillStyle = rgba(T.railDark, 0.5); ctx.fillRect(e0, yf + th * 0.6, e1 - e0, Math.max(0.8, th * 0.04));
      ctx.restore();
      rr(ctx, e0, yf, e1 - e0, th, Math.min(th * 0.2, 4)); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      // icing along the bottom edge with drips
      var iy = y1 - th * 0.12, n = Math.max(4, Math.round((e1 - e0) / Math.max(16, 0.13 * cw)));
      ctx.beginPath(); ctx.moveTo(e0 + 2, iy);
      for (var k = 0; k < n; k++) {
        var xa = e0 + 2 + (e1 - e0 - 4) * k / n, xb = e0 + 2 + (e1 - e0 - 4) * (k + 1) / n, xm = (xa + xb) / 2;
        var dl = (k + T.seed) % 3 === 0 ? R.drip * (0.6 + 0.4 * q()) : R.drip * (0.2 + 0.2 * q()), dw = Math.min((xb - xa) * 0.28, 0.035 * cw);
        ctx.lineTo(xm - dw, y1 + 1); ctx.lineTo(xm - dw, y1 + dl - dw); ctx.arc(xm, y1 + dl - dw, dw, Math.PI, 0, true); ctx.lineTo(xm + dw, y1 + 1);
        ctx.quadraticCurveTo(xb - (xb - xa) * 0.15, y1 + 0.18 * th, xb, y1 + 1);
      }
      ctx.lineTo(e1 - 2, iy); ctx.closePath();
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = Math.max(0.9, lw * 0.5); ctx.strokeStyle = '#CDB8A4'; ctx.stroke();
    });
    // ---- 5. candy-cane pillars
    drawCane(ctx, R, T, PL, lw); drawCane(ctx, R, T, PR, lw);
    // ---- 6. the striped awning (mint + cream) with a scalloped edge and a gingerbread valance roll
    var ax0 = A.x0, ax1 = A.x1, ins = A.ins, aT = R.aTop, aB = R.aBot;
    var ns = Math.max(4, Math.round((ax1 - ax0) / clamp(0.2 * cw, 14, 30)));
    if (ns % 2) ns++;
    var swd = (ax1 - ax0) / ns, sr = swd / 2, sd = sr * 0.9;
    function topX(i) { return ax0 + ins + (ax1 - ax0 - 2 * ins) * i / ns; }
    function botX(i) { return ax0 + swd * i; }
    // drop shadow under the awning onto the frame
    ctx.beginPath(); ctx.moveTo(ax0 + 3, aB + 3);
    for (var i0 = 0; i0 < ns; i0++) ctx.arc(botX(i0) + sr + 3, aB + 3, sr, Math.PI, 0, true);
    ctx.lineTo(ax1 + 3, aB - 4); ctx.lineTo(ax0 + 3, aB - 4); ctx.closePath(); ctx.fillStyle = 'rgba(90,52,40,0.2)'; ctx.fill();
    for (var i = 0; i < ns; i++) {
      ctx.beginPath(); ctx.moveTo(topX(i), aT); ctx.lineTo(topX(i + 1), aT); ctx.lineTo(botX(i + 1), aB);
      ctx.arc(botX(i) + sr, aB, sr, 0, Math.PI, false); ctx.closePath();
      var even = i % 2 === 0, sg2 = ctx.createLinearGradient(0, aT, 0, aB + sd);
      sg2.addColorStop(0, mix(even ? T.awning : T.cream, even ? T.awningDark : T.creamDark, 0.45)); sg2.addColorStop(0.55, even ? T.awning : T.cream); sg2.addColorStop(1, mix(even ? T.awning : T.cream, '#FFFFFF', 0.25));
      ctx.fillStyle = sg2; ctx.fill();
    }
    // the outline round the whole awning + scallop seams
    ctx.beginPath(); ctx.moveTo(topX(0), aT); ctx.lineTo(topX(ns), aT); ctx.lineTo(botX(ns), aB);
    for (var i2 = ns - 1; i2 >= 0; i2--) ctx.arc(botX(i2) + sr, aB, sr, 0, Math.PI, false);
    ctx.closePath(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); for (var i3 = 1; i3 < ns; i3++) { ctx.moveTo(topX(i3), aT); ctx.lineTo(botX(i3), aB); }
    ctx.lineWidth = Math.max(0.8, lw * 0.4); ctx.strokeStyle = rgba(T.awningDark, 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(botX(0), aB - sr * 0.25); ctx.lineTo(botX(ns), aB - sr * 0.25);
    ctx.lineWidth = Math.max(1, lw * 0.5); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
    // the valance roll on top
    var vh = Math.max(6, 0.2 * R.roofH);
    rr(ctx, ax0 + ins - vh * 0.6, aT - vh / 2, ax1 - ax0 - 2 * ins + 1.2 * vh, vh, vh / 2);
    var vg = ctx.createLinearGradient(0, aT - vh / 2, 0, aT + vh / 2);
    vg.addColorStop(0, T.frameLight); vg.addColorStop(1, T.frameDark);
    ctx.fillStyle = vg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax0 + ins, aT); ctx.lineTo(ax1 - ins, aT);
    ctx.setLineDash([0.01, Math.max(5, 0.9 * vh)]); ctx.lineWidth = Math.max(2, 0.36 * vh); ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); ctx.setLineDash([]);
    // peppermint finials over the pillars
    [PL, PR].forEach(function (P) {
      var fx = (P.x0 + P.x1) / 2, fr = Math.max(6, 0.42 * P.wd), fy = aT - vh / 2 - fr * 0.8;
      ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      for (var w8 = 0; w8 < 6; w8++) {
        var a0 = w8 * Math.PI / 3, a1 = a0 + Math.PI / 6;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + Math.cos(a0 - 0.8) * fr * 0.6, fy + Math.sin(a0 - 0.8) * fr * 0.6, fx + Math.cos(a0) * fr, fy + Math.sin(a0) * fr);
        ctx.arc(fx, fy, fr, a0, a1); ctx.closePath(); ctx.fillStyle = T.stripe; ctx.fill();
      }
      ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, lw * 0.7); ctx.strokeStyle = T.line; ctx.stroke();
      ell(ctx, fx - 0.35 * fr, fy - 0.4 * fr, 0.3 * fr, 0.15 * fr, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
    });
    // ---- 7. the sign
    drawSign(ctx, R, T, lw);
    // ---- 8. seasons
    var ds = Math.max(8, 0.12 * cw);
    if (T.season === 3) {
      snowCap(ctx, ax0 + ins - vh * 0.4, ax0 + ins + 0.3 * (ax1 - ax0), aT - vh * 0.35, ds, q);
      snowCap(ctx, ax1 - ins - 0.26 * (ax1 - ax0), ax1 - ins + vh * 0.4, aT - vh * 0.35, ds, q);
      snowCap(ctx, R.x + R.w / 2 - R.signW * 0.45, R.x + R.w / 2 + R.signW * 0.45, R.signBot - R.signH + 2, ds * 0.8, q);
      R.rows.forEach(function (row) {
        var e0 = Math.max(row.e0, PL.x0 + 0.3 * PL.wd), e1 = Math.min(row.e1, PR.x1 - 0.3 * PR.wd);
        snowCap(ctx, e0 + 0.3 * PL.wd, e0 + 0.3 * PL.wd + 0.22 * cw, row.y - R.back + 1, ds * 0.7, q);
        snowCap(ctx, e1 - 0.3 * PR.wd - 0.22 * cw, e1 - 0.3 * PR.wd, row.y - R.back + 1, ds * 0.7, q);
      });
    } else if (T.season === 0) {
      [[ax0 + ins + 0.6 * vh, -1], [ax1 - ins - 0.6 * vh, 1]].forEach(function (p) {
        for (var b2 = 0; b2 < 3; b2++) blossom(ctx, p[0] - p[1] * b2 * 0.09 * cw, aT - vh * 0.5 - (b2 % 2) * 0.03 * cw, Math.max(4, 0.05 * cw), b2 % 2 ? '#FBE3EA' : '#F6CFDC', '#D79AAE');
      });
    } else if (T.season === 2) {
      [[ax0 + ins + 0.4 * vh, 1], [ax1 - ins - 0.4 * vh, -1]].forEach(function (p) {
        for (var l2 = 0; l2 < 3; l2++) toffeeLeaf(ctx, p[0] + p[1] * l2 * 0.07 * cw, aT - vh * 0.35, Math.max(6, 0.09 * cw), -Math.PI / 2 + p[1] * (0.5 + 0.5 * l2));
      });
    } else {   // summer: a sunny glint on the glass
      sparkle(ctx, ix1 - 0.18 * cw, itop + 0.5 * R.roofH + 0.1 * cw, Math.max(4, 0.06 * cw), 0.7);
    }
  }
  function siteBounds(R) {
    var A = awningSpan(R);
    var x0 = Math.min(R.x - 0.6 * R.pad, A.x0 - 0.4 * R.roofH), x1 = Math.max(R.x + R.w + 0.6 * R.pad, A.x1 + 0.4 * R.roofH);
    R.rows.forEach(function (r) { x0 = Math.min(x0, r.e0); x1 = Math.max(x1, r.e1); });
    var top = Math.min(R.signBot - R.signH, R.aTop - 0.2 * R.roofH - Math.max(12, 0.36 * pillarSpec(R, -1).wd * 2.2)) - 0.12 * R.cw - 24;
    var bx = Math.floor(x0 - 24), by = Math.floor(top);
    var bot = R.ground + 10;
    R.rows.forEach(function (r) { bot = Math.max(bot, r.y + R.front + R.th + R.drip + 0.2 * R.cw + 4); });
    return { x: bx, y: by, w: Math.ceil(x1 + 24 - bx), h: Math.ceil(bot - by) };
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
  // the cards' bottom line of a row = the wafer shelf top (flat)
  function vineY(row, x, t, i, sway) { return row ? num(row.y, 0) : 0; }
  function railY(row, cw) { return row ? num(row.y, 0) : 0; }
  function drawPad(ctx, x, y, w, opt) {   // a soft contact shadow on the shelf top under a card
    opt = opt || {};
    x = num(x, 0); y = num(y, 0); w = Math.max(8, num(w, 120));
    var lt = clamp(num(opt.light, 0), 0, 1);
    ctx.save();
    if (lt > 0.01) {
      var g = ctx.createRadialGradient(x, y, 0.05 * w, x, y, 0.55 * w);
      g.addColorStop(0, rgba(GOLDGLOW, 0.45 * lt)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ell(ctx, x, y, 0.55 * w, 0.1 * w, 0); ctx.fill();
    }
    ell(ctx, x, y, 0.42 * w, Math.max(1.5, 0.025 * w), 0); ctx.fillStyle = 'rgba(122,78,58,0.2)'; ctx.fill();
    ctx.restore();
  }
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var season = clamp(num(opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, season);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1), t = num(opt.t, 0);
    var key = ['s', T.frame, T.dark, T.rail, T.flag, T.accent, T.kind, T.seed, season, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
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
    // live: two sugar sparkles twinkle on the sign
    var cx = R.x + R.w / 2;
    [[-0.5, -0.95, 0], [0.48, -0.2, 1]].forEach(function (p, i) {
      var on = Math.max(0, Math.sin(t * (1.7 + 0.4 * i) + i * 2.3));
      if (on > 0.05) { sparkle4(ctx, cx + p[0] * R.signW, R.signBot + p[1] * R.signH, Math.max(2.5, 0.1 * R.signH) * on, 0); ctx.fillStyle = rgba(mix(LIGHTS[p[2]], '#FFFFFF', 0.5), 0.95 * on); ctx.fill(); }
    });
    if (light > 0.01) {   // cheer: a warm candy-gold glow over the shop
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF1C2', 0.32 * light)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ candy bunting (cheer)
  function drawGarland(ctx, x0, y0, x1, y1, t) {
    x0 = num(x0, 0); y0 = num(y0, 0); x1 = num(x1, x0 + 100); y1 = num(y1, y0); t = num(t, 0);
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), sag = len * (0.08 + 0.01 * Math.sin(t * 1.4));
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    var fs = clamp(len / 16, 9, 26), n = Math.max(3, Math.floor(len / (fs * 1.35)));
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.4, fs * 0.2); ctx.strokeStyle = WOOD.ropeDark; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, fs * 0.1); ctx.strokeStyle = WOOD.rope; ctx.stroke();
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, a = 1 - u;
      var px = a * a * x0 + 2 * a * u * mx + u * u * x1, py = a * a * y0 + 2 * a * u * my + u * u * y1;
      var tx = 2 * a * (mx - x0) + 2 * u * (x1 - mx), ty = 2 * a * (my - y0) + 2 * u * (y1 - my);
      var sw = Math.sin(t * 2.6 + i * 0.9) * 0.16, c = BUNTING[i % BUNTING.length];
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(ty, tx) * 0.5 + sw);
      poly(ctx, [[-fs * 0.42, 0], [fs * 0.42, 0], [0, fs * 0.95]]);
      ctx.fillStyle = c; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, fs * 0.07); ctx.strokeStyle = mix(c, COCOA, 0.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, fs * 0.32, fs * 0.1, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  SC.ClamArt = {
    YELLOW_LINE: YELLOW_LINE, NAVY: NAVY, COCOA: COCOA,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, CARD: CARD, HULL: HULL, PORT: PORT, STONE: STONE, GEODE: GEODE, UNDER: UNDER,
    AMBER: AMBER, GOLDGLOW: GOLDGLOW, HINT: HINT, FERN: FERN, STICK: STICK, SPROUT_STAR: SPROUT_STAR, PADGLOW: PADGLOW, LIGHTS: LIGHTS,
    GINGERS: GINGERS, STEELS: STEELS, ROCKS: ROCKS, BARKS: BARKS, WAFER: WAFER, AWNING: AWNING, CANES: CANES, WALLS: WALLS,
    KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, CABLE: CABLE, MOSS: MOSS, GOLD: GOLD, INK: INK, STEM: STEM,
    DOT_LAYOUTS: DOTS, SEASONS: ['spring', 'summer', 'autumn', 'winter'],
    drawLeaf: drawLeaf, drawCard: drawLeaf, drawPod: drawLeaf, drawStone: drawLeaf, drawFace: drawFace,
    drawTree: drawTree, drawShop: drawTree, drawStation: drawTree, drawSite: drawTree,
    drawThing: drawThing, drawButterfly: drawSweet, drawSweet: drawSweet, drawSparkle: drawSweet, drawDragonfly: drawSweet,
    drawGarland: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawLollipop: drawLollipop, drawFern: drawFern, drawSprout: drawFern, drawPad: drawPad, drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, vineY: vineY, ledgeY: vineY, shelfY: vineY, railY: railY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, season) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, season), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the left / right pillars (tests: pillars never under a card)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.SC = window.SC || {}) : (globalThis.SC = globalThis.SC || {}));
