/* Sasa's Oasis Dig — FO.DigArt (character artist B), DESIGN §3 / §4.2. Everything here is drawn by code on a 2D canvas.
 *
 *   drawThing(ctx, thing, size, opt)   origin = BOTTOM CENTRE, size = the thing's height (px). thing = { kind, color?, shape?,
 *       animal?, text?, n? }; kind bucket | tile | shell | toy | tablet (any other kind draws a harmless little sand ball;
 *       the base's names hat → bucket, gem → tile, fish → shell are accepted as aliases).
 *       opt = { wob px, glow 0..1, dim 0..1, night 0..1, time s, shadow bool (contact shadow) }
 *   thingBox(thing, size) → { w, h, top, bottom }     visible box (origin = bottom centre; top < 0). Every kind is exactly
 *       `size` tall except tile rect / square (see SHAPE_BOX).
 *   drawMound(ctx, mound, opt)          the FRONT of a sand dune, origin = dune bottom centre (draw it AFTER the thing);
 *                                       opt.oasis 0..1 grows the oasis pool in the open hole (0.3 water, 0.6 palm, 1 flowers)
 *   drawHoleBack(ctx, mound, opt)       the back of the hole + back sand ring (draw it BEFORE the thing; no-op at dig ≤ 0.3)
 *       mound = { w, h0, dig 0..1, id? }  opt = { glow 0..1, wob px, pop 0..1+, night 0..1, sparkle 0..1, oasis 0..1, time s }
 *   moundGeom(mound) → { pileTop, hole:{ cx, cy, rx, ry } | null, lipY }   (relative to the dune origin; same as the base)
 *   moundSurface(mound, x) → y of the front sand surface at x (relative; ≤ 0 is above the ground)
 *   clipBuried(ctx, mound, opt)        optional clip for a buried thing (alternative to the rect clip)
 *   drawShovel(ctx, angle, size, opt)   THE SAND WHIRLWIND, origin = its BOTTOM TIP (on the dune top), size = height, top
 *                                       ≈ 0.75 size wide; angle = lean (rad); opt { t s (bands/streaks spin), spin rad (extra
 *                                       phase), sand 0..1 (denser, more grains), alpha 0..1, night 0..1 }
 *   drawSandBit(ctx, r, rot, opt)       one flung SAND clump, origin = centre; opt { night, alpha, seed }
 *   drawFountain(ctx, h, t, opt)        a water-spring jet, origin = the hole centre on the ground, h = jet height px
 *                                       (0 = a bubbling ring); opt { alpha, night, w (base width; default 0.5 h clamped 26..70) }
 *   drawShelf(ctx, shelf, opt)          the FLYING CARPET in box layout.shelf; opt { t s, n finds, ripple 0..1, night 0..1,
 *                                       alpha 0..1, glow 0..1 (flash on a new find), slots bool (default true) }
 *   carpetY(shelf, x, opt) → px         the carpet's wave offset at x (add it to a slot's y); opt { t, ripple }
 *   carpetGeom(shelf) → { x0, x1, y, th, fringe }   rest top surface y, thickness, woven body ends
 *   drawIcon(ctx, thing, size)          centred in a size × size box: bucket {color} | blob {color} | tile {shape,color} |
 *                                       toy {animal} | shell | tablet | number {n} | letter {text} | dots {n} (n shells) |
 *                                       size {size:'big'|'small', of:'shell'|'bucket'|'toy'|'tile', color?, animal?}
 *   drawGhostHand(ctx, size, t, opt)    friendly pointing hand, origin = fingertip (finger points UP), t = 0..1 tap phase;
 *                                       opt.rub → a circular swirl arrow around the fingertip ("circle to spin faster")
 *   Helpers: pal(color), PALETTE, SAND (+ SNOW alias), SAND_N, WATER, PLANT, SHELL, FONT, SHAPE_BOX, TOY_W, clearCache().
 * Node-safe at load (no DOM). Path2D objects are cached per key; without Path2D (node tests) paths are rebuilt on the ctx.
 * Internal drawing of things is in a 100-unit box (y −100 … 0) scaled by size / 100.
 */
(function (FO) {
  'use strict';

  var FALLBACK_PALETTE = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  // sand (DESIGN §3): dune, shade, outline, highlight, ripple lines, hole top → deep, pebbles; night = lilac-grey moonlit sand
  var SAND = { base: '#F0DCAE', shade: '#D9BD86', line: '#A88752', hi: '#FBEED0', ripple: '#E2C892', hole: '#C29A64', holeDeep: '#8E6B42', dot: '#B39874', bit: '#E9CF96', bitDk: '#C9A66A' };
  var SAND_N = { base: '#B7A9C4', shade: '#9A8CAE', line: '#6E6386', hi: '#E4DCEF', ripple: '#A597B9', hole: '#857799', holeDeep: '#524768', dot: '#857A99', bit: '#ADA0BE', bitDk: '#8A7DA2' };
  var WATER = { light: '#8FD6DF', mid: '#55B3C4', deep: '#2F8095', foam: '#F4FCFD' };
  var PLANT = { lt: '#8DB26B', dk: '#5E8C4A', line: '#46693A', trunk: '#A8794D', trunkDk: '#7A5434' };
  var SHELL = { base: '#F6DCC4', ridge: '#D9AE8C', line: '#9A6E4E', shade: '#E8C3A5', hi: '#FFF4EA' };
  var WIND = { a: '#F6E6C0', b: '#E2C48C', edge: '#B8945C', grain: '#C9A46A' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  var EYE = '#2E2A33', CHEEK = '#F3BFB2', NIGHT = '#34416C';
  var TAU = Math.PI * 2, LW = 3.6;   // outline width in the 100-unit box (≈ 4 px at item 112)

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth01(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function backOut(v) { v = clamp01(v); var c = 1.9; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); }
  function nowSec() { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; }
  function hash(s) { var h = 7; s = String(s == null ? '' : s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h % 1000) / 1000; }
  function tOf(opt) { return opt.t != null ? +opt.t || 0 : opt.time != null ? +opt.time || 0 : nowSec(); }

  // night tint: every colour drawn goes through T(); `night` is set per draw call (0 = untouched).
  // THINGS (answers) take only a light 12 % blue mix and keep their highlights; scene props take 42 %; the sand has its own
  // moonlit table (SAND_N). `dimV` (a wrong thing left in its hole) desaturates toward a warm grey of the same lightness.
  var night = 0, dimV = 0, tMode = 'scene', tintCache = {}, DIM = '#CFC6B8';
  function hiN() { return tMode === 'thing' ? 0 : night; }
  function dimCol(hex, d) {
    var c = rgb(hex), L = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    var gq = function (v) { v = Math.round(Math.max(0, Math.min(255, v))); return (v < 16 ? '0' : '') + v.toString(16); };
    var grey = ('#' + gq(L + 4) + gq(L) + gq(L - 6)).toUpperCase();
    return mix(mix(hex, grey, 0.86 * d), DIM, 0.22 * d);
  }
  function T(hex) {
    if (!(night > 0.01) && !(dimV > 0.01)) return hex;
    var n = Math.round(night * 20), d = Math.round(dimV * 20), k = hex + tMode + n + '/' + d, v = tintCache[k];
    if (!v) {
      v = n ? mix(hex, NIGHT, (tMode === 'thing' ? 0.12 : 0.42) * n / 20) : hex;
      if (d) v = dimCol(v, d / 20);
      tintCache[k] = v;
    }
    return v;
  }
  function TA(hex, a) { var c = rgb(T(hex)); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function RGBA(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function lineOf(c) { return lum(c.base) > 0.5 ? mix(c.dark, '#4A3200', 0.5) : c.dark; }   // yellow: a darker outline so it reads on sand
  function S(name) { return night > 0.01 ? mix(SAND[name], SAND_N[name], Math.round(night * 20) / 20) : SAND[name]; }
  function SA(name, a) { var c = rgb(S(name)); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function pal(c) {
    if (!c) return null;
    var P = FO.PALETTE || FALLBACK_PALETTE, p = (P && P[c]) || FALLBACK_PALETTE[c];
    if (p && typeof p === 'object' && p.base) return { base: p.base, dark: p.dark || mix(p.base, '#000000', 0.35), light: p.light || mix(p.base, '#FFFFFF', 0.45) };
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c)) return { base: c, dark: mix(c, '#2A1A0A', 0.45), light: mix(c, '#FFFFFF', 0.5) };
    return null;
  }
  function shadeOf(c) { return mix(c.base, c.dark, 0.42); }

  // ---------------------------------------------------------------- paths (Path2D cache with a ctx fallback)
  var cache = {}, cacheN = 0, MAX_CACHE = 500;
  function P2(key, build) {
    if (typeof Path2D === 'undefined') return null;
    var p = cache[key];
    if (!p) {
      if (cacheN > MAX_CACHE) { cache = {}; cacheN = 0; }
      p = cache[key] = new Path2D(); build(p); cacheN++;
    }
    return p;
  }
  function clearCache() { cache = {}; cacheN = 0; tintCache = {}; }
  function fillK(ctx, key, build, style) { if (style) ctx.fillStyle = style; var p = P2(key, build); if (p) ctx.fill(p); else { ctx.beginPath(); build(ctx); ctx.fill(); } }
  function strokeK(ctx, key, build, style, lw) {
    if (style) ctx.strokeStyle = style; if (lw) ctx.lineWidth = lw;
    var p = P2(key, build); if (p) ctx.stroke(p); else { ctx.beginPath(); build(ctx); ctx.stroke(); }
  }
  function clipK(ctx, key, build) { var p = P2(key, build); if (p) ctx.clip(p); else { ctx.beginPath(); build(ctx); ctx.clip(); } }
  function rr(p, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.arcTo(x + w, y, x + w, y + r, r);
    p.lineTo(x + w, y + h - r); p.arcTo(x + w, y + h, x + w - r, y + h, r);
    p.lineTo(x + r, y + h); p.arcTo(x, y + h, x, y + h - r, r);
    p.lineTo(x, y + r); p.arcTo(x, y, x + r, y, r); p.closePath();
  }
  function roundPoly(p, pts, r) {   // closed polygon with rounded corners (r number or per-vertex array)
    var n = pts.length, a = pts[n - 1], b = pts[0];
    p.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (var i = 0; i < n; i++) {
      var q = pts[i], nx = pts[(i + 1) % n];
      p.arcTo(q[0], q[1], (q[0] + nx[0]) / 2, (q[1] + nx[1]) / 2, Array.isArray(r) ? r[i] : r);
    }
    p.closePath();
  }
  function circ(p, x, y, r) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); }
  function ell(p, x, y, rx, ry, rot) { p.moveTo(x + rx * Math.cos(rot || 0), y + rx * Math.sin(rot || 0)); p.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }

  // one-step cel shading: shade colour everywhere, base colour on a copy nudged up-left, soft highlight upper-left
  function celFill(ctx, key, build, base, shade, hx, hy, hr, dx, dy) {
    dx = dx == null ? -4.5 : dx; dy = dy == null ? -4 : dy;
    ctx.save();
    clipK(ctx, key, build);
    fillK(ctx, key, build, T(shade));
    ctx.translate(dx, dy); fillK(ctx, key, build, T(base)); ctx.translate(-dx, -dy);
    if (hr > 0) {
      var g = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.5 * (1 - 0.6 * hiN())).toFixed(3) + ')'); g.addColorStop(0.5, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
    }
    ctx.restore();
  }
  function shinyDot(ctx, x, y, rx, ry, rot, a) {
    ctx.fillStyle = 'rgba(255,255,255,' + ((a || 0.75) * (1 - 0.5 * hiN())).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); ctx.fill();
  }
  function eye(ctx, x, y, r) {
    ctx.fillStyle = T(EYE); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.34, r * 0.4, 0, TAU); ctx.fill();
  }
  function cheek(ctx, x, y, r) { ctx.fillStyle = TA(CHEEK, 0.8); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, 0, 0, TAU); ctx.fill(); }
  function piece(ctx, key, build, fill, line, lw) { fillK(ctx, key, build, T(fill)); strokeK(ctx, key, build, T(line), lw || LW); }
  function smile(ctx, x, y, w, col, lw) {
    ctx.strokeStyle = T(col); ctx.lineWidth = lw || 1.8; ctx.beginPath();
    ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w / 2, y + w * 0.7, x, y); ctx.quadraticCurveTo(x + w / 2, y + w * 0.7, x + w, y); ctx.stroke();
  }
  function sparkleStar(ctx, x, y, r, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var q = i % 2 ? r * 0.28 : r, an = i * Math.PI / 4; if (i) ctx.lineTo(Math.cos(an) * q, Math.sin(an) * q); else ctx.moveTo(q, 0); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function star5(p, x, y, R, r) {   // a small 5-point star path (embossing)
    for (var i = 0; i < 10; i++) {
      var an = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R;
      if (i) p.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); else p.moveTo(x + Math.cos(an) * q, y + Math.sin(an) * q);
    }
    p.closePath();
  }

  // ================================================================ BUCKET (a kid's sand pail: rim + handle peek)
  // handle apex y −100, rolled rim −76 … −60, tapered body −64 … 0, width 86
  function pailBodyB(p) {
    p.moveTo(-38, -66); p.lineTo(38, -66); p.lineTo(30.5, -5); p.quadraticCurveTo(30, 0, 24, 0);
    p.lineTo(-24, 0); p.quadraticCurveTo(-30, 0, -30.5, -5); p.closePath();
  }
  function pailRimB(p) { rr(p, -43, -76, 86, 15, 7.5); }
  function pailHandleB(p) { p.moveTo(-39, -66); p.bezierCurveTo(-39, -106, 39, -106, 39, -66); }
  function drawBucket(ctx, c) {
    var line = lineOf(c), shade = shadeOf(c);
    // handle (behind the rim): a thick coloured arch with a dark edge
    ctx.lineCap = 'round';
    strokeK(ctx, 'pail:handle', pailHandleB, T(line), 10.5);
    strokeK(ctx, 'pail:handle', pailHandleB, T(c.base), 5.6);
    ctx.save(); ctx.translate(-1.2, -1.6);
    ctx.strokeStyle = TA(c.light, 0.85 * (1 - 0.3 * hiN())); ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-33, -84); ctx.bezierCurveTo(-26, -97, -6, -98.5, 6, -98); ctx.stroke();
    ctx.restore();
    // body
    celFill(ctx, 'pail:body', pailBodyB, c.base, shade, -16, -46, 26, -6, -2);
    ctx.save(); clipK(ctx, 'pail:body', pailBodyB);
    // a soft lighter band + embossed star on the side
    ctx.fillStyle = TA(c.light, 0.35); ctx.fillRect(-40, -24, 80, 7);
    ctx.fillStyle = TA(c.dark, 0.22); ctx.fillRect(-40, -17, 80, 2.2);
    ctx.restore();
    ctx.save(); ctx.translate(1.2, 1.4); ctx.fillStyle = TA(c.dark, 0.45); ctx.beginPath(); star5(ctx, 0, -40, 12, 5.4); ctx.fill(); ctx.restore();
    ctx.fillStyle = T(mix(c.base, c.light, 0.45)); ctx.beginPath(); star5(ctx, 0, -40, 12, 5.4); ctx.fill();
    ctx.strokeStyle = TA(line, 0.55); ctx.lineWidth = 1.3; ctx.stroke();
    strokeK(ctx, 'pail:body', pailBodyB, T(line), LW);
    // rolled rim: front band with a dark opening peeking at the top
    celFill(ctx, 'pail:rim', pailRimB, mix(c.base, c.light, 0.12), mix(c.base, c.dark, 0.35), -22, -74, 14, -2, -3);
    ctx.save(); clipK(ctx, 'pail:rim', pailRimB);
    ctx.fillStyle = TA(c.dark, 0.9); ctx.beginPath(); ctx.ellipse(0, -76, 36, 5.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = T(S('bit')); ctx.beginPath(); ctx.ellipse(4, -75.4, 22, 2.6, 0, 0, Math.PI); ctx.fill();   // a little sand inside
    ctx.fillStyle = TA('#FFFFFF', 0.42 * (1 - 0.5 * hiN())); ctx.fillRect(-36, -70, 72, 2.4);
    ctx.restore();
    strokeK(ctx, 'pail:rim', pailRimB, T(line), LW);
    // handle knobs
    ctx.fillStyle = T(mix(c.base, c.dark, 0.25)); ctx.strokeStyle = T(line); ctx.lineWidth = 2;
    ctx.beginPath(); circ(ctx, -39, -68, 4.6); ctx.fill(); ctx.stroke();
    ctx.beginPath(); circ(ctx, 39, -68, 4.6); ctx.fill(); ctx.stroke();
    shinyDot(ctx, -22, -44, 4, 12, 0.12, 0.55);
    shinyDot(ctx, -30, -72, 4.5, 1.8, 0, 0.7);
  }

  // ================================================================ TILES (chunky glazed mosaic tiles in the 8 shapes)
  var SHAPE_BOX = {
    circle: { w: 100, h: 100, c: [0, -50] },
    square: { w: 96, h: 96, c: [0, -48] },
    triangle: { w: 118, h: 100, c: [0, -36] },
    star: { w: 100, h: 100, c: [0, -45] },
    heart: { w: 104, h: 100, c: [0, -58] },
    rect: { w: 132, h: 88, c: [0, -44] },
    diamond: { w: 92, h: 100, c: [0, -60] },
    oval: { w: 74, h: 100, c: [0, -50] }
  };
  // a friendly 5-point star with raised arms (tips 25° above horizontal) so the arm tips show when only the top 42 % peeks
  var STAR_PTS = (function () {
    var R = 100 / (1 + Math.sin(54 * Math.PI / 180)), cy = -100 + R, a = [];
    var deg = [-90, -57.5, -25, 14.5, 54, 90, 126, 165.5, 205, 237.5];
    for (var i = 0; i < 10; i++) { var an = deg[i] * Math.PI / 180, r = i % 2 ? R * 0.5 : R; a.push([Math.cos(an) * r, cy + Math.sin(an) * r]); }
    return a;
  })();
  var SHAPE_B = {
    circle: function (p) { circ(p, 0, -50, 50); },
    oval: function (p) { ell(p, 0, -50, 37, 50); },
    square: function (p) { rr(p, -48, -96, 96, 96, 13); },
    rect: function (p) { rr(p, -66, -88, 132, 88, 12); },
    triangle: function (p) { roundPoly(p, [[0, -100], [59, 0], [-59, 0]], [9, 11, 11]); },
    diamond: function (p) { roundPoly(p, [[0, -100], [46, -64], [0, 0], [-46, -64]], [7, 8, 9, 8]); },
    star: function (p) { roundPoly(p, STAR_PTS, [5, 3, 5, 3, 5, 3, 5, 3, 5, 3]); },
    heart: function (p) {
      p.moveTo(0, 0); p.bezierCurveTo(-20, -18, -52, -38, -52, -68); p.bezierCurveTo(-52, -88, -38, -100, -25, -100);
      p.bezierCurveTo(-12, -100, -3, -92, 0, -80); p.bezierCurveTo(3, -92, 12, -100, 25, -100);
      p.bezierCurveTo(38, -100, 52, -88, 52, -68); p.bezierCurveTo(52, -38, 20, -18, 0, 0); p.closePath();
    }
  };
  var TERRACOTTA = { base: '#D9A47A', dark: '#9A6A44', light: '#F1D2B6' };   // a tile without a colour: plain clay
  var GROUT = '#F4E8CE';
  // highlight spot + inlaid dot ring centre per shape (in the 100 box)
  var TILE_HI = { triangle: [-10, -66], diamond: [-13, -72], star: [-8, -70], heart: [-30, -80], rect: [-42, -68], oval: [-14, -78], square: [-28, -74], circle: [-24, -76] };
  var TILE_DOT = { triangle: [0, -34, 9], diamond: [0, -58, 11], star: [0, -46, 9], heart: [0, -58, 11], rect: [0, -44, 14], oval: [0, -50, 12], square: [0, -48, 15], circle: [0, -50, 15] };
  function drawTile(ctx, shape, c) {
    var b = SHAPE_B[shape] || SHAPE_B.circle, bx = SHAPE_BOX[shape] || SHAPE_BOX.circle, key = 'tile:' + (SHAPE_B[shape] ? shape : 'circle');
    c = c || TERRACOTTA;
    var cx = bx.c[0], cy = bx.c[1], line = lineOf(c), i;
    celFill(ctx, key, b, c.base, mix(c.base, c.dark, 0.45), -bx.w * 0.2, -bx.h * 0.72, bx.h * 0.3, -5, -5);
    ctx.save(); clipK(ctx, key, b);
    // cream grout rim just inside the outline
    strokeK(ctx, key, b, T(GROUT), 9.5);
    // an inner glazed panel: slightly lighter, with a second thin grout line → a chunky mosaic tile
    var k = 0.7;
    ctx.save(); ctx.translate(cx, cy + 1); ctx.scale(k, k); ctx.translate(-cx, -cy);
    fillK(ctx, key, b, T(mix(c.base, '#FFFFFF', 0.1)));
    strokeK(ctx, key, b, TA(GROUT, 0.9), 3.4 / k);
    ctx.restore();
    // inlaid tesserae: a ring of tiny cream dots + a centre dot
    var D = TILE_DOT[shape] || TILE_DOT.circle;
    ctx.fillStyle = TA(GROUT, 0.95);
    ctx.beginPath(); circ(ctx, D[0], D[1], 3.4);
    for (i = 0; i < 6; i++) { var an = i / 6 * TAU - Math.PI / 2; circ(ctx, D[0] + Math.cos(an) * D[2], D[1] + Math.sin(an) * D[2] * 0.9, 2.2); }
    ctx.fill();
    ctx.fillStyle = TA(c.dark, 0.5); ctx.beginPath(); circ(ctx, D[0], D[1], 1.4); ctx.fill();
    // glossy glaze streak upper-left
    var H = TILE_HI[shape] || [-bx.w * 0.22, -bx.h * 0.74];
    shinyDot(ctx, H[0], H[1], 8.5, 3.6, -0.7, 0.8);
    shinyDot(ctx, H[0] + 9, H[1] - 6, 2.4, 2.4, 0, 0.85);
    ctx.restore();
    strokeK(ctx, key, b, T(line), LW);
  }

  // ================================================================ SHELL (a cream-peach scallop standing up, for counting)
  var SHELL_RIBS = 9;
  var SHELL_EDGE = (function () {   // fan edge points (angle from −158° to −22° around the hinge region)
    var a = [];
    for (var i = 0; i <= SHELL_RIBS; i++) { var an = (-158 + 136 * i / SHELL_RIBS) * Math.PI / 180; a.push([Math.cos(an) * 46, -26 + Math.sin(an) * 74]); }
    return a;
  })();
  function shellFanB(p) {
    var E = SHELL_EDGE, n = E.length;
    p.moveTo(-9, -12);
    p.lineTo(E[0][0], E[0][1]);
    for (var i = 1; i < n; i++) {   // a scalloped edge: each segment bulges outward
      var a = E[i - 1], b = E[i], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + 26, d = Math.hypot(mx, my) || 1;
      var ox = mx / d * 7, oy = (my / d) * 7;
      p.quadraticCurveTo(mx + ox * 1.1, (a[1] + b[1]) / 2 + oy * 1.1, b[0], b[1]);
    }
    p.lineTo(9, -12); p.closePath();
  }
  function shellEarB(p) {   // the little hinge "ears" (auricles)
    p.moveTo(-22, -4); p.lineTo(-20, -16); p.lineTo(20, -16); p.lineTo(22, -4); p.quadraticCurveTo(0, 2, -22, -4); p.closePath();
  }
  function drawShell(ctx) {
    var C = SHELL, E = SHELL_EDGE, i;
    piece(ctx, 'shell:ear', shellEarB, C.shade, C.line, LW * 0.9);
    ctx.strokeStyle = TA(C.line, 0.4); ctx.lineWidth = 1.2; ctx.beginPath();
    for (i = -16; i <= 16; i += 5) { ctx.moveTo(i, -14); ctx.lineTo(i * 1.08, -5); } ctx.stroke();
    celFill(ctx, 'shell:fan', shellFanB, C.base, C.shade, -16, -70, 30, -5, -3);
    ctx.save(); clipK(ctx, 'shell:fan', shellFanB);
    // ribs: alternating darker grooves and light ridges fanning out from the hinge
    for (i = 0; i < E.length; i++) {
      var e = E[i], gx = e[0] * 1.25, gy = -26 + (e[1] + 26) * 1.25;
      ctx.strokeStyle = TA(C.ridge, 0.95); ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(e[0] * 0.5, -12 + (e[1] + 12) * 0.45, gx, gy); ctx.stroke();
      if (i < E.length - 1) {
        var f = E[i + 1], hx = (e[0] + f[0]) / 2 * 1.25, hy = -26 + ((e[1] + f[1]) / 2 + 26) * 1.25;
        ctx.strokeStyle = TA(C.hi, 0.7 * (1 - 0.4 * hiN())); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -16); ctx.quadraticCurveTo(hx * 0.45, -16 + (hy + 16) * 0.45, hx, hy); ctx.stroke();
      }
    }
    // growth lines (concentric arcs)
    ctx.strokeStyle = TA(C.ridge, 0.55); ctx.lineWidth = 1.2;
    for (i = 1; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(0, -26, 46 * (0.38 + 0.25 * i), 74 * (0.38 + 0.25 * i), 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    ctx.restore();
    strokeK(ctx, 'shell:fan', shellFanB, T(C.line), LW);
    shinyDot(ctx, -16, -76, 7, 3.4, -0.6, 0.65);
    shinyDot(ctx, -8, -86, 2.4, 2.4, 0, 0.75);
  }

  // ================================================================ TOYS (soft plush desert animals)
  var TOY = {
    camel:    { base: '#D9AB7C', line: '#7F5A36', shade: '#BF8F60', belly: '#F2DEC2', w: 90 },
    tortoise: { base: '#A3905A', line: '#5E4F28', shade: '#86743F', belly: '#CDBA90', skin: '#C8B48C', w: 94 },
    lizard:   { base: '#C9A35E', line: '#7C5F2C', shade: '#AE8744', belly: '#EDDAAA', w: 86 },
    rabbit:   { base: '#CFBDA8', line: '#7A6754', shade: '#B6A28B', belly: '#F6EEE4', w: 66 },
    owl:      { base: '#A68A72', line: '#5E4936', shade: '#8B6F58', belly: '#E9DCC6', w: 72 },
    hedgehog: { base: '#EFDDC2', line: '#6F5642', shade: '#D8C2A2', belly: '#FBF1E2', spine: '#87684F', w: 92 },
    cat:      { base: '#B4ADA7', line: '#645C56', shade: '#999088', belly: '#F2EEEA', stripe: '#837A73', w: 78 },
    goat:     { base: '#F1EADF', line: '#8B7F6C', shade: '#D8CDBB', belly: '#FFFFFF', horn: '#A8977A', w: 84 }
  };
  var TOY_W = {}; for (var tk in TOY) TOY_W[tk] = TOY[tk].w / 100;
  function bodyB(p) { p.moveTo(-25, -8); p.bezierCurveTo(-31, -28, -26, -48, -12, -52); p.lineTo(12, -52); p.bezierCurveTo(26, -48, 31, -28, 25, -8); p.quadraticCurveTo(0, 2, -25, -8); p.closePath(); }
  function plushBody(ctx, A, key, build) {
    celFill(ctx, key || 'toy:body', build || bodyB, A.base, A.shade, -10, -40, 16, -4, -3);
    ctx.save(); clipK(ctx, key || 'toy:body', build || bodyB);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(0, -24, 13, 15, 0, 0, TAU); ctx.fill();
    ctx.restore();
    strokeK(ctx, key || 'toy:body', build || bodyB, T(A.line), LW);
  }
  function plushFeet(ctx, A, col) {
    piece(ctx, 'toy:feet', function (p) { ell(p, -12, -6, 9, 5.5, 0); ell(p, 12, -6, 9, 5.5, 0); }, col || A.base, A.line, LW * 0.8);
    ctx.fillStyle = TA(A.line, 0.35); ctx.beginPath(); circ(ctx, -12, -6, 2.2); circ(ctx, 12, -6, 2.2); ctx.fill();
  }
  function plushArms(ctx, A, col) {
    piece(ctx, 'toy:arms', function (p) { ell(p, -23, -30, 6.5, 11, 0.35); ell(p, 23, -30, 6.5, 11, -0.35); }, col || A.base, A.line, LW * 0.8);
  }
  function seam(ctx, A) {   // a little plush seam down the tummy
    ctx.strokeStyle = TA(A.line, 0.35); ctx.lineWidth = 1.1; ctx.setLineDash && ctx.setLineDash([2.2, 2.2]);
    ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(0, -12); ctx.stroke();
    ctx.setLineDash && ctx.setLineDash([]);
  }
  function whiskers(ctx, col, x, y, len) {
    ctx.strokeStyle = TA(col, 0.75); ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - 4, y); ctx.lineTo(x - 4 - len, y - 2.5); ctx.moveTo(x - 4, y + 2.5); ctx.lineTo(x - 4 - len, y + 4);
    ctx.moveTo(x + 4, y); ctx.lineTo(x + 4 + len, y - 2.5); ctx.moveTo(x + 4, y + 2.5); ctx.lineTo(x + 4 + len, y + 4);
    ctx.stroke();
  }
  function noseTri(ctx, x, y, w, col) {
    ctx.fillStyle = T(col || EYE); ctx.beginPath();
    ctx.moveTo(x - w, y - w * 0.55); ctx.quadraticCurveTo(x, y - w * 0.9, x + w, y - w * 0.55); ctx.quadraticCurveTo(x + w * 0.3, y + w * 0.5, x, y + w * 0.6); ctx.quadraticCurveTo(x - w * 0.3, y + w * 0.5, x - w, y - w * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(x - w * 0.35, y - w * 0.4, w * 0.3, w * 0.16, 0, 0, TAU); ctx.fill();
  }

  function drawCamel(ctx, A) {
    // a sitting plush dromedary seen from the front-left: loaf body with ONE big hump, long neck up to a head facing right
    var tail = function (p) { p.moveTo(-36, -30); p.quadraticCurveTo(-44, -26, -42, -14); p.quadraticCurveTo(-38, -20, -33, -24); p.closePath(); };
    piece(ctx, 'cam:tail', tail, A.shade, A.line, LW * 0.8);
    var body = function (p) {
      p.moveTo(-38, -8); p.bezierCurveTo(-44, -26, -38, -44, -26, -48);
      p.bezierCurveTo(-22, -70, 4, -74, 10, -50);   // the hump
      p.bezierCurveTo(24, -48, 34, -36, 32, -8); p.quadraticCurveTo(0, 2, -38, -8); p.closePath();
    };
    celFill(ctx, 'cam:body', body, A.base, A.shade, -16, -60, 18, -4, -3);
    ctx.save(); clipK(ctx, 'cam:body', body);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(-2, -16, 22, 13, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = TA(A.line, 0.35); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-20, -60); ctx.quadraticCurveTo(-8, -66, 4, -58); ctx.stroke();
    ctx.restore();
    strokeK(ctx, 'cam:body', body, T(A.line), LW);
    // folded knees
    piece(ctx, 'cam:knees', function (p) { ell(p, -22, -7, 11, 6, 0); ell(p, 12, -7, 11, 6, 0); }, A.shade, A.line, LW * 0.8);
    // long curved neck
    var neck = function (p) { p.moveTo(12, -46); p.bezierCurveTo(14, -62, 10, -74, 14, -84); p.lineTo(30, -84); p.bezierCurveTo(28, -70, 32, -56, 30, -38); p.closePath(); };
    celFill(ctx, 'cam:neck', neck, A.base, A.shade, 16, -70, 9, -3, 0); strokeK(ctx, 'cam:neck', neck, T(A.line), LW);
    // ears + a little hair tuft
    piece(ctx, 'cam:ears', function (p) { ell(p, 11, -94, 4, 6.5, -0.6); ell(p, 33, -95, 4, 6.5, 0.6); }, A.shade, A.line, LW * 0.7);
    // head: rounded with a long soft muzzle to the right
    var head = function (p) {
      p.moveTo(8, -88); p.bezierCurveTo(8, -100, 32, -101, 34, -92); p.bezierCurveTo(44, -92, 46, -80, 42, -76);
      p.bezierCurveTo(38, -70, 16, -70, 12, -76); p.quadraticCurveTo(7, -80, 8, -88); p.closePath();
    };
    celFill(ctx, 'cam:head', head, A.base, A.shade, 16, -94, 10, -3, -2.5); strokeK(ctx, 'cam:head', head, T(A.line), LW);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(35, -79, 8.5, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TA(A.line, 0.85); ctx.beginPath(); ctx.ellipse(39, -82, 1.5, 2.2, 0.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = T(A.line); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(32, -75); ctx.quadraticCurveTo(36, -73, 40, -76); ctx.stroke();
    ctx.strokeStyle = T('#8A643E'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(16, -97); ctx.quadraticCurveTo(19, -102, 22, -97); ctx.quadraticCurveTo(25, -102, 27, -97); ctx.stroke();
    eye(ctx, 18, -86, 3.4); eye(ctx, 28, -87, 3.2);
    ctx.strokeStyle = T(EYE); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(14.5, -89.5); ctx.lineTo(16, -90.5); ctx.stroke();   // lashes
    cheek(ctx, 25, -79, 3);
    shinyDot(ctx, -14, -62, 5, 2.4, -0.5, 0.5);
  }
  function drawTortoise(ctx, A) {
    // stubby feet, a high domed patterned shell, and the head peeking up over its right shoulder
    piece(ctx, 'tor:feet', function (p) { ell(p, -30, -6, 10, 6, 0); ell(p, 30, -6, 10, 6, 0); ell(p, -12, -4, 9, 5, 0); ell(p, 12, -4, 9, 5, 0); }, A.skin, mix(A.skin, A.line, 0.6), LW * 0.8);
    var neck = function (p) { p.moveTo(14, -52); p.bezierCurveTo(18, -70, 20, -78, 24, -82); p.lineTo(38, -78); p.bezierCurveTo(36, -66, 34, -56, 32, -46); p.closePath(); };
    piece(ctx, 'tor:neck', neck, A.skin, mix(A.skin, A.line, 0.6), LW * 0.9);
    var shell = function (p) { p.moveTo(-46, -14); p.bezierCurveTo(-46, -58, -24, -82, 0, -82); p.bezierCurveTo(24, -82, 46, -58, 46, -14); p.quadraticCurveTo(0, -4, -46, -14); p.closePath(); };
    celFill(ctx, 'tor:shell', shell, A.base, A.shade, -16, -66, 22, -4, -3);
    ctx.save(); clipK(ctx, 'tor:shell', shell);
    // plates: a central hexagon row + side plates (lighter centres, dark seams)
    var hex = function (x, y, r) { ctx.moveTo(x + r, y); for (var i = 1; i <= 6; i++) { var an = i / 6 * TAU; ctx.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r * 0.86); } ctx.closePath(); };
    ctx.fillStyle = T(A.belly); ctx.beginPath(); hex(0, -60, 12); hex(-24, -44, 10); hex(24, -44, 10); hex(0, -36, 11); hex(-36, -24, 8); hex(36, -24, 8); ctx.fill();
    ctx.strokeStyle = TA(A.line, 0.7); ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = TA(mix(A.belly, '#FFFFFF', 0.4), 0.8); ctx.beginPath(); hex(0, -61, 5.5); hex(-24, -45, 4.5); hex(24, -45, 4.5); ctx.fill();
    // rim band low on the shell
    ctx.fillStyle = TA(A.shade, 1); ctx.beginPath(); ctx.moveTo(-50, -20); ctx.quadraticCurveTo(0, -8, 50, -20); ctx.lineTo(50, 0); ctx.lineTo(-50, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = TA(A.line, 0.55); ctx.lineWidth = 1.4; ctx.beginPath();
    for (var i = -40; i <= 40; i += 10) { ctx.moveTo(i, -16 + Math.abs(i) * 0.08); ctx.lineTo(i * 1.02, -6); } ctx.stroke();
    ctx.restore();
    strokeK(ctx, 'tor:shell', shell, T(A.line), LW);
    shinyDot(ctx, -20, -68, 8, 3.4, -0.6, 0.55);
    // head
    var head = function (p) { ell(p, 32, -86, 14, 12, -0.15); };
    celFill(ctx, 'tor:head', head, A.skin, mix(A.skin, A.line, 0.25), 28, -92, 8, -3, -2);
    strokeK(ctx, 'tor:head', head, T(mix(A.skin, A.line, 0.6)), LW);
    eye(ctx, 28, -89, 3.2); eye(ctx, 38, -90, 3);
    cheek(ctx, 40, -82, 2.6);
    smile(ctx, 34, -81.5, 4, '#5E4F28', 1.4);
  }
  function taper(ctx, pts, w0, w1) {   // a filled ribbon along a polyline, width w0 → w1 (rounded tip)
    var n = pts.length, L = [], R = [], i;
    for (i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      var w = (w0 + (w1 - w0) * i / (n - 1)) / 2;
      L.push([pts[i][0] - dy / d * w, pts[i][1] + dx / d * w]); R.push([pts[i][0] + dy / d * w, pts[i][1] - dx / d * w]);
    }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
    for (i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
    ctx.arc(pts[n - 1][0], pts[n - 1][1], w1 / 2, 0, TAU);
    ctx.moveTo(R[n - 1][0], R[n - 1][1]);
    for (i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.lineTo(L[0][0], L[0][1]); ctx.closePath();
  }
  var LIZ_TAIL = (function () {   // the tail: sweeps out from the body, then curls up into a spiral on the right
    var a = [], N = 34;
    for (var i = 0; i <= N; i++) { var s = i / N, an = 1.95 - s * TAU * 1.15, r = 27 * (1 - 0.84 * s); a.push([27 + Math.cos(an) * r * 0.72, -36 + Math.sin(an) * r]); }
    return a;
  })();
  function drawLizard(ctx, A) {
    // long tapering tail spiralling up on the right (with stripes)
    ctx.save(); ctx.lineJoin = 'round';
    taper(ctx, LIZ_TAIL, 13, 3.2); ctx.fillStyle = T(A.base); ctx.fill('nonzero'); ctx.strokeStyle = T(A.line); ctx.lineWidth = LW * 0.85; ctx.stroke();
    ctx.strokeStyle = TA(A.shade, 0.95); ctx.lineWidth = 2.4; ctx.beginPath();
    for (var k = 4; k < LIZ_TAIL.length - 6; k += 5) { var q = LIZ_TAIL[k], q2 = LIZ_TAIL[k + 1], dx = q2[0] - q[0], dy = q2[1] - q[1], d = Math.hypot(dx, dy) || 1, ww = 5 * (1 - k / LIZ_TAIL.length); ctx.moveTo(q[0] - dy / d * ww, q[1] + dx / d * ww); ctx.lineTo(q[0] + dy / d * ww, q[1] - dx / d * ww); }
    ctx.stroke(); ctx.restore();
    plushBody(ctx, A); plushArms(ctx, A);
    // feet with three little toes
    piece(ctx, 'liz:feet', function (p) {
      for (var sd = -1; sd <= 1; sd += 2) { var fx = sd * 13; ell(p, fx, -5, 8, 5, 0); circ(p, fx - 7, -2, 2.8); circ(p, fx, -0.5, 2.8); circ(p, fx + 7, -2, 2.8); }
    }, A.shade, A.line, LW * 0.75);
    ctx.strokeStyle = TA(A.shade, 0.7); ctx.lineWidth = 1.3; ctx.beginPath(); for (var j = 0; j < 3; j++) { ctx.moveTo(-9, -32 + j * 7); ctx.quadraticCurveTo(0, -29 + j * 7, 9, -32 + j * 7); } ctx.stroke();
    // a soft spiky crest down the top of the head (the lizard cue, never a frog)
    var crest = function (p) {
      p.moveTo(-15, -84); p.quadraticCurveTo(-14, -94, -9, -95); p.quadraticCurveTo(-8, -89, -5, -88);
      p.quadraticCurveTo(-3, -101, 2, -100); p.quadraticCurveTo(3, -91, 6, -89);
      p.quadraticCurveTo(10, -97, 14, -95); p.quadraticCurveTo(16, -88, 16, -82); p.closePath();
    };
    piece(ctx, 'liz:crest', crest, '#A8823E', A.line, LW * 0.8);
    // oval head, eyes on the sides of the face, a small snout
    var head = function (p) { ell(p, 0, -70, 25, 18.5); };
    celFill(ctx, 'liz:head', head, A.base, A.shade, -10, -80, 15, -4, -3); strokeK(ctx, 'liz:head', head, T(A.line), LW);
    ctx.save(); clipK(ctx, 'liz:head', head);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(0, -60, 15, 7.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TA('#A8823E', 0.85); ctx.beginPath(); circ(ctx, -18, -76, 2.4); circ(ctx, -13, -82, 1.8); circ(ctx, 17, -77, 2.2); circ(ctx, 12, -83, 1.7); circ(ctx, 0, -83, 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = T(A.line); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(-12, -71, 6.4, 6.8, 0, 0, TAU); ctx.ellipse(12, -71, 6.4, 6.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
    eye(ctx, -11.5, -71, 4.4); eye(ctx, 12.5, -71, 4.4);
    cheek(ctx, -19, -62, 3.2); cheek(ctx, 19, -62, 3.2);
    ctx.fillStyle = TA(A.line, 0.85); ctx.beginPath(); circ(ctx, -3, -64, 1.1); circ(ctx, 3, -64, 1.1); ctx.fill();
    smile(ctx, 0, -59.5, 6, '#5A4520', 1.6);
    shinyDot(ctx, -15, -80, 4.5, 2, -0.4, 0.45);
  }
  function drawRabbit(ctx, A) {
    plushBody(ctx, A); plushFeet(ctx, A, A.belly); plushArms(ctx, A);
    // very long upright ears (a desert hare's big ears) with soft pink insides
    var ears = function (p) { ell(p, -10, -84, 7.4, 17, -0.18); ell(p, 10, -84, 7.4, 17, 0.18); };
    celFill(ctx, 'rab:ears', ears, A.base, A.shade, -12, -92, 6, -2, -1);
    ctx.save(); clipK(ctx, 'rab:ears', ears);
    ctx.fillStyle = T('#EDC6BE'); ctx.beginPath(); ell(ctx, -10, -82, 3.4, 11.5, -0.18); ell(ctx, 10, -82, 3.4, 11.5, 0.18); ctx.fill();
    ctx.restore();
    strokeK(ctx, 'rab:ears', ears, T(A.line), LW);
    var head = function (p) { ell(p, 0, -64, 21, 18.5); };
    celFill(ctx, 'rab:head', head, A.base, A.shade, -8, -74, 13, -4, -3); strokeK(ctx, 'rab:head', head, T(A.line), LW);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(0, -56, 10, 6.5, 0, 0, TAU); ctx.fill();
    eye(ctx, -8, -67, 3.6); eye(ctx, 8, -67, 3.6);
    cheek(ctx, -14, -58, 3.6); cheek(ctx, 14, -58, 3.6);
    ctx.fillStyle = T('#D98E92'); ctx.beginPath(); ctx.moveTo(-3, -61); ctx.lineTo(3, -61); ctx.lineTo(0, -58); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = T(EYE); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(0, -56); ctx.moveTo(-4, -55); ctx.quadraticCurveTo(0, -54, 4, -55); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = T(A.line); ctx.lineWidth = 1;
    ctx.beginPath(); rr(ctx, -2.8, -55.5, 5.6, 4.4, 1.2); ctx.fill(); ctx.stroke();
    whiskers(ctx, A.line, 0, -58, 9);
    shinyDot(ctx, -8, -75, 4.6, 2.2, -0.4, 0.6);
  }
  function drawOwl(ctx, A) {
    // one round egg body with ear tufts
    var body = function (p) {
      p.moveTo(0, -86); p.bezierCurveTo(8, -86, 16, -88, 22, -99); p.bezierCurveTo(28, -86, 31, -74, 31, -56); p.bezierCurveTo(31, -22, 18, -2, 0, -2);
      p.bezierCurveTo(-18, -2, -31, -22, -31, -56); p.bezierCurveTo(-31, -74, -28, -86, -22, -99); p.bezierCurveTo(-16, -88, -8, -86, 0, -86); p.closePath();
    };
    celFill(ctx, 'owl:body', body, A.base, A.shade, -12, -70, 20, -4, -3.5);
    ctx.save(); clipK(ctx, 'owl:body', body);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(0, -22, 19, 21, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = TA(A.shade, 0.95); ctx.lineWidth = 1.8; ctx.beginPath();
    var SP = [[-9, -32], [3, -30], [-3, -22], [9, -22], [-10, -14], [4, -12]];
    for (var i = 0; i < SP.length; i++) { var s = SP[i]; ctx.moveTo(s[0] - 3, s[1] - 1.5); ctx.lineTo(s[0], s[1] + 1.5); ctx.lineTo(s[0] + 3, s[1] - 1.5); }
    ctx.stroke();
    ctx.fillStyle = TA('#F1E6D2', 0.8); ctx.beginPath(); circ(ctx, -20, -84, 1.6); circ(ctx, 20, -84, 1.6); circ(ctx, -24, -44, 1.5); circ(ctx, 24, -44, 1.5); ctx.fill();
    ctx.restore();
    strokeK(ctx, 'owl:body', body, T(A.line), LW);
    piece(ctx, 'owl:wings', function (p) { ell(p, -28, -38, 7, 15, 0.25); ell(p, 28, -38, 7, 15, -0.25); }, A.shade, A.line, LW * 0.8);
    piece(ctx, 'owl:feet', function (p) { ell(p, -9, -3, 6, 3.6, 0); ell(p, 9, -3, 6, 3.6, 0); }, '#C2A57A', '#7A5E3C', LW * 0.7);
    // facial disc + big eyes + small hooked beak
    piece(ctx, 'owl:disc', function (p) { circ(p, -11, -64, 13); circ(p, 11, -64, 13); }, '#F1E6D2', mix(A.line, '#FFFFFF', 0.2), 1.8);
    ctx.fillStyle = T('#F1E6D2'); ctx.beginPath(); circ(ctx, -11, -64, 12); circ(ctx, 11, -64, 12); ctx.fill();
    ctx.fillStyle = T('#E8C987'); ctx.strokeStyle = T('#9A7840'); ctx.lineWidth = 1.4;
    ctx.beginPath(); circ(ctx, -11, -65, 8); circ(ctx, 11, -65, 8); ctx.fill(); ctx.stroke();
    eye(ctx, -10.5, -65, 4.8); eye(ctx, 10.5, -65, 4.8);
    var beak = function (p) { p.moveTo(-4, -57); p.quadraticCurveTo(0, -59, 4, -57); p.quadraticCurveTo(2, -51, 0, -49); p.quadraticCurveTo(-2, -51, -4, -57); p.closePath(); };
    piece(ctx, 'owl:beak', beak, '#8A6A3E', '#4E3A22', 1.2);
    cheek(ctx, -21, -54, 3.2); cheek(ctx, 21, -54, 3.2);
    shinyDot(ctx, -14, -80, 5.5, 2.4, -0.5, 0.45);
  }
  var SPINES = (function () {   // the spiky crown behind the hedgehog (an ellipse of soft spikes over the top half)
    var a = [], n = 22;
    for (var i = 0; i <= n; i++) {
      var an = Math.PI * (0.94 + 1.12 * i / n), r = i % 2 ? 0.82 : 1.08;
      a.push([Math.cos(an) * 40 * r, -44 + Math.sin(an) * 52 * r]);
    }
    return a;
  })();
  function spinesB(p) {
    p.moveTo(-34, -6);
    for (var i = 0; i < SPINES.length; i++) p.lineTo(SPINES[i][0], SPINES[i][1]);
    p.lineTo(34, -6); p.quadraticCurveTo(0, 2, -34, -6); p.closePath();
  }
  function drawHedgehog(ctx, A) {
    fillK(ctx, 'hh:spines', spinesB, T(A.spine));
    ctx.save(); clipK(ctx, 'hh:spines', spinesB);
    ctx.strokeStyle = TA(mix(A.spine, '#F2E2C8', 0.55), 0.9); ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 1; i < SPINES.length; i += 2) { var q = SPINES[i - 1], m = SPINES[i]; ctx.moveTo(q[0] * 0.92, -46 + (q[1] + 46) * 0.92); ctx.lineTo(m[0] * 0.98 + (q[0] - m[0]) * 0.2, -46 + (m[1] + 46) * 0.98); }
    ctx.stroke();
    ctx.fillStyle = TA('#3E2C20', 0.25); ctx.beginPath(); ctx.ellipse(10, -30, 40, 26, 0, 0, TAU); ctx.fill();
    ctx.restore();
    strokeK(ctx, 'hh:spines', spinesB, T(A.line), LW);
    // cream body + face peeking out of the spines
    plushBody(ctx, A); plushFeet(ctx, A, A.shade);
    piece(ctx, 'toy:arms', function (p) { ell(p, -23, -30, 6.5, 11, 0.35); ell(p, 23, -30, 6.5, 11, -0.35); }, A.shade, A.line, LW * 0.8);
    var head = function (p) { p.moveTo(-22, -66); p.bezierCurveTo(-22, -82, 22, -82, 22, -66); p.bezierCurveTo(22, -58, 10, -53, 0, -51); p.bezierCurveTo(-10, -53, -22, -58, -22, -66); p.closePath(); };
    celFill(ctx, 'hh:head', head, A.base, A.shade, -8, -74, 12, -3, -3); strokeK(ctx, 'hh:head', head, T(A.line), LW);
    // spiky fringe over the forehead
    ctx.fillStyle = T(A.spine); ctx.beginPath(); ctx.moveTo(-20, -72);
    var F = [[-14, -84], [-10, -74], [-4, -86], [0, -75], [5, -86], [10, -74], [15, -84], [20, -72]];
    for (i = 0; i < F.length; i++) ctx.lineTo(F[i][0], F[i][1]);
    ctx.quadraticCurveTo(0, -78, -20, -72); ctx.closePath(); ctx.fill();
    piece(ctx, 'hh:ears', function (p) { circ(p, -19, -76, 5); circ(p, 19, -76, 5); }, A.shade, A.line, LW * 0.7);
    eye(ctx, -8, -66, 3.4); eye(ctx, 8, -66, 3.4);
    cheek(ctx, -14, -59, 3.2); cheek(ctx, 14, -59, 3.2);
    ctx.fillStyle = T('#3A2A22'); ctx.beginPath(); ctx.ellipse(0, -55.5, 3.6, 2.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-1.2, -56.5, 1.3, 0.8, 0, 0, TAU); ctx.fill();
    shinyDot(ctx, -18, -62, 3, 1.6, -0.5, 0.4);
  }
  function drawCat(ctx, A) {
    // tail curling up on the right
    ctx.lineCap = 'round';
    var tail = function (p) { p.moveTo(20, -12); p.bezierCurveTo(38, -14, 40, -34, 34, -46); p.quadraticCurveTo(30, -52, 36, -56); };
    strokeK(ctx, 'cat:tail', tail, T(A.line), 11.5); strokeK(ctx, 'cat:tail', tail, T(A.base), 7);
    ctx.strokeStyle = T(A.stripe); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(35, -30); ctx.lineTo(40, -31); ctx.moveTo(33, -42); ctx.lineTo(38, -40); ctx.stroke();
    plushBody(ctx, A); plushFeet(ctx, A, A.belly); plushArms(ctx, A);
    var ears = function (p) { roundPoly(p, [[-23, -72], [-20, -99], [-4, -86]], [4, 3, 4]); roundPoly(p, [[23, -72], [20, -99], [4, -86]], [4, 3, 4]); };
    piece(ctx, 'cat:ears', ears, A.base, A.line);
    ctx.fillStyle = T('#EBC2BC'); ctx.beginPath(); ctx.moveTo(-19, -79); ctx.lineTo(-18.5, -92); ctx.lineTo(-9, -85); ctx.closePath(); ctx.moveTo(19, -79); ctx.lineTo(18.5, -92); ctx.lineTo(9, -85); ctx.closePath(); ctx.fill();
    var head = function (p) { ell(p, 0, -69, 24, 20); };
    celFill(ctx, 'cat:head', head, A.base, A.shade, -8, -80, 13, -4, -3); strokeK(ctx, 'cat:head', head, T(A.line), LW);
    ctx.save(); clipK(ctx, 'cat:head', head);
    ctx.strokeStyle = T(A.stripe); ctx.lineWidth = 2.4; ctx.beginPath();
    ctx.moveTo(0, -89); ctx.lineTo(0, -80); ctx.moveTo(-6, -88); ctx.lineTo(-5, -81); ctx.moveTo(6, -88); ctx.lineTo(5, -81);
    ctx.moveTo(-25, -70); ctx.lineTo(-18, -69); ctx.moveTo(25, -70); ctx.lineTo(18, -69); ctx.stroke();
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(0, -57, 12, 7.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
    eye(ctx, -9, -70, 3.8); eye(ctx, 9, -70, 3.8);
    cheek(ctx, -16, -61, 3.4); cheek(ctx, 16, -61, 3.4);
    ctx.fillStyle = T('#D9898E'); ctx.beginPath(); ctx.moveTo(-3, -62); ctx.lineTo(3, -62); ctx.lineTo(0, -59); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = T(EYE); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(0, -59); ctx.lineTo(0, -57); ctx.moveTo(-4, -56); ctx.quadraticCurveTo(-2, -54.5, 0, -57); ctx.quadraticCurveTo(2, -54.5, 4, -56); ctx.stroke();
    whiskers(ctx, A.line, 0, -59, 11);
    shinyDot(ctx, -10, -82, 4.6, 2.2, -0.4, 0.5);
  }
  function drawGoat(ctx, A) {
    plushBody(ctx, A); plushFeet(ctx, A, '#B5A88F'); plushArms(ctx, A);
    // two little curved horns
    ctx.lineCap = 'round';
    var horns = function (p) { p.moveTo(-8, -84); p.quadraticCurveTo(-12, -98, -22, -99); p.moveTo(8, -84); p.quadraticCurveTo(12, -98, 22, -99); };
    strokeK(ctx, 'goat:horns', horns, T('#6F624C'), 9); strokeK(ctx, 'goat:horns', horns, T(A.horn), 5.6);
    ctx.strokeStyle = TA('#6F624C', 0.6); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-11, -91); ctx.lineTo(-8, -92); ctx.moveTo(11, -91); ctx.lineTo(8, -92); ctx.moveTo(-14, -95); ctx.lineTo(-12, -97); ctx.moveTo(14, -95); ctx.lineTo(12, -97); ctx.stroke();
    // floppy ears sticking out sideways and down
    piece(ctx, 'goat:ears', function (p) { ell(p, -24, -74, 11, 5, 0.45); ell(p, 24, -74, 11, 5, -0.45); }, A.base, A.line, LW * 0.85);
    ctx.fillStyle = T('#EDCFC4'); ctx.beginPath(); ell(ctx, -25, -73.5, 6, 2.2, 0.45); ell(ctx, 25, -73.5, 6, 2.2, -0.45); ctx.fill();
    // longish face
    var head = function (p) { p.moveTo(0, -90); p.bezierCurveTo(16, -90, 20, -76, 18, -66); p.bezierCurveTo(16, -55, 10, -51, 0, -51); p.bezierCurveTo(-10, -51, -16, -55, -18, -66); p.bezierCurveTo(-20, -76, -16, -90, 0, -90); p.closePath(); };
    celFill(ctx, 'goat:head', head, A.base, A.shade, -7, -80, 12, -3.5, -3); strokeK(ctx, 'goat:head', head, T(A.line), LW);
    // beard
    var beard = function (p) { p.moveTo(-5, -53); p.quadraticCurveTo(-4, -42, 0, -38); p.quadraticCurveTo(4, -42, 5, -53); p.closePath(); };
    piece(ctx, 'goat:beard', beard, A.shade, A.line, LW * 0.6);
    ctx.fillStyle = T('#E6DCCB'); ctx.beginPath(); ctx.ellipse(0, -59, 10, 6.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TA('#6F624C', 0.9); ctx.beginPath(); ctx.ellipse(-3, -61, 1.5, 1, 0.4, 0, TAU); ctx.ellipse(3, -61, 1.5, 1, -0.4, 0, TAU); ctx.fill();
    smile(ctx, 0, -57, 3.4, '#6F624C', 1.3);
    eye(ctx, -8, -72, 3.6); eye(ctx, 8, -72, 3.6);
    cheek(ctx, -13, -63, 3); cheek(ctx, 13, -63, 3);
    ctx.fillStyle = T('#E2D6C2'); ctx.beginPath(); ctx.ellipse(0, -86, 6, 3, 0, 0, TAU); ctx.fill();   // forehead tuft
    shinyDot(ctx, -8, -82, 4, 2, -0.4, 0.5);
  }
  var TOY_DRAW = { camel: drawCamel, tortoise: drawTortoise, lizard: drawLizard, rabbit: drawRabbit, owl: drawOwl, hedgehog: drawHedgehog, cat: drawCat, goat: drawGoat };
  function drawToy(ctx, animal) {
    var a = TOY[animal] ? animal : 'camel';
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    TOY_DRAW[a](ctx, TOY[a]);
    if (a === 'rabbit' || a === 'cat' || a === 'goat') seam(ctx, TOY[a]);
    ctx.restore();
  }

  // ================================================================ TABLET (a sandstone tablet with a carved letter / number)
  var TAB = { base: '#E8CFA0', line: '#8E6B42', shade: '#D2B27C', ink: '#5A3B22', inkDk: '#3A2412', bevel: '#FFF2D6' };
  function tabletB(p) {   // rounded top, one chipped corner on the upper right
    p.moveTo(-46, -84); p.quadraticCurveTo(-46, -100, -30, -100); p.lineTo(24, -100); p.lineTo(30, -96); p.lineTo(36, -98);
    p.quadraticCurveTo(46, -96, 46, -84); p.lineTo(44, -70); p.lineTo(46, -64);
    p.lineTo(46, -10); p.quadraticCurveTo(46, 0, 36, 0); p.lineTo(-36, 0); p.quadraticCurveTo(-46, 0, -46, -10); p.closePath();
  }
  function carveText(ctx, txt, cx, cy, fs, maxW) {
    ctx.font = '800 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var mw = ctx.measureText ? (ctx.measureText(txt).width || 0) : 0;
    if (mw > maxW) { fs = Math.max(12, Math.floor(fs * maxW / mw)); ctx.font = '800 ' + fs + 'px ' + FONT; }
    ctx.lineJoin = 'round';
    ctx.fillStyle = TA(TAB.bevel, 0.95); ctx.fillText(txt, cx + 1.6, cy + 2);
    ctx.fillStyle = T(TAB.inkDk); ctx.fillText(txt, cx - 0.9, cy - 1);
    ctx.fillStyle = T(TAB.ink); ctx.fillText(txt, cx, cy);
  }
  function drawTablet(ctx, text, mid) {
    celFill(ctx, 'tab', tabletB, TAB.base, TAB.shade, -24, -84, 34, -5, -4);
    ctx.save(); clipK(ctx, 'tab', tabletB);
    // sandstone strata low on the face + speckles (kept out of the carving area)
    ctx.strokeStyle = TA(TAB.line, 0.28); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-50, -22); ctx.quadraticCurveTo(-10, -26, 50, -19); ctx.moveTo(-50, -11); ctx.quadraticCurveTo(0, -8, 50, -13); ctx.stroke();
    ctx.fillStyle = TA(TAB.line, 0.35); ctx.beginPath();
    var SP = [[-38, -30], [-30, -6], [32, -28], [38, -8], [-40, -50], [40, -46], [-14, -16], [18, -6]];
    for (var i = 0; i < SP.length; i++) circ(ctx, SP[i][0], SP[i][1], 1.2);
    ctx.fill();
    ctx.fillStyle = TA(TAB.line, 0.12); ctx.fillRect(34, -100, 14, 100);   // right side a little darker
    ctx.restore();
    ctx.save(); ctx.translate(0, -50); ctx.scale(0.84, 0.86); ctx.translate(0, 50);
    strokeK(ctx, 'tab', tabletB, TA('#FFF6E2', 0.55 * (1 - 0.5 * hiN())), 2.6);
    ctx.restore();
    strokeK(ctx, 'tab', tabletB, T(TAB.line), LW);
    ctx.strokeStyle = TA(TAB.line, 0.7); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(30, -96); ctx.lineTo(31, -90); ctx.moveTo(44, -70); ctx.lineTo(40, -68); ctx.stroke();
    shinyDot(ctx, -34, -80, 3, 9, 0.1, 0.6);
    if (text != null && text !== '') {
      var txt = String(text), n = txt.length;
      var fs = n <= 1 ? 56 : n === 2 ? 44 : n === 3 ? 34 : 27;
      carveText(ctx, txt, 0, mid ? -50 : -64, fs, 78);
    }
  }

  // ================================================================ FALLBACK (unknown kinds: a little sand ball, never throws)
  function sandballB(p) { ell(p, 0, -30, 34, 30); }
  function drawFallback(ctx) {
    celFill(ctx, 'sandball', sandballB, SAND.bit, SAND.bitDk, -12, -44, 18, -4, -3);
    strokeK(ctx, 'sandball', sandballB, T(SAND.line), LW);
  }

  // ================================================================ THINGS (public)
  var ALIAS = { hat: 'bucket', gem: 'tile', fish: 'shell' };
  function kindOf(t) { var k = t && t.kind; return ALIAS[k] || k; }
  function thingBox(thing, size) {
    var s = (size || 100) / 100, k = kindOf(thing), w = 70, h = 100, top = -100, bottom = 0;
    if (k === 'bucket') { w = 86; }
    else if (k === 'tile') { var b = SHAPE_BOX[thing.shape] || SHAPE_BOX.circle; w = b.w; h = b.h; top = -h; }
    else if (k === 'shell') { w = 92; }
    else if (k === 'toy') { w = (TOY[thing.animal] || TOY.camel).w; }
    else if (k === 'tablet') { w = 92; }
    else { w = 68; h = 60; top = -60; }
    return { w: w * s, h: h * s, top: top * s, bottom: bottom * s };
  }
  function drawThing(ctx, thing, size, opt) {
    if (!thing || !(size > 0)) return;
    opt = opt || {};
    var prevNight = night, prevDim = dimV, prevMode = tMode; night = clamp01(opt.night); dimV = clamp01(opt.dim); tMode = 'thing';
    var k = size / 100, wob = +opt.wob || 0, time = tOf(opt);
    ctx.save();
    try {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (wob) { ctx.translate(wob, 0); ctx.rotate(wob * 0.006); }
      if (dimV) ctx.globalAlpha *= 1 - 0.12 * dimV;
      ctx.scale(k, k);
      var box = thingBox(thing, 100);
      if (opt.shadow) { ctx.fillStyle = 'rgba(90,60,30,0.2)'; ctx.beginPath(); ctx.ellipse(0, 0, box.w * 0.46, 5, 0, 0, TAU); ctx.fill(); }
      var glow = clamp01(opt.glow);
      if (glow > 0) {
        var pulse = 0.72 + 0.28 * Math.sin(time * 6), cy = (box.top + box.bottom) / 2, R = Math.max(box.w, box.h) * 0.78;
        var g = ctx.createRadialGradient(0, cy, R * 0.3, 0, cy, R);
        g.addColorStop(0, 'rgba(255,224,120,' + (0.75 * glow * pulse).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,224,120,0)');
        ctx.fillStyle = g; ctx.fillRect(-R, cy - R, 2 * R, 2 * R);
      }
      var c = pal(thing.color);
      switch (kindOf(thing)) {
        case 'bucket': drawBucket(ctx, c || pal('red')); break;
        case 'tile': drawTile(ctx, thing.shape, c); break;
        case 'shell': drawShell(ctx); break;
        case 'toy': drawToy(ctx, thing.animal); break;
        case 'tablet': drawTablet(ctx, thing.text != null ? thing.text : thing.n, !!thing.textMid); break;
        default: drawFallback(ctx); break;
      }
    } finally {
      ctx.restore();
      night = prevNight; dimV = prevDim; tMode = prevMode;
    }
  }

  // ================================================================ SAND DUNE
  // Geometry identical to the base (world / render rely on it): pileTop = −h0·(1 − dig); rims at |x| ≈ 0.37 w grow with dig
  // up to 0.42·h0; from dig 0.3 a hole opens: ellipse centre cy = pileTop + 4 − ry, rx = 0.275 w·(0.5 + 0.5 e),
  // ry = 0.08 w·(0.25 + 0.75 e), e = smooth((dig − 0.3) / 0.7); its front lip is at pileTop + 4 = the thing's clip line.
  function moundGeom(m) {
    var w = +m.w || 170, h0 = +m.h0 || 70, d = clamp01(m.dig), Hh = h0 * (1 - d);
    var g = { w: w, h0: h0, dig: d, pileTop: -Hh, rimH: h0 * 0.42 * smooth01(d), seed: hash(m.id != null ? m.id : 'm'), hole: null, ring: null, lipY: -Hh };
    if (d > 0.3) {
      var e = smooth01((d - 0.3) / 0.7), rx = 0.275 * w * (0.5 + 0.5 * e), ry = 0.08 * w * (0.25 + 0.75 * e), cy = -Hh + 4 - ry;
      g.hole = { cx: 0, cy: cy, rx: rx, ry: ry, e: e };
      g.ring = { rx: rx + 0.075 * w * (0.4 + 0.6 * e), ry: ry + 0.035 * w * (0.4 + 0.6 * e) };
      g.lipY = cy + ry;
    }
    return g;
  }
  function heapH(g, x) {   // height (≥ 0) of the sand profile at x: a smooth wind-shaped dune, a touch fuller on the left
    var W = g.w / 2, u = Math.abs(x) / W, p = 0.3, hv = 0, H = -g.pileTop;
    if (u < p) hv = 1 + Math.min(0.06, 4 / Math.max(1, H)) * (1 - Math.pow(u / p, 2));
    else if (u < 1) { var t = (u - p) / (1 - p); hv = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * Math.pow(t, x < 0 ? 0.82 : 0.9)), 1.05); }
    hv *= H;
    var tr = (Math.abs(x) - 0.37 * g.w) / (0.15 * g.w), rim = Math.abs(tr) < 1 ? g.rimH * Math.pow(1 - tr * tr, 1.2) : 0;
    var v = Math.max(hv, rim);
    if (v > 2) v += (0.4 + 1.4 * g.dig) * Math.sin(x * 0.09 + g.seed * 40) * Math.min(1, v / 14);
    return Math.max(0, v);
  }
  function moundSurface(m, x) {
    var g = moundGeom(m), y = -heapH(g, x);
    if (g.hole) {
      var r = g.ring, h = g.hole;
      if (Math.abs(x) < r.rx) y = Math.min(y, h.cy - r.ry * Math.sqrt(1 - (x / r.rx) * (x / r.rx)));
      if (Math.abs(x) < h.rx) y = h.cy + h.ry * Math.sqrt(1 - (x / h.rx) * (x / h.rx));
    }
    return y;
  }
  function clipBuried(ctx, mound, opt) {
    opt = opt || {};
    var g = moundGeom(mound), pop = opt.pop == null ? 1 : Math.max(0, +opt.pop), wob = +opt.wob || 0;
    var sx = pop * (1 + 0.1 * (1 - Math.min(1, pop))), sy = pop, kk = wob ? wob / Math.max(20, g.h0) : 0, big = 4 * g.h0 + 400;
    function P(x, y, first) { x *= sx; y *= sy; x -= kk * y; if (first) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    var W = 0.54 * g.w, n = 12;
    ctx.beginPath(); P(-3 * g.w, -big, true); P(3 * g.w, -big); P(3 * g.w, 0); P(W, 0);
    for (var i = 1; i < n; i++) { var t = i / n, x = W - 2 * W * t, y = 2 * t * (1 - t) * 0.075 * g.w; P(x, y); }
    P(-W, 0); P(-3 * g.w, 0); ctx.closePath(); ctx.clip();
  }
  // the whole sand shape (heap + rims + ring); cached as Path2D for resting dunes (dig 0 or 1), rebuilt while digging
  function silBuild(p, g) {
    var W = 0.54 * g.w, N = 36;
    p.moveTo(-W, 0);
    var prevX = -W, prevY = 0;
    for (var i = 1; i < N; i++) {
      var x = -W + 2 * W * i / N, y = -heapH(g, x);
      p.quadraticCurveTo(prevX, prevY, (prevX + x) / 2, (prevY + y) / 2);
      prevX = x; prevY = y;
    }
    p.quadraticCurveTo(prevX, prevY, W, 0);
    p.quadraticCurveTo(0, 0.075 * g.w, -W, 0);
    p.closePath();
    if (g.ring) { var h = g.hole; p.moveTo(g.ring.rx, h.cy); p.ellipse(0, h.cy, g.ring.rx, g.ring.ry, 0, 0, TAU); }
  }
  function silPath(g) {
    if (typeof Path2D === 'undefined' || (g.dig > 0.001 && g.dig < 0.999)) return null;
    return P2('sil:' + g.w.toFixed(1) + ':' + g.h0.toFixed(1) + ':' + (g.dig > 0.5 ? 1 : 0) + ':' + g.seed, function (p) { silBuild(p, g); });
  }
  function silFill(ctx, g, style) { ctx.fillStyle = style; var p = silPath(g); if (p) ctx.fill(p); else { ctx.beginPath(); silBuild(ctx, g); ctx.fill(); } }
  function silStroke(ctx, g, style, lw) { ctx.strokeStyle = style; ctx.lineWidth = lw; var p = silPath(g); if (p) ctx.stroke(p); else { ctx.beginPath(); silBuild(ctx, g); ctx.stroke(); } }
  function silClip(ctx, g) { var p = silPath(g); if (p) ctx.clip(p); else { ctx.beginPath(); silBuild(ctx, g); ctx.clip(); } }
  function columnPath(ctx, g, big) {   // the region above the hole's front lip (|x| < rx): belongs to the BACK layer
    var h = g.hole;
    ctx.moveTo(-h.rx, -big); ctx.lineTo(-h.rx, h.cy); ctx.ellipse(0, h.cy, h.rx, h.ry, 0, Math.PI, 0, true); ctx.lineTo(h.rx, -big); ctx.closePath();
  }
  function moundSetup(ctx, g, opt) {
    var pop = opt.pop == null ? 1 : +opt.pop, wob = +opt.wob || 0;
    if (wob) { var k = wob / Math.max(20, g.h0); ctx.transform(1, 0, -k, 1, 0, 0); }
    if (pop !== 1) ctx.scale(Math.max(0, pop) * (1 + 0.1 * (1 - Math.min(1, pop))), Math.max(0, pop));
    return pop > 0.001;
  }
  function paintSand(ctx, g, opt, time) {
    var glow = clamp01(opt.glow), i;
    ctx.lineJoin = 'round';
    if (glow > 0) {
      var pulse = 0.6 + 0.4 * Math.sin(time * 6);
      silStroke(ctx, g, 'rgba(255,206,70,' + (0.34 * glow * pulse).toFixed(3) + ')', 22);
      silStroke(ctx, g, 'rgba(255,226,130,' + (0.6 * glow).toFixed(3) + ')', 12);
    }
    // soft warm contact shadow on the ground, offset to the lower right (a cool violet one at night)
    ctx.fillStyle = night > 0.5 ? 'rgba(40,34,80,0.26)' : 'rgba(150,105,50,0.22)';
    ctx.beginPath(); ctx.ellipse(0.05 * g.w, 0.022 * g.w, 0.56 * g.w, 0.068 * g.w, 0, 0, TAU); ctx.fill();
    silStroke(ctx, g, glow > 0 ? mix(S('line'), '#E8A014', 0.6 * glow) : S('line'), 4.5);
    ctx.save();
    silClip(ctx, g);
    // shade everywhere, the lit sand nudged up-left → a warm shadow band on the lower right
    ctx.fillStyle = S('shade'); ctx.fillRect(-g.w, -2 * g.h0 - 20, 2 * g.w, 2 * g.h0 + 0.2 * g.w + 40);
    ctx.save(); ctx.translate(-0.06 * g.w, -0.12 * g.h0 - 2); silFill(ctx, g, S('base')); ctx.restore();
    // soft top highlight (moon-rim at night)
    var hx = -0.14 * g.w, hy = Math.min(-8, g.pileTop * 0.78 - 4), hr = 0.32 * g.w;
    var hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    hg.addColorStop(0, SA('hi', 0.95)); hg.addColorStop(0.55, SA('hi', 0.3)); hg.addColorStop(1, SA('hi', 0));
    ctx.fillStyle = hg; ctx.fillRect(hx - hr, hy - hr, 2 * hr, 2 * hr);
    // wind ripples: gentle wavy lines across the dune face (dark groove + light lip), deterministic per dune
    ctx.lineCap = 'round';
    for (var j = 0; j < 3; j++) {
      var fy = 0.3 + 0.2 * j, x0 = -0.4 * g.w + j * 0.07 * g.w, x1 = 0.36 * g.w - j * 0.04 * g.w, n = 10, pts = [];
      for (i = 0; i <= n; i++) {
        var x = x0 + (x1 - x0) * i / n, hh = heapH(g, x);
        if (hh < 9) { pts.push(null); continue; }
        pts.push([x, -hh * (1 - fy) + 1.3 * Math.sin(x * 0.12 + g.seed * 20 + j * 2)]);
      }
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? SA('hi', 0.7) : SA('line', 0.32); ctx.lineWidth = pass ? 1.2 : 1.6;
        ctx.beginPath(); var on = false;
        for (i = 0; i < pts.length; i++) {
          var q = pts[i]; if (!q) { on = false; continue; }
          var yy = q[1] + (pass ? 1.6 : 0);
          if (on) ctx.lineTo(q[0], yy); else { ctx.moveTo(q[0], yy); on = true; }
        }
        ctx.stroke();
      }
    }
    // a few sand grains + two little pebbles
    for (i = 0; i < 8; i++) {
      var a = (g.seed * 997 + i * 61.7) % 1, b = (g.seed * 571 + i * 37.3) % 1, gx = (a - 0.5) * 0.84 * g.w, top = -heapH(g, gx);
      if (top > -5) continue;
      ctx.fillStyle = SA('line', 0.35);
      ctx.beginPath(); ctx.arc(gx, top + (0.25 + 0.6 * b) * (0 - top) + 2, 1.1, 0, TAU); ctx.fill();
    }
    for (i = 0; i < 2; i++) {
      var px = (i ? 0.27 : -0.31) * g.w + (g.seed - 0.5) * 8, ph = heapH(g, px);
      if (ph < 6) continue;
      var py = -ph * (i ? 0.3 : 0.42) + 1, pr = 2.6 + 1.4 * ((g.seed * 7 + i) % 1);
      ctx.fillStyle = S('dot'); ctx.strokeStyle = SA('line', 0.8); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(px, py, pr * 1.3, pr, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = SA('hi', 0.8); ctx.beginPath(); ctx.ellipse(px - pr * 0.4, py - pr * 0.35, pr * 0.45, pr * 0.28, -0.3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawHoleBack(ctx, mound, opt) {
    if (!mound) return;
    opt = opt || {};
    var g = moundGeom(mound);
    if (!g.hole) return;
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'scene';
    var time = tOf(opt), h = g.hole;
    ctx.save();
    if (moundSetup(ctx, g, opt)) {
      ctx.save();
      ctx.beginPath(); columnPath(ctx, g, 4 * g.h0 + 200); ctx.clip();
      paintSand(ctx, g, opt, time);
      ctx.restore();
      // the hole: warm brown, lit back wall at the top, deep at the front
      ctx.save();
      ctx.beginPath(); ctx.ellipse(0, h.cy, h.rx, h.ry, 0, 0, TAU);
      ctx.fillStyle = S('holeDeep'); ctx.fill();
      ctx.clip();
      var gg = ctx.createLinearGradient(0, h.cy - h.ry, 0, h.cy + h.ry);
      gg.addColorStop(0, S('hole')); gg.addColorStop(0.55, SA('hole', 0.6)); gg.addColorStop(1, SA('hole', 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(0, h.cy - h.ry * 0.45, h.rx * 1.02, h.ry * 0.95, 0, 0, TAU); ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = SA('holeDeep', 0.7);
      ctx.beginPath(); ctx.ellipse(0, h.cy + 1.5, h.rx, h.ry, 0, Math.PI, 0); ctx.stroke();
      // a few grains trickling down the back wall
      ctx.fillStyle = SA('shade', 0.8); ctx.beginPath(); circ(ctx, -h.rx * 0.3, h.cy - h.ry * 0.5, 1.3); circ(ctx, h.rx * 0.2, h.cy - h.ry * 0.6, 1.1); circ(ctx, h.rx * 0.45, h.cy - h.ry * 0.3, 1.2); ctx.fill();
      ctx.restore();
      ctx.lineWidth = 2.4; ctx.strokeStyle = S('line');
      ctx.beginPath(); ctx.ellipse(0, h.cy, h.rx, h.ry, 0, Math.PI, 0); ctx.stroke();
    }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }

  // ---------------------------------------------------------------- oasis (pool → palm sprout → flowers) in an open hole
  function leaf(ctx, x, y, len, ang, wid, droop) {   // one palm frond: curved leaf with a vein and a few notches
    var ca = Math.cos(ang), sa = Math.sin(ang), ex = x + ca * len, ey = y + sa * len + droop;
    var mx = x + ca * len * 0.5 - sa * wid * 0.2, my = y + sa * len * 0.5 - Math.abs(ca) * len * 0.18;
    var nx = -sa * wid, ny = ca * wid;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx + nx, my + ny, ex, ey);
    ctx.quadraticCurveTo(mx - nx, my - ny, x, y); ctx.closePath();
    ctx.fillStyle = T(PLANT.lt); ctx.fill();
    ctx.lineWidth = Math.max(0.8, wid * 0.22); ctx.strokeStyle = T(PLANT.line); ctx.stroke();
    ctx.strokeStyle = T(PLANT.dk); ctx.lineWidth = Math.max(0.6, wid * 0.18);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
  }
  function flower(ctx, x, y, r, petal, centre, sway) {
    ctx.strokeStyle = T(PLANT.dk); ctx.lineWidth = Math.max(1, r * 0.3);
    ctx.beginPath(); ctx.moveTo(x, y + r * 2.4); ctx.quadraticCurveTo(x - r * 0.3, y + r * 1.2, x + sway, y); ctx.stroke();
    ctx.fillStyle = T(PLANT.lt); ctx.beginPath(); ctx.ellipse(x + r * 0.6, y + r * 1.6, r * 0.6, r * 0.3, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = T(petal); ctx.strokeStyle = T(mix(petal, '#6A4A3A', 0.45)); ctx.lineWidth = Math.max(0.7, r * 0.18);
    ctx.beginPath();
    for (var i = 0; i < 5; i++) { var an = i / 5 * TAU - Math.PI / 2; ell(ctx, x + sway + Math.cos(an) * r * 0.62, y + Math.sin(an) * r * 0.62, r * 0.5, r * 0.36, an); }
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = T(centre); ctx.beginPath(); circ(ctx, x + sway, y, r * 0.36); ctx.fill();
  }
  function tuft(ctx, x, y, s, sway) {
    ctx.strokeStyle = T(PLANT.dk); ctx.lineWidth = Math.max(1, s * 0.16); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y); ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x - s * 0.8 + sway, y - s);
    ctx.moveTo(x, y); ctx.quadraticCurveTo(x, y - s * 0.7, x + sway * 1.2, y - s * 1.25);
    ctx.moveTo(x + s * 0.3, y); ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.6, x + s * 0.8 + sway, y - s * 0.9);
    ctx.stroke();
    ctx.strokeStyle = T(PLANT.lt); ctx.lineWidth = Math.max(0.7, s * 0.08);
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.1); ctx.quadraticCurveTo(x, y - s * 0.7, x + sway * 1.2, y - s * 1.2); ctx.stroke();
  }
  function drawPool(ctx, g, oz, time) {   // the water (drawn over the hole, before the front lip)
    var h = g.hole, a = smooth01(oz / 0.3);
    if (!(a > 0.01)) return;
    var rx = h.rx * (0.55 + 0.4 * a), ry = h.ry * (0.55 + 0.33 * a), cy = h.cy + h.ry * 0.06 + (1 - a) * h.ry * 0.3;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, a * 1.4);
    ctx.beginPath(); ctx.ellipse(0, cy, rx, ry, 0, 0, TAU);
    var wg = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    wg.addColorStop(0, T(WATER.deep)); wg.addColorStop(0.45, T(WATER.mid)); wg.addColorStop(1, T(WATER.light));
    ctx.fillStyle = wg; ctx.fill();
    ctx.clip();
    // ripple rings spreading from the centre
    for (var k = 0; k < 2; k++) {
      var r = ((time * 0.45 + k * 0.5) % 1);
      ctx.strokeStyle = TA(WATER.foam, 0.55 * (1 - r)); ctx.lineWidth = Math.max(1, ry * 0.12);
      ctx.beginPath(); ctx.ellipse(0, cy + ry * 0.05, rx * (0.2 + 0.75 * r), ry * (0.2 + 0.75 * r), 0, 0, TAU); ctx.stroke();
    }
    // sky glint + a reflection band
    ctx.fillStyle = TA(WATER.foam, 0.75); ctx.beginPath(); ctx.ellipse(-rx * 0.35, cy - ry * 0.15, rx * 0.22, ry * 0.16, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TA(WATER.foam, 0.35); ctx.beginPath(); ctx.ellipse(rx * 0.3, cy + ry * 0.3, rx * 0.3, ry * 0.1, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // foam edge along the front
    ctx.strokeStyle = TA(WATER.foam, 0.9 * a); ctx.lineWidth = Math.max(1.2, ry * 0.16);
    ctx.beginPath(); ctx.ellipse(0, cy, rx * 0.97, ry * 0.92, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke();
    ctx.strokeStyle = TA(WATER.deep, 0.6 * a); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(0, cy, rx, ry, 0, Math.PI, 0); ctx.stroke();
  }
  function drawPalm(ctx, g, oz, time) {   // a little palm sprout behind the pool on the left
    var h = g.hole, s = backOut((oz - 0.4) / 0.3);
    if (!(s > 0.01)) return;
    var bx = -h.rx * 0.62, by = h.cy - h.ry * 0.55, H = 0.3 * g.w * s, sw = Math.sin(time * 1.6) * 0.06;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(sw * 0.4);
    // trunk: a short curved trunk with ring marks
    var tx = -H * 0.18, ty = -H * 0.72;
    ctx.lineCap = 'round';
    ctx.strokeStyle = T(PLANT.trunkDk); ctx.lineWidth = Math.max(2, H * 0.17);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(H * 0.06, -H * 0.4, tx, ty); ctx.stroke();
    ctx.strokeStyle = T(PLANT.trunk); ctx.lineWidth = Math.max(1.2, H * 0.11);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(H * 0.06, -H * 0.4, tx, ty); ctx.stroke();
    ctx.strokeStyle = TA(PLANT.trunkDk, 0.8); ctx.lineWidth = Math.max(0.7, H * 0.03);
    ctx.beginPath(); for (var i = 1; i < 4; i++) { var q = i / 4, x = 2 * (1 - q) * q * H * 0.06 + q * q * tx, y = 2 * (1 - q) * q * (-H * 0.4) + q * q * ty; ctx.moveTo(x - H * 0.05, y + 1); ctx.lineTo(x + H * 0.05, y - 0.5); } ctx.stroke();
    // fronds
    var L = H * 0.62, W = H * 0.1, wv = Math.sin(time * 2.2) * 0.08;
    leaf(ctx, tx, ty, L, Math.PI + 0.25 + wv, W, L * 0.3);
    leaf(ctx, tx, ty, L * 0.95, -0.1 - wv, W, L * 0.3);
    leaf(ctx, tx, ty, L * 0.75, -Math.PI * 0.7 + wv, W * 0.9, L * 0.1);
    leaf(ctx, tx, ty, L * 0.75, -Math.PI * 0.28 - wv, W * 0.9, L * 0.12);
    ctx.fillStyle = T('#8A5A34'); ctx.beginPath(); circ(ctx, tx + H * 0.02, ty + H * 0.03, Math.max(1, H * 0.05)); ctx.fill();
    ctx.restore();
  }
  function drawBlooms(ctx, g, oz, time) {   // two tiny flowers + grass tufts on the rim
    var h = g.hole, f = backOut((oz - 0.75) / 0.25), t2 = smooth01((oz - 0.6) / 0.3);
    var sc = Math.max(0.6, Math.min(1.6, g.w / 170));
    if (t2 > 0.01) {
      tuft(ctx, -h.rx * 0.95, h.cy + h.ry * 0.45, 11 * sc * t2, Math.sin(time * 2) * 1.2);
      tuft(ctx, h.rx * 1.02, h.cy - h.ry * 0.1, 9 * sc * t2, Math.sin(time * 2 + 1) * 1.2);
    }
    if (f > 0.01) {
      var r = 6 * sc * f;
      flower(ctx, h.rx * 0.58, h.cy + h.ry * 0.95, r, '#FFF3DC', '#D9A85E', Math.sin(time * 1.8) * 0.8);
      flower(ctx, h.rx * 0.9, h.cy + h.ry * 0.5, r * 0.9, '#E7A89A', '#FFF3DC', Math.sin(time * 1.8 + 2) * 0.8);
    }
  }
  function drawMound(ctx, mound, opt) {
    if (!mound) return;
    opt = opt || {};
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'scene';
    var g = moundGeom(mound), time = tOf(opt), h = g.hole, oz = clamp01(opt.oasis);
    ctx.save();
    if (moundSetup(ctx, g, opt)) {
      ctx.save();
      if (h) { ctx.beginPath(); var big = 4 * g.h0 + 200; ctx.rect(-2 * g.w, -big, 4 * g.w, 2 * big); columnPath(ctx, g, big); ctx.clip('evenodd'); }
      paintSand(ctx, g, opt, time);
      ctx.restore();
      if (h && oz > 0) { drawPalm(ctx, g, oz, time); drawPool(ctx, g, oz, time); }
      if (h) {   // the front lip of the hole: a soft sandy rim
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.6; ctx.strokeStyle = S('line');
        ctx.beginPath(); ctx.ellipse(0, h.cy, h.rx, h.ry, 0, Math.PI, 0, true); ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = SA('hi', 0.95);
        ctx.beginPath(); ctx.ellipse(0, h.cy + 3, h.rx * 0.92, h.ry, 0, Math.PI * 0.85, Math.PI * 0.15, true); ctx.stroke();
      }
      if (h && oz > 0) drawBlooms(ctx, g, oz, time);
      var sp = clamp01(opt.sparkle);
      if (sp > 0) {
        ctx.fillStyle = 'rgba(255,246,200,' + (0.95 * sp).toFixed(3) + ')';
        for (var i = 0; i < 5; i++) {
          var a = g.seed * 10 + i * 1.257 + time * 0.9, tw = 0.6 + 0.4 * Math.sin(time * 7 + i * 2.1);
          sparkleStar(ctx, Math.cos(a) * 0.42 * g.w, g.pileTop * 0.6 - 10 + Math.sin(a) * 0.16 * g.w, (6 + 5 * tw) * (0.5 + 0.5 * sp), a);
        }
      }
    }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }

  // ================================================================ WHIRLWIND (drawShovel), SAND BIT, FOUNTAIN
  function drawShovel(ctx, angle, size, opt) {
    opt = opt || {};
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'thing';   // stays light and readable at night
    var H = +size || 118, t = tOf(opt) + (+opt.spin || 0) / 7, sand = clamp01(opt.sand), al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (!(al > 0.01) || !(H > 0)) { night = prevNight; tMode = prevMode; return; }
    var R = 0.375 * H, r0 = 0.07 * H, i, j, s;
    function rad(s) { return r0 + (R - r0) * Math.pow(s, 0.8); }
    function cxs(s) { return Math.sin(s * 3.4 - t * 2.4) * H * 0.045 * s; }
    ctx.save(); ctx.rotate(+angle || 0); ctx.globalAlpha *= al; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // dust puff at the tip (touching the dune)
    ctx.fillStyle = TA(WIND.a, 0.5 + 0.3 * sand); ctx.beginPath();
    for (i = 0; i < 4; i++) { var pa = t * 5 + i * 1.6; ell(ctx, Math.cos(pa) * H * 0.09, -H * 0.02 + Math.sin(pa) * H * 0.012, H * 0.08, H * 0.035, 0); }
    ctx.fill();
    // translucent funnel body
    var N = 14;
    ctx.beginPath();
    for (i = 0; i <= N; i++) { s = i / N; var x = cxs(s) - rad(s), y = -s * H; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    for (i = N; i >= 0; i--) { s = i / N; ctx.lineTo(cxs(s) + rad(s), -s * H); }
    ctx.closePath();
    var fg = ctx.createLinearGradient(0, 0, 0, -H);
    fg.addColorStop(0, TA(WIND.b, 0.55 + 0.25 * sand)); fg.addColorStop(0.55, TA(WIND.a, 0.42 + 0.2 * sand)); fg.addColorStop(1, TA(WIND.a, 0.2));
    ctx.fillStyle = fg; ctx.fill();
    // rising bands (back halves first, faint; then spiral streaks; then the bright front halves)
    var NB = 5, bands = [];
    for (i = 0; i < NB; i++) { s = ((i + t * 1.5) / NB) % 1; s = s < 0 ? s + 1 : s; bands.push([s, i]); }
    bands.forEach(function (b) {
      var s = b[0], fade = Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08)), 0.6), rx = rad(s) * 1.02, ry = rx * 0.26, cx = cxs(s);
      ctx.strokeStyle = TA(WIND.b, 0.3 * fade); ctx.lineWidth = H * (0.025 + 0.02 * s);
      ctx.beginPath(); ctx.ellipse(cx, -s * H, rx, ry, 0, Math.PI, TAU); ctx.stroke();
    });
    for (j = 0; j < 3; j++) {   // spiral streaks winding up and around
      var prev = null;
      for (s = 0.04; s <= 0.99; s += 0.035) {
        var ang = j * TAU / 3 + s * 6 - t * 9, rr2 = rad(s) * 0.92, px = cxs(s) + rr2 * Math.cos(ang), py = -s * H + rr2 * 0.26 * Math.sin(ang), front = Math.sin(ang);
        if (prev) {
          ctx.strokeStyle = front > 0 ? TA(WIND.edge, (0.35 + 0.3 * sand) * front) : TA(WIND.b, 0.18);
          ctx.lineWidth = H * (front > 0 ? 0.018 : 0.012);
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(px, py); ctx.stroke();
        }
        prev = [px, py];
      }
    }
    bands.forEach(function (b) {
      var s = b[0], fade = Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08)), 0.6), rx = rad(s) * 1.02, ry = rx * 0.26, cx = cxs(s), lw = H * (0.042 + 0.042 * s);
      ctx.strokeStyle = TA(WIND.edge, (0.45 + 0.2 * sand) * fade); ctx.lineWidth = lw + H * 0.016;
      ctx.beginPath(); ctx.ellipse(cx, -s * H, rx, ry, 0, Math.PI * 0.04, Math.PI * 0.96); ctx.stroke();
      ctx.strokeStyle = TA(b[1] % 2 ? WIND.a : mix(WIND.a, WIND.b, 0.4), (0.7 + 0.25 * sand) * fade); ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(cx, -s * H, rx, ry, 0, Math.PI * 0.04, Math.PI * 0.96); ctx.stroke();
      ctx.strokeStyle = TA('#FFFFFF', 0.45 * fade); ctx.lineWidth = lw * 0.3;
      ctx.beginPath(); ctx.ellipse(cx, -s * H - lw * 0.15, rx, ry, 0, Math.PI * 0.35, Math.PI * 0.7); ctx.stroke();
    });
    // a soft dust crown swirling at the top
    for (i = 0; i < 6; i++) {
      var ca = i / 6 * TAU - t * 4, cr = R * (0.85 + 0.12 * Math.sin(t * 5 + i)), cfront = Math.sin(ca);
      ctx.fillStyle = TA(i % 2 ? WIND.a : mix(WIND.a, WIND.b, 0.5), (0.22 + 0.14 * sand) * (cfront > 0 ? 1 : 0.6));
      ctx.beginPath(); ctx.ellipse(cxs(1) + Math.cos(ca) * cr * 0.8, -H + Math.sin(ca) * cr * 0.22 - H * 0.01, H * 0.15, H * 0.055, 0, 0, TAU); ctx.fill();
    }
    // sand grains and two tiny leaves riding the spin
    var NG = 8 + Math.round(12 * sand);
    for (i = 0; i < NG; i++) {
      s = 0.1 + 0.85 * ((i * 0.618) % 1);
      var ga = i * 2.4 - t * (7 + (i % 3)), gr = rad(s) * (1.05 + 0.15 * ((i * 0.37) % 1)), front2 = Math.sin(ga);
      ctx.fillStyle = TA(i % 2 ? WIND.grain : WIND.edge, front2 > 0 ? 0.9 : 0.4);
      ctx.beginPath(); ctx.arc(cxs(s) + gr * Math.cos(ga), -s * H + gr * 0.26 * front2, H * (0.009 + 0.007 * ((i * 0.53) % 1)), 0, TAU); ctx.fill();
    }
    for (i = 0; i < 2; i++) {
      s = i ? 0.78 : 0.52; var la = -t * 6 + Math.PI * i + 0.7, lr = rad(s) * 0.95;
      ctx.save(); ctx.translate(cxs(s) + lr * Math.cos(la), -s * H + lr * 0.26 * Math.sin(la)); ctx.rotate(la * 1.3);
      ctx.fillStyle = T(i ? PLANT.lt : '#B8A060'); ctx.strokeStyle = T(PLANT.line); ctx.lineWidth = Math.max(0.8, H * 0.008);
      ctx.beginPath(); ctx.ellipse(0, 0, H * 0.038, H * 0.016, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }
  function drawSandBit(ctx, r, rot, opt) {
    opt = opt || {};
    if (!(r > 0)) return;
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'scene';
    var seed = opt.seed == null ? 0.37 : +opt.seed, n = 7;
    ctx.save(); ctx.rotate(+rot || 0);
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = i / n * TAU, q = r * (0.8 + 0.25 * Math.abs(Math.sin(i * 2.3 + seed * 9)));
      var am = (i - 0.5) / n * TAU, qm = r * 1.02;
      if (!i) ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q); else ctx.quadraticCurveTo(Math.cos(am) * qm, Math.sin(am) * qm, Math.cos(a) * q, Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.fillStyle = S('bit'); ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.15); ctx.strokeStyle = S('line'); ctx.stroke();
    ctx.fillStyle = S('bitDk'); ctx.beginPath(); ctx.ellipse(r * 0.25, r * 0.3, r * 0.52, r * 0.32, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = SA('hi', 0.95); ctx.beginPath(); ctx.ellipse(-r * 0.28, -r * 0.3, r * 0.3, r * 0.18, -0.5, 0, TAU); ctx.fill();
    if (r > 6) { ctx.fillStyle = SA('line', 0.55); ctx.beginPath(); circ(ctx, r * 0.4, -r * 0.2, r * 0.08); circ(ctx, -r * 0.3, r * 0.35, r * 0.07); ctx.fill(); }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }
  function fountainW(h, opt) { var w = opt && opt.w != null ? +opt.w : 0.5 * h; return Math.max(26, Math.min(70, w || 0)); }
  function drawFountain(ctx, h, t, opt) {
    opt = opt || {};
    h = Math.max(0, +h || 0); t = +t || 0;
    var al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (!(al > 0.01)) return;
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'thing';
    var w = fountainW(h, opt), hw = w / 2, i, k;
    ctx.save(); ctx.globalAlpha *= al; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // splash ring at the base (always) — a bubbling ring when h ≈ 0
    var bub = h < 6 ? 1 : 0.6;
    ctx.fillStyle = TA(WATER.light, 0.75); ctx.beginPath(); ctx.ellipse(0, 0, hw * 1.5, hw * 0.36, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = TA(WATER.foam, 0.95); ctx.lineWidth = Math.max(1.5, w * 0.06);
    ctx.beginPath(); ctx.ellipse(0, 0, hw * 1.5, hw * 0.36, 0, 0, TAU); ctx.stroke();
    var rr3 = (t * 1.6) % 1;
    ctx.strokeStyle = TA(WATER.foam, 0.7 * (1 - rr3)); ctx.lineWidth = Math.max(1, w * 0.04);
    ctx.beginPath(); ctx.ellipse(0, 0, hw * (1.5 + 0.6 * rr3), hw * (0.36 + 0.14 * rr3), 0, 0, TAU); ctx.stroke();
    for (i = 0; i < 6; i++) {   // bubbles popping on the ring
      var bp = (t * 2.2 + i / 6) % 1, ba = i / 6 * TAU + 0.4;
      ctx.fillStyle = TA(WATER.foam, 0.9 * (1 - bp) * bub);
      ctx.beginPath(); circ(ctx, Math.cos(ba) * hw * 1.1, Math.sin(ba) * hw * 0.25 - bp * w * 0.35 * (h < 6 ? 1 : 0.4), w * (0.05 + 0.04 * (1 - bp))); ctx.fill();
    }
    if (h >= 6) {
      // the column: wobbling edges, flaring a little at the base and under the crown
      var N = 16, L = [], Rt = [];
      for (i = 0; i <= N; i++) {
        var s = i / N, y = -s * h, base = hw * (0.42 + 0.35 * Math.pow(1 - s, 3) + 0.12 * s);
        var wob = Math.sin(t * 13 + s * 9) * w * 0.05;
        L.push([-base + wob, y]); Rt.push([base + wob * 0.7, y]);
      }
      ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
      for (i = 1; i <= N; i++) ctx.lineTo(L[i][0], L[i][1]);
      for (i = N; i >= 0; i--) ctx.lineTo(Rt[i][0], Rt[i][1]);
      ctx.closePath();
      var cg = ctx.createLinearGradient(-hw, 0, hw, 0);
      cg.addColorStop(0, T(WATER.deep)); cg.addColorStop(0.25, T(WATER.mid)); cg.addColorStop(0.5, T(WATER.light)); cg.addColorStop(0.8, T(WATER.mid)); cg.addColorStop(1, T(WATER.deep));
      ctx.fillStyle = cg; ctx.fill();
      ctx.strokeStyle = TA(WATER.deep, 0.8); ctx.lineWidth = Math.max(1.2, w * 0.04); ctx.stroke();
      // rushing streaks (scroll upward)
      ctx.save(); ctx.clip();
      ctx.strokeStyle = TA(WATER.foam, 0.75); ctx.lineWidth = Math.max(1.2, w * 0.05);
      for (k = 0; k < 7; k++) {
        var sy = ((k / 7 + t * 2.2) % 1), xk = ((k * 0.37) % 1 - 0.5) * hw * 0.7, ln = Math.min(h * 0.18, 26);
        ctx.beginPath(); ctx.moveTo(xk, -sy * h); ctx.lineTo(xk + Math.sin(t * 9 + k) * 1.5, -sy * h - ln); ctx.stroke();
      }
      ctx.restore();
      // crown at the top: a round foamy bulb with an umbrella of water streams falling over both sides
      var cy = -h, wb = Math.sin(t * 11) * w * 0.03;
      for (var sd = -1; sd <= 1; sd += 2) {
        for (k = 0; k < 3; k++) {
          var len = 0.9 + 0.08 * Math.sin(t * 7 + k * 2 + sd), ox = sd * hw * (0.55 + 0.42 * k) * len, oy = cy + hw * (0.35 + 0.5 * k) * len;
          var sx0 = sd * hw * 0.18, sy0 = cy - hw * 0.3, qx = sd * hw * (0.55 + 0.25 * k), qy = cy - hw * (0.55 - 0.1 * k);
          ctx.strokeStyle = TA(WATER.deep, 0.8); ctx.lineWidth = w * (0.15 - 0.03 * k) + 2.4;
          ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.quadraticCurveTo(qx, qy, ox, oy); ctx.stroke();
          ctx.strokeStyle = T(k === 1 ? WATER.mid : WATER.light); ctx.lineWidth = w * (0.15 - 0.03 * k);
          ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.quadraticCurveTo(qx, qy, ox, oy); ctx.stroke();
          ctx.strokeStyle = TA(WATER.foam, 0.8); ctx.lineWidth = Math.max(1, w * 0.035);
          ctx.beginPath(); ctx.moveTo(sx0, sy0 - w * 0.02); ctx.quadraticCurveTo(qx, qy - w * 0.03, (sx0 + 2 * qx + ox) / 4 + sd * w * 0.04, (sy0 + 2 * qy + oy) / 4 - w * 0.03); ctx.stroke();
        }
      }
      ctx.fillStyle = T(WATER.light); ctx.strokeStyle = TA(WATER.deep, 0.8); ctx.lineWidth = Math.max(1.2, w * 0.04);
      ctx.beginPath(); ctx.ellipse(0, cy - hw * 0.25 + wb, hw * 0.62, hw * 0.48, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = TA(WATER.foam, 0.95); ctx.beginPath(); ctx.ellipse(-hw * 0.08, cy - hw * 0.42 + wb, hw * 0.4, hw * 0.24, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(-hw * 0.26, cy - hw * 0.48 + wb, hw * 0.12, hw * 0.07, -0.3, 0, TAU); ctx.fill();
      var cr = hw * 1.2;
      // droplets arcing out and falling on both sides
      var ND = 8;
      for (i = 0; i < ND; i++) {
        var p = (t * 1.4 + i / ND) % 1, side = i % 2 ? 1 : -1, sp = 0.8 + 0.4 * ((i * 0.41) % 1);
        var dx = side * (cr * 0.6 + p * w * 1.05 * sp), dy = cy - hw * 0.3 + w * (-1.1 * p + 2.2 * p * p) * sp;
        var dr = w * (0.07 - 0.025 * p);
        ctx.fillStyle = TA(i % 3 ? WATER.light : WATER.foam, 0.95 * (1 - p * p));
        ctx.strokeStyle = TA(WATER.deep, 0.6 * (1 - p * p)); ctx.lineWidth = Math.max(0.8, w * 0.02);
        ctx.beginPath();   // a teardrop pointing along its motion
        ctx.moveTo(dx, dy - dr * 1.6); ctx.quadraticCurveTo(dx + dr, dy - dr * 0.2, dx, dy + dr); ctx.quadraticCurveTo(dx - dr, dy - dr * 0.2, dx, dy - dr * 1.6);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }

  // ================================================================ FLYING CARPET (drawShelf) + carpetY
  var RUG = { field: '#7E4E63', fieldDk: '#5E3549', edge: '#4E2B3C', border: '#F1E3C6', ochre: '#C8A15A', teal: '#6E9A9A', tassel: '#EFE0C0' };
  function carpetGeom(shelf) {
    var x = +shelf.x || 0, w = +shelf.w || 0, h = +shelf.h || 0, slots = shelf.slots || [], y;
    if (slots.length) { y = 0; for (var i = 0; i < slots.length; i++) y += +slots[i].y || 0; y /= slots.length; }
    else y = (+shelf.y || 0) + h - 30 * Math.max(0.6, Math.min(1.4, h / 92));
    var fr = Math.max(7, Math.min(16, h * 0.13));
    return { x0: x + fr, x1: x + w - fr, y: y, th: Math.max(10, h * 0.28), fringe: fr };
  }
  function carpetY(shelf, x, opt) {
    if (!shelf) return 0;
    opt = opt || {};
    var t = tOf(opt), rp = clamp01(opt.ripple), u = (x - (+shelf.x || 0)) / Math.max(1, +shelf.w || 1);
    return 3.2 * Math.sin(u * 7.2 - t * 1.7) + 0.9 * Math.sin(u * 15.5 + t * 1.1 + 1) + 10 * rp * Math.sin(u * 11 - t * 6.5);
  }
  function drawShelf(ctx, shelf, opt) {
    if (!shelf) return;
    opt = opt || {};
    var w = +shelf.w || 0, h = +shelf.h || 0;
    if (!(w > 0) || !(h > 0)) return;
    var al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (al <= 0.01) return;
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'scene';
    var t = tOf(opt), G = carpetGeom(shelf), th = G.th, n = Math.max(0, +opt.n || 0), flash = clamp01(opt.glow), ro = { t: t, ripple: opt.ripple };
    var N = Math.max(24, Math.min(90, Math.round((G.x1 - G.x0) / 12))), X = [], O = [], i;
    for (i = 0; i <= N; i++) { var xx = G.x0 + (G.x1 - G.x0) * i / N; X.push(xx); O.push(carpetY(shelf, xx, ro)); }
    function off(x) { return carpetY(shelf, x, ro); }
    function strip(a, b) {   // a band between fractions a..b of the thickness, following the wave
      ctx.beginPath();
      for (var i = 0; i <= N; i++) { var y = G.y + O[i] + a * th; if (i) ctx.lineTo(X[i], y); else ctx.moveTo(X[i], y); }
      for (i = N; i >= 0; i--) ctx.lineTo(X[i], G.y + O[i] + b * th);
      ctx.closePath();
    }
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // fringe (tassels) at both ends, swaying
    for (var e = 0; e < 2; e++) {
      var ex = e ? G.x1 : G.x0, dir = e ? 1 : -1, eo = off(ex);
      for (var k = 0; k < 6; k++) {
        var fy = G.y + eo + th * (0.12 + 0.76 * k / 5), sw = Math.sin(t * 3 + k * 0.9 + e) * 1.6;
        ctx.strokeStyle = T(mix(RUG.tassel, RUG.ochre, 0.35)); ctx.lineWidth = Math.max(1.6, th * 0.09);
        ctx.beginPath(); ctx.moveTo(ex, fy); ctx.quadraticCurveTo(ex + dir * G.fringe * 0.5, fy + sw, ex + dir * G.fringe * 0.92, fy + sw * 1.6 + 1); ctx.stroke();
        ctx.strokeStyle = T(RUG.tassel); ctx.lineWidth = Math.max(0.9, th * 0.05);
        ctx.beginPath(); ctx.moveTo(ex, fy - 0.4); ctx.quadraticCurveTo(ex + dir * G.fringe * 0.5, fy + sw - 0.4, ex + dir * G.fringe * 0.9, fy + sw * 1.6 + 0.6); ctx.stroke();
      }
    }
    if (flash > 0) { strip(-0.15, 1.15); ctx.strokeStyle = 'rgba(255,214,110,' + (0.6 * flash).toFixed(3) + ')'; ctx.lineWidth = 8; ctx.stroke(); }
    // field + binding
    strip(0, 1); ctx.fillStyle = T(RUG.field); ctx.fill();
    ctx.strokeStyle = T(RUG.edge); ctx.lineWidth = 2.4; ctx.stroke();
    // cream borders top and bottom, with little plum teeth
    strip(0.1, 0.23); ctx.fillStyle = T(RUG.border); ctx.fill();
    strip(0.77, 0.9); ctx.fill();
    var tooth = Math.max(7, th * 0.55), tw = tooth * 0.36;
    ctx.fillStyle = TA(RUG.field, 0.85); ctx.beginPath();
    for (var tx = G.x0 + tooth * 0.6; tx < G.x1 - tooth * 0.3; tx += tooth) {
      var to = off(tx);
      ctx.moveTo(tx - tw, G.y + to + 0.23 * th); ctx.lineTo(tx, G.y + to + 0.14 * th); ctx.lineTo(tx + tw, G.y + to + 0.23 * th);
      ctx.moveTo(tx - tw, G.y + to + 0.77 * th); ctx.lineTo(tx, G.y + to + 0.86 * th); ctx.lineTo(tx + tw, G.y + to + 0.77 * th);
    }
    ctx.fill();
    // thin ochre lines inside the borders
    ctx.strokeStyle = TA(RUG.ochre, 0.9); ctx.lineWidth = Math.max(1, th * 0.04);
    [0.29, 0.71].forEach(function (f) { ctx.beginPath(); for (var i = 0; i <= N; i++) { var y = G.y + O[i] + f * th; if (i) ctx.lineTo(X[i], y); else ctx.moveTo(X[i], y); } ctx.stroke(); });
    // diamond medallions in the field: ochre / teal-grey, each with a plum heart and a cream dot
    var step = Math.max(th * 1.15, 18), dw = th * 0.38, dh = th * 0.17, ci = 0;
    for (var dx = G.x0 + step * 0.7; dx < G.x1 - step * 0.4; dx += step, ci++) {
      var dy = G.y + off(dx) + 0.5 * th;
      ctx.fillStyle = T(ci % 2 ? RUG.teal : RUG.ochre);
      ctx.beginPath(); ctx.moveTo(dx - dw, dy); ctx.lineTo(dx, dy - dh); ctx.lineTo(dx + dw, dy); ctx.lineTo(dx, dy + dh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = T(RUG.fieldDk);
      ctx.beginPath(); ctx.moveTo(dx - dw * 0.45, dy); ctx.lineTo(dx, dy - dh * 0.5); ctx.lineTo(dx + dw * 0.45, dy); ctx.lineTo(dx, dy + dh * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = T(RUG.border); ctx.beginPath(); circ(ctx, dx, dy, Math.max(0.9, th * 0.04)); ctx.fill();
      // little hooks between medallions
      var hx = dx + step / 2; if (hx < G.x1 - 4) { var hy = G.y + off(hx) + 0.5 * th; ctx.fillStyle = TA(RUG.border, 0.75); ctx.beginPath(); circ(ctx, hx, hy - dh * 0.5, Math.max(0.8, th * 0.03)); circ(ctx, hx, hy + dh * 0.5, Math.max(0.8, th * 0.03)); ctx.fill(); }
    }
    // folds: slices darker / lighter by the wave slope → the rug looks soft and waving
    for (i = 0; i < N; i++) {
      var sl = (O[i + 1] - O[i]) / Math.max(1, X[i + 1] - X[i]), a = Math.min(0.22, Math.abs(sl) * 1.6);
      if (a < 0.02) continue;
      ctx.fillStyle = sl > 0 ? 'rgba(40,10,30,' + a.toFixed(3) + ')' : 'rgba(255,244,225,' + (a * 0.6).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(X[i], G.y + O[i]); ctx.lineTo(X[i + 1], G.y + O[i + 1]); ctx.lineTo(X[i + 1], G.y + O[i + 1] + th); ctx.lineTo(X[i], G.y + O[i] + th); ctx.closePath(); ctx.fill();
    }
    // the top surface lip (where the finds sit)
    ctx.strokeStyle = night > 0.5 ? 'rgba(228,220,239,0.7)' : 'rgba(255,248,232,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); for (i = 0; i <= N; i++) { if (i) ctx.lineTo(X[i], G.y + O[i] + 1.2); else ctx.moveTo(X[i], G.y + O[i] + 1.2); } ctx.stroke();
    // empty slots: a tiny embroidered ochre diamond on the top border
    var slots = shelf.slots || [];
    if (opt.slots !== false) {
      for (i = Math.floor(n); i < slots.length; i++) {
        var s = slots[i], so = off(s.x), md = Math.max(2.5, th * 0.08);
        ctx.fillStyle = TA(RUG.ochre, 0.95);
        ctx.beginPath(); ctx.moveTo(s.x - md * 1.4, G.y + so + 0.165 * th); ctx.lineTo(s.x, G.y + so + 0.165 * th - md * 0.7); ctx.lineTo(s.x + md * 1.4, G.y + so + 0.165 * th); ctx.lineTo(s.x, G.y + so + 0.165 * th + md * 0.7); ctx.closePath(); ctx.fill();
      }
    }
    // twinkles for the finds so far, hovering over the carpet
    var tw2 = Math.min(12, Math.floor(n));
    for (i = 0; i < tw2; i++) {
      var sx = slots[i] ? slots[i].x + ((i * 0.37) % 1 - 0.5) * 30 : G.x0 + (G.x1 - G.x0) * ((i * 0.618 + 0.1) % 1);
      var tws = 0.5 + 0.5 * Math.sin(t * 3.4 + i * 2.1);
      ctx.fillStyle = 'rgba(255,240,190,' + (0.85 * tws).toFixed(3) + ')';
      sparkleStar(ctx, sx, G.y + off(sx) - 6 - 8 * ((i * 0.53) % 1), 2 + 3 * tws, i);
    }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }

  // ================================================================ ICONS
  function fitThing(ctx, thing, size, frac, opt) {
    var b = thingBox(thing, 100), s = size * frac * 100 / Math.max(b.w, b.h);
    ctx.save(); ctx.translate(0, -(b.top + b.bottom) / 2 * s / 100); drawThing(ctx, thing, s, opt || { time: 0 }); ctx.restore();
  }
  function drawIcon(ctx, thing, size) {
    if (!thing) return;
    var s = size || 100, c;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    try {
      switch (ALIAS[thing.kind] || thing.kind) {
        case 'blob':
          c = pal(thing.color) || pal('#DDD0BB');
          ctx.beginPath();
          ctx.moveTo(-s * 0.36, s * 0.1);
          ctx.bezierCurveTo(-s * 0.42, -s * 0.28, -s * 0.1, -s * 0.4, s * 0.04, -s * 0.36);
          ctx.bezierCurveTo(s * 0.34, -s * 0.34, s * 0.44, -s * 0.08, s * 0.36, s * 0.14);
          ctx.bezierCurveTo(s * 0.3, s * 0.3, s * 0.18, s * 0.2, s * 0.14, s * 0.32);
          ctx.bezierCurveTo(s * 0.1, s * 0.42, -s * 0.02, s * 0.42, -s * 0.04, s * 0.3);
          ctx.bezierCurveTo(-s * 0.08, s * 0.22, -s * 0.3, s * 0.32, -s * 0.36, s * 0.1);
          ctx.closePath();
          ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(2, s * 0.04); ctx.strokeStyle = lineOf(c); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-s * 0.14, -s * 0.18, s * 0.1, s * 0.05, -0.4, 0, TAU); ctx.fill();
          break;
        case 'bucket': case 'tile': case 'toy': case 'shell': case 'tablet':
          fitThing(ctx, Object.assign({}, thing, { kind: ALIAS[thing.kind] || thing.kind }), s, (ALIAS[thing.kind] || thing.kind) === 'tile' ? 0.84 : 0.88);
          break;
        case 'number': case 'letter':
          fitThing(ctx, { kind: 'tablet', text: thing.kind === 'number' ? thing.n : thing.text, textMid: true }, s, 0.88);
          break;
        case 'dots': {   // n shells standing in a tidy grid (rows of ≤ 5), as big as the cells allow
          var n = Math.max(0, Math.min(20, thing.n | 0)), per = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 5;
          var rows = Math.ceil(n / Math.max(1, per)), cw = s * 0.92 / Math.max(per, 1), chh = s * 0.92 / Math.max(rows, 1);
          var bs = Math.min(chh * 0.9, cw * 1.0, s * 0.56);
          for (var i = 0; i < n; i++) {
            var row = Math.floor(i / per), inRow = Math.min(per, n - row * per), col = i - row * per;
            var x = (col - (inRow - 1) / 2) * cw, y = (row - (rows - 1) / 2) * chh;
            ctx.save(); ctx.translate(x, y + bs / 2); drawThing(ctx, { kind: 'shell' }, bs, { time: 0 }); ctx.restore();
          }
          break;
        }
        case 'size': {
          // {kind:'size', size:'big'|'small', of:'shell'|'bucket'|'toy'|'tile', color?, animal?} — big and small share the bottom line
          var small = thing.size === 'small', of0 = thing.of || thing.what || 'shell', of = ALIAS[of0] || of0;
          if (of !== 'bucket' && of !== 'toy' && of !== 'tile') of = 'shell';
          var inner = { kind: of, color: thing.color || (of === 'bucket' ? 'red' : of === 'tile' ? 'blue' : undefined), animal: thing.animal || 'camel', shape: thing.shape || 'circle' };
          var ib = thingBox(inner, 100), fit = Math.min(1, 100 / ib.w);
          var hh = s * (small ? 0.5 : 0.88) * fit;
          ctx.save(); ctx.translate(0, s * 0.44); drawThing(ctx, inner, hh, { time: 0 }); ctx.restore();
          break;
        }
        default: break;
      }
    } finally { ctx.restore(); }
  }

  // ================================================================ GHOST HAND
  function drawGhostHand(ctx, size, t, opt) {
    opt = opt || {};
    var s = +size || 110, F = '#FFF8EC', L = '#B49470', SH = '#EBDCC4', EDGE = '#5A4630';
    var ph = (((+t || 0) % 1) + 1) % 1, rub = !!opt.rub;
    var press = rub ? 0.4 : ph < 0.18 ? 1 - ph / 0.18 : ph > 0.85 ? (ph - 0.85) / 0.15 : 0;
    ctx.save();
    if (rub) {
      // a circular swirl arrow around the fingertip (rotating), and the hand circles a little with it
      var rot = ph * TAU, R = s * 0.26;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(90,60,30,0.45)'; ctx.lineWidth = s * 0.06;
      ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.62, 0, rot, rot + TAU * 0.78); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = s * 0.038;
      ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.62, 0, rot, rot + TAU * 0.78); ctx.stroke();
      var ea = rot + TAU * 0.78, ex = Math.cos(ea) * R, ey = Math.sin(ea) * R * 0.62;
      var tx = -Math.sin(ea) * R, ty = Math.cos(ea) * R * 0.62, tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      var ah = s * 0.1;
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = 'rgba(90,60,30,0.45)'; ctx.lineWidth = s * 0.018;
      ctx.beginPath(); ctx.moveTo(ex + tx * ah, ey + ty * ah); ctx.lineTo(ex - ty * ah * 0.7, ey + tx * ah * 0.7); ctx.lineTo(ex + ty * ah * 0.7, ey - tx * ah * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.translate(Math.cos(rot) * s * 0.05, Math.sin(rot) * s * 0.03);
    } else if (ph < 0.3) {
      var q = ph / 0.3;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.08 + 0.22 * q), 0, TAU); ctx.stroke();
    }
    ctx.translate(0, s * 0.05 * (1 - press));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand() {
      ctx.beginPath();
      rr(ctx, -s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rr(ctx, -s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      ctx.moveTo(-s * 0.2, s * 0.5);
      ctx.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, TAU);
    }
    ctx.globalAlpha *= 0.95;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.restore();
    hand(); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = SH; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(-s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0, 0, TAU); ctx.fill();
    // cuff: a woven straw cuff with Sasa's brown hat band
    ctx.fillStyle = '#E8D5A3'; ctx.strokeStyle = '#B59B62'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); rr(ctx, -s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.fillStyle = '#8E5B3A'; ctx.fillRect(-s * 0.22, s * 0.815, s * 0.4, s * 0.04);
    ctx.strokeStyle = 'rgba(181,155,98,0.8)'; ctx.lineWidth = Math.max(1, s * 0.014);
    ctx.beginPath(); for (var r = -0.18; r <= 0.16; r += 0.06) { ctx.moveTo(s * r, s * 0.78); ctx.lineTo(s * (r + 0.03), s * 0.81); ctx.moveTo(s * r, s * 0.86); ctx.lineTo(s * (r + 0.03), s * 0.89); } ctx.stroke();
    ctx.restore();
  }

  FO.DigArt = {
    drawThing: drawThing, thingBox: thingBox, drawMound: drawMound, drawHoleBack: drawHoleBack, moundGeom: moundGeom, clipBuried: clipBuried,
    moundSurface: moundSurface, drawShovel: drawShovel, drawWhirlwind: drawShovel, drawPaw: drawShovel, drawSandBit: drawSandBit, drawSnowBit: drawSandBit,
    drawFountain: drawFountain, fountainW: fountainW,
    drawShelf: drawShelf, drawCarpet: drawShelf, drawAurora: drawShelf, carpetY: carpetY, carpetGeom: carpetGeom,
    drawIcon: drawIcon, drawGhostHand: drawGhostHand, pal: pal, PALETTE: FALLBACK_PALETTE,
    SAND: SAND, SNOW: SAND, SAND_N: SAND_N, WATER: WATER, PLANT: PLANT, SHELL: SHELL, RUG: RUG, FONT: FONT, SHAPE_BOX: SHAPE_BOX, TOY_W: TOY_W,
    KINDS: ['bucket', 'tile', 'shell', 'toy', 'tablet'], SHAPES: Object.keys(SHAPE_B), ANIMALS: Object.keys(TOY), clearCache: clearCache
  };
})(typeof window !== 'undefined' ? (window.FO = window.FO || {}) : (global.FO = global.FO || {}));
