// PK.CampArt — code-drawn pirate-island things for Kai's Pirate Island Hide & Seek (character artist A).
// See docs/DESIGN.md §0.1 (pirate-island override) and §5.6. Classic script; safe to require() in node (document /
// canvases are only touched lazily inside draw calls). Internal names (drawFlames, HEAD_TOP, …) are kept from the fork.
//
// Everything is drawn at the current transform origin:
//   drawClue(ctx, clue, size, opt)   origin = the friend's HEAD TOP centre (see HEAD_TOP); size = friend sprite box px
//                                    (the 128-box animal drawn size × size). opt { t:seconds, bob:0..1 (hint bob + pulse),
//                                    alpha:0..1 }. Kinds:
//                                      hat   pirate tricorn hat in clue.color (fallback clue.value): crown + upturned
//                                            brim with a cream trim line along its upper edge and a little cream
//                                            button-dot in front (no skull); covers y −0.13…+0.155·size, crown top −0.22·size,
//                                            cocoa + cream sticker ring around it (drawn box −0.29…+0.21·size)
//                                      flag  driftwood stick from the head up + cream pennant showing clue.shape
//                                            (fallback clue.value) in clue.color; cloth x −0.19…+0.31·size, y −0.62…−0.22·size
//                                      sign  driftwood plank sign (two planks, nail dots, a cream-washed face) on a
//                                            driftwood stick: optional numeral (clue.text, or clue.number === true → n)
//                                            in dark-cocoa ink + clue.n (fallback value) sandy-gold starfish, dice layout (1..12)
//                                      badge round (or pill, > 2 chars) gold coin badge with an embossed ring on a
//                                            driftwood stick, clue.text (fallback value) in dark-cocoa ink #4A2E1E, contrast > 7:1
//                                      ears / size  nothing (the friend's own head is the clue)
//   clueHeight(clue, size)           px the clue sticks up above the head top: hat 0.29·size, flag 0.66·size,
//                                    sign 0.685·size + 3 (n ≤ 3) / 0.81·size + 3 (n ≥ 4: the sign is 25 % bigger),
//                                    badge 0.62·size + 3, ears/size 0
//   clueBox(clue, size)              → { x0, y0, x1, y1 } drawn bounds relative to the origin (px) or null for ears/size
//   drawSpray(ctx, power, t, size, dim)  the treasure chest's shimmer, origin = burst origin on top of the coin heap
//                                    (chest.svg (100, 62)). size = width scale px (≈ 0.45 × the drawn chest width): a soft
//                                    gold glow (+ faint light rays) and 3–7 gold coins bobbing / spinning / twinkling
//                                    over the heap, rising higher with power (up to ≈ size·(0.35 + 0.55·power));
//                                    dim 0..1 (or true) = rain / party: the glow is a little stronger.
//   drawFlames(...)                  alias of drawSpray (kept for the camp fork's callers)
//   drawCoin(ctx, size, spin)        one gold coin (size = diameter), spin −1..1 = horizontal squash (0 = edge-on)
//   drawStarfish(ctx, size, color)   one sandy-gold starfish (size = tip-to-tip), color key or hex optional
//   drawGlow(ctx, w, h, t, strength) soft golden pulsing glow ellipse w × h, centred (hints)
//   drawButterfly(ctx, size, t, color) flapping butterfly (size = wingspan), color key or hex (default pale yellow)
//   drawSpark(ctx, size, color)      4-point twinkle, size = tip-to-tip
//   drawStar(ctx, size, color)       rounded 5-point star with outline + gloss (size = tip-to-tip width), color key or hex
//   COLORS = { key: { base, dark, light, shade } } (answer palette, exact hex), SHAPES, HEAD_TOP, clearCache()
//   HEAD_TOP = { animal: [x, y] } head-top point in the 128 box of items/animal_<x>.svg (where the clue origin goes):
//              origin_px = sprite top-left + HEAD_TOP[a] / 128 · size
// Bitmaps (hats, flag cloths, signs, badges, starfish) are cached per key / size bucket / device-pixel bucket.
(function (PK) {
  'use strict';

  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var GOLD = { base: '#FFC93C', dark: '#C98A12', light: '#FFE89A', shade: '#F2AE22' };
  // pirate-island palette (DESIGN §0.1 / §0.2): driftwood, cream, sandy-gold starfish, gold coins, dark-cocoa ink
  var WOOD = { base: '#D9A46A', dark: '#A8743F', light: '#EBC594', shade: '#C48F57', grain: '#A8743F', nail: '#6E4A28' };
  var DRIFT = { base: '#A8743F', dark: '#6E4A28', light: '#C99A68', grain: '#8C5E32' };   // the sticks
  var PALE = { base: '#FFF4DC', dark: '#A8743F', ink: '#4A2E1E', shade: '#F4E2BE' };       // cream wash / ink
  var STARFISH = { base: '#E8A232', dark: '#B5781E', light: '#FFE0A0', shade: '#E09A2E', dot: '#FFE7B0' };
  var COIN = { base: '#F2C14E', dark: '#B5862A', light: '#FFE69A', shade: '#E0A83A', ring: '#D19A30', ink: '#4A2E1E' };
  var CLOTH = { base: '#FFF4DC', dark: '#B39A78', shade: '#F1E2C4' };
  var STICKER = 'rgba(74,46,30,0.55)';   // thin cocoa ring that separates clues from sand / palms / rain
  var HEAD_TOP = { cat: [70, 19], dog: [70, 20], pig: [70, 23], mouse: [70, 23], frog: [70, 19],
    monkey: [70, 18], parrot: [70, 14], goat: [70, 16] };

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

  // sandy-gold starfish: 5 plump rounded arms, darker outline, a few light dots, gloss. s = tip-to-tip width
  function paintStarfish(c, s, colKey) {
    var col = colOf(colKey) || STARFISH, ro = s * 0.5, ri = ro * 0.4, lw = Math.max(0.9, s * 0.05);
    starPath(c, 0, s * 0.04, ro, ri, 0.13);
    c.lineJoin = 'round'; c.strokeStyle = col.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = col.base; c.fill();
    c.save(); starPath(c, 0, s * 0.04, ro, ri, 0.13); c.clip();
    c.fillStyle = col.shade || col.dark; c.globalAlpha = 0.55;
    c.beginPath(); c.arc(ro * 0.55, ro * 0.7, ro * 0.85, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    if (s >= 12) {   // little bumps along each arm
      c.fillStyle = STARFISH.dot;
      for (var k = 0; k < 5; k++) {
        var a = (-90 + k * 72) * Math.PI / 180;
        [0.3, 0.58].forEach(function (d) { ell(c, Math.cos(a) * ro * d, s * 0.04 + Math.sin(a) * ro * d, s * 0.026, s * 0.026); c.fill(); });
      }
    }
    c.restore();
    if (s >= 10) { c.fillStyle = rgba(col.light || '#FFFFFF', 0.9); ell(c, -ro * 0.22, -ro * 0.18, ro * 0.14, ro * 0.08, -0.6); c.fill(); }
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
  // ---------------------------------------------------------------- hat: pirate tricorn
  // crown dome behind (top −0.22u), front brim band with two upturned side peaks and a front point (bottom +0.155u)
  function crownPath(c, u) {
    c.beginPath();
    c.moveTo(-0.17 * u, 0.0);
    c.bezierCurveTo(-0.17 * u, -0.15 * u, -0.1 * u, -0.22 * u, 0, -0.22 * u);
    c.bezierCurveTo(0.1 * u, -0.22 * u, 0.17 * u, -0.15 * u, 0.17 * u, 0.0);
    c.closePath();
  }
  function brimTop(c, u, move) {   // upper edge, left peak → front notch → right peak
    if (move) c.moveTo(-0.285 * u, -0.17 * u);
    c.bezierCurveTo(-0.21 * u, -0.06 * u, -0.1 * u, 0.02 * u, -0.04 * u, 0.05 * u);
    c.bezierCurveTo(-0.018 * u, 0.068 * u, -0.004 * u, 0.082 * u, 0.004 * u, 0.1 * u);
    c.bezierCurveTo(0.012 * u, 0.082 * u, 0.026 * u, 0.068 * u, 0.048 * u, 0.05 * u);
    c.bezierCurveTo(0.11 * u, 0.02 * u, 0.22 * u, -0.06 * u, 0.29 * u, -0.175 * u);
  }
  function brimPath(c, u) {
    c.beginPath();
    brimTop(c, u, true);
    c.bezierCurveTo(0.31 * u, -0.09 * u, 0.29 * u, -0.01 * u, 0.235 * u, 0.045 * u);
    c.bezierCurveTo(0.16 * u, 0.115 * u, 0.075 * u, 0.15 * u, 0.004 * u, 0.155 * u);
    c.bezierCurveTo(-0.065 * u, 0.15 * u, -0.155 * u, 0.115 * u, -0.23 * u, 0.045 * u);
    c.bezierCurveTo(-0.285 * u, -0.01 * u, -0.305 * u, -0.09 * u, -0.285 * u, -0.17 * u);
    c.closePath();
  }
  function paintHat(c, key, u) {
    var col = colOf(key) || COLORS.red, lw = Math.max(1.5, u * 0.02);
    if (key === 'yellow') col = { base: col.base, dark: '#A87E0A', light: col.light, shade: col.shade };   // yellow needs a deeper edge on sand
    c.lineJoin = 'round'; c.lineCap = 'round';
    // soft contact shadow on the head under the brim
    c.fillStyle = 'rgba(60,40,40,0.18)'; ell(c, 0, 0.15 * u, 0.2 * u, 0.03 * u); c.fill();
    // sticker edge, outside → in: cocoa ring → cream halo → the colour's own dark outline, so every colour
    // (also yellow on sand, green against palms, orange in the rain) separates from the island backgrounds
    c.strokeStyle = STICKER; c.lineWidth = lw * 6.6;
    crownPath(c, u); c.stroke(); brimPath(c, u); c.stroke();
    c.strokeStyle = 'rgba(255,248,232,0.95)'; c.lineWidth = lw * 5.2;
    crownPath(c, u); c.stroke(); c.fillStyle = 'rgba(255,248,232,0.95)'; c.fill();
    brimPath(c, u); c.stroke(); c.fill();
    // crown (a step darker than the brim, it sits behind)
    crownPath(c, u); c.strokeStyle = col.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = col.base; c.fill();
    c.save(); crownPath(c, u); c.clip();
    c.fillStyle = col.shade; c.beginPath(); c.moveTo(0.04 * u, -0.25 * u); c.quadraticCurveTo(0.1 * u, -0.08 * u, 0.06 * u, 0.06 * u);
    c.lineTo(0.3 * u, 0.06 * u); c.lineTo(0.3 * u, -0.25 * u); c.closePath(); c.fill();
    c.strokeStyle = rgba(col.light, 0.85); c.lineWidth = Math.max(1.2, u * 0.018);
    c.beginPath(); c.moveTo(-0.1 * u, -0.02 * u); c.bezierCurveTo(-0.11 * u, -0.1 * u, -0.07 * u, -0.17 * u, -0.02 * u, -0.185 * u); c.stroke();
    c.restore();
    crownPath(c, u); c.strokeStyle = col.dark; c.lineWidth = lw; c.stroke();
    // brim
    brimPath(c, u); c.strokeStyle = col.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = col.base; c.fill();
    c.save(); brimPath(c, u); c.clip();
    c.fillStyle = col.shade; c.globalAlpha = 0.85;
    c.beginPath(); c.moveTo(0.02 * u, 0.2 * u); c.quadraticCurveTo(0.14 * u, 0.06 * u, 0.32 * u, -0.08 * u); c.lineTo(0.4 * u, 0.3 * u); c.closePath(); c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = rgba(col.light, 0.8); c.lineWidth = Math.max(1, u * 0.014);
    c.beginPath(); c.moveTo(-0.26 * u, -0.1 * u); c.quadraticCurveTo(-0.2 * u, 0.02 * u, -0.08 * u, 0.09 * u); c.stroke();
    c.restore();
    // cream trim along the upper brim edge
    c.save(); brimPath(c, u); c.clip();
    c.beginPath(); c.translate(0, 0.016 * u); brimTop(c, u, true);
    c.strokeStyle = '#FFF4DC'; c.lineWidth = Math.max(1.6, u * 0.026); c.stroke();
    c.restore();
    brimPath(c, u); c.strokeStyle = col.dark; c.lineWidth = lw; c.stroke();
    // little cream button-dot in front
    ell(c, 0.004 * u, 0.125 * u, 0.019 * u, 0.019 * u); c.fillStyle = '#FFF4DC'; c.fill();
    c.strokeStyle = col.dark; c.lineWidth = Math.max(1, u * 0.009); c.stroke();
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
    clothPath(c, u); c.strokeStyle = STICKER; c.lineWidth = lw * 4.4; c.stroke();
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
  function drawStick(ctx, x, y0, y1, u) {   // a driftwood stick: knobbly, weathered, with grain lines
    var w = Math.max(2.6, 0.036 * u), top = Math.min(y0, y1), bot = Math.max(y0, y1), L = bot - top;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function trace() {   // a gently wobbling stick
      ctx.beginPath(); ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + w * 0.35, y0 + (y1 - y0) * 0.33, x - w * 0.35, y0 + (y1 - y0) * 0.66, x, y1);
    }
    trace(); ctx.strokeStyle = DRIFT.dark; ctx.lineWidth = w + Math.max(2, u * 0.016); ctx.stroke();
    trace(); ctx.strokeStyle = DRIFT.base; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = rgba(DRIFT.light, 0.9); ctx.lineWidth = Math.max(0.8, w * 0.22);
    ctx.beginPath(); ctx.moveTo(x - w * 0.22, top + L * 0.08); ctx.lineTo(x - w * 0.18, top + L * 0.5); ctx.stroke();
    ctx.strokeStyle = rgba(DRIFT.grain, 0.8); ctx.lineWidth = Math.max(0.7, w * 0.16);
    ctx.beginPath(); ctx.moveTo(x + w * 0.2, top + L * 0.3); ctx.lineTo(x + w * 0.16, top + L * 0.75); ctx.stroke();
    // a little knot
    ell(ctx, x + w * 0.05, top + L * 0.56, w * 0.3, w * 0.22); ctx.fillStyle = DRIFT.dark; ctx.fill();
    ctx.restore();
  }
  function knob(ctx, x, y, u) {   // the rounded, sea-worn top of the driftwood stick
    var r = Math.max(2.4, 0.028 * u);
    ell(ctx, x, y, r, r * 0.9); ctx.fillStyle = DRIFT.base; ctx.fill(); ctx.strokeStyle = DRIFT.dark; ctx.lineWidth = Math.max(1, u * 0.012); ctx.stroke();
    ell(ctx, x - r * 0.3, y - r * 0.3, r * 0.34, r * 0.22); ctx.fillStyle = DRIFT.light; ctx.fill();
  }

  // ---------------------------------------------------------------- driftwood plank sign
  function rr2(c, x0, y0, w, h, r) { roundPoly(c, [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], Math.min(r, w / 2, h / 2)); }
  function plankBoard(c, u, w, h, cy) {   // two planks (slightly offset ends), nail dots, a cream-washed face
    var lw = Math.max(1.5, u * 0.02), W = w * u, H = h * u, x0 = -W / 2, y0 = (cy - h / 2) * u, ph = H / 2, off = 0.012 * u;
    var planks = [[x0 + off, y0, W - off, ph - u * 0.004], [x0, y0 + ph + u * 0.004, W - off, ph - u * 0.004]];
    c.lineJoin = 'round';
    c.fillStyle = 'rgba(70,40,20,0.2)'; c.beginPath(); rr2(c, x0, y0 + u * 0.022, W, H, u * 0.04); c.fill();
    c.beginPath(); rr2(c, x0, y0, W, H, u * 0.04); c.strokeStyle = STICKER; c.lineWidth = lw * 3.4; c.stroke();
    planks.forEach(function (pk, i) {
      c.beginPath(); rr2(c, pk[0], pk[1], pk[2], pk[3], u * 0.04);
      c.strokeStyle = WOOD.dark; c.lineWidth = lw * 2; c.stroke();
      c.fillStyle = WOOD.base; c.fill();
      c.save(); c.beginPath(); rr2(c, pk[0], pk[1], pk[2], pk[3], u * 0.04); c.clip();
      c.fillStyle = WOOD.shade; c.fillRect(pk[0], pk[1] + pk[3] * 0.62, pk[2], pk[3]);
      c.strokeStyle = rgba(WOOD.grain, 0.45); c.lineWidth = Math.max(0.8, u * 0.007);
      for (var g = 0; g < 2; g++) {
        var gy = pk[1] + pk[3] * (0.3 + g * 0.38);
        c.beginPath(); c.moveTo(pk[0], gy); c.bezierCurveTo(pk[0] + pk[2] * 0.3, gy - u * 0.012 * (i ? 1 : -1), pk[0] + pk[2] * 0.6, gy + u * 0.014, pk[0] + pk[2], gy); c.stroke();
      }
      c.fillStyle = rgba(WOOD.light, 0.9); ell(c, pk[0] + pk[2] * 0.22, pk[1] + pk[3] * 0.2, pk[2] * 0.14, pk[3] * 0.07, -0.05); c.fill();
      c.restore();
      c.beginPath(); rr2(c, pk[0], pk[1], pk[2], pk[3], u * 0.04); c.strokeStyle = WOOD.dark; c.lineWidth = lw; c.stroke();
      // nail dots at both ends
      [pk[0] + u * 0.03, pk[0] + pk[2] - u * 0.03].forEach(function (nx) {
        ell(c, nx, pk[1] + pk[3] / 2, u * 0.011, u * 0.011); c.fillStyle = WOOD.nail; c.fill();
        ell(c, nx - u * 0.003, pk[1] + pk[3] / 2 - u * 0.004, u * 0.004, u * 0.004); c.fillStyle = 'rgba(255,240,220,.7)'; c.fill();
      });
    });
    // cream wash where the starfish / numeral sit (old painted sign)
    var ins = 0.058 * u;
    c.beginPath(); rr2(c, x0 + ins, y0 + ins * 0.8, W - ins * 2, H - ins * 1.6, u * 0.05);
    c.fillStyle = rgba('#F3DDB0', 0.96); c.fill();
    c.strokeStyle = rgba(WOOD.dark, 0.35); c.lineWidth = Math.max(0.8, u * 0.008); c.stroke();
    c.strokeStyle = rgba(WOOD.base, 0.5); c.lineWidth = Math.max(0.8, u * 0.008);
    c.beginPath(); c.moveTo(x0 + ins, y0 + ph); c.lineTo(x0 + W - ins, y0 + ph); c.stroke();   // seam shows through the paint
  }

  // ---------------------------------------------------------------- sign (planks: numeral + starfish)
  var SIGN_BASE = -0.15, SIGN_GROW = 1.25, SIGN_RING = 0.035;
  function signGeom(clue) {
    var n = Math.max(1, Math.min(12, Math.round(clue.n != null ? clue.n : clue.value) || 1));
    var num = clue.text != null && clue.text !== '' ? String(clue.text) : (clue.number === true ? String(n) : null);
    var k = n >= 4 ? SIGN_GROW : 1;   // 4+ starfish: the whole sign is 25 % bigger so each starfish stays countable
    var hy = 0.19 * k, hx = (n <= 5 ? 0.19 : n <= 9 ? 0.24 : 0.29) * k;   // starfish field half extents (u)
    var h = 0.5 * k, w = Math.max(h, hx * 2 + (0.07 + (num ? 0.27 : 0)) * k);
    return { n: n, num: num, w: w, h: h, cy: SIGN_BASE - h / 2, hx: hx, hy: hy, k: k };
  }
  function paintSign(c, clue, u) {
    var g = signGeom(clue), w = g.w, cy = g.cy, sf = 0.86;
    plankBoard(c, u, w, g.h, cy);
    if (g.num) {
      var K = g.k, px = (-w / 2 + 0.17 * K) * u, pr = 0.12 * K * u;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      fitFont(c, g.num, pr * 1.7, Math.round(pr * 1.75), '900');
      c.fillStyle = PALE.ink; c.fillText(g.num, px, cy * u + pr * 0.08);
      // little painted divider between numeral and starfish
      c.strokeStyle = rgba(WOOD.dark, 0.4); c.lineWidth = Math.max(1, u * 0.008); c.setLineDash([u * 0.012, u * 0.018]);
      c.beginPath(); c.moveTo(px + 0.13 * K * u, (cy - 0.15 * K) * u); c.lineTo(px + 0.13 * K * u, (cy + 0.15 * K) * u); c.stroke(); c.setLineDash([]);
    }
    var L = diceLayout(g.n), cx = (g.num ? (w / 2 - 0.035 * g.k - g.hx) + 0.005 : 0) * u;
    if (g.num) sf = 0.82;
    L.pts.forEach(function (p, i) {
      c.save(); c.translate(cx + p[0] * g.hx * 0.92 * sf * u, cy * u + p[1] * g.hy * 0.92 * sf * u);
      c.rotate(((i * 37) % 23 - 11) * 0.02);   // tiny playful tilt, never enough to look like a different count
      paintStarfish(c, L.r * g.hy * 2.4 * sf * u, null); c.restore();
    });
  }

  // ---------------------------------------------------------------- badge (round gold coin with a letter/number)
  function badgeGeom(clue) {
    var text = String(clue.text != null ? clue.text : (clue.value != null ? clue.value : '?'));
    var w = text.length <= 2 ? 0.4 : Math.min(0.72, 0.13 * text.length + 0.16);
    return { text: text, w: w, h: 0.4, cy: -0.42 };
  }
  function coinPath(c, x0, y0, w, h, grow) { var g = grow || 0; c.beginPath(); rr2(c, x0 - g, y0 - g, w + g * 2, h + g * 2, Math.min(w, h) / 2 + g); }
  function paintBadge(c, clue, u) {
    var g = badgeGeom(clue), H = g.h * u, W = g.w * u, cy = g.cy * u, x0 = -W / 2, y0 = cy - H / 2, lw = Math.max(1.5, u * 0.02);
    var rim = 0.05 * u;
    c.lineJoin = 'round';
    c.fillStyle = 'rgba(70,40,20,0.22)'; coinPath(c, x0, y0 + u * 0.022, W, H); c.fill();
    coinPath(c, x0, y0, W, H); c.strokeStyle = COIN.dark; c.lineWidth = lw * 2; c.stroke();
    c.fillStyle = COIN.base; c.fill();
    c.save(); coinPath(c, x0, y0, W, H); c.clip();
    c.fillStyle = COIN.shade; ell(c, W * 0.3, cy + H * 0.42, W * 0.62, H * 0.42); c.fill();
    c.restore();
    // embossed inner ring (dark groove + light ridge) and milled edge ticks
    coinPath(c, x0 + rim, y0 + rim, W - rim * 2, H - rim * 2);
    c.strokeStyle = COIN.ring; c.lineWidth = Math.max(1.2, u * 0.016); c.stroke();
    coinPath(c, x0 + rim + u * 0.01, y0 + rim + u * 0.01, W - rim * 2 - u * 0.02, H - rim * 2 - u * 0.02);
    c.strokeStyle = rgba(COIN.light, 0.9); c.lineWidth = Math.max(0.8, u * 0.008); c.stroke();
    c.save(); coinPath(c, x0, y0, W, H); c.clip();
    c.strokeStyle = rgba(COIN.dark, 0.45); c.lineWidth = Math.max(0.7, u * 0.006);
    var per = 2 * (W - H) + Math.PI * H, nT = Math.max(16, Math.round(per / (u * 0.035)));
    for (var i = 0; i < nT && W - H < 0.001 * u; i++) {   // ticks only on a round coin
      var a = i / nT * Math.PI * 2;
      c.beginPath(); c.moveTo(Math.cos(a) * (H / 2 - rim * 0.15), cy + Math.sin(a) * (H / 2 - rim * 0.15));
      c.lineTo(Math.cos(a) * (H / 2 - rim * 0.62), cy + Math.sin(a) * (H / 2 - rim * 0.62)); c.stroke();
    }
    c.fillStyle = rgba('#FFFFFF', 0.55); ell(c, -W * 0.22, cy - H * 0.3, W * 0.16, H * 0.06, -0.4); c.fill();
    c.restore();
    coinPath(c, x0, y0, W, H); c.strokeStyle = COIN.dark; c.lineWidth = lw; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    fitFont(c, g.text, W - rim * 4, Math.round(H * 0.56), '900');
    c.fillStyle = rgba(COIN.light, 0.9); c.fillText(g.text, u * 0.006, cy + H * 0.045 + u * 0.008);   // emboss light edge
    c.fillStyle = COIN.ink; c.fillText(g.text, 0, cy + H * 0.045);
  }

  // ---------------------------------------------------------------- public clue API
  function clueKind(clue) { return clue && clue.kind; }
  function clueBox(clue, size) {
    var k = clueKind(clue), u = size;
    if (k === 'hat') return { x0: -0.375 * u, y0: -0.29 * u, x1: 0.375 * u, y1: 0.21 * u };
    if (k === 'flag') return { x0: (FLAG.sx - 0.04) * u, y0: (FLAG.top - 0.02) * u, x1: (FLAG.sx + FLAG.cw + 0.05) * u, y1: FLAG.base * u };
    if (k === 'sign') { var g = signGeom(clue), rg = SIGN_RING * u; return { x0: -g.w / 2 * u - rg - 3, y0: (g.cy - g.h / 2) * u - rg - 3, x1: g.w / 2 * u + rg + 3, y1: 0.06 * u }; }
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
      blit(ctx, 'hat|' + ck, u, [-0.4, -0.32, 0.4, 0.25], function (c, sb) { paintHat(c, ck, sb); });
    } else if (k === 'flag') {
      var shape = SHAPES.indexOf(clue.shape) >= 0 ? clue.shape : (SHAPES.indexOf(clue.value) >= 0 ? clue.value : 'circle');
      var fk = colKey(clue.color || 'red');
      var sway = Math.sin(t * 2.2) * 0.035;
      ctx.translate(FLAG.sx * u, FLAG.base * u); ctx.rotate(sway); ctx.translate(-FLAG.sx * u, -FLAG.base * u);
      drawStick(ctx, FLAG.sx * u, FLAG.base * u, (FLAG.top + 0.02) * u, u);
      // cloth flutter: tiny vertical skew about the stick
      ctx.save();
      ctx.translate(FLAG.sx * u, 0); ctx.transform(1, Math.sin(t * 3.1 + 0.6) * 0.035, 0, 1, 0, 0); ctx.translate(-FLAG.sx * u, 0);
      blit(ctx, 'flag|' + shape + '|' + fk, u, [FLAG.sx - 0.05, FLAG.ct - 0.06, FLAG.sx + FLAG.cw + 0.06, FLAG.ct + FLAG.ch + 0.06],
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

  // ======================================================================= TREASURE SHIMMER (chest)
  // one gold coin, size = diameter, spin = horizontal scale −1..1 (|spin| small = edge-on: a thin gold bar)
  function drawCoin(ctx, size, spin) {
    var r = size / 2, sx = spin == null ? 1 : Math.max(-1, Math.min(1, +spin)), ax = Math.max(0.12, Math.abs(sx)), lw = Math.max(0.8, size * 0.07);
    ctx.save();
    ctx.lineJoin = 'round';
    // edge (thickness) shows on the side when turned
    if (ax < 0.97) { ell(ctx, (sx >= 0 ? 1 : -1) * r * 0.08 * (1 - ax), 0, r * ax, r); ctx.fillStyle = COIN.dark; ctx.fill(); }
    ell(ctx, 0, 0, r * ax, r); ctx.fillStyle = COIN.base; ctx.fill();
    ctx.strokeStyle = COIN.dark; ctx.lineWidth = lw; ctx.stroke();
    if (ax > 0.3) {
      ell(ctx, 0, 0, r * ax * 0.66, r * 0.66); ctx.strokeStyle = COIN.ring; ctx.lineWidth = Math.max(0.6, size * 0.06); ctx.stroke();
      ctx.fillStyle = rgba('#FFFFFF', 0.75); ell(ctx, -r * ax * 0.32, -r * 0.36, r * ax * 0.18, r * 0.1, -0.5); ctx.fill();
    }
    ctx.restore();
  }
  function drawStarfish(ctx, size, color) {
    var ck = colOf(color) ? color : null;
    ctx.save();
    if (size >= 14) {
      var sb = bucket(size);
      ctx.scale(size / sb, size / sb);
      cached(ctx, 'starfish|' + (ck || 'sand') + '|' + sb, { x0: -sb * 0.6, y0: -sb * 0.6, x1: sb * 0.6, y1: sb * 0.65 }, function (c) { paintStarfish(c, sb, ck); });
    } else paintStarfish(ctx, size, ck);
    ctx.restore();
  }
  var COIN_LVL = [0.55, 1.0, 0.3, 0.8, 0.45, 0.95, 0.65];
  function drawSpray(ctx, power, t, size, dim) {
    power = Math.max(0, Math.min(1, +power || 0));
    t = +t || 0; size = size || 80;
    dim = dim === true ? 1 : Math.max(0, Math.min(1, +dim || 0));
    var W = size, rise = W * (0.35 + 0.55 * power);
    ctx.save();
    // soft gold shimmer glow over the heap
    var ga = 0.16 + 0.3 * power + 0.14 * dim, gR = W * (0.75 + 0.35 * power), gy = -rise * 0.35;
    var gr = ctx.createRadialGradient(0, gy, 0, 0, gy, gR);
    gr.addColorStop(0, 'rgba(255,226,130,' + ga.toFixed(3) + ')');
    gr.addColorStop(0.55, 'rgba(255,210,100,' + (ga * 0.45).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, gy, gR, 0, Math.PI * 2); ctx.fill();
    // faint light rays fanning up from the coins, slowly breathing
    var nR = 5;
    ctx.globalCompositeOperation = 'lighter';
    for (var k = 0; k < nR; k++) {
      var a = -Math.PI / 2 + (k - (nR - 1) / 2) * 0.32 + Math.sin(t * 0.7 + k) * 0.04;
      var len = W * (0.7 + 0.5 * power) * (0.8 + 0.2 * Math.sin(t * 1.9 + k * 1.3));
      var al = (0.06 + 0.1 * power) * (0.6 + 0.4 * Math.sin(t * 2.3 + k * 2.1));
      var rg = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      rg.addColorStop(0, 'rgba(255,236,160,' + al.toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,236,160,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(-W * 0.04, 0);
      ctx.lineTo(Math.cos(a - 0.07) * len, Math.sin(a - 0.07) * len); ctx.lineTo(Math.cos(a + 0.07) * len, Math.sin(a + 0.07) * len);
      ctx.lineTo(W * 0.04, 0); ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // coins bobbing and spinning over the heap (higher and more with power)
    var nC = 3 + Math.round(power * 4);
    for (var i = 0; i < nC; i++) {
      var fx = ((((i * 3) % nC) + 0.5) / nC) * 2 - 1;                      // −1..1, evenly spread, shuffled order
      var x = fx * W * (0.38 + 0.12 * power) + Math.sin(t * 1.3 + i) * W * 0.02;
      var lvl = COIN_LVL[i % COIN_LVL.length] * (1 - 0.35 * Math.abs(fx));   // how high this coin floats (middle highest)
      var y = -rise * lvl - Math.sin(t * (2.2 + (i % 3) * 0.35) + i * 1.7) * W * 0.05 - W * 0.06;
      var spin = Math.cos(t * (3 + (i % 4) * 0.6) + i * 2.1);
      ctx.save(); ctx.translate(x, y); ctx.rotate(fx * 0.12);
      drawCoin(ctx, W * (0.26 + 0.04 * (i % 2)), spin);
      ctx.restore();
    }
    // twinkles
    var nT = 3 + Math.round(power * 3);
    for (var j = 0; j < nT; j++) {
      var ph = (t * (0.9 + (j % 3) * 0.25) + j * 0.37) % 1, tw = Math.sin(ph * Math.PI);
      var tx = (((j * 0.73) % 1) * 2 - 1) * W * 0.55, ty = -rise * (0.15 + ((j * 0.53) % 1) * 0.95);
      ctx.save(); ctx.translate(tx, ty); ctx.globalAlpha = tw;
      drawSpark(ctx, W * (0.1 + 0.08 * tw), j % 2 ? '#FFF6D0' : '#FFFFFF');
      ctx.restore();
    }
    ctx.restore();
  }
  function drawFlames(ctx, power, t, size, dim) { return drawSpray(ctx, power, t, size, dim); }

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

  PK.CampArt = {
    COLORS: COLORS, SHAPES: SHAPES, HEAD_TOP: HEAD_TOP, GOLD: GOLD, WOOD: WOOD, DRIFT: DRIFT, STARFISH: STARFISH, COIN: COIN,
    drawClue: drawClue, clueHeight: clueHeight, clueBox: clueBox,
    drawSpray: drawSpray, drawFlames: drawFlames, drawGlow: drawGlow, drawButterfly: drawButterfly,
    drawSpark: drawSpark, drawStar: drawStar, drawCoin: drawCoin, drawStarfish: drawStarfish, clearCache: clearCache, _mix: mix
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PK.CampArt;
})(window.PK = window.PK || {});
