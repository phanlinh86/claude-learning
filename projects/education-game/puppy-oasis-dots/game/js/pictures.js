/* Coco's Oasis Dots — OD.Pictures: the oasis pictures hidden behind the pebble dots (character artist B, DESIGN §00 / §3 / §4.2).
 * Pure data + pure functions, node-safe (no DOM). Every picture is authored in a 600 × 400 box, outline navy #33405E.
 * All art is original: chunky toddler-colouring-book shapes (a striped desert tent, a pyramid, a pennant, a jeep, a stone well,
 * a canoe, a Moroccan lantern, a cactus, a date palm, a clay jug, a sun hat, a flying carpet, a watermelon slice …, chibi desert
 * animals), no brands, logos or text.
 *   OD.Pictures.validateAll() → [] | ['id: reason'…]  every parts template + every OASIS_ANIMAL (icon + scenes) checked.
 *
 *   OD.Pictures.TEMPLATES          id → { id, kind, alive, spotName?, maxSlots?, maxN?, name?, outline?, minDots? }
 *       'parts' templates (Coco's Chalk Dots) also carry name (voice key: i18n `pic.<name>`), outline (clockwise 10–14
 *       vertices [[x, y]…] in picture px, the connect-the-dots silhouette) and minDots (advisory smallest readable N).
 *   OD.Pictures.simplify(outline, n) → n kept vertices in order (Visvalingam–Whyatt; ties → lowest index), n ≥ 3
 *   OD.Pictures.validateOutline(pic) → null | reason (validate() runs it for every 'parts' picture)
 *   OD.Pictures.list(kind)         template ids of a kind: 'parts' | 'shapes' | 'count' | 'scene' | 'labels'
 *   OD.Pictures.build(id, opt)     → pic (pure, deterministic)
 *       parts : opt none                                                         → 3–4 named parts (OD.PART_NAMES)
 *       shapes: opt.shapes = [shape per slot] (1..maxSlots, OD.SHAPES)          → parts s0.. role 'shape' + body (role 'part')
 *       count : opt.n (1..12), opt.seed                                          → parts spot0.. role 'spot' + figure
 *       scene : opt.animals = [animal per slot] (1..4), opt.sizes? ['big'|'small'] → parts a0.. role 'animal'
 *       labels: opt.labels = [text per bubble] (2..5), opt.kind ('letter'|'number'|…) → parts l0.. role 'label'
 *   OD.Pictures.hit(pic, x, y, pad)  → part id | null. Pass 1: parts that strictly contain the point, smallest area wins
 *       (= the one drawn on top). Pass 2 (only if pass 1 found nothing): the hit shapes grown by pad, smallest area wins.
 *   OD.Pictures.validate(pic)      → null | reason. Besides sizes / box / names it checks the paint-dot disc: every part's
 *       (cx, cy) has a DOT_R = 28 px disc that is fully on that part and not covered by a smaller part (shape slots: a disc of
 *       min(28, 0.2 · min(w, h)) — a star r 48 cannot hold 28); in 'parts' pictures no deco line / fill reaches into it.
 *   OD.Pictures.shapeD(shape, cx, cy, r) → SVG path string of a shape (icons); OD.Pictures.animalIcon(animal) → mini pic
 *       of one animal centred on (0,0) fitting 200 × 160 (icons / Talk time).
 *
 * pic = { id, kind, alive, w:600, h:400, spotName?, name?, outline?, parts:[part], deco:[{d, fill?, stroke?, width?, part?}], under:[{d, fill}] }
 * part = { id, d, hit, area, bbox:[x0,y0,x1,y1], cx, cy, role, nameKind, nameValue, size?, text?, def }
 *   (cx, cy) = the safe tap point = where the paint dot (matchDot) and the label text sit.
 *   hit = {type:'ellipse', cx, cy, rx, ry} | {type:'poly', pts:[[x,y]…]} | {type:'multi', list:[hit…]}  (multi = a part made of
 *   several pieces, e.g. both wheels). Parts are sorted by area, largest first = draw order (small parts on top).
 *   deco.part (optional) = the part id the detail belongs to (moves with that part's wobble).
 * alive: 'drive' (vehicles) | 'hop' (animals) | 'fly' (birds) | 'float' (balloons, kites, toy boat) | 'glow' (buildings, trees).
 */
(function (OD) {
  'use strict';

  var W = 600, H = 400, NAVY = '#33405E', TAU = Math.PI * 2;
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var OASIS_ANIMALS = ['camel', 'fennec', 'lizard', 'tortoise', 'meerkat', 'frog', 'duck', 'bird'];
  var PART_NAMES = ['canvas', 'door', 'flag', 'blocks', 'top', 'sand', 'stripe', 'badge', 'rind', 'flesh', 'body', 'glass', 'wheels',
    'spare', 'wall', 'roof', 'bucket', 'boat', 'paddle', 'tips', 'sail', 'balloon', 'stripes', 'basket', 'kite', 'tail', 'bows',
    'cap', 'base', 'flame', 'stem', 'arms', 'pot', 'flower', 'fin', 'leaves', 'trunk', 'dates', 'core', 'logs', 'stones', 'neck', 'handle', 'brim', 'crown', 'band', 'rug', 'pattern'];
  var ALIVE = ['drive', 'hop', 'fly', 'float', 'glow'];
  var MIN_PART = 70, MIN_PIECE = 26, MIN_SHAPE = 60, MIN_SPOT = 60, MIN_LABEL = 104, SAFE_MARGIN = 8, MAX_PARTS = 14, DOT_R = 28;
  var GLASS = '#E6F1F8', LIGHT = '#FFF1B8', CREAMY = '#FFF8EC', SOFT = 'rgba(51,64,94,0.45)';

  // ================================================================ geometry
  // shapes: {t:'E', cx, cy, rx, ry, rot} · {t:'S', pts} smooth closed (Catmull-Rom) · {t:'R', pts, r} rounded polygon
  //         {t:'L', pts, smooth, closed} (deco lines only)
  function E(cx, cy, rx, ry, rot) { return { t: 'E', cx: cx, cy: cy, rx: rx, ry: ry == null ? rx : ry, rot: rot || 0 }; }
  function S(pts) { return orient({ t: 'S', pts: pts }); }
  function R(pts, r) { return orient({ t: 'R', pts: pts, r: r == null ? 12 : r }); }
  function L(pts, smooth, closed) { return { t: 'L', pts: pts, smooth: !!smooth, closed: !!closed }; }
  function rect(x0, y0, x1, y1, r) { return R([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], r == null ? 10 : r); }
  function f1(n) { return Math.round(n * 10) / 10; }
  function signedArea(p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
  function orient(sh) {   // positive shoelace (clockwise on screen) so union sub-paths never cut holes (nonzero rule)
    if (signedArea(sh.pts) < 0) {
      sh.pts = sh.pts.slice().reverse();
      if (Array.isArray(sh.r)) sh.r = sh.r.slice().reverse();
    }
    return sh;
  }
  function radiusAt(sh, i) { return Array.isArray(sh.r) ? sh.r[i] : sh.r; }
  function ellPt(cx, cy, rx, ry, deg) { var a = deg * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; }

  function bez(p0, c1, c2, p1, t) {
    var m = 1 - t;
    return [m * m * m * p0[0] + 3 * m * m * t * c1[0] + 3 * m * t * t * c2[0] + t * t * t * p1[0],
            m * m * m * p0[1] + 3 * m * m * t * c1[1] + 3 * m * t * t * c2[1] + t * t * t * p1[1]];
  }
  function crSeg(p, i, closed) {   // Catmull-Rom segment i → cubic control points
    var n = p.length;
    var a = closed ? p[(i - 1 + n) % n] : p[Math.max(0, i - 1)], b = p[i % n], c = p[(i + 1) % n], d = closed ? p[(i + 2) % n] : p[Math.min(n - 1, i + 2)];
    return [b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6], c];
  }
  function rCorners(sh) {
    var p = sh.pts, n = p.length, out = [];
    for (var i = 0; i < n; i++) {
      var P = p[i], A = p[(i - 1 + n) % n], B = p[(i + 1) % n];
      var la = Math.hypot(A[0] - P[0], A[1] - P[1]), lb = Math.hypot(B[0] - P[0], B[1] - P[1]);
      var r = Math.max(0, Math.min(radiusAt(sh, i) || 0, la * 0.48, lb * 0.48));
      out.push({ P: P, a: [P[0] + (A[0] - P[0]) * r / la, P[1] + (A[1] - P[1]) * r / la], b: [P[0] + (B[0] - P[0]) * r / lb, P[1] + (B[1] - P[1]) * r / lb] });
    }
    return out;
  }
  function pt(p) { return f1(p[0]) + ' ' + f1(p[1]); }
  function dOf(sh) {
    var s = '', i, n;
    if (sh.t === 'E') {
      var c = Math.cos(sh.rot), si = Math.sin(sh.rot), deg = f1(sh.rot * 180 / Math.PI);
      var p0 = [sh.cx + sh.rx * c, sh.cy + sh.rx * si], p1 = [sh.cx - sh.rx * c, sh.cy - sh.rx * si];
      var a = ' A ' + f1(sh.rx) + ' ' + f1(sh.ry) + ' ' + deg + ' 1 1 ';
      return 'M ' + pt(p0) + a + pt(p1) + a + pt(p0) + ' Z';
    }
    if (sh.t === 'S') {
      n = sh.pts.length; s = 'M ' + pt(sh.pts[0]);
      for (i = 0; i < n; i++) { var g = crSeg(sh.pts, i, true); s += ' C ' + pt(g[1]) + ' ' + pt(g[2]) + ' ' + pt(g[3]); }
      return s + ' Z';
    }
    if (sh.t === 'R') {
      var k = rCorners(sh); n = k.length; s = 'M ' + pt(k[0].b);
      for (i = 1; i <= n; i++) { var q = k[i % n]; s += ' L ' + pt(q.a) + ' Q ' + pt(q.P) + ' ' + pt(q.b); }
      return s + ' Z';
    }
    if (sh.t === 'L') {
      n = sh.pts.length; s = 'M ' + pt(sh.pts[0]);
      if (sh.smooth && n > 2) {
        var segs = sh.closed ? n : n - 1;
        for (i = 0; i < segs; i++) { var h = crSeg(sh.pts, i, sh.closed); s += ' C ' + pt(h[1]) + ' ' + pt(h[2]) + ' ' + pt(h[3]); }
      } else for (i = 1; i < n; i++) s += ' L ' + pt(sh.pts[i]);
      return s + (sh.closed ? ' Z' : '');
    }
    return '';
  }
  function sample(sh) {
    var out = [], i, j, n;
    if (sh.t === 'E') {
      var c = Math.cos(sh.rot), si = Math.sin(sh.rot);
      for (i = 0; i < 48; i++) { var a = i / 48 * TAU, x = sh.rx * Math.cos(a), y = sh.ry * Math.sin(a); out.push([sh.cx + x * c - y * si, sh.cy + x * si + y * c]); }
    } else if (sh.t === 'S') {
      n = sh.pts.length;
      for (i = 0; i < n; i++) { var g = crSeg(sh.pts, i, true); for (j = 0; j < 8; j++) out.push(bez(g[0], g[1], g[2], g[3], j / 8)); }
    } else if (sh.t === 'R') {
      var k = rCorners(sh);
      for (i = 0; i < k.length; i++) {
        var q = k[i];
        for (j = 0; j <= 4; j++) { var t = j / 4, m = 1 - t; out.push([m * m * q.a[0] + 2 * m * t * q.P[0] + t * t * q.b[0], m * m * q.a[1] + 2 * m * t * q.P[1] + t * t * q.b[1]]); }
      }
    } else if (sh.t === 'L') {   // a polyline (deco lines): for the paint-dot clearance check
      n = sh.pts.length;
      var segs2 = sh.closed ? n : n - 1;
      for (i = 0; i < segs2; i++) {
        var A = sh.pts[i], B = sh.pts[(i + 1) % n], g2 = sh.smooth && n > 2 ? crSeg(sh.pts, i, sh.closed) : null;
        for (j = 0; j < 10; j++) out.push(g2 ? bez(g2[0], g2[1], g2[2], g2[3], j / 10) : [A[0] + (B[0] - A[0]) * j / 10, A[1] + (B[1] - A[1]) * j / 10]);
      }
      if (!sh.closed) out.push(sh.pts[n - 1]);
    }
    return out.map(function (p) { return [f1(p[0]), f1(p[1])]; });
  }
  // transform: p → (fx·(x − ox)·k + cx, (y − oy)·k + cy)
  function xf(sh, X) {
    function m(p) { return [X.fx * (p[0] - X.ox) * X.k + X.cx, (p[1] - X.oy) * X.k + X.cy]; }
    if (sh.t === 'E') { var c = m([sh.cx, sh.cy]); return E(c[0], c[1], sh.rx * X.k, sh.ry * X.k, X.fx < 0 ? -sh.rot : sh.rot); }
    var o = { t: sh.t, pts: sh.pts.map(m) };
    if (sh.t === 'R') o.r = Array.isArray(sh.r) ? sh.r.map(function (r) { return r * X.k; }) : sh.r * X.k;
    if (sh.t === 'L') { o.smooth = sh.smooth; o.closed = sh.closed; return o; }
    return orient(o);
  }
  function hitOf(sh) {
    if (sh.t === 'E' && !sh.rot) return { type: 'ellipse', cx: f1(sh.cx), cy: f1(sh.cy), rx: f1(sh.rx), ry: f1(sh.ry) };
    return { type: 'poly', pts: sample(sh) };
  }
  function hitOfList(list) { return list.length === 1 ? hitOf(list[0]) : { type: 'multi', list: list.map(hitOf) }; }

  // ---------------------------------------------------------------- hit-shape maths
  function inPoly(pts, x, y) {
    var c = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function segDist(x, y, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? ((x - a[0]) * dx + (y - a[1]) * dy) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  }
  function polyDist(pts, x, y) { var d = Infinity; for (var i = 0; i < pts.length; i++) d = Math.min(d, segDist(x, y, pts[i], pts[(i + 1) % pts.length])); return d; }
  function lineDist(pts, x, y) { var d = Infinity; for (var i = 0; i + 1 < pts.length; i++) d = Math.min(d, segDist(x, y, pts[i], pts[i + 1])); return pts.length === 1 ? Math.hypot(x - pts[0][0], y - pts[0][1]) : d; }
  function hitTest(h, x, y, pad) {
    pad = pad || 0;
    if (!h) return false;
    if (h.type === 'ellipse') { var u = (x - h.cx) / (h.rx + pad), v = (y - h.cy) / (h.ry + pad); return u * u + v * v <= 1; }
    if (h.type === 'poly') return inPoly(h.pts, x, y) || (pad > 0 && polyDist(h.pts, x, y) <= pad);
    if (h.type === 'multi') { for (var i = 0; i < h.list.length; i++) if (hitTest(h.list[i], x, y, pad)) return true; }
    return false;
  }
  function hitPolys(h) {   // every piece as a polygon
    if (h.type === 'multi') return [].concat.apply([], h.list.map(hitPolys));
    if (h.type === 'poly') return [h.pts];
    return [sample(E(h.cx, h.cy, h.rx, h.ry))];
  }
  function hitArea(h) {
    if (h.type === 'ellipse') return Math.PI * h.rx * h.ry;
    if (h.type === 'poly') return Math.abs(signedArea(h.pts));
    var a = 0; h.list.forEach(function (q) { a += hitArea(q); }); return a;
  }
  function bboxOf(polys) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    polys.forEach(function (p) { p.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); });
    return b.map(f1);
  }
  function hit(pic, x, y, pad) {
    if (!pic || !pic.parts) return null;
    var best = null, i, p;
    for (i = 0; i < pic.parts.length; i++) { p = pic.parts[i]; if (hitTest(p.hit, x, y, 0) && (!best || p.area < best.area)) best = p; }
    if (!best && pad > 0) for (i = 0; i < pic.parts.length; i++) { p = pic.parts[i]; if (hitTest(p.hit, x, y, pad) && (!best || p.area < best.area)) best = p; }
    return best ? best.id : null;
  }

  // ================================================================ deco helpers (style objects with a geometry `sh`)
  function eye(x, y, r, look) {
    look = look == null ? 0.2 : look;
    return [{ sh: E(x, y, r), fill: '#FFFFFF', stroke: NAVY, width: Math.max(3, r * 0.2) },
            { sh: E(x + r * look, y + r * 0.1, r * 0.58), fill: NAVY },
            { sh: E(x + r * look - r * 0.22, y - r * 0.14, r * 0.22), fill: '#FFFFFF' }];
  }
  function smile(x, y, w, width) { return { sh: L([[x - w / 2, y], [x, y + w * 0.34], [x + w / 2, y]], true), stroke: NAVY, width: width || 5 }; }
  function cheek(x, y, r) { return { sh: E(x, y, r, r * 0.72), fill: 'rgba(255,120,135,0.42)' }; }
  function line(pts, width, smooth, color) { return { sh: L(pts, smooth), stroke: color || NAVY, width: width || 5 }; }
  function ring(x, y, r, fill, width) { return { sh: E(x, y, r), fill: fill || '#FFFFFF', stroke: NAVY, width: width || 4 }; }
  function pane(x0, y0, x1, y1, r, part) {   // a window pane: light glass, navy frame, one white shine stroke
    var w = x1 - x0, h = y1 - y0;
    return [{ sh: rect(x0, y0, x1, y1, r == null ? 10 : r), fill: GLASS, stroke: NAVY, width: 5, part: part },
            { sh: L([[x0 + w * 0.2, y0 + h * 0.62], [x0 + w * 0.42, y0 + h * 0.24]]), stroke: 'rgba(255,255,255,0.95)', width: 5, part: part }];
  }
  function shine(x, y, r) { return { sh: L([[x - r * 0.55, y + r * 0.1], [x - r * 0.42, y - r * 0.38], [x - r * 0.05, y - r * 0.58]], true), stroke: 'rgba(255,255,255,0.95)', width: Math.max(4, r * 0.16) }; }
  function ribbon(c, w0, w1) {   // closed outline around a centre line, width w0 → w1, rounded tip
    var n = c.length, left = [], right = [];
    for (var i = 0; i < n; i++) {
      var a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      var w = (w0 + (w1 - w0) * i / (n - 1)) / 2, nx = -dy / l, ny = dx / l;
      left.push([c[i][0] + nx * w, c[i][1] + ny * w]); right.push([c[i][0] - nx * w, c[i][1] - ny * w]);
    }
    var e = c[n - 1], p = c[n - 2], el = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1;
    var tip = [e[0] + (e[0] - p[0]) / el * w1 * 0.5, e[1] + (e[1] - p[1]) / el * w1 * 0.5];
    return S(left.concat([tip], right.reverse()));
  }
  function starPts(cx, cy, Ro, Ri, n) {
    var p = []; n = n || 5;
    for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? Ri : Ro; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
    return p;
  }
  function starR(cx, cy, Ro, Ri, rt, ri) { var r = []; for (var i = 0; i < 10; i++) r.push(i % 2 ? ri : rt); return R(starPts(cx, cy, Ro, Ri), r); }
  function lumpy(cx, cy, rx, ry, n, dip, ph) {   // a cloud / tree-canopy outline: n bumps
    var p = [];
    for (var i = 0; i < n * 2; i++) { var a = (i / (n * 2)) * TAU + (ph || 0), k = i % 2 ? 1 - dip : 1; p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return S(p);
  }
  function flowerSh(cx, cy, r, petals) {   // a scalloped flower inside the circle r
    var p = [], n = petals || 6;
    for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, k = i % 2 ? 0.74 : 1; p.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]); }
    return S(p);
  }
  function wheelDeco(x, y, r, part) {   // tyre rim line, kept outside the 28-px paint-dot disc at the hub
    return [{ sh: E(x, y, Math.max(DOT_R + 4, r * 0.72)), stroke: SOFT, width: 4, part: part }];
  }
  function tread(x, y, r, part) {   // a dark tyre ring + tread ticks round a (grey-hub) wheel, outside the paint-dot disc
    var out = [{ sh: E(x, y, r - 6), stroke: '#3A3F4C', width: 10, part: part }];
    for (var k = 0; k < 12; k++) { var a = k / 12 * TAU, c = Math.cos(a), s = Math.sin(a);
      out.push({ sh: L([[x + c * (r - 10), y + s * (r - 10)], [x + c * (r - 2), y + s * (r - 2)]]), stroke: 'rgba(255,255,255,0.35)', width: 3, part: part }); }
    return out;
  }
  function ground(y, fill) { return { sh: rect(0, y, 600, 400, 0), fill: fill || '#EFE8DC' }; }
  function shadow(cx, y, rx) { return { sh: E(cx, y, rx, 10), fill: 'rgba(51,64,94,0.10)' }; }

  // ================================================================ designs (600 × 400 picture coords)
  // design = { pieces: [{ name, shapes:[sh], safe:[x,y], def, line? }], deco: [deco], under?: [under], safe?: [x,y] }
  //   pieces are listed bottom → top. As a one-part figure (scene animals, count / label figures) the pieces are united; a
  //   piece with line !== false (default: every piece but the first) gets its outline drawn on top as a deco line.
  //   design.safe = the figure's safe point (default: the first piece's).
  var D = {};

  // ---------------------------------------------------------------- warm-ups: the 3-dot outline IS the thing (a triangle)
  D.tent = function () {   // a striped desert tent (cream + dusty rose bands), a lit door, a little flag on the pole (glow)
    var canvas = R([[300, 96], [536, 340], [64, 340]], [16, 12, 12]);
    var door = R([[300, 168], [388, 340], [212, 340]], [10, 4, 4]);
    var flag = R([[306, 4], [434, 48], [306, 100]], [6, 10, 6]);
    var ROSE = '#D98A94';
    function hw(y) { return (y - 96) * 236 / 244 - 12; }          // the canvas half-width at y, inset 12 px
    function dw(y) { return Math.max(0, (y - 168) * 88 / 172) + 5; }   // the door half-width at y (+ a 5-px gap)
    function band(y0, y1) {   // a dusty-rose band across the canvas, split around the door
      var out = [];
      [-1, 1].forEach(function (sg) {
        var pts = [[300 + sg * hw(y0), y0], [300 + sg * dw(y0), y0], [300 + sg * dw(y1), y1], [300 + sg * hw(y1), y1]];
        out.push({ sh: R(pts, 3), fill: ROSE, part: 'canvas' });
      });
      return out;
    }
    var deco = [].concat(band(166, 196), band(262, 292), band(318, 334), [
      line([[300, 100], [300, 168]], 5, false, SOFT),
      line([[300, 172], [246, 334]], 4, false, SOFT), line([[300, 172], [354, 334]], 4, false, SOFT),
      { sh: rect(296, 0, 308, 104, 4), fill: '#A86B3C', stroke: NAVY, width: 3 },
      line([[86, 318], [44, 372]], 4, false, 'rgba(51,64,94,0.6)'), line([[514, 318], [556, 372]], 4, false, 'rgba(51,64,94,0.6)'),
      { sh: rect(36, 366, 54, 386, 4), fill: '#A86B3C', stroke: NAVY, width: 3 }, { sh: rect(546, 366, 564, 386, 4), fill: '#A86B3C', stroke: NAVY, width: 3 },
      { sh: L([[340, 132], [384, 188]], true), stroke: 'rgba(255,255,255,0.7)', width: 7 }]);
    deco.forEach(function (d) { if (!d.part) d.part = 'canvas'; });
    deco[deco.length - 6].part = 'flag';
    return { pieces: [
      { name: 'canvas', shapes: [canvas], safe: [219, 230], def: '#F7EEDC' },
      { name: 'door', shapes: [door], safe: [300, 290], def: '#F6E3B4' },
      { name: 'flag', shapes: [flag], safe: [340, 52], def: '#F5D5DA' }], deco: deco, under: [shadow(300, 346, 250)] };
  };

  D.pyramid = function () {   // a sandstone pyramid: block rows, a shaded right face, a golden capstone that twinkles (glow)
    var blocks = R([[300, 50], [550, 344], [50, 344]], [20, 10, 10]);
    var top = R([[300, 50], [392, 158], [208, 158]], [20, 8, 8]);
    var sand = R([[40, 322], [150, 296], [300, 314], [450, 294], [560, 320], [560, 376], [40, 376]], [18, 40, 40, 40, 18, 12, 12]);
    function xl(y) { return 300 - (y - 50) * 250 / 294 + 10; }        // left face edge at y (inset)
    function xr(y) { return 300 + (y - 50) * 250 / 294 - 10; }        // right face edge at y (inset)
    var deco = [{ sh: R([[300, 52], [497, 294], [362, 294]], [16, 6, 4]), fill: 'rgba(150,90,30,0.22)', part: 'blocks' }];
    [158, 220, 290].forEach(function (y) { deco.push(line([[xl(y), y], [xr(y), y]], 4, false, 'rgba(110,68,36,0.55)')); });
    // staggered block joints (kept out of the blocks' dot disc at (200, 262))
    [[158, 220, [250, 340, 430]], [220, 290, [140, 290, 400, 470]], [290, 330, [100, 196, 330, 480]]].forEach(function (row) {
      row[2].forEach(function (x) { if (x > xl(row[0]) + 6 && x < xr(row[0]) - 6) deco.push(line([[x, row[0]], [x, row[1]]], 4, false, 'rgba(110,68,36,0.45)')); });
    });
    deco.push({ sh: L([[266, 80], [240, 110]], true), stroke: 'rgba(255,255,255,0.85)', width: 6, part: 'top' },
      { sh: R(starPts(346, 50, 18, 6, 4), 2), fill: '#FFFFFF', stroke: 'rgba(201,154,18,0.8)', width: 2, part: 'top' },
      { sh: L([[180, 352], [196, 344], [212, 352]], true), stroke: 'rgba(150,100,40,0.45)', width: 4, part: 'sand' },
      { sh: L([[392, 356], [408, 348], [424, 356]], true), stroke: 'rgba(150,100,40,0.45)', width: 4, part: 'sand' });
    deco.forEach(function (d) { if (!d.part) d.part = 'blocks'; });
    return { pieces: [
      { name: 'blocks', shapes: [blocks], safe: [200, 255], def: '#F3E2C0' },
      { name: 'top', shapes: [top], safe: [284, 122], def: '#FFF1B8' },
      { name: 'sand', shapes: [sand], safe: [300, 346], def: '#F6EBD2' }], deco: deco };
  };

  D.pennant = function () {   // a camp pennant on a wooden stick: hoist stripe + a star badge (flies away)
    var flag = R([[100, 48], [556, 189], [100, 330]], [8, 16, 8]);
    var stripe = R([[100, 48], [180, 73], [180, 305], [100, 330]], [8, 4, 4, 8]);
    var badge = starR(270, 192, 70, 34, 10, 4);
    var deco = [{ sh: rect(72, 34, 100, 392, 12), fill: '#B9824F', stroke: NAVY, width: 4 },
      { sh: E(86, 30, 18), fill: '#FFD23F', stroke: NAVY, width: 4 },
      { sh: L([[420, 146], [490, 166]], true), stroke: 'rgba(255,255,255,0.7)', width: 6, part: 'flag' },
      line([[180, 100], [180, 292]], 4, false, SOFT)];
    deco[3].part = 'stripe';
    return { pieces: [
      { name: 'flag', shapes: [flag], safe: [420, 189], def: '#F5D5DA' },
      { name: 'stripe', shapes: [stripe], safe: [140, 189], def: '#F7EBC8' },
      { name: 'badge', shapes: [badge], safe: [270, 196], def: '#FFF1B8' }], deco: deco };
  };

  D.watermelon = function () {   // a half-moon watermelon slice: flat top, green rind, pale stripe, red flesh with seeds (hops)
    function half(rx, ry) {   // a half ellipse hanging from the flat top edge y = 70 (corners rounded, the arc kept round)
      var pts = [[300 - rx, 70], [300 + rx, 70]], r = [10, 10];
      for (var a = 10; a <= 170; a += 10) { pts.push(ellPt(300, 70, rx, ry, a)); r.push(2); }
      return R(pts, r);
    }
    var rind = half(260, 284), stripe = half(236, 218), flesh = half(220, 150);
    var deco = [{ sh: L([[120, 84], [180, 84], [232, 84]], true), stroke: 'rgba(255,255,255,0.55)', width: 6, part: 'flesh' }];
    [[120, 104, 0.9], [176, 116, 0.55], [232, 176, 0.35], [300, 196, 0], [368, 176, -0.35], [424, 116, -0.55], [480, 104, -0.9]].forEach(function (q) {
      deco.push({ sh: E(q[0], q[1], 7, 11, q[2]), fill: '#3B2A2E', part: 'flesh' });
      deco.push({ sh: E(q[0] - 2, q[1] - 4, 2.2, 3), fill: 'rgba(255,255,255,0.7)', part: 'flesh' });
    });
    [40, 64, 116, 140].forEach(function (a) {   // darker rind stripes, mid-band, away from the rind's dot
      var pts = [-6, 0, 6].map(function (da) { var t = a + da, k = t * Math.PI / 180; return [300 + 248 * Math.cos(k), 70 + (251 + 0) * Math.sin(k)]; });
      deco.push({ sh: L(pts, true), stroke: '#2E7D46', width: 6, part: 'rind' });
    });
    return { pieces: [
      { name: 'rind', shapes: [rind], safe: [300, 321], def: '#D8EBC8' },
      { name: 'stripe', shapes: [stripe], safe: [300, 254], def: '#F7FBEA' },
      { name: 'flesh', shapes: [flesh], safe: [300, 140], def: '#FBD8DC' }], deco: deco, under: [shadow(300, 362, 230)] };
  };

  // ---------------------------------------------------------------- oasis things (drive / glow / float / hop)
  D.jeep = function () {   // a chunky little desert jeep facing right: a roll bar, a big windscreen, a spare wheel on the back (drives off)
    var body = R([[64, 160], [330, 160], [352, 206], [520, 210], [548, 238], [548, 292], [64, 292]], [16, 10, 6, 20, 14, 14, 16]);
    var glass = R([[326, 214], [398, 214], [424, 108], [352, 108]], 10);
    var wheels = [E(166, 310, 46), E(448, 310, 46)];
    var spare = E(52, 220, 40);
    var deco = [{ sh: L([[96, 162], [112, 104], [300, 104], [316, 162]]), stroke: NAVY, width: 14, part: 'body' },
      { sh: L([[96, 162], [112, 104], [300, 104], [316, 162]]), stroke: '#D8DCE4', width: 7, part: 'body' },
      { sh: rect(204, 172, 312, 282, 14), stroke: 'rgba(51,64,94,0.55)', width: 5, part: 'body' },
      { sh: rect(282, 192, 302, 202, 4), fill: '#C9CDD6', stroke: NAVY, width: 3, part: 'body' },
      line([[72, 244], [196, 244]], 6, false, 'rgba(255,255,255,0.7)'), line([[320, 244], [540, 244]], 6, false, 'rgba(255,255,255,0.7)'),
      { sh: E(538, 238, 11), fill: LIGHT, stroke: NAVY, width: 4, part: 'body' },
      { sh: rect(524, 272, 562, 290, 6), fill: '#C9CDD6', stroke: NAVY, width: 4, part: 'body' },
      line([[520, 252], [520, 270]], 4, false, SOFT), line([[506, 252], [506, 270]], 4, false, SOFT),
      { sh: L([[404, 124], [412, 140]]), stroke: 'rgba(255,255,255,0.95)', width: 5, part: 'glass' },
      line([[340, 214], [354, 214]], 5, false, NAVY)].concat(
      wheelDeco(166, 310, 46, 'wheels'), wheelDeco(448, 310, 46, 'wheels'), wheelDeco(52, 220, 40, 'spare'),
      tread(166, 310, 46, 'wheels'), tread(448, 310, 46, 'wheels'), tread(52, 220, 40, 'spare'),
      [{ sh: rect(84, 206, 104, 234, 4), fill: '#C9CDD6', stroke: NAVY, width: 3, part: 'spare' }]);
    deco.forEach(function (d) { if (!d.part) d.part = 'body'; });
    return { pieces: [
      { name: 'body', shapes: [body], safe: [258, 227], def: '#F6D8C8' },
      { name: 'glass', shapes: [glass], safe: [376, 160], def: '#E6F1F8' },
      { name: 'wheels', shapes: wheels, safe: [166, 310], def: '#8A8F9C' },
      { name: 'spare', shapes: [spare], safe: [52, 220], def: '#8A8F9C' }], deco: deco, under: [shadow(300, 362, 260)] };
  };

  D.well = function () {   // a round stone well with a little wooden roof, a crossbar with a crank and a hanging bucket (glow)
    var wall = rect(150, 236, 450, 360, 22);
    var roof = R([[110, 118], [490, 118], [300, 22]], [14, 14, 20]);
    var bucket = R([[262, 140], [338, 140], [330, 216], [270, 216]], [8, 8, 12, 12]);
    var WOODC = '#A86B3C', MORTAR = 'rgba(90,80,70,0.45)';
    var deco = [{ sh: rect(176, 112, 196, 246, 5), fill: WOODC, stroke: NAVY, width: 4, part: 'wall' },
      { sh: rect(404, 112, 424, 246, 5), fill: WOODC, stroke: NAVY, width: 4, part: 'wall' },
      { sh: E(300, 240, 150, 18), fill: '#E3DDD2', stroke: NAVY, width: 4, part: 'wall' },
      { sh: E(300, 241, 124, 10), fill: '#2F5E6E', part: 'wall' },
      line([[154, 282], [446, 282]], 4, false, MORTAR)];
    [[258, 282, [210, 300, 392]], [282, 356, [230, 370]]].forEach(function (row) {
      row[2].forEach(function (x) { deco.push(line([[x, row[0] + 4], [x, row[1] - 2]], 4, false, MORTAR)); });
    });
    deco.push(line([[162, 330], [176, 330]], 4, false, MORTAR), line([[424, 330], [438, 330]], 4, false, MORTAR),
      { sh: rect(186, 122, 414, 134, 5), fill: '#C98A4B', stroke: NAVY, width: 4, part: 'roof' },
      { sh: L([[424, 128], [446, 128], [446, 156]]), stroke: NAVY, width: 6, part: 'roof' },
      line([[300, 134], [300, 142]], 4, false, NAVY),
      { sh: L([[268, 144], [276, 128], [300, 122], [324, 128], [332, 144]], true), stroke: NAVY, width: 4, part: 'bucket' },
      { sh: E(272, 150, 4), fill: '#C9CDD6', part: 'bucket' }, { sh: E(328, 150, 4), fill: '#C9CDD6', part: 'bucket' },
      line([[300, 26], [204, 114]], 4, false, 'rgba(110,68,36,0.45)'), line([[300, 26], [396, 114]], 4, false, 'rgba(110,68,36,0.45)'),
      { sh: L([[262, 52], [222, 86]], true), stroke: 'rgba(255,255,255,0.6)', width: 6, part: 'roof' });
    deco.forEach(function (d) { if (!d.part) d.part = d.width === 4 && d.stroke === MORTAR ? 'wall' : 'roof'; });
    return { pieces: [
      { name: 'wall', shapes: [wall], safe: [300, 316], def: '#E6E1D8' },
      { name: 'roof', shapes: [roof], safe: [300, 84], def: '#EBCFB0' },
      { name: 'bucket', shapes: [bucket], safe: [300, 180], def: '#D2E6F4' }], deco: deco, under: [shadow(300, 364, 200)] };
  };

  D.lantern = function () {   // a Moroccan lantern: an onion dome with a finial and a hanging ring, arched glowing panes, a flame, a foot (floats up)
    var cap = [S([[300, 30], [328, 60], [390, 86], [426, 116], [436, 146], [164, 146], [174, 116], [210, 86], [272, 60]]), E(300, 32, 15)];
    var glass = R([[170, 146], [430, 146], [468, 236], [430, 318], [170, 318], [132, 236]], [14, 14, 20, 14, 14, 20]);
    var base = R([[190, 306], [410, 306], [384, 380], [216, 380]], [10, 10, 14, 14]);
    var flame = S([[300, 170], [338, 210], [350, 252], [332, 288], [300, 298], [268, 288], [250, 252], [262, 210]]);
    var BRASS = 'rgba(150,100,20,0.75)';
    var deco = [{ sh: E(300, 12, 11), stroke: NAVY, width: 5, part: 'cap' },
      // pointed-arch pane frames (Moroccan windows) around the flame and on both sides
      { sh: L([[246, 314], [246, 214], [300, 156], [354, 214], [354, 314]], true), stroke: BRASS, width: 6, part: 'glass' },
      { sh: L([[392, 304], [392, 236], [418, 186]], true), stroke: BRASS, width: 5, part: 'glass' },
      { sh: L([[176, 160], [146, 236], [176, 304]], true), stroke: 'rgba(255,255,255,0.75)', width: 6, part: 'glass' },
      line([[170, 150], [430, 150]], 4, false, SOFT), line([[194, 316], [406, 316]], 4, false, SOFT),
      // little cut-out stars + dots on the dome, a band of dots on the foot
      { sh: R(starPts(222, 124, 10, 5, 4), 2), fill: '#FFF1B8', part: 'cap' }, { sh: R(starPts(378, 124, 10, 5, 4), 2), fill: '#FFF1B8', part: 'cap' },
      { sh: E(300, 70, 6), fill: '#FFF1B8', part: 'cap' },
      { sh: E(232, 346, 6), fill: '#FFF1B8', part: 'base' }, { sh: E(368, 346, 6), fill: '#FFF1B8', part: 'base' },
      { sh: L([[262, 54], [236, 80]], true), stroke: 'rgba(255,255,255,0.8)', width: 6, part: 'cap' },
      { sh: L([[288, 196], [276, 226]], true), stroke: 'rgba(255,255,255,0.8)', width: 6, part: 'flame' }];
    deco.forEach(function (d) { if (!d.part) d.part = 'glass'; });
    deco[5].part = 'base';
    return { pieces: [
      { name: 'glass', shapes: [glass], safe: [196, 232], def: '#FFF6D8' },
      { name: 'cap', shapes: cap, safe: [300, 116], def: '#F6E3B4' },
      { name: 'base', shapes: [base], safe: [300, 348], def: '#F6E3B4' },
      { name: 'flame', shapes: [flame], safe: [300, 246], def: '#FFE3B0' }], deco: deco };
  };

  D.cactus = function () {   // a saguaro cactus with two arms and a pink flower on top, in a clay pot (glow)
    var stem = rect(248, 70, 352, 300, 52);
    var arms = [ribbon([[262, 228], [164, 228], [134, 198], [132, 116]], 70, 70), ribbon([[338, 170], [436, 170], [466, 140], [468, 86]], 70, 70)];
    var flower = flowerSh(300, 58, 44, 6);
    var pot = [rect(176, 272, 424, 306, 12), R([[192, 300], [408, 300], [386, 376], [214, 376]], [6, 6, 16, 16])];
    var RIB = 'rgba(30,90,50,0.45)';
    var deco = [line([[272, 112], [272, 176]], 4, true, RIB), line([[328, 112], [328, 176]], 4, true, RIB),
      line([[266, 206], [266, 266]], 4, true, RIB), line([[334, 212], [334, 266]], 4, true, RIB),
      { sh: L([[452, 92], [452, 150]], true), stroke: RIB, width: 4, part: 'arms' },
      { sh: L([[174, 214], [228, 214]], true), stroke: RIB, width: 4, part: 'arms' },
      { sh: L([[262, 120], [262, 96]], true), stroke: 'rgba(255,255,255,0.55)', width: 6 },
      { sh: E(468, 54, 13), fill: '#FF8FC0', stroke: NAVY, width: 3, part: 'arms' },
      { sh: L([[188, 289], [216, 283], [244, 293], [272, 283], [300, 293], [328, 283], [356, 293], [384, 283], [412, 289]], true), stroke: '#FFF1D0', width: 6, part: 'pot' },
      { sh: L([[208, 316], [222, 360]], true), stroke: 'rgba(255,255,255,0.4)', width: 6, part: 'pot' }];
    // little spines (short ticks) along the stem's edge and the arm tips
    [[250, 132, -1], [350, 140, 1], [250, 196, -1], [350, 238, 1], [100, 150, -1], [500, 120, 1]].forEach(function (q) {
      deco.push({ sh: L([[q[0], q[1]], [q[0] + q[2] * 10, q[1] - 6]]), stroke: NAVY, width: 3, part: q[0] < 150 || q[0] > 450 ? 'arms' : 'stem' });
    });
    deco.forEach(function (d) { if (!d.part) d.part = 'stem'; });
    return { pieces: [
      { name: 'stem', shapes: [stem], safe: [300, 240], def: '#D8EDCA' },
      { name: 'arms', shapes: arms, safe: [134, 160], def: '#D8EDCA' },
      { name: 'pot', shapes: pot, safe: [300, 338], def: '#F2D2BE' },
      { name: 'flower', shapes: [flower], safe: [300, 58], def: '#FBD8E6' }], deco: deco };
  };

  /* a palm frond: a leaf around the centre line c (crown → tip), widest about 40 % along, a rounded tip */
  function frond(c, wmax) {
    var pts = [], i, k, n = 10, segs = [], tot = 0;
    for (i = 0; i + 1 < c.length; i++) { var l = Math.hypot(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]); segs.push(l); tot += l; }
    function at(t) {   // point + direction at arc length fraction t
      var d = t * tot, j = 0;
      while (j < segs.length - 1 && d > segs[j]) { d -= segs[j]; j++; }
      var a = c[j], b = c[j + 1], u = Math.min(1, d / segs[j]);
      return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, dx: (b[0] - a[0]) / segs[j], dy: (b[1] - a[1]) / segs[j] };
    }
    var left = [], right = [];
    for (k = 0; k <= n; k++) {
      var t = k / n, p = at(t), w = wmax / 2 * Math.max(0.12, Math.sin(Math.PI * (0.18 + 0.78 * t)));
      left.push([p.x - p.dy * w, p.y + p.dx * w]); right.push([p.x + p.dy * w, p.y - p.dx * w]);
    }
    var e = at(1);
    pts = left.concat([[e.x + e.dx * 10, e.y + e.dy * 10]], right.reverse());
    return S(pts);
  }
  D.palm = function () {   // a date palm: a curved ringed trunk, five fat fronds, a cluster of dates, on a sand mound (glow)
    var F = [[[326, 114], [250, 102], [170, 122], [108, 166]], [[326, 106], [268, 60], [196, 40]], [[326, 106], [334, 66], [322, 36]],
      [[328, 108], [390, 64], [454, 52]], [[330, 114], [410, 102], [474, 130], [516, 172]]];
    var leaves = F.map(function (c, i) { return frond(c, i === 0 ? 78 : 66); });
    var trunk = ribbon([[246, 356], [262, 286], [292, 212], [316, 152], [326, 118]], 78, 48);
    var dates = [[338, 136], [378, 136], [316, 172], [358, 170], [400, 172], [358, 204]].map(function (q) { return E(q[0], q[1], 24); });
    var sand = E(300, 352, 250, 40);
    var VEIN = 'rgba(20,80,40,0.45)';
    var deco = [];
    // every frond but the dot's own gets a navy outline (so the five fronds read apart) and a vein
    F.forEach(function (c, i) {   // (not the right frond's outline: it would reach into the dates' dot)
      if (i && i < 4) deco.push({ sh: leaves[i], stroke: NAVY, width: 4, part: 'leaves' });
      if (i) deco.push({ sh: L(c.slice(1), true), stroke: VEIN, width: 4, part: 'leaves' });
    });
    deco.push({ sh: L([[326, 114], [282, 108]], true), stroke: VEIN, width: 4, part: 'leaves' });
    // trunk rings (above the trunk's dot at (264, 300))
    [[300, 196], [288, 228], [278, 256]].forEach(function (q) {
      deco.push({ sh: L([[q[0] - 22, q[1] - 6], [q[0], q[1] + 4], [q[0] + 22, q[1] - 6]], true), stroke: 'rgba(110,68,36,0.6)', width: 4, part: 'trunk' });
    });
    deco.push(line([[348, 114], [340, 104]], 4, false, '#8C5A30'), line([[368, 114], [376, 104]], 4, false, '#8C5A30'),
      { sh: E(330, 128, 5, 4, -0.6), fill: 'rgba(255,255,255,0.7)', part: 'dates' }, { sh: E(386, 128, 5, 4, -0.6), fill: 'rgba(255,255,255,0.7)', part: 'dates' },
      { sh: E(308, 164, 5, 4, -0.6), fill: 'rgba(255,255,255,0.7)', part: 'dates' }, { sh: E(408, 164, 5, 4, -0.6), fill: 'rgba(255,255,255,0.7)', part: 'dates' },
      { sh: E(350, 210, 5, 4, -0.6), fill: 'rgba(255,255,255,0.7)', part: 'dates' },
      { sh: L([[70, 362], [86, 356], [102, 362]], true), stroke: 'rgba(150,100,40,0.45)', width: 4, part: 'sand' },
      { sh: L([[430, 360], [446, 352], [462, 360]], true), stroke: 'rgba(150,100,40,0.45)', width: 4, part: 'sand' });
    return { pieces: [
      { name: 'leaves', shapes: leaves, safe: [214, 112], def: '#D8EDCA' },
      { name: 'sand', shapes: [sand], safe: [150, 352], def: '#F6EBD2' },
      { name: 'trunk', shapes: [trunk], safe: [262, 300], def: '#EAD3B4' },
      { name: 'dates', shapes: dates, safe: [358, 162], def: '#F6D2B0' }], deco: deco };
  };

  D.jug = function () {   // a round clay water jug: a flared neck, a chunky handle, a wavy cream band (glow)
    var body = E(290, 262, 172, 108);
    var neck = R([[234, 156], [346, 156], [336, 88], [364, 50], [216, 50], [244, 88]], [6, 6, 10, 8, 8, 10]);
    var handle = ribbon([[340, 96], [412, 84], [464, 118], [476, 180], [452, 238]], 70, 70);
    var wave = [], wave2 = [];
    for (var x = 128; x <= 452; x += 27) { var k = ((x - 128) / 27) % 2 ? 1 : -1; wave.push([x, 226 + k * 8]); wave2.push([x, 248 - k * 6]); }
    var deco = [{ sh: L(wave, true), stroke: '#FFF1D0', width: 8, part: 'body' }, { sh: L(wave2, true), stroke: 'rgba(110,50,20,0.45)', width: 5, part: 'body' },
      line([[224, 66], [356, 66]], 5, false, 'rgba(110,50,20,0.45)'),
      { sh: L([[166, 214], [190, 186], [222, 172]], true), stroke: 'rgba(255,255,255,0.7)', width: 8, part: 'body' },
      { sh: L([[160, 300], [172, 320]], true), stroke: 'rgba(255,255,255,0.4)', width: 6, part: 'body' },
      { sh: E(264, 70, 6, 3), fill: 'rgba(255,255,255,0.6)', part: 'neck' }];
    deco[2].part = 'neck';
    return { pieces: [
      { name: 'body', shapes: [body], safe: [260, 306], def: '#F2D2BE' },
      { name: 'neck', shapes: [neck], safe: [290, 120], def: '#EFC8B0' },
      { name: 'handle', shapes: [handle], safe: [474, 152], def: '#EFC8B0' }], deco: deco, under: [shadow(290, 372, 180)] };
  };

  D.hat = function () {   // a straw sun hat (like Coco's): a wide wavy brim, a round crown with weave lines, a dusty-teal band with a pink flower (flies off)
    var brim = S([[40, 284], [120, 262], [300, 254], [480, 262], [560, 284], [480, 320], [300, 330], [120, 320]]);
    var crown = S([[180, 262], [186, 180], [220, 120], [300, 96], [380, 120], [414, 180], [420, 262]]);
    var band = R([[186, 186], [414, 186], [420, 258], [180, 258]], 8);
    var WEAVE = 'rgba(150,100,40,0.5)';
    var deco = [{ sh: L([[236, 120], [226, 176]], true), stroke: WEAVE, width: 4, part: 'crown' }, { sh: L([[364, 120], [374, 176]], true), stroke: WEAVE, width: 4, part: 'crown' },
      { sh: L([[200, 174], [300, 170], [400, 174]], true), stroke: WEAVE, width: 4, part: 'crown' },
      { sh: L([[76, 290], [120, 296], [164, 300]], true), stroke: WEAVE, width: 4, part: 'brim' },
      { sh: L([[436, 300], [480, 296], [524, 290]], true), stroke: WEAVE, width: 4, part: 'brim' },
      { sh: L([[250, 140], [266, 116]], true), stroke: 'rgba(255,255,255,0.75)', width: 6, part: 'crown' },
      { sh: flowerSh(384, 222, 24, 5), fill: '#FF8FC0', stroke: NAVY, width: 3, part: 'band' },
      { sh: E(384, 222, 7), fill: '#FFD23F', part: 'band' }];
    return { pieces: [
      { name: 'brim', shapes: [brim], safe: [300, 292], def: '#F6E6C4' },
      { name: 'crown', shapes: [crown], safe: [300, 138], def: '#F6E6C4' },
      { name: 'band', shapes: [band], safe: [290, 222], def: '#D6ECE8' }], deco: deco, under: [shadow(300, 346, 230)] };
  };

  D.carpet = function () {   // a flying carpet: deep red, golden end stripes, a blue diamond medallion, tassels on the short ends (flies)
    var A = [110, 90], B = [530, 120], C = [470, 330], Dd = [50, 300];
    function lerp(p, q, u) { return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; }
    function bandAt(u0, u1) { var a = lerp(A, B, u0), b = lerp(A, B, u1), c = lerp(Dd, C, u1), d = lerp(Dd, C, u0);
      return R([[a[0], a[1] + 12], [b[0], b[1] + 12], [c[0], c[1] - 12], [d[0], d[1] - 12]], 8); }
    var rug = R([A, B, C, Dd], 12);
    var stripes = [bandAt(0.03, 0.21), bandAt(0.79, 0.97)];
    var pattern = R([[300, 166], [364, 212], [300, 258], [236, 212]], 10);
    var deco = [];
    for (var k = 0; k <= 6; k++) {   // tassels off the two short ends
      var l = lerp(Dd, A, 0.08 + k * 0.14), r = lerp(C, B, 0.08 + k * 0.14);
      deco.push(line([[l[0] - 2, l[1]], [l[0] - 22, l[1] + 4]], 5, false, '#E9B640'), line([[r[0] + 2, r[1]], [r[0] + 22, r[1] - 4]], 5, false, '#E9B640'));
    }
    [0.32, 0.42, 0.58, 0.68].forEach(function (u) { var q = lerp(Dd, C, u); deco.push({ sh: E(q[0], q[1] - 24, 6), fill: '#FFD23F', stroke: NAVY, width: 2, part: 'rug' }); });
    [[376, 212], [300, 272], [224, 212]].forEach(function (q) { deco.push({ sh: E(q[0], q[1], 5), fill: '#FFF1D0', part: 'rug' }); });
    deco.push({ sh: L([[150, 112], [240, 118]], true), stroke: 'rgba(255,255,255,0.45)', width: 6, part: 'rug' });
    deco.forEach(function (d) { if (!d.part) d.part = 'rug'; });
    return { pieces: [
      { name: 'rug', shapes: [rug], safe: [300, 134], def: '#F5D5DA' },
      { name: 'stripes', shapes: stripes, safe: [f1(lerp(lerp(A, B, 0.12), lerp(Dd, C, 0.12), 0.5)[0]), f1(lerp(lerp(A, B, 0.12), lerp(Dd, C, 0.12), 0.5)[1])], def: '#F7EBC8' },
      { name: 'pattern', shapes: [pattern], safe: [300, 212], def: '#D2E6F4' }], deco: deco };
  };

  // ---------------------------------------------------------------- kept from the camp / city sets
  D.canoe = function () {   // a canoe with upturned ends and a paddle resting across it (floats away)
    var hull = S([[40, 164], [110, 196], [200, 204], [300, 206], [400, 204], [490, 196], [560, 164], [540, 248], [490, 292], [400, 332], [300, 346], [200, 332], [110, 292], [60, 248]]);
    var tips = [R([[42, 166], [150, 224], [138, 292], [70, 258]], [10, 6, 14, 14]), R([[558, 166], [530, 258], [462, 292], [450, 224]], [10, 14, 14, 6])];
    var a = Math.atan2(312 - 70, 372 - 176), ca = Math.cos(a), sa = Math.sin(a), hw = 14;
    var shaft = R([[176 - sa * hw, 70 + ca * hw], [176 + sa * hw, 70 - ca * hw], [372 + sa * hw, 312 - ca * hw], [372 - sa * hw, 312 + ca * hw]], 8);
    var blade = E(398, 340, 34, 58, a - Math.PI / 2);
    var paddle = [shaft, blade];
    var deco = [{ sh: L([[150, 222], [200, 228], [300, 232], [400, 228], [450, 222]], true), stroke: 'rgba(255,255,255,0.55)', width: 6, part: 'boat' },
      { sh: L([[156, 210], [200, 216], [300, 219], [400, 216], [444, 210]], true), stroke: 'rgba(51,64,94,0.45)', width: 4, part: 'boat' },
      { sh: rect(150, 58, 206, 76, 8), fill: '#B9824F', stroke: NAVY, width: 4, part: 'paddle' }];
    return { pieces: [
      { name: 'boat', shapes: [hull], safe: [236, 292], def: '#F2C9B8' },
      { name: 'paddle', shapes: paddle, safe: [398, 340], def: '#E9D6C2' },
      { name: 'tips', shapes: tips, safe: [100, 236], def: '#FFF1D0' }], deco: deco,
      under: [{ sh: R([[0, 334], [100, 326], [200, 338], [300, 328], [400, 338], [500, 326], [600, 334], [600, 400], [0, 400]], [0, 30, 30, 30, 30, 30, 0, 0, 0]), fill: '#DCEFF4' }] };
  };

  D.sailboat = function () {   // the little sailboat (kept from the city set)
    var hull = R([[92, 262], [508, 262], [452, 342], [148, 342]], [12, 12, 36, 36]);
    var sail = R([[312, 96], [312, 248], [492, 248]], [10, 10, 16]), jib = R([[288, 118], [288, 248], [158, 248]], [10, 10, 16]);
    var flag = R([[306, 10], [396, 20], [378, 48], [398, 80], [306, 84]], [4, 10, 6, 10, 4]);
    var deco = [{ sh: rect(294, 4, 306, 264, 3), fill: '#D8B48A', stroke: NAVY, width: 5 },
      ring(180, 300, 13, GLASS, 4), ring(420, 300, 13, GLASS, 4)];
    deco[1].part = deco[2].part = 'boat';
    return { pieces: [
      { name: 'boat', shapes: [hull], safe: [300, 302], def: '#D9B68C' },
      { name: 'sail', shapes: [sail, jib], safe: [358, 202], def: '#F5E7CB' },
      { name: 'flag', shapes: [flag], safe: [340, 47], def: '#D2E6F4' }],
      deco: deco, under: [{ sh: R([[0, 336], [80, 330], [160, 340], [240, 330], [320, 340], [400, 330], [480, 340], [600, 332], [600, 400], [0, 400]], [0, 30, 30, 30, 30, 30, 30, 0, 0, 0]), fill: '#DCEFF4' }] };
  };

  D.fish = function () {   // a round little trout facing right: forked tail, a dorsal fin, a big eye (hops / splashes)
    var body = E(300, 206, 190, 112);
    var tail = R([[176, 206], [48, 90], [92, 206], [48, 322]], [10, 16, 10, 16]);
    var fin = R([[220, 120], [286, 34], [392, 108]], [8, 14, 8]);
    var deco = [].concat(eye(420, 180, 22, 0.3),
      [{ sh: L([[448, 238], [466, 248], [484, 236]], true), stroke: NAVY, width: 5 }, cheek(436, 222, 12),
       { sh: L([[356, 140], [338, 206], [356, 272]], true), stroke: SOFT, width: 5 },
       { sh: L([[236, 172], [248, 184], [260, 172]], true), stroke: SOFT, width: 4 }, { sh: L([[208, 236], [220, 248], [232, 236]], true), stroke: SOFT, width: 4 },
       { sh: L([[262, 264], [274, 276], [286, 264]], true), stroke: SOFT, width: 4 },
       { sh: L([[380, 116], [430, 126], [468, 150]], true), stroke: 'rgba(255,255,255,0.8)', width: 7 },
       { sh: E(530, 140, 12), fill: 'rgba(255,255,255,0.75)', stroke: 'rgba(51,64,94,0.4)', width: 3 }, { sh: E(552, 100, 8), fill: 'rgba(255,255,255,0.75)', stroke: 'rgba(51,64,94,0.4)', width: 3 }]);
    deco.forEach(function (d) { d.part = 'body'; });
    return { pieces: [
      { name: 'body', shapes: [body], safe: [300, 222], def: '#FFE3B0' },
      { name: 'tail', shapes: [tail], safe: [128, 206], def: '#F7C2B8' },
      { name: 'fin', shapes: [fin], safe: [294, 86], def: '#F7C2B8' }], deco: deco };
  };

  D.campfire = function () {   // a campfire: a big flame with a yellow heart, two crossed logs, a ring of stones (glow)
    // three flame tongues (tall left, right, small far-left) so the 5- / 6-star outlines show flame tips over the logs
    var flame = S([[250, 30], [296, 104], [322, 140], [372, 100], [414, 70], [446, 150], [454, 216], [420, 264], [300, 300], [180, 262], [138, 206], [140, 120], [190, 150], [214, 92]]);
    var core = S([[300, 128], [338, 186], [348, 232], [326, 268], [300, 276], [274, 268], [252, 232], [262, 186]]);
    function log(x0, y0, x1, y1, w) {
      var a = Math.atan2(y1 - y0, x1 - x0), s = Math.sin(a) * w / 2, c = Math.cos(a) * w / 2;
      return R([[x0 - s, y0 + c], [x0 + s, y0 - c], [x1 + s, y1 - c], [x1 - s, y1 + c]], w * 0.45);
    }
    var logs = [log(110, 270, 490, 350, 60), log(490, 270, 110, 350, 60)];
    var stones = [E(84, 346, 52, 36), E(516, 346, 52, 36), E(196, 372, 46, 24), E(404, 372, 46, 24)];
    var deco = [{ sh: E(122, 274, 18, 22, -0.2), fill: '#E8C49A', stroke: 'rgba(110,68,36,0.8)', width: 3, part: 'logs' },
      { sh: E(478, 274, 18, 22, 0.2), fill: '#E8C49A', stroke: 'rgba(110,68,36,0.8)', width: 3, part: 'logs' },
      { sh: L([[176, 318], [236, 330]], true), stroke: 'rgba(110,68,36,0.5)', width: 4, part: 'logs' },
      { sh: L([[424, 318], [364, 330]], true), stroke: 'rgba(110,68,36,0.5)', width: 4, part: 'logs' },
      { sh: L([[500, 332], [526, 326]], true), stroke: 'rgba(255,255,255,0.6)', width: 5, part: 'stones' },
      { sh: E(484, 52, 8), fill: '#FFD23F' }, { sh: E(96, 92, 6), fill: '#FFD23F' }, { sh: E(500, 128, 5), fill: '#FFB02E' }];
    deco[5].part = deco[6].part = deco[7].part = 'flame';
    return { pieces: [
      { name: 'flame', shapes: [flame], safe: [216, 190], def: '#FFE3B0' },
      { name: 'logs', shapes: logs, safe: [300, 310], def: '#D8B48A' },
      { name: 'stones', shapes: stones, safe: [84, 346], def: '#D6D2CC' },
      { name: 'core', shapes: [core], safe: [300, 226], def: '#FFF1B8' }], deco: deco };
  };

  D.balloon = function () {
    var env = S([[300, 8], [400, 28], [452, 108], [442, 190], [384, 258], [342, 292], [258, 292], [216, 258], [158, 190], [148, 108], [200, 28]]);
    var stripes = S([[300, 12], [350, 60], [364, 150], [342, 240], [300, 290], [258, 240], [236, 150], [250, 60]]);
    var basket = [rect(244, 330, 356, 394, [4, 4, 16, 16]), rect(232, 312, 368, 340, 8)];
    var deco = [line([[262, 290], [248, 318]], 5), line([[338, 290], [352, 318]], 5), line([[300, 292], [300, 316]], 4, false, SOFT),
      { sh: rect(284, 300, 316, 314, 4), fill: '#C9CDD6', stroke: NAVY, width: 4 },
      line([[268, 342], [268, 388]], 4, false, SOFT), line([[332, 342], [332, 388]], 4, false, SOFT),
      { sh: L([[178, 92], [194, 60], [222, 40]], true), stroke: 'rgba(255,255,255,0.9)', width: 7 }];
    deco.forEach(function (d, k) { d.part = k >= 4 && k < 6 ? 'basket' : 'balloon'; });
    return { pieces: [
      { name: 'balloon', shapes: [env], safe: [194, 150], def: '#F6D9C4' },
      { name: 'stripes', shapes: [stripes], safe: [300, 150], def: '#F7EBC8' },
      { name: 'basket', shapes: basket, safe: [300, 362], def: '#D8B48A' }], deco: deco };
  };

  D.kite = function () {   // a big diamond kite (room for 10 outline dots), a bowed tail to the right, the string down-left
    var kite = R([[300, 20], [470, 165], [300, 330], [130, 165]], 18);
    var tail = ribbon([[300, 318], [340, 342], [396, 350], [452, 334], [508, 340], [566, 366]], 76, 16);
    var p0 = [300, 165], p1 = [42, 384], dx = p1[0] - p0[0], dy = p1[1] - p0[1], ang = Math.atan2(dy, dx), bows = [], knots = [];
    function bowAt(t) {   // a ribbon bow: two teardrop loops across the string + a round knot
      var kx = p0[0] + dx * t, ky = p0[1] + dy * t, a = ang + Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      var loop = [[8, -9], [30, -31], [60, -37], [84, -22], [90, 0], [84, 22], [60, 37], [30, 31], [8, 9]];
      [1, -1].forEach(function (sg) {
        bows.push(S(loop.map(function (q) { var u = q[0] * sg, v = q[1]; return [kx + u * ca - v * sa, ky + u * sa + v * ca]; })));
      });
      bows.push(E(kx, ky, 15));
      knots.push([kx, ky, kx - 56 * ca, ky - 56 * sa]);
    }
    bowAt(0.43); bowAt(0.68);
    var deco = [line([[300, 26], [300, 324]], 5, false, SOFT), line([[136, 165], [464, 165]], 5, false, SOFT),
      { sh: L([p0, p1]), stroke: NAVY, width: 4 },
      { sh: E(44, 384, 16, 12), fill: '#E8D6BE', stroke: NAVY, width: 4 },
      { sh: L([[316, 100], [340, 80], [362, 78]], true), stroke: 'rgba(255,255,255,0.9)', width: 7 }];
    knots.forEach(function (k) { deco.push({ sh: E(k[0], k[1], 15), stroke: NAVY, width: 5 }); });
    deco.forEach(function (d, k) { d.part = k < 2 || k === 4 ? 'kite' : 'bows'; });
    return { pieces: [
      { name: 'kite', shapes: [kite], safe: [366, 222], def: '#F5D5DA' },
      { name: 'tail', shapes: [tail], safe: [344, 342], def: '#F7EBC8' },
      { name: 'bows', shapes: bows, safe: [f1(knots[0][2]), f1(knots[0][3])], def: '#D2E6F4' }], deco: deco };
  };

  // ---------------------------------------------------------------- desert animals (face RIGHT, chibi: big head)
  var HOOF = '#7A5536', DARK = 'rgba(70,48,36,0.85)', PINK_IN = 'rgba(242,170,180,0.8)';
  D.camel = function () {   // a camel calf: one big round hump, long legs with knobbly knees, a curved neck, a soft muzzle, a tail tuft
    var legs = [rect(86, 228, 110, 318, 10), rect(124, 232, 148, 320, 10), rect(196, 232, 220, 320, 10), rect(232, 228, 256, 318, 10)];
    var tail = ribbon([[74, 196], [60, 226], [62, 258]], 14, 10);
    var body = E(170, 212, 100, 52);
    var hump = S([[100, 188], [116, 132], [160, 104], [206, 120], [232, 180]]);
    var neck = R([[234, 200], [262, 120], [302, 130], [280, 218]], 16);
    var ears = [E(262, 68, 10, 16, -0.4)];
    var head = E(298, 102, 48, 40), snout = E(336, 122, 30, 24);
    var deco = [{ sh: E(262, 70, 5, 9, -0.4), fill: PINK_IN },
      { sh: L([[132, 146], [158, 126], [190, 128]], true), stroke: 'rgba(255,255,255,0.55)', width: 7 },
      { sh: E(62, 264, 9, 13), fill: DARK }].concat(
      eye(304, 94, 14, 0.35),
      [line([[296, 74], [292, 66]], 4), line([[308, 72], [308, 64]], 4), line([[320, 76], [324, 68]], 4),
       { sh: E(356, 114, 4, 3), fill: NAVY },
       { sh: L([[332, 136], [342, 142], [354, 134]], true), stroke: NAVY, width: 4 }, cheek(318, 126, 11),
       { sh: rect(86, 304, 110, 320, 5), fill: HOOF }, { sh: rect(124, 306, 148, 322, 5), fill: HOOF },
       { sh: rect(196, 306, 220, 322, 5), fill: HOOF }, { sh: rect(232, 304, 256, 320, 5), fill: HOOF },
       { sh: E(136, 270, 13, 8), fill: 'rgba(51,64,94,0.14)' }, { sh: E(208, 272, 13, 8), fill: 'rgba(51,64,94,0.14)' }]);
    return { pieces: [{ name: 'legs', shapes: legs, def: '#EED6AE' }, { name: 'tail', shapes: [tail], line: false },
      { name: 'hump', shapes: [hump], line: false }, { name: 'body', shapes: [body], line: false }, { name: 'neck', shapes: [neck], line: false },
      { name: 'ears', shapes: ears }, { name: 'head', shapes: [head] }, { name: 'snout', shapes: [snout], line: false }], safe: [170, 214], deco: deco };
  };

  D.fennec = function () {   // a fennec fox kit sitting: HUGE pointy ears, a bushy tail with a dark tip, a pointy muzzle, a cream chest
    var tail = S([[100, 266], [50, 256], [24, 214], [34, 172], [64, 168], [84, 210], [122, 240]]);
    var feet = [E(132, 292, 26, 12), E(190, 292, 26, 12)];
    var body = E(156, 238, 68, 56);
    var ears = [R([[140, 140], [62, 30], [184, 106]], [10, 16, 10]), R([[214, 104], [318, 36], [256, 146]], [10, 16, 10])];
    var head = E(198, 154, 68, 56), snout = E(258, 174, 32, 20);
    var deco = [{ sh: R([[146, 128], [86, 50], [178, 108]], [8, 12, 8]), fill: PINK_IN }, { sh: R([[220, 110], [298, 56], [250, 134]], [8, 12, 8]), fill: PINK_IN },
      { sh: E(40, 186, 14, 18, -0.3), fill: DARK },
      { sh: E(172, 248, 34, 34), fill: 'rgba(255,250,238,0.85)' }].concat(
      eye(182, 148, 16, 0.35), eye(232, 146, 15, 0.4),
      [{ sh: E(286, 170, 9, 7), fill: NAVY }, { sh: E(283, 167, 3, 2), fill: '#FFFFFF' },
       { sh: L([[260, 186], [270, 192], [282, 184]], true), stroke: NAVY, width: 4 }, cheek(170, 178, 12), cheek(244, 176, 10),
       { sh: L([[120, 290], [124, 280]], true), stroke: SOFT, width: 3 }, { sh: L([[198, 290], [202, 280]], true), stroke: SOFT, width: 3 }]);
    return { pieces: [{ name: 'tail', shapes: [tail], def: '#F6E2BE' }, { name: 'body', shapes: [body] }, { name: 'feet', shapes: feet },
      { name: 'ears', shapes: ears }, { name: 'head', shapes: [head] }, { name: 'snout', shapes: [snout], line: false }], safe: [158, 236], deco: deco };
  };

  D.lizard = function () {   // a little lizard sunbathing: a long curly tail, four splayed legs with round toes, a big smile, back spots
    var tail = ribbon([[100, 214], [56, 214], [30, 180], [42, 140], [80, 126]], 38, 14);
    var legs = [E(116, 238, 13, 22, 0.8), E(150, 248, 13, 20, 0.2), E(214, 248, 13, 20, -0.2), E(250, 238, 13, 22, -0.8)];
    var body = E(172, 208, 86, 54);
    var head = E(280, 182, 54, 46);
    var deco = [{ sh: E(178, 228, 62, 14), fill: 'rgba(255,255,225,0.4)' },
      { sh: E(132, 196, 11, 8), fill: 'rgba(40,90,40,0.35)' }, { sh: E(172, 188, 12, 9), fill: 'rgba(40,90,40,0.35)' }, { sh: E(212, 196, 10, 8), fill: 'rgba(40,90,40,0.35)' },
      { sh: E(46, 196, 8, 6), fill: 'rgba(40,90,40,0.35)' },
      { sh: L([[112, 182], [140, 170], [176, 166]], true), stroke: 'rgba(255,255,255,0.5)', width: 6 }].concat(
      eye(286, 176, 17, 0.3),
      [{ sh: L([[262, 212], [288, 222], [316, 210]], true), stroke: NAVY, width: 5 }, cheek(262, 202, 10),
       { sh: E(324, 186, 3, 2.5), fill: NAVY }]);
    return { pieces: [{ name: 'tail', shapes: [tail], def: '#D9E8BC' }, { name: 'legs', shapes: legs }, { name: 'body', shapes: [body], line: false },
      { name: 'head', shapes: [head] }], safe: [178, 210], deco: deco };
  };

  D.tortoise = function () {   // a tortoise: a high domed shell with plates (a darker overlay), stubby legs, a little head on a neck
    var legs = [E(104, 256, 24, 22), E(150, 264, 24, 22), E(210, 264, 24, 22), E(254, 256, 24, 22)];
    var tail = R([[66, 232], [36, 246], [64, 254]], 4);
    var neck = R([[250, 234], [282, 196], [310, 214], [278, 250]], 12);
    var shellPts = [[56, 242], [64, 178], [108, 128], [180, 110], [250, 128], [290, 180], [296, 242]];
    var shell = S(shellPts), head = E(322, 204, 36, 30);
    var PLATE = 'rgba(90,58,20,0.32)', PLINE = 'rgba(51,64,94,0.55)';
    var deco = [{ sh: S(shellPts), fill: 'rgba(130,86,30,0.32)' },
      { sh: R([[150, 140], [210, 140], [232, 182], [210, 222], [150, 222], [128, 182]], 10), fill: PLATE, stroke: PLINE, width: 4 },
      { sh: R([[82, 186], [114, 150], [118, 214], [78, 226]], 10), fill: PLATE, stroke: PLINE, width: 4 },
      { sh: R([[244, 150], [276, 188], [282, 226], [242, 214]], 10), fill: PLATE, stroke: PLINE, width: 4 },
      { sh: R([[60, 230], [294, 230], [292, 250], [60, 250]], 8), fill: 'rgba(90,58,20,0.25)', stroke: PLINE, width: 4 },
      { sh: L([[110, 146], [150, 124], [194, 118]], true), stroke: 'rgba(255,255,255,0.5)', width: 7 },
      { sh: E(322, 204, 36, 30), stroke: NAVY, width: 5 }].concat(
      eye(330, 196, 12, 0.35),
      [{ sh: L([[320, 220], [332, 226], [346, 218]], true), stroke: NAVY, width: 4 }, cheek(316, 216, 9),
       { sh: L([[96, 272], [100, 264]]), stroke: SOFT, width: 3 }, { sh: L([[112, 272], [110, 264]]), stroke: SOFT, width: 3 },
       { sh: L([[246, 272], [250, 264]]), stroke: SOFT, width: 3 }, { sh: L([[262, 272], [260, 264]]), stroke: SOFT, width: 3 }]);
    return { pieces: [{ name: 'legs', shapes: legs, def: '#E2E4BE' }, { name: 'tail', shapes: [tail], line: false }, { name: 'neck', shapes: [neck], line: false },
      { name: 'shell', shapes: [shell] }, { name: 'head', shapes: [head], line: false }], safe: [180, 178], deco: deco };
  };

  D.meerkat = function () {   // a meerkat standing up tall on its back feet: dark eye patches, paws held in front, a thin tail
    var tail = ribbon([[124, 300], [90, 298], [70, 270], [70, 230]], 20, 10);
    var feet = [E(142, 314, 24, 10), E(184, 314, 24, 10)];
    var body = S([[162, 146], [214, 170], [232, 240], [218, 302], [162, 320], [108, 302], [94, 240], [112, 170]]);
    var ears = [E(120, 84, 13, 15), E(212, 76, 13, 15)];
    var head = E(168, 106, 60, 50), snout = E(222, 124, 26, 18);
    var arms = [E(140, 212, 16, 24, 0.5), E(192, 212, 16, 24, -0.5)];
    var deco = [{ sh: E(120, 86, 6, 8), fill: DARK }, { sh: E(212, 78, 6, 8), fill: DARK },
      { sh: E(162, 258, 42, 52), fill: 'rgba(255,250,236,0.6)' },
      { sh: E(150, 104, 18, 20, 0.2), fill: DARK }, { sh: E(196, 100, 17, 19, -0.2), fill: DARK }].concat(
      eye(152, 104, 13, 0.35), eye(197, 100, 12, 0.4),
      [{ sh: E(244, 120, 8, 7), fill: NAVY }, { sh: E(242, 118, 2.5, 2), fill: '#FFFFFF' },
       { sh: L([[212, 138], [224, 144], [236, 136]], true), stroke: NAVY, width: 4 }, cheek(140, 134, 11),
       { sh: E(72, 228, 6, 9), fill: DARK },
       { sh: L([[138, 160], [126, 190]], true), stroke: 'rgba(255,255,255,0.45)', width: 6 }]);
    return { pieces: [{ name: 'tail', shapes: [tail], def: '#EFE2C8' }, { name: 'feet', shapes: feet }, { name: 'body', shapes: [body] },
      { name: 'ears', shapes: ears }, { name: 'head', shapes: [head] }, { name: 'snout', shapes: [snout], line: false },
      { name: 'arms', shapes: arms }], safe: [162, 244], deco: deco };
  };

  D.bird = function () {
    var tail = R([[76, 160], [16, 136], [22, 196], [80, 210]], [6, 14, 14, 6]);
    var tuft = [S([[150, 72], [146, 44], [162, 26], [182, 30], [172, 42], [176, 66]])];
    var body = E(160, 150, 100, 88);
    var deco = [{ sh: E(136, 176, 54, 36, -0.35), fill: 'rgba(255,255,255,0.35)', stroke: NAVY, width: 5 },
      { sh: L([[104, 176], [126, 196], [150, 202]], true), stroke: SOFT, width: 4 }].concat(
      eye(206, 122, 18, 0.3),
      [{ sh: R([[252, 134], [296, 148], [252, 164]], [6, 6, 6]), fill: '#FFC36B', stroke: NAVY, width: 4 },
       cheek(222, 160, 13),
       line([[138, 236], [134, 266]], 6), line([[178, 236], [182, 266]], 6),
       line([[118, 268], [150, 268]], 6), line([[166, 268], [198, 268]], 6)]);
    return { pieces: [{ name: 'body', shapes: [body], def: '#CFE0EE' }, { name: 'tail', shapes: [tail], line: false },
      { name: 'tuft', shapes: tuft, line: false }], safe: [170, 150], deco: deco };
  };

  D.duck = function () {
    var body = S([[26, 160], [74, 180], [150, 172], [230, 182], [284, 218], [264, 264], [180, 284], [90, 276], [44, 236]]);
    var neck = R([[198, 120], [258, 120], [268, 200], [194, 204]], 14);
    var head = E(232, 98, 60, 56);
    var deco = [{ sh: R([[278, 96], [326, 100], [334, 118], [280, 126]], [6, 12, 12, 6]), fill: '#FFC36B', stroke: NAVY, width: 4 },
      line([[284, 112], [330, 112]], 3, false, 'rgba(51,64,94,0.5)')].concat(eye(240, 86, 15, 0.3),
      [cheek(252, 118, 11),
       { sh: S([[96, 212], [150, 196], [200, 214], [160, 246], [110, 244]]), fill: 'rgba(255,255,255,0.35)', stroke: NAVY, width: 5 },
       line([[120, 226], [168, 222]], 4, true, SOFT)]);
    return { pieces: [{ name: 'body', shapes: [body], def: '#FFF0BE' }, { name: 'neck', shapes: [neck], line: false },
      { name: 'head', shapes: [head] }], safe: [150, 230], deco: deco };
  };

  D.frog = function () {
    var legs = [E(70, 254, 44, 30, -0.4), E(250, 254, 44, 30, 0.4)];
    var body = E(160, 228, 104, 58), feet = [E(118, 286, 28, 12), E(202, 286, 28, 12)];
    var head = E(160, 152, 106, 62);
    var bumps = [E(108, 100, 36), E(212, 100, 36)];
    var deco = [].concat(eye(108, 100, 22, 0.2), eye(212, 100, 22, 0.2),
      [{ sh: L([[100, 166], [160, 192], [220, 166]], true), stroke: NAVY, width: 6 },
       cheek(88, 170, 14), cheek(232, 170, 14),
       { sh: E(150, 128, 8), fill: SOFT }, { sh: E(170, 128, 8), fill: SOFT },
       { sh: E(160, 246, 50, 28), fill: 'rgba(255,255,255,0.4)' },
       { sh: E(84, 220, 8), fill: 'rgba(51,64,94,0.22)' }, { sh: E(236, 220, 8), fill: 'rgba(51,64,94,0.22)' }]);
    return { pieces: [{ name: 'legs', shapes: legs, def: '#CFE6C0' }, { name: 'body', shapes: [body] }, { name: 'feet', shapes: feet },
      { name: 'head', shapes: [head] }, { name: 'bumps', shapes: bumps }], safe: [160, 204], deco: deco };
  };



  // ---------------------------------------------------------------- figures for count / labels
  D.balloon_cart = function () {
    var box = rect(206, 296, 394, 380, 14), roof = R([[196, 304], [404, 304], [384, 282], [216, 282]], [4, 4, 8, 8]);
    var wheels = [E(240, 378, 16), E(360, 378, 16)];
    var deco = [line([[220, 312], [380, 312]], 4, false, SOFT), ring(240, 378, 6, '#C9CDD6', 3), ring(360, 378, 6, '#C9CDD6', 3)];
    return { pieces: [{ name: 'cart', shapes: [box], def: '#F6E3C4' }, { name: 'roof', shapes: [roof] }, { name: 'wheels', shapes: wheels }],
      safe: [300, 340], deco: deco };
  };
  D.flower_boxes = function () {
    var a = rect(36, 186, 564, 246, 10), b = rect(36, 330, 564, 390, 10);
    var deco = [line([[56, 208], [544, 208]], 4, false, SOFT), line([[56, 352], [544, 352]], 4, false, SOFT)];
    return { pieces: [{ name: 'box', shapes: [a, b], def: '#E3B9A0' }], safe: [300, 216], deco: deco };
  };
  D.apple_tree = function () {
    var canopy = lumpy(300, 150, 286, 146, 11, 0.07, 0.15);
    var trunk = R([[262, 396], [338, 396], [326, 280], [274, 280]], [8, 8, 4, 4]);
    var deco = [{ sh: L([[288, 316], [292, 352]], true), stroke: SOFT, width: 4 }];
    return { pieces: [{ name: 'leaves', shapes: [canopy], def: '#CFE6C0' }, { name: 'trunk', shapes: [trunk] }], safe: [300, 360], deco: deco };
  };
  D.bakery_case = function () {
    var frame = rect(24, 16, 576, 394, 18);
    var deco = [{ sh: rect(36, 172, 564, 184, 4), fill: '#E8D6BE', stroke: NAVY, width: 4 }, { sh: rect(36, 316, 564, 328, 4), fill: '#E8D6BE', stroke: NAVY, width: 4 },
      line([[40, 30], [96, 30]], 5, false, 'rgba(255,255,255,0.9)')];
    return { pieces: [{ name: 'case', shapes: [frame], def: '#F6E6CC' }], safe: [300, 362], deco: deco };
  };
  D.lamp_post = function () {
    var post = rect(290, 262, 310, 372, 6), base = rect(264, 356, 336, 394, 12);
    var lantern = rect(258, 200, 342, 272, 14), cap = R([[250, 206], [350, 206], [300, 176]], [6, 6, 8]);
    var deco = [{ sh: rect(274, 214, 326, 260, 8), fill: LIGHT, stroke: NAVY, width: 4 }, line([[300, 214], [300, 260]], 4)];
    return { pieces: [{ name: 'post', shapes: [post, base], def: '#9AA6B8' }, { name: 'lantern', shapes: [lantern] }, { name: 'cap', shapes: [cap] }],
      safe: [300, 237], deco: deco };
  };
  D.sign_rail = function () {
    var beam = rect(14, 22, 586, 92, 16), caps = [E(14, 57, 10), E(586, 57, 10)];
    var deco = [line([[34, 40], [566, 40]], 4, false, 'rgba(255,255,255,0.6)'), line([[34, 76], [566, 76]], 4, false, SOFT)];
    return { pieces: [{ name: 'beam', shapes: [beam], def: '#D8B48A' }, { name: 'caps', shapes: caps, line: false }], safe: [300, 57], deco: deco };
  };
  D.bus_stop = function () {
    var roof = R([[10, 96], [590, 96], [570, 30], [30, 30]], [8, 8, 20, 20]);
    var posts = [rect(26, 92, 52, 392, 6), rect(548, 92, 574, 392, 6)];
    var deco = [line([[40, 80], [560, 80]], 4, false, SOFT)];
    return { pieces: [{ name: 'roof', shapes: [roof], def: '#BFD7EA' }, { name: 'posts', shapes: posts }], safe: [300, 63], deco: deco };
  };
  D.facade = function () {
    var wall = rect(40, 40, 560, 392, 12), top = rect(26, 22, 574, 58, 10);
    var deco = [{ sh: rect(262, 318, 338, 392, [30, 30, 0, 0]), fill: '#E8D6BE', stroke: NAVY, width: 5 }];
    return { pieces: [{ name: 'wall', shapes: [wall], def: '#F2E2D0' }, { name: 'top', shapes: [top] }], safe: [300, 290], deco: deco };
  };

  // ---------------------------------------------------------------- design → parts
  function decoOut(list, X) {
    return list.map(function (q) {
      var sh = X ? xf(q.sh, X) : q.sh, o = { d: dOf(sh) };
      if (q.fill) o.fill = q.fill;
      if (q.stroke) { o.stroke = q.stroke; o.width = f1((q.width || 5) * (X ? Math.max(0.6, Math.min(1, X.k)) : 1)); }
      if (q.part) o.part = q.part;
      // geometry for the paint-dot clearance check (not enumerable: never serialised, never drawn)
      Object.defineProperty(o, '_g', { value: { pts: sample(sh), area: sh.t !== 'L' && !!q.fill, w: o.width || 0 }, enumerable: false });
      return o;
    });
  }
  function makePart(id, shapes, info) {
    var h = hitOfList(shapes), polys = hitPolys(h);
    var p = { id: id, d: shapes.map(dOf).join(' '), hit: h, area: Math.round(hitArea(h)), bbox: bboxOf(polys),
      cx: f1(info.safe[0]), cy: f1(info.safe[1]), role: info.role || 'part', nameKind: info.nameKind || 'part',
      nameValue: info.nameValue == null ? id : info.nameValue, def: info.def };
    if (info.vivid) p.vivid = info.vivid;   // the revealed picture's full colour (Coco's Chalk Dots); def = the pale default
    if (info.size) p.size = info.size;
    if (info.text != null) p.text = String(info.text);
    return p;
  }
  function designBox(d) {   // bbox of all pieces (picture coords)
    var polys = [];
    d.pieces.forEach(function (pc) { pc.shapes.forEach(function (s) { polys.push(sample(s)); }); });
    return bboxOf(polys);
  }
  /* The whole design as ONE paintable part (scene animals, count / label figures): union of the pieces; the outlines of
     the pieces with a line come back as deco lines so the drawing still reads (head over body, ears…). */
  function figure(d, id, X, info, decoPart) {
    var all = [], lines = [];
    d.pieces.forEach(function (pc, i) {
      var ln = pc.line == null ? i > 0 : pc.line;
      pc.shapes.forEach(function (s) { var t = xf(s, X); all.push(t); if (ln) lines.push({ sh: s, stroke: NAVY, width: Math.max(3.5, 5 * Math.min(1, X.k * 1.4)) / Math.max(0.6, Math.min(1, X.k)) }); });
    });
    var sp = d.safe || d.pieces[0].safe;
    var safe = [X.fx * (sp[0] - X.ox) * X.k + X.cx, (sp[1] - X.oy) * X.k + X.cy];
    var deco = decoOut(lines.concat(d.deco), X).map(function (q) { q.part = decoPart || id; return q; });
    var p = makePart(id, all, { safe: info.safe || safe, role: info.role, nameKind: info.nameKind, nameValue: info.nameValue, def: info.def || d.pieces[0].def, size: info.size });
    return { part: p, deco: deco };
  }
  // place a design so its bbox centre lands on (cx, cy) and it fits w × h
  function fitX(d, cx, cy, w, h, fx) {
    var b = designBox(d), k = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1]));
    return { fx: fx || 1, ox: (b[0] + b[2]) / 2, oy: (b[1] + b[3]) / 2, k: k, cx: cx, cy: cy };
  }

  // ================================================================ shapes
  function shapeGeo(shape, cx, cy, r) {
    function P(list, rad) { return R(list.map(function (q) { return [cx + q[0] * r, cy + q[1] * r]; }), rad); }
    switch (shape) {
      case 'circle': return E(cx, cy, r);
      case 'square': return P([[-0.82, -0.82], [0.82, -0.82], [0.82, 0.82], [-0.82, 0.82]], r * 0.2);
      case 'rect': return P([[-1.02, -0.66], [1.02, -0.66], [1.02, 0.66], [-1.02, 0.66]], r * 0.18);
      case 'oval': return E(cx, cy, r * 1.06, r * 0.72);
      case 'diamond': return P([[0, -1.1], [0.82, 0], [0, 1.1], [-0.82, 0]], r * 0.16);
      case 'triangle': return P([[0, -1.04], [1.0, 0.68], [-1.0, 0.68]], r * 0.2);
      case 'star': return starR(cx, cy + r * 0.06, r * 1.1, r * 0.54, r * 0.12, r * 0.05);
      case 'heart': return S([[0, 0.98], [-0.5, 0.52], [-0.96, 0.02], [-0.92, -0.56], [-0.5, -0.86], [0, -0.52], [0.5, -0.86], [0.92, -0.56], [0.96, 0.02], [0.5, 0.52]]
        .map(function (q) { return [cx + q[0] * r, cy + q[1] * r]; }));
      default: return E(cx, cy, r);
    }
  }
  function shapeSafe(shape, cx, cy, r) {   // the centre of the biggest inscribed circle
    if (shape === 'triangle') return [cx, cy + r * 0.1];
    if (shape === 'heart') return [cx, cy + r * 0.02];
    if (shape === 'star') return [cx, cy + r * 0.06];
    return [cx, cy];
  }
  function shapeD(shape, cx, cy, r) { return dOf(shapeGeo(shape, cx || 0, cy || 0, r || 50)); }

  // ================================================================ templates
  var TEMPLATES = {}, ORDER = { parts: [], shapes: [], count: [], scene: [], labels: [] };
  function tpl(t) { TEMPLATES[t.id] = t; ORDER[t.kind].push(t.id); }

  // ---- parts: one design → its named pieces (3–4 parts each) + a connect-the-dots outline (Coco's Chalk Dots)
  /* OUTLINE[id] = the picture's outer silhouette as a clockwise (on screen) list of 10–14 vertices in picture px, first
     vertex top-left-ish; inside [40, 560] × [40, 360], every pair ≥ 96 px apart, simple, every vertex within 30 px of the
     silhouette (validate). NAME[id] = the voice key (i18n `pic.<name>`). */
  var NAME = {};   // every oasis picture's voice key is its id (i18n `pic.<id>`)
  var OUTLINE = {
    // warm-ups: their 3-dot simplification is the thing (a tent / a pyramid / a pennant / a watermelon slice ▽)
    tent:      [[300, 100], [370, 171], [439, 243], [530, 336], [400, 336], [300, 336], [200, 336], [70, 336], [161, 243], [230, 171]],
    pyramid:   [[300, 54], [383, 149], [465, 245], [548, 340], [424, 340], [300, 340], [176, 340], [52, 340], [135, 245], [217, 149]],
    watermelon: [[40, 70], [170, 70], [300, 70], [430, 70], [560, 70], [525, 212], [430, 316], [300, 354], [170, 316], [75, 212]],
    pennant:   [[100, 48], [201, 79], [300, 110], [398, 140], [556, 189], [398, 238], [300, 268], [201, 299], [100, 330], [100, 189]],
    jeep:      [[40, 190], [170, 160], [320, 160], [424, 108], [450, 210], [556, 262], [448, 356], [307, 296], [166, 356], [60, 300]],
    well:      [[110, 118], [205, 80], [300, 40], [395, 80], [490, 118], [446, 244], [444, 352], [300, 360], [156, 352], [154, 244]],
    canoe:     [[44, 168], [180, 200], [300, 206], [420, 200], [556, 168], [496, 280], [400, 330], [300, 344], [200, 330], [104, 280]],
    hat:       [[44, 282], [184, 200], [236, 104], [364, 104], [416, 200], [556, 282], [456, 312], [350, 318], [250, 318], [144, 312]],
    carpet:    [[110, 90], [215, 98], [320, 105], [425, 112], [530, 120], [500, 225], [470, 330], [365, 322], [260, 315], [155, 308], [50, 300], [80, 195]],
    sailboat:  [[300, 44], [395, 70], [402, 172], [500, 256], [440, 340], [300, 342], [160, 340], [100, 262], [190, 215], [265, 141]],
    balloon:   [[245, 42], [355, 42], [442, 92], [448, 190], [375, 265], [356, 360], [244, 360], [225, 265], [152, 190], [158, 92]],
    kite:      [[300, 42], [385, 103], [470, 165], [385, 248], [560, 360], [440, 348], [300, 330], [215, 248], [130, 165], [215, 103]],
    lantern:   [[300, 40], [382, 92], [444, 170], [450, 270], [400, 360], [300, 360], [200, 360], [150, 270], [156, 170], [218, 92]],
    cactus:    [[132, 84], [200, 196], [300, 40], [390, 138], [468, 52], [500, 160], [424, 300], [300, 360], [176, 300], [100, 236]],
    fish:      [[52, 92], [190, 120], [286, 56], [392, 108], [490, 206], [400, 300], [290, 318], [180, 292], [52, 320], [110, 206]],
    palm:      [[100, 150], [214, 44], [330, 40], [456, 50], [526, 176], [316, 240], [520, 330], [300, 360], [80, 330], [226, 290]],
    campfire:  [[250, 40], [322, 160], [414, 76], [470, 200], [556, 340], [420, 360], [300, 336], [180, 360], [44, 340], [110, 230], [140, 124]],
    jug:       [[222, 54], [358, 54], [348, 156], [476, 124], [472, 236], [420, 340], [290, 360], [160, 340], [120, 250], [236, 156]]
  };
  /* VIVID[id][part] = the revealed picture's full colour on the deep-teal tile wall: cheerful, saturated, harmonious with the
     game's answer palette (red #E84A4A, blue #3C8DE8, yellow #FFD23F, green #4CC26B, orange #FF9A2E, pink #FF8FC0). */
  var VIVID = {
    tent: { canvas: '#FFF1DA', door: '#FFD45C', flag: '#E8574A' },
    pyramid: { blocks: '#E9B65E', top: '#FFD23F', sand: '#F7DC9A' },
    pennant: { flag: '#E84A4A', stripe: '#FFF1D0', badge: '#FFD23F' },
    watermelon: { rind: '#3FAE62', stripe: '#E6F7C8', flesh: '#FF5470' },
    jeep: { body: '#EE6A45', glass: '#CDEFF7', wheels: '#A3A9B6', spare: '#A3A9B6' },
    well: { wall: '#BFB6AA', roof: '#D9774A', bucket: '#4FA3E8' },
    canoe: { boat: '#E8574A', paddle: '#E0A85E', tips: '#FFF1D0' },
    sailboat: { boat: '#E84A4A', sail: '#FFF8EC', flag: '#3C8DE8' },
    balloon: { balloon: '#FF5F7E', stripes: '#FFD23F', basket: '#C08A4E' },
    kite: { kite: '#3C8DE8', tail: '#FFD23F', bows: '#FF6FA5' },
    lantern: { glass: '#FFE58A', cap: '#E0A33A', base: '#E0A33A', flame: '#FF8A2E' },
    cactus: { stem: '#4DB86A', arms: '#3FA65E', pot: '#D9774A', flower: '#FF7FB4' },
    fish: { body: '#FFB23F', tail: '#FF6F61', fin: '#FF6F61' },
    palm: { leaves: '#3FAE62', trunk: '#B97A48', dates: '#E8782E', sand: '#F7DC9A' },
    campfire: { flame: '#FF8A2E', core: '#FFE066', logs: '#A86B3C', stones: '#9AA0AE' },
    jug: { body: '#D9774A', neck: '#C8653A', handle: '#C8653A' },
    hat: { brim: '#E8C170', crown: '#E0B45E', band: '#5E9C96' },
    carpet: { rug: '#C8463E', stripes: '#FFD23F', pattern: '#3C8DE8' }
  };
  /* MIN_DOTS[id] (advisory, from the contact sheet docs/art/outlines_parts.png): the smallest N whose simplified outline
     still reads as the thing. Content may prefer templates with minDots ≤ N for small N (warm-up, age 3). */
  var WARM_UP = ['tent', 'pyramid', 'pennant', 'watermelon'];   // the 3-dot warm-up rounds (content.js)
  /* kite 4: at 3 dots it is the same triangle as the tent / pyramid. campfire 5: the 5-dot outline is two flame tongues (an M)
     over the log base. lantern 7: 7 shows the finial, the wide glowing body and the narrower foot. */
  var MIN_DOTS = { tent: 3, pyramid: 3, pennant: 3, watermelon: 3, jeep: 6, well: 5, canoe: 4, sailboat: 4, balloon: 5, kite: 4,
    lantern: 7, cactus: 6, fish: 6, palm: 8, campfire: 5, jug: 6, hat: 4, carpet: 4 };
  /* ALIVE kinds (DESIGN §00): tent / pyramid / well / cactus / palm / campfire / jug glow, pennant / kite fly-float, watermelon / fish
     hop, jeep drives, canoe / sailboat / balloon / lantern float. */
  [['tent', 'glow'], ['pyramid', 'glow'], ['pennant', 'fly'], ['watermelon', 'hop'], ['jeep', 'drive'], ['well', 'glow'], ['canoe', 'float'],
   ['sailboat', 'float'], ['balloon', 'float'], ['kite', 'float'], ['lantern', 'float'], ['cactus', 'glow'], ['fish', 'hop'],
   ['palm', 'glow'], ['campfire', 'glow'], ['jug', 'glow'], ['hat', 'fly'], ['carpet', 'fly']]
    .forEach(function (q) {
      tpl({ id: q[0], kind: 'parts', alive: q[1], name: NAME[q[0]] || q[0], outline: OUTLINE[q[0]], minDots: MIN_DOTS[q[0]], warmUp: WARM_UP.indexOf(q[0]) >= 0, make: function () {
        var d = D[q[0]](), V = VIVID[q[0]] || {};
        return { parts: d.pieces.map(function (pc) { return makePart(pc.name, pc.shapes, { safe: pc.safe, def: pc.def, vivid: V[pc.name] }); }),
          deco: decoOut(d.deco), under: decoOut(d.under || []) };
      } });
    });

  // ---- shapes: a body with shape slots. slots[n] = [[cx, cy, r]…]
  function shapesTpl(id, alive, body, slots, def, onBody) {
    tpl({ id: id, kind: 'shapes', alive: alive, maxSlots: Math.max.apply(null, Object.keys(slots).map(Number)), slots: slots, make: function (opt) {
      var list = (opt && opt.shapes) || SHAPES.slice(0, 3), set = slots[list.length];
      if (!set) throw new Error('pictures: ' + id + ' has no layout for ' + list.length + ' shapes');
      var b = body(), parts = [b.part], deco = b.deco.slice();
      list.forEach(function (sh, i) {
        if (SHAPES.indexOf(sh) < 0) throw new Error('pictures: unknown shape ' + sh);
        var s = set[i], g = shapeGeo(sh, s[0], s[1], s[2]);
        parts.push(makePart('s' + i, [g], { safe: shapeSafe(sh, s[0], s[1], s[2]), role: 'shape', nameKind: 'shape', nameValue: sh, def: def }));
        if (b.slotDeco) deco = deco.concat(b.slotDeco(s, i));
      });
      return { parts: parts, deco: deco, under: b.under || [], onBody: onBody };
    } });
  }
  shapesTpl('apartment', 'glow', function () {
    var body = [rect(110, 44, 490, 386, 10), rect(96, 24, 504, 56, 8)];
    return { part: makePart('body', body, { safe: [140, 346], nameKind: 'thing', nameValue: 'building', def: '#F2E2D0' }),
      deco: decoOut([{ sh: rect(270, 338, 330, 386, [24, 24, 0, 0]), fill: '#E8D6BE', stroke: NAVY, width: 5, part: 'body' },
        { sh: L([[112, 60], [488, 60]]), stroke: SOFT, width: 4, part: 'body' }]),
      under: decoOut([ground(380, '#E9E2D6')]) };
  }, { 1: [[300, 190, 72]], 2: [[206, 190, 64], [394, 190, 64]], 3: [[200, 136, 56], [400, 136, 56], [300, 266, 56]],
       4: [[206, 130, 54], [394, 130, 54], [206, 262, 54], [394, 262, 54]],
       5: [[184, 128, 48], [300, 128, 48], [416, 128, 48], [226, 254, 48], [374, 254, 48]] }, CREAMY, true);
  shapesTpl('bus_windows', 'drive', function () {
    var body = [R([[28, 104], [572, 104], [572, 326], [28, 326]], [40, 40, 24, 24])];
    return { part: makePart('body', body, { safe: [64, 276], nameKind: 'thing', nameValue: 'bus', def: '#F3D9A4' }),
      deco: decoOut([{ sh: E(140, 328, 40), fill: '#6B7180', stroke: NAVY, width: 5, part: 'body' }, { sh: E(140, 328, 16), fill: '#C9CDD6', stroke: NAVY, width: 4, part: 'body' },
        { sh: E(460, 328, 40), fill: '#6B7180', stroke: NAVY, width: 5, part: 'body' }, { sh: E(460, 328, 16), fill: '#C9CDD6', stroke: NAVY, width: 4, part: 'body' },
        { sh: E(558, 290, 9), fill: LIGHT, stroke: NAVY, width: 4, part: 'body' }, { sh: L([[40, 280], [560, 280]]), stroke: SOFT, width: 4, part: 'body' }]),
      under: decoOut([shadow(300, 372, 270)]) };
  }, { 1: [[300, 194, 66]], 2: [[200, 194, 62], [400, 194, 62]], 3: [[150, 196, 56], [300, 196, 56], [450, 196, 56]],
       4: [[110, 198, 50], [236, 198, 50], [364, 198, 50], [490, 198, 50]] }, GLASS, true);
  shapesTpl('shop_signs', 'glow', function () {
    var body = [rect(40, 24, 560, 384, 12)];
    return { part: makePart('body', body, { safe: [300, 256], nameKind: 'thing', nameValue: 'shop', def: '#F2E2D0' }),
      deco: decoOut([{ sh: rect(64, 270, 254, 384, [10, 10, 0, 0]), fill: GLASS, stroke: NAVY, width: 5, part: 'body' },
        { sh: rect(282, 262, 366, 384, [10, 10, 0, 0]), fill: '#E8D6BE', stroke: NAVY, width: 5, part: 'body' },
        { sh: rect(394, 270, 536, 384, [10, 10, 0, 0]), fill: GLASS, stroke: NAVY, width: 5, part: 'body' },
        { sh: L([[90, 330], [130, 290]]), stroke: 'rgba(255,255,255,0.95)', width: 6, part: 'body' },
        { sh: L([[420, 330], [460, 290]]), stroke: 'rgba(255,255,255,0.95)', width: 6, part: 'body' }]),
      under: decoOut([ground(378, '#E9E2D6')]) };
  }, { 1: [[300, 140, 72]], 2: [[190, 140, 64], [410, 140, 64]], 3: [[150, 140, 56], [300, 140, 56], [450, 140, 56]],
       4: [[112, 140, 52], [236, 140, 52], [364, 140, 52], [488, 140, 52]] }, CREAMY, true);
  shapesTpl('bakery', 'glow', function () {
    var body = [rect(70, 150, 530, 392, 8), R([[40, 168], [560, 168], [300, 22]], [10, 10, 20])];
    return { part: makePart('body', body, { safe: [100, 344], nameKind: 'thing', nameValue: 'bakery', def: '#F6E6CC' }),
      deco: decoOut([{ sh: R([[420, 92], [420, 40], [462, 40], [462, 116]], [0, 4, 4, 0]), fill: '#D9B7A4', stroke: NAVY, width: 5, part: 'body' },
        { sh: L([[72, 168], [528, 168]]), stroke: SOFT, width: 4, part: 'body' }]),
      under: decoOut([ground(386, '#E9E2D6')]) };
  }, { 1: [[300, 262, 72]], 2: [[190, 262, 62], [410, 262, 62]], 3: [[300, 112, 48], [180, 270, 58], [420, 270, 58]],
       4: [[300, 112, 48], [160, 250, 52], [300, 270, 52], [440, 250, 52]],
       5: [[300, 110, 48], [160, 222, 48], [440, 222, 48], [230, 330, 48], [370, 330, 48]] }, CREAMY, true);

  // ---- count: a figure + n spots in spot areas, laid out from the seed
  function rngOf(seed) {
    var h = 2166136261, s = String(seed == null ? 1 : seed);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = h >>> 0;
    return function () {   // mulberry32
      a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function spotCells(areas, r, ext) {
    var cells = [], c = 2 * r * ext + 14;
    areas.forEach(function (a) {
      var cols = Math.floor(a[2] / c), rows = Math.floor(a[3] / c);
      if (cols < 1 || rows < 1) return;
      var cw = a[2] / cols, ch = a[3] / rows;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) cells.push([a[0] + x * cw, a[1] + y * ch, cw, ch]);
    });
    return cells;
  }
  /* spot looks: shape(x, y, r) → geometry inside the hit circle r; deco(x, y, r) → details; under(x, y, r) → strings
     drawn beneath everything; ext = how far the look reaches past r (cell spacing). */
  var SPOTS = {
    balloon: { ext: 1.16, shape: function (x, y, r) { return E(x, y, r, r * 1.1); },
      deco: function (x, y, r) { return [shine(x, y, r), { sh: R([[x - r * 0.18, y + r * 1.24], [x + r * 0.18, y + r * 1.24], [x, y + r * 1.06]], 3), fill: NAVY }]; },
      under: function (x, y, r, to) { return [{ sh: ribbon([[x, y + r * 1.2], [(x + to[0]) / 2 + (x < to[0] ? 8 : -8), (y + r * 1.2 + to[1]) / 2], to], 3, 3), fill: NAVY }]; } },
    flower: { ext: 1.0, shape: function (x, y, r) { return flowerSh(x, y, r, 6); },
      deco: function (x, y, r) { return [{ sh: E(x, y, r * 0.3), fill: LIGHT, stroke: NAVY, width: 3 }]; },
      under: function (x, y, r, to) { return [{ sh: rect(x - 3, y + r * 0.6, x + 3, to[1], 2), fill: '#8FB98A' }, { sh: E(x + r * 0.35, (y + r + to[1]) / 2, r * 0.3, r * 0.14, -0.5), fill: '#A8CFA0' }]; } },
    apple: { ext: 1.1, shape: function (x, y, r) { return S([[x, y - r * 0.68], [x + r * 0.5, y - r * 0.94], [x + r * 0.96, y - r * 0.5], [x + r * 0.96, y + r * 0.3], [x + r * 0.56, y + r * 0.9], [x, y + r * 0.84], [x - r * 0.56, y + r * 0.9], [x - r * 0.96, y + r * 0.3], [x - r * 0.96, y - r * 0.5], [x - r * 0.5, y - r * 0.94]]); },
      deco: function (x, y, r) { return [shine(x, y + r * 0.1, r * 0.9), line([[x, y - r * 0.66], [x + r * 0.08, y - r * 1.06]], 5), { sh: E(x + r * 0.34, y - r * 0.96, r * 0.26, r * 0.12, -0.4), fill: '#A8CFA0', stroke: NAVY, width: 3 }]; } },
    bun: { ext: 1.0, shape: function (x, y, r) { return S([[x - r, y + r * 0.56], [x - r * 0.96, y - r * 0.12], [x - r * 0.62, y - r * 0.7], [x, y - r * 0.9], [x + r * 0.62, y - r * 0.7], [x + r * 0.96, y - r * 0.12], [x + r, y + r * 0.56], [x, y + r * 0.72]]); },
      deco: function (x, y, r) { return [line([[x - r * 0.5, y - r * 0.2], [x - r * 0.2, y - r * 0.5]], 4, false, SOFT), line([[x - r * 0.1, y - r * 0.14], [x + r * 0.22, y - r * 0.46]], 4, false, SOFT), line([[x + r * 0.32, y - r * 0.06], [x + r * 0.6, y - r * 0.36]], 4, false, SOFT)]; } }
  };
  function countTpl(id, alive, spotName, fig, areas, def, to) {
    var look = SPOTS[spotName], ext = look.ext;
    tpl({ id: id, kind: 'count', alive: alive, spotName: spotName, maxN: 12, make: function (opt) {
      var n = (opt && opt.n) | 0, rnd = rngOf(opt && opt.seed);
      if (n < 1 || n > 12) throw new Error('pictures: count n must be 1..12');
      var r = n <= 5 ? 38 : n <= 8 ? 34 : 31, cells = spotCells(areas, r, ext);
      while (cells.length < n && r > 30) { r--; cells = spotCells(areas, r, ext); }
      if (cells.length < n) throw new Error('pictures: ' + id + ' cannot fit ' + n + ' spots');
      for (var i = cells.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = cells[i]; cells[i] = cells[j]; cells[j] = t; }
      var pick = cells.slice(0, n).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var f = fig(), parts = [f.part], deco = f.deco.slice(), under = (f.under || []).slice();
      pick.forEach(function (c, k) {
        var mx = r * ext + 7, my = r * ext + 7, x = c[0] + mx + rnd() * Math.max(0, c[2] - 2 * mx), y = c[1] + my + rnd() * Math.max(0, c[3] - 2 * my);
        var sid = 'spot' + k, p = makePart(sid, [look.shape(x, y, r)], { safe: [x, y], role: 'spot', nameKind: 'spot', nameValue: spotName, def: def });
        p.hit = { type: 'ellipse', cx: f1(x), cy: f1(y), rx: f1(r), ry: f1(r) };
        parts.push(p);
        deco = deco.concat(decoOut(look.deco(x, y, r)).map(function (q) { q.part = sid; return q; }));
        if (look.under) under = under.concat(decoOut(look.under(x, y, r, to ? to(x, y, r, c) : [x, y + r])));
      });
      return { parts: parts, deco: deco, under: under };
    } });
  }
  function designFig(name, id, box, extra) {
    return function () {
      var d = D[name](), X = fitX(d, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2, box[2] - box[0], box[3] - box[1], box[4]);
      var f = figure(d, id, X, { nameKind: 'thing', nameValue: name });
      if (extra) f.under = extra;
      return f;
    };
  }
  function placed(name, id) {   // a figure drawn exactly where it was authored
    return function () { return figure(D[name](), id, { fx: 1, ox: 0, oy: 0, k: 1, cx: 0, cy: 0 }, { nameKind: 'thing', nameValue: name }); };
  }
  countTpl('balloon_seller', 'float', 'balloon', placed('balloon_cart', 'cart'), [[16, 6, 568, 250]], '#FBE4CC', function () { return [300, 284]; });
  countTpl('flower_boxes', 'glow', 'flower', function () {
    var f = placed('flower_boxes', 'boxes')();
    f.under = decoOut([{ sh: rect(0, 0, 600, 400, 0), fill: '#F3E6DA' },
      { sh: rect(90, 20, 250, 176, 12), fill: '#E3EEF4' }, { sh: rect(350, 20, 510, 176, 12), fill: '#E3EEF4' },
      { sh: rect(90, 252, 250, 324, 12), fill: '#E3EEF4' }, { sh: rect(350, 252, 510, 324, 12), fill: '#E3EEF4' }]);
    return f;
  }, [[40, 96, 520, 88], [40, 250, 520, 78]], '#FCE3EC', function (x, y, r, c) { return [x, c[1] + c[3] < 200 ? 190 : 334]; });
  countTpl('apple_tree', 'glow', 'apple', placed('apple_tree', 'tree'), [[60, 30, 480, 236]], '#FBE0D8');
  countTpl('bakery_buns', 'glow', 'bun', placed('bakery_case', 'case'), [[40, 28, 520, 142], [40, 188, 520, 126]], '#F6E1B8');

  // ---- scene: up to 4 city animals on a backdrop. slots[n] = [[cx, cy, fitW, fitH, facing]…]
  /* How the finished scene comes alive follows the animals in it (a strict majority of birds flies away, else they hop). */
  var ANIMAL_ALIVE = { bird: 'fly' };
  function aliveOf(animals) {
    var fly = 0;
    animals.forEach(function (a) { if (ANIMAL_ALIVE[a] === 'fly') fly++; });
    return fly * 2 > animals.length ? 'fly' : 'hop';
  }
  function sceneTpl(id, under, slots) {
    tpl({ id: id, kind: 'scene', alive: 'hop', maxSlots: 4, slots: slots, make: function (opt) {
      var an = (opt && opt.animals) || OASIS_ANIMALS.slice(0, 2), sizes = opt && opt.sizes, set = slots[an.length];
      if (!set) throw new Error('pictures: ' + id + ' has no layout for ' + an.length + ' animals');
      if (sizes && sizes.length !== an.length) throw new Error('pictures: sizes must match animals');
      var parts = [], deco = [];
      an.forEach(function (a, i) {
        if (!D[a] || OASIS_ANIMALS.indexOf(a) < 0) throw new Error('pictures: unknown animal ' + a);
        var s = set[i], k = sizes ? (sizes[i] === 'big' ? 1.18 : 0.73) : 1, d = D[a]();
        var X = fitX(d, s[0], s[1], s[2] * k, s[3] * k, s[4]);
        if (sizes) X.cy = s[1] + s[3] * (1 - k) / 2;   // big and small stand on the same line
        var f = figure(d, 'a' + i, X, { role: 'animal', nameKind: 'animal', nameValue: a, size: sizes ? sizes[i] : null });
        parts.push(f.part); deco = deco.concat(f.deco);
      });
      return { parts: parts, deco: deco, under: decoOut(under), alive: aliveOf(an) };
    } });
  }
  var GRASS = '#E4EED8', PAVE = '#ECE6DC', WOOD = '#EAD9C4', WOOD_DK = '#D9C3A8', WATER = '#DCEFF4', REED = '#D5E6D0';
  var SL = {   // shared slot layouts
    a: { 1: [[300, 200, 420, 300, 1]], 2: [[170, 210, 240, 220, 1], [434, 210, 240, 220, -1]],
         3: [[110, 256, 180, 150, 1], [300, 136, 180, 150, 1], [490, 256, 180, 150, -1]],
         4: [[150, 110, 210, 150, 1], [450, 110, 210, 150, -1], [160, 296, 210, 150, 1], [440, 296, 210, 150, -1]] },
    b: { 1: [[300, 200, 420, 300, -1]], 2: [[176, 206, 240, 220, 1], [428, 206, 240, 220, -1]],
         3: [[130, 136, 180, 150, 1], [470, 136, 180, 150, -1], [300, 290, 180, 150, 1]],
         4: [[156, 108, 210, 150, 1], [444, 112, 210, 150, -1], [156, 294, 210, 150, -1], [444, 296, 210, 150, 1]] }
  };
  sceneTpl('park_bench', [{ sh: rect(0, 330, 600, 400, 0), fill: GRASS },
    { sh: rect(70, 186, 530, 210, 8), fill: WOOD_DK }, { sh: rect(70, 222, 530, 246, 8), fill: WOOD_DK },
    { sh: rect(54, 270, 546, 298, 8), fill: WOOD }, { sh: rect(96, 186, 116, 360, 4), fill: WOOD_DK }, { sh: rect(484, 186, 504, 360, 4), fill: WOOD_DK },
    { sh: E(40, 340, 46, 30), fill: '#D5E6CC' }, { sh: E(566, 336, 40, 26), fill: '#D5E6CC' }], SL.a);
  sceneTpl('street_corner', [{ sh: rect(0, 318, 600, 400, 0), fill: PAVE }, { sh: rect(0, 318, 600, 330, 0), fill: '#DDD5C8' },
    { sh: rect(0, 384, 600, 400, 0), fill: '#D6D3D8' },
    { sh: rect(20, 250, 70, 330, 12), fill: '#F2D6CC' }, { sh: E(45, 248, 30, 16), fill: '#F2D6CC' }, { sh: rect(10, 274, 80, 290, 6), fill: '#EBC9BD' },
    { sh: rect(552, 60, 566, 330, 4), fill: '#DCDDE3' }, { sh: E(559, 52, 24, 18), fill: '#FFF1C8' }], SL.b);
  sceneTpl('park_pond', [{ sh: rect(0, 250, 600, 400, 0), fill: GRASS }, { sh: E(300, 330, 290, 66), fill: WATER },
    { sh: E(470, 346, 40, 12), fill: '#C9E2C9' }, { sh: E(140, 352, 34, 10), fill: '#C9E2C9' },
    { sh: ribbon([[18, 330], [26, 280], [16, 220]], 14, 8), fill: REED }, { sh: ribbon([[40, 330], [36, 290], [48, 240]], 12, 8), fill: REED },
    { sh: ribbon([[580, 330], [572, 276], [584, 224]], 14, 8), fill: REED }, { sh: ribbon([[560, 330], [566, 290], [552, 248]], 12, 8), fill: REED }], SL.a);
  (function () {
    var fence = [{ sh: rect(0, 320, 600, 400, 0), fill: GRASS }, { sh: rect(0, 196, 600, 214, 4), fill: WOOD_DK }, { sh: rect(0, 280, 600, 298, 4), fill: WOOD_DK }];
    for (var x = 12; x < 600; x += 66) fence.push({ sh: R([[x, 330], [x + 40, 330], [x + 40, 170], [x + 20, 148], [x, 170]], [4, 4, 4, 8, 4]), fill: WOOD });
    fence.push({ sh: E(70, 340, 16), fill: '#F7DDE6' }, { sh: E(530, 344, 16), fill: '#FBEFC8' }, { sh: E(300, 352, 14), fill: '#E6DFF5' });
    sceneTpl('garden_fence', fence, SL.b);
  })();

  // ---- labels: big round signs / balloons / lanterns with text. pos[n] = [[cx, cy, r]…]
  function labelsTpl(id, alive, fig, pos, def, trail, under) {
    tpl({ id: id, kind: 'labels', alive: alive, make: function (opt) {
      var labels = (opt && opt.labels) || ['A', 'B', 'C'], set = pos[labels.length], kind = (opt && opt.kind) || 'letter';
      if (!set) throw new Error('pictures: ' + id + ' has no layout for ' + labels.length + ' labels');
      var f = fig(), parts = [f.part], deco = f.deco.slice(), und = (f.under || []).slice();
      labels.forEach(function (t, i) {
        var s = set[i], v = kind === 'number' && /^-?\d+$/.test(String(t)) ? Number(t) : String(t);
        parts.push(makePart('l' + i, [E(s[0], s[1], s[2])], { safe: [s[0], s[1]], role: 'label', nameKind: kind, nameValue: v, def: def, text: t }));
        deco = deco.concat(decoOut([shine(s[0], s[1], s[2])]).map(function (q) { q.part = 'l' + i; return q; }));
        if (trail) deco = deco.concat(trail(s, i).map(function (q) { q.part = 'l' + i; return q; }));
        if (under) und = und.concat(under(s, i));
      });
      return { parts: parts, deco: deco, under: und };
    } });
  }
  labelsTpl('lamp_balloons', 'float', placed('lamp_post', 'lamp'), {
    2: [[190, 120, 64], [410, 120, 64]], 3: [[160, 130, 62], [300, 84, 62], [440, 130, 62]],
    4: [[110, 150, 56], [236, 84, 56], [364, 84, 56], [490, 150, 56]],
    5: [[86, 214, 54], [168, 90, 54], [300, 66, 54], [432, 90, 54], [514, 214, 54]] }, '#FBE4CC',
    function (s) { return decoOut([{ sh: R([[s[0] - 8, s[1] + s[2] + 10], [s[0] + 8, s[1] + s[2] + 10], [s[0], s[1] + s[2] - 2]], 3), fill: NAVY }]); },
    function (s) { return decoOut([{ sh: ribbon([[s[0], s[1] + s[2] + 6], [(s[0] + 300) / 2 + (s[0] < 300 ? 10 : s[0] > 300 ? -10 : 0), (s[1] + s[2] + 196) / 2], [300, 196]], 3, 3), fill: NAVY }]); });
  labelsTpl('shop_signs_round', 'glow', placed('sign_rail', 'rail'), {
    2: [[190, 222, 70], [410, 222, 70]], 3: [[120, 230, 64], [300, 240, 64], [480, 230, 64]],
    4: [[86, 222, 58], [228, 262, 58], [372, 262, 58], [514, 222, 58]],
    5: [[72, 196, 54], [186, 290, 54], [300, 196, 54], [414, 290, 54], [528, 196, 54]] }, '#F6E6CC',
    function (s) { return decoOut([line([[s[0] - s[2] * 0.42, 92], [s[0] - s[2] * 0.42, s[1] - s[2] * 0.9]], 4), line([[s[0] + s[2] * 0.42, 92], [s[0] + s[2] * 0.42, s[1] - s[2] * 0.9]], 4)]); });
  labelsTpl('bus_stop_lanterns', 'glow', placed('bus_stop', 'stop'), {
    2: [[200, 214, 68], [400, 214, 68]], 3: [[146, 220, 62], [300, 250, 62], [454, 220, 62]],
    4: [[124, 204, 56], [246, 270, 56], [368, 204, 56], [478, 290, 56]],
    5: [[110, 190, 54], [204, 300, 54], [300, 190, 54], [396, 300, 54], [490, 190, 54]] }, '#FFF1C8',
    function (s) { return decoOut([line([[s[0], 96], [s[0], s[1] - s[2]]], 4), { sh: rect(s[0] - 14, s[1] - s[2] - 8, s[0] + 14, s[1] - s[2] + 6, 4), fill: '#C9CDD6', stroke: NAVY, width: 3 }]); });
  labelsTpl('window_letters', 'glow', placed('facade', 'facade'), {
    2: [[190, 170, 70], [410, 170, 70]], 3: [[140, 160, 64], [300, 160, 64], [460, 160, 64]],
    4: [[160, 140, 58], [440, 140, 58], [160, 280, 58], [440, 280, 58]],
    5: [[140, 140, 54], [300, 140, 54], [460, 140, 54], [160, 270, 54], [440, 270, 54]] }, GLASS,
    function (s) { return decoOut([{ sh: rect(s[0] - s[2] * 0.9, s[1] + s[2] + 2, s[0] + s[2] * 0.9, s[1] + s[2] + 14, 5), fill: '#E8D6BE', stroke: NAVY, width: 4 }]); });

  // ================================================================ build / validate
  function build(id, opt) {
    var t = TEMPLATES[id];
    if (!t) throw new Error('pictures: unknown template ' + id);
    var o = t.make(opt || {});
    var parts = o.parts.slice().sort(function (a, b) { return b.area - a.area; });
    var pic = { id: id, kind: t.kind, alive: o.alive || t.alive, w: W, h: H, parts: parts, deco: o.deco || [], under: o.under || [] };
    if (t.spotName) pic.spotName = t.spotName;
    if (o.onBody) pic.onBody = true;
    if (t.name) pic.name = t.name;
    if (t.outline) pic.outline = t.outline.map(function (q) { return [q[0], q[1]]; });
    return pic;
  }
  function list(kind) { return kind ? (ORDER[kind] || []).slice() : Object.keys(TEMPLATES); }

  function polysOverlap(A, B) {
    for (var i = 0; i < A.length; i++) for (var j = 0; j < B.length; j++) {
      var a = A[i], b = B[j], ba = bboxOf([a]), bb = bboxOf([b]);
      if (ba[2] < bb[0] || bb[2] < ba[0] || ba[3] < bb[1] || bb[3] < ba[1]) continue;
      for (var k = 0; k < a.length; k++) if (inPoly(b, a[k][0], a[k][1])) return true;
      for (k = 0; k < b.length; k++) if (inPoly(a, b[k][0], b[k][1])) return true;
    }
    return false;
  }
  function thickness(poly) {   // narrowest projection width over 18 directions
    var best = Infinity;
    for (var i = 0; i < 18; i++) {
      var a = i * Math.PI / 18, c = Math.cos(a), s = Math.sin(a), lo = Infinity, hi = -Infinity;
      poly.forEach(function (q) { var v = q[0] * c + q[1] * s; if (v < lo) lo = v; if (v > hi) hi = v; });
      best = Math.min(best, hi - lo);
    }
    return best;
  }
  function dotRadius(p) {   // the paint-dot / label disc a part must hold at (cx, cy)
    if (p.role !== 'shape') return DOT_R;
    var b = p.bbox; return Math.min(DOT_R, 0.2 * Math.min(b[2] - b[0], b[3] - b[1]));
  }
  /** null if the disc of radius r at the part's (cx, cy) is fully on the part and not covered by a smaller part. */
  function discClear(pic, p, r) {
    if (hit(pic, p.cx, p.cy, 0) !== p.id) return 'centre';
    for (var ring2 = 0; ring2 < 3; ring2++) {
      var rr = r * [0.5, 0.8, 1][ring2], n = ring2 === 2 ? 24 : 12;
      for (var k = 0; k < n; k++) {
        var a = k / n * TAU, x = p.cx + Math.cos(a) * rr, y = p.cy + Math.sin(a) * rr, h = hit(pic, x, y, 0);
        if (h !== p.id) return (h ? 'covered by ' + h : 'leaves the part') + ' at ' + f1(x) + ',' + f1(y);
      }
    }
    return null;
  }
  /** null if no deco line / fill reaches into a part's paint-dot disc ('parts' pictures). */
  function decoClear(pic, p, r) {
    for (var i = 0; i < pic.deco.length; i++) {
      var g = pic.deco[i]._g; if (!g || !g.pts.length) continue;
      var need = r + (g.w || 0) / 2;
      if (g.area && inPoly(g.pts, p.cx, p.cy)) return 'deco ' + i + ' covers it';
      var d = g.area ? polyDist(g.pts, p.cx, p.cy) : lineDist(g.pts, p.cx, p.cy);
      if (d < need) return 'deco ' + i + ' reaches in (' + f1(d) + ' < ' + f1(need) + ')';
    }
    return null;
  }
  // ================================================================ outlines (connect the dots)
  var OUT_MIN = 10, OUT_MAX = 14, OUT_GAP = 96, OUT_NEAR = 30, OUT_BOX = [40, 40, 560, 360], OUT_SEG = 36, OUT_TRI = 9000;
  function triArea(a, b, c) { return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; }
  /** Visvalingam–Whyatt: repeatedly drop the vertex whose triangle with its (current) neighbours has the smallest area
   *  (ties → the lowest index). Returns the n kept vertices in their original order (copies). n is clamped to [3, len]. */
  function simplify(outline, n) {
    var pts = (outline || []).map(function (q) { return [q[0], q[1]]; });
    n = Math.max(3, Math.min(pts.length, n | 0));
    while (pts.length > n) {
      var best = -1, bestA = Infinity, m = pts.length;
      for (var i = 0; i < m; i++) {
        var a = Math.round(triArea(pts[(i - 1 + m) % m], pts[i], pts[(i + 1) % m]) * 1000) / 1000;
        if (a < bestA) { bestA = a; best = i; }
      }
      pts.splice(best, 1);
    }
    return pts;
  }
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  function segsCross(a, b, c, d) {   // proper or touching intersection of segments ab and cd
    var d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    function on(p, q, r) { return Math.min(p[0], q[0]) <= r[0] && r[0] <= Math.max(p[0], q[0]) && Math.min(p[1], q[1]) <= r[1] && r[1] <= Math.max(p[1], q[1]); }
    return (d1 === 0 && on(c, d, a)) || (d2 === 0 && on(c, d, b)) || (d3 === 0 && on(a, b, c)) || (d4 === 0 && on(a, b, d));
  }
  /** null if the closed polygon is simple (no two non-adjacent edges meet). */
  function polySimple(p) {
    var n = p.length;
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segsCross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return 'edges ' + i + ' and ' + j + ' cross';
    }
    return null;
  }
  /** null if every vertex keeps OUT_SEG px from every edge it is not an end of (a dot never sits on another line). */
  function polyClear(p, gap) {
    var n = p.length;
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if (j === i || (j + 1) % n === i) continue;
      var d = segDist(p[i][0], p[i][1], p[j], p[(j + 1) % n]);
      if (d < gap) return 'vertex ' + i + ' is ' + f1(d) + ' px from edge ' + j;
    }
    return null;
  }
  function inSilhouette(pic, x, y) {   // the union of the part hit shapes, cut to the dot box
    if (x < OUT_BOX[0] - 0.5 || y < OUT_BOX[1] - 0.5 || x > OUT_BOX[2] + 0.5 || y > OUT_BOX[3] + 0.5) return false;
    for (var i = 0; i < pic.parts.length; i++) if (hitTest(pic.parts[i].hit, x, y, 0)) return true;
    return false;
  }
  /** null if the silhouette's edge passes within OUT_NEAR px of (x, y): some of the disc is inside it and some outside. */
  function nearEdge(pic, x, y) {
    var ins = inSilhouette(pic, x, y) ? 1 : 0, outs = 1 - ins;
    for (var r = 10; r <= OUT_NEAR; r += 10) for (var k = 0; k < 24; k++) {
      var a = k / 24 * TAU;
      if (inSilhouette(pic, x + Math.cos(a) * r, y + Math.sin(a) * r)) ins++; else outs++;
      if (ins && outs) return null;
    }
    return ins ? 'deep inside the picture' : 'off the picture';
  }
  /** null | reason: the outline rules of DESIGN §4.2 (also for every simplification to n = 3 … min(10, len) dots). */
  function validateOutline(pic) {
    var o = pic.outline, i, j, why;
    if (!Array.isArray(o)) return 'no outline';
    if (o.length < OUT_MIN || o.length > OUT_MAX) return 'outline has ' + o.length + ' vertices (want ' + OUT_MIN + '–' + OUT_MAX + ')';
    for (i = 0; i < o.length; i++) {
      var q = o[i];
      if (!Array.isArray(q) || !isFinite(q[0]) || !isFinite(q[1])) return 'outline vertex ' + i + ' is not [x, y]';
      if (q[0] < OUT_BOX[0] || q[1] < OUT_BOX[1] || q[0] > OUT_BOX[2] || q[1] > OUT_BOX[3]) return 'outline vertex ' + i + ' (' + q + ') outside the dot box';
      for (j = i + 1; j < o.length; j++) {
        var d = Math.hypot(o[j][0] - q[0], o[j][1] - q[1]);
        if (d < OUT_GAP) return 'outline vertices ' + i + ' and ' + j + ' only ' + f1(d) + ' px apart';
      }
      if ((why = nearEdge(pic, q[0], q[1]))) return 'outline vertex ' + i + ' (' + q + ') not on the silhouette: ' + why;
    }
    if (signedArea(o) <= 0) return 'outline is not clockwise';
    if ((why = polySimple(o))) return 'outline not simple: ' + why;
    if ((why = polyClear(o, OUT_SEG))) return 'outline: ' + why;
    for (var n = 3; n <= Math.min(10, o.length); n++) {
      var s = simplify(o, n);
      if ((why = polySimple(s))) return 'simplify(' + n + ') not simple: ' + why;
      if ((why = polyClear(s, OUT_SEG))) return 'simplify(' + n + '): ' + why;
      if (signedArea(s) <= 0) return 'simplify(' + n + ') flips direction';
    }
    if (triArea.apply(null, simplify(o, 3)) < OUT_TRI) return 'simplify(3) is a sliver';
    return null;
  }

  function validate(pic) {
    if (!pic || !Array.isArray(pic.parts) || !pic.parts.length) return 'no parts';
    if (pic.w !== W || pic.h !== H) return 'box must be 600x400';
    if (pic.parts.length > MAX_PARTS) return 'too many parts';
    if (ALIVE.indexOf(pic.alive) < 0) return 'bad alive ' + pic.alive;
    var ids = {}, i, j, p, why;
    for (i = 0; i < pic.parts.length; i++) {
      p = pic.parts[i];
      if (ids[p.id]) return 'duplicate part ' + p.id;
      ids[p.id] = 1;
      if (typeof p.d !== 'string' || p.d.length < 8) return p.id + ': no path';
      if (!/^#[0-9A-Fa-f]{6}$/.test(p.def || '')) return p.id + ': bad def';
      if (pic.kind === 'parts' && !/^#[0-9A-Fa-f]{6}$/.test(p.vivid || '')) return p.id + ': no vivid colour';
      if (p.nameKind == null || p.nameValue == null || !p.role) return p.id + ': missing role/name';
      if (pic.kind === 'parts' && PART_NAMES.indexOf(p.nameValue) < 0) return p.id + ': name not in PART_NAMES';
      var polys = hitPolys(p.hit), b = bboxOf(polys);
      if (b[0] < 3 || b[1] < 3 || b[2] > W - 3 || b[3] > H - 3) return p.id + ': outside the box ' + b.join(',');
      var w = b[2] - b[0], h = b[3] - b[1];
      var min = p.role === 'shape' ? MIN_SHAPE : p.role === 'spot' ? MIN_SPOT : p.role === 'label' ? MIN_LABEL : MIN_PART;
      if (w < min - 0.5 || h < min - 0.5) return p.id + ': too small ' + f1(w) + 'x' + f1(h);
      if (pic.kind === 'parts') for (j = 0; j < polys.length; j++) if (thickness(polys[j]) < MIN_PIECE) return p.id + ': piece too thin ' + f1(thickness(polys[j]));
      if (hit(pic, p.cx, p.cy, 0) !== p.id) return p.id + ': safe point hits ' + hit(pic, p.cx, p.cy, 0);
      var deep = 0;
      polys.forEach(function (q) { if (inPoly(q, p.cx, p.cy)) deep = Math.max(deep, polyDist(q, p.cx, p.cy)); });
      if (deep < SAFE_MARGIN) return p.id + ': safe point too close to the edge (' + f1(deep) + ')';
      var dr = dotRadius(p);
      if ((why = discClear(pic, p, dr))) return p.id + ': no ' + f1(dr) + '-px dot disc at the safe point (' + why + ')';
      if (pic.kind === 'parts' && (why = decoClear(pic, p, dr))) return p.id + ': dot disc not clear — ' + why;
    }
    var targets = pic.parts.filter(function (q) { return q.role === 'shape' || q.role === 'spot' || q.role === 'label' || q.role === 'animal'; });
    for (i = 0; i < targets.length; i++) for (j = i + 1; j < targets.length; j++)
      if (polysOverlap(hitPolys(targets[i].hit), hitPolys(targets[j].hit))) return targets[i].id + ' overlaps ' + targets[j].id;
    if (pic.onBody) {
      var body = pic.parts.filter(function (q) { return q.role === 'part'; })[0];
      if (body) for (i = 0; i < targets.length; i++) {
        var pts = hitPolys(targets[i].hit)[0];
        for (j = 0; j < pts.length; j++) if (!hitTest(body.hit, pts[j][0], pts[j][1], 0)) return targets[i].id + ' sticks out of the body';
      }
    }
    if (pic.kind === 'parts') {
      if (typeof pic.name !== 'string' || !/^[a-z]+$/.test(pic.name)) return 'parts picture without a voice name';
      if ((why = validateOutline(pic))) return why;
    } else if (pic.outline && (why = validateOutline(pic))) return why;
    return null;
  }

  /** Coco's Oasis Dots self-check: every 'parts' template (build + validate incl. its outline, name = id, a vivid colour per
   *  part, alive kind, minDots 3..10), every OASIS_ANIMAL (its icon draws as one readable part, and it validates in every
   *  scene at 1 / 4 / big+small) → [] when all is well, else a list of 'id: reason' strings. */
  function validateAll() {
    var bad = [];
    ORDER.parts.forEach(function (id) {
      var t = TEMPLATES[id], why;
      try {
        var pic = build(id);
        if ((why = validate(pic))) bad.push(id + ': ' + why);
        if (t.name !== id) bad.push(id + ': name ' + t.name + ' is not the id');
        if (!(t.minDots >= 3 && t.minDots <= 10)) bad.push(id + ': minDots ' + t.minDots);
        if (ALIVE.indexOf(t.alive) < 0) bad.push(id + ': alive ' + t.alive);
      } catch (e) { bad.push(id + ': ' + e.message); }
    });
    OASIS_ANIMALS.forEach(function (a) {
      if (!D[a]) { bad.push(a + ': no drawer'); return; }
      try {
        var ic = animalIcon(a), b = ic.parts[0].bbox;
        if (ic.parts.length !== 1 || b[2] - b[0] > 201 || b[3] - b[1] > 161 || Math.max(b[2] - b[0], b[3] - b[1]) < 150) bad.push(a + ': icon size ' + b);
        ORDER.scene.forEach(function (sid) {
          [[a], [a, a, a, a]].forEach(function (an) { var why = validate(build(sid, { animals: an })); if (why) bad.push(a + ' in ' + sid + ': ' + why); });
          var why2 = validate(build(sid, { animals: [a, a], sizes: ['big', 'small'] })); if (why2) bad.push(a + ' big/small in ' + sid + ': ' + why2);
        });
      } catch (e) { bad.push(a + ': ' + e.message); }
    });
    return bad;
  }

  function animalIcon(animal) {   // one animal centred on (0, 0) fitting 200 × 160 (Talk time / previews)
    var d = D[animal] && OASIS_ANIMALS.indexOf(animal) >= 0 ? D[animal]() : D.frog();
    var f = figure(d, 'a', fitX(d, 0, 0, 200, 160, 1), { role: 'animal', nameKind: 'animal', nameValue: animal });
    return { id: 'icon_' + animal, kind: 'icon', parts: [f.part], deco: f.deco, under: [] };
  }

  OD.SHAPES = SHAPES;
  OD.OASIS_ANIMALS = OASIS_ANIMALS;
  OD.PART_NAMES = PART_NAMES;
  OD.Pictures = { TEMPLATES: TEMPLATES, list: list, build: build, hit: hit, validate: validate, shapeD: shapeD, animalIcon: animalIcon,
    hitTest: hitTest, rngOf: rngOf, PART_NAMES: PART_NAMES, ALIVE: ALIVE, DOT_R: DOT_R, MIN_PART: MIN_PART, NAVY: NAVY,
    simplify: simplify, validateOutline: validateOutline, polySimple: polySimple, validateAll: validateAll,
    OUTLINE: { min: OUT_MIN, max: OUT_MAX, gap: OUT_GAP, near: OUT_NEAR, box: OUT_BOX, segGap: OUT_SEG } };
})(typeof window !== 'undefined' ? (window.OD = window.OD || {}) : (global.OD = global.OD || {}));
