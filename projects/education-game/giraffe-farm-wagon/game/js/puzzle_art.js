/* Nana's Hay Wagon Puzzle — FW.PuzzleArt (character artist B), DESIGN §0.2 / §0.3 / §0.5 / §3 / §4.2. Everything here is drawn by
 * code on a 2D canvas (a sunny little farm: watercolour pictures on a wooden farm sign, pieces standing in the hay of a little
 * tractor-pulled wagon train).
 *
 *   drawPiece(ctx, thing, size, opt)   origin = piece CENTRE, size = the piece's longest side (px).
 *       thing = { kind: 'obj'|'shape'|'eggs'|'dots'|'animal'|'glyph', obj?, color?, shape?, n?, animal?, text? }
 *               ('bunch' is kept as an alias of 'eggs')
 *       opt   = { glow 0..1 (gold halo), lift 0..1 (drop shadow below), dim 0..1, count -1|0..n (lit eggs / dots: the
 *                 first `count` get a white ring), alive 0..1 (the "comes alive" pose), season 0..3, t (s, idle phase) }
 *       obj ∈ bucket, boot, can, barrow, birdhouse, kite, churn, lantern    (thing.color = answer colour = the body; details neutral)
 *       animal ∈ cow, pig, sheep, hen, horse, goat, duck, rabbit   (stickers, 6 px white border)
 *   drawShadow(ctx, thing, size, opt)  the empty slot: EXACTLY the piece's silhouette (same paths / same text drawing),
 *       styled per §3 (rgba(40,36,60,.30) fill, 4 px darker inner rim, inner bevel, dashed light outline 10/8).
 *       opt = { glow 0..1 (pulsing gold rim), alpha 0..1 }
 *   pieceBox(thing, size) → { w, h }   the visible bounding box; max(w, h) === size (the longest side is `size`).
 *   eggSpots(n, size) → [{ x, y, r, w, h, rot, x0, y0 }] egg centres (px, relative to the piece centre, counting order: top
 *       row left → right, then down), r = half the egg height, w/h/x0/y0 = its (rotated) box incl. the outline — for count fx.
 *   drawBoard(ctx, board, scene, season, opt)   origin = board top-left; board = { w, h, r, frame? }. A rustic wooden farm-sign
 *       frame OUTSIDE (planks #B98A5E, thickness opt.frame || board.frame || 22, nails), a calm watercolour picture on cream
 *       paper inside, clipped to the rounded rect. scene ∈ yard | barn | henhouse | meadow | field | fence (topic and older
 *       scene names map via SCENE_ALIAS). season = mood 0 sunny, 1 breezy, 2 rain, 3 rainbow. opt = { shine 0..1, alive 0..1,
 *       t (s), frame, flip }
 *   drawEaselLegs(ctx, board)          origin = board top-left (call BEFORE drawBoard): the sign's two sturdy wooden posts, from
 *       behind the board down to the ground; board = { w, h, frame?, ground? (board-local y of the ground, default 1.6 × h) }.
 *   sceneBusy(scene, w, h, opt) → [{x, y, w, h}] busy scenery boxes (board-local) slots should avoid (opt.flip mirrors).
 *   drawTrain(ctx, line, season, t)    one whole hay-wagon train of w.lines[i] in world px (wagons, hay, wheels, couplings,
 *       the sage tractor at the right) — drawn BEHIND the pieces; see the block comment at the train section for the exact
 *       coordinate contract.
 *   drawHayFront(ctx, x, y, w, hay, season, t)   straw tufts IN FRONT of a standing piece's bottom (x = base centre, y = bed
 *       top incl. bob, w = piece width, hay 0..1 = the puff when it is pulled out / lands).
 *   drawTray(ctx, tray, season, opt)   a faint soft ground shadow along a tray row; tray = { x, y, w, h, spots? } in the
 *       CURRENT coordinates; opt = { item (px, default 112), ground (y px of the ground line, default tray.y + tray.h), t }.
 *   drawRope / drawPost / drawPeg      REMOVED with the washing line — kept only as no-op stubs so old calls cannot crash.
 *   drawBloom(ctx, size, open, t)      the giant prize pumpkin, origin = BOTTOM CENTRE (on the ground), size = width; open 0..1:
 *       swells in three wobbly pulses, a blue prize rosette pops on at open ≥ 0.6, then a happy face; total height ≈ 1.0 × size
 *       (pumpkin centre ≈ −0.42·size).
 *   drawFlower(ctx, size, kind, color, grow, t)   a patch pumpkin, origin = BOTTOM CENTRE, size = full height (px); kind 0 round
 *       soft orange, 1 little cream-white, 2 striped green-gold gourd (color is ignored); grow 0..1 (vine sprout → big leaf →
 *       the pumpkin swells; > 1 overshoot = squash-and-stretch), t wobble.
 *   drawSeed(ctx, r, t)                a glowing pumpkin seed, origin = centre, r = seed radius; its sparkle trail points to −x
 *       (rotate the ctx to the flight direction).
 *   drawFish(ctx, size, a)             the piglet peeking out of a mud puddle, origin = the puddle surface centre, size = head
 *                                      width, a = 0..1 (0 under the mud … 1 fully up, trotters on the rim)
 *   drawBubble(ctx, r, opt)            soap bubble, origin = centre; opt = { pop 0..1 (0 whole … 1 gone), t }
 *   drawIcon(ctx, thing, size)         centred in a size × size box: any piece thing, or number {n} | color {color} |
 *                                      size {big, obj?, color?, animal?} | letter {text}
 *   drawGhostHand(ctx, size, press)    friendly pointing hand, origin = fingertip (finger points UP-LEFT), press 0..1
 *   Helpers: pal(color), PALETTE, FONT, OBJECTS, SHAPES, ANIMALS, SCENES, SCENE_ALIAS, thingKey(thing), clearCache().
 *
 * How it works: every piece is designed in a ~100-unit box; its silhouette is a list of path builders (or, for glyphs, the
 * very same fillText/strokeText calls). geom() measures that silhouette once and scales it so the longest side is exactly
 * `size`. Shadows, the lift drop shadow and the glow halo are rendered from ONE opaque mask of that silhouette into small
 * cached offscreen canvases (erode / dilate by shifted copies) — so they match the piece pixel for pixel and inner part
 * edges never show. Path2D objects are cached per part (size-independent, the ctx is scaled); layers per thing+size+dpr.
 * Node-safe at load (no DOM); without Path2D / document (node tests) paths are rebuilt on the ctx and shadows are vector.
 */
(function (G) {
  'use strict';
  var FW = G.FW = G.FW || {};

  var TAU = Math.PI * 2, LW = 3.6;           // outline width in the 100-unit design box (≈ 4 px at 112)
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, "Arial Black", system-ui, sans-serif';
  var GLYPH_FONT = '900 100px ' + FONT;
  var FALLBACK = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  var NEUTRAL = { base: '#E9D7B9', dark: '#A8875E', light: '#F7EEDD' };
  var OBJECTS = ['bucket', 'boot', 'can', 'barrow', 'birdhouse', 'kite', 'churn', 'lantern'];
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['cow', 'pig', 'sheep', 'hen', 'horse', 'goat', 'duck', 'rabbit'];
  var SCENES = ['yard', 'barn', 'henhouse', 'meadow', 'field', 'fence'];
  // topic names and the older scene names (garden / town / pirate forks) → farm scenes
  var SCENE_ALIAS = {
    colors: 'yard', shapes: 'barn', count: 'henhouse', animals: 'meadow', initial: 'meadow', size: 'field',
    letters: 'fence', lower: 'fence', add: 'fence', sub: 'fence', oddeven: 'fence',
    beds: 'yard', street: 'yard', cove: 'yard', shed: 'barn', sails: 'barn', orchard: 'henhouse', balloons: 'henhouse', cave: 'henhouse',
    pond: 'meadow', park: 'meadow', lagoon: 'meadow', lawn: 'field', shore: 'field', deck: 'fence'
  };
  var EYE = '#2F2A3A', CHEEK = '#F4A9A0';
  // neutral detail palettes (never an answer colour)
  var N = {
    cream: { base: '#FFF3DC', dark: '#B89B72', light: '#FFFFFF' },
    petal: { base: '#FFF8EA', dark: '#B8A27E', light: '#FFFFFF' },
    leaf:  { base: '#D8D2AE', dark: '#8F8A64', light: '#EEEAD2' },     // khaki-sage: a plant detail that never reads "green"
    wood:  { base: '#C99560', dark: '#7A5232', light: '#E8C092' },
    woodL: { base: '#DDB07C', dark: '#8E6238', light: '#F2D3A8' },
    metal: { base: '#C9C6D0', dark: '#7E7A8C', light: '#F2F0F5' },
    tyre:  { base: '#6F6A74', dark: '#45414B', light: '#9A96A0' },
    brass: { base: '#E2BE6A', dark: '#9A7428', light: '#F8E3A8' },
    string: '#9C8B7A', grey: { base: '#CFCBD6', dark: '#8A8696', light: '#F2F0F5' }
  };
  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return Number.isFinite ? (Number.isFinite(v) ? v : d) : (isFinite(v) ? v : d); }
  function pal(name) {
    var P = FW.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
    return c || NEUTRAL;
  }
  function lineOf(c) { return c.base === '#FFD23F' ? '#A87E0A' : c.dark; }     // yellow gets a deeper outline so it reads
  function shadeOf(c) { return mix(c.base, c.dark, 0.36); }

  // ---------------------------------------------------------------- path recorder (bbox) + Path2D cache
  function Rec() { this.c = []; this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1e9; this.y1 = -1e9; this.px = 0; this.py = 0; }
  Rec.prototype._p = function (x, y) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; };
  Rec.prototype.moveTo = function (x, y) { this.c.push(['moveTo', x, y]); this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.lineTo = function (x, y) { this.c.push(['lineTo', x, y]); this._p(x, y); this.px = x; this.py = y; };
  Rec.prototype.quadraticCurveTo = function (cx, cy, x, y) {
    this.c.push(['quadraticCurveTo', cx, cy, x, y]);
    for (var i = 1; i <= 8; i++) { var t = i / 8, u = 1 - t; this._p(u * u * this.px + 2 * u * t * cx + t * t * x, u * u * this.py + 2 * u * t * cy + t * t * y); }
    this.px = x; this.py = y;
  };
  Rec.prototype.bezierCurveTo = function (ax, ay, bx, by, x, y) {
    this.c.push(['bezierCurveTo', ax, ay, bx, by, x, y]);
    for (var i = 1; i <= 12; i++) {
      var t = i / 12, u = 1 - t;
      this._p(u * u * u * this.px + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x, u * u * u * this.py + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y);
    }
    this.px = x; this.py = y;
  };
  Rec.prototype.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
    this.c.push(['ellipse', x, y, rx, ry, rot, a0, a1, !!ccw]);
    var d = a1 - a0;
    if (!ccw) { while (d < 0) d += TAU; } else { while (d > 0) d -= TAU; }
    if (Math.abs(d) > TAU) d = d > 0 ? TAU : -TAU;
    var cr = Math.cos(rot), sr = Math.sin(rot), ex, ey;
    for (var i = 0; i <= 32; i++) {
      var a = a0 + d * i / 32; ex = rx * Math.cos(a); ey = ry * Math.sin(a);
      this._p(x + ex * cr - ey * sr, y + ex * sr + ey * cr);
    }
    this.px = x + ex * cr - ey * sr; this.py = y + ex * sr + ey * cr;
  };
  Rec.prototype.arc = function (x, y, r, a0, a1, ccw) {
    this.ellipse(x, y, r, r, 0, a0, a1, ccw); this.c[this.c.length - 1] = ['arc', x, y, r, a0, a1, !!ccw];
  };
  Rec.prototype.closePath = function () { this.c.push(['closePath']); };
  Rec.prototype.rect = function (x, y, w, h) { this.c.push(['rect', x, y, w, h]); this._p(x, y); this._p(x + w, y + h); };
  Rec.prototype.replay = function (t) { for (var i = 0; i < this.c.length; i++) { var q = this.c[i]; t[q[0]].apply(t, q.slice(1)); } };

  function circ(t, x, y, r) { t.moveTo(x + r, y); t.arc(x, y, r, 0, TAU); t.closePath(); }
  function ell(t, x, y, rx, ry, rot) { rot = rot || 0; t.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); t.ellipse(x, y, rx, ry, rot, 0, TAU); t.closePath(); }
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
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], ri = typeof r === 'number' ? r : (r ? r[i] : 0);
      var d0 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1, d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
      var k0 = Math.min(ri, d0 / 2) / d0, k2 = Math.min(ri, d2 / 2) / d2;
      var ax = p1[0] + (p0[0] - p1[0]) * k0, ay = p1[1] + (p0[1] - p1[1]) * k0, bx = p1[0] + (p2[0] - p1[0]) * k2, by = p1[1] + (p2[1] - p1[1]) * k2;
      if (i === 0) t.moveTo(ax, ay); else t.lineTo(ax, ay);
      t.quadraticCurveTo(p1[0], p1[1], bx, by);
    }
    t.closePath();
  }
  function poly(t, pts) { t.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) t.lineTo(pts[i][0], pts[i][1]); t.closePath(); }

  function hasP2D() { return typeof Path2D !== 'undefined'; }
  var pcache = {}, pN = 0, bcache = {};
  function P(key, build) {
    if (!hasP2D()) return build;
    var p = pcache[key];
    if (!p) { if (pN > 2500) { pcache = {}; pN = 0; } p = pcache[key] = new Path2D(); build(p); pN++; }
    return p;
  }
  function fillP(ctx, p, rule) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.fill(rule || 'nonzero'); } else ctx.fill(p, rule || 'nonzero'); }
  function strokeP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.stroke(); } else ctx.stroke(p); }
  function clipP(ctx, p) { if (typeof p === 'function') { ctx.beginPath(); p(ctx); ctx.clip(); } else ctx.clip(p); }
  function bbox(key, build) { var b = bcache[key]; if (!b) { var r = new Rec(); build(r); b = bcache[key] = { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }; } return b; }

  /** fill + optional outline */
  function part(ctx, key, build, fill, line, lw) {
    var p = P(key, build);
    if (fill) { ctx.fillStyle = fill; fillP(ctx, p); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw || LW; strokeP(ctx, p); }
    return p;
  }
  /** one-step cel shading: base, a shade crescent lower-right, a soft highlight upper-left, the outline */
  function cel(ctx, key, build, c, o) {
    o = o || {};
    var p = P(key, build), b = bbox(key, build), s = o.s != null ? o.s : Math.max(2.5, Math.min(7, Math.min(b.w, b.h) * 0.12));
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = o.shade || shadeOf(c); ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
    ctx.translate(-s, -s * 1.1); ctx.fillStyle = c.base; fillP(ctx, p); ctx.translate(s, s * 1.1);
    if (o.hl !== false) {
      var h = o.hl || [b.x + b.w * 0.3, b.y + b.h * 0.26, Math.max(2, b.w * 0.13), Math.max(1.5, b.h * 0.08), -0.6];
      ctx.fillStyle = o.hlc || rgba(mix(c.light, '#FFFFFF', 0.45), 0.9);
      ctx.beginPath(); ell(ctx, h[0], h[1], h[2], h[3], h[4] || 0); ctx.fill();
    }
    if (o.inner) o.inner(ctx);
    ctx.restore();
    if (o.line !== false) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = o.lw || LW; strokeP(ctx, p); }
    return p;
  }
  function stroke(ctx, build, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); build(ctx); ctx.stroke(); }
  function dot(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); circ(ctx, x, y, r); ctx.fill(); }
  function oval(ctx, x, y, rx, ry, rot, col) { ctx.fillStyle = col; ctx.beginPath(); ell(ctx, x, y, rx, ry, rot); ctx.fill(); }

  // ---------------------------------------------------------------- faces
  function eye(ctx, x, y, r, happy) {
    if (happy > 0.5) {   // ^ ^ happy closed eye
      ctx.strokeStyle = EYE; ctx.lineWidth = r * 0.75; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.35); ctx.quadraticCurveTo(x, y - r * 1.1, x + r, y + r * 0.35); ctx.stroke();
      return;
    }
    oval(ctx, x, y, r, r * 1.18, 0, EYE);
    dot(ctx, x - r * 0.32, y - r * 0.42, r * 0.42, '#FFFFFF');
    dot(ctx, x + r * 0.35, y + r * 0.4, r * 0.16, 'rgba(255,255,255,0.8)');
  }
  function cheeks(ctx, x1, x2, y, r) { oval(ctx, x1, y, r, r * 0.62, 0, rgba(CHEEK, 0.75)); oval(ctx, x2, y, r, r * 0.62, 0, rgba(CHEEK, 0.75)); }
  function smile(ctx, x, y, w, open, col) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (open > 0.3) {
      ctx.fillStyle = '#7A2E3A'; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + w * 1.6 * open, x + w, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#F28B9A'; ctx.beginPath(); ell(ctx, x, y + w * 0.75 * open, w * 0.45, w * 0.3 * open, 0); ctx.fill();
      ctx.strokeStyle = col || '#5A3A3A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + w * 1.6 * open, x + w, y); ctx.closePath(); ctx.stroke();
    } else {
      ctx.strokeStyle = col || '#5A3A3A'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + w * 0.9, x + w, y); ctx.stroke();
    }
  }
  function tileFace(ctx, x, y, s, line) {   // the cute face a shape / flower gets when it comes alive
    eye(ctx, x - s * 0.42, y - s * 0.12, s * 0.17, 1);
    eye(ctx, x + s * 0.42, y - s * 0.12, s * 0.17, 1);
    cheeks(ctx, x - s * 0.7, x + s * 0.7, y + s * 0.16, s * 0.16);
    smile(ctx, x, y + s * 0.16, s * 0.26, 0.9, line);
  }


  // ================================================================= OBJECTS (thing.color) — farm things
  function bez(p0, p1, p2, p3, s) { var u = 1 - s; return [u * u * u * p0[0] + 3 * u * u * s * p1[0] + 3 * u * s * s * p2[0] + s * s * s * p3[0], u * u * u * p0[1] + 3 * u * u * s * p1[1] + 3 * u * s * s * p2[1] + s * s * s * p3[1]]; }
  function bowB(x, y, r, rot) {
    return function (t) {
      var c = Math.cos(rot), s = Math.sin(rot);
      function R(px, py) { return [x + px * c - py * s, y + px * s + py * c]; }
      rpoly(t, [R(0, 0), R(-r, -r * 0.75), R(-r, r * 0.75)], 1.4);
      rpoly(t, [R(0, 0), R(r, -r * 0.75), R(r, r * 0.75)], 1.4);
    };
  }
  function rotAbout(ctx, x, y, a) { if (a) { ctx.translate(x, y); ctx.rotate(a); ctx.translate(-x, -y); } }
  /** a path target that rotates every point by a about (ox, oy) — for silhouettes of tilted things (Path2D has no transform) */
  function rotT(t, a, ox, oy) {
    var c = Math.cos(a), s = Math.sin(a);
    function X(x, y) { return ox + (x - ox) * c - (y - oy) * s; }
    function Y(x, y) { return oy + (x - ox) * s + (y - oy) * c; }
    return {
      moveTo: function (x, y) { t.moveTo(X(x, y), Y(x, y)); }, lineTo: function (x, y) { t.lineTo(X(x, y), Y(x, y)); },
      quadraticCurveTo: function (a1, b1, x, y) { t.quadraticCurveTo(X(a1, b1), Y(a1, b1), X(x, y), Y(x, y)); },
      bezierCurveTo: function (a1, b1, a2, b2, x, y) { t.bezierCurveTo(X(a1, b1), Y(a1, b1), X(a2, b2), Y(a2, b2), X(x, y), Y(x, y)); },
      arc: function (x, y, r, a0, a1, ccw) { t.arc(X(x, y), Y(x, y), r, a0 + a, a1 + a, ccw); },
      ellipse: function (x, y, rx, ry, rot, a0, a1, ccw) { t.ellipse(X(x, y), Y(x, y), rx, ry, rot + a, a0, a1, ccw); },
      closePath: function () { t.closePath(); }, rect: function (x, y, w, h) { poly(this, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); }
    };
  }
  function rotB(build, a, ox, oy) { return function (t) { build(rotT(t, a, ox || 0, oy || 0)); }; }
  function sil(b, w) { return { b: b, w: w }; }   // an open (stroked) silhouette part of width w

  // --- can: a watering can (round tub, an arched top handle, a long spout with a sprinkler rose)
  var canBody = function (t) { rrect(t, -46, -6, 62, 46, 18); };
  var canHandle = function (t) { t.moveTo(-44, 24); t.bezierCurveTo(-66, 0, -46, -42, -8, -4); };
  var canSpout = function (t) { t.moveTo(8, 30); t.lineTo(42, -24); };
  var CAN_A = Math.atan2(-54, 34);
  var canRose = rotB(function (t) { rpoly(t, [[38, -28.5], [54, -35], [54, -13], [38, -19.5]], [2, 4, 4, 2]); }, CAN_A, 42, -24);
  // --- boot: a rain boot (wellie) side view, toe to the right, a neutral sole and a pull-tab loop
  var bootBody = function (t) { rpoly(t, [[-30, -46], [12, -46], [12, 6], [34, 12], [46, 26], [46, 38], [-30, 38]], [5, 5, 12, 12, 9, 4, 4]); };
  var bootSole = function (t) { rrect(t, -33, 34, 83, 11, 5); };
  var bootTab = function (t) { t.moveTo(-28, -40); t.bezierCurveTo(-46, -42, -46, -20, -28, -22); };
  // --- barrow: a wheelbarrow, side view (the tub is the answer colour; wheel, frame and handles neutral)
  var barTub = function (t) { rpoly(t, [[-48, -28], [36, -28], [24, 10], [-32, 10]], [5, 5, 9, 9]); };
  var barWheel = function (t) { circ(t, 30, 22, 16); };
  var barFrame = function (t) { t.moveTo(30, 22); t.lineTo(-34, 9); t.lineTo(-58, 4); };
  var barLeg = function (t) { t.moveTo(-24, 10); t.lineTo(-30, 36); };
  // --- birdhouse: a little house with a round door, an overhanging wooden roof, a post stub
  var bhBody = function (t) { rpoly(t, [[-29, -14], [0, -38], [29, -14], [29, 38], [-29, 38]], [3, 3, 3, 6, 6]); };
  var bhRoof = function (t) { rpoly(t, [[-44, -6], [0, -52], [44, -6], [37, 1], [0, -38], [-37, 1]], [4, 5, 4, 3, 2, 3]); };
  var bhPost = function (t) { rrect(t, -8, 36, 16, 16, 3); };
  // --- kite (diamond + tail with two bows)
  var KITE = [[-6, -50], [28, -26], [2, 14], [-36, -18]], KC = [-3, -22];
  var kiteQuad = function (t) { rpoly(t, KITE, 4); };
  var kiteTail = function (t) { t.moveTo(2, 14); t.bezierCurveTo(16, 26, 18, 44, 44, 46); };
  var TAILP = [[2, 14], [16, 26], [18, 44], [44, 46]];
  var kiteBows = [0.42, 0.72].map(function (s, i) { var p = bez(TAILP[0], TAILP[1], TAILP[2], TAILP[3], s); return bowB(p[0], p[1], 6, 0.5 + i * 0.4); });

  function drops(ctx, x, y, a, tt, n) {   // little water drops falling from a point (alive watering can)
    for (var i = 0; i < n; i++) {
      var ph = (tt * 1.6 + i / n) % 1, dx = x + (i - (n - 1) / 2) * 5 + ph * 8, dy = y + ph * 34;
      ctx.fillStyle = 'rgba(150,200,235,' + (0.9 * a * (1 - ph)).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, dx, dy, 2.2, 3.2, 0); ctx.fill();
    }
  }
  // --- bucket: a milk pail (tapered tub, a rolled rim, a wire bail handle with two lugs, milk inside)
  var bucketBody = function (t) { rpoly(t, [[-35, -16], [35, -16], [26, 42], [-26, 42]], [4, 4, 9, 9]); };
  var bucketRim = function (t) { rrect(t, -40, -23, 80, 12, 6); };
  var bucketHandle = function (t) { t.moveTo(-37, -15); t.bezierCurveTo(-40, -66, 40, -66, 37, -15); };
  var bucketLugs = function (t) { circ(t, -37, -15, 5); circ(t, 37, -15, 5); };
  // --- churn: a farm milk churn (tall body with round shoulders = answer colour; neck, lid, knob and side handles neutral)
  var churnBody = function (t) { rpoly(t, [[-25, 50], [25, 50], [26, 0], [11, -24], [-11, -24], [-26, 0]], [6, 6, 10, 5, 5, 10]); };
  var churnFoot = function (t) { rrect(t, -28, 44, 56, 10, 4); };
  var churnNeck = function (t) { rrect(t, -11, -38, 22, 18, 3); };
  var churnLid = function (t) { rpoly(t, [[-14, -40], [14, -40], [19, -46], [-19, -46]], 3); };
  var churnKnob = function (t) { rrect(t, -6, -56, 12, 12, 5); };
  var churnHL = function (t) { t.moveTo(-24, -6); t.bezierCurveTo(-42, -10, -42, 14, -26, 12); };
  var churnHR = function (t) { t.moveTo(24, -6); t.bezierCurveTo(42, -10, 42, 14, 26, 12); };
  // --- lantern: a farm storm lantern (top cap, side tubes and base = answer colour, a cream glass globe, a wire bail)
  var lanHandle = function (t) { t.moveTo(-21, -30); t.bezierCurveTo(-25, -68, 25, -68, 21, -30); };
  var lanKnob = function (t) { circ(t, 0, -44, 6); };
  var lanCap = function (t) { rpoly(t, [[-13, -43], [13, -43], [28, -26], [-28, -26]], [4, 4, 5, 5]); };
  var lanGlass = function (t) { ell(t, 0, 3, 22, 27, 0); };
  var lanBase = function (t) { rpoly(t, [[-30, 24], [30, 24], [34, 44], [-34, 44]], [6, 6, 6, 6]); };
  var lanTubeL = function (t) { rrect(t, -36, -30, 8, 62, 4); }, lanTubeR = function (t) { rrect(t, 28, -30, 8, 62, 4); };
  var OBJ_NEW = {
    bucket: { sil: [sil(bucketHandle, 5), bucketLugs, bucketBody, bucketRim], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, slosh = al * Math.sin(tt * 5) * 2.5;
      ctx.lineCap = 'round';
      stroke(ctx, bucketHandle, N.metal.dark, 5); stroke(ctx, bucketHandle, N.metal.base, 2.2);
      cel(ctx, 'bk.body', bucketBody, c, { s: 6, hl: [-22, 6, 4, 13, 0.12], inner: function (x) {
        x.fillStyle = rgba(c.dark, 0.32); x.fillRect(-40, 2, 80, 4); x.fillRect(-40, 28, 80, 4);
        x.fillStyle = rgba(c.light, 0.7); x.fillRect(-40, 6, 80, 2); x.fillRect(-40, 32, 80, 2);
      } });
      cel(ctx, 'bk.rim', bucketRim, C3(mix(c.base, c.light, 0.25), c.dark, c.light), { s: 3, hl: [-24, -19, 11, 1.8, 0] });
      // the milk inside (seen over the rim)
      ctx.fillStyle = rgba(c.dark, 0.55); ctx.beginPath(); ell(ctx, 0, -20, 33, 4.6, 0); ctx.fill();
      ctx.fillStyle = '#FFFDF6'; ctx.beginPath(); ell(ctx, 0, -19.4 + slosh * 0.15, 30, 3.4, slosh * 0.02); ctx.fill();
      cel(ctx, 'bk.lugs', bucketLugs, N.metal, { s: 1.2, hl: false });
      if (al > 0.3) tileFace(ctx, 0, 14, 15 * Math.min(1, al * 1.6), lineOf(c));
      if (al > 0.05) {   // a little milk splash hops out
        var ph = (tt * 1.3) % 1, k = Math.sin(ph * Math.PI) * al;
        [-1, 1].forEach(function (sg) { dot(ctx, sg * (10 + ph * 14), -22 - Math.sin(ph * Math.PI) * 14, 2.6 * k + 0.2, rgba('#FFFDF6', 0.95 * k)); });
      }
    } },
    churn: { sil: [sil(churnHL, 6), sil(churnHR, 6), churnBody, churnFoot, churnNeck, churnLid, churnKnob], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.lineCap = 'round';
      [churnHL, churnHR].forEach(function (b) { stroke(ctx, b, N.metal.dark, 6); stroke(ctx, b, N.metal.base, 2.6); });
      cel(ctx, 'ch.body', churnBody, c, { s: 6, hl: [-15, 14, 3.6, 16, 0.06], inner: function (x) {
        x.fillStyle = rgba(c.dark, 0.32); x.fillRect(-32, 2, 64, 4); x.fillRect(-32, 30, 64, 4);
        x.fillStyle = rgba(c.light, 0.7); x.fillRect(-32, 6, 64, 2); x.fillRect(-32, 34, 64, 2);
      } });
      cel(ctx, 'ch.foot', churnFoot, N.grey, { s: 2, hl: false });
      cel(ctx, 'ch.neck', churnNeck, N.grey, { s: 2.5, hl: [-7, -29, 2, 4, 0] });
      cel(ctx, 'ch.lid', churnLid, N.cream, { s: 2.5, hl: [-10, -39, 7, 1.5, 0] });
      cel(ctx, 'ch.knob', churnKnob, N.cream, { s: 1.5, hl: false });
      if (al > 0.3) tileFace(ctx, 0, 18, 14 * Math.min(1, al * 1.6), lineOf(c));
      if (al > 0.05) {   // a tiny milk splash hops out of the lid
        var ph = (tt * 1.4) % 1, k = Math.sin(ph * Math.PI) * al;
        [-1, 1].forEach(function (sg) { dot(ctx, sg * (8 + ph * 12), -46 - Math.sin(ph * Math.PI) * 12, 2.6 * k + 0.2, rgba('#FFFDF6', 0.95 * k)); });
        dot(ctx, 0, -56 - Math.sin(ph * Math.PI) * 8, 2 * k + 0.2, rgba('#FFFDF6', 0.95 * k));
      }
    } },
    lantern: { sil: [sil(lanHandle, 4.6), lanKnob, lanCap, lanTubeL, lanTubeR, lanGlass, lanBase], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, fl = 1 + al * (0.12 * Math.sin(tt * 13) + 0.08 * Math.sin(tt * 7.3));
      ctx.lineCap = 'round';
      stroke(ctx, lanHandle, N.metal.dark, 4.6); stroke(ctx, lanHandle, N.metal.base, 2);
      cel(ctx, 'ln.tl', lanTubeL, c, { s: 2, hl: false }); cel(ctx, 'ln.tr', lanTubeR, c, { s: 2, hl: false });
      // the glass globe with a warm flame
      cel(ctx, 'ln.glass', lanGlass, C3('#FBF4E2', '#B8A27E', '#FFFFFF'), { s: 3, hl: false, line: '#B8A27E', inner: function (x) {
        var gr = x.createRadialGradient(0, 8, 2, 0, 6, 26); gr.addColorStop(0, rgba('#FFE7A6', 0.55 + 0.4 * al)); gr.addColorStop(1, 'rgba(255,240,200,0)');
        x.fillStyle = gr; x.fillRect(-24, -26, 48, 58);
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); ell(x, -11, -8, 3.4, 10, 0.15); x.fill();
      } });
      ctx.save(); ctx.translate(0, 14); ctx.scale(1 / fl * 0.98 + 0.02, fl);
      ctx.fillStyle = '#F6C766'; ctx.beginPath(); ctx.moveTo(0, -15); ctx.bezierCurveTo(7, -6, 7, 3, 0, 4); ctx.bezierCurveTo(-7, 3, -7, -6, 0, -15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF4CF'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.bezierCurveTo(3.5, -3, 3.5, 2, 0, 2.5); ctx.bezierCurveTo(-3.5, 2, -3.5, -3, 0, -8); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = N.wood.dark; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, 24); ctx.stroke();   // wick holder
      // the guard wires over the glass
      ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.6; ctx.beginPath();
      ctx.moveTo(-12, -22); ctx.quadraticCurveTo(-20, 3, -12, 27); ctx.moveTo(12, -22); ctx.quadraticCurveTo(20, 3, 12, 27); ctx.stroke();
      ctx.beginPath(); ell(ctx, 0, 3, 21, 3.2, 0); ctx.stroke();
      cel(ctx, 'ln.cap', lanCap, c, { s: 3, hl: [-12, -33, 7, 2, -0.2] });
      cel(ctx, 'ln.knob', lanKnob, c, { s: 1.5, hl: false });
      cel(ctx, 'ln.base', lanBase, c, { s: 4, hl: [-18, 30, 9, 2, 0], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.7); x.fillRect(-36, 24, 72, 3);
        x.fillStyle = rgba(c.dark, 0.35); x.fillRect(-36, 34, 72, 2.4);
      } });
      dot(ctx, 22, 34, 3, N.brass.base); ctx.strokeStyle = N.brass.dark; ctx.lineWidth = 1.2; ctx.beginPath(); circ(ctx, 22, 34, 3); ctx.stroke();   // the wick knob
      if (al > 0.3) tileFace(ctx, 0, 36, 10 * Math.min(1, al * 1.6), lineOf(c));
    } }
  };
  var OBJ = {
    can: { sil: [sil(canHandle, 8), sil(canSpout, 10), canRose, canBody], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, tip = al * (0.12 + Math.sin(tt * 2.6) * 0.06);
      ctx.save(); rotAbout(ctx, -10, 40, tip);
      ctx.lineCap = 'round';
      stroke(ctx, canHandle, lineOf(c), 8); stroke(ctx, canHandle, c.base, 8 - LW);
      stroke(ctx, canHandle, rgba(mix(c.light, '#FFFFFF', 0.3), 0.8), 1.6);
      stroke(ctx, canSpout, lineOf(c), 10); stroke(ctx, canSpout, shadeOf(c), 10 - LW);
      stroke(ctx, function (t) { t.moveTo(9, 27); t.lineTo(40, -23); }, c.base, 2.4);
      cel(ctx, 'can.rose', canRose, N.metal, { s: 1.5, hl: false, inner: function (x) {
        x.save(); x.translate(42, -24); x.rotate(CAN_A); x.translate(9, 0);
        for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j += 2) dot(x, 3 + j * 1.5, i * 5.5 + j * 1.2, 1.1, N.metal.dark);
        x.restore();
      } });
      cel(ctx, 'can.body', canBody, c, { s: 6, hl: [-32, 6, 4.5, 10, 0.1], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.75); x.fillRect(-48, 16, 66, 6);
        x.fillStyle = rgba(c.dark, 0.5); x.beginPath(); ell(x, -18, -6, 16, 4.5, 0); x.fill();
      } });
      ctx.strokeStyle = rgba(lineOf(c), 0.9); ctx.lineWidth = 2; ctx.beginPath(); ell(ctx, -18, -6, 16, 4.5, 0); ctx.stroke();
      if (al > 0.3) tileFace(ctx, -16, 24, 14 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
      if (al > 0.05) drops(ctx, 54, -26, al, tt, 3);
    } },
    boot: { sil: [sil(bootTab, 5), bootBody, bootSole], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, hop = al * Math.max(0, Math.sin(tt * 6)) * 5;
      ctx.save(); ctx.translate(0, -hop); rotAbout(ctx, 6, 40, al * Math.sin(tt * 6) * 0.05);
      ctx.lineCap = 'round';
      stroke(ctx, bootTab, N.wood.dark, 5); stroke(ctx, bootTab, N.wood.base, 2);
      cel(ctx, 'boot.body', bootBody, c, { s: 6, hl: [-18, -20, 4, 16, 0], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.85); x.fillRect(-32, -48, 46, 9);
        x.strokeStyle = rgba(lineOf(c), 0.7); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-32, -39); x.lineTo(14, -39); x.stroke();
        x.fillStyle = rgba('#FFFFFF', 0.55); x.beginPath(); ell(x, 26, 20, 7, 3, 0.4); x.fill();
      } });
      cel(ctx, 'boot.sole', bootSole, N.tyre, { s: 2, hl: false, inner: function (x) {
        x.strokeStyle = rgba(N.tyre.light, 0.8); x.lineWidth = 1.4; x.beginPath();
        for (var i = -26; i < 46; i += 9) { x.moveTo(i, 40); x.lineTo(i + 4, 44); } x.stroke();
      } });
      if (al > 0.3) tileFace(ctx, -9, 2, 14 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
    } },
    barrow: { sil: [sil(barFrame, 6), sil(barLeg, 6), barWheel, barTub], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, spin = al * tt * 5;
      ctx.lineCap = 'round';
      stroke(ctx, barFrame, N.wood.dark, 6); stroke(ctx, barFrame, N.wood.base, 2.6);
      stroke(ctx, barLeg, N.wood.dark, 6); stroke(ctx, barLeg, N.wood.base, 2.6);
      part(ctx, 'bar.grip', function (t) { rrect(t, -64, 0, 13, 8, 4); }, N.tyre.base, N.tyre.dark, 1.6);
      cel(ctx, 'bar.wheel', barWheel, N.tyre, { s: 2.5, hl: false, inner: function (x) {
        dot(x, 30, 22, 8.5, N.cream.base);
        x.strokeStyle = N.cream.dark; x.lineWidth = 1.6; x.beginPath(); circ(x, 30, 22, 8.5); x.stroke();
        x.strokeStyle = N.cream.dark; x.lineWidth = 1.8; x.beginPath();
        for (var i = 0; i < 4; i++) { var a = spin + i * Math.PI / 4; x.moveTo(30 - Math.cos(a) * 7.5, 22 - Math.sin(a) * 7.5); x.lineTo(30 + Math.cos(a) * 7.5, 22 + Math.sin(a) * 7.5); } x.stroke();
        dot(x, 30, 22, 2.6, N.metal.dark);
      } });
      cel(ctx, 'bar.tub', barTub, c, { s: 6, hl: [-30, -18, 11, 3, -0.05], inner: function (x) {
        x.fillStyle = rgba(c.light, 0.8); x.fillRect(-52, -30, 92, 6);
        x.strokeStyle = rgba(lineOf(c), 0.75); x.lineWidth = 1.6; x.beginPath(); x.moveTo(-52, -24); x.lineTo(40, -24); x.stroke();
      } });
      if (al > 0.3) tileFace(ctx, -6, -8, 15 * Math.min(1, al * 1.6), lineOf(c));
    } },
    birdhouse: { sil: [bhPost, bhBody, bhRoof], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      cel(ctx, 'bh.post', bhPost, N.wood, { s: 2, hl: false });
      ctx.save(); rotAbout(ctx, 0, 38, al * Math.sin(tt * 3) * 0.05);
      cel(ctx, 'bh.body', bhBody, c, { s: 6, hl: [-18, 0, 3.5, 12, 0], inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.28); x.lineWidth = 1.5; x.beginPath();
        for (var i = -15; i < 30; i += 14) { x.moveTo(i, -30); x.lineTo(i, 40); } x.stroke();
      } });
      // the round door: a dark hole with a lit lower rim, and a little perch
      dot(ctx, 0, 4, 10.5, '#4A3A40'); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.2; ctx.beginPath(); circ(ctx, 0, 4, 10.5); ctx.stroke();
      ctx.strokeStyle = rgba('#FFFFFF', 0.35); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 4, 8, 0.3, Math.PI - 0.3); ctx.stroke();
      if (al > 0.3) { eye(ctx, -3.6, 3, 2.4, 0); eye(ctx, 3.6, 3, 2.4, 0); }
      ctx.lineCap = 'round'; stroke(ctx, function (t) { t.moveTo(0, 20); t.lineTo(0, 27); }, N.wood.dark, 5.4); dot(ctx, 0, 27, 3.4, N.wood.base);
      ctx.strokeStyle = N.wood.dark; ctx.lineWidth = 1.4; ctx.beginPath(); circ(ctx, 0, 27, 3.4); ctx.stroke();
      cel(ctx, 'bh.roof', bhRoof, N.woodL, { s: 2.5, hl: false, inner: function (x) {
        x.strokeStyle = rgba(N.woodL.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-36, -8); x.lineTo(0, -46); x.lineTo(36, -8); x.stroke();
      } });
      ctx.restore();
    } },
    kite: { sil: [kiteQuad, sil(kiteTail, 2.6)].concat(kiteBows), draw: function (ctx, c, o) {
      var sw = (o.alive || 0) * Math.sin((o.t || 0) * 6) * 6;
      ctx.lineCap = 'round';
      stroke(ctx, function (t) { t.moveTo(2, 14); t.bezierCurveTo(16 + sw, 26, 18 - sw, 44, 44, 46); }, N.string, 2.6);
      cel(ctx, 'kite.q', kiteQuad, c, { s: 4, hl: false, inner: function (x) {
        x.fillStyle = c.light;
        x.beginPath(); x.moveTo(KITE[0][0], KITE[0][1]); x.lineTo(KITE[1][0], KITE[1][1]); x.lineTo(KC[0], KC[1]); x.closePath(); x.fill();
        x.beginPath(); x.moveTo(KITE[2][0], KITE[2][1]); x.lineTo(KITE[3][0], KITE[3][1]); x.lineTo(KC[0], KC[1]); x.closePath(); x.fill();
        x.strokeStyle = N.wood.dark; x.lineWidth = 2.2;
        x.beginPath(); x.moveTo(KITE[0][0], KITE[0][1]); x.lineTo(KITE[2][0], KITE[2][1]); x.moveTo(KITE[1][0], KITE[1][1]); x.lineTo(KITE[3][0], KITE[3][1]); x.stroke();
        x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); ell(x, -18, -26, 4, 7, 0.9); x.fill();
      } });
      kiteBows.forEach(function (b, i) { part(ctx, 'kite.bow' + i, b, N.cream.base, N.cream.dark, 2); });
      if (o.alive > 0.3) tileFace(ctx, -4, -20, 13 * Math.min(1, o.alive * 1.6), lineOf(c));
    } }
  };
  Object.keys(OBJ_NEW).forEach(function (k) { OBJ[k] = OBJ_NEW[k]; });

  // ================================================================= SHAPES (tiles)
  function starPts(R, r, n) { var p = []; for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; p.push([Math.cos(a) * q, Math.sin(a) * q + 2]); } return p; }
  var SHAPE_B = {
    circle: function (t) { circ(t, 0, 0, 48); },
    square: function (t) { rrect(t, -46, -46, 92, 92, 15); },
    triangle: function (t) { rpoly(t, [[0, -44], [50, 40], [-50, 40]], 11); },
    star: function (t) { rpoly(t, starPts(51, 24, 5), 4.5); },
    heart: function (t) {
      t.moveTo(0, 44); t.bezierCurveTo(-28, 24, -50, 6, -50, -16); t.bezierCurveTo(-50, -36, -36, -46, -24, -46);
      t.bezierCurveTo(-12, -46, -3, -38, 0, -28); t.bezierCurveTo(3, -38, 12, -46, 24, -46);
      t.bezierCurveTo(36, -46, 50, -36, 50, -16); t.bezierCurveTo(50, 6, 28, 24, 0, 44); t.closePath();
    },
    rect: function (t) { rrect(t, -50, -33, 100, 66, 13); },
    diamond: function (t) { rpoly(t, [[0, -50], [38, 0], [0, 50], [-38, 0]], 8); },
    oval: function (t) { ell(t, 0, 0, 37, 50, 0); }
  };
  var SHAPE_FACE = { circle: 0, square: 0, triangle: 14, star: 4, heart: -6, rect: 0, diamond: 0, oval: 0 };
  function drawShapeTile(ctx, shape, c, o) {
    var b = SHAPE_B[shape] || SHAPE_B.circle, k = 'sh.' + (SHAPE_B[shape] ? shape : 'circle');
    part(ctx, k, b, mix(c.base, c.dark, 0.5), lineOf(c), LW);      // the bevel side
    ctx.save(); ctx.translate(-1.3, -2); ctx.scale(0.86, 0.86);
    cel(ctx, k, b, c, { s: 4, line: false, hl: false });
    ctx.strokeStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.9); ctx.lineWidth = 2.4;
    ctx.save(); clipP(ctx, P(k, b)); ctx.translate(2.4, 2.8); strokeP(ctx, P(k, b)); ctx.restore();
    ctx.restore();
    var bb = bbox(k, b);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ell(ctx, bb.x + bb.w * 0.3, bb.y + bb.h * 0.27 + (shape === 'triangle' ? 18 : shape === 'star' ? 14 : 0), Math.max(3, bb.w * 0.07), Math.max(2, bb.h * 0.04), -0.7); ctx.fill();
    if (o.alive > 0.3) tileFace(ctx, 0, SHAPE_FACE[shape] || 0, 22 * Math.min(1, o.alive * 1.6), lineOf(c));
  }

  // ================================================================= EGGS: n separate hen eggs (counting, ages ≤ 4)
  // One egg = a warm cream hen egg standing up (narrower top, rounder bottom), 32 × 42 design units, slightly tilted. Layouts:
  // 1 · 2 side by side · 3 a triangle (1 on top, 2 below) · 4 = 2 + 2 · 5 = 2 · 1 · 2. Counting order: top row L→R, then down.
  // The eggs sit on ONE cream tag (the same card for every n, sized for the 5-egg layout, a string hole at the top, a few
  // straws), so a 1-egg piece is a full-size piece; the card's shadow shows the n eggs as light egg marks. Egg boxes (outline
  // included) are ≥ 6 px apart at size 112, so the marks are n separate eggs.
  var EGG = { y: '#F6E7CC', d: '#D9BF97', l: '#FFF9EE', o: '#A98A62' };
  var EGGC = C3(EGG.y, EGG.d, EGG.l);
  var ERX = 16, ERY = 21;
  function eggShape(t) {   // local: centre (0, 0), upright, widest a little below the middle
    t.moveTo(0, -ERY);
    t.bezierCurveTo(ERX * 0.62, -ERY, ERX, -ERY * 0.34, ERX, ERY * 0.18);
    t.bezierCurveTo(ERX, ERY * 0.74, ERX * 0.56, ERY, 0, ERY);
    t.bezierCurveTo(-ERX * 0.56, ERY, -ERX, ERY * 0.74, -ERX, ERY * 0.18);
    t.bezierCurveTo(-ERX, -ERY * 0.34, -ERX * 0.62, -ERY, 0, -ERY);
    t.closePath();
  }
  // [x, y, rot] per egg, design units
  var EGG_L = {
    1: [[0, -4, -0.1]],
    2: [[-30, -4, -0.12], [30, -4, 0.1]],
    3: [[0, -34, 0.04], [-32, 26, -0.12], [32, 26, 0.12]],
    4: [[-30, -32, -0.08], [30, -32, 0.08], [-30, 24, -0.08], [30, 24, 0.08]],
    5: [[-47, -40, -0.08], [47, -40, 0.08], [0, -4, 0], [-47, 32, -0.08], [47, 32, 0.08]]
  };
  var eggCache = {};
  // QA (hay): the eggs sit in the TOP 75 % of a taller tag; the bottom quarter (straw nest) may hide in the wagon's hay tufts
  var BCX0 = -70, BCY0 = -70, BCW = 140, BCH = 171;
  var eggCard = function (t) { rrect(t, BCX0, BCY0, BCW, BCH, 18); };
  function eggDef(n) {
    n = Math.max(1, Math.min(5, Math.round(num(n, 1))));
    if (eggCache[n]) return eggCache[n];
    var L = EGG_L[n], pts = [], parts = [], boxes = [];
    L.forEach(function (q) {
      var rb = function (t) {
        var c = Math.cos(q[2]), s = Math.sin(q[2]);
        function X(x, y) { return q[0] + x * c - y * s; }
        function Y(x, y) { return q[1] + x * s + y * c; }
        eggShape({ moveTo: function (x, y) { t.moveTo(X(x, y), Y(x, y)); }, lineTo: function (x, y) { t.lineTo(X(x, y), Y(x, y)); },
          quadraticCurveTo: function (a, b2, x, y) { t.quadraticCurveTo(X(a, b2), Y(a, b2), X(x, y), Y(x, y)); },
          bezierCurveTo: function (a, b2, c2, d, x, y) { t.bezierCurveTo(X(a, b2), Y(a, b2), X(c2, d), Y(c2, d), X(x, y), Y(x, y)); },
          closePath: function () { t.closePath(); } });
      };
      var r = new Rec(); rb(r);
      pts.push([q[0], q[1], q[2]]); parts.push(rb);
      boxes.push({ x0: r.x0 - LW / 2, y0: r.y0 - LW / 2, x1: r.x1 + LW / 2, y1: r.y1 + LW / 2 });
    });
    var marks = function (t) { parts.forEach(function (rb) { rb(t); }); };
    return (eggCache[n] = { n: n, pts: pts, parts: parts, boxes: boxes, sil: [eggCard], marks: marks });
  }
  function drawEgg(ctx, key, part, q, o, i, lit) {
    var al = o.alive || 0, tt = o.t || 0;
    if (lit) {   // counted: a white sticker-like ring around this egg
      ctx.save(); ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(214,150,20,0.9)'; ctx.lineWidth = 17; strokeP(ctx, P(key, part));
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 12; strokeP(ctx, P(key, part));
      ctx.restore();
    }
    // a soft contact shadow on the card, then the egg
    ctx.fillStyle = 'rgba(150,120,80,0.18)'; ctx.beginPath(); ell(ctx, q[0] + 3, q[1] + ERY - 1, ERX * 0.9, 4, 0); ctx.fill();
    cel(ctx, key, part, EGGC, { s: 4.5, hl: false, line: EGG.o, inner: function (x) {
      x.save(); x.translate(q[0], q[1]); x.rotate(q[2]);
      x.fillStyle = rgba('#FFFFFF', 0.85); x.beginPath(); ell(x, -6, -9, 3.6, 6.4, 0.35); x.fill();
      dot(x, -2.5, -15, 1.5, 'rgba(255,255,255,0.8)');
      x.fillStyle = rgba(EGG.o, 0.28); [[7, -4, 1.1], [3, 9, 0.9], [-7, 6, 1], [9, 8, 0.8], [-2, -1, 0.7]].forEach(function (s) { x.beginPath(); circ(x, s[0], s[1], s[2]); x.fill(); });
      x.restore();
    } });
    if (al > 0.05) {   // a glint that runs from egg to egg
      var ph = (tt * 1.2 - i * 0.22) % 1; if (ph < 0) ph += 1;
      if (ph < 0.35) {
        var k = Math.sin(ph / 0.35 * Math.PI) * al;
        ctx.fillStyle = rgba('#FFFFFF', 0.95 * k); ctx.beginPath(); starPath(ctx, q[0] + 7, q[1] - 12, 8 * k + 0.5, 2.4 * k + 0.2); ctx.fill();
      }
    }
  }
  function drawEggCard(ctx) {
    var T = { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' };
    cel(ctx, 'bcard', eggCard, T, { s: 3.5, hl: [BCX0 + 16, BCY0 + 9, 8, 2.4, -0.2] });
    ctx.strokeStyle = rgba('#D9C3A0', 0.9); ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
    ctx.beginPath(); rrect(ctx, BCX0 + 4, BCY0 + 4, BCW - 8, BCH - 8, 14); ctx.stroke(); ctx.setLineDash([]);
    // a few loose golden straws (the nest) along the bottom of the tag
    ctx.strokeStyle = 'rgba(214,180,100,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
    [[-52, 90, -30, 84], [-36, 92, -12, 88], [-6, 91, 18, 86], [14, 93, 40, 89], [34, 90, 56, 85], [-58, 80, -44, 78], [44, 80, 60, 77], [-40, 74, -18, 72], [10, 75, 32, 72]].forEach(function (s) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); });
    ctx.stroke();
    // the string hole with a little reinforcing ring
    dot(ctx, 0, BCY0 + 8, 5.2, '#F1E2C6'); ctx.strokeStyle = '#B89B72'; ctx.lineWidth = 1.3; ctx.beginPath(); circ(ctx, 0, BCY0 + 8, 5.2); ctx.stroke();
    dot(ctx, 0, BCY0 + 8, 2.6, '#8C7458');
  }
  function drawEggs(ctx, n, o) {
    var d = eggDef(n), cnt = o.count == null ? -1 : o.count, al = o.alive || 0, tt = o.t || 0;
    drawEggCard(ctx);
    d.pts.forEach(function (q, i) {
      var hop = al * Math.max(0, Math.sin(tt * 6 - i * 0.7)) * 3, wob = al * Math.sin(tt * 9 - i) * 0.08;
      ctx.save(); ctx.translate(0, -hop); rotAbout(ctx, q[0], q[1] + ERY, wob);
      drawEgg(ctx, 'egg' + d.n + '.' + i, d.parts[i], q, o, i, cnt > i);
      ctx.restore();
    });
  }
  /** egg centres in px relative to the piece centre for an eggs piece of `size` (counting order) */
  function eggSpots(n, size) {
    var t = { kind: 'eggs', n: n }, d = eggDef(n), g = geom(t), k = num(size, 112) / 100 * g.k;
    return d.pts.map(function (p, i) {
      var b = d.boxes[i];
      return { x: (p[0] - g.cx) * k, y: (p[1] - g.cy) * k, r: ERY * k, rot: p[2],
        w: (b.x1 - b.x0) * k, h: (b.y1 - b.y0) * k, x0: (b.x0 - g.cx) * k, y0: (b.y0 - g.cy) * k };
    });
  }

  // ================================================================= DOTS tile (1..12)
  // One fixed card for every n (a ten-frame-like 4 × 3 grid sized for 12): dots fill row by row, L→R; empty wells show the
  // free places. Dot radius DR = 9 design units ≈ 9.7 px at 112. The shadow shows the dots as light discs (spec.marks).
  var DCOLS = 4, DROWS = 3, DR = 9, DS = 22, DM = 9;
  var DW = (DCOLS - 1) * DS + 2 * DR + 2 * DM, DH = (DROWS - 1) * DS + 2 * DR + 2 * DM;
  var dotsCache = {};
  // QA (hay): the grid sits in the TOP 75 % of the card (DTH = DH / 0.75); the bottom strip may hide in the hay tufts
  var DTH = Math.ceil(DH / 0.75);
  var dotTile = function (t) { rrect(t, -DW / 2, -DH / 2, DW, DTH, 12); };
  function dotGrid(i) { return [(i % DCOLS - (DCOLS - 1) / 2) * DS, (Math.floor(i / DCOLS) - (DROWS - 1) / 2) * DS]; }
  function dotsDef(n) {
    n = Math.max(0, Math.min(12, Math.round(num(n, 1))));
    if (dotsCache[n]) return dotsCache[n];
    var pts = [], wells = [];
    for (var i = 0; i < DCOLS * DROWS; i++) (i < n ? pts : wells).push(dotGrid(i));
    var marks = function (t) { pts.forEach(function (p) { circ(t, p[0], p[1], DR); }); };
    return (dotsCache[n] = { n: n, W: DW, H: DH, pts: pts, wells: wells, r: DR, tile: dotTile, sil: [dotTile], marks: marks });
  }
  function drawDots(ctx, n, o) {
    var d = dotsDef(n), T = { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' }, red = pal('red'), cnt = o.count == null ? -1 : o.count;
    cel(ctx, 'dt', d.tile, T, { s: 3.5, hl: [-d.W / 2 + 12, -d.H / 2 + 7, 7, 2.4, -0.2] });
    ctx.strokeStyle = rgba('#D9C3A0', 0.9); ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
    ctx.beginPath(); rrect(ctx, -d.W / 2 + 4, -d.H / 2 + 4, d.W - 8, DTH - 8, 9); ctx.stroke(); ctx.setLineDash([]);
    d.wells.forEach(function (p) {   // the empty places: soft pressed rings, so the card is a ten-frame-like grid
      dot(ctx, p[0], p[1], d.r * 0.62, 'rgba(184,155,114,0.16)');
      ctx.strokeStyle = 'rgba(184,155,114,0.38)'; ctx.lineWidth = 1.3; ctx.beginPath(); circ(ctx, p[0], p[1], d.r * 0.62); ctx.stroke();
    });
    var bounce = (o.alive || 0);
    d.pts.forEach(function (p, i) {
      var y = p[1] - bounce * Math.max(0, Math.sin((o.t || 0) * 7 - i * 0.6)) * 3;
      if (cnt > i) { dot(ctx, p[0], y, d.r + 2.6, '#FFFFFF'); ctx.strokeStyle = '#FFC93C'; ctx.lineWidth = 2; ctx.beginPath(); circ(ctx, p[0], y, d.r + 2.6); ctx.stroke(); }
      dot(ctx, p[0] + 0.8, y + 1.2, d.r, red.dark);
      dot(ctx, p[0], y, d.r, red.base);
      ctx.strokeStyle = red.dark; ctx.lineWidth = 1.6; ctx.beginPath(); circ(ctx, p[0], y, d.r); ctx.stroke();
      dot(ctx, p[0] - d.r * 0.35, y - d.r * 0.38, d.r * 0.3, 'rgba(255,255,255,0.8)');
    });
  }


  // ================================================================= ANIMAL stickers (farm friends)
  var STK = 5.4;                      // sticker border (each side) in design units ≈ 6 px at 112
  var A = {};
  function C3(b, d, l) { return { base: b, dark: d, light: l }; }
  var AC = {
    dark: C3('#4A4250', '#29232E', '#7A7284'),
    cow: C3('#FBF8F4', '#9A93A0', '#FFFFFF'), cowPatch: '#5A5060', cowNose: C3('#F6C6C0', '#C98C86', '#FFE4E0'), horn: C3('#F3E3BF', '#B49E70', '#FFFFFF'),
    hoof: C3('#6E6476', '#3E3646', '#9A90A2'),
    pig: C3('#F6BEC2', '#C98088', '#FFE0E2'), snout: C3('#F09AA8', '#BF6478', '#FFC6D2'),
    wool: C3('#FAF5EA', '#B4A68E', '#FFFFFF'), sheepFace: C3('#6A5C58', '#3E3332', '#988884'),
    hen: C3('#CC8A5C', '#8A5232', '#EBB892'), henTail: C3('#A86A42', '#6A3E24', '#D09C74'), comb: C3('#E4695C', '#A83C34', '#F49C92'),
    beak: C3('#F2B85A', '#B27A1C', '#FFDDA0'),
    horse: C3('#BC7F52', '#7A4A2A', '#DDAA82'), mane: C3('#62463A', '#3A281E', '#8E6E5C'), muzzle: '#EBCFB6',
    goat: C3('#F1ECE2', '#A69C8A', '#FFFFFF'), goatHorn: C3('#D4C2A4', '#8A7556', '#EEE2CC'), goatPatch: '#D8B894', goatNose: '#E8C2B8',
    rabbit: C3('#D6C6B4', '#8F7B67', '#F0E6DA'), pinkIn: '#F2C4C0', nose: '#E59A9C', cream: '#F8F0E3',
    duck: C3('#FCF9F1', '#A39883', '#FFFFFF'), duckWing: C3('#E4E0D6', '#A39883', '#FFFFFF'), bill: C3('#F9A94A', '#BC6C1C', '#FFD6A2')
  };
  function feetStroke(ctx, b, col, w) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; stroke(ctx, b, col, w); }
  /** a closed scalloped "cloud" outline round an ellipse (wool, hay): n bumps bulging out by `bump` */
  function scallop(t, cx, cy, rx, ry, n, bump, a0) {
    a0 = a0 || 0;
    var P0 = function (i) { var a = a0 + i * TAU / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; };
    var s = P0(0); t.moveTo(s[0], s[1]);
    for (var i = 0; i < n; i++) {
      var am = a0 + (i + 0.5) * TAU / n, e = P0(i + 1);
      t.quadraticCurveTo(cx + Math.cos(am) * (rx + bump * 2), cy + Math.sin(am) * (ry + bump * 2), e[0], e[1]);
    }
    t.closePath();
  }

  // --- cow (front view: a round white head with dark patches, short horns, ears out sideways, a pink nose, hooves below)
  A.cow = (function () {
    var body = function (t) { ell(t, 0, 29, 27, 19, 0); };
    var head = function (t) { ell(t, 0, -10, 26, 25, 0); };
    var earL = function (t) { ell(t, -31, -18, 12, 6, 0.35); }, earR = function (t) { ell(t, 31, -18, 12, 6, -0.35); };
    var hornL = function (t) { rpoly(t, [[-18, -28], [-22, -44], [-9, -33]], [2, 3.5, 2]); };
    var hornR = function (t) { rpoly(t, [[18, -28], [22, -44], [9, -33]], [2, 3.5, 2]); };
    var nose = function (t) { ell(t, 0, 5, 21, 13, 0); };
    var hoofL = function (t) { ell(t, -11, 46, 8, 4.5, 0); }, hoofR = function (t) { ell(t, 11, 46, 8, 4.5, 0); };
    var bell = function (t) { rpoly(t, [[-5, 18], [5, 18], [7, 27], [-7, 27]], 2.5); };
    return { sil: [body, hoofL, hoofR, hornL, hornR, earL, earR, head, nose], draw: function (ctx, o) {
      var c = AC.cow, al = o.alive || 0, tt = o.t || 0, flick = al * Math.sin(tt * 8) * 0.25;
      cel(ctx, 'co.hl', hoofL, AC.hoof, { s: 1.5, hl: false }); cel(ctx, 'co.hr', hoofR, AC.hoof, { s: 1.5, hl: false });
      cel(ctx, 'co.b', body, c, { s: 5, hl: false, inner: function (x) { oval(x, -14, 26, 10, 8, 0.4, AC.cowPatch); oval(x, 18, 34, 8, 7, 0, AC.cowPatch); } });
      cel(ctx, 'co.bell', bell, N.brass, { s: 1.5, hl: false }); dot(ctx, 0, 27, 2, N.brass.dark);
      cel(ctx, 'co.hnl', hornL, AC.horn, { s: 1.5, hl: false }); cel(ctx, 'co.hnr', hornR, AC.horn, { s: 1.5, hl: false });
      ctx.save(); rotAbout(ctx, -22, -16, -flick);
      cel(ctx, 'co.el', earL, c, { s: 2, hl: false, inner: function (x) { oval(x, -31, -18, 7, 3, 0.35, '#F6C6C0'); } });
      ctx.restore(); ctx.save(); rotAbout(ctx, 22, -16, flick);
      cel(ctx, 'co.er', earR, c, { s: 2, hl: false, inner: function (x) { oval(x, 31, -18, 7, 3, -0.35, '#F6C6C0'); } });
      ctx.restore();
      cel(ctx, 'co.h', head, c, { s: 4, hl: false, inner: function (x) {
        x.fillStyle = AC.cowPatch; x.beginPath(); x.moveTo(8, -36); x.quadraticCurveTo(26, -34, 26, -16); x.quadraticCurveTo(16, -12, 10, -20); x.quadraticCurveTo(2, -28, 8, -36); x.fill();
        oval(x, -16, -24, 5, 4, 0, AC.cowPatch);
      } });
      stroke(ctx, function (t) { t.moveTo(-4, -34); t.quadraticCurveTo(-2, -42, 3, -38); t.moveTo(1, -34); t.quadraticCurveTo(4, -41, 7, -36); }, '#6E6476', 2.2);
      cel(ctx, 'co.n', nose, AC.cowNose, { s: 2.5, hl: [-10, 0, 4, 2.4, -0.3] });
      oval(ctx, -7, 4, 2.6, 3.6, 0.2, AC.cowNose.dark); oval(ctx, 7, 4, 2.6, 3.6, -0.2, AC.cowNose.dark);
      smile(ctx, 0, 11, 6, al, AC.cowNose.dark);
      eye(ctx, -11, -15, 4.6, al); eye(ctx, 11, -15, 4.6, al);
      oval(ctx, -19, -6, 4, 2.4, 0, rgba(CHEEK, 0.7)); oval(ctx, 19, -6, 4, 2.4, 0, rgba(CHEEK, 0.7));
    } };
  })();
  // --- pig (side view facing right, standing: a round pink body, four stubby legs, a curly tail, a big snout disc)
  A.pig = (function () {
    var tail = function (t) { t.moveTo(-38, 2); t.bezierCurveTo(-48, -2, -50, 10, -44, 10); t.bezierCurveTo(-39, 10, -40, 2, -47, 0); };
    var legs = [[-30, 22], [-17, 24], [8, 24], [21, 22]].map(function (q) { return function (t) { rrect(t, q[0], q[1], 11, 18 - (q[1] - 22), 4.5); }; });
    var body = function (t) { ell(t, -6, 8, 36, 23, 0); };
    var head = function (t) { circ(t, 22, -10, 23); };
    var earB = function (t) { rpoly(t, [[4, -24], [5, -44], [17, -31]], [3, 4, 3]); };
    var earF = function (t) { rpoly(t, [[14, -29], [22, -48], [31, -31]], [3, 4, 3]); };
    var snout = function (t) { ell(t, 43, -5, 8, 10.5, 0); };
    return { sil: [{ b: tail, w: 3.4 }].concat(legs, [body, earB, head, earF, snout]), draw: function (ctx, o) {
      var c = AC.pig, al = o.alive || 0, tt = o.t || 0, wig = al * Math.sin(tt * 12) * 0.35;
      ctx.lineCap = 'round';
      ctx.save(); rotAbout(ctx, -38, 2, wig); stroke(ctx, tail, c.dark, 3.4); ctx.restore();
      legs.forEach(function (l, i) { cel(ctx, 'pi.l' + i, l, i === 0 || i === 2 ? C3(mix(c.base, c.dark, 0.25), c.dark, c.light) : c, { s: 2, hl: false }); });
      [[-30, 22], [-17, 24], [8, 24], [21, 22]].forEach(function (q) { ctx.fillStyle = rgba(c.dark, 0.55); ctx.fillRect(q[0] + 1.5, 37, 8, 2.6); });
      cel(ctx, 'pi.eb', earB, C3(mix(c.base, c.dark, 0.3), c.dark, c.light), { s: 1.5, hl: false });
      cel(ctx, 'pi.b', body, c, { s: 6, hl: [-22, -4, 9, 4.5, -0.25], inner: function (x) { oval(x, -4, 22, 24, 7, 0, rgba(c.light, 0.55)); } });
      cel(ctx, 'pi.h', head, c, { s: 5, hl: [12, -24, 6, 3.6, -0.6] });
      cel(ctx, 'pi.ef', earF, c, { s: 2, hl: false, inner: function (x) { x.fillStyle = AC.snout.base; x.beginPath(); rpoly(x, [[18, -32], [22, -43], [27, -32]], 2.5); x.fill(); } });
      cel(ctx, 'pi.s', snout, AC.snout, { s: 2, hl: [41, -10, 2.5, 3, 0] });
      oval(ctx, 41.5, -8, 1.8, 3, 0, AC.snout.dark); oval(ctx, 46, -3, 1.8, 3, 0, AC.snout.dark);
      eye(ctx, 27, -16, 4.4, al);
      oval(ctx, 26, -3, 5, 3, 0, rgba(CHEEK, 0.8));
      ctx.strokeStyle = AC.snout.dark; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(30, 4); ctx.quadraticCurveTo(34, 8 + al * 3, 38, 5); ctx.stroke();
    } };
  })();
  // --- sheep (side view facing right: a big fluffy scalloped wool cloud, a dark face with a wool cap, thin dark legs)
  A.sheep = (function () {
    var LEGS = [[-28, 18], [-15, 20], [6, 20], [18, 18]];
    var legs = LEGS.map(function (q) { return function (t) { rrect(t, q[0], q[1], 8.5, 26 - (q[1] - 18), 4); }; });
    var wool = function (t) { scallop(t, -6, 2, 34, 22, 13, 3.6, 0.2); };
    var tail = function (t) { circ(t, -42, -6, 7.5); };
    var earB = function (t) { ell(t, 16, -22, 10, 4.6, -0.5); };
    var head = function (t) { ell(t, 33, -12, 13, 17, -0.55); };
    var earF = function (t) { ell(t, 46, -26, 9.5, 4.4, 0.45); };
    var cap = function (t) { scallop(t, 26, -26, 10, 7, 7, 1.8, 0.3); };
    return { sil: legs.concat([tail, wool, earB, head, earF, cap]), draw: function (ctx, o) {
      var c = AC.wool, f = AC.sheepFace, al = o.alive || 0, tt = o.t || 0, nod = al * Math.sin(tt * 5) * 0.08;
      legs.forEach(function (l, i) { cel(ctx, 'sh.l' + i, l, i % 2 ? f : C3(mix(f.base, f.dark, 0.3), f.dark, f.light), { s: 1.5, hl: false }); });
      cel(ctx, 'sh.t', tail, c, { s: 2, hl: false });
      cel(ctx, 'sh.w', wool, c, { s: 6, hl: [-18, -10, 10, 5, -0.3], inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.35); x.lineWidth = 1.5; x.lineCap = 'round';
        [[-24, -2], [-8, 8], [6, -6], [-14, 14], [10, 12], [-28, 10], [-2, -12]].forEach(function (q) { x.beginPath(); x.arc(q[0], q[1], 4.5, 0.4, Math.PI * 1.5); x.stroke(); });
      } });
      ctx.save(); rotAbout(ctx, 22, -8, nod);
      cel(ctx, 'sh.eb', earB, C3(mix(f.base, f.dark, 0.3), f.dark, f.light), { s: 1.5, hl: false });
      cel(ctx, 'sh.h', head, f, { s: 3, hl: [28, -20, 3.6, 2, -0.5], inner: function (x) { oval(x, 40, -2, 7, 5.5, -0.5, rgba(f.light, 0.8)); } });
      cel(ctx, 'sh.ef', earF, f, { s: 1.5, hl: false, inner: function (x) { oval(x, 47, -26, 5, 2, 0.45, '#D9A9A4'); } });
      cel(ctx, 'sh.c', cap, c, { s: 2, hl: false });
      dot(ctx, 35, -14, 5.6, '#FFFFFF'); eye(ctx, 36, -13.5, 3.6, al);
      oval(ctx, 38, -4, 3.2, 2, 0, rgba(CHEEK, 0.8));
      ctx.strokeStyle = '#F0E4DE'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(41, 1); ctx.quadraticCurveTo(43.5, 3.5 + al * 2, 46, 1); ctx.stroke();
      dot(ctx, 44.5, -4, 1.4, f.dark);
      ctx.restore();
    } };
  })();
  // --- hen (side view facing right: a plump russet body, a tail fan up at the back, a red comb + wattle, a golden beak, legs)
  A.hen = (function () {
    var legs = function (t) { t.moveTo(-6, 30); t.lineTo(-7, 44); t.moveTo(-14, 45); t.lineTo(-7, 44); t.lineTo(0, 45); t.moveTo(8, 30); t.lineTo(8, 44); t.moveTo(1, 45); t.lineTo(8, 44); t.lineTo(15, 45); };
    var tail = function (t) { ell(t, -38, -6, 7, 16, -1.0); ell(t, -33, -20, 8, 19, -0.55); ell(t, -22, -25, 7.5, 18, -0.15); };
    var body = function (t) { t.moveTo(-34, 2); t.bezierCurveTo(-36, 28, -8, 38, 10, 34); t.bezierCurveTo(30, 30, 36, 12, 28, -6); t.bezierCurveTo(20, -14, 8, -8, -2, -4); t.bezierCurveTo(-14, 0, -26, -6, -34, 2); t.closePath(); };
    var neck = function (t) { rpoly(t, [[10, -4], [14, -28], [34, -28], [32, 4]], [6, 8, 8, 6]); };
    var head = function (t) { circ(t, 24, -26, 14.5); };
    var comb = function (t) { circ(t, 16, -40, 5.4); circ(t, 23, -43, 6.4); circ(t, 31, -40, 5.4); rrect(t, 14, -42, 20, 6, 3); };
    var wattle = function (t) { ell(t, 35, -14, 4, 6, 0.1); };
    var beak = function (t) { rpoly(t, [[36, -30], [48, -24], [36, -19]], [2, 2.6, 2]); };
    var wing = function (t) { t.moveTo(-18, 8); t.bezierCurveTo(-8, -2, 14, 2, 18, 12); t.bezierCurveTo(10, 24, -10, 24, -18, 8); t.closePath(); };
    return { sil: [sil(legs, 4), tail, body, neck, head, comb, wattle, beak], draw: function (ctx, o) {
      var c = AC.hen, al = o.alive || 0, tt = o.t || 0, peck = al * Math.max(0, Math.sin(tt * 6)) * 0.22, wf = al * Math.abs(Math.sin(tt * 9)) * 0.25;
      feetStroke(ctx, legs, AC.beak.dark, 4); feetStroke(ctx, legs, AC.beak.base, 1.8);
      ctx.save(); rotAbout(ctx, -24, 0, wf * 0.4);
      cel(ctx, 'hn.t', tail, AC.henTail, { s: 3, hl: false, inner: function (x) {
        x.strokeStyle = rgba(AC.henTail.light, 0.75); x.lineWidth = 1.5; x.beginPath(); x.moveTo(-30, -6); x.lineTo(-42, -12); x.moveTo(-28, -10); x.lineTo(-38, -32); x.moveTo(-22, -12); x.lineTo(-23, -36); x.stroke();
      } });
      ctx.restore();
      cel(ctx, 'hn.b', body, c, { s: 6, hl: [-18, 4, 8, 4, -0.3], inner: function (x) { oval(x, 8, 24, 16, 8, -0.2, rgba(c.light, 0.6)); } });
      ctx.save(); rotAbout(ctx, -16, 8, -wf);
      cel(ctx, 'hn.w', wing, C3(mix(c.base, c.dark, 0.25), c.dark, c.light), { s: 2.5, hl: false, lw: 2.4, inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-10, 10); x.quadraticCurveTo(0, 15, 10, 12); x.moveTo(-8, 15); x.quadraticCurveTo(0, 19, 8, 17); x.stroke();
      } });
      ctx.restore();
      ctx.save(); rotAbout(ctx, 20, 0, peck);
      cel(ctx, 'hn.n', neck, c, { s: 3, hl: false, line: false });
      cel(ctx, 'hn.c', comb, AC.comb, { s: 1.5, hl: false });
      cel(ctx, 'hn.h', head, c, { s: 3, hl: [18, -34, 4.4, 2.4, -0.5] });
      ctx.strokeStyle = lineOf(c); ctx.lineWidth = LW; ctx.beginPath(); ctx.moveTo(10.2, -12); ctx.lineTo(11.6, -2); ctx.moveTo(33.6, -14); ctx.lineTo(32, 2); ctx.stroke();
      cel(ctx, 'hn.wt', wattle, AC.comb, { s: 1, hl: false });
      cel(ctx, 'hn.k', beak, AC.beak, { s: 1, hl: false });
      eye(ctx, 27, -29, 4.2, al);
      oval(ctx, 28, -19, 3.2, 2, 0, rgba(CHEEK, 0.85));
      ctx.restore();
    } };
  })();
  // --- horse (side view facing right: a chestnut body on four long legs, an arched neck with a dark mane, a long head, a tail)
  A.horse = (function () {
    var LEGS = [[-32, 12], [-22, 14], [10, 14], [20, 12]];
    var legs = LEGS.map(function (q) { return function (t) { rrect(t, q[0], q[1], 9, 44 - q[1], 4); }; });
    var tail = function (t) { t.moveTo(-36, -6); t.bezierCurveTo(-52, -2, -54, 20, -46, 34); t.bezierCurveTo(-42, 22, -36, 10, -32, 2); t.closePath(); };
    var body = function (t) { ell(t, -6, 4, 32, 16, 0); };
    var neck = function (t) { rpoly(t, [[4, -4], [18, -42], [34, -40], [26, 8]], [6, 10, 8, 6]); };
    var head = function (t) { rpoly(t, [[13, -52], [31, -60], [57, -31], [55, -17], [38, -14]], [8, 8, 9, 7, 8]); };
    var ear = function (t) { rpoly(t, [[17, -54], [18, -70], [27, -57]], [2, 2, 2]); };
    var mane = function (t) { t.moveTo(14, -60); t.quadraticCurveTo(24, -62, 24, -52); t.quadraticCurveTo(18, -46, 20, -40); t.quadraticCurveTo(12, -34, 14, -26); t.quadraticCurveTo(6, -20, 8, -10); t.quadraticCurveTo(2, -4, -2, -2); t.quadraticCurveTo(-4, -20, 2, -34); t.quadraticCurveTo(4, -50, 14, -60); t.closePath(); };
    return { sil: legs.concat([tail, body, neck, head, ear, mane]), draw: function (ctx, o) {
      var c = AC.horse, m = AC.mane, al = o.alive || 0, tt = o.t || 0, nod = al * Math.sin(tt * 4.5) * 0.08, sw = al * Math.sin(tt * 6) * 0.15;
      legs.forEach(function (l, i) {
        cel(ctx, 'ho.l' + i, l, i % 2 ? c : C3(mix(c.base, c.dark, 0.3), c.dark, c.light), { s: 1.6, hl: false });
        var q = LEGS[i]; ctx.fillStyle = m.base; ctx.beginPath(); rrect(ctx, q[0] - 0.5, 38, 10, 6.5, 3); ctx.fill();
      });
      ctx.save(); rotAbout(ctx, -34, -4, sw); cel(ctx, 'ho.t', tail, m, { s: 2.5, hl: false }); ctx.restore();
      cel(ctx, 'ho.b', body, c, { s: 6, hl: [-20, -6, 9, 3.6, -0.15] });
      ctx.save(); rotAbout(ctx, 14, -6, nod);
      cel(ctx, 'ho.n', neck, c, { s: 4, hl: false });
      cel(ctx, 'ho.m', mane, m, { s: 2, hl: false, inner: function (x) { x.strokeStyle = rgba(m.light, 0.6); x.lineWidth = 1.2; x.beginPath(); x.moveTo(12, -54); x.quadraticCurveTo(6, -34, 2, -8); x.stroke(); } });
      cel(ctx, 'ho.e', ear, c, { s: 1.5, hl: false, inner: function (x) { oval(x, 23, -55, 1.8, 4, 0, '#E9B8A6'); } });
      cel(ctx, 'ho.h', head, c, { s: 4, hl: [26, -48, 4, 2, 0.5], inner: function (x) {
        x.fillStyle = AC.muzzle; x.beginPath(); ell(x, 49, -22, 9.5, 8, 0.6); x.fill();
        x.fillStyle = 'rgba(255,250,240,0.85)'; x.beginPath(); x.moveTo(29, -55); x.quadraticCurveTo(41, -45, 45, -32); x.lineTo(41, -31); x.quadraticCurveTo(36, -44, 26, -52); x.closePath(); x.fill();
      } });
      eye(ctx, 29, -43, 4.8, al);
      oval(ctx, 35, -31, 3.6, 2.2, 0.5, rgba(CHEEK, 0.85));
      dot(ctx, 52, -23, 1.8, c.dark);
      ctx.strokeStyle = c.dark; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(43, -17); ctx.quadraticCurveTo(46.5, -14 + al * 2, 50, -16.5); ctx.stroke();
      ctx.restore();
    } };
  })();
  // --- goat (side view facing LEFT: a white body with a tan patch, horns curving back, a little beard, a perky tail)
  A.goat = (function () {
    var LEGS = [[-20, 12], [-10, 14], [14, 14], [24, 12]];
    var legs = LEGS.map(function (q) { return function (t) { rrect(t, q[0], q[1], 8, 44 - q[1], 3.6); }; });
    var tail = function (t) { rpoly(t, [[30, -2], [40, -16], [44, -12], [36, 2]], [2, 3, 3, 2]); };
    var body = function (t) { ell(t, 8, 4, 29, 16, 0); };
    var neck = function (t) { rpoly(t, [[-14, 2], [-22, -24], [-8, -28], [4, -2]], [5, 7, 7, 5]); };
    var head = function (t) { rpoly(t, [[-28, -40], [-12, -36], [-14, -24], [-36, -12], [-44, -18], [-40, -26]], [7, 7, 6, 6, 6, 6]); };
    var hornA = function (t) { t.moveTo(-20, -38); t.quadraticCurveTo(-14, -56, 0, -54); };
    var hornB = function (t) { t.moveTo(-26, -40); t.quadraticCurveTo(-22, -58, -8, -58); };
    var ear = function (t) { ell(t, -10, -34, 11, 4.6, 0.35); };
    var beard = function (t) { rpoly(t, [[-38, -16], [-31, -14], [-36, 0]], [2, 2, 2]); };
    return { sil: legs.concat([sil(hornA, 5.6), sil(hornB, 5.6), tail, body, neck, beard, head, ear]), draw: function (ctx, o) {
      var c = AC.goat, al = o.alive || 0, tt = o.t || 0, nod = al * Math.sin(tt * 6) * 0.1, wag = al * Math.sin(tt * 14) * 0.3;
      legs.forEach(function (l, i) {
        cel(ctx, 'go.l' + i, l, i % 2 ? c : C3(mix(c.base, c.dark, 0.18), c.dark, c.light), { s: 1.5, hl: false });
        var q = LEGS[i]; ctx.fillStyle = AC.sheepFace.base; ctx.beginPath(); rrect(ctx, q[0] - 0.4, 39, 8.8, 5.4, 2.6); ctx.fill();
      });
      ctx.save(); rotAbout(ctx, 32, -2, wag); cel(ctx, 'go.t', tail, c, { s: 1.5, hl: false }); ctx.restore();
      ctx.save(); rotAbout(ctx, -6, -4, nod); cel(ctx, 'go.n', neck, c, { s: 3, hl: false }); ctx.restore();
      cel(ctx, 'go.b', body, c, { s: 6, hl: [-6, -6, 8, 3.4, -0.15], inner: function (x) { oval(x, 18, 2, 11, 9, 0.3, AC.goatPatch); } });
      ctx.save(); rotAbout(ctx, -6, -4, nod);
      ctx.lineCap = 'round';
      stroke(ctx, hornB, AC.goatHorn.dark, 5.6); stroke(ctx, hornB, mix(AC.goatHorn.base, AC.goatHorn.dark, 0.2), 2.2);
      stroke(ctx, hornA, AC.goatHorn.dark, 5.6); stroke(ctx, hornA, AC.goatHorn.base, 2.2);
      cel(ctx, 'go.bd', beard, C3('#E2D8C8', '#A69C8A', '#FFFFFF'), { s: 1, hl: false });
      cel(ctx, 'go.h', head, c, { s: 3, hl: [-24, -36, 4, 2, -0.4], inner: function (x) { oval(x, -38, -16, 6, 5, -0.4, AC.goatNose); } });
      cel(ctx, 'go.e', ear, C3(mix(c.base, AC.goatPatch, 0.5), c.dark, c.light), { s: 1.5, hl: false, inner: function (x) { oval(x, -8, -34, 6, 2, 0.35, '#E8C2B8'); } });
      eye(ctx, -26, -30, 3.9, al);
      oval(ctx, -28, -21, 3, 1.8, 0, rgba(CHEEK, 0.85));
      dot(ctx, -41, -19, 1.4, AC.hoof.base);
      ctx.strokeStyle = AC.hoof.base; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-40, -13); ctx.quadraticCurveTo(-37, -11 + al * 2, -33, -13); ctx.stroke();
      ctx.restore();
    } };
  })();
  // --- rabbit (sitting, front view: two long ears with pink insides, a round head, a pear body, big feet)
  A.rabbit = (function () {
    var eL = function (t) { ell(t, -15, -37, 9.5, 24, -0.26); }, eR = function (t) { ell(t, 15, -37, 9.5, 24, 0.26); };
    var head = function (t) { ell(t, 0, -6, 25, 21, 0); };
    var body = function (t) { ell(t, 0, 26, 25, 22, 0); };
    var core = function (t) { ell(t, 0, 10, 20, 20, 0); };
    var fL = function (t) { ell(t, -15, 46, 12, 6.5, 0); }, fR = function (t) { ell(t, 15, 46, 12, 6.5, 0); };
    return { sil: [eL, eR, core, body, fL, fR, head], draw: function (ctx, o) {
      var al = o.alive || 0, tw = al * Math.sin((o.t || 0) * 7) * 0.22, c = AC.rabbit;
      cel(ctx, 'rb.el', eL, c, { s: 2.5, hl: false, inner: function (x) { oval(x, -15, -36, 4.6, 17, -0.26, AC.pinkIn); } });
      ctx.save(); rotAbout(ctx, 12, -16, tw);
      cel(ctx, 'rb.er', eR, c, { s: 2.5, hl: false, inner: function (x) { oval(x, 15, -36, 4.6, 17, 0.26, AC.pinkIn); } });
      ctx.restore();
      cel(ctx, 'rb.b', body, c, { s: 5, hl: false, inner: function (x) { oval(x, 0, 30, 14, 15, 0, AC.cream); } });
      cel(ctx, 'rb.fl', fL, c, { s: 1.5, hl: false, inner: function (x) { dot(x, -15, 46, 3, AC.pinkIn); } });
      cel(ctx, 'rb.fr', fR, c, { s: 1.5, hl: false, inner: function (x) { dot(x, 15, 46, 3, AC.pinkIn); } });
      part(ctx, 'rb.pl', function (t) { ell(t, -9, 24, 6, 7, 0); }, c.light, c.dark, 2); part(ctx, 'rb.pr', function (t) { ell(t, 9, 24, 6, 7, 0); }, c.light, c.dark, 2);
      cel(ctx, 'rb.h', head, c, { s: 4, hl: [-12, -18, 6, 3, -0.5], inner: function (x) { oval(x, 0, 2, 11, 8, 0, rgba(AC.cream, 0.9)); } });
      eye(ctx, -9.5, -8, 4.6, al); eye(ctx, 9.5, -8, 4.6, al);
      cheeks(ctx, -16, 16, 1, 4.2);
      ctx.fillStyle = AC.nose; ctx.beginPath(); ctx.moveTo(-3.4, -0.5); ctx.quadraticCurveTo(0, -3, 3.4, -0.5); ctx.quadraticCurveTo(0, 4, -3.4, -0.5); ctx.fill();
      ctx.strokeStyle = '#8A6A5E'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 4.5); ctx.moveTo(-4, 6); ctx.quadraticCurveTo(-2, 8, 0, 4.5); ctx.quadraticCurveTo(2, 8, 4, 6); ctx.stroke();
      ctx.strokeStyle = rgba(c.dark, 0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-8, 3); ctx.lineTo(-20, 1); ctx.moveTo(-8, 5); ctx.lineTo(-19, 6.5); ctx.moveTo(8, 3); ctx.lineTo(20, 1); ctx.moveTo(8, 5); ctx.lineTo(19, 6.5); ctx.stroke();
    } };
  })();
  // --- duck (side view facing right: a white boat-shaped body, a perky tail, an orange bill and webbed feet)
  A.duck = (function () {
    var body = function (t) {
      t.moveTo(-44, -12); t.quadraticCurveTo(-38, 2, -30, 2); t.bezierCurveTo(-14, -4, 18, -4, 30, 6);
      t.bezierCurveTo(36, 20, 22, 34, 0, 34); t.bezierCurveTo(-26, 34, -42, 22, -44, -12); t.closePath();
    };
    var neck = function (t) { rrect(t, 6, -22, 21, 30, 10); };
    var head = function (t) { circ(t, 18, -26, 16); };
    var bill = function (t) { rpoly(t, [[29, -27], [47, -24], [46, -16], [29, -17]], [2, 5, 4, 2]); };
    var legs = function (t) { t.moveTo(-6, 33); t.lineTo(-6, 41); t.moveTo(9, 33); t.lineTo(9, 41); };
    var fA = function (t) { rpoly(t, [[-12, 44], [4, 44], [-6, 38]], 2); }, fB = function (t) { rpoly(t, [[3, 44], [19, 44], [9, 38]], 2); };
    var wing = function (t) { t.moveTo(-26, 4); t.bezierCurveTo(-14, -4, 8, 0, 12, 12); t.bezierCurveTo(2, 22, -20, 20, -26, 4); t.closePath(); };
    return { sil: [sil(legs, 4.4), fA, fB, body, neck, head, bill], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, nod = al * Math.sin(tt * 6) * 0.1, wf = al * Math.abs(Math.sin(tt * 8)) * 0.35;
      feetStroke(ctx, legs, AC.bill.dark, 4.4); feetStroke(ctx, legs, AC.bill.base, 1.6);
      cel(ctx, 'dk.fa', fA, AC.bill, { s: 1, hl: false }); cel(ctx, 'dk.fb', fB, AC.bill, { s: 1, hl: false });
      cel(ctx, 'dk.b', body, AC.duck, { s: 6, hl: [-8, 4, 10, 3, -0.1] });
      ctx.save(); rotAbout(ctx, -24, 6, -wf);
      cel(ctx, 'dk.w', wing, AC.duckWing, { s: 2.5, hl: false, lw: 2.4, inner: function (x) {
        x.strokeStyle = rgba(AC.duckWing.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-18, 8); x.quadraticCurveTo(-6, 12, 4, 10); x.moveTo(-16, 14); x.quadraticCurveTo(-6, 17, 2, 15); x.stroke();
      } });
      ctx.restore();
      ctx.save(); rotAbout(ctx, 16, 6, nod);
      cel(ctx, 'dk.n', neck, AC.duck, { s: 3, hl: false, line: false });
      cel(ctx, 'dk.h', head, AC.duck, { s: 3, hl: [10, -35, 5, 2.6, -0.5] });
      ctx.strokeStyle = AC.duck.dark; ctx.lineWidth = LW; ctx.beginPath(); ctx.moveTo(6.2, -12); ctx.lineTo(6.2, -2); ctx.moveTo(26.8, -14); ctx.lineTo(26.8, -1); ctx.stroke();
      cel(ctx, 'dk.k', bill, AC.bill, { s: 1.6, hl: [36, -24, 4, 1.2, 0.1], inner: function (x) { x.strokeStyle = rgba(AC.bill.dark, 0.6); x.lineWidth = 1.2; x.beginPath(); x.moveTo(30, -21.5); x.lineTo(45, -20); x.stroke(); } });
      eye(ctx, 20, -29, 4.4, al);
      oval(ctx, 22, -18, 3.4, 2, 0, rgba(CHEEK, 0.9));
      ctx.restore();
    } };
  })();
  // --- unknown animal → a friendly round bear-ish face so nothing ever breaks
  A._generic = (function () {
    var head = function (t) { circ(t, 0, 0, 40); }, eL = function (t) { circ(t, -28, -30, 13); }, eR = function (t) { circ(t, 28, -30, 13); };
    return { sil: [eL, eR, head], draw: function (ctx, o) {
      var c = C3('#D9B48C', '#9A7450', '#F2DCC2');
      cel(ctx, 'ge.l', eL, c, { s: 2, hl: false }); cel(ctx, 'ge.r', eR, c, { s: 2, hl: false }); cel(ctx, 'ge.h', head, c, { s: 5 });
      eye(ctx, -14, -6, 5, o.alive); eye(ctx, 14, -6, 5, o.alive); oval(ctx, 0, 10, 7, 5, 0, '#5A3A30'); cheeks(ctx, -24, 24, 10, 5);
    } };
  })();

  // ================================================================= GLYPH (font text)
  var GEX = 0.7, GEY = 1.0, GD = 4, GLW = LW * 1.3;   // GLW = glyph outer stroke width (outline GLW/2 outside)           // extrusion direction and steps (design units)
  var measureCtx = null;
  function mctx() {
    if (measureCtx !== null) return measureCtx || null;
    try {
      if (typeof document !== 'undefined' && document.createElement) { var c = document.createElement('canvas'); measureCtx = c.getContext('2d') || false; }
      else if (typeof OffscreenCanvas !== 'undefined') measureCtx = new OffscreenCanvas(4, 4).getContext('2d') || false;
      else measureCtx = false;
    } catch (e) { measureCtx = false; }
    return measureCtx || null;
  }
  function glyphText(t) { var s = t.text != null ? String(t.text) : t.n != null ? String(t.n) : '?'; return s.length ? s : '?'; }
  function glyphMetrics(txt) {
    var m = mctx(), r = null;
    if (m && m.measureText) {
      m.font = GLYPH_FONT; m.textAlign = 'center'; m.textBaseline = 'alphabetic';
      var q = m.measureText(txt);
      if (q && q.actualBoundingBoxAscent != null && isFinite(q.actualBoundingBoxLeft)) r = { l: -q.actualBoundingBoxLeft, r: q.actualBoundingBoxRight, t: -q.actualBoundingBoxAscent, b: q.actualBoundingBoxDescent };
    }
    if (!r) {   // node / old engine estimate
      var w = 0, desc = /[gjpqy]/.test(txt) ? 20 : 0;
      for (var i = 0; i < txt.length; i++) w += /[MWmw]/.test(txt[i]) ? 86 : /[Iil1.,!|]/.test(txt[i]) ? 34 : 64;
      r = { l: -w / 2, r: w / 2, t: /[a-z]/.test(txt) && !/[A-Z0-9bdfhklt]/.test(txt) ? -52 : -72, b: desc };
    }
    return r;
  }
  function textOn(g) { g.font = GLYPH_FONT; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineCap = 'round'; }
  function drawGlyph(ctx, t, o) {
    var txt = glyphText(t), c = t.color ? pal(t.color) : C3('#8FA6C9', '#5A6E94', '#C9D6EA'), L = t.color ? lineOf(c) : c.dark;
    textOn(ctx);
    ctx.strokeStyle = L; ctx.lineWidth = GLW;
    for (var d = GD; d >= 0; d--) ctx.strokeText(txt, d * GEX, d * GEY);
    ctx.fillStyle = c.base;
    for (d = GD; d >= 1; d--) ctx.fillText(txt, d * GEX, d * GEY);
    ctx.fillStyle = rgba(c.dark, 0.35); ctx.fillText(txt, GD * GEX, GD * GEY);
    ctx.lineWidth = LW * 0.9; ctx.strokeText(txt, 0, 0);
    var m = glyphMetrics(txt), gr = ctx.createLinearGradient(0, m.t, 0, m.b);
    gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.45, '#FFF8EC'); gr.addColorStop(1, '#F1E3CC');
    ctx.fillStyle = gr; ctx.fillText(txt, 0, 0);
    if (o.alive > 0.05) { ctx.fillStyle = rgba('#FFFFFF', 0.7 * o.alive); ctx.beginPath(); starPath(ctx, m.r - 4, m.t + 6, 7, 2.6); ctx.fill(); }
  }
  function starPath(t, x, y, R, r) { var p = starPts(R, r, 4); t.moveTo(x + p[0][0], y + p[0][1]); for (var i = 1; i < p.length; i++) t.lineTo(x + p[i][0], y + p[i][1]); t.closePath(); }

  // ================================================================= specs, geometry
  function thingKey(t) { t = t || {}; return [t.kind, t.obj, t.color, t.shape, t.n, t.animal, t.text].join('|'); }
  function silKey(t) {
    t = t || {};
    switch (t.kind) {
      case 'obj': return 'o|' + (OBJ[t.obj] ? t.obj : 'can');
      case 'shape': return 's|' + (SHAPE_B[t.shape] ? t.shape : 'circle');
      case 'eggs': case 'bunch': return 'c|' + eggDef(t.n).n;
      case 'dots': return 'd|' + dotsDef(t.n).n;
      case 'animal': return 'a|' + (A[t.animal] && t.animal !== '_generic' ? t.animal : '_generic');
      case 'glyph': return 'g|' + glyphText(t);
      default: return 'x';
    }
  }
  var MISSING = { sil: [function (t) { rrect(t, -45, -45, 90, 90, 20); }], grow: LW, draw: function (ctx) {
    cel(ctx, 'x.box', MISSING.sil[0], NEUTRAL, { s: 5 }); dot(ctx, 0, 0, 8, NEUTRAL.dark);
  } };
  var specCache = {};
  function spec(t) {
    var k = silKey(t), s = specCache[k];
    if (s) return s;
    t = t || {};
    if (t.kind === 'obj') { var o = OBJ[t.obj] || OBJ.can; s = { sil: o.sil, grow: LW, draw: function (ctx, th, op) { o.draw(ctx, pal(th.color), op); } }; }
    else if (t.kind === 'shape') { var sh = SHAPE_B[t.shape] ? t.shape : 'circle'; s = { sil: [SHAPE_B[sh]], grow: LW, draw: function (ctx, th, op) { drawShapeTile(ctx, sh, pal(th.color), op); } }; }
    else if (t.kind === 'eggs' || t.kind === 'bunch') { var bd = eggDef(t.n); s = { sil: bd.sil, grow: LW, marks: bd.marks, draw: function (ctx, th, op) { drawEggs(ctx, bd.n, op); } }; }
    else if (t.kind === 'dots') { var dd = dotsDef(t.n); s = { sil: dd.sil, grow: LW, marks: dd.marks, draw: function (ctx, th, op) { drawDots(ctx, dd.n, op); } }; }
    else if (t.kind === 'animal') {
      var an = A[t.animal] && t.animal !== '_generic' ? A[t.animal] : A._generic;
      s = { sil: an.sil, grow: LW + 2 * STK, sticker: true, draw: function (ctx, th, op) { drawSticker(ctx, s); an.draw(ctx, op); } };
    }
    else if (t.kind === 'glyph') {
      // QA: one text height for 1- and 2-digit numbers — a single digit uses the scale of a 2-digit number ("9" is not 1.3 × "20")
      var tx = glyphText(t); s = { text: tx, grow: GLW, ref: /^\d$/.test(tx) ? { kind: 'glyph', text: '20' } : null, draw: function (ctx, th, op) { drawGlyph(ctx, th, op); } };
    }
    else s = MISSING;
    return (specCache[k] = s);
  }
  function drawSticker(ctx, s) {   // white die-cut border with a thin warm-grey edge
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    silPaint(ctx, s, '#D8D0C4', 0);
    silPaint(ctx, s, '#FFFFFF', -2.4);
  }
  /** paint the silhouette opaque in `col` (fill + grow stroke); extra adds to the stroke width. face (glyphs only): the FRONT
   *  face alone (no outer outline, no extrusion copies) — the shadow of a letter / number keeps its counters and apertures open. */
  var FACE_W = 0.35 * GLW;
  function silPaint(g, s, col, extra, face) {
    extra = extra || 0;
    g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round'; g.lineCap = 'round';
    if (s.text && face) {
      textOn(g); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(0.1, FACE_W + extra);
      g.fillText(s.text, 0, 0); g.strokeText(s.text, 0, 0);
      return;
    }
    if (s.text) {
      textOn(g); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(0.1, s.grow + extra);
      for (var d = 0; d <= GD; d++) { g.fillText(s.text, d * GEX, d * GEY); g.strokeText(s.text, d * GEX, d * GEY); }
      return;
    }
    for (var i = 0; i < s.sil.length; i++) {
      var e = s.sil[i], b = typeof e === 'function' ? e : e.b, open = typeof e !== 'function', key = 'sil' + i + '|' + silKeyOf(s);
      var p = P(key, b);
      if (open) { g.lineWidth = Math.max(0.1, e.w + (s.grow - LW) + extra); strokeP(g, p); }
      else { fillP(g, p); g.lineWidth = Math.max(0.1, s.grow + extra); strokeP(g, p); }
    }
  }
  function silKeyOf(s) { if (!s._k) { s._k = 'k' + (++silKeyOf.n); } return s._k; }
  silKeyOf.n = 0;
  /** stroke only the silhouette outline paths (for the dashed rim) */
  function silStroke(g, s, w, face) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (s.text && face) { textOn(g); g.lineWidth = Math.max(0.1, w - s.grow + FACE_W); g.strokeText(s.text, 0, 0); return; }
    if (s.text) { textOn(g); g.lineWidth = w; g.strokeText(s.text, 0, 0); g.strokeText(s.text, GD * GEX, GD * GEY); return; }
    for (var i = 0; i < s.sil.length; i++) {
      var e = s.sil[i], b = typeof e === 'function' ? e : e.b, open = typeof e !== 'function';
      g.lineWidth = open ? e.w + (s.grow - LW) + w : w;
      strokeP(g, P('sil' + i + '|' + silKeyOf(s), b));
    }
  }
  var geomCache = {};
  function geom(t) {
    var k = silKey(t), gm = geomCache[k];
    if (gm) return gm;
    var s = spec(t), x0, y0, x1, y1;
    if (s.text) {
      var m = glyphMetrics(s.text), e = s.grow / 2;
      x0 = m.l - e; x1 = m.r + GD * GEX + e; y0 = m.t - e; y1 = m.b + GD * GEY + e;
    } else {
      x0 = 1e9; y0 = 1e9; x1 = -1e9; y1 = -1e9;
      s.sil.forEach(function (en) {
        var r = new Rec(), open = typeof en !== 'function';
        (open ? en.b : en)(r);
        var g2 = open ? (en.w + s.grow - LW) / 2 : s.grow / 2;
        x0 = Math.min(x0, r.x0 - g2); y0 = Math.min(y0, r.y0 - g2); x1 = Math.max(x1, r.x1 + g2); y1 = Math.max(y1, r.y1 + g2);
      });
    }
    var w = x1 - x0, h = y1 - y0;
    // s.ref: a reference thing whose scale is shared (eggs: every n uses the n = 5 scale → constant egg radius)
    if (s.text) { y1 += h / 3; h = y1 - y0; }   // QA (hay): the glyph stands in the TOP 75 % of its box; the bottom quarter is clear
    var den = Math.max(w, h, 1); if (s.ref) { var rg = geom(s.ref); den = Math.max(den, 100 / rg.k); }
    gm = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: w, h: h, k: 100 / den };
    // a glyph measured before a canvas existed is re-measured later
    if (!(s.text && !mctx())) geomCache[k] = gm;
    return gm;
  }
  function pieceBox(t, size) {
    var g = geom(t || {}), s = num(size, 100) / 100 * g.k;
    return { w: g.w * s, h: g.h * s };
  }

  // ---------------------------------------------------------------- offscreen layers (mask, hole, dash, halo, gold rim)
  function canvasOK() { return typeof document !== 'undefined' && document && typeof document.createElement === 'function'; }
  function newCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function pxScale(ctx, cap) {
    var s = 2;
    try {
      var m = ctx.getTransform && ctx.getTransform();
      if (m && isFinite(m.a)) s = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    } catch (e) { /* keep 2 */ }
    s = s <= 1.05 ? 1 : s <= 1.6 ? 1.5 : s <= 2.2 ? 2 : 3;
    return Math.min(s, cap || 2);
  }
  var layerCache = {}, layerOrder = [];
  function freeLayer(L) { ['A', 'hole', 'dash', 'halo', 'gold'].forEach(function (k) { if (L[k]) { L[k].width = 0; L[k].height = 0; } }); }
  /** offscreen silhouette layers; face = the shadow version (a glyph's front face only, see silPaint) */
  function layers(t, size, sc, face) {
    var s = spec(t); face = !!(face && s.text);
    var key = silKey(t) + '|' + Math.round(size * 2) / 2 + '|' + sc + (face ? '|f' : ''), L = layerCache[key];
    if (L) return L;
    if (!canvasOK()) return null;
    var g0 = geom(t), k = size / 100 * g0.k, bw = g0.w * k, bh = g0.h * k, pad = 22;
    var W = Math.ceil((bw + 2 * pad) * sc), H = Math.ceil((bh + 2 * pad) * sc);
    var Acv = newCanvas(W, H), a = Acv.getContext('2d');
    if (!a) return null;
    a.setTransform(sc, 0, 0, sc, W / 2, H / 2); a.scale(k, k); a.translate(-g0.cx, -g0.cy);
    silPaint(a, s, '#000000', 0, face);
    L = { A: Acv, W: W, H: H, lw: W / sc, lh: H / sc, sc: sc, k: k, g: g0, s: s, face: face };
    layerCache[key] = L; layerOrder.push(key);
    while (layerOrder.length > 48) { var old = layerOrder.shift(); if (layerCache[old]) freeLayer(layerCache[old]); delete layerCache[old]; }
    return L;
  }
  function cvOps(L) {
    var W = L.W, H = L.H;
    function cp(src) { var c = newCanvas(W, H); c.getContext('2d').drawImage(src, 0, 0); return c; }
    function dil(src, r) {
      var c = newCanvas(W, H), x = c.getContext('2d'); x.drawImage(src, 0, 0);
      for (var i = 0; i < 16; i++) { var an = i * TAU / 16; x.drawImage(src, Math.cos(an) * r, Math.sin(an) * r); }
      if (r > 2) for (i = 0; i < 8; i++) { an = i * TAU / 8 + 0.2; x.drawImage(src, Math.cos(an) * r / 2, Math.sin(an) * r / 2); }
      return c;
    }
    function ero(src, r) {
      var c = cp(src), x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in';
      for (var i = 0; i < 16; i++) { var an = i * TAU / 16; x.drawImage(src, Math.cos(an) * r, Math.sin(an) * r); }
      return c;
    }
    function minus(a, b) { var c = cp(a), x = c.getContext('2d'); x.globalCompositeOperation = 'destination-out'; x.drawImage(b, 0, 0); return c; }
    function shift(src, dx, dy) { var c = newCanvas(W, H); c.getContext('2d').drawImage(src, dx, dy); return c; }
    function tint(src, col) { var c = cp(src), x = c.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); return c; }
    return { cp: cp, dil: dil, ero: ero, minus: minus, shift: shift, tint: tint };
  }
  function holeLayers(L) {
    if (L.hole) return L;
    var o = cvOps(L), A0 = L.A, sc = L.sc;
    var hole = newCanvas(L.W, L.H), h = hole.getContext('2d');
    // a near-opaque warm underlay first: trees / the sail / the stains behind the shadow must not cut its silhouette
    h.drawImage(o.tint(A0, 'rgba(236,231,224,0.78)'), 0, 0);
    h.drawImage(o.tint(A0, 'rgba(40,36,60,0.36)'), 0, 0);
    h.drawImage(o.tint(o.minus(A0, o.ero(A0, 4 * sc)), 'rgba(40,36,60,0.215)'), 0, 0);            // inner rim → 0.45
    h.drawImage(o.tint(o.minus(A0, o.shift(A0, 3 * sc, 5 * sc)), 'rgba(40,36,60,0.16)'), 0, 0);   // hole depth, top-left
    h.drawImage(o.tint(o.minus(A0, o.shift(A0, -2 * sc, -3 * sc)), 'rgba(255,255,255,0.22)'), 0, 0); // lit lower-right lip
    if (L.s.marks) {   // dots cards: the dots show as light discs inside the dark shadow, so the count reads from the shadow
      h.save(); h.setTransform(sc, 0, 0, sc, L.W / 2, L.H / 2); h.scale(L.k, L.k); h.translate(-L.g.cx, -L.g.cy); markPaint(h, L.s.marks); h.restore();
    }
    // dashed light outline straddling the edge
    var ring = o.minus(o.dil(A0, 2.5 * sc), o.ero(A0, 2 * sc));
    var dash = newCanvas(L.W, L.H), d = dash.getContext('2d');
    d.setTransform(sc, 0, 0, sc, L.W / 2, L.H / 2); d.scale(L.k, L.k); d.translate(-L.g.cx, -L.g.cy);
    d.setLineDash([10 / L.k, 8 / L.k]); d.strokeStyle = '#FFFFFF';
    silStroke(d, L.s, L.s.grow + 7 / L.k, L.face);
    d.setTransform(1, 0, 0, 1, 0, 0); d.setLineDash([]); d.globalCompositeOperation = 'destination-in'; d.drawImage(ring, 0, 0);
    L.dash = o.tint(dash, 'rgba(255,255,255,0.62)');
    // gold rim for hints (shadow glow)
    var gold = newCanvas(L.W, L.H), gg = gold.getContext('2d');
    gg.drawImage(o.tint(o.minus(o.dil(A0, 16 * sc), A0), 'rgba(255,214,90,0.5)'), 0, 0);       // wide soft halo (reads on phones too)
    gg.drawImage(o.tint(o.minus(o.dil(A0, 7 * sc), o.ero(A0, 3 * sc)), '#FFC93C'), 0, 0);
    L.gold = gold; L.hole = hole;
    return L;
  }
  function haloLayer(L) {
    if (L.halo) return L;
    var o = cvOps(L), A0 = L.A, sc = L.sc, c = newCanvas(L.W, L.H), x = c.getContext('2d');
    x.drawImage(o.tint(o.dil(A0, 12 * sc), 'rgba(255,222,120,0.42)'), 0, 0);
    x.drawImage(o.tint(o.dil(A0, 6 * sc), 'rgba(255,208,70,0.7)'), 0, 0);
    L.halo = c;
    return L;
  }
  function blit(ctx, L, cv, dx, dy, sx) { sx = sx || 1; ctx.drawImage(cv, -L.lw * sx / 2 + (dx || 0), -L.lh * sx / 2 + (dy || 0), L.lw * sx, L.lh * sx); }

  /** a resting piece as a cached sprite (pieces are static unless alive / counting / dimmed) */
  var spriteCache = {}, spriteOrder = [];
  function sprite(t, size, sc, o) {
    var season = 0;
    var key = thingKey(t) + '|' + Math.round(size * 2) / 2 + '|' + sc + '|' + season, S = spriteCache[key];
    if (S) return S;
    if (!canvasOK()) return null;
    var g0 = geom(t), sp = spec(t), k = size / 100 * g0.k, pad = 3;
    var W = Math.ceil((g0.w * k + 2 * pad) * sc), H = Math.ceil((g0.h * k + 2 * pad) * sc);
    var c = newCanvas(W, H), x = c.getContext('2d');
    if (!x) return null;
    x.setTransform(sc, 0, 0, sc, W / 2, H / 2); x.scale(k, k); x.translate(-g0.cx, -g0.cy); x.lineJoin = 'round'; x.lineCap = 'round';
    sp.draw(x, t, { glow: 0, lift: 0, dim: 0, count: -1, alive: 0, season: season, t: 0 });
    S = spriteCache[key] = { c: c, lw: W / sc, lh: H / sc };
    spriteOrder.push(key);
    while (spriteOrder.length > 40) { var old = spriteOrder.shift(); if (spriteCache[old]) { spriteCache[old].c.width = 0; spriteCache[old].c.height = 0; } delete spriteCache[old]; }
    return S;
  }

  /** vector fallback (no DOM): paint the silhouette in design space */
  function vecSil(ctx, t, size, fn) {
    var g = geom(t), s = spec(t), k = size / 100 * g.k;
    ctx.save(); ctx.scale(k, k); ctx.translate(-g.cx, -g.cy); fn(s, k); ctx.restore();
  }

  // ================================================================= drawPiece / drawShadow
  function drawPiece(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 112); if (!(size > 0)) return;
    opt = opt || {};
    var o = { glow: clamp01(opt.glow), lift: clamp01(opt.lift), dim: clamp01(opt.dim), count: opt.count == null ? -1 : num(opt.count, -1),
      alive: clamp01(opt.alive), season: opt.season == null ? 0 : Math.round(num(opt.season, 0)), t: num(opt.t, 0) };
    var g = geom(thing), sp = spec(thing), k = size / 100 * g.k;
    ctx.save();
    if (o.lift > 0.01 || o.glow > 0.01) {
      var L = layers(thing, size, pxScale(ctx));
      if (o.lift > 0.01) {
        if (L) {
          var al = ctx.globalAlpha;
          ctx.globalAlpha = al * 0.16 * o.lift; blit(ctx, L, L.A, size * 0.05 * o.lift, size * 0.13 * o.lift, 1.06);
          ctx.globalAlpha = al * 0.12 * o.lift; blit(ctx, L, L.A, size * 0.04 * o.lift, size * 0.10 * o.lift, 1.0);
          ctx.globalAlpha = al;
        } else {
          ctx.save(); ctx.translate(size * 0.05 * o.lift, size * 0.12 * o.lift);
          vecSil(ctx, thing, size, function (s) { silPaint(ctx, s, 'rgba(40,30,50,' + (0.25 * o.lift).toFixed(3) + ')', 0); });
          ctx.restore();
        }
      }
      if (o.glow > 0.01) {
        if (L) { haloLayer(L); var a2 = ctx.globalAlpha; ctx.globalAlpha = a2 * o.glow; blit(ctx, L, L.halo); ctx.globalAlpha = a2; }
        else vecSil(ctx, thing, size, function (s, kk) { silPaint(ctx, s, 'rgba(255,214,90,' + (0.6 * o.glow).toFixed(3) + ')', 12 / kk); });
      }
    }
    if (!(o.alive > 0.01 || o.count >= 0 || o.dim > 0.01) && opt.sprite !== false) {
      var SP = sprite(thing, size, pxScale(ctx, 3), o);
      if (SP) { ctx.drawImage(SP.c, -SP.lw / 2, -SP.lh / 2, SP.lw, SP.lh); ctx.restore(); return; }
    }
    if (o.dim > 0.01) ctx.globalAlpha *= 1 - 0.45 * o.dim;
    ctx.scale(k, k); ctx.translate(-g.cx, -g.cy);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    sp.draw(ctx, thing, o);
    ctx.restore();
    if (o.dim > 0.01 && !sp.text) {   // a soft warm veil so a dimmed piece also loses some colour
      ctx.save(); ctx.scale(k, k); ctx.translate(-g.cx, -g.cy); ctx.globalAlpha *= 0.35 * o.dim;
      silPaintParts(ctx, sp, '#EFE8DC'); ctx.restore();
    }
  }
  function markPaint(g, marks) {
    g.fillStyle = 'rgba(252,248,240,0.82)'; g.beginPath(); marks(g); g.fill();
    g.strokeStyle = 'rgba(40,36,60,0.34)'; g.lineWidth = 2; g.beginPath(); marks(g); g.stroke();
  }
  function silPaintParts(ctx, s, col) {   // fill only (no grow) — for the dim veil
    ctx.fillStyle = col;
    if (s.text) { textOn(ctx); ctx.fillText(s.text, 0, 0); return; }
    // one combined path so overlaps are not painted twice
    if (hasP2D()) {
      var pk = 'veil|' + silKeyOf(s), p = pcache[pk];
      if (!p) { p = pcache[pk] = new Path2D(); s.sil.forEach(function (e) { if (typeof e === 'function') e(p); }); }
      ctx.fill(p, 'nonzero');
    } else { ctx.beginPath(); s.sil.forEach(function (e) { if (typeof e === 'function') e(ctx); }); ctx.fill(); }
  }
  function drawShadow(ctx, thing, size, opt) {
    if (!ctx || !thing) return;
    size = num(size, 112); if (!(size > 0)) return;
    opt = opt || {};
    var alpha = opt.alpha == null ? 1 : clamp01(opt.alpha), glow = clamp01(opt.glow);
    if (alpha <= 0.001) return;
    ctx.save();
    var L = layers(thing, size, pxScale(ctx), true);
    if (L) {
      holeLayers(L);
      ctx.globalAlpha *= alpha;
      blit(ctx, L, L.hole); blit(ctx, L, L.dash);
      if (glow > 0.01) { ctx.globalAlpha *= glow; blit(ctx, L, L.gold); }
    } else {
      vecSil(ctx, thing, size, function (s, k) {
        ctx.globalAlpha *= alpha;
        silPaint(ctx, s, 'rgba(236,231,224,0.78)', 0, true);   // the underlay flattens the scenery inside the silhouette
        silPaint(ctx, s, 'rgba(40,36,60,0.36)', 0, true);
        if (s.marks) markPaint(ctx, s.marks);
        if (ctx.setLineDash) ctx.setLineDash([10 / k, 8 / k]);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; silStroke(ctx, s, s.text ? s.grow + 2.5 / k : 2.5 / k, true);
        if (ctx.setLineDash) ctx.setLineDash([]);
        if (glow > 0.01) { ctx.globalAlpha *= glow; ctx.strokeStyle = '#FFC93C'; silStroke(ctx, s, s.grow + 9 / k, true); }
      });
    }
    ctx.restore();
  }

  // ================================================================= BOARD — calm watercolour farm pictures on cream paper
  // Light pastel washes with soft, slightly darker pigment edges + a faint pencil line here and there, all on warm paper, so
  // the answer colours of the pieces pop. The cached front = paper + sky (mood) + scenery + mood touches; the live layer
  // (per frame) = drifting clouds, rain streaks + rings, leaves, sparkles, bunting.
  var PAPER = '#FBF5E8', PEN = '#8E7B66';
  var WC = {
    lawn: '#CFE2B2', lawnD: '#B9D39A', hedge: '#B7CFA2', hedgeD: '#9DBC8A', leaf: '#C3D8A6', leafD: '#A7C48C', trunk: '#C9AD8E',
    soil: '#DCC4A6', path: '#EDE0C8', stone: '#DDD6CB', stoneD: '#C8BFB1', wood: '#E4CFAE', woodD: '#CDB28C', fence: '#EFE3CC',
    shed: '#CFDDD8', shedD: '#B5C9C2', roof: '#D4A898', water: '#C7E1E2', waterD: '#A9CED2', glass: '#E4F0F4',
    mauve: '#D9C2D6', rose: '#EBC6C8', lilac: '#D8CFE8', butter: '#F2E5B0', peach: '#F2D2BC', sky: '#D3E8F2', cloud: '#FFFFFF',
    rainSky: '#C9CDD9', rainCloud: '#B9BDCB', sun: '#F8E4A6', drop: '#B8D2E0'
  };
  var MOOD = [
    { name: 'sunny', sun: 1, sky: ['#CDE7F4', '#EEF6F4'] }, { name: 'breezy', wind: 1, sun: 0.7, sky: ['#D5EAF1', '#F1F6F2'] },
    { name: 'rain', rain: 1, sky: ['#C6CBD8', '#E3E3E6'] }, { name: 'rainbow', rainbow: 1, sun: 0.85, sky: ['#CFE8F4', '#FBEEE0'] }
  ];
  function moodIdx(i) { i = Math.round(num(i, 0)); return ((i % 4) + 4) % 4; }
  function sceneName(s) { s = SCENE_ALIAS[s] || s; return SCENE[s] ? s : 'yard'; }
  function rnd(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hashS(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function pen(g, lw, a) { g.strokeStyle = rgba(PEN, a == null ? 0.55 : a); g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; }

  // --- wobbly shapes (precomputed points → the same path for every pass of a wash)
  function smoothClosed(t, p) {
    var n = p.length, m = function (i) { var a = p[(i + n) % n], b = p[(i + 1 + n) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    var s = m(-1); t.moveTo(s[0], s[1]);
    for (var i = 0; i < n; i++) { var e = m(i); t.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); }
    t.closePath();
  }
  function wobEll(R, cx, cy, rx, ry, amp, n) {
    n = n || 18; var p = [];
    for (var i = 0; i < n; i++) { var a = i * TAU / n, k = 1 + (R() - 0.5) * 2 * amp; p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return function (t) { smoothClosed(t, p); };
  }
  function wobPoly(R, pts, amp, step) {   // a polygon with gently wobbling edges (amp px), corners kept
    var p = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / (step || 26)));
      var nx = -(b[1] - a[1]) / (L || 1), ny = (b[0] - a[0]) / (L || 1);
      for (var j = 0; j < n; j++) { var s = j / n, o = j ? (R() - 0.5) * 2 * amp : 0; p.push([a[0] + (b[0] - a[0]) * s + nx * o, a[1] + (b[1] - a[1]) * s + ny * o]); }
    }
    return function (t) { t.moveTo(p[0][0], p[0][1]); for (var k = 1; k < p.length; k++) t.lineTo(p[k][0], p[k][1]); t.closePath(); };
  }
  function band(R, w, y, amp, h, step) {   // a ground / hedge band: a wobbly top line at y, down to y + h
    var p = [[-10, y + h]];
    for (var x = -10; x < w + 10; x += step || 30) p.push([x, y + (R() - 0.5) * 2 * amp]);
    p.push([w + 10, y]); p.push([w + 10, y + h]);
    return function (t) { t.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) { var q = p[i - 1], r = p[i]; if (i > 1 && i < p.length - 1) t.quadraticCurveTo(q[0], q[1], (q[0] + r[0]) / 2, (q[1] + r[1]) / 2); else t.lineTo(r[0], r[1]); } t.closePath(); };
  }
  /** a watercolour wash: a flat transparent fill, two offset ghost layers, a darker pigment edge and an optional pencil line */
  function wash(g, build, col, a, R, o) {
    o = o || {};
    g.save(); g.globalAlpha *= a == null ? 0.85 : a;
    g.fillStyle = col; g.beginPath(); build(g); g.fill();
    var j = o.j == null ? 2.2 : o.j;
    g.globalAlpha *= 0.28;
    for (var k = 0; k < 2; k++) { g.save(); g.translate((R() - 0.5) * 2 * j, (R() - 0.5) * 2 * j); g.beginPath(); build(g); g.fill(); g.restore(); }
    g.globalAlpha /= 0.28;
    g.strokeStyle = mix(col, '#6A5848', 0.22); g.globalAlpha *= 0.5; g.lineWidth = o.edge || 1.6; g.lineJoin = 'round'; g.beginPath(); build(g); g.stroke();
    g.restore();
    if (o.pen) { pen(g, o.pen, o.penA); g.beginPath(); build(g); g.stroke(); }
  }
  function softDot(g, x, y, r, col, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function paper(g, w, h, seed) {
    var R = rnd(seed), M = Math.max(w, h), i;
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    for (i = 0; i < 6; i++) softDot(g, R() * w, R() * h, (0.12 + R() * 0.2) * M, '#EFE3CB', 0.35 + R() * 0.2);
    for (i = 0; i < 4; i++) softDot(g, R() * w, R() * h, (0.08 + R() * 0.12) * M, '#FFFFFF', 0.4);
    for (i = 0; i < 260; i++) dot(g, R() * w, R() * h, 0.4 + R() * 0.8, 'rgba(160,135,100,' + (0.04 + R() * 0.07).toFixed(3) + ')');
  }
  function paperEdges(g, w, h) {
    var e = Math.min(w, h) * 0.07;
    [[0, 0, 0, e], [0, h, 0, h - e], [0, 0, e, 0], [w, 0, w - e, 0]].forEach(function (q) {
      var gr = g.createLinearGradient(q[0], q[1], q[2], q[3]);
      gr.addColorStop(0, 'rgba(214,192,154,0.24)'); gr.addColorStop(1, 'rgba(214,192,154,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  // --- sky & mood touches
  function skyWash(g, w, h, yb, M, R) {
    var gr = g.createLinearGradient(0, 0, 0, yb); gr.addColorStop(0, M.sky[0]); gr.addColorStop(1, M.sky[1]);
    g.save(); g.globalAlpha *= 0.85; g.fillStyle = gr; g.beginPath(); band(R, w, yb, 6, -yb - 20, 40)(g); g.fill(); g.restore();
    for (var i = 0; i < 3; i++) softDot(g, R() * w, R() * yb * 0.8, (0.08 + R() * 0.08) * w, '#FFFFFF', 0.35);   // lighter blooms
  }
  function cloudShape(R, x, y, s) {
    var p = [], n = 14;
    for (var i = 0; i < n; i++) {
      var a = Math.PI + i / (n - 1) * Math.PI, bump = 1 + 0.18 * Math.sin(i * 2.3 + R() * 2);
      p.push([x + Math.cos(a) * s * 1.1 * bump, y + Math.sin(a) * s * 0.55 * bump]);
    }
    p.push([x + s * 1.05, y + s * 0.18]); p.push([x - s * 1.05, y + s * 0.18]);
    return function (t) { smoothClosed(t, p); };
  }
  function sunWash(g, x, y, r, a) {
    g.save(); g.globalAlpha *= a == null ? 1 : a;
    softDot(g, x, y, r * 3, '#FFF1C2', 0.7);
    var R = rnd(7); wash(g, wobEll(R, x, y, r, r, 0.05, 14), WC.sun, 0.95, R, { j: 1.2 });
    g.strokeStyle = rgba('#EFC873', 0.45); g.lineWidth = Math.max(1.4, r * 0.1); g.lineCap = 'round';
    for (var i = 0; i < 10; i++) { var an = i * TAU / 10 + 0.2; g.beginPath(); g.moveTo(x + Math.cos(an) * r * 1.35, y + Math.sin(an) * r * 1.35); g.lineTo(x + Math.cos(an) * r * 1.7, y + Math.sin(an) * r * 1.7); g.stroke(); }
    g.restore();
  }
  function rainbowWash(g, x, y, r) {
    var cols = ['#F2B9B0', '#F5D5A8', '#F3EBB4', '#CFE3BA', '#BCD9EA', '#D5C9E8'], bw = r * 0.075;
    g.save(); g.globalAlpha *= 0.62; g.lineCap = 'round';
    cols.forEach(function (c, i) { g.strokeStyle = c; g.lineWidth = bw * 1.15; g.beginPath(); g.arc(x, y, r - i * bw, Math.PI * 1.04, Math.PI * 1.96); g.stroke(); });
    g.restore();
  }
  function moodSky(g, w, h, sd, M, R) {
    var yb = sd.horizon * h, sx = sd.sun[0] * w, sy = sd.sun[1] * h, r = Math.min(w, h) * 0.055;
    skyWash(g, w, h, yb + h * 0.06, M, R);
    if (M.rainbow) rainbowWash(g, w * (sd.sun[0] > 0.5 ? 0.3 : 0.7), yb + h * 0.05, Math.min(w * 0.42, yb * 1.6));
    if (M.sun) sunWash(g, sx, sy, r, M.sun);
    if (M.rain) {
      for (var i = 0; i < 4; i++) wash(g, cloudShape(R, w * (0.1 + i * 0.28 + R() * 0.06), h * (0.06 + R() * 0.06), Math.min(w, h) * (0.12 + R() * 0.05)), WC.rainCloud, 0.75, R, { j: 3 });
    } else {
      wash(g, cloudShape(R, w * (sd.sun[0] > 0.5 ? 0.3 : 0.62), h * 0.1, Math.min(w, h) * 0.08), '#FFFFFF', 0.85, R, { j: 2 });
    }
  }
  function moodOver(g, w, h, sd, M, R) {
    if (M.rain) {
      g.fillStyle = 'rgba(120,128,150,0.10)'; g.fillRect(0, 0, w, h);
      (sd.puddles || []).forEach(function (q) {
        var b = wobEll(R, q[0] * w, q[1] * h, q[2] * w, q[2] * w * 0.22, 0.12, 14);
        wash(g, b, '#BCD2DC', 0.8, R, { j: 1.5 });
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(q[0] * w - q[2] * w * 0.2, q[1] * h - 1, q[2] * w * 0.4, q[2] * w * 0.06, 0, Math.PI, TAU); g.stroke();
      });
    }
    if (M.rainbow) for (var i = 0; i < 5; i++) { var x = R() * w, y = R() * h * 0.6, s = Math.min(w, h) * 0.012; g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); starPath(g, x, y, s * 1.6, s * 0.45); g.fill(); }
    if (M.wind) {   // a couple of soft pencil wind swirls
      pen(g, 1.4, 0.35);
      [[0.18, 0.2], [0.7, 0.28]].forEach(function (q) { var x = q[0] * w, y = q[1] * h, s = Math.min(w, h) * 0.07; g.beginPath(); g.moveTo(x - s, y); g.bezierCurveTo(x - s * 0.3, y - s * 0.15, x + s * 0.3, y + s * 0.1, x + s * 0.7, y - s * 0.05); g.bezierCurveTo(x + s, y - s * 0.15, x + s * 0.9, y - s * 0.5, x + s * 0.65, y - s * 0.42); g.stroke(); });
    }
  }
  // --- painting helpers (sizes in px of the picture)
  function treeWash(g, R, x, by, H, lean, kind) {
    var tw = Math.max(5, H * 0.08), tx = x + H * 0.08 * (lean || 0);
    wash(g, function (t) { t.moveTo(x - tw * 0.7, by); t.quadraticCurveTo(x - tw * 0.4, by - H * 0.3, tx - tw * 0.4, by - H * 0.58); t.lineTo(tx + tw * 0.4, by - H * 0.58); t.quadraticCurveTo(x + tw * 0.4, by - H * 0.3, x + tw * 0.7, by); t.closePath(); }, WC.trunk, 0.9, R, { pen: 1.1, penA: 0.35 });
    var cx = tx + H * 0.05 * (lean || 0), cy = by - H * 0.68, rr = H * 0.34;
    wash(g, wobEll(R, cx, cy, rr * 1.05, rr * 0.92, 0.08, 16), WC.leafD, 0.75, R);
    wash(g, wobEll(R, cx - rr * 0.25, cy - rr * 0.2, rr * 0.7, rr * 0.6, 0.1, 14), WC.leaf, 0.8, R, { j: 1.5 });
    softDot(g, cx - rr * 0.35, cy - rr * 0.35, rr * 0.45, '#FFFFFF', 0.3);
    if (kind === 'fruit') for (var i = 0; i < 6; i++) { var a = R() * TAU, d = R() * rr * 0.75; wash(g, wobEll(R, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, H * 0.03, H * 0.03, 0.1, 8), WC.rose, 0.9, R, { j: 0.6 }); }
  }
  function bushes(g, R, w, y, n, s) {
    for (var i = 0; i < n; i++) { var x = (i + 0.5) / n * w + (R() - 0.5) * w / n * 0.5; wash(g, wobEll(R, x, y, s * (0.8 + R() * 0.5), s * (0.55 + R() * 0.25), 0.1, 14), i % 2 ? WC.hedge : WC.hedgeD, 0.6, R); }
  }
  function grassTufts(g, R, w, y0, y1, n, s) {
    pen(g, Math.max(1, s * 0.08), 0.3);
    for (var i = 0; i < n; i++) {
      var x = R() * w, y = y0 + R() * (y1 - y0);
      g.beginPath(); g.moveTo(x - s * 0.3, y); g.quadraticCurveTo(x - s * 0.3, y - s * 0.5, x - s * 0.55, y - s * 0.8); g.moveTo(x, y); g.lineTo(x + s * 0.05, y - s); g.moveTo(x + s * 0.3, y); g.quadraticCurveTo(x + s * 0.35, y - s * 0.5, x + s * 0.6, y - s * 0.7); g.stroke();
    }
  }
  function flowerDabs(g, R, x0, y0, x1, y1, n, s, cols) {
    for (var i = 0; i < n; i++) {
      var x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), c = cols[i % cols.length];
      pen(g, 1, 0.3); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y + s * 1.4); g.stroke();
      wash(g, wobEll(R, x, y, s * (0.8 + R() * 0.4), s * (0.7 + R() * 0.3), 0.15, 8), c, 0.9, R, { j: 0.6, edge: 1 });
    }
  }
  function steps(g, R, pts, s) { pts.forEach(function (p) { wash(g, wobEll(R, p[0], p[1], s * (p[2] || 1), s * 0.5 * (p[2] || 1), 0.1, 12), WC.stone, 0.95, R, { pen: 1, penA: 0.3 }); }); }

  // Each scene: front(g, w, h, M, R) paints the cached picture; horizon (fraction) = where the sky wash ends, sun = [x, y]
  // fractions, puddles = [x, y, r] fractions (rain), busy(w, h) = boxes slots should avoid, live(g, w, h, t, al, M) optional.
  var SCENE = {};
  // farm washes (calm, light: the answer colours of the pieces must pop)
  WC.barn = '#EBC9BE'; WC.barnD = '#D9AEA2'; WC.trim = '#F8F0E2'; WC.straw = '#EFDCA4'; WC.strawD = '#D9C080'; WC.dirt = '#E6D3B4';
  WC.furrow = '#E4D0B0'; WC.furrowD = '#CFB48E'; WC.hill = '#DCE6C0'; WC.hill2 = '#E8E8C4'; WC.rail = '#E2CCA6'; WC.tin = '#D8D4CC';
  WC.cabbage = '#C6DBA8'; WC.shirt = '#C9D3E6'; WC.patch = '#EBC6C8';
  function hills(g, R, w, y, cols) { (cols || [WC.hill2, WC.hill]).forEach(function (c, i) { wash(g, band(R, w, y + i * w * 0.012, 10 - i * 4, w, 70 - i * 20), c, 0.75, R); }); }
  function railFence(g, R, w, y, hgt, step) {   // a two-rail farm fence across the picture
    step = step || hgt * 1.6;
    for (var x = step * 0.3; x < w + step; x += step) wash(g, function (t) { rrect(t, x - hgt * 0.07, y - hgt, hgt * 0.14, hgt * 1.05, 2); }, WC.rail, 0.95, R, { j: 0.6, pen: 0.9, penA: 0.35 });
    [0.25, 0.62].forEach(function (f) { wash(g, function (t) { t.rect(-5, y - hgt + hgt * f, w + 10, hgt * 0.13); }, WC.rail, 0.95, R, { j: 0.6, pen: 0.9, penA: 0.35 }); });
  }
  function strawBits(g, R, x0, y0, x1, y1, n) {
    g.strokeStyle = rgba(WC.strawD, 0.85); g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
    for (var i = 0; i < n; i++) { var x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), a = (R() - 0.5) * 1.2, l = 4 + R() * 7; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
    g.stroke();
  }
  function hayBale(g, R, x, y, s) {   // a round-ish hay bale, front view
    wash(g, function (t) { rrect(t, x - s, y - s * 0.75, s * 2, s * 0.75, s * 0.25); }, WC.straw, 0.95, R, { pen: 1, penA: 0.35 });
    pen(g, 1, 0.25); g.beginPath(); for (var i = 1; i < 4; i++) { g.moveTo(x - s + i * s * 0.5, y - s * 0.7); g.lineTo(x - s + i * s * 0.5, y - 2); } g.stroke();
  }

  SCENE.yard = {
    horizon: 0.36, sun: [0.84, 0.14], puddles: [[0.52, 0.9, 0.08], [0.3, 0.94, 0.05]],
    front: function (g, w, h, M, R) {
      hills(g, R, w, h * 0.32);
      treeWash(g, R, w * 0.9, h * 0.46, h * 0.38, M.wind ? 1 : 0.2, 'fruit');
      treeWash(g, R, w * 0.06, h * 0.44, h * 0.3, M.wind ? 1 : 0);
      wash(g, band(R, w, h * 0.42, 4, h), WC.lawn, 0.85, R);
      railFence(g, R, w, h * 0.47, h * 0.1, h * 0.17);
      // the packed-earth yard
      wash(g, wobEll(R, w * 0.52, h * 0.8, w * 0.42, h * 0.2, 0.05, 20), WC.dirt, 0.9, R, { pen: 1, penA: 0.22 });
      wash(g, function (t) { t.moveTo(w * 0.42, h * 0.66); t.bezierCurveTo(w * 0.46, h * 0.58, w * 0.48, h * 0.52, w * 0.53, h * 0.5); t.bezierCurveTo(w * 0.58, h * 0.48, w * 0.65, h * 0.49, w * 0.65, h * 0.53); t.bezierCurveTo(w * 0.65, h * 0.58, w * 0.62, h * 0.62, w * 0.66, h * 0.66); t.closePath(); }, WC.dirt, 0.9, R);
      // the stone well (left): a round stone wall, two posts, a little shingle roof, a rope and a pail
      var wx = w * 0.17, wy = h * 0.74, wr = h * 0.13;
      pen(g, 3, 0.4); g.strokeStyle = rgba(WC.woodD, 0.95); g.beginPath(); g.moveTo(wx - wr * 0.8, wy - wr * 0.3); g.lineTo(wx - wr * 0.8, wy - wr * 2.1); g.moveTo(wx + wr * 0.8, wy - wr * 0.3); g.lineTo(wx + wr * 0.8, wy - wr * 2.1); g.stroke();
      wash(g, wobPoly(R, [[wx - wr * 1.25, wy - wr * 1.95], [wx, wy - wr * 2.6], [wx + wr * 1.25, wy - wr * 1.95]], 1), WC.roof, 0.9, R, { pen: 1.1, penA: 0.4 });
      pen(g, 1.2, 0.5); g.beginPath(); g.moveTo(wx, wy - wr * 2.05); g.lineTo(wx, wy - wr * 1.05); g.stroke();
      wash(g, function (t) { rpoly(t, [[wx - wr * 0.2, wy - wr * 1.1], [wx + wr * 0.2, wy - wr * 1.1], [wx + wr * 0.15, wy - wr * 0.82], [wx - wr * 0.15, wy - wr * 0.82]], 2); }, WC.tin, 0.95, R, { pen: 0.9, penA: 0.4 });
      wash(g, function (t) { t.moveTo(wx - wr, wy - wr * 0.45); t.lineTo(wx - wr, wy + wr * 0.1); t.quadraticCurveTo(wx, wy + wr * 0.45, wx + wr, wy + wr * 0.1); t.lineTo(wx + wr, wy - wr * 0.45); t.quadraticCurveTo(wx, wy - wr * 0.15, wx - wr, wy - wr * 0.45); t.closePath(); }, WC.stone, 0.95, R, { pen: 1.1, penA: 0.4 });
      wash(g, function (t) { ell(t, wx, wy - wr * 0.45, wr, wr * 0.28, 0); }, WC.stoneD, 0.95, R, { pen: 1, penA: 0.4 });
      wash(g, function (t) { ell(t, wx, wy - wr * 0.43, wr * 0.8, wr * 0.18, 0); }, '#A9B8BC', 0.8, R, { j: 0.5 });
      pen(g, 1, 0.3); for (var i = 0; i < 5; i++) { var sx = wx - wr * 0.8 + i * wr * 0.4; g.beginPath(); g.moveTo(sx, wy - wr * 0.3 + Math.abs(i - 2) * 1.5); g.lineTo(sx + wr * 0.05, wy + wr * 0.15 - Math.abs(i - 2) * 1.5); g.stroke(); }
      // two flower tubs (half barrels) with soft flower dabs
      [[0.76, 0.66, 1], [0.9, 0.74, 0.85]].forEach(function (q) {
        var x = w * q[0], y = h * q[1], s = h * 0.07 * q[2];
        wash(g, wobEll(R, x, y - s * 0.9, s * 1.05, s * 0.55, 0.15, 10), WC.leafD, 0.85, R);
        flowerDabs(g, R, x - s * 0.8, y - s * 1.3, x + s * 0.8, y - s * 0.7, 6, h * 0.016, [WC.rose, '#FFFFFF', WC.butter, WC.lilac]);
        wash(g, function (t) { rpoly(t, [[x - s, y - s * 0.55], [x + s, y - s * 0.55], [x + s * 0.82, y + s * 0.4], [x - s * 0.82, y + s * 0.4]], 3); }, WC.wood, 0.95, R, { pen: 1, penA: 0.4 });
        pen(g, 1.6, 0.35); g.beginPath(); g.moveTo(x - s * 0.95, y - s * 0.3); g.lineTo(x + s * 0.95, y - s * 0.3); g.moveTo(x - s * 0.86, y + s * 0.18); g.lineTo(x + s * 0.86, y + s * 0.18); g.stroke();
      });
      grassTufts(g, R, w, h * 0.5, h, 12, h * 0.035);
      strawBits(g, R, w * 0.3, h * 0.72, w * 0.7, h * 0.95, 14);
    },
    busy: function (w, h) { var wr = h * 0.13; return [{ x: w * 0.17 - wr * 1.3, y: h * 0.74 - wr * 2.6, w: wr * 2.6, h: wr * 2.95 }, { x: w * 0.69, y: h * 0.56, w: w * 0.29, h: h * 0.24 }]; }
  };
  SCENE.barn = {
    horizon: 0.16, sun: [0.12, 0.07], puddles: [[0.3, 0.95, 0.07], [0.75, 0.96, 0.05]],
    front: function (g, w, h, M, R) {
      var y0 = h * 0.13, y1 = h * 0.86;
      // the wall of vertical boards (a soft faded barn red, much paler than the answer red)
      wash(g, function (t) { t.rect(-5, y0, w + 10, y1 - y0); }, WC.barn, 0.9, R, { j: 1 });
      pen(g, 1.1, 0.25);
      for (var x = w * 0.06; x < w; x += w * 0.06) { g.beginPath(); g.moveTo(x + (R() - 0.5) * 2, y0); g.lineTo(x + (R() - 0.5) * 2, y1); g.stroke(); }
      for (var i = 0; i < 16; i++) dot(g, R() * w, y0 + R() * (y1 - y0), 1.3, rgba(WC.barnD, 0.8));
      // the roof eaves
      wash(g, wobPoly(R, [[-6, h * 0.06], [w + 6, h * 0.06], [w + 6, y0 + h * 0.02], [-6, y0 + h * 0.02]], 1.5), '#CDB9B0', 0.85, R, { pen: 1.2, penA: 0.35 });
      pen(g, 1, 0.22); for (x = 0; x < w; x += h * 0.05) { g.beginPath(); g.moveTo(x, h * 0.08); g.lineTo(x + h * 0.025, y0 + h * 0.015); g.stroke(); }
      // the big double doors with white X braces (centre right) and a hayloft hatch above them
      var dx = w * 0.5, dw = w * 0.36, dy = h * 0.38;
      wash(g, function (t) { t.rect(dx - 6, dy - 6, dw + 12, y1 - dy + 6); }, WC.trim, 0.95, R, { pen: 1.2, penA: 0.4 });
      wash(g, function (t) { t.rect(dx, dy, dw, y1 - dy); }, WC.barnD, 0.92, R, { j: 1 });
      [dx, dx + dw / 2].forEach(function (ox) {
        pen(g, 4.2, 0.08); g.strokeStyle = rgba(WC.trim, 0.98); g.lineWidth = Math.max(3, w * 0.007);
        g.beginPath(); g.rect(ox + 4, dy + 4, dw / 2 - 8, y1 - dy - 8); g.moveTo(ox + 6, dy + 6); g.lineTo(ox + dw / 2 - 6, y1 - 6); g.moveTo(ox + dw / 2 - 6, dy + 6); g.lineTo(ox + 6, y1 - 6); g.stroke();
      });
      pen(g, 1, 0.35); g.beginPath(); g.moveTo(dx + dw / 2, dy); g.lineTo(dx + dw / 2, y1); g.stroke();
      var hx = dx + dw / 2, hy = h * 0.2, hw = dw * 0.32;
      wash(g, function (t) { rrect(t, hx - hw / 2 - 5, hy - 5, hw + 10, h * 0.13 + 10, 3); }, WC.trim, 0.95, R, { pen: 1, penA: 0.4 });
      wash(g, function (t) { t.rect(hx - hw / 2, hy, hw, h * 0.13); }, '#B89A8E', 0.85, R);
      wash(g, wobPoly(R, [[hx - hw / 2, hy + h * 0.13], [hx - hw * 0.3, hy + h * 0.07], [hx, hy + h * 0.085], [hx + hw * 0.32, hy + h * 0.065], [hx + hw / 2, hy + h * 0.13]], 1, 10), WC.straw, 0.95, R, { pen: 0.8, penA: 0.3 });
      // a window with four panes (left) and a little flower box
      var wx = w * 0.1, wy = h * 0.32, ww = w * 0.2, wh = h * 0.24;
      wash(g, function (t) { rrect(t, wx - 6, wy - 6, ww + 12, wh + 12, 3); }, WC.trim, 0.95, R, { pen: 1.2, penA: 0.4 });
      wash(g, function (t) { t.rect(wx, wy, ww, wh); }, M.rain ? '#F2E2BE' : WC.glass, 0.95, R, { j: 1 });
      softDot(g, wx + ww * 0.3, wy + wh * 0.3, ww * 0.35, '#FFFFFF', 0.6);
      pen(g, 3, 0.4); g.strokeStyle = rgba(WC.trim, 0.98); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
      wash(g, function (t) { rrect(t, wx - 8, wy + wh + 8, ww + 16, h * 0.055, 3); }, WC.woodD, 0.95, R, { pen: 1.1, penA: 0.4 });
      flowerDabs(g, R, wx, wy + wh - h * 0.005, wx + ww, wy + wh + h * 0.02, 7, h * 0.02, [WC.butter, '#FFFFFF', WC.lilac]);
      // a lantern hook by the door
      pen(g, 1.2, 0.45); g.beginPath(); g.moveTo(dx - w * 0.04, dy + h * 0.04); g.lineTo(dx - w * 0.04, dy + h * 0.08); g.stroke();
      wash(g, function (t) { rrect(t, dx - w * 0.04 - h * 0.018, dy + h * 0.08, h * 0.036, h * 0.05, 3); }, '#F4E2B0', 0.95, R, { pen: 0.9, penA: 0.45 });
      // the ground strip: grass, two hay bales by the wall and a pitchfork leaning on one
      wash(g, band(R, w, y1, 3, h), WC.lawn, 0.9, R);
      hayBale(g, R, w * 0.38, y1 + h * 0.02, h * 0.07); hayBale(g, R, w * 0.94, y1 + h * 0.015, h * 0.06);
      grassTufts(g, R, w, y1 + h * 0.03, h, 10, h * 0.035);
      strawBits(g, R, w * 0.5, y1 - h * 0.01, w * 0.86, y1 + h * 0.06, 10);
    },
    busy: function (w, h) { return [{ x: w * 0.1 - 8, y: h * 0.32 + h * 0.2, w: w * 0.2 + 16, h: h * 0.12 }, { x: w * 0.38 - h * 0.08, y: h * 0.78, w: h * 0.16, h: h * 0.1 }, { x: w * 0.68 - w * 0.06, y: h * 0.13, w: w * 0.12, h: h * 0.22 }]; }
  };
  SCENE.henhouse = {
    horizon: 0.4, sun: [0.86, 0.13], puddles: [[0.62, 0.92, 0.07], [0.9, 0.95, 0.05]],
    front: function (g, w, h, M, R) {
      hills(g, R, w, h * 0.36);
      treeWash(g, R, w * 0.92, h * 0.5, h * 0.34, M.wind ? 1 : 0.1);
      wash(g, band(R, w, h * 0.46, 4, h), WC.lawn, 0.85, R);
      railFence(g, R, w, h * 0.52, h * 0.09, h * 0.15);
      // the hen house (left): a little wooden house on short legs, a tin roof, an arched door, a ramp
      var x0 = w * 0.06, x1 = w * 0.42, yb = h * 0.68, yt = h * 0.36, peak = h * 0.2;
      pen(g, 3, 0.4); g.strokeStyle = rgba(WC.woodD, 0.95); g.beginPath(); g.moveTo(x0 + 10, yb); g.lineTo(x0 + 10, yb + h * 0.08); g.moveTo(x1 - 10, yb); g.lineTo(x1 - 10, yb + h * 0.08); g.stroke();
      wash(g, wobPoly(R, [[x0, yt], [x1, yt], [x1, yb], [x0, yb]], 1.2), WC.wood, 0.95, R, { pen: 1.2, penA: 0.4 });
      pen(g, 1, 0.25); for (var y = yt + h * 0.045; y < yb; y += h * 0.045) { g.beginPath(); g.moveTo(x0 + 2, y); g.lineTo(x1 - 2, y); g.stroke(); }
      wash(g, wobPoly(R, [[x0 - h * 0.04, yt + h * 0.01], [(x0 + x1) / 2, peak], [x1 + h * 0.04, yt + h * 0.01]], 1.2), '#D7C7BE', 0.92, R, { pen: 1.2, penA: 0.4 });
      pen(g, 1, 0.3); for (var k = 1; k < 7; k++) { var fx = x0 + (x1 - x0) * k / 7; g.beginPath(); g.moveTo((x0 + x1) / 2 + (fx - (x0 + x1) / 2) * 0.15, peak + h * 0.02); g.lineTo(fx, yt); g.stroke(); }
      var dxc = (x0 + x1) / 2 + w * 0.05, dwd = w * 0.08, dtop = yt + h * 0.12;
      wash(g, function (t) { t.moveTo(dxc - dwd / 2, yb); t.lineTo(dxc - dwd / 2, dtop + dwd / 2); t.arc(dxc, dtop + dwd / 2, dwd / 2, Math.PI, TAU); t.lineTo(dxc + dwd / 2, yb); t.closePath(); }, '#8E7A6C', 0.85, R, { pen: 1, penA: 0.4 });
      wash(g, function (t) { t.moveTo(dxc - dwd * 0.45, yb); t.lineTo(dxc + dwd * 0.45, yb); t.lineTo(dxc + dwd * 1.6, h * 0.86); t.lineTo(dxc + dwd * 0.4, h * 0.88); t.closePath(); }, WC.woodD, 0.95, R, { pen: 1, penA: 0.4 });
      pen(g, 1.4, 0.35); for (k = 1; k < 5; k++) { var u = k / 5; g.beginPath(); g.moveTo(dxc - dwd * 0.45 + (dwd * 0.85) * u, yb + (h * 0.88 - yb) * u); g.lineTo(dxc + dwd * 0.45 + dwd * 1.15 * u, yb + (h * 0.86 - yb) * u); g.stroke(); }
      // a round window
      wash(g, function (t) { circ(t, x0 + (x1 - x0) * 0.24, yt + h * 0.1, h * 0.045); }, WC.trim, 0.95, R, { pen: 1, penA: 0.4 });
      wash(g, function (t) { circ(t, x0 + (x1 - x0) * 0.24, yt + h * 0.1, h * 0.032); }, M.rain ? '#F2E2BE' : WC.glass, 0.95, R, { j: 0.5 });
      // the nest boxes (right): an open shelf of three cubbies with straw nests (no eggs: the pieces are)
      var nx = w * 0.56, ny = h * 0.5, nw = w * 0.36, nh = h * 0.2, cw = nw / 3;
      wash(g, wobPoly(R, [[nx, ny], [nx + nw, ny], [nx + nw, ny + nh], [nx, ny + nh]], 1), WC.woodD, 0.95, R, { pen: 1.2, penA: 0.4 });
      wash(g, wobPoly(R, [[nx - h * 0.02, ny - h * 0.05], [nx + nw + h * 0.02, ny - h * 0.05], [nx + nw + h * 0.02, ny], [nx - h * 0.02, ny]], 1), '#D7C7BE', 0.95, R, { pen: 1, penA: 0.4 });
      for (k = 0; k < 3; k++) {
        var cx = nx + cw * (k + 0.5);
        wash(g, function (t) { rrect(t, cx - cw * 0.4, ny + nh * 0.12, cw * 0.8, nh * 0.76, 4); }, '#A99484', 0.8, R);
        wash(g, wobEll(R, cx, ny + nh * 0.78, cw * 0.38, nh * 0.2, 0.2, 12), WC.straw, 0.95, R, { pen: 0.9, penA: 0.3 });
        strawBits(g, R, cx - cw * 0.35, ny + nh * 0.66, cx + cw * 0.3, ny + nh * 0.9, 6);
      }
      pen(g, 3, 0.4); g.strokeStyle = rgba(WC.woodD, 0.95); g.beginPath(); g.moveTo(nx + 8, ny + nh); g.lineTo(nx + 8, h * 0.84); g.moveTo(nx + nw - 8, ny + nh); g.lineTo(nx + nw - 8, h * 0.84); g.stroke();
      // straw all over the ground
      wash(g, wobEll(R, w * 0.5, h * 0.9, w * 0.48, h * 0.08, 0.06, 18), WC.straw, 0.6, R);
      strawBits(g, R, w * 0.04, h * 0.82, w * 0.96, h * 0.99, 30);
      grassTufts(g, R, w, h * 0.55, h * 0.78, 8, h * 0.03);
    },
    busy: function (w, h) { return [{ x: w * 0.06 - h * 0.04, y: h * 0.2, w: w * 0.36 + h * 0.08, h: h * 0.16 }, { x: w * 0.56, y: h * 0.45, w: w * 0.36, h: h * 0.06 }]; }
  };
  SCENE.meadow = {
    horizon: 0.3, sun: [0.86, 0.12], puddles: [[0.12, 0.93, 0.05]], ripples: [[0.4, 0.62], [0.62, 0.72]],
    front: function (g, w, h, M, R) {
      hills(g, R, w, h * 0.27);
      treeWash(g, R, w * 0.08, h * 0.5, h * 0.42, M.wind ? 1 : 0.1);
      wash(g, band(R, w, h * 0.36, 4, h), WC.lawn, 0.85, R);
      railFence(g, R, w, h * 0.44, h * 0.1, h * 0.16);
      // the pond (centre right)
      var px = w * 0.6, py = h * 0.7, rx = Math.min(w * 0.3, h * 0.55), ry = h * 0.16;
      wash(g, wobEll(R, px, py + ry * 0.15, rx * 1.08, ry * 1.2, 0.04, 22), WC.lawnD, 0.7, R);
      var pond = wobEll(R, px, py, rx, ry, 0.03, 22);
      wash(g, pond, WC.water, 0.95, R, { pen: 1.2, penA: 0.35 });
      g.save(); g.beginPath(); pond(g); g.clip();
      var wg = g.createLinearGradient(0, py - ry, 0, py + ry); wg.addColorStop(0, 'rgba(255,255,255,0.35)'); wg.addColorStop(1, rgba(WC.waterD, 0.6));
      g.fillStyle = wg; g.fillRect(px - rx, py - ry, rx * 2, ry * 2);
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.lineCap = 'round';
      for (var i = 0; i < 3; i++) { var lx = px - rx * 0.5 + R() * rx, ly = py - ry * 0.4 + i * ry * 0.3; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + rx * 0.25, ly); g.stroke(); }
      g.restore();
      [[-0.5, 0.2, 0.07], [0.4, -0.3, 0.06], [0.55, 0.35, 0.065]].forEach(function (q) {
        var lx = px + q[0] * rx, ly = py + q[1] * ry, lr = h * q[2];
        wash(g, function (t) { t.moveTo(lx, ly); t.ellipse(lx, ly, lr, lr * 0.42, 0, 0.35, TAU - 0.15); t.closePath(); }, WC.leafD, 0.9, R, { j: 0.8, pen: 0.9, penA: 0.3 });
      });
      for (var k = 0; k < 5; k++) {   // reeds at the pond's right end
        var x = px + rx * 0.92 + (k - 2) * h * 0.022, top = h * (0.5 + R() * 0.08), lean = (M.wind ? 0.06 : 0.02) * (k % 2 ? 1 : -0.4);
        pen(g, 2.2, 0.5); g.strokeStyle = rgba('#A9BC86', 0.95); g.beginPath(); g.moveTo(x, py + ry * 0.4); g.quadraticCurveTo(x, (top + py) / 2, x + lean * h, top); g.stroke();
        if (k % 2) wash(g, function (t) { rrect(t, x + lean * h - h * 0.011, top + h * 0.02, h * 0.022, h * 0.06, h * 0.011); }, '#C8A27E', 0.95, R, { j: 0.5, pen: 0.8, penA: 0.35 });
      }
      // wildflowers in the grass
      flowerDabs(g, R, w * 0.04, h * 0.62, w * 0.36, h * 0.95, 14, h * 0.014, [WC.butter, '#FFFFFF', WC.lilac, WC.rose]);
      grassTufts(g, R, w, h * 0.5, h, 16, h * 0.035);
    },
    live: function (g, w, h, t, al, M) {   // a few soft rings on the pond
      var px = w * 0.6, py = h * 0.7, rx = Math.min(w * 0.3, h * 0.55), ry = h * 0.16;
      for (var i = 0; i < (M.rain ? 6 : 3); i++) {
        var q = t * (M.rain ? 0.9 : 0.35) * (1 + al) + i * 0.37, p = q - Math.floor(q), hs = hashS('p' + i + ':' + Math.floor(q));
        var x = px + ((hs % 1000) / 1000 - 0.5) * rx * 1.3, y = py + (((hs >>> 10) % 1000) / 1000 - 0.5) * ry * 1.1;
        g.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 1.6; g.beginPath(); ell(g, x, y, 3 + p * h * 0.05, 1 + p * h * 0.012, 0); g.stroke();
      }
    },
    busy: function (w, h) { return [{ x: 0, y: h * 0.12, w: w * 0.16, h: h * 0.38 }, { x: w * 0.6 + Math.min(w * 0.3, h * 0.55) * 0.8, y: h * 0.48, w: h * 0.12, h: h * 0.3 }]; }
  };
  SCENE.field = {
    horizon: 0.34, sun: [0.5, 0.1], puddles: [[0.3, 0.93, 0.07], [0.72, 0.95, 0.06]],
    front: function (g, w, h, M, R) {
      hills(g, R, w, h * 0.3, [WC.hill2, '#E4E2B8']);
      treeWash(g, R, w * 0.95, h * 0.42, h * 0.3, M.wind ? 1 : 0);
      wash(g, band(R, w, h * 0.38, 4, h), WC.lawn, 0.85, R);
      // the vegetable field: furrows running into the distance (perspective), leafy veggie rows on top
      var vx = w * 0.5, vy = h * 0.4, rows = 7;
      wash(g, function (t) { t.moveTo(-w * 0.3, h + 4); t.lineTo(w * 0.04, vy + h * 0.02); t.lineTo(w * 0.96, vy + h * 0.02); t.lineTo(w * 1.3, h + 4); t.closePath(); }, WC.furrow, 0.9, R, { pen: 1, penA: 0.25 });
      for (var i = 0; i <= rows; i++) {
        var bx = -w * 0.3 + (w * 1.6) * i / rows, tx = w * 0.04 + (w * 0.92) * i / rows;
        pen(g, 2, 0.22); g.strokeStyle = rgba(WC.furrowD, 0.9); g.beginPath(); g.moveTo(tx, vy + h * 0.02); g.lineTo(bx, h + 4); g.stroke();
        if (i === rows) break;
        for (var j = 0; j < 8; j++) {   // the veggie row between two furrow lines
          var u = Math.pow((j + 0.5) / 8, 1.35), x = (tx + (w * 0.92) / rows / 2) + ((bx + w * 1.6 / rows / 2) - (tx + (w * 0.92) / rows / 2)) * u, y = vy + h * 0.02 + (h - vy) * u, s = h * (0.016 + 0.036 * u);
          if ((i + j) % 2) wash(g, wobEll(R, x, y - s * 0.4, s, s * 0.7, 0.2, 9), WC.cabbage, 0.9, R, { j: 0.6, pen: 0.8, penA: 0.25 });
          else { pen(g, Math.max(1, s * 0.25), 0.4); g.strokeStyle = rgba('#A9C48C', 0.95); g.beginPath(); g.moveTo(x, y); g.lineTo(x - s * 0.5, y - s * 1.2); g.moveTo(x, y); g.lineTo(x, y - s * 1.4); g.moveTo(x, y); g.lineTo(x + s * 0.5, y - s * 1.2); g.stroke(); wash(g, wobEll(R, x, y + s * 0.15, s * 0.35, s * 0.2, 0.1, 8), '#F2CDA4', 0.9, R, { j: 0.3 }); }
        }
      }
      // the friendly scarecrow (right): a pole, a cross arm, a patched shirt, a straw hat, a smile
      var sx = w * 0.8, sg = h * 0.8, sh = h * 0.56, hy = sg - sh;
      pen(g, 3.2, 0.4); g.strokeStyle = rgba(WC.woodD, 0.95); g.beginPath(); g.moveTo(sx, sg); g.lineTo(sx, hy + sh * 0.12); g.moveTo(sx - sh * 0.36, hy + sh * 0.36); g.lineTo(sx + sh * 0.36, hy + sh * 0.36); g.stroke();
      wash(g, function (t) { rpoly(t, [[sx - sh * 0.36, hy + sh * 0.3], [sx + sh * 0.36, hy + sh * 0.3], [sx + sh * 0.34, hy + sh * 0.42], [sx + sh * 0.14, hy + sh * 0.42], [sx + sh * 0.16, hy + sh * 0.72], [sx - sh * 0.16, hy + sh * 0.72], [sx - sh * 0.14, hy + sh * 0.42], [sx - sh * 0.34, hy + sh * 0.42]], 4); }, WC.shirt, 0.95, R, { pen: 1.2, penA: 0.4 });
      wash(g, function (t) { rrect(t, sx + sh * 0.02, hy + sh * 0.5, sh * 0.09, sh * 0.09, 2); }, WC.patch, 0.95, R, { pen: 0.8, penA: 0.4 });
      pen(g, 1, 0.4); g.beginPath(); g.moveTo(sx, hy + sh * 0.32); g.lineTo(sx, hy + sh * 0.7); g.stroke();
      [[-1, 0.36], [1, 0.36]].forEach(function (q) { strawBits(g, R, sx + q[0] * sh * 0.4 - 4, hy + sh * 0.33, sx + q[0] * sh * 0.4 + 4, hy + sh * 0.42, 5); });
      strawBits(g, R, sx - sh * 0.1, hy + sh * 0.7, sx + sh * 0.1, hy + sh * 0.78, 6);
      wash(g, wobEll(R, sx, hy + sh * 0.2, sh * 0.11, sh * 0.12, 0.05, 12), '#F4E6C8', 0.95, R, { pen: 1.1, penA: 0.45 });
      wash(g, function (t) { ell(t, sx, hy + sh * 0.1, sh * 0.2, sh * 0.04, 0); }, WC.straw, 0.95, R, { pen: 1, penA: 0.4 });
      wash(g, function (t) { rpoly(t, [[sx - sh * 0.09, hy + sh * 0.1], [sx - sh * 0.07, hy - sh * 0.01], [sx + sh * 0.07, hy - sh * 0.01], [sx + sh * 0.09, hy + sh * 0.1]], 4); }, WC.straw, 0.95, R, { pen: 1, penA: 0.4 });
      g.fillStyle = rgba('#C9A3B8', 0.85); g.fillRect(sx - sh * 0.085, hy + sh * 0.065, sh * 0.17, sh * 0.025);
      dot(g, sx - sh * 0.04, hy + sh * 0.19, Math.max(1.4, sh * 0.012), rgba(PEN, 0.8)); dot(g, sx + sh * 0.04, hy + sh * 0.19, Math.max(1.4, sh * 0.012), rgba(PEN, 0.8));
      pen(g, 1.4, 0.7); g.beginPath(); g.moveTo(sx - sh * 0.045, hy + sh * 0.235); g.quadraticCurveTo(sx, hy + sh * 0.27, sx + sh * 0.045, hy + sh * 0.235); g.stroke();
      dot(g, sx - sh * 0.07, hy + sh * 0.23, sh * 0.014, rgba(WC.rose, 0.9)); dot(g, sx + sh * 0.07, hy + sh * 0.23, sh * 0.014, rgba(WC.rose, 0.9));
      grassTufts(g, R, w, h * 0.4, h * 0.5, 8, h * 0.03);
    },
    busy: function (w, h) { var sh = h * 0.56, hy = h * 0.8 - sh; return [{ x: w * 0.8 - sh * 0.38, y: hy - 4, w: sh * 0.76, h: sh * 0.8 }]; }
  };
  SCENE.fence = {
    horizon: 0.5, sun: [0.86, 0.22], puddles: [[0.25, 0.92, 0.07], [0.68, 0.9, 0.06]],
    front: function (g, w, h, M, R) {
      treeWash(g, R, w * 0.12, h * 0.52, h * 0.36, M.wind ? 1 : 0);
      treeWash(g, R, w * 0.6, h * 0.5, h * 0.3, M.wind ? 1 : 0.1);
      wash(g, band(R, w, h * 0.66, 3, h), WC.lawn, 0.85, R);
      // tall muted hollyhocks behind the fence
      [0.3, 0.36, 0.8, 0.86].forEach(function (fx, k) { var x = w * fx, y0 = h * (0.4 + (k % 2) * 0.05); pen(g, 1.4, 0.35); g.beginPath(); g.moveTo(x, h * 0.66); g.lineTo(x, y0); g.stroke(); for (var j = 0; j < 4; j++) wash(g, wobEll(R, x + (j % 2 ? 3 : -3), y0 + j * h * 0.045, h * 0.022, h * 0.02, 0.15, 8), k < 2 ? WC.rose : WC.lilac, 0.9, R, { j: 0.6 }); });
      // the picket fence
      var fy0 = h * 0.44, fy1 = h * 0.74, pw = Math.max(10, h * 0.042), gap = pw * 0.75;
      for (var x = -pw * 0.3; x < w + pw; x += pw + gap) {
        wash(g, function (t) { rpoly(t, [[x, fy0 + pw * 0.6], [x + pw / 2, fy0], [x + pw, fy0 + pw * 0.6], [x + pw, fy1], [x, fy1]], [2, 3, 2, 1, 1]); }, WC.fence, 0.95, R, { j: 0.8, pen: 1, penA: 0.38 });
      }
      [0.52, 0.67].forEach(function (f) { wash(g, function (t) { t.rect(-5, h * f, w + 10, h * 0.035); }, WC.fence, 0.95, R, { j: 0.8, pen: 1, penA: 0.38 }); });
      g.fillStyle = 'rgba(150,130,100,0.12)'; g.fillRect(0, fy1 - 2, w, h * 0.03);
      flowerDabs(g, R, w * 0.02, h * 0.72, w * 0.98, h * 0.77, 16, h * 0.016, [WC.butter, '#FFFFFF', WC.rose, WC.lilac]);
      steps(g, R, [[w * 0.44, h * 0.9, 1.1], [w * 0.52, h * 0.8, 0.8]], h * 0.05);
      grassTufts(g, R, w, h * 0.78, h, 12, h * 0.035);
    },
    live: function (g, w, h, t, al) { bunting(g, -w * 0.02, h * 0.035, w * 1.04, h * 0.06, h, t, al); },
    busy: function (w, h) { return [{ x: 0, y: 0, w: w, h: h * 0.1 }]; }
  };

  function sceneFront(g, scene, mi, w, h) {
    var sd = SCENE[scene], M = MOOD[mi], seed = hashS(scene);
    paper(g, w, h, seed);
    moodSky(g, w, h, sd, M, rnd(seed + 11 + mi * 7));
    g.save(); sd.front(g, w, h, M, rnd(seed + 3)); g.restore();
    moodOver(g, w, h, sd, M, rnd(seed + 29 + mi));
    paperEdges(g, w, h);
  }
  function sceneLive(g, scene, mi, w, h, t, al) {
    var sd = SCENE[scene], M = MOOD[mi], sp = 1 + 2.5 * al, i, m = Math.min(w, h);
    // one soft cloud drifting across the sky band
    if (!M.rain) {
      var cx = ((t * 0.012 * sp + 0.15) % 1.3) * (w + m * 0.5) - m * 0.25, cy = sd.horizon * h * 0.45;
      g.save(); g.globalAlpha *= 0.55 * Math.min(1, Math.sin(Math.min(1, Math.max(0, cx / w)) * Math.PI) * 3);
      softDot(g, cx, cy, m * 0.07, '#FFFFFF', 0.9); softDot(g, cx + m * 0.06, cy + m * 0.01, m * 0.055, '#FFFFFF', 0.9); softDot(g, cx - m * 0.06, cy + m * 0.015, m * 0.05, '#FFFFFF', 0.9);
      g.restore();
    }
    if (sd.live) { g.save(); sd.live(g, w, h, t, al, M); g.restore(); }
    if (M.rain) {   // soft pencil rain streaks
      g.strokeStyle = 'rgba(120,140,170,0.35)'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
      for (i = 0; i < 26; i++) { var q = (t * 0.9 * sp + i * 0.173) % 1, x = ((i * 0.618 + 0.1) % 1) * w + q * m * 0.05, y = q * (h + m * 0.1) - m * 0.05; g.moveTo(x, y); g.lineTo(x - m * 0.01, y + m * 0.04); }
      g.stroke();
      (sd.puddles || []).forEach(function (pq, k) {
        var p = (t * 0.8 + k * 0.41) % 1; g.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 1.3;
        g.beginPath(); ell(g, pq[0] * w + (k % 2 ? 6 : -6), pq[1] * h, 2 + p * pq[2] * w * 0.6, 0.6 + p * pq[2] * w * 0.13, 0); g.stroke();
      });
    } else if (M.wind) {   // leaves drifting sideways
      for (i = 0; i < 4; i++) {
        var lp = (t * 0.09 * sp + i * 0.27) % 1, lx = lp * (w + 40) - 20, ly = h * (0.15 + ((i * 0.37) % 0.6)) + Math.sin(t * 2 + i) * m * 0.03;
        g.save(); g.translate(lx, ly); g.rotate(t * 2.4 + i); g.globalAlpha *= Math.sin(lp * Math.PI) * 0.8;
        g.fillStyle = i % 2 ? WC.leafD : '#E2C98E'; g.beginPath(); ell(g, 0, 0, m * 0.014, m * 0.007, 0); g.fill(); g.restore();
      }
    } else {   // sunny / rainbow: a few twinkles
      for (i = 0; i < 4; i++) {
        var k2 = Math.sin(t * 2.2 + i * 1.9); if (k2 < 0.55) continue;
        var sx = w * ((0.15 + i * 0.23) % 1), sy = h * (0.1 + ((i * 0.31) % 0.5)), sz = m * 0.012 * (k2 - 0.4) * 2;
        g.fillStyle = 'rgba(255,255,255,' + Math.min(0.95, (k2 - 0.55) * 2.4).toFixed(3) + ')'; g.beginPath(); starPath(g, sx, sy, sz, sz * 0.3); g.fill();
      }
    }
  }
  function bunting(g, x0, y0, bw, sag, h, t, al) {
    var x1 = x0 + bw, n = Math.max(6, Math.round(bw / (h * 0.085))), cols = ['#EBC6C8', '#D3E3BE', '#F2E5B0', '#D8CFE8', '#C9DCE6'];
    pen(g, 1.3, 0.6); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 + sag * 2, x1, y0); g.stroke();
    for (var i = 0; i < n; i++) {
      var s = (i + 0.5) / n, x = x0 + (x1 - x0) * s, y = y0 + 2 * s * (1 - s) * sag * 2, sw = Math.sin(t * 1.8 + i * 0.9) * 0.1 * (1 + 2 * al), fs = h * 0.03;
      g.save(); g.translate(x, y); g.rotate(sw);
      g.fillStyle = cols[i % 5]; g.beginPath(); g.moveTo(-fs, 0); g.lineTo(fs, 0); g.lineTo(0, fs * 1.7); g.closePath(); g.fill();
      pen(g, 1, 0.4); g.stroke();
      g.restore();
    }
  }

  /** Busy scenery boxes of a board picture (board-local px): World.placeSlots prefers slots off these. opt.flip mirrors them. */
  function sceneBusy(scene, w, h, opt) {
    w = num(w, 0); h = num(h, 0);
    var sc = sceneName(scene), out = SCENE[sc].busy ? SCENE[sc].busy(w, h) : [];
    if (opt && opt.flip) out.forEach(function (r) { r.x = w - r.x - r.w; });
    return out;
  }

  var boardCache = {}, boardOrder = [];
  function boardFront(scene, mi, w, h, sc) {
    var key = scene + '|' + mi + '|' + Math.round(w) + 'x' + Math.round(h) + '|' + sc, c = boardCache[key];
    if (c) return c;
    if (!canvasOK()) return null;
    c = newCanvas(w * sc, h * sc); var g = c.getContext('2d'); if (!g) return null;
    g.setTransform(sc, 0, 0, sc, 0, 0); sceneFront(g, scene, mi, w, h);
    boardCache[key] = c; boardOrder.push(key);
    while (boardOrder.length > 8) { var k = boardOrder.shift(); if (boardCache[k]) { boardCache[k].width = 0; boardCache[k].height = 0; } delete boardCache[k]; }
    return c;
  }
  // --- the rustic wooden farm-sign frame (four planks, butt joints, grain, knots, two little nails) and its two posts
  var EW = { base: '#B98A5E', dark: '#7E5634', light: '#D6AC7E', grain: 'rgba(110,72,40,0.28)' };
  function nail(ctx, x, y, r) {
    dot(ctx, x + r * 0.3, y + r * 0.45, r * 1.15, 'rgba(60,40,20,0.25)');
    dot(ctx, x, y, r, '#9A97A2'); ctx.strokeStyle = '#5E5A66'; ctx.lineWidth = Math.max(1, r * 0.35); ctx.beginPath(); circ(ctx, x, y, r); ctx.stroke();
    dot(ctx, x - r * 0.3, y - r * 0.32, r * 0.38, 'rgba(255,255,255,0.8)');
  }
  function drawFrame(ctx, w, h, r, F) {
    var RO = Math.min(r + F * 0.35, 14);
    ctx.fillStyle = 'rgba(60,40,20,0.22)'; ctx.beginPath(); rrect(ctx, -F + 4, -F + 9, w + 2 * F, h + 2 * F, RO); ctx.fill();
    var outer = function (t) { rrect(t, -F, -F, w + 2 * F, h + 2 * F, RO); };
    ctx.save(); ctx.beginPath(); outer(ctx); rrect(ctx, 0, 0, w, h, r); ctx.clip('evenodd');
    // four planks: top + bottom run the full width, the sides sit between them
    var planks = [[-F, -F, w + 2 * F, F, 0], [-F, h, w + 2 * F, F, 1], [-F, 0, F, h, 2], [w, 0, F, h, 3]];
    planks.forEach(function (p) {
      var vert = p[4] >= 2, gr = vert ? ctx.createLinearGradient(p[0], 0, p[0] + p[2], 0) : ctx.createLinearGradient(0, p[1], 0, p[1] + p[3]);
      var b = p[4] % 2 ? mix(EW.base, EW.dark, 0.1) : EW.base;
      gr.addColorStop(0, mix(b, EW.light, 0.45)); gr.addColorStop(0.4, b); gr.addColorStop(1, mix(b, EW.dark, 0.28));
      ctx.fillStyle = gr; ctx.fillRect(p[0], p[1], p[2], p[3]);
      // wood grain: long wavy lines along the plank + a knot
      ctx.strokeStyle = EW.grain; ctx.lineWidth = 1.1; ctx.beginPath();
      var R = rnd(17 + p[4] * 31), L = vert ? p[3] : p[2];
      for (var i = 0; i < 3; i++) {
        var o = (0.22 + i * 0.28) * (vert ? p[2] : p[3]), ph = R() * 6;
        for (var s = 0; s <= L; s += 12) {
          var wv = Math.sin(s * 0.03 + ph) * 1.6, X = vert ? p[0] + o + wv : p[0] + s, Y = vert ? p[1] + s : p[1] + o + wv;
          if (s === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
        }
      }
      ctx.stroke();
      var kx = vert ? p[0] + p[2] * 0.5 : p[0] + L * (0.2 + R() * 0.6), ky = vert ? p[1] + L * (0.25 + R() * 0.5) : p[1] + p[3] * 0.5;
      ctx.strokeStyle = 'rgba(110,72,40,0.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ell(ctx, kx, ky, vert ? F * 0.14 : F * 0.26, vert ? F * 0.26 : F * 0.14, 0); ctx.stroke();
      dot(ctx, kx, ky, F * 0.05, 'rgba(110,72,40,0.45)');
      // the lit top edge of each plank
      ctx.strokeStyle = 'rgba(255,240,215,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
      if (vert) { ctx.moveTo(p[0] + 1.5, p[1]); ctx.lineTo(p[0] + 1.5, p[1] + p[3]); } else { ctx.moveTo(p[0], p[1] + 1.5); ctx.lineTo(p[0] + p[2], p[1] + 1.5); }
      ctx.stroke();
    });
    // butt joints between the planks
    ctx.strokeStyle = 'rgba(80,50,28,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(-F, 0); ctx.lineTo(0, 0); ctx.moveTo(w, 0); ctx.lineTo(w + F, 0); ctx.moveTo(-F, h); ctx.lineTo(0, h); ctx.moveTo(w, h); ctx.lineTo(w + F, h); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = EW.dark; ctx.lineWidth = 2.4; ctx.beginPath(); outer(ctx); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,58,30,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); rrect(ctx, -0.5, -0.5, w + 1, h + 1, r + 0.5); ctx.stroke();
    // two little nails on the top plank, two on the bottom one
    var nr = Math.max(2.2, F * 0.13);
    [[-F / 2, -F / 2], [w + F / 2, -F / 2], [-F / 2, h + F / 2], [w + F / 2, h + F / 2]].forEach(function (q) { nail(ctx, q[0], q[1], nr); });
  }
  /** the two sturdy wooden posts the farm sign is nailed to (origin = board top-left; call BEFORE drawBoard): they start
   *  behind the board and go down to the ground (board.ground, board-local y, default 1.6 × h). The name is kept from the easel. */
  function drawEaselLegs(ctx, board) {
    if (!ctx || !board) return;
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var F = num(board.frame, 22), gy = num(board.ground, h * 1.6), pw = Math.max(16, Math.min(34, w * 0.04));
    var top = h * 0.25; if (!(gy > top + 4)) return;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    [w * 0.2, w * 0.8].forEach(function (cx, i) {
      var x0 = cx - pw / 2;
      ctx.fillStyle = 'rgba(60,70,40,0.22)'; ctx.beginPath(); ell(ctx, cx + 4, gy + 1, pw * 1.1, pw * 0.26, 0); ctx.fill();
      var gr = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
      gr.addColorStop(0, EW.light); gr.addColorStop(0.35, EW.base); gr.addColorStop(1, mix(EW.base, EW.dark, 0.4));
      ctx.fillStyle = gr; ctx.strokeStyle = EW.dark; ctx.lineWidth = 2;
      ctx.beginPath(); rrect(ctx, x0, top, pw, gy - top + 2, 3); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.beginPath(); rrect(ctx, x0, top, pw, gy - top, 3); ctx.clip();
      ctx.strokeStyle = EW.grain; ctx.lineWidth = 1.1; ctx.beginPath();
      [0.3, 0.62].forEach(function (f) { ctx.moveTo(x0 + pw * f, top); ctx.bezierCurveTo(x0 + pw * (f - 0.08), top + (gy - top) * 0.4, x0 + pw * (f + 0.08), top + (gy - top) * 0.6, x0 + pw * f, gy); });
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110,72,40,0.4)'; ctx.beginPath(); ell(ctx, cx + pw * 0.1, top + (gy - top) * (i ? 0.62 : 0.48), pw * 0.12, pw * 0.24, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(80,60,40,0.18)'; ctx.fillRect(x0, gy - pw * 0.6, pw, pw * 0.6);   // damp earthy foot
      ctx.restore();
      // a grass tuft at the foot
      ctx.strokeStyle = '#8DB86C'; ctx.lineWidth = 2.2; ctx.beginPath();
      [[-0.75, -0.5, -14], [-0.4, -0.15, -11], [0.4, 0.2, -12], [0.75, 0.6, -15], [0, -0.05, -9]].forEach(function (q) { var x = cx + q[0] * pw; ctx.moveTo(x, gy + 1); ctx.quadraticCurveTo(x, gy - 4, x + q[1] * 6, gy + q[2]); });
      ctx.stroke();
    });
    ctx.restore();
  }
  function drawBoard(ctx, board, scene, season, opt) {
    if (!ctx || !board) return;
    opt = opt || {};
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var r = Math.min(num(board.r, 26) * 0.5, w / 2, h / 2), F = num(opt.frame != null ? opt.frame : board.frame, 22);
    scene = sceneName(scene);
    var mi = moodIdx(season), t = num(opt.t, 0), al = clamp01(opt.alive);
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (F > 0) drawFrame(ctx, w, h, r, F);
    ctx.save(); ctx.beginPath(); rrect(ctx, 0, 0, w, h, r); ctx.clip();
    var flip = !!opt.flip;
    if (flip) { ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); }
    var front = boardFront(scene, mi, w, h, pxScale(ctx, 2));
    if (front) ctx.drawImage(front, 0, 0, w, h);
    else { ctx.save(); sceneFront(ctx, scene, mi, w, h); ctx.restore(); }
    ctx.save(); sceneLive(ctx, scene, mi, w, h, t, al); ctx.restore();
    if (flip) ctx.restore();
    // the paper sits a little deeper than the frame
    ctx.strokeStyle = 'rgba(110,80,40,0.16)'; ctx.lineWidth = 8; ctx.beginPath(); rrect(ctx, -3, -3, w + 6, h + 6, r + 3); ctx.stroke();
    var shine = num(opt.shine, 0);
    if (shine > 0 && shine < 1) {
      var bx = -w * 0.35 + shine * (w * 1.7), bw = Math.max(w, h) * 0.16;
      ctx.save(); ctx.transform(1, 0, -0.45, 1, h * 0.25, 0);
      var sg = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(bx - bw, -10, bw * 2, h + 20);
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  }

  // ================================================================= TRAY — a faint soft ground shadow along a tray row (the train draws its own)
  function drawTray(ctx, tray, season, opt) {
    if (!ctx || !tray) return;
    opt = opt || {};
    var x = num(tray.x, 0), y = num(tray.y, 0), w = num(tray.w, 0), h = num(tray.h, 0); if (!(w > 4 && h > 4)) return;
    var mi = moodIdx(season), item = num(opt.item, 112), gy = num(opt.ground, y + h);
    ctx.save();
    var a = mi === 2 ? 0.16 : 0.11;
    var gr = ctx.createLinearGradient(0, gy - item * 0.16, 0, gy + 6);
    gr.addColorStop(0, 'rgba(60,90,50,0)'); gr.addColorStop(1, 'rgba(60,90,50,' + a.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, x + w / 2, gy, w * 0.52, item * 0.16, 0); ctx.fill();
    (tray.spots || []).forEach(function (s) {
      var sx = num(s.x, 0);
      var rg = ctx.createRadialGradient(sx, gy - 2, 0, sx, gy - 2, item * 0.42);
      rg.addColorStop(0, 'rgba(50,80,45,' + (a * 1.4).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(50,80,45,0)');
      ctx.fillStyle = rg; ctx.save(); ctx.translate(sx, gy - 2); ctx.scale(1, 0.22); ctx.translate(-sx, -(gy - 2));
      ctx.beginPath(); circ(ctx, sx, gy - 2, item * 0.42); ctx.fill(); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================= HAY WAGON TRAIN (DESIGN §0.3 / §0.5)
  // drawTrain(ctx, line, season, t) draws one whole train of `w.lines[i]` in WORLD px (no transform needed), BEHIND the pieces:
  //   line = { x0, x1, y, groundY, ox, bob, wheelA, wagons: [{x0, x1}], tractor: {x, y, w, h, dir}, a, item? }
  // Coordinate assumptions (the contract with world.js):
  //   • wagons[i].x0 / x1 = the CURRENT left / right ends of that wagon's flat bed, already including the drive offset `ox`
  //     (no `ox` is added here; `ox` is only read as a fallback when `wagons` is missing: then one wagon x0 + ox … x1 + ox).
  //   • tractor = { x: LEFT edge, y: TOP edge, w, h } of the tractor box, CURRENT (incl. ox); its tyres touch y + h (≈ groundY).
  //     dir: +1 (default) faces right, −1 mirrored. Missing h → 0.92·w. Missing tractor → none drawn.
  //   • y = the bed top (= the hay level the pieces stand in); groundY = where the wheels touch the track.
  //   • bob (px, + = down) moves everything that rides on the springs: the beds, the hay, the couplings, the tractor body,
  //     cab, fender and exhaust — NOT the wheels (wagon or tractor), which stay on the track.
  //   • wheelA (rad) = distance / R of the wagon wheel; the wagon wheels turn by wheelA, the tractor's by wheelA·R/r.
  //   • a (0..1) fades the whole train (globalAlpha); item (px) = the piece size, else tractor.w / 0.95, else 112.
  // Geometry (S = item): the hay heaps up to ≈ 0.2·S ABOVE y; the wooden bed side board runs y … y + bedH (bedH ≈ 0.2·S, but
  // ≤ 55 % of groundY − y); wheel radius R = min(0.17·S, 0.45·(groundY − y)), centred at groundY − R.
  // drawHayFront(ctx, x, y, w, hay, season, t) — straw tufts IN FRONT of a standing piece's bottom: x = the piece's base centre
  // x, y = the bed top (incl. bob), w = the piece width (pieceBox w). The clump covers x ± 0.55·w, from y − 0.17·w (tuft tips,
  // more with `hay`) down to y + 0.1·w: a piece whose bottom edge sits at ≤ y + 0.08·w looks planted in the hay.
  var HAY = { b: '#EBCB7A', d: '#D2AE58', l: '#F7E2A6', o: '#B08A3E' };
  var WAG = { b: '#C79A64', d: '#8A6440', l: '#DDB98A' };
  var TRC = { b: '#8FBF8A', d: '#5E8C5A', l: '#BCDCB6', o: '#4E7A4A' };
  function wetC(hex, wet) { return wet ? mix(hex, '#55627A', 0.2) : hex; }
  function spokedWheel(ctx, x, y, R, ang, wet, back) {
    var rim = wetC(back ? mix(WAG.d, '#3A3040', 0.2) : WAG.d, wet), wood = wetC(back ? mix(WAG.b, WAG.d, 0.4) : WAG.b, wet);
    dot(ctx, x, y, R, wetC('#5E5A66', wet));                                   // iron tyre
    dot(ctx, x, y, R * 0.8, wood);
    ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1, R * 0.12); ctx.beginPath(); circ(ctx, x, y, R * 0.8); ctx.stroke();
    ctx.lineWidth = Math.max(1, R * 0.13); ctx.beginPath();
    for (var i = 0; i < 6; i++) { var a = ang + i * Math.PI / 3; ctx.moveTo(x + Math.cos(a) * R * 0.2, y + Math.sin(a) * R * 0.2); ctx.lineTo(x + Math.cos(a) * R * 0.76, y + Math.sin(a) * R * 0.76); }
    ctx.stroke();
    dot(ctx, x, y, R * 0.24, wetC(back ? WAG.d : '#E9CFA4', wet)); ctx.strokeStyle = rim; ctx.lineWidth = Math.max(0.8, R * 0.08); ctx.beginPath(); circ(ctx, x, y, R * 0.24); ctx.stroke();
    dot(ctx, x, y, R * 0.08, rim);
    if (!back) { ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = Math.max(1, R * 0.1); ctx.beginPath(); ctx.arc(x, y, R * 0.9, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke(); }
  }
  function hayTop(x0, x1, y, hh, seed) {   // points of a bumpy hay heap top from x0 to x1 (heap height hh above y)
    var n = Math.max(3, Math.round((x1 - x0) / (hh * 1.6))), R = rnd(seed), p = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n, edge = Math.min(1, Math.sin(u * Math.PI) * 2.2);
      p.push([x0 + (x1 - x0) * u, y - hh * (0.25 + 0.75 * edge) * (0.82 + R() * 0.3)]);
    }
    return p;
  }
  function drawWagon(ctx, x0, x1, y, gy, bob, wa, S, wet, seed, t) {
    var L = x1 - x0; if (!(L > 4)) return;
    var D = Math.max(6, gy - y), R = Math.max(5, Math.min(S * 0.17, D * 0.45)), bedH = Math.max(6, Math.min(S * 0.2, D * 0.55)), by = y + bob;
    var wy = gy - R, wx = [x0 + Math.max(R + 2, L * 0.2), x1 - Math.max(R + 2, L * 0.2)];
    if (wx[1] - wx[0] < R * 2.2) { var mxw = (x0 + x1) / 2; wx = [mxw - R * 1.15, mxw + R * 1.15]; }
    // the far-side wheels peek out behind
    wx.forEach(function (x) { spokedWheel(ctx, x + R * 0.32, wy - R * 0.14, R * 0.94, wa + 0.3, wet, true); });
    // chassis beam
    ctx.fillStyle = wetC(WAG.d, wet); ctx.fillRect(x0 + L * 0.06, by + bedH - 1, L * 0.88, Math.max(3, R * 0.35));
    // the hay heap (behind the pieces)
    var hh = S * 0.2, top = hayTop(x0 + 2, x1 - 2, by + 1, hh, seed);
    ctx.beginPath(); ctx.moveTo(x0 + 1, by + 4); ctx.lineTo(top[0][0], top[0][1]);
    for (var i = 1; i < top.length; i++) { var a = top[i - 1], b = top[i]; ctx.quadraticCurveTo(a[0] + (b[0] - a[0]) * 0.5, Math.min(a[1], b[1]) - hh * 0.18, b[0], b[1]); }
    ctx.lineTo(x1 - 1, by + 4); ctx.closePath();
    var hg = ctx.createLinearGradient(0, by - hh, 0, by + 4); hg.addColorStop(0, wetC(HAY.l, wet)); hg.addColorStop(0.55, wetC(HAY.b, wet)); hg.addColorStop(1, wetC(HAY.d, wet));
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = wetC(HAY.o, wet); ctx.lineWidth = 1.6; ctx.stroke();
    // straw texture: short strokes, a few sticking out of the top
    var Rr = rnd(seed + 5); ctx.strokeStyle = rgba(wetC(HAY.o, wet), 0.55); ctx.lineWidth = 1.1; ctx.lineCap = 'round'; ctx.beginPath();
    for (i = 0; i < Math.round(L / 7); i++) { var sx = x0 + 6 + Rr() * (L - 12), sy = by - Rr() * hh * 0.8, an = -0.6 + Rr() * 1.2; ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(an) * 7, sy + Math.sin(an) * 4); }
    ctx.stroke();
    ctx.strokeStyle = wetC(HAY.d, wet); ctx.lineWidth = 1.4; ctx.beginPath();
    top.forEach(function (p, k) { if (k % 2) return; var sw = Math.sin(t * 2.2 + k) * 1.5; ctx.moveTo(p[0], p[1] + 2); ctx.lineTo(p[0] - 4 + sw, p[1] - hh * 0.22); ctx.moveTo(p[0] + 3, p[1] + 2); ctx.lineTo(p[0] + 6 + sw, p[1] - hh * 0.16); });
    ctx.stroke();
    // the wooden flat bed's side board with low rails (stakes) at the ends and in the middle
    var gr = ctx.createLinearGradient(0, by, 0, by + bedH); gr.addColorStop(0, wetC(WAG.l, wet)); gr.addColorStop(0.45, wetC(WAG.b, wet)); gr.addColorStop(1, wetC(mix(WAG.b, WAG.d, 0.35), wet));
    ctx.fillStyle = gr; ctx.strokeStyle = wetC(WAG.d, wet); ctx.lineWidth = 2;
    ctx.beginPath(); rrect(ctx, x0, by, L, bedH, Math.min(4, bedH / 3)); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(wetC(WAG.d, wet), 0.55); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0 + 3, by + bedH * 0.5); ctx.lineTo(x1 - 3, by + bedH * 0.5); ctx.stroke();
    var stakes = [x0 + 3, x1 - 3], nS = Math.floor(L / (S * 0.9)); for (i = 1; i < nS; i++) stakes.push(x0 + L * i / nS);
    var sw2 = Math.max(4, S * 0.05), st = S * 0.11;
    stakes.forEach(function (sx2, k) {
      var xx = k === 0 ? sx2 : k === 1 ? sx2 - sw2 : sx2 - sw2 / 2;
      ctx.fillStyle = wetC(mix(WAG.b, WAG.d, 0.15), wet); ctx.strokeStyle = wetC(WAG.d, wet); ctx.lineWidth = 1.6;
      ctx.beginPath(); rrect(ctx, xx, by - st, sw2, bedH + st, Math.min(2.5, sw2 / 2)); ctx.fill(); ctx.stroke();
      dot(ctx, xx + sw2 / 2, by + bedH * 0.5, Math.max(1, sw2 * 0.18), wetC('#6E6476', wet));
    });
    if (wet) {   // rain beads on the board
      for (i = 0; i < Math.round(L / 30); i++) dot(ctx, x0 + 8 + ((i * 37) % Math.max(1, L - 16)), by + bedH * 0.3 + (i % 2) * bedH * 0.35, 1.3, 'rgba(225,238,250,0.9)');
    }
    // the near-side wheels (in front of the board's bottom edge)
    wx.forEach(function (x) { spokedWheel(ctx, x, wy, R, wa, wet, false); });
    return { by: by, bedH: bedH, R: R };
  }
  function drawTractorBox(ctx, tr, bob, wa, Rw, wet, t, puff) {
    var w = num(tr.w, 0); if (!(w > 4)) return;
    var h = num(tr.h, w * 0.92); if (!(h > 4)) h = w * 0.92;
    var k = Math.min(w / 100, h / 92), x = num(tr.x, 0), yb = num(tr.y, 0) + h, dir = tr.dir === -1 || tr.dir < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(x + w / 2, yb); ctx.scale(dir * k, k); ctx.translate(-50, 0);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var B = wetC(TRC.b, wet), Dk = wetC(TRC.d, wet), O = wetC(TRC.o, wet), Lt = wetC(TRC.l, wet), cream = wetC('#F6EBD2', wet), bb = bob / k;
    var lw = 2.6;
    // the soft ground shadow
    ctx.fillStyle = 'rgba(60,50,30,0.18)'; ctx.beginPath(); ell(ctx, 52, 1, 52, 4.5, 0); ctx.fill();
    // exhaust puffs (drift back, up-left, with t)
    for (var i = 0; i < 4; i++) {
      var ph = (t * 0.8 + i / 4) % 1, px = 66 - ph * (26 + puff * 20), py = -82 + bb - ph * 34, pr = 3.5 + ph * 8;
      dot(ctx, px, py, pr, rgba('#FFFFFF', (0.75 + 0.2 * puff) * (1 - ph)));
    }
    ctx.save(); ctx.translate(0, bb);
    // exhaust pipe
    ctx.fillStyle = wetC('#A9A6B2', wet); ctx.strokeStyle = wetC('#6E6A7A', wet); ctx.lineWidth = lw * 0.8;
    ctx.beginPath(); rrect(ctx, 62, -80, 7, 32, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = wetC('#6E6A7A', wet); ctx.beginPath(); rrect(ctx, 60, -83, 11, 5, 2); ctx.fill();
    // cab (sage) with a big window and a cream roof
    ctx.fillStyle = B; ctx.strokeStyle = O; ctx.lineWidth = lw;
    ctx.beginPath(); rrect(ctx, 6, -84, 40, 56, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = wetC('#EAF3F4', wet); ctx.beginPath(); rrect(ctx, 13, -76, 26, 24, 6); ctx.fill();
    ctx.strokeStyle = O; ctx.lineWidth = lw * 0.7; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ell(ctx, 20, -69, 3, 5.5, 0.5); ctx.fill();
    ctx.fillStyle = cream; ctx.strokeStyle = wetC('#B8A27E', wet); ctx.lineWidth = lw * 0.9;
    ctx.beginPath(); rrect(ctx, 0, -93, 54, 12, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(8, -90, 30, 2.4);
    // hood: round and soft, with headlight eyes and a smile on its side
    var hg = ctx.createLinearGradient(0, -58, 0, -16); hg.addColorStop(0, Lt); hg.addColorStop(0.35, B); hg.addColorStop(1, Dk);
    ctx.fillStyle = hg; ctx.strokeStyle = O; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(36, -20); ctx.lineTo(36, -50); ctx.quadraticCurveTo(36, -58, 46, -58); ctx.lineTo(84, -58); ctx.quadraticCurveTo(100, -58, 100, -40); ctx.lineTo(100, -26); ctx.quadraticCurveTo(100, -18, 92, -18); ctx.lineTo(40, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(Dk, 0.6); ctx.lineWidth = 1.6; ctx.beginPath(); for (i = 0; i < 4; i++) { ctx.moveTo(93 + i * 0 , -50 + i * 7); ctx.lineTo(99, -50 + i * 7); } ctx.stroke();   // grille
    var blink = (t % 4.2) > 4.05 ? 1 : 0;
    [[66, -42], [83, -42]].forEach(function (e) {
      dot(ctx, e[0], e[1], 8.6, cream); ctx.strokeStyle = O; ctx.lineWidth = lw * 0.7; ctx.beginPath(); circ(ctx, e[0], e[1], 8.6); ctx.stroke();
      if (blink) { ctx.strokeStyle = EYE; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(e[0] - 4, e[1]); ctx.quadraticCurveTo(e[0] + 1, e[1] - 4, e[0] + 5, e[1]); ctx.stroke(); }
      else eye(ctx, e[0] + 1.5, e[1] + 0.5, 4.4, 0);
    });
    oval(ctx, 60, -30, 4.4, 2.6, 0, rgba(CHEEK, 0.85)); oval(ctx, 91, -30, 4, 2.4, 0, rgba(CHEEK, 0.85));
    smile(ctx, 75, -31, 7, 0.9, wetC('#3E5A3C', wet));
    ctx.restore();
    // wheels (on the track: no bob), big back + small front, tread nubs turning with wheelA
    [[28, 26], [84, 15]].forEach(function (q) {
      var cx = q[0], r = q[1], cy = -r, ang = wa * Rw / (r * k);
      dot(ctx, cx, cy, r, wetC('#5E5A66', wet));
      ctx.strokeStyle = wetC('#3E3A46', wet); ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.beginPath();
      for (var j = 0; j < 12; j++) { var a = ang + j * TAU / 12; ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); ctx.lineTo(cx + Math.cos(a) * r * 0.98, cy + Math.sin(a) * r * 0.98); }
      ctx.stroke();
      dot(ctx, cx, cy, r * 0.56, cream); ctx.strokeStyle = wetC('#B8A27E', wet); ctx.lineWidth = 1.6; ctx.beginPath(); circ(ctx, cx, cy, r * 0.56); ctx.stroke();
      dot(ctx, cx, cy, r * 0.28, B); ctx.strokeStyle = O; ctx.lineWidth = 1.4; ctx.beginPath(); circ(ctx, cx, cy, r * 0.28); ctx.stroke();
      ctx.strokeStyle = wetC('#B8A27E', wet); ctx.lineWidth = 1.6; ctx.beginPath();
      for (j = 0; j < 5; j++) { a = ang + j * TAU / 5; ctx.moveTo(cx + Math.cos(a) * r * 0.33, cy + Math.sin(a) * r * 0.33); ctx.lineTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
    });
    // the fender arching over the big back wheel (rides on the springs)
    ctx.save(); ctx.translate(0, bb);
    ctx.fillStyle = B; ctx.strokeStyle = O; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(28, -26, 33, Math.PI + 0.05, TAU - 0.05); ctx.arc(28, -26, 28, TAU - 0.07, Math.PI + 0.07, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  function drawTrain(ctx, line, season, t) {
    if (!ctx || !line) return;
    var y = num(line.y, NaN); if (!isFinite(y)) return;
    var gy = num(line.groundY, y + 50), ox = num(line.ox, 0), bob = num(line.bob, 0), wa = num(line.wheelA, 0), tt = num(t, 0);
    var al = line.a == null ? 1 : clamp01(line.a); if (al <= 0.001) return;
    var tr = line.tractor && num(line.tractor.w, 0) > 4 ? line.tractor : null;
    var S = num(line.item, 0) > 4 ? num(line.item, 112) : tr ? num(tr.w, 106) / 0.95 : 112;
    var wet = moodIdx(season) === 2;
    var wg = (line.wagons && line.wagons.length ? line.wagons : [{ x0: num(line.x0, 0) + ox, x1: num(line.x1, 0) + ox }])
      .map(function (q) { return { x0: num(q && q.x0, 0), x1: num(q && q.x1, 0) }; }).filter(function (q) { return q.x1 - q.x0 > 4; })
      .sort(function (a, b) { return a.x0 - b.x0; });
    if (!wg.length && !tr) return;
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // one soft ground shadow under the whole train
    var sx0 = wg.length ? wg[0].x0 : num(tr.x, 0), sx1 = tr ? num(tr.x, 0) + num(tr.w, 0) : wg[wg.length - 1].x1;
    var sg = ctx.createLinearGradient(0, gy - 6, 0, gy + 6); sg.addColorStop(0, 'rgba(60,50,30,0)'); sg.addColorStop(0.5, 'rgba(60,50,30,0.22)'); sg.addColorStop(1, 'rgba(60,50,30,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ell(ctx, (sx0 + sx1) / 2, gy, (sx1 - sx0) / 2 + 8, 6, 0); ctx.fill();
    // couplings first (they tuck under the beds): wagon → wagon → tractor
    var D = Math.max(6, gy - y), bedH = Math.max(6, Math.min(S * 0.2, D * 0.55)), cy = y + bob + bedH * 0.7;
    var ends = wg.map(function (q) { return [q.x0, q.x1]; }); if (tr) ends.push([num(tr.x, 0) + num(tr.w, 0) * 0.05, 0]);
    ctx.strokeStyle = wetC('#6E6476', wet); ctx.lineWidth = Math.max(2.5, S * 0.035);
    for (var i = 0; i + 1 < ends.length; i++) {
      var a0 = ends[i][1] - 4, a1 = ends[i + 1][0] + 4; if (a1 - a0 < 1) continue;
      ctx.beginPath(); ctx.moveTo(a0, cy); ctx.lineTo(a1, cy); ctx.stroke();
      dot(ctx, a0 + 3, cy, ctx.lineWidth * 0.9, wetC('#9A97A2', wet)); dot(ctx, a1 - 3, cy, ctx.lineWidth * 0.9, wetC('#9A97A2', wet));
    }
    wg.forEach(function (q, k) { drawWagon(ctx, q.x0, q.x1, y, gy, bob, wa, S, wet, 101 + k * 17 + Math.round(num(line.row, 0)) * 53, tt); });
    if (tr) {
      var Rw = Math.max(5, Math.min(S * 0.17, D * 0.45));
      drawTractorBox(ctx, tr, bob, wa, Rw, wet, tt, clamp01(Math.abs(num(line.vx, 0)) / 300));
    }
    ctx.restore();
  }
  /** straw tufts in front of a standing piece's bottom (see the block comment above) */
  function drawHayFront(ctx, x, y, w, hay, season, t) {
    if (!ctx) return;
    x = num(x, 0); y = num(y, 0); w = num(w, 112); if (!(w > 2)) return;
    var p = clamp01(hay), tt = num(t, 0), wet = moodIdx(season) === 2, hw = w * 0.55, th = w * (0.17 + 0.08 * p);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var R = rnd(hashS('hay' + Math.round(w))), n = 9;
    // the clump: a low bumpy mound
    ctx.beginPath(); ctx.moveTo(x - hw, y + w * 0.1);
    for (var i = 0; i <= n; i++) {
      var u = i / n, bx = x - hw + 2 * hw * u, by = y - w * 0.06 * Math.sin(u * Math.PI) - (i % 2 ? w * 0.035 : 0) * Math.sin(u * Math.PI);
      ctx.lineTo(bx, by);
    }
    ctx.lineTo(x + hw, y + w * 0.1); ctx.quadraticCurveTo(x, y + w * 0.14, x - hw, y + w * 0.1); ctx.closePath();
    var g = ctx.createLinearGradient(0, y - w * 0.1, 0, y + w * 0.12); g.addColorStop(0, wetC(HAY.l, wet)); g.addColorStop(0.5, wetC(HAY.b, wet)); g.addColorStop(1, wetC(HAY.d, wet));
    ctx.fillStyle = g; ctx.fill();
    // straws sticking up (sway; puff wider with hay)
    for (i = 0; i < 16; i++) {
      var sx = x - hw * 0.92 + R() * hw * 1.84, edge = 1 - Math.abs(sx - x) / hw, lean = (sx - x) / hw * (0.35 + 0.5 * p) + Math.sin(tt * 2.6 + i) * 0.08, L = th * (0.45 + 0.55 * R()) * (0.5 + 0.5 * edge) * (1 + 0.4 * p);
      ctx.strokeStyle = wetC(i % 3 ? HAY.d : HAY.o, wet); ctx.lineWidth = Math.max(1.1, w * 0.016);
      ctx.beginPath(); ctx.moveTo(sx, y + w * 0.04); ctx.quadraticCurveTo(sx + lean * L * 0.4, y - L * 0.5, sx + lean * L, y - L); ctx.stroke();
    }
    ctx.strokeStyle = rgba(wetC(HAY.o, wet), 0.7); ctx.lineWidth = Math.max(1, w * 0.012); ctx.beginPath();
    for (i = 0; i < 8; i++) { var ax = x - hw * 0.8 + R() * hw * 1.6, ay = y + w * (0.01 + R() * 0.07); ctx.moveTo(ax, ay); ctx.lineTo(ax + (R() - 0.5) * w * 0.12, ay + (R() - 0.5) * w * 0.02); }
    ctx.stroke();
    if (p > 0.02) {   // loose straw bits flying out
      for (i = 0; i < 7; i++) {
        var an = -Math.PI * (0.15 + 0.7 * (i / 6)), d = w * (0.25 + 0.45 * (1 - p)) * (0.7 + 0.3 * ((i * 7) % 3)), bx2 = x + Math.cos(an) * d, by2 = y - w * 0.05 + Math.sin(an) * d * 0.7;
        ctx.save(); ctx.globalAlpha *= p; ctx.translate(bx2, by2); ctx.rotate(an + tt * 6 + i);
        ctx.strokeStyle = wetC(i % 2 ? HAY.d : HAY.o, wet); ctx.lineWidth = Math.max(1.2, w * 0.018); ctx.beginPath(); ctx.moveTo(-w * 0.04, 0); ctx.lineTo(w * 0.04, 0); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // removed with the washing line: harmless no-op stubs so old render calls never crash (the lead removes the calls)
  function drawRope() {}
  function drawPost() {}
  function drawPeg() {}

  // ================================================================= BUBBLE
  function drawBubble(ctx, r, opt) {
    if (!ctx) return;
    r = num(r, 30); if (!(r > 0.5)) return;
    opt = opt || {};
    var pop = clamp01(opt.pop), t = num(opt.t, 0), mud = !!opt.mud;   // mud: the piglet's brown-tinted mud bubbles
    if (pop >= 1) return;
    ctx.save();
    if (pop > 0) {   // ring breaks into droplets
      var q = pop, rr = r * (1 + 0.35 * q);
      ctx.globalAlpha *= 1 - q;
      for (var i = 0; i < 10; i++) {
        var a = i * TAU / 10 + 0.3; dot(ctx, Math.cos(a) * rr * (1 + 0.3 * q), Math.sin(a) * rr * (1 + 0.3 * q), Math.max(1.2, r * 0.1 * (1 - q * 0.4)), mud ? (i % 2 ? 'rgba(156,122,90,0.95)' : 'rgba(196,164,128,0.95)') : i % 2 ? 'rgba(200,230,255,0.95)' : 'rgba(255,230,250,0.95)');
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, r * 0.06);
      for (i = 0; i < 6; i++) { a = i * TAU / 6 + q; ctx.beginPath(); ctx.arc(0, 0, rr, a, a + 0.45 * (1 - q)); ctx.stroke(); }
      ctx.restore(); return;
    }
    var wob = Math.sin(t * 3.1) * 0.03;
    ctx.scale(1 + wob, 1 - wob);
    // visible on the pale board too (visual P2-9): a milky fill, a strong blue rim, the rainbow sheen and a big white glint
    var g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    if (mud) { g.addColorStop(0, 'rgba(255,246,232,0.3)'); g.addColorStop(0.7, 'rgba(196,160,120,0.35)'); g.addColorStop(1, 'rgba(140,104,72,0.55)'); }
    else { g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.7, 'rgba(225,240,255,0.3)'); g.addColorStop(1, 'rgba(190,215,250,0.5)'); }
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, r); ctx.fill();
    ctx.strokeStyle = mud ? 'rgba(122,92,64,0.85)' : 'rgba(120,170,230,0.85)'; ctx.lineWidth = 4; ctx.beginPath(); circ(ctx, 0, 0, r - 2); ctx.stroke();
    var hues = mud ? ['rgba(184,150,110,0.55)', 'rgba(222,196,150,0.55)', 'rgba(160,124,92,0.55)', 'rgba(236,214,180,0.6)', 'rgba(200,164,124,0.55)']
      : ['rgba(255,150,190,0.55)', 'rgba(255,210,120,0.55)', 'rgba(150,230,170,0.55)', 'rgba(130,190,255,0.6)', 'rgba(200,150,255,0.55)'];
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    for (i = 0; i < 10; i++) {
      var a0 = i * TAU / 10 + t * 0.6;
      ctx.strokeStyle = hues[i % 5]; ctx.beginPath(); ctx.arc(0, 0, r * 0.95, a0, a0 + TAU / 10 + 0.02); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, r * 0.035); ctx.beginPath(); circ(ctx, 0, 0, r); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.55, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();   // the upper-left glint arc
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ell(ctx, -r * 0.4, -r * 0.42, r * 0.2, r * 0.11, -0.75); ctx.fill();
    dot(ctx, -r * 0.12, -r * 0.62, r * 0.06, 'rgba(255,255,255,0.85)');
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0.3, 1.1); ctx.stroke();
    ctx.restore();
  }

  // ================================================================= ICON
  function drawIcon(ctx, thing, size) {
    if (!ctx || !thing) return;
    size = num(size, 100); if (!(size > 0)) return;
    var t = thing, k = t.kind;
    ctx.save();
    if (k === 'number' || k === 'letter') {
      drawPiece(ctx, { kind: 'glyph', text: k === 'number' ? (t.n != null ? t.n : t.text) : t.text, color: t.color }, size * 0.86, {});
    } else if (k === 'color') {
      var c = pal(t.color), s = size / 100;
      ctx.scale(s, s); ctx.lineJoin = 'round';
      var blob = function (x) {
        x.moveTo(40, 0);
        for (var i = 1; i <= 9; i++) { var a = i * TAU / 9, am = a - TAU / 18, ro = i % 2 ? 44 : 38; x.quadraticCurveTo(Math.cos(am) * 48, Math.sin(am) * 46, Math.cos(a) * ro, Math.sin(a) * ro * 0.95); }
        x.closePath();
      };
      cel(ctx, 'ic.blob', blob, c, { s: 5, hl: [-16, -18, 10, 6, -0.6] });
      dot(ctx, 30, 34, 6, c.base); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 30, 34, 6); ctx.stroke();
      dot(ctx, 4, -24, 3.5, 'rgba(255,255,255,0.7)');
    } else if (k === 'size') {
      var big = t.big === true || t.size === 'big', inner = t.animal ? { kind: 'animal', animal: t.animal } : { kind: 'obj', obj: t.obj || 'can', color: t.color || 'red' };
      if (big) drawPiece(ctx, inner, size * 0.92, {});
      else {
        ctx.strokeStyle = 'rgba(120,100,80,0.28)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); ctx.setLineDash([]);
        ctx.translate(0, size * 0.14); drawPiece(ctx, inner, size * 0.48, {});
      }
    } else if (k === 'obj' || k === 'shape' || k === 'eggs' || k === 'bunch' || k === 'dots' || k === 'animal' || k === 'glyph') {
      drawPiece(ctx, t, size * 0.92, {});
    } else {
      dot(ctx, 0, 0, size * 0.35, NEUTRAL.base); ctx.strokeStyle = NEUTRAL.dark; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================= GHOST HAND (points up-left, tip at origin)
  function drawGhostHand(ctx, size, press) {
    if (!ctx) return;
    var s = num(size, 100); if (!(s > 0)) return;
    var p = clamp01(press), F = '#FCE9D6', L = '#B9835A', EDGE = '#4A3B5C';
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
    hand(ctx); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = EDGE; ctx.stroke(); ctx.restore();
    hand(ctx); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(ctx); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = '#F1D6B8'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0); ctx.fill();
    // cuff: Nana's pale buff giraffe coat with two caramel patches
    ctx.fillStyle = '#F3DDB0'; ctx.strokeStyle = '#8A5E3A'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.07); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#C98B57'; ctx.beginPath(); ell(ctx, -s * 0.13, s * 0.83, s * 0.06, s * 0.04, 0.2); ell(ctx, s * 0.08, s * 0.84, s * 0.07, s * 0.045, -0.3); ctx.fill();
    ctx.restore();
  }

  // ================================================================= FARM finale bits: pumpkin patch, giant prize pumpkin, seed, piglet
  var PLANT = { stem: '#7DB063', stemD: '#4E7A3A', leaf: '#8CC070', leafD: '#557F40', leafL: '#B8DC9C', vine: '#6E9E52' };
  var PUMPKIN = [
    { b: '#F2A65A', d: '#C27434', l: '#F9CB94', o: '#A0602A', rw: 0.36, rh: 0.29, n: 5 },   // 0 round soft orange
    { b: '#F4EAD2', d: '#CDBB94', l: '#FFFBEF', o: '#A8946A', rw: 0.3, rh: 0.21, n: 5 },    // 1 little cream-white (flat)
    { b: '#C9C46A', d: '#8E8A3E', l: '#E8E4A8', o: '#77732E', rw: 0.22, rh: 0.33, n: 0 }    // 2 striped green-gold gourd
  ];
  function ease(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function backOut(v) { v = clamp01(v); var s = 1.9; v -= 1; return 1 + v * v * ((s + 1) * v + s); }
  function leafPath(t, x, y, L, a, wd) {   // a pointed leaf from (x, y) of length L at angle a
    var ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L, nx = -Math.sin(a) * L * wd, ny = Math.cos(a) * L * wd;
    var mx = (x + ex) / 2, my = (y + ey) / 2;
    t.moveTo(x, y); t.quadraticCurveTo(mx + nx, my + ny, ex, ey); t.quadraticCurveTo(mx - nx, my - ny, x, y); t.closePath();
  }
  function drawLeaf(ctx, x, y, L, a, wd, lw) {
    ctx.fillStyle = PLANT.leaf; ctx.strokeStyle = PLANT.leafD; ctx.lineWidth = lw;
    ctx.beginPath(); leafPath(ctx, x, y, L, a, wd); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(PLANT.leafL, 0.9); ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L * 0.8, y + Math.sin(a) * L * 0.8); ctx.stroke();
  }
  /** a big round, 5-lobed pumpkin leaf; origin = the stalk point (x, y), radius r, tilt a (rad) */
  function pumpkinLeaf(ctx, x, y, r, a, lw) {
    if (!(r > 0.5)) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0, 0);
    var lobes = [[-1.15, 0.78], [-0.6, 0.95], [0, 1], [0.6, 0.95], [1.15, 0.78]];
    lobes.forEach(function (q, i) {
      var an = -Math.PI / 2 + q[0], rr = r * q[1], a0 = an - 0.32, a1 = an + 0.32;
      ctx.lineTo(Math.cos(a0) * rr * 0.62, Math.sin(a0) * rr * 0.62 - r * 0.15);
      ctx.quadraticCurveTo(Math.cos(an) * rr * 1.18, Math.sin(an) * rr * 1.18 - r * 0.15, Math.cos(a1) * rr * 0.62, Math.sin(a1) * rr * 0.62 - r * 0.15);
    });
    ctx.closePath();
    ctx.fillStyle = PLANT.leaf; ctx.fill(); ctx.strokeStyle = PLANT.leafD; ctx.lineWidth = lw; ctx.stroke();
    ctx.strokeStyle = rgba(PLANT.leafL, 0.85); ctx.lineWidth = lw * 0.7; ctx.beginPath();
    lobes.forEach(function (q) { var an = -Math.PI / 2 + q[0]; ctx.moveTo(0, -r * 0.1); ctx.lineTo(Math.cos(an) * r * q[1] * 0.8, Math.sin(an) * r * q[1] * 0.8 - r * 0.15); });
    ctx.stroke();
    ctx.restore();
  }
  function tendril(ctx, x, y, s, dir, lw, k) {   // a little curly vine tendril
    if (!(k > 0.02)) return;
    ctx.strokeStyle = PLANT.vine; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y);
    var n = Math.round(14 * k);
    for (var i = 1; i <= n; i++) { var u = i / 14, an = u * Math.PI * 3.2, rr = s * (1 - u * 0.75); ctx.lineTo(x + dir * (u * s * 1.1 + Math.sin(an) * rr * 0.4), y - u * s * 0.5 - (1 - Math.cos(an)) * rr * 0.25); }
    ctx.stroke();
  }
  /** a pumpkin body: lobes (or a striped pear-shaped gourd), cel shading, a stem; origin = its bottom centre */
  function pumpkinBody(ctx, P0, rw, rh, lw, face, happy) {
    var C = { b: P0.b, d: P0.d, l: P0.l, o: P0.o };
    ctx.save(); ctx.lineJoin = 'round';
    if (!P0.n) {   // the gourd: a squat pear with a curved neck + green-gold stripes
      var gourd = function (t) { t.moveTo(0, -rh * 2); t.bezierCurveTo(rw * 0.55, -rh * 2, rw * 0.5, -rh * 1.3, rw * 0.95, -rh * 0.9); t.bezierCurveTo(rw * 1.25, -rh * 0.55, rw * 1.05, 0, 0, 0); t.bezierCurveTo(-rw * 1.05, 0, -rw * 1.25, -rh * 0.55, -rw * 0.95, -rh * 0.9); t.bezierCurveTo(-rw * 0.5, -rh * 1.3, -rw * 0.55, -rh * 2, 0, -rh * 2); t.closePath(); };
      ctx.fillStyle = C.b; ctx.beginPath(); gourd(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); gourd(ctx); ctx.clip();
      ctx.fillStyle = mix(C.b, C.d, 0.35); ctx.beginPath(); ell(ctx, rw * 0.45, -rh * 0.35, rw * 0.9, rh * 0.7, 0); ctx.fill();
      ctx.strokeStyle = rgba('#F6F0C8', 0.85); ctx.lineWidth = Math.max(1.5, rw * 0.12);
      [-0.55, 0, 0.55].forEach(function (f) { ctx.beginPath(); ctx.moveTo(f * rw * 0.25, -rh * 2); ctx.quadraticCurveTo(f * rw * 1.35, -rh * 0.9, f * rw * 0.7, 0); ctx.stroke(); });
      ctx.fillStyle = rgba(C.l, 0.9); ctx.beginPath(); ell(ctx, -rw * 0.45, -rh * 0.8, rw * 0.16, rh * 0.28, 0.3); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = C.o; ctx.lineWidth = lw; ctx.beginPath(); gourd(ctx); ctx.stroke();
      var top = -rh * 2;
    } else {
      // lobes from the back (outer, darker) to the front (centre, lighter)
      var L = [[-0.62, 0.48, 0.25], [0.62, 0.48, 0.25], [-0.3, 0.55, 0.1], [0.3, 0.55, 0.1], [0, 0.5, 0]];
      L.forEach(function (q) {
        var cx = q[0] * rw, lrx = rw * q[1], col = mix(C.b, C.d, q[2] + (q[0] > 0 ? 0.12 : 0));
        ctx.fillStyle = col; ctx.strokeStyle = C.o; ctx.lineWidth = lw;
        ctx.beginPath(); ell(ctx, cx, -rh, lrx, rh, 0); ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = rgba(C.l, 0.85); ctx.beginPath(); ell(ctx, -rw * 0.42, -rh * 1.4, rw * 0.1, rh * 0.32, 0.25); ctx.fill();
      ctx.fillStyle = rgba(C.l, 0.6); ctx.beginPath(); ell(ctx, -rw * 0.08, -rh * 1.45, rw * 0.07, rh * 0.28, 0.1); ctx.fill();
      top = -rh * 1.92;
    }
    // stem
    var sw = Math.max(2, rw * 0.17), sh = Math.max(3, rw * 0.32);
    ctx.fillStyle = '#9A8A52'; ctx.strokeStyle = '#5E5230'; ctx.lineWidth = Math.max(1, lw * 0.8);
    ctx.beginPath(); ctx.moveTo(-sw / 2, top + sw * 0.4); ctx.quadraticCurveTo(-sw * 0.4, top - sh * 0.6, sw * 0.2, top - sh); ctx.lineTo(sw * 0.9, top - sh * 0.85); ctx.quadraticCurveTo(sw * 0.4, top - sh * 0.4, sw / 2, top + sw * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (face > 0.01) {
      var fy = P0.n ? -rh * 0.95 : -rh * 0.6, fs = (P0.n ? rh : rw) * 0.36;
      ctx.globalAlpha *= clamp01(face);
      eye(ctx, -fs * 1.1, fy - fs * 0.35, fs * 0.33, happy); eye(ctx, fs * 1.1, fy - fs * 0.35, fs * 0.33, happy);
      cheeks(ctx, -fs * 1.75, fs * 1.75, fy + fs * 0.25, fs * 0.3);
      smile(ctx, 0, fy + fs * 0.2, fs * 0.55, 0.9, C.o);
    }
    ctx.restore();
    return top;
  }
  /** a patch pumpkin; origin = bottom centre (on the soil), size = full height (px); kind 0 round orange | 1 little cream-white
   *  | 2 striped green-gold gourd; color is ignored (each kind has its own soft colour); grow 0..1: 0–0.3 a curly vine sprout,
   *  0.2–0.55 a big leaf unfolds (+ a little blossom), 0.45–1 the pumpkin swells; > 1 (spring overshoot, ≤ 1.35) squash-and-
   *  stretch; t (s) a gentle wobble */
  function drawFlower(ctx, size, kind, color, grow, t) {
    if (!ctx) return;
    var S = num(size, 60); if (!(S > 2)) return;
    var g = Math.max(0, Math.min(1.35, num(grow, 1))), tt = num(t, 0), k = Math.round(num(kind, 0));
    k = ((k % 3) + 3) % 3;
    if (g <= 0.001) return;
    var P0 = PUMPKIN[k], lw = Math.max(1, S * 0.028), sp = ease(g / 0.3), lf = ease((g - 0.2) / 0.35), ps = g > 1 ? 1 : ease((g - 0.45) / 0.55);
    var over = g > 1 ? g - 1 : 0, sx = 1 + over * 0.9, sy = 1 - over * 0.6;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, S * 0.36 * Math.max(sp, 0.3) * (0.5 + 0.5 * ps), S * 0.04, 0, 'rgba(60,45,30,0.22)');
    ctx.rotate(Math.sin(tt * 1.6 + S) * 0.035 * Math.min(1, g));
    // the vine along the soil + a curly tendril + the big leaf behind
    var vl = S * 0.42 * sp;
    if (vl > 0.5) {
      ctx.strokeStyle = PLANT.vine; ctx.lineWidth = Math.max(1.2, S * 0.035); ctx.beginPath(); ctx.moveTo(S * 0.05, -S * 0.02); ctx.quadraticCurveTo(-vl * 0.4, -S * 0.1 * sp, -vl, -S * 0.04); ctx.stroke();
      tendril(ctx, -vl, -S * 0.04, S * 0.12, -1, Math.max(1, S * 0.018), sp);
      drawLeaf(ctx, -vl * 0.5, -S * 0.06, S * 0.12 * sp, Math.PI + 0.9, 0.42, lw * 0.8);
    }
    if (lf > 0.01) {
      pumpkinLeaf(ctx, S * 0.2, -S * 0.04, S * 0.3 * lf, 0.75 + Math.sin(tt * 1.3 + k) * 0.05, lw);
      pumpkinLeaf(ctx, -S * 0.14, -S * 0.03, S * 0.22 * lf, -0.7 + Math.sin(tt * 1.5 + k) * 0.05, lw);
    }
    // a little yellow blossom before the pumpkin comes
    var bl = ease((g - 0.25) / 0.15) * (1 - ease((g - 0.55) / 0.15));
    if (bl > 0.02 && ps < 0.6) {
      ctx.save(); ctx.translate(0, -S * 0.12 * bl); ctx.scale(bl, bl);
      for (var i = 0; i < 5; i++) { ctx.save(); ctx.rotate(i * TAU / 5); ctx.fillStyle = '#F7D774'; ctx.strokeStyle = '#C9A030'; ctx.lineWidth = lw * 0.7; ctx.beginPath(); petal(ctx, S * 0.1, S * 0.05); ctx.fill(); ctx.stroke(); ctx.restore(); }
      dot(ctx, 0, 0, S * 0.03, '#E9A23B');
      ctx.restore();
    }
    if (ps > 0.01) {
      var swell = g > 1 ? 1 : ps, rw = S * P0.rw * (0.25 + 0.75 * swell), rh = S * P0.rh * (0.25 + 0.75 * swell);
      ctx.save(); ctx.scale(sx, sy);
      pumpkinBody(ctx, P0, rw, rh, lw, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  function petal(ctx, L, wd) { ctx.moveTo(0, 0); ctx.quadraticCurveTo(wd, L * 0.45, 0, L); ctx.quadraticCurveTo(-wd, L * 0.45, 0, 0); ctx.closePath(); }

  /** the blue prize rosette: a pleated blue ring, a cream-gold centre with a star, two ribbon tails; origin = centre, r = radius */
  function rosette(ctx, r, t) {
    ctx.save(); ctx.lineJoin = 'round';
    var B = '#4F86D6', BD = '#2F5FA8', BL = '#A6C8F2';
    // the tails
    [-1, 1].forEach(function (sg) {
      ctx.save(); ctx.rotate(sg * 0.32 + Math.sin(t * 3 + sg) * 0.05);
      ctx.fillStyle = sg < 0 ? B : mix(B, BD, 0.25); ctx.strokeStyle = BD; ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath(); ctx.moveTo(-r * 0.32, r * 0.3); ctx.lineTo(r * 0.32, r * 0.3); ctx.lineTo(r * 0.34, r * 1.85); ctx.lineTo(0, r * 1.6); ctx.lineTo(-r * 0.34, r * 1.85); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    // the pleated ring
    ctx.fillStyle = B; ctx.strokeStyle = BD; ctx.lineWidth = Math.max(1, r * 0.07); ctx.beginPath();
    for (var i = 0; i <= 24; i++) { var a = i * TAU / 24, rr = i % 2 ? r : r * 0.86; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(rr, 0); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(BL, 0.8); ctx.lineWidth = Math.max(1, r * 0.05); ctx.beginPath();
    for (i = 0; i < 12; i++) { a = i * TAU / 12; ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84); }
    ctx.stroke();
    // the centre button with a star
    dot(ctx, 0, 0, r * 0.58, '#F8E3A0'); ctx.strokeStyle = '#B9922E'; ctx.lineWidth = Math.max(1, r * 0.06); ctx.beginPath(); circ(ctx, 0, 0, r * 0.58); ctx.stroke();
    ctx.fillStyle = '#E9B93A'; ctx.beginPath(); var sp = starPts(r * 0.4, r * 0.17, 5); ctx.moveTo(sp[0][0], sp[0][1] - 2 * r / 51); for (i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1] - 2 * r / 51); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -r * 0.2, -r * 0.25, r * 0.14, r * 0.08, -0.6); ctx.fill();
    ctx.restore();
  }
  /** the giant prize pumpkin (finale); origin = bottom centre (on the ground), size = width (px); open 0..1: it swells in three
   *  wobbly pulses (0 → 0.6), at open ≥ 0.6 the blue rosette pops on (back-out), then a happy face; t (s) wobble + sparkles.
   *  The pumpkin's centre is at y ≈ −0.42·size, its stem top ≈ −0.98·size; the rosette sits on its upper-right shoulder
   *  (≈ +0.36, −0.30)·size from the centre, clear of the face. */
  function drawBloom(ctx, size, open, t) {
    if (!ctx) return;
    var W = num(size, 160); if (!(W > 2)) return;
    var a = clamp01(open), tt = num(t, 0), lw = Math.max(1.5, W * 0.014);
    var gp = clamp01(a / 0.6), base = 0.62 + 0.38 * ease(gp), pulse = Math.sin(gp * Math.PI * 3) * (1 - gp * 0.6) * 0.07;
    var sx = base * (1 + pulse), sy = base * (1 - pulse * 0.8);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, W * 0.48 * sx, W * 0.05, 0, 'rgba(50,70,40,0.22)');
    ctx.rotate(Math.sin(tt * 1.4) * 0.02);
    // leaves at the base and two curly tendrils
    pumpkinLeaf(ctx, -W * 0.34 * sx, -W * 0.02, W * 0.3, -0.85 + Math.sin(tt * 1.7) * 0.04, lw);
    pumpkinLeaf(ctx, W * 0.36 * sx, -W * 0.02, W * 0.27, 0.9 + Math.sin(tt * 1.5 + 1) * 0.04, lw);
    tendril(ctx, -W * 0.5 * sx, -W * 0.06, W * 0.12, -1, Math.max(1, W * 0.012), 1);
    var P0 = PUMPKIN[0], rw = W * 0.5 * sx, rh = W * 0.42 * sy;
    var face = ease((a - 0.3) / 0.3), happy = a > 0.92 ? 1 : 0;
    var top = pumpkinBody(ctx, P0, rw, rh, lw, face, happy);
    // little vine curl on the stem
    tendril(ctx, W * 0.05, top - W * 0.04, W * 0.08, 1, Math.max(1, W * 0.01), ease(gp));
    // the prize rosette pops on at open ≥ 0.6
    if (a >= 0.6) {
      var rk = backOut((a - 0.6) / 0.25), rr = W * 0.13 * rk;
      if (rr > 0.5) { ctx.save(); ctx.translate(W * 0.36 * sx, -rh - W * 0.3 * sy); ctx.rotate(0.15 + Math.sin(tt * 2.2) * 0.04); rosette(ctx, rr, tt); ctx.restore(); }
      for (var i = 0; i < 5; i++) {   // twinkles around it
        var k = Math.sin(tt * 3 + i * 1.7); if (k < 0.4) continue;
        var an = i * TAU / 5 + 0.4, x = Math.cos(an) * W * 0.6, y = -rh + Math.sin(an) * W * 0.5, s = W * 0.03 * (k - 0.3);
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.95, (k - 0.4) * 2).toFixed(3) + ')'; ctx.beginPath(); starPath(ctx, x, y, s * 1.6, s * 0.45); ctx.fill();
      }
    }
    ctx.restore();
  }
  /** a glowing pumpkin seed (origin = centre, radius r); its sparkle trail points to −x */
  function drawSeed(ctx, r, t) {
    if (!ctx) return;
    r = num(r, 10); if (!(r > 0.5)) return;
    var tt = num(t, 0);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    softDot(ctx, 0, 0, r * 3.2, '#FFE79A', 0.55);
    for (var i = 0; i < 6; i++) {
      var x = -r * (1.8 + i * 1.5), y = Math.sin(tt * 9 + i * 1.3) * r * 0.5, s = r * (0.75 - i * 0.1), a = 0.95 - i * 0.14;
      if (s <= 0.2 || a <= 0) continue;
      ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : '#FFE58A', a); ctx.beginPath(); starPath(ctx, x, y, s, s * 0.3); ctx.fill();
    }
    ctx.save(); ctx.rotate(Math.PI / 2 + Math.sin(tt * 6) * 0.2);
    // a flat cream pumpkin seed: a teardrop with a raised rim
    var seed = function (c) { c.moveTo(0, -r * 1.2); c.bezierCurveTo(r * 0.95, -r * 0.8, r * 0.9, r * 0.95, 0, r * 1.05); c.bezierCurveTo(-r * 0.9, r * 0.95, -r * 0.95, -r * 0.8, 0, -r * 1.2); c.closePath(); };
    ctx.fillStyle = '#F6EBCB'; ctx.strokeStyle = '#B59A68'; ctx.lineWidth = Math.max(1, r * 0.15); ctx.beginPath(); seed(ctx); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,175,125,0.8)'; ctx.lineWidth = Math.max(0.8, r * 0.1); ctx.save(); ctx.scale(0.72, 0.78); ctx.beginPath(); seed(ctx); ctx.stroke(); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ell(ctx, -r * 0.28, -r * 0.3, r * 0.14, r * 0.38, 0.2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); starPath(ctx, r * 0.9, -r * 0.9, r * 0.7 * (0.6 + 0.4 * Math.sin(tt * 7)), r * 0.18); ctx.fill();
    ctx.restore();
  }

  // ================================================================= PIGLET peeking out of a mud puddle (origin = puddle surface centre)
  var PIGLET = C3('#F4C4BE', '#E3A39C', '#FCE2DE'), PIG_SNOUT = C3('#EFA9A4', '#C9787A', '#F9CFCB'), PIG_LINE = '#B9706E';
  var MUD = { b: '#9C7A5A', d: '#7A5C40', l: '#B8966E' };
  /** size = head width, a = 0..1 (0 under the mud … 1 fully up, front trotters on the rim) */
  function drawFish(ctx, size, a) {
    if (!ctx) return;
    var S = num(size, 60), v = clamp01(a); if (!(S > 1)) return;
    var R = S * 0.5, lw = Math.max(1.5, S * 0.04), cy = -R * 0.5 + (1 - v) * R * 1.8;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // a low grassy mound under the puddle so it sits on the ground (not floating), then the mud puddle: rim, glossy top, splats
    ctx.fillStyle = 'rgba(60,70,40,0.18)'; ctx.beginPath(); ell(ctx, 0, R * 0.34, S * 1.12, S * 0.2, 0); ctx.fill();
    ctx.fillStyle = '#A9CF86'; ctx.strokeStyle = '#8DB86C'; ctx.lineWidth = Math.max(1, lw * 0.7);
    ctx.beginPath(); ctx.moveTo(-S * 1.08, R * 0.3); ctx.quadraticCurveTo(-S * 0.9, -R * 0.02, 0, -R * 0.02); ctx.quadraticCurveTo(S * 0.9, -R * 0.02, S * 1.08, R * 0.3); ctx.quadraticCurveTo(0, R * 0.52, -S * 1.08, R * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8DB86C'; ctx.lineWidth = Math.max(1, S * 0.025); ctx.beginPath();
    [[-1.0, -0.06, -0.22], [-0.9, 0.04, -0.2], [0.92, 0.02, -0.22], [1.02, 0.08, -0.18], [-0.55, 0.06, -0.16], [0.6, 0.08, -0.14]].forEach(function (q) { var x = q[0] * S, y = R * 0.26; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + q[1] * S, y - S * 0.05, x + q[1] * S * 2, y + q[2] * S); });
    ctx.stroke();
    ctx.fillStyle = rgba(MUD.d, 0.5); ctx.beginPath(); ell(ctx, 0, R * 0.2, S * 0.92, S * 0.2, 0); ctx.fill();
    ctx.fillStyle = MUD.d; ctx.beginPath(); ell(ctx, 0, R * 0.16, S * 0.9, S * 0.22, 0); ctx.fill();
    ctx.fillStyle = MUD.b; ctx.beginPath(); ell(ctx, 0, R * 0.12, S * 0.84, S * 0.18, 0); ctx.fill();
    ctx.fillStyle = rgba(MUD.l, 0.7); ctx.beginPath(); ell(ctx, -S * 0.32, R * 0.05, S * 0.28, S * 0.045, 0); ctx.fill();
    [[-0.95, 0.12, 0.07], [0.98, 0.2, 0.05], [0.7, 0.34, 0.04]].forEach(function (q) { ctx.fillStyle = MUD.b; ctx.beginPath(); ell(ctx, q[0] * S, q[1] * S * 0.5, q[2] * S, q[2] * S * 0.55, 0); ctx.fill(); });
    if (v > 0.001) {
      ctx.save(); ctx.beginPath(); ctx.rect(-S * 2, -S * 3, S * 4, S * 3 + R * 0.1); ctx.clip();
      ctx.translate(0, cy);
      var head = function (t) { ell(t, 0, 0, R, R * 0.86, 0); };
      var earL = function (t) { rpoly(t, [[-R * 0.78, -R * 0.42], [-R * 0.86, -R * 1.12], [-R * 0.3, -R * 0.78]], R * 0.12); };
      var earR = function (t) { rpoly(t, [[R * 0.78, -R * 0.42], [R * 0.86, -R * 1.12], [R * 0.3, -R * 0.78]], R * 0.12); };
      [earL, earR].forEach(function (e, i) {
        ctx.fillStyle = PIGLET.base; ctx.strokeStyle = PIG_LINE; ctx.lineWidth = lw; ctx.beginPath(); e(ctx); ctx.fill(); ctx.stroke();
        ctx.fillStyle = PIG_SNOUT.base; ctx.beginPath(); ell(ctx, (i ? 1 : -1) * R * 0.66, -R * 0.82, R * 0.1, R * 0.2, (i ? -1 : 1) * 0.25); ctx.fill();
      });
      ctx.fillStyle = PIGLET.base; ctx.beginPath(); head(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); head(ctx); ctx.clip();
      ctx.fillStyle = PIGLET.dark; ctx.beginPath(); ell(ctx, R * 0.2, R * 0.3, R * 1.1, R * 0.8, 0); ctx.fill();
      ctx.fillStyle = PIGLET.base; ctx.beginPath(); ell(ctx, -R * 0.08, -R * 0.08, R * 0.95, R * 0.78, 0); ctx.fill();
      ctx.fillStyle = rgba(MUD.b, 0.55); ctx.beginPath(); ell(ctx, R * 0.45, -R * 0.55, R * 0.22, R * 0.13, 0.4); ctx.fill();   // a mud smudge
      ctx.fillStyle = rgba(MUD.b, 0.8); ctx.fillRect(-R * 1.1, R * 0.62, R * 2.2, R * 0.4);   // mud line on the chin
      ctx.restore();
      ctx.strokeStyle = PIG_LINE; ctx.lineWidth = lw; ctx.beginPath(); head(ctx); ctx.stroke();
      ctx.fillStyle = rgba(PIGLET.light, 0.8); ctx.beginPath(); ell(ctx, -R * 0.42, -R * 0.42, R * 0.22, R * 0.1, -0.5); ctx.fill();
      eye(ctx, -R * 0.38, -R * 0.2, R * 0.13, 0); eye(ctx, R * 0.38, -R * 0.2, R * 0.13, 0);
      cheeks(ctx, -R * 0.64, R * 0.64, R * 0.16, R * 0.15);
      // the snout: an oval disc with two nostrils, and a round "o" mouth blowing bubbles
      ctx.fillStyle = PIG_SNOUT.base; ctx.strokeStyle = PIG_LINE; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ell(ctx, 0, R * 0.16, R * 0.34, R * 0.24, 0); ctx.fill(); ctx.stroke();
      oval(ctx, -R * 0.12, R * 0.16, R * 0.06, R * 0.1, 0, PIG_SNOUT.dark); oval(ctx, R * 0.12, R * 0.16, R * 0.06, R * 0.1, 0, PIG_SNOUT.dark);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ell(ctx, -R * 0.14, R * 0.03, R * 0.1, R * 0.04, -0.2); ctx.fill();
      ctx.fillStyle = '#B4584A'; ctx.beginPath(); ell(ctx, 0, R * 0.52, R * 0.09, R * 0.08, 0); ctx.fill();
      ctx.restore();
      // mud ripples at the surface + the little trotters on the rim
      var k = Math.min(1, v * 1.6);
      ctx.strokeStyle = rgba(MUD.l, 0.9 * k); ctx.lineWidth = Math.max(1.5, S * 0.04);
      ctx.beginPath(); ctx.ellipse(0, R * 0.08, R * 1.08, S * 0.07, 0, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.strokeStyle = rgba(MUD.l, 0.5 * k); ctx.lineWidth = Math.max(1, S * 0.025);
      ctx.beginPath(); ell(ctx, 0, R * 0.12, S * 0.72, S * 0.15, 0); ctx.stroke();
      if (v > 0.6) {
        var hk = ease((v - 0.6) / 0.4);
        [-1, 1].forEach(function (sg) {
          var hx = sg * R * 0.92, hy = R * 0.04;
          ctx.fillStyle = PIGLET.base; ctx.strokeStyle = PIG_LINE; ctx.lineWidth = lw * 0.7;
          ctx.beginPath(); ell(ctx, hx, hy, R * 0.2 * hk + 0.3, R * 0.13 * hk + 0.3, 0); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#8A5A50'; ctx.lineWidth = Math.max(1, lw * 0.6); ctx.beginPath(); ctx.moveTo(hx, hy - R * 0.02); ctx.lineTo(hx, hy + R * 0.12 * hk); ctx.stroke();
        });
      }
    }
    ctx.restore();
  }


  function clearCache() {
    pcache = {}; pN = 0; bcache = {}; geomCache = {}; specCache = {}; eggCache = {}; dotsCache = {};
    Object.keys(layerCache).forEach(function (k) { freeLayer(layerCache[k]); }); layerCache = {}; layerOrder = [];
    Object.keys(boardCache).forEach(function (k) { boardCache[k].width = 0; }); boardCache = {}; boardOrder = [];
    Object.keys(spriteCache).forEach(function (k) { spriteCache[k].c.width = 0; }); spriteCache = {}; spriteOrder = [];
    measureCtx = null;
  }

  FW.PuzzleArt = {
    drawPiece: drawPiece, drawShadow: drawShadow, pieceBox: pieceBox, drawBoard: drawBoard, drawEaselLegs: drawEaselLegs, drawTray: drawTray,
    drawTrain: drawTrain, drawHayFront: drawHayFront, drawRope: drawRope, drawPost: drawPost, drawPeg: drawPeg, drawBloom: drawBloom, drawFlower: drawFlower, drawSeed: drawSeed,
    drawBubble: drawBubble, drawIcon: drawIcon, drawGhostHand: drawGhostHand, sceneBusy: sceneBusy, drawFish: drawFish, eggSpots: eggSpots,
    pal: pal, PALETTE: FALLBACK, FONT: FONT, OBJECTS: OBJECTS, SHAPES: SHAPES, ANIMALS: ANIMALS, SCENES: SCENES, SCENE_ALIAS: SCENE_ALIAS,
    thingKey: thingKey, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : this);
