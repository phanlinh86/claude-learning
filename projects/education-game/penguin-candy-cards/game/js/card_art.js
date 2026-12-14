// KC.CardArt — code-drawn round space pods that float-twirl open to show a cream porthole with the face, the space station
// (lilac-steel truss frame, one rail per row with a glowing docking pad under each pod, antenna lights + signal flags on the
// top band, side pylons), star sprouts, shooting sparkles, colour things, signal-flag bunting and the star for
// Popo's Star Pods (character artist B). Contract: docs/DESIGN.md §1–§3.
// Classic script; safe to require() in node: document / canvases are only touched lazily inside draw calls (no canvas →
// everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (aliases drawPod, drawStone) a round space pod in the w × h card: pearl hull
//                                          ≈ 0.90w × 0.88h, its BOTTOM at y = +h/2 (hull centre y = +0.06h), two tiny
//                                          side thrusters, an antenna with a warm bulb on top (reaches ≈ −0.49h).
//                                          Turn about the VERTICAL axis: sx = cos(open·π). The hull stays round (it narrows
//                                          a little, never below 0.82, so it never vanishes edge-on); the front decal
//                                          slides toward the rim and is scaled horizontally by |sx|; thrusters and panel
//                                          seams orbit with the turn. sx ≥ 0 → the closed hatch (mint trim ring, 4 rivets,
//                                          crescent-moon emblem — identical on every pod); sx < 0 → the open porthole: cream
//                                          glass disc (≈ 0.72w) ringed by the mint trim with a glassy highlight arc, and the
//                                          face on it. The star sprout (bloom) grows from the docking pad at the pod's lower
//                                          right (geometry().fern), never wider than x = +0.68w.
//   drawFace(ctx, w, h, face, opt)          the face alone on a cream porthole tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          NOT centred: the SPACE STATION in rect = layout.grid.building
//                                          {x, y, w, h, roofH, pad, rows:[{y (= pod bottoms), x0, x1, pods?:[x…]}], cw?, pods?}
//                                          rail top = row.y + 0.10·cw; docking pads at row.pods (else inferred from the grid)
//   drawPad(ctx, x, y, w, opt)              one docking-pad ring centred at x on a rail top y for a pod of width w
//                                          (opt.light 0..1 brighter, opt.t twinkle) — for the renderer if it draws pads itself
//   drawFern(ctx, x, y, size, b, season, color, t)  (alias drawSprout) the STAR SPROUT: base (x, y) = the pod-bottom line
//                                          above the docking pad (stem starts on the rail top y + size/6), b 0..1.2
//   drawThing(ctx, obj, colorKey, size)     butterfly | balloon | flower | kite | cup | boot, fits a size × size box
//   drawButterfly(ctx, colorKey, size, flap) (alias drawSparkle) a SHOOTING SPARKLE / tiny comet: head up, tail down,
//                                          length ≈ size, flap = phase (rad) → twinkle; hex ok
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; tiny signal flags on a sagging cable, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h, stem)                    the pod's parts in local coords: {top, body, face, bottom, fern, pivot, …}
//   vineY(row, x, t, i, sway)               (alias ledgeY) the pods' bottom line of the row (flat) = row.y
//   railY(row, cw)                          the rail top = row.y + 0.10·cw
//
// drawLeaf opt: { light 0..1 (starlight-gold match halo + rim), glow 0..1 (soft white-cyan hint halo), bloom 0..1.2 (star
//   sprout), squash 0..1 (landing squash, anchored at the bottom, widens to keep volume), bounce px / wiggle rad (the
//   picture only), sprite(name, x, y, size), night 0..1 (cool tint), season 0..3 (sprout tint only), fern '#hex' (stem
//   tint), noFern (true → skip the sprout: the renderer draws drawFern(...) pad-fixed itself), t (s, antenna twinkle), alpha }.
//   opt.stem / leaf / vine / flower are ignored (Lolo leftovers). The lift and the tilt are the renderer's transform.
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring round the cream porthole on any kind) }
// drawTree tree: the world's w.building. Station fields (any may be missing): frame / frameDark (steel tint), rail /
//   railDark, flag (one accent flag, softened), light (pad glow tint), kind, seed. Bao's names map onto them: rock /
//   rockDark → frame tint, ledge / ledgeDark → rail tint, fern → sprout stem tint; Lolo's bark / barkDark / flower still
//   work. Every world colour is pulled strongly toward lilac-steel so the station stays calm. kind 'block' (lattice
//   pylon) | 'stack' (stacked round modules) | 'spire' (tapering mast with a little dish); quarry / mesa / cliff and
//   kapok / fig / palm map to these; seed = light / flag variation.
// drawTree opt: { season 0..3 (planet light tint; winter frost caps), light 0..1 (cheer glow), night 0..1, t (antenna
//   lights blink) }. Rails run 0.3·cw past row.x0 / row.x1 like Bao's ledges, thickness 0.09·cw.
// Bitmaps cached per (key, size bucket of 2 px, device scale from the context's Y axis): face contents (transparent), the
// hull, the hatch, the porthole per parity, stations (≤ 4 bitmaps). Halos, rims, thrusters, seams, antenna, the sprout and
// the station's blinking lights are drawn live (a handful of vector paths).
(function (KC) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var NAVY = '#2E2A44';   // outlines (never pure black)
  // the pod (DESIGN §3): pearl hull, mint trim ring, grey thrusters, the hatch side (identical on every pod)
  var HULL = { base: '#EEF0F7', shade: '#BAC1D8', light: '#FFFFFF', line: NAVY, deep: '#959DBA', trim: '#7FD1C7', trimDark: '#4E9E95',
    trimLight: '#C2EEE7', thruster: '#9AA3BC', thrusterDark: '#6C7491', hatch: '#DDE1EE', hatchDark: '#C3C9DC', rivet: '#A4ACC6',
    moon: '#C9C0EC', moonDark: '#8E84C4', bulb: '#FFF4D6', bulbGlow: '#FFE7A8', flame: '#FFC98A' };
  // the open porthole: cream glass (the face sits on it), mint trim ring, glassy highlights
  var PORT = { fill: '#FFF6E4', fill2: '#FBEBD0', rim: HULL.trim, line: '#9FB9C9', deep: HULL.trimDark, hi: '#FFFFFF', lit: '#FFF1CC' };
  var STONE = HULL, GEODE = PORT, UNDER = PORT;   // Bao's / Lolo's names (render / tests may still read UNDER.fill)
  var GOLDGLOW = '#FFD86B', AMBER = GOLDGLOW, HINT = '#CFF4FF';
  // star sprout: a slim glowing mint stem (never answer green) + a starlight-gold star
  var FERN = { base: '#8FDCCF', dark: '#4E9E95', light: '#D8F7F1' };
  var SPROUT_STAR = { base: '#FFD86B', dark: '#C98F1C', light: '#FFF3C4' };
  var STEM = { base: '#6E8F3A', dark: '#46612A' };   // flower-thing stems
  var GOLD = AMBER;
  var INK = { ink: '#3D2814', soft: '#EADCC2' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['butterfly', 'balloon', 'flower', 'kite', 'cup', 'boot'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // planet marbles by n (never yellow/green on the cream)
  // station steel (calm lilac / blue / rose / sage greys; DESIGN §3: calmer than the answer colours) and pylon styles
  var STEELS = { lilac: ['#BDB8D8', '#837FA6'], blue: ['#B3BED6', '#7A88A6'], rose: ['#C9B8CB', '#927D93'], sage: ['#B7C6C6', '#7E918F'] };
  var ROCKS = STEELS, BARKS = STEELS;   // Bao's / Lolo's names
  var STEEL = STEELS.lilac[0];
  var KINDS = ['block', 'stack', 'spire'];
  var KIND_ALIAS = { kapok: 'block', fig: 'stack', palm: 'spire', mesa: 'block', quarry: 'stack', cliff: 'spire', lattice: 'block', modules: 'stack', mast: 'spire' };
  // planet light on the station per season (spring rosy, summer warm, autumn amber, winter cool) [tint, amount]
  var SEASON_TINT = [['#E8C8DA', 0.10], ['#F2E2B8', 0.10], ['#E8BE8E', 0.12], ['#CFE0F0', 0.18]];
  var FLAGS = ['#E3A99A', '#8FC9C1', '#E6D39E', '#B9ADDB', '#A9C3E6'];
  var BUNTING = ['#F2B8A0', '#F0DCA8', '#A9D6C9', '#C9B6E8', '#F5C3D6', '#BFD8F0'];
  var CABLE = { base: '#A9A6C6', dark: '#5E5A80' };
  var WOOD = { base: CABLE.base, dark: CABLE.dark, rope: CABLE.base, ropeDark: CABLE.dark };   // old name
  var PADGLOW = '#9FEDE3';   // docking-pad ring glow (soft mint-cyan, calm)
  var LIGHTS = ['#FFE7A8', '#AEEFE6', '#F7C1CF'];   // antenna bulbs (warm white, mint, soft pink)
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

  // ================================================================ shooting sparkle (drawButterfly) — head up, tail down
  function sparkle4(ctx, x, y, r, rot) {   // a 4-point twinkle path
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.quadraticCurveTo(0.12 * r, -0.12 * r, r, 0); ctx.quadraticCurveTo(0.12 * r, 0.12 * r, 0, r);
    ctx.quadraticCurveTo(-0.12 * r, 0.12 * r, -r, 0); ctx.quadraticCurveTo(-0.12 * r, -0.12 * r, 0, -r);
    ctx.closePath(); ctx.restore();
  }
  function drawSparkle(ctx, colorKey, size, flap) {
    var s = Math.max(4, num(size, 40)), f = num(flap, 0), c = col(colorKey);
    var tw = 0.5 + 0.5 * Math.sin(f), hy = -0.24 * s;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the tail: a soft tapering streak (wobbles a little with the phase)
    var wob = 0.03 * s * Math.sin(f * 0.7);
    ctx.beginPath(); ctx.moveTo(-0.1 * s, hy);
    ctx.quadraticCurveTo(-0.07 * s + wob, 0.12 * s, wob * 2, 0.52 * s);
    ctx.quadraticCurveTo(0.07 * s + wob, 0.12 * s, 0.1 * s, hy);
    ctx.closePath();
    var tg = ctx.createLinearGradient(0, hy, 0, 0.52 * s);
    tg.addColorStop(0, rgba(c.light, 0.9)); tg.addColorStop(0.5, rgba(c.light, 0.4)); tg.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = tg; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-0.035 * s, hy); ctx.quadraticCurveTo(wob, 0.05 * s, wob * 1.4, 0.34 * s); ctx.quadraticCurveTo(wob, 0.05 * s, 0.035 * s, hy); ctx.closePath();
    var cg = ctx.createLinearGradient(0, hy, 0, 0.34 * s);
    cg.addColorStop(0, 'rgba(255,255,255,0.95)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg; ctx.fill();
    // a few trailing glitter dots
    for (var i = 0; i < 3; i++) {
      var dy = (0.1 + 0.14 * i) * s, dx = (i % 2 ? 1 : -1) * (0.08 + 0.02 * i) * s * (0.6 + 0.4 * Math.sin(f + i * 2.1));
      ctx.beginPath(); ctx.arc(dx, dy, Math.max(0.8, (0.035 - 0.008 * i) * s), 0, Math.PI * 2);
      ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : c.light, 0.85 - 0.2 * i); ctx.fill();
    }
    // the glowing head
    var hr = 0.24 * s;
    var g = ctx.createRadialGradient(0, hy, 0.02 * s, 0, hy, hr);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, rgba(c.light, 0.7)); g.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.fill();
    var sr = 0.2 * s * (0.88 + 0.24 * tw);
    sparkle4(ctx, 0, hy, sr, 0.25 * Math.sin(f * 0.5));
    ctx.fillStyle = mix(c.light, '#FFFFFF', 0.55); ctx.fill();
    ctx.lineWidth = Math.max(0.8, 0.022 * s) * lineK(c); ctx.strokeStyle = rgba(lineCol(c), 0.75); ctx.stroke();
    sparkle4(ctx, 0, hy, sr * 0.55, 0.785 + 0.25 * Math.sin(f * 0.5));
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, hy, Math.max(0.8, 0.05 * s), 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.restore();
  }

  // ================================================================ pod geometry (local coords, card centred in w × h)
  function geometry(w, h, stem) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var rx = 0.45 * w, ry = 0.44 * h, cy = h / 2 - ry;   // hull centre 0.06h below the card centre
    var pr = 0.36 * w, tr = 0.405 * w;                   // porthole glass radius / trim ring outer radius
    var fern = { x: 0.4 * w, y: h / 2, size: 0.6 * h };  // = world bloomDx 0.40
    return {
      w: w, h: h, stem: 0, top: cy - ry, notch: cy - ry, tip: { x: 0, y: h / 2 },
      body: { cx: 0, cy: cy, rx: rx, ry: ry, w: 2 * rx, h: 2 * ry },
      // face: x / y = the centre of the cream porthole; cx / cy / w / h = the picture box (centred there)
      face: { x: 0, y: cy, r: pr, rx: pr, ry: Math.min(pr, 0.4 * h), cx: 0, cy: cy, w: 0.6 * w, h: Math.min(0.58 * w, 0.62 * h) },
      trim: { r: tr }, hatch: { r: tr },
      antenna: { x: 0, y: cy - ry, len: 0.08 * h, bulb: 0.045 * w },
      thruster: { y: cy + 0.18 * ry, len: 0.075 * w, r: 0.055 * w },
      bottom: [0, h / 2], fern: fern, sprout: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      pad: { x: 0, y: h / 2 + 0.1 * h, rx: 0.3 * w },
      thick: 0, pivot: { x: 0, y: h / 2 }
    };
  }
  function sparkle(ctx, x, y, r, a) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fillStyle = 'rgba(255,255,255,' + (a == null ? 1 : a) + ')'; ctx.fill();
  }

  // ---- the pearl hull (no decal): W × H = the hull box (cached)
  function paintHull(ctx, W, H) {
    var a = W / 2, b = H / 2, lw = Math.max(2, 0.032 * W);
    ell(ctx, 0, 0, a, b, 0);
    var g = ctx.createRadialGradient(-0.34 * a, -0.42 * b, 0.05 * a, -0.08 * a, -0.06 * b, 1.12 * a);
    g.addColorStop(0, HULL.light); g.addColorStop(0.48, HULL.base); g.addColorStop(1, HULL.shade);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ell(ctx, 0, 0, a, b, 0); ctx.clip();
    // one-step cel shade: a crescent on the lower right
    ctx.beginPath(); ctx.ellipse(0, 0, 1.2 * a, 1.2 * b, 0, 0, Math.PI * 2); ctx.ellipse(-0.09 * a, -0.11 * b, 0.97 * a, 0.96 * b, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(HULL.deep, 0.45); ctx.fill('evenodd');
    // soft mint bounce light from the docking pad below
    var bg = ctx.createRadialGradient(0, 1.05 * b, 0.05 * a, 0, 1.05 * b, 0.75 * a);
    bg.addColorStop(0, rgba(PADGLOW, 0.45)); bg.addColorStop(1, rgba(PADGLOW, 0));
    ctx.fillStyle = bg; ctx.fillRect(-a, 0, 2 * a, b);
    // a belly band (a slim seam ring round the bottom) + tiny bolts
    ctx.beginPath(); ctx.ellipse(0, 0.62 * b, 0.82 * a, 0.2 * b, 0, 0.15, Math.PI - 0.15);
    ctx.lineWidth = Math.max(1, 0.016 * W); ctx.strokeStyle = rgba(HULL.deep, 0.55); ctx.stroke();
    ctx.restore();
    // highlight upper left
    ell(ctx, -0.5 * a, -0.56 * b, 0.22 * a, 0.1 * b, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
    ell(ctx, -0.67 * a, -0.34 * b, 0.05 * a, 0.035 * b, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    ell(ctx, 0, 0, a, b, 0); ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = HULL.line; ctx.stroke();
  }
  // a crescent moon (outer circle R1 at (0,0) minus a circle R2 at (dx, dy)), sampled as a polygon
  function crescentPath(ctx, R1, R2, dx, dy) {
    var d = Math.hypot(dx, dy), gam = Math.atan2(dy, dx);
    var aa = (R1 * R1 - R2 * R2 + d * d) / (2 * d), beta = Math.acos(clamp(aa / R1, -1, 1));
    var p1 = [Math.cos(gam + beta) * R1, Math.sin(gam + beta) * R1], p2 = [Math.cos(gam - beta) * R1, Math.sin(gam - beta) * R1];
    var d1 = Math.atan2(p1[1] - dy, p1[0] - dx), d2 = Math.atan2(p2[1] - dy, p2[0] - dx);
    ctx.beginPath();
    var N = 28, i, t;
    for (i = 0; i <= N; i++) { t = gam + beta + (2 * Math.PI - 2 * beta) * i / N; if (i) ctx.lineTo(Math.cos(t) * R1, Math.sin(t) * R1); else ctx.moveTo(Math.cos(t) * R1, Math.sin(t) * R1); }
    // inner arc from p2 back to p1, the side facing the outer centre
    var span = d1 - d2; while (span > 0) span -= 2 * Math.PI;   // go the short way through gam + π
    if (span < -Math.PI * 1.999) span += 2 * Math.PI;
    var mid = d2 + span / 2;
    if (Math.cos(mid - (gam + Math.PI)) < 0) span += 2 * Math.PI;
    for (i = 1; i <= N; i++) { t = d2 + span * i / N; ctx.lineTo(dx + Math.cos(t) * R2, dy + Math.sin(t) * R2); }
    ctx.closePath();
  }
  // ---- the closed hatch (identical on every pod): W = trim outer diameter (cached)
  function paintTrim(ctx, r, lw) {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    var tg = ctx.createLinearGradient(-r, -r, r, r);
    tg.addColorStop(0, HULL.trimLight); tg.addColorStop(0.45, HULL.trim); tg.addColorStop(1, HULL.trimDark);
    ctx.fillStyle = tg; ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = HULL.line; ctx.stroke();
  }
  function paintHatch(ctx, W) {
    var r = W / 2, lw = Math.max(1.8, 0.04 * r), ri = 0.885 * r;
    paintTrim(ctx, r, lw);
    // hinges on the left of the ring
    [-0.3, 0.3].forEach(function (k) {
      rr(ctx, -r - 0.05 * r, k * r - 0.08 * r, 0.2 * r, 0.16 * r, 0.05 * r); ctx.fillStyle = HULL.thruster; ctx.fill();
      ctx.lineWidth = Math.max(1, 0.025 * r); ctx.strokeStyle = HULL.line; ctx.stroke();
    });
    // the plate
    ctx.beginPath(); ctx.arc(0, 0, ri, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(-0.3 * ri, -0.35 * ri, 0.05 * ri, 0, 0, ri);
    g.addColorStop(0, '#F6F7FC'); g.addColorStop(0.55, HULL.hatch); g.addColorStop(1, HULL.hatchDark);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.025 * r); ctx.strokeStyle = HULL.trimDark; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 0.8 * ri, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.022 * r); ctx.strokeStyle = rgba(HULL.deep, 0.55); ctx.stroke();
    // 4 rivets
    for (var k = 0; k < 4; k++) {
      var an = Math.PI / 4 + k * Math.PI / 2, x = Math.cos(an) * 0.9 * ri, y = Math.sin(an) * 0.9 * ri, rv = 0.06 * ri;
      ctx.beginPath(); ctx.arc(x, y, rv, 0, Math.PI * 2); ctx.fillStyle = HULL.rivet; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.018 * r); ctx.strokeStyle = HULL.deep; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 0.3 * rv, y - 0.3 * rv, 0.35 * rv, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
    }
    // crescent-moon emblem + a tiny star
    var R1 = 0.4 * ri;
    ctx.save(); ctx.translate(-0.06 * ri, 0.02 * ri); ctx.rotate(-0.35);
    crescentPath(ctx, R1, 0.82 * R1, 0.46 * R1, -0.12 * R1);
    var mg = ctx.createLinearGradient(-R1, -R1, R1, R1);
    mg.addColorStop(0, mix(HULL.moon, '#FFFFFF', 0.35)); mg.addColorStop(1, HULL.moon);
    ctx.fillStyle = mg; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.2, 0.035 * r); ctx.strokeStyle = HULL.moonDark; ctx.stroke();
    ctx.restore();
    sparkle4(ctx, 0.36 * ri, -0.28 * ri, 0.13 * ri, 0);
    ctx.fillStyle = HULL.moon; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.02 * r); ctx.strokeStyle = HULL.moonDark; ctx.stroke();
    ctx.beginPath(); ctx.arc(0.3 * ri, 0.3 * ri, 0.045 * ri, 0, Math.PI * 2); ctx.fillStyle = HULL.moon; ctx.fill();
    // glint on the plate
    ell(ctx, -0.45 * ri, -0.5 * ri, 0.16 * ri, 0.06 * ri, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
  }
  // ---- the open porthole: trim ring + cream glass (cached per parity); W = trim outer diameter
  function paintPort(ctx, W, parity) {
    var r = W / 2, lw = Math.max(1.8, 0.04 * r), rg = (0.36 / 0.405) * r;
    paintTrim(ctx, r, lw);
    for (var k = 0; k < 8; k++) {   // little bolts on the ring
      var an = k * Math.PI / 4 + Math.PI / 8;
      ctx.beginPath(); ctx.arc(Math.cos(an) * (r + rg) / 2, Math.sin(an) * (r + rg) / 2, Math.max(0.8, 0.025 * r), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, rg, 0, Math.PI * 2);
    var fg = ctx.createRadialGradient(-0.2 * rg, -0.25 * rg, 0.1 * rg, 0, 0, rg);
    fg.addColorStop(0, '#FFFCF4'); fg.addColorStop(0.62, PORT.fill); fg.addColorStop(1, PORT.fill2);
    ctx.fillStyle = fg; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.025 * r); ctx.strokeStyle = HULL.trimDark; ctx.stroke();
    // the ring's soft inner shadow along the top of the glass
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, rg, 0, Math.PI * 2); ctx.clip();
    ctx.beginPath(); ctx.arc(0, 0, rg * 1.3, 0, Math.PI * 2); ctx.arc(0, 0.1 * rg, rg * 0.98, 0, Math.PI * 2, true);
    ctx.fillStyle = rgba('#C8B48E', 0.28); ctx.fill();
    ctx.restore();
    if (parity) {
      var pc = parity === 'odd' ? COLORS.blue : COLORS.orange;
      ctx.beginPath(); ctx.arc(0, 0, rg - 0.06 * r, 0, Math.PI * 2); ctx.lineWidth = Math.max(4, 0.11 * r); ctx.strokeStyle = pc.base; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, rg - 0.12 * r, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 0.022 * r); ctx.strokeStyle = pc.dark; ctx.stroke();
    }
  }
  function glassGlint(ctx, rg, a) {   // the glassy highlight arc (drawn over the face, at the rim only)
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 0.95 * rg, Math.PI * 1.08, Math.PI * 1.34);
    ctx.lineWidth = Math.max(1.2, 0.045 * rg); ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 0.95 * rg, Math.PI * 1.42, Math.PI * 1.48);
    ctx.stroke();
  }

  function halo(ctx, rx, ry, cy, color, a, k) {
    a = clamp(a, 0, 1); if (a < 0.01) return;
    var r = Math.max(rx, ry) * (k || 1.4);
    var g = ctx.createRadialGradient(0, cy, r * 0.35, 0, cy, r);
    g.addColorStop(0, rgba(color, 0.6 * a)); g.addColorStop(0.55, rgba(color, 0.28 * a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, cy, r * rx / Math.max(rx, ry), r * ry / Math.max(rx, ry), 0, 0, Math.PI * 2); ctx.fill();
  }

  // ---- the star sprout: (x, y) = the pod-bottom line above the docking pad; the stem starts on the rail top (y + size/6)
  function starPath5(ctx, x, y, ro, ri, rot) {
    var v = [], rad = [];
    for (var k = 0; k < 10; k++) {
      var ang = -Math.PI / 2 + k * Math.PI / 5 + (rot || 0), r = k % 2 ? ri : ro;
      v.push([x + Math.cos(ang) * r, y + Math.sin(ang) * r]); rad.push(k % 2 ? 0.12 * ri : 0.16 * ro);
    }
    ctx.beginPath(); roundPoly(ctx, v, rad);
  }
  function drawFern(ctx, x, y, size, b, season, color, t) {
    b = clamp(num(b, 0), 0, 1.3); if (b < 0.01) return;
    x = num(x, 0); y = num(y, 0); size = Math.max(4, num(size, 60));
    t = num(t, (typeof Date !== 'undefined' ? Date.now() / 1000 : 0));
    var e = 1 - Math.pow(1 - Math.min(1, b), 2.2), over = Math.max(0, b - 1);
    var C = FERN;
    if (season === 3) C = { base: '#B5E6EE', dark: '#5E98A8', light: '#E8FAFF' };
    else if (isHex(color)) C = { base: mix(FERN.base, color, 0.18), dark: mix(FERN.dark, color, 0.15), light: FERN.light };
    var y0 = y + size / 6, Hs = size * (0.12 + 0.46 * e), lw = Math.max(1.4, 0.04 * size);
    var tx = 0.2 * size * e, ty = y0 - Hs;   // curls out to the right so the star sits beside the pod, not behind it
    ctx.save(); ctx.translate(x, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the stem: glow, outline, body, core
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.bezierCurveTo(-0.02 * size, y0 - Hs * 0.45, tx - 0.06 * size, y0 - Hs * 0.85, tx, ty);
    ctx.lineWidth = lw * 3.2; ctx.strokeStyle = rgba(PADGLOW, 0.25); ctx.stroke();
    ctx.lineWidth = lw + 2; ctx.strokeStyle = C.dark; ctx.stroke();
    ctx.lineWidth = lw; ctx.strokeStyle = C.base; ctx.stroke();
    ctx.lineWidth = Math.max(0.6, lw * 0.35); ctx.strokeStyle = rgba(C.light, 0.9); ctx.stroke();
    // two little leaf buds
    var lk = clamp((e - 0.3) / 0.5, 0, 1);
    if (lk > 0.01) {
      [[0.0, 0.3, -2.6, 1], [0.06 * e, 0.55, -0.5, 0.8]].forEach(function (L) {
        ctx.save(); ctx.translate(L[0] * size, y0 - Hs * L[1] + 0.02 * size); ctx.rotate(L[2]);
        leaflet(ctx, size * 0.13 * lk * L[3], 0.5); ctx.fillStyle = C.base; ctx.fill();
        ctx.lineWidth = Math.max(0.8, 0.012 * size); ctx.strokeStyle = C.dark; ctx.stroke();
        ctx.restore();
      });
    }
    // the star pops at the tip and twinkles
    var pk = backOut(clamp((b - 0.3) / 0.7, 0, 1)) * (1 + 0.12 * over);
    var rs = 0.18 * size * pk;
    if (rs > 0.5) {
      var tw = 0.5 + 0.5 * Math.sin(t * 4.2 + x * 0.05), rot = 0.12 * Math.sin(t * 1.7 + x * 0.03);
      var gr = ctx.createRadialGradient(tx, ty, rs * 0.2, tx, ty, rs * (2.1 + 0.3 * tw));
      gr.addColorStop(0, rgba(SPROUT_STAR.light, 0.75)); gr.addColorStop(0.5, rgba(GOLDGLOW, 0.3)); gr.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(tx, ty, rs * (2.1 + 0.3 * tw), 0, Math.PI * 2); ctx.fill();
      starPath5(ctx, tx, ty, rs, rs * 0.5, rot);
      var sg = ctx.createRadialGradient(tx - 0.3 * rs, ty - 0.35 * rs, 0.05 * rs, tx, ty, rs);
      sg.addColorStop(0, SPROUT_STAR.light); sg.addColorStop(0.55, SPROUT_STAR.base); sg.addColorStop(1, mix(SPROUT_STAR.base, SPROUT_STAR.dark, 0.35));
      ctx.fillStyle = sg; ctx.fill();
      ctx.lineWidth = Math.max(1, 0.11 * rs); ctx.strokeStyle = SPROUT_STAR.dark; ctx.stroke();
      if (rs > 5) {   // a sleepy-happy little face
        ctx.fillStyle = '#6B4A12';
        ctx.beginPath(); ctx.arc(tx - 0.2 * rs, ty - 0.02 * rs, 0.075 * rs, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(tx + 0.2 * rs, ty - 0.02 * rs, 0.075 * rs, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(tx, ty + 0.1 * rs, 0.13 * rs, 0.2, Math.PI - 0.2);
        ctx.lineWidth = Math.max(0.8, 0.06 * rs); ctx.strokeStyle = '#6B4A12'; ctx.stroke();
        ctx.beginPath(); ctx.arc(tx - 0.36 * rs, ty + 0.12 * rs, 0.08 * rs, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,150,150,0.45)'; ctx.fill();
        ctx.beginPath(); ctx.arc(tx + 0.36 * rs, ty + 0.12 * rs, 0.08 * rs, 0, Math.PI * 2); ctx.fill();
      }
      ell(ctx, tx - 0.28 * rs, ty - 0.38 * rs, 0.14 * rs, 0.07 * rs, -0.6); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      // twinkle glints
      sparkle4(ctx, tx + 0.7 * rs, ty - 1.05 * rs, rs * 0.38 * (0.4 + 0.6 * tw), 0); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tw).toFixed(3) + ')'; ctx.fill();
      sparkle4(ctx, tx - 1.0 * rs, ty + 0.55 * rs, rs * 0.26 * (1 - 0.6 * tw), 0); ctx.fillStyle = 'rgba(255,248,214,0.9)'; ctx.fill();
    }
    ctx.restore();
  }

  // ---- a side thruster at azimuth phi (0 = facing the viewer), turn angle th; z > 0 → in front of the hull
  function drawThruster(ctx, G, kxR, phi, th, sn) {
    var a = phi + th, s = Math.sin(a), z = Math.cos(a), T = G.thruster;
    var lat = 0.98, x0 = kxR * lat * s, y = T.y, L = T.len, r = T.r;
    var x1 = x0 + L * s, droop = 0.25 * L;
    var lw = Math.max(1.2, 0.022 * G.w);
    ctx.save(); ctx.lineJoin = 'round';
    // the nozzle body (a flaring trapezoid seen from the side) — shrinks to a disc when it points at the viewer
    ctx.beginPath();
    ctx.moveTo(x0, y - 0.7 * r); ctx.lineTo(x1, y + droop * Math.abs(s) - r); ctx.lineTo(x1, y + droop * Math.abs(s) + r); ctx.lineTo(x0, y + 0.7 * r); ctx.closePath();
    var g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, mix(HULL.thruster, '#FFFFFF', 0.35)); g.addColorStop(1, HULL.thrusterDark);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = HULL.line; ctx.stroke();
    // the mouth (a disc whose width is |z|) + a mount collar on the hull
    var my = y + droop * Math.abs(s), mrx = Math.max(0.12 * r, r * Math.abs(z));
    ell(ctx, x1, my, mrx, r, 0); ctx.fillStyle = z > 0 ? '#4D5470' : HULL.thruster; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = HULL.line; ctx.stroke();
    if (z > 0.2) { ell(ctx, x1, my, mrx * 0.55, r * 0.55, 0); ctx.fillStyle = rgba(HULL.flame, 0.5 * z); ctx.fill(); }
    ell(ctx, x0, y, Math.max(0.1 * r, 0.85 * r * Math.abs(z)), 0.85 * r, 0); ctx.fillStyle = HULL.trim; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = HULL.line; ctx.stroke();
    // a puff of thruster mist while twirling
    if (sn > 0.25) {
      var pa = (sn - 0.25) / 0.75, px = x1 + 0.9 * L * s, py = my + 0.4 * L;
      var pg = ctx.createRadialGradient(px, py, 0.1 * r, px, py, 1.6 * r);
      pg.addColorStop(0, rgba('#FFFFFF', 0.7 * pa)); pg.addColorStop(1, rgba(HINT, 0));
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 1.6 * r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function drawSeam(ctx, B, kxR, phi, th) {   // a panel seam (meridian) at azimuth phi
    var a = phi + th, s = Math.sin(a), z = Math.cos(a);
    if (z <= 0.02) return;
    ctx.beginPath(); ctx.ellipse(0, B.cy, Math.max(0.5, kxR * 0.985 * Math.abs(s)), B.ry * 0.985, 0, -Math.PI / 2, Math.PI / 2, s < 0);
    ctx.lineWidth = Math.max(1, 0.014 * B.w); ctx.strokeStyle = rgba(HULL.deep, 0.5 * Math.min(1, z * 2)); ctx.stroke();
  }
  function drawAntenna(ctx, G, kxR, th, light, t) {
    var A = G.antenna, lean = 0.075 * G.w * Math.sin(0.5 + th), bx = 0.6 * lean, by = A.y + 0.012 * G.h;
    var tx = lean, ty = A.y - A.len, lw = Math.max(1.4, 0.025 * G.w);
    ctx.save(); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx * 0.3, by); ctx.quadraticCurveTo(bx, A.y - 0.5 * A.len, tx, ty);
    ctx.lineWidth = lw + 2.2; ctx.strokeStyle = HULL.line; ctx.stroke();
    ctx.lineWidth = lw; ctx.strokeStyle = HULL.thruster; ctx.stroke();
    // a little dome collar
    ctx.beginPath(); ctx.ellipse(bx * 0.3, by, 0.06 * G.w, 0.035 * G.w, 0, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = HULL.trim; ctx.fill(); ctx.lineWidth = Math.max(1, 0.018 * G.w); ctx.strokeStyle = HULL.line; ctx.stroke();
    // the bulb + its soft glow (pulses gently)
    var pulse = 0.5 + 0.5 * Math.sin(num(t, 0) * 3.1), br = A.bulb, gr = br * (2.3 + 0.5 * pulse + 0.8 * light);
    var g = ctx.createRadialGradient(tx, ty, br * 0.3, tx, ty, gr);
    g.addColorStop(0, rgba(light > 0.05 ? GOLDGLOW : HULL.bulbGlow, 0.55 + 0.25 * light)); g.addColorStop(1, rgba(HULL.bulbGlow, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, gr, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(tx, ty, br, 0, Math.PI * 2); ctx.fillStyle = light > 0.05 ? mix(HULL.bulb, GOLDGLOW, 0.4 * light) : HULL.bulb; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.018 * G.w); ctx.strokeStyle = HULL.line; ctx.stroke();
    ctx.beginPath(); ctx.arc(tx - 0.3 * br, ty - 0.3 * br, 0.3 * br, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.restore();
  }

  // ================================================================ public: the pod
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var o = clamp(num(open, 0), -0.25, 1.25);
    var th = o * Math.PI, sx = Math.cos(th), sn = Math.abs(Math.sin(th)), ax = Math.abs(sx);
    var back = sx < 0;
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1);
    var season = num(opt.season, 0) | 0, t = num(opt.t, 0);
    var parity = parityOf(face);
    var G = geometry(w, h), B = G.body;
    var kx = 0.82 + 0.18 * ax, kxR = B.rx * kx;   // the hull narrows a little edge-on (a slightly flat pod) — never a line
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));

    // ---- landing squash: anchored at the bottom, wider to keep the volume
    if (squash > 0.001) {
      var ky = 1 - 0.5 * squash, kq = 1 + 0.42 * squash;
      ctx.translate(0, h / 2); ctx.scale(kq, ky); ctx.translate(0, -h / 2);
    }
    // ---- halos behind
    if (glow > 0.01) halo(ctx, kxR, B.ry, B.cy, HINT, glow, 1.45);
    if (light > 0.01) halo(ctx, kxR, B.ry, B.cy, GOLDGLOW, 0.9 * light, 1.42);
    if (night > 0.01) halo(ctx, kxR, B.ry, B.cy, '#9FC2FF', 0.18 * night, 1.25);

    // ---- thrusters behind the hull, the antenna, the hull
    var TH = [Math.PI / 2, -Math.PI / 2];
    TH.forEach(function (phi) { if (Math.cos(phi + th) < 0) drawThruster(ctx, G, kxR, phi, th, sn); });
    drawAntenna(ctx, G, kxR, th, light, t);
    ctx.save(); ctx.translate(0, B.cy); ctx.scale(kx, 1);
    cached(ctx, 'hull', B.w, B.h, function (c, W, H) { paintHull(c, W, H); }, Math.ceil(0.05 * w));
    ctx.restore();
    [1.22, -1.22, 2.2, -2.2].forEach(function (phi) { drawSeam(ctx, B, kxR, phi, th); });

    // ---- the decal: hatch (front, sx ≥ 0) or porthole (back), sliding toward the rim and foreshortened by |sx|
    var D = 0.2 * w, xc = (back ? -1 : 1) * D * Math.sin(th) * kx, TR = G.trim.r, kd = Math.max(ax, 0.02);
    ctx.save();
    ell(ctx, 0, B.cy, kxR * 0.985, B.ry * 0.985, 0); ctx.clip();
    ctx.translate(xc, B.cy); ctx.scale(kd, 1);
    if (ax > 0.02) {
      if (!back) cached(ctx, 'hatch', 2 * TR, 2 * TR, function (c, W) { paintHatch(c, W); }, Math.ceil(0.06 * w));
      else {
        cached(ctx, 'port:' + (parity || ''), 2 * TR, 2 * TR, function (c, W) { paintPort(c, W, parity); }, Math.ceil(0.06 * w));
        if (light > 0.01) { ctx.beginPath(); ctx.arc(0, 0, G.face.r, 0, Math.PI * 2); ctx.fillStyle = rgba(PORT.lit, 0.5 * light); ctx.fill(); }
        if (face && sx < -0.05) drawContent(ctx, face, { cx: 0, cy: 0, w: G.face.w, h: G.face.h }, opt);
        glassGlint(ctx, G.face.r, 1);
      }
      // the decal turns away from the light
      var shade = 0.4 * (1 - ax);
      if (shade > 0.01) { ctx.beginPath(); ctx.arc(0, 0, TR + 1, 0, Math.PI * 2); ctx.fillStyle = rgba(HULL.deep, shade); ctx.fill(); }
    }
    ctx.restore();
    if (night > 0.01) { ell(ctx, 0, B.cy, kxR, B.ry, 0); ctx.fillStyle = rgba('#2A3A66', 0.22 * night); ctx.fill(); }

    // ---- thrusters in front
    TH.forEach(function (phi) { if (Math.cos(phi + th) >= 0) drawThruster(ctx, G, kxR, phi, th, sn); });

    // ---- match light / hint rims
    if (light > 0.01) {
      ell(ctx, 0, B.cy, kxR, B.ry, 0); ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, 0.06 * w); ctx.strokeStyle = rgba(GOLDGLOW, light); ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.016 * w); ctx.strokeStyle = rgba('#FFFFFF', 0.75 * light); ctx.stroke();
      for (var s = 0; s < 3; s++) {   // twinkles round the lit pod
        var tw = 0.5 + 0.5 * Math.sin(t * 5 + s * 2.1 + num(opt.seed, 0));
        sparkle(ctx, [-0.78, 0.8, 0.5][s] * kxR, B.cy + [-0.62, -0.45, 0.8][s] * B.ry, (0.05 + 0.03 * tw) * w * light, 0.95 * light);
      }
    }
    if (glow > 0.01) {
      ell(ctx, 0, B.cy, kxR, B.ry, 0); ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, 0.075 * w); ctx.strokeStyle = rgba(HINT, 0.95 * glow); ctx.stroke();
      ctx.lineWidth = Math.max(1.5, 0.025 * w); ctx.strokeStyle = rgba('#FFFFFF', 0.9 * glow); ctx.stroke();
    }
    if (light > 0.01 || glow > 0.01) {   // keep the navy outline crisp over the rims
      ell(ctx, 0, B.cy, kxR, B.ry, 0); ctx.lineWidth = Math.max(1.2, 0.018 * w); ctx.strokeStyle = rgba(HULL.line, 0.85); ctx.stroke();
    }
    ctx.restore();

    // ---- the star sprout from the docking pad at the lower right (not squashed)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, G.fern.x, G.fern.y, G.fern.size, bloom, season, opt.fern, t);
      ctx.restore();
    }
  }

  // the face alone on a cream porthole tile (Talk-time pictures, title)
  function drawFace(ctx, w, h, face, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    face = face || { kind: 'number', value: '?' };
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    if (num(opt.glow, 0) > 0) halo(ctx, w / 2, h / 2, 0, HINT, clamp(opt.glow, 0, 1), 1.3);
    if (!opt.plain) {
      var parity = parityOf(face);
      cached(ctx, 'tile:' + (parity || ''), w, h, function (c, W, H) {
        var m = Math.min(W, H), r = 0.22 * m, lw = Math.max(1.5, 0.026 * W);
        // pearl frame
        rr(c, -W / 2 + lw / 2, -H / 2 + lw / 2, W - lw, H - lw, r);
        var g0 = c.createLinearGradient(0, -H / 2, 0, H / 2);
        g0.addColorStop(0, HULL.light); g0.addColorStop(0.5, HULL.base); g0.addColorStop(1, HULL.shade);
        c.fillStyle = g0; c.fill(); c.lineWidth = lw; c.strokeStyle = HULL.line; c.stroke();
        // mint trim ring
        var i1 = lw + 0.04 * m, x0 = -W / 2 + i1, y0 = -H / 2 + i1, iw = W - 2 * i1, ih = H - 2 * i1;
        rr(c, x0, y0, iw, ih, r * 0.8);
        var tg = c.createLinearGradient(x0, y0, x0 + iw, y0 + ih);
        tg.addColorStop(0, HULL.trimLight); tg.addColorStop(0.5, HULL.trim); tg.addColorStop(1, HULL.trimDark);
        c.fillStyle = tg; c.fill(); c.lineWidth = Math.max(1, 0.012 * W); c.strokeStyle = HULL.line; c.stroke();
        // cream glass
        var bw = 0.06 * m, pc = parity ? (parity === 'odd' ? COLORS.blue : COLORS.orange) : null;
        rr(c, x0 + bw, y0 + bw, iw - 2 * bw, ih - 2 * bw, r * 0.6);
        var g = c.createRadialGradient(-0.1 * W, -0.15 * H, 0.05 * W, 0, 0, 0.6 * Math.max(W, H));
        g.addColorStop(0, '#FFFCF4'); g.addColorStop(0.6, PORT.fill); g.addColorStop(1, PORT.fill2);
        c.fillStyle = g; c.fill();
        c.lineWidth = pc ? Math.max(4, 0.06 * W) : Math.max(1, 0.012 * W); c.strokeStyle = pc ? pc.base : HULL.trimDark; c.stroke();
        // corner rivets on the frame
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
          var x = q[0] * (W / 2 - lw - 0.02 * m - 0.01 * m), y = q[1] * (H / 2 - lw - 0.02 * m - 0.01 * m);
          c.beginPath(); c.arc(x * 0.985, y * 0.985, Math.max(1, 0.016 * m), 0, Math.PI * 2); c.fillStyle = HULL.rivet; c.fill();
        });
        sparkle(c, -0.36 * W, -0.36 * H, 0.04 * W, 0.95);
      }, Math.ceil(0.08 * w));
    }
    var bw = w * (opt.plain ? 0.94 : 0.66), bh = h * (opt.plain ? 0.94 : 0.66);
    drawContent(ctx, face, { cx: 0, cy: 0, w: bw, h: bh }, opt);
    ctx.restore();
  }

  // ================================================================ public: the space station
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function firstHex() { for (var i = 0; i < arguments.length; i++) if (isHex(arguments[i])) return arguments[i]; return null; }
  function siteCols(tree, season) {
    tree = tree || {};
    var base, dark, src = firstHex(tree.frame, tree.rock, tree.bark), srcD = firstHex(tree.frameDark, tree.rockDark, tree.barkDark);
    var keyed = typeof tree.frame === 'string' && !isHex(tree.frame) ? tree.frame : typeof tree.rock === 'string' && !isHex(tree.rock) ? tree.rock :
      typeof tree.bark === 'string' && !isHex(tree.bark) ? tree.bark : null;
    if (src) {   // the world's colour only TINTS the lilac steel (the station stays calm whatever the world picks)
      base = mix(src, STEEL, 0.78); dark = srcD ? mix(srcD, STEELS.lilac[1], 0.72) : mix(base, '#4A4668', 0.4);
    } else if (keyed != null) { var p = pick(keyed, STEELS, STEELS.lilac); base = p[0]; dark = p[1] || mix(base, '#4A4668', 0.4); }
    else { var keys = Object.keys(STEELS), k = keys[Math.abs(num(tree.seed, 0) | 0) % keys.length]; base = STEELS[k][0]; dark = STEELS[k][1]; }
    var st = SEASON_TINT[clamp(season | 0, 0, 3)];
    base = mix(base, st[0], st[1]); dark = mix(dark, st[0], st[1] * 0.6);
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var railSrc = firstHex(tree.rail, tree.ledge), railDSrc = firstHex(tree.railDark, tree.ledgeDark);
    var rail = railSrc ? mix(railSrc, mix(base, dark, 0.2), 0.8) : mix(base, dark, 0.2);
    var railDark = railDSrc ? mix(railDSrc, mix(dark, '#4A4668', 0.2), 0.75) : mix(dark, '#4A4668', 0.2);
    var flag = isHex(tree.flag) ? mix(tree.flag, '#ECE8F4', 0.42) : isPastel(tree.flower) ? tree.flower : null;
    var padc = isHex(tree.light) ? mix(tree.light, PADGLOW, 0.5) : PADGLOW;
    var T = {
      frame: base, frameLight: mix(base, '#FFFFFF', 0.35), frameDark: mix(base, dark, 0.45), dark: dark,
      rail: rail, railTop: mix(base, '#FFFFFF', 0.55), railDark: railDark,
      pylon: mix(base, dark, 0.12), pylonLight: mix(base, '#FFFFFF', 0.32),
      line: mix(dark, NAVY, 0.55), panel: '#1C1F44', flag: flag, pad: padc,
      kind: kind, seed: num(tree.seed, 1) >>> 0, season: clamp(season | 0, 0, 3)
    };
    // Bao's names (tests / shared code)
    T.wall = T.frame; T.wallLight = T.frameLight; T.wallDark = T.frameDark; T.ledge = T.rail; T.ledgeTop = T.railTop; T.ledgeDark = T.railDark;
    T.pillar = T.pylon; T.pillarLight = T.pylonLight; T.moss = MOSS;
    return T;
  }
  function inferPods(R, row, idx, rect) {
    if (row.pods) return row.pods;
    if (rect && Array.isArray(rect.pods) && Array.isArray(rect.pods[idx])) return rect.pods[idx].filter(function (x) { return isFinite(+x); }).map(Number);
    // the world's grid: pods start at x + pad, gap = max(18, 0.16·cw)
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
    R.lift = 0.1 * R.cw;                                                   // rail top = row.y + 0.10·cw (the pods hover)
    R.th = num(rect.railH, 0) > 2 ? num(rect.railH, 0) : Math.max(6, 0.09 * R.cw);
    R.ground = R.y + R.h;
    var raw = rect.rows || [];
    R.rows = [];
    raw.forEach(function (q, idx) {
      if (!q || !isFinite(+q.y)) return;
      var x0 = num(q.x0, R.x + R.pad), x1 = num(q.x1, R.x + R.w - R.pad);
      var row = { y: +q.y, x0: x0, x1: x1, e0: x0 - 0.3 * R.cw, e1: x1 + 0.3 * R.cw, railY: +q.y + R.lift,
        pods: Array.isArray(q.pods) ? q.pods.filter(function (x) { return isFinite(+x); }).map(Number) : null };
      row.pods = inferPods(R, row, idx, rect);
      R.rows.push(row);
    });
    return R;
  }
  function pillarSpec(R, side) {   // [outer x, inner x]; the inner edge never reaches a pod (pods start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(14, 0.85 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, top: R.y - 0.45 * R.roofH };
  }
  function rod(ctx, x0, y0, x1, y1, wd, T) {   // a steel rod: outline, body, highlight
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.lineWidth = wd + 2.4; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.lineWidth = wd; ctx.strokeStyle = T.pylon; ctx.stroke();
  }
  function snowCap(ctx, x0, x1, y, s, q) {   // a little frost cap whose base is y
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
  function drawPylon(ctx, R, T, P, q, lw) {
    var x0 = P.x0, x1 = P.x1, top = P.top, bot = R.ground + 2, wd = x1 - x0, cx = (x0 + x1) / 2;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // a foot plate on the planet ground
    rr(ctx, x0 - 0.3 * wd, bot - 0.22 * wd, wd * 1.6, 0.26 * wd, 0.1 * wd);
    ctx.fillStyle = T.frameDark; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = T.line; ctx.stroke();
    if (T.kind === 'stack') {   // stacked round modules with little windows
      var y = bot - 0.2 * wd, i = 0;
      while (y > top + 4 && i < 40) {
        var hgt = Math.min(wd * (0.95 + 0.15 * q()), y - top + 2), mw = wd * 0.92;
        rr(ctx, cx - mw / 2, y - hgt, mw, hgt, Math.min(hgt, mw) * 0.4);
        var g = ctx.createLinearGradient(cx - mw / 2, 0, cx + mw / 2, 0);
        g.addColorStop(0, T.pylonLight); g.addColorStop(0.5, T.pylon); g.addColorStop(1, T.frameDark);
        ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
        if (hgt > wd * 0.5) {
          ctx.beginPath(); ctx.arc(cx, y - hgt / 2, wd * 0.16, 0, Math.PI * 2); ctx.fillStyle = '#3A3F6E'; ctx.fill();
          ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = T.line; ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, y - hgt / 2, wd * 0.1, 0, Math.PI * 2); ctx.fillStyle = rgba(LIGHTS[i % 3], 0.75); ctx.fill();
        }
        rr(ctx, cx - mw * 0.36, y - 0.08 * wd, mw * 0.72, 0.12 * wd, 0.05 * wd); ctx.fillStyle = T.frameDark; ctx.fill();   // the joint
        y -= hgt; i++;
      }
      return top;
    }
    if (T.kind === 'spire') {   // a tapering mast with panel lines + a little dish on top
      var tp = 0.24;
      ctx.beginPath();
      ctx.moveTo(x0, bot); ctx.lineTo(x0 + wd * tp, top + wd * 0.2); ctx.quadraticCurveTo(cx, top - wd * 0.1, x1 - wd * tp, top + wd * 0.2);
      ctx.lineTo(x1, bot); ctx.closePath();
      var g2 = ctx.createLinearGradient(x0, 0, x1, 0);
      g2.addColorStop(0, T.pylonLight); g2.addColorStop(0.45, T.pylon); g2.addColorStop(1, T.frameDark);
      ctx.fillStyle = g2; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = rgba(T.dark, 0.45); ctx.lineWidth = Math.max(1, lw * 0.6);
      for (var yy = bot - wd * 1.2; yy > top + wd * 0.5; yy -= wd * 1.2) { ctx.beginPath(); ctx.moveTo(x0 - 4, yy); ctx.lineTo(x1 + 4, yy); ctx.stroke(); }
      ctx.fillStyle = rgba(T.dark, 0.16); ctx.fillRect(cx + wd * 0.12, top - 4, wd, bot - top + 8);
      ctx.restore();
      ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      return top;
    }
    // block: an open lattice truss (two uprights, rungs, zigzag braces)
    var ux0 = x0 + 0.16 * wd, ux1 = x1 - 0.16 * wd, rw = Math.max(2.5, 0.14 * wd), step = Math.max(14, 0.9 * (ux1 - ux0));
    var yb = bot - 0.2 * wd, k = 0;
    for (var yr = yb; yr > top + step * 0.5; yr -= step, k++) {
      var y2 = Math.max(top, yr - step);
      rod(ctx, k % 2 ? ux0 : ux1, yr, k % 2 ? ux1 : ux0, y2, rw * 0.7, T);
    }
    for (yr = yb; yr >= top; yr -= step) rod(ctx, ux0, yr, ux1, yr, rw * 0.8, T);
    rod(ctx, ux0, bot - 0.2 * wd, ux0, top, rw, T); rod(ctx, ux1, bot - 0.2 * wd, ux1, top, rw, T);
    ctx.beginPath(); ctx.moveTo(ux0 - rw * 0.2, bot - 0.2 * wd); ctx.lineTo(ux0 - rw * 0.2, top);
    ctx.lineWidth = Math.max(1, rw * 0.3); ctx.strokeStyle = T.pylonLight; ctx.stroke();
    return top;
  }
  // antenna masts on the top band: [x, top y, light index]
  function mastSpots(R, T) {
    var x0 = R.x + 1.1 * R.pad, x1 = R.x + R.w - 1.1 * R.pad, n = Math.max(2, Math.round((x1 - x0) / Math.max(70, 1.05 * R.cw))), out = [];
    var beamTop = R.y - 0.66 * R.roofH;
    for (var i = 0; i <= n; i++) {
      var x = x0 + (x1 - x0) * i / n, tall = (i + T.seed) % 2 === 0;
      out.push([x, beamTop - R.roofH * (tall ? 0.62 : 0.4), (i + T.seed) % LIGHTS.length]);
    }
    return out;
  }
  function drawPad(ctx, x, y, w, opt) {
    opt = opt || {};
    x = num(x, 0); y = num(y, 0); w = Math.max(8, num(w, 120));
    var lt = clamp(num(opt.light, 0), 0, 1), c = isHex(opt.color) ? opt.color : PADGLOW;
    var rx = 0.3 * w, ry = 0.075 * w, lw = Math.max(1.2, 0.016 * w);
    ctx.save();
    // the soft light cone up toward the pod
    var cg = ctx.createLinearGradient(0, y, 0, y - 0.16 * w);
    cg.addColorStop(0, rgba(c, 0.38 + 0.3 * lt)); cg.addColorStop(1, rgba(c, 0));
    ctx.beginPath(); ctx.moveTo(x - 0.24 * w, y); ctx.lineTo(x - 0.3 * w, y - 0.16 * w); ctx.lineTo(x + 0.3 * w, y - 0.16 * w); ctx.lineTo(x + 0.24 * w, y); ctx.closePath();
    ctx.fillStyle = cg; ctx.fill();
    // the dish
    ell(ctx, x, y + 0.012 * w, rx, ry, 0);
    var g = ctx.createLinearGradient(0, y - ry, 0, y + ry);
    g.addColorStop(0, '#D9DCEC'); g.addColorStop(1, '#8C8FB2');
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = opt.line || '#4E4A70'; ctx.stroke();
    // the glowing ring
    ell(ctx, x, y + 0.008 * w, 0.22 * w, 0.05 * w, 0);
    ctx.lineWidth = Math.max(3, 0.04 * w); ctx.strokeStyle = rgba(c, 0.4 + 0.3 * lt); ctx.stroke();
    ctx.lineWidth = Math.max(1.2, 0.016 * w); ctx.strokeStyle = rgba('#FFFFFF', 0.85); ctx.stroke();
    // a little centre light
    ell(ctx, x, y + 0.008 * w, 0.06 * w, 0.016 * w, 0); ctx.fillStyle = rgba(c, 0.9); ctx.fill();
    ctx.restore();
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = Math.max(1.6, Math.min(3.4, R.cw / 40)), cw = R.cw, th = R.th;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var beamTop = R.y - 0.66 * R.roofH, beamBot = R.y - 0.14 * R.roofH, chord = Math.max(4, 0.16 * R.roofH);
    // ---- 1. a faint back panel between the pylons (calms the stars behind the pods) + thin cross braces
    var px0 = PL.inner - 2, px1 = PR.inner + 2;
    rr(ctx, px0, beamBot, px1 - px0, R.ground - beamBot, Math.min(18, 0.12 * cw));
    ctx.fillStyle = rgba(T.panel, 0.32); ctx.fill();
    ctx.save(); ctx.clip();
    var bands = [beamBot].concat(R.rows.map(function (r) { return r.railY + th; })).concat([R.ground]);
    ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = rgba(T.frameLight, 0.12);
    for (var bi = 0; bi < bands.length - 1; bi++) {
      var ya = bands[bi], yb = bands[bi + 1], nb = Math.max(1, Math.round((px1 - px0) / Math.max(80, 1.3 * cw)));
      for (var j = 0; j < nb; j++) {
        var xa = px0 + (px1 - px0) * j / nb, xb = px0 + (px1 - px0) * (j + 1) / nb;
        ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.moveTo(xb, ya); ctx.lineTo(xa, yb); ctx.stroke();
      }
    }
    ctx.restore();
    // ---- 2. pylons
    drawPylon(ctx, R, T, PL, q, lw); drawPylon(ctx, R, T, PR, q, lw);
    // ---- 3. the top band: a truss beam (two chords + zigzag braces) and antenna masts with tiny signal flags
    var bx0 = PL.x0 - 0.1 * R.pad, bx1 = PR.x1 + 0.1 * R.pad;
    var nz = Math.max(4, Math.round((bx1 - bx0) / Math.max(18, 0.9 * (beamBot - beamTop))));
    for (var z = 0; z < nz; z++) {
      var za = bx0 + (bx1 - bx0) * z / nz, zb = bx0 + (bx1 - bx0) * (z + 1) / nz;
      rod(ctx, z % 2 ? za : zb, beamTop + chord / 2, z % 2 ? zb : za, beamBot - chord / 2, Math.max(2, 0.45 * chord), T);
    }
    [beamTop, beamBot - chord].forEach(function (yy, n) {
      rr(ctx, bx0, yy, bx1 - bx0, chord, chord / 2);
      var g = ctx.createLinearGradient(0, yy, 0, yy + chord);
      g.addColorStop(0, T.railTop); g.addColorStop(0.45, T.frame); g.addColorStop(1, T.frameDark);
      ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      if (n === 0) for (var b = 0; b < Math.max(3, Math.round((bx1 - bx0) / 46)); b++) {   // bolts
        var xb2 = bx0 + chord + (bx1 - bx0 - 2 * chord) * (b + 0.5) / Math.max(3, Math.round((bx1 - bx0) / 46));
        ctx.beginPath(); ctx.arc(xb2, yy + chord / 2, Math.max(0.8, chord * 0.14), 0, Math.PI * 2); ctx.fillStyle = T.frameDark; ctx.fill();
      }
    });
    var M = mastSpots(R, T);
    // signal-flag line between the mast tips (sagging cable, tiny pastel triangles)
    for (var m = 0; m < M.length - 1; m++) {
      var a0 = M[m], a1 = M[m + 1], sx0 = a0[0], sy0 = a0[1] + 0.12 * R.roofH, sx1 = a1[0], sy1 = a1[1] + 0.12 * R.roofH;
      var mx = (sx0 + sx1) / 2, my = Math.max(sy0, sy1) + 0.22 * R.roofH;
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.quadraticCurveTo(mx, my, sx1, sy1);
      ctx.lineWidth = Math.max(1, lw * 0.5); ctx.strokeStyle = CABLE.dark; ctx.stroke();
      var nf = Math.max(2, Math.round((sx1 - sx0) / Math.max(14, 0.2 * cw))), fs = clamp(0.22 * R.roofH, 5, 14);
      for (var f = 1; f < nf; f++) {
        var u = f / nf, ua = 1 - u, fx = ua * ua * sx0 + 2 * ua * u * mx + u * u * sx1, fy = ua * ua * sy0 + 2 * ua * u * my + u * u * sy1;
        var fc = T.flag && (f + m) % 3 === 0 ? T.flag : FLAGS[(f + m + T.seed) % FLAGS.length];
        poly(ctx, [[fx - fs * 0.45, fy], [fx + fs * 0.45, fy], [fx, fy + fs]]);
        ctx.fillStyle = fc; ctx.fill(); ctx.lineWidth = Math.max(0.8, lw * 0.4); ctx.strokeStyle = mix(fc, NAVY, 0.45); ctx.stroke();
      }
    }
    M.forEach(function (S) {
      rod(ctx, S[0], beamTop + chord * 0.3, S[0], S[1], Math.max(1.6, 0.022 * cw), T);
      ctx.beginPath(); ctx.arc(S[0], S[1], Math.max(2.4, 0.032 * cw), 0, Math.PI * 2); ctx.fillStyle = '#E9E6F5'; ctx.fill();
      ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = T.line; ctx.stroke();
    });
    // ---- 4. rails (one per row) with their docking pads
    R.rows.forEach(function (row) {
      var y0 = row.railY, y1 = y0 + th, e0 = Math.max(row.e0, PL.x0), e1 = Math.min(row.e1, PR.x1);
      var sg = ctx.createLinearGradient(0, y1, 0, y1 + 0.2 * cw);
      sg.addColorStop(0, 'rgba(14,16,40,0.35)'); sg.addColorStop(1, 'rgba(14,16,40,0)');
      ctx.fillStyle = sg; ctx.fillRect(e0 + 0.1 * cw, y1 - 2, e1 - e0 - 0.2 * cw, 0.2 * cw);
      // little struts under the rail toward the back panel
      for (var s = 0; s < Math.max(2, Math.round((e1 - e0) / Math.max(90, 1.2 * cw))) + 1; s++) {
        var sx = e0 + 0.2 * cw + (e1 - e0 - 0.4 * cw) * s / Math.max(2, Math.round((e1 - e0) / Math.max(90, 1.2 * cw)));
        rod(ctx, sx, y1, sx - 0.08 * cw, y1 + 0.12 * cw, Math.max(1.6, 0.025 * cw), T);
      }
      rr(ctx, e0, y0, e1 - e0, th, th / 2);
      var lg = ctx.createLinearGradient(0, y0, 0, y1);
      lg.addColorStop(0, T.railTop); lg.addColorStop(0.35, T.rail); lg.addColorStop(1, T.railDark);
      ctx.fillStyle = lg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
      // a row of tiny running lights along the front
      var nl = Math.max(3, Math.round((e1 - e0) / Math.max(22, 0.28 * cw)));
      for (var l = 0; l < nl; l++) {
        var lx = e0 + th + (e1 - e0 - 2 * th) * (l + 0.5) / nl;
        ctx.beginPath(); ctx.arc(lx, y0 + th * 0.62, Math.max(0.9, th * 0.12), 0, Math.PI * 2);
        ctx.fillStyle = l % 2 ? rgba(T.pad, 0.85) : 'rgba(255,255,255,0.55)'; ctx.fill();
      }
      // end caps
      [e0 + th * 0.5, e1 - th * 0.5].forEach(function (cx) {
        ctx.beginPath(); ctx.arc(cx, y0 + th / 2, th * 0.32, 0, Math.PI * 2); ctx.fillStyle = HULL.trim; ctx.fill();
        ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = T.line; ctx.stroke();
      });
      row.pods.forEach(function (x) { drawPad(ctx, x, y0, cw, { color: T.pad, line: T.line }); });
    });
    // ---- 5. winter: frost caps on the top beam and the rail ends
    if (T.season === 3) {
      var ds = Math.max(8, 0.12 * cw);
      snowCap(ctx, bx0 + 2, bx0 + 0.25 * (bx1 - bx0), beamTop + 1, ds, q);
      snowCap(ctx, bx1 - 0.22 * (bx1 - bx0), bx1 - 2, beamTop + 1, ds, q);
      R.rows.forEach(function (row) {
        var e0 = Math.max(row.e0, PL.x0), e1 = Math.min(row.e1, PR.x1);
        snowCap(ctx, e0, e0 + 0.28 * cw, row.railY + 1, ds * 0.8, q);
        snowCap(ctx, e1 - 0.28 * cw, e1, row.railY + 1, ds * 0.8, q);
      });
    }
  }
  function siteBounds(R) {
    var x0 = R.x - 0.6 * R.pad, x1 = R.x + R.w + 0.6 * R.pad;
    R.rows.forEach(function (r) { x0 = Math.min(x0, r.e0); x1 = Math.max(x1, r.e1); });
    var bx = Math.floor(x0 - 24), by = Math.floor(R.y - 0.66 * R.roofH - 0.62 * R.roofH - 0.2 * R.roofH - 24);
    var bot = R.ground + 10;
    R.rows.forEach(function (r) { bot = Math.max(bot, r.railY + R.th + 0.2 * R.cw + 4); });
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
  // the pods' bottom line of a row (flat); the rail top is railY
  function vineY(row, x, t, i, sway) { return row ? num(row.y, 0) : 0; }
  function railY(row, cw) { return row ? num(row.y, 0) + 0.1 * Math.max(0, num(cw, 120)) : 0; }
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var season = clamp(num(opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, season);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1), t = num(opt.t, 0);
    var key = ['s', T.frame, T.dark, T.rail, T.flag, T.pad, T.kind, T.seed, season, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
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
    // live: the antenna lights blink softly (each on its own rhythm)
    mastSpots(R, T).forEach(function (S, i) {
      var on = 0.35 + 0.65 * Math.max(0, Math.sin(t * (1.6 + 0.37 * (i % 3)) + i * 1.9)), r = Math.max(2.4, 0.032 * R.cw);
      var g = ctx.createRadialGradient(S[0], S[1], r * 0.2, S[0], S[1], r * 3.2);
      g.addColorStop(0, rgba(LIGHTS[S[2]], 0.75 * on)); g.addColorStop(1, rgba(LIGHTS[S[2]], 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(S[0], S[1], r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(S[0], S[1], r * 0.7, 0, Math.PI * 2); ctx.fillStyle = rgba(mix(LIGHTS[S[2]], '#FFFFFF', 0.4), 0.5 + 0.5 * on); ctx.fill();
    });
    if (light > 0.01) {   // cheer: warm starlight glow over the station
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF1C2', 0.32 * light)); g.addColorStop(1, rgba(GOLDGLOW, 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ signal-flag bunting (cheer)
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
      ctx.fillStyle = c; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, fs * 0.07); ctx.strokeStyle = mix(c, '#3A2E2A', 0.45); ctx.stroke();
      poly(ctx, [[-fs * 0.3, fs * 0.08], [-fs * 0.1, fs * 0.08], [-fs * 0.15, fs * 0.35]]); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  KC.CardArt = {
    YELLOW_LINE: YELLOW_LINE, NAVY: NAVY,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, HULL: HULL, PORT: PORT, STONE: STONE, GEODE: GEODE, UNDER: UNDER,
    AMBER: AMBER, GOLDGLOW: GOLDGLOW, HINT: HINT, FERN: FERN, SPROUT_STAR: SPROUT_STAR, PADGLOW: PADGLOW, LIGHTS: LIGHTS,
    STEELS: STEELS, ROCKS: ROCKS, BARKS: BARKS, KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, CABLE: CABLE, MOSS: MOSS, GOLD: GOLD, INK: INK, STEM: STEM,
    DOT_LAYOUTS: DOTS, SEASONS: ['spring', 'summer', 'autumn', 'winter'],
    drawLeaf: drawLeaf, drawPod: drawLeaf, drawStone: drawLeaf, drawFace: drawFace, drawTree: drawTree, drawStation: drawTree, drawSite: drawTree,
    drawThing: drawThing, drawButterfly: drawSparkle, drawSparkle: drawSparkle, drawDragonfly: drawSparkle,
    drawGarland: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawFern: drawFern, drawSprout: drawFern, drawPad: drawPad, drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, vineY: vineY, ledgeY: vineY, railY: railY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, season) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, season), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the left / right pylons (tests: pylons never under a pod)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.KC = window.KC || {}) : (globalThis.KC = globalThis.KC || {}));
