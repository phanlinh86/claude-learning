/* Pudi's Peekaboo Bakery — PB.DrumArt (character artist B), DESIGN §0.3–§0.5 (overrides) / §3. Everything is drawn by code on a
 * 2D canvas (original paths, no images). Bakery look: iced cookie buddies, shape cookies, chocolate-chip counting biscuits,
 * farm animals peeking with paws on the rim, neutral pots on oak wall shelves, a cupcake display shelf, a brass service bell.
 *
 *   drawDrum(ctx, thing, size, opt)  a PEEKER. origin = BOTTOM CENTRE, the body extends UP (−y); size = the longest side.
 *       thing = { kind: 'drum'|'shape'|'big'|'dots'|'animal'|'glyph', color?, shape?, n?, animal?, text?, big? }
 *         drum   round cookie buddy: biscuit rim + glossy icing in PB.PALETTE[color] + white sprinkles + face
 *         shape  cookie in PB.SHAPES shape (biscuit edge + icing + small face)
 *         dots   plain round biscuit with n (0–12) big chocolate chips (dice 1–6, rows 7–12) + a tiny smile, no eyes
 *         animal PB.ANIMALS farm animal: head + shoulders, two paws / wings in the bottom 20 %, slate sticker outline
 *         glyph  biscuit with a cream icing panel and a chunky letter / number (thing.text) in thing.color or #5B6B9A
 *         big    a big vanilla cookie buddy (fallback, never generated)
 *       opt = { face 'idle'|'peek'|'boo'|'giggle'|'yay', blink 0..1, look −1..1, glow 0..1 (gold halo), ring 0..1 (just tapped:
 *               white-gold rim flash + sparkle burst), dull 0|1 (no flash/burst), sq (squash, 1 = rest; width × 1/√sq, bottom
 *               stays), skin 0..1 + skinPh rad (jelly wobble: x × 1 + 0.07·skin·sin(skinPh), y inverse), dim 0..1,
 *               pop 0..1.5 (scale about the anchor), count −1|k (dots: first k chips get a gold ring), sing 0..1 (animal
 *               mouth + 2 sound lines), night (ignored: peekers are never darkened) }
 *   bodyBox(thing, size) → { w, h, cy }   w = visible width, h = anchor → top of the body, cy = body-centre y (< 0)
 *
 *   drawPot(ctx, x, y, w, opt)   origin = CENTRE OF THE RIM ELLIPSE (= pad). w = rim outer width.
 *       Geometry (fractions of w): rim ellipse rx 0.5, ry 0.11 · opening rx 0.445 (sack 0.41), ry 0.086 · pot body to y + 0.62 ·
 *       oak shelf board 1.2 wide (x ± 0.6), top y + 0.62, thickness 0.11 · brackets to y + 0.83 (POT.BOTTOM) · nothing above
 *       y − 0.11 (rim) except the glow halo / sparkle.
 *       opt = { part 'back'|'front'|'both' (default both), kind 0 bowl | 1 cookie jar | 2 flour sack | 3 crock, shelf (true),
 *               dent 0..1 (scaleY 1 − 0.08·dent, scaleX 1 + 0.05·dent about the pot bottom), tilt rad (rock about the pot
 *               bottom; the shelf stays), pop 0..1.15 (scale about the pot bottom, shelf included), alpha, glow 0..1, sparkle 0..1, t }
 *       Renderer: drawPot(part 'back') → save, clip to y < padY + 0.11·w, drawDrum(peeker), restore → drawPot(part 'front').
 *       'back' = shelf + back rim + dark opening; 'front' = pot body + front lip, covering EVERYTHING below the front rim arc.
 *   potRimDrop(w, dent, pop) → px   how far the rim centre moves down under dent/pop (negative = up); add to the peeker y if wanted.
 *   drawCushion(ctx, x, y, w, opt)  = drawPot back + front (previews); cushionDip = potRimDrop.
 *
 *   drawGarland(ctx, garland, lanterns, opt)   garland.k (default 1) scales the board offsets (+26k / +44k), board, trim and cupcakes;   the cupcake display shelf: oak board x0..x1, top at garland.y + 26, 18 px thick,
 *       scalloped cream trim, brackets at both ends and every ≈ 300 px (to garland.y + 58). lanterns[i] = { x, y (= cupcake
 *       centre, ≈ 52 px tall, bottom at y + 26), lit 0..1 (frosting drop / squish / cherry), color|null, swing rad, flash 0..1 }.
 *   drawNote(ctx, x, y, size, opt)    frosting dollop centred, size = height; opt { color|null (vanilla), alpha, rot }
 *   drawCymbal(ctx, cym, opt)         brass service bell on an upturned crate; cym { x, y (crate bottom centre), s | h (s = h/140) };
 *                                     fits 120·s × 140·s; opt { tilt rad (the bell rocks, not the crate), ring 0..1, t }
 *   drawCard(ctx, x, y, n, opt)       number card (unused), origin = centre; opt { lit, pop, flash, size }
 *   drawIcon(ctx, thing, size)        centred in size × size: any thing, or number {n} | color {color} | size {big, color?} |
 *                                     sound {animal} | letter {text}
 *   drawGhostHand(ctx, size, press)   pointing hand, origin = fingertip
 *   drawFirefly(ctx, x, y, r, glow)   twinkle star with a pale-gold glow
 *
 * Peekers are designed in a 100-unit box (x −50..50, y −100..0); the ctx is scaled by size / 100. Path2D objects are cached per
 * part in unit space (equivalent to per thing+size since the ctx is scaled). Node-safe at load; without Path2D paths are rebuilt.
 */
(function (G) {
  'use strict';
  var PB = G.PB = G.PB || {};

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
  var BISCUIT = { base: '#D9A86C', dark: '#9C6A38', light: '#F0CF9A' };
  var CHIP = { base: '#5A3420', dark: '#3A2014', light: '#8A5A3C' };
  var OAK = { base: '#B88A5E', dark: '#7E5A3A', light: '#D9B48A' };
  var BRASS = { base: '#D8B26A', dark: '#9C7838', light: '#F3DFAE' };
  var BELL_WOOD = { base: '#8E5F3A', dark: '#5E3C22', light: '#B27D52' };
  var CREAM = { base: '#FFF6E6', dark: '#C9B08A', light: '#FFFFFF' };
  var VANILLA = { base: '#FFF1C9', dark: '#E8CF8E', light: '#FFFBEA' };
  var GOLD = { base: '#FFD23F', dark: '#B8860B', light: '#FFF1B0' };
  var SLATE = '#5B6B85', INK = '#5B6B9A', CHERRY = '#D64545';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['cow', 'duck', 'cat', 'pig', 'frog', 'sheep', 'hen', 'mouse'];
  var KINDS = ['drum', 'shape', 'big', 'dots', 'animal', 'glyph'];
  var FACES = ['idle', 'peek', 'boo', 'giggle', 'yay'];
  var EYE = '#2F2A3A', CHEEK = '#F4A9A0', MOUTH = '#7A2E3A', TONGUE = '#F28B9A';
  // pots (all neutral, never an answer colour)
  var POTS = [
    { name: 'bowl', body: { base: '#F4ECDD', dark: '#D8CBB4', line: '#A8957A' }, rim: { base: '#FBF6EC', dark: '#D8CBB4', line: '#A8957A' }, ri: 44.5, riy: 8.6, deco: '#B9C7B0' },
    { name: 'jar', body: { base: '#E3E9EE', dark: '#C3CED8', line: '#8C9AA8' }, rim: { base: '#D2B48E', dark: '#A88A62', line: '#86684A' }, ri: 43.5, riy: 8.2, deco: '#FFF6E6' },
    { name: 'sack', body: { base: '#DCC7A0', dark: '#BFA57E', line: '#8F7552' }, rim: { base: '#E6D3B0', dark: '#BFA57E', line: '#8F7552' }, ri: 41, riy: 7.6, deco: '#C9A86A', cuff: 7 },
    { name: 'crock', body: { base: '#E9DCC8', dark: '#C7B396', line: '#9C8466' }, rim: { base: '#F2E8D8', dark: '#C7B396', line: '#9C8466' }, ri: 44.5, riy: 8.6, deco: '#8C6A4A' }
  ];
  var POT = { RX: 0.5, RY: 0.11, DEPTH: 0.62, SHELF_W: 1.2, SHELF_T: 0.11, BRACKET: 0.1, BOTTOM: 0.83, OPEN_RX: 0.445, OPEN_RY: 0.086 };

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
    var P0 = (PB.PALETTE && PB.PALETTE[name]) || FALLBACK[name];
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
  /** the cookie face centred at (0, fy), scale fs; col = the icing colour (for the mouth / brow ink) */
  function cookieFace(ctx, fy, fs, face, c) {
    var ink = mix(c.dark, '#3A2030', 0.45), ex = 13 * fs, er = 5.4 * fs, lx = FS.look * 2 * fs;
    cheek(ctx, -(ex + 10 * fs) + lx * 0.5, fy + 8 * fs, 5 * fs); cheek(ctx, ex + 10 * fs + lx * 0.5, fy + 8 * fs, 5 * fs);
    eye(ctx, -ex + lx, fy, er); eye(ctx, ex + lx, fy, er);
    if (FS.wide) {   // eyebrows up
      ctx.strokeStyle = ink; ctx.lineWidth = 1.9 * fs; ctx.lineCap = 'round'; ctx.beginPath();
      ctx.moveTo(-ex - 4 * fs + lx, fy - 11 * fs); ctx.quadraticCurveTo(-ex + lx, fy - 14 * fs, -ex + 4 * fs + lx, fy - 11.5 * fs);
      ctx.moveTo(ex - 4 * fs + lx, fy - 11.5 * fs); ctx.quadraticCurveTo(ex + lx, fy - 14 * fs, ex + 4 * fs + lx, fy - 11 * fs);
      ctx.stroke();
    }
    var my = fy + 9 * fs;
    ctx.save(); ctx.translate(lx * 0.6, my); ctx.scale(fs, fs);
    if (face === 'peek') {
      oval(ctx, 0, 1.5, 2.6, 3.2, 0, MOUTH); ctx.strokeStyle = ink; ctx.lineWidth = 1.3; ctx.beginPath(); ell(ctx, 0, 1.5, 2.6, 3.2, 0); ctx.stroke();
    } else if (face === 'boo') mouth(ctx, 0, 0, 7, 1, ink);
    else if (face === 'giggle') mouth(ctx, 0, 0, 7.5, 0.35, ink);
    else if (face === 'yay') mouth(ctx, 0, 0, 6.5, 0.75, ink);
    else mouth(ctx, 0, 0, 5, 0, ink);
    ctx.restore();
    if (face === 'giggle') laughLines(ctx, ex + 15 * fs, fy - 2 * fs, fs, ink);
    if (face === 'yay') { sparkle(ctx, ex + 20 * fs, fy - 16 * fs, 5 * fs, '#FFFFFF'); sparkle(ctx, -ex - 19 * fs, fy - 12 * fs, 3.5 * fs, '#FFFFFF'); }
  }

  // ================================================================= COOKIES
  var CR = 48, CY = -50;                                    // round biscuit radius / centre
  function biscuitRound(t) { circ(t, 0, CY, CR); }
  function icingRound(t) { wavyCircle(t, 0, CY, 40.5, 1.6, 7, 0.4); }
  function biscuit(ctx) {
    cel(ctx, 'bisc', biscuitRound, BISCUIT, { s: 4, hl: [-22, -80, 8, 4, -0.7] });
    // baked rim ring
    ctx.strokeStyle = rgba(BISCUIT.dark, 0.22); ctx.lineWidth = 2; ctx.beginPath(); circ(ctx, 0, CY, CR - 5); ctx.stroke();
  }
  function icing(ctx, key, build, c, hl) {
    ctx.save(); ctx.translate(1.2, 2); ctx.fillStyle = rgba(BISCUIT.dark, 0.35); fillP(ctx, P(key, build)); ctx.restore();   // drop shadow on biscuit
    cel(ctx, key, build, c, { s: 3.4, lw: 2.2, line: c.dark, hl: hl });
    if (c && String(c.base).toUpperCase() === '#FF8FC0') {   // pink icing: a stronger dark-pink edge so it reads on pink morning / sunset windows
      ctx.strokeStyle = '#C9558A'; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; strokeP(ctx, P(key, build));
    }
  }
  function gloss(ctx, cx, cy, r) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
    dot(ctx, cx + Math.cos(Math.PI * 1.45) * r, cy + Math.sin(Math.PI * 1.45) * r, 1.8, 'rgba(255,255,255,0.7)');
  }
  var SPRINKLES = [[-31, -79, 0.6], [0, -88, -0.3], [31, -78, 1.2], [-37, -38, 0.4], [36, -36, -0.9], [-15, -27, 1.5], [15, -26, 0.2], [-2, -36, -1.1]];
  function sprinkles(ctx, c) {
    var edge = rgba(c.dark, 0.55);
    SPRINKLES.forEach(function (s, i) { capsule(ctx, s[0], s[1], 7, 2.8, s[2], i % 3 === 2 ? mix(c.light, '#FFFFFF', 0.4) : '#FFFFFF', edge); });
  }
  var DRUM = {
    sil: function (t) { biscuitRound(t); }, silW: 0,
    box: function () { return { x0: -CR, x1: CR, y0: CY - CR, y1: CY + CR }; },
    col: function (th) { return pal(th.color) || FALLBACK.red; },
    draw: function (ctx, th, o, face) {
      var c = this.col(th);
      biscuit(ctx);
      icing(ctx, 'ice.round', icingRound, c, [-16, -81, 9, 3.6, -0.45]);
      gloss(ctx, 0, CY, 33);
      sprinkles(ctx, c);
      cookieFace(ctx, -63, 1.3, face, c);
    }
  };
  var BIG = {
    sil: DRUM.sil, silW: 0, box: DRUM.box,
    col: function () { return VANILLA; },
    draw: function (ctx, th, o, face) {
      biscuit(ctx); icing(ctx, 'ice.round', icingRound, VANILLA, [-16, -81, 9, 3.6, -0.45]); gloss(ctx, 0, CY, 33);
      ctx.fillStyle = GOLD.base; ctx.strokeStyle = GOLD.dark; ctx.lineWidth = 1.4;
      [[-30, -80], [30, -78], [-34, -34], [34, -32]].forEach(function (p) { ctx.beginPath(); rpoly(ctx, starPts(p[0], p[1], 4.6, 2, 5), 0.8); ctx.fill(); ctx.stroke(); });
      cookieFace(ctx, -63, 1.3, face, { base: VANILLA.base, dark: '#B8935A', light: '#FFFFFF' });
    }
  };

  // shape cookies: icing path; the biscuit edge = the same path stroked E wide (round joins)
  var E = 5;
  var SHAPE = {
    circle:   { b: function (t) { circ(t, 0, -50, 42); }, fy: -60, fs: 1.2 },
    square:   { b: function (t) { rrect(t, -40, -88, 80, 80, 9); }, fy: -58, fs: 1.2 },
    triangle: { b: function (t) { rpoly(t, [[0, -94], [44, -8], [-44, -8]], [7, 7, 7]); }, fy: -36, fs: 0.95 },
    star:     { b: function (t) { rpoly(t, starPts(0, -49, 46, 20), [4, 2.5]); }, fy: -50, fs: 0.95 },
    heart:    { b: function (t) {
      t.moveTo(0, -68);
      t.bezierCurveTo(-8, -96, -47, -96, -45, -66);
      t.bezierCurveTo(-43, -44, -18, -28, 0, -8);
      t.bezierCurveTo(18, -28, 43, -44, 45, -66);
      t.bezierCurveTo(47, -96, 8, -96, 0, -68); t.closePath();
    }, fy: -63, fs: 1.1 },
    rect:     { b: function (t) { rrect(t, -45, -66, 90, 56, 9); }, fy: -43, fs: 1.1 },
    diamond:  { b: function (t) { rpoly(t, [[0, -94], [37, -51], [0, -8], [-37, -51]], [6, 6, 6, 6]); }, fy: -54, fs: 0.92 },
    oval:     { b: function (t) { ell(t, 0, -51, 30, 43, 0); }, fy: -61, fs: 1.0 }
  };
  function shapeOf(th) { return SHAPE[th.shape] ? th.shape : 'circle'; }
  var SHAPED = {
    sil: function (t, th) { SHAPE[shapeOf(th)].b(t); }, silW: 2 * E,
    box: function (th) {
      var nm = shapeOf(th), b = bbox('shape.' + nm, SHAPE[nm].b), e = E + LW / 2;
      return { x0: b.x - e, x1: b.x + b.w + e, y0: b.y - e, y1: Math.min(0, b.y + b.h + e) };
    },
    col: function (th) { return pal(th.color) || FALLBACK.blue; },
    draw: function (ctx, th, o, face) {
      var nm = shapeOf(th), S = SHAPE[nm], c = this.col(th), p = P('shape.' + nm, S.b);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = BISCUIT.dark; ctx.lineWidth = 2 * E + LW; strokeP(ctx, p);
      ctx.strokeStyle = shadeOf(BISCUIT); ctx.lineWidth = 2 * E; strokeP(ctx, p);
      ctx.save(); ctx.translate(-1.2, -1.4); ctx.strokeStyle = BISCUIT.base; ctx.lineWidth = 2 * E - 1.5; strokeP(ctx, p); ctx.restore();
      ctx.save(); ctx.translate(-1.6, -1.9); ctx.strokeStyle = rgba(BISCUIT.light, 0.7); ctx.lineWidth = 2; strokeP(ctx, p); ctx.restore();
      var b = bbox('shape.' + nm, S.b);
      icing(ctx, 'shape.' + nm, S.b, c, [b.x + b.w * 0.25, b.y + b.h * 0.15, b.w * 0.085, b.h * 0.035, -0.6]);
      ctx.save(); clipP(ctx, p);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x + b.w * 0.22, b.y + b.h * 0.42); ctx.quadraticCurveTo(b.x + b.w * 0.24, b.y + b.h * 0.24, b.x + b.w * 0.4, b.y + b.h * 0.17); ctx.stroke();
      ctx.restore();
      cookieFace(ctx, S.fy, S.fs, face, c);
    }
  };

  // counting biscuits: n chocolate chips
  function chipLayout(n) {
    n = Math.max(0, Math.min(12, Math.round(n) || 0));
    var out = [], d = 21, r = 8.6, cy = -53;
    var DICE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-0.72, -1], [0.72, -1], [-0.72, 0], [0.72, 0], [-0.72, 1], [0.72, 1]] };
    if (n <= 6) { (DICE[n] || []).forEach(function (p) { out.push([p[0] * d, cy + p[1] * d, n === 1 ? 11.5 : r]); }); return out; }
    var ROWS = { 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 4, 3], 11: [4, 3, 4], 12: [4, 4, 4] }[n], sx = 19.5, sy = 20.5, r2 = 7.2;
    ROWS.forEach(function (k, row) { for (var i = 0; i < k; i++) out.push([(i - (k - 1) / 2) * sx, cy + (row - 1) * sy, r2]); });
    return out;
  }
  function chipPath(t, x, y, r) {   // a chunky chocolate chip seen from the front: round with a soft peak
    t.moveTo(x - r, y + r * 0.45);
    t.quadraticCurveTo(x - r * 1.02, y - r * 0.35, x - r * 0.35, y - r * 0.75);
    t.quadraticCurveTo(x, y - r * 1.25, x + r * 0.35, y - r * 0.75);
    t.quadraticCurveTo(x + r * 1.02, y - r * 0.35, x + r, y + r * 0.45);
    t.quadraticCurveTo(x, y + r * 1.05, x - r, y + r * 0.45); t.closePath();
  }
  var DOTS = {
    sil: DRUM.sil, silW: 0, box: DRUM.box,
    col: function () { return BISCUIT; },
    draw: function (ctx, th, o) {
      biscuit(ctx);
      // light baked freckles near the rim only (never chip-like)
      ctx.fillStyle = rgba(BISCUIT.light, 0.55);
      [[-36, -62], [37, -44], [-30, -24], [26, -84]].forEach(function (p) { ctx.beginPath(); ell(ctx, p[0], p[1], 2.4, 1.2, 0.5); ctx.fill(); });
      var L = chipLayout(num(th.n, 3)), k = Math.round(num(o.count, -1));
      for (var i = 0; i < L.length; i++) {
        var q = L[i], x = q[0], y = q[1], r = q[2], on = k > 0 && i < k;
        if (on) {
          var gr = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.3);
          gr.addColorStop(0, 'rgba(255,226,110,0.85)'); gr.addColorStop(1, 'rgba(255,226,110,0)');
          ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, x, y, r * 2.3); ctx.fill();
        }
        ctx.save(); ctx.translate(0.9, 1.6); ctx.fillStyle = rgba(BISCUIT.dark, 0.45); ctx.beginPath(); chipPath(ctx, x, y, r); ctx.fill(); ctx.restore();
        cel(ctx, 'chip.' + i + '.' + L.length, function (t) { chipPath(t, x, y, r); }, CHIP, { s: r * 0.22, lw: 1.8, line: CHIP.dark, hl: [x - r * 0.32, y - r * 0.3, r * 0.3, r * 0.17, -0.7], hlc: rgba(CHIP.light, 0.95) });
        if (on) {
          ctx.strokeStyle = '#FFD23F'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, x, y, r + 3.6); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); circ(ctx, x, y, r + 3.6); ctx.stroke();
        }
      }
      // the tiny smile at the bottom edge
      ctx.strokeStyle = BISCUIT.dark; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-6, -18); ctx.quadraticCurveTo(0, -12.5, 6, -18); ctx.stroke();
      cheek(ctx, -12, -17, 2.6); cheek(ctx, 12, -17, 2.6);
    }
  };

  // glyph biscuits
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
  function icingPanel(t) { wavyCircle(t, 0, CY, 39, 1.4, 9, 0); }
  var GLYPH = {
    sil: DRUM.sil, silW: 0, box: DRUM.box,
    col: function () { return BISCUIT; },
    draw: function (ctx, th) {
      var c = pal(th.color), txt = glyphText(th), ink = c ? (c.base === '#FFD23F' ? '#C99A12' : c.base) : INK;
      biscuit(ctx);
      icing(ctx, 'ice.panel', icingPanel, CREAM);
      chunkyText(ctx, txt, 0, -53, txt.length > 1 ? 62 : 52, 50, ink);
    }
  };

  // ================================================================= ANIMALS (heads from Pudi's Cloud Drums, re-proportioned)
  // Heads are designed around (0, 0) = head centre (≈ radius 22, nothing above −27), drawn at (0, HY) scaled HS.
  var HY = -62, HS = 1.22, B = 3.2, SH = { x: 0, y: -25, rx: 31, ry: 23 }, PAWX = 24, PAWY = -18;
  var AN = {
    cow: {
      c: { base: '#F3EDE4', dark: '#8F8379', light: '#FFFFFF' }, paw: 'hoof', hoof: '#6E5B50',
      parts: [
        ['hornL', function (t) { ell(t, -11, -20.5, 3.6, 5.4, -0.45); }, { base: '#F2E6C8', dark: '#A89470', light: '#FFFFFF' }],
        ['hornR', function (t) { ell(t, 11, -20.5, 3.6, 5.4, 0.45); }, { base: '#F2E6C8', dark: '#A89470', light: '#FFFFFF' }],
        ['earL', function (t) { ell(t, -27, -7, 10.5, 5.6, 0.32); }], ['earR', function (t) { ell(t, 27, -7, 10.5, 5.6, -0.32); }],
        ['head', function (t) { ell(t, 0, 0, 22, 21, 0); }]
      ],
      spot: true,
      face: function (ctx, c, o) {
        oval(ctx, -28, -6.5, 5.5, 2.6, 0.32, '#EDBFB4'); oval(ctx, 28, -6.5, 5.5, 2.6, -0.32, '#EDBFB4');
        ctx.save(); clipP(ctx, P('cow.head', AN.cow.parts[4][1]));
        oval(ctx, 13, -15, 11, 7.5, 0.35, '#7E6656'); oval(ctx, -17, 3, 6, 8, 0.2, '#7E6656');
        ctx.restore();
        cel(ctx, 'cow.muz', function (t) { ell(t, 0, 10.5, 16.5, 9.8, 0); }, { base: '#EDC6B8', dark: '#B9877A', light: '#FFFFFF' }, { lw: 2.2, s: 1.8, hl: false });
        oval(ctx, -6.5, 8.5, 2.2, 3, 0.2, '#A06A60'); oval(ctx, 6.5, 8.5, 2.2, 3, -0.2, '#A06A60');
        eye(ctx, -9, -4, 3.8); eye(ctx, 9, -4, 3.8);
        cheek(ctx, -17, 3, 3.4); cheek(ctx, 17, 3, 3.4);
        mouth(ctx, 0, 14.5, 4.2, o, '#8C5A52');
      }
    },
    duck: {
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
    cat: {
      c: { base: '#E9B47E', dark: '#A8703F', light: '#F8DCBA' }, paw: 'paw',
      parts: [
        ['earL', function (t) { rpoly(t, [[-22, -6], [-18, -26.5], [-5, -18]], [3.5, 3, 3]); }],
        ['earR', function (t) { rpoly(t, mirror([[-22, -6], [-18, -26.5], [-5, -18]]), [3, 3, 3.5]); }],
        ['head', function (t) { ell(t, 0, 0, 23, 20, 0); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = '#F2BCB8'; ctx.beginPath(); rpoly(ctx, [[-18.5, -11], [-16.5, -22], [-9, -17]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-18.5, -11], [-16.5, -22], [-9, -17]]), 2); ctx.fill();
        ctx.strokeStyle = rgba(c.dark, 0.6); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(0, -19); ctx.lineTo(0, -13); ctx.moveTo(-5, -18.5); ctx.lineTo(-4, -13.5); ctx.moveTo(5, -18.5); ctx.lineTo(4, -13.5);
        ctx.moveTo(-23, 0); ctx.lineTo(-18, 1); ctx.moveTo(23, 0); ctx.lineTo(18, 1); ctx.stroke();
        oval(ctx, -4.6, 8, 6, 4.6, 0, '#FFF4E8'); oval(ctx, 4.6, 8, 6, 4.6, 0, '#FFF4E8');
        eye(ctx, -9, -3, 4); eye(ctx, 9, -3, 4);
        cheek(ctx, -16, 5, 3.2); cheek(ctx, 16, 5, 3.2);
        ctx.fillStyle = '#E58A9E'; ctx.beginPath(); rpoly(ctx, [[-3, 3.5], [3, 3.5], [0, 6.8]], 1); ctx.fill();
        whiskers(ctx, 8, 9, 22, rgba('#7A5232', 0.6));
        if (o > 0.05) mouth(ctx, 0, 9.5, 4.4, o, c.dark);
        else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(0, 6.8); ctx.lineTo(0, 9);
          ctx.moveTo(-4.2, 9); ctx.quadraticCurveTo(-2, 11.6, 0, 9); ctx.quadraticCurveTo(2, 11.6, 4.2, 9); ctx.stroke();
        }
      }
    },
    pig: {
      c: { base: '#F2BDB6', dark: '#B9787A', light: '#FCE0DC' }, paw: 'hoof', hoof: '#C98E8E',
      parts: [
        ['earL', function (t) { rpoly(t, [[-7, -19], [-26, -21], [-21, -5]], [3, 4, 3]); }],
        ['earR', function (t) { rpoly(t, mirror([[-7, -19], [-26, -21], [-21, -5]]), [3, 4, 3]); }],
        ['head', function (t) { ell(t, 0, 0, 23.5, 20.5, 0); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = rgba('#E59A9E', 0.8); ctx.beginPath(); rpoly(ctx, [[-11, -17.5], [-22.5, -19], [-19.5, -9.5]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-11, -17.5], [-22.5, -19], [-19.5, -9.5]]), 2); ctx.fill();
        eye(ctx, -10, -6, 3.7); eye(ctx, 10, -6, 3.7);
        cheek(ctx, -17, 4, 3.6); cheek(ctx, 17, 4, 3.6);
        cel(ctx, 'pig.snout', function (t) { ell(t, 0, 4.5, 10.5, 7.2, 0); }, { base: '#EFA9A6', dark: '#B06C6E', light: '#FCE0DC' }, { lw: 2.2, s: 1.4, hl: [-4, 1.5, 3, 1.4, -0.3] });
        oval(ctx, -3.6, 4.8, 1.8, 2.9, 0, '#9C5A5E'); oval(ctx, 3.6, 4.8, 1.8, 2.9, 0, '#9C5A5E');
        mouth(ctx, 0, 14, 4, o, '#9C5A5E');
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
    sheep: {
      c: { base: '#F6F1E8', dark: '#B4A899', light: '#FFFFFF' }, paw: 'hoof', hoof: '#6E625C',
      parts: [
        ['earL', function (t) { ell(t, -24, 1, 9, 4.6, 0.35); }, { base: '#CDBDB2', dark: '#7F6C62', light: '#EEE3DA' }],
        ['earR', function (t) { ell(t, 24, 1, 9, 4.6, -0.35); }, { base: '#CDBDB2', dark: '#7F6C62', light: '#EEE3DA' }],
        ['wool', function (t) { for (var i = 0; i < 9; i++) { var a = -Math.PI / 2 + i * TAU / 9; circ(t, Math.cos(a) * 15, -2 + Math.sin(a) * 14, 8.6); } circ(t, 0, -2, 16); }],
        ['face', function (t) { ell(t, 0, 4, 12.5, 14.5, 0); }, { base: '#CDBDB2', dark: '#7F6C62', light: '#EEE3DA' }]
      ],
      face: function (ctx, c, o) {
        [[-5, -9], [0, -11.5], [5, -9]].forEach(function (p) { dot(ctx, p[0], p[1], 5, c.base); });
        ctx.strokeStyle = rgba(c.dark, 0.7); ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.arc(-5, -9, 5, Math.PI * 0.15, Math.PI * 0.85); ctx.moveTo(5 + 5 * Math.cos(Math.PI * 0.15), -9 + 5 * Math.sin(Math.PI * 0.15)); ctx.arc(5, -9, 5, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        eye(ctx, -5.5, 2, 3.3); eye(ctx, 5.5, 2, 3.3);
        cheek(ctx, -9, 9, 2.6); cheek(ctx, 9, 9, 2.6);
        ctx.fillStyle = '#6E5A52'; ctx.beginPath(); rpoly(ctx, [[-2.6, 9.5], [2.6, 9.5], [0, 12]], 1); ctx.fill();
        mouth(ctx, 0, 13.5, 3.4, o, '#6E5A52');
      }
    },
    hen: {
      c: { base: '#F5EBDC', dark: '#B39C80', light: '#FFFFFF' }, paw: 'wing',
      parts: [
        ['comb', function (t) { circ(t, -6.5, -20.5, 5); circ(t, 0, -22, 5.5); circ(t, 6.5, -20.5, 5); }, { base: '#D9675F', dark: '#A3443E', light: '#F0A8A2' }],
        ['head', function (t) { ell(t, 0, 0, 21, 21.5, 0); }]
      ],
      face: function (ctx, c, o) {
        var BK = { base: '#E8A54B', dark: '#B07424', light: '#F8D9A4' }, RED = '#D9675F';
        eye(ctx, -8.5, -5, 3.8); eye(ctx, 8.5, -5, 3.8);
        cheek(ctx, -14.5, 4, 3.4); cheek(ctx, 14.5, 4, 3.4);
        ctx.lineJoin = 'round';
        if (o > 0.05) {
          oval(ctx, 0, 5.5 + 2 * o, 3.6, 1.5 + 2.6 * o, 0, MOUTH);
          ctx.fillStyle = RED; ctx.beginPath(); ell(ctx, 0, 14.5 + 3 * o, 2.8, 3.6, 0); ctx.fill();
          ctx.fillStyle = BK.base; ctx.strokeStyle = BK.dark; ctx.lineWidth = 1.5;
          ctx.beginPath(); rpoly(ctx, [[-5, 1], [5, 1], [0, 5.5]], 1); ctx.fill(); ctx.stroke();
          ctx.beginPath(); rpoly(ctx, [[-4, 7 + 3 * o], [4, 7 + 3 * o], [0, 10.5 + 3 * o]], 1); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = RED; ctx.beginPath(); ell(ctx, 0, 12.5, 2.8, 3.8, 0); ctx.fill();
          ctx.fillStyle = BK.base; ctx.strokeStyle = BK.dark; ctx.lineWidth = 1.5;
          ctx.beginPath(); rpoly(ctx, [[-5, 1], [5, 1], [0, 9]], 1.2); ctx.fill(); ctx.stroke();
          line(ctx, [-3.5, 4.5, 3.5, 4.5], BK.dark, 1);
        }
      }
    },
    mouse: {
      c: { base: '#BEB5BA', dark: '#7E7479', light: '#E8E2E5' }, paw: 'paw', pawC: '#E9C4C8',
      parts: [
        ['earL', function (t) { circ(t, -17, -14.5, 11.5); }], ['earR', function (t) { circ(t, 17, -14.5, 11.5); }],
        ['head', function (t) { ell(t, 0, 1, 19.5, 18.5, 0); }]
      ],
      face: function (ctx, c, o) {
        dot(ctx, -17, -14, 7, '#F2C0C6'); dot(ctx, 17, -14, 7, '#F2C0C6');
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
    }
  };
  function animalOf(th) { return AN[th && th.animal] ? th.animal : 'cow'; }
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
      var pp = a.parts[i], main = pp[0] === 'head' || pp[0] === 'wool';
      cel(ctx, name + '.' + pp[0], pp[1], pp[2] || a.c, { lw: 2.2, s: main ? 3.6 : 2, under: pp[0] === 'wool' || pp[0] === 'comb' });
    }
    a.face(ctx, a.c, open);
    if (face === 'giggle') laughLines(ctx, 24, -12, 0.85, SLATE);
    if (face === 'yay') { sparkle(ctx, 27, -22, 5, '#FFFFFF'); sparkle(ctx, -28, -16, 3.6, '#FFFFFF'); }
  }
  function shoulderPath(name) {
    if (name === 'sheep') return function (t) { for (var i = 0; i < 7; i++) { var a = Math.PI + i * Math.PI / 6; circ(t, SH.x + Math.cos(a) * 22, SH.y + 4 + Math.sin(a) * 15, 10); } ell(t, SH.x, SH.y + 4, 28, 18, 0); };
    return function (t) { ell(t, SH.x, SH.y, SH.rx, SH.ry, 0); };
  }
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
      var sb = shoulderPath(name), sp = P(name + '.sh', sb);
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * B + 0.4; ctx.lineJoin = 'round'; strokeP(ctx, sp); ctx.fillStyle = SLATE; fillP(ctx, sp);
      cel(ctx, name + '.sh', sb, a.c, { lw: 2, s: 3, hl: false, under: name === 'sheep' });
      if (name === 'cow') { ctx.save(); clipP(ctx, sp); oval(ctx, -20, -30, 9, 7, 0.3, '#7E6656'); ctx.restore(); }
      if (name === 'hen' || name === 'duck') {   // a few feather scallops
        ctx.strokeStyle = rgba(a.c.dark, 0.5); ctx.lineWidth = 1.4; ctx.beginPath();
        [-14, 0, 14].forEach(function (x) { ctx.moveTo(x - 6, -30); ctx.quadraticCurveTo(x, -25, x + 6, -30); }); ctx.stroke();
      }
      if (name === 'mouse' || name === 'cat' || name === 'pig') oval(ctx, 0, -18, 15, 10, 0, rgba(a.c.light, 0.55));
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
    [[12, 1], [19, 0.8]].forEach(function (q, i) {
      var r = q[0], cx = 34, cy = HY - 10;
      [[cx, -0.85, 0.15], [-cx, Math.PI - 0.15, Math.PI + 0.85]].forEach(function (A) {
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(A[0], cy, r, A[1], A[2]); ctx.stroke();
        ctx.strokeStyle = SLATE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(A[0], cy, r, A[1], A[2]); ctx.stroke();
      });
      if (i) return;
    });
    ctx.restore();
  }
  function headBoxU(name) { return bbox('head.' + name, function (t) { headParts(t, AN[name]); }); }
  var FACE_OPEN = { idle: 0, peek: 0, boo: 0.85, giggle: 0.45, yay: 0.65 };
  var ANIMAL = {
    silW: 0,
    box: function (th) {
      var name = animalOf(th), hb = headBoxU(name), pad = B * HS;
      var hx0 = hb.x * HS - pad, hx1 = (hb.x + hb.w) * HS + pad;
      return { x0: Math.min(hx0, -(PAWX + 13 + B), -(SH.rx + B)), x1: Math.max(hx1, PAWX + 13 + B, SH.rx + B), y0: HY + hb.y * HS - pad, y1: 0 };
    },
    col: function (th) { return AN[animalOf(th)].c; },
    sil: null,
    outline: function (ctx, th, w, col) {     // stroke the silhouette w wider than the sticker border
      var name = animalOf(th), a = AN[name];
      ctx.strokeStyle = col; ctx.lineJoin = 'round';
      ctx.lineWidth = 2 * B + w; strokeP(ctx, P(name + '.sh', shoulderPath(name)));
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
    var p = Kd === SHAPED ? P('shape.' + shapeOf(th), SHAPE[shapeOf(th)].b) : P('bisc', biscuitRound);
    ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineWidth = (Kd === SHAPED ? 2 * E + LW : LW) + w; strokeP(ctx, p);
  }

  // ================================================================= PUBLIC: peekers
  function bodyBox(thing, size) {
    size = num(size, 112); if (!(size > 0)) size = 112;
    var b = boxU(thing || {}), s = size / 100;
    return { w: Math.min(size, b.w * s), h: Math.min(size, b.h * s), cy: b.cy * s };
  }
  /** y (px, negative = above the anchor) of the eye line: the peek phase should raise the peeker until this clears the rim
   *  (dots: the top chip row; glyph: the text middle). Useful for tuning the 'peek' up value per kind. */
  function eyeY(thing, size) {
    size = num(size, 112); var th = thing || {}, k = th.kind, u;
    if (k === 'animal') u = HY - 4 * HS;
    else if (k === 'shape') u = SHAPE[shapeOf(th)].fy;
    else if (k === 'dots') u = -68;
    else if (k === 'glyph') u = -58;
    else u = -63;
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
      outlineOf(ctx, thing, 2.4, 'rgba(255,255,255,0.5)');            // thin light rim: reads on the dark pot opening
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

  // ================================================================= POTS on oak wall shelves (unit space: w = 100, rim centre (0, 0))
  var PD = 62, ST = 11, BR = 10, SW = 60;
  function shelf(ctx, SW) {      // origin = shelf top centre (= pot bottom); SW = half board width (unit space, default 60)
    SW = SW > 30 ? Math.min(60, SW) : 60;
    var BX = Math.min(36, SW - 10);
    // wall shadow under the board
    oval(ctx, 0, ST + 4, SW - 4, 4.5, 0, 'rgba(60,40,25,0.16)');
    [-1, 1].forEach(function (sd) {   // curly brackets
      var x = sd * BX;
      ctx.fillStyle = OAK.base; ctx.strokeStyle = OAK.dark; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(x - 3.2, ST - 1); ctx.lineTo(x + 3.2, ST - 1); ctx.lineTo(x + 3.2, ST + 3);
      ctx.quadraticCurveTo(x + 3.2, ST + BR - 1, x - 1, ST + BR - 0.5); ctx.quadraticCurveTo(x - 4.6, ST + BR - 0.8, x - 3.6, ST + BR - 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      dot(ctx, x - 1, ST + BR - 4, 1.6, OAK.dark);
    });
    var brd = function (t) { rrect(t, -SW, 0, 2 * SW, ST, 2.5); };
    cel(ctx, 'shelf.board' + Math.round(SW), brd, OAK, { s: 0, shade: OAK.base, lw: 2, line: OAK.dark, hl: false });
    ctx.fillStyle = OAK.light; ctx.beginPath(); rrect(ctx, -SW + 1, 0.6, 2 * SW - 2, 3, 1.5); ctx.fill();
    ctx.fillStyle = rgba(OAK.dark, 0.35); ctx.fillRect(-SW + 2, ST - 2.6, 2 * SW - 4, 1.6);
    ctx.strokeStyle = rgba(OAK.dark, 0.35); ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(-SW * 0.77, 6.2); ctx.quadraticCurveTo(-SW / 3, 5, 4, 6.5); ctx.moveTo(14, 7.4); ctx.quadraticCurveTo(SW * 0.53, 6.6, SW * 0.83, 7.2); ctx.stroke();
  }
  function bodyOutline(t, kind) {   // from (−50, 0) down the left, across the bottom, up to (50, 0)
    if (kind === 0) {
      t.moveTo(-50, 0); t.bezierCurveTo(-50, 30, -36, 50, -24, 53); t.lineTo(-22, PD); t.lineTo(22, PD); t.lineTo(24, 53); t.bezierCurveTo(36, 50, 50, 30, 50, 0);
    } else if (kind === 1) {
      t.moveTo(-50, 0); t.lineTo(-48, 6); t.bezierCurveTo(-51, 22, -51, 48, -45, 57); t.quadraticCurveTo(-42, PD, -35, PD);
      t.lineTo(35, PD); t.quadraticCurveTo(42, PD, 45, 57); t.bezierCurveTo(51, 48, 51, 22, 48, 6); t.lineTo(50, 0);
    } else if (kind === 2) {
      t.moveTo(-50, 0); t.bezierCurveTo(-55, 18, -53, 44, -46, 56); t.quadraticCurveTo(-43, PD, -35, PD);
      t.lineTo(35, PD); t.quadraticCurveTo(43, PD, 46, 56); t.bezierCurveTo(53, 44, 55, 18, 50, 0);
    } else {
      t.moveTo(-50, 0); t.lineTo(-48, 5); t.bezierCurveTo(-46, 28, -47, 48, -44, 57); t.quadraticCurveTo(-43, PD, -37, PD);
      t.lineTo(37, PD); t.quadraticCurveTo(43, PD, 44, 57); t.bezierCurveTo(47, 48, 46, 28, 48, 5); t.lineTo(50, 0);
    }
  }
  function frontPath(kind) {
    var K0 = POTS[kind];
    return function (t) { bodyOutline(t, kind); t.lineTo(K0.ri, 0); t.ellipse(0, 0, K0.ri, K0.riy, 0, 0, Math.PI, false); t.lineTo(-50, 0); t.closePath(); };
  }
  function lipPath(kind) {
    var K0 = POTS[kind], dy = K0.cuff || (kind === 1 ? 4 : 0);
    return function (t) {
      t.moveTo(-50, 0); if (dy) t.lineTo(-50, dy);
      t.ellipse(0, dy, 50, 11, 0, Math.PI, 0, true);
      t.lineTo(50, 0); t.lineTo(K0.ri, 0); t.ellipse(0, 0, K0.ri, K0.riy, 0, 0, Math.PI, false); t.closePath();
    };
  }
  function potBack(ctx, kind, glow) {
    var K0 = POTS[kind];
    if (glow > 0.01) {
      ctx.save(); ctx.scale(1, 0.42);
      var g = ctx.createRadialGradient(0, 0, 30, 0, 0, 78);
      g.addColorStop(0, 'rgba(255,226,120,' + (0.75 * glow).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,220,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, 78); ctx.fill(); ctx.restore();
    }
    // back rim (the front half is drawn over by the front part)
    ctx.fillStyle = K0.rim.base; ctx.beginPath(); ell(ctx, 0, 0, 50, 11, 0); ctx.fill();
    ctx.strokeStyle = K0.rim.line; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(0, 0, 50, 11, 0, Math.PI, TAU); ctx.stroke();
    // the inside: far inner wall (a crescent), then the dark opening
    ctx.save(); ctx.beginPath(); ell(ctx, 0, 0, K0.ri, K0.riy, 0); ctx.clip();
    ctx.fillStyle = mix(K0.body.dark, '#4A3A30', 0.35); ctx.fillRect(-52, -12, 104, 24);
    var gr = ctx.createLinearGradient(0, -K0.riy, 0, K0.riy);
    gr.addColorStop(0, '#4A3A30'); gr.addColorStop(1, '#2E241E');
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, 0, K0.riy * 0.42, K0.ri - 1.5, K0.riy, 0); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = rgba(K0.rim.line, 0.8); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, 0, K0.ri, K0.riy, 0, Math.PI, TAU); ctx.stroke();
    if (kind === 2) {   // rolled burlap cuff: a soft roll line on the back
      ctx.strokeStyle = rgba(K0.rim.dark, 0.7); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 0, 47, 10, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }
  }
  var SPECK = [[-38, 14], [-30, 30], [-22, 46], [-12, 22], [-4, 38], [6, 16], [14, 50], [20, 30], [30, 42], [37, 20], [-34, 50], [26, 56], [-16, 56], [2, 54], [40, 34], [-41, 30]];
  function potFront(ctx, kind, glow, spark, t) {
    var K0 = POTS[kind], c = K0.body, fp = frontPath(kind), p = P('pot.front.' + kind, fp), lp = P('pot.lip.' + kind, lipPath(kind));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (kind === 3) {    // crock lug handles
      [-1, 1].forEach(function (sd) {
        ctx.fillStyle = c.base; ctx.strokeStyle = c.line; ctx.lineWidth = 2.2;
        ctx.beginPath(); ell(ctx, sd * 50, 18, 6, 4.4, 0); ctx.fill(); ctx.stroke();
      });
    }
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    // cel shade: right-hand crescent + bottom
    ctx.fillStyle = c.dark; ctx.fillRect(-60, -12, 120, 80);
    ctx.save(); ctx.translate(-7, -4); ctx.fillStyle = c.base; fillP(ctx, p); ctx.restore();
    // shadow under the lip
    var sh = ctx.createLinearGradient(0, 4, 0, 22); sh.addColorStop(0, rgba(c.line, 0.35)); sh.addColorStop(1, rgba(c.line, 0));
    ctx.fillStyle = sh; ctx.fillRect(-60, 0, 120, 24);
    if (kind === 0) {           // sage stripe
      ctx.fillStyle = K0.deco; ctx.beginPath(); ctx.ellipse(0, 4, 60, 22, 0, 0, Math.PI); ctx.ellipse(0, 1, 60, 16, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#FFFFFF', 0.8); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 8, 60, 22, 0, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.fillStyle = rgba(c.line, 0.3); ctx.fillRect(-30, 52, 60, 2);
    } else if (kind === 1) {    // glass: vertical shine + a cream label with a stitched edge and a tiny cookie doodle
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); rrect(ctx, -40, 12, 6, 38, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); rrect(ctx, -31, 14, 3, 24, 1.5); ctx.fill();
      ctx.fillStyle = 'rgba(140,154,168,0.16)'; ctx.beginPath(); rrect(ctx, 30, 12, 8, 42, 4); ctx.fill();
      ctx.fillStyle = K0.deco; ctx.strokeStyle = '#C9B08A'; ctx.lineWidth = 1.6; ctx.beginPath(); rrect(ctx, -19, 24, 38, 24, 7); ctx.fill(); ctx.stroke();
      ctx.save(); if (ctx.setLineDash) ctx.setLineDash([2.4, 2.4]); ctx.strokeStyle = '#D8C29C'; ctx.lineWidth = 1; ctx.beginPath(); rrect(ctx, -16, 27, 32, 18, 5); ctx.stroke(); ctx.restore();
      dot(ctx, 0, 36, 6, '#E0C49A'); ctx.strokeStyle = '#B48E5E'; ctx.lineWidth = 1.2; ctx.beginPath(); circ(ctx, 0, 36, 6); ctx.stroke();
      dot(ctx, -2, 34.5, 1.2, '#8A6A4A'); dot(ctx, 2.4, 37, 1.2, '#8A6A4A'); dot(ctx, -0.5, 38.6, 1, '#8A6A4A');
    } else if (kind === 2) {    // burlap weave + wheat stamp
      ctx.strokeStyle = rgba(c.line, 0.14); ctx.lineWidth = 1;
      ctx.beginPath(); for (var yy = 12; yy < PD; yy += 4) { ctx.moveTo(-56, yy); ctx.lineTo(56, yy + 1.5); } ctx.stroke();
      ctx.beginPath(); for (var xx = -52; xx < 56; xx += 5) { ctx.moveTo(xx, 8); ctx.lineTo(xx + 1.2, PD + 2); } ctx.stroke();
      ctx.strokeStyle = K0.deco; ctx.fillStyle = K0.deco; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 52); ctx.quadraticCurveTo(1, 38, 0, 26); ctx.stroke();
      for (var k = 0; k < 4; k++) {
        var y = 28 + k * 5.5;
        ctx.beginPath(); ell(ctx, -3.4, y, 2.2, 4, -0.6); ctx.fill(); ctx.beginPath(); ell(ctx, 3.4, y, 2.2, 4, 0.6); ctx.fill();
      }
      ctx.beginPath(); ell(ctx, 0, 24, 1.8, 3.6, 0); ctx.fill();
      ctx.strokeStyle = rgba(K0.deco, 0.8); ctx.lineWidth = 1.4; ctx.beginPath(); circ(ctx, 0, 38, 17); ctx.stroke();
      // side creases
      ctx.strokeStyle = rgba(c.line, 0.4); ctx.lineWidth = 1.6; ctx.beginPath();
      ctx.moveTo(-40, 20); ctx.quadraticCurveTo(-36, 32, -40, 46); ctx.moveTo(38, 24); ctx.quadraticCurveTo(34, 36, 39, 50); ctx.stroke();
    } else {                    // crock: brown band + speckles
      ctx.fillStyle = rgba('#B08A62', 0.75); ctx.beginPath(); ctx.ellipse(0, 14, 60, 18, 0, 0, Math.PI); ctx.ellipse(0, 11, 60, 15, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      SPECK.forEach(function (q, i) { dot(ctx, q[0], q[1] + 4, i % 3 ? 0.9 : 1.3, rgba(K0.deco, 0.55)); });
    }
    // soft highlight on the left
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-42, 16); ctx.quadraticCurveTo(-42, 34, -34, 46); ctx.stroke();
    ctx.restore();
    // outline of the body (not the top edge, which is the lip)
    ctx.strokeStyle = c.line; ctx.lineWidth = 2.4; ctx.beginPath(); bodyOutline(ctx, kind); ctx.stroke();
    // the front lip band
    var rc = K0.rim;
    ctx.fillStyle = rc.base; fillP(ctx, lp);
    ctx.save(); clipP(ctx, lp);
    ctx.fillStyle = rc.dark; ctx.beginPath(); ctx.ellipse(0, (K0.cuff || 0) + 3, 50, 11, 0, 0, Math.PI); ctx.lineTo(-50, 30); ctx.lineTo(50, 30); ctx.closePath(); ctx.fill();
    if (kind === 2) { ctx.strokeStyle = rgba(rc.line, 0.35); ctx.lineWidth = 1; ctx.beginPath(); for (var q = -48; q < 50; q += 4) { ctx.moveTo(q, -2); ctx.lineTo(q + 2, 20); } ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, 1.4, K0.ri + 2, K0.riy + 1.6, 0, 0.35, Math.PI - 0.35); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = rc.line; ctx.lineWidth = 2.2; strokeP(ctx, lp);
    if (glow > 0.01) {
      ctx.strokeStyle = 'rgba(255,214,90,' + (0.95 * glow).toFixed(3) + ')'; ctx.lineWidth = 3 + 2.5 * glow;
      ctx.beginPath(); ell(ctx, 0, 0, 51, 12, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * glow).toFixed(3) + ')'; ctx.lineWidth = 1.2; ctx.beginPath(); ell(ctx, 0, 0, 51, 12, 0); ctx.stroke();
    }
    if (spark > 0.01) {
      var tw = 0.75 + 0.25 * Math.sin(num(t, 0) * 5);
      sparkle(ctx, 33, 4, 6.5 * spark * tw, 'rgba(255,236,150,' + spark.toFixed(3) + ')');
      sparkle(ctx, 33, 4, 3.4 * spark * tw, 'rgba(255,255,255,' + spark.toFixed(3) + ')');
      sparkle(ctx, -28, 8, 4 * spark * (1.5 - tw), 'rgba(255,255,255,' + (0.9 * spark).toFixed(3) + ')');
    }
  }
  /** rim-centre drop (px) caused by dent / pop (both act about the pot bottom, 0.62 w below the rim) */
  function potRimDrop(w, dent, pop) {
    w = num(w, 146); var d = clamp01(dent), pp = pop == null ? 1 : Math.max(0, Math.min(1.5, num(pop, 1)));
    var depth = PD * w / 100;
    return depth - depth * (1 - 0.08 * d) * pp;
  }
  function drawPot(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = opt || {}; w = num(w, 146); if (!(w > 0)) return;
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001) return;
    var alpha = o.alpha == null ? 1 : clamp01(o.alpha); if (alpha <= 0.001) return;
    var part = o.part === 'back' || o.part === 'front' ? o.part : 'both';
    var kind = ((Math.round(num(o.kind, 0)) % 4) + 4) % 4, dent = clamp01(o.dent), tilt = Math.max(-0.5, Math.min(0.5, num(o.tilt, 0)));
    var glow = clamp01(o.glow), spark = clamp01(o.sparkle), s = w / 100;
    ctx.save();
    ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s); ctx.globalAlpha *= alpha;
    ctx.translate(0, PD); ctx.scale(pop, pop);
    if (part !== 'front' && o.shelf !== false) {
      shelf(ctx, o.shelfW > 0 ? o.shelfW / s / 2 : 60);
      oval(ctx, 0, 0.5, 34, 3.2, 0, 'rgba(70,45,25,0.28)');     // contact shadow
    }
    ctx.rotate(tilt); ctx.scale(1 + 0.05 * dent, 1 - 0.08 * dent); ctx.translate(0, -PD);
    if (part !== 'front') potBack(ctx, kind, glow);
    if (part !== 'back') potFront(ctx, kind, glow, spark, o.t);
    ctx.restore();
  }
  function drawCushion(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = Object.assign({}, opt || {}); delete o.part;
    drawPot(ctx, x, y, w, o);
  }

  // ================================================================= CUPCAKE DISPLAY SHELF
  var LANTERN_R = 24;
  function frostColors(color) {
    var c = color ? pal(color) : null;
    return c ? { fill: c.light, line: c.base, edge: c.dark } : { fill: VANILLA.base, line: VANILLA.dark, edge: '#C9A55E' };
  }
  function frostPath(t) {
    // tiers (bottom → top) + a soft tip
    t.moveTo(-21, -24);
    t.bezierCurveTo(-24, -32, -16, -33, -15, -33);
    t.bezierCurveTo(-18, -39, -11, -41, -9, -40.5);
    t.bezierCurveTo(-10, -46, -3, -50, 1, -52);
    t.bezierCurveTo(2, -48, 9, -46, 9, -41);
    t.bezierCurveTo(13, -41, 17, -37, 15, -33);
    t.bezierCurveTo(21, -33, 24, -28, 21, -24);
    t.bezierCurveTo(14, -20, -14, -20, -21, -24); t.closePath();
  }
  function cupcake(ctx, L, t, k) {
    var lit = clamp01(L.lit), fc = frostColors(L.color), flash = clamp01(L.flash);
    k = k || 1;
    ctx.save(); ctx.translate(num(L.x, 0), num(L.y, 0) + 26 * k); ctx.rotate(Math.max(-0.6, Math.min(0.6, num(L.swing, 0)))); ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, 17, 2.6, 0, 'rgba(70,45,25,0.22)');
    // cake dome (behind the wrapper top)
    var dome = function (q) { q.moveTo(-19, -20); q.bezierCurveTo(-21, -36, 21, -36, 19, -20); q.closePath(); };
    cel(ctx, 'cc.dome', dome, { base: '#E9C29A', dark: '#B98A5C', light: '#F6DDBF' }, { lw: 2, s: 2, line: '#A57A50', hl: [-8, -29, 5, 2.4, -0.4] });
    // wrapper
    var wrap = function (q) { q.moveTo(-18, -22); q.lineTo(18, -22); q.lineTo(13.5, -1.5); q.quadraticCurveTo(13, 0, 11, 0); q.lineTo(-11, 0); q.quadraticCurveTo(-13, 0, -13.5, -1.5); q.closePath(); };
    cel(ctx, 'cc.wrap', wrap, { base: '#F6EBD3', dark: '#E0CBA6', light: '#FFFFFF' }, { lw: 2, s: 2.4, line: '#B89B72', hl: false,
      inner: function (x) { x.strokeStyle = '#E0CBA6'; x.lineWidth = 2.2; x.beginPath(); for (var i = -3; i <= 3; i++) { x.moveTo(i * 4.9, -22); x.lineTo(i * 3.6, 0); } x.stroke(); } });
    ctx.strokeStyle = '#B89B72'; ctx.lineWidth = 1.6; ctx.beginPath(); for (var j = -18; j < 18; j += 6) { ctx.moveTo(j, -22); ctx.quadraticCurveTo(j + 3, -19.5, j + 6, -22); } ctx.stroke();
    if (lit > 0.001) {
      var a = Math.min(1, lit / 0.5), b = Math.max(0, (lit - 0.5) / 0.5);
      var dy = -40 * (1 - a * a), sc = 0.6 + 0.4 * a, sx = lit > 0.5 ? 1 + 0.15 * (1 - b) * (1 - b) : 1;
      ctx.save(); ctx.globalAlpha *= Math.min(1, a * 3);
      ctx.translate(0, -22 + dy); ctx.scale(sc * sx, sc / sx); ctx.translate(0, 22);
      var fp = P('cc.frost', frostPath);
      ctx.strokeStyle = fc.edge; ctx.lineWidth = 2.2; ctx.fillStyle = fc.fill; fillP(ctx, fp); strokeP(ctx, fp);
      ctx.save(); clipP(ctx, fp);
      ctx.strokeStyle = fc.line; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.moveTo(-18, -27); ctx.quadraticCurveTo(0, -21, 18, -28);
      ctx.moveTo(-13, -35); ctx.quadraticCurveTo(0, -30, 13, -36);
      ctx.moveTo(-7, -43); ctx.quadraticCurveTo(1, -40, 7, -44); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -9, -38, 3, 1.6, -0.5); ctx.fill(); ctx.beginPath(); ell(ctx, -14, -29, 3.4, 1.5, -0.3); ctx.fill();
      ctx.restore();
      var k = clamp01((lit - 0.88) / 0.12);
      if (k > 0.01) {
        var kk = k < 1 ? 0.4 + 0.75 * k : 1;
        [[-14, -28, 0.5, '#FFFFFF'], [10, -30, -0.7, '#FFF6E6'], [-6, -36, 1.2, '#FFFFFF'], [12, -37, 0.3, '#FFF1C9'], [-11, -41, -0.4, '#FFFFFF'], [4, -33, 1.4, '#FFFFFF']]
          .forEach(function (q) { capsule(ctx, q[0], q[1], 5.4 * kk, 2.2 * kk, q[2], q[3], rgba(fc.edge, 0.6)); });
        ctx.save(); ctx.translate(0, -52); ctx.scale(kk, kk);
        ctx.strokeStyle = '#6E7F3E'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0.5, -3); ctx.quadraticCurveTo(2, -9, 6, -11); ctx.stroke();
        dot(ctx, 0, 0, 5.2, CHERRY); ctx.strokeStyle = '#9A2A2A'; ctx.lineWidth = 1.5; ctx.beginPath(); circ(ctx, 0, 0, 5.2); ctx.stroke();
        dot(ctx, -1.8, -1.8, 1.5, 'rgba(255,255,255,0.85)');
        ctx.restore();
      }
      ctx.restore();
    }
    if (flash > 0.01) {
      sparkle(ctx, -22, -40 - 6 * (1 - flash), 4 + 5 * flash, 'rgba(255,255,255,' + flash.toFixed(3) + ')');
      sparkle(ctx, 21, -48 - 6 * (1 - flash), 3 + 5 * flash, 'rgba(255,240,170,' + flash.toFixed(3) + ')');
      sparkle(ctx, 4, -62 - 4 * (1 - flash), 2.5 + 3 * flash, 'rgba(255,255,255,' + (0.9 * flash).toFixed(3) + ')');
    }
    ctx.restore();
  }
  function drawGarland(ctx, garland, lanterns, opt) {
    if (!ctx || !garland) return;
    var o = opt || {}, x0 = num(garland.x0, 0), x1 = num(garland.x1, x0 + 400), y = num(garland.y, 100), t = num(o.t, 0);
    if (x1 < x0) { var tmp = x0; x0 = x1; x1 = tmp; }
    var k = Math.max(0.5, Math.min(2.5, num(garland.k, 1))), yb = y + 26 * k, T = 18, W = x1 - x0;   // k: the shelf scale (layout)
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (W > 24) {
      ctx.save(); ctx.translate(x0, yb); ctx.scale(k, k);   // the board in local units: x 0..W/k, top at 0
      var gx0 = x0, gx1 = x1, gW = W; x0 = 0; x1 = gW / k; W = x1; yb = 0;
      ctx.fillStyle = 'rgba(60,40,25,0.16)'; ctx.fillRect(x0 + 4, yb + T, W - 8, 6);
      var nB = Math.max(1, Math.round((W - 28) / 300)), bx = [];
      for (var i = 0; i <= nB; i++) bx.push(x0 + 14 + (W - 28) * i / nB);
      bx.forEach(function (x) {
        ctx.fillStyle = OAK.base; ctx.strokeStyle = OAK.dark; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - 4, yb + T - 1); ctx.lineTo(x + 4, yb + T - 1); ctx.lineTo(x + 4, yb + T + 4);
        ctx.quadraticCurveTo(x + 4, yb + T + 13, x - 1, yb + T + 14); ctx.quadraticCurveTo(x - 6, yb + T + 13.5, x - 4.5, yb + T + 8.5);
        ctx.closePath(); ctx.fill(); ctx.stroke(); dot(ctx, x - 1, yb + T + 9, 1.9, OAK.dark);
      });
      // board
      ctx.fillStyle = OAK.base; ctx.beginPath(); rrect(ctx, x0, yb, W, T, 3); ctx.fill();
      ctx.fillStyle = OAK.light; ctx.beginPath(); rrect(ctx, x0 + 1, yb + 0.8, W - 2, 4.5, 2); ctx.fill();
      ctx.strokeStyle = rgba(OAK.dark, 0.35); ctx.lineWidth = 1.2; ctx.beginPath();
      for (var gx = x0 + 30; gx < x1 - 60; gx += 140) { ctx.moveTo(gx, yb + 9); ctx.quadraticCurveTo(gx + 30, yb + 8, gx + 60, yb + 9.6); }
      ctx.stroke();
      ctx.strokeStyle = OAK.dark; ctx.lineWidth = 2; ctx.beginPath(); rrect(ctx, x0, yb, W, T, 3); ctx.stroke();
      // scalloped cream paper trim on the front edge
      var r = 6, n = Math.max(1, Math.floor((W - 8) / (2 * r))), sx = (W - 8) / n;
      ctx.beginPath(); ctx.moveTo(x0 + 4, yb + 11);
      for (var q = 0; q < n; q++) { var cx = x0 + 4 + sx * (q + 0.5); ctx.lineTo(cx - sx / 2, yb + 11); ctx.arc(cx, yb + 13, sx / 2, Math.PI, 0, true); }
      ctx.lineTo(x1 - 4, yb + 11); ctx.closePath();
      ctx.fillStyle = '#FFF6E6'; ctx.fill(); ctx.strokeStyle = '#D8C29C'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#E0CBA6';
      for (var d = 0; d < n; d++) { ctx.beginPath(); circ(ctx, x0 + 4 + sx * (d + 0.5), yb + 15, 1.2); ctx.fill(); }
      ctx.restore(); x0 = gx0; x1 = gx1; W = gW; yb = y + 26 * k;
    }
    (lanterns || []).forEach(function (L) { if (L) cupcake(ctx, L, t, k); });
    ctx.restore();
  }
  function lanternRadius() { return LANTERN_R; }

  // ================================================================= FROSTING DOLLOP (the flying "note")
  function drawNote(ctx, x, y, size, opt) {
    if (!ctx) return;
    var o = opt || {}, s = num(size, 40) / 100, fc = frostColors(o.color), a = o.alpha == null ? 1 : clamp01(o.alpha);
    if (a <= 0.001 || !(s > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.rotate(num(o.rot, 0)); ctx.scale(s, s); ctx.globalAlpha *= a;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var g = ctx.createRadialGradient(0, 0, 10, 0, 0, 70);
    g.addColorStop(0, 'rgba(255,248,220,0.7)'); g.addColorStop(1, 'rgba(255,248,220,0)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, 70); ctx.fill();
    ctx.save(); ctx.translate(0, 50); ctx.scale(2.5, 2.3);
    var fp = P('cc.frost', frostPath);
    ctx.strokeStyle = fc.edge; ctx.lineWidth = 2.4; ctx.fillStyle = fc.fill; fillP(ctx, fp); strokeP(ctx, fp);
    ctx.save(); clipP(ctx, fp);
    ctx.strokeStyle = fc.line; ctx.lineWidth = 2.6; ctx.beginPath();
    ctx.moveTo(-18, -27); ctx.quadraticCurveTo(0, -21, 18, -28);
    ctx.moveTo(-13, -35); ctx.quadraticCurveTo(0, -30, 13, -36);
    ctx.moveTo(-7, -43); ctx.quadraticCurveTo(1, -40, 7, -44); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -9, -38, 3, 1.6, -0.5); ctx.fill();
    ctx.restore(); ctx.restore();
    sparkle(ctx, 50, -44, 10, '#FFFFFF'); sparkle(ctx, -52, -14, 7, 'rgba(255,240,170,0.95)');
    ctx.restore();
  }

  // ================================================================= SERVICE BELL on a crate (origin = crate bottom centre)
  var CYM_H = 140;
  function drawCymbal(ctx, cym, opt) {
    if (!ctx || !cym) return;
    var o = opt || {}, s = cym.s != null ? num(cym.s, 1) : cym.h != null ? num(cym.h, CYM_H) / CYM_H : 1;
    if (!(s > 0)) return;
    var tilt = Math.max(-0.6, Math.min(0.6, num(o.tilt, 0))), ring = clamp01(o.ring);
    ctx.save(); ctx.translate(num(cym.x, 0), num(cym.y, 0)); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, 56, 4.5, 0, 'rgba(60,40,25,0.22)');
    // the upturned crate: frame + two slats with gaps
    var crate = function (q) { rrect(q, -52, -46, 104, 46, 5); };
    cel(ctx, 'bell.crate', crate, OAK, { s: 0, shade: OAK.base, lw: 2.4, line: OAK.dark, hl: false,
      inner: function (x) {
        x.fillStyle = '#5E4430'; x.fillRect(-44, -33, 88, 5); x.fillRect(-44, -17, 88, 5);
        x.fillStyle = OAK.light; x.fillRect(-52, -46, 104, 3.5);
        x.fillStyle = rgba(OAK.dark, 0.45); x.fillRect(-52, -4, 104, 4);
        x.fillStyle = mix(OAK.base, OAK.dark, 0.25); x.fillRect(-52, -46, 9, 46); x.fillRect(43, -46, 9, 46);
        x.strokeStyle = rgba(OAK.dark, 0.5); x.lineWidth = 1; x.beginPath(); x.moveTo(-36, -40); x.lineTo(-8, -39.5); x.moveTo(6, -24); x.lineTo(34, -23); x.moveTo(-30, -8); x.lineTo(-4, -8.5); x.stroke();
      } });
    [[-47.5, -41], [47.5, -41], [-47.5, -6], [47.5, -6]].forEach(function (p) { dot(ctx, p[0], p[1], 1.6, OAK.dark); });
    // the bell (rocks about its base centre)
    ctx.save(); ctx.translate(0, -46); ctx.rotate(tilt);
    var base = function (q) { rrect(q, -38, -10, 76, 10, 4); };
    cel(ctx, 'bell.base', base, BELL_WOOD, { s: 1.6, lw: 2.2, hl: false });
    ctx.fillStyle = rgba(BELL_WOOD.light, 0.8); ctx.fillRect(-35, -9, 70, 2);
    var dome = function (q) { q.moveTo(-34, -10); q.bezierCurveTo(-34, -36, -20, -48, 0, -48); q.bezierCurveTo(20, -48, 34, -36, 34, -10); q.closePath(); };
    cel(ctx, 'bell.dome', dome, BRASS, { s: 4.5, lw: 2.6, hl: [-14, -34, 6, 3, -0.7] });
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-26, -16); ctx.quadraticCurveTo(-27, -30, -16, -40); ctx.stroke();
    var lip = function (q) { ell(q, 0, -10, 36, 4.2, 0); };
    cel(ctx, 'bell.lip', lip, BRASS, { s: 1, lw: 2, shade: BRASS.dark, hl: false });
    // plunger
    ctx.fillStyle = BRASS.dark; ctx.beginPath(); rrect(ctx, -3, -60, 6, 14, 2); ctx.fill();
    cel(ctx, 'bell.btn', function (q) { q.moveTo(-9, -60); q.bezierCurveTo(-9, -68, 9, -68, 9, -60); q.closePath(); }, BRASS, { s: 1.2, lw: 2, hl: [-3, -64, 2, 1, -0.5] });
    if (ring > 0.01) {
      var f = 1 - ring;
      for (var k = 0; k < 2; k++) {
        var ff = (f + k * 0.35) % 1, aa = ring * (1 - ff);
        ctx.strokeStyle = rgba(BRASS.light, aa); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(0, -26, 38 + 18 * ff, 24 + 12 * ff, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,' + ring.toFixed(3) + ')'; ctx.lineWidth = 3.4;
      var L = 8 + 6 * ring;
      [[-0.6, -64, -22], [0, -70, 0], [0.6, -64, 22]].forEach(function (q) {
        var ang = -Math.PI / 2 + q[0], x0 = q[2], y0 = q[1];
        ctx.strokeStyle = rgba(BRASS.dark, ring); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,248,215,' + ring.toFixed(3) + ')'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L); ctx.stroke();
      });
      sparkle(ctx, 26, -40, 3 + 5 * ring, 'rgba(255,255,255,' + ring.toFixed(3) + ')');
    }
    ctx.restore();
    ctx.restore();
  }

  // ================================================================= NUMBER CARD (unused in this game; kept working)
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
    for (var i = 0; i < D.length; i++) {
      var d = D[i], on = i < lit;
      if (on) {
        var gr = ctx.createRadialGradient(d[0], d[1], 1, d[0], d[1], d[2] * 3);
        gr.addColorStop(0, 'rgba(255,225,120,0.85)'); gr.addColorStop(1, 'rgba(255,225,120,0)');
        ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, d[0], d[1], d[2] * 3); ctx.fill();
        var r = d[2] * 1.22;
        dot(ctx, d[0], d[1], r, GOLD.base); ctx.strokeStyle = GOLD.dark; ctx.lineWidth = 1.8; ctx.beginPath(); circ(ctx, d[0], d[1], r); ctx.stroke();
      } else {
        ctx.beginPath(); chipPath(ctx, d[0], d[1], d[2]); ctx.fillStyle = CHIP.base; ctx.fill(); ctx.strokeStyle = CHIP.dark; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
    if (lit > 0 && lit <= D.length) { var Lq = D[lit - 1]; sparkle(ctx, Lq[0] + Lq[2] * 1.3, Lq[1] - Lq[2] * 1.4, 3.6, '#FFFFFF'); }
  }
  function drawCard(ctx, x, y, n, opt) {
    if (!ctx) return;
    var o = opt || {}, N = Math.max(1, Math.min(12, Math.round(num(n, 1)))), H = num(o.size, 150);
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001 || !(H > 0)) return;
    var lit = Math.max(0, Math.min(N, Math.round(num(o.lit, 0)))), flash = clamp01(o.flash), s = H / 100 * pop * (1 + 0.05 * flash);
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s);
    cardFace(ctx, N, lit, flash);
    ctx.restore();
  }

  // ================================================================= TWINKLE STAR (night surprise)
  function drawFirefly(ctx, x, y, r, glow) {
    if (!ctx) return;
    r = num(r, 4); var gl = clamp01(glow == null ? 1 : glow);
    if (!(r > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.lineJoin = 'round';
    var gr = r * (4 + 2.5 * gl), g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, gr);
    g.addColorStop(0, 'rgba(255,243,176,' + (0.85 * gl).toFixed(3) + ')');
    g.addColorStop(0.35, 'rgba(255,243,176,' + (0.3 * gl).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,243,176,0)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, gr); ctx.fill();
    var R = r * 1.7;
    ctx.beginPath(); rpoly(ctx, starPts(0, 0, R, R * 0.48), R * 0.14);
    ctx.fillStyle = mix('#FFE680', '#FFF3B0', 0.5 + 0.5 * gl); ctx.fill();
    ctx.strokeStyle = mix('#C9A23A', '#E0B850', gl); ctx.lineWidth = Math.max(0.8, r * 0.28); ctx.stroke();
    dot(ctx, -R * 0.18, -R * 0.2, R * 0.16, 'rgba(255,255,255,0.9)');
    if (gl > 0.05) sparkle(ctx, r * 1.6, -r * 1.5, r * (0.5 + 0.7 * gl), 'rgba(255,255,255,' + (0.95 * gl).toFixed(3) + ')');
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
      } else if (k === 'color') {     // an icing blob with a drip
        var c = pal(t.color) || FALLBACK.red, s2 = size / 100;
        ctx.scale(s2, s2);
        var blob = function (x) { wavyCircle(x, 0, -2, 38, 4, 6, 0.3); };
        cel(ctx, 'ic.blob', blob, c, { s: 5, lw: 3, line: c.dark, hl: [-14, -18, 10, 6, -0.6] });
        cel(ctx, 'ic.drip', function (x) { rrect(x, 18, 18, 11, 24, 5.5); }, c, { s: 2, lw: 3, line: c.dark, hl: false });
        ctx.fillStyle = c.base; ctx.fillRect(19.6, 14, 7.8, 8);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -2, 26, Math.PI * 1.1, Math.PI * 1.4); ctx.stroke();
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
        dot(ctx, 0, 0, size * 0.35, BISCUIT.light); ctx.strokeStyle = BISCUIT.dark; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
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
    // cuff: Pudi's cream apron cloth with slate piping
    ctx.fillStyle = '#FBF3E6'; ctx.strokeStyle = '#5B6478'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.06); ctx.fill(); ctx.stroke();
    line(ctx, [-s * 0.2, s * 0.835, s * 0.16, s * 0.835], '#5B6478', s * 0.025);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; }

  PB.DrumArt = {
    drawDrum: drawDrum, bodyBox: bodyBox, eyeY: eyeY, drawPot: drawPot, drawCushion: drawCushion, potRimDrop: potRimDrop,
    cushionDip: function (w, dent) { return potRimDrop(w, dent, 1); },
    drawGarland: drawGarland, drawCymbal: drawCymbal, drawCard: drawCard, drawNote: drawNote, drawIcon: drawIcon,
    drawGhostHand: drawGhostHand, drawFirefly: drawFirefly,
    pal: function (n) { return pal(n) || null; }, PALETTE: FALLBACK, BISCUIT: BISCUIT, CHIP: CHIP, OAK: OAK, WOOD: OAK, BRASS: BRASS,
    BELL_WOOD: BELL_WOOD, CREAM: CREAM, VANILLA: VANILLA, SLATE: SLATE, CHERRY: CHERRY, POTS: POTS, POT: POT, FONT: FONT,
    SHAPES: SHAPES, ANIMALS: ANIMALS, KINDS: KINDS, FACES: FACES, CYMBAL_H: CYM_H,
    thingKey: thingKey, lanternRadius: lanternRadius, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
