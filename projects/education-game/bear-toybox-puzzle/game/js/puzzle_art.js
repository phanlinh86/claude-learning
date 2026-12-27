/* Lulu's Toy Box Puzzle — TB.PuzzleArt (character artist B), DESIGN §D.2 / §D.3 / §D.5 / §3 / §4.2. Everything here is drawn by
 * code on a 2D canvas (Rainbow Cloud Land: calm watercolour pictures on cream paper in a fluffy cloud frame, pieces standing
 * in the fluff of cloud puffs towed by a little hot-air balloon tug).
 *
 *   drawPiece(ctx, thing, size, opt)   origin = piece CENTRE, size = the piece's longest side (px).
 *       thing = { kind: 'obj'|'shape'|'eggs'|'dots'|'animal'|'glyph', obj?, color?, shape?, n?, animal?, text? }
 *               (kind 'eggs' = RAINDROPS, the counting pieces; 'bunch' is kept as an alias of 'eggs')
 *       opt   = { glow 0..1 (gold halo), lift 0..1 (drop shadow below), dim 0..1, count -1|0..n (lit drops / dots: the
 *                 first `count` get a white ring), alive 0..1 (the "comes alive" pose), season 0..3, t (s, idle phase) }
 *       obj ∈ kite, umbrella, boot, bucket, can, pinwheel, lantern, birdhouse   (thing.color = answer colour = the body;
 *             details neutral: umbrella shaft + J handle wood, pinwheel stick wood + cream pin, lantern glass cream …)
 *       animal ∈ bird, duck, rabbit, owl, cat, butterfly, bee, turtle   (stickers, 6 px white border)
 *   drawShadow(ctx, thing, size, opt)  the empty slot: EXACTLY the piece's silhouette (same paths / same text drawing),
 *       styled per §3 (rgba(40,36,60,.30) fill, 4 px darker inner rim, inner bevel, dashed light outline 10/8).
 *       opt = { glow 0..1 (pulsing gold rim), alpha 0..1 }
 *   pieceBox(thing, size) → { w, h }   the visible bounding box; max(w, h) === size (the longest side is `size`).
 *   eggSpots(n, size) → [{ x, y, r, w, h, rot, x0, y0 }] raindrop centres (px, relative to the piece centre, counting order:
 *       top row left → right, then down), r = half the drop height, w/h/x0/y0 = its (rotated) box incl. the outline — count fx.
 *   drawBoard(ctx, board, scene, season, opt)   origin = board top-left; board = { w, h, r, frame? }. A fluffy scalloped white
 *       cloud frame OUTSIDE (#FFFFFF, lilac shade #DCD3E8, outline #B7AECB; thickness opt.frame || board.frame || 22), a calm
 *       watercolour picture on cream paper inside, clipped to the rounded rect. scene ∈ castle | village | raingarden | meadow |
 *       hill | bridge (topic and older scene names map via SCENE_ALIAS). season = mood 0 morning, 1 noon, 2 sunset, 3 night.
 *       opt = { shine 0..1, alive 0..1, t (s), frame, flip }
 *   drawEaselLegs(ctx, board)          origin = board top-left (call BEFORE drawBoard): a soft cloud pillar (two stacked cloud
 *       puffs) from behind the board down to the meadow; board = { w, h, frame?, ground? (board-local y, default 1.6 × h) }.
 *   sceneBusy(scene, w, h, opt) → [{x, y, w, h}] busy scenery boxes (board-local) slots should avoid (opt.flip mirrors).
 *   drawTrain(ctx, line, season, t)    one whole convoy of w.lines[i] in world px (the hot-air balloon tug at the right, a
 *       towing rope, fluffy cloud puffs for the wagons; no wheels) — drawn BEHIND the pieces; see the block comment at the
 *       convoy section for the exact coordinate contract.
 *   drawHayFront(ctx, x, y, w, hay, season, t)   cloud fluff tufts IN FRONT of a standing piece's bottom (x = base centre,
 *       y = puff top incl. bob, w = piece width, hay 0..1 = the fluff puff when it is pulled out / lands).
 *   drawTray(ctx, tray, season, opt)   a faint soft lilac shadow along a tray row; tray = { x, y, w, h, spots? } in the
 *       CURRENT coordinates; opt = { item (px, default 112), ground (y px of the ground line, default tray.y + tray.h), t }.
 *   drawRope / drawPost / drawPeg      REMOVED with the washing line — kept only as no-op stubs so old calls cannot crash.
 *   drawBloom(ctx, size, open, t)      the giant bamboo shoot, origin = BOTTOM CENTRE (on the cloud), size = width; open 0..1:
 *       swells in three wobbly pulses, a gold star ribbon pops on at open ≥ 0.6, then a happy face; two tall stalks behind it;
 *       total height ≈ 1.5 × size (the shoot's face ≈ −0.42·size).
 *   drawFlower(ctx, size, kind, color, grow, t)   a bamboo patch plant, origin = BOTTOM CENTRE, size = full height (px);
 *       kind 0 a tall bamboo cluster, 1 a stalk with a tiny pale pink blossom, 2 a short fat young shoot (color is ignored);
 *       grow 0..1 (a sprout pops up → the segments grow one by one with a springy overshoot → two leaves unfold; > 1 overshoot
 *       = squash-and-stretch), t sway.
 *   drawSeed(ctx, r, t)                a glowing green bamboo seed, origin = centre, r = seed radius; its sparkle trail points
 *       to −x (rotate the ctx to the flight direction).
 *   drawFish(ctx, size, a)             the baby sky whale peeking out of a cloud pool, origin = the pool surface centre,
 *                                      size = head width, a = 0..1 (0 hidden … 1 fully up, flippers on the rim, a little spout)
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
  var TB = G.TB = G.TB || {};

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
  var OBJECTS = ['car', 'ball', 'drum', 'boat', 'kite', 'top', 'bucket', 'umbrella'];   // DESIGN §D.2
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['bird', 'duck', 'rabbit', 'owl', 'cat', 'butterfly', 'bee', 'turtle'];
  var SCENES = ['playroom', 'blockcastle', 'teaparty', 'playmat', 'dollhouse', 'abcwall'];
  // topic names and the older scene names (cloud land / farm / garden / town forks) → toy-room scenes
  var SCENE_ALIAS = {
    colors: 'playroom', shapes: 'blockcastle', count: 'teaparty', animals: 'playmat', initial: 'playmat', size: 'dollhouse',
    letters: 'abcwall', lower: 'abcwall', add: 'abcwall', sub: 'abcwall', oddeven: 'abcwall',
    castle: 'playroom', village: 'blockcastle', raingarden: 'teaparty', meadow: 'playmat', hill: 'dollhouse', bridge: 'abcwall',
    yard: 'playroom', barn: 'blockcastle', henhouse: 'teaparty', field: 'dollhouse', fence: 'abcwall',
    beds: 'playroom', street: 'playroom', cove: 'playroom', shed: 'blockcastle', sails: 'blockcastle', orchard: 'teaparty', balloons: 'teaparty', cave: 'teaparty',
    pond: 'playmat', park: 'playmat', lagoon: 'playmat', lawn: 'dollhouse', shore: 'dollhouse', deck: 'abcwall'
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
    var P = TB.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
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


  // ================================================================= OBJECTS (thing.color) — toys from Lulu's toy box (DESIGN §D.2)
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
  function twinkle(ctx, x, y, s, a) { if (a > 0.02 && s > 0.2) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.95, a).toFixed(3) + ')'; ctx.beginPath(); starPath(ctx, x, y, s, s * 0.32); ctx.fill(); } }

  // --- car: a chunky wooden toy car, side view facing right (body = answer colour, cream windows, dark grey wheels)
  var carBody = function (t) { rrect(t, -50, -10, 100, 34, 13); };
  var carCab = function (t) { rpoly(t, [[-32, -8], [-22, -40], [16, -40], [34, -8]], [3, 9, 9, 3]); };
  var carWheels = function (t) { circ(t, -27, 27, 15); circ(t, 27, 27, 15); };
  // --- ball: a play ball (answer colour) with ONE curved cream band and a shine
  var ballB = function (t) { circ(t, 0, 0, 48); };
  // --- drum: a toy drum (side = answer colour, cream skin, cream zig-zag cord), two drumsticks crossed on top
  var drumBody = function (t) {
    t.moveTo(-40, -12); t.lineTo(-40, 28); t.ellipse(0, 28, 40, 11, 0, Math.PI, 0, true);
    t.lineTo(40, -12); t.ellipse(0, -12, 40, 11, 0, 0, Math.PI, true); t.closePath();
  };
  var drumStickA = function (t) { t.moveTo(-30, -50); t.lineTo(10, -17); };
  var drumStickB = function (t) { t.moveTo(30, -50); t.lineTo(-10, -17); };
  var drumTips = function (t) { circ(t, -31, -51, 6.5); circ(t, 31, -51, 6.5); };
  // --- boat: a toy sailboat (hull = answer colour, cream sails, a wooden mast, a little pennant)
  var boatHull = function (t) { rpoly(t, [[-50, 10], [50, 10], [34, 40], [-34, 40]], [5, 5, 11, 11]); };
  var boatMast = function (t) { rrect(t, -3, -54, 6, 66, 3); };
  var boatSail = function (t) { rpoly(t, [[5, -50], [5, 4], [42, 4]], [3, 3, 3]); };
  var boatJib = function (t) { rpoly(t, [[-5, -40], [-5, 4], [-34, 4]], [3, 3, 3]); };
  var boatFlag = function (t) { rpoly(t, [[3, -54], [20, -49], [3, -44]], [1, 2, 1]); };
  // --- top: a spinning top (body = answer colour, a wooden handle with a knob and a wooden tip)
  var topHandle = function (t) { rrect(t, -6, -52, 12, 28, 5); };
  var topKnob = function (t) { circ(t, 0, -54, 8.5); };
  var topBody = function (t) {
    t.moveTo(-14, -27); t.lineTo(14, -27); t.bezierCurveTo(38, -24, 50, -10, 47, 2); t.bezierCurveTo(42, 18, 16, 32, 5, 39);
    t.lineTo(-5, 39); t.bezierCurveTo(-16, 32, -42, 18, -47, 2); t.bezierCurveTo(-50, -10, -38, -24, -14, -27); t.closePath();
  };
  var topTip = function (t) { rpoly(t, [[-6, 36], [6, 36], [0, 50]], [2, 2, 2]); };
  // --- umbrella: a doll's umbrella, a scalloped dome canopy (answer colour), a neutral wooden shaft with a J handle and a tip
  var UPX = [52, 31.2, 10.4, -10.4, -31.2, -52];
  var umbCanopy = function (t) {
    t.moveTo(-52, -8); t.bezierCurveTo(-52, -40, -28, -54, 0, -54); t.bezierCurveTo(28, -54, 52, -40, 52, -8);
    for (var i = 0; i < 5; i++) t.quadraticCurveTo((UPX[i] + UPX[i + 1]) / 2, 3, UPX[i + 1], -8);
    t.closePath();
  };
  var umbTip = function (t) { rrect(t, -3.5, -64, 7, 12, 3); };
  var umbShaft = function (t) { t.moveTo(0, -10); t.lineTo(0, 32); t.quadraticCurveTo(0, 48, -12, 48); t.quadraticCurveTo(-24, 48, -24, 36); };
  // --- kite (diamond + tail with two bows)
  var KITE = [[-6, -50], [28, -26], [2, 14], [-36, -18]], KC = [-3, -22];
  var kiteQuad = function (t) { rpoly(t, KITE, 4); };
  var kiteTail = function (t) { t.moveTo(2, 14); t.bezierCurveTo(16, 26, 18, 44, 44, 46); };
  var TAILP = [[2, 14], [16, 26], [18, 44], [44, 46]];
  var kiteBows = [0.42, 0.72].map(function (s, i) { var p = bez(TAILP[0], TAILP[1], TAILP[2], TAILP[3], s); return bowB(p[0], p[1], 6, 0.5 + i * 0.4); });
  // --- bucket: a sand pail (tapered tub, a rolled rim, a wire bail handle with two lugs, a heap of sand inside)
  var bucketBody = function (t) { rpoly(t, [[-35, -16], [35, -16], [26, 42], [-26, 42]], [4, 4, 9, 9]); };
  var bucketRim = function (t) { rrect(t, -40, -23, 80, 12, 6); };
  var bucketHandle = function (t) { t.moveTo(-37, -15); t.bezierCurveTo(-40, -66, 40, -66, 37, -15); };
  var bucketLugs = function (t) { circ(t, -37, -15, 5); circ(t, 37, -15, 5); };
  var SAND = '#EED9AA', SANDD = '#D2B57E';

  function wheel(ctx, key, x, y, r, spin) {
    cel(ctx, key, function (t) { circ(t, x, y, r); }, N.tyre, { s: 2.5, hl: [x - r * 0.35, y - r * 0.4, r * 0.25, r * 0.14, -0.6] });
    dot(ctx, x, y, r * 0.48, N.cream.base); ctx.strokeStyle = N.cream.dark; ctx.lineWidth = 1.6; ctx.beginPath(); circ(ctx, x, y, r * 0.48); ctx.stroke();
    ctx.strokeStyle = rgba(N.cream.dark, 0.8); ctx.lineWidth = 1.6; ctx.beginPath();
    for (var i = 0; i < 3; i++) { var a = spin + i * TAU / 3; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42); }
    ctx.stroke();
    dot(ctx, x, y, r * 0.14, N.wood.dark);
  }

  var OBJ = {
    car: { sil: [carCab, carBody, carWheels], knob: [-4, 6], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, hop = al * Math.abs(Math.sin(tt * 7)) * 2.5, spin = al * tt * 8;
      ctx.save(); ctx.translate(0, -hop); rotAbout(ctx, 0, 24, al * Math.sin(tt * 7) * 0.025);
      cel(ctx, 'car.cab', carCab, c, { s: 4, hl: false, inner: function (x) {
        x.fillStyle = N.cream.base; x.strokeStyle = rgba(lineOf(c), 0.85); x.lineWidth = 2;
        x.beginPath(); rpoly(x, [[-24, -10], [-17, -33], [-4, -33], [-4, -10]], [2, 5, 2, 2]); x.fill(); x.stroke();
        x.beginPath(); rpoly(x, [[2, -10], [2, -33], [12, -33], [24, -10]], [2, 2, 5, 2]); x.fill(); x.stroke();
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); ell(x, -12, -26, 2.2, 5, 0.35); ell(x, 9, -26, 2.2, 5, 0.35); x.fill();
      } });
      cel(ctx, 'car.body', carBody, c, { s: 5, hl: [-30, -3, 12, 2.6, 0], inner: function (x) {
        x.strokeStyle = rgba(lineOf(c), 0.5); x.lineWidth = 1.8; x.beginPath(); x.moveTo(-2, -8); x.lineTo(-2, 20); x.stroke();   // door line
        x.fillStyle = rgba(c.light, 0.6); x.fillRect(-52, 4, 104, 3);
      } });
      dot(ctx, 7, 6, 2.4, rgba(lineOf(c), 0.9));                                     // door handle
      cel(ctx, 'car.lamp', function (t) { ell(t, 45, -1, 4, 5, 0); }, N.cream, { s: 1, hl: false });
      cel(ctx, 'car.tail', function (t) { rrect(t, -51, -4, 5, 8, 2); }, N.grey, { s: 1, hl: false, lw: 2 });
      cel(ctx, 'car.bump', function (t) { rrect(t, 38, 14, 14, 7, 3.5); }, N.grey, { s: 1.2, hl: false, lw: 2 });
      ctx.restore();
      wheel(ctx, 'car.wl', -27, 27, 15, spin); wheel(ctx, 'car.wr', 27, 27, 15, spin + 1);
    } },
    ball: { sil: [ballB], knob: [20, -8], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, roll = al * tt * 3.2;
      cel(ctx, 'ball', ballB, c, { s: 6, hl: false, inner: function (x) {
        x.save(); x.rotate(roll);
        // ONE curved cream band: a slice of a big ring centred low-left, so it sweeps across the ball like a beach-ball band
        var BX = -56, BY = 56, R1 = 84, R2 = 66;
        x.fillStyle = N.cream.base; x.beginPath(); x.arc(BX, BY, R1, 0, TAU); x.arc(BX, BY, R2, 0, TAU, true); x.fill('evenodd');
        x.strokeStyle = rgba(lineOf(c), 0.7); x.lineWidth = 2;
        x.beginPath(); x.arc(BX, BY, R1, -1.9, 0.3); x.stroke(); x.beginPath(); x.arc(BX, BY, R2, -1.9, 0.3); x.stroke();
        x.fillStyle = rgba(N.cream.dark, 0.25); x.beginPath(); x.arc(BX, BY, R2 + 4, 0, TAU); x.arc(BX, BY, R2, 0, TAU, true); x.fill('evenodd');
        x.restore();
        x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); ell(x, -20, -25, 11, 6, -0.7); x.fill();
        dot(x, -34, -10, 2.6, 'rgba(255,255,255,0.7)');
      } });
      if (al > 0.05) twinkle(ctx, 30, -36, 7 * al * (0.6 + 0.4 * Math.sin(tt * 5)), al);
    } },
    drum: { sil: [sil(drumStickA, 5.5), sil(drumStickB, 5.5), drumTips, drumBody], knob: [0, 16], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, tap = al * Math.max(0, Math.sin(tt * 9)), tap2 = al * Math.max(0, Math.sin(tt * 9 + Math.PI));
      cel(ctx, 'drum.body', drumBody, c, { s: 5, hl: [-28, 8, 4, 14, 0], inner: function (x) {
        // cream rims (top + bottom) and the cream zig-zag cord between them
        x.fillStyle = N.cream.base;
        x.beginPath(); x.ellipse(0, -9, 41, 11, 0, 0, Math.PI); x.lineTo(-41, -3); x.ellipse(0, -3, 41, 11, 0, Math.PI, 0, true); x.closePath(); x.fill();
        x.beginPath(); x.ellipse(0, 21, 41, 11, 0, 0, Math.PI); x.lineTo(-41, 28); x.ellipse(0, 28, 41, 11, 0, Math.PI, 0, true); x.closePath(); x.fill();
        x.strokeStyle = rgba(N.cream.dark, 0.7); x.lineWidth = 1.4;
        x.beginPath(); x.ellipse(0, -3, 41, 11, 0, 0, Math.PI); x.stroke(); x.beginPath(); x.ellipse(0, 21, 41, 11, 0, 0, Math.PI); x.stroke();
        x.strokeStyle = N.cream.base; x.lineWidth = 3.2; x.lineJoin = 'round'; x.beginPath();
        for (var i = 0; i <= 8; i++) { var xx = -36 + i * 9, yy = (i % 2 ? 19 : 7) + Math.sin((xx / 40) * Math.PI / 2 + Math.PI / 2) * 6; if (i) x.lineTo(xx, yy); else x.moveTo(xx, yy); }
        x.stroke();
        x.strokeStyle = rgba(N.cream.dark, 0.5); x.lineWidth = 1; x.stroke();
      } });
      // the cream skin on top
      cel(ctx, 'drum.skin', function (t) { ell(t, 0, -12, 36, 8.5, 0); }, C3('#FFF6E4', '#C9B38C', '#FFFFFF'), { s: 2, hl: [-14, -14, 9, 2, 0], line: '#C9B38C', lw: 2 });
      // the crossed sticks (lift and tap when alive)
      ctx.save(); rotAbout(ctx, 10, -17, -tap * 0.25); stroke(ctx, drumStickA, N.wood.dark, 5.5); stroke(ctx, drumStickA, N.wood.light, 2.4); cel(ctx, 'drum.tipA', function (t) { circ(t, -31, -51, 6.5); }, N.woodL, { s: 1.5, hl: false, lw: 2.4 }); ctx.restore();
      ctx.save(); rotAbout(ctx, -10, -17, tap2 * 0.25); stroke(ctx, drumStickB, N.wood.dark, 5.5); stroke(ctx, drumStickB, N.wood.light, 2.4); cel(ctx, 'drum.tipB', function (t) { circ(t, 31, -51, 6.5); }, N.woodL, { s: 1.5, hl: false, lw: 2.4 }); ctx.restore();
      if (al > 0.05) { twinkle(ctx, -44, -30, 6 * tap, tap); twinkle(ctx, 44, -30, 6 * tap2, tap2); }
    } },
    boat: { sil: [boatMast, boatFlag, boatSail, boatJib, boatHull], knob: [0, 24], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.save(); rotAbout(ctx, 0, 40, al * Math.sin(tt * 2.6) * 0.07);
      cel(ctx, 'boat.mast', boatMast, N.wood, { s: 1.5, hl: false, lw: 2.6 });
      cel(ctx, 'boat.flag', boatFlag, c, { s: 1.2, hl: false, lw: 2.2 });
      cel(ctx, 'boat.sail', boatSail, C3('#FFF6E4', '#B8A27E', '#FFFFFF'), { s: 3, hl: false, line: '#B8A27E', inner: function (x) {
        x.strokeStyle = rgba('#B8A27E', 0.5); x.lineWidth = 1.4; x.beginPath(); x.moveTo(5, -32); x.lineTo(26, -6); x.moveTo(5, -16); x.lineTo(16, 0); x.stroke();
      } });
      cel(ctx, 'boat.jib', boatJib, C3('#FBF0DC', '#B8A27E', '#FFFFFF'), { s: 3, hl: false, line: '#B8A27E' });
      cel(ctx, 'boat.hull', boatHull, c, { s: 5, hl: [-30, 16, 12, 2.4, 0], inner: function (x) {
        x.fillStyle = N.cream.base; x.fillRect(-52, 17, 104, 4.5);
        x.strokeStyle = rgba(lineOf(c), 0.55); x.lineWidth = 1.4; x.beginPath(); x.moveTo(-52, 17); x.lineTo(52, 17); x.moveTo(-52, 21.5); x.lineTo(52, 21.5); x.stroke();
      } });
      [-22, 22].forEach(function (px) { dot(ctx, px, 30, 4.2, N.cream.base); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 1.8; ctx.beginPath(); circ(ctx, px, 30, 4.2); ctx.stroke(); });
      ctx.restore();
      if (al > 0.05) {   // little waves lapping at the hull
        ctx.strokeStyle = rgba('#9FC3DE', 0.9 * al); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath();
        for (var i = 0; i < 3; i++) { var wx = -40 + i * 40 + Math.sin(tt * 2 + i) * 4; ctx.moveTo(wx - 8, 46); ctx.quadraticCurveTo(wx, 41, wx + 8, 46); }
        ctx.stroke();
      }
    } },
    top: { sil: [topHandle, topKnob, topTip, topBody], knob: [0, -8], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, ph = al * tt * 4;
      ctx.save(); rotAbout(ctx, 0, 50, al * Math.sin(tt * 3.1) * 0.08);
      cel(ctx, 'top.handle', topHandle, N.wood, { s: 2, hl: [-2.5, -44, 1.4, 6, 0] });
      cel(ctx, 'top.knob', topKnob, N.woodL, { s: 2, hl: [-3, -57, 2.6, 1.6, -0.5] });
      cel(ctx, 'top.tip', topTip, N.wood, { s: 1.5, hl: false, lw: 2.6 });
      cel(ctx, 'top.body', topBody, c, { s: 6, hl: false, inner: function (x) {
        // two curved bands round the body: a cream one at the widest point, a lighter one above (they slide while spinning)
        x.fillStyle = N.cream.base; x.beginPath(); x.ellipse(0, -4, 52, 13, 0, 0, Math.PI); x.lineTo(-52, 4); x.ellipse(0, 4, 52, 13, 0, Math.PI, 0, true); x.closePath(); x.fill();
        x.fillStyle = rgba(c.light, 0.85); x.beginPath(); x.ellipse(0, -21, 40, 8, 0, 0, Math.PI); x.lineTo(-40, -16); x.ellipse(0, -16, 40, 8, 0, Math.PI, 0, true); x.closePath(); x.fill();
        x.strokeStyle = rgba(lineOf(c), 0.55); x.lineWidth = 1.5;
        for (var i = 0; i < 6; i++) { var a = ((i / 6 + ph / TAU) % 1) * Math.PI; var sx = Math.cos(a) * 46; x.beginPath(); x.moveTo(sx, 4 + Math.sin(a) * 13); x.lineTo(sx * 0.2, 36); x.stroke(); }
        x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); ell(x, -26, -12, 9, 4, -0.4); x.fill();
      } });
      ctx.restore();
      if (al > 0.05) {   // swoosh lines
        ctx.strokeStyle = rgba('#FFFFFF', 0.85 * al); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        [-1, 1].forEach(function (sg) { ctx.beginPath(); ctx.arc(0, 4, 56 + 3 * Math.sin(tt * 6), sg < 0 ? Math.PI * 0.85 : Math.PI * 1.95, sg < 0 ? Math.PI * 1.05 : Math.PI * 2.15); ctx.stroke(); });
      }
    } },
    bucket: { sil: [sil(bucketHandle, 5), bucketLugs, bucketBody, bucketRim], knob: [0, 30], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.lineCap = 'round';
      stroke(ctx, bucketHandle, N.metal.dark, 5); stroke(ctx, bucketHandle, N.metal.base, 2.2);
      cel(ctx, 'bk.body', bucketBody, c, { s: 6, hl: [-22, 6, 4, 13, 0.12], inner: function (x) {
        x.fillStyle = rgba(c.dark, 0.32); x.fillRect(-40, 2, 80, 4); x.fillRect(-40, 28, 80, 4);
        x.fillStyle = rgba(c.light, 0.7); x.fillRect(-40, 6, 80, 2); x.fillRect(-40, 32, 80, 2);
      } });
      // a heap of sand peeking over the rim
      ctx.fillStyle = SAND; ctx.strokeStyle = SANDD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-34, -18); ctx.quadraticCurveTo(-20, -34, -2, -30); ctx.quadraticCurveTo(16, -36, 34, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
      [[-14, -24], [4, -28], [18, -22], [-4, -22]].forEach(function (q) { dot(ctx, q[0], q[1], 1.2, SANDD); });
      cel(ctx, 'bk.rim', bucketRim, C3(mix(c.base, c.light, 0.25), c.dark, c.light), { s: 3, hl: [-24, -19, 11, 1.8, 0] });
      cel(ctx, 'bk.lugs', bucketLugs, N.metal, { s: 1.2, hl: false });
      if (al > 0.3) tileFace(ctx, 0, 12, 15 * Math.min(1, al * 1.6), lineOf(c));
      if (al > 0.05) {   // little sand grains hop out
        var ph = (tt * 1.3) % 1, k = Math.sin(ph * Math.PI) * al;
        [-1, 1].forEach(function (sg) { dot(ctx, sg * (10 + ph * 14), -30 - Math.sin(ph * Math.PI) * 14, 2.4 * k + 0.2, rgba(SANDD, 0.95 * k)); });
      }
    } },
    umbrella: { sil: [sil(umbShaft, 6.5), umbCanopy, umbTip], knob: [0, -41], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.save(); rotAbout(ctx, 0, 32, al * Math.sin(tt * 2.8) * 0.08);
      ctx.lineCap = 'round';
      stroke(ctx, umbShaft, N.wood.dark, 6.5); stroke(ctx, umbShaft, N.wood.base, 3);
      cel(ctx, 'umb.tip', umbTip, N.wood, { s: 1.2, hl: false });
      cel(ctx, 'umb.can', umbCanopy, c, { s: 6, hl: false, inner: function (x) {
        x.fillStyle = rgba(c.dark, 0.18);
        for (var i = 0; i < 5; i += 2) {
          x.beginPath(); x.moveTo(0, -54); x.quadraticCurveTo(UPX[i] * 0.55, -44, UPX[i], -8);
          x.quadraticCurveTo((UPX[i] + UPX[i + 1]) / 2, 3, UPX[i + 1], -8); x.quadraticCurveTo(UPX[i + 1] * 0.55, -44, 0, -54); x.fill();
        }
        x.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.4), 0.75); x.beginPath(); ell(x, -24, -34, 10, 4.5, -0.7); x.fill();
        x.strokeStyle = lineOf(c); x.lineWidth = 1.8;
        x.beginPath(); for (i = 1; i < 5; i++) { x.moveTo(0, -54); x.quadraticCurveTo(UPX[i] * 0.55, -44, UPX[i], -8); } x.stroke();
      } });
      UPX.forEach(function (x) { dot(ctx, x, -8, 2, N.wood.dark); });
      if (al > 0.3) tileFace(ctx, 0, -24, 15 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
      if (al > 0.05) for (var i = 0; i < 3; i++) { var ph = (tt * 1.2 + i / 3) % 1; twinkle(ctx, -38 + i * 38, -60 - ph * 8, 6 * Math.sin(ph * Math.PI) * al, al * Math.sin(ph * Math.PI)); }
    } },
    kite: { sil: [kiteQuad, sil(kiteTail, 2.6)].concat(kiteBows), knob: [-4, -30], draw: function (ctx, c, o) {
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
      if (o.alive > 0.3) tileFace(ctx, -4, -14, 13 * Math.min(1, o.alive * 1.6), lineOf(c));
    } }
  };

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
  // the wooden knob on a shape tile sits above its (alive) face, inside the tile
  var SHAPE_KNOB = { circle: [0, -26], square: [0, -26], triangle: [0, -12], star: [0, -23], heart: [0, 22], rect: [0, -19], diamond: [0, -26], oval: [0, -28] };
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

  // ================================================================= BUTTONS (kind 'eggs'): n separate coat buttons (counting, ages ≤ 4)
  // One button = a round warm-brown wooden coat button (r 26 design units) with a raised rim, 4 cream sewing holes and a
  // dusty-blue cross-stitch. Layouts: 1 · 2 side by side · 3 a triangle (1 on top, 2 below) · 4 = 2 + 2 · 5 = 2 · 1 · 2 (dice).
  // The SILHOUETTE IS the n separate button discs (no plaque, DESIGN §D.2): every n has its own hole shape, and the hole shows n
  // separate round holes. Every n uses the n = 5 scale (spec.ref), so a button is the same size for every n (≈ 19 px radius at
  // size 112) and the n = 5 piece fills the size box. Neighbouring buttons are ≥ 6 px apart (circle to circle, outline incl.).
  // Buttons carry no extra knob (their 4 holes are the grip). (Internal names keep "egg": eggDef / eggSpots — kind 'eggs'.)
  var BTN = { b: '#B07A48', d: '#8A5A30', l: '#D9AE7C', o: '#5E3C1E', hole: '#F7EBD3', holeD: '#C9AE84', thread: '#8FA6C9', threadD: '#5F7894' };
  var BTNC = C3(BTN.b, BTN.d, BTN.l);
  var BR = 26;
  // [x, y] per button, design units (centre-to-centre ≥ 2·BR + LW + 8.3 ⇒ ≥ 6 px gap at 112)
  var EGG_L = {
    1: [[0, 0]],
    2: [[-33, 0], [33, 0]],
    3: [[0, -28], [-33, 28], [33, 28]],
    4: [[-33, -33], [33, -33], [-33, 33], [33, 33]],
    5: [[-46, -46], [46, -46], [0, 0], [-46, 46], [46, 46]]
  };
  var eggCache = {};
  function eggDef(n) {
    n = Math.max(1, Math.min(5, Math.round(num(n, 1))));
    if (eggCache[n]) return eggCache[n];
    var L = EGG_L[n], pts = [], parts = [], boxes = [];
    L.forEach(function (q) {
      var rb = function (t) { circ(t, q[0], q[1], BR); };
      pts.push([q[0], q[1], 0]); parts.push(rb);
      boxes.push({ x0: q[0] - BR - LW / 2, y0: q[1] - BR - LW / 2, x1: q[0] + BR + LW / 2, y1: q[1] + BR + LW / 2 });
    });
    return (eggCache[n] = { n: n, pts: pts, parts: parts, boxes: boxes, sil: parts.slice() });
  }
  function drawEgg(ctx, key, part, q, o, i, lit) {
    var al = o.alive || 0, tt = o.t || 0, x = q[0], y = q[1];
    if (lit) {   // counted: a white sticker-like ring with a gold edge around this button
      ctx.save();
      ctx.strokeStyle = 'rgba(214,150,20,0.95)'; ctx.lineWidth = 18; strokeP(ctx, P(key, part));
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 12; strokeP(ctx, P(key, part));
      ctx.restore();
    }
    cel(ctx, key, part, BTNC, { s: 4, hl: false, line: BTN.o, inner: function (g) {
      // the raised rim: a darker dished centre, a light lip on its lower right
      dot(g, x, y, BR * 0.7, mix(BTN.b, BTN.d, 0.55));
      g.strokeStyle = rgba(BTN.l, 0.95); g.lineWidth = 2.6; g.beginPath(); g.arc(x, y, BR * 0.7, -0.4, Math.PI * 0.85); g.stroke();
      g.strokeStyle = rgba(BTN.o, 0.5); g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, BR * 0.7, Math.PI * 0.9, Math.PI * 1.6); g.stroke();
      g.fillStyle = 'rgba(255,240,215,0.75)'; g.beginPath(); ell(g, x - BR * 0.5, y - BR * 0.58, BR * 0.26, BR * 0.13, -0.7); g.fill();
      // 4 cream sewing holes + the dusty-blue cross-stitch
      var hd = BR * 0.25, hr = BR * 0.13;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (sg) { dot(g, x + sg[0] * hd, y + sg[1] * hd, hr, BTN.hole); g.strokeStyle = BTN.holeD; g.lineWidth = 0.9; g.beginPath(); circ(g, x + sg[0] * hd, y + sg[1] * hd, hr); g.stroke(); });
      g.lineCap = 'round';
      g.strokeStyle = BTN.threadD; g.lineWidth = 4; g.beginPath(); g.moveTo(x - hd, y - hd); g.lineTo(x + hd, y + hd); g.moveTo(x + hd, y - hd); g.lineTo(x - hd, y + hd); g.stroke();
      g.strokeStyle = BTN.thread; g.lineWidth = 2.4; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x - hd * 0.7, y - hd * 0.9); g.lineTo(x + hd * 0.3, y + hd * 0.1); g.stroke();
    } });
    if (al > 0.05) {   // a glint that runs from button to button
      var ph = (tt * 1.2 - i * 0.22) % 1; if (ph < 0) ph += 1;
      if (ph < 0.35) { var k = Math.sin(ph / 0.35 * Math.PI) * al; twinkle(ctx, x + 15, y - 16, 9 * k + 0.5, 0.95 * k); }
    }
  }
  function drawEggs(ctx, n, o) {
    var d = eggDef(n), cnt = o.count == null ? -1 : o.count, al = o.alive || 0, tt = o.t || 0;
    d.pts.forEach(function (q, i) {
      var hop = al * Math.max(0, Math.sin(tt * 6 - i * 0.7)) * 3, spin = al * Math.sin(tt * 3 - i) * 0.4;
      ctx.save(); ctx.translate(0, -hop); rotAbout(ctx, q[0], q[1], spin);
      drawEgg(ctx, 'btn' + d.n + '.' + i, d.parts[i], q, o, i, cnt > i);
      ctx.restore();
    });
  }
  /** button centres in px relative to the piece centre for a buttons piece of `size` (counting order) */
  function eggSpots(n, size) {
    var t = { kind: 'eggs', n: n }, d = eggDef(n), g = geom(t), k = num(size, 112) / 100 * g.k;
    return d.pts.map(function (p, i) {
      var b = d.boxes[i];
      return { x: (p[0] - g.cx) * k, y: (p[1] - g.cy) * k, r: BR * k, rot: 0,
        w: (b.x1 - b.x0) * k, h: (b.y1 - b.y0) * k, x0: (b.x0 - g.cx) * k, y0: (b.y0 - g.cy) * k };
    });
  }

  // ================================================================= DOTS tile (1..12)
  // One fixed card for every n (a ten-frame-like 4 × 3 grid sized for 12): dots fill row by row, L→R; empty wells show the
  // free places. Dot radius DR = 9 design units ≈ 9.7 px at 112. The shadow shows the dots as light discs (spec.marks).
  var DCOLS = 4, DROWS = 3, DR = 9, DS = 22, DM = 9;
  var DW = (DCOLS - 1) * DS + 2 * DR + 2 * DM, DH = (DROWS - 1) * DS + 2 * DR + 2 * DM;
  var dotsCache = {};
  // QA (fluff): the grid sits in the TOP 75 % of the card (DTH = DH / 0.75); the bottom strip may hide in the cloud fluff tufts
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


  // ================================================================= ANIMAL stickers (Cloud Land friends)
  var ANIMAL_KNOB = { duck: [-8.6, 12.5], rabbit: [0, 16], owl: [5, 25.4], cat: [9.8, 27.7], bee: [-5.9, 14.2] };   // per-animal knob spot (design units, off the face); missing → the silhouette centre
  var STK = 5.4;                      // sticker border (each side) in design units ≈ 6 px at 112
  var A = {};
  function C3(b, d, l) { return { base: b, dark: d, light: l }; }
  var AC = {
    dark: C3('#4A4250', '#29232E', '#7A7284'),
    blue: C3('#86B6E2', '#4E7FB0', '#C2DCF4'), breast: C3('#F6B184', '#BE7548', '#FFD8BC'), cream: '#F8F0E3', beakD: C3('#6A5648', '#3E3028', '#9A8678'),
    owl: C3('#B48C68', '#6E5038', '#D8BC9C'), owlBelly: C3('#EEDFC6', '#B49C7A', '#FFF6E6'), owlDisc: C3('#F7ECD8', '#B49C7A', '#FFFFFF'),
    branch: C3('#B89470', '#76563A', '#D8BC98'), leaf: C3('#B9D8A0', '#6E9A58', '#DDF0CC'),
    cat: C3('#C9C3CE', '#7E7688', '#ECE8F0'), catStripe: '#9F97A9', catBelly: C3('#FBF7F2', '#B3A9A0', '#FFFFFF'),
    wing: C3('#F7B25E', '#B8722C', '#FFDDB0'), wingLow: C3('#F9CB8C', '#BE8A44', '#FFE7C4'), bfBody: C3('#7A5E4C', '#46352A', '#A68C78'),
    bee: C3('#FFD45A', '#B98E1C', '#FFEDA8'), stripe: '#5E4636', glass: C3('#EEF6FC', '#93A9BC', '#FFFFFF'),
    shell: C3('#C7A866', '#7C6430', '#E6D29C'), plate: C3('#DCC384', '#8E7438', '#F0E2B4'), skin: C3('#A6D79C', '#5C9460', '#D4EDCA'), belly: C3('#EFE2B0', '#AE9A60', '#FFF8DC'),
    rabbit: C3('#D6C6B4', '#8F7B67', '#F0E6DA'), pinkIn: '#F2C4C0', nose: '#E59A9C',
    duck: C3('#FCF9F1', '#A39883', '#FFFFFF'), duckWing: C3('#E4E0D6', '#A39883', '#FFFFFF'), bill: C3('#F9A94A', '#BC6C1C', '#FFD6A2')
  };
  function feetStroke(ctx, b, col, w) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; stroke(ctx, b, col, w); }
  /** a closed scalloped "cloud" outline round an ellipse: n bumps bulging out by `bump` */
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

  // --- bird (a bluebird, side view facing right: a round soft-blue body, a peach breast, a perky tail, thin legs)
  A.bird = (function () {
    var tail = function (t) { rpoly(t, [[-22, 8], [-58, -20], [-50, -31], [-14, -6]], [4, 4, 4, 4]); };
    var body = function (t) { ell(t, 0, 2, 32, 30, 0); };
    var beak = function (t) { rpoly(t, [[27, -15], [46, -9], [27, -3]], 1.6); };
    var legs = function (t) { t.moveTo(-6, 30); t.lineTo(-9, 48); t.lineTo(0, 49); t.moveTo(8, 30); t.lineTo(8, 48); t.lineTo(17, 49); };
    var wing = function (t) { ell(t, -11, 6, 19, 13, -0.3); };
    return { sil: [sil(legs, 3.6), tail, body, beak], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, hop = al * Math.max(0, Math.sin(tt * 7)) * 4, flick = al * Math.sin(tt * 9) * 0.2, c = AC.blue;
      feetStroke(ctx, legs, AC.beakD.base, 3.6);
      ctx.save(); ctx.translate(0, -hop);
      ctx.save(); rotAbout(ctx, -18, -2, flick); cel(ctx, 'bd.t', tail, C3(mix(c.base, c.dark, 0.2), c.dark, c.light), { s: 2.5, hl: false, inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-22, 0); x.lineTo(-52, -24); x.stroke();
      } }); ctx.restore();
      cel(ctx, 'bd.b', body, c, { s: 6, hl: [-8, -18, 8, 4, -0.4], inner: function (x) {
        x.fillStyle = AC.breast.base; x.beginPath(); ell(x, 15, 6, 20, 21, -0.2); x.fill();
        x.fillStyle = rgba(AC.breast.light, 0.6); x.beginPath(); ell(x, 14, 0, 9, 7, -0.2); x.fill();
        x.fillStyle = AC.cream; x.beginPath(); ell(x, 4, 27, 20, 10, 0); x.fill();
      } });
      ctx.save(); rotAbout(ctx, -2, 0, -al * Math.abs(Math.sin(tt * 9)) * 0.3);
      cel(ctx, 'bd.w', wing, C3(mix(c.base, c.dark, 0.22), c.dark, c.light), { s: 2.5, hl: false, lw: 2.2, inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.55); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-22, 10); x.quadraticCurveTo(-12, 16, -2, 12); x.moveTo(-24, 4); x.quadraticCurveTo(-14, 10, -4, 6); x.stroke();
      } });
      ctx.restore();
      cel(ctx, 'bd.k', beak, AC.beakD, { s: 1.2, hl: false });
      eye(ctx, 16, -11, 4.6, al);
      oval(ctx, 21, -1, 3.4, 2.2, 0, rgba(CHEEK, 0.85));
      ctx.restore();
    } };
  })();
  // --- owl (front view, perched on a short leafy branch: a tall egg body with two ear tufts, big face discs, folded wings)
  A.owl = (function () {
    var branch = function (t) { rrect(t, -46, 40, 92, 10, 5); };
    var leafB = function (t) { t.moveTo(38, 44); t.quadraticCurveTo(52, 32, 56, 42); t.quadraticCurveTo(48, 50, 38, 44); t.closePath(); };
    var body = function (t) { ell(t, 0, 4, 30, 38, 0); };
    var tufL = function (t) { rpoly(t, [[-27, -22], [-34, -40], [-12, -32]], [3, 3.5, 3]); };
    var tufR = function (t) { rpoly(t, [[27, -22], [34, -40], [12, -32]], [3, 3.5, 3]); };
    var wL = function (t) { ell(t, -27, 10, 9, 22, 0.18); }, wR = function (t) { ell(t, 27, 10, 9, 22, -0.18); };
    var discs = function (t) { circ(t, -12.5, -12, 13); circ(t, 12.5, -12, 13); };
    var beak = function (t) { rpoly(t, [[-4.5, -5], [4.5, -5], [0, 5]], 1.5); };
    var feet = function (t) { t.moveTo(-12, 37); t.lineTo(-14, 44); t.moveTo(-8, 37); t.lineTo(-8, 44); t.moveTo(8, 37); t.lineTo(8, 44); t.moveTo(12, 37); t.lineTo(14, 44); };
    return { sil: [branch, leafB, tufL, tufR, wL, wR, body], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, c = AC.owl, tilt = al * Math.sin(tt * 3) * 0.12, flap = al * Math.abs(Math.sin(tt * 6)) * 0.35;
      cel(ctx, 'ow.lf', leafB, AC.leaf, { s: 1.5, hl: false, lw: 2.4 });
      ctx.save(); rotAbout(ctx, -24, -6, flap); cel(ctx, 'ow.wl', wL, C3(mix(c.base, c.dark, 0.25), c.dark, c.light), { s: 2, hl: false }); ctx.restore();
      ctx.save(); rotAbout(ctx, 24, -6, -flap); cel(ctx, 'ow.wr', wR, C3(mix(c.base, c.dark, 0.25), c.dark, c.light), { s: 2, hl: false }); ctx.restore();
      ctx.save(); rotAbout(ctx, 0, 30, tilt);
      cel(ctx, 'ow.tl', tufL, c, { s: 1.5, hl: false }); cel(ctx, 'ow.tr', tufR, c, { s: 1.5, hl: false });
      cel(ctx, 'ow.b', body, c, { s: 5, hl: [-16, -18, 5, 3, -0.6], inner: function (x) {
        x.fillStyle = AC.owlBelly.base; x.beginPath(); ell(x, 0, 18, 19, 22, 0); x.fill();
        x.strokeStyle = rgba(AC.owlBelly.dark, 0.75); x.lineWidth = 1.5; x.lineCap = 'round'; x.beginPath();
        [[-8, 8], [4, 8], [-12, 18], [0, 18], [12, 18], [-6, 28], [6, 28]].forEach(function (q) { x.moveTo(q[0] - 3, q[1] - 2); x.lineTo(q[0], q[1] + 1); x.lineTo(q[0] + 3, q[1] - 2); });
        x.stroke();
      } });
      cel(ctx, 'ow.d', discs, AC.owlDisc, { s: 2, hl: false, lw: 2.2 });
      eye(ctx, -12.5, -12, 6.2, al); eye(ctx, 12.5, -12, 6.2, al);
      cel(ctx, 'ow.k', beak, AC.bill, { s: 1, hl: false, lw: 2 });
      oval(ctx, -20, 0, 3.6, 2.2, 0, rgba(CHEEK, 0.85)); oval(ctx, 20, 0, 3.6, 2.2, 0, rgba(CHEEK, 0.85));
      ctx.restore();
      cel(ctx, 'ow.br', branch, AC.branch, { s: 2, hl: [-30, 42, 10, 1.3, 0], inner: function (x) {
        x.strokeStyle = rgba(AC.branch.dark, 0.45); x.lineWidth = 1.2; x.beginPath(); x.moveTo(-36, 46); x.lineTo(-14, 45); x.moveTo(10, 46); x.lineTo(30, 45); x.stroke();
      } });
      feetStroke(ctx, feet, AC.bill.dark, 4); feetStroke(ctx, feet, AC.bill.base, 1.8);
    } };
  })();
  // --- cat (a soft grey tabby, sitting, front view: pointy ears, stripes on the forehead, a curly tail round the side)
  A.cat = (function () {
    var tail = function (t) { t.moveTo(18, 40); t.bezierCurveTo(50, 42, 52, 12, 40, 0); };
    var body = function (t) { ell(t, 0, 25, 27, 23, 0); };
    var earL = function (t) { rpoly(t, [[-29, -22], [-25, -50], [-6, -36]], [4, 5, 4]); };
    var earR = function (t) { rpoly(t, [[29, -22], [25, -50], [6, -36]], [4, 5, 4]); };
    var head = function (t) { ell(t, 0, -14, 31, 26, 0); };
    var pawL = function (t) { ell(t, -11, 45, 9, 5.5, 0); }, pawR = function (t) { ell(t, 11, 45, 9, 5.5, 0); };
    return { sil: [{ b: tail, w: 11.5 }, body, pawL, pawR, earL, earR, head], draw: function (ctx, o) {
      var c = AC.cat, al = o.alive || 0, tt = o.t || 0, sw = al * Math.sin(tt * 4) * 4;
      ctx.lineCap = 'round';
      var tl = function (t) { t.moveTo(18, 40); t.bezierCurveTo(50, 42, 52 + sw, 12, 40 + sw, 0); };
      stroke(ctx, tl, c.dark, 11.5); stroke(ctx, tl, c.base, 7.9);
      stroke(ctx, function (t) { t.moveTo(44 + sw * 0.8, 6); t.lineTo(48 + sw * 0.9, 8); t.moveTo(46 + sw * 0.6, 18); t.lineTo(50 + sw * 0.6, 20); }, AC.catStripe, 2.4);
      cel(ctx, 'ca.b', body, c, { s: 5, hl: false, inner: function (x) {
        oval(x, 0, 30, 15, 16, 0, AC.catBelly.base);
        x.strokeStyle = AC.catStripe; x.lineWidth = 2.4; x.beginPath(); x.moveTo(-26, 18); x.lineTo(-18, 20); x.moveTo(-26, 28); x.lineTo(-18, 29); x.moveTo(26, 18); x.lineTo(18, 20); x.moveTo(26, 28); x.lineTo(18, 29); x.stroke();
      } });
      cel(ctx, 'ca.pl', pawL, AC.catBelly, { s: 1.5, hl: false }); cel(ctx, 'ca.pr', pawR, AC.catBelly, { s: 1.5, hl: false });
      cel(ctx, 'ca.el', earL, c, { s: 2, hl: false, inner: function (x) { x.fillStyle = '#F6C2BE'; x.beginPath(); rpoly(x, [[-24, -27], [-23, -44], [-11, -35]], 3); x.fill(); } });
      cel(ctx, 'ca.er', earR, c, { s: 2, hl: false, inner: function (x) { x.fillStyle = '#F6C2BE'; x.beginPath(); rpoly(x, [[24, -27], [23, -44], [11, -35]], 3); x.fill(); } });
      cel(ctx, 'ca.h', head, c, { s: 5, hl: [-16, -28, 7, 4, -0.5], inner: function (x) {
        x.strokeStyle = AC.catStripe; x.lineWidth = 2.6; x.lineCap = 'round';
        x.beginPath(); x.moveTo(-6, -38); x.lineTo(-5, -31); x.moveTo(0, -40); x.lineTo(0, -32); x.moveTo(6, -38); x.lineTo(5, -31);
        x.moveTo(-31, -16); x.lineTo(-24, -15); x.moveTo(31, -16); x.lineTo(24, -15); x.stroke();
        oval(x, 0, -3, 13, 9, 0, AC.catBelly.base);
      } });
      eye(ctx, -12, -15, 4.8, al); eye(ctx, 12, -15, 4.8, al);
      cheeks(ctx, -20, 20, -5, 5);
      ctx.fillStyle = '#E98A94'; ctx.beginPath(); rpoly(ctx, [[-3.5, -7], [3.5, -7], [0, -3]], 1.5); ctx.fill();
      ctx.strokeStyle = '#5E5468'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(-3, 1 + al * 2, -6, -1); ctx.moveTo(0, -3); ctx.quadraticCurveTo(3, 1 + al * 2, 6, -1); ctx.stroke();
      ctx.strokeStyle = rgba('#7E7688', 0.8); ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-25, -7); ctx.moveTo(-10, -1); ctx.lineTo(-25, 1); ctx.moveTo(10, -4); ctx.lineTo(25, -7); ctx.moveTo(10, -1); ctx.lineTo(25, 1); ctx.stroke();
    } };
  })();
  // --- butterfly (front view: two big upper wings, two round lower wings, a little body, curly antennae)
  A.butterfly = (function () {
    var uL = function (t) { ell(t, -25, -14, 25, 20, -0.55); }, uR = function (t) { ell(t, 25, -14, 25, 20, 0.55); };
    var lL = function (t) { ell(t, -18, 17, 15, 17, 0.5); }, lR = function (t) { ell(t, 18, 17, 15, 17, -0.5); };
    var body = function (t) { ell(t, 0, 6, 6.5, 26, 0); };
    var head = function (t) { circ(t, 0, -24, 10); };
    var aL = function (t) { t.moveTo(-3, -32); t.quadraticCurveTo(-6, -44, -15, -48); }, aR = function (t) { t.moveTo(3, -32); t.quadraticCurveTo(6, -44, 15, -48); };
    var kL = function (t) { circ(t, -15, -48, 3.8); }, kR = function (t) { circ(t, 15, -48, 3.8); };
    function wingDots(x, sg) { [[30, -22, 3.6], [40, -10, 2.8], [22, 24, 3]].forEach(function (q) { dot(x, sg * q[0], q[1], q[2], 'rgba(255,248,232,0.9)'); }); }
    return { sil: [sil(aL, 3), sil(aR, 3), kL, kR, uL, uR, lL, lR, body, head], draw: function (ctx, o) {
      var al = o.alive || 0, fl = al * Math.abs(Math.sin((o.t || 0) * 7)) * 0.32;
      ctx.lineCap = 'round';
      stroke(ctx, aL, AC.bfBody.base, 3); stroke(ctx, aR, AC.bfBody.base, 3);
      cel(ctx, 'bf.kl', kL, AC.bfBody, { s: 1, hl: false }); cel(ctx, 'bf.kr', kR, AC.bfBody, { s: 1, hl: false });
      [-1, 1].forEach(function (sg) {
        ctx.save(); ctx.scale(1 - fl, 1);
        cel(ctx, sg < 0 ? 'bf.ll' : 'bf.lr', sg < 0 ? lL : lR, AC.wingLow, { s: 3, hl: false, inner: function (x) { oval(x, sg * 20, 20, 7, 8, sg * -0.5, rgba(AC.wing.base, 0.7)); } });
        cel(ctx, sg < 0 ? 'bf.ul' : 'bf.ur', sg < 0 ? uL : uR, AC.wing, { s: 4, hl: [sg * 18, -22, 6, 3, sg * -0.5], inner: function (x) {
          x.strokeStyle = rgba(AC.wing.dark, 0.85); x.lineWidth = 5; x.beginPath(); ell(x, sg * 25, -14, 25, 20, sg * 0.55); x.stroke();
          oval(x, sg * 22, -10, 9, 7, sg * 0.5, rgba(AC.wing.light, 0.8));
        } });
        wingDots(ctx, sg);
        ctx.restore();
      });
      cel(ctx, 'bf.b', body, AC.bfBody, { s: 2, hl: false, inner: function (x) {
        x.strokeStyle = rgba(AC.bfBody.light, 0.6); x.lineWidth = 1.3; x.beginPath(); for (var y = -8; y < 30; y += 7) { x.moveTo(-5, y); x.lineTo(5, y); } x.stroke();
      } });
      cel(ctx, 'bf.h', head, AC.bfBody, { s: 2, hl: [-4, -29, 2.6, 1.6, -0.4] });
      eye(ctx, -3.8, -25, 2.5, al); eye(ctx, 3.8, -25, 2.5, al);
      oval(ctx, -6.5, -20, 2, 1.3, 0, rgba(CHEEK, 0.9)); oval(ctx, 6.5, -20, 2, 1.3, 0, rgba(CHEEK, 0.9));
    } };
  })();
  // --- bee (side view facing right: a round striped body, see-through wings up top, a tiny stinger, antennae)
  A.bee = (function () {
    var body = function (t) { ell(t, -2, 8, 33, 26, 0); };
    var sting = function (t) { rpoly(t, [[-33, 2], [-53, 9], [-33, 16]], 2); };
    var wB = function (t) { ell(t, -17, -26, 13, 21, -0.55); }, wF = function (t) { ell(t, 8, -29, 13, 21, 0.45); };
    var aA = function (t) { t.moveTo(18, -12); t.quadraticCurveTo(24, -30, 34, -38); }, aB = function (t) { t.moveTo(25, -8); t.quadraticCurveTo(38, -20, 47, -24); };
    var kA = function (t) { circ(t, 34, -38, 4.4); }, kB = function (t) { circ(t, 47, -24, 4.4); };
    var legs = function (t) { t.moveTo(-10, 32); t.lineTo(-12, 39); t.moveTo(4, 33); t.lineTo(4, 40); };
    return { sil: [sil(aA, 3), sil(aB, 3), kA, kB, sil(legs, 4), sting, wB, body, wF], draw: function (ctx, o) {
      var al = o.alive || 0, buzz = al * Math.sin((o.t || 0) * 30) * 0.18;
      ctx.lineCap = 'round';
      stroke(ctx, legs, AC.stripe, 4);
      stroke(ctx, aA, AC.stripe, 3); stroke(ctx, aB, AC.stripe, 3);
      cel(ctx, 'be.ka', kA, AC.dark, { s: 1, hl: false }); cel(ctx, 'be.kb', kB, AC.dark, { s: 1, hl: false });
      ctx.save(); rotAbout(ctx, -10, -8, -buzz); cel(ctx, 'be.wb', wB, AC.glass, { s: 2, hl: false, inner: function (x) { x.strokeStyle = rgba(AC.glass.dark, 0.45); x.lineWidth = 1.2; x.beginPath(); x.moveTo(-12, -10); x.lineTo(-21, -38); x.stroke(); } }); ctx.restore();
      cel(ctx, 'be.st', sting, AC.dark, { s: 1, hl: false });
      cel(ctx, 'be.b', body, AC.bee, { s: 6, hl: [-12, -6, 8, 4, -0.3], line: '#9C7614', inner: function (x) {
        x.fillStyle = AC.stripe;
        [[-22, 9], [-4, 10]].forEach(function (q) { x.beginPath(); x.moveTo(q[0], -24); x.quadraticCurveTo(q[0] + 6, 8, q[0], 40); x.lineTo(q[0] + q[1], 40); x.quadraticCurveTo(q[0] + q[1] + 6, 8, q[0] + q[1], -24); x.closePath(); x.fill(); });
      } });
      ctx.save(); rotAbout(ctx, 0, -6, buzz); ctx.globalAlpha *= 0.88;
      cel(ctx, 'be.wf', wF, AC.glass, { s: 2, hl: [4, -36, 3, 6, 0.45], inner: function (x) { x.strokeStyle = rgba(AC.glass.dark, 0.45); x.lineWidth = 1.2; x.beginPath(); x.moveTo(3, -12); x.lineTo(12, -44); x.stroke(); } });
      ctx.restore();
      eye(ctx, 18, 2, 4.8, al);
      oval(ctx, 20, 13, 4, 2.4, 0, rgba(CHEEK, 0.9));
      smile(ctx, 26, 11, 4, al > 0.3 ? 0.8 : 0, '#7A5A1C');
    } };
  })();
  // --- turtle (side view walking right: a dome shell with plates, a smiling head, little flippers)
  A.turtle = (function () {
    var shell = function (t) { t.moveTo(-43, 12); t.bezierCurveTo(-41, -22, -17, -33, 2, -33); t.bezierCurveTo(22, -33, 43, -21, 43, 12); t.closePath(); };
    var rim = function (t) { rrect(t, -46, 7, 92, 11, 5.5); };
    var neck = function (t) { rrect(t, 33, -3, 17, 15, 6.5); };
    var head = function (t) { ell(t, 52, -2, 14, 12.5, 0); };
    var finF = function (t) { ell(t, 27, 23, 16, 7, 0.5); }, finB = function (t) { ell(t, -31, 23, 13, 6, -0.5); };
    var tail = function (t) { rpoly(t, [[-43, 8], [-56, 14], [-43, 16]], 2); };
    return { sil: [tail, finB, finF, neck, head, shell, rim], draw: function (ctx, o) {
      var al = o.alive || 0, pd = al * Math.sin((o.t || 0) * 5) * 0.25;
      cel(ctx, 'tu.tl', tail, AC.skin, { s: 1.5, hl: false });
      ctx.save(); rotAbout(ctx, -22, 16, -pd); cel(ctx, 'tu.fb', finB, AC.skin, { s: 2, hl: false }); ctx.restore();
      ctx.save(); rotAbout(ctx, 18, 16, pd); cel(ctx, 'tu.ff', finF, AC.skin, { s: 2, hl: false }); ctx.restore();
      cel(ctx, 'tu.n', neck, AC.skin, { s: 2, hl: false });
      cel(ctx, 'tu.h', head, AC.skin, { s: 3, hl: [47, -9, 4, 2.4, -0.4] });
      cel(ctx, 'tu.s', shell, AC.shell, { s: 5, hl: false, inner: function (x) {
        var hexes = [[2, -14, 12], [-24, -4, 9.5], [27, -4, 9.5], [-12, 4, 7], [15, 4, 7]];
        hexes.forEach(function (q) {
          var pts = []; for (var i = 0; i < 6; i++) { var a = i * TAU / 6; pts.push([q[0] + Math.cos(a) * q[2], q[1] + Math.sin(a) * q[2] * 0.85]); }
          x.fillStyle = AC.plate.base; x.strokeStyle = AC.shell.dark; x.lineWidth = 1.6; x.beginPath(); rpoly(x, pts, 2.5); x.fill(); x.stroke();
        });
        x.fillStyle = rgba(AC.shell.light, 0.85); x.beginPath(); ell(x, -18, -18, 8, 3.5, -0.6); x.fill();
      } });
      cel(ctx, 'tu.r', rim, AC.belly, { s: 2, hl: false });
      eye(ctx, 55, -5, 4, al);
      oval(ctx, 54, 5, 3.6, 2.2, 0, rgba(CHEEK, 0.85));
      ctx.strokeStyle = AC.skin.dark; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(58, 2); ctx.quadraticCurveTo(62, 4 + al * 2, 65, 0); ctx.stroke();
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
    // the front face: solid navy painted wood (≥ 3:1 on the cream wall) inside a cream rim (reads on the night wall too)
    ctx.strokeStyle = '#FFF7E6'; ctx.lineWidth = LW * 1.15; ctx.strokeText(txt, 0, 0);
    var m = glyphMetrics(txt), gr = ctx.createLinearGradient(0, m.t, 0, m.b);
    gr.addColorStop(0, '#4A5F96'); gr.addColorStop(0.5, '#34477A'); gr.addColorStop(1, '#2B3B66');
    ctx.fillStyle = gr; ctx.fillText(txt, 0, 0);
    ctx.save(); ctx.globalAlpha *= 0.28; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = LW * 0.35; ctx.translate(-0.8, -1); ctx.strokeText(txt, 0, 0); ctx.restore();
    if (o.alive > 0.05) { ctx.fillStyle = rgba('#FFFFFF', 0.7 * o.alive); ctx.beginPath(); starPath(ctx, m.r - 4, m.t + 6, 7, 2.6); ctx.fill(); }
  }
  function starPath(t, x, y, R, r) { var p = starPts(R, r, 4); t.moveTo(x + p[0][0], y + p[0][1]); for (var i = 1; i < p.length; i++) t.lineTo(x + p[i][0], y + p[i][1]); t.closePath(); }

  // ================================================================= specs, geometry
  function thingKey(t) { t = t || {}; return [t.kind, t.obj, t.color, t.shape, t.n, t.animal, t.text].join('|'); }
  function silKey(t) {
    t = t || {};
    switch (t.kind) {
      case 'obj': return 'o|' + (OBJ[t.obj] ? t.obj : 'car');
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
    if (t.kind === 'obj') { var o = OBJ[t.obj] || OBJ.car; s = { sil: o.sil, grow: LW, knob: o.knob, edge: 'color', draw: function (ctx, th, op) { o.draw(ctx, pal(th.color), op); } }; }
    else if (t.kind === 'shape') { var sh = SHAPE_B[t.shape] ? t.shape : 'circle'; s = { sil: [SHAPE_B[sh]], grow: LW, knob: SHAPE_KNOB[sh], edge: 'color', draw: function (ctx, th, op) { drawShapeTile(ctx, sh, pal(th.color), op); } }; }
    else if (t.kind === 'eggs' || t.kind === 'bunch') { var bd = eggDef(t.n); s = { sil: bd.sil, grow: LW, knob: false, edK: 0.6, ref: bd.n < 5 ? { kind: 'eggs', n: 5 } : null, edge: [BTN.d, BTN.o], draw: function (ctx, th, op) { drawEggs(ctx, bd.n, op); } }; }
    else if (t.kind === 'dots') { var dd = dotsDef(t.n); s = { sil: dd.sil, grow: LW, marks: dd.marks, knob: [0, 40], edge: ['#D2B78E', '#8C6E4C'], draw: function (ctx, th, op) { drawDots(ctx, dd.n, op); } }; }
    else if (t.kind === 'animal') {
      var an = A[t.animal] && t.animal !== '_generic' ? A[t.animal] : A._generic;
      s = { sil: an.sil, grow: LW + 2 * STK, sticker: true, knob: ANIMAL_KNOB[t.animal], edge: ['#D3BC98', '#8C6E4C'], draw: function (ctx, th, op) { drawSticker(ctx, s); an.draw(ctx, op); } };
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
    // the chunky wooden thickness edge (≈ 0.05 × size, offset down-right) is part of the visible box: the face shrinks a little
    // so face + edge still fit in size × size. cx / cy stay the FACE centre (= the slot / shadow centre).
    // s.ref: a reference thing whose scale (and edge) is shared (buttons: every n uses the n = 5 scale; 1-digit glyphs the 2-digit one)
    var den0 = Math.max(w, h, 1), ed = s.text ? 0 : 0.05 * den0 * (s.edK || 1), rg = s.ref ? geom(s.ref) : null;
    if (rg && !s.text) ed = rg.ed;
    var den = den0 + ed; if (rg) den = Math.max(den, 100 / rg.k);
    gm = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: w + ed, h: h + ed, k: 100 / den, ed: ed, den: den };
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
    h.drawImage(o.tint(A0, 'rgba(234,220,198,0.8)'), 0, 0);
    h.drawImage(o.tint(A0, 'rgba(90,58,30,0.34)'), 0, 0);                                          // the cut-out hole in the tray wood
    h.drawImage(o.tint(o.minus(A0, o.ero(A0, 4 * sc)), 'rgba(70,44,22,0.26)'), 0, 0);              // inner rim → ≈ 0.5
    h.drawImage(o.tint(o.minus(A0, o.shift(A0, 3 * sc, 5 * sc)), 'rgba(70,44,22,0.18)'), 0, 0);    // hole depth, top-left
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
    var g0 = geom(t), sp = spec(t), k = size / 100 * g0.k, pad = 3 + (g0.ed || 0) * k;
    var W = Math.ceil((g0.w * k + 2 * pad) * sc), H = Math.ceil((g0.h * k + 2 * pad) * sc);
    var c = newCanvas(W, H), x = c.getContext('2d');
    if (!x) return null;
    x.setTransform(sc, 0, 0, sc, W / 2, H / 2); x.scale(k, k); x.translate(-g0.cx, -g0.cy); x.lineJoin = 'round'; x.lineCap = 'round';
    drawWooden(x, t, sp, g0, { glow: 0, lift: 0, dim: 0, count: -1, alive: 0, season: season, t: 0 });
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

  // ================================================================= the chunky wooden puzzle piece: thickness edge + knob (DESIGN §D.2)
  /** the side colours of a piece's thickness edge: a darker tone of the answer colour (obj / shape), else the spec's pair */
  function edgeCols(th, sp) {
    if (sp.edge === 'color') { var c = pal(th && th.color); return [mix(c.dark, c.base, 0.3), mix(c.dark, '#2A1E14', 0.35)]; }
    return sp.edge || ['#D3BC98', '#8C6E4C'];
  }
  /** the piece in design space: the wooden thickness edge (the silhouette repeated down-right, ≈ 0.05 × size), the painted face,
   *  then a small natural-wood knob (#E8CFA0 / #A47E4E, r ≈ 0.07 × size) — the knob is NOT part of the silhouette / shadow */
  function drawWooden(x, th, sp, g, o) {
    if (!sp.text && g.ed > 0) {
      var c = edgeCols(th, sp), e = g.ed, n = 4, i;
      for (i = n; i >= 1; i--) { x.save(); x.translate(e * i / n, e * i / n); silPaint(x, sp, c[1], LW * 0.5); x.restore(); }
      for (i = n; i >= 1; i--) { x.save(); x.translate(e * i / n, e * i / n); silPaint(x, sp, c[0], -LW * 0.25); x.restore(); }
    }
    sp.draw(x, th, o);
    if (!sp.text && sp.knob !== false && g.den) {
      var p = sp.knob || [g.cx, g.cy], r = 0.07 * g.den;
      dot(x, p[0] + r * 0.3, p[1] + r * 0.5, r * 1.08, 'rgba(60,40,20,0.25)');
      dot(x, p[0] + r * 0.1, p[1] + r * 0.22, r, '#B8915E');
      var kg = x.createRadialGradient(p[0] - r * 0.35, p[1] - r * 0.4, r * 0.1, p[0], p[1], r);
      kg.addColorStop(0, '#FAEBCB'); kg.addColorStop(0.65, '#E8CFA0'); kg.addColorStop(1, '#D6B582');
      x.fillStyle = kg; x.beginPath(); circ(x, p[0], p[1], r * 0.92); x.fill();
      x.strokeStyle = '#A47E4E'; x.lineWidth = Math.max(0.8, r * 0.16); x.beginPath(); circ(x, p[0] + r * 0.05, p[1] + r * 0.1, r * 0.97); x.stroke();
      x.strokeStyle = 'rgba(164,126,78,0.3)'; x.lineWidth = Math.max(0.5, r * 0.08); x.beginPath(); circ(x, p[0] + r * 0.06, p[1] + r * 0.06, r * 0.52); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); ell(x, p[0] - r * 0.36, p[1] - r * 0.4, r * 0.28, r * 0.15, -0.6); x.fill();
    }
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
    drawWooden(ctx, thing, sp, g, o);
    ctx.restore();
    if (o.dim > 0.01 && !sp.text) {   // a soft warm veil so a dimmed piece also loses some colour
      ctx.save(); ctx.scale(k, k); ctx.translate(-g.cx, -g.cy); ctx.globalAlpha *= 0.35 * o.dim;
      silPaintParts(ctx, sp, '#EFE8DC'); ctx.restore();
    }
  }
  function markPaint(g, marks) {
    g.fillStyle = 'rgba(252,248,240,0.82)'; g.beginPath(); marks(g); g.fill();
    g.strokeStyle = 'rgba(70,44,22,0.36)'; g.lineWidth = 2; g.beginPath(); marks(g); g.stroke();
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
        silPaint(ctx, s, 'rgba(234,220,198,0.8)', 0, true);   // the underlay flattens the scenery inside the silhouette
        silPaint(ctx, s, 'rgba(90,58,30,0.34)', 0, true);
        if (s.marks) markPaint(ctx, s.marks);
        if (ctx.setLineDash) ctx.setLineDash([10 / k, 8 / k]);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; silStroke(ctx, s, s.text ? s.grow + 2.5 / k : 2.5 / k, true);
        if (ctx.setLineDash) ctx.setLineDash([]);
        if (glow > 0.01) { ctx.globalAlpha *= glow; ctx.strokeStyle = '#FFC93C'; silStroke(ctx, s, s.grow + 9 / k, true); }
      });
    }
    ctx.restore();
  }

  // ================================================================= BOARD — soft gouache toy-room pictures printed on the tray bottom
  // Light, slightly desaturated pastel washes with soft darker pigment edges + a faint pencil line here and there, on a warm
  // cream base, so the answer colours of the pieces pop. The cached front = cream base + scene + mood light; the live layer
  // (per frame) = waving flags / bunting, teapot steam, pond rings, window stars at night, sparkles when alive.
  var PAPER = '#FBF5E8', PEN = '#8E7B66';
  var WC = {
    wall: '#F4E9DA', wallD: '#E6D5BE', dotW: '#E3CFB6', floor: '#EAD4AF', floorD: '#DCC197', plank: '#C9A77C', skirt: '#FBF4EA',
    rose: '#E8CBC8', roseD: '#D5AEAB', sage: '#CEDDC4', sageD: '#B2C8A6', butter: '#F3E6B9', butterD: '#E2CF96',
    powder: '#CFDDEA', powderD: '#B0C4DA', lilac: '#DED6EB', lilacD: '#C6BADB', wood: '#E3CBA3', woodD: '#C9AA7E', woodDD: '#A9875C',
    cream: '#FBF5EA', creamD: '#EADFCB', peach: '#F3DAC7', felt: '#D6E5C3', feltD: '#BED3A8', feltDD: '#A6C08F',
    water: '#CDE2E9', waterD: '#B0D0DB', path: '#EFE2C8', trunk: '#C9AD8E', glass: '#E4F0F4', star: '#F4E2A6'
  };
  var BLOCKS = [WC.rose, WC.sage, WC.butter, WC.powder, WC.wood, WC.lilac];
  // moods 0..3: the window sky, the sun / moon in it, and the room light over the whole picture (never dark)
  var MOOD = [
    { name: 'morning', sky: ['#C4E2F3', '#FCEBD5'], sun: [0.28, 0.62], sunR: 0.13, sunC: '#FBE6AE', beam: 1, over: 'rgba(255,238,205,0.07)' },
    { name: 'noon', sky: ['#AFD8F2', '#E4F3FB'], sun: [0.72, 0.24], sunR: 0.12, sunC: '#FFF1BE', over: 'rgba(255,255,255,0.04)' },
    { name: 'sunset', sky: ['#CDB9E0', '#F7CBA4'], sun: [0.62, 0.78], sunR: 0.2, sunC: '#F6B48C', over: 'rgba(248,168,108,0.11)', lamp: 0.6 },
    { name: 'night', sky: ['#465188', '#6D72A6'], moon: [0.68, 0.3], night: 1, over: 'rgba(70,80,160,0.10)', lamp: 1 }
  ];
  function moodIdx(i) { i = Math.round(num(i, 0)); return ((i % 4) + 4) % 4; }
  function sceneName(s) { s = SCENE_ALIAS[s] || s; return SCENE[s] ? s : 'playroom'; }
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
  function wrect(R, x, y, w, h, amp) { return wobPoly(R, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], amp == null ? 1 : amp, 30); }
  /** a gouache wash: an opaque-ish flat fill, two offset ghost layers, a darker pigment edge and an optional pencil line */
  function wash(g, build, col, a, R, o) {
    o = o || {};
    g.save(); g.globalAlpha *= a == null ? 0.92 : a;
    g.fillStyle = col; g.beginPath(); build(g); g.fill();
    var j = o.j == null ? 1.6 : o.j;
    g.globalAlpha *= 0.25;
    for (var k = 0; k < 2; k++) { g.save(); g.translate((R() - 0.5) * 2 * j, (R() - 0.5) * 2 * j); g.beginPath(); build(g); g.fill(); g.restore(); }
    g.globalAlpha /= 0.25;
    g.strokeStyle = mix(col, '#6A5848', 0.25); g.globalAlpha *= 0.45; g.lineWidth = o.edge || 1.5; g.lineJoin = 'round'; g.beginPath(); build(g); g.stroke();
    g.restore();
    if (o.pen) { pen(g, o.pen, o.penA); g.beginPath(); build(g); g.stroke(); }
  }
  function softDot(g, x, y, r, col, a) {
    if (!(r > 0.5)) return;
    var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function paper(g, w, h, seed) {
    var R = rnd(seed), M = Math.max(w, h), i;
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    for (i = 0; i < 6; i++) softDot(g, R() * w, R() * h, (0.12 + R() * 0.2) * M, '#EFE3CB', 0.3 + R() * 0.2);
    for (i = 0; i < 4; i++) softDot(g, R() * w, R() * h, (0.08 + R() * 0.12) * M, '#FFFFFF', 0.35);
  }
  function grain(g, w, h, seed) {   // a faint paper / gouache grain over everything
    var R = rnd(seed + 99);
    for (var i = 0; i < 300; i++) dot(g, R() * w, R() * h, 0.4 + R() * 0.8, 'rgba(150,120,90,' + (0.035 + R() * 0.06).toFixed(3) + ')');
  }
  function flowerDabs(g, R, x0, y0, x1, y1, n, s, cols) {
    for (var i = 0; i < n; i++) {
      var x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), c = cols[i % cols.length];
      wash(g, wobEll(R, x, y, s * (0.8 + R() * 0.4), s * (0.7 + R() * 0.3), 0.15, 8), c, 0.95, R, { j: 0.6, edge: 1 });
      dot(g, x, y, s * 0.3, rgba('#E9C86E', 0.8));
    }
  }
  function symbol(g, kind, x, y, s, col) {   // simple painted block symbols (never letters)
    g.save(); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
    if (kind === 'star') { g.beginPath(); var sp = starPts(s, s * 0.45, 5); g.moveTo(x + sp[0][0], y + sp[0][1] - 2 * s / 51); for (var i = 1; i < sp.length; i++) g.lineTo(x + sp[i][0], y + sp[i][1] - 2 * s / 51); g.closePath(); g.fill(); }
    else if (kind === 'heart') { g.beginPath(); g.moveTo(x, y + s * 0.8); g.bezierCurveTo(x - s * 1.2, y, x - s * 0.7, y - s * 0.95, x, y - s * 0.35); g.bezierCurveTo(x + s * 0.7, y - s * 0.95, x + s * 1.2, y, x, y + s * 0.8); g.closePath(); g.fill(); }
    else if (kind === 'moon') { g.beginPath(); g.arc(x, y, s * 0.85, 0.6, TAU - 0.6 + 0.001, false); g.arc(x + s * 0.45, y - s * 0.1, s * 0.65, TAU - 0.9, 0.9, true); g.closePath(); g.fill(); }
    else if (kind === 'flower') { for (var k = 0; k < 5; k++) { var a = k * TAU / 5; dot(g, x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.36, col); } dot(g, x, y, s * 0.3, '#FFF8EC'); }
    else if (kind === 'wave') { g.lineWidth = s * 0.28; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x, y); g.quadraticCurveTo(x + s * 0.5, y + s * 0.6, x + s, y); g.stroke(); }
    else if (kind === 'dots') { [[-0.45, -0.45], [0.45, -0.45], [0, 0], [-0.45, 0.45], [0.45, 0.45]].forEach(function (q) { dot(g, x + q[0] * s, y + q[1] * s, s * 0.2, col); }); }
    else { dot(g, x, y, s * 0.55, col); }
    g.restore();
  }
  /** a wooden toy block, front face (x, y top-left, size s) + a little top and side in perspective */
  function toyBlock(g, R, x, y, s, col, sym, o) {
    o = o || {}; var d = o.depth == null ? s * 0.16 : o.depth;
    if (d > 0) {
      wash(g, function (t) { t.moveTo(x, y); t.lineTo(x + d, y - d); t.lineTo(x + s + d, y - d); t.lineTo(x + s, y); t.closePath(); }, mix(col, '#FFFFFF', 0.35), 0.98, R, { j: 0.4, pen: 0.9, penA: 0.3 });
      wash(g, function (t) { t.moveTo(x + s, y); t.lineTo(x + s + d, y - d); t.lineTo(x + s + d, y + s - d); t.lineTo(x + s, y + s); t.closePath(); }, mix(col, '#8A6E52', 0.22), 0.98, R, { j: 0.4, pen: 0.9, penA: 0.3 });
    }
    wash(g, function (t) { rrect(t, x, y, s, s, s * 0.08); }, col, 0.98, R, { j: 0.5, pen: 1, penA: 0.38 });
    g.strokeStyle = rgba('#FFFFFF', 0.55); g.lineWidth = Math.max(1, s * 0.05); g.beginPath(); rrect(g, x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8, s * 0.06); g.stroke();
    if (sym) symbol(g, sym, x + s / 2, y + s / 2, s * 0.26, o.symCol || rgba('#FFFFFF', 0.85));
  }
  function wallpaper(g, R, w, fy, col, dots) {
    wash(g, function (t) { t.rect(-4, -4, w + 8, fy + 8); }, col, 1, R, { j: 0.6, edge: 0.1 });
    if (dots) {
      var st = Math.max(16, Math.min(w, fy) * 0.085), r = Math.max(1, st * 0.07);
      for (var y = st * 0.5, row = 0; y < fy - st * 0.3; y += st, row++) for (var x = (row % 2) * st * 0.5 + st * 0.25; x < w; x += st) {
        if (dots === 'star') { g.fillStyle = rgba(WC.dotW, 0.8); g.beginPath(); starPath(g, x, y, r * 2.4, r * 0.8); g.fill(); }
        else dot(g, x, y, r, rgba(WC.dotW, 0.85));
      }
    }
  }
  function stripes(g, w, fy, col, a, step) {
    g.fillStyle = rgba(col, a); for (var x = 0; x < w; x += step * 2) g.fillRect(x, 0, step, fy);
  }
  function floorboards(g, R, w, h, fy, o) {
    o = o || {};
    wash(g, function (t) { t.rect(-4, fy, w + 8, h - fy + 4); }, o.col || WC.floor, 1, R, { j: 0.6, edge: 0.1 });
    var gr = g.createLinearGradient(0, fy, 0, h); gr.addColorStop(0, 'rgba(150,110,70,0.10)'); gr.addColorStop(1, 'rgba(255,255,255,0.08)'); g.fillStyle = gr; g.fillRect(0, fy, w, h - fy);
    pen(g, 1.1, 0.22); g.strokeStyle = rgba(WC.plank, 0.55);
    var n = 4, y = fy;
    for (var i = 1; i <= n; i++) {
      var yy = fy + (h - fy) * Math.pow(i / (n + 0.4), 1.25);
      g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy + (R() - 0.5) * 2); g.stroke();
      for (var x = R() * w * 0.25; x < w; x += w * (0.22 + R() * 0.14)) { g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x, yy - 2); g.stroke(); }
      y = yy;
    }
    // the skirting board along the wall
    wash(g, function (t) { t.rect(-4, fy - Math.max(5, (h - fy) * 0.12), w + 8, Math.max(5, (h - fy) * 0.12)); }, WC.skirt, 1, R, { j: 0.4, pen: 0.9, penA: 0.3 });
  }
  function gingham(g, build, col, step) {
    g.save(); g.beginPath(); build(g); g.clip();
    g.fillStyle = mix(col, '#FFFFFF', 0.45); g.fillRect(-9999, -9999, 19998, 19998);
    g.fillStyle = rgba(col, 0.55);
    for (var k = -2000; k < 4000; k += step * 2) { g.fillRect(k, -9999, step, 19998); g.fillRect(-9999, k, 19998, step); }
    g.restore();
  }
  /** a window onto the mood sky: cream frame, 4 panes (sky, sun / moon, a cloud, night stars), gingham curtains, a sill */
  function windowPic(g, R, x, y, ww, wh, M, o) {
    o = o || {};
    var fr = Math.max(4, Math.min(ww, wh) * 0.07);
    wash(g, function (t) { rrect(t, x - fr, y - fr, ww + 2 * fr, wh + 2 * fr, fr * 0.8); }, '#FFF8EE', 1, R, { j: 0.4, pen: 1, penA: 0.35 });
    g.save(); g.beginPath(); g.rect(x, y, ww, wh); g.clip();
    var sk = g.createLinearGradient(0, y, 0, y + wh); sk.addColorStop(0, M.sky[0]); sk.addColorStop(1, M.sky[1]); g.fillStyle = sk; g.fillRect(x, y, ww, wh);
    var m = Math.min(ww, wh);
    if (M.night) {
      var mx = x + ww * M.moon[0], my = y + wh * M.moon[1], mr = m * 0.14;
      softDot(g, mx, my, mr * 3, '#FFF6D8', 0.35);
      crescent(g, mx, my, mr, '#FBF1D2');
      var RS = rnd(17); for (var i = 0; i < 9; i++) dot(g, x + RS() * ww, y + RS() * wh * 0.8, Math.max(0.8, m * 0.012), 'rgba(255,250,225,0.9)');
    } else {
      var sx = x + ww * M.sun[0], sy = y + wh * M.sun[1], sr = m * M.sunR;
      softDot(g, sx, sy, sr * 3.2, M.sunC, 0.55);
      g.fillStyle = M.sunC; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
      wash(g, wobEll(R, x + ww * (M.sun[0] > 0.5 ? 0.3 : 0.7), y + wh * 0.3, m * 0.2, m * 0.08, 0.15, 12), '#FFFFFF', 0.85, R, { j: 1 });
    }
    if (o.view) o.view(g, x, y, ww, wh);   // something outside (far hills)
    g.restore();
    pen(g, Math.max(2, fr * 0.55), 0.0); g.strokeStyle = '#FFF8EE'; g.lineWidth = Math.max(2, fr * 0.6);
    g.beginPath(); g.moveTo(x + ww / 2, y); g.lineTo(x + ww / 2, y + wh); g.moveTo(x, y + wh / 2); g.lineTo(x + ww, y + wh / 2); g.stroke();
    pen(g, 0.9, 0.3); g.strokeRect(x, y, ww, wh);
    // the sill
    wash(g, function (t) { rrect(t, x - fr * 2, y + wh + fr * 0.6, ww + fr * 4, fr * 1.4, fr * 0.4); }, WC.wood, 1, R, { j: 0.4, pen: 0.9, penA: 0.35 });
    if (o.curtains !== false) [-1, 1].forEach(function (sg) {   // gingham curtains tied at the sides
      var cx = sg < 0 ? x - fr * 0.6 : x + ww + fr * 0.6, cw = ww * 0.2, top = y - fr * 2.2, bot = y + wh + fr * 0.4;
      var b = function (t) {
        var x0 = cx - (sg < 0 ? cw * 0.35 : cw * 0.65), x1 = x0 + cw;
        t.moveTo(x0, top); t.lineTo(x1, top);
        if (sg < 0) { t.quadraticCurveTo(x1 - cw * 0.1, y + wh * 0.4, x0 + cw * 0.45, y + wh * 0.55); t.quadraticCurveTo(x0 + cw * 0.6, bot - wh * 0.15, x1 - cw * 0.2, bot); t.lineTo(x0, bot); }
        else { t.lineTo(x1, bot); t.lineTo(x0 + cw * 0.2, bot); t.quadraticCurveTo(x1 - cw * 0.6, bot - wh * 0.15, x1 - cw * 0.45, y + wh * 0.55); t.quadraticCurveTo(x0 + cw * 0.1, y + wh * 0.4, x0, top); }
        t.closePath();
      };
      gingham(g, b, WC.sageD, Math.max(3, cw * 0.12));
      wash(g, b, WC.sage, 0.15, R, { j: 0.3, pen: 1, penA: 0.35 });
      dot(g, cx + sg * cw * 0.02, y + wh * 0.56, Math.max(2, cw * 0.1), WC.roseD);
    });
    // the curtain rod
    wash(g, function (t) { rrect(t, x - fr * 3.4, y - fr * 2.6, ww + fr * 6.8, Math.max(3, fr * 0.6), fr * 0.3); }, WC.woodD, 1, R, { j: 0.3 });
  }
  /** a crescent moon: the disc minus an offset disc (clip, so it works on any sky gradient) */
  function crescent(g, x, y, r, col) {
    g.save(); g.beginPath(); g.rect(x - r * 2, y - r * 2, r * 4, r * 4); g.arc(x + r * 0.45, y - r * 0.25, r * 0.85, 0, TAU, true); g.clip('evenodd');
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore();
  }
  function frameArt(g, R, x, y, fw, fh, draw) {   // a little framed crayon drawing on the wall
    wash(g, function (t) { rrect(t, x, y, fw, fh, 3); }, WC.woodD, 1, R, { j: 0.4, pen: 0.9, penA: 0.35 });
    wash(g, function (t) { t.rect(x + fw * 0.1, y + fh * 0.1, fw * 0.8, fh * 0.8); }, '#FFFDF7', 1, R, { j: 0.3 });
    g.save(); g.beginPath(); g.rect(x + fw * 0.1, y + fh * 0.1, fw * 0.8, fh * 0.8); g.clip(); draw(g, x + fw * 0.1, y + fh * 0.1, fw * 0.8, fh * 0.8); g.restore();
  }
  function crayon(g, col, lw) { g.strokeStyle = rgba(col, 0.8); g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; }
  function plant(g, R, x, by, s) {   // a little potted plant
    var leaves = [[-0.5, -1.1, -0.6], [0.45, -1.15, 0.6], [0, -1.45, 0], [-0.25, -0.85, -1.1], [0.3, -0.8, 1.1]];
    leaves.forEach(function (q) { wash(g, wobEll(R, x + q[0] * s, by + q[1] * s, s * 0.32, s * 0.16, 0.08, 10), WC.sageD, 0.95, R, { j: 0.5, pen: 0.8, penA: 0.3 }); });
    wash(g, function (t) { rpoly(t, [[x - s * 0.42, by - s * 0.62], [x + s * 0.42, by - s * 0.62], [x + s * 0.32, by], [x - s * 0.32, by]], 2); }, WC.peach, 1, R, { j: 0.4, pen: 0.9, penA: 0.35 });
  }

  var SCENE = {};
  // Each scene: front(g, w, h, M, R) paints the cached picture; win(w, h) = the window pane rect (night stars twinkle there),
  // lamp(w, h) = [x, y, r] (a warm glow at sunset / night), busy(w, h) = boxes slots should avoid, live(g, w, h, t, al, M).
  // --- playroom (colours): a toy shelf corner with a window, a framed crayon drawing, a little round rug
  SCENE.playroom = {
    beam: true,
    win: function (w, h) { return { x: w * 0.08, y: h * 0.12, w: w * 0.28, h: h * 0.36 }; },
    lamp: function (w, h) { return [w * 0.86, h * 0.2, Math.min(w, h) * 0.3]; },
    front: function (g, w, h, M, R) {
      var fy = h * 0.7, m = Math.min(w, h);
      wallpaper(g, R, w, fy, WC.wall, 'dot');
      var W0 = this.win(w, h); windowPic(g, R, W0.x, W0.y, W0.w, W0.h, M);
      frameArt(g, R, w * 0.44, h * 0.12, m * 0.2, m * 0.16, function (c, x, y, fw, fh) {   // a crayon sun over a little house
        crayon(c, '#E9B860', 2); c.beginPath(); c.arc(x + fw * 0.75, y + fh * 0.28, fh * 0.14, 0, TAU); c.stroke();
        crayon(c, '#D99A9A', 2); c.beginPath(); c.moveTo(x + fw * 0.15, y + fh * 0.55); c.lineTo(x + fw * 0.35, y + fh * 0.35); c.lineTo(x + fw * 0.55, y + fh * 0.55); c.stroke();
        crayon(c, '#9DB7D4', 2); c.strokeRect(x + fw * 0.2, y + fh * 0.55, fw * 0.3, fh * 0.32);
        crayon(c, '#A9C79A', 2); c.beginPath(); c.moveTo(x, y + fh * 0.9); c.lineTo(x + fw, y + fh * 0.86); c.stroke();
      });
      floorboards(g, R, w, h, fy);
      // the round play rug
      var rx = w * 0.27, ry = h * 0.08, rcx = w * 0.34, rcy = h * 0.86;
      wash(g, wobEll(R, rcx, rcy, rx, ry, 0.02, 24), WC.roseD, 0.95, R, { j: 0.6, pen: 0.9, penA: 0.3 });
      wash(g, wobEll(R, rcx, rcy, rx * 0.86, ry * 0.8, 0.02, 24), WC.cream, 0.98, R, { j: 0.4 });
      g.strokeStyle = rgba(WC.roseD, 0.8); g.lineWidth = Math.max(1, m * 0.006); g.setLineDash([m * 0.012, m * 0.012]); g.beginPath(); ell(g, rcx, rcy, rx * 0.93, ry * 0.9, 0); g.stroke(); g.setLineDash([]);
      // the toy shelf (two shelves) with boxes, books and blocks
      var x0 = w * 0.6, x1 = w * 0.95, top = h * 0.3, bot = fy + h * 0.05, sw = x1 - x0, th = Math.max(4, h * 0.022);
      wash(g, function (t) { t.rect(x0, top, sw, bot - top); }, WC.wood, 1, R, { j: 0.5, pen: 1, penA: 0.4 });
      wash(g, function (t) { t.rect(x0 + th, top + th, sw - 2 * th, bot - top - 2 * th); }, mix(WC.wood, '#8A6E52', 0.22), 1, R, { j: 0.4 });
      var s1 = top + (bot - top) * 0.5;
      wash(g, function (t) { t.rect(x0 + th, s1 - th / 2, sw - 2 * th, th); }, WC.wood, 1, R, { j: 0.3, pen: 0.8, penA: 0.35 });
      // upper shelf: books + a toy box with a star
      var bx = x0 + th * 1.6, bh = (s1 - top - th * 1.6);
      [[WC.powder, 0.1, 0.9], [WC.rose, 0.085, 0.8], [WC.butter, 0.1, 0.95], [WC.sage, 0.08, 0.75]].forEach(function (q) {
        var bw = sw * q[1]; wash(g, function (t) { t.rect(bx, s1 - th / 2 - bh * q[2], bw, bh * q[2]); }, q[0], 1, R, { j: 0.3, pen: 0.8, penA: 0.35 });
        pen(g, 0.8, 0.25); g.beginPath(); g.moveTo(bx + bw * 0.2, s1 - th / 2 - bh * q[2] * 0.8); g.lineTo(bx + bw * 0.8, s1 - th / 2 - bh * q[2] * 0.8); g.stroke();
        bx += bw + 1.5;
      });
      var tb = sw * 0.38, tbh = bh * 0.62, tx = x1 - th * 1.6 - tb;
      wash(g, function (t) { rrect(t, tx, s1 - th / 2 - tbh, tb, tbh, 3); }, WC.lilac, 1, R, { j: 0.4, pen: 0.9, penA: 0.35 });
      symbol(g, 'star', tx + tb / 2, s1 - th / 2 - tbh / 2, tbh * 0.28, rgba('#FFF8EC', 0.9));
      // lower shelf: a block stack + a basket of balls of wool
      var lb = (bot - s1 - th * 2.2) * 0.5, lx = x0 + th * 2;
      toyBlock(g, R, lx, bot - th - lb, lb, WC.butter, 'dot', { depth: lb * 0.12 }); toyBlock(g, R, lx + lb * 1.05, bot - th - lb, lb, WC.powder, 'heart', { depth: lb * 0.12 });
      toyBlock(g, R, lx + lb * 0.52, bot - th - lb * 2.02, lb, WC.rose, 'star', { depth: lb * 0.12 });
      var kx = x1 - th * 2 - sw * 0.3, kw = sw * 0.3, kh = lb * 1.1;
      wash(g, function (t) { rpoly(t, [[kx, bot - th - kh], [kx + kw, bot - th - kh], [kx + kw * 0.92, bot - th], [kx + kw * 0.08, bot - th]], 3); }, WC.woodD, 1, R, { j: 0.3, pen: 0.9, penA: 0.4 });
      pen(g, 0.8, 0.3); for (var k = 1; k < 4; k++) { g.beginPath(); g.moveTo(kx + kw * 0.05, bot - th - kh + kh * k / 4); g.lineTo(kx + kw * 0.95, bot - th - kh + kh * k / 4); g.stroke(); }
      [[0.3, WC.rose], [0.62, WC.sage]].forEach(function (q) { wash(g, function (t) { circ(t, kx + kw * q[0], bot - th - kh, kh * 0.32); }, q[1], 1, R, { j: 0.3, pen: 0.8, penA: 0.35 }); });
      // on top of the shelf: a little lamp and a plant
      var lx2 = x1 - sw * 0.2;
      wash(g, function (t) { rrect(t, lx2 - m * 0.006, top - m * 0.12, m * 0.012, m * 0.12, 1); }, WC.woodD, 1, R, { j: 0.2 });
      wash(g, function (t) { rpoly(t, [[lx2 - m * 0.05, top - m * 0.1], [lx2 + m * 0.05, top - m * 0.1], [lx2 + m * 0.033, top - m * 0.17], [lx2 - m * 0.033, top - m * 0.17]], 2); }, WC.butter, 1, R, { j: 0.3, pen: 0.9, penA: 0.35 });
      wash(g, function (t) { rrect(t, lx2 - m * 0.03, top - m * 0.012, m * 0.06, m * 0.012, 2); }, WC.woodD, 1, R, { j: 0.2 });
      plant(g, R, x0 + sw * 0.2, top, m * 0.09);
      // a little stack of picture books on the floor
      [[WC.sage, 0], [WC.butter, 1], [WC.rose, 2]].forEach(function (q) { wash(g, function (t) { rrect(t, w * 0.05 + q[1] * 2, fy + h * 0.05 - (q[1] + 1) * h * 0.028, w * 0.12, h * 0.026, 2); }, q[0], 1, R, { j: 0.3, pen: 0.8, penA: 0.35 }); });
    },
    live: function (g, w, h, t, al) {   // the curtain tie-ribbons flutter a little
      var W0 = this.win(w, h), m = Math.min(w, h);
      [W0.x - m * 0.015, W0.x + W0.w + m * 0.015].forEach(function (x, i) {
        var sw = Math.sin(t * 2.2 + i) * (0.2 + 0.5 * al), y = W0.y + W0.h * 0.56;
        g.strokeStyle = rgba(WC.roseD, 0.95); g.lineWidth = Math.max(1.5, m * 0.008); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + m * 0.02 * sw, y + m * 0.03, x + m * 0.012 * (sw - 0.3), y + m * 0.055); g.stroke();
      });
    },
    busy: function (w, h) { return [{ x: w * 0.6, y: h * 0.12, w: w * 0.35, h: h * 0.2 }, { x: w * 0.05, y: h * 0.06, w: w * 0.34, h: h * 0.1 }]; }
  };
  // --- blockcastle (shapes): a castle built from wooden blocks with an arch gate, towers and little waving flags
  function castleGeo(w, h) { var s = Math.min(w * 0.072, h * 0.105); return { cx: w * 0.6, base: h * 0.88, s: s }; }
  SCENE.blockcastle = {
    beam: true,
    win: function (w, h) { var m = Math.min(w, h); return { x: w * 0.07, y: h * 0.1, w: m * 0.26, h: m * 0.3 }; },
    lamp: function (w, h) { return [w * 0.2, h * 0.3, Math.min(w, h) * 0.3]; },
    front: function (g, w, h, M, R) {
      var fy = h * 0.66, m = Math.min(w, h);
      wallpaper(g, R, w, fy, '#F1EBE2', 'star');
      var W0 = this.win(w, h); windowPic(g, R, W0.x, W0.y, W0.w, W0.h, M, { curtains: false });
      floorboards(g, R, w, h, fy);
      var C = castleGeo(w, h), cx = C.cx, b = C.base, s = C.s, i = 0, col = function () { return BLOCKS[(i++) % BLOCKS.length]; };
      softDot(g, cx, b, s * 5, '#B49470', 0.25);
      // towers behind (cylinders with cone roofs)
      var tower = function (x0, x1, y0, y1, c) {
        wash(g, function (t) { t.moveTo(x0, y1); t.lineTo(x0, y0); t.ellipse((x0 + x1) / 2, y0, (x1 - x0) / 2, s * 0.14, 0, Math.PI, 0); t.lineTo(x1, y1); t.closePath(); }, c, 1, R, { j: 0.4, pen: 1, penA: 0.38 });
        g.fillStyle = rgba('#8A6E52', 0.12); g.fillRect(x0 + (x1 - x0) * 0.68, y0, (x1 - x0) * 0.3, y1 - y0);
        g.fillStyle = rgba('#FFFFFF', 0.3); g.fillRect(x0 + (x1 - x0) * 0.12, y0, (x1 - x0) * 0.12, y1 - y0);
        archWin(x0 + (x1 - x0) / 2, y0 + (y1 - y0) * 0.45, (x1 - x0) * 0.26);
      };
      var archWin = function (x, y, r) { wash(g, function (t) { t.moveTo(x - r, y + r * 1.2); t.lineTo(x - r, y); t.arc(x, y, r, Math.PI, TAU); t.lineTo(x + r, y + r * 1.2); t.closePath(); }, mix(WC.powderD, '#8A6E52', 0.15), 1, R, { j: 0.3 }); };
      var roof = function (x0, x1, yb, hgt, c) { wash(g, function (t) { rpoly(t, [[x0, yb], [(x0 + x1) / 2, yb - hgt], [x1, yb]], [3, 4, 3]); }, c, 1, R, { j: 0.4, pen: 1, penA: 0.4 }); };
      tower(cx - 3.45 * s, cx - 1.95 * s, b - 4.1 * s, b - 1.9 * s, WC.powder); roof(cx - 3.7 * s, cx - 1.7 * s, b - 4.05 * s, 1.3 * s, WC.roseD);
      tower(cx + 1.95 * s, cx + 3.45 * s, b - 4.1 * s, b - 1.9 * s, WC.sage); roof(cx + 1.7 * s, cx + 3.7 * s, b - 4.05 * s, 1.3 * s, WC.butterD);
      tower(cx - 0.75 * s, cx + 0.75 * s, b - 4.7 * s, b - 2.5 * s, WC.butter); roof(cx - 1.0 * s, cx + 1.0 * s, b - 4.65 * s, 1.5 * s, WC.lilacD);
      // two rows of blocks with the arch gate in the middle
      var syms = ['star', 'dot', 'heart', 'moon', 'flower', 'wave'];
      [-3.5, -2.5, 1.5, 2.5].forEach(function (x, k) { toyBlock(g, R, cx + x * s, b - s, s, col(), syms[k % 6], { depth: s * 0.12 }); });
      [-3.5, -2.5, 1.5, 2.5].forEach(function (x, k) { toyBlock(g, R, cx + x * s, b - 2 * s, s, col(), syms[(k + 3) % 6], { depth: s * 0.12 }); });
      // the arch gate: a big block with a semicircle opening
      var gx0 = cx - 1.5 * s, gx1 = cx + 1.5 * s, gr = s * 0.9;
      wash(g, function (t) { t.moveTo(gx0, b); t.lineTo(gx0, b - 2 * s); t.lineTo(gx1, b - 2 * s); t.lineTo(gx1, b); t.lineTo(cx + gr, b); t.lineTo(cx + gr, b - s * 0.7); t.arc(cx, b - s * 0.7, gr, 0, Math.PI, true); t.lineTo(cx - gr, b); t.closePath(); }, WC.wood, 1, R, { j: 0.4, pen: 1, penA: 0.4 });
      g.strokeStyle = rgba('#FFFFFF', 0.5); g.lineWidth = Math.max(1, s * 0.05); g.beginPath(); g.arc(cx, b - s * 0.7, gr * 1.12, Math.PI, TAU); g.stroke();
      // the lintel + little crenellation blocks
      wash(g, function (t) { rrect(t, cx - 1.75 * s, b - 2.6 * s, 3.5 * s, 0.6 * s, s * 0.06); }, WC.roseD, 1, R, { j: 0.4, pen: 1, penA: 0.4 });
      [-3.5, -2.5, 1.5, 2.5].forEach(function (x, k) { if (k === 1 || k === 2) return; wash(g, function (t) { rrect(t, cx + (x + 0.25) * s, b - 2.45 * s, s * 0.5, s * 0.45, s * 0.05); }, BLOCKS[(k + 2) % 6], 1, R, { j: 0.3, pen: 0.9, penA: 0.35 }); });
      // a few loose blocks on the floor (a triangle, a cylinder, a cube)
      var fx = w * 0.12, fb = h * 0.9;
      wash(g, function (t) { rpoly(t, [[fx, fb], [fx + s * 0.6, fb - s * 0.9], [fx + s * 1.2, fb]], 3); }, WC.sage, 1, R, { j: 0.4, pen: 1, penA: 0.38 });
      wash(g, function (t) { t.moveTo(fx + s * 1.5, fb); t.lineTo(fx + s * 1.5, fb - s * 0.9); t.ellipse(fx + s * 1.9, fb - s * 0.9, s * 0.4, s * 0.12, 0, Math.PI, 0); t.lineTo(fx + s * 2.3, fb); t.closePath(); }, WC.rose, 1, R, { j: 0.4, pen: 1, penA: 0.38 });
      toyBlock(g, R, fx + s * 2.6, fb - s * 0.8, s * 0.8, WC.powder, 'star', { depth: s * 0.1 });
    },
    live: function (g, w, h, t, al) {
      var C = castleGeo(w, h), s = C.s, b = C.base, cx = C.cx;
      [[cx - 2.7 * s, b - 5.35 * s, 0], [cx, b - 6.15 * s, 1], [cx + 2.7 * s, b - 5.35 * s, 2]].forEach(function (q) { flagAt(g, q[0], q[1], s * 0.7, t, al, [WC.roseD, WC.powderD, WC.sageD][q[2]], q[2]); });
    },
    busy: function (w, h) { var C = castleGeo(w, h), s = C.s; return [{ x: C.cx - 3.8 * s, y: C.base - 6.9 * s, w: 7.6 * s, h: 2.3 * s }]; }
  };
  function flagAt(g, x, y, s, t, al, col, i) {   // a little pennant on a pole tip, waving
    var sw = Math.sin(t * 3 + i * 1.3) * (0.15 + 0.35 * al);
    pen(g, Math.max(1, s * 0.08), 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s); g.stroke();
    g.save(); g.translate(x, y - s); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.4, s * (0.1 + sw * 0.3), s * 0.85, s * (0.2 + sw * 0.4)); g.quadraticCurveTo(s * 0.4, s * (0.35 + sw * 0.2), 0, s * 0.42); g.closePath(); g.fill();
    pen(g, 0.9, 0.45); g.stroke(); g.restore();
  }
  // --- teaparty (count): a teddy tea-party table with a teapot, cups and a little cake with a candle
  function teaGeo(w, h) { return { cx: w * 0.46, ty: h * 0.56, rx: Math.min(w * 0.3, h * 0.62), m: Math.min(w, h) }; }
  SCENE.teaparty = {
    beam: true,
    win: function (w, h) { return { x: w * 0.72, y: h * 0.1, w: w * 0.2, h: h * 0.3 }; },
    lamp: function (w, h) { var T = teaGeo(w, h); return [T.cx + T.rx * 0.64, T.ty - T.m * 0.2, T.m * 0.25]; },
    front: function (g, w, h, M, R) {
      var fy = h * 0.68, T = teaGeo(w, h), cx = T.cx, ty = T.ty, rx = T.rx, m = T.m;
      wallpaper(g, R, w, fy, WC.wall, false); stripes(g, w, fy, WC.rose, 0.32, Math.max(8, w * 0.03));
      var W0 = this.win(w, h); windowPic(g, R, W0.x, W0.y, W0.w, W0.h, M);
      frameArt(g, R, w * 0.12, h * 0.12, m * 0.18, m * 0.2, function (c, x, y, fw, fh) {   // a crayon flower in a pot
        crayon(c, '#A9C79A', 2); c.beginPath(); c.moveTo(x + fw / 2, y + fh * 0.75); c.lineTo(x + fw / 2, y + fh * 0.35); c.stroke();
        crayon(c, '#E2A6B8', 2); for (var k = 0; k < 5; k++) { var a = k * TAU / 5; c.beginPath(); c.arc(x + fw / 2 + Math.cos(a) * fw * 0.12, y + fh * 0.3 + Math.sin(a) * fw * 0.12, fw * 0.08, 0, TAU); c.stroke(); }
        crayon(c, '#D9B48A', 2); c.strokeRect(x + fw * 0.35, y + fh * 0.72, fw * 0.3, fh * 0.18);
      });
      floorboards(g, R, w, h, fy);
      // chairs (wooden, behind the table) — a plush lilac teddy friend sits on the right one
      var chair = function (x, flip) {
        var cw = m * 0.16, ch = m * 0.36, y0 = ty - ch * 0.55;
        wash(g, function (t) { rrect(t, x - cw / 2, y0, cw, ch * 0.6, cw * 0.25); }, WC.woodD, 1, R, { j: 0.4, pen: 1, penA: 0.4 });
        wash(g, function (t) { rrect(t, x - cw * 0.36, y0 + ch * 0.08, cw * 0.72, ch * 0.4, cw * 0.18); }, WC.wood, 1, R, { j: 0.3 });
        [-0.4, 0.4].forEach(function (k) { wash(g, function (t) { t.rect(x + k * cw - cw * 0.05, ty, cw * 0.1, h * 0.92 - ty); }, WC.woodD, 1, R, { j: 0.3, pen: 0.8, penA: 0.35 }); });
      };
      chair(cx - rx * 0.98); chair(cx + rx * 0.98);
      // the plush teddy friend (soft lilac-grey, not Lulu)
      var tx = cx + rx * 0.98, tby = ty - m * 0.02, ts = m * 0.075, TD = '#CFC6DA', TDD = '#B3A8C4';
      wash(g, wobEll(R, tx, tby - ts * 0.9, ts * 1.05, ts * 0.95, 0.04, 14), TD, 1, R, { j: 0.4, pen: 1, penA: 0.38 });
      [-1, 1].forEach(function (sg) { wash(g, function (t) { circ(t, tx + sg * ts * 0.95, tby - ts * 2.65, ts * 0.42); }, TD, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 }); dot(g, tx + sg * ts * 0.95, tby - ts * 2.65, ts * 0.2, '#EFE3EA'); });
      wash(g, wobEll(R, tx, tby - ts * 2.05, ts * 0.95, ts * 0.85, 0.03, 14), TD, 1, R, { j: 0.4, pen: 1, penA: 0.38 });
      wash(g, wobEll(R, tx, tby - ts * 1.82, ts * 0.42, ts * 0.32, 0.03, 10), '#F1E9EE', 1, R, { j: 0.2 });
      dot(g, tx - ts * 0.34, tby - ts * 2.18, ts * 0.1, '#5A4D66'); dot(g, tx + ts * 0.34, tby - ts * 2.18, ts * 0.1, '#5A4D66'); dot(g, tx, tby - ts * 1.9, ts * 0.11, '#6E5E78');
      dot(g, tx - ts * 0.55, tby - ts * 1.85, ts * 0.14, rgba('#F2B8B4', 0.6)); dot(g, tx + ts * 0.55, tby - ts * 1.85, ts * 0.14, rgba('#F2B8B4', 0.6));
      pen(g, 1, 0.4); g.beginPath(); g.moveTo(tx - ts * 0.12, tby - ts * 1.72); g.quadraticCurveTo(tx, tby - ts * 1.62, tx + ts * 0.12, tby - ts * 1.72); g.stroke();
      void TDD;
      // the table: legs, a cream cloth with rose dots and a scalloped hem
      [-0.6, 0.6].forEach(function (k) { wash(g, function (t) { rrect(t, cx + k * rx - m * 0.015, ty, m * 0.03, h * 0.94 - ty, 3); }, WC.woodD, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 }); });
      var hem = ty + h * 0.2, n = 9, cloth = function (t) {
        t.moveTo(cx - rx, ty); t.ellipse(cx, ty, rx, m * 0.045, 0, Math.PI, TAU); t.lineTo(cx + rx * 1.02, hem);
        for (var k = n; k > 0; k--) { var x1 = cx - rx * 1.02 + (k - 1) * (rx * 2.04 / n); t.quadraticCurveTo(x1 + rx * 1.02 / n, hem + m * 0.05, x1, hem); }
        t.closePath();
      };
      wash(g, cloth, WC.cream, 1, R, { j: 0.5, pen: 1, penA: 0.4 });
      g.save(); g.beginPath(); cloth(g); g.clip();
      for (var yy = ty + m * 0.04; yy < hem + m * 0.04; yy += m * 0.06) for (var xx = cx - rx + ((yy * 7) % (m * 0.06)); xx < cx + rx; xx += m * 0.07) dot(g, xx, yy, m * 0.008, rgba(WC.roseD, 0.7));
      g.fillStyle = 'rgba(150,120,90,0.12)'; g.fillRect(cx - rx * 1.1, ty + m * 0.03, rx * 2.2, m * 0.02);
      g.restore();
      // the teapot (powder blue), two cups with saucers, the cake on a stand
      var px = cx - rx * 0.52, py = ty - m * 0.005, ps = m * 0.15;
      wash(g, function (t) { t.moveTo(px - ps * 0.55, py - ps * 0.6); t.quadraticCurveTo(px - ps * 1.3, py - ps * 0.7, px - ps * 1.28, py - ps * 1.12); t.lineTo(px - ps * 1.12, py - ps * 1.16); t.quadraticCurveTo(px - ps * 1.05, py - ps * 0.85, px - ps * 0.5, py - ps * 0.35); t.closePath(); }, WC.powderD, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 });
      g.strokeStyle = WC.powderD; g.lineWidth = Math.max(2, ps * 0.13); g.beginPath(); g.arc(px + ps * 0.78, py - ps * 0.55, ps * 0.3, -1.3, 1.3); g.stroke();
      wash(g, function (t) { ell(t, px, py - ps * 0.5, ps * 0.8, ps * 0.55, 0); }, WC.powder, 1, R, { j: 0.4, pen: 1, penA: 0.4 });
      wash(g, function (t) { ell(t, px, py - ps * 1.02, ps * 0.42, ps * 0.12, 0); }, WC.powderD, 1, R, { j: 0.3 });
      wash(g, function (t) { circ(t, px, py - ps * 1.16, ps * 0.1); }, WC.butter, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 });
      symbol(g, 'heart', px, py - ps * 0.5, ps * 0.22, rgba('#FFF8EC', 0.9));
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); ell(g, px - ps * 0.38, py - ps * 0.7, ps * 0.14, ps * 0.07, -0.6); g.fill();
      [[cx - rx * 0.04, WC.rose], [cx + rx * 0.26, WC.sage]].forEach(function (q) {
        var x = q[0], cs = m * 0.066;
        wash(g, function (t) { ell(t, x, py, cs * 1.3, cs * 0.26, 0); }, WC.cream, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 });
        wash(g, function (t) { t.moveTo(x - cs * 0.8, py - cs * 1.1); t.lineTo(x + cs * 0.8, py - cs * 1.1); t.quadraticCurveTo(x + cs * 0.75, py - cs * 0.1, x, py - cs * 0.1); t.quadraticCurveTo(x - cs * 0.75, py - cs * 0.1, x - cs * 0.8, py - cs * 1.1); t.closePath(); }, q[1], 1, R, { j: 0.3, pen: 0.9, penA: 0.38 });
        g.strokeStyle = q[1]; g.lineWidth = Math.max(1.4, cs * 0.16); g.beginPath(); g.arc(x + cs * 0.85, py - cs * 0.65, cs * 0.26, -1.4, 1.4); g.stroke();
      });
      var kx = cx + rx * 0.64, ks = m * 0.095;
      wash(g, function (t) { ell(t, kx, py, ks * 1.35, ks * 0.22, 0); t.rect(kx - ks * 0.12, py - ks * 0.5, ks * 0.24, ks * 0.5); }, WC.cream, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 });
      wash(g, function (t) { t.rect(kx - ks, py - ks * 1.4, ks * 2, ks * 0.9); }, WC.peach, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 });
      wash(g, function (t) { t.moveTo(kx - ks * 1.05, py - ks * 1.4); t.lineTo(kx + ks * 1.05, py - ks * 1.4); t.lineTo(kx + ks * 1.05, py - ks * 1.15); for (var k = 6; k > 0; k--) { var x1 = kx - ks * 1.05 + (k - 1) * ks * 2.1 / 6; t.quadraticCurveTo(x1 + ks * 0.175, py - ks * 0.95, x1, py - ks * 1.15); } t.closePath(); }, WC.rose, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 });
      wash(g, function (t) { rrect(t, kx - ks * 0.06, py - ks * 1.85, ks * 0.12, ks * 0.45, 1); }, WC.powder, 1, R, { j: 0.1, pen: 0.7, penA: 0.35 });
    },
    live: function (g, w, h, t, al) {
      var T = teaGeo(w, h), m = T.m, px = T.cx - T.rx * 0.52 - m * 0.15 * 1.2, py = T.ty - m * 0.15 * 1.25;
      for (var i = 0; i < 3; i++) {   // teapot steam curls
        var ph = (t * (0.35 + 0.5 * al) + i / 3) % 1, x = px + Math.sin(ph * 6 + i) * m * 0.015, y = py - ph * m * 0.16;
        g.strokeStyle = 'rgba(255,255,255,' + (0.85 * Math.sin(ph * Math.PI)).toFixed(3) + ')'; g.lineWidth = Math.max(1.5, m * 0.012); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + m * 0.02, y - m * 0.02, x, y - m * 0.04); g.stroke();
      }
      var kx = T.cx + T.rx * 0.64, ks = m * 0.095, fy = T.ty - ks * 1.95, fl = 1 + 0.15 * Math.sin(t * 11) + 0.1 * Math.sin(t * 7.3);   // the candle flame
      softDot(g, kx, fy, ks * 0.7, '#FFE6A6', 0.55);
      g.save(); g.translate(kx, fy); g.scale(1, fl);
      g.fillStyle = '#F7C873'; g.beginPath(); g.moveTo(0, -ks * 0.3); g.quadraticCurveTo(ks * 0.13, -ks * 0.05, 0, ks * 0.06); g.quadraticCurveTo(-ks * 0.13, -ks * 0.05, 0, -ks * 0.3); g.closePath(); g.fill();
      g.restore();
    },
    busy: function (w, h) { var T = teaGeo(w, h); return [{ x: T.cx - T.rx * 0.75, y: T.ty - T.m * 0.2, w: T.rx * 1.5, h: T.m * 0.2 }]; }
  };
  // --- playmat (animals, initial): a felt toy-park playmat — a felt sky band, a pond, felt trees, a fence, a winding path
  function pondGeo(w, h) { return { px: w * 0.68, py: h * 0.64, rx: Math.min(w * 0.17, h * 0.3), ry: h * 0.12 }; }
  SCENE.playmat = {
    win: function (w, h) { return { x: 0, y: 0, w: w, h: h * 0.22 }; },
    lamp: null,
    front: function (g, w, h, M, R) {
      var m = Math.min(w, h), hz = h * 0.26;
      wash(g, function (t) { t.rect(-4, -4, w + 8, h + 8); }, WC.felt, 1, R, { j: 0.4, edge: 0.1 });
      // the felt sky band (mood colours, softened) with a felt sun / moon and a felt cloud
      var sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, mix(M.sky[0], WC.cream, 0.35)); sk.addColorStop(1, mix(M.sky[1], WC.cream, 0.35));
      g.fillStyle = sk; g.fillRect(0, 0, w, hz);
      if (M.night) { crescent(g, w * 0.82, hz * 0.45, m * 0.06, '#F7EDCB'); for (var si = 0; si < 7; si++) dot(g, w * (0.08 + si * 0.13), hz * (0.2 + (si % 3) * 0.2), Math.max(1, m * 0.006), 'rgba(255,250,225,0.9)'); }
      else { wash(g, function (t) { t.arc(w * (M.sun[0] > 0.5 ? 0.82 : 0.16), hz * (0.35 + M.sun[1] * 0.35), m * 0.06, 0, TAU); }, M.sunC, 1, R, { j: 0.3, pen: 0.9, penA: 0.3 }); }
      wash(g, wobEll(R, w * 0.45, hz * 0.4, m * 0.1, m * 0.035, 0.12, 12), '#FFFFFF', 0.9, R, { j: 0.6 });
      // felt hills along the horizon
      wash(g, function (t) { t.moveTo(-4, hz + 6); for (var k = 0; k <= 6; k++) { var x = k / 6 * (w + 8) - 4; t.quadraticCurveTo(x - w / 12, hz - h * 0.08 * (k % 2 ? 1 : 0.55), x, hz + 4); } t.lineTo(w + 4, hz + 14); t.lineTo(-4, hz + 14); t.closePath(); }, WC.feltD, 1, R, { j: 0.5, pen: 0.9, penA: 0.3 });
      g.fillStyle = WC.felt; g.fillRect(0, hz + 10, w, h);
      // the winding sandy path (with stitched edges)
      var path = function (t) { t.moveTo(w * 0.04, h + 4); t.bezierCurveTo(w * 0.2, h * 0.72, w * 0.5, h * 0.88, w * 0.42, h * 0.56); t.bezierCurveTo(w * 0.36, h * 0.4, w * 0.5, h * 0.36, w * 0.56, hz + 8); };
      g.save(); g.strokeStyle = WC.path; g.lineWidth = m * 0.09; g.lineCap = 'round'; g.beginPath(); path(g); g.stroke();
      g.strokeStyle = rgba('#FFFFFF', 0.7); g.lineWidth = Math.max(1, m * 0.005); g.setLineDash([m * 0.012, m * 0.012]); g.beginPath(); path(g); g.stroke(); g.setLineDash([]); g.restore();
      // the pond with lily pads
      var P0 = pondGeo(w, h), px = P0.px, py = P0.py, rx = P0.rx, ry = P0.ry;
      wash(g, wobEll(R, px, py, rx * 1.08, ry * 1.14, 0.03, 22), WC.feltDD, 0.6, R, { j: 0.6 });
      wash(g, wobEll(R, px, py, rx, ry, 0.03, 22), WC.water, 1, R, { pen: 1, penA: 0.35 });
      g.strokeStyle = rgba('#FFFFFF', 0.75); g.lineWidth = Math.max(1, m * 0.005); g.setLineDash([m * 0.012, m * 0.01]); g.beginPath(); ell(g, px, py, rx * 0.9, ry * 0.86, 0); g.stroke(); g.setLineDash([]);
      [[-0.5, 0.15, 0.05], [0.35, -0.3, 0.045], [0.5, 0.35, 0.05]].forEach(function (q) {
        var lx = px + q[0] * rx, ly = py + q[1] * ry, lr = m * q[2];
        wash(g, function (t) { t.moveTo(lx, ly); t.ellipse(lx, ly, lr, lr * 0.55, 0, 0.35, TAU - 0.15); t.closePath(); }, WC.sageD, 1, R, { j: 0.4, pen: 0.8, penA: 0.3 });
      });
      dot(g, px + rx * 0.35, py - ry * 0.3 - m * 0.012, m * 0.012, rgba(WC.rose, 1));
      // felt trees: round lollipops and cones, a little fence
      var lolly = function (x, by, s, c) {
        wash(g, function (t) { rrect(t, x - s * 0.07, by - s * 0.8, s * 0.14, s * 0.8, 2); }, WC.trunk, 1, R, { j: 0.3, pen: 0.8, penA: 0.3 });
        wash(g, function (t) { circ(t, x, by - s * 1.05, s * 0.48); }, c, 1, R, { j: 0.4, pen: 1, penA: 0.32 });
        g.strokeStyle = rgba('#FFFFFF', 0.6); g.lineWidth = Math.max(1, s * 0.03); g.setLineDash([s * 0.07, s * 0.07]); g.beginPath(); g.arc(x, by - s * 1.05, s * 0.38, 0, TAU); g.stroke(); g.setLineDash([]);
      };
      var cone = function (x, by, s, c) {
        wash(g, function (t) { t.rect(x - s * 0.06, by - s * 0.3, s * 0.12, s * 0.3); }, WC.trunk, 1, R, { j: 0.3 });
        wash(g, function (t) { rpoly(t, [[x - s * 0.4, by - s * 0.28], [x, by - s * 1.4], [x + s * 0.4, by - s * 0.28]], 4); }, c, 1, R, { j: 0.4, pen: 1, penA: 0.32 });
      };
      lolly(w * 0.11, h * 0.56, m * 0.24, WC.sageD); cone(w * 0.22, h * 0.44, m * 0.22, WC.feltDD); lolly(w * 0.9, h * 0.5, m * 0.22, WC.feltDD); cone(w * 0.8, h * 0.4, m * 0.18, WC.sageD);
      var fx0 = w * 0.6, fx1 = w * 0.74, fyb = h * 0.42, fh = m * 0.06;
      for (var x = fx0; x <= fx1 + 1; x += (fx1 - fx0) / 4) wash(g, function (t) { rpoly(t, [[x - fh * 0.12, fyb], [x - fh * 0.12, fyb - fh * 0.85], [x, fyb - fh], [x + fh * 0.12, fyb - fh * 0.85], [x + fh * 0.12, fyb]], 1); }, WC.cream, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 });
      [0.3, 0.65].forEach(function (f) { wash(g, function (t) { t.rect(fx0 - fh * 0.2, fyb - fh * f - fh * 0.06, fx1 - fx0 + fh * 0.4, fh * 0.12); }, WC.cream, 1, R, { j: 0.2, pen: 0.7, penA: 0.3 }); });
      flowerDabs(g, R, w * 0.06, h * 0.68, w * 0.3, h * 0.92, 9, m * 0.013, [WC.butter, '#FFFFFF', WC.lilac, WC.rose]);
      flowerDabs(g, R, w * 0.5, h * 0.84, w * 0.95, h * 0.95, 6, m * 0.012, ['#FFFFFF', WC.butter, WC.rose]);
      // the playmat's stitched border
      var e = Math.max(5, m * 0.025);
      g.strokeStyle = rgba(WC.feltDD, 0.9); g.lineWidth = e * 1.4; g.strokeRect(0, 0, w, h);
      g.strokeStyle = rgba('#FFF8EC', 0.85); g.lineWidth = Math.max(1, m * 0.005); g.setLineDash([m * 0.014, m * 0.01]); g.strokeRect(e * 1.2, e * 1.2, w - e * 2.4, h - e * 2.4); g.setLineDash([]);
    },
    live: function (g, w, h, t, al) {   // soft rings on the pond + the felt cloud drifts
      var P0 = pondGeo(w, h), m = Math.min(w, h);
      for (var i = 0; i < 3; i++) {
        var q = t * 0.35 * (1 + al) + i * 0.37, p = q - Math.floor(q), hs = hashS('p' + i + ':' + Math.floor(q));
        var x = P0.px + ((hs % 1000) / 1000 - 0.5) * P0.rx * 1.2, y = P0.py + (((hs >>> 10) % 1000) / 1000 - 0.5) * P0.ry;
        g.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 1.6; g.beginPath(); ell(g, x, y, 3 + p * m * 0.05, 1 + p * m * 0.015, 0); g.stroke();
      }
      var cx = ((t * 0.01 * (1 + 2 * al) + 0.6) % 1.2) * (w + m * 0.3) - m * 0.15;
      g.save(); g.globalAlpha *= 0.7; softDot(g, cx, h * 0.08, m * 0.05, '#FFFFFF', 0.9); softDot(g, cx + m * 0.04, h * 0.085, m * 0.04, '#FFFFFF', 0.9); g.restore();
    },
    busy: function (w, h) { return [{ x: w * 0.02, y: h * 0.25, w: w * 0.24, h: h * 0.3 }, { x: w * 0.76, y: h * 0.2, w: w * 0.22, h: h * 0.3 }]; }
  };
  // --- dollhouse (size): a big dollhouse with four rooms (bedroom, bathroom, kitchen, living room) and an attic window
  function houseGeo(w, h) { var hw = Math.min(w * 0.58, h * 1.0); return { cx: w * 0.5, hw: hw, base: h * 0.93, bt: h * 0.4, apex: h * 0.08 }; }
  SCENE.dollhouse = {
    win: function (w, h) { var H = houseGeo(w, h), r = (H.bt - H.apex) * 0.2; return { x: H.cx - r, y: H.apex + (H.bt - H.apex) * 0.55 - r, w: r * 2, h: r * 2, round: true }; },
    lamp: function (w, h) { var H = houseGeo(w, h); return [H.cx + H.hw * 0.34, H.bt + (H.base - H.bt) * 0.62, Math.min(w, h) * 0.28]; },
    front: function (g, w, h, M, R) {
      var fy = h * 0.78, H = houseGeo(w, h), cx = H.cx, hw = H.hw, b = H.base, bt = H.bt, ap = H.apex, m = Math.min(w, h);
      wallpaper(g, R, w, fy, '#EEF0E4', 'dot');
      floorboards(g, R, w, h, fy);
      softDot(g, cx, b, hw * 0.7, '#B49470', 0.22);
      var x0 = cx - hw / 2, x1 = cx + hw / 2, wt = hw * 0.035;
      // roof (dusty rose shingles) + chimney + the attic round window
      wash(g, function (t) { rrect(t, cx + hw * 0.22, ap + (bt - ap) * 0.15, hw * 0.08, (bt - ap) * 0.5, 2); }, WC.roseD, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 });
      var roofB = function (t) { rpoly(t, [[x0 - hw * 0.07, bt + wt], [cx, ap], [x1 + hw * 0.07, bt + wt]], [4, 6, 4]); };
      wash(g, roofB, WC.rose, 1, R, { j: 0.5, pen: 1, penA: 0.42 });
      g.save(); g.beginPath(); roofB(g); g.clip();
      g.strokeStyle = rgba(WC.roseD, 0.8); g.lineWidth = Math.max(1, m * 0.005);
      for (var ry = ap + (bt - ap) * 0.25; ry < bt + wt; ry += (bt - ap) * 0.16) { for (var rx = x0 - hw * 0.1; rx < x1 + hw * 0.1; rx += hw * 0.07) { g.beginPath(); g.arc(rx + ((Math.round(ry) % 2) ? hw * 0.035 : 0), ry, hw * 0.035, 0, Math.PI); g.stroke(); } }
      g.restore();
      var W0 = this.win(w, h);
      wash(g, function (t) { circ(t, W0.x + W0.w / 2, W0.y + W0.h / 2, W0.w * 0.62); }, '#FFF8EE', 1, R, { j: 0.3, pen: 0.9, penA: 0.35 });
      g.save(); g.beginPath(); g.arc(W0.x + W0.w / 2, W0.y + W0.h / 2, W0.w / 2, 0, TAU); g.clip();
      var sk = g.createLinearGradient(0, W0.y, 0, W0.y + W0.h); sk.addColorStop(0, M.sky[0]); sk.addColorStop(1, M.sky[1]); g.fillStyle = sk; g.fillRect(W0.x, W0.y, W0.w, W0.h);
      if (M.night) crescent(g, W0.x + W0.w * 0.52, W0.y + W0.h * 0.5, W0.w * 0.3, '#FBF1D2');
      else dot(g, W0.x + W0.w * 0.35, W0.y + W0.h * 0.4, W0.w * 0.14, M.sunC);
      g.restore();
      g.strokeStyle = '#FFF8EE'; g.lineWidth = Math.max(1.5, W0.w * 0.08); g.beginPath(); g.moveTo(W0.x + W0.w / 2, W0.y); g.lineTo(W0.x + W0.w / 2, W0.y + W0.h); g.moveTo(W0.x, W0.y + W0.h / 2); g.lineTo(W0.x + W0.w, W0.y + W0.h / 2); g.stroke();
      // the house body: cream walls framing 4 rooms
      wash(g, function (t) { t.rect(x0, bt, hw, b - bt); }, WC.cream, 1, R, { j: 0.4, pen: 1.1, penA: 0.42 });
      var mx = cx, my = bt + (b - bt) * 0.5, ins = wt, rooms = [
        [x0 + ins, bt + ins, mx - wt / 2, my - wt / 2, WC.lilac], [mx + wt / 2, bt + ins, x1 - ins, my - wt / 2, WC.powder],
        [x0 + ins, my + wt / 2, mx - wt / 2, b - ins * 1.6, WC.butter], [mx + wt / 2, my + wt / 2, x1 - ins, b - ins * 1.6, WC.sage]
      ];
      rooms.forEach(function (r) {
        wash(g, function (t) { t.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]); }, r[4], 1, R, { j: 0.3 });
        g.fillStyle = rgba(WC.woodD, 0.85); g.fillRect(r[0], r[3] - (r[3] - r[1]) * 0.12, r[2] - r[0], (r[3] - r[1]) * 0.12);   // wooden floor strip
        g.fillStyle = 'rgba(120,90,60,0.12)'; g.fillRect(r[0], r[1], r[2] - r[0], (r[3] - r[1]) * 0.08);                     // ceiling shade
      });
      var rw = (hw - 3 * wt) / 2, rh = (b - bt - 3 * wt) / 2, fl = function (r) { return r[3] - (r[3] - r[1]) * 0.12; };
      // bedroom: a bed with a quilt, a bedside lamp
      var r0 = rooms[0], f0 = fl(r0);
      wash(g, function (t) { rrect(t, r0[0] + rw * 0.12, f0 - rh * 0.42, rw * 0.12, rh * 0.42, 2); rrect(t, r0[0] + rw * 0.12, f0 - rh * 0.24, rw * 0.62, rh * 0.24, 3); }, WC.woodD, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 });
      wash(g, function (t) { rrect(t, r0[0] + rw * 0.2, f0 - rh * 0.3, rw * 0.56, rh * 0.14, 3); }, WC.rose, 1, R, { j: 0.2, pen: 0.7, penA: 0.3 });
      wash(g, function (t) { ell(t, r0[0] + rw * 0.3, f0 - rh * 0.3, rw * 0.08, rh * 0.05, 0); }, WC.cream, 1, R, { j: 0.1 });
      wash(g, function (t) { rpoly(t, [[r0[0] + rw * 0.8, f0 - rh * 0.45], [r0[0] + rw * 0.92, f0 - rh * 0.45], [r0[0] + rw * 0.95, f0 - rh * 0.3], [r0[0] + rw * 0.77, f0 - rh * 0.3]], 1); }, WC.butter, 1, R, { j: 0.1, pen: 0.7, penA: 0.3 });
      pen(g, 1, 0.4); g.beginPath(); g.moveTo(r0[0] + rw * 0.86, f0 - rh * 0.3); g.lineTo(r0[0] + rw * 0.86, f0); g.stroke();
      // bathroom: a tub on little feet + a round mirror
      var r1 = rooms[1], f1 = fl(r1);
      wash(g, function (t) { t.moveTo(r1[0] + rw * 0.15, f1 - rh * 0.34); t.lineTo(r1[0] + rw * 0.85, f1 - rh * 0.34); t.quadraticCurveTo(r1[0] + rw * 0.85, f1 - rh * 0.06, r1[0] + rw * 0.6, f1 - rh * 0.06); t.lineTo(r1[0] + rw * 0.4, f1 - rh * 0.06); t.quadraticCurveTo(r1[0] + rw * 0.15, f1 - rh * 0.06, r1[0] + rw * 0.15, f1 - rh * 0.34); t.closePath(); }, '#FFFDF8', 1, R, { j: 0.2, pen: 0.9, penA: 0.38 });
      wash(g, function (t) { circ(t, r1[0] + rw * 0.5, r1[1] + rh * 0.3, rh * 0.14); }, WC.glass, 1, R, { j: 0.1, pen: 0.8, penA: 0.35 });
      // kitchen: a table with two chairs and a stove
      var r2 = rooms[2], f2 = fl(r2);
      wash(g, function (t) { t.rect(r2[0] + rw * 0.25, f2 - rh * 0.3, rw * 0.4, rh * 0.06); t.rect(r2[0] + rw * 0.28, f2 - rh * 0.26, rw * 0.04, rh * 0.26); t.rect(r2[0] + rw * 0.58, f2 - rh * 0.26, rw * 0.04, rh * 0.26); }, WC.woodD, 1, R, { j: 0.1, pen: 0.7, penA: 0.35 });
      wash(g, function (t) { rrect(t, r2[0] + rw * 0.74, f2 - rh * 0.42, rw * 0.2, rh * 0.42, 2); }, WC.cream, 1, R, { j: 0.1, pen: 0.8, penA: 0.35 });
      dot(g, r2[0] + rw * 0.84, f2 - rh * 0.34, rh * 0.03, rgba(PEN, 0.5));
      // living room: a sofa, a floor lamp and a little rug
      var r3 = rooms[3], f3 = fl(r3);
      wash(g, function (t) { rrect(t, r3[0] + rw * 0.1, f3 - rh * 0.34, rw * 0.5, rh * 0.22, 4); rrect(t, r3[0] + rw * 0.06, f3 - rh * 0.22, rw * 0.58, rh * 0.2, 4); }, WC.powderD, 1, R, { j: 0.2, pen: 0.8, penA: 0.38 });
      pen(g, 1, 0.45); g.beginPath(); g.moveTo(r3[0] + rw * 0.84, f3); g.lineTo(r3[0] + rw * 0.84, f3 - rh * 0.55); g.stroke();
      wash(g, function (t) { rpoly(t, [[r3[0] + rw * 0.74, f3 - rh * 0.52], [r3[0] + rw * 0.94, f3 - rh * 0.52], [r3[0] + rw * 0.9, f3 - rh * 0.68], [r3[0] + rw * 0.78, f3 - rh * 0.68]], 1); }, WC.butter, 1, R, { j: 0.1, pen: 0.7, penA: 0.3 });
      wash(g, function (t) { ell(t, r3[0] + rw * 0.38, f3 + rh * 0.02, rw * 0.3, rh * 0.03, 0); }, WC.roseD, 0.9, R, { j: 0.1 });
      // the wooden base plinth
      wash(g, function (t) { rrect(t, x0 - hw * 0.03, b - ins * 1.6, hw * 1.06, ins * 1.9, 3); }, WC.woodD, 1, R, { j: 0.3, pen: 1, penA: 0.4 });
      // a pot plant beside the house
      plant(g, R, x0 - hw * 0.14, b, m * 0.1);
    },
    live: function (g, w, h, t, al) {   // tiny bubbles rise from the bath
      var H = houseGeo(w, h), wt = H.hw * 0.035, rw = (H.hw - 3 * wt) / 2, rh = (H.base - H.bt - 3 * wt) / 2, x0 = H.cx + wt / 2, my = H.bt + (H.base - H.bt) * 0.5 - wt / 2;
      for (var i = 0; i < 4; i++) {
        var ph = (t * (0.3 + 0.6 * al) + i / 4) % 1, x = x0 + rw * (0.3 + i * 0.13) + Math.sin(ph * 6 + i) * rw * 0.02, y = my - rh * 0.12 - rh * 0.3 - ph * rh * 0.3;
        g.strokeStyle = 'rgba(160,190,220,' + (0.9 * Math.sin(ph * Math.PI)).toFixed(3) + ')'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, Math.max(1.5, rh * 0.03), 0, TAU); g.stroke();
      }
    },
    busy: function (w, h) { var H = houseGeo(w, h); return [{ x: H.cx - H.hw * 0.3, y: H.apex, w: H.hw * 0.6, h: (H.bt - H.apex) * 0.75 }]; }
  };
  // --- abcwall (letters, numbers, sums): alphabet blocks on a wall shelf under paper bunting — symbols only, no letters
  SCENE.abcwall = {
    beam: true,
    win: function (w, h) { return { x: w * 0.06, y: h * 0.16, w: w * 0.18, h: h * 0.22 }; },
    lamp: function (w, h) { return [w * 0.82, h * 0.62, Math.min(w, h) * 0.3]; },
    front: function (g, w, h, M, R) {
      var fy = h * 0.76, m = Math.min(w, h);
      wallpaper(g, R, w, fy, WC.wall, false); stripes(g, w, fy, WC.powder, 0.22, Math.max(10, w * 0.04));
      var W0 = this.win(w, h); windowPic(g, R, W0.x, W0.y, W0.w, W0.h, M, { curtains: false });
      frameArt(g, R, w * 0.7, h * 0.14, m * 0.24, m * 0.17, function (c, x, y, fw, fh) {   // a crayon rainbow
        ['#E6A9A9', '#EBC58F', '#E9DE95', '#AFCF9F', '#A9C3E0'].forEach(function (col, k) { crayon(c, col, Math.max(2, fh * 0.07)); c.beginPath(); c.arc(x + fw / 2, y + fh * 0.95, fh * (0.7 - k * 0.1), Math.PI, TAU); c.stroke(); });
      });
      floorboards(g, R, w, h, fy);
      // the wall shelf with its brackets and a row of symbol blocks + books
      var sy = h * 0.5, sx0 = w * 0.3, sx1 = w * 0.94, th = Math.max(5, h * 0.025);
      [sx0 + (sx1 - sx0) * 0.1, sx1 - (sx1 - sx0) * 0.1].forEach(function (x) { wash(g, function (t) { rpoly(t, [[x - th * 0.4, sy], [x + th * 0.4, sy], [x + th * 0.4, sy + th * 3], [x - th * 0.4, sy + th * 1.4]], 1); }, WC.woodD, 1, R, { j: 0.2, pen: 0.8, penA: 0.38 }); });
      var bs = Math.min((sx1 - sx0) / 8.2, h * 0.11), syms = ['star', 'heart', 'moon', 'flower', 'dots', 'wave'];
      for (var k = 0; k < 6; k++) toyBlock(g, R, sx0 + bs * 0.3 + k * bs * 1.06, sy - bs, bs, BLOCKS[k], syms[k], { depth: bs * 0.12 });
      var bx = sx0 + bs * 0.3 + 6 * bs * 1.06 + bs * 0.15;
      [[WC.rose, 0.92], [WC.sage, 0.8], [WC.butter, 0.86]].forEach(function (q, i) { wash(g, function (t) { rpoly(t, [[bx, sy], [bx + bs * 0.28, sy], [bx + bs * 0.28 + (i === 2 ? bs * 0.25 : 0), sy - bs * q[1]], [bx + (i === 2 ? bs * 0.25 : 0), sy - bs * q[1]]], 1); }, q[0], 1, R, { j: 0.2, pen: 0.8, penA: 0.35 }); bx += bs * 0.31; });
      wash(g, function (t) { rrect(t, sx0, sy, sx1 - sx0, th, 2); }, WC.wood, 1, R, { j: 0.3, pen: 1, penA: 0.42 });
      // a block pyramid on the floor (3 · 2 · 1) and a crayon cup
      var ps = Math.min(w * 0.065, h * 0.1), px = w * 0.06, pb = h * 0.92;
      for (var row = 0; row < 3; row++) for (var c = 0; c < 3 - row; c++) toyBlock(g, R, px + c * ps * 1.02 + row * ps * 0.51, pb - (row + 1) * ps * 1.0, ps, BLOCKS[(row * 3 + c + 2) % 6], syms[(row * 2 + c) % 6], { depth: ps * 0.12 });
      var cxp = w * 0.82, cyb = h * 0.9, cw2 = m * 0.07;
      [[-0.25, WC.roseD, -0.15], [0, WC.powderD, 0], [0.25, WC.sageD, 0.15], [0.1, WC.butterD, 0.06]].forEach(function (q) { pen(g, Math.max(2.5, cw2 * 0.16), 0); g.strokeStyle = q[1]; g.beginPath(); g.moveTo(cxp + q[0] * cw2, cyb - cw2 * 0.8); g.lineTo(cxp + q[0] * cw2 + q[2] * cw2 * 2, cyb - cw2 * 1.9); g.stroke(); });
      wash(g, function (t) { rpoly(t, [[cxp - cw2 * 0.5, cyb - cw2 * 1.05], [cxp + cw2 * 0.5, cyb - cw2 * 1.05], [cxp + cw2 * 0.42, cyb], [cxp - cw2 * 0.42, cyb]], 2); }, WC.lilac, 1, R, { j: 0.3, pen: 0.9, penA: 0.38 });
    },
    live: function (g, w, h, t, al) { bunting(g, -w * 0.02, h * 0.035, w * 1.04, h * 0.06, h, t, al); },
    busy: function (w, h) { return [{ x: 0, y: 0, w: w, h: h * 0.1 }, { x: w * 0.3, y: h * 0.36, w: w * 0.62, h: h * 0.16 }]; }
  };
  function bunting(g, x0, y0, bw, sag, h, t, al) {
    var x1 = x0 + bw, n = Math.max(6, Math.round(bw / (h * 0.085))), cols = [WC.rose, WC.sage, WC.butter, WC.lilac, WC.powder];
    pen(g, 1.3, 0.6); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 + sag * 2, x1, y0); g.stroke();
    for (var i = 0; i < n; i++) {
      var s = (i + 0.5) / n, x = x0 + (x1 - x0) * s, y = y0 + 2 * s * (1 - s) * sag * 2, sw = Math.sin(t * 1.8 + i * 0.9) * 0.1 * (1 + 2 * al), fs = h * 0.03;
      g.save(); g.translate(x, y); g.rotate(sw);
      g.fillStyle = cols[i % 5]; g.beginPath(); g.moveTo(-fs, 0); g.lineTo(fs, 0); g.lineTo(0, fs * 1.7); g.closePath(); g.fill();
      pen(g, 1, 0.4); g.stroke();
      g.restore();
    }
  }

  function moodOver(g, w, h, sd, M, R) {
    var m = Math.min(w, h);
    if (M.beam && sd.beam && sd.win) {   // morning: a soft diagonal light beam from the window
      var W0 = sd.win(w, h), bx = W0.x + W0.w * 0.5, by = W0.y + W0.h * 0.5;
      g.save(); var gr = g.createLinearGradient(bx, by, bx + w * 0.5, by + h * 0.7); gr.addColorStop(0, 'rgba(255,240,200,0.32)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(W0.x, W0.y + W0.h * 0.2); g.lineTo(W0.x + W0.w, W0.y); g.lineTo(W0.x + W0.w + w * 0.5, h); g.lineTo(W0.x + w * 0.12, h); g.closePath(); g.fill(); g.restore();
    }
    g.fillStyle = M.over; g.fillRect(0, 0, w, h);
    if (M.lamp && sd.lamp) { var L = sd.lamp(w, h); softDot(g, L[0], L[1], L[2], '#FFE2A8', 0.4 * M.lamp); }
    if (M.night) { var gv = g.createRadialGradient(w / 2, h / 2, m * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); gv.addColorStop(0, 'rgba(60,66,130,0)'); gv.addColorStop(1, 'rgba(60,66,130,0.08)'); g.fillStyle = gv; g.fillRect(0, 0, w, h); }
  }
  function sceneFront(g, scene, mi, w, h) {
    var sd = SCENE[scene], M = MOOD[mi], seed = hashS(scene);
    paper(g, w, h, seed);
    g.save(); sd.front(g, w, h, M, rnd(seed + 3)); g.restore();
    moodOver(g, w, h, sd, M, rnd(seed + 29 + mi));
    grain(g, w, h, seed);
  }
  function sceneLive(g, scene, mi, w, h, t, al) {
    var sd = SCENE[scene], M = MOOD[mi], i, m = Math.min(w, h);
    if (sd.live) { g.save(); sd.live(g, w, h, t, al, M); g.restore(); }
    if (M.night && sd.win) {   // window stars twinkle at night
      var W0 = sd.win(w, h);
      for (i = 0; i < 4; i++) {
        var k = Math.sin(t * 1.7 + i * 2.1); if (k < 0.3) continue;
        var sx = W0.x + W0.w * ((0.18 + i * 0.27) % 1), sy = W0.y + W0.h * (0.15 + ((i * 0.37) % 0.5)), sz = Math.max(1.5, Math.min(W0.w, W0.h) * 0.05) * (k - 0.2);
        twinkle(g, sx, sy, sz, (k - 0.3) * 1.4);
      }
    }
    if (al > 0.05) for (i = 0; i < 5; i++) {   // the picture comes alive: a few twinkles
      var k2 = Math.sin(t * 2.4 + i * 1.9); if (k2 < 0.5) continue;
      twinkle(g, w * ((0.12 + i * 0.21) % 1), h * (0.12 + ((i * 0.31) % 0.6)), m * 0.016 * (k2 - 0.35) * 2 * al, Math.min(0.95, (k2 - 0.5) * 2.4) * al);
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
  // --- the chunky maple puzzle tray frame (crisp wood, not gouache)
  var MAPLE = { b: '#E2C08F', d: '#A9804F', l: '#F3DDB5', grain: '#C99E68' };
  var frameCvs = {}, frameCvOrder = [];
  function drawFrame(ctx, w, h, r, F) {   // cached as a bitmap per size + pixel scale
    if (canvasOK()) {
      var sc = pxScale(ctx, 2), P0 = Math.ceil(F * 1.3 + 16), key = Math.round(w) + 'x' + Math.round(h) + '|' + Math.round(F) + '|' + r + '|' + sc, cv = frameCvs[key];
      if (!cv) {
        cv = newCanvas((w + 2 * P0) * sc, (h + 2 * P0) * sc); var x = cv.getContext('2d');
        if (x) { x.setTransform(sc, 0, 0, sc, P0 * sc, P0 * sc); drawFrameVec(x, w, h, r, F); frameCvs[key] = cv; frameCvOrder.push(key); }
        while (frameCvOrder.length > 6) { var k0 = frameCvOrder.shift(); if (frameCvs[k0]) { frameCvs[k0].width = 0; delete frameCvs[k0]; } }
      }
      if (frameCvs[key]) { ctx.drawImage(cv, -P0, -P0, w + 2 * P0, h + 2 * P0); return; }
    }
    drawFrameVec(ctx, w, h, r, F);
  }
  function woodPeg(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(90,60,30,0.28)'; ctx.beginPath(); circ(ctx, x + r * 0.25, y + r * 0.4, r * 1.05); ctx.fill();
    ctx.fillStyle = MAPLE.d; ctx.beginPath(); circ(ctx, x + r * 0.08, y + r * 0.16, r); ctx.fill();
    var gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, '#FBEBCB'); gr.addColorStop(0.6, '#E8C793'); gr.addColorStop(1, '#CFA46C');
    ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, x, y, r * 0.9); ctx.fill();
    ctx.strokeStyle = rgba(MAPLE.d, 0.9); ctx.lineWidth = Math.max(1, r * 0.12); ctx.beginPath(); circ(ctx, x + r * 0.04, y + r * 0.08, r * 0.95); ctx.stroke();
    ctx.strokeStyle = rgba(MAPLE.grain, 0.45); ctx.lineWidth = Math.max(0.8, r * 0.08); ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0.4, 2.6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, x - r * 0.35, y - r * 0.38, r * 0.28, r * 0.15, -0.6); ctx.fill();
  }
  function drawFrameVec(ctx, w, h, r, F) {
    var R0 = r + F * 0.75, ox = -F, oy = -F, ow = w + 2 * F, oh = h + 2 * F;
    ctx.save();
    // a soft drop shadow under the tray
    ctx.fillStyle = 'rgba(90,60,30,0.14)'; ctx.beginPath(); rrect(ctx, ox + 3, oy + 12, ow + 4, oh + 4, R0 + 2); ctx.fill();
    ctx.fillStyle = 'rgba(90,60,30,0.16)'; ctx.beginPath(); rrect(ctx, ox + 2, oy + 6, ow, oh, R0); ctx.fill();
    // the frame body: warm maple with a vertical light gradient
    var gr = ctx.createLinearGradient(0, oy, 0, oy + oh); gr.addColorStop(0, '#EDD1A2'); gr.addColorStop(0.5, MAPLE.b); gr.addColorStop(1, '#D7B27E');
    ctx.fillStyle = gr; ctx.beginPath(); rrect(ctx, ox, oy, ow, oh, R0); ctx.fill();
    // wood grain (soft wavy lines, only on the frame ring)
    ctx.save(); ctx.beginPath(); rrect(ctx, ox, oy, ow, oh, R0); rrect(ctx, -F * 0.25, -F * 0.25, w + F * 0.5, h + F * 0.5, r + F * 0.15); ctx.clip('evenodd');
    var RG = rnd(31 + Math.round(w)); ctx.strokeStyle = rgba(MAPLE.grain, 0.32); ctx.lineWidth = Math.max(1, F * 0.05);
    for (var yy = oy + F * 0.18; yy < oy + oh; yy += F * (0.22 + RG() * 0.18)) {
      var a = (RG() - 0.5) * F * 0.25; ctx.beginPath(); ctx.moveTo(ox, yy); ctx.bezierCurveTo(ox + ow * 0.3, yy + a, ox + ow * 0.6, yy - a, ox + ow, yy + a * 0.5); ctx.stroke();
    }
    for (var kk = 0; kk < 4; kk++) { var kx = ox + ow * (0.15 + RG() * 0.7), ky = RG() > 0.5 ? oy + F * 0.5 : oy + oh - F * 0.5; ctx.beginPath(); ell(ctx, kx, ky, F * 0.18, F * 0.07, 0); ctx.stroke(); }
    ctx.restore();
    // the bevel: a light rim top-left, a darker rim bottom-right, a crisp outline
    var bg = ctx.createLinearGradient(ox, oy, ox + ow, oy + oh); bg.addColorStop(0, rgba(MAPLE.l, 0.95)); bg.addColorStop(0.5, rgba(MAPLE.l, 0.1)); bg.addColorStop(0.5, rgba(MAPLE.d, 0.05)); bg.addColorStop(1, rgba(MAPLE.d, 0.55));
    ctx.strokeStyle = bg; ctx.lineWidth = Math.max(2, F * 0.16); ctx.beginPath(); rrect(ctx, ox + F * 0.1, oy + F * 0.1, ow - F * 0.2, oh - F * 0.2, R0 - F * 0.1); ctx.stroke();
    ctx.strokeStyle = MAPLE.d; ctx.lineWidth = 2.2; ctx.beginPath(); rrect(ctx, ox, oy, ow, oh, R0); ctx.stroke();
    // the inner sloped lip down to the picture (darker on the top / left: it is in shade)
    var lip = F * 0.26, ig = ctx.createLinearGradient(-lip, -lip, w + lip, h + lip); ig.addColorStop(0, '#B88D58'); ig.addColorStop(1, '#E9CDA0');
    ctx.fillStyle = ig; ctx.beginPath(); rrect(ctx, -lip, -lip, w + 2 * lip, h + 2 * lip, r + lip * 0.6); ctx.fill();
    ctx.strokeStyle = rgba(MAPLE.d, 0.8); ctx.lineWidth = 1.4; ctx.beginPath(); rrect(ctx, -lip, -lip, w + 2 * lip, h + 2 * lip, r + lip * 0.6); ctx.stroke();
    // 4 round wooden corner pegs
    var pr = Math.max(4, F * 0.3), po = F * 0.5;
    [[-po, -po], [w + po, -po], [-po, h + po], [w + po, h + po]].forEach(function (q) { woodPeg(ctx, q[0], q[1], pr); });
    ctx.restore();
  }
  /** a little wooden easel stand behind the tray (origin = board top-left; call BEFORE drawBoard): two splayed front legs, a
   *  back leg, a ledge the tray rests on and a cross bar, down to the floor (board.ground, board-local y, default 1.6 × h). */
  function drawEaselLegs(ctx, board) {
    if (!ctx || !board) return;
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var F = num(board.frame, 22), gy = num(board.ground, h * 1.6), top = h * 0.3; if (!(gy > top + 4)) return;
    var lw = Math.max(8, Math.min(w * 0.03, 26)), WD = { b: '#D9B27C', d: '#9C7446', l: '#EFD3A6' };
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(90,60,30,0.2)'; ctx.beginPath(); ell(ctx, w / 2, gy + 2, w * 0.4, Math.max(4, lw * 0.5), 0); ctx.fill();
    var leg = function (xa, ya, xb, yb, wd, col) {
      var dx = xb - xa, dy = yb - ya, L = Math.hypot(dx, dy) || 1, nx = -dy / L * wd / 2, ny = dx / L * wd / 2;
      ctx.fillStyle = col.b; ctx.strokeStyle = col.d; ctx.lineWidth = Math.max(1.5, wd * 0.12);
      ctx.beginPath(); ctx.moveTo(xa + nx, ya + ny); ctx.lineTo(xb + nx, yb + ny); ctx.lineTo(xb - nx, yb - ny); ctx.lineTo(xa - nx, ya - ny); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(col.l, 0.8); ctx.lineWidth = Math.max(1, wd * 0.18); ctx.beginPath(); ctx.moveTo(xa + nx * 0.4, ya + ny * 0.4); ctx.lineTo(xb + nx * 0.4, yb + ny * 0.4); ctx.stroke();
      ctx.fillStyle = col.d; ctx.beginPath(); rrect(ctx, xb - wd * 0.7, yb - wd * 0.35, wd * 1.4, wd * 0.4, wd * 0.15); ctx.fill();   // a little foot
    };
    var back = { b: '#C49A64', d: '#8A6238', l: '#DDBB88' };
    leg(w / 2, top - F, w / 2, gy - lw * 0.1, lw * 0.85, back);                       // the back leg
    var spread = Math.min(w * 0.2, (gy - top) * 0.35);
    leg(w * 0.3, top, w * 0.3 - spread, gy, lw, WD); leg(w * 0.7, top, w * 0.7 + spread, gy, lw, WD);
    // the cross bar half-way down
    var cy = h + F + (gy - h - F) * 0.5, u = (cy - top) / (gy - top), xl = w * 0.3 - spread * u, xr = w * 0.7 + spread * u;
    if (cy < gy - lw) { ctx.fillStyle = WD.b; ctx.strokeStyle = WD.d; ctx.lineWidth = Math.max(1.5, lw * 0.12); ctx.beginPath(); rrect(ctx, xl - lw * 0.3, cy - lw * 0.3, xr - xl + lw * 0.6, lw * 0.6, lw * 0.2); ctx.fill(); ctx.stroke(); }
    // the ledge the tray rests on (just below the frame)
    var ly = h + F * 0.7, lh = Math.max(8, F * 0.65);
    ctx.fillStyle = WD.b; ctx.strokeStyle = WD.d; ctx.lineWidth = 2; ctx.beginPath(); rrect(ctx, w * 0.16, ly, w * 0.68, lh, lh * 0.3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgba(WD.l, 0.8); ctx.fillRect(w * 0.17, ly + lh * 0.18, w * 0.66, Math.max(1, lh * 0.18));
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
    // the picture lies deeper than the frame: an inner shadow along the top and left edges
    var d = Math.max(6, Math.min(w, h) * 0.03);
    var sg = ctx.createLinearGradient(0, 0, 0, d); sg.addColorStop(0, 'rgba(90,60,30,0.28)'); sg.addColorStop(1, 'rgba(90,60,30,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, w, d);
    sg = ctx.createLinearGradient(0, 0, d, 0); sg.addColorStop(0, 'rgba(90,60,30,0.22)'); sg.addColorStop(1, 'rgba(90,60,30,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, d, h);
    var shine = num(opt.shine, 0);
    if (shine > 0 && shine < 1) {
      var bx = -w * 0.35 + shine * (w * 1.7), bw = Math.max(w, h) * 0.16;
      ctx.save(); ctx.transform(1, 0, -0.45, 1, h * 0.25, 0);
      var shg = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
      shg.addColorStop(0, 'rgba(255,255,255,0)'); shg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); shg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shg; ctx.fillRect(bx - bw, -10, bw * 2, h + 20);
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  }

  // ================================================================= TRAY — a faint warm floor shadow along a tray row (the chest draws its own)
  function drawTray(ctx, tray, season, opt) {
    if (!ctx || !tray) return;
    opt = opt || {};
    var x = num(tray.x, 0), y = num(tray.y, 0), w = num(tray.w, 0), h = num(tray.h, 0); if (!(w > 4 && h > 4)) return;
    var mi = moodIdx(season), item = num(opt.item, 112), gy = num(opt.ground, y + h);
    ctx.save();
    var a = mi === 3 ? 0.14 : 0.11;
    var gr = ctx.createLinearGradient(0, gy - item * 0.16, 0, gy + 6);
    gr.addColorStop(0, 'rgba(110,80,50,0)'); gr.addColorStop(1, 'rgba(110,80,50,' + a.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, x + w / 2, gy, w * 0.52, item * 0.16, 0); ctx.fill();
    (tray.spots || []).forEach(function (s) {
      var sx = num(s.x, 0);
      var rg = ctx.createRadialGradient(sx, gy - 2, 0, sx, gy - 2, item * 0.42);
      rg.addColorStop(0, 'rgba(110,80,50,' + (a * 1.4).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(110,80,50,0)');
      ctx.fillStyle = rg; ctx.save(); ctx.translate(sx, gy - 2); ctx.scale(1, 0.22); ctx.translate(-sx, -(gy - 2));
      ctx.beginPath(); circ(ctx, sx, gy - 2, item * 0.42); ctx.fill(); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================= TOY CHEST + RUG ROW (DESIGN §D.3 / §D.5)
  // drawTrain(ctx, line, season, t) draws one rug row of `w.lines[i]` in WORLD px (no transform needed), BEHIND the pieces:
  //   line = { x0, x1, y, groundY, ox, wagons: [{x0, x1}], tractor: {x, y, w, h, dir}, lid?, jolt?, a, item? }
  //   • wagons[i].x0 / x1 = the CURRENT ends of the rug segments under the pieces (incl. ox; `x0 … x1 + ox` when missing).
  //   • y = the rug surface the pieces stand on; groundY = the floor line. A soft rug-band shadow is drawn under the row at y;
  //     if the rug surface sits clearly above the floor (groundY − y > 0.15·item) a soft quilted play-mat cushion fills y … groundY.
  //   • tractor = { x: LEFT, y: TOP, w, h } = the TOY CHEST box, CURRENT; the chest stands on y + h (missing h → 0.82·w).
  //     Front view: a dusty-blue painted chest with cream trim, a painted star, brass corners and a brass latch; the lid is hinged
  //     at the back and opens by `line.lid` (0 closed … 1 ≈ 110° open, up to 1.25 for a springy overshoot; missing → 0); open, the
  //     lid's cream lining rises behind the dark, softly glowing mouth (≤ ≈ 0.62·item above the box top). The chest mouth (the
  //     launch point) is at (tractor.x + w/2, tractor.y + 0.26·h).
  //   • line.jolt = a springy squash (−1 … 1, clamped; 1 = 14 % squash, < 0 = stretch) about the chest's bottom centre.
  //   • a (0..1) fades the whole row (globalAlpha); item (px) = the piece size, else tractor.w / 0.95, else 112.
  //   • bob / wheelA / vx are accepted and ignored (the chest stands still on the rug).
  // drawHayFront(ctx, x, y, w, hay, season, t, h) — a small wooden STAND FOOT in front of a standing piece's bottom (x = base
  // centre, y = the rug surface, w = piece width): a block ≈ 0.3·w wide (it fits between the lower buttons) from y − 0.07·w down to y + 0.15·w with a slot groove,
  // plus a rug-fuzz puff while `hay` > 0 (soft pastel fuzz bits flying out and settling).
  var CHEST = { b: '#A9BFD6', d: '#7F97B4', l: '#CCDBEA', o: '#5F7593', trim: '#F7EFE0', trimD: '#D9CBB0', brass: '#D8B56A', brassD: '#9C7B38', inside: '#3E3550', lining: '#EADCC4' };
  function brassCorner(ctx, x, y, s, sx, sy) {
    ctx.fillStyle = CHEST.brass; ctx.strokeStyle = CHEST.brassD; ctx.lineWidth = Math.max(1, s * 0.12);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sx * s, y); ctx.lineTo(x + sx * s, y + sy * s * 0.35); ctx.lineTo(x + sx * s * 0.35, y + sy * s * 0.35); ctx.lineTo(x + sx * s * 0.35, y + sy * s); ctx.lineTo(x, y + sy * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    dot(ctx, x + sx * s * 0.2, y + sy * s * 0.2, Math.max(0.8, s * 0.08), CHEST.brassD);
  }
  function drawChest(ctx, tr, lidV, joltV, t, mi) {
    var w = num(tr.w, 0); if (!(w > 4)) return;
    var h = num(tr.h, w * 0.82); if (!(h > 4)) h = w * 0.82;
    var x = num(tr.x, 0), yb = num(tr.y, 0) + h, j = Math.max(-1, Math.min(1, num(joltV, 0))) * 0.14;
    var L = Math.max(0, Math.min(1.25, num(lidV, 0))), A = L * 110 * Math.PI / 180;
    var lw = Math.max(1.5, w * 0.022), tau = 0.22, tD = h * 0.12, lf = h * 0.2, D = tD / tau, Yb = -h * 0.68, Yh = Yb - tD, hw = w / 2, rr = w * 0.06;
    ctx.save();
    ctx.fillStyle = 'rgba(80,55,30,0.24)'; ctx.beginPath(); ell(ctx, x + hw, yb, w * 0.56 * (1 + j * 0.6), Math.max(3, h * 0.07), 0); ctx.fill();
    ctx.translate(x + hw, yb); ctx.scale(1 + j * 0.6, 1 - j);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // little bun feet
    [-1, 1].forEach(function (sg) { ctx.fillStyle = MAPLE.d; ctx.beginPath(); rrect(ctx, sg * hw * 0.78 - w * 0.08, -h * 0.07, w * 0.16, h * 0.07, w * 0.04); ctx.fill(); });
    // the mouth (seen when the lid lifts): a cream rim round a dark inside with a warm glow
    if (A > 0.01) {
      ctx.fillStyle = CHEST.trimD; ctx.beginPath(); ctx.moveTo(-hw, Yb); ctx.lineTo(-hw + w * 0.03, Yh); ctx.lineTo(hw - w * 0.03, Yh); ctx.lineTo(hw, Yb); ctx.closePath(); ctx.fill();
      ctx.fillStyle = CHEST.inside; ctx.beginPath(); ctx.moveTo(-hw + w * 0.07, Yb - tD * 0.12); ctx.lineTo(-hw + w * 0.09, Yh + tD * 0.25); ctx.lineTo(hw - w * 0.09, Yh + tD * 0.25); ctx.lineTo(hw - w * 0.07, Yb - tD * 0.12); ctx.closePath(); ctx.fill();
      softDot(ctx, 0, (Yb + Yh) / 2, w * 0.45, '#FFE2A0', 0.55 * Math.min(1, L * 1.5));
    }
    // the body (front face): dusty blue, cream trim bands, a painted star, brass corners
    var body = function (c) { rrect(c, -hw, Yb, w, -Yb - h * 0.05, rr); };
    ctx.fillStyle = CHEST.b; ctx.beginPath(); body(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
    ctx.fillStyle = CHEST.d; ctx.fillRect(hw * 0.55, Yb, hw, h);
    ctx.fillStyle = CHEST.b; ctx.beginPath(); rrect(ctx, -hw - 4, Yb - 4, w * 0.95, h, rr); ctx.fill();
    ctx.fillStyle = CHEST.trim; ctx.fillRect(-hw, Yb, w, h * 0.07); ctx.fillRect(-hw, -h * 0.13, w, h * 0.06);
    ctx.fillStyle = CHEST.trimD; ctx.fillRect(-hw, Yb + h * 0.07, w, Math.max(1, h * 0.012));
    ctx.strokeStyle = rgba(CHEST.o, 0.3); ctx.lineWidth = Math.max(1, w * 0.01); ctx.beginPath();
    [-0.5, 0, 0.5].forEach(function (k) { ctx.moveTo(k * hw, Yb + h * 0.08); ctx.lineTo(k * hw, -h * 0.13); }); ctx.stroke();   // plank seams
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(-hw + w * 0.05, Yb + h * 0.1, w * 0.06, -Yb - h * 0.26);
    ctx.restore();
    ctx.strokeStyle = CHEST.o; ctx.lineWidth = lw; ctx.beginPath(); body(ctx); ctx.stroke();
    var sr = w * 0.15, scy = (Yb + h * 0.07 - h * 0.13) / 2;
    ctx.fillStyle = '#F6E7B8'; ctx.strokeStyle = '#C9A85E'; ctx.lineWidth = Math.max(1, lw * 0.6); ctx.beginPath(); var sp = starPts(sr, sr * 0.48, 5);
    ctx.moveTo(sp[0][0], scy + sp[0][1] - sr * 0.04); for (var i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], scy + sp[i][1] - sr * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ell(ctx, -sr * 0.2, scy - sr * 0.3, sr * 0.18, sr * 0.09, -0.6); ctx.fill();
    var cs = w * 0.13;
    brassCorner(ctx, -hw, Yb, cs, 1, 1); brassCorner(ctx, hw, Yb, cs, -1, 1); brassCorner(ctx, -hw, -h * 0.05, cs, 1, -1); brassCorner(ctx, hw, -h * 0.05, cs, -1, -1);
    // the lid
    var latch = function (yy) { ctx.fillStyle = CHEST.brass; ctx.strokeStyle = CHEST.brassD; ctx.lineWidth = Math.max(1, lw * 0.6); ctx.beginPath(); rrect(ctx, -w * 0.06, yy, w * 0.12, h * 0.1, w * 0.025); ctx.fill(); ctx.stroke(); dot(ctx, 0, yy + h * 0.06, Math.max(0.8, w * 0.012), CHEST.brassD); };
    if (A < 0.2) {   // closed (or just lifting): the lid block sits on top, lifted by the opening
      var up = A > 0.01 ? D * Math.sin(A) : 0;
      ctx.save(); ctx.translate(0, -up);
      ctx.fillStyle = CHEST.l; ctx.strokeStyle = CHEST.o; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-hw, Yb - lf); ctx.lineTo(-hw + w * 0.03, Yb - lf - tD); ctx.lineTo(hw - w * 0.03, Yb - lf - tD); ctx.lineTo(hw, Yb - lf); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CHEST.b; ctx.beginPath(); rrect(ctx, -hw - w * 0.015, Yb - lf, w * 1.03, lf, rr * 0.6); ctx.fill();
      ctx.fillStyle = CHEST.trim; ctx.fillRect(-hw - w * 0.01, Yb - lf * 0.3, w * 1.02, lf * 0.22);
      ctx.fillStyle = rgba(CHEST.d, 0.6); ctx.fillRect(hw * 0.55, Yb - lf, hw * 0.48, lf);
      ctx.strokeStyle = CHEST.o; ctx.lineWidth = lw; ctx.beginPath(); rrect(ctx, -hw - w * 0.015, Yb - lf, w * 1.03, lf, rr * 0.6); ctx.stroke();
      latch(Yb - lf * 0.55);
      ctx.restore();
    } else {
      var Ye = Yb - D * Math.sin(A) - tau * D * (1 - Math.cos(A)), Yo = Ye - lf * Math.cos(A) - tau * lf * Math.sin(A);
      // the lid's cream lining (inner face), from the back hinge up to its front edge
      // the lid's inside face: darker blue painted wood with a thickness edge along its free (front) edge
      var te = Math.max(2, w / 0.95 * 0.05), dir = Ye < Yh ? -1 : 1;
      ctx.fillStyle = CHEST.d; ctx.strokeStyle = CHEST.o; ctx.lineWidth = lw;
      ctx.beginPath(); rrect(ctx, -hw - w * 0.01, Ye + dir * te - (dir < 0 ? 0 : te), w * 1.02, te, Math.min(te / 2, 3)); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7E95B0';
      ctx.beginPath(); ctx.moveTo(-hw + w * 0.02, Yh); ctx.lineTo(-hw, Ye); ctx.lineTo(hw, Ye); ctx.lineTo(hw - w * 0.02, Yh); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgba('#5F7593', 0.35); ctx.beginPath(); ctx.moveTo(hw * 0.5, Yh); ctx.lineTo(hw * 0.5, Ye); ctx.lineTo(hw, Ye); ctx.lineTo(hw - w * 0.02, Yh); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(CHEST.o, 0.3); ctx.lineWidth = Math.max(1, w * 0.01); ctx.beginPath(); [-0.5, 0, 0.5].forEach(function (k) { ctx.moveTo(k * hw, Yh); ctx.lineTo(k * hw, Ye); }); ctx.stroke();
      var mid = (Yh + Ye) / 2, ls = Math.min(w * 0.11, Math.abs(Yh - Ye) * 0.3);
      if (ls > 1) { ctx.fillStyle = rgba(CHEST.l, 0.55); ctx.beginPath(); var sp2 = starPts(ls, ls * 0.48, 5); ctx.moveTo(sp2[0][0], mid + sp2[0][1]); for (i = 1; i < sp2.length; i++) ctx.lineTo(sp2[i][0], mid + sp2[i][1]); ctx.closePath(); ctx.fill(); }
            // the lid's front (painted) face, foreshortened as it tips back
      if (A < Math.PI / 2 + 0.25 && Math.abs(Ye - Yo) > 0.8) {
        var y0 = Math.min(Ye, Yo), y1 = Math.max(Ye, Yo);
        ctx.fillStyle = CHEST.b; ctx.strokeStyle = CHEST.o; ctx.lineWidth = lw; ctx.beginPath(); rrect(ctx, -hw - w * 0.015, y0, w * 1.03, y1 - y0, Math.min(rr * 0.6, (y1 - y0) / 2)); ctx.fill(); ctx.stroke();
        if (y1 - y0 > h * 0.06) { ctx.fillStyle = CHEST.trim; ctx.fillRect(-hw, y0 + (y1 - y0) * 0.15, w, (y1 - y0) * 0.22); }
      } else { ctx.strokeStyle = CHEST.o; ctx.lineWidth = lw * 1.4; ctx.beginPath(); ctx.moveTo(-hw, Ye); ctx.lineTo(hw, Ye); ctx.stroke(); }
      // brass hinges at the back
      [-0.6, 0.6].forEach(function (k) { ctx.fillStyle = CHEST.brass; ctx.strokeStyle = CHEST.brassD; ctx.lineWidth = Math.max(1, lw * 0.5); ctx.beginPath(); rrect(ctx, k * hw - w * 0.05, Yh - h * 0.025, w * 0.1, h * 0.05, 2); ctx.fill(); ctx.stroke(); });
      // a few sparkles escaping from the glowing mouth
      for (i = 0; i < 3; i++) { var ph = (t * 1.1 + i / 3) % 1, k = Math.sin(ph * Math.PI) * Math.min(1, L); twinkle(ctx, (i - 1) * w * 0.25 + Math.sin(t * 2 + i) * w * 0.04, (Yb + Yh) / 2 - ph * h * 0.5, w * 0.05 * k, 0.9 * k); }
    }
    ctx.restore();
    void mi;
  }
  function drawTrain(ctx, line, season, t) {
    if (!ctx || !line) return;
    var y = num(line.y, NaN); if (!isFinite(y)) return;
    var gy = num(line.groundY, y), ox = num(line.ox, 0), tt = num(t, 0);
    var al = line.a == null ? 1 : clamp01(line.a); if (al <= 0.001) return;
    var tr = line.tractor && num(line.tractor.w, 0) > 4 ? line.tractor : null;
    var S = num(line.item, 0) > 4 ? num(line.item, 112) : tr ? num(tr.w, 106) / 0.95 : 112;
    var mi = moodIdx(season);
    var wg = (line.wagons && line.wagons.length ? line.wagons : [{ x0: num(line.x0, 0) + ox, x1: num(line.x1, 0) + ox }])
      .map(function (q) { return { x0: num(q && q.x0, 0), x1: num(q && q.x1, 0) }; }).filter(function (q) { return q.x1 - q.x0 > 4; })
      .sort(function (a, b) { return a.x0 - b.x0; });
    if (!wg.length && !tr) return;
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (wg.length) {
      var sx0 = wg[0].x0, sx1 = wg[wg.length - 1].x1;
      if (gy - y > S * 0.15) {   // a soft quilted play-mat cushion from the rug surface down to the floor
        var mh = gy - y, mr = Math.min(mh * 0.45, S * 0.12);
        ctx.fillStyle = 'rgba(80,55,30,0.18)'; ctx.beginPath(); ell(ctx, (sx0 + sx1) / 2, gy, (sx1 - sx0) / 2 + 10, Math.max(3, S * 0.05), 0); ctx.fill();
        ctx.fillStyle = '#F4EADB'; ctx.strokeStyle = '#D9C6AA'; ctx.lineWidth = Math.max(1.5, S * 0.015);
        ctx.beginPath(); rrect(ctx, sx0 - 4, y - S * 0.03, sx1 - sx0 + 8, mh + S * 0.03, mr); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#EAD9C0'; ctx.fillRect(sx0 + mr * 0.4, gy - mh * 0.32, sx1 - sx0 - mr * 0.8, mh * 0.2);
        ctx.strokeStyle = rgba('#C9B79C', 0.7); ctx.lineWidth = Math.max(1, S * 0.008); ctx.setLineDash([S * 0.03, S * 0.025]);
        ctx.beginPath(); rrect(ctx, sx0 + 2, y + S * 0.01, sx1 - sx0 - 4, mh - S * 0.03, mr * 0.8); ctx.stroke(); ctx.setLineDash([]);
        var pal5 = ['#E8CBC8', '#CEDDC4', '#F3E6B9', '#CFDDEA', '#DED6EB'];   // a faded scalloped border
        for (var x = sx0 + mr; x < sx1 - mr; x += S * 0.16) { ctx.fillStyle = pal5[Math.round((x - sx0) / (S * 0.16)) % 5]; ctx.beginPath(); ctx.arc(x, gy - mh * 0.12, S * 0.035, 0, TAU); ctx.fill(); }
      }
      // the soft rug-band shadow under the row (where the pieces stand)
      var sa = mi === 3 ? 0.2 : 0.16, sg = ctx.createRadialGradient((sx0 + sx1) / 2, y, 0, (sx0 + sx1) / 2, y, (sx1 - sx0) / 2 + S * 0.2);
      sg.addColorStop(0, 'rgba(90,62,35,' + sa.toFixed(3) + ')'); sg.addColorStop(0.75, 'rgba(90,62,35,' + (sa * 0.6).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(90,62,35,0)');
      ctx.save(); ctx.translate(0, y); ctx.scale(1, Math.max(0.02, S * 0.07 / ((sx1 - sx0) / 2 + S * 0.2))); ctx.translate(0, -y);
      ctx.fillStyle = sg; ctx.beginPath(); circ(ctx, (sx0 + sx1) / 2, y, (sx1 - sx0) / 2 + S * 0.2); ctx.fill(); ctx.restore();
    }
    if (tr) drawChest(ctx, tr, line.lid, line.jolt, tt, mi);
    ctx.restore();
  }
  /** a small wooden stand foot in front of a standing piece's bottom + a rug-fuzz puff (see the block comment above) */
  var FUZZ = ['#F4EADB', '#E8CBC8', '#CEDDC4', '#F3E6B9', '#CFDDEA'];
  function drawHayFront(ctx, x, y, w, hay, season, t, h) {
    if (!ctx) return;
    x = num(x, 0); y = num(y, 0); w = num(w, 112); if (!(w > 2)) return;
    var p = clamp01(hay), tt = num(t, 0), rw = Math.max(w, 70);
    h = num(h, 0); if (h > 2) rw = Math.min(rw, 1.2 * h);
    var fw = Math.min(w * 0.3, rw * 0.36), top = y - rw * 0.07, bot = y + rw * 0.15, fh = bot - top, r = fh * 0.22;
    ctx.save(); ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(80,55,30,0.22)'; ctx.beginPath(); ell(ctx, x + fw * 0.06, bot, fw * 0.66, Math.max(2, fh * 0.16), 0); ctx.fill();
    // the block: a little front face + top, warm maple, a dark slot groove where the piece slots in
    var gr = ctx.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, '#EBCB98'); gr.addColorStop(1, '#D2A86F');
    ctx.fillStyle = gr; ctx.strokeStyle = MAPLE.d; ctx.lineWidth = Math.max(1.2, rw * 0.016);
    ctx.beginPath(); rrect(ctx, x - fw / 2, top, fw, fh, r); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(70,45,22,0.45)'; ctx.beginPath(); rrect(ctx, x - fw * 0.36, top + fh * 0.1, fw * 0.72, Math.max(1.5, fh * 0.12), fh * 0.06); ctx.fill();
    ctx.strokeStyle = rgba(MAPLE.l, 0.85); ctx.lineWidth = Math.max(1, rw * 0.012); ctx.beginPath(); ctx.moveTo(x - fw * 0.4, top + fh * 0.42); ctx.lineTo(x + fw * 0.1, top + fh * 0.42); ctx.stroke();
    ctx.strokeStyle = rgba(MAPLE.grain, 0.55); ctx.lineWidth = Math.max(0.8, rw * 0.008); ctx.beginPath(); ctx.moveTo(x - fw * 0.3, top + fh * 0.66); ctx.quadraticCurveTo(x, top + fh * 0.58, x + fw * 0.35, top + fh * 0.7); ctx.stroke();
    // rug fuzz: a few soft tufts at the foot, puffing out while hay > 0
    for (var i = 0; i < 4; i++) {
      var u = i / 3, fx = x - fw * 0.75 + u * fw * 1.5 + (i % 2 ? fw * 0.12 : 0), fr = rw * (0.03 + 0.008 * (i % 2)) * (1 + 0.15 * Math.sin(tt * 1.7 + i));
      if (Math.abs(fx - x) < fw * 0.48) continue;
      dot(ctx, fx, bot - fr * 0.4, fr, rgba('#E9DCC6', 0.95)); dot(ctx, fx - fr * 0.25, bot - fr * 0.6, fr * 0.6, 'rgba(255,255,255,0.6)');
    }
    if (p > 0.02) {
      for (i = 0; i < 8; i++) {
        var an = -Math.PI * (0.1 + 0.8 * (i / 7)), d = rw * (0.2 + 0.45 * (1 - p)) * (0.7 + 0.3 * ((i * 7) % 3)), bx = x + Math.cos(an) * d, by = y + Math.sin(an) * d * 0.6;
        var rr = rw * (0.02 + 0.01 * (i % 3)) * (0.6 + 0.4 * p);
        dot(ctx, bx, by, rr, rgba(FUZZ[i % 5], 0.95 * p)); dot(ctx, bx - rr * 0.3, by - rr * 0.3, rr * 0.45, rgba('#FFFFFF', 0.6 * p));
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
    var pop = clamp01(opt.pop), t = num(opt.t, 0), mud = !!opt.mud;   // mud: brown-tinted bubbles (kept for old callers; unused in Cloud Land)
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
      var big = t.big === true || t.size === 'big', inner = t.animal ? { kind: 'animal', animal: t.animal } : { kind: 'obj', obj: t.obj || 'car', color: t.color || 'red' };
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
    // cuff: Lulu's soft caramel teddy fur (a little lighter tuft on top)
    ctx.fillStyle = '#D2A577'; ctx.strokeStyle = '#7A5636'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.07); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,220,0.45)'; ctx.beginPath(); ell(ctx, -s * 0.08, s * 0.8, s * 0.12, s * 0.025, 0); ctx.fill();
    ctx.restore();
  }

  // ================================================================= TOY ROOM finale bits: the toy parade, the big music box, the star token, the hippo
  function ease(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function backOut(v) { v = clamp01(v); var s = 1.9; v -= 1; return 1 + v * v * ((s + 1) * v + s); }
  var DUCK = { b: '#F1DFA0', d: '#CDB46A', l: '#FBF1CC', o: '#A88F4A', beak: '#EDB98F', beakD: '#C08A62' };
  function plainBlock(ctx, x, y, s, col, sym, lw) {   // a crisp little wooden block (parade): front + top + side
    var d = s * 0.16, cd = mix(col, '#7A5E44', 0.3);
    ctx.fillStyle = mix(col, '#FFFFFF', 0.35); ctx.strokeStyle = cd; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d, y - d); ctx.lineTo(x + s + d, y - d); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = mix(col, '#7A5E44', 0.18); ctx.beginPath(); ctx.moveTo(x + s, y); ctx.lineTo(x + s + d, y - d); ctx.lineTo(x + s + d, y + s - d); ctx.lineTo(x + s, y + s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); rrect(ctx, x, y, s, s, s * 0.1); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(0.8, s * 0.05); ctx.beginPath(); rrect(ctx, x + s * 0.12, y + s * 0.12, s * 0.76, s * 0.76, s * 0.06); ctx.stroke();
    if (sym) symbol(ctx, sym, x + s / 2, y + s / 2, s * 0.24, 'rgba(255,255,255,0.9)');
  }
  /** a toy of the parade; origin = BOTTOM CENTRE (on the floor), size = full height (px); kind 0 a little stacked block tower |
   *  1 a wooden pull-along duck on wheels (soft butter) | 2 a stacking-rings toy (pastel rings on a wooden peg);
   *  color is ignored; grow 0..1: the toy pops up out of a sparkle with a springy overshoot (the blocks drop on one by one);
   *  > 1 (spring overshoot, ≤ 1.35) squash-and-stretch; t (s) a gentle wiggle */
  function drawFlower(ctx, size, kind, color, grow, t) {
    if (!ctx) return;
    var S = num(size, 60); if (!(S > 2)) return;
    var g = Math.max(0, Math.min(1.35, num(grow, 1))), tt = num(t, 0), k = Math.round(num(kind, 0));
    k = ((k % 3) + 3) % 3;
    if (g <= 0.001) return;
    var lw = Math.max(1, S * 0.022), pop = g > 1 ? 1 : backOut(g / 0.75), over = g > 1 ? g - 1 : 0, sx = 1 + over * 0.7, sy = 1 - over * 0.5;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, S * 0.3 * Math.min(1, pop), S * 0.04, 0, 'rgba(90,62,35,0.2)');
    if (g < 0.5) for (var i = 0; i < 6; i++) {   // the sparkle it pops out of
      var a = i * TAU / 6 + 0.3, d = S * (0.15 + g * 0.6), q = Math.sin(Math.min(1, g / 0.5) * Math.PI);
      twinkle(ctx, Math.cos(a) * d, -S * 0.3 + Math.sin(a) * d * 0.7, S * 0.07 * q, q);
    }
    ctx.rotate(Math.sin(tt * 1.6 + S) * 0.035 * Math.min(1, g));
    ctx.scale(sx * Math.max(0.01, pop), sy * Math.max(0.01, pop));
    if (k === 0) {   // a stacked block tower: three wooden blocks in muted pastels, landing one by one
      var B = [[S * 0.36, WC.rose, 'star', 0], [S * 0.3, WC.sage, 'heart', 0.06], [S * 0.25, WC.butter, 'dot', -0.05]], y = 0;
      B.forEach(function (b, j) {
        var e = clamp01((g - j * 0.18) / 0.35); if (e <= 0) { y -= b[0]; return; }
        var drop = (1 - backOut(e)) * S * 0.4;
        ctx.save(); ctx.translate(0, -drop); ctx.rotate(b[3]); plainBlock(ctx, -b[0] / 2 - b[0] * 0.08, y - b[0], b[0], b[1], b[2], lw); ctx.restore();
        y -= b[0];
      });
    } else if (k === 1) {   // a wooden pull-along duck on wheels (soft butter, not answer yellow)
      var bob = Math.sin(tt * 3) * S * 0.012, bw = S * 0.78, by = -S * 0.16;
      ctx.strokeStyle = MAPLE.d; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-bw * 0.48, by + S * 0.04); ctx.bezierCurveTo(-bw * 0.7, by + S * 0.08, -bw * 0.62, -S * 0.02, -bw * 0.8, -S * 0.02); ctx.stroke();   // the pull string
      dot(ctx, -bw * 0.8, -S * 0.02, S * 0.035, WC.roseD);
      ctx.fillStyle = MAPLE.b; ctx.strokeStyle = MAPLE.d; ctx.beginPath(); rrect(ctx, -bw * 0.45, by - S * 0.02, bw * 0.9, S * 0.07, S * 0.03); ctx.fill(); ctx.stroke();
      [-0.28, 0.28].forEach(function (f) {
        var wx = f * bw, wy = -S * 0.08, wr = S * 0.08, sp = tt * 1.5;
        ctx.fillStyle = MAPLE.l; ctx.strokeStyle = MAPLE.d; ctx.beginPath(); circ(ctx, wx, wy, wr); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(wx + Math.cos(sp) * wr * 0.7, wy + Math.sin(sp) * wr * 0.7); ctx.lineTo(wx - Math.cos(sp) * wr * 0.7, wy - Math.sin(sp) * wr * 0.7); ctx.stroke();
        dot(ctx, wx, wy, wr * 0.22, MAPLE.d);
      });
      ctx.save(); ctx.translate(0, by - S * 0.02 + bob);
      var body = function (c) { c.moveTo(-bw * 0.44, -S * 0.22); c.quadraticCurveTo(-bw * 0.5, 0, -bw * 0.2, 0); c.lineTo(bw * 0.28, 0); c.quadraticCurveTo(bw * 0.46, -S * 0.02, bw * 0.4, -S * 0.2); c.quadraticCurveTo(bw * 0.1, -S * 0.26, -bw * 0.2, -S * 0.2); c.quadraticCurveTo(-bw * 0.36, -S * 0.32, -bw * 0.44, -S * 0.22); c.closePath(); };
      ctx.fillStyle = DUCK.b; ctx.strokeStyle = DUCK.o; ctx.lineWidth = lw; ctx.beginPath(); body(ctx); ctx.fill(); ctx.stroke();
      ctx.fillStyle = DUCK.l; ctx.beginPath(); ell(ctx, -bw * 0.02, -S * 0.12, bw * 0.18, S * 0.06, -0.15); ctx.fill(); ctx.strokeStyle = DUCK.d; ctx.stroke();
      var hx = bw * 0.26, hy = -S * 0.38 + Math.sin(tt * 3 + 1) * S * 0.01;
      ctx.fillStyle = DUCK.b; ctx.strokeStyle = DUCK.o; ctx.beginPath(); circ(ctx, hx, hy, S * 0.15); ctx.fill(); ctx.stroke();
      ctx.fillStyle = DUCK.beak; ctx.strokeStyle = DUCK.beakD; ctx.beginPath(); ctx.moveTo(hx + S * 0.12, hy - S * 0.02); ctx.quadraticCurveTo(hx + S * 0.28, hy, hx + S * 0.13, hy + S * 0.07); ctx.closePath(); ctx.fill(); ctx.stroke();
      eye(ctx, hx + S * 0.04, hy - S * 0.03, S * 0.03, 0); dot(ctx, hx - S * 0.03, hy + S * 0.05, S * 0.03, rgba(CHEEK, 0.7));
      ctx.restore();
    } else {   // a stacking-rings toy: pastel rings on a wooden peg, landing one by one, a wooden ball on top
      var base = S * 0.07, pw = S * 0.08, ringH = S * 0.15, RC = [WC.roseD, WC.butterD, WC.sageD, WC.powderD], wob2 = Math.sin(tt * 2.2) * 0.02;
      ctx.rotate(wob2);
      ctx.fillStyle = MAPLE.b; ctx.strokeStyle = MAPLE.d; ctx.lineWidth = lw;
      ctx.beginPath(); rrect(ctx, -S * 0.3, -base, S * 0.6, base, base * 0.45); ctx.fill(); ctx.stroke();
      ctx.beginPath(); rrect(ctx, -pw / 2, -base - ringH * 4.3, pw, ringH * 4.3, pw / 2); ctx.fill(); ctx.stroke();
      var yb = -base;
      for (var r2 = 0; r2 < 4; r2++) {
        var e2 = clamp01((g - 0.1 - r2 * 0.15) / 0.3), rw2 = S * (0.27 - r2 * 0.045), cy2 = yb - ringH / 2;
        if (e2 > 0) {
          var drop2 = (1 - backOut(e2)) * S * 0.45;
          ctx.save(); ctx.translate(0, -drop2);
          ctx.fillStyle = RC[r2]; ctx.strokeStyle = mix(RC[r2], '#6A5240', 0.4); ctx.lineWidth = lw;
          ctx.beginPath(); ell(ctx, 0, cy2, rw2, ringH * 0.52, 0); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ell(ctx, -rw2 * 0.45, cy2 - ringH * 0.18, rw2 * 0.25, ringH * 0.12, -0.2); ctx.fill();
          ctx.fillStyle = rgba(mix(RC[r2], '#6A5240', 0.25), 0.5); ctx.beginPath(); ell(ctx, rw2 * 0.4, cy2 + ringH * 0.16, rw2 * 0.35, ringH * 0.14, 0.15); ctx.fill();
          ctx.restore();
        }
        yb -= ringH * 0.95;
      }
      var eb = clamp01((g - 0.7) / 0.3);
      if (eb > 0) { var bR = S * 0.09 * backOut(eb); ctx.fillStyle = MAPLE.l; ctx.strokeStyle = MAPLE.d; ctx.beginPath(); circ(ctx, 0, yb - bR * 0.8, bR); ctx.fill(); ctx.stroke(); dot(ctx, -bR * 0.3, yb - bR * 1.15, bR * 0.25, 'rgba(255,255,255,0.8)'); }
    }
    ctx.restore();
  }
  function petal(ctx, L, wd) { ctx.moveTo(0, 0); ctx.quadraticCurveTo(wd, L * 0.45, 0, L); ctx.quadraticCurveTo(-wd, L * 0.45, 0, 0); ctx.closePath(); }

  /** the gold star rosette: a pleated gold ring, a cream centre with a gold star, two ribbon tails; origin = centre, r = radius */
  function rosette(ctx, r, t) {
    ctx.save(); ctx.lineJoin = 'round';
    var B = '#F2C552', BD = '#B98A1E', BL = '#FBE6A2', TL = '#F4B9C4', TLD = '#C9808F';
    [-1, 1].forEach(function (sg) {   // soft pink ribbon tails
      ctx.save(); ctx.rotate(sg * 0.32 + Math.sin(t * 3 + sg) * 0.05);
      ctx.fillStyle = sg < 0 ? TL : mix(TL, TLD, 0.25); ctx.strokeStyle = TLD; ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath(); ctx.moveTo(-r * 0.32, r * 0.3); ctx.lineTo(r * 0.32, r * 0.3); ctx.lineTo(r * 0.34, r * 1.85); ctx.lineTo(0, r * 1.6); ctx.lineTo(-r * 0.34, r * 1.85); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = B; ctx.strokeStyle = BD; ctx.lineWidth = Math.max(1, r * 0.07); ctx.beginPath();
    for (var i = 0; i <= 24; i++) { var a = i * TAU / 24, rr = i % 2 ? r : r * 0.86; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(rr, 0); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(BL, 0.9); ctx.lineWidth = Math.max(1, r * 0.05); ctx.beginPath();
    for (i = 0; i < 12; i++) { a = i * TAU / 12; ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84); }
    ctx.stroke();
    dot(ctx, 0, 0, r * 0.58, '#FFF6DA'); ctx.strokeStyle = BD; ctx.lineWidth = Math.max(1, r * 0.06); ctx.beginPath(); circ(ctx, 0, 0, r * 0.58); ctx.stroke();
    ctx.fillStyle = '#EDB524'; ctx.strokeStyle = BD; ctx.lineWidth = Math.max(0.8, r * 0.04); ctx.beginPath(); var sp = starPts(r * 0.44, r * 0.19, 5); ctx.moveTo(sp[0][0], sp[0][1] - 2 * r / 51); for (i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1] - 2 * r / 51); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -r * 0.2, -r * 0.25, r * 0.14, r * 0.08, -0.6); ctx.fill();
    ctx.restore();
  }
  function note(ctx, x, y, s, col) {   // a little music note (head + stem + flag)
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, s * 0.16); ctx.lineCap = 'round';
    ctx.beginPath(); ell(ctx, x, y, s * 0.42, s * 0.3, -0.4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + s * 0.36, y - s * 0.1); ctx.lineTo(x + s * 0.36, y - s * 1.2); ctx.quadraticCurveTo(x + s * 0.8, y - s * 0.95, x + s * 0.7, y - s * 0.55); ctx.stroke();
  }
  var MBOX = { b: '#C99A68', d: '#9C7146', l: '#E2BC8C', o: '#7E5634', panel: '#F7EEDC', panelD: '#E2D2B4' };
  /** the giant wooden music box (finale); origin = BOTTOM CENTRE (on the floor), size = width (px); open 0..1: it swells in three
   *  wobbly pulses (0 → 0.6), at open ≥ 0.6 its lid opens and a gold star rosette pops up on a spring (back-out), music notes
   *  float up; t (s) the crank turns + sparkles. Box ≈ 0.9·size wide × 0.55·size tall; the rosette tops out at ≈ 1.45·size. */
  function drawBloom(ctx, size, open, t) {
    if (!ctx) return;
    var W = num(size, 160); if (!(W > 2)) return;
    var a = clamp01(open), tt = num(t, 0), lw = Math.max(1.5, W * 0.014);
    var gp = clamp01(a / 0.6), base = 0.62 + 0.38 * ease(gp), pulse = Math.sin(gp * Math.PI * 3) * (1 - gp * 0.6) * 0.07;
    var sx = base * (1 + pulse), sy = base * (1 - pulse * 0.8);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, W * 0.5 * sx, W * 0.05, 0, 'rgba(90,62,35,0.22)');
    ctx.rotate(Math.sin(tt * 1.4) * 0.015);
    ctx.save(); ctx.scale(sx, sy);
    var bw = W * 0.9, bh = W * 0.5, hw = bw / 2, top = -bh, tD = W * 0.07, lf = W * 0.11, L = ease((a - 0.6) / 0.22), A = L * 100 * Math.PI / 180, D = tD / 0.22;
    var Yh = top - tD;
    // the spring + rosette rise from the open box (drawn behind the box front)
    if (a >= 0.6) {
      var k = backOut((a - 0.6) / 0.3), sh = W * 0.78 * k + Math.sin(tt * 4.5) * W * 0.02 * k, y0 = top - tD * 0.5, y1 = y0 - sh;
      ctx.strokeStyle = '#B8A27E'; ctx.lineWidth = Math.max(1.5, W * 0.02); ctx.beginPath(); ctx.moveTo(0, y0);
      for (var i = 1; i <= 12; i++) ctx.lineTo((i % 2 ? 1 : -1) * W * 0.06 * (i === 12 ? 0 : 1), y0 + (y1 - y0) * i / 12);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(0.8, W * 0.006); ctx.stroke();
      if (k > 0.02) { ctx.save(); ctx.translate(0, y1); ctx.rotate(Math.sin(tt * 2.2) * 0.12); rosette(ctx, W * 0.17 * Math.min(1.15, k), tt); ctx.restore(); }
    }
    // the mouth / open lid lining
    if (A > 0.02) {
      ctx.fillStyle = '#4A3A30'; ctx.beginPath(); ctx.moveTo(-hw, top); ctx.lineTo(-hw + bw * 0.03, Yh); ctx.lineTo(hw - bw * 0.03, Yh); ctx.lineTo(hw, top); ctx.closePath(); ctx.fill();
      softDot(ctx, 0, (top + Yh) / 2, bw * 0.4, '#FFE2A0', 0.6 * L);
      var Ye = top - D * Math.sin(A) - 0.22 * D * (1 - Math.cos(A));
      ctx.fillStyle = MBOX.panel; ctx.strokeStyle = MBOX.o; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-hw + bw * 0.03, Yh); ctx.lineTo(-hw, Ye); ctx.lineTo(hw, Ye); ctx.lineTo(hw - bw * 0.03, Yh); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgba('#D9E6EF', 0.9); ctx.beginPath(); rrect(ctx, -hw * 0.6, Math.min(Ye, Yh) + Math.abs(Yh - Ye) * 0.2, hw * 1.2, Math.abs(Yh - Ye) * 0.6, 4); ctx.fill();   // a little mirror
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-hw * 0.4, Math.min(Ye, Yh) + Math.abs(Yh - Ye) * 0.28, hw * 0.1, Math.abs(Yh - Ye) * 0.4);
      ctx.fillStyle = MBOX.b; ctx.beginPath(); rrect(ctx, -hw - bw * 0.015, Ye - lf * Math.max(0.15, Math.cos(A)), bw * 1.03, lf * Math.max(0.15, Math.cos(A)), 4); ctx.fill(); ctx.stroke();
    }
    // the body: warm wood with cream panels and painted pastel stars
    var body = function (c) { rrect(c, -hw, top, bw, bh - W * 0.04, W * 0.04); };
    [-1, 1].forEach(function (sg) { ctx.fillStyle = MBOX.d; ctx.beginPath(); rrect(ctx, sg * hw * 0.8 - W * 0.06, -W * 0.05, W * 0.12, W * 0.05, W * 0.02); ctx.fill(); });
    ctx.fillStyle = MBOX.b; ctx.beginPath(); body(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
    ctx.fillStyle = MBOX.d; ctx.fillRect(hw * 0.6, top, hw, bh); ctx.fillStyle = MBOX.b; ctx.beginPath(); rrect(ctx, -hw - 4, top - 4, bw * 0.92, bh, W * 0.04); ctx.fill();
    ctx.strokeStyle = rgba(MBOX.o, 0.25); ctx.lineWidth = Math.max(1, W * 0.006);
    for (var gy = top + bh * 0.15; gy < 0; gy += bh * 0.17) { ctx.beginPath(); ctx.moveTo(-hw, gy); ctx.bezierCurveTo(-hw * 0.3, gy - 3, hw * 0.3, gy + 3, hw, gy); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = MBOX.o; ctx.lineWidth = lw; ctx.beginPath(); body(ctx); ctx.stroke();
    var pw = bw * 0.78, ph = bh * 0.58, px = -pw / 2, py = top + bh * 0.16;
    ctx.fillStyle = MBOX.panel; ctx.strokeStyle = MBOX.panelD; ctx.lineWidth = lw * 0.8; ctx.beginPath(); rrect(ctx, px, py, pw, ph, W * 0.03); ctx.fill(); ctx.stroke();
    [[-0.3, WC.roseD], [0, WC.sageD], [0.3, WC.powderD]].forEach(function (q, j) { symbol(ctx, j === 1 ? 'heart' : 'star', q[0] * bw, py + ph * 0.5, W * (j === 1 ? 0.06 : 0.07), q[1]); });
    ctx.strokeStyle = rgba(MBOX.panelD, 0.9); ctx.setLineDash([W * 0.015, W * 0.012]); ctx.beginPath(); rrect(ctx, px + W * 0.02, py + W * 0.02, pw - W * 0.04, ph - W * 0.04, W * 0.02); ctx.stroke(); ctx.setLineDash([]);
    // the crank on the right side (turns, faster when open)
    var ca = tt * (1.5 + 5 * L), cxk = hw + W * 0.03, cyk = top + bh * 0.45;
    ctx.strokeStyle = MBOX.o; ctx.lineWidth = Math.max(2, W * 0.025); ctx.beginPath(); ctx.moveTo(hw, cyk); ctx.lineTo(cxk, cyk); ctx.lineTo(cxk + Math.cos(ca) * W * 0.08, cyk + Math.sin(ca) * W * 0.08); ctx.stroke();
    ctx.fillStyle = MBOX.l; ctx.beginPath(); circ(ctx, cxk + Math.cos(ca) * W * 0.08, cyk + Math.sin(ca) * W * 0.08, W * 0.03); ctx.fill(); ctx.lineWidth = lw * 0.7; ctx.stroke();
    // the closed lid
    if (A <= 0.02) {
      ctx.fillStyle = MBOX.l; ctx.strokeStyle = MBOX.o; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-hw, top - lf); ctx.lineTo(-hw + bw * 0.03, top - lf - tD); ctx.lineTo(hw - bw * 0.03, top - lf - tD); ctx.lineTo(hw, top - lf); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = MBOX.b; ctx.beginPath(); rrect(ctx, -hw - bw * 0.015, top - lf, bw * 1.03, lf, W * 0.03); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#E7C873'; ctx.strokeStyle = '#A8873A'; ctx.lineWidth = lw * 0.7; ctx.beginPath(); rrect(ctx, -W * 0.04, top - lf * 0.6, W * 0.08, lf * 0.5, W * 0.015); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // music notes floating up and twinkles
    if (a > 0.25) for (i = 0; i < 4; i++) {
      var ph2 = (tt * 0.45 + i / 4) % 1, nk = Math.sin(ph2 * Math.PI) * Math.min(1, (a - 0.25) * 3);
      ctx.save(); ctx.globalAlpha *= nk; note(ctx, (i % 2 ? 1 : -1) * W * (0.45 + 0.1 * Math.sin(tt + i)) + Math.sin(ph2 * 5 + i) * W * 0.04, -W * 0.45 - ph2 * W * 0.6, W * 0.06, [WC.roseD, WC.powderD, WC.sageD, WC.lilacD][i]); ctx.restore();
    }
    if (a >= 0.6) for (i = 0; i < 5; i++) {
      var kk = Math.sin(tt * 3 + i * 1.7); if (kk < 0.4) continue;
      var an = i * TAU / 5 + 0.4; twinkle(ctx, Math.cos(an) * W * 0.62, -W * 0.85 + Math.sin(an) * W * 0.45, W * 0.045 * (kk - 0.3), Math.min(0.95, (kk - 0.4) * 2));
    }
    ctx.restore();
  }
  /** a glowing gold star token (origin = centre, radius r); its sparkle trail points to −x */
  function drawSeed(ctx, r, t) {
    if (!ctx) return;
    r = num(r, 10); if (!(r > 0.5)) return;
    var tt = num(t, 0);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    softDot(ctx, 0, 0, r * 3.2, '#FFE9A0', 0.6);
    softDot(ctx, 0, 0, r * 1.8, '#FFF6C8', 0.55);
    for (var i = 0; i < 6; i++) {
      var x = -r * (1.8 + i * 1.5), y = Math.sin(tt * 9 + i * 1.3) * r * 0.5, s = r * (0.75 - i * 0.1), a = 0.95 - i * 0.14;
      if (s <= 0.2 || a <= 0) continue;
      ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : '#FFE59A', a); ctx.beginPath(); starPath(ctx, x, y, s, s * 0.3); ctx.fill();
    }
    ctx.save(); ctx.scale(0.78 + 0.22 * Math.cos(tt * 6), 1);   // the token flips a little as it flies
    var gr = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15); gr.addColorStop(0, '#FFF1BC'); gr.addColorStop(0.55, '#F4CF6A'); gr.addColorStop(1, '#D9A83E');
    ctx.fillStyle = gr; ctx.strokeStyle = '#A97C1E'; ctx.lineWidth = Math.max(1, r * 0.14); ctx.beginPath(); circ(ctx, 0, 0, r * 1.1); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba('#FFF3C4', 0.8); ctx.lineWidth = Math.max(0.8, r * 0.08); ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, TAU); ctx.stroke();
    var sp = starPts(r * 0.68, r * 0.3, 5);
    ctx.fillStyle = '#FFF0B8'; ctx.strokeStyle = '#B98A1E'; ctx.lineWidth = Math.max(0.8, r * 0.09); ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1] - r * 0.04); for (i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1] - r * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ell(ctx, -r * 0.42, -r * 0.5, r * 0.22, r * 0.12, -0.6); ctx.fill();
    ctx.restore();
    twinkle(ctx, r * 0.95, -r * 0.95, r * 0.7 * (0.6 + 0.4 * Math.sin(tt * 7)), 0.9);
    ctx.restore();
  }

  // ================================================================= TOY HIPPO BUBBLE MACHINE peeking up from behind a toy drum (origin = the drum's top centre)
  var HIPPO = { b: '#AEB8D8', d: '#8E99BE', l: '#D3DAEE', o: '#6C76A0', snout: '#F4F1EA', snoutD: '#D6D0C4', ear: '#F2C7C7' };
  /** size = head width, a = 0..1 (0 hidden behind the drum … 1 fully up, smiling, two tiny bubbles from its nostrils) */
  function drawFish(ctx, size, a) {
    if (!ctx) return;
    var S = num(size, 60), v = clamp01(a); if (!(S > 1)) return;
    var R = S * 0.5, lw = Math.max(1.5, S * 0.035), cy = -S * 0.54 + (1 - v) * S * 1.02, drx = S * 0.78, dry = S * 0.15, dh = S * 0.5;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(90,62,35,0.18)'; ctx.beginPath(); ell(ctx, 0, dh + dry * 0.6, drx * 1.15, dry * 0.8, 0); ctx.fill();
    if (v > 0.001) {
      ctx.save(); ctx.beginPath(); ctx.rect(-S * 2, -S * 3, S * 4, S * 3 + dry * 0.2); ctx.clip();
      ctx.translate(0, cy);
      // little round ears
      [-1, 1].forEach(function (sg) { ctx.fillStyle = HIPPO.b; ctx.strokeStyle = HIPPO.o; ctx.lineWidth = lw; ctx.beginPath(); circ(ctx, sg * R * 0.62, -R * 0.92, R * 0.2); ctx.fill(); ctx.stroke(); dot(ctx, sg * R * 0.62, -R * 0.9, R * 0.1, HIPPO.ear); });
      var head = function (t) { t.moveTo(-R * 0.82, R * 0.2); t.bezierCurveTo(-R * 0.95, -R * 0.55, -R * 0.5, -R * 0.98, 0, -R * 0.98); t.bezierCurveTo(R * 0.5, -R * 0.98, R * 0.95, -R * 0.55, R * 0.82, R * 0.2); t.closePath(); };
      ctx.fillStyle = HIPPO.b; ctx.beginPath(); head(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); head(ctx); ctx.clip(); ctx.fillStyle = HIPPO.d; ctx.beginPath(); ell(ctx, R * 0.6, -R * 0.2, R * 0.5, R * 0.9, 0); ctx.fill(); ctx.fillStyle = HIPPO.b; ctx.beginPath(); ell(ctx, -R * 0.1, -R * 0.35, R * 0.78, R * 0.7, 0); ctx.fill(); ctx.restore();
      ctx.strokeStyle = HIPPO.o; ctx.lineWidth = lw; ctx.beginPath(); head(ctx); ctx.stroke();
      // the big cream snout with two nostrils and a smile
      ctx.fillStyle = HIPPO.snout; ctx.beginPath(); ell(ctx, 0, R * 0.32, R * 1.0, R * 0.56, 0); ctx.fill();
      ctx.save(); ctx.beginPath(); ell(ctx, 0, R * 0.32, R * 1.0, R * 0.56, 0); ctx.clip(); ctx.fillStyle = HIPPO.snoutD; ctx.beginPath(); ell(ctx, R * 0.3, R * 0.6, R * 0.9, R * 0.35, 0); ctx.fill(); ctx.restore();
      ctx.strokeStyle = HIPPO.o; ctx.beginPath(); ell(ctx, 0, R * 0.32, R * 1.0, R * 0.56, 0); ctx.stroke();
      [-1, 1].forEach(function (sg) { oval(ctx, sg * R * 0.34, R * 0.12, R * 0.1, R * 0.14, sg * 0.3, HIPPO.o); });
      smile(ctx, 0, R * 0.48, R * 0.3, v > 0.85 ? 0.7 : 0.2, HIPPO.o);
      eye(ctx, -R * 0.38, -R * 0.42, R * 0.12, 0); eye(ctx, R * 0.38, -R * 0.42, R * 0.12, 0);
      cheeks(ctx, -R * 0.78, R * 0.78, R * 0.12, R * 0.13);
      ctx.restore();
      if (v > 0.6) {   // two tiny bubbles from its nostrils
        var hk = ease((v - 0.6) / 0.4);
        [-1, 1].forEach(function (sg) {
          var bx = sg * R * (0.4 + 0.25 * hk), by = cy + R * 0.05 - R * 0.55 * hk, br = R * 0.12 * hk + 0.3;
          ctx.strokeStyle = rgba('#9FC3E6', 0.9 * hk); ctx.lineWidth = Math.max(1, R * 0.05); ctx.beginPath(); circ(ctx, bx, by, br); ctx.stroke();
          dot(ctx, bx - br * 0.35, by - br * 0.35, br * 0.25, rgba('#FFFFFF', 0.9 * hk));
        });
      }
    }
    // the toy drum base in front (soft rose side, cream rims, a cream zig-zag cord)
    var side = function (c) { c.moveTo(-drx, 0); c.lineTo(-drx, dh); c.ellipse(0, dh, drx, dry, 0, Math.PI, 0, true); c.lineTo(drx, 0); c.ellipse(0, 0, drx, dry, 0, 0, Math.PI, true); c.closePath(); };
    ctx.fillStyle = WC.rose; ctx.beginPath(); side(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); side(ctx); ctx.clip();
    ctx.fillStyle = WC.roseD; ctx.fillRect(drx * 0.4, -dry, drx, dh + dry * 2);
    ctx.fillStyle = WC.cream; ctx.beginPath(); ctx.ellipse(0, dry * 0.2, drx, dry, 0, 0, Math.PI); ctx.lineTo(-drx, dry * 0.2 + S * 0.08); ctx.ellipse(0, dry * 0.2 + S * 0.08, drx, dry, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, dh - S * 0.07, drx, dry, 0, 0, Math.PI); ctx.lineTo(-drx, dh + dry); ctx.lineTo(drx, dh + dry); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = WC.cream; ctx.lineWidth = Math.max(1.5, S * 0.035); ctx.beginPath();
    for (var i = 0; i <= 8; i++) { var xx = -drx * 0.92 + i * drx * 0.23, yy = (i % 2 ? dh - S * 0.08 : dry + S * 0.1) + Math.sqrt(Math.max(0, 1 - (xx / drx) * (xx / drx))) * dry; if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#B58F8C'; ctx.lineWidth = lw; ctx.beginPath(); side(ctx); ctx.stroke();
    ctx.fillStyle = '#FFF6E4'; ctx.strokeStyle = '#C9B38C'; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ell(ctx, 0, 0, drx * 0.92, dry * 0.75, 0); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ell(ctx, -drx * 0.4, -dry * 0.2, drx * 0.25, dry * 0.18, 0); ctx.fill();
    ctx.restore();
  }

  function clearCache() {
    pcache = {}; pN = 0; bcache = {}; geomCache = {};
    Object.keys(frameCvs).forEach(function (k) { frameCvs[k].width = 0; }); frameCvs = {}; frameCvOrder = []; specCache = {}; eggCache = {}; dotsCache = {};
    Object.keys(layerCache).forEach(function (k) { freeLayer(layerCache[k]); }); layerCache = {}; layerOrder = [];
    Object.keys(boardCache).forEach(function (k) { boardCache[k].width = 0; }); boardCache = {}; boardOrder = [];
    Object.keys(spriteCache).forEach(function (k) { spriteCache[k].c.width = 0; }); spriteCache = {}; spriteOrder = [];
    measureCtx = null;
  }

  TB.PuzzleArt = {
    drawPiece: drawPiece, drawShadow: drawShadow, pieceBox: pieceBox, drawBoard: drawBoard, drawEaselLegs: drawEaselLegs, drawTray: drawTray,
    drawTrain: drawTrain, drawHayFront: drawHayFront, drawRope: drawRope, drawPost: drawPost, drawPeg: drawPeg, drawBloom: drawBloom, drawFlower: drawFlower, drawSeed: drawSeed,
    drawBubble: drawBubble, drawIcon: drawIcon, drawGhostHand: drawGhostHand, sceneBusy: sceneBusy, drawFish: drawFish, eggSpots: eggSpots,
    pal: pal, PALETTE: FALLBACK, FONT: FONT, OBJECTS: OBJECTS, SHAPES: SHAPES, ANIMALS: ANIMALS, SCENES: SCENES, SCENE_ALIAS: SCENE_ALIAS,
    thingKey: thingKey, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : this);
