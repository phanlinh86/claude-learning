/* Tibu's Lotus Pond Puzzle — LP.PuzzleArt (character artist B), DESIGN §E.1 / §E.2 / §E.3 / §E.5 / §E.8 / §3 / §4.2. Everything
 * here is drawn by code on a 2D canvas: chunky painted wooden puzzle pieces that stand on floating lotus leaves, calm gouache
 * jungle paintings in a carved teak frame on two bamboo poles in the shallows of a Vietnamese-flavoured jungle lotus pond.
 *
 *   drawPiece(ctx, thing, size, opt)   origin = piece CENTRE, size = the piece's longest side (px).
 *       thing = { kind: 'obj'|'shape'|'eggs'|'dots'|'animal'|'glyph', obj?, color?, shape?, n?, animal?, text? }
 *               (kind 'eggs' = MANGOES, the counting pieces; 'bunch' is kept as an alias of 'eggs')
 *       opt   = { glow 0..1 (gold halo), lift 0..1 (drop shadow below), dim 0..1, count -1|0..n (lit mangoes / dots: the
 *                 first `count` get a white ring), alive 0..1 (the "comes alive" pose), season 0..3, t (s, idle phase) }
 *       obj ∈ lantern, ball, drum, boat, kite, top, bucket, umbrella   (thing.color = answer colour = the body; details
 *             neutral cream / wood / grey: the lantern's ribs cream, caps + tassel wood …)
 *       animal ∈ parrot, duck, elephant, owl, tiger, butterfly, bee, turtle   (stickers, 6 px white border)
 *   drawShadow(ctx, thing, size, opt)  the empty slot: EXACTLY the piece's silhouette (same paths / same text drawing),
 *       styled per §3 (a warm cut-out in the painting, 4 px darker inner rim, inner bevel, dashed light outline 10/8).
 *       opt = { glow 0..1 (pulsing gold rim), alpha 0..1 }
 *   pieceBox(thing, size) → { w, h }   the visible bounding box; max(w, h) === size (the longest side is `size`).
 *   eggSpots(n, size) → [{ x, y, r, w, h, rot, x0, y0 }] mango centres (px, relative to the piece centre, counting order:
 *       top row left → right, then down), r = the mango's bounding radius, w/h/x0/y0 = its box incl. the outline — count fx.
 *   eggOutline(n, size) → [[{x, y}…] per mango] the mangoes' outline points (px, piece-centre relative, stroke not incl.)
 *   drawBoard(ctx, board, scene, season, opt)   origin = board top-left; board = { w, h, r, frame? }. A chunky carved TEAK
 *       frame OUTSIDE (#C99A68, dark #8E6A43, light #E8C79A; moss + tiny vine leaves on the corners, 4 lotus-bud corner pegs;
 *       thickness opt.frame || board.frame || 22), a calm gouache jungle painting on cream paper inside, clipped to the rounded
 *       rect. scene ∈ riverbank | temple | mangotree | waterfall | treehouse | vinewall (topic and older scene names map via
 *       SCENE_ALIAS). season = mood 0 spring, 1 summer, 2 autumn (rainy season), 3 winter (misty).
 *       opt = { shine 0..1, alive 0..1, t (s), frame, flip }
 *   drawEaselLegs(ctx, board)          origin = board top-left (call BEFORE drawBoard): two bamboo poles planted in the shallows
 *       (ripple rings at their feet), a bamboo rest bar under the frame, tied with vine; board = { w, h, frame?, ground?
 *       (board-local y of the water, default 1.6 × h) }.
 *   sceneBusy(scene, w, h, opt) → [{x, y, w, h}] busy scenery boxes (board-local) slots should avoid (opt.flip mirrors).
 *   drawTrain(ctx, line, season, t)    one pond row of w.lines[i] in world px: the MOSSY ROCK + REEDS at line.tractor (where a
 *       little stream trickles in) — drawn BEHIND the leaves / pieces; see the block comment at the pond-row section.
 *   drawLeaf(ctx, x, y, w, unfurl, sink, rock, season, t)   a floating lotus leaf, x/y = the leaf centre ON the water (incl.
 *       the bob), w = leaf width; unfurl 0 (a furled cone rising) … 1 (flat), sink 0..1 (1 = gone under), rock = tilt (rad).
 *       Winter: dew dots; autumn: a wet sheen. Render draws it after the water band and before the pieces (DESIGN §E.8).
 *   drawHayFront(ctx, x, y, w, hay, season, t)   ripple rings + droplets in front of a leaf's edge while hay 0..1 > 0
 *       (x = base centre, y = the leaf surface incl. bob, w = piece width); a no-op when hay = 0.
 *   drawTray(ctx, tray, season, opt)   a faint cool water shade along a tray row; tray = { x, y, w, h, spots? } in the
 *       CURRENT coordinates; opt = { item (px, default 112), ground (y px of the water line, default tray.y + tray.h), t }.
 *   drawRope / drawPost / drawPeg      REMOVED long ago — kept only as no-op stubs so old calls cannot crash.
 *   drawBloom(ctx, size, open, t)      the GIANT LOTUS, origin = BOTTOM CENTRE (on the water), size = width; open 0..1: the bud
 *       swells in three wobbly pulses (0 → 0.6), at open ≥ 0.6 the petals open and a gold star rises from the centre on a spring;
 *       two big leaves float at its foot; total height ≈ 1.4 × size.
 *   drawFlower(ctx, size, kind, color, grow, t)   a LOTUS-BANK flower, origin = BOTTOM CENTRE, size = full height (px);
 *       kind 0 a pink-blush lotus on its stalk, 1 a white water lily with a butter centre on its pad, 2 a reed + cattail clump
 *       with a tiny resting dragonfly (color is ignored); grow 0..1 (it pops up out of the water with a splash and a springy
 *       overshoot; > 1 overshoot = squash-and-stretch), t sway.
 *   drawSeed(ctx, r, t)                a glowing FIREFLY, origin = centre, r = body radius; it faces +x and its glow trail points
 *       to −x (rotate the ctx to the flight direction).
 *   drawFish(ctx, size, a)             a cute KOI head peeking out of the water, origin = the water surface centre, size = head
 *                                      width, a = 0..1 (0 hidden … 1 fully up, round "o" mouth, a ripple ring, little fins)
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
  var LP = G.LP = G.LP || {};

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
  var OBJECTS = ['lantern', 'ball', 'drum', 'boat', 'kite', 'top', 'bucket', 'umbrella'];   // DESIGN §E.2
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['parrot', 'duck', 'elephant', 'owl', 'tiger', 'butterfly', 'bee', 'turtle'];   // = content.js LP.ANIMALS
  var SCENES = ['riverbank', 'temple', 'mangotree', 'waterfall', 'treehouse', 'vinewall'];
  // topic names, the toy-room scene names and every older scene name (cloud land / farm / garden / town forks) → pond paintings
  var SCENE_ALIAS = {
    colors: 'riverbank', shapes: 'temple', count: 'mangotree', animals: 'waterfall', initial: 'waterfall', size: 'treehouse',
    letters: 'vinewall', lower: 'vinewall', add: 'vinewall', sub: 'vinewall', oddeven: 'vinewall',
    playroom: 'riverbank', blockcastle: 'temple', teaparty: 'mangotree', playmat: 'waterfall', dollhouse: 'treehouse', abcwall: 'vinewall',
    castle: 'riverbank', village: 'temple', raingarden: 'mangotree', meadow: 'waterfall', hill: 'treehouse', bridge: 'vinewall',
    yard: 'riverbank', barn: 'temple', henhouse: 'mangotree', field: 'treehouse', fence: 'vinewall',
    beds: 'riverbank', street: 'riverbank', cove: 'riverbank', shed: 'temple', sails: 'temple', orchard: 'mangotree', balloons: 'mangotree', cave: 'mangotree',
    pond: 'waterfall', park: 'waterfall', lagoon: 'waterfall', lawn: 'treehouse', shore: 'treehouse', deck: 'vinewall'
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
    var P = LP.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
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


  // ================================================================= OBJECTS (thing.color) — the things Tibu brought to the pond (DESIGN §E.2)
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

  // --- lantern: a round Vietnamese paper lantern (đèn lồng) hanging from a little ring: body = answer colour with cream ribs,
  //     wooden top and bottom caps, a cream tassel (DESIGN §E.2)
  var lanHook = function (t) { t.moveTo(0, -38); t.lineTo(0, -45); t.arc(0, -50, 5, Math.PI / 2, Math.PI / 2 + TAU); };
  var lanTop = function (t) { rpoly(t, [[-11, -43], [11, -43], [16, -33], [-16, -33]], [2, 2, 2.5, 2.5]); };
  var lanBody = function (t) {
    t.moveTo(-15, -34); t.bezierCurveTo(-47, -28, -49, 22, -14, 29); t.lineTo(14, 29);
    t.bezierCurveTo(49, 22, 47, -28, 15, -34); t.closePath();
  };
  var lanBot = function (t) { rpoly(t, [[-14, 28], [14, 28], [10, 37], [-10, 37]], [2.5, 2.5, 2, 2]); };
  var lanCord = function (t) { t.moveTo(0, 36); t.lineTo(0, 42); };
  var lanKnot = function (t) { circ(t, 0, 42, 4.2); };
  var lanTassel = function (t) { rpoly(t, [[-4.5, 44], [4.5, 44], [9, 59], [-9, 59]], [2, 2, 3.5, 3.5]); };
  var TASSEL = { base: '#F3E3C3', dark: '#B89B72', light: '#FFF6E4' };
  // --- ball: a play ball (answer colour) with ONE curved cream band and a shine
  var ballB = function (t) { circ(t, 0, 0, 48); };
  // --- drum: a little drum (side = answer colour, cream skin, cream zig-zag cord), two drumsticks crossed on top
  var drumBody = function (t) {
    t.moveTo(-40, -12); t.lineTo(-40, 28); t.ellipse(0, 28, 40, 11, 0, Math.PI, 0, true);
    t.lineTo(40, -12); t.ellipse(0, -12, 40, 11, 0, 0, Math.PI, true); t.closePath();
  };
  var drumStickA = function (t) { t.moveTo(-30, -50); t.lineTo(10, -17); };
  var drumStickB = function (t) { t.moveTo(30, -50); t.lineTo(-10, -17); };
  var drumTips = function (t) { circ(t, -31, -51, 6.5); circ(t, 31, -51, 6.5); };
  // --- boat: a little sailboat (hull = answer colour, cream sails, a wooden mast, a little pennant)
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
  // --- umbrella: a small umbrella, a scalloped dome canopy (answer colour), a neutral wooden shaft with a J handle and a tip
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


  var OBJ = {
    lantern: { sil: [sil(lanHook, 3.6), lanTop, lanBody, lanBot, sil(lanCord, 3), lanKnot, lanTassel], knob: [0, -21], draw: function (ctx, c, o) {
      var al = o.alive || 0, tt = o.t || 0;
      ctx.save(); rotAbout(ctx, 0, -50, al * Math.sin(tt * 2.4) * 0.09);
      ctx.lineCap = 'round';
      stroke(ctx, lanHook, N.wood.dark, 3.6); stroke(ctx, lanHook, N.wood.light, 1.5);
      if (al > 0.05) softDot(ctx, 0, -2, 58, mix(c.light, '#FFF6D8', 0.4), 0.55 * al * (0.75 + 0.25 * Math.sin(tt * 4)));
      cel(ctx, 'lan.body', lanBody, c, { s: 6, hl: false, inner: function (x) {
        // the paper glows a little from inside
        var gl = x.createRadialGradient(-6, -8, 2, 0, -2, 40);
        gl.addColorStop(0, rgba(mix(c.light, '#FFFFFF', 0.35), 0.8)); gl.addColorStop(1, rgba(c.light, 0));
        x.fillStyle = gl; x.fillRect(-50, -40, 100, 76);
        // darker paper under the caps
        oval(x, 0, -33, 20, 5, 0, rgba(c.dark, 0.3)); oval(x, 0, 29, 19, 5, 0, rgba(c.dark, 0.3));
        // cream ribs bowing out round the body
        x.lineCap = 'round';
        for (var i = -2; i <= 2; i++) {
          x.strokeStyle = rgba(lineOf(c), 0.35); x.lineWidth = 1.6; x.beginPath(); x.moveTo(i * 6.5 + 1.3, -33); x.quadraticCurveTo(i * 21 + 1.3, -2, i * 6.5 + 1.3, 29); x.stroke();
          x.strokeStyle = rgba(N.cream.base, 0.95); x.lineWidth = 2.6; x.beginPath(); x.moveTo(i * 6.5, -33); x.quadraticCurveTo(i * 21, -2, i * 6.5, 29); x.stroke();
        }
        x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); ell(x, -24, -12, 4.5, 11, 0.22); x.fill();
      } });
      cel(ctx, 'lan.top', lanTop, N.wood, { s: 1.6, hl: [-6, -40, 4, 1.2, 0], lw: 2.6 });
      cel(ctx, 'lan.bot', lanBot, N.wood, { s: 1.6, hl: false, lw: 2.6 });
      ctx.save(); rotAbout(ctx, 0, 37, -al * Math.sin(tt * 2.4 + 0.6) * 0.18);
      stroke(ctx, lanCord, N.wood.dark, 3);
      cel(ctx, 'lan.tas', lanTassel, TASSEL, { s: 1.8, hl: false, lw: 2.4, inner: function (x) {
        x.strokeStyle = rgba(TASSEL.dark, 0.6); x.lineWidth = 1.1; x.beginPath();
        for (var k = -2; k <= 2; k++) { x.moveTo(k * 1.6, 46); x.lineTo(k * 3.2, 58); } x.stroke();
      } });
      cel(ctx, 'lan.knot', lanKnot, N.woodL, { s: 1, hl: false, lw: 2.2 });
      ctx.restore();
      if (al > 0.3) tileFace(ctx, 0, 2, 16 * Math.min(1, al * 1.6), lineOf(c));
      ctx.restore();
      if (al > 0.05) for (var j = 0; j < 3; j++) { var ph = (tt * 0.9 + j / 3) % 1; twinkle(ctx, -40 + j * 40, -30 - ph * 20, 6 * Math.sin(ph * Math.PI) * al, al * Math.sin(ph * Math.PI)); }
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

  // ================================================================= MANGOES (kind 'eggs'): n separate ripe mangoes (counting, ages ≤ 4)
  // One mango = a plump golden mango (bounding radius BR = 26 design units) with a warm blush, a little brown stem and ONE
  // sage leaf, each gently tilted. Layouts: 1 · 2 side by side · 3 in a row · 4 = 2 + 2 · 5 = 2 · 1 · 2 (the dice five).
  // The SILHOUETTE IS the n separate mangoes (no plaque, DESIGN §E.2): every n has its own hole shape, and the hole shows n
  // separate mangoes. Every n uses the n = 5 scale (spec.ref), so a mango is the same size for every n (≈ 32 × 52 px box
  // at size 112) and the n = 5 piece fills the size box. Neighbouring mangoes are ≥ 6 px apart (real outlines, outline
  // incl. — eggOutline). Mangoes carry no extra knob (the leaf is the grip). (Internal names keep "egg": eggDef / eggSpots — kind 'eggs'.)
  var MANGO = { b: '#F2C35B', d: '#D9A23E', l: '#F9DE96', o: '#9C6B2A', blush: '#EFA06A', stem: '#8A5E36', stemD: '#5E3E22' };
  var MANGOC = C3(MANGO.b, MANGO.d, MANGO.l), MLEAF = C3('#9CC08E', '#6E9562', '#C4DDB8');
  var BR = 26;
  // [x, y] per mango, design units: COMPACT layouts (1 · 2 side by side · 3 in a row · 4 = 2 + 2 · 5 = the dice five) so the
  // mangoes are as big as the n = 5 piece allows; the REAL outlines (eggOutline, outline incl.) stay ≥ 6 px apart at 112.
  var EGG_L = {
    1: [[0, 0]],
    2: [[-21, 0], [21, 0]],
    3: [[-42, 0], [0, 0], [42, 0]],
    4: [[-21, -32], [21, -32], [-21, 32], [21, 32]],
    5: [[-40, -32], [40, -32], [0, 0], [-40, 32], [40, 32]]
  };
  var MTILT = [-0.3, -0.2, -0.24, -0.24, -0.24];   // every mango leans a little (a mango is a tilted kidney, not a round fruit)
  // one mango in its own frame (centre ox, oy), upright before the tilt: a long plump kidney (fuller right cheek, a softly
  // pointed "beak" low on the left), a little stem on top, one leaf to the upper right
  function mgBody(t, ox, oy) {
    t.moveTo(ox + 1, oy - 21); t.bezierCurveTo(ox + 13, oy - 22, ox + 19, oy - 9, ox + 17, oy + 5);
    t.bezierCurveTo(ox + 15, oy + 17, ox + 7, oy + 23, ox - 3, oy + 22); t.bezierCurveTo(ox - 9, oy + 21.5, ox - 12, oy + 18, ox - 13, oy + 14);
    t.bezierCurveTo(ox - 15, oy + 6, ox - 12, oy - 2, ox - 12, oy - 8); t.bezierCurveTo(ox - 12, oy - 17, ox - 7, oy - 21, ox + 1, oy - 21); t.closePath();
  }
  function mgStem(t, ox, oy) { rrect(t, ox - 1.4, oy - 26, 3.6, 7.5, 1.6); }
  function mgLeaf(t, ox, oy) { t.moveTo(ox + 1.5, oy - 23); t.quadraticCurveTo(ox + 8, oy - 33, ox + 19, oy - 27); t.quadraticCurveTo(ox + 10, oy - 18.5, ox + 1.5, oy - 23); t.closePath(); }
  var mgBodyL = function (t) { mgBody(t, 0, 0); }, mgStemL = function (t) { mgStem(t, 0, 0); }, mgLeafL = function (t) { mgLeaf(t, 0, 0); };
  var eggCache = {};
  function eggDef(n) {
    n = Math.max(1, Math.min(5, Math.round(num(n, 1))));
    if (eggCache[n]) return eggCache[n];
    var L = EGG_L[n], pts = [], sils = [], boxes = [];
    L.forEach(function (q, i) {
      var a = MTILT[i % MTILT.length];
      var at = function (f) { return rotB(function (t) { f(t, q[0], q[1]); }, a, q[0], q[1]); };
      var parts = [at(mgStem), at(mgLeaf), at(mgBody)], r = new Rec();
      parts.forEach(function (p) { p(r); });
      pts.push([q[0], q[1], a]); sils.push.apply(sils, parts);
      boxes.push({ x0: r.x0 - LW / 2, y0: r.y0 - LW / 2, x1: r.x1 + LW / 2, y1: r.y1 + LW / 2 });
    });
    return (eggCache[n] = { n: n, pts: pts, boxes: boxes, sil: sils });
  }
  function drawMango(ctx, q, o, i, lit) {
    var al = o.alive || 0, tt = o.t || 0;
    ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(q[2]);
    if (lit) {   // counted: a white sticker-like ring with a gold edge around this mango
      ctx.strokeStyle = 'rgba(214,150,20,0.95)'; ctx.lineWidth = 18; strokeP(ctx, P('mg.b', mgBodyL)); strokeP(ctx, P('mg.l', mgLeafL));
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 12; strokeP(ctx, P('mg.b', mgBodyL)); strokeP(ctx, P('mg.l', mgLeafL));
    }
    cel(ctx, 'mg.s', mgStemL, C3(MANGO.stem, MANGO.stemD, '#B88A5E'), { s: 1, hl: false, line: MANGO.stemD, lw: 2.2 });
    cel(ctx, 'mg.l', mgLeafL, MLEAF, { s: 1.6, hl: false, lw: 2.4, inner: function (g) {
      g.strokeStyle = rgba(MLEAF.dark, 0.8); g.lineWidth = 1.2; g.beginPath(); g.moveTo(3, -23.5); g.quadraticCurveTo(10, -26.5, 17, -26.5); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.moveTo(6, -27.5); g.quadraticCurveTo(10, -30, 13, -29.5); g.stroke();
    } });
    cel(ctx, 'mg.b', mgBodyL, MANGOC, { s: 4.2, hl: false, line: MANGO.o, inner: function (g) {
      // a warm blush on the sunny shoulder, a few tiny freckles, a soft shine
      var gn = g.createRadialGradient(2, -21, 1, 2, -21, 15); gn.addColorStop(0, 'rgba(178,190,98,0.75)'); gn.addColorStop(1, 'rgba(178,190,98,0)');
      g.fillStyle = gn; g.fillRect(-16, -26, 34, 24);
      var bl = g.createRadialGradient(9, 2, 1, 9, 2, 16); bl.addColorStop(0, rgba(MANGO.blush, 0.9)); bl.addColorStop(1, rgba(MANGO.blush, 0));
      g.fillStyle = bl; g.fillRect(-16, -16, 36, 40);
      [[-6, 10], [0, 16], [7, 12], [-8, 0], [11, -4]].forEach(function (p) { dot(g, p[0], p[1], 0.9, rgba(MANGO.o, 0.4)); });
      g.fillStyle = 'rgba(255,250,228,0.85)'; g.beginPath(); ell(g, -6, -6, 3.4, 8, 0.15); g.fill();
      dot(g, -4, -15, 1.6, 'rgba(255,255,255,0.8)');
    } });
    ctx.restore();
    if (al > 0.05) {   // a glint that runs from mango to mango
      var ph = (tt * 1.2 - i * 0.22) % 1; if (ph < 0) ph += 1;
      if (ph < 0.35) { var k = Math.sin(ph / 0.35 * Math.PI) * al; twinkle(ctx, q[0] - 7, q[1] - 8, 9 * k + 0.5, 0.95 * k); }
    }
  }
  function drawEggs(ctx, n, o) {
    var d = eggDef(n), cnt = o.count == null ? -1 : o.count, al = o.alive || 0, tt = o.t || 0;
    d.pts.forEach(function (q, i) {
      var hop = al * Math.max(0, Math.sin(tt * 6 - i * 0.7)) * 3, spin = al * Math.sin(tt * 3 - i) * 0.3;
      ctx.save(); ctx.translate(0, -hop); rotAbout(ctx, q[0], q[1], spin);
      drawMango(ctx, q, o, i, cnt > i);
      ctx.restore();
    });
  }
  /** the outline points (px, relative to the piece centre; the stroke outline NOT included) of every mango, counting order */
  function eggOutline(n, size) {
    var t = { kind: 'eggs', n: n }, d = eggDef(n), g = geom(t), k = num(size, 112) / 100 * g.k, L = EGG_L[d.n];
    return L.map(function (q, i) {
      var r = new Rec(), out = [];
      r._p = function (x, y) { out.push({ x: (x - g.cx) * k, y: (y - g.cy) * k }); };
      [mgStem, mgLeaf, mgBody].forEach(function (f) { rotB(function (tt) { f(tt, q[0], q[1]); }, MTILT[i % MTILT.length], q[0], q[1])(r); });
      return out;
    });
  }
  /** mango centres in px relative to the piece centre for a mangoes piece of `size` (counting order) */
  function eggSpots(n, size) {
    var t = { kind: 'eggs', n: n }, d = eggDef(n), g = geom(t), k = num(size, 112) / 100 * g.k;
    return d.pts.map(function (p, i) {
      var b = d.boxes[i];
      return { x: (p[0] - g.cx) * k, y: (p[1] - g.cy) * k, r: BR * k, rot: p[2],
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


  // ================================================================= ANIMAL stickers (jungle pond friends, DESIGN §E.2)
  var ANIMAL_KNOB = { parrot: [3, 17], duck: [-8.6, 12.5], elephant: [-16, 2], owl: [5, 25.4], tiger: [0, 31], bee: [-5.9, 14.2] };   // per-animal knob spot (design units, off the face); missing → the silhouette centre
  var STK = 5.4;                      // sticker border (each side) in design units ≈ 6 px at 112
  var A = {};
  function C3(b, d, l) { return { base: b, dark: d, light: l }; }
  var AC = {
    dark: C3('#4A4250', '#29232E', '#7A7284'),
    cream: '#F8F0E3', beakD: C3('#6A5648', '#3E3028', '#9A8678'),
    owl: C3('#B48C68', '#6E5038', '#D8BC9C'), owlBelly: C3('#EEDFC6', '#B49C7A', '#FFF6E6'), owlDisc: C3('#F7ECD8', '#B49C7A', '#FFFFFF'),
    branch: C3('#B89470', '#76563A', '#D8BC98'), leaf: C3('#B9D8A0', '#6E9A58', '#DDF0CC'),
    wing: C3('#F7B25E', '#B8722C', '#FFDDB0'), wingLow: C3('#F9CB8C', '#BE8A44', '#FFE7C4'), bfBody: C3('#7A5E4C', '#46352A', '#A68C78'),
    bee: C3('#FFD45A', '#B98E1C', '#FFEDA8'), stripe: '#5E4636', glass: C3('#EEF6FC', '#93A9BC', '#FFFFFF'),
    shell: C3('#C7A866', '#7C6430', '#E6D29C'), plate: C3('#DCC384', '#8E7438', '#F0E2B4'), skin: C3('#A6D79C', '#5C9460', '#D4EDCA'), belly: C3('#EFE2B0', '#AE9A60', '#FFF8DC'),
    duck: C3('#FCF9F1', '#A39883', '#FFFFFF'), duckWing: C3('#E4E0D6', '#A39883', '#FFFFFF'), bill: C3('#F9A94A', '#BC6C1C', '#FFD6A2'),
    // parrot (a little scarlet macaw), tiger cub, baby elephant
    parrot: C3('#E8644E', '#A8382E', '#F6A492'), pWingY: C3('#F4C95A', '#B98E1C', '#FBE3A0'), pWingB: C3('#6FA3D8', '#3E6FA6', '#B7D3F0'),
    pBeak: C3('#EFE6D6', '#8C8478', '#FFFFFF'), pBeakLow: '#4A4250', pFace: '#FBF4EA',
    tiger: C3('#F2A65A', '#B8692A', '#FBCF9C'), tStripe: '#5E3F2E', tWhite: C3('#FBF5EC', '#BFA990', '#FFFFFF'), tNose: '#D98A80',
    eleph: C3('#AEB7CB', '#717D98', '#D6DCE8'), eEar: C3('#B9C1D3', '#717D98', '#DDE2EC'), eEarIn: '#F2C4C8', eNail: '#F4EEE2'
  };
  function feetStroke(ctx, b, col, w) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; stroke(ctx, b, col, w); }

  // --- parrot (a little scarlet macaw, side view facing right, standing tall: a round red head with a cream face patch and a
  //     hooked cream beak, a yellow-and-blue folded wing, a long red tail with a blue tip, grey feet)
  A.parrot = (function () {
    var tail = function (t) { rpoly(t, [[-9, 20], [3, 25], [-19, 58], [-31, 53]], [4, 4, 6, 6]); };
    var body = function (t) { ell(t, -2, 6, 21, 27, 0.28); };
    var head = function (t) { circ(t, 10, -24, 18); };
    var beak = function (t) { t.moveTo(23, -32); t.quadraticCurveTo(42, -33, 40, -14); t.quadraticCurveTo(38, -8, 34, -12); t.quadraticCurveTo(33, -20, 23, -19); t.closePath(); };
    var wing = function (t) { ell(t, -7, 8, 12.5, 22, 0.34); };
    var feet = function (t) { t.moveTo(-3, 30); t.lineTo(-5, 39); t.lineTo(-11, 41); t.moveTo(-5, 39); t.lineTo(1, 41); t.moveTo(8, 28); t.lineTo(9, 38); t.lineTo(3, 40); t.moveTo(9, 38); t.lineTo(15, 40); };
    return { sil: [sil(feet, 3.6), tail, body, head, beak], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, c = AC.parrot, bob = al * Math.max(0, Math.sin(tt * 6)) * 3, flap = al * Math.abs(Math.sin(tt * 8)) * 0.35;
      feetStroke(ctx, feet, '#6E6878', 3.6); feetStroke(ctx, feet, '#A9A3B2', 1.4);
      ctx.save(); ctx.translate(0, -bob);
      ctx.save(); rotAbout(ctx, -3, 22, al * Math.sin(tt * 5) * 0.12);
      cel(ctx, 'pa.t', tail, c, { s: 2.5, hl: false, inner: function (x) {
        x.fillStyle = AC.pWingB.base; x.beginPath(); rpoly(x, [[-15, 44], [-6, 46], [-19, 60], [-33, 56]], 3); x.fill();
        x.strokeStyle = rgba(c.dark, 0.5); x.lineWidth = 1.3; x.beginPath(); x.moveTo(-3, 24); x.lineTo(-22, 54); x.stroke();
      } });
      ctx.restore();
      cel(ctx, 'pa.b', body, c, { s: 5, hl: [8, -6, 4, 7, 0.3] });
      ctx.save(); rotAbout(ctx, -2, -10, -flap);
      cel(ctx, 'pa.w', wing, AC.pWingB, { s: 2.5, hl: false, lw: 2.6, inner: function (x) {
        x.fillStyle = AC.pWingY.base; x.beginPath(); ell(x, -2, -6, 11, 9, 0.34); x.fill();
        x.fillStyle = rgba(AC.pWingY.light, 0.8); x.beginPath(); ell(x, -2, -9, 6, 3, 0.34); x.fill();
        x.strokeStyle = rgba(AC.pWingB.dark, 0.6); x.lineWidth = 1.3; x.beginPath();
        x.moveTo(-14, 10); x.quadraticCurveTo(-8, 18, -2, 13); x.moveTo(-15, 18); x.quadraticCurveTo(-10, 26, -5, 22); x.moveTo(-10, 2); x.quadraticCurveTo(-3, 8, 2, 4); x.stroke();
      } });
      ctx.restore();
      cel(ctx, 'pa.h', head, c, { s: 4, hl: [2, -35, 5, 3, -0.5], inner: function (x) {
        x.fillStyle = AC.pFace; x.beginPath(); ell(x, 17, -24, 9, 8, -0.2); x.fill();
        x.strokeStyle = rgba('#C9A9A0', 0.7); x.lineWidth = 0.9; x.beginPath(); x.moveTo(12, -19); x.lineTo(21, -18); x.moveTo(13, -16); x.lineTo(20, -15); x.stroke();
      } });
      cel(ctx, 'pa.k', beak, AC.pBeak, { s: 1.6, hl: [30, -29, 3, 1.4, 0.2], line: '#6E6878', inner: function (x) {
        x.fillStyle = AC.pBeakLow; x.beginPath(); x.moveTo(26, -19); x.quadraticCurveTo(33, -20, 35, -12); x.quadraticCurveTo(29, -12, 26, -19); x.closePath(); x.fill();
      } });
      eye(ctx, 17, -26, 4.4, al);
      oval(ctx, 10, -15, 3.6, 2.2, 0, rgba(CHEEK, 0.9));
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
  // --- tiger (a tiger cub, sitting, front view: a big round face with cheek tufts, round ears, a white muzzle, forehead and
  //     cheek stripes, a striped tail curling up at the side)
  A.tiger = (function () {
    var tail = function (t) { t.moveTo(20, 40); t.bezierCurveTo(48, 44, 55, 18, 42, 4); };
    var body = function (t) { ell(t, 0, 26, 27, 22, 0); };
    var earL = function (t) { circ(t, -22, -34, 9.5); }, earR = function (t) { circ(t, 22, -34, 9.5); };
    var head = function (t) { ell(t, 0, -12, 31, 26, 0); };
    var tufL = function (t) { rpoly(t, [[-27, -14], [-39, -2], [-25, 4]], [3, 2, 3]); };
    var tufR = function (t) { rpoly(t, [[27, -14], [39, -2], [25, 4]], [3, 2, 3]); };
    var pawL = function (t) { ell(t, -11, 45, 9.5, 5.5, 0); }, pawR = function (t) { ell(t, 11, 45, 9.5, 5.5, 0); };
    return { sil: [{ b: tail, w: 11.5 }, body, pawL, pawR, earL, earR, tufL, tufR, head], draw: function (ctx, o) {
      var c = AC.tiger, al = o.alive || 0, tt = o.t || 0, sw = al * Math.sin(tt * 4) * 4, S = AC.tStripe;
      ctx.lineCap = 'round';
      var tl = function (t) { t.moveTo(20, 40); t.bezierCurveTo(48, 44, 55 + sw, 18, 42 + sw, 4); };
      stroke(ctx, tl, c.dark, 11.5); stroke(ctx, tl, c.base, 7.9);
      stroke(ctx, function (t) { t.moveTo(42 + sw * 0.95, 4); t.lineTo(45 + sw, 9); }, S, 7.6);   // the dark tail tip
      stroke(ctx, function (t) { t.moveTo(46 + sw * 0.8, 15); t.lineTo(52 + sw * 0.8, 16); t.moveTo(48 + sw * 0.5, 27); t.lineTo(53 + sw * 0.5, 30); t.moveTo(36, 40); t.lineTo(38, 45); }, S, 2.6);
      cel(ctx, 'tg.b', body, c, { s: 5, hl: false, inner: function (x) {
        oval(x, 0, 31, 15, 16, 0, AC.tWhite.base);
        x.strokeStyle = S; x.lineWidth = 2.8; x.beginPath();
        x.moveTo(-27, 16); x.quadraticCurveTo(-21, 18, -18, 22); x.moveTo(-27, 27); x.quadraticCurveTo(-21, 28, -18, 31);
        x.moveTo(27, 16); x.quadraticCurveTo(21, 18, 18, 22); x.moveTo(27, 27); x.quadraticCurveTo(21, 28, 18, 31); x.stroke();
      } });
      cel(ctx, 'tg.pl', pawL, AC.tWhite, { s: 1.5, hl: false }); cel(ctx, 'tg.pr', pawR, AC.tWhite, { s: 1.5, hl: false });
      [-1, 1].forEach(function (sg) {
        cel(ctx, sg < 0 ? 'tg.el' : 'tg.er', sg < 0 ? earL : earR, c, { s: 2, hl: false, inner: function (x) {
          dot(x, sg * 22, -33, 5.4, S); dot(x, sg * 22, -32.5, 2.6, AC.tWhite.base);
        } });
      });
      cel(ctx, 'tg.tl', tufL, AC.tWhite, { s: 1.2, hl: false, lw: 2.6 }); cel(ctx, 'tg.tr', tufR, AC.tWhite, { s: 1.2, hl: false, lw: 2.6 });
      cel(ctx, 'tg.h', head, c, { s: 5, hl: [-16, -28, 6, 3.5, -0.5], inner: function (x) {
        x.strokeStyle = S; x.lineCap = 'round';
        // forehead stripes, cheek stripes
        x.lineWidth = 3; x.beginPath(); x.moveTo(-6, -37); x.quadraticCurveTo(-5, -32, -7, -28); x.moveTo(0, -38); x.lineTo(0, -30); x.moveTo(6, -37); x.quadraticCurveTo(5, -32, 7, -28); x.stroke();
        x.lineWidth = 2.6; x.beginPath();
        x.moveTo(-31, -18); x.quadraticCurveTo(-24, -17, -21, -13); x.moveTo(-31, -9); x.quadraticCurveTo(-25, -9, -22, -5);
        x.moveTo(31, -18); x.quadraticCurveTo(24, -17, 21, -13); x.moveTo(31, -9); x.quadraticCurveTo(25, -9, 22, -5); x.stroke();
        // white muzzle + brows
        oval(x, -7, -1, 9.5, 7.5, 0, AC.tWhite.base); oval(x, 7, -1, 9.5, 7.5, 0, AC.tWhite.base); oval(x, 0, 4, 7, 5, 0, AC.tWhite.base);
        oval(x, -12, -21, 5, 2.6, 0.2, rgba(AC.tWhite.base, 0.9)); oval(x, 12, -21, 5, 2.6, -0.2, rgba(AC.tWhite.base, 0.9));
      } });
      eye(ctx, -12, -14, 4.8, al); eye(ctx, 12, -14, 4.8, al);
      cheeks(ctx, -21, 21, -3, 4.6);
      ctx.fillStyle = AC.tNose; ctx.beginPath(); rpoly(ctx, [[-4.5, -6.5], [4.5, -6.5], [0, -1.5]], 1.8); ctx.fill();
      ctx.strokeStyle = '#5E3F2E'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.quadraticCurveTo(-3, 2.5 + al * 2, -6.5, 0.5); ctx.moveTo(0, -1.5); ctx.quadraticCurveTo(3, 2.5 + al * 2, 6.5, 0.5); ctx.stroke();
      [-1, 1].forEach(function (sg) { [[-4, 0], [0, 2.2]].forEach(function (q) { dot(ctx, sg * (10 + q[0] * -0.5), -1 + q[1], 0.9, rgba(S, 0.7)); }); });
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
  // --- elephant (a baby elephant, side view walking right: a round body, a big round head with a floppy pink-lined ear, a
  //     trunk curling up at the tip, four stubby legs with cream toenails, a tiny tufted tail, a little hair tuft on top)
  A.elephant = (function () {
    var tail = function (t) { t.moveTo(-40, -2); t.quadraticCurveTo(-47, 4, -47, 12); };
    var tuft = function (t) { ell(t, -47, 14.5, 3.4, 4.4, 0); };
    var body = function (t) { ell(t, -10, 6, 32, 25, 0); };
    var legBL = function (t) { rrect(t, -37, 12, 13, 25, 6); }, legBR = function (t) { rrect(t, -22, 15, 13, 22, 6); };
    var legFL = function (t) { rrect(t, 1, 15, 13, 22, 6); }, legFR = function (t) { rrect(t, 15, 12, 13, 25, 6); };
    var head = function (t) { circ(t, 24, -10, 22); };
    var trunk = function (t) { t.moveTo(40, -2); t.bezierCurveTo(50, 8, 46, 25, 56, 27); t.quadraticCurveTo(63, 28, 62, 20); };
    var ear = function (t) { t.moveTo(16, -26); t.bezierCurveTo(-4, -30, -8, 4, 6, 9); t.bezierCurveTo(14, 12, 20, 4, 20, -6); t.closePath(); };
    var hair = function (t) { t.moveTo(20, -31); t.quadraticCurveTo(19, -37, 15, -38); t.moveTo(24, -32); t.quadraticCurveTo(25, -39, 22, -41); t.moveTo(28, -31); t.quadraticCurveTo(31, -36, 30, -39); };
    return { sil: [sil(tail, 3.6), tuft, sil(hair, 2.4), legBL, legBR, legFL, legFR, body, head, sil(trunk, 11), ear], draw: function (ctx, o) {
      var al = o.alive || 0, tt = o.t || 0, c = AC.eleph, tr = al * Math.sin(tt * 4) * 0.22, flap = al * Math.abs(Math.sin(tt * 5)) * 0.18;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      stroke(ctx, tail, c.dark, 3.6); cel(ctx, 'el.tf', tuft, C3('#7E7A8C', '#4F4B5C', '#9A96A6'), { s: 1, hl: false, lw: 2 });
      stroke(ctx, hair, '#6E6878', 2.4);
      var dk = C3(mix(c.base, c.dark, 0.25), c.dark, c.light);
      cel(ctx, 'el.bl', legBL, dk, { s: 2, hl: false }); cel(ctx, 'el.br', legBR, dk, { s: 2, hl: false });
      cel(ctx, 'el.b', body, c, { s: 6, hl: [-24, -10, 9, 4, -0.2], inner: function (x) {
        x.strokeStyle = rgba(c.dark, 0.35); x.lineWidth = 1.4; x.beginPath(); x.moveTo(-30, 18); x.quadraticCurveTo(-14, 26, 4, 20); x.stroke();
      } });
      cel(ctx, 'el.fl', legFL, c, { s: 2, hl: false }); cel(ctx, 'el.fr', legFR, c, { s: 2, hl: false });
      [[-30.5, 36], [-15.5, 36], [7.5, 36], [21.5, 36]].forEach(function (q) { [-3, 0.5].forEach(function (dx) { dot(ctx, q[0] + dx + 1.2, q[1] - 2.2, 1.9, AC.eNail); }); });
      // the trunk (it curls up a little more when alive) and the head
      ctx.save(); rotAbout(ctx, 40, -2, -tr);
      stroke(ctx, trunk, c.dark, 11); stroke(ctx, trunk, c.base, 7.4);
      ctx.strokeStyle = rgba(c.dark, 0.45); ctx.lineWidth = 1.1; ctx.beginPath();
      [[46, 6], [48, 13], [49, 20], [53, 25]].forEach(function (q) { ctx.moveTo(q[0] - 3, q[1] - 1); ctx.lineTo(q[0] + 3, q[1] + 1); }); ctx.stroke();
      dot(ctx, 62, 20, 2.2, rgba(c.dark, 0.7));
      ctx.restore();
      cel(ctx, 'el.h', head, c, { s: 5, hl: [24, -26, 7, 3.5, -0.3] });
      ctx.save(); rotAbout(ctx, 16, -24, flap);
      cel(ctx, 'el.e', ear, AC.eEar, { s: 2.5, hl: false, inner: function (x) {
        x.fillStyle = AC.eEarIn; x.beginPath(); x.moveTo(14, -21); x.bezierCurveTo(1, -23, -1, 0, 8, 4); x.bezierCurveTo(13, 5, 16, 0, 16, -7); x.closePath(); x.fill();
      } });
      ctx.restore();
      eye(ctx, 33, -14, 4.2, al);
      oval(ctx, 35, -4, 3.8, 2.3, 0, rgba(CHEEK, 0.85));
      ctx.strokeStyle = '#5A5468'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(29, 2); ctx.quadraticCurveTo(32, 5 + al * 2, 35, 2.5); ctx.stroke();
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
      case 'obj': return 'o|' + (OBJ[t.obj] ? t.obj : 'lantern');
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
    if (t.kind === 'obj') { var o = OBJ[t.obj] || OBJ.lantern; s = { sil: o.sil, grow: LW, knob: o.knob, edge: 'color', draw: function (ctx, th, op) { o.draw(ctx, pal(th.color), op); } }; }
    else if (t.kind === 'shape') { var sh = SHAPE_B[t.shape] ? t.shape : 'circle'; s = { sil: [SHAPE_B[sh]], grow: LW, knob: SHAPE_KNOB[sh], edge: 'color', draw: function (ctx, th, op) { drawShapeTile(ctx, sh, pal(th.color), op); } }; }
    else if (t.kind === 'eggs' || t.kind === 'bunch') { var bd = eggDef(t.n); s = { sil: bd.sil, grow: LW, knob: false, edK: 0.6, halo: true, ref: bd.n < 5 ? { kind: 'eggs', n: 5 } : null, edge: [MANGO.d, MANGO.o], draw: function (ctx, th, op) { drawEggs(ctx, bd.n, op); } }; }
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
    // mango holes: a soft cream backing round the small separate holes so they read on any painting (trunk, canopy, grass)
    if (L.s.halo) { h.drawImage(o.tint(o.dil(A0, 9 * sc), 'rgba(255,250,236,0.55)'), 0, 0); h.drawImage(o.tint(o.dil(A0, 5 * sc), 'rgba(255,248,230,0.9)'), 0, 0); }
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
        if (s.halo) { silPaint(ctx, s, 'rgba(255,250,236,0.55)', 18 / k, true); silPaint(ctx, s, 'rgba(255,248,230,0.9)', 10 / k, true); }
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

  // ================================================================= BOARD — calm gouache jungle paintings in the carved teak frame (DESIGN §E.2)
  // Light, slightly desaturated pastel washes with soft darker pigment edges + a faint pencil line here and there, on a warm
  // cream base, so the answer colours of the pieces pop. The cached front = cream base + scene + season light; the live layer
  // (per frame) = the swing, falling water, swaying flowers, drifting ripples, rain streaks (autumn) / mist (winter), sparkles.
  // No animal that is an answer (parrot, tiger, elephant, duck, owl, butterfly, bee, turtle) and no mango piece look-alike
  // appears in a painting.
  var PAPER = '#FBF5E8', PEN = '#7E7563';
  var WC = {
    cloud: '#FFFDF6', hill: '#D6E1CF', hillD: '#C3D3BA', jungle: '#BCD1AF', jungleD: '#A6C29A', jungleDD: '#91B087',
    fern: '#B3CCA2', fernD: '#98B58A', moss: '#C6D4A2', mossD: '#AEC28C', grass: '#DCE5C2', grassD: '#C7D6AA',
    water: '#C8E2DB', waterD: '#AED2C9', waterL: '#E6F2EE', foam: '#F7FBF8',
    stone: '#DFD8CA', stoneD: '#C8BFAE', stoneDD: '#ABA190', sand: '#F0E5CB', sandD: '#DECDA9',
    bark: '#D0B497', barkD: '#B39679', barkDD: '#937860', wood: '#E5CEA7', woodD: '#CBAD82', woodDD: '#AC8B60', thatch: '#EAD8AA', thatchD: '#D0B883',
    temple: '#E8DAC4', templeD: '#D3C2A6', templeDD: '#B8A586', shadeIn: '#BDB39E',
    lotus: '#EBC9CD', lotusD: '#D8A9B1', lily: '#FBF7EE', butter: '#F3E6B9', butterD: '#E2CF96', lilac: '#E0D8EA', lilacD: '#C9BEDA',
    peach: '#F3DAC7', fruit: '#EEDDB0', rope: '#CFB48D', palm: '#B1CA9F', palmD: '#95B386', reed: '#CDD0A0', reedD: '#AFB27F', cattail: '#BC9F84'
  };
  // seasons 0..3 (sky, sun, the light over the whole picture — never dark)
  var MOOD = [
    { name: 'spring', sky: ['#D6EBE5', '#F7F1DE'], sun: [0.8, 0.3], sunR: 0.055, sunC: '#FCEFC4', over: 'rgba(255,232,236,0.05)', petals: 1 },
    { name: 'summer', sky: ['#CBE5EE', '#FBF4D9'], sun: [0.84, 0.24], sunR: 0.07, sunC: '#FFF0B6', over: 'rgba(255,240,200,0.06)', glow: 1 },
    { name: 'autumn', sky: ['#CBD4CE', '#E7E6D8'], over: 'rgba(104,128,118,0.08)', rain: 1, clouds: 1 },
    { name: 'winter', sky: ['#E3EAEA', '#F5F4EF'], sun: [0.76, 0.28], sunR: 0.065, sunC: '#F8F5E8', pale: 1, over: 'rgba(238,243,245,0.10)', mist: 1 }
  ];
  function moodIdx(i) { i = Math.round(num(i, 0)); return ((i % 4) + 4) % 4; }
  function sceneName(s) { s = SCENE_ALIAS[s] || s; return SCENE[s] ? s : 'riverbank'; }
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
  /** a gouache wash: an opaque-ish flat fill, two offset ghost layers, a darker pigment edge and an optional pencil line */
  function wash(g, build, col, a, R, o) {
    o = o || {};
    g.save(); g.globalAlpha *= a == null ? 0.92 : a;
    g.fillStyle = col; g.beginPath(); build(g); g.fill();
    var j = o.j == null ? 1.6 : o.j;
    g.globalAlpha *= 0.25;
    for (var k = 0; k < 2; k++) { g.save(); g.translate((R() - 0.5) * 2 * j, (R() - 0.5) * 2 * j); g.beginPath(); build(g); g.fill(); g.restore(); }
    g.globalAlpha /= 0.25;
    g.strokeStyle = mix(col, '#5E5848', 0.25); g.globalAlpha *= 0.45; g.lineWidth = o.edge || 1.5; g.lineJoin = 'round'; g.beginPath(); build(g); g.stroke();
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
  /** a pointed leaf from (x, y) along angle a: length L, half width wd (a builder for wash / fill) */
  function leafAt(t, x, y, L, wd, a) {
    var c = Math.cos(a), s = Math.sin(a), ex = x + c * L, ey = y + s * L, nx = -s * wd, ny = c * wd, mx = x + c * L * 0.45, my = y + s * L * 0.45;
    t.moveTo(x, y); t.quadraticCurveTo(mx + nx, my + ny, ex, ey); t.quadraticCurveTo(mx - nx, my - ny, x, y); t.closePath();
  }
  // ---------------------------------------------------------------- jungle painting kit
  /** the sky band 0..hz: the season gradient, a soft sun disc (none in the rainy season), cloud wisps */
  function skyBand(g, R, w, hz, M) {
    var sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, M.sky[0]); sk.addColorStop(1, M.sky[1]);
    g.fillStyle = sk; g.fillRect(-2, -2, w + 4, hz + 4);
    var m = Math.min(w, hz * 2.6);
    if (M.sun) {
      var sx = w * M.sun[0], sy = hz * (0.22 + M.sun[1] * 0.6), sr = Math.max(4, m * M.sunR);
      softDot(g, sx, sy, sr * 3.4, M.sunC, M.pale ? 0.5 : 0.75);
      g.fillStyle = M.sunC; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
      if (M.pale) { g.fillStyle = 'rgba(245,247,244,0.35)'; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill(); }
    }
    var nc = M.clouds ? 5 : 2;
    for (var i = 0; i < nc; i++) wash(g, wobEll(R, w * (0.1 + i * (0.8 / nc) + R() * 0.08), hz * (0.22 + R() * 0.3), w * (0.06 + R() * 0.05), hz * (0.06 + R() * 0.03), 0.15, 12), M.clouds ? '#EDEFE9' : WC.cloud, M.clouds ? 0.9 : 0.75, R, { j: 1 });
  }
  /** a soft scalloped ridge (hills / the jungle canopy line): top edge ≈ y0 − amp, filled down to y1 */
  function ridge(g, R, w, y0, y1, amp, n, col, o) {
    var top = []; for (var i = 0; i <= n; i++) top.push([-8 + (w + 16) * i / n, y0 - (0.2 + 0.8 * R()) * amp]);
    wash(g, function (t) {
      t.moveTo(-8, y1); t.lineTo(top[0][0], top[0][1]);
      for (var k = 1; k < top.length; k++) { var a = top[k - 1], b = top[k]; t.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - amp * 0.45, b[0], b[1]); }
      t.lineTo(w + 8, y1); t.closePath();
    }, col, 1, R, o || { j: 0.8, edge: 1.2 });
  }
  /** a palm tree: a curved ringed trunk from (x, by), a crown of drooping fronds, a few coconuts (s ≈ crown height scale) */
  function palm(g, R, x, by, s, lean) {
    lean = lean == null ? 0.15 : lean;
    var tx = x + s * lean * 1.3, ty = by - s * 1.45, cx = x + s * lean * 0.15, cy = by - s * 0.75, tw = s * 0.07;
    wash(g, function (t) { t.moveTo(x - tw, by); t.quadraticCurveTo(cx - tw * 0.8, cy, tx - tw * 0.5, ty); t.lineTo(tx + tw * 0.5, ty); t.quadraticCurveTo(cx + tw * 0.8, cy, x + tw, by); t.closePath(); }, WC.bark, 1, R, { j: 0.4, pen: 0.9, penA: 0.3 });
    pen(g, Math.max(0.8, s * 0.008), 0.3);
    for (var k = 1; k < 9; k++) { var u = k / 9, v = 1 - u, px = v * v * x + 2 * v * u * cx + u * u * tx, py = v * v * by + 2 * v * u * cy + u * u * ty, ww = tw * (1 - u * 0.45); g.beginPath(); g.moveTo(px - ww, py); g.quadraticCurveTo(px, py + s * 0.02, px + ww, py); g.stroke(); }
    var fr = [[-2.6, 0.95], [-2.15, 1.0], [-1.6, 0.9], [-1.05, 0.95], [-0.55, 1.0], [-0.15, 0.9], [-1.9, 0.6], [-0.9, 0.6]];
    fr.forEach(function (f, i) {
      var a = f[0], L = s * 0.62 * f[1], ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.55 + L * 0.42, mx = tx + Math.cos(a) * L * 0.55, my = ty + Math.sin(a) * L * 0.7 - L * 0.08;
      var col = i >= 6 ? WC.palmD : i % 2 ? WC.palm : mix(WC.palm, WC.palmD, 0.4), wd = s * 0.07;
      wash(g, function (t) { t.moveTo(tx, ty); t.quadraticCurveTo(mx, my - wd, ex, ey); t.quadraticCurveTo(mx + wd * 0.3, my + wd * 0.9, tx, ty); t.closePath(); }, col, 1, R, { j: 0.5, pen: 0.7, penA: 0.25 });
      pen(g, Math.max(0.7, s * 0.006), 0.28); g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    });
    [[-0.04, 0.05], [0.05, 0.06], [0.0, 0.1]].forEach(function (q) { wash(g, function (t) { circ(t, tx + q[0] * s, ty + q[1] * s, s * 0.045); }, WC.barkD, 1, R, { j: 0.2 }); });
  }
  /** an arching fern clump from (x, by): n fronds, each a curved stalk with leaflets */
  function fern(g, R, x, by, s, n, cols) {
    cols = cols || [WC.fern, WC.fernD];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI * (0.88 - 0.76 * (n > 1 ? i / (n - 1) : 0.5)) + (R() - 0.5) * 0.15, L = s * (0.75 + R() * 0.3), col = cols[i % cols.length];
      var ex = x + Math.cos(a) * L, ey = by + Math.sin(a) * L * 0.85 + L * 0.25 * Math.abs(Math.cos(a)), mx = x + Math.cos(a) * L * 0.45, my = by + Math.sin(a) * L * 0.75;
      for (var k = 1; k < 9; k++) {
        var u = k / 9, v = 1 - u, px = v * v * x + 2 * v * u * mx + u * u * ex, py = v * v * by + 2 * v * u * my + u * u * ey;
        var dx = 2 * v * (mx - x) + 2 * u * (ex - mx), dy = 2 * v * (my - by) + 2 * u * (ey - my), ta = Math.atan2(dy, dx), ll = s * 0.16 * (1 - u * 0.7);
        g.fillStyle = col; g.beginPath(); leafAt(g, px, py, ll, ll * 0.3, ta - 1.0); leafAt(g, px, py, ll, ll * 0.3, ta + 1.0); g.fill();
      }
      g.strokeStyle = mix(col, '#5E6A4A', 0.35); g.lineWidth = Math.max(0.8, s * 0.018); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, by); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    }
  }
  /** a broad banana plant: a short stem and 4 big paddle leaves with a midrib and torn edges */
  function banana(g, R, x, by, s) {
    wash(g, function (t) { rrect(t, x - s * 0.05, by - s * 0.5, s * 0.1, s * 0.5, s * 0.04); }, WC.jungleD, 1, R, { j: 0.3, pen: 0.8, penA: 0.25 });
    [[-2.5, 0.8], [-1.95, 0.95], [-1.2, 0.95], [-0.6, 0.8]].forEach(function (f, i) {
      var a = f[0], L = s * f[1], b = function (t) { leafAt(t, x, by - s * 0.48, L, L * 0.2, a); };
      wash(g, b, i % 2 ? WC.jungle : WC.fern, 1, R, { j: 0.5, pen: 0.8, penA: 0.25 });
      pen(g, Math.max(0.8, s * 0.012), 0.3); g.beginPath(); g.moveTo(x, by - s * 0.48); g.lineTo(x + Math.cos(a) * L * 0.95, by - s * 0.48 + Math.sin(a) * L * 0.95); g.stroke();
      g.strokeStyle = rgba(WC.jungleDD, 0.5); g.lineWidth = Math.max(0.6, s * 0.006);
      for (var k = 2; k < 7; k++) { var u = k / 8, px = x + Math.cos(a) * L * u, py = by - s * 0.48 + Math.sin(a) * L * u; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a - 1.2) * L * 0.12, py + Math.sin(a - 1.2) * L * 0.12); g.stroke(); }
    });
  }
  /** a soft stone: a wobbly mound sitting on by, a lit top, optional moss cap */
  function stone(g, R, x, by, rx, ry, mossy, col) {
    wash(g, wobEll(R, x, by - ry * 0.85, rx, ry, 0.07, 14), col || WC.stone, 1, R, { j: 0.5, pen: 0.9, penA: 0.3 });
    g.fillStyle = rgba('#FFFFFF', 0.35); g.beginPath(); ell(g, x - rx * 0.3, by - ry * 1.3, rx * 0.4, ry * 0.25, -0.2); g.fill();
    g.fillStyle = rgba(WC.stoneDD, 0.25); g.beginPath(); ell(g, x + rx * 0.35, by - ry * 0.55, rx * 0.45, ry * 0.45, 0); g.fill();
    if (mossy) wash(g, wobEll(R, x - rx * 0.1, by - ry * 1.55, rx * 0.68, ry * 0.32, 0.18, 10), WC.moss, 0.95, R, { j: 0.4 });
  }
  /** a leafy canopy round (cx, cy): a darker shaded mass, scalloped mid-tone clumps, light leaf dabs on top (lit from above) */
  function canopy(g, R, cx, cy, rx, ry, cols, n) {
    n = n || 11;
    wash(g, wobEll(R, cx, cy + ry * 0.12, rx * 0.98, ry * 0.8, 0.12, 22), WC.jungleDD, 1, R, { j: 0.8, pen: 0.7, penA: 0.2 });
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU + R() * 0.5, d = i < n - 3 ? 0.55 + R() * 0.2 : R() * 0.3, bx = cx + Math.cos(a) * rx * d, by = cy + Math.sin(a) * ry * d * 0.8 - ry * 0.08;
      wash(g, wobEll(R, bx, by, rx * (0.33 + R() * 0.12), ry * (0.33 + R() * 0.12), 0.16, 9), cols[i % cols.length], 1, R, { j: 0.8, pen: 0.6, penA: 0.14 });
      wash(g, wobEll(R, bx - rx * 0.06, by - ry * 0.12, rx * 0.18, ry * 0.12, 0.2, 8), mix(cols[i % cols.length], '#FFFBEA', 0.35), 0.8, R, { j: 0.4, edge: 0.6 });
    }
    for (i = 0; i < 46; i++) {   // little leaf dabs give the foliage texture
      var u = R() * TAU, rr = Math.sqrt(R()), lx = cx + Math.cos(u) * rx * 0.85 * rr, ly = cy + Math.sin(u) * ry * 0.75 * rr, up = ly < cy;
      g.fillStyle = rgba(up ? '#E4EDCF' : WC.jungleDD, up ? 0.7 : 0.55); g.beginPath(); leafAt(g, lx, ly, rx * 0.07, rx * 0.025, R() * TAU); g.fill();
    }
  }
  /** a broad shade tree from (x, by): a curving trunk with two branches and a leafy canopy (s ≈ total height / 1.8) */
  function tree(g, R, x, by, s) {
    var tw = s * 0.08;
    wash(g, function (t) { t.moveTo(x - tw * 1.9, by); t.quadraticCurveTo(x - tw * 0.8, by - s * 0.2, x - tw * 0.7, by - s * 0.7); t.lineTo(x - tw * 0.5, by - s * 1.1); t.lineTo(x + tw * 0.5, by - s * 1.1); t.lineTo(x + tw * 0.75, by - s * 0.7); t.quadraticCurveTo(x + tw * 0.9, by - s * 0.2, x + tw * 2, by); t.closePath(); }, WC.bark, 1, R, { j: 0.4, pen: 0.9, penA: 0.32 });
    g.strokeStyle = WC.bark; g.lineCap = 'round';
    [[-1, 0.75, 0.38], [1, 0.85, 0.32]].forEach(function (q) { g.lineWidth = tw * 0.9; g.beginPath(); g.moveTo(x, by - s * q[1]); g.quadraticCurveTo(x + q[0] * s * 0.12, by - s * (q[1] + 0.15), x + q[0] * s * q[2], by - s * (q[1] + 0.3)); g.stroke(); });
    pen(g, Math.max(0.8, s * 0.006), 0.25); for (var k = 0; k < 3; k++) { var xx = x + (k - 1) * tw * 0.5; g.beginPath(); g.moveTo(xx, by - s * 0.65); g.quadraticCurveTo(xx + tw * 0.2, by - s * 0.35, xx - tw * 0.3, by - s * 0.05); g.stroke(); }
    canopy(g, R, x, by - s * 1.32, s * 0.62, s * 0.42, [WC.jungle, WC.fern, WC.jungleD, WC.palm], 12);
  }
  /** a hanging vine from (x, y0) down to y1 with little heart leaves */
  function vine(g, R, x, y0, y1, sway, s) {
    var mx = x - sway * 0.6, my = (y0 + y1) / 2, ex = x + sway;
    g.strokeStyle = mix(WC.jungleDD, '#6E6A50', 0.3); g.lineWidth = Math.max(1, s * 0.035); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(mx, my, ex, y1); g.stroke();
    var n = Math.max(3, Math.round((y1 - y0) / (s * 0.5)));
    for (var k = 1; k <= n; k++) {
      var u = k / (n + 0.4), v = 1 - u, px = v * v * x + 2 * v * u * mx + u * u * ex, py = v * v * y0 + 2 * v * u * my + u * u * y1, sg = k % 2 ? 1 : -1;
      g.fillStyle = k % 3 ? WC.fern : WC.jungleD; g.beginPath(); leafAt(g, px, py, s * 0.34, s * 0.14, Math.PI / 2 + sg * 0.9); g.fill();
    }
  }
  /** a small flat lotus pad (in a painting) with its notch */
  function pad(g, R, x, y, r, col) {
    wash(g, function (t) { t.moveTo(x, y); t.ellipse(x, y, r, r * 0.38, 0, 0.55, TAU + 0.25); t.closePath(); }, col || WC.fern, 1, R, { j: 0.3, pen: 0.7, penA: 0.25 });
  }
  function budLotus(g, R, x, y, s) {   // a small painted lotus flower above the water on a thin stalk
    pen(g, Math.max(0.8, s * 0.06), 0); g.strokeStyle = WC.fernD; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.2, y - s * 0.6, x, y - s * 1.1); g.stroke();
    [-0.55, 0, 0.55].forEach(function (a) { wash(g, function (t) { leafAt(t, x, y - s * 1.0, s * 0.55, s * 0.2, -Math.PI / 2 + a); }, a ? WC.lotus : mix(WC.lotus, WC.lily, 0.35), 1, R, { j: 0.2, pen: 0.6, penA: 0.25 }); });
  }
  function waterLines(g, R, x0, x1, y0, y1, n, s) {   // short white ripple strokes on painted water
    g.strokeStyle = rgba('#FFFFFF', 0.7); g.lineWidth = Math.max(1, s * 0.005); g.lineCap = 'round';
    for (var i = 0; i < n; i++) { var x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), l = s * (0.02 + R() * 0.03); g.beginPath(); g.moveTo(x - l, y); g.quadraticCurveTo(x, y - l * 0.2, x + l, y); g.stroke(); }
  }
  function grassBank(g, R, w, y0, h, col) {   // the ground from y0 down: a soft grass wash with a few darker tufts
    wash(g, function (t) { t.moveTo(-6, y0 + 4); for (var k = 0; k <= 8; k++) t.lineTo(-6 + (w + 12) * k / 8, y0 + (R() - 0.5) * h * 0.012); t.lineTo(w + 6, h + 6); t.lineTo(-6, h + 6); t.closePath(); }, col || WC.grass, 1, R, { j: 0.6, edge: 1 });
    pen(g, 1, 0.18);
    for (var i = 0; i < 18; i++) { var x = R() * w, y = y0 + h * 0.03 + R() * (h - y0) * 0.9, l = h * 0.018; g.strokeStyle = rgba(WC.grassD, 0.9); g.beginPath(); g.moveTo(x - l * 0.4, y); g.lineTo(x - l * 0.6, y - l); g.moveTo(x, y); g.lineTo(x, y - l * 1.3); g.moveTo(x + l * 0.4, y); g.lineTo(x + l * 0.7, y - l); g.stroke(); }
  }

  var SCENE = {};
  // Each scene: front(g, w, h, M, R) paints the cached picture; busy(w, h) = boxes slots should avoid; live(g, w, h, t, al, M).
  // --- riverbank (colours): a jungle river winding towards us, stepping stones across it, ferns and palms on both banks
  /** the river's two banks: an S-bend from the far middle (narrow) to the front edge (wide) */
  function riverPts(w, h, hz) {
    var l = [], r = [], n = 26, y0 = hz + h * 0.075;
    for (var i = 0; i <= n; i++) {
      var u = i / n, y = y0 + u * (h + 8 - y0), cx = w * (0.42 + 0.13 * Math.sin(u * Math.PI * 1.25 + 0.3) - 0.06 * u), hw = w * (0.03 + 0.36 * Math.pow(u, 1.5));
      l.push([cx - hw, y]); r.push([cx + hw, y]);
    }
    return { l: l, r: r, at: function (y) { var u = Math.max(0, Math.min(1, (y - y0) / (h + 8 - y0))); return { cx: w * (0.42 + 0.13 * Math.sin(u * Math.PI * 1.25 + 0.3) - 0.06 * u), hw: w * (0.03 + 0.36 * Math.pow(u, 1.5)) }; } };
  }
  function smoothOpen(t, p, move) { if (move) t.moveTo(p[0][0], p[0][1]); else t.lineTo(p[0][0], p[0][1]); for (var i = 1; i < p.length - 1; i++) t.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); t.lineTo(p[p.length - 1][0], p[p.length - 1][1]); }
  function riverGeo(w, h) { return { hz: h * 0.36, sy: h * 0.67, m: Math.min(w, h) }; }
  SCENE.riverbank = {
    front: function (g, w, h, M, R) {
      var G0 = riverGeo(w, h), hz = G0.hz, m = G0.m;
      skyBand(g, R, w, hz + 6, M);
      ridge(g, R, w, hz * 0.8, hz + 10, h * 0.06, 5, WC.hill);
      ridge(g, R, w, hz * 1.02, hz + h * 0.12, h * 0.07, 13, WC.jungle);
      grassBank(g, R, w, hz + h * 0.07, h);
      // the river: narrow far away (upper middle), wide at the front edge
      var rv = riverPts(w, h, hz), riv = function (t) { smoothOpen(t, rv.l, true); rv.r.slice().reverse().forEach(function (p) { t.lineTo(p[0], p[1]); }); t.closePath(); };
      g.save(); g.strokeStyle = WC.sand; g.lineWidth = m * 0.035; g.lineJoin = 'round'; g.beginPath(); riv(g); g.stroke(); g.restore();
      wash(g, riv, WC.water, 1, R, { j: 0.6, edge: 1.4 });
      g.save(); g.beginPath(); riv(g); g.clip();
      var wg = g.createLinearGradient(0, hz, 0, h); wg.addColorStop(0, rgba(WC.waterL, 0.6)); wg.addColorStop(1, rgba(WC.waterD, 0.55)); g.fillStyle = wg; g.fillRect(0, hz, w, h - hz);
      waterLines(g, R, w * 0.1, w * 0.9, hz + h * 0.1, h * 0.98, 22, m);
      g.restore();
      // stepping stones across the river
      var RA = rv.at(G0.sy);
      [-0.8, -0.4, 0, 0.4, 0.8].forEach(function (f, i) {
        var x = RA.cx + f * RA.hw, y = G0.sy + h * 0.012 * Math.sin(i * 2.3), rx = m * (0.05 - i * 0.002), ry = m * 0.022;
        g.strokeStyle = rgba('#FFFFFF', 0.7); g.lineWidth = Math.max(1, m * 0.004); g.beginPath(); ell(g, x, y + ry * 0.1, rx * 1.35, ry * 1.2, 0); g.stroke();
        stone(g, R, x, y + ry * 0.4, rx, ry, i % 2 === 0);
      });
      // banks: palms, ferns, banana plants, reeds, little pastel flowers
      palm(g, R, w * 0.13, h * 0.62, m * 0.36, 0.18);
      palm(g, R, w * 0.84, h * 0.58, m * 0.3, -0.16);
      banana(g, R, w * 0.92, h * 0.86, m * 0.24);
      fern(g, R, w * 0.05, h * 0.9, m * 0.22, 6);
      fern(g, R, w * 0.72, h * 0.82, m * 0.15, 5);
      fern(g, R, w * 0.24, h * 0.45, m * 0.1, 5, [WC.jungleD, WC.fern]);
      flowerDabs(g, R, w * 0.02, h * 0.7, w * 0.16, h * 0.98, 6, m * 0.012, [WC.lily, WC.butter, WC.lotus]);
      flowerDabs(g, R, w * 0.74, h * 0.68, w * 0.98, h * 0.78, 5, m * 0.011, [WC.lily, WC.lilac, WC.lotus]);
      pad(g, R, w * 0.62, h * 0.88, m * 0.05); pad(g, R, w * 0.7, h * 0.94, m * 0.04, WC.fernD);
      budLotus(g, R, w * 0.66, h * 0.9, m * 0.07);
    },
    live: function (g, w, h, t, al) {   // ripples drifting down the river
      var G0 = riverGeo(w, h), m = G0.m;
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(1, m * 0.004); g.lineCap = 'round';
      for (var i = 0; i < 6; i++) {
        var ph = (t * (0.06 + 0.06 * al) + i / 6) % 1, y = G0.hz + h * 0.1 + ph * (h * 0.85 - G0.hz), half = w * (0.06 + 0.35 * ph), cx = w * (0.41 + (ph - 0.5) * 0.08);
        var x = cx + ((i * 0.37) % 1 - 0.5) * half * 1.4, l = m * (0.015 + 0.025 * ph), a = Math.sin(ph * Math.PI);
        g.globalAlpha = 0.85 * a; g.beginPath(); g.moveTo(x - l, y); g.quadraticCurveTo(x, y - l * 0.25, x + l, y); g.stroke();
      }
      g.globalAlpha = 1;
    },
    busy: function (w, h) { var m = Math.min(w, h); return [{ x: w * 0.02, y: 0, w: w * 0.3, h: h * 0.2 }, { x: w * 0.68, y: h * 0.02, w: w * 0.3, h: h * 0.2 }, { x: w * 0.2, y: h * 0.62, w: w * 0.52, h: m * 0.07 }]; }
  };
  // --- temple (shapes): a little mossy jungle temple with arches and steps, framed by trees and hanging vines
  function templeGeo(w, h) { var s = Math.min(w * 0.075, h * 0.12); return { cx: w * 0.6, base: h * 0.86, s: s }; }
  SCENE.temple = {
    front: function (g, w, h, M, R) {
      var hz = h * 0.42, m = Math.min(w, h), T = templeGeo(w, h), cx = T.cx, b = T.base, s = T.s;
      skyBand(g, R, w, hz + 6, M);
      ridge(g, R, w, hz * 0.78, hz + 10, h * 0.05, 5, WC.hill);
      ridge(g, R, w, hz * 1.0, hz + h * 0.16, h * 0.09, 11, WC.jungle);
      grassBank(g, R, w, hz + h * 0.1, h, WC.grass);
      // a soft path of flagstones up to the steps
      wash(g, function (t) { t.moveTo(cx - s * 0.7, b); t.lineTo(cx + s * 0.7, b); t.lineTo(cx + s * 1.5, h + 4); t.lineTo(cx - s * 1.6, h + 4); t.closePath(); }, WC.sand, 1, R, { j: 0.4, edge: 1 });
      softDot(g, cx, b, s * 4.5, '#9C8E70', 0.18);
      var tier = function (x0, x1, y0, y1, col) { wash(g, function (t) { t.rect(x0, y0, x1 - x0, y1 - y0); }, col, 1, R, { j: 0.4, pen: 1, penA: 0.38 }); g.fillStyle = rgba(WC.templeDD, 0.18); g.fillRect(x0 + (x1 - x0) * 0.72, y0, (x1 - x0) * 0.28, y1 - y0); };
      var arch = function (x, yb, r, hh) { wash(g, function (t) { t.moveTo(x - r, yb); t.lineTo(x - r, yb - hh); t.arc(x, yb - hh, r, Math.PI, TAU); t.lineTo(x + r, yb); t.closePath(); }, WC.shadeIn, 1, R, { j: 0.3, pen: 0.9, penA: 0.35 }); g.strokeStyle = rgba('#FFFFFF', 0.45); g.lineWidth = Math.max(1, r * 0.12); g.beginPath(); g.arc(x, yb - hh, r * 1.18, Math.PI, TAU); g.stroke(); };
      tier(cx - 3.3 * s, cx + 3.3 * s, b - 0.55 * s, b, WC.templeD);
      tier(cx - 2.8 * s, cx + 2.8 * s, b - 1.15 * s, b - 0.55 * s, WC.temple);
      tier(cx - 2.2 * s, cx + 2.2 * s, b - 3.0 * s, b - 1.15 * s, WC.temple);
      arch(cx, b - 1.15 * s, 0.55 * s, 0.75 * s); arch(cx - 1.4 * s, b - 1.15 * s, 0.36 * s, 0.6 * s); arch(cx + 1.4 * s, b - 1.15 * s, 0.36 * s, 0.6 * s);
      tier(cx - 1.75 * s, cx + 1.75 * s, b - 3.45 * s, b - 3.0 * s, WC.templeD);
      tier(cx - 1.25 * s, cx + 1.25 * s, b - 3.9 * s, b - 3.45 * s, WC.temple);
      // the bell-shaped tower top and its little spire
      wash(g, function (t) { t.moveTo(cx - 0.95 * s, b - 3.9 * s); t.bezierCurveTo(cx - 1.0 * s, b - 4.9 * s, cx - 0.35 * s, b - 5.15 * s, cx, b - 5.6 * s); t.bezierCurveTo(cx + 0.35 * s, b - 5.15 * s, cx + 1.0 * s, b - 4.9 * s, cx + 0.95 * s, b - 3.9 * s); t.closePath(); }, WC.templeD, 1, R, { j: 0.4, pen: 1, penA: 0.4 });
      wash(g, function (t) { rrect(t, cx - 0.08 * s, b - 6.1 * s, 0.16 * s, 0.6 * s, 0.05 * s); }, WC.templeDD, 1, R, { j: 0.2 });
      pen(g, Math.max(1, s * 0.03), 0.3); [b - 4.3 * s, b - 4.7 * s].forEach(function (yy, k) { var hw = (0.92 - k * 0.22) * s; g.beginPath(); g.moveTo(cx - hw, yy); g.quadraticCurveTo(cx, yy + s * 0.08, cx + hw, yy); g.stroke(); });
      // carved lotus band on the body
      for (var k = -3; k <= 3; k++) { var px = cx + k * 0.6 * s, py = b - 2.6 * s; g.fillStyle = rgba(WC.lotusD, 0.55); g.beginPath(); leafAt(g, px, py + 0.12 * s, 0.26 * s, 0.1 * s, -Math.PI / 2); g.fill(); }
      // the steps in front
      for (k = 0; k < 4; k++) { var sw = 0.75 + k * 0.12, sy = b - 1.15 * s + (k + 1) * 0.29 * s; wash(g, function (t) { t.rect(cx - sw * s, sy - 0.29 * s, sw * 2 * s, 0.29 * s); }, k % 2 ? WC.templeD : WC.temple, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 }); }
      // moss on the stones
      [[-3.0, -0.55, 0.6], [2.6, -1.1, 0.5], [-2.0, -3.0, 0.55], [1.6, -3.45, 0.45], [-1.0, -3.9, 0.4], [3.1, -0.2, 0.45], [0.6, -5.0, 0.3]].forEach(function (q) { wash(g, wobEll(R, cx + q[0] * s, b + q[1] * s, q[2] * s, q[2] * s * 0.38, 0.2, 10), WC.moss, 0.95, R, { j: 0.3 }); });
      // trees framing it, vines, ferns at its feet
      tree(g, R, w * 0.13, h * 0.9, h * 0.5);
      vine(g, R, w * 0.2, h * 0.26, h * 0.58, w * 0.01, m * 0.08); vine(g, R, w * 0.26, h * 0.22, h * 0.48, -w * 0.01, m * 0.07);
      vine(g, R, cx + 2.1 * s, b - 3.0 * s, b - 1.6 * s, s * 0.08, m * 0.06); vine(g, R, cx - 1.7 * s, b - 3.45 * s, b - 2.1 * s, -s * 0.05, m * 0.06);
      banana(g, R, w * 0.94, h * 0.9, m * 0.3);
      fern(g, R, cx - 3.4 * s, b + h * 0.02, m * 0.13, 5); fern(g, R, cx + 3.5 * s, b + h * 0.02, m * 0.12, 5);
      flowerDabs(g, R, w * 0.25, h * 0.88, w * 0.44, h * 0.98, 5, m * 0.012, [WC.lily, WC.butter, WC.lotus]);
    },
    live: function (g, w, h, t, al) {   // two little vine tips sway from the tree
      var m = Math.min(w, h);
      [[w * 0.32, h * 0.2, h * 0.36, 0], [w * 0.36, h * 0.18, h * 0.3, 1.7]].forEach(function (q) {
        var sw = Math.sin(t * 1.4 + q[3]) * m * (0.01 + 0.02 * al);
        g.strokeStyle = mix(WC.jungleDD, '#6E6A50', 0.3); g.lineWidth = Math.max(1, m * 0.004); g.lineCap = 'round';
        g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo(q[0] - sw * 0.5, (q[1] + q[2]) / 2, q[0] + sw, q[2]); g.stroke();
        g.fillStyle = WC.fern; g.beginPath(); leafAt(g, q[0] + sw, q[2], m * 0.03, m * 0.012, Math.PI / 2 + 0.6); leafAt(g, q[0] + sw * 0.6, q[2] - m * 0.04, m * 0.03, m * 0.012, Math.PI / 2 - 0.7); g.fill();
      });
    },
    busy: function (w, h) { var T = templeGeo(w, h), s = T.s; return [{ x: T.cx - 1.3 * s, y: T.base - 6.2 * s, w: 2.6 * s, h: 2.4 * s }, { x: 0, y: h * 0.08, w: w * 0.3, h: h * 0.3 }]; }
  };
  // --- mangotree (count): a big shady mango tree with a rope swing, a grassy bank, the far jungle
  function mangoGeo(w, h) { var m = Math.min(w, h); return { tx: w * 0.3, gy: h * 0.86, by: h * 0.36, sx0: w * 0.56, sx1: w * 0.66, m: m }; }
  SCENE.mangotree = {
    front: function (g, w, h, M, R) {
      var hz = h * 0.42, G0 = mangoGeo(w, h), m = G0.m, tx = G0.tx, gy = G0.gy, tw = m * 0.06;
      skyBand(g, R, w, hz + 6, M);
      ridge(g, R, w, hz * 0.8, hz + 10, h * 0.05, 4, WC.hill);
      ridge(g, R, w, hz * 1.0, hz + h * 0.12, h * 0.06, 12, WC.jungle);
      grassBank(g, R, w, hz + h * 0.08, h);
      softDot(g, tx + w * 0.06, gy, w * 0.3, '#8FA07A', 0.22);
      // the trunk and the long swing branch
      wash(g, function (t) {
        t.moveTo(tx - tw * 1.6, gy); t.quadraticCurveTo(tx - tw * 0.7, gy - h * 0.12, tx - tw * 0.8, h * 0.42); t.quadraticCurveTo(tx - tw, h * 0.3, tx - tw * 1.8, h * 0.2);
        t.lineTo(tx - tw * 0.9, h * 0.18); t.quadraticCurveTo(tx, h * 0.3, tx + tw * 0.2, h * 0.34); t.quadraticCurveTo(w * 0.48, G0.by - h * 0.03, G0.sx1 + w * 0.06, G0.by - h * 0.02);
        t.lineTo(G0.sx1 + w * 0.06, G0.by + h * 0.012); t.quadraticCurveTo(w * 0.48, G0.by + h * 0.01, tx + tw * 0.8, h * 0.44); t.quadraticCurveTo(tx + tw * 0.6, gy - h * 0.12, tx + tw * 1.7, gy); t.closePath();
      }, WC.bark, 1, R, { j: 0.4, pen: 1, penA: 0.35 });
      pen(g, Math.max(1, m * 0.003), 0.25); for (var k = 0; k < 5; k++) { var yy = h * (0.5 + k * 0.07); g.beginPath(); g.moveTo(tx - tw * 0.5, yy); g.quadraticCurveTo(tx, yy + h * 0.01, tx + tw * 0.4, yy - h * 0.005); g.stroke(); }
      // the big round canopy with a few small hanging mangoes (muted, high up — never piece-sized)
      canopy(g, R, tx + w * 0.02, h * 0.2, w * 0.24, h * 0.2, [WC.jungle, WC.fern, WC.jungleD, WC.palm], 13);
      [[-0.14, 0.27], [-0.03, 0.31], [0.1, 0.28], [0.18, 0.22], [-0.2, 0.2]].forEach(function (q) {
        var x = tx + w * q[0], y = h * q[1];
        pen(g, Math.max(0.8, m * 0.003), 0.4); g.beginPath(); g.moveTo(x, y - m * 0.02); g.lineTo(x, y - m * 0.008); g.stroke();
        wash(g, function (t) { ell(t, x, y, m * 0.012, m * 0.016, 0.3); }, WC.fruit, 1, R, { j: 0.2, pen: 0.6, penA: 0.3 });
      });
      // roots, ferns, flowers, a little basket-free picnic spot
      [[-1, 0.09], [1, 0.07]].forEach(function (q) { wash(g, function (t) { t.moveTo(tx + q[0] * tw * 1.2, gy - h * 0.02); t.quadraticCurveTo(tx + q[0] * tw * 2.2, gy - h * 0.005, tx + q[0] * w * q[1], gy + h * 0.015); t.lineTo(tx + q[0] * tw * 1.4, gy + h * 0.01); t.closePath(); }, WC.barkD, 1, R, { j: 0.2 }); });
      fern(g, R, w * 0.06, h * 0.92, m * 0.18, 6); fern(g, R, w * 0.48, h * 0.9, m * 0.1, 4);
      banana(g, R, w * 0.9, h * 0.84, m * 0.32);
      palm(g, R, w * 0.78, h * 0.58, m * 0.22, -0.1);
      flowerDabs(g, R, w * 0.36, h * 0.88, w * 0.62, h * 0.98, 7, m * 0.012, [WC.lily, WC.lotus, WC.butter, WC.lilac]);
    },
    live: function (g, w, h, t, al) {   // the rope swing sways
      var G0 = mangoGeo(w, h), m = G0.m, by = G0.by, L = h * 0.34, ang = Math.sin(t * 1.5) * (0.04 + 0.1 * al);
      var px = (G0.sx0 + G0.sx1) / 2, ex = px + Math.sin(ang) * L, ey = by + Math.cos(ang) * L, hw = (G0.sx1 - G0.sx0) / 2;
      g.strokeStyle = WC.rope; g.lineWidth = Math.max(1.5, m * 0.006); g.lineCap = 'round';
      g.beginPath(); g.moveTo(G0.sx0, by); g.lineTo(ex - hw * 0.95, ey); g.moveTo(G0.sx1, by); g.lineTo(ex + hw * 0.95, ey); g.stroke();
      g.fillStyle = WC.woodD; g.strokeStyle = rgba(PEN, 0.5); g.lineWidth = Math.max(1, m * 0.003);
      g.save(); g.translate(ex, ey); g.rotate(ang * 0.6); g.beginPath(); rrect(g, -hw * 1.15, -m * 0.008, hw * 2.3, m * 0.022, m * 0.006); g.fill(); g.stroke(); g.restore();
      g.fillStyle = WC.barkD; g.beginPath(); ell(g, G0.sx0, by + m * 0.004, m * 0.008, m * 0.006, 0); ell(g, G0.sx1, by + m * 0.004, m * 0.008, m * 0.006, 0); g.fill();
    },
    busy: function (w, h) {   // the canopy (+ its hanging mangoes), the trunk, the swing seat — mango holes stay off them
      var G0 = mangoGeo(w, h);
      return [{ x: G0.tx - w * 0.24, y: 0, w: w * 0.52, h: h * 0.42 }, { x: G0.tx - w * 0.07, y: h * 0.4, w: w * 0.14, h: G0.gy - h * 0.4 },
        { x: G0.sx0 - w * 0.02, y: G0.by + h * 0.28, w: G0.sx1 - G0.sx0 + w * 0.04, h: h * 0.08 }];
    }
  };
  // --- waterfall (animals, initial): a rocky cliff with a waterfall into a calm pool, palms on both sides
  function fallGeo(w, h) { return { x0: w * 0.47, x1: w * 0.57, top: h * 0.17, pool: h * 0.6, m: Math.min(w, h) }; }
  SCENE.waterfall = {
    front: function (g, w, h, M, R) {
      var hz = h * 0.36, F0 = fallGeo(w, h), m = F0.m;
      skyBand(g, R, w, hz + 6, M);
      ridge(g, R, w, hz * 0.78, hz + 10, h * 0.05, 5, WC.hill);
      ridge(g, R, w, hz * 1.0, hz + h * 0.14, h * 0.08, 12, WC.jungle);
      grassBank(g, R, w, hz + h * 0.12, h);
      // the cliff: stacked soft rocks behind the fall
      var cliff = [[0.28, 0.6, 0.12, 0.15], [0.4, 0.42, 0.11, 0.2], [0.64, 0.42, 0.12, 0.2], [0.75, 0.6, 0.12, 0.15], [0.44, 0.24, 0.09, 0.1], [0.6, 0.25, 0.09, 0.11], [0.52, 0.5, 0.18, 0.18]];
      cliff.forEach(function (q, i) { wash(g, wobEll(R, w * q[0], h * q[1], w * q[2], h * q[3], 0.07, 16), i % 2 ? WC.stoneD : WC.stone, 1, R, { j: 0.5, pen: 0.9, penA: 0.3 }); });
      [[0.33, 0.47, 0.06], [0.68, 0.3, 0.05], [0.42, 0.15, 0.05], [0.73, 0.5, 0.05], [0.6, 0.16, 0.04]].forEach(function (q) { wash(g, wobEll(R, w * q[0], h * q[1], w * q[2], h * 0.025, 0.2, 10), WC.moss, 0.95, R, { j: 0.3 }); });
      fern(g, R, w * 0.36, h * 0.3, m * 0.08, 4); fern(g, R, w * 0.68, h * 0.22, m * 0.07, 4);
      // the pool
      var pcx = w * 0.52, pcy = h * 0.74, prx = w * 0.4, pry = h * 0.15;
      wash(g, wobEll(R, pcx, pcy, prx * 1.04, pry * 1.12, 0.03, 24), WC.sand, 1, R, { j: 0.4 });
      wash(g, wobEll(R, pcx, pcy, prx, pry, 0.03, 24), WC.water, 1, R, { j: 0.4, pen: 0.9, penA: 0.3 });
      g.save(); g.beginPath(); ell(g, pcx, pcy, prx * 0.98, pry * 0.96, 0); g.clip();
      var pg = g.createLinearGradient(0, pcy - pry, 0, pcy + pry); pg.addColorStop(0, rgba(WC.waterD, 0.6)); pg.addColorStop(1, rgba(WC.waterL, 0.5)); g.fillStyle = pg; g.fillRect(pcx - prx, pcy - pry, prx * 2, pry * 2);
      waterLines(g, R, pcx - prx * 0.8, pcx + prx * 0.8, pcy - pry * 0.5, pcy + pry * 0.8, 14, m);
      g.restore();
      // the falling water (base sheet; streaks + foam are live)
      wash(g, function (t) { t.moveTo(F0.x0, F0.top); t.lineTo(F0.x1, F0.top); t.quadraticCurveTo(F0.x1 + w * 0.01, (F0.top + F0.pool) / 2, F0.x1 + w * 0.015, F0.pool); t.lineTo(F0.x0 - w * 0.015, F0.pool); t.quadraticCurveTo(F0.x0 - w * 0.01, (F0.top + F0.pool) / 2, F0.x0, F0.top); t.closePath(); }, WC.waterL, 1, R, { j: 0.3, pen: 0.8, penA: 0.2 });
      [[0.06, 0.5], [0.94, 0.3]].forEach(function (q) { wash(g, wobEll(R, pcx + (q[0] - 0.5) * prx * 1.9, pcy - pry * q[1], m * 0.05, m * 0.03, 0.12, 12), WC.stone, 1, R, { j: 0.3, pen: 0.8, penA: 0.3 }); });
      stone(g, R, pcx + prx * 0.62, pcy + pry * 0.35, m * 0.05, m * 0.025, true);
      pad(g, R, pcx - prx * 0.55, pcy + pry * 0.45, m * 0.045); pad(g, R, pcx - prx * 0.4, pcy + pry * 0.62, m * 0.035, WC.fernD);
      palm(g, R, w * 0.08, h * 0.8, m * 0.4, 0.22); palm(g, R, w * 0.92, h * 0.76, m * 0.34, -0.2);
      fern(g, R, w * 0.2, h * 0.96, m * 0.16, 6); banana(g, R, w * 0.8, h * 0.98, m * 0.24);
      flowerDabs(g, R, w * 0.3, h * 0.9, w * 0.7, h * 0.99, 5, m * 0.011, [WC.lily, WC.lotus, WC.butter]);
    },
    live: function (g, w, h, t, al) {   // water streaks running down, foam at the foot, rings on the pool
      var F0 = fallGeo(w, h), m = F0.m, sp = 0.55 + 0.6 * al;
      g.lineCap = 'round'; g.lineWidth = Math.max(1.2, m * 0.006);
      for (var i = 0; i < 7; i++) {
        var u = (i + 0.5) / 7, x = F0.x0 + (F0.x1 - F0.x0) * u, ph = (t * sp + i * 0.37) % 1, y0 = F0.top + (F0.pool - F0.top) * ph, L = (F0.pool - F0.top) * 0.22;
        g.strokeStyle = 'rgba(255,255,255,' + (0.85 * Math.sin(ph * Math.PI)).toFixed(3) + ')'; g.beginPath(); g.moveTo(x + (u - 0.5) * w * 0.03 * ph, y0); g.lineTo(x + (u - 0.5) * w * 0.03 * Math.min(1, ph + 0.2), Math.min(F0.pool, y0 + L)); g.stroke();
      }
      for (i = 0; i < 6; i++) { var k = Math.sin(t * 3 + i * 1.7) * 0.5 + 0.5, fx = (F0.x0 + F0.x1) / 2 + (i - 2.5) * w * 0.022; dot(g, fx, F0.pool - m * 0.005 - k * m * 0.012, m * (0.012 + 0.008 * k), 'rgba(255,255,255,0.9)'); }
      for (i = 0; i < 2; i++) { var q = (t * 0.4 + i * 0.5) % 1; g.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - q)).toFixed(3) + ')'; g.lineWidth = Math.max(1, m * 0.004); g.beginPath(); ell(g, (F0.x0 + F0.x1) / 2, F0.pool + m * 0.02, m * (0.05 + q * 0.12), m * (0.012 + q * 0.03), 0); g.stroke(); }
    },
    busy: function (w, h) { var F0 = fallGeo(w, h); return [{ x: F0.x0 - w * 0.04, y: F0.top, w: F0.x1 - F0.x0 + w * 0.08, h: F0.pool - F0.top }, { x: 0, y: h * 0.1, w: w * 0.14, h: h * 0.25 }, { x: w * 0.85, y: h * 0.12, w: w * 0.15, h: h * 0.22 }]; }
  };
  // --- treehouse (size): a big jungle tree carrying a little thatched treehouse on a wooden deck, a rope ladder to the ground
  function houseGeo(w, h) { var m = Math.min(w, h); return { tx: w * 0.4, deck: h * 0.5, hx0: w * 0.3, hx1: w * 0.56, roofT: h * 0.1, lx: w * 0.62, gy: h * 0.9, m: m }; }
  SCENE.treehouse = {
    front: function (g, w, h, M, R) {
      var hz = h * 0.44, H = houseGeo(w, h), m = H.m, tx = H.tx, tw = m * 0.07;
      skyBand(g, R, w, hz + 6, M);
      ridge(g, R, w, hz * 0.8, hz + 10, h * 0.05, 5, WC.hill);
      ridge(g, R, w, hz * 1.0, hz + h * 0.12, h * 0.07, 12, WC.jungle);
      grassBank(g, R, w, hz + h * 0.1, h);
      softDot(g, tx, H.gy, w * 0.25, '#8FA07A', 0.22);
      // the canopy behind the house, then the trunk with its root flare
      canopy(g, R, tx, h * 0.2, w * 0.3, h * 0.2, [WC.jungle, WC.jungleD, WC.fern, WC.palm], 13);
      wash(g, function (t) { t.moveTo(tx - tw * 2.2, H.gy); t.quadraticCurveTo(tx - tw, H.gy - h * 0.06, tx - tw * 0.9, h * 0.6); t.lineTo(tx - tw * 0.8, h * 0.12); t.lineTo(tx + tw * 0.8, h * 0.12); t.lineTo(tx + tw * 0.9, h * 0.6); t.quadraticCurveTo(tx + tw, H.gy - h * 0.06, tx + tw * 2.3, H.gy); t.closePath(); }, WC.bark, 1, R, { j: 0.4, pen: 1, penA: 0.35 });
      pen(g, Math.max(1, m * 0.003), 0.25); for (var k = 0; k < 4; k++) { var xx = tx + (k - 1.5) * tw * 0.45; g.beginPath(); g.moveTo(xx, h * 0.56); g.quadraticCurveTo(xx + tw * 0.15, h * 0.72, xx - tw * 0.1, H.gy - h * 0.03); g.stroke(); }
      // the deck with two diagonal braces
      [[-1], [1]].forEach(function (q) { pen(g, Math.max(2, m * 0.012), 0); g.strokeStyle = WC.woodD; g.beginPath(); g.moveTo(tx + q[0] * tw * 0.7, h * 0.64); g.lineTo(tx + q[0] * w * 0.12, H.deck + m * 0.02); g.stroke(); });
      wash(g, function (t) { rrect(t, w * 0.24, H.deck, w * 0.42, m * 0.035, m * 0.008); }, WC.wood, 1, R, { j: 0.3, pen: 1, penA: 0.4 });
      pen(g, Math.max(0.8, m * 0.002), 0.3); for (k = 1; k < 9; k++) { var dx = w * 0.24 + w * 0.42 * k / 9; g.beginPath(); g.moveTo(dx, H.deck + 1); g.lineTo(dx, H.deck + m * 0.033); g.stroke(); }
      // a little railing post on each end
      [w * 0.25, w * 0.65].forEach(function (x) { wash(g, function (t) { t.rect(x - m * 0.006, H.deck - m * 0.06, m * 0.012, m * 0.06); }, WC.woodD, 1, R, { j: 0.2 }); });
      wash(g, function (t) { t.rect(w * 0.245, H.deck - m * 0.062, w * 0.06, m * 0.01); t.rect(w * 0.59, H.deck - m * 0.062, w * 0.065, m * 0.01); }, WC.woodD, 1, R, { j: 0.2 });
      // the hut: plank walls, a round window, a door, a thatched roof
      var hy = H.deck - h * 0.24;
      wash(g, function (t) { t.rect(H.hx0, hy, H.hx1 - H.hx0, H.deck - hy); }, WC.wood, 1, R, { j: 0.3, pen: 1, penA: 0.4 });
      pen(g, Math.max(0.8, m * 0.002), 0.28); for (k = 1; k < 5; k++) { var py = hy + (H.deck - hy) * k / 5; g.beginPath(); g.moveTo(H.hx0, py); g.lineTo(H.hx1, py); g.stroke(); }
      wash(g, function (t) { rrect(t, H.hx0 + (H.hx1 - H.hx0) * 0.58, hy + (H.deck - hy) * 0.3, (H.hx1 - H.hx0) * 0.24, (H.deck - hy) * 0.7, m * 0.02); }, WC.woodDD, 1, R, { j: 0.2, pen: 0.8, penA: 0.35 });
      var wx = H.hx0 + (H.hx1 - H.hx0) * 0.28, wy = hy + (H.deck - hy) * 0.45, wr = m * 0.04;
      wash(g, function (t) { circ(t, wx, wy, wr * 1.2); }, WC.woodD, 1, R, { j: 0.2 });
      wash(g, function (t) { circ(t, wx, wy, wr); }, WC.waterL, 1, R, { j: 0.2 });
      pen(g, Math.max(1, wr * 0.12), 0.35); g.beginPath(); g.moveTo(wx - wr, wy); g.lineTo(wx + wr, wy); g.moveTo(wx, wy - wr); g.lineTo(wx, wy + wr); g.stroke();
      var roof = function (t) { t.moveTo(H.hx0 - w * 0.05, hy + h * 0.02); t.quadraticCurveTo((H.hx0 + H.hx1) / 2, H.roofT - h * 0.02, H.hx1 + w * 0.05, hy + h * 0.02); t.lineTo(H.hx1 + w * 0.03, hy + h * 0.045); t.lineTo(H.hx0 - w * 0.03, hy + h * 0.045); t.closePath(); };
      wash(g, roof, WC.thatch, 1, R, { j: 0.4, pen: 1, penA: 0.4 });
      g.save(); g.beginPath(); roof(g); g.clip(); pen(g, Math.max(0.8, m * 0.0025), 0.3); g.strokeStyle = rgba(WC.thatchD, 0.9);
      for (k = 0; k < 22; k++) { var rx = H.hx0 - w * 0.05 + (H.hx1 - H.hx0 + w * 0.1) * k / 21; g.beginPath(); g.moveTo((H.hx0 + H.hx1) / 2 + (rx - (H.hx0 + H.hx1) / 2) * 0.3, H.roofT); g.lineTo(rx, hy + h * 0.05); g.stroke(); }
      g.restore();
      // ferns and flowers at the roots
      fern(g, R, tx - tw * 2.6, H.gy + h * 0.02, m * 0.13, 5); fern(g, R, w * 0.08, h * 0.95, m * 0.18, 6);
      banana(g, R, w * 0.9, h * 0.9, m * 0.3); palm(g, R, w * 0.82, h * 0.62, m * 0.2, -0.12);
      flowerDabs(g, R, w * 0.46, h * 0.9, w * 0.74, h * 0.98, 6, m * 0.012, [WC.lily, WC.lotus, WC.butter, WC.lilac]);
    },
    live: function (g, w, h, t, al) {   // the rope ladder sways a little
      var H = houseGeo(w, h), m = H.m, top = H.deck + m * 0.03, L = H.gy - top - h * 0.03, sw = Math.sin(t * 1.3) * m * (0.006 + 0.02 * al), hw = m * 0.03;
      g.strokeStyle = WC.rope; g.lineWidth = Math.max(1.5, m * 0.005); g.lineCap = 'round';
      [-1, 1].forEach(function (sg) { g.beginPath(); g.moveTo(H.lx + sg * hw, top); g.quadraticCurveTo(H.lx + sg * hw + sw * 0.4, top + L * 0.5, H.lx + sg * hw + sw, top + L); g.stroke(); });
      g.strokeStyle = WC.woodD; g.lineWidth = Math.max(2, m * 0.009);
      for (var k = 1; k <= 6; k++) { var u = k / 6.4, x = H.lx + sw * u * u, y = top + L * u; g.beginPath(); g.moveTo(x - hw * 1.05, y); g.lineTo(x + hw * 1.05, y); g.stroke(); }
    },
    busy: function (w, h) { var H = houseGeo(w, h); return [{ x: H.hx0 - w * 0.06, y: H.roofT - h * 0.03, w: H.hx1 - H.hx0 + w * 0.12, h: H.deck - H.roofT + h * 0.06 }]; }
  };
  // --- vinewall (letters, numbers, sums): an old mossy stone wall hung with leafy vines and hanging flower clusters (no letters)
  function wallGeo(w, h) {
    var xs = [0.06, 0.18, 0.31, 0.45, 0.58, 0.71, 0.84, 0.95], ls = [0.5, 0.32, 0.62, 0.28, 0.55, 0.36, 0.6, 0.3];
    return { m: Math.min(w, h), vines: xs.map(function (x, i) { return { x: w * x, len: h * ls[i], sway: (i % 2 ? 1 : -1) * w * 0.012 }; }), gy: h * 0.86 };
  }
  var CLUSTER = [WC.lotus, WC.butter, WC.lilac, WC.lily];
  SCENE.vinewall = {
    front: function (g, w, h, M, R) {
      var W0 = wallGeo(w, h), m = W0.m;
      skyBand(g, R, w, h * 0.2, M);
      // the wall: soft cream-stone blocks
      wash(g, function (t) { t.rect(-4, h * 0.08, w + 8, h); }, '#ECE4D4', 1, R, { j: 0.4, edge: 0.1 });
      var bh = h * 0.1, bw = w * 0.13;
      for (var row = 0, y = h * 0.1; y < W0.gy; y += bh, row++) for (var x = (row % 2 ? -bw * 0.5 : 0); x < w; x += bw) {
        wash(g, function (t) { rrect(t, x + 2, y + 2, bw - 4, bh - 4, m * 0.01); }, R() > 0.7 ? WC.stoneD : WC.stone, 0.55, R, { j: 0.5, pen: 0.7, penA: 0.16 });
      }
      [[0.12, 0.62], [0.4, 0.45], [0.7, 0.7], [0.86, 0.38], [0.24, 0.3], [0.56, 0.8]].forEach(function (q) { wash(g, wobEll(R, w * q[0], h * q[1], w * 0.06, h * 0.03, 0.2, 10), WC.moss, 0.9, R, { j: 0.4 }); });
      // the leafy fringe along the top
      ridge(g, R, w, h * 0.04, -4, -h * 0.07, 14, WC.jungleD); canopy(g, R, w * 0.25, h * 0.03, w * 0.22, h * 0.07, [WC.jungle, WC.fern, WC.jungleD], 7); canopy(g, R, w * 0.75, h * 0.03, w * 0.24, h * 0.07, [WC.fern, WC.jungle, WC.jungleD], 7);
      wash(g, function (t) { t.rect(-4, -4, w + 8, h * 0.05); }, WC.jungleD, 1, R, { j: 0.3, edge: 0.1 });
      // hanging vines
      W0.vines.forEach(function (v) { vine(g, R, v.x, h * 0.04, h * 0.04 + v.len, v.sway, m * 0.15); });
      // the mossy ground with ferns and pebbles
      wash(g, function (t) { t.moveTo(-6, W0.gy); for (var k = 0; k <= 10; k++) t.quadraticCurveTo(-6 + (w + 12) * (k - 0.5) / 10, W0.gy - h * 0.025, -6 + (w + 12) * k / 10, W0.gy); t.lineTo(w + 6, h + 6); t.lineTo(-6, h + 6); t.closePath(); }, WC.moss, 1, R, { j: 0.5, edge: 1 });
      fern(g, R, w * 0.08, h, m * 0.2, 6); fern(g, R, w * 0.5, h, m * 0.14, 5); fern(g, R, w * 0.93, h, m * 0.2, 6);
      [[0.28, 0.95], [0.34, 0.97], [0.68, 0.94], [0.75, 0.97]].forEach(function (q) { stone(g, R, w * q[0], h * q[1], m * 0.03, m * 0.016, false); });
    },
    live: function (g, w, h, t, al) {   // hanging flower clusters swing at the vine tips
      var W0 = wallGeo(w, h), m = W0.m;
      W0.vines.forEach(function (v, i) {
        if (i % 2) return;
        var ex = v.x + v.sway, ey = h * 0.04 + v.len, sw = Math.sin(t * 1.2 + i) * (0.08 + 0.15 * al), col = CLUSTER[(i / 2) % CLUSTER.length];
        g.save(); g.translate(ex, ey); g.rotate(sw);
        g.strokeStyle = mix(WC.jungleDD, '#6E6A50', 0.3); g.lineWidth = Math.max(1, m * 0.004); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, m * 0.05); g.stroke();
        for (var k = 0; k < 6; k++) {
          var a = (k - 2.5) * 0.42, r = m * (0.085 - Math.abs(k - 2.5) * 0.01), fx = Math.sin(a) * r * 0.9, fy = m * 0.03 + Math.cos(a) * r;
          g.fillStyle = col; g.strokeStyle = rgba(mix(col, '#6A5848', 0.4), 0.6); g.lineWidth = 1;
          g.beginPath(); g.moveTo(fx - m * 0.02, fy - m * 0.012); g.quadraticCurveTo(fx, fy + m * 0.05, fx + m * 0.02, fy - m * 0.012); g.closePath(); g.fill(); g.stroke();
        }
        g.fillStyle = WC.fern; g.beginPath(); leafAt(g, 0, m * 0.02, m * 0.05, m * 0.018, 0.4); leafAt(g, 0, m * 0.02, m * 0.05, m * 0.018, Math.PI - 0.4); g.fill(); dot(g, 0, m * 0.04, m * 0.01, WC.butterD);
        g.restore();
      });
    },
    busy: function (w, h) { return [{ x: 0, y: 0, w: w, h: h * 0.12 }]; }
  };

  function moodOver(g, w, h, M) {
    var m = Math.min(w, h);
    if (M.glow) softDot(g, w * 0.84, h * 0.08, Math.max(w, h) * 0.5, '#FFF1C8', 0.28);
    g.fillStyle = M.over; g.fillRect(0, 0, w, h);
    if (M.mist) {   // winter: two soft mist bands across the painting
      [[0.46, 0.08], [0.74, 0.07]].forEach(function (q) {
        var y = h * q[0], hh = h * q[1], gr = g.createLinearGradient(0, y - hh, 0, y + hh);
        gr.addColorStop(0, 'rgba(246,248,247,0)'); gr.addColorStop(0.5, 'rgba(246,248,247,0.42)'); gr.addColorStop(1, 'rgba(246,248,247,0)');
        g.fillStyle = gr; g.fillRect(0, y - hh, w, hh * 2);
      });
    }
    if (M.rain) { var gv = g.createLinearGradient(0, 0, 0, h); gv.addColorStop(0, 'rgba(120,140,130,0.08)'); gv.addColorStop(1, 'rgba(120,140,130,0)'); g.fillStyle = gv; g.fillRect(0, 0, w, h); }
    void m;
  }
  function sceneFront(g, scene, mi, w, h) {
    var sd = SCENE[scene], M = MOOD[mi], seed = hashS(scene);
    paper(g, w, h, seed);
    g.save(); sd.front(g, w, h, M, rnd(seed + 3)); g.restore();
    moodOver(g, w, h, M);
    grain(g, w, h, seed);
  }
  function sceneLive(g, scene, mi, w, h, t, al) {
    var sd = SCENE[scene], M = MOOD[mi], i, m = Math.min(w, h);
    if (sd.live) { g.save(); sd.live(g, w, h, t, al, M); g.restore(); }
    if (M.rain) {   // the rainy season: a light shower slanting 8°
      g.save(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, m * 0.003); g.lineCap = 'round'; g.beginPath();
      for (i = 0; i < 26; i++) {
        var hs = (i * 0.618034) % 1, ph = (t * 0.9 + hs * 3.1) % 1, x = ((hs * w * 1.7 + ph * h * 0.14) % (w + 20)) - 10, y = ph * (h + 30) - 15, L = m * 0.04;
        g.moveTo(x, y); g.lineTo(x - L * 0.14, y + L);
      }
      g.stroke(); g.restore();
    }
    if (M.mist) {   // winter: a slow drifting mist puff
      var mx = ((t * 0.012 + 0.3) % 1.4) * (w + m * 0.8) - m * 0.4;
      softDot(g, mx, h * 0.6, m * 0.3, '#F6F8F7', 0.3);
    }
    if (M.petals) for (i = 0; i < 4; i++) {   // spring: a few blossom petals drifting down
      var q = (t * 0.05 + i * 0.27) % 1, px = w * ((0.15 + i * 0.23 + Math.sin(t * 0.7 + i) * 0.03) % 1), py = q * h;
      g.save(); g.translate(px, py); g.rotate(t * 1.5 + i); g.fillStyle = rgba(WC.lotus, 0.9 * Math.sin(q * Math.PI)); g.beginPath(); ell(g, 0, 0, m * 0.009, m * 0.005, 0); g.fill(); g.restore();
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
  // --- the chunky carved teak frame (crisp wood, not gouache): moss and tiny vine leaves on the corners, lotus-bud pegs
  var TEAK = { b: '#C99A68', d: '#8E6A43', l: '#E8C79A', grain: '#A77B4E', moss: '#A9BF86', mossD: '#86A066', mossL: '#C9D9A6', vine: '#7E9A5E' };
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
  /** a closed pink-blush lotus bud sitting in a little sage leaf cup (the frame's corner pegs) */
  function budPeg(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(70,45,22,0.3)'; ctx.beginPath(); ell(ctx, x + r * 0.2, y + r * 0.75, r * 1.05, r * 0.42, 0); ctx.fill();
    // the leaf cup
    ctx.fillStyle = '#A9C79A'; ctx.strokeStyle = '#6E8F62'; ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * 0.1); ctx.quadraticCurveTo(x - r * 0.9, y + r * 0.85, x, y + r * 0.78); ctx.quadraticCurveTo(x + r * 0.9, y + r * 0.85, x + r * 1.05, y + r * 0.1); ctx.quadraticCurveTo(x, y + r * 0.45, x - r * 1.05, y + r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    // the bud
    var bud = function (t) { t.moveTo(x, y - r * 1.2); t.bezierCurveTo(x + r * 0.9, y - r * 0.5, x + r * 0.8, y + r * 0.45, x, y + r * 0.55); t.bezierCurveTo(x - r * 0.8, y + r * 0.45, x - r * 0.9, y - r * 0.5, x, y - r * 1.2); t.closePath(); };
    var gr = ctx.createLinearGradient(x - r, y - r, x + r, y + r * 0.6); gr.addColorStop(0, '#F8E3E6'); gr.addColorStop(0.55, '#EBC3C8'); gr.addColorStop(1, '#D59DA8');
    ctx.fillStyle = gr; ctx.strokeStyle = '#B07F89'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.beginPath(); bud(ctx); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(176,127,137,0.75)'; ctx.lineWidth = Math.max(0.8, r * 0.08);
    ctx.beginPath(); ctx.moveTo(x - r * 0.1, y + r * 0.5); ctx.quadraticCurveTo(x - r * 0.65, y - r * 0.2, x - r * 0.05, y - r * 1.05); ctx.moveTo(x + r * 0.1, y + r * 0.5); ctx.quadraticCurveTo(x + r * 0.6, y - r * 0.1, x + r * 0.25, y - r * 0.85); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, x - r * 0.32, y - r * 0.35, r * 0.16, r * 0.3, 0.3); ctx.fill();
  }
  function mossTuft(ctx, R, x, y, s) {
    for (var i = 0; i < 6; i++) {
      var a = R() * TAU, d = R() * s * 0.7, rr = s * (0.28 + R() * 0.25);
      ctx.fillStyle = i % 3 === 0 ? TEAK.mossD : i % 3 === 1 ? TEAK.moss : TEAK.mossL; ctx.beginPath(); ell(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, rr, rr * 0.72, 0); ctx.fill();
    }
    for (i = 0; i < 5; i++) dot(ctx, x + (R() - 0.5) * s * 1.3, y + (R() - 0.5) * s * 0.9, Math.max(0.6, s * 0.06), 'rgba(240,248,220,0.85)');
  }
  function frameVine(ctx, R, pts, s) {   // a thin vine along the frame with tiny leaves
    ctx.strokeStyle = TEAK.vine; ctx.lineWidth = Math.max(1, s * 0.09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); ctx.stroke();
    for (var k = 1; k <= 5; k++) {
      var u = k / 6, v = 1 - u, px = v * v * pts[0][0] + 2 * v * u * pts[1][0] + u * u * pts[2][0], py = v * v * pts[0][1] + 2 * v * u * pts[1][1] + u * u * pts[2][1];
      var a = (k % 2 ? -1 : 1) * 1.1 + Math.atan2(pts[2][1] - pts[0][1], pts[2][0] - pts[0][0]);
      ctx.fillStyle = k % 2 ? '#A9C79A' : '#93B383'; ctx.strokeStyle = '#6E8F62'; ctx.lineWidth = Math.max(0.6, s * 0.04);
      ctx.beginPath(); leafAt(ctx, px, py, s * 0.75, s * 0.3, a); ctx.fill(); ctx.stroke();
    }
  }
  function drawFrameVec(ctx, w, h, r, F) {
    var R0 = r + F * 0.75, ox = -F, oy = -F, ow = w + 2 * F, oh = h + 2 * F;
    ctx.save();
    // a soft drop shadow under the frame
    ctx.fillStyle = 'rgba(60,50,30,0.16)'; ctx.beginPath(); rrect(ctx, ox + 3, oy + 12, ow + 4, oh + 4, R0 + 2); ctx.fill();
    ctx.fillStyle = 'rgba(60,50,30,0.16)'; ctx.beginPath(); rrect(ctx, ox + 2, oy + 6, ow, oh, R0); ctx.fill();
    // the frame body: warm teak with a vertical light gradient
    var gr = ctx.createLinearGradient(0, oy, 0, oy + oh); gr.addColorStop(0, '#D8AC7A'); gr.addColorStop(0.5, TEAK.b); gr.addColorStop(1, '#B98A58');
    ctx.fillStyle = gr; ctx.beginPath(); rrect(ctx, ox, oy, ow, oh, R0); ctx.fill();
    // wood grain (soft wavy lines, only on the frame ring)
    ctx.save(); ctx.beginPath(); rrect(ctx, ox, oy, ow, oh, R0); rrect(ctx, -F * 0.25, -F * 0.25, w + F * 0.5, h + F * 0.5, r + F * 0.15); ctx.clip('evenodd');
    var RG = rnd(31 + Math.round(w)); ctx.strokeStyle = rgba(TEAK.grain, 0.38); ctx.lineWidth = Math.max(1, F * 0.05);
    for (var yy = oy + F * 0.16; yy < oy + oh; yy += F * (0.2 + RG() * 0.16)) {
      var a = (RG() - 0.5) * F * 0.25; ctx.beginPath(); ctx.moveTo(ox, yy); ctx.bezierCurveTo(ox + ow * 0.3, yy + a, ox + ow * 0.6, yy - a, ox + ow, yy + a * 0.5); ctx.stroke();
    }
    for (var kk = 0; kk < 4; kk++) { var kx = ox + ow * (0.15 + RG() * 0.7), ky = RG() > 0.5 ? oy + F * 0.5 : oy + oh - F * 0.5; ctx.beginPath(); ell(ctx, kx, ky, F * 0.18, F * 0.07, 0); ctx.stroke(); }
    // the carved groove running round the middle of the frame (a dark cut + a lit lip)
    ctx.strokeStyle = rgba(TEAK.d, 0.7); ctx.lineWidth = Math.max(1, F * 0.09); ctx.beginPath(); rrect(ctx, ox + F * 0.42, oy + F * 0.42, ow - F * 0.84, oh - F * 0.84, R0 - F * 0.4); ctx.stroke();
    ctx.strokeStyle = rgba(TEAK.l, 0.7); ctx.lineWidth = Math.max(0.8, F * 0.05); ctx.beginPath(); rrect(ctx, ox + F * 0.42 + F * 0.07, oy + F * 0.42 + F * 0.07, ow - F * 0.84, oh - F * 0.84, R0 - F * 0.4); ctx.stroke();
    // little carved lotus petals at the middle of each side
    [[w / 2, oy + F * 0.42, 0], [w / 2, h + F * 0.58, Math.PI], [ox + F * 0.42, h / 2, -Math.PI / 2], [w + F * 0.58, h / 2, Math.PI / 2]].forEach(function (q) {
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(q[2]);
      [-0.7, 0, 0.7].forEach(function (an) { ctx.fillStyle = rgba(TEAK.d, 0.55); ctx.beginPath(); leafAt(ctx, 0, F * 0.12, F * 0.42, F * 0.13, -Math.PI / 2 + an); ctx.fill(); ctx.strokeStyle = rgba(TEAK.l, 0.6); ctx.lineWidth = Math.max(0.6, F * 0.03); ctx.stroke(); });
      ctx.restore();
    });
    ctx.restore();
    // the bevel: a light rim top-left, a darker rim bottom-right, a crisp outline
    var bg = ctx.createLinearGradient(ox, oy, ox + ow, oy + oh); bg.addColorStop(0, rgba(TEAK.l, 0.95)); bg.addColorStop(0.5, rgba(TEAK.l, 0.1)); bg.addColorStop(0.5, rgba(TEAK.d, 0.05)); bg.addColorStop(1, rgba(TEAK.d, 0.6));
    ctx.strokeStyle = bg; ctx.lineWidth = Math.max(2, F * 0.16); ctx.beginPath(); rrect(ctx, ox + F * 0.1, oy + F * 0.1, ow - F * 0.2, oh - F * 0.2, R0 - F * 0.1); ctx.stroke();
    ctx.strokeStyle = TEAK.d; ctx.lineWidth = 2.2; ctx.beginPath(); rrect(ctx, ox, oy, ow, oh, R0); ctx.stroke();
    // the inner sloped lip down to the painting (darker on the top / left: it is in shade)
    var lip = F * 0.26, ig = ctx.createLinearGradient(-lip, -lip, w + lip, h + lip); ig.addColorStop(0, '#A57A4C'); ig.addColorStop(1, '#DDB98A');
    ctx.fillStyle = ig; ctx.beginPath(); rrect(ctx, -lip, -lip, w + 2 * lip, h + 2 * lip, r + lip * 0.6); ctx.fill();
    ctx.strokeStyle = rgba(TEAK.d, 0.85); ctx.lineWidth = 1.4; ctx.beginPath(); rrect(ctx, -lip, -lip, w + 2 * lip, h + 2 * lip, r + lip * 0.6); ctx.stroke();
    // moss on the corners + tiny vines creeping along the top-left and bottom-right
    var RM = rnd(77 + Math.round(h)), po = F * 0.5;
    if (F > 4) {
      frameVine(ctx, RM, [[ox + F * 0.4, oy + F * 0.9], [ox + F * 0.6, oy + F * 0.35], [ox + Math.min(ow * 0.22, F * 7), oy + F * 0.3]], F * 0.45);
      frameVine(ctx, RM, [[w + F * 0.55, h + F * 0.1], [w + F * 0.55, h + F * 0.6], [w - Math.min(ow * 0.2, F * 6), h + F * 0.7]], F * 0.42);
      mossTuft(ctx, RM, -po + F * 0.55, -po + F * 0.1, F * 0.45); mossTuft(ctx, RM, w + po - F * 0.1, -po + F * 0.5, F * 0.38);
      mossTuft(ctx, RM, -po + F * 0.1, h + po - F * 0.45, F * 0.4); mossTuft(ctx, RM, w + po - F * 0.5, h + po - F * 0.05, F * 0.48);
      mossTuft(ctx, RM, w * 0.36, h + F * 0.92, F * 0.3);
    }
    // 4 lotus-bud corner pegs
    var pr = Math.max(4, F * 0.3);
    [[-po, -po], [w + po, -po], [-po, h + po], [w + po, h + po]].forEach(function (q) { budPeg(ctx, q[0], q[1], pr); });
    ctx.restore();
  }
  /** one bamboo pole from (xa, ya) to (xb, yb), width wd: a sage-khaki cane with darker nodes */
  function bambooPole(ctx, xa, ya, xb, yb, wd, alpha) {
    var dx = xb - xa, dy = yb - ya, L = Math.hypot(dx, dy); if (!(L > 1)) return;
    ctx.save(); if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.translate(xa, ya); ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    var gr = ctx.createLinearGradient(-wd / 2, 0, wd / 2, 0); gr.addColorStop(0, '#B3B077'); gr.addColorStop(0.35, '#DEDBA8'); gr.addColorStop(0.6, '#C9C68E'); gr.addColorStop(1, '#A29E66');
    ctx.fillStyle = gr; ctx.strokeStyle = '#86834F'; ctx.lineWidth = Math.max(1.2, wd * 0.1);
    ctx.beginPath(); rrect(ctx, -wd / 2, 0, wd, L, Math.min(wd * 0.3, L / 2)); ctx.fill(); ctx.stroke();
    var step = wd * 3.4, n = Math.floor(L / step);
    for (var i = 1; i <= n; i++) {
      var y = i * step - wd * 0.7; if (y > L - wd * 0.5) break;
      ctx.fillStyle = '#A29E66'; ctx.beginPath(); rrect(ctx, -wd * 0.56, y - wd * 0.09, wd * 1.12, wd * 0.18, wd * 0.08); ctx.fill();
      ctx.strokeStyle = 'rgba(240,238,200,0.8)'; ctx.lineWidth = Math.max(0.8, wd * 0.07); ctx.beginPath(); ctx.moveTo(-wd * 0.4, y + wd * 0.16); ctx.lineTo(wd * 0.25, y + wd * 0.16); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(250,248,220,0.55)'; ctx.lineWidth = Math.max(0.8, wd * 0.12); ctx.beginPath(); ctx.moveTo(-wd * 0.18, wd * 0.3); ctx.lineTo(-wd * 0.18, L - wd * 0.3); ctx.stroke();
    ctx.restore();
  }
  /** the easel = two bamboo poles planted in the shallows behind the frame, a bamboo rest bar under it, vine ties (origin =
   *  board top-left; call BEFORE drawBoard; board.ground = the water surface in board-local y, default 1.6 × h) */
  function drawEaselLegs(ctx, board) {
    if (!ctx || !board) return;
    var w = num(board.w, 0), h = num(board.h, 0); if (!(w > 4 && h > 4)) return;
    var F = num(board.frame, 22), gy = num(board.ground, h * 1.6), top = h * 0.2; if (!(gy > top + 4)) return;
    var lw = Math.max(9, Math.min(w * 0.032, 26));
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var legs = [[w * 0.22, w * 0.19], [w * 0.78, w * 0.81]];
    legs.forEach(function (q) {
      // the submerged bit (faint, wobbly under the water) + ripple rings at the foot
      bambooPole(ctx, q[1], gy - 1, q[1] + lw * 0.1, gy + lw * 1.4, lw * 0.96, 0.35);
      bambooPole(ctx, q[0], top - F, q[1], gy, lw);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, lw * 0.12);
      ctx.beginPath(); ell(ctx, q[1], gy + 1, lw * 1.2, lw * 0.3, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ell(ctx, q[1], gy + 2, lw * 2.0, lw * 0.48, 0); ctx.stroke();
    });
    // the rest bar just under the frame + vine ties where it crosses the poles
    var by = h + F + lw * 0.28;
    if (by < gy - lw) {
      bambooPole(ctx, w * 0.12, by, w * 0.88, by, lw * 0.85);
      legs.forEach(function (q, i) {
        var u = (by - (top - F)) / (gy - (top - F)), px = q[0] + (q[1] - q[0]) * u;
        ctx.strokeStyle = '#7E9A5E'; ctx.lineWidth = Math.max(1.5, lw * 0.18);
        ctx.beginPath(); for (var k = -1; k <= 1; k++) { ctx.moveTo(px - lw * 0.7, by + k * lw * 0.32 - lw * 0.25); ctx.lineTo(px + lw * 0.7, by + k * lw * 0.32 + lw * 0.25); } ctx.stroke();
        ctx.fillStyle = i ? '#93B383' : '#A9C79A'; ctx.strokeStyle = '#6E8F62'; ctx.lineWidth = Math.max(0.8, lw * 0.06);
        ctx.beginPath(); leafAt(ctx, px + (i ? 1 : -1) * lw * 0.6, by + lw * 0.35, lw * 1.1, lw * 0.38, i ? 0.6 : Math.PI - 0.6); ctx.fill(); ctx.stroke();
      });
    }
    // a little leaf sprouting from a node of the right pole
    var sy = gy - (gy - by) * 0.45, sx = legs[1][0] + (legs[1][1] - legs[1][0]) * ((sy - (top - F)) / (gy - (top - F)));
    if (sy > by + lw && sy < gy - lw) { ctx.fillStyle = '#B9CF9E'; ctx.strokeStyle = '#7E9A5E'; ctx.lineWidth = Math.max(0.8, lw * 0.07); ctx.beginPath(); leafAt(ctx, sx + lw * 0.4, sy, lw * 1.8, lw * 0.4, -0.5); ctx.fill(); ctx.stroke(); }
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
    // the painting lies deeper than the frame: an inner shadow along the top and left edges
    var d = Math.max(6, Math.min(w, h) * 0.03);
    var sg = ctx.createLinearGradient(0, 0, 0, d); sg.addColorStop(0, 'rgba(80,55,30,0.28)'); sg.addColorStop(1, 'rgba(80,55,30,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, w, d);
    sg = ctx.createLinearGradient(0, 0, d, 0); sg.addColorStop(0, 'rgba(80,55,30,0.22)'); sg.addColorStop(1, 'rgba(80,55,30,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, d, h);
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

  // ================================================================= TRAY — a faint cool water shade along a tray row
  function drawTray(ctx, tray, season, opt) {
    if (!ctx || !tray) return;
    opt = opt || {};
    var x = num(tray.x, 0), y = num(tray.y, 0), w = num(tray.w, 0), h = num(tray.h, 0); if (!(w > 4 && h > 4)) return;
    var mi = moodIdx(season), item = num(opt.item, 112), gy = num(opt.ground, y + h);
    ctx.save();
    var a = mi === 3 ? 0.13 : 0.1;
    var gr = ctx.createLinearGradient(0, gy - item * 0.16, 0, gy + 6);
    gr.addColorStop(0, 'rgba(40,96,90,0)'); gr.addColorStop(1, 'rgba(40,96,90,' + a.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.beginPath(); ell(ctx, x + w / 2, gy, w * 0.52, item * 0.16, 0); ctx.fill();
    (tray.spots || []).forEach(function (s) {
      var sx = num(s.x, 0);
      var rg = ctx.createRadialGradient(sx, gy - 2, 0, sx, gy - 2, item * 0.42);
      rg.addColorStop(0, 'rgba(40,96,90,' + (a * 1.4).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(40,96,90,0)');
      ctx.fillStyle = rg; ctx.save(); ctx.translate(sx, gy - 2); ctx.scale(1, 0.22); ctx.translate(-sx, -(gy - 2));
      ctx.beginPath(); circ(ctx, sx, gy - 2, item * 0.42); ctx.fill(); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================= POND ROW: the MOSSY ROCK + REEDS (DESIGN §E.3 / §E.5)
  // drawTrain(ctx, line, season, t) draws one pond row of `w.lines[i]` in WORLD px (no transform needed), BEHIND the leaves:
  //   line = { x0, x1, y, groundY, ox, wagons: [{x0, x1}], tractor: {x, y, w, h, dir}, lid?, jolt?, a, item? }
  //   • wagons / y / groundY = the row's water segments and surface: render draws the water band + shimmer, so the row itself
  //     only adds a very soft darker water shade under the leaves' spots.
  //   • tractor = { x: LEFT, y: TOP, w, h } = the ROCK box, CURRENT; the rock sits in the water with its waterline at y + h
  //     (missing h → 0.82·w). Reeds and two cattails rise from behind it (≤ ≈ 1.15·h above the waterline), swaying with time;
  //     `line.lid` (0..1.25, the old chest lid) adds an extra sway / lean; a little stream trickles in over its right shoulder.
  //   • line.jolt = a springy squash (−1 … 1, clamped; 1 = 10 % squash) about the rock's bottom centre + a reed kick.
  //   • a (0..1) fades the whole row (globalAlpha); item (px) = the piece size, else tractor.w / 0.95, else 112.
  //   • bob / wheelA / vx are accepted and ignored.
  var ROCK = { top: '#CFCCBC', bot: '#A6A391', shade: '#928E7A', line: '#77735F', moss: '#A9BF86', mossL: '#C6D6A4', mossD: '#86A066' };
  var REED = [['#CDD0A0', '#9C9F6C'], ['#B9C48F', '#8E9963'], ['#D7D6A8', '#A5A472']];
  function reedBlade(ctx, bx, by, H, lean, wd, col) {
    var tx = bx + lean * H, ty = by - H;
    ctx.fillStyle = col[0]; ctx.strokeStyle = col[1]; ctx.lineWidth = Math.max(0.8, wd * 0.25);
    ctx.beginPath(); ctx.moveTo(bx - wd, by); ctx.quadraticCurveTo(bx - wd * 0.6 + lean * H * 0.4, by - H * 0.55, tx, ty); ctx.quadraticCurveTo(bx + wd * 0.6 + lean * H * 0.45, by - H * 0.5, bx + wd, by); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  function cattail(ctx, bx, by, H, lean, s) {
    var tx = bx + lean * H, ty = by - H, mx = bx + lean * H * 0.4, my = by - H * 0.55;
    ctx.strokeStyle = '#9C9F6C'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
    var u = 0.8, v = 1 - u, hx = v * v * bx + 2 * v * u * mx + u * u * tx, hy = v * v * by + 2 * v * u * my + u * u * ty, ang = Math.atan2(ty - my, tx - mx);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#B08F72'; ctx.strokeStyle = '#7E624A'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.beginPath(); rrect(ctx, -s * 0.045, -s * 0.13, s * 0.09, s * 0.26, s * 0.045); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,220,0.45)'; ctx.fillRect(-s * 0.03, -s * 0.1, s * 0.02, s * 0.18);
    ctx.restore();
  }
  function drawRock(ctx, tr, lidV, joltV, t, mi) {
    var w = num(tr.w, 0); if (!(w > 4)) return;
    var h = num(tr.h, w * 0.82); if (!(h > 4)) h = w * 0.82;
    var x = num(tr.x, 0), yb = num(tr.y, 0) + h, jl = Math.max(-1, Math.min(1, num(joltV, 0))), j = jl * 0.1;
    var L = Math.max(0, Math.min(1.25, num(lidV, 0))), sway = Math.sin(t * 1.3) * 0.05 + L * 0.1 + jl * 0.12, lw = Math.max(1.5, w * 0.02);
    ctx.save(); ctx.translate(x + w / 2, yb); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the reeds and cattails behind the rock
    for (var i = 0; i < 6; i++) {
      var bx = (-0.34 + i * 0.13) * w, H = h * (0.72 + 0.4 * (((i * 37) % 7) / 7)), ln = (i - 2.5) * 0.06 + sway * (0.6 + 0.08 * i) + Math.sin(t * 1.7 + i) * 0.02;
      reedBlade(ctx, bx, -h * 0.18, H, ln, w * 0.028, REED[i % 3]);
    }
    cattail(ctx, -w * 0.18, -h * 0.2, h * 1.05, -0.08 + sway * 0.8, w); cattail(ctx, w * 0.1, -h * 0.2, h * 0.88, 0.1 + sway * 0.9, w);
    // the rock (squashes on a jolt)
    ctx.save(); ctx.scale(1 + j * 0.6, 1 - j);
    var rk = function (c) { c.moveTo(-w * 0.5, h * 0.04); c.bezierCurveTo(-w * 0.53, -h * 0.4, -w * 0.22, -h * 0.62, w * 0.04, -h * 0.58); c.bezierCurveTo(w * 0.3, -h * 0.56, w * 0.53, -h * 0.36, w * 0.5, h * 0.04); c.closePath(); };
    var gr = ctx.createLinearGradient(0, -h * 0.6, 0, 0); gr.addColorStop(0, ROCK.top); gr.addColorStop(1, ROCK.bot);
    ctx.fillStyle = gr; ctx.beginPath(); rk(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); rk(ctx); ctx.clip();
    ctx.fillStyle = rgba(ROCK.shade, 0.55); ctx.beginPath(); ell(ctx, w * 0.36, -h * 0.12, w * 0.3, h * 0.42, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ell(ctx, -w * 0.22, -h * 0.36, w * 0.14, h * 0.07, -0.4); ctx.fill();
    ctx.strokeStyle = rgba(ROCK.line, 0.35); ctx.lineWidth = Math.max(1, w * 0.01); ctx.beginPath(); ctx.moveTo(-w * 0.2, -h * 0.12); ctx.quadraticCurveTo(-w * 0.05, -h * 0.2, w * 0.08, -h * 0.1); ctx.moveTo(w * 0.15, -h * 0.36); ctx.lineTo(w * 0.24, -h * 0.26); ctx.stroke();
    // the moss cap with a few drips
    ctx.fillStyle = ROCK.moss; ctx.beginPath(); ctx.moveTo(-w * 0.46, -h * 0.26);
    ctx.bezierCurveTo(-w * 0.4, -h * 0.55, -w * 0.12, -h * 0.66, w * 0.08, -h * 0.62); ctx.bezierCurveTo(w * 0.28, -h * 0.6, w * 0.42, -h * 0.5, w * 0.44, -h * 0.34);
    ctx.quadraticCurveTo(w * 0.3, -h * 0.38, w * 0.26, -h * 0.28); ctx.quadraticCurveTo(w * 0.2, -h * 0.4, w * 0.06, -h * 0.4); ctx.quadraticCurveTo(-w * 0.04, -h * 0.24, -w * 0.12, -h * 0.38); ctx.quadraticCurveTo(-w * 0.3, -h * 0.36, -w * 0.46, -h * 0.26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = ROCK.mossD; ctx.lineWidth = Math.max(1, w * 0.012); ctx.stroke();
    for (i = 0; i < 7; i++) dot(ctx, w * (-0.32 + i * 0.1), -h * (0.48 + 0.08 * Math.sin(i * 2.1)), Math.max(0.8, w * 0.016), ROCK.mossL);
    // the waterline: the bottom of the rock sits under water
    var wl = ctx.createLinearGradient(0, -h * 0.1, 0, h * 0.04); wl.addColorStop(0, 'rgba(159,207,196,0)'); wl.addColorStop(1, 'rgba(159,207,196,0.75)');
    ctx.fillStyle = wl; ctx.fillRect(-w * 0.6, -h * 0.1, w * 1.2, h * 0.16);
    ctx.restore();
    ctx.strokeStyle = ROCK.line; ctx.lineWidth = lw; ctx.beginPath(); rk(ctx); ctx.stroke();
    ctx.restore();
    // two short reeds in front
    reedBlade(ctx, -w * 0.42, h * 0.02, h * 0.42, -0.25 + sway * 0.5, w * 0.022, REED[1]); reedBlade(ctx, -w * 0.32, h * 0.03, h * 0.3, 0.1 + sway * 0.5, w * 0.02, REED[2]);
    // the little stream trickling in over the right shoulder
    var sx0 = w * 0.3, sy0 = -h * 0.52, sx1 = w * 0.52, sy1 = 0;
    ctx.strokeStyle = 'rgba(228,243,240,0.9)'; ctx.lineWidth = Math.max(2, w * 0.05); ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.quadraticCurveTo(w * 0.5, -h * 0.5, sx1, sy1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, w * 0.014); ctx.beginPath(); ctx.moveTo(sx0 + w * 0.02, sy0 - h * 0.01); ctx.quadraticCurveTo(w * 0.49, -h * 0.5, sx1 - w * 0.01, sy1); ctx.stroke();
    for (i = 0; i < 3; i++) {
      var ph = (t * 1.4 + i / 3) % 1, u = ph, v = 1 - u, px = v * v * sx0 + 2 * v * u * w * 0.5 + u * u * sx1, py = v * v * sy0 + 2 * v * u * (-h * 0.5) + u * u * sy1;
      dot(ctx, px + w * 0.02, py, Math.max(1, w * 0.018), 'rgba(255,255,255,0.95)');
    }
    for (i = 0; i < 2; i++) { var q = (t * 0.9 + i * 0.5) % 1; ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, w * 0.012); ctx.beginPath(); ell(ctx, sx1, sy1 + h * 0.02, w * (0.05 + q * 0.12), h * (0.02 + q * 0.04), 0); ctx.stroke(); }
    // a soft ring round the rock's foot
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, w * 0.014); ctx.beginPath(); ctx.ellipse(0, h * 0.04, w * 0.56, h * 0.07, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.restore();
    void mi;
  }
  function drawTrain(ctx, line, season, t) {
    if (!ctx || !line) return;
    var y = num(line.y, NaN); if (!isFinite(y)) return;
    var ox = num(line.ox, 0), tt = num(t, 0);
    var al = line.a == null ? 1 : clamp01(line.a); if (al <= 0.001) return;
    var tr = line.tractor && num(line.tractor.w, 0) > 4 ? line.tractor : null;
    var S = num(line.item, 0) > 4 ? num(line.item, 112) : tr ? num(tr.w, 106) / 0.95 : 112;
    var mi = moodIdx(season);
    var wg = (line.wagons && line.wagons.length ? line.wagons : [{ x0: num(line.x0, 0) + ox, x1: num(line.x1, 0) + ox }])
      .map(function (q) { return { x0: num(q && q.x0, 0), x1: num(q && q.x1, 0) }; }).filter(function (q) { return q.x1 - q.x0 > 4; })
      .sort(function (a, b) { return a.x0 - b.x0; });
    if (!wg.length && !tr) return;
    ctx.save(); ctx.globalAlpha *= al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (wg.length) {   // a very soft deeper-water shade under the row (render draws the water band itself)
      var sx0 = wg[0].x0, sx1 = wg[wg.length - 1].x1, rr = (sx1 - sx0) / 2 + S * 0.2;
      var sg = ctx.createRadialGradient((sx0 + sx1) / 2, y, 0, (sx0 + sx1) / 2, y, rr);
      sg.addColorStop(0, 'rgba(46,110,102,0.12)'); sg.addColorStop(0.75, 'rgba(46,110,102,0.07)'); sg.addColorStop(1, 'rgba(46,110,102,0)');
      ctx.save(); ctx.translate(0, y); ctx.scale(1, Math.max(0.02, S * 0.08 / rr)); ctx.translate(0, -y);
      ctx.fillStyle = sg; ctx.beginPath(); circ(ctx, (sx0 + sx1) / 2, y, rr); ctx.fill(); ctx.restore();
    }
    if (tr) drawRock(ctx, tr, line.lid, line.jolt, tt, mi);
    ctx.restore();
  }

  // ================================================================= FLOATING LOTUS LEAF (DESIGN §E.8)
  var LEAF = { back: '#BED6AB', mid: '#A9C79A', front: '#97B888', rim: '#7A9C6B', line: '#5C7F51', vein: '#CFE0BF', under: 'rgba(34,82,74,0.30)', water: '#9FCFC4' };
  var NOTCH = 1.05;   // the notch points front-right (seen past the piece standing on the centre)
  function leafPath(t, rx, ry) {
    var a0 = NOTCH + 0.17, a1 = NOTCH - 0.17 + TAU;
    t.moveTo(rx * 0.06 * Math.cos(NOTCH), ry * 0.06 * Math.sin(NOTCH)); t.lineTo(Math.cos(a0) * rx, Math.sin(a0) * ry); t.ellipse(0, 0, rx, ry, 0, a0, a1); t.closePath();
  }
  function drawLeaf(ctx, x, y, w, unfurl, sink, rock, season, t) {
    if (!ctx) return;
    x = num(x, 0); y = num(y, 0); w = num(w, 128); if (!(w > 2)) return;
    var u = unfurl == null ? 1 : clamp01(unfurl), sk = clamp01(sink), rk = Math.max(-0.4, Math.min(0.4, num(rock, 0))), tt = num(t, 0), mi = moodIdx(season);
    if (sk >= 0.999) return;
    var rx = w / 2, ry = w * 0.2, fu = ease(clamp01((u - 0.12) / 0.88)), cone = 1 - ease(clamp01(u / 0.72));
    ctx.save(); ctx.translate(x, y + sk * w * 0.08); ctx.globalAlpha *= 1 - sk * 0.55; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (fu > 0.01) {
      ctx.save(); ctx.rotate(rk * 0.5); ctx.scale(0.28 + 0.72 * fu, 0.42 + 0.58 * fu); ctx.globalAlpha *= Math.min(1, fu * 2.5);
      oval(ctx, rx * 0.03, ry * 0.5, rx * 1.03, ry * 0.98, 0, LEAF.under);                       // its shade on the water
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(1, w * 0.012);         // a light ring on the water
      ctx.beginPath(); ctx.ellipse(0, ry * 0.12, rx * 1.12, ry * 1.25, 0, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.save(); ctx.translate(0, ry * 0.17); ctx.fillStyle = LEAF.rim; ctx.beginPath(); leafPath(ctx, rx, ry); ctx.fill(); ctx.restore();   // the curled-up edge
      var gr = ctx.createLinearGradient(0, -ry, 0, ry); gr.addColorStop(0, LEAF.back); gr.addColorStop(0.5, LEAF.mid); gr.addColorStop(1, LEAF.front);
      ctx.fillStyle = gr; ctx.beginPath(); leafPath(ctx, rx, ry); ctx.fill();
      ctx.save(); ctx.beginPath(); leafPath(ctx, rx, ry); ctx.clip();
      ctx.strokeStyle = rgba(LEAF.vein, 0.95); ctx.lineWidth = Math.max(0.8, w * 0.011); ctx.beginPath();   // veins from the centre
      for (var k = 0; k < 11; k++) { var a = NOTCH + 0.5 + k * (TAU - 1.0) / 10; ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a + 0.12) * rx * 0.5, Math.sin(a + 0.12) * ry * 0.5, Math.cos(a) * rx * 0.94, Math.sin(a) * ry * 0.94); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, w * 0.014); ctx.beginPath(); ctx.ellipse(0, ry * 0.08, rx * 0.95, ry * 0.92, 0, Math.PI + 0.35, TAU - 0.5); ctx.stroke();   // the lit back edge
      if (mi === 2) {   // autumn: a wet sheen + water beads
        ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.beginPath(); ell(ctx, -rx * 0.35, -ry * 0.25, rx * 0.3, ry * 0.18, -0.15); ctx.fill();
        [[-0.55, 0.3], [0.4, -0.35], [0.2, 0.55], [-0.15, -0.55]].forEach(function (q) { dot(ctx, q[0] * rx, q[1] * ry, Math.max(1.2, w * 0.022), 'rgba(226,244,240,0.95)'); dot(ctx, q[0] * rx - w * 0.006, q[1] * ry - w * 0.006, Math.max(0.5, w * 0.007), '#FFFFFF'); });
      } else if (mi === 3) {   // winter: dew sparkles
        [[-0.6, 0.15], [-0.3, -0.5], [0.45, -0.3], [0.65, 0.2], [-0.1, 0.6], [0.15, -0.65]].forEach(function (q, i) { var kk = 0.6 + 0.4 * Math.sin(tt * 2.2 + i * 1.7); dot(ctx, q[0] * rx, q[1] * ry, Math.max(1, w * 0.014), 'rgba(255,255,255,' + (0.9 * kk).toFixed(3) + ')'); });
        twinkle(ctx, rx * 0.5, -ry * 0.4, w * 0.04 * (0.5 + 0.5 * Math.sin(tt * 3)), 0.8);
      } else if (mi === 0) {   // spring: one pale blossom petal resting on the leaf
        ctx.fillStyle = 'rgba(240,204,210,0.95)'; ctx.beginPath(); ell(ctx, -rx * 0.55, ry * 0.25, w * 0.03, w * 0.018, 0.5); ctx.fill();
      }
      ctx.restore();
      dot(ctx, 0, 0, Math.max(1, w * 0.02), rgba(LEAF.vein, 0.9));
      ctx.strokeStyle = LEAF.line; ctx.lineWidth = Math.max(1.2, w * 0.016); ctx.beginPath(); leafPath(ctx, rx, ry); ctx.stroke();
      ctx.restore();
    }
    if (cone > 0.01) {   // the young leaf, still rolled up into a cone, standing out of the water with its tip curling over
      var H = w * (0.44 * cone + 0.06), cw = w * (0.15 + 0.08 * (1 - cone));   // a plump rolled cone, not a thin spike (QA P3)
      ctx.save(); ctx.globalAlpha *= Math.min(1, cone * 1.8); ctx.rotate(rk * 0.8);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, w * 0.012); ctx.beginPath(); ell(ctx, 0, 0, cw * 2.1, cw * 0.55, 0); ctx.stroke();
      var cp = function (c) { c.moveTo(-cw * 0.85, 0); c.bezierCurveTo(-cw * 1.45, -H * 0.35, -cw * 0.95, -H * 0.86, cw * 0.1, -H); c.quadraticCurveTo(cw * 1.0, -H * 1.0, cw * 0.82, -H * 0.76); c.bezierCurveTo(cw * 1.25, -H * 0.55, cw * 1.35, -H * 0.22, cw * 0.85, 0); c.closePath(); };
      var cg = ctx.createLinearGradient(-cw, 0, cw, 0); cg.addColorStop(0, LEAF.rim); cg.addColorStop(0.45, LEAF.back); cg.addColorStop(1, LEAF.front);
      ctx.fillStyle = cg; ctx.beginPath(); cp(ctx); ctx.fill();
      ctx.strokeStyle = LEAF.vein; ctx.lineWidth = Math.max(0.8, w * 0.01); ctx.beginPath(); ctx.moveTo(cw * 0.6, -H * 0.05); ctx.bezierCurveTo(cw * 0.1, -H * 0.3, cw * 0.6, -H * 0.6, cw * 0.15, -H * 0.92); ctx.stroke();
      ctx.strokeStyle = LEAF.line; ctx.lineWidth = Math.max(1.2, w * 0.015); ctx.beginPath(); cp(ctx); ctx.stroke();
      // water sheeting off it
      if (cone > 0.35) for (var d = 0; d < 3; d++) { var ph = (tt * 2.2 + d / 3) % 1, sgn = d % 2 ? 1 : -1; dot(ctx, sgn * cw * (1.1 + 0.3 * ph), -H * (0.6 - 0.6 * ph), Math.max(1, w * 0.015) * (1 - ph * 0.5), 'rgba(236,248,245,' + (0.9 * (1 - ph)).toFixed(3) + ')'); }
      ctx.restore();
    }
    if (sk > 0.01) {   // sinking: the water closes over it, a few bubbles
      oval(ctx, 0, 0, rx * 1.06, ry * 1.12, 0, rgba(LEAF.water, Math.min(0.9, sk * 1.15)));
      for (var b = 0; b < 3; b++) { var bq = (sk * 2 + b * 0.33) % 1; ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * (1 - bq)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, w * 0.01); ctx.beginPath(); circ(ctx, (b - 1) * rx * 0.35, -bq * w * 0.18, Math.max(1.5, w * 0.025)); ctx.stroke(); }
    }
    ctx.restore();
  }
  /** ripple rings + droplets in front of a leaf's edge while hay 0..1 > 0 (a no-op at hay = 0) */
  function drawHayFront(ctx, x, y, w, hay, season, t, h) {
    if (!ctx) return;
    x = num(x, 0); y = num(y, 0); w = num(w, 112); if (!(w > 2)) return;
    var p = clamp01(hay); if (p <= 0.02) return;
    var q = 1 - p, rw = Math.max(w, 70) * 0.62;
    h = num(h, 0); if (h > 2) rw = Math.min(rw, 0.75 * h);
    ctx.save(); ctx.lineCap = 'round';
    for (var k = 0; k < 2; k++) {
      var rr = rw * (0.85 + q * 0.7 + k * 0.3), a = p * (0.85 - k * 0.3);
      ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = Math.max(1.2, w * 0.018);
      ctx.beginPath(); ctx.ellipse(x, y + rw * 0.06, rr, rr * 0.3, 0, 0.12, Math.PI - 0.12); ctx.stroke();
    }
    for (var i = 0; i < 6; i++) {
      var sg = i % 2 ? 1 : -1, dx = sg * rw * (0.55 + 0.2 * (i % 3)) * (0.6 + 0.7 * q), up = Math.sin(Math.min(1, q * 1.25) * Math.PI) * rw * (0.34 + 0.14 * (i % 3));
      var dr = Math.max(1.2, w * 0.022) * (0.7 + 0.3 * p);
      ctx.fillStyle = rgba('#E9F6F3', 0.95 * p); ctx.strokeStyle = rgba('#6FA79C', 0.6 * p); ctx.lineWidth = Math.max(0.8, w * 0.006);
      ctx.beginPath(); ell(ctx, x + dx, y - up + q * q * rw * 0.15, dr, dr * 1.2, 0); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    void season; void t;
  }
  // removed long ago: harmless no-op stubs so old render calls never crash
  function drawRope() {}
  function drawPost() {}
  function drawPeg() {}

  // ================================================================= BUBBLE
  function drawBubble(ctx, r, opt) {
    if (!ctx) return;
    r = num(r, 30); if (!(r > 0.5)) return;
    opt = opt || {};
    var pop = clamp01(opt.pop), t = num(opt.t, 0), mud = !!opt.mud;   // mud: brown-tinted bubbles (kept for old callers; unused at the pond)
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
      var big = t.big === true || t.size === 'big', inner = t.animal ? { kind: 'animal', animal: t.animal } : { kind: 'obj', obj: t.obj || 'lantern', color: t.color || 'red' };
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
    // cuff: Tibu's soft chestnut-taupe monkey fur (a little lighter tuft on top)
    ctx.fillStyle = '#A47E66'; ctx.strokeStyle = '#5C4030'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.07); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(243,223,198,0.5)'; ctx.beginPath(); ell(ctx, -s * 0.08, s * 0.8, s * 0.12, s * 0.025, 0); ctx.fill();
    ctx.restore();
  }

  // ================================================================= LOTUS POND finale bits: the lotus bank, the giant lotus, the firefly, the koi
  function ease(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function backOut(v) { v = clamp01(v); var s = 1.9; v -= 1; return 1 + v * v * ((s + 1) * v + s); }
  var LOT = { b: '#EBC3C8', d: '#D3A0A9', l: '#FAEDEF', o: '#B07F89', tip: '#DC9AA7', pod: '#EBD58E', podD: '#C2A65A', stalk: '#9DB98A', stalkD: '#6E8F62' };
  /** one lotus petal pointing up from the origin (length L, half width wd), pale at the base, blush at the tip */
  function lotusPetal(ctx, L, wd, lw, col) {
    col = col || LOT;
    var b = function (c) { c.moveTo(0, 0); c.bezierCurveTo(wd * 1.1, -L * 0.2, wd * 0.9, -L * 0.78, 0, -L); c.bezierCurveTo(-wd * 0.9, -L * 0.78, -wd * 1.1, -L * 0.2, 0, 0); c.closePath(); };
    var gr = ctx.createLinearGradient(0, 0, 0, -L); gr.addColorStop(0, col.l); gr.addColorStop(0.55, col.b); gr.addColorStop(1, col.tip);
    ctx.fillStyle = gr; ctx.strokeStyle = col.o; ctx.lineWidth = lw; ctx.beginPath(); b(ctx); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(col.o, 0.35); ctx.lineWidth = Math.max(0.6, lw * 0.5); ctx.beginPath(); ctx.moveTo(0, -L * 0.12); ctx.quadraticCurveTo(wd * 0.15, -L * 0.5, 0, -L * 0.85); ctx.stroke();
  }
  /** a small flat leaf on the water (centre x, y; rx, ry) with its notch, for the bank flowers and the giant lotus */
  function flatLeaf(ctx, x, y, rx, ry, lw, notch) {
    var nt = notch == null ? NOTCH : notch, a0 = nt + 0.18, a1 = nt - 0.18 + TAU;
    var b = function (c) { c.moveTo(x, y); c.lineTo(x + Math.cos(a0) * rx, y + Math.sin(a0) * ry); c.ellipse(x, y, rx, ry, 0, a0, a1); c.closePath(); };
    oval(ctx, x + rx * 0.03, y + ry * 0.45, rx, ry, 0, LEAF.under);
    ctx.save(); ctx.translate(0, ry * 0.18); ctx.fillStyle = LEAF.rim; ctx.beginPath(); b(ctx); ctx.fill(); ctx.restore();
    var gr = ctx.createLinearGradient(0, y - ry, 0, y + ry); gr.addColorStop(0, LEAF.back); gr.addColorStop(1, LEAF.front);
    ctx.fillStyle = gr; ctx.beginPath(); b(ctx); ctx.fill();
    ctx.strokeStyle = rgba(LEAF.vein, 0.9); ctx.lineWidth = Math.max(0.6, lw * 0.5); ctx.beginPath();
    for (var k = 0; k < 7; k++) { var a = nt + 0.6 + k * (TAU - 1.2) / 6; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * rx * 0.9, y + Math.sin(a) * ry * 0.9); }
    ctx.stroke();
    ctx.strokeStyle = LEAF.line; ctx.lineWidth = lw; ctx.beginPath(); b(ctx); ctx.stroke();
  }
  /** a LOTUS-BANK flower; origin = BOTTOM CENTRE (at the water), size = full height (px); kind 0 a pink-blush lotus on its
   *  stalk | 1 a white water lily with a butter centre on its pad (+ a closed bud) | 2 a reed + cattail clump with a tiny
   *  resting dragonfly; color is ignored; grow 0..1: it pops up out of the water with a splash and a springy overshoot (the
   *  lotus / lily petals open as it grows); > 1 (spring overshoot, ≤ 1.35) squash-and-stretch; t (s) a gentle sway */
  function drawFlower(ctx, size, kind, color, grow, t) {
    if (!ctx) return;
    var S = num(size, 60); if (!(S > 2)) return;
    var g = Math.max(0, Math.min(1.35, num(grow, 1))), tt = num(t, 0), k = Math.round(num(kind, 0));
    k = ((k % 3) + 3) % 3;
    if (g <= 0.001) return;
    var lw = Math.max(1, S * 0.022), pop = g > 1 ? 1 : backOut(g / 0.75), over = g > 1 ? g - 1 : 0, sx = 1 + over * 0.7, sy = 1 - over * 0.5;
    var op = clamp01((g - 0.35) / 0.55);   // how far the petals are open
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (g < 0.6) {   // the splash it pops out of: a ripple ring + droplets
      var q = clamp01(g / 0.6), sq = Math.sin(q * Math.PI);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, S * 0.02); ctx.beginPath(); ell(ctx, 0, 0, S * (0.15 + q * 0.4), S * (0.04 + q * 0.1), 0); ctx.stroke();
      for (var i = 0; i < 5; i++) { var an = -Math.PI * (0.15 + 0.7 * i / 4); dot(ctx, Math.cos(an) * S * 0.3 * q, Math.sin(an) * S * 0.35 * sq, Math.max(1, S * 0.025), 'rgba(232,246,243,' + (0.95 * sq).toFixed(3) + ')'); }
    }
    ctx.rotate(Math.sin(tt * 1.6 + S) * 0.035 * Math.min(1, g));
    ctx.scale(sx * Math.max(0.01, pop), sy * Math.max(0.01, pop));
    if (k === 0) {   // a pink-blush lotus flower on a tall stalk, a little pad at its foot
      flatLeaf(ctx, -S * 0.1, 0, S * 0.26, S * 0.07, lw);
      var fx = S * 0.05, fy = -S * 0.6;
      ctx.strokeStyle = LOT.stalkD; ctx.lineWidth = S * 0.05; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(S * 0.08, -S * 0.3, fx, fy); ctx.stroke();
      ctx.strokeStyle = LOT.stalk; ctx.lineWidth = S * 0.03; ctx.stroke();
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.sin(tt * 1.9) * 0.04);
      var PL = S * 0.3, PW = S * 0.1;
      [-1, 0, 1].forEach(function (s2) { ctx.save(); ctx.rotate(s2 * (0.25 + 0.45 * op)); lotusPetal(ctx, PL * 0.95, PW, lw * 0.8); ctx.restore(); });   // back petals
      if (op > 0.3) { ctx.fillStyle = LOT.pod; ctx.strokeStyle = LOT.podD; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ell(ctx, 0, -PL * 0.42, PW * 0.9, PW * 0.38, 0); ctx.fill(); ctx.stroke(); }
      [-1, 1].forEach(function (s2) { ctx.save(); ctx.rotate(s2 * (0.12 + 0.75 * op)); lotusPetal(ctx, PL * 0.8, PW * 1.05, lw * 0.8); ctx.restore(); });   // side petals
      ctx.save(); ctx.scale(1, 0.9); lotusPetal(ctx, PL * 0.62, PW * 1.15, lw * 0.8); ctx.restore();                                                // the front petal
      ctx.restore();
    } else if (k === 1) {   // a white water lily with a butter centre on a notched pad, a closed bud beside it
      flatLeaf(ctx, 0, -S * 0.02, S * 0.42, S * 0.11, lw, 1.3);
      var W2 = { b: '#FBF7EE', l: '#FFFFFF', tip: '#F2EAD8', o: '#BDB09A' };
      ctx.save(); ctx.translate(S * 0.04, -S * 0.08); ctx.scale(1, 0.62);
      for (var p = 0; p < 8; p++) { ctx.save(); ctx.rotate((p - 3.5) * (0.28 + 0.12 * op)); lotusPetal(ctx, S * (0.22 + 0.06 * op), S * 0.07, lw * 0.8, W2); ctx.restore(); }
      ctx.restore();
      ctx.save(); ctx.translate(S * 0.04, -S * 0.1);
      for (p = 0; p < 5; p++) { ctx.save(); ctx.rotate((p - 2) * (0.25 + 0.15 * op)); lotusPetal(ctx, S * 0.2, S * 0.065, lw * 0.8, W2); ctx.restore(); }
      ctx.fillStyle = '#F3DC8A'; ctx.strokeStyle = '#C9A94E'; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ell(ctx, 0, -S * 0.09, S * 0.06, S * 0.035, 0); ctx.fill(); ctx.stroke();
      for (p = 0; p < 5; p++) dot(ctx, (p - 2) * S * 0.02, -S * 0.11 - Math.abs(p - 2) * -S * 0.005, Math.max(0.8, S * 0.008), '#E2B94E');
      ctx.restore();
      // the bud on a short stem
      ctx.strokeStyle = LOT.stalkD; ctx.lineWidth = S * 0.025; ctx.beginPath(); ctx.moveTo(-S * 0.28, -S * 0.02); ctx.quadraticCurveTo(-S * 0.3, -S * 0.15, -S * 0.24, -S * 0.25); ctx.stroke();
      ctx.save(); ctx.translate(-S * 0.24, -S * 0.24); ctx.rotate(0.2); lotusPetal(ctx, S * 0.15, S * 0.05, lw * 0.8, W2); ctx.restore();
    } else {   // a reed + cattail clump; a tiny dragonfly resting on the tallest blade
      var sw = Math.sin(tt * 1.3) * 0.04;
      [[-0.12, 0.85, -0.12], [-0.04, 1.0, 0.02], [0.06, 0.8, 0.12], [0.13, 0.62, 0.22], [-0.18, 0.55, -0.28]].forEach(function (b, i) { reedBlade(ctx, b[0] * S, 0, b[1] * S, b[2] + sw * (1 + i * 0.2), S * 0.025, REED[i % 3]); });
      cattail(ctx, -S * 0.08, 0, S * 0.78, -0.08 + sw, S * 0.9); cattail(ctx, S * 0.08, 0, S * 0.66, 0.1 + sw, S * 0.8);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, S * 0.015); ctx.beginPath(); ctx.ellipse(0, 0, S * 0.24, S * 0.05, 0, 0.1, Math.PI - 0.1); ctx.stroke();
      if (g > 0.6) {   // the dragonfly (muted sea-glass teal, never an answer colour), wings fluttering a little
        var dx = -S * 0.04 + 0.02 * S + sw * S, dy = -S * 0.98, fl = Math.sin(tt * 18) * 0.25;
        ctx.save(); ctx.translate(dx, dy); ctx.rotate(-0.15);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q2, j) {
          ctx.save(); ctx.translate(q2[1] * S * 0.03, 0); ctx.rotate(q2[0] * (Math.PI / 2 - 0.25 - (j < 2 ? fl : -fl) * 0.5));
          ctx.fillStyle = 'rgba(236,246,248,0.75)'; ctx.strokeStyle = 'rgba(110,150,160,0.8)'; ctx.lineWidth = Math.max(0.6, S * 0.006);
          ctx.beginPath(); ell(ctx, 0, -S * 0.07, S * 0.022, S * 0.07, 0); ctx.fill(); ctx.stroke(); ctx.restore();
        });
        ctx.fillStyle = '#7FB0AE'; ctx.strokeStyle = '#4E7C7A'; ctx.lineWidth = Math.max(0.6, S * 0.007);
        ctx.beginPath(); rrect(ctx, -S * 0.15, -S * 0.012, S * 0.18, S * 0.024, S * 0.012); ctx.fill(); ctx.stroke();
        ctx.beginPath(); circ(ctx, S * 0.045, 0, S * 0.022); ctx.fill(); ctx.stroke();
        dot(ctx, S * 0.055, -S * 0.006, Math.max(0.6, S * 0.008), '#2F2A3A');
        ctx.restore();
      }
    }
    ctx.restore();
  }
  /** a gold star (origin = centre, outer radius r) with a shine */
  function goldStar(ctx, r, t) {
    ctx.save(); ctx.lineJoin = 'round';
    softDot(ctx, 0, 0, r * 2.4, '#FFE9A0', 0.6);
    ctx.strokeStyle = 'rgba(255,236,160,0.8)'; ctx.lineWidth = Math.max(1, r * 0.08); ctx.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * TAU / 8 + t * 0.6, r0 = r * 1.25, r1 = r * (1.6 + 0.15 * Math.sin(t * 4 + i)); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); }
    ctx.stroke();
    var sp = starPts(r, r * 0.46, 5), gr = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    gr.addColorStop(0, '#FFF2BE'); gr.addColorStop(0.6, '#F2C552'); gr.addColorStop(1, '#DDA632');
    ctx.fillStyle = gr; ctx.strokeStyle = '#B98A1E'; ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1] - r * 0.04); for (i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1] - r * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ell(ctx, -r * 0.28, -r * 0.3, r * 0.16, r * 0.09, -0.6); ctx.fill();
    ctx.restore();
  }
  /** the GIANT LOTUS (finale); origin = BOTTOM CENTRE (on the water), size = width (px); open 0..1: the bud swells in three
   *  wobbly pulses (0 → 0.6), at open ≥ 0.6 its petals open and a gold star rises from the centre (back-out) in a soft light
   *  column with a dotted sparkle trail;
   *  t (s) a gentle sway + sparkles. Two big leaves float at its foot (≈ 1.3·size wide); the star tops out at ≈ 1.4·size. */
  function drawBloom(ctx, size, open, t) {
    if (!ctx) return;
    var W = num(size, 160); if (!(W > 2)) return;
    var a = clamp01(open), tt = num(t, 0), lw = Math.max(1.5, W * 0.012);
    var gp = clamp01(a / 0.6), base = 0.62 + 0.38 * ease(gp), pulse = Math.sin(gp * Math.PI * 3) * (1 - gp * 0.6) * 0.07;
    var sx = base * (1 + pulse), sy = base * (1 - pulse * 0.8), L = ease((a - 0.6) / 0.25);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ripple rings on the water + two big leaves at the foot
    for (var i = 0; i < 2; i++) { var q = (tt * 0.35 + i * 0.5) % 1; ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, W * 0.01); ctx.beginPath(); ell(ctx, 0, 0, W * (0.4 + q * 0.4), W * (0.07 + q * 0.07), 0); ctx.stroke(); }
    flatLeaf(ctx, -W * 0.36, W * 0.02, W * 0.34, W * 0.085, lw, 0.9);
    flatLeaf(ctx, W * 0.38, W * 0.01, W * 0.3, W * 0.075, lw, 2.1);
    ctx.save(); ctx.rotate(Math.sin(tt * 1.2) * 0.02); ctx.scale(sx, sy);
    var fy = -W * 0.52, PL = W * 0.42, PW = W * 0.13;
    ctx.strokeStyle = LOT.stalkD; ctx.lineWidth = W * 0.07; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(W * 0.04, fy * 0.5, 0, fy + W * 0.02); ctx.stroke();
    ctx.strokeStyle = LOT.stalk; ctx.lineWidth = W * 0.045; ctx.stroke();
    ctx.save(); ctx.translate(0, fy);
    // the star rises from the centre (drawn between the back and the front petals)
    var spread = 0.08 + 0.55 * L;
    [-2, -1, 0, 1, 2].forEach(function (k) { ctx.save(); ctx.rotate(k * spread * 0.62); lotusPetal(ctx, PL, PW * 0.9, lw); ctx.restore(); });   // back petals
    if (L > 0.05) {   // the seed pod in the middle
      ctx.fillStyle = LOT.pod; ctx.strokeStyle = LOT.podD; ctx.lineWidth = lw; ctx.beginPath(); ell(ctx, 0, -PL * 0.36, PW * 1.1 * L + 1, PW * 0.42 * L + 0.5, 0); ctx.fill(); ctx.stroke();
      for (i = 0; i < 6; i++) dot(ctx, (i - 2.5) * PW * 0.32 * L, -PL * 0.36 - (i % 2) * PW * 0.12 * L, Math.max(0.8, W * 0.008), LOT.podD);
    }
    if (a >= 0.6) {
      var ks = backOut((a - 0.6) / 0.3), sh = W * 0.62 * ks + Math.sin(tt * 4.5) * W * 0.015 * ks, y0 = -PL * 0.38, y1 = y0 - sh;
      if (sh > 2) {   // a soft warm light column from the flower's heart up to the star + a dotted sparkle trail rising in it
        var gc = ctx.createLinearGradient(0, y0, 0, y1), cw = W * 0.075;
        gc.addColorStop(0, 'rgba(255,238,170,0)'); gc.addColorStop(0.35, 'rgba(255,238,170,0.32)'); gc.addColorStop(1, 'rgba(255,244,196,0.55)');
        ctx.fillStyle = gc; ctx.beginPath(); ctx.moveTo(-cw * 0.35, y0); ctx.quadraticCurveTo(-cw, (y0 + y1) / 2, -cw * 0.8, y1); ctx.lineTo(cw * 0.8, y1);
        ctx.quadraticCurveTo(cw, (y0 + y1) / 2, cw * 0.35, y0); ctx.closePath(); ctx.fill();
        for (i = 0; i < 7; i++) {
          var f = (i / 7 + tt * 0.45) % 1, yy = y0 + (y1 - y0) * f, fa = Math.sin(f * Math.PI);
          softDot(ctx, Math.sin(tt * 2.6 + i * 2.1) * W * 0.022, yy, W * 0.03 * (0.5 + 0.5 * fa), '#FFE9A0', 0.55 * fa);
          dot(ctx, Math.sin(tt * 2.6 + i * 2.1) * W * 0.022, yy, Math.max(0.8, W * 0.009 * (0.6 + fa)), rgba('#FFFBEA', 0.95 * fa));
        }
      }
      if (ks > 0.02) { ctx.save(); ctx.translate(0, y1); ctx.rotate(Math.sin(tt * 2.2) * 0.12); goldStar(ctx, W * 0.14 * Math.min(1.15, ks), tt); ctx.restore(); }
    }
    [-1, 1].forEach(function (s2) { ctx.save(); ctx.rotate(s2 * (0.06 + spread)); lotusPetal(ctx, PL * 0.86, PW * 1.05, lw); ctx.restore(); });
    [-1, 1].forEach(function (s2) { ctx.save(); ctx.rotate(s2 * (0.03 + spread * 1.7)); lotusPetal(ctx, PL * 0.7, PW * 1.1, lw); ctx.restore(); });
    ctx.save(); ctx.scale(1, 0.9); lotusPetal(ctx, PL * 0.6 + PL * 0.05 * (1 - L), PW * 1.2, lw); ctx.restore();
    if (a < 0.6) { ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ell(ctx, -PW * 0.5, -PL * 0.55, PW * 0.18, PL * 0.16, 0.15); ctx.fill(); }
    ctx.restore();
    ctx.restore();
    if (a >= 0.6) for (i = 0; i < 6; i++) {
      var kk = Math.sin(tt * 3 + i * 1.7); if (kk < 0.4) continue;
      var an = i * TAU / 6 + 0.4; twinkle(ctx, Math.cos(an) * W * 0.62, -W * 0.8 + Math.sin(an) * W * 0.45, W * 0.045 * (kk - 0.3), Math.min(0.95, (kk - 0.4) * 2));
    }
    ctx.restore();
  }
  /** a glowing FIREFLY (origin = centre, body radius r), facing +x; its glow trail points to −x */
  function drawSeed(ctx, r, t) {
    if (!ctx) return;
    r = num(r, 10); if (!(r > 0.5)) return;
    var tt = num(t, 0), pul = 0.8 + 0.2 * Math.sin(tt * 7);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    softDot(ctx, -r * 0.3, 0, r * 3.6 * pul, '#F2F0A0', 0.55);
    softDot(ctx, -r * 0.3, 0, r * 1.8, '#FFFCD6', 0.7);
    for (var i = 0; i < 6; i++) {   // the glow trail
      var x = -r * (2 + i * 1.5), y = Math.sin(tt * 8 + i * 1.3) * r * 0.5, s = r * (0.55 - i * 0.07), a = 0.9 - i * 0.14;
      if (s <= 0.2 || a <= 0) continue;
      softDot(ctx, x, y, s * 2.2, '#F4F1A6', a * 0.6); dot(ctx, x, y, s * 0.45, rgba('#FFFDE6', a));
    }
    // wings (fluttering), the glowing tail, the dark little body and head
    var fl = Math.sin(tt * 28) * 0.45;
    [-1, 1].forEach(function (sg) {
      ctx.save(); ctx.translate(r * 0.15, -r * 0.2); ctx.rotate(sg * 0.35 - 0.5 + (sg < 0 ? fl : -fl) * 0.6);
      ctx.fillStyle = 'rgba(250,250,240,0.6)'; ctx.strokeStyle = 'rgba(140,130,100,0.6)'; ctx.lineWidth = Math.max(0.6, r * 0.06);
      ctx.beginPath(); ell(ctx, -r * 0.3, -r * 0.55, r * 0.38, r * 0.75, -0.3); ctx.fill(); ctx.stroke(); ctx.restore();
    });
    var gl = ctx.createRadialGradient(-r * 0.5, 0, r * 0.1, -r * 0.4, 0, r * 0.8); gl.addColorStop(0, '#FFFFF0'); gl.addColorStop(0.6, '#F6EE84'); gl.addColorStop(1, '#D9C84E');
    ctx.fillStyle = gl; ctx.strokeStyle = '#A8983A'; ctx.lineWidth = Math.max(0.8, r * 0.08); ctx.beginPath(); ell(ctx, -r * 0.45, r * 0.05, r * 0.68, r * 0.48, 0); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5E5240'; ctx.strokeStyle = '#3E3428'; ctx.beginPath(); ell(ctx, r * 0.32, 0, r * 0.42, r * 0.36, 0); ctx.fill(); ctx.stroke();
    ctx.beginPath(); circ(ctx, r * 0.78, -r * 0.02, r * 0.26); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#3E3428'; ctx.lineWidth = Math.max(0.6, r * 0.06); ctx.beginPath(); ctx.moveTo(r * 0.9, -r * 0.2); ctx.quadraticCurveTo(r * 1.1, -r * 0.6, r * 1.3, -r * 0.55); ctx.moveTo(r * 0.85, -r * 0.22); ctx.quadraticCurveTo(r * 0.95, -r * 0.7, r * 1.15, -r * 0.75); ctx.stroke();
    dot(ctx, r * 0.86, -r * 0.08, Math.max(0.5, r * 0.09), '#FFFFFF');
    ctx.restore();
    twinkle(ctx, -r * 0.6, -r * 0.9, r * 0.7 * (0.6 + 0.4 * Math.sin(tt * 6)), 0.85);
  }

  // ================================================================= KOI peeking up out of the pond (origin = the water surface centre)
  var KOI = { b: '#F7F1E8', d: '#E3D8C8', o: '#B98270', coral: '#EBB39C', coralD: '#D8957E', mouth: '#D98C86', mouthIn: '#A8585A' };
  /** size = head width, a = 0..1 (0 hidden under the water … 1 fully up: round "o" mouth, little fins on the water, bubbles) */
  function drawFish(ctx, size, a) {
    if (!ctx) return;
    var S = num(size, 60), v = clamp01(a); if (!(S > 1)) return;
    var R = S * 0.5, lw = Math.max(1.5, S * 0.035), cy = -R * 0.3 + (1 - v) * S * 1.0;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the ripple ring round it (back half) + its body seen faintly under the water
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.35 * v).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, S * 0.03); ctx.beginPath(); ctx.ellipse(0, 0, S * 0.72, S * 0.13, 0, Math.PI, TAU); ctx.stroke();
    if (v > 0.001) {
      ctx.fillStyle = rgba(KOI.coral, 0.25 * v); ctx.beginPath(); ell(ctx, 0, S * 0.22, R * 0.7, S * 0.2, 0); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.rect(-S * 2, -S * 3, S * 4, S * 3 + S * 0.02); ctx.clip();
      ctx.translate(0, cy);
      var head = function (c) { c.moveTo(-R * 0.92, R * 0.55); c.bezierCurveTo(-R * 1.02, -R * 0.45, -R * 0.55, -R * 1.0, 0, -R * 1.0); c.bezierCurveTo(R * 0.55, -R * 1.0, R * 1.02, -R * 0.45, R * 0.92, R * 0.55); c.closePath(); };
      ctx.fillStyle = KOI.b; ctx.beginPath(); head(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); head(ctx); ctx.clip();
      ctx.fillStyle = KOI.d; ctx.beginPath(); ell(ctx, R * 0.75, R * 0.1, R * 0.45, R * 0.9, 0); ctx.fill();
      ctx.fillStyle = KOI.coral; ctx.beginPath(); ell(ctx, -R * 0.3, -R * 0.8, R * 0.55, R * 0.32, -0.2); ctx.fill();
      ctx.beginPath(); ell(ctx, R * 0.7, -R * 0.35, R * 0.28, R * 0.22, 0.4); ctx.fill();
      ctx.fillStyle = rgba(KOI.coralD, 0.5); ctx.beginPath(); ell(ctx, -R * 0.2, -R * 0.72, R * 0.3, R * 0.14, -0.2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ell(ctx, -R * 0.55, -R * 0.35, R * 0.12, R * 0.22, 0.3); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = KOI.o; ctx.lineWidth = lw; ctx.beginPath(); head(ctx); ctx.stroke();
      // big eyes, a round "o" mouth, little whiskers, rosy cheeks
      eye(ctx, -R * 0.42, -R * 0.3, R * 0.15, 0); eye(ctx, R * 0.42, -R * 0.3, R * 0.15, 0);
      ctx.fillStyle = KOI.mouth; ctx.strokeStyle = KOI.o; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ell(ctx, 0, R * 0.14, R * 0.17, R * 0.14, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = KOI.mouthIn; ctx.beginPath(); ell(ctx, 0, R * 0.15, R * 0.09, R * 0.07, 0); ctx.fill();
      ctx.strokeStyle = KOI.o; ctx.lineWidth = Math.max(1, S * 0.022);
      [-1, 1].forEach(function (sg) { ctx.beginPath(); ctx.moveTo(sg * R * 0.16, R * 0.06); ctx.quadraticCurveTo(sg * R * 0.36, R * 0.1, sg * R * 0.44, R * 0.36); ctx.stroke(); });
      cheeks(ctx, -R * 0.66, R * 0.66, R * 0.02, R * 0.12);
      ctx.restore();
      if (v > 0.6) {   // little side fins resting on the water + bubbles from its mouth
        var fk = ease((v - 0.6) / 0.4);
        [-1, 1].forEach(function (sg) {
          ctx.save(); ctx.translate(sg * R * 1.0, -S * 0.01); ctx.rotate(sg * (0.35 + Math.sin(S + v * 9) * 0.05)); ctx.globalAlpha *= fk;
          ctx.fillStyle = KOI.b; ctx.strokeStyle = KOI.o; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ell(ctx, sg * R * 0.18, 0, R * 0.26, R * 0.12, 0); ctx.fill(); ctx.stroke();
          ctx.fillStyle = rgba(KOI.coral, 0.8); ctx.beginPath(); ell(ctx, sg * R * 0.3, 0, R * 0.1, R * 0.08, 0); ctx.fill();
          ctx.restore();
        });
        [0, 1].forEach(function (j) {
          var by = cy + R * 0.0 - R * (0.5 + 0.55 * j) * fk, bx = (j ? 0.25 : -0.15) * R, br = R * (0.1 + 0.05 * j) * fk + 0.3;
          ctx.strokeStyle = rgba('#9FC9C0', 0.9 * fk); ctx.lineWidth = Math.max(1, R * 0.05); ctx.beginPath(); circ(ctx, bx, by - R * 0.3, br); ctx.stroke();
          dot(ctx, bx - br * 0.35, by - R * 0.3 - br * 0.35, br * 0.28, rgba('#FFFFFF', 0.9 * fk));
        });
      }
    }
    // the front half of the ripple ring, over the waterline
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * v).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.2, S * 0.035); ctx.beginPath(); ctx.ellipse(0, 0, S * 0.62, S * 0.11, 0, 0.05, Math.PI - 0.05); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.3 * v).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, S * 0.025); ctx.beginPath(); ctx.ellipse(0, S * 0.02, S * 0.9, S * 0.16, 0, 0.1, Math.PI - 0.1); ctx.stroke();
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

  LP.PuzzleArt = {
    drawPiece: drawPiece, drawShadow: drawShadow, pieceBox: pieceBox, drawBoard: drawBoard, drawEaselLegs: drawEaselLegs, drawTray: drawTray,
    drawTrain: drawTrain, drawHayFront: drawHayFront, drawRope: drawRope, drawPost: drawPost, drawPeg: drawPeg, drawBloom: drawBloom, drawFlower: drawFlower, drawSeed: drawSeed,
    drawLeaf: drawLeaf, drawBubble: drawBubble, drawIcon: drawIcon, drawGhostHand: drawGhostHand, sceneBusy: sceneBusy, drawFish: drawFish, eggSpots: eggSpots, eggOutline: eggOutline,
    pal: pal, PALETTE: FALLBACK, FONT: FONT, OBJECTS: OBJECTS, SHAPES: SHAPES, ANIMALS: ANIMALS, SCENES: SCENES, SCENE_ALIAS: SCENE_ALIAS,
    thingKey: thingKey, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : this);
