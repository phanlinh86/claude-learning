/* Mumu's Cloud Puzzle — PC.PuzzleArt (character artist B), DESIGN §C.2 / §C.3 / §C.5 / §3 / §4.2. Everything here is drawn by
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
 *       hill | bridge (topic and older scene names map via SCENE_ALIAS). season = mood 0 sunny, 1 breezy, 2 rain, 3 rainbow.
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
  var PC = G.PC = G.PC || {};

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
  var OBJECTS = ['kite', 'umbrella', 'boot', 'bucket', 'can', 'pinwheel', 'lantern', 'birdhouse'];   // DESIGN §C.2
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['bird', 'duck', 'rabbit', 'owl', 'cat', 'butterfly', 'bee', 'turtle'];
  var SCENES = ['castle', 'village', 'raingarden', 'meadow', 'hill', 'bridge'];
  // topic names and the older scene names (farm / garden / town / pirate forks) → Cloud Land scenes
  var SCENE_ALIAS = {
    colors: 'castle', shapes: 'village', count: 'raingarden', animals: 'meadow', initial: 'meadow', size: 'hill',
    letters: 'bridge', lower: 'bridge', add: 'bridge', sub: 'bridge', oddeven: 'bridge',
    yard: 'castle', barn: 'village', henhouse: 'raingarden', field: 'hill', fence: 'bridge',
    beds: 'castle', street: 'castle', cove: 'castle', shed: 'village', sails: 'village', orchard: 'raingarden', balloons: 'raingarden', cave: 'raingarden',
    pond: 'meadow', park: 'meadow', lagoon: 'meadow', lawn: 'hill', shore: 'hill', deck: 'bridge'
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
    var P = PC.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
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


  // ================================================================= OBJECTS (thing.color) — Cloud Land things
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
  // --- umbrella: open, a scalloped dome canopy (answer colour), a neutral wooden shaft with a J handle and a tip
  var UPX = [52, 31.2, 10.4, -10.4, -31.2, -52];
  var umbCanopy = function (t) {
    t.moveTo(-52, -8); t.bezierCurveTo(-52, -40, -28, -54, 0, -54); t.bezierCurveTo(28, -54, 52, -40, 52, -8);
    for (var i = 0; i < 5; i++) t.quadraticCurveTo((UPX[i] + UPX[i + 1]) / 2, 3, UPX[i + 1], -8);
    t.closePath();
  };
  var umbTip = function (t) { rrect(t, -3.5, -64, 7, 12, 3); };
  var umbShaft = function (t) { t.moveTo(0, -10); t.lineTo(0, 32); t.quadraticCurveTo(0, 48, -12, 48); t.quadraticCurveTo(-24, 48, -24, 36); };
  // --- pinwheel: four curled vanes (answer colour) round a cream pin, on a neutral wooden stick
  var PWC = [0, -16], PWR = 36, PW_A0 = -Math.PI / 2 + 0.25;
  function pwPts(i) {   // centre → outer tip (straight edge) → curled fold point (round edge) → centre
    var a = PW_A0 + i * Math.PI / 2, c = PWC;
    return { tip: [c[0] + Math.cos(a) * PWR, c[1] + Math.sin(a) * PWR],
      ctl: [c[0] + Math.cos(a + 0.95) * PWR * 1.08, c[1] + Math.sin(a + 0.95) * PWR * 1.08],
      fold: [c[0] + Math.cos(a + Math.PI / 2) * PWR * 0.5, c[1] + Math.sin(a + Math.PI / 2) * PWR * 0.5],
      mid: [c[0] + Math.cos(a) * PWR * 0.5, c[1] + Math.sin(a) * PWR * 0.5] };
  }
  var pwVanes = [0, 1, 2, 3].map(function (i) {
    return function (t) { var q = pwPts(i); t.moveTo(PWC[0], PWC[1]); t.lineTo(q.tip[0], q.tip[1]); t.quadraticCurveTo(q.ctl[0], q.ctl[1], q.fold[0], q.fold[1]); t.closePath(); };
  });
  var pwStick = function (t) { rrect(t, -4.5, -14, 9, 66, 4.5); };
  var pwPin = function (t) { circ(t, PWC[0], PWC[1], 6.5); };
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
  // --- bucket: a sand-pail-like bucket (tapered tub, a rolled rim, a wire bail handle with two lugs, rain water inside)
  var bucketBody = function (t) { rpoly(t, [[-35, -16], [35, -16], [26, 42], [-26, 42]], [4, 4, 9, 9]); };
  var bucketRim = function (t) { rrect(t, -40, -23, 80, 12, 6); };
  var bucketHandle = function (t) { t.moveTo(-37, -15); t.bezierCurveTo(-40, -66, 40, -66, 37, -15); };
  var bucketLugs = function (t) { circ(t, -37, -15, 5); circ(t, 37, -15, 5); };
  // --- lantern: a storm lantern (top cap, side tubes and base = answer colour, a cream glass globe, a wire bail)
  var lanHandle = function (t) { t.moveTo(-21, -30); t.bezierCurveTo(-25, -68, 25, -68, 21, -30); };
  var lanKnob = function (t) { circ(t, 0, -44, 6); };
  var lanCap = function (t) { rpoly(t, [[-13, -43], [13, -43], [28, -26], [-28, -26]], [4, 4, 5, 5]); };
  var lanGlass = function (t) { ell(t, 0, 3, 22, 27, 0); };
  var lanBase = function (t) { rpoly(t, [[-30, 24], [30, 24], [34, 44], [-34, 44]], [6, 6, 6, 6]); };
  var lanTubeL = function (t) { rrect(t, -36, -30, 8, 62, 4); }, lanTubeR = function (t) { rrect(t, 28, -30, 8, 62, 4); };
  var WATER = '#D6ECF8';
  var OBJ = {
    bucket: { sil: [sil(bucketHandle, 5), bucketLugs, bucketBody, bucketRim], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, slosh = al * Math.sin(tt * 5) * 2.5;
      ctx.lineCap = 'round';
      stroke(ctx, bucketHandle, N.metal.dark, 5); stroke(ctx, bucketHandle, N.metal.base, 2.2);
      cel(ctx, 'bk.body', bucketBody, c, { s: 6, hl: [-22, 6, 4, 13, 0.12], inner: function (x) {
        x.fillStyle = rgba(c.dark, 0.32); x.fillRect(-40, 2, 80, 4); x.fillRect(-40, 28, 80, 4);
        x.fillStyle = rgba(c.light, 0.7); x.fillRect(-40, 6, 80, 2); x.fillRect(-40, 32, 80, 2);
      } });
      cel(ctx, 'bk.rim', bucketRim, C3(mix(c.base, c.light, 0.25), c.dark, c.light), { s: 3, hl: [-24, -19, 11, 1.8, 0] });
      // rain water inside (seen over the rim)
      ctx.fillStyle = rgba(c.dark, 0.55); ctx.beginPath(); ell(ctx, 0, -20, 33, 4.6, 0); ctx.fill();
      ctx.fillStyle = WATER; ctx.beginPath(); ell(ctx, 0, -19.4 + slosh * 0.15, 30, 3.4, slosh * 0.02); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ell(ctx, -12, -20 + slosh * 0.15, 8, 1.1, 0); ctx.fill();
      cel(ctx, 'bk.lugs', bucketLugs, N.metal, { s: 1.2, hl: false });
      if (al > 0.3) tileFace(ctx, 0, 14, 15 * Math.min(1, al * 1.6), lineOf(c));
      if (al > 0.05) {   // a little splash hops out
        var ph = (tt * 1.3) % 1, k = Math.sin(ph * Math.PI) * al;
        [-1, 1].forEach(function (sg) { dot(ctx, sg * (10 + ph * 14), -22 - Math.sin(ph * Math.PI) * 14, 2.6 * k + 0.2, rgba('#A9D8F2', 0.95 * k)); });
      }
    } },
    umbrella: { sil: [sil(umbShaft, 6.5), umbCanopy, umbTip], draw: function (ctx, c, o) {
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
      if (al > 0.3) tileFace(ctx, 0, -28, 15 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
      if (al > 0.05) for (var i = 0; i < 3; i++) {   // raindrops bouncing off the canopy
        var ph = (tt * 1.2 + i / 3) % 1, x = -38 + i * 38, k = Math.sin(ph * Math.PI) * al;
        ctx.fillStyle = rgba('#A9D8F2', 0.95 * k); ctx.beginPath(); ell(ctx, x + (i - 1) * ph * 10, -58 - Math.sin(ph * Math.PI) * 10, 2.2, 3, 0); ctx.fill();
      }
    } },
    pinwheel: { sil: [pwStick].concat(pwVanes, [pwPin]), draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0, spin = al * tt * 7;
      ctx.lineCap = 'round';
      cel(ctx, 'pw.stick', pwStick, N.wood, { s: 2, hl: [-1.5, 10, 1.2, 16, 0], inner: function (x) {
        x.strokeStyle = rgba(N.wood.dark, 0.35); x.lineWidth = 1.2; x.beginPath(); x.moveTo(1.5, -8); x.lineTo(1.5, 48); x.stroke();
      } });
      ctx.save(); rotAbout(ctx, PWC[0], PWC[1], spin);
      var L = C3(mix(c.base, c.light, 0.55), c.dark, c.light);
      for (var i = 0; i < 4; i++) {
        var q = pwPts(i);
        cel(ctx, 'pw.v' + i, pwVanes[i], c, { s: 3, hl: false, inner: function (x) {
          // the folded-over half of the vane is lighter (paper fold)
          x.fillStyle = L.base; x.beginPath(); x.moveTo(PWC[0], PWC[1]); x.lineTo(q.mid[0], q.mid[1]); x.quadraticCurveTo((q.mid[0] + q.ctl[0]) / 2, (q.mid[1] + q.ctl[1]) / 2, q.fold[0], q.fold[1]); x.closePath(); x.fill();
          x.strokeStyle = rgba(lineOf(c), 0.55); x.lineWidth = 1.4; x.beginPath(); x.moveTo(PWC[0], PWC[1]); x.lineTo(q.mid[0], q.mid[1]); x.quadraticCurveTo((q.mid[0] + q.ctl[0]) / 2, (q.mid[1] + q.ctl[1]) / 2, q.fold[0], q.fold[1]); x.stroke();
        } });
      }
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ell(ctx, PWC[0] - 14, PWC[1] - 20, 4, 2, -0.6); ctx.fill();
      ctx.restore();
      cel(ctx, 'pw.pin', pwPin, N.cream, { s: 1.6, hl: [PWC[0] - 2, PWC[1] - 2.5, 2, 1.2, 0] });
      dot(ctx, PWC[0], PWC[1], 2, N.cream.dark);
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
    } },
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
    birdhouse: { sil: [bhPost, bhBody, bhRoof], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      cel(ctx, 'bh.post', bhPost, N.wood, { s: 2, hl: false });
      ctx.save(); rotAbout(ctx, 0, 38, al * Math.sin(tt * 3) * 0.05);
      cel(ctx, 'bh.body', bhBody, c, { s: 6, hl: [-18, 0, 3.5, 12, 0], inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.28); x.lineWidth = 1.5; x.beginPath();
        for (var i = -15; i < 30; i += 14) { x.moveTo(i, -30); x.lineTo(i, 40); } x.stroke();
      } });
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

  // ================================================================= RAINDROPS (kind 'eggs'): n separate raindrops (counting, ages ≤ 4)
  // One drop = a plump sky-blue teardrop, point UP, 32 × 42 design units, with a white highlight and a tiny happy face. Layouts:
  // 1 · 2 side by side · 3 a triangle (1 on top, 2 below) · 4 = 2 + 2 · 5 = 2 · 1 · 2. Counting order: top row L→R, then down.
  // The drops sit on ONE cream tag (the same card for every n, sized for the 5-drop layout, a few soft cloud puffs along the
  // bottom that hide in the cloud fluff), so a 1-drop piece is a full-size piece; the card's shadow shows the n drops as light
  // drop marks. Drop boxes (outline included) are ≥ 6 px apart at size 112, so the marks are n separate drops.
  // (Internal names keep "egg": eggDef / eggSpots / ERX / ERY — the kind id stays 'eggs', DESIGN §C.2.)
  var EGG = { y: '#A9D8F2', d: '#74B6DE', l: '#E3F4FC', o: '#4C8FBC' };
  var EGGC = C3(EGG.y, EGG.d, EGG.l);
  var ERX = 16, ERY = 21;
  function eggShape(t) {   // local: centre (0, 0), the point at the top, the round belly below the middle
    t.moveTo(0, -ERY);
    t.bezierCurveTo(ERX * 0.3, -ERY * 0.6, ERX, -ERY * 0.12, ERX, ERY * 0.36);
    t.bezierCurveTo(ERX, ERY * 0.8, ERX * 0.56, ERY, 0, ERY);
    t.bezierCurveTo(-ERX * 0.56, ERY, -ERX, ERY * 0.8, -ERX, ERY * 0.36);
    t.bezierCurveTo(-ERX, -ERY * 0.12, -ERX * 0.3, -ERY * 0.6, 0, -ERY);
    t.closePath();
  }
  // [x, y, rot] per drop, design units
  var EGG_L = {
    1: [[0, -4, 0]],
    2: [[-30, -4, -0.05], [30, -4, 0.05]],
    3: [[0, -34, 0], [-32, 26, -0.05], [32, 26, 0.05]],
    4: [[-30, -32, -0.04], [30, -32, 0.04], [-30, 24, -0.04], [30, 24, 0.04]],
    5: [[-47, -40, -0.05], [47, -40, 0.05], [0, -4, 0], [-47, 32, -0.05], [47, 32, 0.05]]
  };
  var eggCache = {};
  // QA (fluff): the drops sit in the TOP 75 % of a taller tag; the bottom quarter may hide in the cloud fluff tufts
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
    if (lit) {   // counted: a white sticker-like ring around this drop
      ctx.save(); ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(214,150,20,0.9)'; ctx.lineWidth = 17; strokeP(ctx, P(key, part));
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 12; strokeP(ctx, P(key, part));
      ctx.restore();
    }
    // a soft contact shadow on the card, then the drop
    ctx.fillStyle = 'rgba(76,143,188,0.16)'; ctx.beginPath(); ell(ctx, q[0] + 3, q[1] + ERY - 1, ERX * 0.9, 4, 0); ctx.fill();
    cel(ctx, key, part, EGGC, { s: 4.5, hl: false, line: EGG.o, inner: function (x) {
      x.save(); x.translate(q[0], q[1]); x.rotate(q[2]);
      // a light inner glow up the left side + the white highlight streak and a sparkle dot
      x.fillStyle = rgba(EGG.l, 0.8); x.beginPath(); ell(x, -5, 4, 7, 11, 0.2); x.fill();
      x.fillStyle = rgba('#FFFFFF', 0.92); x.beginPath(); ell(x, -8, 2, 2.6, 7, 0.28); x.fill();
      dot(x, -4, -9, 1.7, 'rgba(255,255,255,0.9)');
      // the tiny happy face
      dot(x, -4.6, 6, 1.9, '#2F4A66'); dot(x, 4.6, 6, 1.9, '#2F4A66');
      dot(x, -5.1, 5.3, 0.7, '#FFFFFF'); dot(x, 4.1, 5.3, 0.7, '#FFFFFF');
      x.fillStyle = rgba('#F4A9B8', 0.8); x.beginPath(); ell(x, -8.6, 10, 2.4, 1.4, 0); ell(x, 8.6, 10, 2.4, 1.4, 0); x.fill();
      x.strokeStyle = '#2F4A66'; x.lineWidth = 1.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(-2.6, 10.2); x.quadraticCurveTo(0, 12.8 + al * 1.2, 2.6, 10.2); x.stroke();
      x.restore();
    } });
    if (al > 0.05) {   // a glint that runs from drop to drop
      var ph = (tt * 1.2 - i * 0.22) % 1; if (ph < 0) ph += 1;
      if (ph < 0.35) {
        var k = Math.sin(ph / 0.35 * Math.PI) * al;
        ctx.fillStyle = rgba('#FFFFFF', 0.95 * k); ctx.beginPath(); starPath(ctx, q[0] + 8, q[1] - 10, 8 * k + 0.5, 2.4 * k + 0.2); ctx.fill();
      }
    }
  }
  function drawEggCard(ctx) {
    var T = { base: '#FFF8EC', dark: '#B9AFC9', light: '#FFFFFF' };
    cel(ctx, 'bcard', eggCard, T, { s: 3.5, hl: [BCX0 + 16, BCY0 + 9, 8, 2.4, -0.2] });
    ctx.strokeStyle = rgba('#D6CDE4', 0.95); ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
    ctx.beginPath(); rrect(ctx, BCX0 + 4, BCY0 + 4, BCW - 8, BCH - 8, 14); ctx.stroke(); ctx.setLineDash([]);
    // a row of soft cloud puffs along the bottom of the tag (they hide in the cloud fluff)
    ctx.save(); ctx.beginPath(); rrect(ctx, BCX0 + 2, BCY0 + 2, BCW - 4, BCH - 4, 16); ctx.clip();
    var PF = [[-56, 96, 15], [-30, 90, 16], [-4, 94, 15], [22, 89, 16], [48, 94, 15], [64, 100, 12]];
    ctx.fillStyle = '#E6E0EE'; ctx.beginPath(); PF.forEach(function (q) { circ(ctx, q[0] + 1.5, q[1] + 2, q[2]); }); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); PF.forEach(function (q) { circ(ctx, q[0], q[1], q[2] - 1.5); }); ctx.fill();
    ctx.restore();
  }
  function drawEggs(ctx, n, o) {
    var d = eggDef(n), cnt = o.count == null ? -1 : o.count, al = o.alive || 0, tt = o.t || 0;
    drawEggCard(ctx);
    d.pts.forEach(function (q, i) {
      var hop = al * Math.max(0, Math.sin(tt * 6 - i * 0.7)) * 3, sq = al * Math.max(0, -Math.sin(tt * 6 - i * 0.7)) * 0.06;
      ctx.save(); ctx.translate(0, -hop);
      if (sq) { ctx.translate(q[0], q[1] + ERY); ctx.scale(1 + sq, 1 - sq); ctx.translate(-q[0], -(q[1] + ERY)); }   // a jelly squash on landing
      drawEgg(ctx, 'egg' + d.n + '.' + i, d.parts[i], q, o, i, cnt > i);
      ctx.restore();
    });
  }
  /** drop centres in px relative to the piece centre for a raindrops piece of `size` (counting order) */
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
    if (s.text) { y1 += h / 3; h = y1 - y0; }   // QA (fluff): the glyph stands in the TOP 75 % of its box; the bottom quarter is clear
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

  // ================================================================= BOARD — calm watercolour Cloud Land pictures on cream paper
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
  function sceneName(s) { s = SCENE_ALIAS[s] || s; return SCENE[s] ? s : 'castle'; }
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
  // cloud-land washes (calm, light: the answer colours of the pieces must pop; never a saturated answer colour)
  WC.cloudS = '#E6E0EE'; WC.cloudL = '#D6CDE4'; WC.cloudPen = '#B7AECB'; WC.tower = '#F7F1E6'; WC.towerS = '#E8DFD2';
  WC.roofL = '#D6CFE3'; WC.roofLD = '#BFB6D1'; WC.isle = '#D3E7C2'; WC.isleD = '#BBD7A8'; WC.rock = '#DDD0C3'; WC.rockD = '#C6B6A7';
  WC.root = '#BCA796'; WC.peachW = '#F6E0D0'; WC.mintW = '#DCEDDC'; WC.lilacW = '#E6DFF0'; WC.butterW = '#F5ECCA'; WC.skyW = '#DCEBF4';
  WC.soilW = '#E2CDB4'; WC.rainCl = '#CBC6D8'; WC.rainClD = '#B3ADC6'; WC.rainbow = ['#F3CFC9', '#F6E0C4', '#F4EDC6', '#D9EACB', '#CFE3F0', '#E0D8EE'];
  /** a watercolour puffy cloud: a scalloped ellipse in white, a soft lilac underside, a faint lilac pencil edge */
  function cloudWash(g, R, cx, cy, rx, ry, n, o) {
    o = o || {};
    var b = function (t) { scallop(t, cx, cy, rx, ry, n || 9, Math.min(rx, ry) * 0.16, o.a0 == null ? 0.3 : o.a0); };
    wash(g, b, o.col || '#FFFFFF', o.a == null ? 0.95 : o.a, R, { j: 1.4 });
    g.save(); g.beginPath(); b(g); g.clip();
    softDot(g, cx + rx * 0.2, cy + ry * 1.05, Math.max(rx, ry) * 1.05, o.shade || WC.cloudL, 0.75);
    softDot(g, cx - rx * 0.3, cy - ry * 0.45, Math.max(rx, ry) * 0.6, '#FFFFFF', 0.9);
    g.restore();
    g.save(); g.globalAlpha *= o.penA == null ? 0.55 : o.penA; g.strokeStyle = WC.cloudPen; g.lineWidth = 1.3; g.beginPath(); b(g); g.stroke(); g.restore();
  }
  /** the soft cloud floor along the bottom of a picture: big overlapping puffs from y down past the bottom edge */
  function cloudFloor(g, R, w, h, y, s) {
    s = s || h * 0.12;
    var n = Math.max(4, Math.round(w / (s * 2.2)));
    wash(g, function (t) { t.rect(-6, y + s * 0.35, w + 12, h - y + 6); }, '#FBF8F4', 0.95, R, { j: 0.8 });
    for (var i = -1; i <= n; i++) cloudWash(g, R, (i + 0.5) / n * w + (R() - 0.5) * s * 0.4, y + s * (0.3 + R() * 0.25), s * (1.15 + R() * 0.3), s * (0.55 + R() * 0.15), 8, { penA: 0.4 });
  }
  /** a far, faint cumulus "mountain" (a tinted puff) */
  function farCloud(g, R, cx, cy, rx, ry, tint) { cloudWash(g, R, cx, cy, rx, ry, 10, { col: tint || '#FFFFFF', a: 0.6, shade: WC.cloudS, penA: 0.25 }); }
  /** a floating island: a grassy lens on top (top edge at ty) and a rocky taupe underside tapering down with roots */
  function island(g, R, cx, ty, iw, ih, o) {
    o = o || {};
    var x0 = cx - iw / 2, x1 = cx + iw / 2, gh = ih * 0.28, bot = ty + ih;
    // the rocky underside (an upside-down wobbly cone)
    wash(g, wobPoly(R, [[x0 + iw * 0.02, ty + gh * 0.6], [x1 - iw * 0.02, ty + gh * 0.6], [cx + iw * 0.22, ty + ih * 0.68], [cx + iw * 0.05, bot], [cx - iw * 0.12, ty + ih * 0.8], [cx - iw * 0.3, ty + ih * 0.55]], Math.max(1, ih * 0.03), Math.max(10, iw * 0.06)), WC.rock, 0.95, R, { pen: 1.1, penA: 0.3 });
    wash(g, wobPoly(R, [[cx - iw * 0.18, ty + gh * 1.2], [cx + iw * 0.3, ty + gh * 1.1], [cx + iw * 0.06, ty + ih * 0.86]], 1.5), WC.rockD, 0.6, R, { j: 1 });
    pen(g, Math.max(1, ih * 0.018), 0.4); g.strokeStyle = rgba(WC.root, 0.9);   // little dangling roots
    [[-0.22, 0.62], [0.1, 0.9], [0.2, 0.7], [-0.08, 0.84]].forEach(function (q) {
      var rx = cx + q[0] * iw, ry = ty + q[1] * ih; g.beginPath(); g.moveTo(rx, ry); g.quadraticCurveTo(rx + ih * 0.04, ry + ih * 0.1, rx - ih * 0.02, ry + ih * 0.18); g.stroke();
    });
    // the grassy top
    wash(g, function (t) { t.moveTo(x0, ty + gh * 0.5); t.quadraticCurveTo(x0 + iw * 0.05, ty - gh * 0.25, cx, ty - gh * 0.3); t.quadraticCurveTo(x1 - iw * 0.05, ty - gh * 0.25, x1, ty + gh * 0.5); t.quadraticCurveTo(cx, ty + gh * 1.25, x0, ty + gh * 0.5); t.closePath(); }, o.grass || WC.isle, 0.95, R, { pen: 1.1, penA: 0.32 });
    wash(g, function (t) { t.moveTo(x0 + iw * 0.04, ty + gh * 0.55); t.quadraticCurveTo(cx, ty + gh * 1.25, x1 - iw * 0.04, ty + gh * 0.55); t.quadraticCurveTo(cx, ty + gh * 0.95, x0 + iw * 0.04, ty + gh * 0.55); t.closePath(); }, WC.isleD, 0.7, R, { j: 0.6 });
    return { x0: x0, x1: x1, ty: ty, gh: gh };
  }
  /** a round puffy Cloud Land tree (soft sage crown with pale blossom dots) */
  function puffTree(g, R, x, by, H, lean, blossom) {
    var tw = Math.max(4, H * 0.08), tx = x + H * 0.08 * (lean || 0);
    wash(g, function (t) { t.moveTo(x - tw * 0.7, by); t.quadraticCurveTo(x - tw * 0.4, by - H * 0.3, tx - tw * 0.4, by - H * 0.55); t.lineTo(tx + tw * 0.4, by - H * 0.55); t.quadraticCurveTo(x + tw * 0.4, by - H * 0.3, x + tw * 0.7, by); t.closePath(); }, WC.trunk, 0.9, R, { pen: 1, penA: 0.32 });
    var cx = tx + H * 0.05 * (lean || 0), cy = by - H * 0.66, rr = H * 0.34;
    wash(g, function (t) { scallop(t, cx, cy, rr * 0.95, rr * 0.82, 8, rr * 0.08, 0.2); }, WC.leafD, 0.78, R, { pen: 1, penA: 0.22 });
    wash(g, wobEll(R, cx - rr * 0.22, cy - rr * 0.18, rr * 0.62, rr * 0.52, 0.1, 14), WC.leaf, 0.85, R, { j: 1.2 });
    softDot(g, cx - rr * 0.35, cy - rr * 0.35, rr * 0.45, '#FFFFFF', 0.35);
    if (blossom !== false) for (var i = 0; i < 6; i++) { var a = R() * TAU, d = R() * rr * 0.75; dot(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, Math.max(1.2, H * 0.022), rgba(i % 2 ? '#FFFFFF' : WC.rose, 0.9)); }
  }
  function railFence(g, R, x0, x1, y, hgt, step) {   // a pale two-rail fence from x0 to x1
    step = step || hgt * 1.6;
    for (var x = x0 + step * 0.3; x < x1; x += step) wash(g, function (t) { rrect(t, x - hgt * 0.07, y - hgt, hgt * 0.14, hgt * 1.05, 2); }, WC.fence, 0.95, R, { j: 0.6, pen: 0.9, penA: 0.35 });
    [0.25, 0.62].forEach(function (f) { wash(g, function (t) { t.rect(x0, y - hgt + hgt * f, x1 - x0, hgt * 0.13); }, WC.fence, 0.95, R, { j: 0.6, pen: 0.9, penA: 0.35 }); });
  }
  function roundWindow(g, R, x, y, r, M) {
    wash(g, function (t) { circ(t, x, y, r * 1.3); }, WC.trim, 0.95, R, { j: 0.4, pen: 0.9, penA: 0.35 });
    wash(g, function (t) { circ(t, x, y, r); }, M.rain ? '#F4E3BC' : WC.glass, 0.95, R, { j: 0.4 });
    if (M.rain) softDot(g, x, y, r * 2.2, '#FFE9B0', 0.45);
    softDot(g, x - r * 0.3, y - r * 0.3, r * 0.6, '#FFFFFF', 0.6);
  }
  function squareWindow(g, R, x, y, s, M) {
    wash(g, function (t) { rrect(t, x - s * 0.62, y - s * 0.62, s * 1.24, s * 1.24, 2); }, WC.trim, 0.95, R, { j: 0.4, pen: 0.9, penA: 0.35 });
    wash(g, function (t) { t.rect(x - s / 2, y - s / 2, s, s); }, M.rain ? '#F4E3BC' : WC.glass, 0.95, R, { j: 0.4 });
    if (M.rain) softDot(g, x, y, s * 1.6, '#FFE9B0', 0.4);
    pen(g, Math.max(1.2, s * 0.1), 0.4); g.strokeStyle = rgba(WC.trim, 0.98); g.beginPath(); g.moveTo(x, y - s / 2); g.lineTo(x, y + s / 2); g.moveTo(x - s / 2, y); g.lineTo(x + s / 2, y); g.stroke();
  }
  function archDoor(g, R, x, yb, dw, dh, col) {
    wash(g, function (t) { t.moveTo(x - dw / 2, yb); t.lineTo(x - dw / 2, yb - dh + dw / 2); t.arc(x, yb - dh + dw / 2, dw / 2, Math.PI, TAU); t.lineTo(x + dw / 2, yb); t.closePath(); }, col || '#C9B4A6', 0.9, R, { pen: 1, penA: 0.4 });
    dot(g, x + dw * 0.28, yb - dh * 0.42, Math.max(1.2, dw * 0.06), rgba(PEN, 0.6));
  }
  function flagAt(g, x, y, s, t, al, col, i) {   // a little pennant on a pole tip, waving
    var sw = Math.sin(t * 3 + i * 1.3) * (0.15 + 0.35 * al);
    pen(g, Math.max(1, s * 0.08), 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s); g.stroke();
    g.save(); g.translate(x, y - s); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.4, s * (0.1 + sw * 0.3), s * 0.85, s * (0.2 + sw * 0.4)); g.quadraticCurveTo(s * 0.4, s * (0.35 + sw * 0.2), 0, s * 0.42); g.closePath(); g.fill();
    pen(g, 0.9, 0.45); g.stroke(); g.restore();
  }

  // Each scene: front(g, w, h, M, R) paints the cached picture; horizon (fraction) = where the sky wash ends, sun = [x, y]
  // fractions, puddles = [x, y, r] fractions (rain), busy(w, h) = boxes slots should avoid, live(g, w, h, t, al, M) optional.
  var SCENE = {};
  // --- castle (colours): a cloud castle on a big cloud, cloud steps up to its door, little pennants that wave
  function castleGeo(w, h) { var cx = w * 0.64, s = Math.min(w * 0.3, h * 0.5); return { cx: cx, s: s, base: h * 0.7 }; }
  SCENE.castle = {
    horizon: 0.66, sun: [0.12, 0.14], puddles: [[0.2, 0.9, 0.07], [0.48, 0.94, 0.05]],
    front: function (g, w, h, M, R) {
      farCloud(g, R, w * 0.18, h * 0.56, w * 0.2, h * 0.12, '#FBF1E8'); farCloud(g, R, w * 0.92, h * 0.5, w * 0.16, h * 0.14, '#F1ECF6');
      var C = castleGeo(w, h), cx = C.cx, s = C.s, yb = C.base, M2 = M;
      // a small floating island with a tree (left)
      var I = island(g, R, w * 0.2, h * 0.36, w * 0.18, h * 0.2);
      puffTree(g, R, w * 0.17, I.ty + I.gh * 0.3, h * 0.22, M.wind ? 1 : 0.1);
      // the castle: a wide keep, two round side towers and a tall centre tower, cream with soft lilac-grey cone roofs
      var tw = s * 0.22, kw = s * 0.62, kTop = yb - s * 0.5;
      [[cx - kw * 0.62, yb - s * 0.62], [cx + kw * 0.62, yb - s * 0.66]].forEach(function (q, i) {   // side towers
        wash(g, wobPoly(R, [[q[0] - tw / 2, q[1]], [q[0] + tw / 2, q[1]], [q[0] + tw / 2, yb], [q[0] - tw / 2, yb]], 1), WC.tower, 0.97, R, { pen: 1.1, penA: 0.4 });
        wash(g, function (t) { t.rect(q[0] + tw * 0.15, q[1], tw * 0.35, yb - q[1]); }, WC.towerS, 0.6, R, { j: 0.5, edge: 0.1 });
        wash(g, wobPoly(R, [[q[0] - tw * 0.66, q[1] + 2], [q[0], q[1] - s * 0.34], [q[0] + tw * 0.66, q[1] + 2]], 1), WC.roofL, 0.95, R, { pen: 1.1, penA: 0.4 });
        roundWindow(g, R, q[0], q[1] + s * 0.14, s * 0.035, M2);
      });
      wash(g, wobPoly(R, [[cx - kw / 2, kTop], [cx + kw / 2, kTop], [cx + kw / 2, yb], [cx - kw / 2, yb]], 1.2), WC.tower, 0.97, R, { pen: 1.2, penA: 0.42 });
      for (var k = 0; k < 6; k++) wash(g, function (t) { t.rect(cx - kw / 2 + k * kw / 5.5, kTop - s * 0.05, kw / 11, s * 0.06); }, WC.tower, 0.97, R, { j: 0.4, pen: 0.9, penA: 0.38 });   // battlements
      wash(g, function (t) { t.rect(cx + kw * 0.18, kTop, kw * 0.32, yb - kTop); }, WC.towerS, 0.5, R, { j: 0.5, edge: 0.1 });
      var ctw = tw * 1.15, cTop = yb - s * 0.92;
      wash(g, wobPoly(R, [[cx - ctw / 2, cTop], [cx + ctw / 2, cTop], [cx + ctw / 2, kTop + 2], [cx - ctw / 2, kTop + 2]], 1), WC.tower, 0.97, R, { pen: 1.1, penA: 0.4 });
      wash(g, wobPoly(R, [[cx - ctw * 0.7, cTop + 2], [cx, cTop - s * 0.4], [cx + ctw * 0.7, cTop + 2]], 1), WC.roofLD, 0.9, R, { pen: 1.1, penA: 0.42 });
      roundWindow(g, R, cx, cTop + s * 0.15, s * 0.05, M2);
      roundWindow(g, R, cx - kw * 0.28, kTop + s * 0.16, s * 0.04, M2); roundWindow(g, R, cx + kw * 0.28, kTop + s * 0.16, s * 0.04, M2);
      archDoor(g, R, cx, yb - s * 0.02, s * 0.15, s * 0.24, '#CDBDB2');
      // the big cloud it sits on + the cloud floor
      cloudFloor(g, R, w, h, h * 0.76, h * 0.1);
      cloudWash(g, R, cx, yb + s * 0.04, s * 0.72, s * 0.12, 11);
      // cloud steps down from the door to the bottom left
      [[cx - s * 0.18, yb + s * 0.1, 0.85], [cx - s * 0.4, yb + s * 0.18, 0.95], [cx - s * 0.64, yb + s * 0.28, 1.05]].forEach(function (q) { cloudWash(g, R, q[0], q[1], s * 0.12 * q[2], s * 0.05 * q[2], 7, { penA: 0.5 }); });
      grassTufts(g, R, w * 0.45, h * 0.88, h * 0.98, 5, h * 0.022);
    },
    live: function (g, w, h, t, al) {   // three little pennants on the roof tips wave
      var C = castleGeo(w, h), s = C.s, kw = s * 0.62, yb = C.base, cols = ['#F0C6C9', '#F2E3B2', '#CFE2EE'];
      [[C.cx - kw * 0.62, yb - s * 0.62 - s * 0.34], [C.cx, yb - s * 0.92 - s * 0.4], [C.cx + kw * 0.62, yb - s * 0.66 - s * 0.34]].forEach(function (q, i) { flagAt(g, q[0], q[1], s * 0.12, t, al, cols[i], i); });
    },
    busy: function (w, h) { var C = castleGeo(w, h), s = C.s; return [{ x: C.cx - s * 0.5, y: C.base - s * 1.45, w: s, h: s * 1.45 }]; }
  };
  // --- village (shapes): a row of little cloud cottages with round and square windows and doors, puffy cloud roofs
  SCENE.village = {
    horizon: 0.5, sun: [0.88, 0.13], puddles: [[0.3, 0.93, 0.06], [0.74, 0.95, 0.05]],
    front: function (g, w, h, M, R) {
      farCloud(g, R, w * 0.25, h * 0.44, w * 0.22, h * 0.1, '#F1ECF6'); farCloud(g, R, w * 0.75, h * 0.42, w * 0.2, h * 0.12, '#FBF1E8');
      var walls = [WC.peachW, WC.mintW, WC.lilacW, WC.butterW], n = 4, gy = h * 0.74;
      for (var i = 0; i < n; i++) {
        var hx = w * (0.13 + i * 0.25), hw = w * 0.17 * (i % 2 ? 0.92 : 1), wh = h * (0.2 + (i % 2) * 0.03), top = gy - wh;
        wash(g, wobPoly(R, [[hx - hw / 2, top], [hx + hw / 2, top], [hx + hw / 2, gy], [hx - hw / 2, gy]], 1), walls[i], 0.95, R, { pen: 1.1, penA: 0.4 });
        wash(g, function (t) { t.rect(hx + hw * 0.2, top, hw * 0.3, wh); }, '#FFFFFF', 0.18, R, { j: 0.3, edge: 0.1 });
        // a puffy cloud roof (and a little cloud-puff chimney)
        if (i % 2 === 0) wash(g, function (t) { rrect(t, hx + hw * 0.18, top - h * 0.1, hw * 0.14, h * 0.08, 2); }, WC.stone, 0.95, R, { pen: 0.9, penA: 0.38 });
        cloudWash(g, R, hx, top - h * 0.01, hw * 0.62, h * 0.06, 9, { penA: 0.6 });
        // windows (round / square alternate) and a door
        if (i % 2) { roundWindow(g, R, hx - hw * 0.22, top + wh * 0.38, h * 0.026, M); squareWindow(g, R, hx + hw * 0.24, top + wh * 0.38, h * 0.045, M); }
        else { squareWindow(g, R, hx - hw * 0.24, top + wh * 0.38, h * 0.045, M); roundWindow(g, R, hx + hw * 0.24, top + wh * 0.36, h * 0.026, M); }
        if (i % 2) archDoor(g, R, hx, gy, hw * 0.24, wh * 0.48, '#CDBBB0');
        else wash(g, function (t) { rrect(t, hx - hw * 0.12, gy - wh * 0.46, hw * 0.24, wh * 0.46, 2); }, '#C9B9C6', 0.9, R, { pen: 1, penA: 0.4 });
        flowerDabs(g, R, hx - hw * 0.5, gy - h * 0.02, hx - hw * 0.25, gy, 3, h * 0.012, [WC.rose, '#FFFFFF', WC.butter]);
      }
      cloudFloor(g, R, w, h, gy - h * 0.01, h * 0.09);
      // a soft path of cloud stepping stones
      [[0.3, 0.88, 1], [0.48, 0.92, 0.9], [0.66, 0.88, 0.95]].forEach(function (q) { cloudWash(g, R, w * q[0], h * q[1], h * 0.07 * q[2], h * 0.03 * q[2], 7, { col: WC.cloudS, a: 0.6, penA: 0.4 }); });
      grassTufts(g, R, w, h * 0.8, h * 0.97, 8, h * 0.025);
    },
    busy: function (w, h) { return [{ x: 0, y: h * 0.44, w: w, h: h * 0.1 }]; }
  };
  // --- raingarden (count): a little rain cloud raining on a flower bed, a watering can resting beside it
  SCENE.raingarden = {
    horizon: 0.55, sun: [0.86, 0.12], puddles: [[0.6, 0.93, 0.06], [0.9, 0.95, 0.04]],
    front: function (g, w, h, M, R) {
      farCloud(g, R, w * 0.8, h * 0.46, w * 0.18, h * 0.1, '#F1ECF6');
      // the little rain cloud (grey-lilac) with a sleepy smile
      var rx = w * 0.36, ry = h * 0.2, s = Math.min(w, h) * 0.17;
      cloudWash(g, R, rx, ry, s * 1.15, s * 0.5, 9, { col: WC.rainCl, shade: WC.rainClD, penA: 0.5 });
      pen(g, 1.4, 0.55); g.beginPath(); g.arc(rx - s * 0.25, ry, s * 0.07, Math.PI * 1.1, Math.PI * 1.9); g.arc(rx + s * 0.25, ry, s * 0.07, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      g.beginPath(); g.moveTo(rx - s * 0.1, ry + s * 0.13); g.quadraticCurveTo(rx, ry + s * 0.2, rx + s * 0.1, ry + s * 0.13); g.stroke();
      dot(g, rx - s * 0.42, ry + s * 0.1, s * 0.06, rgba(WC.rose, 0.7)); dot(g, rx + s * 0.42, ry + s * 0.1, s * 0.06, rgba(WC.rose, 0.7));
      // the flower bed: a raised soil bed with rows of pastel flowers and leaves
      var bx0 = w * 0.08, bx1 = w * 0.66, by = h * 0.68;
      wash(g, wobPoly(R, [[bx0, by], [bx1, by], [bx1 + w * 0.02, by + h * 0.12], [bx0 - w * 0.02, by + h * 0.12]], 1.2), WC.woodD, 0.85, R, { pen: 1.1, penA: 0.38 });
      wash(g, wobEll(R, (bx0 + bx1) / 2, by, (bx1 - bx0) / 2, h * 0.04, 0.05, 18), WC.soilW, 0.95, R, { pen: 1, penA: 0.3 });
      for (var k = 0; k < 9; k++) {
        var fx = bx0 + (k + 0.5) / 9 * (bx1 - bx0), top = by - h * (0.12 + (k % 3) * 0.04);
        pen(g, 1.6, 0.4); g.strokeStyle = rgba('#A9C48C', 0.95); g.beginPath(); g.moveTo(fx, by); g.quadraticCurveTo(fx + h * 0.01, (by + top) / 2, fx, top); g.stroke();
        wash(g, function (t) { leafPath(t, fx, by - h * 0.04, h * 0.05, -2.4, 0.4); }, WC.leafD, 0.85, R, { j: 0.4, edge: 0.8 });
        wash(g, function (t) { leafPath(t, fx, by - h * 0.06, h * 0.045, -0.7, 0.4); }, WC.leaf, 0.85, R, { j: 0.4, edge: 0.8 });
        var col = [WC.rose, WC.butter, WC.lilac, '#FFFFFF'][k % 4];
        for (var p = 0; p < 5; p++) { var a = p * TAU / 5; wash(g, wobEll(R, fx + Math.cos(a) * h * 0.016, top + Math.sin(a) * h * 0.016, h * 0.014, h * 0.014, 0.1, 7), col, 0.95, R, { j: 0.3, edge: 0.8 }); }
        dot(g, fx, top, h * 0.009, rgba('#E9C77A', 0.95));
      }
      // the watering can (pale grey-mint, a calm wash: never an answer colour)
      var cx = w * 0.82, cy = h * 0.76, cs = h * 0.1;
      pen(g, Math.max(2.5, cs * 0.12), 0.35); g.strokeStyle = rgba('#C9D8D2', 1); g.beginPath(); g.moveTo(cx - cs * 0.6, cy - cs * 0.3); g.bezierCurveTo(cx - cs * 0.95, cy - cs * 0.6, cx - cs * 0.55, cy - cs * 1.05, cx - cs * 0.05, cy - cs * 0.55); g.stroke();
      pen(g, Math.max(3, cs * 0.16), 0.3); g.strokeStyle = rgba('#C9D8D2', 1); g.beginPath(); g.moveTo(cx + cs * 0.3, cy - cs * 0.1); g.lineTo(cx + cs * 0.95, cy - cs * 0.65); g.stroke();
      wash(g, function (t) { rrect(t, cx - cs * 0.65, cy - cs * 0.55, cs * 1.05, cs * 0.75, cs * 0.25); }, '#D7E4DE', 0.97, R, { pen: 1.1, penA: 0.42 });
      wash(g, function (t) { ell(t, cx + cs * 0.98, cy - cs * 0.68, cs * 0.1, cs * 0.16, -0.8); }, WC.stone, 0.95, R, { pen: 0.9, penA: 0.4 });
      cloudFloor(g, R, w, h, h * 0.82, h * 0.08);
    },
    live: function (g, w, h, t, al) {   // soft rain falling from the little cloud onto the flowers
      var rx = w * 0.36, ry = h * 0.2, s = Math.min(w, h) * 0.17, n = 9;
      g.strokeStyle = 'rgba(140,175,205,0.6)'; g.lineWidth = Math.max(1.2, h * 0.004); g.lineCap = 'round'; g.beginPath();
      for (var i = 0; i < n; i++) {
        var q = (t * (0.7 + 0.6 * al) + i * 0.37) % 1, x = rx - s * 0.9 + (i / (n - 1)) * s * 1.8 + q * h * 0.01, y0 = ry + s * 0.45 + q * (h * 0.4);
        g.moveTo(x, y0); g.lineTo(x - h * 0.004, y0 + h * 0.03);
      }
      g.stroke();
    },
    busy: function (w, h) { var s = Math.min(w, h) * 0.17; return [{ x: w * 0.36 - s * 1.3, y: h * 0.2 - s * 0.7, w: s * 2.6, h: s * 1.3 }, { x: w * 0.82 - h * 0.11, y: h * 0.64, w: h * 0.24, h: h * 0.16 }]; }
  };
  // --- meadow (animals, initial): a big floating island meadow with a pond, puffy trees and a pale fence
  function pondGeo(w, h) { return { px: w * 0.6, py: h * 0.64, rx: Math.min(w * 0.24, h * 0.46), ry: h * 0.12 }; }
  SCENE.meadow = {
    horizon: 0.36, sun: [0.86, 0.12], puddles: [[0.16, 0.86, 0.05]],
    front: function (g, w, h, M, R) {
      farCloud(g, R, w * 0.2, h * 0.3, w * 0.18, h * 0.08, '#FBF1E8'); farCloud(g, R, w * 0.85, h * 0.28, w * 0.15, h * 0.08, '#F1ECF6');
      var I = island(g, R, w * 0.5, h * 0.4, w * 0.96, h * 0.62);
      wash(g, function (t) { t.moveTo(w * 0.04, h * 0.44); t.quadraticCurveTo(w * 0.5, h * 0.37, w * 0.96, h * 0.44); t.lineTo(w * 0.93, h * 0.8); t.quadraticCurveTo(w * 0.5, h * 0.86, w * 0.07, h * 0.8); t.closePath(); }, WC.lawn, 0.85, R, { pen: 1, penA: 0.25 });
      puffTree(g, R, w * 0.1, h * 0.52, h * 0.4, M.wind ? 1 : 0.1);
      puffTree(g, R, w * 0.9, h * 0.47, h * 0.3, M.wind ? 1 : 0);
      railFence(g, R, w * 0.18, w * 0.82, h * 0.47, h * 0.08, h * 0.15);
      var P0 = pondGeo(w, h), px = P0.px, py = P0.py, rx = P0.rx, ry = P0.ry;
      wash(g, wobEll(R, px, py + ry * 0.15, rx * 1.08, ry * 1.2, 0.04, 22), WC.lawnD, 0.7, R);
      var pond = wobEll(R, px, py, rx, ry, 0.03, 22);
      wash(g, pond, WC.water, 0.95, R, { pen: 1.2, penA: 0.35 });
      g.save(); g.beginPath(); pond(g); g.clip();
      var wg = g.createLinearGradient(0, py - ry, 0, py + ry); wg.addColorStop(0, 'rgba(255,255,255,0.35)'); wg.addColorStop(1, rgba(WC.waterD, 0.6));
      g.fillStyle = wg; g.fillRect(px - rx, py - ry, rx * 2, ry * 2);
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.lineCap = 'round';
      for (var i = 0; i < 3; i++) { var lx = px - rx * 0.5 + R() * rx, ly = py - ry * 0.4 + i * ry * 0.3; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + rx * 0.25, ly); g.stroke(); }
      g.restore();
      [[-0.5, 0.2, 0.06], [0.4, -0.3, 0.05], [0.55, 0.35, 0.055]].forEach(function (q) {
        var lx = px + q[0] * rx, ly = py + q[1] * ry, lr = h * q[2];
        wash(g, function (t) { t.moveTo(lx, ly); t.ellipse(lx, ly, lr, lr * 0.42, 0, 0.35, TAU - 0.15); t.closePath(); }, WC.leafD, 0.9, R, { j: 0.8, pen: 0.9, penA: 0.3 });
      });
      flowerDabs(g, R, w * 0.08, h * 0.6, w * 0.38, h * 0.78, 12, h * 0.013, [WC.butter, '#FFFFFF', WC.lilac, WC.rose]);
      grassTufts(g, R, w, h * 0.52, h * 0.8, 14, h * 0.03);
      // soft clouds hugging the island's lower corners
      cloudWash(g, R, w * 0.06, h * 0.9, w * 0.14, h * 0.09, 9); cloudWash(g, R, w * 0.95, h * 0.88, w * 0.13, h * 0.1, 9);
      cloudWash(g, R, w * 0.3, h * 0.99, w * 0.12, h * 0.06, 8, { penA: 0.4 }); cloudWash(g, R, w * 0.72, h * 1.0, w * 0.12, h * 0.06, 8, { penA: 0.4 });
    },
    live: function (g, w, h, t, al, M) {   // a few soft rings on the pond
      var P0 = pondGeo(w, h);
      for (var i = 0; i < (M.rain ? 6 : 3); i++) {
        var q = t * (M.rain ? 0.9 : 0.35) * (1 + al) + i * 0.37, p = q - Math.floor(q), hs = hashS('p' + i + ':' + Math.floor(q));
        var x = P0.px + ((hs % 1000) / 1000 - 0.5) * P0.rx * 1.3, y = P0.py + (((hs >>> 10) % 1000) / 1000 - 0.5) * P0.ry * 1.1;
        g.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 1.6; g.beginPath(); ell(g, x, y, 3 + p * h * 0.05, 1 + p * h * 0.012, 0); g.stroke();
      }
    },
    busy: function (w, h) { return [{ x: 0, y: h * 0.12, w: w * 0.18, h: h * 0.4 }, { x: w * 0.82, y: h * 0.2, w: w * 0.18, h: h * 0.28 }]; }
  };
  // --- hill (size): a floating island hill with a big tree and a swing, a tiny far island
  function swingGeo(w, h) { var tx = w * 0.42, by = h * 0.38, H = h * 0.34; return { tx: tx, by: by, H: H, bx: tx + H * 0.3, bY: by - H * 0.52, len: H * 0.48 }; }
  SCENE.hill = {
    horizon: 0.6, sun: [0.86, 0.14], puddles: [[0.36, 0.66, 0.05]],
    front: function (g, w, h, M, R) {
      farCloud(g, R, w * 0.82, h * 0.6, w * 0.2, h * 0.12, '#FBF1E8');
      // the tiny far island (right)
      var I2 = island(g, R, w * 0.82, h * 0.3, w * 0.14, h * 0.14);
      puffTree(g, R, w * 0.83, I2.ty + I2.gh * 0.3, h * 0.12, 0, false);
      // the hill island: a big grassy hump with a rocky underside
      var cx = w * 0.4, iw = w * 0.66, ty = h * 0.42;
      wash(g, wobPoly(R, [[cx - iw * 0.48, ty + h * 0.2], [cx + iw * 0.48, ty + h * 0.2], [cx + iw * 0.2, ty + h * 0.42], [cx + iw * 0.04, ty + h * 0.55], [cx - iw * 0.14, ty + h * 0.44], [cx - iw * 0.34, ty + h * 0.32]], 2, 18), WC.rock, 0.95, R, { pen: 1.1, penA: 0.3 });
      wash(g, wobPoly(R, [[cx - iw * 0.2, ty + h * 0.24], [cx + iw * 0.26, ty + h * 0.24], [cx + iw * 0.04, ty + h * 0.48]], 1.5), WC.rockD, 0.6, R, { j: 1 });
      pen(g, 1.4, 0.4); g.strokeStyle = rgba(WC.root, 0.9);
      [[-0.2, 0.36], [0.08, 0.5], [0.18, 0.42]].forEach(function (q) { var rx = cx + q[0] * iw, ry = ty + q[1] * h; g.beginPath(); g.moveTo(rx, ry); g.quadraticCurveTo(rx + h * 0.02, ry + h * 0.05, rx - h * 0.01, ry + h * 0.09); g.stroke(); });
      wash(g, function (t) { t.moveTo(cx - iw * 0.5, ty + h * 0.21); t.bezierCurveTo(cx - iw * 0.4, ty - h * 0.02, cx - iw * 0.12, ty - h * 0.07, cx + iw * 0.04, ty - h * 0.06); t.bezierCurveTo(cx + iw * 0.24, ty - h * 0.05, cx + iw * 0.42, ty + h * 0.06, cx + iw * 0.5, ty + h * 0.21); t.quadraticCurveTo(cx, ty + h * 0.27, cx - iw * 0.5, ty + h * 0.21); t.closePath(); }, WC.isle, 0.95, R, { pen: 1.1, penA: 0.32 });
      wash(g, function (t) { t.moveTo(cx - iw * 0.46, ty + h * 0.2); t.quadraticCurveTo(cx, ty + h * 0.27, cx + iw * 0.46, ty + h * 0.2); t.quadraticCurveTo(cx, ty + h * 0.2, cx - iw * 0.46, ty + h * 0.2); t.closePath(); }, WC.isleD, 0.7, R, { j: 0.6 });
      // the big swing tree on top (its swing is live) + a branch reaching right
      var S = swingGeo(w, h);
      wash(g, function (t) { t.moveTo(S.tx + S.H * 0.02, S.by - S.H * 0.4); t.quadraticCurveTo(S.tx + S.H * 0.2, S.by - S.H * 0.48, S.bx + S.H * 0.08, S.bY); t.lineTo(S.bx + S.H * 0.06, S.bY + S.H * 0.04); t.quadraticCurveTo(S.tx + S.H * 0.2, S.by - S.H * 0.42, S.tx + S.H * 0.03, S.by - S.H * 0.33); t.closePath(); }, WC.trunk, 0.95, R, { pen: 0.9, penA: 0.35 });
      puffTree(g, R, S.tx, S.by, S.H * 1.05, M.wind ? 0.8 : 0);
      flowerDabs(g, R, cx - iw * 0.4, ty + h * 0.06, cx + iw * 0.35, ty + h * 0.18, 10, h * 0.012, [WC.butter, '#FFFFFF', WC.lilac]);
      grassTufts(g, R, w * 0.6, ty, ty + h * 0.18, 6, h * 0.025);
      // clouds drifting below + the cloud floor
      cloudWash(g, R, w * 0.12, h * 0.72, w * 0.1, h * 0.05, 8, { penA: 0.4 });
      cloudFloor(g, R, w, h, h * 0.86, h * 0.07);
    },
    live: function (g, w, h, t, al, M) {   // the swing sways (wider when the picture comes alive / in the wind)
      var S = swingGeo(w, h), a = Math.sin(t * 1.6) * (0.08 + 0.22 * al + (M.wind ? 0.1 : 0)), L = S.len, sx = S.bx, sy = S.bY + S.H * 0.03, sw = S.H * 0.16;
      g.save(); g.translate(sx, sy); g.rotate(a);
      pen(g, 1.3, 0.6); g.beginPath(); g.moveTo(-sw / 2, 0); g.lineTo(-sw / 2, L); g.moveTo(sw / 2, 0); g.lineTo(sw / 2, L); g.stroke();
      g.fillStyle = rgba(WC.woodD, 0.95); g.fillRect(-sw * 0.62, L - 2, sw * 1.24, Math.max(3, h * 0.012)); pen(g, 1, 0.45); g.strokeRect(-sw * 0.62, L - 2, sw * 1.24, Math.max(3, h * 0.012));
      g.restore();
    },
    busy: function (w, h) { var S = swingGeo(w, h); return [{ x: S.tx - S.H * 0.4, y: S.by - S.H * 1.05, w: S.H * 0.95, h: S.H * 1.1 }]; }
  };
  // --- bridge (letters, numbers, sums): a pastel rainbow bridge arching between two cloud banks, bunting across the top
  SCENE.bridge = {
    horizon: 0.62, sun: [0.86, 0.22], puddles: [[0.12, 0.9, 0.05], [0.88, 0.92, 0.05]],
    front: function (g, w, h, M, R) {
      farCloud(g, R, w * 0.5, h * 0.62, w * 0.24, h * 0.1, '#F1ECF6');
      // the arch: six pale rainbow bands (desaturated), a cream deck rail on top
      var cx = w * 0.5, base = h * 0.8, rx = w * 0.4, ry = h * 0.44, bw = h * 0.022;
      WC.rainbow.forEach(function (c, i) {
        var r1 = rx - i * bw, r2 = ry - i * bw;
        wash(g, function (t) { t.ellipse(cx, base, r1, r2, 0, Math.PI, TAU); t.ellipse(cx, base, r1 - bw, r2 - bw, 0, TAU, Math.PI, true); t.closePath(); }, c, 0.95, R, { j: 0.6, edge: 0.6 });
      });
      pen(g, 1.2, 0.35); g.beginPath(); g.ellipse(cx, base, rx, ry, 0, Math.PI, TAU); g.stroke(); g.beginPath(); g.ellipse(cx, base, rx - 6 * bw, ry - 6 * bw, 0, Math.PI, TAU); g.stroke();
      // the railing: little posts along the top of the arch and a soft rail
      pen(g, Math.max(1.4, h * 0.005), 0.45); g.strokeStyle = rgba(WC.woodD, 0.95);
      for (var k = 1; k < 12; k++) { var a = Math.PI + k / 12 * Math.PI, x = cx + Math.cos(a) * rx, y = base + Math.sin(a) * ry; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h * 0.05); g.stroke(); }
      g.beginPath(); g.ellipse(cx, base - h * 0.05, rx, ry, 0, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
      // cloud banks at both feet + the cloud floor
      cloudFloor(g, R, w, h, h * 0.82, h * 0.08);
      cloudWash(g, R, w * 0.1, h * 0.8, w * 0.13, h * 0.09, 9); cloudWash(g, R, w * 0.9, h * 0.8, w * 0.13, h * 0.09, 9);
      puffTree(g, R, w * 0.06, h * 0.76, h * 0.22, M.wind ? 1 : 0); puffTree(g, R, w * 0.95, h * 0.76, h * 0.18, M.wind ? 1 : 0.1);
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
  // --- fluffy cloud things drawn crisp (not watercolour): the board's cloud frame, the cloud pillar, the convoy's puffs, fluff
  var CL = { w: '#FFFFFF', s: '#DCD3E8', o: '#B7AECB', hl: '#FFFFFF' };
  /** a cloud made of overlapping circles [[x, y, r], …]: one soft outline round the union, a lilac shade lower-right, a white
   *  top-left body; o = { lw, base, shade, line, dx, dy (shade offset, px), k (body radius factor), alpha } */
  function puffs(ctx, C, o) {
    o = o || {};
    var lw = o.lw == null ? 2.4 : o.lw, dx = o.dx == null ? 2 : o.dx, dy = o.dy == null ? 3 : o.dy, k = o.k == null ? 0.9 : o.k, i;
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (lw > 0) { ctx.fillStyle = o.line || CL.o; ctx.beginPath(); for (i = 0; i < C.length; i++) circ(ctx, C[i][0], C[i][1], C[i][2] + lw); ctx.fill(); }
    ctx.fillStyle = o.shade || CL.s; ctx.beginPath(); for (i = 0; i < C.length; i++) circ(ctx, C[i][0], C[i][1], C[i][2]); ctx.fill();
    ctx.save(); ctx.beginPath(); for (i = 0; i < C.length; i++) circ(ctx, C[i][0], C[i][1], C[i][2]); ctx.clip();
    ctx.fillStyle = o.base || CL.w; ctx.beginPath(); for (i = 0; i < C.length; i++) circ(ctx, C[i][0] - dx, C[i][1] - dy, C[i][2] * k); ctx.fill();
    ctx.restore();
    if (o.hl !== false) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; for (i = 0; i < C.length; i += 2) { var c = C[i]; if (c[2] < 5) continue; ctx.beginPath(); ell(ctx, c[0] - c[2] * 0.38, c[1] - c[2] * 0.45, c[2] * 0.22, c[2] * 0.12, -0.5); ctx.fill(); } }
    ctx.restore();
  }
  /** circles round a rounded rect's centre line (inset from 0..w × 0..h by `off`, negative = outside), bump radius r */
  function ringCircles(w, h, off, r, step, seed) {
    var out = [], R = rnd(seed || 5), x0 = off, y0 = off, x1 = w - off, y1 = h - off;
    function side(ax, ay, bx, by) {
      var L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / step));
      for (var i = 0; i < n; i++) { var u = i / n; out.push([ax + (bx - ax) * u, ay + (by - ay) * u, r * (0.82 + R() * 0.3)]); }
    }
    side(x0, y0, x1, y0); side(x1, y0, x1, y1); side(x1, y1, x0, y1); side(x0, y1, x0, y0);
    return out;
  }
  var frameCache = {};
  var frameCvs = {}, frameCvOrder = [];
  function drawFrame(ctx, w, h, r, F) {   // cached as a bitmap per size + pixel scale (≈ 100 circles, 4 passes)
    if (canvasOK()) {
      var sc = pxScale(ctx, 2), P0 = Math.ceil(F * 1.3 + 12), key = Math.round(w) + 'x' + Math.round(h) + '|' + Math.round(F) + '|' + r + '|' + sc, cv = frameCvs[key];
      if (!cv) {
        cv = newCanvas((w + 2 * P0) * sc, (h + 2 * P0) * sc); var x = cv.getContext('2d');
        if (x) { x.setTransform(sc, 0, 0, sc, P0 * sc, P0 * sc); drawFrameVec(x, w, h, r, F); frameCvs[key] = cv; frameCvOrder.push(key); }
        while (frameCvOrder.length > 6) { var k0 = frameCvOrder.shift(); if (frameCvs[k0]) { frameCvs[k0].width = 0; delete frameCvs[k0]; } }
      }
      if (frameCvs[key]) { ctx.drawImage(cv, -P0, -P0, w + 2 * P0, h + 2 * P0); return; }
    }
    drawFrameVec(ctx, w, h, r, F);
  }
  function drawFrameVec(ctx, w, h, r, F) {
    // the fluffy scalloped white cloud border (the circles are cached per size), a soft drop shadow, an inner lilac line
    var key = Math.round(w) + 'x' + Math.round(h) + '|' + Math.round(F), C = frameCache[key];
    if (!C) { C = frameCache[key] = ringCircles(w, h, -F * 0.3, F * 0.72, F * 1.15, 7 + Math.round(w)); if (Object.keys(frameCache).length > 12) frameCache = {}; frameCache[key] = C; }
    ctx.save();
    ctx.fillStyle = 'rgba(120,108,150,0.16)'; ctx.beginPath(); C.forEach(function (c) { circ(ctx, c[0] + 4, c[1] + 9, c[2] + 2); }); ctx.fill();
    ctx.fillStyle = 'rgba(120,108,150,0.16)'; ctx.beginPath(); rrect(ctx, -F * 0.3 + 4, -F * 0.3 + 9, w + F * 0.6, h + F * 0.6, r + 6); ctx.fill();
    puffs(ctx, C, { lw: 2.4, dx: F * 0.08, dy: F * 0.12, k: 0.88, hl: true });
    // a white band under the paper edge so the scallops' inner halves never show through
    ctx.fillStyle = CL.w; ctx.beginPath(); rrect(ctx, -F * 0.42, -F * 0.42, w + F * 0.84, h + F * 0.84, r + F * 0.3); ctx.fill();
    ctx.strokeStyle = rgba(CL.s, 0.9); ctx.lineWidth = Math.max(2, F * 0.14); ctx.beginPath(); rrect(ctx, -F * 0.2, -F * 0.2, w + F * 0.4, h + F * 0.4, r + F * 0.15); ctx.stroke();
    ctx.restore();
  }
  /** the soft cloud pillar the picture board floats on (origin = board top-left; call BEFORE drawBoard): two stacked cloud
   *  puffs under the board, from behind its lower half down to the meadow (board.ground, board-local y, default 1.6 × h).
   *  The name is kept from the easel. */
  function drawEaselLegs(ctx, board) {
    if (!ctx || !board) return;
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var F = num(board.frame, 22), gy = num(board.ground, h * 1.6), top = h * 0.55; if (!(gy > top + 4)) return;
    var cx = w / 2, span = gy - top, pw = Math.max(40, Math.min(w * 0.2, 200));
    ctx.save(); ctx.lineJoin = 'round';
    // a soft lilac shadow on the meadow
    ctx.fillStyle = 'rgba(120,108,150,0.18)'; ctx.beginPath(); ell(ctx, cx + 6, gy + 2, pw * 1.05, pw * 0.13, 0); ctx.fill();
    // the column: a narrower cloud stem from the board down to the bottom puff
    var C = [], n = Math.max(2, Math.round(span / (pw * 0.32)));
    for (var i = 0; i <= n; i++) { var u = i / n, y = top + span * u * 0.75, ww = pw * (0.34 + 0.08 * Math.sin(u * 7)); C.push([cx - ww * 0.45, y, ww * 0.52], [cx + ww * 0.45, y + pw * 0.06, ww * 0.5]); }
    // the upper puff (just under the board) and the big bottom puff resting on the meadow
    var uy = h + F * 0.9 + Math.min(span * 0.12, pw * 0.2), by = gy - pw * 0.28;
    if (uy < by - pw * 0.3) { C.push([cx - pw * 0.42, uy, pw * 0.3], [cx, uy - pw * 0.08, pw * 0.36], [cx + pw * 0.42, uy + pw * 0.02, pw * 0.28]); }
    C.push([cx - pw * 0.72, by + pw * 0.08, pw * 0.26], [cx - pw * 0.34, by - pw * 0.06, pw * 0.36], [cx + pw * 0.08, by - pw * 0.12, pw * 0.4], [cx + pw * 0.5, by - pw * 0.02, pw * 0.34], [cx + pw * 0.82, by + pw * 0.1, pw * 0.22]);
    // keep every circle above the ground line (flat-ish bottom on the meadow)
    C = C.map(function (c) { var r = Math.min(c[2], Math.max(4, gy - c[1])); return [c[0], c[1], r]; });
    puffs(ctx, C, { lw: 2.4, dx: pw * 0.04, dy: pw * 0.06, k: 0.88 });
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
    // the paper sits a little deeper than the cloud frame
    ctx.strokeStyle = 'rgba(120,108,150,0.16)'; ctx.lineWidth = 8; ctx.beginPath(); rrect(ctx, -3, -3, w + 6, h + 6, r + 3); ctx.stroke();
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
    gr.addColorStop(0, 'rgba(120,108,150,0)'); gr.addColorStop(1, 'rgba(120,108,150,' + a.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, x + w / 2, gy, w * 0.52, item * 0.16, 0); ctx.fill();
    (tray.spots || []).forEach(function (s) {
      var sx = num(s.x, 0);
      var rg = ctx.createRadialGradient(sx, gy - 2, 0, sx, gy - 2, item * 0.42);
      rg.addColorStop(0, 'rgba(110,98,140,' + (a * 1.4).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(110,98,140,0)');
      ctx.fillStyle = rg; ctx.save(); ctx.translate(sx, gy - 2); ctx.scale(1, 0.22); ctx.translate(-sx, -(gy - 2));
      ctx.beginPath(); circ(ctx, sx, gy - 2, item * 0.42); ctx.fill(); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================= BALLOON TUG + CLOUD PUFFS (DESIGN §C.3 / §C.5)
  // drawTrain(ctx, line, season, t) draws one whole convoy of `w.lines[i]` in WORLD px (no transform needed), BEHIND the pieces:
  //   line = { x0, x1, y, groundY, ox, bob, wheelA, wagons: [{x0, x1}], tractor: {x, y, w, h, dir}, a, item?, vx?, row? }
  // Coordinate assumptions (the contract with world.js, names kept from the hay wagon train):
  //   • wagons[i].x0 / x1 = the CURRENT left / right ends of that cloud puff, already including the drive offset `ox`
  //     (`ox` is only read as a fallback when `wagons` is missing: then one puff x0 + ox … x1 + ox).
  //   • tractor = { x: LEFT edge, y: TOP edge, w, h } of the balloon tug box, CURRENT (incl. ox); the wicker basket's bottom sits
  //     on y + h (≈ groundY); the envelope rises above the box by ≤ 0.65 × item. dir: +1 (default) faces right, −1 mirrored.
  //     Missing h → 0.92·w. Missing tractor → none drawn.
  //   • y = the puff top (the fluff level the pieces stand in); groundY = the puff bottom. Nothing touches the ground: the
  //     puffs FLOAT above the sky lane, so bob (px, + = down) moves EVERYTHING (puffs, rope, balloon) — no wheels.
  //   • wheelA (rad) = drift phase (distance / 40): the scallops of the puffs wobble with it; the balloon sways a little.
  //   • a (0..1) fades the whole convoy (globalAlpha); item (px) = the piece size, else tractor.w / 0.95, else 112;
  //     vx (px/s) makes the burner flame puff while the convoy drifts in / away.
  // Geometry (S = item): the fluff heaps up to ≈ 0.17·S ABOVE y (scalloped tops), the puff body runs y … groundY.
  // drawHayFront(ctx, x, y, w, hay, season, t) — cloud fluff tufts IN FRONT of a standing piece's bottom: x = the piece's base
  // centre x, y = the puff top (incl. bob), w = the piece width (pieceBox w). The tufts cover x ± 0.55·w, from y − 0.17·w (tops,
  // more with `hay`) down to y + 0.1·w: a piece whose bottom edge sits at ≤ y + 0.08·w looks planted in the cloud.
  var BAL = { cream: '#FBF3E4', creamD: '#E9DCC8', peach: '#F4C7A6', peachD: '#DDA684', line: '#B88E74', basket: '#C9A273', basketD: '#9C7A50', rope: '#A98B6A' };
  function wetC(hex, wet) { return wet ? mix(hex, '#7E86A0', 0.18) : hex; }
  function puffCircles(x0, x1, top, bot, S, wa, t, seed) {
    var L = x1 - x0, R = rnd(seed), C = [], D = Math.max(6, bot - top), i, u, wob;
    var rt = Math.max(5, Math.min(S * 0.2, L * 0.3)), nt = Math.max(2, Math.round((L - rt) / (rt * 1.45)));
    for (i = 0; i <= nt; i++) {   // the big scalloped top row (the fluff the pieces stand in)
      u = i / nt; wob = 1 + 0.07 * Math.sin(wa * 1.3 + i * 1.7 + seed) + 0.03 * Math.sin(t * 1.4 + i * 2.1);
      var edge = Math.min(1, Math.sin(Math.max(0.05, Math.min(0.95, u)) * Math.PI) * 2.2);
      C.push([x0 + rt * 0.85 + (L - rt * 1.7) * u, top + rt * (0.75 - 0.4 * edge) + (R() - 0.5) * rt * 0.15, rt * (0.8 + 0.2 * edge + (R() - 0.5) * 0.12) * wob]);
    }
    var rb = Math.max(4, Math.min(S * 0.18, D * 0.44)), nb = Math.max(2, Math.round((L - rb) / (rb * 1.6)));
    for (i = 0; i <= nb; i++) {   // the rounded, bumpy underside
      u = i / nb; wob = 1 + 0.06 * Math.sin(wa * 1.1 + i * 2.3 + seed * 0.7);
      C.push([x0 + rb * 1.1 + (L - rb * 2.2) * u, bot - rb * 0.95, rb * (0.9 + 0.2 * R()) * wob]);
    }
    var mid = top + D * 0.5, re = Math.max(5, Math.min(D * 0.58, S * 0.26));
    C.push([x0 + re * 0.95, mid, re * (1 + 0.05 * Math.sin(wa + seed))], [x1 - re * 0.95, mid, re * (1 + 0.05 * Math.cos(wa + seed))]);   // the round ends
    var nm = Math.max(1, Math.round(L / (D * 0.9)));
    for (i = 1; i < nm; i++) C.push([x0 + L * i / nm, mid, D * 0.55]);   // filling the body
    return C;
  }
  function drawPuff(ctx, x0, x1, top, bot, S, wa, t, seed, wet) {
    if (!(x1 - x0 > 4)) return;
    puffs(ctx, puffCircles(x0, x1, top, bot, S, wa, t, seed), { lw: Math.max(1.6, S * 0.02), base: wetC(CL.w, wet), shade: wetC(CL.s, wet), line: wetC(CL.o, wet), dx: S * 0.02, dy: S * 0.035, k: 0.88 });
    if (wet) for (var i = 0; i < Math.round((x1 - x0) / 30); i++) dot(ctx, x0 + 10 + ((i * 37) % Math.max(1, x1 - x0 - 20)), bot - (bot - top) * (0.25 + (i % 2) * 0.25), 1.4, 'rgba(169,216,242,0.9)');
  }
  function drawBalloonBox(ctx, tr, bob, wa, wet, t, puff) {
    var w = num(tr.w, 0); if (!(w > 4)) return null;
    var h = num(tr.h, w * 0.92); if (!(h > 4)) h = w * 0.92;
    var k = Math.min(w / 100, h / 92), x = num(tr.x, 0), yb = num(tr.y, 0) + h, dir = tr.dir === -1 || tr.dir < 0 ? -1 : 1;
    var C = function (c) { return wetC(c, wet); }, lw = 2.6, bb = bob / k;
    ctx.save();
    ctx.translate(x + w / 2, yb); ctx.scale(dir * k, k); ctx.translate(-50, 0);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.translate(0, bb);
    var sway = Math.sin(t * 1.3 + 0.7) * 0.025 + Math.sin(wa * 0.5) * 0.015;
    // the basket (wicker, a darker rim), a little sandbag
    ctx.fillStyle = C('#D9C7A6'); ctx.strokeStyle = C(BAL.basketD); ctx.lineWidth = lw * 0.7; ctx.beginPath(); rrect(ctx, 22, -24, 8, 11, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C(BAL.basket); ctx.strokeStyle = C(BAL.basketD); ctx.lineWidth = lw;
    ctx.beginPath(); rpoly(ctx, [[27, -40], [73, -40], [69, -3], [31, -3]], [3, 3, 7, 7]); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); rpoly(ctx, [[27, -40], [73, -40], [69, -3], [31, -3]], [3, 3, 7, 7]); ctx.clip();
    ctx.strokeStyle = rgba(C(BAL.basketD), 0.5); ctx.lineWidth = 1.4; ctx.beginPath();
    for (var yy = -32; yy < 0; yy += 7) { ctx.moveTo(26, yy); ctx.lineTo(74, yy); }
    for (var xx = 30; xx < 74; xx += 6) { var o = (Math.round(xx / 6) % 2) * 3.5; for (yy = -36 + o; yy < 0; yy += 7) { ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 3.5); } }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(28, -38, 18, 34);
    ctx.restore();
    ctx.fillStyle = C('#B08A5E'); ctx.strokeStyle = C(BAL.basketD); ctx.lineWidth = lw * 0.8; ctx.beginPath(); rrect(ctx, 24, -45, 52, 8, 4); ctx.fill(); ctx.stroke();
    // the envelope (sways about the basket rim) + its ropes
    ctx.save(); ctx.translate(50, -45); ctx.rotate(sway); ctx.translate(-50, 45);
    ctx.strokeStyle = C(BAL.rope); ctx.lineWidth = 1.8; ctx.beginPath();
    ctx.moveTo(28, -44); ctx.lineTo(38, -64); ctx.moveTo(72, -44); ctx.lineTo(62, -64); ctx.moveTo(42, -44); ctx.lineTo(45, -64); ctx.moveTo(58, -44); ctx.lineTo(55, -64); ctx.stroke();
    // the burner flame puff (bigger while drifting in / away)
    var fl = 0.55 + 0.45 * puff + 0.08 * Math.sin(t * 17) + 0.06 * Math.sin(t * 11.3);
    softDot(ctx, 50, -54, 12 + 8 * puff, '#FFE2A0', 0.55 + 0.3 * puff);
    ctx.save(); ctx.translate(50, -48); ctx.scale(fl, fl);
    ctx.fillStyle = '#FFC27A'; ctx.beginPath(); ctx.moveTo(0, -14); ctx.bezierCurveTo(6, -6, 6, 1, 0, 2); ctx.bezierCurveTo(-6, 1, -6, -6, 0, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF1C6'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.bezierCurveTo(3, -3, 3, 1, 0, 1.5); ctx.bezierCurveTo(-3, 1, -3, -3, 0, -8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = C('#8E8A96'); ctx.strokeStyle = C('#5E5A68'); ctx.lineWidth = 1.4; ctx.beginPath(); rrect(ctx, 44, -48, 12, 5, 2); ctx.fill(); ctx.stroke();
    var env = function (c) {
      c.moveTo(38, -64); c.bezierCurveTo(22, -78, 2, -96, 2, -118); c.bezierCurveTo(2, -146, 24, -166, 50, -166);
      c.bezierCurveTo(76, -166, 98, -146, 98, -118); c.bezierCurveTo(98, -96, 78, -78, 62, -64); c.closePath();
    };
    ctx.fillStyle = C(BAL.cream); ctx.beginPath(); env(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); env(ctx); ctx.clip();
    var gore = function (f) { return [[50, -170], [50 + f * 64, -132], [50 + f * 58, -92], [50 + f * 12, -62]]; };
    [[-0.62, -0.22], [0.22, 0.62]].forEach(function (pr) {
      var a = gore(pr[0]), b = gore(pr[1]);
      ctx.fillStyle = C(BAL.peach); ctx.beginPath(); ctx.moveTo(a[0][0], a[0][1]); ctx.bezierCurveTo(a[1][0], a[1][1], a[2][0], a[2][1], a[3][0], a[3][1]);
      ctx.lineTo(b[3][0], b[3][1]); ctx.bezierCurveTo(b[2][0], b[2][1], b[1][0], b[1][1], b[0][0], b[0][1]); ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = rgba(C(BAL.peachD), 0.35); ctx.beginPath(); ell(ctx, 74, -104, 34, 56, 0); ctx.fill();   // the shaded right side
    ctx.fillStyle = rgba(C(BAL.creamD), 0.5); ctx.beginPath(); ell(ctx, 50, -62, 40, 10, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, 24, -138, 7, 14, 0.5); ctx.fill();
    dot(ctx, 34, -152, 2.6, 'rgba(255,255,255,0.8)');
    ctx.strokeStyle = rgba(C(BAL.line), 0.45); ctx.lineWidth = 1.3; ctx.beginPath();
    [-0.62, -0.22, 0.22, 0.62].forEach(function (f) { var q = gore(f); ctx.moveTo(q[0][0], q[0][1]); ctx.bezierCurveTo(q[1][0], q[1][1], q[2][0], q[2][1], q[3][0], q[3][1]); });
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = C(BAL.line); ctx.lineWidth = lw; ctx.beginPath(); env(ctx); ctx.stroke();
    ctx.fillStyle = C(BAL.peach); ctx.strokeStyle = C(BAL.line); ctx.lineWidth = lw * 0.8; ctx.beginPath(); rrect(ctx, 37, -69, 26, 7, 3); ctx.fill(); ctx.stroke();   // the skirt band
    // the kind face on the envelope (blinks now and then)
    var blink = (t % 4.6) > 4.45;
    [[39, -118], [61, -118]].forEach(function (e) {
      if (blink) { ctx.strokeStyle = EYE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(e[0] - 4.5, e[1]); ctx.quadraticCurveTo(e[0], e[1] - 4, e[0] + 4.5, e[1]); ctx.stroke(); }
      else eye(ctx, e[0], e[1], 5, 0);
    });
    oval(ctx, 30, -106, 5, 3, 0, rgba(CHEEK, 0.85)); oval(ctx, 70, -106, 5, 3, 0, rgba(CHEEK, 0.85));
    smile(ctx, 50, -106, 7, 0.9, C('#7A5A4A'));
    ctx.restore();
    ctx.restore();
    // where the towing rope ties on (the basket's back side), in world px
    return { x: x + w / 2 + dir * k * (27 - 50), y: yb + bob - k * 26 };
  }
  function drawTrain(ctx, line, season, t) {
    if (!ctx || !line) return;
    var y = num(line.y, NaN); if (!isFinite(y)) return;
    var gy = num(line.groundY, y + 50), ox = num(line.ox, 0), bob = num(line.bob, 0), wa = num(line.wheelA, 0), tt = num(t, 0);
    var al = line.a == null ? 1 : clamp01(line.a); if (al <= 0.001) return;
    var tr = line.tractor && num(line.tractor.w, 0) > 4 ? line.tractor : null;
    var S = num(line.item, 0) > 4 ? num(line.item, 112) : tr ? num(tr.w, 106) / 0.95 : 112;
    var wet = moodIdx(season) === 2, row = Math.round(num(line.row, 0));
    var wg = (line.wagons && line.wagons.length ? line.wagons : [{ x0: num(line.x0, 0) + ox, x1: num(line.x1, 0) + ox }])
      .map(function (q) { return { x0: num(q && q.x0, 0), x1: num(q && q.x1, 0) }; }).filter(function (q) { return q.x1 - q.x0 > 4; })
      .sort(function (a, b) { return a.x0 - b.x0; });
    if (!wg.length && !tr) return;
    if (gy < y + 6) gy = y + 6;
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // one soft lilac shadow on the sky lane under the whole convoy (fainter when it floats higher)
    var sx0 = wg.length ? wg[0].x0 : num(tr.x, 0), sx1 = tr ? num(tr.x, 0) + num(tr.w, 0) : wg[wg.length - 1].x1;
    var sa = Math.max(0.05, Math.min(0.2, 0.14 + bob * 0.006)), shy = gy + S * 0.1;
    var sg = ctx.createLinearGradient(0, shy - 7, 0, shy + 7); sg.addColorStop(0, 'rgba(120,108,150,0)'); sg.addColorStop(0.5, 'rgba(120,108,150,' + sa.toFixed(3) + ')'); sg.addColorStop(1, 'rgba(120,108,150,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ell(ctx, (sx0 + sx1) / 2, shy, (sx1 - sx0) / 2 + 8, 7, 0); ctx.fill();
    var top = y + bob, bot = gy + bob, my = top + (bot - top) * 0.55;
    // the balloon tug first (its rope ties on to the last puff)
    var tie = tr ? drawBalloonBox(ctx, tr, bob, wa, wet, tt, clamp01(Math.abs(num(line.vx, 0)) / 300)) : null;
    if (tie && wg.length) {   // the towing rope, sagging a little and swinging with the drift
      var ax = wg[wg.length - 1].x1 - S * 0.04, ay = my, sag = S * 0.08 + Math.sin(wa * 0.8 + tt) * S * 0.02;
      ctx.strokeStyle = wetC(BAL.rope, wet); ctx.lineWidth = Math.max(2, S * 0.028);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + tie.x) / 2, Math.max(ay, tie.y) + sag, tie.x, tie.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(0.8, S * 0.008); ctx.stroke();
    }
    // little cloud wisps joining the puffs
    for (var i = 0; i + 1 < wg.length; i++) {
      var a0 = wg[i].x1, a1 = wg[i + 1].x0; if (a1 - a0 < 2) continue;
      var n = Math.max(1, Math.round((a1 - a0) / (S * 0.1))), C = [];
      for (var j = 0; j <= n; j++) C.push([a0 + (a1 - a0) * j / n, my + Math.sin(j * 1.9 + wa) * S * 0.015, S * (0.05 + 0.015 * Math.sin(j * 2.7 + tt))]);
      puffs(ctx, C, { lw: Math.max(1.2, S * 0.014), dx: 0.5, dy: 1, k: 0.85, hl: false, base: wetC(CL.w, wet), shade: wetC(CL.s, wet), line: wetC(CL.o, wet) });
    }
    wg.forEach(function (q, k) { drawPuff(ctx, q.x0, q.x1, top, bot, S, wa, tt, 101 + k * 17 + row * 53, wet); });
    ctx.restore();
  }
  /** cloud fluff tufts in front of a standing piece's bottom (see the block comment above) */
  function drawHayFront(ctx, x, y, w, hay, season, t, h) {
    if (!ctx) return;
    x = num(x, 0); y = num(y, 0); w = num(w, 112); if (!(w > 2)) return;
    var p = clamp01(hay), tt = num(t, 0), wet = moodIdx(season) === 2, hw = w * 0.55, n = 4, C = [], rw = Math.max(w, 90);
    h = num(h, 0); if (h > 2) rw = Math.min(rw, 1.1 * h);   // short, wide pieces get small tufts (Visual QA P1: ≥ 75 % of a piece stays visible)
    for (var i = 0; i < n; i++) {
      var u = i / (n - 1), edge = Math.sin((0.15 + 0.7 * u) * Math.PI), wob = 1 + 0.06 * Math.sin(tt * 1.7 + i * 1.9);
      var r = rw * (0.09 + 0.04 * edge) * (1 + 0.25 * p) * wob;
      C.push([x - hw + r * 0.75 + (2 * hw - r * 1.5) * u, y + w * 0.08 - r * 0.55 - w * 0.02 * p + (i % 2) * w * 0.02, r]);
    }
    ctx.save();
    puffs(ctx, C, { lw: Math.max(1.4, w * 0.016), dx: w * 0.012, dy: w * 0.02, k: 0.9, hl: false, base: wetC(CL.w, wet), shade: wetC(CL.s, wet), line: wetC(CL.o, wet) });
    if (p > 0.02) {   // little fluff bits puffing out
      for (i = 0; i < 7; i++) {
        var an = -Math.PI * (0.12 + 0.76 * (i / 6)), d = w * (0.25 + 0.45 * (1 - p)) * (0.7 + 0.3 * ((i * 7) % 3)), bx = x + Math.cos(an) * d, by = y - w * 0.05 + Math.sin(an) * d * 0.7;
        puffs(ctx, [[bx, by, w * (0.025 + 0.012 * (i % 3)) * (0.6 + 0.4 * p)]], { lw: 1, dx: 0.4, dy: 0.6, hl: false, alpha: p });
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
    // cuff: Mumu's soft charcoal panda fur (a little lighter tuft on top)
    ctx.fillStyle = '#3B3946'; ctx.strokeStyle = '#2C2A35'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.07); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ell(ctx, -s * 0.08, s * 0.8, s * 0.12, s * 0.025, 0); ctx.fill();
    ctx.restore();
  }

  // ================================================================= CLOUD LAND finale bits: bamboo patch, giant bamboo shoot, seed, sky whale
  var BAM = { b: '#9CC98A', d: '#7DAE6C', l: '#C8E4B8', o: '#5E8A50', node: '#7DAE6C', leaf: '#8FC27C', leafD: '#5E8A50', leafL: '#C4E2B0',
    shoot: '#D7E7B0', shootD: '#AFC688', shootL: '#EEF5D6', shootO: '#8AA466', tip: '#B9D58C', blossom: '#F7D6DE', blossomD: '#D9A3B2' };
  function ease(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function backOut(v) { v = clamp01(v); var s = 1.9; v -= 1; return 1 + v * v * ((s + 1) * v + s); }
  function leafPath(t, x, y, L, a, wd) {   // a pointed leaf from (x, y) of length L at angle a
    var ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L, nx = -Math.sin(a) * L * wd, ny = Math.cos(a) * L * wd;
    var mx = (x + ex) / 2, my = (y + ey) / 2;
    t.moveTo(x, y); t.quadraticCurveTo(mx + nx, my + ny, ex, ey); t.quadraticCurveTo(mx - nx, my - ny, x, y); t.closePath();
  }
  /** a long slim bamboo leaf (drawn from its stalk point); k = 0..1 unfold */
  function bambooLeaf(ctx, x, y, L, a, lw, k) {
    if (!(k > 0.02) || !(L > 0.5)) return;
    var LL = L * (0.3 + 0.7 * k), wd = 0.12 + 0.06 * k;
    ctx.fillStyle = BAM.leaf; ctx.strokeStyle = BAM.leafD; ctx.lineWidth = lw;
    ctx.beginPath(); leafPath(ctx, x, y, LL, a, wd); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(BAM.leafL, 0.9); ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * LL * 0.8, y + Math.sin(a) * LL * 0.8); ctx.stroke();
  }
  /** one bamboo stalk from (x, 0) up: nSeg segments of length segL each grown by e(i) 0..1(+overshoot); returns the top point */
  function bambooStalk(ctx, x, segL, wd, nSeg, e, lean, lw, col) {
    col = col || BAM;
    var y = 0, xx = x, pts = [];
    for (var i = 0; i < nSeg; i++) {
      var g = e(i); if (g <= 0.001) break;
      var L = segL * g, w2 = wd * (1 - i * 0.06) / 2, nx = xx + lean * L;
      var gr = ctx.createLinearGradient(xx - w2, 0, xx + w2, 0);
      gr.addColorStop(0, col.l); gr.addColorStop(0.35, col.b); gr.addColorStop(1, col.d);
      ctx.fillStyle = gr; ctx.strokeStyle = col.o; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(xx - w2, y); ctx.lineTo(nx - w2 * 0.96, y - L); ctx.lineTo(nx + w2 * 0.96, y - L); ctx.lineTo(xx + w2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      // the node ring at the top of the segment
      ctx.fillStyle = col.node || col.d; ctx.beginPath(); rrect(ctx, nx - w2 * 1.12, y - L - lw * 0.9, w2 * 2.24, lw * 1.8, lw * 0.9); ctx.fill();
      ctx.strokeStyle = col.o; ctx.lineWidth = lw * 0.7; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(0.8, w2 * 0.25); ctx.beginPath(); ctx.moveTo(xx - w2 * 0.45, y - L * 0.12); ctx.lineTo(nx - w2 * 0.45, y - L * 0.85); ctx.stroke();
      pts.push([nx, y - L]);
      xx = nx; y -= L;
    }
    return { x: xx, y: y, pts: pts };
  }
  /** a young bamboo shoot: a fat cone of overlapping cream-green sheaths; origin = its bottom centre, wd = base width, H height */
  function bambooShoot(ctx, wd, H, lw, k, face, happy) {
    if (!(H > 1)) return -H;
    var n = 4, C = { b: BAM.shoot, d: BAM.shootD, l: BAM.shootL, o: BAM.shootO };
    ctx.save(); ctx.lineJoin = 'round';
    var body = function (c) { c.moveTo(-wd / 2, 0); c.bezierCurveTo(-wd * 0.55, -H * 0.45, -wd * 0.22, -H * 0.85, 0, -H); c.bezierCurveTo(wd * 0.22, -H * 0.85, wd * 0.55, -H * 0.45, wd / 2, 0); c.quadraticCurveTo(0, H * 0.06, -wd / 2, 0); c.closePath(); };
    ctx.fillStyle = C.b; ctx.beginPath(); body(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip();
    ctx.fillStyle = mix(C.b, C.d, 0.4); ctx.beginPath(); ell(ctx, wd * 0.45, -H * 0.3, wd * 0.5, H * 0.7, 0); ctx.fill();
    // the overlapping sheaths: pointed leaves wrapping up the cone, alternating sides
    for (var i = 0; i < n; i++) {
      var yy = -H * (0.08 + i * 0.22), sw = wd * (0.62 - i * 0.12), sd = i % 2 ? 1 : -1;
      ctx.fillStyle = i % 2 ? C.l : mix(C.b, C.l, 0.4); ctx.strokeStyle = C.o; ctx.lineWidth = lw * 0.8;
      ctx.beginPath(); ctx.moveTo(-sd * sw * 0.9, yy + H * 0.06); ctx.quadraticCurveTo(-sd * sw * 0.2, yy - H * 0.04, sd * sw * 0.25, yy - H * 0.24); ctx.quadraticCurveTo(sd * sw * 0.55, yy - H * 0.06, sd * sw * 0.95, yy + H * 0.07); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(C.d, 0.5); ctx.lineWidth = lw * 0.5; ctx.beginPath(); ctx.moveTo(sd * sw * 0.2, yy - H * 0.18); ctx.lineTo(sd * sw * 0.05, yy + H * 0.04); ctx.stroke();
    }
    ctx.fillStyle = rgba('#FFFFFF', 0.55); ctx.beginPath(); ell(ctx, -wd * 0.2, -H * 0.5, wd * 0.06, H * 0.16, 0.15); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.o; ctx.lineWidth = lw; ctx.beginPath(); body(ctx); ctx.stroke();
    // the green tip
    ctx.fillStyle = BAM.tip; ctx.strokeStyle = BAM.o; ctx.lineWidth = lw * 0.8;
    ctx.beginPath(); ctx.moveTo(-wd * 0.08, -H * 0.9); ctx.quadraticCurveTo(0, -H * 1.12, wd * 0.12, -H * 1.08); ctx.quadraticCurveTo(wd * 0.06, -H * 0.94, wd * 0.08, -H * 0.88); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (face > 0.01) {
      var fy = -H * 0.32, fs = wd * 0.2;
      ctx.globalAlpha *= clamp01(face);
      eye(ctx, -fs * 1.05, fy - fs * 0.3, fs * 0.33, happy); eye(ctx, fs * 1.05, fy - fs * 0.3, fs * 0.33, happy);
      cheeks(ctx, -fs * 1.7, fs * 1.7, fy + fs * 0.25, fs * 0.3);
      smile(ctx, 0, fy + fs * 0.2, fs * 0.55, 0.9, C.o);
    }
    ctx.restore();
    return -H * 1.08;
  }
  /** a bamboo patch plant; origin = bottom centre (on the cloud), size = full height (px); kind 0 a tall bamboo cluster | 1 a
   *  stalk with a tiny pale pink blossom | 2 a short fat young shoot; color is ignored; grow 0..1: 0–0.22 a little sprout pops
   *  up, 0.15–0.8 the segments grow one by one with a springy overshoot, 0.7–1 two leaves unfold; > 1 (spring overshoot,
   *  ≤ 1.35) squash-and-stretch; t (s) a gentle sway */
  function drawFlower(ctx, size, kind, color, grow, t) {
    if (!ctx) return;
    var S = num(size, 60); if (!(S > 2)) return;
    var g = Math.max(0, Math.min(1.35, num(grow, 1))), tt = num(t, 0), k = Math.round(num(kind, 0));
    k = ((k % 3) + 3) % 3;
    if (g <= 0.001) return;
    var lw = Math.max(1, S * 0.022), sp = backOut(g / 0.22), sg = g > 1 ? 1 : clamp01((g - 0.15) / 0.65), lf = ease((g - 0.7) / 0.3);
    var over = g > 1 ? g - 1 : 0, sx = 1 + over * 0.7, sy = 1 - over * 0.5;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, S * 0.26 * Math.max(sp, 0.3), S * 0.035, 0, 'rgba(120,108,150,0.22)');
    ctx.rotate(Math.sin(tt * 1.6 + S) * 0.035 * Math.min(1, g));
    ctx.scale(sx, sy);
    // a little sprout (two baby leaves) that pops up first, and stays at the foot
    if (sp > 0.01) {
      var sh = S * 0.1 * Math.min(1.2, sp);
      ctx.strokeStyle = BAM.o; ctx.lineWidth = Math.max(1, S * 0.02); ctx.beginPath(); ctx.moveTo(S * 0.14, 0); ctx.lineTo(S * 0.14, -sh); ctx.stroke();
      bambooLeaf(ctx, S * 0.14, -sh, S * 0.1, -2.3, lw * 0.7, Math.min(1, sp)); bambooLeaf(ctx, S * 0.14, -sh, S * 0.09, -0.8, lw * 0.7, Math.min(1, sp));
    }
    // segment growth: segment i grows during its own slice of sg with a springy overshoot
    function seg(n) { return function (i) { var u = (sg * (n + 0.6) - i); return u <= 0 ? 0 : u >= 1.6 ? 1 : u < 1 ? backOut(u) : 1; }; }
    var sway = Math.sin(tt * 1.3 + k) * 0.04;
    if (k === 0) {   // tall cluster: three stalks of different heights, leaves at the tops
      [[-S * 0.08, 5, S * 0.2, -0.04, 0.95], [S * 0.1, 4, S * 0.2, 0.04, 0.8], [-S * 0.25, 3, S * 0.2, -0.08, 0.66]].forEach(function (q, j) {
        var top = bambooStalk(ctx, q[0], q[2] * q[4], S * 0.11, q[1], seg(q[1]), q[3] + sway * (j + 1) * 0.3, lw);
        if (top.pts.length >= 2 && lf > 0) { var p1 = top.pts[top.pts.length - 2]; bambooLeaf(ctx, p1[0], p1[1], S * 0.24, -0.5 - j * 0.2, lw * 0.8, lf); bambooLeaf(ctx, p1[0], p1[1], S * 0.2, -2.6 + j * 0.2, lw * 0.8, lf); }
        if (lf > 0) bambooLeaf(ctx, top.x, top.y, S * 0.18, -1.2 - j * 0.25, lw * 0.8, lf);
      });
    } else if (k === 1) {   // one stalk with a tiny pale pink blossom at the top
      var top = bambooStalk(ctx, 0, S * 0.21, S * 0.1, 4, seg(4), 0.02 + sway * 0.5, lw);
      if (top.pts.length >= 2 && lf > 0) { var p1 = top.pts[1]; bambooLeaf(ctx, p1[0], p1[1], S * 0.24, -0.45, lw * 0.8, lf); bambooLeaf(ctx, p1[0], p1[1], S * 0.22, -2.7, lw * 0.8, lf); }
      if (top.pts.length >= 4) {
        var bl = ease((g - 0.75) / 0.25);
        if (bl > 0.02) {
          ctx.save(); ctx.translate(top.x, top.y - S * 0.04 * bl); ctx.scale(bl, bl);
          for (var i = 0; i < 5; i++) { ctx.save(); ctx.rotate(i * TAU / 5 + tt * 0.2); ctx.fillStyle = BAM.blossom; ctx.strokeStyle = BAM.blossomD; ctx.lineWidth = lw * 0.6; ctx.beginPath(); petal(ctx, S * 0.07, S * 0.04); ctx.fill(); ctx.stroke(); ctx.restore(); }
          dot(ctx, 0, 0, S * 0.022, '#F2D27A');
          ctx.restore();
        }
      }
    } else {   // a short fat young shoot that swells up, two leaves at its foot
      var H = S * 0.55 * ease(sg) * (sg > 0 ? 1 : 0), W = S * 0.34 * (0.5 + 0.5 * ease(sg));
      if (lf > 0) { bambooLeaf(ctx, -W * 0.3, -S * 0.02, S * 0.26, -2.75, lw * 0.8, lf); bambooLeaf(ctx, W * 0.3, -S * 0.02, S * 0.24, -0.4, lw * 0.8, lf); }
      if (H > 1) bambooShoot(ctx, W, H, lw, 1, 0, 0);
    }
    ctx.restore();
  }
  function petal(ctx, L, wd) { ctx.moveTo(0, 0); ctx.quadraticCurveTo(wd, L * 0.45, 0, L); ctx.quadraticCurveTo(-wd, L * 0.45, 0, 0); ctx.closePath(); }

  /** the gold star ribbon: a pleated gold ring, a cream centre with a gold star, two ribbon tails; origin = centre, r = radius */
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
  /** the giant bamboo shoot (finale); origin = bottom centre (on the cloud), size = width (px); open 0..1: it swells in three
   *  wobbly pulses (0 → 0.6), at open ≥ 0.6 the gold star ribbon pops on (back-out), then a happy face; t (s) sway + sparkles.
   *  Height ≈ 1.25·size (tip); two tall bamboo stalks stand behind it (≤ 1.5·size); the face sits at ≈ −0.42·size, the
   *  ribbon on its upper-right shoulder (≈ +0.24, −0.8)·size. */
  function drawBloom(ctx, size, open, t) {
    if (!ctx) return;
    var W = num(size, 160); if (!(W > 2)) return;
    var a = clamp01(open), tt = num(t, 0), lw = Math.max(1.5, W * 0.012);
    var gp = clamp01(a / 0.6), base = 0.62 + 0.38 * ease(gp), pulse = Math.sin(gp * Math.PI * 3) * (1 - gp * 0.6) * 0.07;
    var sx = base * (1 + pulse), sy = base * (1 - pulse * 0.8);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    oval(ctx, 0, 0, W * 0.48 * sx, W * 0.05, 0, 'rgba(120,108,150,0.22)');
    ctx.rotate(Math.sin(tt * 1.4) * 0.02);
    // two tall grown-up stalks behind with leaves
    var one = function () { return 1; };
    [[-W * 0.36, 6, W * 0.24, -0.05], [W * 0.38, 5, W * 0.25, 0.05]].forEach(function (q, j) {
      ctx.save(); ctx.scale(1, 0.85 + 0.15 * ease(gp));
      var top = bambooStalk(ctx, q[0], q[2], W * 0.075, q[1], one, q[3] + Math.sin(tt * 1.2 + j) * 0.01, lw);
      top.pts.forEach(function (p, i) { if (i % 2 === 1) { bambooLeaf(ctx, p[0], p[1], W * 0.26, j ? -0.5 : -2.6, lw * 0.8, 1); bambooLeaf(ctx, p[0], p[1], W * 0.2, j ? -1.1 : -2.0, lw * 0.8, 1); } });
      ctx.restore();
    });
    // the giant shoot
    var face = ease((a - 0.3) / 0.3), happy = a > 0.92 ? 1 : 0;
    ctx.save(); ctx.scale(sx, sy);
    bambooShoot(ctx, W * 0.62, W * 1.15, lw / Math.max(0.5, sx), 1, face, happy);
    ctx.restore();
    // leaves at its foot
    bambooLeaf(ctx, -W * 0.22 * sx, -W * 0.02, W * 0.34, -2.85 + Math.sin(tt * 1.7) * 0.04, lw, 1);
    bambooLeaf(ctx, W * 0.22 * sx, -W * 0.02, W * 0.32, -0.3 + Math.sin(tt * 1.5 + 1) * 0.04, lw, 1);
    // the gold star ribbon pops on at open ≥ 0.6
    if (a >= 0.6) {
      var rk = backOut((a - 0.6) / 0.25), rr = W * 0.13 * rk;
      if (rr > 0.5) { ctx.save(); ctx.translate(W * 0.2 * sx, -W * 0.78 * sy); ctx.rotate(0.15 + Math.sin(tt * 2.2) * 0.04); rosette(ctx, rr, tt); ctx.restore(); }
      for (var i = 0; i < 5; i++) {   // twinkles around it
        var k = Math.sin(tt * 3 + i * 1.7); if (k < 0.4) continue;
        var an = i * TAU / 5 + 0.4, x = Math.cos(an) * W * 0.6, y = -W * 0.6 + Math.sin(an) * W * 0.5, s = W * 0.03 * (k - 0.3);
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.95, (k - 0.4) * 2).toFixed(3) + ')'; ctx.beginPath(); starPath(ctx, x, y, s * 1.6, s * 0.45); ctx.fill();
      }
    }
    ctx.restore();
  }
  /** a glowing green bamboo seed (origin = centre, radius r); its sparkle trail points to −x */
  function drawSeed(ctx, r, t) {
    if (!ctx) return;
    r = num(r, 10); if (!(r > 0.5)) return;
    var tt = num(t, 0);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    softDot(ctx, 0, 0, r * 3.2, '#E4F5B0', 0.6);
    softDot(ctx, 0, 0, r * 1.8, '#FFF6C8', 0.5);
    for (var i = 0; i < 6; i++) {
      var x = -r * (1.8 + i * 1.5), y = Math.sin(tt * 9 + i * 1.3) * r * 0.5, s = r * (0.75 - i * 0.1), a = 0.95 - i * 0.14;
      if (s <= 0.2 || a <= 0) continue;
      ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : '#E6F5A8', a); ctx.beginPath(); starPath(ctx, x, y, s, s * 0.3); ctx.fill();
    }
    ctx.save(); ctx.rotate(Math.PI / 2 + Math.sin(tt * 6) * 0.2);
    // a plump green grain with a little leaf sprouting from its tip
    var seed = function (c) { c.moveTo(0, -r * 1.15); c.bezierCurveTo(r * 0.9, -r * 0.85, r * 0.85, r * 0.95, 0, r * 1.05); c.bezierCurveTo(-r * 0.85, r * 0.95, -r * 0.9, -r * 0.85, 0, -r * 1.15); c.closePath(); };
    ctx.fillStyle = '#A8D68E'; ctx.strokeStyle = '#5E8A50'; ctx.lineWidth = Math.max(1, r * 0.15); ctx.beginPath(); seed(ctx); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); seed(ctx); ctx.clip(); ctx.fillStyle = '#86BC70'; ctx.beginPath(); ell(ctx, r * 0.45, r * 0.2, r * 0.6, r * 1.1, 0); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(94,138,80,0.6)'; ctx.lineWidth = Math.max(0.8, r * 0.1); ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.quadraticCurveTo(r * 0.15, 0, 0, r * 0.8); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ell(ctx, -r * 0.3, -r * 0.3, r * 0.14, r * 0.38, 0.2); ctx.fill();
    ctx.fillStyle = BAM.leaf; ctx.strokeStyle = BAM.leafD; ctx.lineWidth = Math.max(0.8, r * 0.1); ctx.beginPath(); leafPath(ctx, 0, -r * 1.1, r * 1.1, -Math.PI / 2 - 0.6, 0.28); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); starPath(ctx, r * 0.9, -r * 0.9, r * 0.7 * (0.6 + 0.4 * Math.sin(tt * 7)), r * 0.18); ctx.fill();
    ctx.restore();
  }

  // ================================================================= BABY SKY WHALE peeking out of a cloud pool (origin = pool surface centre)
  var WHALE = { b: '#AEB8D8', d: '#8E99BE', l: '#D3DAEE', o: '#6C76A0', belly: '#F4F1EA' };
  /** size = head width, a = 0..1 (0 hidden in the cloud pool … 1 fully up, flippers on the rim, a little spout on top) */
  function drawFish(ctx, size, a) {
    if (!ctx) return;
    var S = num(size, 60), v = clamp01(a); if (!(S > 1)) return;
    var R = S * 0.5, lw = Math.max(1.5, S * 0.035), cy = -R * 0.8 + (1 - v) * R * 2.1;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the cloud pool: a soft lilac shadow, a back rim of puffs and a darker hollow
    ctx.fillStyle = 'rgba(120,108,150,0.16)'; ctx.beginPath(); ell(ctx, 0, R * 0.42, S * 1.12, S * 0.18, 0); ctx.fill();
    var back = [], front = [], i;
    for (i = 0; i < 4; i++) { var u = i / 3; back.push([-S * 0.62 + u * S * 1.24, -R * 0.02 - Math.sin(u * Math.PI) * R * 0.1, S * (0.24 + 0.03 * Math.sin(i * 2.1))]); }
    puffs(ctx, back, { lw: Math.max(1.2, S * 0.02), dx: S * 0.015, dy: S * 0.025, hl: false });
    ctx.fillStyle = '#E3DCEC'; ctx.beginPath(); ell(ctx, 0, R * 0.12, S * 0.7, S * 0.15, 0); ctx.fill();
    ctx.fillStyle = 'rgba(169,216,242,0.45)'; ctx.beginPath(); ell(ctx, 0, R * 0.14, S * 0.58, S * 0.1, 0); ctx.fill();
    if (v > 0.001) {
      ctx.save(); ctx.beginPath(); ctx.rect(-S * 2, -S * 3, S * 4, S * 3 + R * 0.3); ctx.clip();
      ctx.translate(0, cy);
      var head = function (t) { t.moveTo(-R * 1.02, R * 0.3); t.bezierCurveTo(-R * 1.05, -R * 0.55, -R * 0.55, -R * 0.95, 0, -R * 0.95); t.bezierCurveTo(R * 0.6, -R * 0.95, R * 1.05, -R * 0.55, R * 1.02, R * 0.3); t.bezierCurveTo(R * 1.0, R * 1.2, -R * 1.0, R * 1.2, -R * 1.02, R * 0.3); t.closePath(); };
      ctx.fillStyle = WHALE.b; ctx.beginPath(); head(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); head(ctx); ctx.clip();
      ctx.fillStyle = WHALE.d; ctx.beginPath(); ell(ctx, R * 0.55, -R * 0.1, R * 0.7, R * 1.0, 0); ctx.fill();
      ctx.fillStyle = WHALE.b; ctx.beginPath(); ell(ctx, -R * 0.12, -R * 0.2, R * 0.92, R * 0.8, 0); ctx.fill();
      ctx.fillStyle = WHALE.belly; ctx.beginPath(); ell(ctx, 0, R * 0.55, R * 0.82, R * 0.42, 0); ctx.fill();
      ctx.fillStyle = rgba(WHALE.l, 0.8); ctx.beginPath(); ell(ctx, -R * 0.45, -R * 0.55, R * 0.22, R * 0.1, -0.5); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = WHALE.o; ctx.lineWidth = lw; ctx.beginPath(); head(ctx); ctx.stroke();
      dot(ctx, 0, -R * 0.82, R * 0.07, WHALE.o);   // the blowhole
      eye(ctx, -R * 0.4, -R * 0.22, R * 0.13, 0); eye(ctx, R * 0.4, -R * 0.22, R * 0.13, 0);
      cheeks(ctx, -R * 0.66, R * 0.66, R * 0.02, R * 0.15);
      smile(ctx, 0, R * 0.02, R * 0.2, 0.6, WHALE.o);
      ctx.restore();
      // the cloud pool's front rim (in front of the whale's chin) + little flippers resting on it
      if (v > 0.6) {
        var hk = ease((v - 0.6) / 0.4);
        [-1, 1].forEach(function (sg) {
          ctx.save(); ctx.translate(sg * R * 0.95, R * 0.02); ctx.rotate(sg * (0.5 - 0.2 * hk));
          ctx.fillStyle = WHALE.b; ctx.strokeStyle = WHALE.o; ctx.lineWidth = lw * 0.8;
          ctx.beginPath(); ell(ctx, sg * R * 0.12, 0, R * 0.26 * hk + 0.3, R * 0.12 * hk + 0.3, 0); ctx.fill(); ctx.stroke();
          ctx.restore();
        });
        // the little spout: a fountain of droplets from the blowhole
        var sy0 = cy - R * 0.9;
        for (i = 0; i < 5; i++) {
          var an = -Math.PI / 2 + (i - 2) * 0.35, d = R * (0.35 + 0.25 * hk) * (1 + (i % 2) * 0.25);
          ctx.fillStyle = rgba(i % 2 ? '#FFFFFF' : '#C9E6F8', 0.9 * hk); ctx.beginPath(); ell(ctx, Math.cos(an) * d, sy0 + Math.sin(an) * d, R * 0.07, R * 0.1, an + Math.PI / 2); ctx.fill();
        }
        ctx.strokeStyle = rgba('#C9E6F8', 0.9 * hk); ctx.lineWidth = Math.max(1.4, R * 0.08); ctx.beginPath(); ctx.moveTo(0, sy0); ctx.lineTo(0, sy0 - R * 0.35 * hk); ctx.stroke();
      }
    }
    for (i = 0; i < 4; i++) { var u2 = i / 3; front.push([-S * 0.68 + u2 * S * 1.36, R * 0.36 + Math.sin(u2 * Math.PI) * R * 0.05, S * (0.2 + 0.03 * Math.cos(i * 1.7))]); }
    puffs(ctx, front, { lw: Math.max(1.2, S * 0.02), dx: S * 0.01, dy: S * 0.03, k: 0.97, hl: false });
    ctx.restore();
  }


  function clearCache() {
    pcache = {}; pN = 0; bcache = {}; geomCache = {}; frameCache = {};
    Object.keys(frameCvs).forEach(function (k) { frameCvs[k].width = 0; }); frameCvs = {}; frameCvOrder = []; specCache = {}; eggCache = {}; dotsCache = {};
    Object.keys(layerCache).forEach(function (k) { freeLayer(layerCache[k]); }); layerCache = {}; layerOrder = [];
    Object.keys(boardCache).forEach(function (k) { boardCache[k].width = 0; }); boardCache = {}; boardOrder = [];
    Object.keys(spriteCache).forEach(function (k) { spriteCache[k].c.width = 0; }); spriteCache = {}; spriteOrder = [];
    measureCtx = null;
  }

  PC.PuzzleArt = {
    drawPiece: drawPiece, drawShadow: drawShadow, pieceBox: pieceBox, drawBoard: drawBoard, drawEaselLegs: drawEaselLegs, drawTray: drawTray,
    drawTrain: drawTrain, drawHayFront: drawHayFront, drawRope: drawRope, drawPost: drawPost, drawPeg: drawPeg, drawBloom: drawBloom, drawFlower: drawFlower, drawSeed: drawSeed,
    drawBubble: drawBubble, drawIcon: drawIcon, drawGhostHand: drawGhostHand, sceneBusy: sceneBusy, drawFish: drawFish, eggSpots: eggSpots,
    pal: pal, PALETTE: FALLBACK, FONT: FONT, OBJECTS: OBJECTS, SHAPES: SHAPES, ANIMALS: ANIMALS, SCENES: SCENES, SCENE_ALIAS: SCENE_ALIAS,
    thingKey: thingKey, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : this);
