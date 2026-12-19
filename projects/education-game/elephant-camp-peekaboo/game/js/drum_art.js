/* Nunu's Camp Peekaboo — CP.DrumArt (character artist B), DESIGN §0.3–§0.5 (overrides) / §3. Everything is drawn by code on a
 * 2D canvas (original paths, no images). Mountain-camp look: mole buddies in big knit beanies + scarves, moles holding painted
 * wooden shape signs or log slices (acorns to count / a letter), baby forest friends peeking with paws on the rim, neutral
 * holes in the meadow (grassy burrow, hollow stump, hollow log, rocky den) with season dressing, the camp bunting of pennant
 * flags on a rope between two pine poles, a glowing paint star, the camp dinner triangle on a wooden tripod, fireflies.
 *
 *   drawDrum(ctx, thing, size, opt)  a PEEKER. origin = BOTTOM CENTRE, the body extends UP (−y); size = the longest side.
 *       thing = { kind: 'drum'|'shape'|'big'|'dots'|'animal'|'glyph', color?, shape?, n?, animal?, text?, big? }
 *         drum   mole buddy in a big knit beanie + knitted scarf in CP.PALETTE[color] (the colour covers ≥ 45 % of the visible area)
 *         shape  mole holding up a painted wooden sign cut in the CP.SHAPES shape (thing.color, pale wood edge); eyes peek over it
 *         dots   mole holding a log slice with n (0–12) big acorns (dice 1–6, rows 7–12); only its 2 eyes peek over the slice
 *         animal CP.ANIMALS forest baby (owl frog duck bear mouse wolf bee goat; old farm names alias, unknown → owl):
 *                head + shoulders, two paws / wings in the bottom 20 %, slate sticker outline
 *         glyph  mole holding a log slice with a chunky letter / number (thing.text) in thing.color or #5B6B9A
 *         big    a mole buddy in an oatmeal beanie (fallback, never generated)
 *       opt = { face 'idle'|'peek'|'boo'|'giggle'|'yay', blink 0..1, look −1..1, glow 0..1 (gold halo), ring 0..1 (just tapped:
 *               white-gold rim flash + sparkle burst), dull 0|1 (no flash/burst), sq (squash, 1 = rest; width × 1/√sq, bottom
 *               stays), skin 0..1 + skinPh rad (jelly wobble: x × 1 + 0.07·skin·sin(skinPh), y inverse), dim 0..1,
 *               pop 0..1.5 (scale about the anchor), count −1|k (dots: first k acorns get a gold ring), sing 0..1 (animal
 *               mouth + 2 sound lines), night (ignored) }
 *   bodyBox(thing, size) → { w, h, cy }   w = visible width, h = anchor → top of the body, cy = body-centre y (< 0)
 *   eyeY(thing, size) → px (< 0)          the eye line (peek until this clears the rim)
 *
 *   drawPot(ctx, x, y, w, opt)   a HOLE. origin = CENTRE OF THE OPENING ELLIPSE (= pad). w = opening outer width (rim rx 0.5 w).
 *       Geometry (fractions of w): outer rim ellipse rx 0.5, ry 0.13 · dark opening rx 0.36–0.43, ry ≤ 0.106 (HOLES[k].orx/ory) ·
 *       the hole's front reaches y + 0.45 (HOLE.DEPTH) + a soft shadow · the back (mound top / stump top / log end / back stones)
 *       may rise up to y − 0.47 (log) behind the peeker.
 *       opt = { part 'back'|'front'|'both' (default both = back then front), kind 0 burrow | 1 stump | 2 log | 3 den,
 *               season 0 spring (2 blossoms) | 1 summer (plain, default) | 2 autumn (a fallen leaf, olive grass) | 3 winter (snow cap),
 *               dent 0..1 (scaleY 1 − 0.08·dent, scaleX 1 + 0.05·dent about the hole bottom), tilt rad (rock about the bottom),
 *               pop 0..1.15 (scale about the bottom), alpha, glow 0..1 (gold rim glow), sparkle 0..1, t }
 *       Renderer: drawPot(part 'back') → save, clip to y < padY + 0.11·w, drawDrum(peeker), restore → drawPot(part 'front').
 *       'back'  = everything ABOVE the opening's front arc (back rim, dark inside, mound / stump top / log end / back stones);
 *       'front' = everything BELOW the opening's front arc (front lip + mound / stump / log / stones down to y + 0.45 w) — it
 *       fully covers whatever is below the front arc, so the 0.11 w clip line is always hidden (every ory ≤ 0.106 w).
 *   potRimDrop(w, dent, pop) → px   how far the opening centre moves down under dent/pop (negative = up).
 *   drawCushion(ctx, x, y, w, opt)  = drawPot back + front (previews); cushionDip = potRimDrop.
 *
 *   drawGarland(ctx, garland, lanterns, opt)   the camp bunting: a twisted rope from (x0, y) to (x1, y) sagging garland.sag
 *       (parabola ≈ catenary), tied to the tops of two thin pine poles (only for ends on screen; garland.poles === false hides
 *       them; pole bottom = garland.poleY or y + 190·k, fading out). garland.k (default 1) scales flags + rope.
 *       lanterns[i] = { x, y (= the flag's top centre on the rope), lit 0..1 (0 → .5 colour wipe from the top, .5 → 1 a white
 *       star stamps on with a pop), color|null (warm gold), swing rad (about the top), flash 0..1 (sparkles) }. opt { t, wind 0..1 }.
 *       ropeY(garland, x) → the rope's y at x.
 *   drawNote(ctx, x, y, size, opt)    glowing paint star centred, size = height; opt { color|null (gold), alpha, rot }
 *   drawCymbal(ctx, cym, opt)         camp dinner triangle on a wooden tripod; cym { x, y (tripod bottom centre), s | h (s = h/140) };
 *                                     fits 120·s × 140·s; opt { tilt rad (pendulum about the string top), ring 0..1, t }
 *   drawCard(ctx, x, y, n, opt)       number card with acorns (unused), origin = centre; opt { lit, pop, flash, size }
 *   drawIcon(ctx, thing, size)        centred in size × size: any thing, or number {n} (numeral + n acorns) | color {color}
 *                                     (a beanie) | size {big, color?} (a big / small mole buddy) | sound {animal} (the head) | letter {text}
 *   drawGhostHand(ctx, size, press)   pointing hand, origin = fingertip
 *   drawFirefly(ctx, x, y, r, glow)   a tiny firefly with a glowing yellow-green tail
 *
 * Peekers are designed in a 100-unit box (x −50..50, y −100..0); the ctx is scaled by size / 100. Path2D objects are cached per
 * part in unit space (equivalent to per thing+size since the ctx is scaled). Node-safe at load; without Path2D paths are rebuilt.
 */
(function (G) {
  'use strict';
  var CP = G.CP = G.CP || {};

  var TAU = Math.PI * 2, LW = 3.6;
  var FONT = 'ui-rounded, "Arial Rounded MT Bold", Nunito, "Arial Black", system-ui, sans-serif';
  var FALLBACK = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  // the mole buddy
  var FUR = { base: '#7A6A62', dark: '#4E423D', light: '#A3948B', line: '#3E3330' };
  var NOSE = { base: '#F29AA8', dark: '#C9707F', light: '#FFD3DA', line: '#A8505F' };
  var PAWC = { base: '#F6B9BF', dark: '#DE929C', light: '#FFE4E7', line: '#9C5A66' };
  var OAT = { base: '#E6D8BE', dark: '#B5A282', light: '#FFF6E6' };            // 'big' fallback beanie (neutral)
  // log slices, signs, acorns
  var LOG = { base: '#E9CFA0', dark: '#C9A670', light: '#F7E6C6', line: '#5E432A', bark: '#8A6440', barkDark: '#5E432A', barkLight: '#AE8660' };
  var SIGNWOOD = { base: '#E7CFA2', dark: '#A8865A', light: '#F7E8CA', line: '#6E5234' };
  var ACORN = { cap: '#8A5A34', capDark: '#5E3C20', capLight: '#B07C50', nut: '#C9893F', nutDark: '#8E5A24', nutLight: '#EDBB7A' };
  // scenery
  var ROPE = { base: '#C9A878', dark: '#8E7048', light: '#E6CFA4' };
  var POLE = { base: '#9A7650', dark: '#5E4630', light: '#C49C70' };
  var STEEL = { base: '#C8CDD4', dark: '#8C939E', light: '#F1F4F8', line: '#5F6672' };
  var STICK = { base: '#9A7350', dark: '#5E4630', light: '#C29C74' };
  var SNOW = { base: '#F7FAFF', dark: '#D6E0EE', light: '#FFFFFF', line: '#AEBCD0' };
  var FABRIC = { base: '#F4ECDC', dark: '#D9CBB0', light: '#FFFFFF' };
  var FLAGGOLD = { base: '#F2C14E', dark: '#B4861C', light: '#FBE3A0' };
  var GOLD = { base: '#FFD23F', dark: '#B8860B', light: '#FFF1B0' };
  var LEAF = { base: '#C08A52', dark: '#8A5E34', light: '#DDB07C' };           // autumn leaf: desaturated, never the answer orange
  var SLATE = '#5B6B85', INK = '#5B6B9A';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['owl', 'frog', 'duck', 'bear', 'mouse', 'wolf', 'bee', 'goat'];   // = CP.ANIMALS (content.js); others alias / fall back
  var ANIMAL_ALIAS = { cow: 'goat', sheep: 'goat', pig: 'bear', cat: 'mouse', hen: 'duck', dog: 'wolf', fox: 'wolf', chick: 'duck' };
  var KINDS = ['drum', 'shape', 'big', 'dots', 'animal', 'glyph'];
  var FACES = ['idle', 'peek', 'boo', 'giggle', 'yay'];
  var SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  var EYE = '#2F2A3A', CHEEK = '#F4A9A0', MOUTH = '#7A2E3A', TONGUE = '#F28B9A';
  // holes (all neutral, never an answer colour). orx/ory = the dark opening (the front/back split arc); rim = outer rx 50, ry 13.
  var HOLES = [
    { name: 'burrow', rim: { base: '#8A6A4A', dark: '#5E4630', light: '#AE8C68', line: '#4A3726' }, body: { base: '#93B672', dark: '#72935A', light: '#B9D59A', line: '#557A42' }, orx: 43, ory: 10.6 },
    { name: 'stump', rim: { base: '#E3C79B', dark: '#C4A272', light: '#F4E2C0', line: '#6E5034' }, body: { base: '#8E6A48', dark: '#654A32', light: '#AE8A64', line: '#47331F' }, orx: 40.5, ory: 10 },
    { name: 'log', rim: { base: '#E3C79B', dark: '#C4A272', light: '#F4E2C0', line: '#6E5034' }, body: { base: '#86643F', dark: '#5C432A', light: '#A8845C', line: '#43301D' }, orx: 36, ory: 9.5, deco: '#8DB36B' },
    { name: 'den', rim: { base: '#A7A4A0', dark: '#77746F', light: '#CFCCC6', line: '#56544F' }, body: { base: '#9C8B74', dark: '#76664F', light: '#BCAC94', line: '#54473A' }, orx: 43, ory: 10.6, deco: '#7FA05E' }
  ];
  var HOLE = { RX: 0.5, RY: 0.13, OPEN_RY: 0.106, DEPTH: 0.45, BOTTOM: 0.52, TOP: 0.47 };
  var INSIDE = ['#3A2C22', '#1F1712'];

  // ---------------------------------------------------------------- colour + number helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), r = [0, 1, 2].map(function (i) { return Math.round(A[i] + (B[i] - A[i]) * t); });
    return '#' + r.map(function (v) { v = Math.max(0, Math.min(255, v)); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function rgba(hex, a) { var c = rgb(hex); a = +a; if (!isFinite(a)) a = 0; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function pal(name) {
    var P0 = (CP.PALETTE && CP.PALETTE[name]) || FALLBACK[name];
    return P0 && P0.base ? P0 : null;
  }
  function lineOf(c) { return c.line || (c.base === '#FFD23F' ? '#A87E0A' : c.dark); }
  function shadeOf(c) { return mix(c.base, c.dark, 0.36); }

  // ---------------------------------------------------------------- path helpers (+ a bbox recorder)
  function Rec() { this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1e9; this.y1 = -1e9; }
  Rec.prototype._p = function (x, y) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; };
  Rec.prototype.moveTo = function (x, y) { this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.lineTo = function (x, y) { this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.quadraticCurveTo = function (cx, cy, x, y) {
    for (var i = 1; i <= 8; i++) { var t = i / 8, u = 1 - t; this._p(u * u * this.px + 2 * u * t * cx + t * t * x, u * u * this.py + 2 * u * t * cy + t * t * y); }
    this.px = x; this.py = y;
  };
  Rec.prototype.bezierCurveTo = function (ax, ay, bx, by, x, y) {
    for (var i = 1; i <= 12; i++) {
      var t = i / 12, u = 1 - t;
      this._p(u * u * u * this.px + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x, u * u * u * this.py + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y);
    }
    this.px = x; this.py = y;
  };
  Rec.prototype.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
    var span = ccw ? -(((a0 - a1) % TAU) + TAU) % TAU : (((a1 - a0) % TAU) + TAU) % TAU;
    if (Math.abs(a1 - a0) >= TAU - 1e-9) span = ccw ? -TAU : TAU;
    var c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    for (var i = 0; i <= 24; i++) {
      var a = a0 + span * i / 24, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
      this._p(x + ex * c - ey * s, y + ex * s + ey * c);
      this.px = x + ex * c - ey * s; this.py = y + ex * s + ey * c;
    }
  };
  Rec.prototype.arc = function (x, y, r, a0, a1, ccw) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); };
  Rec.prototype.closePath = function () {};
  Rec.prototype.rect = function (x, y, w, h) { this._p(x, y); this._p(x + w, y + h); };

  function circ(t, x, y, r) { t.moveTo(x + r, y); t.arc(x, y, r, 0, TAU); t.closePath(); }
  function ell(t, x, y, rx, ry, rot) { rot = rot || 0; rx = Math.max(0.01, rx); ry = Math.max(0.01, ry); t.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); t.ellipse(x, y, rx, ry, rot, 0, TAU); t.closePath(); }
  function rrect(t, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    t.moveTo(x + r, y); t.lineTo(x + w - r, y); t.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    t.lineTo(x + w, y + h - r); t.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    t.lineTo(x + r, y + h); t.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    t.lineTo(x, y + r); t.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5); t.closePath();
  }
  function rpoly(t, pts, r) {   // rounded polygon: corner i rounded with radius r (number or array)
    var n = pts.length;
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], ri = typeof r === 'number' ? r : (r ? r[i % r.length] : 0);
      var d0 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1, d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
      var k0 = Math.min(ri, d0 / 2) / d0, k2 = Math.min(ri, d2 / 2) / d2;
      var ax = p1[0] + (p0[0] - p1[0]) * k0, ay = p1[1] + (p0[1] - p1[1]) * k0, bx = p1[0] + (p2[0] - p1[0]) * k2, by = p1[1] + (p2[1] - p1[1]) * k2;
      if (i === 0) t.moveTo(ax, ay); else t.lineTo(ax, ay);
      t.quadraticCurveTo(p1[0], p1[1], bx, by);
    }
    t.closePath();
  }
  function mirror(pts) { return pts.map(function (p) { return [-p[0], p[1]]; }).reverse(); }
  function wavyCircle(t, x, y, r, amp, waves, ph) {
    var N = 72;
    for (var i = 0; i <= N; i++) {
      var a = i / N * TAU, rr = r + amp * Math.sin(waves * a + (ph || 0));
      if (i === 0) t.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else t.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    t.closePath();
  }

  function hasP2D() { return typeof Path2D !== 'undefined'; }
  var pcache = {}, pN = 0, bcache = {};
  function P(key, build) {
    if (!hasP2D()) return build;
    var p = pcache[key];
    if (!p) { if (pN > 2500) { pcache = {}; pN = 0; } p = pcache[key] = new Path2D(); build(p); pN++; }
    return p;
  }
  function fillP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.fill(); } else ctx.fill(p); }
  function strokeP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.stroke(); } else ctx.stroke(p); }
  function clipP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.clip(); } else ctx.clip(p); }
  function bbox(key, build) { var b = bcache[key]; if (!b) { var r = new Rec(); build(r); b = bcache[key] = { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }; } return b; }

  /** one-step cel shading: base, a shade crescent lower-right, a soft highlight upper-left, the outline */
  function cel(ctx, key, build, c, o) {
    o = o || {};
    var p = P(key, build), b = bbox(key, build), s = o.s != null ? o.s : Math.max(1.5, Math.min(7, Math.min(b.w, b.h) * 0.12));
    if (o.under) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = 2 * (o.lw || LW); strokeP(ctx, p); }
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = o.shade || shadeOf(c); ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
    ctx.translate(-s, -s * 1.1); ctx.fillStyle = c.base; fillP(ctx, p); ctx.translate(s, s * 1.1);
    if (o.hl !== false) {
      var h = o.hl || [b.x + b.w * 0.3, b.y + b.h * 0.26, Math.max(1, b.w * 0.13), Math.max(0.8, b.h * 0.08), -0.6];
      ctx.fillStyle = o.hlc || rgba(mix(c.light, '#FFFFFF', 0.45), 0.85);
      ctx.beginPath(); ell(ctx, h[0], h[1], h[2], h[3], h[4] || 0); ctx.fill();
    }
    if (o.inner) o.inner(ctx);
    ctx.restore();
    if (o.line !== false && !o.under) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = o.lw || LW; strokeP(ctx, p); }
    return p;
  }
  function dot(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); circ(ctx, x, y, Math.max(0.01, r)); ctx.fill(); }
  function oval(ctx, x, y, rx, ry, rot, col) { ctx.fillStyle = col; ctx.beginPath(); ell(ctx, x, y, rx, ry, rot); ctx.fill(); }
  function line(ctx, pts, col, w) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }
  function sparkle(ctx, x, y, r, col) {
    if (!(r > 0)) return;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.closePath(); ctx.fill();
  }
  function starPts(cx, cy, ro, ri, n) {
    var pts = []; n = n || 5;
    for (var i = 0; i < 2 * n; i++) { var a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? ri : ro; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }
  function capsule(ctx, x, y, len, wd, rot, col, edge) {   // a sprinkle
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); rrect(ctx, -len / 2, -wd / 2, len, wd, wd / 2);
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.fillStyle = col; ctx.fill(); ctx.restore();
  }

  // ---------------------------------------------------------------- faces (eyes read the face state FS)
  var FS = { happy: 0, blink: 0, look: 0, wide: 0 };
  function setFace(o) {
    var f = FACES.indexOf(o.face) >= 0 ? o.face : 'idle';
    FS.happy = f === 'giggle' || f === 'yay' ? 1 : 0;
    FS.wide = f === 'peek' || f === 'boo' ? 1 : 0;
    FS.blink = f === 'idle' || f === 'peek' ? clamp01(o.blink) : 0;
    FS.look = Math.max(-1, Math.min(1, num(o.look, 0)));
    return f;
  }
  function resetFace() { FS.happy = 0; FS.blink = 0; FS.look = 0; FS.wide = 0; }
  function eye(ctx, x, y, r, happy) {
    ctx.lineCap = 'round';
    if (happy || FS.happy) {
      ctx.strokeStyle = EYE; ctx.lineWidth = r * 0.8;
      ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.35); ctx.quadraticCurveTo(x, y - r * 1.1, x + r, y + r * 0.35); ctx.stroke();
      return;
    }
    r *= 1 + 0.2 * FS.wide;
    var lk = FS.look * r * 0.35, bl = FS.blink;
    if (bl > 0.8) {
      ctx.strokeStyle = EYE; ctx.lineWidth = r * 0.62;
      ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x, y + r * 0.8, x + r, y); ctx.stroke();
      return;
    }
    var ry = r * 1.15 * (1 - 0.85 * bl);
    oval(ctx, x + lk * 0.6, y, r, ry, 0, EYE);
    if (bl < 0.5) {
      dot(ctx, x + lk - r * 0.3, y - ry * 0.36, r * 0.42, '#FFFFFF');
      dot(ctx, x + lk + r * 0.35, y + ry * 0.38, r * 0.17, 'rgba(255,255,255,0.8)');
    }
  }
  function cheek(ctx, x, y, r) { oval(ctx, x, y, r, r * 0.62, 0, rgba(CHEEK, 0.8)); }
  /** closed smile, or (open > 0) an open "D"-smile with a tongue */
  function mouth(ctx, x, y, w, open, col) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (open > 0.05) {
      var h = w * (0.5 + 1.1 * open);
      var m = function (q) {
        q.moveTo(x - w, y); q.quadraticCurveTo(x, y - w * 0.25, x + w, y);
        q.quadraticCurveTo(x + w * 0.9, y + h, x, y + h); q.quadraticCurveTo(x - w * 0.9, y + h, x - w, y); q.closePath();
      };
      ctx.fillStyle = MOUTH; ctx.beginPath(); m(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); m(ctx); ctx.clip();
      ctx.fillStyle = TONGUE; ctx.beginPath(); ell(ctx, x, y + h * 0.85, w * 0.55, h * 0.32, 0); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); m(ctx); ctx.stroke();
    } else {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.5, y + w * 0.75, x, y + w * 0.1);
      ctx.quadraticCurveTo(x + w * 0.5, y + w * 0.75, x + w, y); ctx.stroke();
    }
  }
  function whiskers(ctx, y, x0, x1, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.beginPath();
    [-1, 1].forEach(function (sd) {
      ctx.moveTo(sd * x0, y - 1); ctx.lineTo(sd * x1, y - 3.5);
      ctx.moveTo(sd * x0, y + 1.2); ctx.lineTo(sd * x1, y + 2);
    });
    ctx.stroke();
  }
  function laughLines(ctx, x, y, s, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 2 * s; ctx.lineCap = 'round'; ctx.beginPath();
    [-1, 1].forEach(function (sd) {
      ctx.moveTo(sd * x, y - 4 * s); ctx.lineTo(sd * (x + 5 * s), y - 7 * s);
      ctx.moveTo(sd * (x + 1 * s), y + 1 * s); ctx.lineTo(sd * (x + 6.5 * s), y);
    });
    ctx.stroke();
  }

  // ---------------------------------------------------------------- the mole face (eyes read the face state FS)
  /** eyes at (±ex, fy) with light fur rims; muzzle + pink nose + mouth below (mouthless = hidden behind a sign / slice) */
  function moleFace(ctx, fy, fs, face, o) {
    o = o || {};
    var ex = 13 * fs, er = 5.6 * fs, lx = FS.look * 2.2 * fs, ink = '#3A2E2A';
    // light fur patches so the dark eyes read on the brown fur
    oval(ctx, -ex + lx * 0.4, fy + 0.6 * fs, er * 1.55, er * 1.6, 0, rgba(FUR.light, 0.8));
    oval(ctx, ex + lx * 0.4, fy + 0.6 * fs, er * 1.55, er * 1.6, 0, rgba(FUR.light, 0.8));
    if (o.mouth !== false) { cheek(ctx, -(ex + 10 * fs) + lx * 0.5, fy + 10 * fs, 4.6 * fs); cheek(ctx, ex + 10 * fs + lx * 0.5, fy + 10 * fs, 4.6 * fs); }
    eye(ctx, -ex + lx, fy, er); eye(ctx, ex + lx, fy, er);
    if (FS.wide && o.brows !== false) {   // eyebrows up
      ctx.strokeStyle = ink; ctx.lineWidth = 1.9 * fs; ctx.lineCap = 'round'; ctx.beginPath();
      ctx.moveTo(-ex - 4 * fs + lx, fy - 10.5 * fs); ctx.quadraticCurveTo(-ex + lx, fy - 13.5 * fs, -ex + 4 * fs + lx, fy - 11 * fs);
      ctx.moveTo(ex - 4 * fs + lx, fy - 11 * fs); ctx.quadraticCurveTo(ex + lx, fy - 13.5 * fs, ex + 4 * fs + lx, fy - 10.5 * fs);
      ctx.stroke();
    }
    if (o.mouth !== false) {
      var my = fy + 12 * fs, mx = lx * 0.7;
      oval(ctx, mx, my, 12.5 * fs, 8.5 * fs, 0, FUR.light);
      ctx.save(); ctx.translate(mx, my + 4.6 * fs); ctx.scale(fs, fs);
      if (face === 'peek') { oval(ctx, 0, 1.2, 2.3, 2.8, 0, MOUTH); ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.beginPath(); ell(ctx, 0, 1.2, 2.3, 2.8, 0); ctx.stroke(); }
      else if (face === 'boo') mouth(ctx, 0, 0, 5.6, 0.9, ink);
      else if (face === 'giggle') mouth(ctx, 0, 0, 6, 0.3, ink);
      else if (face === 'yay') mouth(ctx, 0, 0, 5.4, 0.65, ink);
      else mouth(ctx, 0, 0, 4.2, 0, ink);
      ctx.restore();
      noseAt(ctx, mx, my - 2.4 * fs, fs);
    } else if (o.nose) noseAt(ctx, lx * 0.6, o.nose, fs);
    if (face === 'giggle') laughLines(ctx, ex + 15 * fs, fy - 2 * fs, fs, ink);
    if (face === 'yay') { sparkle(ctx, ex + 19 * fs, fy - 12 * fs, 5 * fs, '#FFFFFF'); sparkle(ctx, -ex - 18 * fs, fy - 9 * fs, 3.5 * fs, '#FFFFFF'); }
  }
  function noseAt(ctx, x, y, fs) {
    ctx.fillStyle = NOSE.base; ctx.beginPath(); ell(ctx, x, y, 6.2 * fs, 4.6 * fs, 0); ctx.fill();
    ctx.strokeStyle = NOSE.line; ctx.lineWidth = 1.3 * fs; ctx.stroke();
    oval(ctx, x - 2 * fs, y - 1.6 * fs, 2 * fs, 1.2 * fs, -0.3, 'rgba(255,255,255,0.85)');
  }
  /** a mole paw (pink, 3 little toes) at (x, y); rot tilts it */
  function molePaw(t) { ell(t, 0, 0, 9.6, 7.2, 0); }
  function drawMolePaw(ctx, x, y, rot) {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
    cel(ctx, 'mole.paw', molePaw, PAWC, { lw: 2.2, s: 1.6, line: PAWC.line, hl: [-3, -3, 3, 1.6, -0.4] });
    ctx.strokeStyle = rgba(PAWC.line, 0.75); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(-3.6, -6.4); ctx.lineTo(-3.4, -2.6); ctx.moveTo(0, -7); ctx.lineTo(0, -3); ctx.moveTo(3.6, -6.4); ctx.lineTo(3.4, -2.6); ctx.stroke();
    ctx.restore();
  }
  function furTuft(ctx, y) {   // three soft hairs on the crown of a hat-less mole
    ctx.strokeStyle = FUR.line; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(-3, y + 1); ctx.quadraticCurveTo(-5, y - 4, -8, y - 5);
    ctx.moveTo(0, y + 0.5); ctx.quadraticCurveTo(0.5, y - 5, -1, y - 7.5);
    ctx.moveTo(3, y + 1); ctx.quadraticCurveTo(5, y - 4, 8, y - 4.5); ctx.stroke();
  }

  // ================================================================= MOLE IN A BEANIE (kind 'drum' and 'big')
  function moleBody(t) { ell(t, 0, -46, 38, 46, 0); }
  function beanieDome(t) { t.moveTo(-41, -62); t.bezierCurveTo(-43, -86, -25, -96, 0, -96); t.bezierCurveTo(25, -96, 43, -86, 41, -62); t.closePath(); }
  function beanieBrim(t) { rrect(t, -44, -71, 88, 14, 7); }
  function pomPath(t) { wavyCircle(t, 0, -91, 8.4, 1.1, 9, 0); }
  function scarfBand(t) { t.moveTo(-37, -31); t.quadraticCurveTo(0, -23, 37, -31); t.lineTo(38.5, -19.5); t.quadraticCurveTo(0, -10, -38.5, -19.5); t.closePath(); }
  function scarfEnds(t) {
    t.moveTo(-15, -20); t.lineTo(-5.5, -19); t.lineTo(-6.5, -4.5); t.lineTo(-16.5, -5.5); t.closePath();
    t.moveTo(-4, -19); t.lineTo(5, -18.5); t.lineTo(8.5, -5); t.lineTo(-0.5, -4); t.closePath();
  }
  function scarfKnot(t) { ell(t, -7, -20, 7, 6, 0.2); }
  var MOLE_PAWS = [[-25, -15, -0.12], [25, -15, 0.12]];
  function knitTone(c) { return { base: c.base, dark: c.dark, light: c.light, line: lineOf(c) }; }
  function drawBeanie(ctx, c) {
    var k = knitTone(c);
    cel(ctx, 'mole.beanie', beanieDome, k, { s: 4.2, lw: 3, hl: [-17, -84, 9, 4.6, -0.6] });
    ctx.save(); clipP(ctx, P('mole.beanie', beanieDome));             // knit columns: little chevrons in rows
    ctx.strokeStyle = rgba(c.dark, 0.34); ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
    for (var col = -4; col <= 4; col++) {
      for (var row = 0; row < 4; row++) {
        var y = -66 - row * 7.5, x = col * 9 * (1 - row * 0.09);
        ctx.moveTo(x - 3, y - 3); ctx.lineTo(x, y); ctx.lineTo(x + 3, y - 3);
      }
    }
    ctx.stroke(); ctx.restore();
    var brimC = { base: mix(c.base, c.dark, 0.38), dark: c.dark, light: c.light, line: lineOf(c) };
    cel(ctx, 'mole.brim', beanieBrim, brimC, { s: 2.2, lw: 3, hl: false });
    ctx.save(); clipP(ctx, P('mole.brim', beanieBrim));
    ctx.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.2), 0.55); ctx.lineWidth = 2; ctx.beginPath();
    for (var x2 = -40; x2 <= 40; x2 += 6) { ctx.moveTo(x2, -69); ctx.lineTo(x2, -59); }
    ctx.stroke(); ctx.restore();
    var pomC = { base: c.light, dark: mix(c.light, c.base, 0.55), light: '#FFFFFF', line: lineOf(c) };
    cel(ctx, 'mole.pom', pomPath, pomC, { s: 2.4, lw: 2.4, hl: [-3, -94, 3, 2, -0.5] });
    ctx.strokeStyle = rgba(c.base, 0.6); ctx.lineWidth = 1.2; ctx.beginPath();
    [[-4, -88, -0.5], [3, -93, 0.4], [4, -87, 1.2], [-2, -95, 0.1]].forEach(function (q) { ctx.moveTo(q[0] - Math.cos(q[2]) * 2, q[1] - Math.sin(q[2]) * 2); ctx.lineTo(q[0] + Math.cos(q[2]) * 2, q[1] + Math.sin(q[2]) * 2); });
    ctx.stroke();
  }
  function drawScarf(ctx, c) {
    var k = knitTone(c);
    cel(ctx, 'mole.scarfE', scarfEnds, k, { s: 1.8, lw: 2.6, hl: false, under: true });
    ctx.save(); clipP(ctx, P('mole.scarfE', scarfEnds));     // a light stripe across each end
    ctx.fillStyle = rgba(c.light, 0.85); ctx.beginPath(); ctx.moveTo(-18, -13); ctx.lineTo(10, -12); ctx.lineTo(10, -9.5); ctx.lineTo(-18, -10.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.beginPath();   // fringe
    [-15.5, -12.5, -9.5, -7].forEach(function (x) { ctx.moveTo(x, -5); ctx.lineTo(x - 0.5, -1); });
    [0.5, 3.2, 5.8, 8].forEach(function (x) { ctx.moveTo(x, -4.6); ctx.lineTo(x + 0.6, -0.6); });
    ctx.stroke();
    cel(ctx, 'mole.scarf', scarfBand, k, { s: 2.4, lw: 2.6, hl: [-20, -27, 7, 1.8, 0.1] });
    ctx.save(); clipP(ctx, P('mole.scarf', scarfBand));
    ctx.strokeStyle = rgba(c.light, 0.9); ctx.lineWidth = 2.6; ctx.beginPath();
    ctx.moveTo(-40, -24); ctx.quadraticCurveTo(0, -15, 40, -24); ctx.stroke();
    ctx.strokeStyle = rgba(c.dark, 0.3); ctx.lineWidth = 1.2; ctx.beginPath();
    for (var x = -34; x <= 34; x += 6) { ctx.moveTo(x, -30); ctx.lineTo(x + 1, -14); }
    ctx.stroke(); ctx.restore();
    cel(ctx, 'mole.knot', scarfKnot, k, { s: 1.6, lw: 2.4, hl: [-9, -22, 2.4, 1.4, -0.4] });
  }
  function moleBeanie(ctx, c, face) {
    cel(ctx, 'mole.body', moleBody, FUR, { s: 5, lw: LW, line: FUR.line, hl: false });
    drawScarf(ctx, c);
    moleFace(ctx, -50, 1, face, { brows: false });
    drawBeanie(ctx, c);
    MOLE_PAWS.forEach(function (p) { drawMolePaw(ctx, p[0], p[1], p[2]); });
  }
  var BEANIE_SILS = [['mole.body', moleBody], ['mole.beanie', beanieDome], ['mole.brim', beanieBrim], ['mole.pom', pomPath], ['mole.scarf', scarfBand], ['mole.scarfE', scarfEnds]];
  function pawSils() { return MOLE_PAWS.map(function (p, i) { return ['mole.pawS' + i, function (t) { ell(t, p[0], p[1], 9.6, 7.2, p[2]); }]; }); }
  var DRUM = {
    sils: function () { return BEANIE_SILS.concat(pawSils()); },
    box: function () { return { x0: -45, x1: 45, y0: -100, y1: 0 }; },
    col: function (th) { return pal(th.color) || FALLBACK.red; },
    draw: function (ctx, th, o, face) { moleBeanie(ctx, this.col(th), face); }
  };
  var BIG = {
    sils: DRUM.sils, box: DRUM.box,
    col: function () { return OAT; },
    draw: function (ctx, th, o, face) { moleBeanie(ctx, OAT, face); }
  };

  // ================================================================= HAT-LESS MOLE HOLDING SOMETHING (shape sign / log slice)
  function holderBody(t) { ell(t, 0, -50, 35, 44, 0); }
  function headAt(y) { return function (t) { ell(t, 0, y, 30, 18, 0); }; }
  function drawHolder(ctx, face, headY) {
    cel(ctx, 'mole.hbody', holderBody, FUR, { s: 4, lw: LW, line: FUR.line, hl: false });
    cel(ctx, 'mole.head' + headY, headAt(headY), FUR, { s: 3.4, lw: LW, line: FUR.line, hl: [-12, headY - 12, 6, 2.6, -0.4] });
    furTuft(ctx, headY - 16.5);
    moleFace(ctx, headY - 6, 0.82, face, { mouth: false, nose: headY + 3 });
  }
  // painted wooden signs: path in the region y −86..−10; grip = where the paws hold it
  var E = 4.5;
  var SIGN = {
    circle:   { b: function (t) { circ(t, 0, -44, 33.5); }, grip: [[-32, -46, 0.2], [32, -46, -0.2]] },
    square:   { b: function (t) { rrect(t, -33, -76, 66, 64, 8); }, grip: [[-32, -42, 0.15], [32, -42, -0.15]] },
    triangle: { b: function (t) { rpoly(t, [[0, -86], [46, -11], [-46, -11]], [7, 6, 6]); }, grip: [[-25, -44, 0.55], [25, -44, -0.55]] },
    star:     { b: function (t) { rpoly(t, starPts(0, -48, 43, 18.5), [4, 2.5]); }, grip: [[-17, -42, 0.3], [17, -42, -0.3]] },
    heart:    { b: function (t) {
      t.moveTo(0, -64);
      t.bezierCurveTo(-8, -90, -46, -90, -44, -60);
      t.bezierCurveTo(-42, -38, -16, -26, 0, -10);
      t.bezierCurveTo(16, -26, 42, -38, 44, -60);
      t.bezierCurveTo(46, -90, 8, -90, 0, -64); t.closePath();
    }, grip: [[-41, -54, 0.2], [41, -54, -0.2]] },
    rect:     { b: function (t) { rrect(t, -46, -66, 92, 50, 8); }, grip: [[-43, -41, 0.15], [43, -41, -0.15]] },
    diamond:  { b: function (t) { rpoly(t, [[0, -88], [37, -49], [0, -10], [-37, -49]], [6, 6, 6, 6]); }, grip: [[-19, -29, 0.75], [19, -29, -0.75]] },
    oval:     { b: function (t) { ell(t, 0, -46, 46, 29, 0); }, grip: [[-43, -46, 0.2], [43, -46, -0.2]] }
  };
  function shapeOf(th) { return SIGN[th.shape] ? th.shape : 'circle'; }
  function gripSils(list, key) { return list.map(function (p, i) { return [key + i, function (t) { ell(t, p[0], p[1], 9.6, 7.2, p[2]); }]; }); }
  var SHAPED = {
    sils: function (th) {
      var nm = shapeOf(th);
      return [['mole.hbody', holderBody], ['mole.head-82', headAt(-82)], ['sign.' + nm, SIGN[nm].b, 2 * E]].concat(gripSils(SIGN[nm].grip, 'sign.' + nm + '.g'));
    },
    box: function (th) {
      var nm = shapeOf(th), b = bbox('sign.' + nm, SIGN[nm].b), e = E + LW / 2, gx = 0;
      SIGN[nm].grip.forEach(function (g) { gx = Math.max(gx, Math.abs(g[0]) + 10); });
      return { x0: Math.min(b.x - e, -gx, -36), x1: Math.max(b.x + b.w + e, gx, 36), y0: -100, y1: Math.min(0, b.y + b.h + e) };
    },
    col: function (th) { return pal(th.color) || FALLBACK.blue; },
    draw: function (ctx, th, o, face) {
      var nm = shapeOf(th), S = SIGN[nm], c = this.col(th), key = 'sign.' + nm, p = P(key, S.b), b = bbox(key, S.b);
      drawHolder(ctx, face, -82);
      ctx.lineJoin = 'round';
      ctx.save(); ctx.translate(1.5, 2.5); ctx.strokeStyle = 'rgba(40,30,20,0.25)'; ctx.lineWidth = 2 * E + LW; strokeP(ctx, p); ctx.restore();
      ctx.strokeStyle = SIGNWOOD.line; ctx.lineWidth = 2 * E + LW; strokeP(ctx, p);          // pale wood edge
      ctx.strokeStyle = SIGNWOOD.dark; ctx.lineWidth = 2 * E; strokeP(ctx, p);
      ctx.save(); ctx.translate(-1, -1.2); ctx.strokeStyle = SIGNWOOD.base; ctx.lineWidth = 2 * E - 1.6; strokeP(ctx, p); ctx.restore();
      ctx.save(); ctx.translate(-1.5, -1.8); ctx.strokeStyle = rgba(SIGNWOOD.light, 0.8); ctx.lineWidth = 1.6; strokeP(ctx, p); ctx.restore();
      cel(ctx, key, S.b, c, { s: 3.6, lw: 2.2, line: c.dark, hl: [b.x + b.w * 0.27, b.y + b.h * 0.2, b.w * 0.09, b.h * 0.04, -0.6],
        inner: function (x) {   // brush strokes / wood grain under the paint
          x.strokeStyle = rgba(c.dark, 0.16); x.lineWidth = 1.4; x.beginPath();
          for (var yy = b.y + 8; yy < b.y + b.h; yy += 9) { x.moveTo(b.x, yy); x.quadraticCurveTo(b.x + b.w / 2, yy + 2.5, b.x + b.w, yy - 1); }
          x.stroke();
          x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 3; x.beginPath();
          x.moveTo(b.x + b.w * 0.2, b.y + b.h * 0.45); x.quadraticCurveTo(b.x + b.w * 0.22, b.y + b.h * 0.27, b.x + b.w * 0.38, b.y + b.h * 0.19); x.stroke();
        } });
      S.grip.forEach(function (g) { drawMolePaw(ctx, g[0], g[1], g[2]); });
    }
  };

  // log slices (dots / glyph)
  var SLC = { y: -42, R: 41, F: 35 };
  function sliceBark(t) { circ(t, 0, SLC.y, SLC.R); }
  function sliceFace(t) { wavyCircle(t, 0, SLC.y, SLC.F, 0.8, 11, 0.6); }
  var SLICE_GRIP = [[-39, -50, 0.35], [39, -50, -0.35]];
  function drawSlice(ctx, face) {
    drawHolder(ctx, face, -84);
    ctx.save(); ctx.translate(1.5, 2.5); ctx.fillStyle = 'rgba(40,30,20,0.25)'; fillP(ctx, P('slice.bark', sliceBark)); ctx.restore();
    cel(ctx, 'slice.bark', sliceBark, { base: LOG.bark, dark: LOG.barkDark, light: LOG.barkLight, line: LOG.line }, { s: 3, lw: LW, hl: false,
      inner: function (x) {
        x.strokeStyle = rgba(LOG.barkDark, 0.6); x.lineWidth = 1.6; x.beginPath();
        for (var i = 0; i < 18; i++) { var a = i * TAU / 18 + 0.1, r0 = SLC.R - 0.5, r1 = SLC.R - 4.5; x.moveTo(Math.cos(a) * r0, SLC.y + Math.sin(a) * r0); x.lineTo(Math.cos(a + 0.05) * r1, SLC.y + Math.sin(a + 0.05) * r1); }
        x.stroke();
      } });
    cel(ctx, 'slice.face', sliceFace, LOG, { s: -2, shade: LOG.dark, lw: 1.8, line: mix(LOG.dark, LOG.line, 0.4), hl: false,
      inner: function (x) {   // faint partial tree rings (never full circles: nothing countable)
        x.strokeStyle = rgba(LOG.dark, 0.45); x.lineWidth = 1.1; x.beginPath();
        x.arc(2, SLC.y + 2, 27, -2.6, -0.4); x.moveTo(2 + 27 * Math.cos(0.5), SLC.y + 2 + 27 * Math.sin(0.5)); x.arc(2, SLC.y + 2, 27, 0.5, 2.2);
        x.moveTo(2 + 19 * Math.cos(-2.2), SLC.y + 1 + 19 * Math.sin(-2.2)); x.arc(2, SLC.y + 1, 19, -2.2, 0.2);
        x.moveTo(2 + 19 * Math.cos(1.2), SLC.y + 1 + 19 * Math.sin(1.2)); x.arc(2, SLC.y + 1, 19, 1.2, 2.9);
        x.stroke();
        x.strokeStyle = rgba(LOG.barkDark, 0.35); x.lineWidth = 1.2; x.beginPath(); x.moveTo(24, SLC.y + 20); x.lineTo(14, SLC.y + 11); x.stroke();
      } });
  }
  function sliceSils(th) { return [['mole.hbody', holderBody], ['mole.head-84', headAt(-84)], ['slice.bark', sliceBark]].concat(gripSils(SLICE_GRIP, 'slice.g')); }
  function sliceBox() { return { x0: -49, x1: 49, y0: -100, y1: 0 }; }

  // acorns: unit acorn (cap half-width 10, from the stem top −14.5 to the nut tip +10), drawn scaled r/10 at (x, y)
  function acornNut(t) { t.moveTo(-8.4, -1.5); t.bezierCurveTo(-9, 6, -4, 9.5, 0, 10.5); t.bezierCurveTo(4, 9.5, 9, 6, 8.4, -1.5); t.closePath(); }
  function acornCap(t) { t.moveTo(-10.2, -0.5); t.bezierCurveTo(-10.8, -8, -5.5, -11, 0, -11); t.bezierCurveTo(5.5, -11, 10.8, -8, 10.2, -0.5); t.quadraticCurveTo(0, 2.6, -10.2, -0.5); t.closePath(); }
  function acornStem(t) { rrect(t, -1.5, -14.5, 3, 5.5, 1.3); }
  function drawAcorn(ctx, x, y, r, on) {
    var s = r / 10;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (on) {
      var gr = ctx.createRadialGradient(0, -1, 4, 0, -1, 22);
      gr.addColorStop(0, 'rgba(255,226,110,0.9)'); gr.addColorStop(1, 'rgba(255,226,110,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, 0, -1, 22); ctx.fill();
    }
    ctx.save(); ctx.translate(1.2, 2); ctx.fillStyle = 'rgba(80,50,20,0.3)'; fillP(ctx, P('acorn.nut', acornNut)); fillP(ctx, P('acorn.cap', acornCap)); ctx.restore();
    ctx.fillStyle = ACORN.capDark; fillP(ctx, P('acorn.stem', acornStem));
    cel(ctx, 'acorn.nut', acornNut, { base: ACORN.nut, dark: ACORN.nutDark, light: ACORN.nutLight, line: '#6E4218' }, { s: 2.2, lw: 2.2, hl: [-3.6, 3, 2.4, 3.4, 0.2] });
    cel(ctx, 'acorn.cap', acornCap, { base: ACORN.cap, dark: ACORN.capDark, light: ACORN.capLight, line: '#4A2E16' }, { s: 1.8, lw: 2.2, hl: false,
      inner: function (q) {   // criss-cross cap texture
        q.strokeStyle = rgba(ACORN.capDark, 0.8); q.lineWidth = 1.1; q.beginPath();
        for (var i = -3; i <= 3; i++) { q.moveTo(i * 4 - 6, 1); q.lineTo(i * 4 + 4, -11); q.moveTo(i * 4 + 6, 1); q.lineTo(i * 4 - 4, -11); }
        q.stroke();
      } });
    if (on) {
      ctx.strokeStyle = '#FFD23F'; ctx.lineWidth = 3.2 / s; ctx.beginPath(); circ(ctx, 0, -1.5, 15); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.1 / s; ctx.beginPath(); circ(ctx, 0, -1.5, 15); ctx.stroke();
    }
    ctx.restore();
  }
  function acornLayout(n) {
    n = Math.max(0, Math.min(12, Math.round(n) || 0));
    var out = [], dx = n <= 5 ? 15.5 : 16.5, dy = n <= 5 ? 17.5 : 18, r = n <= 5 ? 7.4 : 6.4, cy = SLC.y + 1.5;
    var DICE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-0.75, -1], [0.75, -1], [-0.75, 0], [0.75, 0], [-0.75, 1], [0.75, 1]] };
    if (n <= 6) { (DICE[n] || []).forEach(function (p) { out.push([p[0] * dx, cy + p[1] * dy, n === 1 ? 12.5 : n === 2 ? 9.2 : r]); }); return out; }
    var ROWS = { 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 4, 3], 11: [3, 3, 3, 2], 12: [3, 3, 3, 3] }[n], sx = 15.5, sy = ROWS.length > 3 ? 15 : 18, r2 = 5.3;
    if (n === 10) sx = 13.5;
    ROWS.forEach(function (k, row) { for (var i = 0; i < k; i++) out.push([(i - (k - 1) / 2) * sx, cy + 1 + (row - (ROWS.length - 1) / 2) * sy, r2]); });
    return out;
  }
  var DOTS = {
    sils: sliceSils, box: sliceBox,
    col: function () { return LOG; },
    draw: function (ctx, th, o, face) {
      drawSlice(ctx, face);
      var L = acornLayout(num(th.n, 3)), k = Math.round(num(o.count, -1));
      for (var i = 0; i < L.length; i++) drawAcorn(ctx, L[i][0], L[i][1] + L[i][2] * 0.2, L[i][2], k > 0 && i < k);
      SLICE_GRIP.forEach(function (g) { drawMolePaw(ctx, g[0], g[1], g[2]); });
    }
  };

  // glyph slices
  function glyphText(t) { var s = t.text != null ? String(t.text) : t.n != null ? String(t.n) : '?'; return s.length ? s.slice(0, 2) : '?'; }
  function glyphFont(px) { return '900 ' + Math.round(px * 10) / 10 + 'px ' + FONT; }
  function chunkyText(ctx, txt, x, y, maxW, maxH, col) {
    var px = maxH * 1.12;
    ctx.font = glyphFont(px);
    var m = ctx.measureText ? ctx.measureText(txt) : null, w = m && m.width > 0 ? m.width : px * 0.64 * txt.length;
    if (w > maxW) { px *= maxW / w; ctx.font = glyphFont(px); m = ctx.measureText ? ctx.measureText(txt) : null; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var asc = m && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : px * 0.72,
      desc = m && m.actualBoundingBoxDescent >= 0 && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxDescent : 0;
    var by = y + (asc - desc) / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillText(txt, x + 0.9, by + 1.6);
    ctx.fillStyle = mix(col, '#2F2A3A', 0.35); ctx.fillText(txt, x - 0.5, by - 0.6);
    ctx.fillStyle = col; ctx.fillText(txt, x, by);
  }
  var GLYPH = {
    sils: sliceSils, box: sliceBox,
    col: function () { return LOG; },
    draw: function (ctx, th, o, face) {
      var c = pal(th.color), txt = glyphText(th), ink = c ? (c.base === '#FFD23F' ? '#C99A12' : c.base) : INK;
      drawSlice(ctx, face);
      chunkyText(ctx, txt, 0, SLC.y + 1, txt.length > 1 ? 58 : 50, 46, ink);
      SLICE_GRIP.forEach(function (g) { drawMolePaw(ctx, g[0], g[1], g[2]); });
    }
  };

  // ================================================================= FOREST ANIMALS
  // Heads are designed around (0, 0) = head centre (≈ radius 22, nothing above −29), drawn at (0, HY) scaled HS.
  var HY = -62, HS = 1.22, B = 3.2, SH = { x: 0, y: -25, rx: 31, ry: 23 }, PAWX = 24, PAWY = -18;
  var BEE_DARK = { base: '#4A3A2A', dark: '#2A1E14', light: '#7A6450', line: '#2A1E14' };
  var BEE_WING = { base: '#E4F2FB', dark: '#B4D0E2', light: '#FFFFFF', line: '#8FB0C6' };
  var HORN = { base: '#E2D0A6', dark: '#A48C5E', light: '#FFF6DE', line: '#7E6A44' };
  function blackNose(ctx, x, y, rx, ry) {
    cel(ctx, 'nose.' + rx + '.' + ry + '.' + y, function (t) {
      t.moveTo(x - rx, y - ry * 0.55); t.quadraticCurveTo(x, y - ry * 1.25, x + rx, y - ry * 0.55);
      t.quadraticCurveTo(x + rx * 0.9, y + ry * 0.9, x, y + ry); t.quadraticCurveTo(x - rx * 0.9, y + ry * 0.9, x - rx, y - ry * 0.55); t.closePath();
    }, { base: '#2F2A3A', dark: '#1C1824', light: '#6E6880' }, { lw: 1.2, s: 0.8, hl: [x - rx * 0.35, y - ry * 0.35, rx * 0.32, ry * 0.22, -0.3], hlc: 'rgba(255,255,255,0.75)' });
  }
  function smallSmile(ctx, y, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, y - 3); ctx.lineTo(0, y);
    ctx.moveTo(-w, y); ctx.quadraticCurveTo(-w / 2, y + 3, 0, y); ctx.quadraticCurveTo(w / 2, y + 3, w, y); ctx.stroke();
  }
  var AN = {
    owl: {   // baby owl: warm brown, ear tufts, cream face discs, big eyes, small golden beak
      c: { base: '#A57A52', dark: '#6A4A2E', light: '#D9BE96' }, paw: 'wing', chest: '#F1E2C6',
      parts: [
        ['tuftL', function (t) { rpoly(t, [[-20, -11], [-25.5, -29], [-17.5, -22.5], [-14.5, -27], [-8.5, -17]], [3, 1.4, 1.2, 1.4, 3]); }],
        ['tuftR', function (t) { rpoly(t, mirror([[-20, -11], [-25.5, -29], [-17.5, -22.5], [-14.5, -27], [-8.5, -17]]), [3, 1.4, 1.2, 1.4, 3]); }],
        ['head', function (t) { ell(t, 0, 0, 23.5, 21, 0); }]
      ],
      face: function (ctx, c, o) {
        ctx.save(); clipP(ctx, P('owl.head', AN.owl.parts[2][1]));
        ctx.fillStyle = rgba(c.dark, 0.25); ctx.beginPath();         // a darker crown with feather scallops
        ctx.moveTo(-26, -10); ctx.quadraticCurveTo(0, -16, 26, -10); ctx.lineTo(26, -26); ctx.lineTo(-26, -26); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#F3E6CC'; ctx.strokeStyle = rgba(c.dark, 0.6); ctx.lineWidth = 1.4;
        ctx.beginPath(); circ(ctx, -9.5, -1.5, 10.2); ctx.moveTo(19.7, -1.5); ctx.arc(9.5, -1.5, 10.2, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#F3E6CC'; ctx.beginPath(); circ(ctx, -9.5, -1.5, 9.4); ctx.moveTo(18.9, -1.5); ctx.arc(9.5, -1.5, 9.4, 0, TAU); ctx.fill();
        eye(ctx, -9.5, -1.5, 4.6); eye(ctx, 9.5, -1.5, 4.6);
        cheek(ctx, -16.5, 9, 2.8); cheek(ctx, 16.5, 9, 2.8);
        var BK = { base: '#E9A94B', dark: '#A8701E' };
        ctx.lineJoin = 'round';
        if (o > 0.05) {
          oval(ctx, 0, 9.5 + 2.4 * o, 3.4, 1.6 + 2.6 * o, 0, MOUTH);
          ctx.fillStyle = BK.base; ctx.strokeStyle = BK.dark; ctx.lineWidth = 1.3;
          ctx.beginPath(); rpoly(ctx, [[-4, 4], [4, 4], [0, 8.6]], 1.1); ctx.fill(); ctx.stroke();
          ctx.beginPath(); rpoly(ctx, [[-3, 10.5 + 3 * o], [3, 10.5 + 3 * o], [0, 13 + 3 * o]], 0.8); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = BK.base; ctx.strokeStyle = BK.dark; ctx.lineWidth = 1.3;
          ctx.beginPath(); rpoly(ctx, [[-4, 4], [4, 4], [0.5, 11.5]], 1.2); ctx.fill(); ctx.stroke();
        }
        ctx.strokeStyle = rgba(c.dark, 0.85); ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.beginPath();   // brow V
        ctx.moveTo(-17, -12); ctx.quadraticCurveTo(-8, -14, 0, -7); ctx.quadraticCurveTo(8, -14, 17, -12); ctx.stroke();
      }
    },
    frog: {
      c: { base: '#8DBF7A', dark: '#577F48', light: '#D3EAC6' }, paw: 'frog',
      parts: [
        ['eyeL', function (t) { circ(t, -12.5, -16.5, 9.5); }], ['eyeR', function (t) { circ(t, 12.5, -16.5, 9.5); }],
        ['head', function (t) { ell(t, 0, 0, 25.5, 17.5, 0); }]
      ],
      face: function (ctx, c, o) {
        oval(ctx, 0, 8, 17, 7, 0, rgba(c.light, 0.85));
        [-12.5, 12.5].forEach(function (x) {
          cel(ctx, 'frog.w' + x, function (t) { circ(t, x, -16.5, 6.6); }, { base: '#FFFDF5', dark: '#B5C9A8', light: '#FFFFFF' }, { lw: 1.6, s: 1.2, hl: false });
          eye(ctx, x + 0.4, -16, 3.7);
        });
        dot(ctx, -3.5, -4, 1.2, c.dark); dot(ctx, 3.5, -4, 1.2, c.dark);
        cheek(ctx, -17, 2, 4); cheek(ctx, 17, 2, 4);
        if (o > 0.05) {
          var h = 4 + 8 * o;
          var m = function (q) { q.moveTo(-15, 1); q.quadraticCurveTo(0, 4, 15, 1); q.quadraticCurveTo(12, 1 + h, 0, 1 + h); q.quadraticCurveTo(-12, 1 + h, -15, 1); q.closePath(); };
          ctx.fillStyle = MOUTH; ctx.beginPath(); m(ctx); ctx.fill();
          oval(ctx, 0, 1 + h * 0.72, 6, Math.max(0.5, h * 0.22), 0, TONGUE);
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.8; ctx.beginPath(); m(ctx); ctx.stroke();
        } else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-15, 1); ctx.quadraticCurveTo(0, 10, 15, 1); ctx.stroke();
        }
      }
    },
    duck: {   // a fluffy yellow duckling
      c: { base: '#F5DC8E', dark: '#B8963E', light: '#FFF6D2' }, paw: 'wing',
      parts: [
        ['tuft1', function (t) { ell(t, -3.5, -21.5, 3.2, 5.6, -0.35); }], ['tuft2', function (t) { ell(t, 3, -21.5, 2.8, 4.8, 0.4); }],
        ['head', function (t) { circ(t, 0, 0, 22); }]
      ],
      face: function (ctx, c, o) {
        var Bk = { base: '#F2A65A', dark: '#B46A2E', light: '#FAD3A8' };
        eye(ctx, -9, -6, 3.9); eye(ctx, 9, -6, 3.9);
        cheek(ctx, -15.5, 4, 3.8); cheek(ctx, 15.5, 4, 3.8);
        if (o > 0.05) {
          oval(ctx, 0, 10 + 2.5 * o, 10.5, 2.4 + 4.4 * o, 0, MOUTH);
          oval(ctx, 0, 12 + 3.6 * o, 5.5, 1.5 + 1.8 * o, 0, TONGUE);
          ctx.save(); ctx.translate(0, 6.5 * o);
          cel(ctx, 'duck.billL', function (t) { ell(t, 0, 10, 11, 4.4, 0); }, Bk, { lw: 2.2, s: 1.2, hl: false });
          ctx.restore();
          cel(ctx, 'duck.billU', function (t) { ell(t, 0, 5.8, 13, 5, 0); }, Bk, { lw: 2.2, s: 1.2, hl: [-5, 4, 3.5, 1.4, -0.2] });
        } else {
          cel(ctx, 'duck.bill', function (t) { ell(t, 0, 7.5, 13, 6.6, 0); }, Bk, { lw: 2.2, s: 1.4, hl: [-5, 5, 3.5, 1.5, -0.2] });
          ctx.strokeStyle = Bk.dark; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-11, 8); ctx.quadraticCurveTo(0, 11.5, 11, 8); ctx.stroke();
          dot(ctx, -3.5, 4.5, 1.1, Bk.dark); dot(ctx, 3.5, 4.5, 1.1, Bk.dark);
        }
      }
    },
    bear: {   // brown bear cub: round ears, cream muzzle, big black nose
      c: { base: '#A87A52', dark: '#6B4A30', light: '#D8B48C' }, paw: 'paw', belly: true,
      parts: [
        ['earL', function (t) { circ(t, -16.5, -15.5, 7.6); }], ['earR', function (t) { circ(t, 16.5, -15.5, 7.6); }],
        ['head', function (t) { ell(t, 0, 0, 23, 20, 0); }]
      ],
      face: function (ctx, c, o) {
        dot(ctx, -16.5, -15.5, 4, '#E2C2A0'); dot(ctx, 16.5, -15.5, 4, '#E2C2A0');
        eye(ctx, -9, -4.5, 3.6); eye(ctx, 9, -4.5, 3.6);
        cheek(ctx, -15.5, 4.5, 3.4); cheek(ctx, 15.5, 4.5, 3.4);
        cel(ctx, 'bear.muz', function (t) { ell(t, 0, 7, 11, 8.2, 0); }, { base: '#EBD5B4', dark: '#BF9C72', light: '#FFF6E6' }, { lw: 1.8, s: 1.6, hl: false });
        blackNose(ctx, 0, 3.4, 5, 3.6);
        if (o > 0.05) mouth(ctx, 0, 10.5, 4, o, '#6B4A30'); else smallSmile(ctx, 10, 4.4, '#6B4A30');
      }
    },
    mouse: {   // grey field mouse with big pink ears
      c: { base: '#BEB5BA', dark: '#7E7479', light: '#E8E2E5' }, paw: 'paw', pawC: '#E9C4C8', belly: true,
      parts: [
        ['earL', function (t) { circ(t, -18, -15, 13); }], ['earR', function (t) { circ(t, 18, -15, 13); }],
        ['head', function (t) { ell(t, 0, 1, 19.5, 18.5, 0); }]
      ],
      face: function (ctx, c, o) {
        dot(ctx, -18, -14.5, 8.4, '#F2BCC4'); dot(ctx, 18, -14.5, 8.4, '#F2BCC4');
        eye(ctx, -7.5, -1.5, 3.8); eye(ctx, 7.5, -1.5, 3.8);
        cheek(ctx, -13, 6, 3); cheek(ctx, 13, 6, 3);
        oval(ctx, 0, 10, 7.5, 5, 0, rgba(c.light, 0.9));
        dot(ctx, 0, 7, 2.8, '#E58A9E'); dot(ctx, -0.9, 6.2, 0.9, 'rgba(255,255,255,0.8)');
        whiskers(ctx, 9, 6, 19, rgba('#5E5458', 0.55));
        if (o > 0.05) mouth(ctx, 0, 11, 3.6, o, c.dark);
        else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.5; ctx.beginPath();
          ctx.moveTo(-3.4, 10.5); ctx.quadraticCurveTo(-1.7, 12.6, 0, 10.5); ctx.quadraticCurveTo(1.7, 12.6, 3.4, 10.5); ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#A99FA4'; ctx.lineWidth = 0.9;
          ctx.beginPath(); rrect(ctx, -2.2, 11.6, 4.4, 3.4, 0.8); ctx.fill(); ctx.stroke();
        }
      }
    },
    wolf: {   // a soft grey wolf pup: pointed ears, cream muzzle, round eyes — cute, never scary
      c: { base: '#A3A9B4', dark: '#5F6673', light: '#D6DAE1' }, paw: 'paw', belly: true,
      parts: [
        ['earL', function (t) { rpoly(t, [[-22, -8], [-17.5, -27], [-5.5, -16.5]], [3.5, 3, 3.5]); }],
        ['earR', function (t) { rpoly(t, mirror([[-22, -8], [-17.5, -27], [-5.5, -16.5]]), [3.5, 3, 3.5]); }],
        ['head', function (t) { rpoly(t, [[-14, -19], [14, -19], [22, -9], [26, 4], [18, 10], [9, 17], [0, 19], [-9, 17], [-18, 10], [-26, 4], [-22, -9]], [8, 8, 7, 4, 5, 6, 7, 6, 5, 4, 7]); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = '#E9CACE'; ctx.beginPath(); rpoly(ctx, [[-18.5, -10.5], [-16.5, -21.5], [-9, -16]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-18.5, -10.5], [-16.5, -21.5], [-9, -16]]), 2); ctx.fill();
        ctx.save(); clipP(ctx, P('wolf.head', AN.wolf.parts[2][1]));
        ctx.fillStyle = '#F3EADA'; ctx.beginPath();
        rpoly(ctx, [[-27, 4], [-17, 0], [-8, 4], [0, 1], [8, 4], [17, 0], [27, 4], [12, 22], [-12, 22]], 3); ctx.fill();
        ctx.fillStyle = rgba(c.dark, 0.2); ctx.beginPath(); rpoly(ctx, [[-10, -19], [10, -19], [3, -7], [-3, -7]], 3); ctx.fill();
        ctx.restore();
        eye(ctx, -9, -4.5, 3.8); eye(ctx, 9, -4.5, 3.8);
        cheek(ctx, -16, 5, 3.2); cheek(ctx, 16, 5, 3.2);
        cel(ctx, 'wolf.muz', function (t) { ell(t, 0, 6.5, 9.5, 8, 0); }, { base: '#FBF5EA', dark: '#C9BBA2', light: '#FFFFFF' }, { lw: 1.8, s: 1.4, hl: false });
        blackNose(ctx, 0, 2, 4.4, 3.2);
        if (o > 0.05) mouth(ctx, 0, 9.5, 4, o, c.dark); else smallSmile(ctx, 8.5, 4.5, c.dark);
      }
    },
    bee: {   // a round fuzzy bumblebee: warm yellow fur, dark-brown stripes, see-through wings, antennae
      c: { base: '#F6CF4A', dark: '#B8901E', light: '#FFF0B0' }, paw: 'paw', stripe: true,
      parts: [
        ['wingL', function (t) { ell(t, -23, -15, 11, 7.5, -0.55); }, BEE_WING], ['wingR', function (t) { ell(t, 23, -15, 11, 7.5, 0.55); }, BEE_WING],
        ['antL', function (t) { circ(t, -11.5, -25.5, 3.4); }, BEE_DARK], ['antR', function (t) { circ(t, 11.5, -25.5, 3.4); }, BEE_DARK],
        ['head', function (t) {
          var n = 18, r = 21;
          t.moveTo(r, 0);
          for (var i = 1; i <= n; i++) { var a = i * TAU / n, am = a - Math.PI / n; t.quadraticCurveTo(Math.cos(am) * r * 1.07, Math.sin(am) * r * 1.07, Math.cos(a) * r, Math.sin(a) * r); }
          t.closePath();
        }]
      ],
      face: function (ctx, c, o) {
        ctx.strokeStyle = rgba(BEE_WING.line, 0.7); ctx.lineWidth = 1; ctx.beginPath();
        ctx.moveTo(-15, -12); ctx.quadraticCurveTo(-23, -16, -31, -19); ctx.moveTo(15, -12); ctx.quadraticCurveTo(23, -16, 31, -19); ctx.stroke();
        ctx.lineCap = 'round';
        line(ctx, [-5, -17, -8.5, -20.5, -11, -23.5], BEE_DARK.base, 2.4); line(ctx, [5, -17, 8.5, -20.5, 11, -23.5], BEE_DARK.base, 2.4);
        ctx.save(); clipP(ctx, P('bee.head', AN.bee.parts[4][1]));
        ctx.fillStyle = BEE_DARK.base; ctx.beginPath(); ctx.moveTo(-26, -14); ctx.quadraticCurveTo(0, -22, 26, -14); ctx.lineTo(26, -30); ctx.lineTo(-26, -30); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgba(BEE_DARK.base, 0.85); ctx.beginPath(); ctx.moveTo(-26, 17); ctx.quadraticCurveTo(0, 12, 26, 17); ctx.lineTo(26, 30); ctx.lineTo(-26, 30); ctx.closePath(); ctx.fill();
        ctx.restore();
        eye(ctx, -8, -2, 4.2); eye(ctx, 8, -2, 4.2);
        cheek(ctx, -14, 6, 3.4); cheek(ctx, 14, 6, 3.4);
        mouth(ctx, 0, 6.5, o > 0.05 ? 4.2 : 4, o > 0.05 ? o : 0, BEE_DARK.base);
      }
    },
    goat: {   // a goat kid: cream-white, tiny horns, floppy ears, a little beard
      c: { base: '#F7F2E8', dark: '#B5A892', light: '#FFFFFF' }, paw: 'hoof', hoof: '#8A7A6A', belly: false,
      parts: [
        ['hornL', function (t) { rpoly(t, [[-11.5, -15], [-13, -24], [-19, -30.5], [-15.5, -22.5], [-5, -18.5]], [2, 3, 1.6, 2, 2]); }, HORN],
        ['hornR', function (t) { rpoly(t, mirror([[-11.5, -15], [-13, -24], [-19, -30.5], [-15.5, -22.5], [-5, -18.5]]), [2, 2, 1.6, 3, 2]); }, HORN],
        ['earL', function (t) { ell(t, -21.5, -1, 10.5, 4.4, 0.6); }], ['earR', function (t) { ell(t, 21.5, -1, 10.5, 4.4, -0.6); }],
        ['beard', function (t) { rpoly(t, [[-5.5, 15], [5.5, 15], [0.5, 31]], [2, 2, 2.4]); }],
        ['head', function (t) { ell(t, 0, 0, 16.5, 22, 0); }]
      ],
      face: function (ctx, c, o) {
        oval(ctx, -22, -0.5, 6.5, 2, 0.6, '#EFC4BE'); oval(ctx, 22, -0.5, 6.5, 2, -0.6, '#EFC4BE');
        ctx.strokeStyle = rgba(HORN.dark, 0.7); ctx.lineWidth = 1; ctx.beginPath();
        ctx.moveTo(-13.5, -22); ctx.lineTo(-10, -21.5); ctx.moveTo(-15, -25.5); ctx.lineTo(-12.5, -25.5);
        ctx.moveTo(13.5, -22); ctx.lineTo(10, -21.5); ctx.moveTo(15, -25.5); ctx.lineTo(12.5, -25.5); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ell(ctx, -3, -17, 5, 3.6, -0.5); ell(ctx, 3, -17.5, 4.6, 3.4, 0.5); ctx.fill();   // forelock
        eye(ctx, -7.5, -5, 3.7); eye(ctx, 7.5, -5, 3.7);
        cheek(ctx, -12, 4, 2.8); cheek(ctx, 12, 4, 2.8);
        cel(ctx, 'goat.muz', function (t) { ell(t, 0, 10, 9.5, 7, 0); }, { base: '#F2E7DA', dark: '#CDBBA6', light: '#FFFFFF' }, { lw: 1.6, s: 1.2, hl: false });
        oval(ctx, -3.2, 8, 1.2, 1.9, 0.3, '#6E5048'); oval(ctx, 3.2, 8, 1.2, 1.9, -0.3, '#6E5048');
        if (o > 0.05) mouth(ctx, 0, 12, 3.4, o, '#7A5048'); else smallSmile(ctx, 12.5, 3.2, '#7A5048');
      }
    }
  };
  function animalOf(th) {
    var a = th && th.animal;
    if (AN[a]) return a;
    if (ANIMAL_ALIAS[a]) return ANIMAL_ALIAS[a];
    return 'owl';
  }
  function headParts(t, a) { a.parts.forEach(function (p) { p[1](t); }); }
  function headUnion(ctx, a, name, w, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round';
    for (var i = 0; i < a.parts.length; i++) { var p = P(name + '.' + a.parts[i][0], a.parts[i][1]); strokeP(ctx, p); fillP(ctx, p); }
  }
  /** the head (slate sticker border + parts + face) at the current origin (head units) */
  function drawHead(ctx, name, open, face) {
    var a = AN[name];
    ctx.save(); ctx.translate(0.8, 1.6); headUnion(ctx, a, name, 2 * B + 1.6, 'rgba(60,45,40,0.18)'); ctx.restore();
    headUnion(ctx, a, name, 2 * B, SLATE);
    for (var i = 0; i < a.parts.length; i++) {
      var pp = a.parts[i], main = pp[0] === 'head';
      cel(ctx, name + '.' + pp[0], pp[1], pp[2] || a.c, { lw: 2.2, s: main ? 3.6 : 2, under: pp[0] === 'beard' });
    }
    a.face(ctx, a.c, open);
    if (face === 'giggle') laughLines(ctx, 24, -12, 0.85, SLATE);
    if (face === 'yay') { sparkle(ctx, 27, -22, 5, '#FFFFFF'); sparkle(ctx, -28, -16, 3.6, '#FFFFFF'); }
  }
  function shoulderPath() { return function (t) { ell(t, SH.x, SH.y, SH.rx, SH.ry, 0); }; }
  function pawPath(kind, sd) {
    var x = sd * PAWX, y = PAWY;
    if (kind === 'hoof') return function (t) { rrect(t, x - 8.5, y - 7, 17, 14, 6.5); };
    if (kind === 'wing') return function (t) { ell(t, x, y - 1, 12.5, 7.5, sd * 0.25); circ(t, x + sd * 7.5, y + 4, 4.4); circ(t, x + sd * 0.8, y + 5.6, 4.4); circ(t, x - sd * 6, y + 5, 4); };
    if (kind === 'frog') return function (t) { ell(t, x, y, 10, 6.6, 0); circ(t, x - 6.2, y + 4.4, 3.2); circ(t, x, y + 5.4, 3.2); circ(t, x + 6.2, y + 4.4, 3.2); };
    return function (t) { ell(t, x, y, 10, 7.5, 0); };
  }
  function drawBodyAndPaws(ctx, name, part) {
    var a = AN[name], kind = a.paw || 'paw';
    if (part !== 'paws') {
      var sb = shoulderPath(), sp = P(name + '.sh', sb);
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * B + 0.4; ctx.lineJoin = 'round'; strokeP(ctx, sp); ctx.fillStyle = SLATE; fillP(ctx, sp);
      cel(ctx, name + '.sh', sb, a.c, { lw: 2, s: 3, hl: false });
      ctx.save(); clipP(ctx, sp);
      if (a.chest) {   // owl: cream chest with feather scallops
        oval(ctx, 0, -18, 17, 14, 0, a.chest);
        ctx.strokeStyle = rgba(a.c.dark, 0.45); ctx.lineWidth = 1.3; ctx.beginPath();
        [[-8, -26], [0, -28], [8, -26], [-4, -19], [4, -19]].forEach(function (q) { ctx.moveTo(q[0] - 3.5, q[1]); ctx.quadraticCurveTo(q[0], q[1] + 3, q[0] + 3.5, q[1]); });
        ctx.stroke();
      }
      if (name === 'duck') {
        ctx.strokeStyle = rgba(a.c.dark, 0.5); ctx.lineWidth = 1.4; ctx.beginPath();
        [-14, 0, 14].forEach(function (x) { ctx.moveTo(x - 6, -30); ctx.quadraticCurveTo(x, -25, x + 6, -30); }); ctx.stroke();
      }
      if (a.stripe) { ctx.fillStyle = BEE_DARK.base; ctx.fillRect(-40, -32, 80, 7); ctx.fillRect(-40, -18, 80, 6); }
      if (a.belly) oval(ctx, 0, -17, 15, 10, 0, rgba(a.c.light, 0.6));
      if (name === 'goat') oval(ctx, 0, -18, 14, 9, 0, 'rgba(255,255,255,0.7)');
      ctx.restore();
      if (part === 'body') return;
    }
    [-1, 1].forEach(function (sd) {
      var b = pawPath(kind, sd), key = name + '.paw' + sd, p = P(key, b);
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * B; ctx.lineJoin = 'round'; strokeP(ctx, p);
      ctx.fillStyle = SLATE; fillP(ctx, p);
      cel(ctx, key, b, a.c, { lw: 2, s: 1.8, hl: false, under: kind === 'frog' || kind === 'wing' });
      var x = sd * PAWX, y = PAWY;
      ctx.lineCap = 'round';
      if (kind === 'hoof') {
        ctx.save(); clipP(ctx, p); ctx.fillStyle = a.hoof || '#6E5B50'; ctx.fillRect(x - 10, y + 1.5, 20, 8); ctx.restore();
        line(ctx, [x, y + 2, x, y + 7], rgba(a.c.dark, 0.9), 1.6);
        ctx.strokeStyle = lineOf(a.c); ctx.lineWidth = 2; strokeP(ctx, p);
      } else if (kind === 'wing') {
        ctx.strokeStyle = rgba(a.c.dark, 0.6); ctx.lineWidth = 1.3; ctx.beginPath();
        ctx.moveTo(x - sd * 7, y - 1); ctx.quadraticCurveTo(x, y + 2, x + sd * 7, y - 0.5); ctx.stroke();
      } else if (kind === 'paw') {
        line(ctx, [x - 3.2, y + 2, x - 3.2, y + 6.5], rgba(a.c.dark, 0.85), 1.5);
        line(ctx, [x + 3.2, y + 2, x + 3.2, y + 6.5], rgba(a.c.dark, 0.85), 1.5);
        if (a.pawC) dot(ctx, x, y - 1.5, 2.6, a.pawC);
      }
    });
  }
  function songLines(ctx, s) {
    if (s < 0.05) return;
    ctx.save(); ctx.globalAlpha *= clamp01(s * 1.5); ctx.lineCap = 'round';
    [[12, 1], [19, 0.8]].forEach(function (q) {
      var r = q[0], cx = 34, cy = HY - 10;
      [[cx, -0.85, 0.15], [-cx, Math.PI - 0.15, Math.PI + 0.85]].forEach(function (A) {
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(A[0], cy, r, A[1], A[2]); ctx.stroke();
        ctx.strokeStyle = SLATE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(A[0], cy, r, A[1], A[2]); ctx.stroke();
      });
    });
    ctx.restore();
  }
  function headBoxU(name) { return bbox('head.' + name, function (t) { headParts(t, AN[name]); }); }
  var FACE_OPEN = { idle: 0, peek: 0, boo: 0.85, giggle: 0.45, yay: 0.65 };
  var ANIMAL = {
    box: function (th) {
      var name = animalOf(th), hb = headBoxU(name), pad = B * HS;
      var hx0 = hb.x * HS - pad, hx1 = (hb.x + hb.w) * HS + pad;
      return { x0: Math.min(hx0, -(PAWX + 13 + B), -(SH.rx + B)), x1: Math.max(hx1, PAWX + 13 + B, SH.rx + B), y0: HY + hb.y * HS - pad, y1: 0 };
    },
    col: function (th) { return AN[animalOf(th)].c; },
    outline: function (ctx, th, w, col) {     // stroke the silhouette w wider than the sticker border
      var name = animalOf(th), a = AN[name];
      ctx.strokeStyle = col; ctx.lineJoin = 'round';
      ctx.lineWidth = 2 * B + w; strokeP(ctx, P(name + '.sh', shoulderPath()));
      [-1, 1].forEach(function (sd) { strokeP(ctx, P(name + '.paw' + sd, pawPath(a.paw || 'paw', sd))); });
      ctx.save(); ctx.translate(0, HY); ctx.scale(HS, HS); ctx.lineWidth = (2 * B * HS + w) / HS;
      for (var i = 0; i < a.parts.length; i++) strokeP(ctx, P(name + '.' + a.parts[i][0], a.parts[i][1]));
      ctx.restore();
    },
    draw: function (ctx, th, o, face) {
      var name = animalOf(th), open = Math.max(clamp01(o.sing), FACE_OPEN[face] || 0);
      drawBodyAndPaws(ctx, name, 'body');
      ctx.save(); ctx.translate(FS.look * 2.5, HY - 1.5 * clamp01(o.sing)); ctx.scale(HS, HS); drawHead(ctx, name, open, face); ctx.restore();
      drawBodyAndPaws(ctx, name, 'paws');
      songLines(ctx, clamp01(o.sing));
    }
  };

  var K = { drum: DRUM, shape: SHAPED, big: BIG, dots: DOTS, animal: ANIMAL, glyph: GLYPH };
  function kindOf(th) { return K[th && th.kind] || DRUM; }
  function boxRaw(th) { return kindOf(th).box(th || {}); }
  function boxU(th) {           // design-unit box {w, h, cy}; h = anchor → top
    var r = boxRaw(th), w = Math.min(100, 2 * Math.max(-r.x0, r.x1)), h = Math.min(100, -r.y0);
    return { w: w, h: h, cy: Math.max(-h + 0.5, (Math.max(-100, r.y0) + r.y1) / 2) };
  }
  function outlineOf(ctx, th, w, col) {
    var Kd = kindOf(th);
    if (Kd.outline) { Kd.outline(ctx, th, w, col); return; }
    ctx.strokeStyle = col; ctx.lineJoin = 'round';
    Kd.sils(th || {}).forEach(function (s) { ctx.lineWidth = LW + (s[2] || 0) + w; strokeP(ctx, P(s[0], s[1])); });
  }

  // ================================================================= PUBLIC: peekers
  function bodyBox(thing, size) {
    size = num(size, 112); if (!(size > 0)) size = 112;
    var b = boxU(thing || {}), s = size / 100;
    return { w: Math.min(size, b.w * s), h: Math.min(size, b.h * s), cy: b.cy * s };
  }
  /** y (px, negative = above the anchor) of the eye line: the peek phase should raise the peeker until this clears the rim. */
  function eyeY(thing, size) {
    size = num(size, 112); var th = thing || {}, k = th.kind, u;
    if (k === 'animal') u = HY - 4 * HS;
    else if (k === 'shape') u = -88;
    else if (k === 'dots' || k === 'glyph') u = -90;
    else u = -50;
    return u * size / 100;
  }
  function thingKey(t) {
    if (!t) return '?';
    return [t.kind, t.color || '', t.shape || '', t.n != null ? t.n : '', t.animal || '', t.text != null ? t.text : ''].join(':');
  }

  function drawDrum(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 112); if (!(size > 0)) return;
    var o = opt || {}, Kd = kindOf(thing), pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001) return;
    var b = boxU(thing), s = size / 100 * pop;
    var glow = clamp01(o.glow), dull = !!(+o.dull), ring = dull ? 0 : clamp01(o.ring), dim = clamp01(o.dim);
    var sq = Math.max(0.5, Math.min(1.5, num(o.sq, 1))), skin = clamp01(o.skin), wob = 1 + 0.07 * skin * Math.sin(num(o.skinPh, 0));
    var cy = b.cy, face = setFace(o);
    ctx.save();
    try {
      ctx.scale(s, s);
      if (dim > 0) ctx.globalAlpha *= 1 - 0.55 * dim;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (glow > 0.01) {          // soft gold halo (not squashed)
        var R = 62 + 16 * glow, gr = ctx.createRadialGradient(0, cy, R * 0.2, 0, cy, R);
        gr.addColorStop(0, 'rgba(255,230,140,' + (0.75 * glow).toFixed(3) + ')');
        gr.addColorStop(0.55, 'rgba(255,214,100,' + (0.42 * glow).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(255,210,90,0)');
        ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, 0, cy, R); ctx.fill();
      }
      ctx.scale(wob / Math.sqrt(sq), sq / wob);
      if (glow > 0.01) outlineOf(ctx, thing, 8 + 6 * glow, 'rgba(255,236,160,' + (0.9 * glow).toFixed(3) + ')');
      outlineOf(ctx, thing, 2.4, 'rgba(255,255,255,0.55)');           // thin light rim: reads on the dark hole opening
      if (ring > 0.01) outlineOf(ctx, thing, 5 + 9 * ring, 'rgba(255,250,225,' + (0.92 * ring).toFixed(3) + ')');
      Kd.draw(ctx, thing, o, face);
      if (ring > 0.01) {          // sparkle burst: 8 rays of little stars + an expanding gold ring
        var f = 1 - ring, RR = 52 + 26 * f;
        ctx.strokeStyle = 'rgba(255,214,90,' + (0.8 * ring).toFixed(3) + ')'; ctx.lineWidth = 3 * ring + 0.5;
        ctx.beginPath(); circ(ctx, 0, cy, RR); ctx.stroke();
        for (var k = 0; k < 8; k++) {
          var a = k * TAU / 8 + 0.2, rr = RR + 4 + 8 * f, x = Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.92;
          sparkle(ctx, x, y, (k % 2 ? 4 : 6.5) * (0.5 + ring), k % 2 ? 'rgba(255,226,120,' + ring.toFixed(3) + ')' : 'rgba(255,255,255,' + ring.toFixed(3) + ')');
        }
      }
    } finally { resetFace(); ctx.restore(); }
  }


  // ================================================================= HOLES in the meadow (unit space: w = 100, origin = opening centre)
  var HD = 45;                                   // the hole's front reaches y + 45 (= 0.45 w); shadow below
  var GRASS = [                                  // mound / moss / fern tints per season (desaturated, below the green answer)
    { base: '#97BA74', dark: '#72935A', light: '#BCD89E', line: '#557A42', tuft: '#7FB069', tuftD: '#5E9150' },
    { base: '#93B672', dark: '#72935A', light: '#B9D59A', line: '#557A42', tuft: '#7FB069', tuftD: '#5E9150' },
    { base: '#ABAF6E', dark: '#83874E', light: '#CBCD95', line: '#646838', tuft: '#A2A060', tuftD: '#7C7A42' },
    { base: '#A4AE94', dark: '#7F8A72', light: '#C6CDB8', line: '#5E6852', tuft: '#8E9A7C', tuftD: '#6C785C' }
  ];
  var SNOWMOUND = { base: '#EDF2F8', dark: '#C5D1E1', light: '#FFFFFF', line: '#93A3BA' };
  function holeShadow(ctx) {
    ctx.fillStyle = 'rgba(50,40,25,0.22)'; ctx.beginPath(); ell(ctx, 0, 0, 60, 6.5, 0); ctx.fill();
  }
  function openEll(H) { return function (t) { ell(t, 0, 0, H.orx, H.ory, 0); }; }
  /** the dark inside of an elliptic opening, with a lighter far-wall crescent */
  function insideFill(ctx, H, wall) {
    var p = P('hole.open.' + H.name, openEll(H));
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = wall; ctx.fillRect(-H.orx - 2, -H.ory - 2, 2 * H.orx + 4, 2 * H.ory + 4);
    var gr = ctx.createLinearGradient(0, -H.ory, 0, H.ory);
    gr.addColorStop(0, INSIDE[0]); gr.addColorStop(1, INSIDE[1]);
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, 0, H.ory * 0.42, H.orx - 1.5, H.ory, 0); ctx.fill();
    ctx.restore();
  }
  function tuft(ctx, x, y, s, g, flip) {         // a grass tuft: 5 blades
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    var B5 = [[-5, -9, -1.2, g.tuftD], [-2, -13, 0.8, g.tuft], [1.5, -11, 2.2, g.tuftD], [4, -14, 4, g.tuft], [6.5, -8, 5.5, g.tuftD]];
    B5.forEach(function (b) {
      ctx.fillStyle = b[3]; ctx.beginPath(); ctx.moveTo(b[2] - 2.2, 0.5); ctx.quadraticCurveTo(b[0] * 0.6, b[1] * 0.55, b[0], b[1]);
      ctx.quadraticCurveTo(b[0] * 0.4 + 1, b[1] * 0.5, b[2] + 2.2, 0.5); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
  }
  function daisy(ctx, x, y, s, petal, mid) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = petal; ctx.strokeStyle = 'rgba(120,110,90,0.5)'; ctx.lineWidth = 0.7;
    for (var i = 0; i < 5; i++) { var a = i * TAU / 5 - Math.PI / 2; ctx.beginPath(); ell(ctx, Math.cos(a) * 2.6, Math.sin(a) * 2.6, 2.3, 1.5, a); ctx.fill(); ctx.stroke(); }
    dot(ctx, 0, 0, 1.6, mid);
    ctx.restore();
  }
  function blossom(ctx, x, y, s) { daisy(ctx, x, y, s, '#F7C9D6', '#F2C14E'); }
  function fallenLeaf(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s);
    ctx.fillStyle = LEAF.base; ctx.strokeStyle = LEAF.dark; ctx.lineWidth = 1.1; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-8, 0);
    ctx.quadraticCurveTo(-6, -4.5, -2, -3); ctx.quadraticCurveTo(0, -6.5, 2.5, -3.2); ctx.quadraticCurveTo(6, -5, 8, 0);
    ctx.quadraticCurveTo(6, 5, 2.5, 3.2); ctx.quadraticCurveTo(0, 6.5, -2, 3); ctx.quadraticCurveTo(-6, 4.5, -8, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 0.6); ctx.lineTo(6, 0); ctx.stroke();
    ctx.fillStyle = rgba(LEAF.light, 0.6); ctx.beginPath(); ell(ctx, -2, -1.6, 3, 1, -0.1); ctx.fill();
    ctx.restore();
  }
  /** a soft snow blob band: points along the top of a surface; thickness th; drips */
  function snowCap(ctx, key, build) {
    var p = P(key, build);
    ctx.fillStyle = SNOW.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    var b = bbox(key, build);
    ctx.fillStyle = SNOW.dark; ctx.translate(0, 3); ctx.fillRect(b.x - 2, b.y + b.h * 0.55, b.w + 4, b.h);
    ctx.translate(0, -3); ctx.fillStyle = SNOW.base; ctx.translate(-1.5, -2.2); fillP(ctx, p);
    ctx.restore();
    ctx.strokeStyle = SNOW.line; ctx.lineWidth = 1.4; strokeP(ctx, p);
  }
  function glowRing(ctx, H, glow) {
    if (glow <= 0.01) return;
    ctx.strokeStyle = 'rgba(255,214,90,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 3.5 + 2.5 * glow;
    ctx.beginPath(); ell(ctx, 0, 0, H.orx + 4, H.ory + 3, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * glow).toFixed(3) + ')'; ctx.lineWidth = 1.3; ctx.beginPath(); ell(ctx, 0, 0, H.orx + 4, H.ory + 3, 0); ctx.stroke();
  }

  // ---- 0 burrow in a grassy mound
  function moundPath(t) { t.moveTo(-61, 41); t.bezierCurveTo(-62, 14, -42, -18, 0, -19); t.bezierCurveTo(42, -18, 62, 14, 61, 41); t.quadraticCurveTo(0, 50, -61, 41); t.closePath(); }
  function moundSnow(t) {
    t.moveTo(-50, 4); t.bezierCurveTo(-46, -10, -28, -19.5, 0, -20.5); t.bezierCurveTo(28, -19.5, 46, -10, 50, 4);
    t.quadraticCurveTo(53, 12, 48, 13); t.quadraticCurveTo(43, 13, 42, 9); t.quadraticCurveTo(0, 22, -42, 9);
    t.quadraticCurveTo(-44, 15, -49, 13); t.quadraticCurveTo(-54, 11, -50, 4); t.closePath();
  }
  function soilRing(t) { ell(t, 0, 0.5, 51, 13.5, 0); }
  function holeBurrow(ctx, H, season, glow) {
    var g = GRASS[season], mc = season === 3 ? SNOWMOUND : g;
    cel(ctx, 'hole.mound.' + season, moundPath, mc, { s: 5, lw: 2.6, hl: [-30, -6, 12, 4, -0.35],
      inner: function (x) {
        x.strokeStyle = rgba(mc.dark, season === 3 ? 0.4 : 0.55); x.lineWidth = 1.4; x.beginPath();
        [[-44, 22], [-30, 34], [-12, 28], [10, 36], [28, 26], [44, 34], [-52, 32], [50, 18]].forEach(function (q) { x.moveTo(q[0], q[1]); x.lineTo(q[0] - 1.5, q[1] - 4.5); x.moveTo(q[0] + 2.5, q[1]); x.lineTo(q[0] + 3.5, q[1] - 4); });
        x.stroke();
      } });
    // soil spill fanning down the front of the mound
    ctx.fillStyle = H.rim.base; ctx.beginPath(); ctx.moveTo(-34, 8); ctx.quadraticCurveTo(-26, 22, -8, 24); ctx.quadraticCurveTo(0, 27, 10, 24); ctx.quadraticCurveTo(28, 21, 34, 8); ctx.closePath(); ctx.fill();
    [[-14, 22, 1.6], [6, 25, 1.3], [18, 21, 1.5], [-24, 17, 1.2]].forEach(function (q) { dot(ctx, q[0], q[1], q[2], H.rim.dark); });
    // earthy rim ring
    cel(ctx, 'hole.soil', soilRing, H.rim, { s: -2.2, shade: H.rim.light, lw: 2.4, hl: false });
    ctx.strokeStyle = rgba(H.rim.dark, 0.55); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 1.5, 47, 12, 0, 0.25, Math.PI - 0.25); ctx.stroke();
    insideFill(ctx, H, mix(H.rim.dark, INSIDE[0], 0.4));
    ctx.strokeStyle = rgba(H.rim.line, 0.9); ctx.lineWidth = 1.6; ctx.beginPath(); ell(ctx, 0, 0, H.orx, H.ory, 0); ctx.stroke();
    if (season === 3) {   // a thin snow line on the front lip
      ctx.strokeStyle = SNOW.base; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.ellipse(0, 1.5, 49, 13, 0, 0.35, Math.PI - 0.35); ctx.stroke();
    }
    glowRing(ctx, H, glow);
    // tufts + daisies on the mound front
    tuft(ctx, -52, 22, 1.1, g); tuft(ctx, 53, 26, 1.05, g, true); tuft(ctx, -27, 38, 0.95, g, true); tuft(ctx, 31, 40, 1, g);
    if (season !== 3) tuft(ctx, -46, -2, 0.9, g);
    if (season !== 3) { daisy(ctx, -40, 30, 1, '#FFFFFF', '#F2C14E'); daisy(ctx, 44, 34, 0.9, '#FFFFFF', '#F2C14E'); }
    if (season === 0) { blossom(ctx, -18, 34, 1.15); blossom(ctx, 16, 31, 1.05); }
    if (season === 2) fallenLeaf(ctx, 28, 16, 1.2, 0.5);
  }

  // ---- 1 hollow tree stump
  function stumpBody(t) {
    t.moveTo(-49, 0); t.lineTo(-49.5, 28); t.quadraticCurveTo(-51, 36, -58, 41); t.quadraticCurveTo(-46, 44, -34, 42);
    t.quadraticCurveTo(0, 46, 34, 42); t.quadraticCurveTo(46, 44, 58, 41); t.quadraticCurveTo(51, 36, 49.5, 28); t.lineTo(49, 0); t.closePath();
  }
  function stumpTop(t) { ell(t, 0, 0, 50, 13, 0); }
  function stumpSnow(t) {
    t.moveTo(-51, -1); t.bezierCurveTo(-50, -12, -24, -16, 0, -16); t.bezierCurveTo(24, -16, 50, -12, 51, -1);
    t.quadraticCurveTo(52, 7, 47, 8); t.quadraticCurveTo(44, 14, 40, 9); t.quadraticCurveTo(20, 16, 0, 15.5); t.quadraticCurveTo(-14, 16, -22, 14);
    t.quadraticCurveTo(-26, 20, -30, 13); t.quadraticCurveTo(-44, 10, -48, 7); t.quadraticCurveTo(-53, 5, -51, -1); t.closePath();
  }
  function holeStump(ctx, H, season, glow) {
    var c = H.body;
    cel(ctx, 'hole.stump', stumpBody, c, { s: 7, lw: 2.6, hl: false,
      inner: function (x) {
        x.strokeStyle = rgba(c.line, 0.55); x.lineWidth = 1.8; x.beginPath();
        [-40, -27, -13, 1, 15, 29, 41].forEach(function (bx, i) { x.moveTo(bx, 6); x.quadraticCurveTo(bx + (i % 2 ? 3 : -3), 22, bx + (i % 2 ? -1 : 1), 40); });
        x.stroke();
        x.strokeStyle = rgba(c.light, 0.6); x.lineWidth = 2.4; x.beginPath(); x.moveTo(-44, 8); x.quadraticCurveTo(-46, 22, -43, 34); x.stroke();
      } });
    cel(ctx, 'hole.stumptop', stumpTop, H.rim, { s: -1.6, shade: H.rim.light, lw: 2.4, line: c.line, hl: false });
    ctx.strokeStyle = rgba(H.rim.dark, 0.85); ctx.lineWidth = 1.1; ctx.beginPath(); ell(ctx, 0, 0, 46.5, 11.8, 0); ctx.stroke();
    ctx.strokeStyle = rgba(c.base, 0.9); ctx.lineWidth = 2.2; ctx.beginPath(); ell(ctx, 0, 0, 49, 12.6, 0); ctx.stroke();
    insideFill(ctx, H, mix(c.dark, INSIDE[0], 0.35));
    ctx.strokeStyle = rgba(H.rim.dark, 0.9); ctx.lineWidth = 1.4; ctx.beginPath(); ell(ctx, 0, 0, H.orx + 1, H.ory + 0.6, 0); ctx.stroke();
    if (season === 3) {   // snow on the cut rim (not over the hollow), dripping over the edge
      ctx.save(); ctx.beginPath(); ctx.rect(-70, -40, 140, 80); ell(ctx, 0, 0, H.orx + 0.5, H.ory + 0.5, 0); ctx.clip('evenodd');
      snowCap(ctx, 'hole.stump.snow', stumpSnow); ctx.restore();
    }
    glowRing(ctx, H, glow);
    // a little tan mushroom at the base (neutral, never an answer red)
    ctx.fillStyle = '#F1E6D0'; ctx.strokeStyle = '#A8906C'; ctx.lineWidth = 1.4; ctx.beginPath(); rrect(ctx, 37, 33, 5.5, 9, 2.4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#C9A27A'; ctx.strokeStyle = '#8A6A48'; ctx.beginPath(); ctx.moveTo(31, 35); ctx.quadraticCurveTo(39.5, 22, 48, 35); ctx.closePath(); ctx.fill(); ctx.stroke();
    dot(ctx, 37, 30.5, 1.3, '#F6EBD6'); dot(ctx, 42.5, 31.5, 1.1, '#F6EBD6');
    if (season === 3) { ctx.fillStyle = SNOW.base; ctx.beginPath(); ctx.moveTo(32, 33); ctx.quadraticCurveTo(39.5, 21.5, 47, 33); ctx.quadraticCurveTo(39.5, 28, 32, 33); ctx.fill(); }
    tuft(ctx, -54, 43, 0.9, GRASS[season]); tuft(ctx, 26, 44, 0.8, GRASS[season], true);
    if (season === 0) { blossom(ctx, -30, 24, 1.15); blossom(ctx, -18, 33, 1); }
    if (season === 2) fallenLeaf(ctx, -18, 28, 1.25, -0.4);
  }

  // ---- 2 hollow log lying sideways, seen end-on: the dark arch IS the opening
  var LOGC = { y: -1, R: 46, F: 40.5 };
  function logBark(t) { circ(t, 0, LOGC.y, LOGC.R); }
  function logFace(t) { circ(t, 0, LOGC.y, LOGC.F); }
  function logHollow(H) { return function (t) { t.moveTo(-H.orx, 0); t.arc(0, 0, H.orx, Math.PI, TAU); t.ellipse(0, 0, H.orx, H.ory, 0, 0, Math.PI); t.closePath(); }; }
  function logMoss(t) {
    var R0 = 41, R1 = 50.5, a0 = -2.55, a1 = -0.6, N = 14;
    for (var i = 0; i <= N; i++) { var a = a0 + (a1 - a0) * i / N, r = R1 + (i % 2 ? 1.6 : -0.6); if (i === 0) t.moveTo(Math.cos(a) * r, LOGC.y + Math.sin(a) * r); else t.lineTo(Math.cos(a) * r, LOGC.y + Math.sin(a) * r); }
    t.arc(0, LOGC.y, R0 + 3, a1, a0, true);
    t.quadraticCurveTo(Math.cos(a0) * 38, LOGC.y + Math.sin(a0) * 38 + 5, Math.cos(a0) * 41, LOGC.y + Math.sin(a0) * 41); t.closePath();
  }
  function logSnow(t) {
    var a0 = -2.75, a1 = -0.39, N = 16;
    for (var i = 0; i <= N; i++) { var a = a0 + (a1 - a0) * i / N, r = 51.5 + 2.5 * Math.sin(i * 1.7); if (i === 0) t.moveTo(Math.cos(a) * r, LOGC.y + Math.sin(a) * r); else t.lineTo(Math.cos(a) * r, LOGC.y + Math.sin(a) * r); }
    t.arc(0, LOGC.y, 43, a1, a0, true); t.closePath();
  }
  function holeLog(ctx, H, season, glow) {
    var c = H.body, g = GRASS[season];
    tuft(ctx, -46, 43, 1, g); tuft(ctx, 47, 43, 1, g, true);
    cel(ctx, 'hole.logbark', logBark, c, { s: 4, lw: 2.6, hl: false,
      inner: function (x) {
        x.strokeStyle = rgba(c.line, 0.6); x.lineWidth = 1.8; x.beginPath();
        for (var i = 0; i < 22; i++) { var a = i * TAU / 22 + 0.12, r0 = LOGC.R - 0.5, r1 = LOGC.R - 4.8; x.moveTo(Math.cos(a) * r0, LOGC.y + Math.sin(a) * r0); x.lineTo(Math.cos(a + 0.06) * r1, LOGC.y + Math.sin(a + 0.06) * r1); }
        x.stroke();
      } });
    cel(ctx, 'hole.logface', logFace, H.rim, { s: -1.8, shade: H.rim.light, lw: 2, line: c.line, hl: false });
    ctx.strokeStyle = rgba(H.rim.dark, 0.8); ctx.lineWidth = 1.1; ctx.beginPath(); circ(ctx, 0, LOGC.y, 38.3); ctx.stroke();
    // the hollow: a dark arch with a soil floor (its lower edge = the opening's front arc)
    var hp = P('hole.loghollow', logHollow(H));
    ctx.save(); clipP(ctx, hp);
    var gr = ctx.createRadialGradient(0, -8, 4, 0, -6, H.orx + 2);
    gr.addColorStop(0, INSIDE[1]); gr.addColorStop(0.6, '#2A1F17'); gr.addColorStop(1, INSIDE[0]);
    ctx.fillStyle = gr; ctx.fillRect(-H.orx - 2, -H.orx - 2, 2 * H.orx + 4, H.orx + H.ory + 4);
    ctx.fillStyle = '#4A3828'; ctx.beginPath(); ell(ctx, 0, H.ory * 0.5, H.orx - 3, H.ory * 0.9, 0); ctx.fill();   // soil floor
    ctx.restore();
    ctx.strokeStyle = rgba(c.line, 0.9); ctx.lineWidth = 1.6; strokeP(ctx, hp);
    // moss on top
    var mc = { base: season === 3 ? '#9CAE86' : season === 2 ? '#A6AD66' : H.deco, dark: season === 2 ? '#7C8346' : '#68884C', light: '#B9D59A', line: '#557A42' };
    cel(ctx, 'hole.logmoss', logMoss, mc, { s: 1.6, lw: 1.8, hl: false });
    if (season === 3) snowCap(ctx, 'hole.logsnow', logSnow);
    ctx.save(); ctx.translate(0, 0); glowRingD(ctx, hp, glow); ctx.restore();
    // a sprig on the lower cut face
    if (season === 0) { blossom(ctx, -24, 30, 1.15); blossom(ctx, -12, 35, 1); }
    if (season === 2) fallenLeaf(ctx, 22, 28, 1.25, 0.3);
    if (season === 1) { ctx.strokeStyle = '#6E9150'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(28, 30); ctx.quadraticCurveTo(32, 24, 36, 22); ctx.stroke(); oval(ctx, 36.5, 21.5, 3.6, 2, -0.5, '#8DB36B'); oval(ctx, 31, 25.5, 3, 1.7, 0.6, '#8DB36B'); }
  }
  function glowRingD(ctx, hp, glow) {
    if (glow <= 0.01) return;
    ctx.strokeStyle = 'rgba(255,214,90,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 3.5 + 2.5 * glow; strokeP(ctx, hp);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * glow).toFixed(3) + ')'; ctx.lineWidth = 1.3; strokeP(ctx, hp);
  }

  // ---- 3 rocky den
  function denEarth(t) { t.moveTo(-58, 41); t.bezierCurveTo(-60, 14, -42, -12, 0, -13); t.bezierCurveTo(42, -12, 60, 14, 58, 41); t.quadraticCurveTo(0, 49, -58, 41); t.closePath(); }
  var STONES_BACK = [[-38, -6, 15, 10, -0.2], [-12, -13, 17, 10, 0.05], [16, -12, 16, 10, -0.08], [40, -5, 14, 9.5, 0.25]];
  var STONES_FRONT = [[-49, 7, 11, 9, 0.4], [49, 7, 11, 9, -0.4], [-35, 16, 12.5, 8.5, 0.2], [-12, 19, 13, 8.5, 0.05], [12, 19, 13, 8.5, -0.05], [35, 16, 12.5, 8.5, -0.2],
    [-42, 32, 13, 10, 0.1], [-16, 35, 14, 10, 0], [12, 35, 14, 10, 0.05], [39, 31, 13, 10, -0.1]];
  function stone(ctx, q, i, season) {
    var key = 'den.st.' + q.join('_');
    var b = function (t) { ell(t, q[0], q[1], q[2], q[3], q[4]); };
    var c = i % 3 === 1 ? { base: '#9E9B96', dark: '#73706B', light: '#C8C5BF', line: '#56544F' } : { base: '#A7A4A0', dark: '#77746F', light: '#CFCCC6', line: '#56544F' };
    cel(ctx, key, b, c, { s: Math.min(q[2], q[3]) * 0.28, lw: 2, hl: [q[0] - q[2] * 0.35, q[1] - q[3] * 0.4, q[2] * 0.3, q[3] * 0.18, q[4] - 0.3] });
    if (season === 3) {
      ctx.save(); clipP(ctx, P(key, b));
      ctx.fillStyle = SNOW.base; ctx.beginPath(); ell(ctx, q[0] - 1, q[1] - q[3] * 0.95, q[2] * 1.05, q[3] * 0.62, q[4]); ctx.fill();
      ctx.restore();
    }
  }
  function fern(ctx, x, y, s, g, flip) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    [[-0.5, 22], [-0.15, 26], [0.25, 21]].forEach(function (f) {
      ctx.save(); ctx.rotate(f[0]);
      ctx.strokeStyle = g.tuftD; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-2, -f[1] * 0.5, 2, -f[1]); ctx.stroke();
      ctx.fillStyle = g.tuft;
      for (var k = 1; k < 7; k++) { var yy = -f[1] * k / 7, ww = 5.5 * (1 - k / 8); ctx.beginPath(); ell(ctx, -ww * 0.7, yy, ww * 0.75, 1.6, 0.5); ell(ctx, ww * 0.7, yy, ww * 0.75, 1.6, -0.5); ctx.fill(); }
      ctx.restore();
    });
    ctx.restore();
  }
  function holeDen(ctx, H, season, glow) {
    var g = GRASS[season];
    cel(ctx, 'hole.denearth', denEarth, H.body, { s: 4, lw: 2.4, hl: false });
    STONES_BACK.forEach(function (q, i) { stone(ctx, q, i, season); });
    ctx.fillStyle = H.body.dark; ctx.beginPath(); ell(ctx, 0, 0.5, H.orx + 4, H.ory + 3, 0); ctx.fill();
    insideFill(ctx, H, mix(H.body.dark, INSIDE[0], 0.4));
    glowRing(ctx, H, glow);
    STONES_FRONT.forEach(function (q, i) { stone(ctx, q, i, season); });
    fern(ctx, -58, 22, 1, g); fern(ctx, 56, 30, 0.8, g, true);
    if (season === 0) { blossom(ctx, 0, 28, 1.15); blossom(ctx, -28, 26, 1); }
    if (season === 2) fallenLeaf(ctx, 24, 26, 1.25, -0.6);
  }
  var HOLE_DRAW = [holeBurrow, holeStump, holeLog, holeDen];

  // the back/front split along the opening's front arc (front overlaps the arc by 0.7 units so no seam shows)
  function clipBack(ctx, H) {
    ctx.beginPath(); ctx.moveTo(-200, -200); ctx.lineTo(200, -200); ctx.lineTo(200, 0); ctx.lineTo(H.orx, 0);
    ctx.ellipse(0, 0, H.orx, H.ory, 0, 0, Math.PI, false); ctx.lineTo(-200, 0); ctx.closePath(); ctx.clip();
  }
  function clipFront(ctx, H) {
    var d = 0.7;
    ctx.beginPath(); ctx.moveTo(-200, -d); ctx.lineTo(-H.orx, -d);
    ctx.ellipse(0, -d, H.orx, H.ory, 0, Math.PI, 0, true); ctx.lineTo(200, -d); ctx.lineTo(200, 200); ctx.lineTo(-200, 200); ctx.closePath(); ctx.clip();
  }
  function holeHalo(ctx, glow) {
    if (glow <= 0.01) return;
    ctx.save(); ctx.scale(1, 0.42);
    var g = ctx.createRadialGradient(0, 0, 30, 0, 0, 80);
    g.addColorStop(0, 'rgba(255,226,120,' + (0.75 * glow).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,220,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, 80); ctx.fill(); ctx.restore();
  }
  function holeSparkle(ctx, spark, t) {
    if (spark <= 0.01) return;
    var tw = 0.75 + 0.25 * Math.sin(num(t, 0) * 5);
    sparkle(ctx, 34, 6, 6.5 * spark * tw, 'rgba(255,236,150,' + spark.toFixed(3) + ')');
    sparkle(ctx, 34, 6, 3.4 * spark * tw, 'rgba(255,255,255,' + spark.toFixed(3) + ')');
    sparkle(ctx, -30, 10, 4 * spark * (1.5 - tw), 'rgba(255,255,255,' + (0.9 * spark).toFixed(3) + ')');
  }
  /** opening-centre drop (px) caused by dent / pop (both act about the hole bottom, 0.45 w below the opening) */
  function potRimDrop(w, dent, pop) {
    w = num(w, 146); var d = clamp01(dent), pp = pop == null ? 1 : Math.max(0, Math.min(1.5, num(pop, 1)));
    var depth = HD * w / 100;
    return depth - depth * (1 - 0.08 * d) * pp;
  }
  function drawPot(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = opt || {}; w = num(w, 146); if (!(w > 0)) return;
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001) return;
    var alpha = o.alpha == null ? 1 : clamp01(o.alpha); if (alpha <= 0.001) return;
    var part = o.part === 'back' || o.part === 'front' ? o.part : 'both';
    if (part === 'both') { drawPot(ctx, x, y, w, Object.assign({}, o, { part: 'back' })); drawPot(ctx, x, y, w, Object.assign({}, o, { part: 'front' })); return; }
    var kind = ((Math.round(num(o.kind, 0)) % 4) + 4) % 4, season = ((Math.round(num(o.season, 1)) % 4) + 4) % 4;
    var dent = clamp01(o.dent), tilt = Math.max(-0.5, Math.min(0.5, num(o.tilt, 0)));
    var glow = clamp01(o.glow), spark = clamp01(o.sparkle), s = w / 100, H = HOLES[kind];
    ctx.save();
    try {
      ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s); ctx.globalAlpha *= alpha;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.translate(0, HD); ctx.scale(pop, pop);
      if (part === 'back') holeShadow(ctx);
      ctx.rotate(tilt); ctx.scale(1 + 0.05 * dent, 1 - 0.08 * dent); ctx.translate(0, -HD);
      if (part === 'back') { holeHalo(ctx, glow); ctx.save(); clipBack(ctx, H); HOLE_DRAW[kind](ctx, H, season, glow); ctx.restore(); }
      else { ctx.save(); clipFront(ctx, H); HOLE_DRAW[kind](ctx, H, season, glow); ctx.restore(); holeSparkle(ctx, spark, o.t); }
    } finally { ctx.restore(); }
  }
  function drawCushion(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = Object.assign({}, opt || {}); delete o.part;
    drawPot(ctx, x, y, w, o);
  }

  // ================================================================= CAMP BUNTING: rope + pennant flags + pine poles
  var LANTERN_R = 24;
  function flagPath(t) { rpoly(t, [[-23, 0], [23, 0], [0, 56]], [2.5, 2.5, 5]); }
  function ropeY(g, x) {
    if (!g) return 0;
    var x0 = num(g.x0, 0), x1 = num(g.x1, x0 + 400), y = num(g.y, 100), sag = Math.max(0, num(g.sag, 0));
    if (x1 < x0) { var tt = x0; x0 = x1; x1 = tt; }
    var u = x1 > x0 ? clamp01((num(x, x0) - x0) / (x1 - x0)) : 0;
    return y + sag * 4 * u * (1 - u);
  }
  function screenW(ctx) {
    try {
      var c = ctx.canvas; if (!c || !(c.width > 0)) return Infinity;
      var a = ctx.getTransform ? ctx.getTransform().a : 1;
      return c.width / (a > 0 ? a : 1);
    } catch (e) { return Infinity; }
  }
  function pole(ctx, x, y, yb, k) {
    var w = 7 * k, top = y - 16 * k, len = yb - top;
    if (!(len > 20)) return;
    ctx.save();
    var gr = ctx.createLinearGradient(0, top, 0, yb);
    gr.addColorStop(0, rgba(POLE.base, 1)); gr.addColorStop(Math.max(0, (len - 70 * k) / len), rgba(POLE.base, 1)); gr.addColorStop(1, rgba(POLE.base, 0));
    var gd = ctx.createLinearGradient(0, top, 0, yb);
    gd.addColorStop(0, rgba(POLE.dark, 1)); gd.addColorStop(Math.max(0, (len - 70 * k) / len), rgba(POLE.dark, 1)); gd.addColorStop(1, rgba(POLE.dark, 0));
    ctx.fillStyle = gd; ctx.fillRect(x - w / 2 - 1.2 * k, top + 3 * k, w + 2.4 * k, len - 3 * k);
    ctx.fillStyle = gr; ctx.fillRect(x - w / 2, top + 3 * k, w, len - 3 * k);
    ctx.fillStyle = rgba(POLE.light, 0.8); ctx.fillRect(x - w / 2 + 1.2 * k, top + 4 * k, 1.6 * k, Math.max(0, len - 80 * k));
    ctx.fillStyle = POLE.base; ctx.strokeStyle = POLE.dark; ctx.lineWidth = 1.6 * k;
    ctx.beginPath(); ell(ctx, x, top + 3 * k, w / 2 + 0.6 * k, 3.2 * k, 0); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(POLE.dark, 0.7); ctx.lineWidth = 1 * k; ctx.beginPath(); ell(ctx, x, top + 3 * k, w / 4, 1.4 * k, 0); ctx.stroke();
    ctx.strokeStyle = ROPE.dark; ctx.lineWidth = 2.2 * k; ctx.beginPath();          // rope lashing
    for (var i = 0; i < 3; i++) { var yy = y - 3 * k + i * 3 * k; ctx.moveTo(x - w / 2 - 1 * k, yy + 1.5 * k); ctx.lineTo(x + w / 2 + 1 * k, yy - 1.5 * k); }
    ctx.stroke();
    ctx.strokeStyle = ROPE.base; ctx.lineWidth = 1.1 * k; ctx.stroke();
    ctx.restore();
  }
  function easeBack(u) { var c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
  function flag(ctx, L, t, k, wind) {
    var lit = clamp01(L.lit), flash = clamp01(L.flash), c = L.color ? (pal(L.color) || FLAGGOLD) : FLAGGOLD;
    var lx = num(L.x, 0), ly = num(L.y, 0);
    var rot = Math.max(-0.7, Math.min(0.7, num(L.swing, 0))) + Math.sin(t * (2.1 + 1.6 * wind) + lx * 0.031) * (0.025 + 0.07 * wind);
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(rot); ctx.scale(k, k);
    var p = P('flag', flagPath);
    ctx.save(); ctx.translate(2, 3); ctx.fillStyle = 'rgba(40,30,20,0.14)'; fillP(ctx, p); ctx.restore();
    ctx.fillStyle = FABRIC.base; fillP(ctx, p);
    var a = Math.min(1, lit / 0.5), b = Math.max(0, (lit - 0.5) / 0.5);
    ctx.save(); clipP(ctx, p);
    if (a > 0.001) {   // the colour wipe from the top, with a soft wavy front
      var yy = 58 * a, wv = a < 1 ? 2.2 : 0;
      ctx.fillStyle = c.base; ctx.beginPath(); ctx.moveTo(-26, -2); ctx.lineTo(26, -2); ctx.lineTo(26, yy);
      ctx.quadraticCurveTo(13, yy + wv, 0, yy); ctx.quadraticCurveTo(-13, yy - wv, -26, yy); ctx.closePath(); ctx.fill();
    }
    // soft fabric shading: a fold down the middle + a shaded right edge
    ctx.fillStyle = rgba(a >= 1 ? c.dark : FABRIC.dark, 0.28); ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(26, 0); ctx.lineTo(2, 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.moveTo(-21, 2); ctx.lineTo(-12, 2); ctx.lineTo(-3, 40); ctx.closePath(); ctx.fill();
    // the hem folded over the rope
    ctx.fillStyle = rgba(a > 0.05 ? c.dark : FABRIC.dark, 0.55); ctx.fillRect(-26, -1, 52, 5.5);
    ctx.restore();
    // stitched edge
    ctx.strokeStyle = a >= 1 ? lineOf(c) : '#BBA986'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; strokeP(ctx, p);
    ctx.save(); if (ctx.setLineDash) ctx.setLineDash([2.6, 2.6]);
    ctx.strokeStyle = a >= 1 ? rgba(c.light, 0.9) : '#D9CBB0'; ctx.lineWidth = 1.1;
    ctx.beginPath(); rpoly(ctx, [[-18.5, 7], [18.5, 7], [0, 48]], [2, 2, 3]); ctx.stroke(); ctx.restore();
    if (b > 0.001) {   // the white star stamps on with a pop
      var sc = b < 1 ? Math.max(0, easeBack(b)) : 1;
      ctx.save(); ctx.translate(0, 21); ctx.scale(sc, sc);
      ctx.beginPath(); rpoly(ctx, starPts(0, 0, 10.5, 4.6), [1.6, 0.8]);
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = rgba(c.dark, 0.9); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }
    if (flash > 0.01) {
      sparkle(ctx, -26, 14 - 6 * (1 - flash), 4 + 5 * flash, 'rgba(255,255,255,' + flash.toFixed(3) + ')');
      sparkle(ctx, 24, 26 - 6 * (1 - flash), 3 + 5 * flash, 'rgba(255,240,170,' + flash.toFixed(3) + ')');
      sparkle(ctx, 4, 64 + 4 * (1 - flash), 2.5 + 3 * flash, 'rgba(255,255,255,' + (0.9 * flash).toFixed(3) + ')');
    }
    ctx.restore();
  }
  function drawGarland(ctx, garland, lanterns, opt) {
    if (!ctx || !garland) return;
    var o = opt || {}, x0 = num(garland.x0, 0), x1 = num(garland.x1, x0 + 400), y = num(garland.y, 100), t = num(o.t, 0);
    var wind = clamp01(num(o.wind, 0));
    if (x1 < x0) { var tmp = x0; x0 = x1; x1 = tmp; }
    var k = Math.max(0.5, Math.min(2.5, num(garland.k, 1))), sag = Math.max(0, Math.min(200, num(garland.sag, 0))), W = x1 - x0;
    var G2 = { x0: x0, x1: x1, y: y, sag: sag };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    try {
      if (W > 24) {
        if (garland.poles !== false) {
          var sw = screenW(ctx), yb = garland.poleY != null ? num(garland.poleY, y + 190 * k) : y + 190 * k;
          if (x0 >= -8) pole(ctx, x0, y, yb, k);
          if (x1 <= sw + 8) pole(ctx, x1, y, yb, k);
        }
        var N = Math.max(8, Math.min(48, Math.round(W / 30)));
        var path = function () { ctx.beginPath(); for (var i = 0; i <= N; i++) { var xx = x0 + W * i / N, yy = ropeY(G2, xx) + Math.sin(t * 1.3 + i * 0.7) * 0.6 * wind * Math.sin(Math.PI * i / N); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); } };
        path(); ctx.strokeStyle = ROPE.dark; ctx.lineWidth = 5 * k; ctx.stroke();
        ctx.strokeStyle = ROPE.base; ctx.lineWidth = 3.2 * k; ctx.stroke();
        // twist ticks
        ctx.strokeStyle = rgba(ROPE.dark, 0.85); ctx.lineWidth = 1.2 * k; ctx.beginPath();
        var step = 7 * k;
        for (var xx = x0 + step / 2; xx < x1; xx += step) { var ry = ropeY(G2, xx); ctx.moveTo(xx - 1.6 * k, ry - 1.4 * k); ctx.lineTo(xx + 1.6 * k, ry + 1.4 * k); }
        ctx.stroke();
      }
      (lanterns || []).forEach(function (L) { if (L) flag(ctx, L, t, k, wind); });
    } finally { ctx.restore(); }
  }
  function lanternRadius() { return LANTERN_R; }

  // ================================================================= GLOWING PAINT STAR (the flying "note")
  function noteStar(t) { rpoly(t, starPts(0, 2, 46, 21), [7, 3]); }
  function noteCore(t) { rpoly(t, starPts(-2, 0, 22, 10), [4, 2]); }
  function drawNote(ctx, x, y, size, opt) {
    if (!ctx) return;
    var o = opt || {}, s = num(size, 40) / 100, c = o.color ? (pal(o.color) || FLAGGOLD) : FLAGGOLD, a = o.alpha == null ? 1 : clamp01(o.alpha);
    if (a <= 0.001 || !(s > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.rotate(num(o.rot, 0)); ctx.scale(s, s); ctx.globalAlpha *= a;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var g = ctx.createRadialGradient(0, 0, 10, 0, 0, 74);
    g.addColorStop(0, rgba(mix(c.light, '#FFFFFF', 0.4), 0.75)); g.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, 74); ctx.fill();
    var p = P('note.star', noteStar);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 11; strokeP(ctx, p);
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = 5; strokeP(ctx, p);
    ctx.fillStyle = rgba(c.light, 0.9); fillP(ctx, P('note.core', noteCore));
    dot(ctx, -12, -12, 5, 'rgba(255,255,255,0.9)');
    sparkle(ctx, 52, -44, 11, '#FFFFFF'); sparkle(ctx, -54, -18, 7.5, 'rgba(255,240,170,0.95)');
    ctx.restore();
  }

  // ================================================================= CAMP DINNER TRIANGLE on a wooden tripod (origin = tripod bottom centre)
  var CYM_H = 140, APEX = -124;
  function stick(ctx, x0, y0, x1, y1, w, c) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = c.dark; ctx.lineWidth = w + 2.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = c.base; ctx.lineWidth = w; ctx.stroke();
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    ctx.strokeStyle = rgba(c.light, 0.85); ctx.lineWidth = Math.max(1, w * 0.28); ctx.beginPath();
    ctx.moveTo(x0 + nx * w * 0.22 + dx * 0.06, y0 + ny * w * 0.22 + dy * 0.06); ctx.lineTo(x1 + nx * w * 0.22 - dx * 0.1, y1 + ny * w * 0.22 - dy * 0.1); ctx.stroke();
  }
  function drawCymbal(ctx, cym, opt) {
    if (!ctx || !cym) return;
    var o = opt || {}, s = cym.s != null ? num(cym.s, 1) : cym.h != null ? num(cym.h, CYM_H) / CYM_H : 1;
    if (!(s > 0)) return;
    var tilt = Math.max(-0.6, Math.min(0.6, num(o.tilt, 0))), ring = clamp01(o.ring);
    ctx.save(); ctx.translate(num(cym.x, 0), num(cym.y, 0)); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, 58, 4.5, 0, 'rgba(60,40,25,0.22)');
    // back leg, then the striker (behind the triangle), the triangle, the front legs, the lashing
    stick(ctx, 8, -6, 0, APEX - 4, 5, { base: mix(STICK.base, STICK.dark, 0.35), dark: STICK.dark, light: STICK.base });
    stick(ctx, -56, -1, 7, -137, 6, STICK);
    stick(ctx, 56, -1, -7, -137, 6, STICK);
    [[-44, -26], [41, -32]].forEach(function (q) { dot(ctx, q[0], q[1], 1.6, STICK.dark); });   // knots
    // striker rod on its own string
    ctx.save(); ctx.translate(4, APEX + 2); ctx.rotate(tilt * 0.55 + 0.14);
    line(ctx, [0, 0, 0, 14], ROPE.dark, 1.6);
    ctx.fillStyle = STEEL.base; ctx.strokeStyle = STEEL.line; ctx.lineWidth = 1.3; ctx.beginPath(); rrect(ctx, -1.8, 14, 3.6, 38, 1.8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = STEEL.line; ctx.lineWidth = 1.4; ctx.beginPath(); circ(ctx, 0, 15, 2.6); ctx.stroke();
    ctx.restore();
    // the triangle: a pendulum about the string top
    ctx.save(); ctx.translate(0, APEX + 1); ctx.rotate(tilt);
    line(ctx, [0, 0, 0, 20], ROPE.dark, 2.4); line(ctx, [0, 0, 0, 20], ROPE.base, 1.1);
    var tri = function () { ctx.beginPath(); ctx.moveTo(-21, 60); ctx.lineTo(0, 21); ctx.lineTo(25, 64); ctx.lineTo(-17, 64); };
    tri(); ctx.strokeStyle = STEEL.line; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = STEEL.dark; ctx.lineWidth = 5.6; ctx.stroke();
    ctx.strokeStyle = STEEL.base; ctx.lineWidth = 3.6; ctx.stroke();
    ctx.save(); ctx.translate(-0.8, -0.9); tri(); ctx.strokeStyle = STEEL.light; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
    dot(ctx, -5, 32, 1.4, '#FFFFFF');
    ctx.restore();
    // lashing at the apex
    ctx.strokeStyle = ROPE.dark; ctx.lineWidth = 3.2; ctx.beginPath();
    for (var i = 0; i < 3; i++) { ctx.moveTo(-6.5, APEX - 8 + i * 3.4); ctx.lineTo(6.5, APEX - 10 + i * 3.4); }
    ctx.stroke(); ctx.strokeStyle = ROPE.base; ctx.lineWidth = 1.6; ctx.stroke();
    if (ring > 0.01) {
      var f = 1 - ring, cx = Math.sin(tilt) * -45, cy = APEX + 1 + Math.cos(tilt) * 45;
      for (var k = 0; k < 2; k++) {
        var ff = (f + k * 0.4) % 1, aa = ring * (1 - ff);
        ctx.strokeStyle = rgba('#FFFFFF', aa); ctx.lineWidth = 3;
        ctx.beginPath(); ell(ctx, cx, cy, 30 + 18 * ff, 28 + 16 * ff, 0); ctx.stroke();
        ctx.strokeStyle = rgba(STEEL.dark, aa * 0.5); ctx.lineWidth = 1; ctx.stroke();
      }
      var L = 7 + 6 * ring;
      [[-0.85, 34], [-0.2, 38], [0.45, 34]].forEach(function (q) {
        var ang = -Math.PI / 2 + q[0], x0 = cx + Math.cos(ang) * q[1], y0 = cy + Math.sin(ang) * q[1];
        ctx.strokeStyle = rgba(STEEL.line, ring); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + ring.toFixed(3) + ')'; ctx.lineWidth = 2.6; ctx.stroke();
      });
      sparkle(ctx, cx + 26, cy - 20, 3 + 5 * ring, 'rgba(255,255,255,' + ring.toFixed(3) + ')');
      sparkle(ctx, cx - 28, cy + 6, 2 + 4 * ring, 'rgba(255,245,200,' + ring.toFixed(3) + ')');
    }
    ctx.restore();
  }

  // ================================================================= NUMBER CARD (unused in this game; kept working) — acorns
  function cardDots(n) {
    var out = [], i, one = n <= 5, top = one ? n : Math.ceil(n / 2), sp = n <= 3 ? 22 : one ? 17 : 13.4, r = n <= 3 ? 8.2 : one ? 6.9 : 5.4;
    for (i = 0; i < n; i++) {
      var row = one ? 0 : (i < top ? 0 : 1), inRow = row ? n - top : top, col = row ? i - top : i;
      out.push([(col - (inRow - 1) / 2) * sp, one ? 28 : 21 + row * 14.5, r]);
    }
    return out;
  }
  function cardFace(ctx, n, lit, flash) {
    var w = n <= 3 ? 80 : 96, h = 100, txt = String(n);
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(80,50,30,0.18)'; ctx.beginPath(); rrect(ctx, -w / 2 + 2, -h / 2 + 4, w, h, 16); ctx.fill();
    if (flash > 0.01) { ctx.strokeStyle = 'rgba(255,236,150,' + (0.8 * flash).toFixed(3) + ')'; ctx.lineWidth = 6 + 10 * flash; ctx.beginPath(); rrect(ctx, -w / 2, -h / 2, w, h, 16); ctx.stroke(); }
    cel(ctx, 'card.' + w, function (q) { rrect(q, -w / 2, -h / 2, w, h, 16); }, { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' }, { s: -2.6, shade: '#EADBC0', lw: 3.2, hl: false });
    ctx.strokeStyle = 'rgba(184,155,114,0.5)'; ctx.lineWidth = 1.6; ctx.beginPath(); rrect(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 11); ctx.stroke();
    chunkyText(ctx, txt, 0, n > 5 ? -20 : -17, txt.length > 1 ? 64 : 48, n > 5 ? 36 : 40, INK);
    var D = cardDots(n);
    for (var i = 0; i < D.length; i++) drawAcorn(ctx, D[i][0], D[i][1] + D[i][2] * 0.2, D[i][2] * (n <= 5 ? 1.12 : 1), i < lit);
  }
  function drawCard(ctx, x, y, n, opt) {
    if (!ctx) return;
    var o = opt || {}, N = Math.max(1, Math.min(12, Math.round(num(n, 1)))), Hh = num(o.size, 150);
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001 || !(Hh > 0)) return;
    var lit = Math.max(0, Math.min(N, Math.round(num(o.lit, 0)))), flash = clamp01(o.flash), s = Hh / 100 * pop * (1 + 0.05 * flash);
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s);
    cardFace(ctx, N, lit, flash);
    ctx.restore();
  }

  // ================================================================= FIREFLY (summer surprise)
  function drawFirefly(ctx, x, y, r, glow) {
    if (!ctx) return;
    r = num(r, 4); var gl = clamp01(glow == null ? 1 : glow);
    if (!(r > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var tx = r * 0.55, gr = r * (4 + 2.5 * gl), g = ctx.createRadialGradient(tx, 0, r * 0.3, tx, 0, gr);
    g.addColorStop(0, 'rgba(233,255,138,' + (0.9 * gl).toFixed(3) + ')');
    g.addColorStop(0.35, 'rgba(220,250,120,' + (0.32 * gl).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(220,250,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, tx, 0, gr); ctx.fill();
    // wings
    oval(ctx, -r * 0.35, -r * 0.85, r * 0.85, r * 0.42, -0.5, 'rgba(255,255,255,0.6)');
    oval(ctx, r * 0.1, -r * 0.8, r * 0.75, r * 0.38, 0.35, 'rgba(255,255,255,0.5)');
    // glowing tail
    ctx.fillStyle = mix('#C9D86A', '#E9FF8A', gl); ctx.beginPath(); ell(ctx, tx, r * 0.05, r * 0.95, r * 0.8, 0); ctx.fill();
    ctx.strokeStyle = mix('#8E9A3A', '#B9CC4A', gl); ctx.lineWidth = Math.max(0.6, r * 0.16); ctx.stroke();
    dot(ctx, tx + r * 0.1, -r * 0.15, r * 0.38, rgba('#FFFFF0', 0.4 + 0.5 * gl));
    // body + head + antennae
    oval(ctx, -r * 0.55, -r * 0.05, r * 0.62, r * 0.55, 0, '#5A4E3A');
    dot(ctx, -r * 1.2, -r * 0.15, r * 0.4, '#3A3428');
    dot(ctx, -r * 1.32, -r * 0.28, r * 0.12, 'rgba(255,255,255,0.9)');
    ctx.strokeStyle = '#3A3428'; ctx.lineWidth = Math.max(0.5, r * 0.12); ctx.beginPath();
    ctx.moveTo(-r * 1.4, -r * 0.45); ctx.quadraticCurveTo(-r * 1.7, -r * 1.1, -r * 2.1, -r * 1.15);
    ctx.moveTo(-r * 1.3, -r * 0.5); ctx.quadraticCurveTo(-r * 1.4, -r * 1.2, -r * 1.75, -r * 1.45); ctx.stroke();
    if (gl > 0.05) sparkle(ctx, r * 1.9, -r * 1.3, r * (0.45 + 0.6 * gl), 'rgba(255,255,255,' + (0.95 * gl).toFixed(3) + ')');
    ctx.restore();
  }

  // ================================================================= ICON (Talk time / previews), centred
  function drawIcon(ctx, thing, size) {
    if (!ctx || !thing) return;
    size = num(size, 100); if (!(size > 0)) return;
    var t = thing, k = t.kind;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    try {
      if (K[k]) {
        var bu = boxU(t), sz = size * 0.92 * 100 / Math.max(bu.w, bu.h, 60);
        ctx.translate(0, -bu.cy * sz / 100); drawDrum(ctx, t, sz, { face: t.face || 'idle' });
      } else if (k === 'letter') {
        var th = { kind: 'glyph', text: t.text, color: t.color }, bg = boxU(th), sg = size * 0.9 * 100 / Math.max(bg.w, bg.h);
        ctx.translate(0, -bg.cy * sg / 100); drawDrum(ctx, th, sg, {});
      } else if (k === 'number') {
        var n = Math.round(num(t.n != null ? t.n : t.text, 1)), s1 = size / 100;
        ctx.scale(s1, s1);
        if (n >= 1 && n <= 12) { ctx.scale(0.9, 0.9); cardFace(ctx, n, 0, 0); }
        else {
          cel(ctx, 'ic.card', function (q) { rrect(q, -40, -46, 80, 92, 16); }, { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' }, { s: -2.6, shade: '#EADBC0', lw: 3, hl: false });
          chunkyText(ctx, String(n), 0, 0, 66, 56, INK);
        }
      } else if (k === 'color') {     // a knit beanie in that colour
        var c = pal(t.color) || FALLBACK.red, s2 = size / 100;
        ctx.scale(s2 * 1.02, s2 * 1.02); ctx.translate(0, 78);
        drawBeanie(ctx, c);
      } else if (k === 'size') {
        var big = t.big === true || t.size === 'big', inner = { kind: 'drum', color: t.color || 'red' }, ib = boxU(inner);
        if (big) { var sb = size * 0.92; ctx.translate(0, -ib.cy * sb / 100); drawDrum(ctx, inner, sb, {}); }
        else {
          ctx.strokeStyle = 'rgba(120,100,80,0.28)'; if (ctx.setLineDash) ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
          ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); if (ctx.setLineDash) ctx.setLineDash([]);
          ctx.translate(0, size * 0.4); drawDrum(ctx, inner, size * 0.5, {});
        }
      } else if (k === 'sound' || k === 'head') {
        var name = animalOf(t), hb = headBoxU(name), ext = Math.max(hb.w, hb.h) + 2 * B, s3 = size * 0.96 / ext;
        ctx.scale(s3, s3); ctx.translate(-(hb.x + hb.w / 2), -(hb.y + hb.h / 2));
        drawHead(ctx, name, clamp01(t.sing), 'idle');
      } else {
        drawAcorn(ctx, 0, size * 0.04, size * 0.3, false);
      }
    } finally { ctx.restore(); }
  }

  // ================================================================= GHOST HAND (points up-left, tip at origin)
  function drawGhostHand(ctx, size, press) {
    if (!ctx) return;
    var s = num(size, 100); if (!(s > 0)) return;
    var p = clamp01(press), F = '#FFF6EA', L = '#B9835A', EDGE2 = '#4A3B5C';
    ctx.save();
    if (p > 0.02) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.1 + 0.14 * (1 - p)), 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,90,' + (0.7 * p).toFixed(3) + ')'; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.2 + 0.1 * (1 - p)), 0, TAU); ctx.stroke();
    }
    ctx.rotate(-0.35);
    ctx.translate(0, s * 0.06 * (1 - p));
    ctx.scale(1 - 0.06 * p, 1 - 0.06 * p);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand(x) {
      x.beginPath();
      rrect(x, -s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rrect(x, -s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      x.moveTo(-s * 0.2, s * 0.5);
      x.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, TAU);
    }
    ctx.globalAlpha *= 0.95;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(ctx); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE2; ctx.stroke(); ctx.restore();
    hand(ctx); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(ctx); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = '#F1D6B8'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: Nunu's cream neckerchief cloth with a khaki edge
    ctx.fillStyle = '#F3E9D6'; ctx.strokeStyle = '#8A774E'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.06); ctx.fill(); ctx.stroke();
    line(ctx, [-s * 0.2, s * 0.835, s * 0.16, s * 0.835], '#B8A274', s * 0.025);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; }

  CP.DrumArt = {
    drawDrum: drawDrum, bodyBox: bodyBox, eyeY: eyeY, drawPot: drawPot, drawCushion: drawCushion, potRimDrop: potRimDrop,
    cushionDip: function (w, dent) { return potRimDrop(w, dent, 1); },
    drawGarland: drawGarland, ropeY: ropeY, drawCymbal: drawCymbal, drawCard: drawCard, drawNote: drawNote, drawIcon: drawIcon,
    drawGhostHand: drawGhostHand, drawFirefly: drawFirefly, outlineOf: outlineOf,
    pal: function (n) { return pal(n) || null; }, animalOf: function (n) { return animalOf({ animal: n }); },
    PALETTE: FALLBACK, FUR: FUR, NOSE: NOSE, PAW: PAWC, LOG: LOG, SIGNWOOD: SIGNWOOD, ACORN: ACORN, ROPE: ROPE, POLE: POLE, STEEL: STEEL,
    STICK: STICK, SNOW: SNOW, FABRIC: FABRIC, FLAGGOLD: FLAGGOLD, LEAF: LEAF, GRASS: GRASS, SLATE: SLATE, HOLES: HOLES, HOLE: HOLE,
    POTS: HOLES, POT: HOLE, FONT: FONT, SHAPES: SHAPES, ANIMALS: ANIMALS, KINDS: KINDS, FACES: FACES, SEASONS: SEASONS, CYMBAL_H: CYM_H,
    thingKey: thingKey, lanternRadius: lanternRadius, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
