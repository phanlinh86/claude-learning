/* Lala's Little Digger — KD.DigArt (character artist B), DESIGN §3 / §4.2. Everything here is drawn by code on a 2D canvas.
 *
 *   drawThing(ctx, thing, size, opt)   origin = BOTTOM CENTRE, size = the thing's height (px). thing = { kind, color?, shape?,
 *       animal?, text?, n? }; kind mug | badge | cone | toy | sign (any other kind draws a harmless little sand clod).
 *       Old names still draw: bucket/hat → mug, tile/gem → badge, shell/fish → cone, tablet → sign; old desert animals map to
 *       forest ones (camel → deer, tortoise → beaver, lizard → fox, cat → raccoon, goat → bear).
 *       opt = { wob px, glow 0..1, dim 0..1, night 0..1, time s, shadow bool (contact shadow) }
 *   thingBox(thing, size) → { w, h, top, bottom }     visible box (origin = bottom centre; top < 0). Every kind is exactly
 *       `size` tall except badge rect / square (see SHAPE_BOX).
 *   drawMound(ctx, mound, opt)          the FRONT of a lakeshore sand mound, origin = mound bottom centre (draw it AFTER the
 *                                       thing); opt.oasis 0..1 = GROW in the open hole (0.3 moss, 0.6 pine sapling,
 *                                       1 + mushrooms and grass)
 *   drawHoleBack(ctx, mound, opt)       the back of the hole + back sand ring (draw it BEFORE the thing; no-op at dig ≤ 0.3)
 *       mound = { w, h0, dig 0..1, id? }  opt = { glow 0..1, wob px, pop 0..1+, night 0..1, sparkle 0..1, oasis 0..1, time s }
 *   moundGeom(mound) → { pileTop, hole:{ cx, cy, rx, ry } | null, lipY }   (relative to the mound origin; same as the base)
 *   moundSurface(mound, x) → y of the front sand surface at x (relative; ≤ 0 is above the ground)
 *   clipBuried(ctx, mound, opt)        optional clip for a buried thing (alternative to the rect clip)
 *   drawDigger(ctx, d, opt)             THE WOODEN TOY DIGGER, origin = the ground point under the middle of its wheels.
 *       d = { size (px: body + cab height; length ≈ 1.22 size), face ±1 (1 = arm reaches RIGHT), tilt rad (+ = nose up, about
 *       the rear axle), bounce px (body lift above the axles), wheel rad, reachX, reachY (bucket tip target relative to the
 *       origin, px), curl 0..1 (0 = bucket teeth down to dig, 1 = curled up carrying), load 0..1, wheelie 0..1 (+0.35 rad nose
 *       up) }   opt = { night 0..1, t s, alpha 0..1, honk 0..1 }
 *   diggerArm(d) → { pivot, elbow, wrist, tip, seat, reach, pitch }  all {x, y} relative to the origin (face applied);
 *       tip = where the bucket teeth really are (the clamped reach), seat = roof-top point where Lala sits, reach = true if
 *       the target was reached. The arm is a 2-link IK (boom 0.62 size from the cab-top pivot, stick 0.55 size) + a bucket
 *       (0.26 size) whose angle is set by curl alone (world frame), elbow always on the counter-clockwise side (face 1) so
 *       it is continuous.
 *   diggerRest(size, face) → { reachX, reachY, curl }   the folded "parked / driving" pose
 *   DIGGER = geometry constants (fractions of size).
 *   drawShovel(ctx, angle, size, opt)   no-op (kept for old callers)
 *   drawSandBit(ctx, r, rot, opt)       one dumped SAND clod, origin = centre; opt { night, alpha, seed }
 *   drawFountain(ctx, h, t, opt)        a soft golden "ta-da" sparkle ring, origin = centre, radius ∝ h; opt { alpha, night }
 *   drawShelf(ctx, shelf, opt)          the CAMP BUNTING in box layout.shelf; opt { t s, n finds, ripple 0..1, night 0..1,
 *                                       alpha 0..1, glow 0..1 (flash on a new find), slots bool (pegs at empty slots) }
 *   carpetY(shelf, x, opt) → px         the rope's offset at x (sag + sway) — add it to a slot's y: a find drawn with its
 *                                       BOTTOM at slot.y + carpetY hangs from the peg on the rope. opt { t, ripple }
 *   carpetGeom(shelf) → { x0, x1, y, th, fringe, peg, size }   rope rest line y (= slot y − size − peg), rope ends x0 / x1
 *   ropeY(shelf, x, opt) → absolute y of the rope at x;  swingOf(shelf, x, opt) → a small pendulum angle (rad) for a find
 *   drawIcon(ctx, thing, size)          centred in a size × size box: mug {color} | blob {color} | badge {shape,color} |
 *                                       toy {animal} | cone | sign {text} | number {n} | letter {text} | dots {n} (n pinecones) |
 *                                       size {size:'big'|'small', of:'cone'|'mug'|'toy'|'badge', color?, animal?}
 *   drawGhostHand(ctx, size, t, opt)    friendly pointing hand, origin = fingertip (finger points UP), t = 0..1 tap phase;
 *                                       opt.rub → a circular swirl arrow around the fingertip
 *   Helpers: pal(color), PALETTE, SAND (+ SNOW alias), SAND_N, PLANT, CONE, WOOD, FONT, SHAPE_BOX, TOY_W, clearCache().
 * Node-safe at load (no DOM). Path2D objects are cached per key; without Path2D (node tests) paths are rebuilt on the ctx.
 * Internal drawing of things is in a 100-unit box (y −100 … 0) scaled by size / 100.
 */
(function (KD) {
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
  // lakeshore sand (DESIGN §3): mound, shade, outline, highlight, ripple lines, hole top → deep, pebbles, clods; night = moonlit
  var SAND = { base: '#E9D8B4', shade: '#CDB68A', line: '#9C845C', hi: '#F7EEDA', ripple: '#DCC79C', hole: '#B9976A', holeDeep: '#7E6244', dot: '#B9B2A6', bit: '#E2CCA0', bitDk: '#C4A878', needle: '#7D8B5E' };
  var SAND_N = { base: '#A9A6BE', shade: '#8D89A6', line: '#635F80', hi: '#DCD8EC', ripple: '#9A96B2', hole: '#7F7A99', holeDeep: '#4A4666', dot: '#8C899F', bit: '#A4A0B9', bitDk: '#86829E', needle: '#5E6A68' };
  // the grow (sapling / moss / mushrooms): muted pine greens, never answer green
  var PLANT = { lt: '#5F8A5A', dk: '#3F6B45', line: '#2E4E35', hi: '#86AD78', trunk: '#8A6143', trunkDk: '#5E4030', moss: '#6E8F55', mossDk: '#4F6E40', soil: '#7A5E44', soilDk: '#5A4332', cap: '#F1E2C8', capDk: '#D9C3A0', spot: '#B98D6A', stem: '#F6EEDD' };
  var CONE = { base: '#9B6B43', tip: '#C79A6B', line: '#5E3E24', shade: '#7E5434', hi: '#E2BE90' };
  // the wooden toy digger (DESIGN §3)
  var WOOD = { base: '#E2BF8A', shade: '#C49A63', line: '#7E5A36', grain: '#B88B55', hi: '#F4DDB4', glass: '#CFE6EA', glassHi: '#FFFFFF', teal: '#6E9A9A', tealDk: '#4B7272', tealLt: '#9DC0BE',
    wheel: '#5B4030', wheelDk: '#3E2A1F', hub: '#F1E3C6', flag: '#C98E8E', flagDk: '#9E6464', lamp: '#FFF1C2', lampDk: '#C9A46A' };
  var SIGN = { base: '#D7B07A', line: '#7E5A36', shade: '#BF955D', ink: '#4A3020', grain: '#B78C57', hi: '#F0D6A8', post: '#B58A58', postDk: '#8E6840' };
  var FLAGS = ['#F1E3C6', '#7FA3A3', '#C9A1A1', '#D9C9A3'];
  var ROPE = { base: '#B89A6E', line: '#7E5A36', hi: '#E2CCA4', peg: '#D9B98A', pegDk: '#8E6A42', pin: '#6E9A9A' };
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
  function hiN() { return tMode === 'thing' ? 0 : tMode === 'actor' ? night * 0.5 : night; }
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
      v = n ? mix(hex, NIGHT, (tMode === 'thing' ? 0.12 : tMode === 'actor' ? 0.26 : 0.42) * n / 20) : hex;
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
    var P = KD.PALETTE || FALLBACK_PALETTE, p = (P && P[c]) || FALLBACK_PALETTE[c];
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

  // ================================================================ MUG (an enamel camping mug: rim + handle + top of the body peek)
  // rolled rim −100 … −88, straight body −90 … 0 (x −34 … 28), a big round handle on the right out to x 45
  function mugBodyB(p) {
    p.moveTo(-34, -90); p.lineTo(28, -90); p.lineTo(27, -8); p.quadraticCurveTo(26.5, 0, 18, 0);
    p.lineTo(-24, 0); p.quadraticCurveTo(-32.5, 0, -33, -8); p.closePath();
  }
  function mugRimB(p) { rr(p, -38, -100, 70, 13, 6.5); }
  function mugHandleB(p) {   // a thick round loop (outer − inner, even-odd)
    p.moveTo(26, -80); p.bezierCurveTo(54, -82, 56, -36, 26, -34); p.lineTo(26, -45);
    p.bezierCurveTo(42, -47, 42, -70, 26, -69); p.closePath();
  }
  function drawMug(ctx, c) {
    var line = lineOf(c), shade = shadeOf(c), i;
    // handle (behind the body edge)
    celFill(ctx, 'mug:handle', mugHandleB, c.base, shade, 34, -74, 12, -2, -2);
    strokeK(ctx, 'mug:handle', mugHandleB, T(line), LW);
    ctx.strokeStyle = TA(c.light, 0.7 * (1 - 0.3 * hiN())); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(32, -76); ctx.bezierCurveTo(44, -76, 48, -64, 47, -56); ctx.stroke();
    // body: base colour, shade band on the right, a soft highlight stripe on the left
    celFill(ctx, 'mug:body', mugBodyB, c.base, shade, -18, -62, 28, -7, -2);
    ctx.save(); clipK(ctx, 'mug:body', mugBodyB);
    // enamel speckles (tiny cream dots) — deterministic
    ctx.fillStyle = TA('#FFFDF6', 0.85 * (1 - 0.3 * hiN())); ctx.beginPath();
    var SP = [[-22, -72], [-8, -80], [10, -70], [20, -78], [-26, -46], [-12, -54], [4, -40], [18, -50], [-20, -22], [-4, -28], [12, -18], [22, -30], [-28, -10], [0, -8], [16, -62], [-16, -36]];
    for (i = 0; i < SP.length; i++) circ(ctx, SP[i][0], SP[i][1], i % 3 ? 1.1 : 1.6);
    ctx.fill();
    // a dark foot band at the bottom (enamel edge) + a light rim shadow line under the rim
    ctx.fillStyle = TA(c.dark, 0.55); ctx.fillRect(-40, -7, 80, 8);
    ctx.fillStyle = TA(c.dark, 0.25); ctx.fillRect(-40, -88, 80, 4);
    ctx.restore();
    strokeK(ctx, 'mug:body', mugBodyB, T(line), LW);
    // rolled rim: a light (white-ish enamel) band with the dark opening at the top + a small chip showing dark metal
    var rimC = mix(c.light, '#FFFFFF', 0.35);
    celFill(ctx, 'mug:rim', mugRimB, rimC, mix(c.light, c.base, 0.35), -22, -98, 12, -2, -2.5);
    ctx.save(); clipK(ctx, 'mug:rim', mugRimB);
    ctx.fillStyle = TA(mix(c.dark, '#2A1E18', 0.4), 0.9); ctx.beginPath(); ctx.ellipse(-3, -100.5, 31, 4.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TA('#FFFFFF', 0.5 * (1 - 0.5 * hiN())); ctx.fillRect(-32, -93.5, 50, 2.2);
    ctx.restore();
    strokeK(ctx, 'mug:rim', mugRimB, T(line), LW * 0.9);
    // the chip (dark metal showing through the enamel), on the rim's right
    ctx.fillStyle = T('#3E3A42'); ctx.beginPath(); ctx.moveTo(14, -97); ctx.quadraticCurveTo(19, -99, 21, -95); ctx.quadraticCurveTo(18, -91.5, 14.5, -93.5); ctx.closePath(); ctx.fill();
    shinyDot(ctx, -22, -58, 4, 15, 0.05, 0.5);
    shinyDot(ctx, -26, -95, 4.5, 1.6, 0, 0.75);
  }

  // ================================================================ BADGES (chunky camp scout badges in the 8 shapes)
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
  var KHAKI = { base: '#C9B48A', dark: '#8A7650', light: '#EDE2C8' };   // a badge without a colour: plain khaki cloth
  var STITCH = '#F6EBD3';
  // glossy highlight spot + pine-motif centre / scale per shape (in the 100 box)
  var BADGE_HI = { triangle: [-10, -66], diamond: [-13, -72], star: [-8, -72], heart: [-30, -80], rect: [-44, -70], oval: [-14, -80], square: [-28, -76], circle: [-24, -78] };
  var BADGE_MOTIF = { triangle: [0, -32, 0.62], diamond: [0, -56, 0.72], star: [0, -46, 0.66], heart: [0, -56, 0.8], rect: [0, -44, 0.9], oval: [0, -50, 0.82], square: [0, -48, 1], circle: [0, -50, 1] };
  function pineMotif(ctx, x, y, k, col, colDk) {   // a tiny embroidered pine tree (3 tiers + trunk), ~ 30 × 34 at k = 1
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.fillStyle = T(colDk); ctx.fillRect(-2.2, 8, 4.4, 7);
    ctx.fillStyle = T(col); ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(8, -6); ctx.lineTo(4, -6); ctx.lineTo(11, 3); ctx.lineTo(6, 3); ctx.lineTo(13, 11);
    ctx.lineTo(-13, 11); ctx.lineTo(-6, 3); ctx.lineTo(-11, 3); ctx.lineTo(-4, -6); ctx.lineTo(-8, -6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = TA(colDk, 0.5); ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
  function drawBadge(ctx, shape, c) {
    var b = SHAPE_B[shape] || SHAPE_B.circle, bx = SHAPE_BOX[shape] || SHAPE_BOX.circle, key = 'badge:' + (SHAPE_B[shape] ? shape : 'circle');
    c = c || KHAKI;
    var cx = bx.c[0], cy = bx.c[1], line = lineOf(c);
    // a thin darker cloth edge (the merrowed border) under the face
    celFill(ctx, key, b, c.base, mix(c.base, c.dark, 0.4), -bx.w * 0.2, -bx.h * 0.72, bx.h * 0.32, -4, -4);
    ctx.save(); clipK(ctx, key, b);
    // raised merrowed border: a darker band just inside the outline
    strokeK(ctx, key, b, T(mix(c.base, c.dark, 0.55)), 12);
    // stitched cream border (dashes) inset
    var k = 0.84;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
    if (ctx.setLineDash) ctx.setLineDash([5.5 / k, 4 / k]);
    strokeK(ctx, key, b, T(STITCH), 2.8 / k);
    if (ctx.setLineDash) ctx.setLineDash([]);
    ctx.restore();
    // twill texture: faint diagonal lines
    ctx.strokeStyle = TA(c.dark, 0.1); ctx.lineWidth = 1.2; ctx.beginPath();
    for (var d = -140; d < 140; d += 7) { ctx.moveTo(d, 0); ctx.lineTo(d + 100, -100); }
    ctx.stroke();
    // embroidered pine-tree motif in a lighter tone
    var M = BADGE_MOTIF[shape] || BADGE_MOTIF.circle;
    pineMotif(ctx, M[0], M[1], M[2], mix(c.light, '#FFFFFF', 0.15), mix(c.base, c.dark, 0.25));
    // glossy highlight upper-left
    var H = BADGE_HI[shape] || [-bx.w * 0.22, -bx.h * 0.74];
    shinyDot(ctx, H[0], H[1], 9, 3.6, -0.7, 0.7);
    shinyDot(ctx, H[0] + 10, H[1] - 6, 2.4, 2.4, 0, 0.8);
    ctx.restore();
    strokeK(ctx, key, b, T(line), LW);
  }

  // ================================================================ PINECONE (a happy pinecone standing up, for counting + size)
  function coneB(p) {   // a plump pinecone: round belly low, tapering to a soft point at the top (y −93), stem above to −100
    p.moveTo(0, -93); p.bezierCurveTo(13, -93, 33, -68, 34, -40); p.bezierCurveTo(35, -14, 20, 0, 0, 0);
    p.bezierCurveTo(-20, 0, -35, -14, -34, -40); p.bezierCurveTo(-33, -68, -13, -93, 0, -93); p.closePath();
  }
  function coneHalf(y) {   // half width of the cone at y (approx. of coneB)
    var u = (-y) / 93; if (u <= 0 || u >= 1) return 0;
    return 34.5 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8);
  }
  var CONE_SCALES = (function () {   // rows of scallop scales from the TOP down (lower rows overlap the ones above)
    var a = [], rows = 7;
    for (var r = 0; r < rows; r++) {
      var y = -84 + r * 12.6, hw = coneHalf(y + 2) + 3, n = Math.max(1, Math.round(hw * 2 / 15)), sw = (2 * hw) / n;
      for (var i = 0; i <= n; i++) {
        var x = -hw + sw * (i + (r % 2 ? 0 : 0.5));
        if (x > hw + 2) continue;
        a.push([x, y, sw * 0.58, r]);
      }
    }
    return a;
  })();
  function drawCone(ctx) {
    var C = CONE, i;
    // stem + a tiny needle sprig
    ctx.lineCap = 'round';
    ctx.strokeStyle = T(C.line); ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(0, -90); ctx.quadraticCurveTo(1, -96, 4, -100); ctx.stroke();
    ctx.strokeStyle = T(C.shade); ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(0, -90); ctx.quadraticCurveTo(1, -96, 4, -100); ctx.stroke();
    ctx.strokeStyle = T(PLANT.dk); ctx.lineWidth = 2; ctx.beginPath();
    for (i = 0; i < 5; i++) { var an = -2.5 + i * 0.34; ctx.moveTo(3, -97); ctx.lineTo(3 + Math.cos(an) * 12, -97 + Math.sin(an) * 12); }
    ctx.stroke();
    fillK(ctx, 'cone', coneB, T(C.line));
    ctx.save(); clipK(ctx, 'cone', coneB);
    // scallop scales: dark gap behind, warm brown scale, a lighter rounded tip at the bottom edge
    ctx.fillStyle = T(C.shade); ctx.fillRect(-40, -100, 80, 100);
    for (i = CONE_SCALES.length - 1; i >= 0; i--) {   // bottom rows first: each upper scale's round lip overlaps the row below
      var s = CONE_SCALES[i], x = s[0], y = s[1], w = s[2], body = s[3] % 2 ? C.base : mix(C.base, C.shade, 0.25);
      ctx.beginPath(); ctx.moveTo(x - w, y - 12); ctx.lineTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.95, y + w * 0.9, x, y + w * 0.95); ctx.quadraticCurveTo(x + w * 0.95, y + w * 0.9, x + w, y); ctx.lineTo(x + w, y - 12); ctx.closePath();
      ctx.fillStyle = T(body); ctx.fill();
      ctx.fillStyle = T(C.tip); ctx.beginPath(); ctx.ellipse(x, y + w * 0.52, w * 0.66, w * 0.34, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = TA(C.hi, 0.7); ctx.beginPath(); ctx.ellipse(x - w * 0.2, y + w * 0.42, w * 0.28, w * 0.12, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = T(C.line); ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.95, y + w * 0.9, x, y + w * 0.95); ctx.quadraticCurveTo(x + w * 0.95, y + w * 0.9, x + w, y); ctx.stroke();
    }
    // side shade (right) + soft light (upper left)
    ctx.fillStyle = TA(C.line, 0.22); ctx.beginPath(); ctx.ellipse(30, -36, 18, 50, 0, 0, TAU); ctx.fill();
    ctx.restore();
    strokeK(ctx, 'cone', coneB, T(C.line), LW);
    // a happy face: big eyes with white rings so it reads at counting size
    ctx.fillStyle = TA('#FFF4E0', 0.95); ctx.beginPath(); circ(ctx, -9, -42, 6); circ(ctx, 9, -42, 6); ctx.fill();
    eye(ctx, -9, -42, 4.3); eye(ctx, 9, -42, 4.3);
    cheek(ctx, -16, -33, 3.6); cheek(ctx, 16, -33, 3.6);
    ctx.fillStyle = TA('#FFF4E0', 0.95); ctx.beginPath(); ctx.ellipse(0, -33, 6, 4.2, 0, 0, TAU); ctx.fill();
    smile(ctx, 0, -34.5, 4, C.line, 2);
    shinyDot(ctx, -16, -66, 4, 8, 0.4, 0.5);
  }

  // ================================================================ TOYS (soft plush forest animals)
  var TOY = {
    bear:     { base: '#A57A57', line: '#5E412B', shade: '#8A6244', belly: '#E9D2B4', muzzle: '#E3C7A2', w: 80 },
    deer:     { base: '#C59A6E', line: '#6E4E30', shade: '#A97F55', belly: '#F3E4CC', antler: '#8A6143', w: 80 },
    fox:      { base: '#C77A52', line: '#6E3F26', shade: '#A9603D', belly: '#F6ECDD', w: 84 },
    rabbit:   { base: '#CFC4B8', line: '#564B40', shade: '#B4A89A', belly: '#F6EFE6', w: 66 },
    owl:      { base: '#9C8470', line: '#574433', shade: '#80694F', belly: '#E9DCC6', w: 72 },
    hedgehog: { base: '#EFDDC2', line: '#6F5642', shade: '#D8C2A2', belly: '#FBF1E2', spine: '#7E6350', w: 92 },
    raccoon:  { base: '#A9A6A2', line: '#55514E', shade: '#8E8A86', belly: '#EEEAE4', mask: '#4E4A48', w: 88 },
    beaver:   { base: '#7A5236', line: '#42291A', shade: '#62412A', belly: '#D9B994', tail: '#4E3A2C', w: 92 }
  };
  var TOY_ALIAS = { camel: 'deer', tortoise: 'beaver', lizard: 'fox', cat: 'raccoon', goat: 'bear' };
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

  function snout(ctx, A, y, rx, ry, col) { ctx.fillStyle = T(col || A.belly); ctx.beginPath(); ctx.ellipse(0, y, rx, ry, 0, 0, TAU); ctx.fill(); }
  function roundNose(ctx, x, y, w, h) {
    ctx.fillStyle = T('#3E3A42'); ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(x - w * 0.35, y - h * 0.4, w * 0.35, h * 0.25, 0, 0, TAU); ctx.fill();
  }
  function drawBear(ctx, A) {
    plushBody(ctx, A); plushFeet(ctx, A, A.muzzle); plushArms(ctx, A);
    // round ears with lighter insides
    var ears = function (p) { circ(p, -18, -83, 9.5); circ(p, 18, -83, 9.5); };
    celFill(ctx, 'bear:ears', ears, A.base, A.shade, -20, -88, 6, -2, -2); strokeK(ctx, 'bear:ears', ears, T(A.line), LW);
    ctx.fillStyle = T(A.muzzle); ctx.beginPath(); circ(ctx, -18, -82, 5); circ(ctx, 18, -82, 5); ctx.fill();
    var head = function (p) { ell(p, 0, -66, 24, 20.5); };
    celFill(ctx, 'bear:head', head, A.base, A.shade, -8, -76, 14, -4, -3); strokeK(ctx, 'bear:head', head, T(A.line), LW);
    snout(ctx, A, -58, 11.5, 8.5, A.muzzle);
    roundNose(ctx, 0, -61.5, 4.6, 3.4);
    ctx.strokeStyle = T(A.line); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(0, -55.5); ctx.stroke();
    smile(ctx, 0, -55.5, 3.6, A.line, 1.4);
    eye(ctx, -9, -69, 3.6); eye(ctx, 9, -69, 3.6);
    cheek(ctx, -16, -60, 3.6); cheek(ctx, 16, -60, 3.6);
    shinyDot(ctx, -10, -80, 4.6, 2.2, -0.4, 0.5);
  }
  function drawDeer(ctx, A) {
    plushBody(ctx, A); plushFeet(ctx, A, A.shade); plushArms(ctx, A);
    ctx.fillStyle = TA(A.belly, 0.95); ctx.beginPath(); circ(ctx, -16, -40, 2.4); circ(ctx, -19, -30, 2); circ(ctx, 17, -42, 2.3); circ(ctx, 19, -31, 2); ctx.fill();
    // little branching antlers
    ctx.lineCap = 'round';
    var antl = function (p) {
      p.moveTo(-8, -82); p.quadraticCurveTo(-12, -92, -12, -100); p.moveTo(-11, -92); p.quadraticCurveTo(-17, -93, -20, -98);
      p.moveTo(8, -82); p.quadraticCurveTo(12, -92, 12, -100); p.moveTo(11, -92); p.quadraticCurveTo(17, -93, 20, -98);
    };
    strokeK(ctx, 'deer:antl', antl, T(mix(A.antler, '#2E2018', 0.45)), 7.2); strokeK(ctx, 'deer:antl', antl, T(A.antler), 4);
    // leaf-shaped ears sticking out sideways
    var ears = function (p) { ell(p, -25, -77, 11, 5.5, -0.45); ell(p, 25, -77, 11, 5.5, 0.45); };
    piece(ctx, 'deer:ears', ears, A.base, A.line, LW * 0.85);
    ctx.fillStyle = T('#EBC9BD'); ctx.beginPath(); ell(ctx, -25, -77, 6, 2.4, -0.45); ell(ctx, 25, -77, 6, 2.4, 0.45); ctx.fill();
    var head = function (p) { p.moveTo(0, -86); p.bezierCurveTo(16, -86, 22, -76, 20, -66); p.bezierCurveTo(18, -55, 10, -50, 0, -50); p.bezierCurveTo(-10, -50, -18, -55, -20, -66); p.bezierCurveTo(-22, -76, -16, -86, 0, -86); p.closePath(); };
    celFill(ctx, 'deer:head', head, A.base, A.shade, -7, -78, 12, -3.5, -3); strokeK(ctx, 'deer:head', head, T(A.line), LW);
    snout(ctx, A, -57, 10, 6.5);
    roundNose(ctx, 0, -60, 4, 3);
    smile(ctx, 0, -55, 3.2, A.line, 1.3);
    eye(ctx, -8.5, -70, 3.8); eye(ctx, 8.5, -70, 3.8);
    ctx.strokeStyle = T(EYE); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-12, -72.5); ctx.lineTo(-13.5, -74); ctx.moveTo(12, -72.5); ctx.lineTo(13.5, -74); ctx.stroke();
    cheek(ctx, -13, -61, 3); cheek(ctx, 13, -61, 3);
    ctx.fillStyle = TA(A.belly, 0.9); ctx.beginPath(); circ(ctx, -4, -80, 1.6); circ(ctx, 4, -81, 1.4); ctx.fill();
    shinyDot(ctx, -8, -80, 4, 2, -0.4, 0.5);
  }
  function drawFox(ctx, A) {
    // a big bushy tail curling up on the right, white tip
    var tail = function (p) { p.moveTo(18, -8); p.bezierCurveTo(44, -6, 48, -34, 40, -50); p.bezierCurveTo(36, -58, 28, -56, 30, -48); p.bezierCurveTo(34, -34, 30, -22, 16, -20); p.closePath(); };
    celFill(ctx, 'fox:tail', tail, A.base, A.shade, 36, -36, 10, -2, -2);
    ctx.save(); clipK(ctx, 'fox:tail', tail); ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(36, -54, 9, 8, 0.5, 0, TAU); ctx.fill(); ctx.restore();
    strokeK(ctx, 'fox:tail', tail, T(A.line), LW * 0.9);
    plushBody(ctx, A); plushFeet(ctx, A, '#5A3A2A'); plushArms(ctx, A, mix(A.base, '#5A3A2A', 0.35));
    // tall pointy ears with dark tips and cream insides
    var ears = function (p) { roundPoly(p, [[-24, -72], [-20, -100], [-4, -84]], [4, 3, 4]); roundPoly(p, [[24, -72], [20, -100], [4, -84]], [4, 3, 4]); };
    piece(ctx, 'fox:ears', ears, A.base, A.line);
    ctx.save(); clipK(ctx, 'fox:ears', ears); ctx.fillStyle = T('#5A3A2A'); ctx.fillRect(-30, -104, 60, 10); ctx.restore();
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.moveTo(-19, -78); ctx.lineTo(-18.5, -91); ctx.lineTo(-9, -84); ctx.closePath(); ctx.moveTo(19, -78); ctx.lineTo(18.5, -91); ctx.lineTo(9, -84); ctx.closePath(); ctx.fill();
    // head: wide cheeks, white muzzle on the lower half
    var head = function (p) { p.moveTo(0, -86); p.bezierCurveTo(16, -86, 24, -78, 26, -64); p.quadraticCurveTo(14, -52, 0, -50); p.quadraticCurveTo(-14, -52, -26, -64); p.bezierCurveTo(-24, -78, -16, -86, 0, -86); p.closePath(); };
    celFill(ctx, 'fox:head', head, A.base, A.shade, -8, -78, 13, -4, -3);
    ctx.save(); clipK(ctx, 'fox:head', head);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.moveTo(-28, -64); ctx.quadraticCurveTo(-12, -68, 0, -62); ctx.quadraticCurveTo(12, -68, 28, -64); ctx.lineTo(28, -40); ctx.lineTo(-28, -40); ctx.closePath(); ctx.fill();
    ctx.restore();
    strokeK(ctx, 'fox:head', head, T(A.line), LW);
    roundNose(ctx, 0, -60, 3.8, 2.8);
    smile(ctx, 0, -56, 3.4, A.line, 1.3);
    eye(ctx, -9, -70, 3.6); eye(ctx, 9, -70, 3.6);
    cheek(ctx, -16, -62, 3); cheek(ctx, 16, -62, 3);
    shinyDot(ctx, -9, -80, 4.4, 2, -0.4, 0.5);
  }
  function drawRaccoon(ctx, A) {
    // a ringed tail curling up on the right
    var tail = function (p) { p.moveTo(18, -8); p.bezierCurveTo(42, -8, 46, -30, 40, -46); p.quadraticCurveTo(36, -54, 30, -50); p.bezierCurveTo(34, -34, 30, -22, 16, -20); p.closePath(); };
    celFill(ctx, 'rac:tail', tail, A.base, A.shade, 36, -36, 10, -2, -2);
    ctx.save(); clipK(ctx, 'rac:tail', tail);
    ctx.strokeStyle = T(A.mask); ctx.lineWidth = 5; ctx.beginPath();
    ctx.moveTo(26, -6); ctx.lineTo(30, -24); ctx.moveTo(36, -12); ctx.lineTo(28, -28); ctx.moveTo(46, -26); ctx.lineTo(32, -32); ctx.moveTo(46, -40); ctx.lineTo(33, -40); ctx.moveTo(36, -56); ctx.lineTo(42, -46);
    ctx.stroke(); ctx.restore();
    strokeK(ctx, 'rac:tail', tail, T(A.line), LW * 0.9);
    plushBody(ctx, A); plushFeet(ctx, A, A.mask); plushArms(ctx, A, A.shade);
    var ears = function (p) { roundPoly(p, [[-24, -74], [-19, -94], [-6, -84]], [5, 5, 5]); roundPoly(p, [[24, -74], [19, -94], [6, -84]], [5, 5, 5]); };
    piece(ctx, 'rac:ears', ears, A.shade, A.line);
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.moveTo(-19, -80); ctx.lineTo(-18, -89); ctx.lineTo(-11, -84); ctx.closePath(); ctx.moveTo(19, -80); ctx.lineTo(18, -89); ctx.lineTo(11, -84); ctx.closePath(); ctx.fill();
    var head = function (p) { p.moveTo(0, -86); p.bezierCurveTo(18, -86, 26, -76, 26, -66); p.quadraticCurveTo(16, -52, 0, -50); p.quadraticCurveTo(-16, -52, -26, -66); p.bezierCurveTo(-26, -76, -18, -86, 0, -86); p.closePath(); };
    celFill(ctx, 'rac:head', head, A.base, A.shade, -8, -78, 13, -4, -3);
    ctx.save(); clipK(ctx, 'rac:head', head);
    // white brows + muzzle, then the dark bandit mask across the eyes
    ctx.fillStyle = T(A.belly); ctx.beginPath(); ctx.ellipse(-10, -77, 8, 3.6, -0.2, 0, TAU); ctx.ellipse(10, -77, 8, 3.6, 0.2, 0, TAU); ctx.ellipse(0, -57, 13, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = T(A.mask); ctx.beginPath();
    ctx.moveTo(-27, -68); ctx.quadraticCurveTo(-18, -76, -8, -73); ctx.quadraticCurveTo(0, -69, 8, -73); ctx.quadraticCurveTo(18, -76, 27, -68);
    ctx.quadraticCurveTo(18, -60, 8, -64); ctx.quadraticCurveTo(0, -66, -8, -64); ctx.quadraticCurveTo(-18, -60, -27, -68); ctx.closePath(); ctx.fill();
    ctx.restore();
    strokeK(ctx, 'rac:head', head, T(A.line), LW);
    // eyes sit inside the mask: a white ring makes them read
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); circ(ctx, -11, -68.5, 4.8); circ(ctx, 11, -68.5, 4.8); ctx.fill();
    eye(ctx, -11, -68.5, 3.4); eye(ctx, 11, -68.5, 3.4);
    roundNose(ctx, 0, -59, 3.6, 2.7);
    smile(ctx, 0, -55, 3.2, A.line, 1.3);
    cheek(ctx, -17, -58, 2.8); cheek(ctx, 17, -58, 2.8);
    whiskers(ctx, A.line, 0, -58, 8);
    shinyDot(ctx, -9, -81, 4, 1.8, -0.4, 0.5);
  }
  function drawBeaver(ctx, A) {
    // the flat paddle tail behind, on the right, with a criss-cross pattern
    var tail = function (p) { p.moveTo(14, -10); p.bezierCurveTo(26, -14, 34, -26, 44, -28); p.bezierCurveTo(52, -29, 54, -16, 47, -10); p.bezierCurveTo(40, -4, 26, -2, 14, -4); p.closePath(); };
    fillK(ctx, 'bev:tail', tail, T(A.tail));
    ctx.save(); clipK(ctx, 'bev:tail', tail); ctx.strokeStyle = TA('#2E2018', 0.45); ctx.lineWidth = 1.2; ctx.beginPath();
    for (var d = 0; d < 50; d += 5) { ctx.moveTo(14 + d, 0); ctx.lineTo(34 + d, -32); ctx.moveTo(14 + d, -32); ctx.lineTo(34 + d, 0); }
    ctx.stroke(); ctx.restore();
    strokeK(ctx, 'bev:tail', tail, T(mix(A.tail, '#1E140E', 0.4)), LW * 0.85);
    plushBody(ctx, A); plushFeet(ctx, A, A.tail); plushArms(ctx, A, A.shade);
    // small low ears on a sleek, darker head; the big white front teeth sit high so they show in the top 45 %
    var ears = function (p) { circ(p, -20, -80, 4.5); circ(p, 20, -80, 4.5); };
    piece(ctx, 'bev:ears', ears, A.shade, A.line, LW * 0.8);
    var head = function (p) { ell(p, 0, -74, 23, 17.5); };
    celFill(ctx, 'bev:head', head, A.base, A.shade, -8, -80, 12, -4, -3); strokeK(ctx, 'bev:head', head, T(A.line), LW);
    ctx.save(); clipK(ctx, 'bev:head', head);   // a sleek wet-fur sheen line over the crown
    ctx.strokeStyle = TA(mix(A.base, '#FFFFFF', 0.35), 0.6); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-12, -88); ctx.quadraticCurveTo(0, -92, 12, -88); ctx.stroke();
    ctx.restore();
    snout(ctx, A, -72, 13, 7);
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = T(A.line); ctx.lineWidth = 1.4;
    ctx.beginPath(); rr(ctx, -5.6, -69, 5.2, 10, 1.6); rr(ctx, 0.4, -69, 5.2, 10, 1.6); ctx.fill(); ctx.stroke();
    roundNose(ctx, 0, -75, 5, 3.2);
    ctx.strokeStyle = T(A.line); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-9, -69.5); ctx.quadraticCurveTo(-5, -67.5, 0, -69.5); ctx.quadraticCurveTo(5, -67.5, 9, -69.5); ctx.stroke();
    eye(ctx, -9, -81, 3.5); eye(ctx, 9, -81, 3.5);
    cheek(ctx, -17, -72, 3.2); cheek(ctx, 17, -72, 3.2);
    whiskers(ctx, A.line, 0, -72, 7);
    shinyDot(ctx, -10, -86, 4.4, 2, -0.4, 0.5);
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
  var TOY_DRAW = { bear: drawBear, deer: drawDeer, fox: drawFox, rabbit: drawRabbit, owl: drawOwl, hedgehog: drawHedgehog, raccoon: drawRaccoon, beaver: drawBeaver };
  function toyKey(animal) { var a = TOY_ALIAS[animal] || animal; return TOY[a] ? a : 'bear'; }
  function drawToy(ctx, animal) {
    var a = toyKey(animal);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    TOY_DRAW[a](ctx, TOY[a]);
    if (a === 'rabbit' || a === 'bear' || a === 'deer') seam(ctx, TOY[a]);
    ctx.restore();
  }

  // ================================================================ SIGN (a little wooden trail sign with a painted letter / number)
  // plank −100 … −34 (x ±46), a short post −36 … 0
  function signPlankB(p) {
    p.moveTo(-40, -100); p.lineTo(38, -100); p.quadraticCurveTo(46, -100, 46, -92); p.lineTo(46, -44);
    p.quadraticCurveTo(46, -36, 38, -36); p.lineTo(-38, -36); p.quadraticCurveTo(-46, -36, -46, -44); p.lineTo(-46, -91);
    p.quadraticCurveTo(-46, -100, -40, -100); p.closePath();
  }
  function signPostB(p) { rr(p, -7, -40, 14, 40, 3); }
  function paintText(ctx, txt, cx, cy, fs, maxW) {
    ctx.font = '800 ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var mw = ctx.measureText ? (ctx.measureText(txt).width || 0) : 0;
    if (mw > maxW) { fs = Math.max(12, Math.floor(fs * maxW / mw)); ctx.font = '800 ' + fs + 'px ' + FONT; }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = TA(SIGN.hi, 0.9); ctx.lineWidth = 3; ctx.strokeText && ctx.strokeText(txt, cx, cy + 1);
    ctx.fillStyle = T(SIGN.ink); ctx.fillText(txt, cx, cy);
  }
  function drawSign(ctx, text, mid) {
    // post (behind) with a little grass at its foot
    celFill(ctx, 'sign:post', signPostB, SIGN.post, SIGN.postDk, -3, -30, 6, -2, 0);
    strokeK(ctx, 'sign:post', signPostB, T(SIGN.line), LW * 0.9);
    celFill(ctx, 'sign:plank', signPlankB, SIGN.base, SIGN.shade, -26, -88, 30, -4, -4);
    ctx.save(); clipK(ctx, 'sign:plank', signPlankB);
    // wood grain: a few long wavy lines and one knot (kept light so the letter reads)
    ctx.strokeStyle = TA(SIGN.grain, 0.55); ctx.lineWidth = 1.3; ctx.beginPath();
    ctx.moveTo(-50, -94); ctx.bezierCurveTo(-20, -96, 10, -92, 50, -95);
    ctx.moveTo(-50, -42); ctx.bezierCurveTo(-16, -40, 20, -45, 50, -41);
    ctx.moveTo(-50, -48); ctx.bezierCurveTo(-30, -50, -10, -47, 6, -49);
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(34, -46, 4, 2.2, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = TA(SIGN.line, 0.1); ctx.fillRect(36, -100, 12, 70);
    ctx.restore();
    strokeK(ctx, 'sign:plank', signPlankB, T(SIGN.line), LW);
    // two nail dots
    ctx.fillStyle = T('#6E6A6A'); ctx.beginPath(); circ(ctx, -39, -92, 2.2); circ(ctx, 39, -92, 2.2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); circ(ctx, -39.6, -92.6, 0.8); circ(ctx, 38.4, -92.6, 0.8); ctx.fill();
    shinyDot(ctx, -34, -80, 2.6, 8, 0.1, 0.5);
    if (text != null && text !== '') {
      var txt = String(text), n = txt.length;
      var fs = n <= 1 ? 54 : n === 2 ? 46 : n === 3 ? 34 : 27;
      paintText(ctx, txt, 0, mid ? -68 : -71, fs, 80);
    }
  }

  // ================================================================ FALLBACK (unknown kinds: a little sand clod, never throws)
  function sandballB(p) { ell(p, 0, -30, 34, 30); }
  function drawFallback(ctx) {
    celFill(ctx, 'sandball', sandballB, SAND.bit, SAND.bitDk, -12, -44, 18, -4, -3);
    strokeK(ctx, 'sandball', sandballB, T(SAND.line), LW);
  }

  // ================================================================ THINGS (public)
  var ALIAS = { bucket: 'mug', hat: 'mug', tile: 'badge', gem: 'badge', shell: 'cone', fish: 'cone', tablet: 'sign' };
  function kindOf(t) { var k = t && t.kind; return ALIAS[k] || k; }
  function thingBox(thing, size) {
    var s = (size || 100) / 100, k = kindOf(thing), w = 70, h = 100, top = -100, bottom = 0;
    if (k === 'mug') { w = 90; }
    else if (k === 'badge') { var b = SHAPE_BOX[thing.shape] || SHAPE_BOX.circle; w = b.w; h = b.h; top = -h; }
    else if (k === 'cone') { w = 70; }
    else if (k === 'toy') { w = TOY[toyKey(thing.animal)].w; }
    else if (k === 'sign') { w = 92; }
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
        case 'mug': ctx.translate(-5.5, 0); drawMug(ctx, c || pal('red')); break;
        case 'badge': drawBadge(ctx, thing.shape, c); break;
        case 'cone': drawCone(ctx); break;
        case 'toy': drawToy(ctx, thing.animal); break;
        case 'sign': drawSign(ctx, thing.text != null ? thing.text : thing.n, !!thing.textMid); break;
        default: drawFallback(ctx); break;
      }
    } finally {
      ctx.restore();
      night = prevNight; dimV = prevDim; tMode = prevMode;
    }
  }

  // ================================================================ SAND MOUND (lakeshore sand heap)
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
  function heapH(g, x) {   // height (≥ 0) of the sand profile at x: a smooth rounded heap, a touch fuller on the left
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
  // the whole sand shape (heap + rims + ring); cached as Path2D for resting mounds (dig 0 or 1), rebuilt while digging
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
    // soft scoop lines across the mound face (dark groove + light lip), deterministic per mound
    ctx.lineCap = 'round';
    for (var j = 0; j < 2; j++) {
      var fy = 0.34 + 0.24 * j, x0 = -0.4 * g.w + j * 0.07 * g.w, x1 = 0.36 * g.w - j * 0.04 * g.w, n = 10, pts = [];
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
    // a pine needle pair (or two) dropped on the sand
    for (i = 0; i < 2; i++) {
      var nx = (i ? -0.08 : 0.16) * g.w + (g.seed - 0.5) * 10, nh = heapH(g, nx);
      if (nh < 10) continue;
      var ny = -nh * (i ? 0.62 : 0.5), na = (g.seed * 13 + i * 2.2) % 1 * 1.2 - 0.6, nl = Math.max(5, 0.06 * g.w);
      ctx.strokeStyle = S('needle'); ctx.lineWidth = Math.max(1, 0.009 * g.w);
      ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(na) * nl, ny + Math.sin(na) * nl);
      ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(na + 0.35) * nl * 0.9, ny + Math.sin(na + 0.35) * nl * 0.9); ctx.stroke();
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

  // ---------------------------------------------------------------- the GROW (moss/soil → pine sapling → mushrooms + grass)
  function tuft(ctx, x, y, s, sway) {
    ctx.strokeStyle = T(PLANT.dk); ctx.lineWidth = Math.max(1, s * 0.16); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y); ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x - s * 0.8 + sway, y - s);
    ctx.moveTo(x, y); ctx.quadraticCurveTo(x, y - s * 0.7, x + sway * 1.2, y - s * 1.25);
    ctx.moveTo(x + s * 0.3, y); ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.6, x + s * 0.8 + sway, y - s * 0.9);
    ctx.stroke();
    ctx.strokeStyle = T(PLANT.hi); ctx.lineWidth = Math.max(0.7, s * 0.08);
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.1); ctx.quadraticCurveTo(x, y - s * 0.7, x + sway * 1.2, y - s * 1.2); ctx.stroke();
  }
  function drawSoil(ctx, g, oz) {   // the hole fills in with dark soft soil, then moss patches
    var h = g.hole, a = smooth01(oz / 0.3);
    if (!(a > 0.01)) return;
    var rx = h.rx * (0.7 + 0.3 * a), ry = h.ry * (0.7 + 0.3 * a), cy = h.cy + (1 - a) * h.ry * 0.35;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, a * 1.5);
    ctx.beginPath(); ctx.ellipse(0, cy, rx, ry, 0, 0, TAU);
    var sg = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    sg.addColorStop(0, T(PLANT.soilDk)); sg.addColorStop(1, T(PLANT.soil));
    ctx.fillStyle = sg; ctx.fill();
    ctx.clip();
    // soft moss cushions
    var m = smooth01((oz - 0.12) / 0.25);
    if (m > 0.01) {
      ctx.fillStyle = T(PLANT.mossDk); ctx.beginPath();
      ell(ctx, -rx * 0.45, cy + ry * 0.35, rx * 0.42 * m, ry * 0.5 * m, 0); ell(ctx, rx * 0.4, cy + ry * 0.25, rx * 0.4 * m, ry * 0.55 * m, 0); ell(ctx, 0, cy + ry * 0.6, rx * 0.5 * m, ry * 0.45 * m, 0);
      ctx.fill();
      ctx.fillStyle = T(PLANT.moss); ctx.beginPath();
      ell(ctx, -rx * 0.47, cy + ry * 0.25, rx * 0.34 * m, ry * 0.36 * m, 0); ell(ctx, rx * 0.38, cy + ry * 0.15, rx * 0.32 * m, ry * 0.4 * m, 0); ell(ctx, 0, cy + ry * 0.5, rx * 0.4 * m, ry * 0.32 * m, 0);
      ctx.fill();
      ctx.fillStyle = TA(PLANT.hi, 0.8); ctx.beginPath(); circ(ctx, -rx * 0.55, cy + ry * 0.1, Math.max(0.8, ry * 0.12 * m)); circ(ctx, rx * 0.3, cy, Math.max(0.8, ry * 0.12 * m)); ctx.fill();
    }
    ctx.restore();
  }
  function drawSapling(ctx, g, oz, time) {   // a little 3-tier pine popping up out of the middle
    var h = g.hole, s = backOut((oz - 0.35) / 0.3);
    if (!(s > 0.01)) return;
    var H = Math.max(10, 0.4 * g.w) * s, sw = Math.sin(time * 1.5 + g.seed * 6) * 0.05;
    ctx.save(); ctx.translate(0, h.cy + h.ry * 0.2); ctx.rotate(sw);
    ctx.lineJoin = 'round';
    // trunk
    ctx.fillStyle = T(PLANT.trunk); ctx.strokeStyle = T(PLANT.trunkDk); ctx.lineWidth = Math.max(1, H * 0.03);
    ctx.beginPath(); rr(ctx, -H * 0.05, -H * 0.24, H * 0.1, H * 0.26, H * 0.03); ctx.fill(); ctx.stroke();
    // three tiers (bottom → top), each a soft rounded triangle with a darker underside
    var tiers = [[-0.18, 0.36, 0.34], [-0.42, 0.28, 0.32], [-0.64, 0.19, 0.36]];
    for (var i = 0; i < 3; i++) {
      var ty = tiers[i][0] * H, tw = tiers[i][1] * H, th = tiers[i][2] * H, wob = Math.sin(time * 2.1 + i) * H * 0.008;
      ctx.beginPath();
      ctx.moveTo(wob, ty - th);
      ctx.quadraticCurveTo(tw * 0.35, ty - th * 0.5, tw, ty - th * 0.04);
      ctx.quadraticCurveTo(tw * 0.5, ty + th * 0.16, 0, ty + th * 0.06);
      ctx.quadraticCurveTo(-tw * 0.5, ty + th * 0.16, -tw, ty - th * 0.04);
      ctx.quadraticCurveTo(-tw * 0.35, ty - th * 0.5, wob, ty - th);
      ctx.closePath();
      ctx.fillStyle = T(PLANT.dk); ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = T(PLANT.lt); ctx.beginPath(); ctx.ellipse(-tw * 0.25, ty - th * 0.5, tw * 0.75, th * 0.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = TA(PLANT.hi, 0.7); ctx.beginPath(); ctx.ellipse(-tw * 0.35, ty - th * 0.55, tw * 0.22, th * 0.12, -0.6, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = T(PLANT.line); ctx.lineWidth = Math.max(1, H * 0.028); ctx.stroke();
    }
    ctx.restore();
  }
  function shroom(ctx, x, y, r, sway) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
    ctx.fillStyle = T(PLANT.stem); ctx.strokeStyle = T(mix(PLANT.spot, '#5E4030', 0.4)); ctx.lineWidth = Math.max(0.8, r * 0.12);
    ctx.beginPath(); ctx.moveTo(-r * 0.32, 0); ctx.quadraticCurveTo(-r * 0.4, -r * 0.7, -r * 0.26, -r * 0.95); ctx.lineTo(r * 0.26, -r * 0.95); ctx.quadraticCurveTo(r * 0.4, -r * 0.7, r * 0.32, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.85); ctx.bezierCurveTo(-r, -r * 2.05, r, -r * 2.05, r, -r * 0.85); ctx.quadraticCurveTo(0, -r * 0.6, -r, -r * 0.85); ctx.closePath();
    ctx.fillStyle = T(PLANT.cap); ctx.fill(); ctx.stroke();
    ctx.fillStyle = T(PLANT.capDk); ctx.beginPath(); ctx.ellipse(r * 0.3, -r * 1.05, r * 0.6, r * 0.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = T(PLANT.spot); ctx.beginPath(); circ(ctx, -r * 0.35, -r * 1.45, r * 0.17); circ(ctx, r * 0.3, -r * 1.55, r * 0.14); circ(ctx, r * 0.62, -r * 1.15, r * 0.11); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-r * 0.55, -r * 1.25, r * 0.16, r * 0.08, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function drawShrooms(ctx, g, oz, time) {   // two cream mushrooms + grass tufts on the rim
    var h = g.hole, f = backOut((oz - 0.72) / 0.28), t2 = smooth01((oz - 0.55) / 0.3);
    var sc = Math.max(0.6, Math.min(1.6, g.w / 170));
    if (t2 > 0.01) {
      tuft(ctx, -h.rx * 0.98, h.cy + h.ry * 0.5, 11 * sc * t2, Math.sin(time * 2) * 1.2);
      tuft(ctx, h.rx * 1.05, h.cy - h.ry * 0.05, 9 * sc * t2, Math.sin(time * 2 + 1) * 1.2);
      tuft(ctx, -h.rx * 0.3, h.cy + h.ry * 1.05, 7 * sc * t2, Math.sin(time * 2 + 2) * 1);
    }
    if (f > 0.01) {
      var r = 10 * sc * f;
      shroom(ctx, h.rx * 0.62, h.cy + h.ry * 0.95, r, Math.sin(time * 1.6) * 0.05);
      shroom(ctx, h.rx * 0.95, h.cy + h.ry * 0.45, r * 0.72, 0.15 + Math.sin(time * 1.6 + 2) * 0.05);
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
      if (h && oz > 0) { drawSoil(ctx, g, oz); drawSapling(ctx, g, oz, time); }
      if (h) {   // the front lip of the hole: a soft sandy rim
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.6; ctx.strokeStyle = S('line');
        ctx.beginPath(); ctx.ellipse(0, h.cy, h.rx, h.ry, 0, Math.PI, 0, true); ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = SA('hi', 0.95);
        ctx.beginPath(); ctx.ellipse(0, h.cy + 3, h.rx * 0.92, h.ry, 0, Math.PI * 0.85, Math.PI * 0.15, true); ctx.stroke();
      }
      if (h && oz > 0) drawShrooms(ctx, g, oz, time);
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

  // ================================================================ drawShovel (no-op alias), SAND CLOD, TA-DA SPARKLE RING
  function drawShovel() { /* the whirlwind is gone: the digger does the digging (drawDigger). Kept so old callers never throw. */ }
  function drawSandBit(ctx, r, rot, opt) {
    opt = opt || {};
    if (!(r > 0)) return;
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'scene';
    var seed = opt.seed == null ? 0.37 : +opt.seed, n = 7;
    ctx.save(); ctx.rotate(+rot || 0);
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    function clod() {
      ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var a = i / n * TAU, q = r * (0.8 + 0.25 * Math.abs(Math.sin(i * 2.3 + seed * 9)));
        var am = (i - 0.5) / n * TAU, qm = r * 1.02;
        if (!i) ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q); else ctx.quadraticCurveTo(Math.cos(am) * qm, Math.sin(am) * qm, Math.cos(a) * q, Math.sin(a) * q);
      }
      ctx.closePath();
    }
    clod(); ctx.fillStyle = S('bit'); ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = S('bitDk'); ctx.beginPath(); ctx.ellipse(r * 0.35, r * 0.45, r * 0.85, r * 0.55, -0.3, 0, TAU); ctx.fill(); ctx.restore();
    clod(); ctx.lineWidth = Math.max(1.4, r * 0.2); ctx.strokeStyle = S('line'); ctx.stroke();
    ctx.fillStyle = SA('hi', 0.95); ctx.beginPath(); ctx.ellipse(-r * 0.28, -r * 0.3, r * 0.3, r * 0.18, -0.5, 0, TAU); ctx.fill();
    if (r > 6) { ctx.fillStyle = SA('line', 0.55); ctx.beginPath(); circ(ctx, r * 0.4, -r * 0.2, r * 0.08); circ(ctx, -r * 0.3, r * 0.35, r * 0.07); ctx.fill(); }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }
  function fountainW(h, opt) { var w = opt && opt.w != null ? +opt.w : 0.5 * h; return Math.max(26, Math.min(70, w || 0)); }
  function drawFountain(ctx, h, t, opt) {   // a soft golden "ta-da" sparkle ring, origin = centre, radius ∝ h
    opt = opt || {};
    h = Math.max(0, +h || 0); t = +t || 0;
    var al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (!(al > 0.01)) return;
    var R = Math.max(10, Math.min(120, 0.4 * h + 10)), i;
    ctx.save(); ctx.globalAlpha *= al;
    var g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.25);
    g.addColorStop(0, 'rgba(255,236,160,0.42)'); g.addColorStop(0.6, 'rgba(255,214,110,0.2)'); g.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 1.25, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,130,0.55)'; ctx.lineWidth = Math.max(1.5, R * 0.05);
    ctx.beginPath(); ctx.arc(0, 0, R * (0.9 + 0.06 * Math.sin(t * 5)), 0, TAU); ctx.stroke();
    for (i = 0; i < 8; i++) {
      var a = i / 8 * TAU + t * 1.3, tw = 0.6 + 0.4 * Math.sin(t * 7 + i * 1.9), rr2 = R * (0.92 + 0.08 * Math.sin(t * 3 + i));
      ctx.fillStyle = i % 2 ? 'rgba(255,246,210,' + (0.95 * tw).toFixed(3) + ')' : 'rgba(255,214,90,' + (0.95 * tw).toFixed(3) + ')';
      sparkleStar(ctx, Math.cos(a) * rr2, Math.sin(a) * rr2 * 0.8, Math.max(3, R * 0.14) * (0.6 + 0.5 * tw), a);
    }
    ctx.restore();
  }

  // ================================================================ CAMP BUNTING (drawShelf) + carpetY (the rope offset)
  // The rope's rest line sits `size + peg` above the slot line, so a find hung from a peg has its BOTTOM at slot.y + carpetY
  // (render keeps drawing finds with their bottom there). Rope ends are tied to two pine-branch tips at the box ends.
  function carpetGeom(shelf) {
    var x = +shelf.x || 0, w = +shelf.w || 0, h = +shelf.h || 0, slots = shelf.slots || [], y, size = +shelf.size || 64;
    if (slots.length) { y = 0; for (var i = 0; i < slots.length; i++) y += +slots[i].y || 0; y /= slots.length; }
    else y = (+shelf.y || 0) + h - 30 * Math.max(0.6, Math.min(1.4, h / 92));
    var peg = Math.max(3, size * 0.06), fr = Math.max(10, Math.min(22, h * 0.2));
    return { x0: x + fr * 0.6, x1: x + w - fr * 0.6, y: y - size - peg, slotY: y, th: Math.max(2.5, Math.min(4.5, h * 0.035)), fringe: fr, peg: peg, size: size, sag: Math.max(6, Math.min(14, h * 0.12)) };
  }
  function carpetY(shelf, x, opt) {
    if (!shelf) return 0;
    opt = opt || {};
    var t = tOf(opt), rp = clamp01(opt.ripple), w = Math.max(1, +shelf.w || 1), u = (x - (+shelf.x || 0)) / w;
    var G = carpetGeom(shelf), uc = Math.max(0, Math.min(1, u)), env = Math.sin(Math.PI * uc);
    var sag = G.sag * (env - 0.5);   // ends a half-sag up, the middle a half-sag down (slot line on average)
    var idle = 3 * Math.sin(u * 6.5 - t * 1.6) * Math.pow(env, 0.6);
    var swing = 14 * rp * Math.sin(u * 10.5 - t * 6.2) * Math.pow(env, 0.5);
    return sag + idle + swing;
  }
  function ropeY(shelf, x, opt) { return shelf ? carpetGeom(shelf).y + carpetY(shelf, x, opt) : 0; }
  function swingOf(shelf, x, opt) {   // pendulum angle for a hanging find (rad): follows the rope's slope, lagging a bit
    if (!shelf) return 0;
    var t = tOf(opt || {}), d = 4, a = carpetY(shelf, x - d, { t: t - 0.15, ripple: opt && opt.ripple }), b = carpetY(shelf, x + d, { t: t - 0.15, ripple: opt && opt.ripple });
    return Math.max(-0.35, Math.min(0.35, (b - a) / (2 * d) * 1.6 + 0.04 * Math.sin(t * 2.2 + x * 0.05)));
  }
  function pineTip(ctx, x, y, dir, s, t) {   // a pine branch tip poking in from outside the box (dir +1: from the left)
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.rotate(Math.sin(t * 1.3) * 0.03);
    ctx.lineCap = 'round';
    ctx.strokeStyle = T(PLANT.trunkDk); ctx.lineWidth = s * 0.16;
    ctx.beginPath(); ctx.moveTo(-s * 1.3, -s * 0.35); ctx.quadraticCurveTo(-s * 0.6, -s * 0.1, 0, 0); ctx.stroke();
    ctx.strokeStyle = T(PLANT.trunk); ctx.lineWidth = s * 0.09;
    ctx.beginPath(); ctx.moveTo(-s * 1.3, -s * 0.35); ctx.quadraticCurveTo(-s * 0.6, -s * 0.1, 0, 0); ctx.stroke();
    // needle clusters: fans of short strokes along the twig
    for (var c = 0; c < 4; c++) {
      var cx = -s * (1.15 - c * 0.36), cy = -s * (0.3 - c * 0.08) + (c === 3 ? s * 0.02 : 0);
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = T(pass ? PLANT.lt : PLANT.dk); ctx.lineWidth = pass ? s * 0.05 : s * 0.075;
        ctx.beginPath();
        for (var i = 0; i < 9; i++) {
          var an = -Math.PI * 0.95 + i / 8 * Math.PI * 1.15 + (pass ? 0.08 : 0), L = s * (0.42 + 0.12 * Math.sin(i * 2.1 + c));
          ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(an) * L * 0.9 + s * 0.12, cy + Math.sin(an) * L * 0.7 + s * 0.12);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function peg(ctx, x, y, s, sw) {   // a little wooden clothes peg clipped on the rope at (x, y), pointing down
    ctx.save(); ctx.translate(x, y); ctx.rotate(sw || 0);
    var w = s * 0.62, h = s * 2.1;
    ctx.fillStyle = T(ROPE.peg); ctx.strokeStyle = T(ROPE.pegDk); ctx.lineWidth = Math.max(1, s * 0.22);
    ctx.beginPath(); rr(ctx, -w, -s * 0.8, 2 * w, h, w * 0.7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = TA(ROPE.pegDk, 0.6); ctx.lineWidth = Math.max(0.7, s * 0.12); ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.lineTo(0, h - s * 1.0); ctx.stroke();
    ctx.fillStyle = T(ROPE.pin); ctx.beginPath(); circ(ctx, 0, s * 0.1, Math.max(0.9, s * 0.28)); ctx.fill();
    ctx.restore();
  }
  function drawShelf(ctx, shelf, opt) {
    if (!shelf) return;
    opt = opt || {};
    var w = +shelf.w || 0, h = +shelf.h || 0;
    if (!(w > 0) || !(h > 0)) return;
    var al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (al <= 0.01) return;
    var prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'scene';
    var t = tOf(opt), G = carpetGeom(shelf), n = Math.max(0, +opt.n || 0), flash = clamp01(opt.glow), ro = { t: t, ripple: opt.ripple };
    var slots = shelf.slots || [], i;
    var N = Math.max(24, Math.min(90, Math.round((G.x1 - G.x0) / 12))), X = [], Y = [];
    for (i = 0; i <= N; i++) { var xx = G.x0 + (G.x1 - G.x0) * i / N; X.push(xx); Y.push(G.y + carpetY(shelf, xx, ro)); }
    function ry(x) { return G.y + carpetY(shelf, x, ro); }
    function ropePath() { ctx.beginPath(); ctx.moveTo(X[0], Y[0]); for (var i = 1; i <= N; i++) ctx.lineTo(X[i], Y[i]); }
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var bs = Math.max(20, Math.min(44, h * 0.36));
    // pine branch tips at both ends (behind the rope knots)
    pineTip(ctx, X[0] + bs * 0.15, Y[0], 1, bs, t);
    pineTip(ctx, X[N] - bs * 0.15, Y[N], -1, bs, t + 1.3);
    if (flash > 0) { ropePath(); ctx.strokeStyle = 'rgba(255,214,110,' + (0.6 * flash).toFixed(3) + ')'; ctx.lineWidth = G.th + 8; ctx.stroke(); }
    // triangle flags between the slots (and outside the end slots), hanging from the rope, gently fluttering
    var xs = slots.map(function (s) { return +s.x || 0; }).sort(function (a, b) { return a - b; }), fx = [];
    if (xs.length) {
      var sp = xs.length > 1 ? xs[1] - xs[0] : G.size * 1.2;
      fx.push(xs[0] - sp / 2);
      for (i = 0; i < xs.length - 1; i++) fx.push((xs[i] + xs[i + 1]) / 2);
      fx.push(xs[xs.length - 1] + sp / 2);
    } else { for (var fq = G.x0 + G.size * 0.6; fq < G.x1 - G.size * 0.3; fq += G.size * 0.8) fx.push(fq); }
    var fw = Math.max(8, Math.min(26, G.size * 0.22)), fh = fw * 1.35;
    for (i = 0; i < fx.length; i++) {
      var x = fx[i]; if (x < G.x0 + fw * 0.6 || x > G.x1 - fw * 0.6) continue;
      var y0 = ry(x - fw), y1 = ry(x + fw), ym = (y0 + y1) / 2, fl = Math.sin(t * 2.6 + i * 1.7) * fw * 0.12;
      var col = FLAGS[i % FLAGS.length];
      ctx.fillStyle = T(col); ctx.strokeStyle = T(mix(col, '#5E4630', 0.45)); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x - fw, y0); ctx.lineTo(x + fw, y1); ctx.lineTo(x + fl, ym + fh); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.28 * (1 - 0.5 * night)).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(x - fw * 0.75, y0 + 2); ctx.lineTo(x - fw * 0.1, (y0 + ym) / 2 + 2); ctx.lineTo(x - fw * 0.35 + fl * 0.5, ym + fh * 0.45); ctx.closePath(); ctx.fill();
    }
    // the rope: dark twine edge, body, light twist dashes
    ropePath(); ctx.strokeStyle = T(ROPE.line); ctx.lineWidth = G.th + 2; ctx.stroke();
    ropePath(); ctx.strokeStyle = T(ROPE.base); ctx.lineWidth = G.th; ctx.stroke();
    if (ctx.setLineDash) { ctx.setLineDash([3, 4]); ropePath(); ctx.strokeStyle = TA(ROPE.hi, 0.8); ctx.lineWidth = Math.max(1, G.th * 0.4); ctx.stroke(); ctx.setLineDash([]); }
    // knots at the branch tips
    ctx.fillStyle = T(ROPE.base); ctx.strokeStyle = T(ROPE.line); ctx.lineWidth = 1.4;
    ctx.beginPath(); circ(ctx, X[0], Y[0], G.th * 0.9 + 1); ctx.fill(); ctx.stroke();
    ctx.beginPath(); circ(ctx, X[N], Y[N], G.th * 0.9 + 1); ctx.fill(); ctx.stroke();
    // a wooden peg at every slot (filled or empty): the finds hang from these
    if (opt.slots !== false) {
      var ps = Math.max(3, G.peg);
      for (i = 0; i < slots.length; i++) { var s = slots[i]; peg(ctx, s.x, ry(s.x), ps, swingOf(shelf, s.x, ro) * 0.5); }
    }
    // twinkles for the finds so far
    var tw2 = Math.min(12, Math.floor(n));
    for (i = 0; i < tw2; i++) {
      var sx = slots[i] ? slots[i].x + ((i * 0.37) % 1 - 0.5) * 30 : G.x0 + (G.x1 - G.x0) * ((i * 0.618 + 0.1) % 1);
      var tws = 0.5 + 0.5 * Math.sin(t * 3.4 + i * 2.1);
      ctx.fillStyle = 'rgba(255,240,190,' + (0.85 * tws).toFixed(3) + ')';
      sparkleStar(ctx, sx, ry(sx) - 8 - 8 * ((i * 0.53) % 1), 2 + 3 * tws, i);
    }
    ctx.restore();
    night = prevNight; tMode = prevMode;
  }

  // ================================================================ THE WOODEN TOY DIGGER (drawDigger) + its arm maths
  // Local frame = face 1, 100 units = size, origin = ground under the middle of the wheels, y up is negative.
  //   wheels R 17 at x ±33 (axles y −17); chassis −56 … 56 × −46 … −20; cab −50 … 10 × −90 … −42; roof cap −55 … 15 × −100 … −88;
  //   counterweight −63 … −45; boom pivot (12, −80) on a hinge bracket at the cab's front-top; seat (−20, −100) on the roof.
  var DIG = { R: 17, axleY: -17, axleX: 33, pivot: [12, -80], seat: [-20, -100], boom: 62, stick: 55, bucket: 26, len: 121,
    phi0: 1.45, phi1: -0.5, boomMin: -2.75, boomMax: 0.55 };
  var DIGGER = { boom: 0.62, stick: 0.55, bucket: 0.26, length: 1.21, height: 1.0, wheelR: 0.17, axleX: 0.33,
    pivot: { x: 0.12, y: -0.80 }, seat: { x: -0.20, y: -1.00 }, front: 0.58, rear: -0.63 };
  function num(v, d) { v = +v; return Number.isFinite(v) ? v : d; }
  function diggerPose(d) {   // everything in LOCAL units (face 1), + k (px per unit)
    d = d || {};
    var size = Math.max(1, num(d.size, 120)), k = size / 100, face = num(d.face, 1) < 0 ? -1 : 1;
    var wl = clamp01(d.wheelie), tilt = Math.max(-0.6, Math.min(0.6, num(d.tilt, 0)));
    var wheelPitch = 0.35 * wl, pitch = tilt + wheelPitch, bounce = num(d.bounce, 0) / k;
    var Rx = -DIG.axleX, Ry = DIG.axleY;
    function rotP(x, y, a) { var c = Math.cos(-a), s = Math.sin(-a), dx = x - Rx, dy = y - Ry; return [Rx + dx * c - dy * s, Ry + dx * s + dy * c]; }
    function body(x, y) { var p = rotP(x, y, pitch); return [p[0], p[1] - bounce]; }
    var P = body(DIG.pivot[0], DIG.pivot[1]), seat = body(DIG.seat[0], DIG.seat[1]);
    var curl = clamp01(d.curl), phi = DIG.phi0 + (DIG.phi1 - DIG.phi0) * curl;
    var bv = [Math.cos(phi) * DIG.bucket, Math.sin(phi) * DIG.bucket];
    var tx = num(d.reachX, 0.72 * size) * face / k, ty = num(d.reachY, -0.4 * size) / k;
    var wx = tx - bv[0], wy = ty - bv[1], dx = wx - P[0], dy = wy - P[1], dist = Math.hypot(dx, dy);
    var L1 = DIG.boom, L2 = DIG.stick, dMin = Math.abs(L1 - L2) + 1, dMax = L1 + L2 - 0.5, reach = true;
    if (!(dist > 1e-6)) { dx = 1; dy = 0; dist = 1; }
    var ux = dx / dist, uy = dy / dist;
    if (dist > dMax) { dist = dMax; reach = false; } else if (dist < dMin) { dist = dMin; reach = false; }
    var a = Math.atan2(uy, ux), cb = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), b = Math.acos(Math.max(-1, Math.min(1, cb)));
    // elbow side: counter-clockwise of the pivot→wrist line for targets in front (elbow up), clockwise for targets behind
    // (elbow up again); inside a narrow ±11° cone straight above / below the pivot the two blend (no flip, the tip may then
    // miss by a little and reach = false)
    var sg = Math.max(-1, Math.min(1, ux / 0.2)), th = a - b * sg;
    if (Math.abs(sg) < 1) reach = false;
    while (th > Math.PI) th -= TAU; while (th <= -Math.PI) th += TAU;
    if (th > DIG.boomMax || th < DIG.boomMin) {   // the boom would sink into the cab / ground: clamp it
      var dHi = Math.abs(th - DIG.boomMax), dLo = Math.abs(th - DIG.boomMin);
      dHi = Math.min(dHi, TAU - dHi); dLo = Math.min(dLo, TAU - dLo);
      th = dHi < dLo ? DIG.boomMax : DIG.boomMin; reach = false;
    }
    var E = [P[0] + Math.cos(th) * L1, P[1] + Math.sin(th) * L1], Wc = [P[0] + ux * dist, P[1] + uy * dist];
    var ex = Wc[0] - E[0], ey = Wc[1] - E[1], el = Math.hypot(ex, ey);
    if (!(el > 1e-6)) { ex = Math.cos(th); ey = Math.sin(th); el = 1; }
    var W = [E[0] + ex / el * L2, E[1] + ey / el * L2];
    var tip = [W[0] + bv[0], W[1] + bv[1]];
    return { k: k, face: face, size: size, pitch: pitch, wheelPitch: wheelPitch, bounce: bounce, P: P, E: E, W: W, tip: tip, phi: phi, seat: seat, reach: reach,
      rotP: rotP, body: body, curl: curl };
  }
  function diggerArm(d) {
    var q = diggerPose(d), k = q.k, f = q.face;
    function o(p) { return { x: p[0] * k * f, y: p[1] * k }; }
    var cc = Math.cos(q.phi), cs = Math.sin(q.phi), cup = [q.W[0] + 8 * cc + 12 * cs, q.W[1] + 8 * cs - 12 * cc];   // bucket frame (8, −12)
    return { pivot: o(q.P), elbow: o(q.E), wrist: o(q.W), tip: o(q.tip), seat: o(q.seat), cup: o(cup), reach: q.reach, pitch: q.pitch, bucketAngle: q.phi * f };
  }
  function diggerRest(size, face) { size = Math.max(1, num(size, 120)); return { reachX: 0.7 * size * (num(face, 1) < 0 ? -1 : 1), reachY: -0.44 * size, curl: 0.9 }; }

  // --- parts (local units)
  function chassisB(p) { rr(p, -56, -47, 112, 27, 10); }
  function cabB(p) {   // a rounded cab, the front face leaning back a little
    p.moveTo(-50, -48); p.lineTo(-50, -80); p.quadraticCurveTo(-50, -90, -40, -90); p.lineTo(2, -90);
    p.quadraticCurveTo(10, -90, 11, -82); p.lineTo(13, -50); p.quadraticCurveTo(13, -44, 7, -44); p.lineTo(-44, -44);
    p.quadraticCurveTo(-50, -44, -50, -48); p.closePath();
  }
  function roofB(p) { rr(p, -56, -101, 72, 13, 6.5); }
  function weightB(p) { rr(p, -64, -74, 22, 30, 9); }
  function windowB(p) { rr(p, -32, -82, 34, 24, 7); }
  function bracketB(p) { rr(p, 5, -88, 15, 20, 5); }
  function grain(ctx, x0, x1, ys, amp, a) {
    ctx.strokeStyle = TA(WOOD.grain, a); ctx.lineWidth = 1.2; ctx.beginPath();
    for (var i = 0; i < ys.length; i++) {
      var y = ys[i]; ctx.moveTo(x0, y);
      ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, y - amp, x0 + (x1 - x0) * 0.6, y + amp, x1, y - amp * 0.3);
    }
    ctx.stroke();
  }
  function wheel(ctx, x, y, rot, far) {
    var R = DIG.R;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = T(far ? WOOD.wheelDk : WOOD.wheel); ctx.strokeStyle = T(WOOD.wheelDk); ctx.lineWidth = LW;
    ctx.beginPath(); circ(ctx, 0, 0, R); ctx.fill(); ctx.stroke();
    if (!far) {
      // tread: a lighter ring + chunky notches rotating with the wheel
      ctx.strokeStyle = TA(mix(WOOD.wheel, '#FFFFFF', 0.18), 0.9); ctx.lineWidth = 2.2;
      ctx.beginPath(); circ(ctx, 0, 0, R * 0.74); ctx.stroke();
      ctx.rotate(rot);
      ctx.strokeStyle = T(WOOD.wheelDk); ctx.lineWidth = 2.4; ctx.beginPath();
      for (var i = 0; i < 8; i++) { var an = i / 8 * TAU; ctx.moveTo(Math.cos(an) * R * 0.8, Math.sin(an) * R * 0.8); ctx.lineTo(Math.cos(an) * R * 0.98, Math.sin(an) * R * 0.98); }
      ctx.stroke();
      // cream hub with 4 dowel dots (they show the roll)
      ctx.fillStyle = T(WOOD.hub); ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = 1.8;
      ctx.beginPath(); circ(ctx, 0, 0, R * 0.42); ctx.fill(); ctx.stroke();
      ctx.fillStyle = T(WOOD.shade); ctx.beginPath();
      for (i = 0; i < 4; i++) { var bn = i / 4 * TAU; circ(ctx, Math.cos(bn) * R * 0.25, Math.sin(bn) * R * 0.25, 1.4); }
      ctx.fill();
      ctx.fillStyle = T(WOOD.tealDk); ctx.beginPath(); circ(ctx, 0, 0, 2.2); ctx.fill();
      ctx.rotate(-rot);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.28 * (1 - 0.5 * hiN())).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(-R * 0.45, -R * 0.55, R * 0.28, R * 0.12, -0.7, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function pin(ctx, x, y, r) {
    ctx.fillStyle = T(WOOD.teal); ctx.strokeStyle = T(WOOD.tealDk); ctx.lineWidth = 1.8;
    ctx.beginPath(); circ(ctx, x, y, r); ctx.fill(); ctx.stroke();
    ctx.fillStyle = T(WOOD.hub); ctx.beginPath(); circ(ctx, x, y, r * 0.42); ctx.fill();
  }
  function beam(ctx, A, B, w0, w1, bend) {   // a rounded wooden beam from A to B (widths w0 → w1), bowed by `bend` to its left
    var dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, nx = dy / L, ny = -dx / L;
    var mx = (A[0] + B[0]) / 2 + nx * bend, my = (A[1] + B[1]) / 2 + ny * bend, wm = (w0 + w1) / 2;
    ctx.beginPath();
    ctx.moveTo(A[0] + nx * w0 / 2, A[1] + ny * w0 / 2);
    ctx.quadraticCurveTo(mx + nx * wm / 2, my + ny * wm / 2, B[0] + nx * w1 / 2, B[1] + ny * w1 / 2);
    ctx.arc(B[0], B[1], w1 / 2, Math.atan2(ny, nx), Math.atan2(ny, nx) + Math.PI, false);
    ctx.quadraticCurveTo(mx - nx * wm / 2, my - ny * wm / 2, A[0] - nx * w0 / 2, A[1] - ny * w0 / 2);
    ctx.arc(A[0], A[1], w0 / 2, Math.atan2(-ny, -nx), Math.atan2(-ny, -nx) + Math.PI, false);
    ctx.closePath();
    return { mx: mx, my: my, nx: nx, ny: ny };
  }
  function paintBeam(ctx, A, B, w0, w1, bend) {
    var m = beam(ctx, A, B, w0, w1, bend);
    ctx.fillStyle = T(WOOD.base); ctx.fill();
    ctx.save(); ctx.clip();
    // lower half shade, teal-grey stripe along the beam, grain
    ctx.strokeStyle = T(WOOD.shade); ctx.lineWidth = Math.max(w0, w1) * 0.5;
    ctx.beginPath(); ctx.moveTo(A[0] - m.nx * w0 * 0.42, A[1] - m.ny * w0 * 0.42); ctx.quadraticCurveTo(m.mx - m.nx * (w0 + w1) * 0.21, m.my - m.ny * (w0 + w1) * 0.21, B[0] - m.nx * w1 * 0.42, B[1] - m.ny * w1 * 0.42); ctx.stroke();
    ctx.strokeStyle = T(WOOD.teal); ctx.lineWidth = Math.max(2.4, Math.min(w0, w1) * 0.32);
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.quadraticCurveTo(m.mx, m.my, B[0], B[1]); ctx.stroke();
    ctx.strokeStyle = TA(WOOD.hi, 0.75); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(A[0] + m.nx * w0 * 0.33, A[1] + m.ny * w0 * 0.33); ctx.quadraticCurveTo(m.mx + m.nx * (w0 + w1) * 0.16, m.my + m.ny * (w0 + w1) * 0.16, B[0] + m.nx * w1 * 0.33, B[1] + m.ny * w1 * 0.33); ctx.stroke();
    ctx.restore();
    beam(ctx, A, B, w0, w1, bend); ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = LW * 0.85; ctx.stroke();
  }
  // bucket in its own frame: wrist pin at (0, 0), tip (teeth) at (+26, 0); the opening on the −y side, the round belly on +y
  function bucketB(p) {
    p.moveTo(-6, -5); p.quadraticCurveTo(-5, -10, 2, -10); p.lineTo(20, -10); p.lineTo(21.5, 6);
    p.bezierCurveTo(16, 15, 2, 16, -4, 8); p.quadraticCurveTo(-7, 3, -6, -5); p.closePath();
  }
  function drawBucket(ctx, load, sandNight) {
    var i;
    // teeth (behind the lip): 4 rounded nubs
    ctx.fillStyle = T(WOOD.hub); ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = 1.5;
    for (i = 0; i < 4; i++) { var ty = -8 + i * 4.3; ctx.beginPath(); rr(ctx, 17, ty - 1.6, 9.5, 3.4, 1.6); ctx.fill(); ctx.stroke(); }
    celFill(ctx, 'dig:bucket', bucketB, WOOD.base, WOOD.shade, 2, -6, 10, -1.5, -1.5);
    ctx.save(); clipK(ctx, 'dig:bucket', bucketB);
    // the hollow seen in 3/4 + a teal-grey back plate band
    ctx.fillStyle = T(mix(WOOD.line, WOOD.shade, 0.35)); ctx.beginPath(); ctx.ellipse(8, -10, 13, 4.2, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = T(WOOD.teal); ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(-6, 2); ctx.bezierCurveTo(-2, 12, 14, 14, 21, 4); ctx.stroke();
    ctx.restore();
    strokeK(ctx, 'dig:bucket', bucketB, T(WOOD.line), LW * 0.85);
    // lip edge
    ctx.strokeStyle = T(WOOD.tealDk); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(20, -10); ctx.lineTo(21.5, 6); ctx.stroke();
    // sand load heaped in the opening
    var L = clamp01(load);
    if (L > 0.02) {
      var pn = night; night = sandNight;
      var hgt = 3 + 7 * L, wid = 8 + 6 * Math.sqrt(L);
      ctx.fillStyle = S('bit'); ctx.strokeStyle = S('line'); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(8 - wid - 2, -9); ctx.quadraticCurveTo(8 - wid * 0.6, -10 - hgt * 1.2, 8, -10 - hgt); ctx.quadraticCurveTo(8 + wid * 0.7, -10 - hgt * 1.15, 8 + wid + 2, -9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = S('bitDk'); ctx.beginPath(); ctx.ellipse(11, -11, wid * 0.45, hgt * 0.25, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = SA('hi', 0.9); ctx.beginPath(); ctx.ellipse(5, -9 - hgt * 0.8, wid * 0.3, hgt * 0.16, -0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = SA('line', 0.55); ctx.beginPath(); circ(ctx, 3, -12, 0.9); circ(ctx, 12, -14, 0.8); ctx.fill();
      night = pn;
    }
    pin(ctx, 0, 0, 4.4);
  }
  function drawBucketLip(ctx, d, opt) {   // only the bucket's front lip + teeth (same transform as drawDigger) — draw it
    if (!d) return;                          // over a find riding in the bucket so the find sits INSIDE it
    opt = opt || {};
    var al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (!(al > 0.01)) return;
    var q = diggerPose(d), prevNight = night, prevMode = tMode; night = clamp01(opt.night); tMode = 'actor';
    ctx.save();
    try {
      ctx.globalAlpha *= al; ctx.scale(q.k * q.face, q.k); ctx.translate(q.W[0], q.W[1]); ctx.rotate(q.phi);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.fillStyle = T(WOOD.hub); ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = 1.5;
      for (var i = 0; i < 4; i++) { var ty = -8 + i * 4.3; ctx.beginPath(); rr(ctx, 17, ty - 1.6, 9.5, 3.4, 1.6); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = T(WOOD.base); ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = LW * 0.6;
      ctx.beginPath(); ctx.moveTo(17, -11); ctx.lineTo(22.5, -10.5); ctx.lineTo(24, 6.5); ctx.lineTo(18.5, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = T(WOOD.tealDk); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(20, -10.5); ctx.lineTo(21.5, 6.5); ctx.stroke();
    } finally { ctx.restore(); night = prevNight; tMode = prevMode; }
  }
  function drawDigger(ctx, d, opt) {
    if (!d) return;
    opt = opt || {};
    var al = opt.alpha == null ? 1 : clamp01(opt.alpha);
    if (!(al > 0.01)) return;
    var q = diggerPose(d), k = q.k, time = tOf(opt), honk = clamp01(opt.honk), nightV = clamp01(opt.night);
    var prevNight = night, prevDim = dimV, prevMode = tMode; night = nightV; dimV = 0; tMode = 'actor';
    var wheelRot = num(d.wheel, 0) * q.face, i;
    ctx.save();
    try {
      ctx.globalAlpha *= al;
      ctx.scale(k * q.face, k);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // soft ground shadow
      ctx.fillStyle = nightV > 0.5 ? 'rgba(30,26,60,0.3)' : 'rgba(110,80,40,0.24)';
      ctx.beginPath(); ctx.ellipse(2, 1, 64, 6.5, 0, 0, TAU); ctx.fill();
      // --- wheels frame (pitched only by the wheelie)
      var Rx = -DIG.axleX, Ry = DIG.axleY, fw = q.rotP(DIG.axleX, DIG.axleY, q.wheelPitch);
      // far wheels peek out behind (darker, a little up-left)
      wheel(ctx, Rx - 3, Ry - 3, wheelRot, true); wheel(ctx, fw[0] - 3, fw[1] - 3, wheelRot, true);
      // --- body frame (pitched by tilt + wheelie, lifted by bounce)
      ctx.save();
      ctx.translate(0, -q.bounce);
      ctx.translate(Rx, Ry); ctx.rotate(-q.pitch); ctx.translate(-Rx, -Ry);
      // axle dowels
      ctx.fillStyle = T(WOOD.shade); ctx.fillRect(Rx - 3, Ry - 6 + q.bounce * 0, 6, 8);
      // antenna + little flag (behind the roof), waving
      var fl = Math.sin(time * 6) * 2.2;
      ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-46, -100); ctx.lineTo(-49, -126); ctx.stroke();
      ctx.fillStyle = T(WOOD.flag); ctx.strokeStyle = T(WOOD.flagDk); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-49, -126); ctx.quadraticCurveTo(-56, -124 + fl * 0.5, -64, -121 + fl); ctx.quadraticCurveTo(-56, -118 + fl * 0.5, -48.4, -116.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = T(WOOD.hub); ctx.beginPath(); circ(ctx, -49, -127, 2); ctx.fill();
      // counterweight (rear), cab, chassis
      celFill(ctx, 'dig:weight', weightB, WOOD.shade, mix(WOOD.shade, WOOD.line, 0.25), -58, -66, 8, -2, -2);
      strokeK(ctx, 'dig:weight', weightB, T(WOOD.line), LW);
      ctx.strokeStyle = T(WOOD.teal); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-62, -60); ctx.lineTo(-50, -60); ctx.stroke();
      celFill(ctx, 'dig:cab', cabB, WOOD.base, WOOD.shade, -36, -80, 26, -5, -3);
      ctx.save(); clipK(ctx, 'dig:cab', cabB); grain(ctx, -52, 14, [-52, -56], 1.6, 0.6); ctx.restore();
      strokeK(ctx, 'dig:cab', cabB, T(WOOD.line), LW);
      // window (night: a warm lamp glow inside)
      var glassC = nightV > 0.01 ? mix(WOOD.glass, '#F6D48A', 0.75 * nightV) : WOOD.glass;
      ctx.save(); tMode = nightV > 0.01 ? 'thing' : 'actor';
      celFill(ctx, 'dig:win', windowB, glassC, mix(glassC, '#7FA9B0', 0.4), -24, -78, 12, 3, 3);
      tMode = 'actor'; ctx.restore();
      strokeK(ctx, 'dig:win', windowB, T(WOOD.line), LW * 0.8);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - 0.6 * nightV)).toFixed(3) + ')'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-26, -66); ctx.lineTo(-18, -78); ctx.moveTo(-20, -64); ctx.lineTo(-16, -70); ctx.stroke();
      // a little steering wheel silhouette in the window
      ctx.strokeStyle = TA(WOOD.line, 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(-4, -64, 4, 6, 0.3, Math.PI * 1.1, Math.PI * 2.1); ctx.stroke();
      // roof cap (teal-grey)
      celFill(ctx, 'dig:roof', roofB, WOOD.teal, WOOD.tealDk, -40, -98, 14, -2, -2.5);
      strokeK(ctx, 'dig:roof', roofB, T(mix(WOOD.tealDk, '#203838', 0.3)), LW * 0.9);
      ctx.fillStyle = TA(WOOD.tealLt, 0.9); ctx.fillRect(-50, -98.5, 52, 2.2);
      // chassis with a teal-grey stripe and grain
      celFill(ctx, 'dig:chassis', chassisB, WOOD.base, WOOD.shade, -30, -44, 24, -3, -3);
      ctx.save(); clipK(ctx, 'dig:chassis', chassisB);
      ctx.fillStyle = T(WOOD.teal); ctx.fillRect(-60, -37, 120, 5);
      ctx.fillStyle = TA(WOOD.tealDk, 0.5); ctx.fillRect(-60, -32, 120, 1.2);
      grain(ctx, -58, 58, [-42, -26], 1.4, 0.55);
      ctx.restore();
      strokeK(ctx, 'dig:chassis', chassisB, T(WOOD.line), LW);
      // wooden dowel plugs (toy joinery) on the chassis and the cab
      ctx.fillStyle = T(WOOD.hi); ctx.strokeStyle = TA(WOOD.line, 0.7); ctx.lineWidth = 1.2;
      ctx.beginPath(); circ(ctx, -48, -41, 2.4); circ(ctx, 48, -41, 2.4); circ(ctx, -44, -50, 2); circ(ctx, 5, -50, 2); ctx.fill(); ctx.stroke();
      // mudguard arcs over the wheels
      ctx.strokeStyle = T(WOOD.line); ctx.lineWidth = LW * 0.8;
      ctx.beginPath(); ctx.arc(-DIG.axleX, DIG.axleY, DIG.R + 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(DIG.axleX, DIG.axleY, DIG.R + 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      // headlight (flashes on honk; on at night)
      var lampOn = Math.max(honk, 0.6 * nightV);
      if (lampOn > 0.02) {
        var lg = ctx.createRadialGradient(57, -38, 0, 57, -38, 16 + 10 * honk);
        lg.addColorStop(0, 'rgba(255,240,180,' + (0.85 * lampOn).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,240,180,0)');
        ctx.fillStyle = lg; ctx.beginPath(); circ(ctx, 57, -38, 16 + 10 * honk); ctx.fill();
      }
      ctx.fillStyle = lampOn > 0.02 ? '#FFF6D2' : T(WOOD.lamp); ctx.strokeStyle = T(WOOD.lampDk); ctx.lineWidth = 1.8;
      ctx.beginPath(); circ(ctx, 56, -38, 4.6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); circ(ctx, 54.8, -39.4, 1.4); ctx.fill();
      // rear lamp (dusty rose dot)
      ctx.fillStyle = T(WOOD.flag); ctx.beginPath(); circ(ctx, -55, -38, 2.8); ctx.fill();
      // hinge bracket for the boom
      celFill(ctx, 'dig:bracket', bracketB, WOOD.teal, WOOD.tealDk, 9, -86, 6, -1, -1);
      strokeK(ctx, 'dig:bracket', bracketB, T(WOOD.tealDk), LW * 0.7);
      ctx.restore();
      // near wheels (on top of the chassis bottom)
      wheel(ctx, Rx, Ry, wheelRot, false); wheel(ctx, fw[0], fw[1], wheelRot, false);
      // --- arm (screen-local, already solved)
      var P = q.P, E = q.E, W = q.W;
      paintBeam(ctx, P, E, 13, 11, 5);

      
      paintBeam(ctx, W, E, 7.5, 10, 0);
      pin(ctx, E[0], E[1], 5);
      ctx.save(); ctx.translate(W[0], W[1]); ctx.rotate(q.phi); drawBucket(ctx, d.load, nightV); ctx.restore();
      pin(ctx, P[0], P[1], 5.4);

      // honk: "beep" motion arcs in front of the headlight
      if (honk > 0.02) {
        var hx = Math.max(64, q.rotP(60, -38, q.pitch)[0] + 6), hy = q.rotP(60, -38, q.pitch)[1] - q.bounce;
        ctx.strokeStyle = 'rgba(255,248,220,' + (0.95 * honk).toFixed(3) + ')'; ctx.lineWidth = 3.2;
        for (i = 0; i < 3; i++) { var r = 7 + i * 7 + honk * 4; ctx.beginPath(); ctx.arc(hx, hy, r, -0.55, 0.55); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(126,90,54,' + (0.7 * honk).toFixed(3) + ')'; ctx.lineWidth = 1.3;
        for (i = 0; i < 3; i++) { var r2 = 7 + i * 7 + honk * 4; ctx.beginPath(); ctx.arc(hx, hy, r2 + 2, -0.5, 0.5); ctx.stroke(); }
      }
    } finally {
      ctx.restore();
      night = prevNight; dimV = prevDim; tMode = prevMode;
    }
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
      var kind = ALIAS[thing.kind] || thing.kind;
      switch (kind) {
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
        case 'mug': case 'badge': case 'toy': case 'cone': case 'sign':
          fitThing(ctx, Object.assign({}, thing, { kind: kind }), s, kind === 'badge' ? 0.84 : 0.88);
          break;
        case 'number': case 'letter':
          fitThing(ctx, { kind: 'sign', text: thing.kind === 'number' ? thing.n : thing.text, textMid: true }, s, 0.9);
          break;
        case 'dots': {   // n pinecones standing in a tidy grid (rows of ≤ 5), as big as the cells allow
          var n = Math.max(0, Math.min(20, thing.n | 0)), per = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 5;
          var rows = Math.ceil(n / Math.max(1, per)), cw = s * 0.92 / Math.max(per, 1), chh = s * 0.92 / Math.max(rows, 1);
          var bs = Math.min(chh * 0.9, cw * 1.25, s * 0.56);
          for (var i = 0; i < n; i++) {
            var row = Math.floor(i / per), inRow = Math.min(per, n - row * per), col = i - row * per;
            var x = (col - (inRow - 1) / 2) * cw, y = (row - (rows - 1) / 2) * chh;
            ctx.save(); ctx.translate(x, y + bs / 2); drawThing(ctx, { kind: 'cone' }, bs, { time: 0 }); ctx.restore();
          }
          break;
        }
        case 'size': {
          // {kind:'size', size:'big'|'small', of:'cone'|'mug'|'toy'|'badge', color?, animal?} — big and small share the bottom line
          var small = thing.size === 'small', of0 = thing.of || thing.what || 'cone', of = ALIAS[of0] || of0;
          if (of !== 'mug' && of !== 'toy' && of !== 'badge') of = 'cone';
          var inner = { kind: of, color: thing.color || (of === 'mug' ? 'red' : of === 'badge' ? 'blue' : undefined), animal: thing.animal || 'bear', shape: thing.shape || 'circle' };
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
    // cuff: a teal-grey camp-bandana cuff (Lala's bandana) with cream stitches
    ctx.fillStyle = '#6E9A9A'; ctx.strokeStyle = '#4B7272'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); rr(ctx, -s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.fillStyle = '#4B7272'; ctx.fillRect(-s * 0.22, s * 0.815, s * 0.4, s * 0.04);
    ctx.strokeStyle = 'rgba(241,227,198,0.85)'; ctx.lineWidth = Math.max(1, s * 0.014);
    ctx.beginPath(); for (var r = -0.18; r <= 0.16; r += 0.06) { ctx.moveTo(s * r, s * 0.78); ctx.lineTo(s * (r + 0.03), s * 0.81); ctx.moveTo(s * r, s * 0.86); ctx.lineTo(s * (r + 0.03), s * 0.89); } ctx.stroke();
    ctx.restore();
  }

  KD.DigArt = {
    drawThing: drawThing, thingBox: thingBox, drawMound: drawMound, drawHoleBack: drawHoleBack, moundGeom: moundGeom, clipBuried: clipBuried,
    moundSurface: moundSurface, drawDigger: drawDigger, drawBucketLip: drawBucketLip, diggerArm: diggerArm, diggerRest: diggerRest, DIGGER: DIGGER,
    drawShovel: drawShovel, drawWhirlwind: drawShovel, drawPaw: drawShovel, drawSandBit: drawSandBit, drawSnowBit: drawSandBit,
    drawFountain: drawFountain, fountainW: fountainW,
    drawShelf: drawShelf, drawBunting: drawShelf, drawCarpet: drawShelf, drawAurora: drawShelf, carpetY: carpetY, carpetGeom: carpetGeom, ropeY: ropeY, swingOf: swingOf,
    drawIcon: drawIcon, drawGhostHand: drawGhostHand, pal: pal, PALETTE: FALLBACK_PALETTE,
    SAND: SAND, SNOW: SAND, SAND_N: SAND_N, PLANT: PLANT, CONE: CONE, WOOD: WOOD, SIGN: SIGN, FLAGS: FLAGS, FONT: FONT, SHAPE_BOX: SHAPE_BOX, TOY_W: TOY_W,
    KINDS: ['mug', 'badge', 'cone', 'toy', 'sign'], SHAPES: Object.keys(SHAPE_B), ANIMALS: Object.keys(TOY), ALIAS: ALIAS, TOY_ALIAS: TOY_ALIAS, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? (window.KD = window.KD || {}) : (global.KD = global.KD || {}));
