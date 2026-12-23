// KH.CampArt — code-drawn candy-village things for Kem's Candy Hide & Seek (character artist A).
// See docs/DESIGN.md §0.1 (candy override) and §5.6. Classic script; safe to require() in node (document / canvases are
// only touched lazily inside draw calls). Internal names (drawFlames, HEAD_TOP, …) are kept from the camp fork.
//
// Everything is drawn at the current transform origin:
//   drawClue(ctx, clue, size, opt)   origin = the friend's HEAD TOP centre (see HEAD_TOP); size = friend sprite box px
//                                    (the 128-box animal drawn size × size). opt { t:seconds, bob:0..1 (hint bob + pulse),
//                                    alpha:0..1 }. Kinds:
//                                      hat   party cone hat (white dotted band, polka dots, pompom tip) in clue.color
//                                            (fallback clue.value); covers y −0.13…+0.155·size, tip up to −0.31·size
//                                      flag  candy-cane stick from the head up + vanilla pennant showing clue.shape
//                                            (fallback clue.value) in clue.color; cloth x −0.19…+0.31·size, y −0.62…−0.22·size
//                                      sign  round cookie (pill when wide) on a candy-cane stick: icing face with an
//                                            optional numeral (clue.text, or clue.number === true → n) in dark-cocoa ink
//                                            + clue.n (fallback value) gold stars in dice layout (1..12)
//                                      badge round (or pill, > 2 chars) cookie badge on a candy-cane stick with clue.text
//                                            (fallback value), dark-cocoa ink #4A2E1E on vanilla icing, contrast > 10:1
//                                      ears / size  nothing (the friend's own head is the clue)
//   clueHeight(clue, size)           px the clue sticks up above the head top: hat 0.31·size, flag 0.66·size,
//                                    sign 0.65·size + 3, badge 0.62·size + 3, ears/size 0
//   clueBox(clue, size)              → { x0, y0, x1, y1 } drawn bounds relative to the origin (px) or null for ears/size
//   drawSpray(ctx, power, t, size, night)  the sprinkle fountain's spray, origin = spray base (fountain.svg (100,60)),
//                                    pointing up. size = spray width scale px (≈ 0.45 × the drawn fountain width);
//                                    height ≈ size·(0.9 + 0.9·power): a glossy vanilla-cream water column with a cupped
//                                    crown, falling droplets and a few pastel rainbow sprinkles; night 0..1 adds a glow.
//   drawFlames(...)                  alias of drawSpray (kept for the camp fork's callers)
//   drawGlow(ctx, w, h, t, strength) soft golden pulsing glow ellipse w × h, centred (hints)
//   drawButterfly(ctx, size, t, color) flapping butterfly (size = wingspan), color key or hex (default pale yellow)
//   drawSpark(ctx, size, color)      4-point twinkle, size = tip-to-tip
//   drawStar(ctx, size, color)       rounded 5-point star with outline + gloss (size = tip-to-tip width), color key or hex
//   COLORS = { key: { base, dark, light, shade } } (answer palette, exact hex), SHAPES, HEAD_TOP, clearCache()
//   HEAD_TOP = { animal: [x, y] } head-top point in the 128 box of items/animal_<x>.svg (where the clue origin goes):
//              origin_px = sprite top-left + HEAD_TOP[a] / 128 · size
// Bitmaps (hats, flag cloths, signs, badges, stars) are cached per key / size bucket / device-pixel bucket.
(function (KH) {
  'use strict';

  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var GOLD = { base: '#FFC93C', dark: '#C98A12', light: '#FFE89A', shade: '#F2AE22' };
  // candy palette (DESIGN §0.2): biscuit, vanilla icing, dark-cocoa ink, muted candy-cane stripes
  var WOOD = { base: '#E3B878', dark: '#A8743F', light: '#F2D49E', shade: '#D2A262', grain: '#B98448' };   // = biscuit
  var BISCUIT = WOOD;
  var PALE = { base: '#FFF4DC', dark: '#A8743F', ink: '#4A2E1E', shade: '#F4E2BE' };                        // = icing
  var CANE = { base: '#FFFFFF', stripe: '#D98A8A', dark: '#B48A7E', light: '#FFFFFF' };
  var CLOTH = { base: '#FFF8EA', dark: '#B39A78', shade: '#F1E4CC' };
  var HEAD_TOP = { cat: [70, 19], dog: [70, 20], cow: [70, 20], pig: [70, 23], sheep: [75, 13], mouse: [70, 23],
    lion: [70, 12], frog: [70, 19] };

  // ---------------------------------------------------------------- colour helpers
  function hexRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function rgbHex(c) {
    return '#' + c.map(function (v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('').toUpperCase();
  }
  function mix(a, b, t) { var x = hexRgb(a), y = hexRgb(b); return rgbHex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function rgba(hex, a) { var c = hexRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }

  var COLORS = {};
  Object.keys(PALETTE).forEach(function (k) {
    var base = PALETTE[k][0], dark = PALETTE[k][1];
    COLORS[k] = { base: base, dark: dark, light: mix(base, '#FFFFFF', 0.45), shade: mix(base, dark, 0.45) };
  });
  function colOf(c) {
    if (!c) return null;
    if (COLORS[c]) return COLORS[c];
    if (typeof c === 'string' && c.charAt(0) === '#' && c.length === 7) return { base: c, dark: mix(c, '#2A2040', 0.4), light: mix(c, '#FFFFFF', 0.45), shade: mix(c, '#2A2040', 0.18) };
    return null;
  }
  function colKey(c) { return COLORS[c] ? c : (colOf(c) ? c : 'red'); }

  // ---------------------------------------------------------------- canvas cache
  var cache = {}, cacheN = 0, CACHE_MAX = 200;
  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') { try { return new OffscreenCanvas(w, h); } catch (e) { /* fall through */ } }
    if (typeof document !== 'undefined' && document.createElement) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return null;
  }
  function pxScale(ctx) {
    var s = 1;
    try {
      if (ctx.getTransform) { var m = ctx.getTransform(); s = Math.sqrt(m.c * m.c + m.d * m.d) || 1; }
    } catch (e) { s = 1; }
    return Math.max(1, Math.min(4, Math.ceil(s * 2 - 0.15) / 2));
  }
  // draw `fn(c2d)` once into a cached bitmap covering box {x0,y0,x1,y1} (local units), then blit at the origin
  function cached(ctx, key, box, fn) {
    var ps = pxScale(ctx), k = key + '@' + ps;
    var e = cache[k];
    if (!e) {
      var pad = 4, w = Math.ceil((box.x1 - box.x0 + pad * 2) * ps), h = Math.ceil((box.y1 - box.y0 + pad * 2) * ps);
      var cv = (w > 0 && h > 0 && w < 4096 && h < 4096) ? makeCanvas(w, h) : null;
      if (!cv) { fn(ctx); return; }
      var c = cv.getContext('2d');
      c.setTransform(ps, 0, 0, ps, (pad - box.x0) * ps, (pad - box.y0) * ps);
      fn(c);
      if (cacheN >= CACHE_MAX) { cache = {}; cacheN = 0; }
      e = cache[k] = { cv: cv, x: box.x0 - pad, y: box.y0 - pad, w: w / ps, h: h / ps };
      cacheN++;
    }
    ctx.drawImage(e.cv, e.x, e.y, e.w, e.h);
  }
  function clearCache() { cache = {}; cacheN = 0; }
  function bucket(v) { return v < 64 ? Math.round(v / 4) * 4 : Math.round(v / 8) * 8; }
  // draw a cached thing painted at a bucketed size sb, scaled to `size`
  function blit(ctx, key, size, box, paint) {
    var sb = Math.max(8, bucket(size));
    ctx.save();
    ctx.scale(size / sb, size / sb);
    cached(ctx, key + '|' + sb, { x0: box[0] * sb, y0: box[1] * sb, x1: box[2] * sb, y1: box[3] * sb }, function (c) { paint(c, sb); });
    ctx.restore();
  }

  // ---------------------------------------------------------------- small path helpers
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2); }
  function roundPoly(ctx, v, r) {
    var n = v.length;
    ctx.moveTo((v[0][0] + v[n - 1][0]) / 2, (v[0][1] + v[n - 1][1]) / 2);
    for (var i = 0; i < n; i++) {
      var a = v[i], b = v[(i + 1) % n];
      ctx.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, typeof r === 'number' ? r : r[i]);
    }
    ctx.closePath();
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); roundPoly(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], Math.min(r, w / 2, h / 2)); }
  function starPath(ctx, cx, cy, ro, ri, round) {
    var v = [], rad = [];
    for (var k = 0; k < 10; k++) {
      var a = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? ri : ro;
      v.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); rad.push(k % 2 ? ro * 0.05 : ro * (round || 0.16));
    }
    ctx.beginPath(); roundPoly(ctx, v, rad);
  }

  // ---------------------------------------------------------------- shapes (unit s, centred)
  function traceShape(ctx, shape, s) {
    ctx.beginPath();
    switch (shape) {
      case 'square': roundPoly(ctx, [[-0.42 * s, -0.42 * s], [0.42 * s, -0.42 * s], [0.42 * s, 0.42 * s], [-0.42 * s, 0.42 * s]], 0.08 * s); break;
      case 'rect': roundPoly(ctx, [[-0.62 * s, -0.3 * s], [0.62 * s, -0.3 * s], [0.62 * s, 0.3 * s], [-0.62 * s, 0.3 * s]], 0.07 * s); break;
      case 'triangle': roundPoly(ctx, [[0, -0.52 * s], [0.58 * s, 0.46 * s], [-0.58 * s, 0.46 * s]], 0.09 * s); break;
      case 'diamond': roundPoly(ctx, [[0, -0.56 * s], [0.4 * s, 0], [0, 0.56 * s], [-0.4 * s, 0]], 0.07 * s); break;
      case 'oval': ctx.ellipse(0, 0, 0.62 * s, 0.36 * s, 0, 0, Math.PI * 2); break;
      case 'star': {
        var v = [], rad = [];
        for (var k = 0; k < 10; k++) {
          var ang = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? 0.25 * s : 0.6 * s;
          v.push([Math.cos(ang) * r, Math.sin(ang) * r + 0.06 * s]); rad.push(k % 2 ? 0.03 * s : 0.07 * s);
        }
        roundPoly(ctx, v, rad);
        break;
      }
      case 'heart':
        ctx.moveTo(0, -0.26 * s);
        ctx.bezierCurveTo(0.08 * s, -0.47 * s, 0.55 * s, -0.49 * s, 0.55 * s, -0.11 * s);
        ctx.bezierCurveTo(0.55 * s, 0.15 * s, 0.22 * s, 0.33 * s, 0, 0.52 * s);
        ctx.bezierCurveTo(-0.22 * s, 0.33 * s, -0.55 * s, 0.15 * s, -0.55 * s, -0.11 * s);
        ctx.bezierCurveTo(-0.55 * s, -0.49 * s, -0.08 * s, -0.47 * s, 0, -0.26 * s);
        ctx.closePath();
        break;
      default: ctx.arc(0, 0, 0.5 * s, 0, Math.PI * 2);
    }
  }
  // flat sticker shape: dark outline, one-step shade lower-right, gloss upper-left. Centred at (0,0).
  function paintShape(c, shape, col, s) {
    var lw = Math.max(1.4, s * 0.06);
    traceShape(c, shape, s);
    c.lineJoin = 'round'; c.strokeStyle = col.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = col.base; c.fill();
    c.save(); traceShape(c, shape, s); c.clip();
    c.fillStyle = col.shade; c.globalAlpha = 0.75;
    c.beginPath(); c.arc(s * 0.42, s * 0.5, s * 0.6, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = rgba('#FFFFFF', 0.75); ell(c, -s * 0.16, -s * 0.2, s * 0.13, s * 0.065, -0.5); c.fill();
    c.restore();
  }

  function paintStar(c, s, colKey) {   // s = tip-to-tip width
    var col = colOf(colKey) || GOLD, ro = s * 0.5, ri = ro * 0.45, lw = Math.max(0.9, s * 0.06);
    starPath(c, 0, s * 0.03, ro, ri, 0.12);
    c.lineJoin = 'round'; c.strokeStyle = col.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = col.base; c.fill();
    c.save(); c.clip();
    c.fillStyle = col.shade || col.dark; c.globalAlpha = 0.6;
    c.beginPath(); c.arc(ro * 0.5, ro * 0.6, ro * 0.9, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    c.restore();
    if (s >= 10) { c.fillStyle = rgba(col.light || '#FFFFFF', 0.95); ell(c, -ro * 0.26, -ro * 0.2, ro * 0.16, ro * 0.09, -0.6); c.fill(); }
  }

  // dice-like layouts for 1..12 in a unit square (−1..1); r = star radius in the same units
  var DICE = {
    1: [[0, 0]], 2: [[-0.55, -0.55], [0.55, 0.55]], 3: [[-0.66, -0.66], [0, 0], [0.66, 0.66]],
    4: [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]],
    5: [[-0.64, -0.64], [0.64, -0.64], [0, 0], [-0.64, 0.64], [0.64, 0.64]],
    6: [[-0.68, -0.45], [0, -0.45], [0.68, -0.45], [-0.68, 0.45], [0, 0.45], [0.68, 0.45]]   // 3 × 2 (wider field)
  };
  var DICE_R = { 1: 0.78, 2: 0.5, 3: 0.4, 4: 0.46, 5: 0.36, 6: 0.36 };
  function diceLayout(n) {
    n = Math.max(1, Math.min(12, Math.round(n) || 1));
    if (DICE[n]) return { pts: DICE[n], r: DICE_R[n] };
    if (n <= 9) {   // 7–9: 3 columns × 3 rows filled row-wise, last row centred (field is wider: hx 0.24)
      var pts = [], rows = [3, 3, n - 6];
      rows.forEach(function (cnt, ri) { for (var i = 0; i < cnt; i++) pts.push([(i - (cnt - 1) / 2) * 0.72, (ri - 1) * 0.68]); });
      return { pts: pts, r: 0.3 };
    }
    var p2 = [], rows2 = [4, 4, n - 8];   // 10–12: 4 + 4 + 2..4 (hx 0.29)
    rows2.forEach(function (cnt, ri) { for (var i = 0; i < cnt; i++) p2.push([(i - (cnt - 1) / 2) * 0.6, (ri - 1) * 0.68]); });
    return { pts: p2, r: 0.3 };
  }

  function fitFont(c, text, maxW, px, weight) {
    var size = px;
    c.font = (weight || '800') + ' ' + size + 'px ' + FONT;
    var m = c.measureText(text).width;
    if (m > maxW && m > 0) { size = Math.max(6, Math.floor(size * maxW / m)); c.font = (weight || '800') + ' ' + size + 'px ' + FONT; }
    return size;
  }

  // ======================================================================= CLUES (unit u = friend size)
  // ---------------------------------------------------------------- hat: party cone hat
  // cone bottom edge curves from (±hw, by) down to (0, by + sag); apex (ax, ay); pompom at the tip
  var HAT = { hw: 0.215, by: 0.1, sag: 0.04, ax: 0.012, ay: -0.235, band: 0.075, pomY: -0.248, pomR: 0.058 };
  function conePath(c, u, grow) {
    var g = grow || 0, hw = HAT.hw * u + g, by = HAT.by * u, sag = HAT.sag * u + g, ax = HAT.ax * u, ay = HAT.ay * u - g;
    c.beginPath();
    c.moveTo(-hw, by);
    c.quadraticCurveTo(-hw * 0.42, ay * 0.36, ax, ay);
    c.quadraticCurveTo(hw * 0.42, ay * 0.36, hw, by);
    c.quadraticCurveTo(hw * 0.5, by + sag * 2, 0, by + sag * 1.02);
    c.quadraticCurveTo(-hw * 0.5, by + sag * 2, -hw, by);
    c.closePath();
  }
  function pomPath(c, u, grow) {
    var cx = HAT.ax * u, cy = HAT.pomY * u, r = HAT.pomR * u, g = grow || 0;
    c.beginPath();
    for (var k = 0; k < 9; k++) {
      var a = k / 9 * Math.PI * 2, x = cx + Math.cos(a) * r * 0.72, y = cy + Math.sin(a) * r * 0.72;
      c.moveTo(x + r * 0.4 + g, y); c.arc(x, y, r * 0.4 + g, 0, Math.PI * 2);
    }
    c.moveTo(cx + r * 0.8 + g, cy); c.arc(cx, cy, r * 0.8 + g, 0, Math.PI * 2);
  }
  function paintHat(c, key, u) {
    var col = colOf(key) || COLORS.red, lw = Math.max(1.5, u * 0.02);
    c.lineJoin = 'round'; c.lineCap = 'round';
    // soft contact shadow on the head under the brim
    c.fillStyle = 'rgba(60,40,40,0.18)'; ell(c, 0, (HAT.by + HAT.sag) * u + u * 0.012, HAT.hw * u * 0.95, u * 0.03); c.fill();
    // cream halo so every colour (also yellow / green) pops on the candy backgrounds
    c.fillStyle = 'rgba(255,248,232,0.95)'; pomPath(c, u, lw * 2.6); c.fill();
    conePath(c, u, lw * 2.6); c.fill();
    // cone
    conePath(c, u); c.strokeStyle = col.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = col.base; c.fill();
    c.save(); conePath(c, u); c.clip();
    // one-step shade on the right side
    c.fillStyle = col.shade; c.beginPath(); c.moveTo(HAT.ax * u + 0.01 * u, HAT.ay * u);
    c.quadraticCurveTo(0.08 * u, 0.0, 0.07 * u, 0.3 * u); c.lineTo(0.4 * u, 0.3 * u); c.lineTo(0.4 * u, -0.4 * u); c.closePath(); c.fill();
    // white polka dots
    c.fillStyle = 'rgba(255,255,255,0.92)';
    [[-0.07, -0.02, 0.026], [0.05, -0.1, 0.021], [0.1, 0.03, 0.022], [-0.02, -0.15, 0.017], [-0.13, 0.07, 0.016]].forEach(function (d) {
      ell(c, d[0] * u, d[1] * u, d[2] * u, d[2] * u); c.fill();
    });
    // white band along the bottom edge with coloured dots
    var b0 = (HAT.by - HAT.band) * u;
    c.beginPath();
    c.moveTo(-0.4 * u, b0 - 0.01 * u); c.quadraticCurveTo(0, b0 + HAT.sag * 2 * u, 0.4 * u, b0 - 0.01 * u);
    c.lineTo(0.4 * u, 0.4 * u); c.lineTo(-0.4 * u, 0.4 * u); c.closePath();
    c.fillStyle = '#FFFDF6'; c.fill();
    c.strokeStyle = rgba(col.dark, 0.55); c.lineWidth = Math.max(1, lw * 0.7); c.stroke();
    c.fillStyle = col.base;
    for (var i = -3; i <= 3; i++) {
      var dx = i * 0.056, dy = HAT.by - HAT.band * 0.42 + HAT.sag * (1 - (dx / HAT.hw) * (dx / HAT.hw)) * 0.9;
      ell(c, dx * u, dy * u, 0.017 * u, 0.017 * u); c.fill();
    }
    c.fillStyle = 'rgba(120,90,60,0.12)'; c.fillRect(0.06 * u, b0, 0.4 * u, 0.3 * u);
    // gloss upper-left
    c.fillStyle = rgba(col.light, 0.8); ell(c, -0.07 * u, -0.1 * u, 0.025 * u, 0.075 * u, 0.42); c.fill();
    c.restore();
    conePath(c, u); c.strokeStyle = col.dark; c.lineWidth = lw; c.stroke();
    // pompom tip
    pomPath(c, u, lw); c.fillStyle = col.dark; c.fill();
    pomPath(c, u, 0); c.fillStyle = col.base; c.fill();
    c.save(); pomPath(c, u, 0); c.clip();
    c.fillStyle = col.shade; ell(c, HAT.ax * u + 0.04 * u, HAT.pomY * u + 0.04 * u, 0.055 * u, 0.045 * u); c.fill();
    c.fillStyle = rgba(col.light, 0.95); ell(c, HAT.ax * u - 0.018 * u, HAT.pomY * u - 0.022 * u, 0.026 * u, 0.018 * u, -0.4); c.fill();
    c.restore();
  }

  // ---------------------------------------------------------------- flag
  var FLAG = { sx: -0.2, base: 0.06, top: -0.64, cw: 0.5, ch: 0.4, ct: -0.62 };
  function clothPath(c, u, wave) {
    var x0 = (FLAG.sx + 0.012) * u, x1 = x0 + FLAG.cw * u, y0 = FLAG.ct * u, y1 = y0 + FLAG.ch * u, a = 0.022 * u * (wave == null ? 1 : wave);
    c.beginPath();
    c.moveTo(x0, y0 + 0.02 * u);
    c.bezierCurveTo(x0 + (x1 - x0) * 0.3, y0 - a, x0 + (x1 - x0) * 0.62, y0 + a * 1.4, x1, y0 + 0.01 * u);
    c.quadraticCurveTo(x1 + 0.016 * u, y0 + 0.012 * u, x1 + 0.004 * u, y0 + 0.04 * u);
    c.lineTo(x1, y1 - 0.03 * u);
    c.quadraticCurveTo(x1 + 0.006 * u, y1, x1 - 0.03 * u, y1 + 0.004 * u);
    c.bezierCurveTo(x0 + (x1 - x0) * 0.62, y1 + a * 1.4, x0 + (x1 - x0) * 0.3, y1 - a, x0, y1 - 0.01 * u);
    c.closePath();
  }
  function paintFlag(c, shape, key, u) {
    var col = colOf(key) || COLORS.red, lw = Math.max(1.4, u * 0.018);
    c.lineJoin = 'round'; c.lineCap = 'round';
    clothPath(c, u); c.strokeStyle = CLOTH.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = CLOTH.base; c.fill();
    c.save(); clothPath(c, u); c.clip();
    c.fillStyle = CLOTH.shade; c.fillRect((FLAG.sx) * u, FLAG.ct * u - u, 0.07 * u, 2 * u);
    c.fillStyle = rgba(CLOTH.shade, 0.8); ell(c, (FLAG.sx + FLAG.cw * 0.72) * u, (FLAG.ct + FLAG.ch * 0.5) * u, 0.05 * u, 0.3 * u, 0.05); c.fill();
    c.restore();
    c.save();
    c.translate((FLAG.sx + 0.012 + FLAG.cw * 0.53) * u, (FLAG.ct + FLAG.ch * 0.5) * u);
    paintShape(c, shape, col, 0.31 * u);
    c.restore();
  }
  function drawStick(ctx, x, y0, y1, u) {   // candy-cane stick (thin muted stripes, never reads as an answer colour)
    var w = Math.max(2.6, 0.034 * u), top = Math.min(y0, y1), bot = Math.max(y0, y1);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = CANE.dark; ctx.lineWidth = w + Math.max(2, u * 0.016);
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    ctx.strokeStyle = CANE.base; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    ctx.beginPath(); ctx.rect(x - w / 2, top - w / 2, w, bot - top + w); ctx.clip();
    ctx.strokeStyle = CANE.stripe; ctx.lineWidth = Math.max(1.2, w * 0.36); ctx.lineCap = 'butt';
    ctx.beginPath();
    for (var y = top - w; y < bot + w * 2; y += w * 1.25) { ctx.moveTo(x - w, y + w * 0.7); ctx.lineTo(x + w, y - w * 0.7); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(120,70,60,0.14)'; ctx.fillRect(x + w * 0.18, top - w, w, bot - top + w * 2);
    ctx.restore();
  }
  function knob(ctx, x, y, u) {   // a little round candy on top of the flag stick
    var r = Math.max(2.6, 0.032 * u);
    ell(ctx, x, y, r, r); ctx.fillStyle = PALE.base; ctx.fill(); ctx.strokeStyle = CANE.dark; ctx.lineWidth = Math.max(1, u * 0.011); ctx.stroke();
    ctx.save(); ell(ctx, x, y, r, r); ctx.clip();
    ctx.strokeStyle = CANE.stripe; ctx.lineWidth = Math.max(1, r * 0.4);
    ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.5); ctx.lineTo(x + r, y - r * 0.5); ctx.stroke();
    ctx.restore();
    ell(ctx, x - r * 0.35, y - r * 0.35, r * 0.32, r * 0.22); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  }

  // ---------------------------------------------------------------- cookie (sign + badge share the biscuit)
  // biscuit: a round cookie (stadium when wider than tall) with a scalloped vanilla icing face, docking dots on the rim
  function cookiePath(c, x0, y0, w, h, grow) {
    var g = grow || 0;
    rr(c, x0 - g, y0 - g, w + g * 2, h + g * 2, Math.min(w, h) / 2 + g);
  }
  function paintCookie(c, u, w, h, cy, rim) {   // w, h, cy in u units
    var lw = Math.max(1.5, u * 0.02), x0 = -w / 2 * u, y0 = (cy - h / 2) * u, W = w * u, H = h * u, ins = rim * u;
    c.lineJoin = 'round';
    c.fillStyle = 'rgba(70,40,20,0.2)'; cookiePath(c, x0, y0 + u * 0.02, W, H); c.fill();
    cookiePath(c, x0, y0, W, H); c.strokeStyle = BISCUIT.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = BISCUIT.base; c.fill();
    c.save(); cookiePath(c, x0, y0, W, H); c.clip();
    c.fillStyle = BISCUIT.shade; ell(c, W * 0.32, cy * u + H * 0.42, W * 0.62, H * 0.42); c.fill();
    c.fillStyle = rgba(BISCUIT.light, 0.9); ell(c, -W * 0.22, cy * u - H * 0.36, W * 0.24, H * 0.08, -0.3); c.fill();
    c.restore();
    // docking dots around the rim
    var per = 2 * (W - H) + Math.PI * H, nD = Math.max(8, Math.round(per / (u * 0.07)));
    c.fillStyle = BISCUIT.grain;
    for (var i = 0; i < nD; i++) {
      var p = (i + 0.5) / nD * per, R = H / 2 - ins * 0.5, x, y, straight = W - H;
      if (p < straight) { x = x0 + H / 2 + p; y = y0 + ins * 0.5; }
      else if (p < straight + Math.PI * H / 2) { var a = -Math.PI / 2 + (p - straight) / (H / 2); x = x0 + W - H / 2 + Math.cos(a) * R; y = cy * u + Math.sin(a) * R; }
      else if (p < 2 * straight + Math.PI * H / 2) { x = x0 + W - H / 2 - (p - straight - Math.PI * H / 2); y = y0 + H - ins * 0.5; }
      else { var a2 = Math.PI / 2 + (p - 2 * straight - Math.PI * H / 2) / (H / 2); x = x0 + H / 2 + Math.cos(a2) * R; y = cy * u + Math.sin(a2) * R; }
      ell(c, x, y, u * 0.0085, u * 0.0085); c.fill();
    }
    // icing face (scalloped edge), one-step shade + gloss
    var ix = x0 + ins, iy = y0 + ins, iw = W - ins * 2, ih = H - ins * 2;
    icingPath(c, ix, iy, iw, ih, u);
    c.fillStyle = PALE.base; c.fill(); c.strokeStyle = rgba(BISCUIT.dark, 0.55); c.lineWidth = Math.max(1, lw * 0.6); c.stroke();
    c.save(); icingPath(c, ix, iy, iw, ih, u); c.clip();
    c.fillStyle = PALE.shade; ell(c, iw * 0.3, cy * u + ih * 0.5, iw * 0.6, ih * 0.36); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; ell(c, -iw * 0.2, cy * u - ih * 0.3, iw * 0.16, ih * 0.06, -0.3); c.fill();
    c.restore();
    cookiePath(c, x0, y0, W, H); c.strokeStyle = BISCUIT.dark; c.lineWidth = lw; c.stroke();
  }
  function icingPath(c, x0, y0, w, h, u) {   // rounded-rect icing with a gently scalloped outline
    var r = Math.min(w, h) / 2, per = 2 * (w - h > 0 ? w - h : 0) + Math.PI * Math.min(w, h), n = Math.max(10, Math.round(per / (u * 0.06)));
    var cx = x0 + w / 2, cy = y0 + h / 2, hs = Math.max(0, (w - h) / 2), bump = u * 0.008;
    c.beginPath();
    for (var i = 0; i <= n * 4; i++) {
      var tt = i / (n * 4) * per, x, y, nx, ny;
      var L1 = 2 * hs, A = Math.PI * r;
      if (tt < L1) { x = cx - hs + tt; y = cy - r; nx = 0; ny = -1; }
      else if (tt < L1 + A) { var a = -Math.PI / 2 + (tt - L1) / r; nx = Math.cos(a); ny = Math.sin(a); x = cx + hs + nx * r; y = cy + ny * r; }
      else if (tt < 2 * L1 + A) { x = cx + hs - (tt - L1 - A); y = cy + r; nx = 0; ny = 1; }
      else { var a2 = Math.PI / 2 + (tt - 2 * L1 - A) / r; nx = Math.cos(a2); ny = Math.sin(a2); x = cx - hs + nx * r; y = cy + ny * r; }
      var k = bump * Math.abs(Math.sin(i / 4 * Math.PI));
      x += nx * k; y += ny * k;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }

  // ---------------------------------------------------------------- sign (cookie: numeral + stars)
  var SIGN_BASE = -0.15, SIGN_RIM = 0.055;
  function signGeom(clue) {
    var n = Math.max(1, Math.min(12, Math.round(clue.n != null ? clue.n : clue.value) || 1));
    var num = clue.text != null && clue.text !== '' ? String(clue.text) : (clue.number === true ? String(n) : null);
    var hy = 0.19, hx = n <= 5 ? 0.19 : n <= 9 ? 0.24 : 0.29;   // star field half extents (u)
    var h = 0.5, w = Math.max(h, hx * 2 + 0.07 + (num ? 0.27 : 0));
    return { n: n, num: num, w: w, h: h, cy: SIGN_BASE - h / 2, hx: hx, hy: hy };
  }
  function paintSign(c, clue, u) {
    var g = signGeom(clue), w = g.w, cy = g.cy, sf = 0.84;
    paintCookie(c, u, w, g.h, cy, SIGN_RIM);
    if (g.num) {
      var px = (-w / 2 + 0.17) * u, pr = 0.12 * u;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      fitFont(c, g.num, pr * 1.7, Math.round(pr * 1.75), '900');
      c.fillStyle = PALE.ink; c.fillText(g.num, px, cy * u + pr * 0.08);
      // little sugar divider between numeral and stars
      c.strokeStyle = rgba(BISCUIT.dark, 0.35); c.lineWidth = Math.max(1, u * 0.008); c.setLineDash([u * 0.012, u * 0.018]);
      c.beginPath(); c.moveTo(px + 0.13 * u, (cy - 0.15) * u); c.lineTo(px + 0.13 * u, (cy + 0.15) * u); c.stroke(); c.setLineDash([]);
    }
    var L = diceLayout(g.n), cx = (g.num ? (w / 2 - 0.035 - g.hx) + 0.005 : 0) * u;
    if (g.num) sf = 0.8;
    L.pts.forEach(function (p) {
      c.save(); c.translate(cx + p[0] * g.hx * 0.92 * sf * u, cy * u + p[1] * g.hy * 0.92 * sf * u);
      paintStar(c, L.r * g.hy * 2.1 * sf * u, null); c.restore();
    });
  }

  // ---------------------------------------------------------------- badge (round cookie badge with a letter/number)
  function badgeGeom(clue) {
    var text = String(clue.text != null ? clue.text : (clue.value != null ? clue.value : '?'));
    var w = text.length <= 2 ? 0.4 : Math.min(0.72, 0.13 * text.length + 0.16);
    return { text: text, w: w, h: 0.4, cy: -0.42 };
  }
  function paintBadge(c, clue, u) {
    var g = badgeGeom(clue), h = g.h * u, w = g.w * u, cy = g.cy * u, ins = 0.045 * u;
    paintCookie(c, u, g.w, g.h, g.cy, 0.045);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    fitFont(c, g.text, w - ins * 4, Math.round(h * 0.6), '900');
    c.fillStyle = PALE.ink; c.fillText(g.text, 0, cy + h * 0.045);
  }

  // ---------------------------------------------------------------- public clue API
  function clueKind(clue) { return clue && clue.kind; }
  function clueBox(clue, size) {
    var k = clueKind(clue), u = size;
    if (k === 'hat') return { x0: -0.27 * u, y0: -0.31 * u, x1: 0.27 * u, y1: 0.18 * u };
    if (k === 'flag') return { x0: (FLAG.sx - 0.04) * u, y0: (FLAG.top - 0.02) * u, x1: (FLAG.sx + FLAG.cw + 0.05) * u, y1: FLAG.base * u };
    if (k === 'sign') { var g = signGeom(clue); return { x0: -g.w / 2 * u - 3, y0: (g.cy - g.h / 2) * u - 3, x1: g.w / 2 * u + 3, y1: 0.06 * u }; }
    if (k === 'badge') { var b = badgeGeom(clue); return { x0: -b.w / 2 * u - 3, y0: (b.cy - b.h / 2) * u - 3, x1: b.w / 2 * u + 3, y1: 0.06 * u }; }
    return null;
  }
  function clueHeight(clue, size) {
    var bx = clueBox(clue, size);
    return bx ? Math.max(0, -bx.y0) : 0;
  }
  function drawClue(ctx, clue, size, opt) {
    var k = clueKind(clue);
    if (!k || k === 'ears' || k === 'size' || !(size > 0)) return;
    opt = opt || {};
    var t = +opt.t || 0, bob = Math.max(0, Math.min(1, +opt.bob || 0)), u = size;
    ctx.save();
    if (opt.alpha != null && opt.alpha < 1) ctx.globalAlpha *= Math.max(0, opt.alpha);
    if (bob > 0) {
      var ph = Math.abs(Math.sin(t * 5));
      ctx.translate(0, -ph * 0.06 * u * bob);
      var sc = 1 + 0.06 * bob * ph; ctx.scale(sc, sc);
    }
    if (k === 'hat') {
      var ck = colKey(clue.color || clue.value);
      ctx.rotate(-0.06);
      blit(ctx, 'hat|' + ck, u, [-0.3, -0.34, 0.3, 0.22], function (c, sb) { paintHat(c, ck, sb); });
    } else if (k === 'flag') {
      var shape = SHAPES.indexOf(clue.shape) >= 0 ? clue.shape : (SHAPES.indexOf(clue.value) >= 0 ? clue.value : 'circle');
      var fk = colKey(clue.color || 'red');
      var sway = Math.sin(t * 2.2) * 0.035;
      ctx.translate(FLAG.sx * u, FLAG.base * u); ctx.rotate(sway); ctx.translate(-FLAG.sx * u, -FLAG.base * u);
      drawStick(ctx, FLAG.sx * u, FLAG.base * u, (FLAG.top + 0.02) * u, u);
      // cloth flutter: tiny vertical skew about the stick
      ctx.save();
      ctx.translate(FLAG.sx * u, 0); ctx.transform(1, Math.sin(t * 3.1 + 0.6) * 0.035, 0, 1, 0, 0); ctx.translate(-FLAG.sx * u, 0);
      blit(ctx, 'flag|' + shape + '|' + fk, u, [FLAG.sx - 0.03, FLAG.ct - 0.06, FLAG.sx + FLAG.cw + 0.06, FLAG.ct + FLAG.ch + 0.06],
        function (c, sb) { paintFlag(c, shape, fk, sb); });
      ctx.restore();
      knob(ctx, FLAG.sx * u, (FLAG.top + 0.01) * u, u);
    } else if (k === 'sign' || k === 'badge') {
      var g = k === 'sign' ? signGeom(clue) : badgeGeom(clue);
      ctx.rotate(Math.sin(t * 1.7) * 0.02);
      drawStick(ctx, 0, 0.06 * u, (g.cy + g.h / 2 - 0.02) * u, u);
      var key = k === 'sign' ? 'sign|' + g.n + '|' + (g.num || '') : 'badge|' + g.text;
      blit(ctx, key, u, [-g.w / 2 - 0.04, g.cy - g.h / 2 - 0.04, g.w / 2 + 0.04, g.cy + g.h / 2 + 0.06], function (c, sb) {
        if (k === 'sign') paintSign(c, clue, sb); else paintBadge(c, clue, sb);
      });
    }
    ctx.restore();
  }

  // ======================================================================= SPRINKLE FOUNTAIN SPRAY
  var SPRINKLE_COLS = ['#F4A6A6', '#9FC9F2', '#FFE08A', '#A9DDB2', '#CDB6F0', '#FFC2DC', '#FFC08A'];
  var WATER = { base: '#FFF6E2', top: '#FFFDF7', line: '#D9BD8E', shade: '#F6E4C0', drop: '#FFF8EA' };
  function drawSpray(ctx, power, t, size, night) {
    power = Math.max(0, Math.min(1, +power || 0));
    t = +t || 0; size = size || 80;
    night = Math.max(0, Math.min(1, +night || 0));
    var W = size, H = W * (0.9 + 0.9 * power), lw = Math.max(1.2, W * 0.024);
    var pulse = Math.sin(t * 4.1) * 0.5 + Math.sin(t * 6.7 + 1.3) * 0.5;
    var hTop = -H * (0.8 + 0.025 * pulse), wob = Math.sin(t * 2.6) * W * 0.018;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // soft glow at night (lit by the lamps) — a faint sheen by day
    var ga = 0.1 + 0.32 * night;
    var gr = ctx.createRadialGradient(0, hTop * 0.55, 0, 0, hTop * 0.55, H * 0.75);
    gr.addColorStop(0, 'rgba(255,232,170,' + ga.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, hTop * 0.55, H * 0.75, 0, Math.PI * 2); ctx.fill();
    // the water curtain: two translucent arcing sheets falling from the crown into the basin (behind the column)
    var cr = W * (0.22 + 0.04 * power + 0.012 * pulse), cy0 = hTop - W * 0.02;
    [-1, 1].forEach(function (sd) {
      var ox = sd * W * (0.5 + 0.12 * power), ix = sd * W * (0.43 + 0.1 * power), sx = wob + sd * cr * 0.95, sy = cy0;
      var sheet = function () {
        ctx.beginPath();
        ctx.moveTo(wob + sd * cr * 0.3, sy - W * 0.02);
        ctx.bezierCurveTo(wob + sd * W * 0.36, sy - W * 0.16, ox * 1.04, sy + (0 - sy) * 0.3, ox, -H * 0.02);
        ctx.quadraticCurveTo((ox + ix) / 2, H * 0.005, ix, -H * 0.02);
        ctx.bezierCurveTo(ix * 0.98, sy + (0 - sy) * 0.4, sx + sd * W * 0.04, sy + W * 0.02, sx - sd * cr * 0.4, sy + W * 0.04);
        ctx.closePath();
      };
      sheet();
      ctx.fillStyle = night > 0.5 ? 'rgba(255,244,214,0.92)' : 'rgba(255,249,234,0.85)'; ctx.fill();
      ctx.strokeStyle = rgba(WATER.line, 0.75); ctx.lineWidth = lw; ctx.stroke();
      ctx.save(); sheet(); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(1.2, W * 0.022);
      ctx.beginPath(); ctx.moveTo(wob + sd * W * 0.12, sy - W * 0.06);
      ctx.bezierCurveTo(wob + sd * W * 0.32, sy - W * 0.12, ox * 0.97, sy + (0 - sy) * 0.32, ox * 0.95, -H * 0.06); ctx.stroke();
      // falling ripples on the sheet
      ctx.strokeStyle = rgba(WATER.line, 0.3); ctx.lineWidth = Math.max(1, W * 0.012);
      for (var q = 0; q < 3; q++) {
        var fy = sy + ((t * 0.8 + q / 3) % 1) * (-sy);
        ctx.beginPath(); ctx.moveTo(ix * 0.9, fy); ctx.lineTo(ox * 1.1, fy + W * 0.03); ctx.stroke();
      }
      ctx.restore();
    });
    // the column
    var bw = W * (0.11 + 0.02 * power), tw = W * 0.075;
    function column() {
      ctx.beginPath();
      ctx.moveTo(-bw, 0);
      ctx.bezierCurveTo(-bw * 0.95, -H * 0.3, -tw + wob, -H * 0.5, -tw + wob, hTop);
      ctx.lineTo(tw + wob, hTop);
      ctx.bezierCurveTo(tw + wob, -H * 0.5, bw * 0.95, -H * 0.3, bw, 0);
      ctx.closePath();
    }
    column();
    ctx.strokeStyle = WATER.line; ctx.lineWidth = lw * 2; ctx.stroke();
    var cg = ctx.createLinearGradient(-bw, 0, bw, 0);
    cg.addColorStop(0, WATER.top); cg.addColorStop(0.55, WATER.base); cg.addColorStop(1, WATER.shade);
    ctx.fillStyle = cg; ctx.fill();
    // gloss streak + moving ripples
    ctx.save(); column(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(1.2, W * 0.03);
    ctx.beginPath(); ctx.moveTo(-bw * 0.5, -H * 0.06); ctx.bezierCurveTo(-bw * 0.45, -H * 0.3, -tw * 0.5 + wob, -H * 0.5, -tw * 0.45 + wob, hTop + W * 0.05); ctx.stroke();
    ctx.strokeStyle = rgba(WATER.line, 0.35); ctx.lineWidth = Math.max(1, W * 0.014);
    for (var r = 0; r < 4; r++) {
      var ry = -((t * 0.9 + r / 4) % 1) * (-hTop);
      ctx.beginPath(); ctx.moveTo(-bw, ry + W * 0.02); ctx.quadraticCurveTo(0, ry - W * 0.02, bw, ry + W * 0.02); ctx.stroke();
    }
    ctx.restore();
    // cupped crown: a tulip of water with five rounded tips bubbling up at the top of the column
    function crown() {
      var n = 5, vx = [], ph0 = t * 5;
      for (var k = 0; k <= n; k++) vx.push(wob - cr + 2 * cr * k / n);
      ctx.beginPath();
      ctx.moveTo(vx[0], cy0 + W * 0.02);
      for (var k2 = 0; k2 < n; k2++) {
        var mid = Math.abs(k2 - (n - 1) / 2) / ((n - 1) / 2);
        var tipY = cy0 - W * (0.1 + 0.07 * (1 - mid) + 0.025 * Math.sin(ph0 + k2 * 1.9)) - W * 0.04 * power * (1 - mid);
        var vy = cy0 - W * 0.015;
        ctx.bezierCurveTo(vx[k2] - W * 0.012, tipY, vx[k2 + 1] + W * 0.012, tipY, vx[k2 + 1], k2 === n - 1 ? cy0 + W * 0.02 : vy);
      }
      ctx.quadraticCurveTo(wob + cr * 0.4, cy0 + W * 0.1, wob, cy0 + W * 0.095);
      ctx.quadraticCurveTo(wob - cr * 0.4, cy0 + W * 0.1, vx[0], cy0 + W * 0.02);
      ctx.closePath();
    }
    crown();
    ctx.strokeStyle = WATER.line; ctx.lineWidth = lw * 2; ctx.stroke();
    ctx.fillStyle = WATER.base; ctx.fill();
    ctx.save(); crown(); ctx.clip();
    ctx.fillStyle = WATER.shade; ell(ctx, wob + cr * 0.55, cy0 + W * 0.06, cr * 0.75, W * 0.06); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ell(ctx, wob - cr * 0.4, cy0 - W * 0.05, cr * 0.22, W * 0.03, -0.5); ctx.fill();
    ctx.restore();
    // falling droplets (parabolas from the crown rim down into the basin)
    var nD = 6 + Math.round(power * 6);
    for (var i = 0; i < nD; i++) {
      var sd = i % 2 ? 1 : -1, ph = (t * (0.75 + (i % 3) * 0.12) + i * 0.137) % 1;
      var spread = W * (0.42 + 0.22 * ((i * 7) % 5) / 4 + 0.16 * power);
      var x = wob + sd * (cr * 0.9 + spread * ph);
      var y0d = cy0, v0 = -W * 0.28, a = (-H * 0.04 - y0d) - v0;
      var y = y0d + v0 * ph + a * ph * ph;
      var rad = W * (0.032 + 0.01 * (i % 2));
      ctx.globalAlpha = Math.min(1, (1 - ph) * 3) * Math.min(1, ph * 8);
      ctx.beginPath(); ctx.moveTo(x, y - rad * 1.9); ctx.quadraticCurveTo(x + rad * 1.1, y - rad * 0.2, x, y + rad); ctx.quadraticCurveTo(x - rad * 1.1, y - rad * 0.2, x, y - rad * 1.9);
      ctx.fillStyle = WATER.drop; ctx.fill(); ctx.strokeStyle = WATER.line; ctx.lineWidth = Math.max(0.8, lw * 0.7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // a few rainbow sprinkles tumbling with the water
    var nS = 3 + Math.round(power * 4);
    for (var j = 0; j < nS; j++) {
      var sd2 = j % 2 ? -1 : 1, ph2 = (t * (0.55 + (j % 3) * 0.09) + j * 0.31 + 0.2) % 1;
      var sp2 = W * (0.3 + 0.14 * (j % 3) + 0.16 * power);
      var x2 = wob + sd2 * (W * 0.05 + sp2 * ph2);
      var y2 = cy0 - W * 0.08 + (-W * 0.45) * ph2 + ((-H * 0.06 - cy0) + W * 0.53) * ph2 * ph2;
      ctx.save(); ctx.translate(x2, y2); ctx.rotate(t * (3 + j) * sd2 + j);
      ctx.globalAlpha = Math.min(1, (1 - ph2) * 4) * Math.min(1, ph2 * 6);
      rr(ctx, -W * 0.055, -W * 0.017, W * 0.11, W * 0.034, W * 0.017);
      ctx.fillStyle = SPRINKLE_COLS[j % SPRINKLE_COLS.length]; ctx.fill();
      ctx.strokeStyle = 'rgba(120,80,60,0.35)'; ctx.lineWidth = Math.max(0.6, W * 0.008); ctx.stroke();
      ctx.restore();
    }
    // splash foam at the base
    ctx.fillStyle = WATER.base; ctx.strokeStyle = WATER.line; ctx.lineWidth = lw;
    for (var f2 = -2; f2 <= 2; f2++) {
      var fr = W * (0.05 + 0.012 * Math.sin(t * 5 + f2 * 1.7));
      ell(ctx, f2 * W * 0.06, -fr * 0.2, fr, fr * 0.7); ctx.fill(); ctx.stroke();
    }
    ell(ctx, 0, -W * 0.01, W * 0.15, W * 0.03); ctx.fill();
    ctx.restore();
  }
  function drawFlames(ctx, power, t, size, night) { return drawSpray(ctx, power, t, size, night); }

  function drawGlow(ctx, w, h, t, strength) {
    strength = Math.max(0, Math.min(1, strength == null ? 1 : +strength));
    if (strength <= 0.01 || !(w > 0) || !(h > 0)) return;
    t = +t || 0;
    var pulse = 0.75 + 0.25 * Math.sin(t * 4.2);
    ctx.save();
    ctx.scale(1, h / w);
    var r = w / 2 * (0.96 + 0.06 * Math.sin(t * 4.2));
    var g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(255,240,170,' + (0.75 * strength * pulse).toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(255,214,90,' + (0.45 * strength * pulse).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,200,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawButterfly(ctx, size, t, color) {
    var col = colOf(color) || colOf('#FFE27A'), s = (size || 24) / 2;
    t = +t || 0;
    var flap = 0.22 + 0.78 * Math.abs(Math.cos(t * 13));
    ctx.save();
    ctx.lineJoin = 'round';
    var lw = Math.max(1, s * 0.09);
    [-1, 1].forEach(function (sd) {
      ctx.save(); ctx.scale(sd * flap, 1);
      // upper wing
      ctx.beginPath(); ctx.moveTo(0, -s * 0.05);
      ctx.bezierCurveTo(s * 0.3, -s * 0.95, s * 1.05, -s * 0.85, s * 0.95, -s * 0.25);
      ctx.bezierCurveTo(s * 0.9, s * 0.02, s * 0.4, s * 0.08, 0, s * 0.05);
      ctx.closePath();
      ctx.fillStyle = col.base; ctx.fill(); ctx.strokeStyle = col.dark; ctx.lineWidth = lw; ctx.stroke();
      // lower wing
      ctx.beginPath(); ctx.moveTo(0, s * 0.05);
      ctx.bezierCurveTo(s * 0.55, s * 0.05, s * 0.75, s * 0.45, s * 0.5, s * 0.7);
      ctx.bezierCurveTo(s * 0.3, s * 0.88, s * 0.05, s * 0.5, 0, s * 0.2);
      ctx.closePath();
      ctx.fillStyle = col.shade; ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ell(ctx, s * 0.58, -s * 0.42, s * 0.14, s * 0.12); ctx.fill();
      ell(ctx, s * 0.36, s * 0.42, s * 0.08, s * 0.08); ctx.fill();
      ctx.restore();
    });
    // body + antennae
    ctx.fillStyle = '#5B3A2E'; ell(ctx, 0, s * 0.05, s * 0.1, s * 0.42); ctx.fill();
    ctx.strokeStyle = '#5B3A2E'; ctx.lineWidth = Math.max(0.8, s * 0.06); ctx.lineCap = 'round';
    [-1, 1].forEach(function (sd) {
      ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.quadraticCurveTo(sd * s * 0.12, -s * 0.6, sd * s * 0.28, -s * 0.66); ctx.stroke();
      ell(ctx, sd * s * 0.29, -s * 0.67, s * 0.05, s * 0.05); ctx.fillStyle = '#5B3A2E'; ctx.fill();
    });
    ctx.restore();
  }

  function drawSpark(ctx, size, color) {
    var s = size / 2, c = colOf(color) ? colOf(color).light : (color || '#FFFFFF');
    ctx.save();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.14, -s * 0.14, s, 0); ctx.quadraticCurveTo(s * 0.14, s * 0.14, 0, s);
    ctx.quadraticCurveTo(-s * 0.14, s * 0.14, -s, 0); ctx.quadraticCurveTo(-s * 0.14, -s * 0.14, 0, -s);
    ctx.fill();
    ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.restore();
  }
  function drawStar(ctx, size, color) {
    var col = colOf(color) ? color : null;
    ctx.save();
    if (size >= 14) {
      var sb = bucket(size);
      ctx.scale(size / sb, size / sb);
      cached(ctx, 'star|' + (col || 'gold') + '|' + sb, { x0: -sb * 0.6, y0: -sb * 0.6, x1: sb * 0.6, y1: sb * 0.65 }, function (c) { paintStar(c, sb, col); });
    } else paintStar(ctx, size, col);
    ctx.restore();
  }

  KH.CampArt = {
    COLORS: COLORS, SHAPES: SHAPES, HEAD_TOP: HEAD_TOP, GOLD: GOLD, WOOD: WOOD, BISCUIT: BISCUIT, CANE: CANE,
    drawClue: drawClue, clueHeight: clueHeight, clueBox: clueBox,
    drawSpray: drawSpray, drawFlames: drawFlames, drawGlow: drawGlow, drawButterfly: drawButterfly,
    drawSpark: drawSpark, drawStar: drawStar, clearCache: clearCache, _mix: mix
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = KH.CampArt;
})(window.KH = window.KH || {});
