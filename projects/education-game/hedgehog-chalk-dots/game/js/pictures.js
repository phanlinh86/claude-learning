/* Tobi's Chalk Dots — TC.Pictures: the pictures hidden behind the dots (character artist B, DESIGN §3 / §4.2).
 * Pure data + pure functions, node-safe (no DOM). Every picture is authored in a 600 × 400 box, outline navy #33405E.
 * All art is original: chunky toddler-colouring-book shapes (side-view vehicles, front-facing buildings, chibi city animals),
 * no brands, liveries, logos or text.
 *
 *   TC.Pictures.TEMPLATES          id → { id, kind, alive, spotName?, maxSlots?, maxN?, name?, outline?, minDots? }
 *       'parts' templates (Tobi's Chalk Dots) also carry name (voice key: i18n `pic.<name>`), outline (clockwise 10–14
 *       vertices [[x, y]…] in picture px, the connect-the-dots silhouette) and minDots (advisory smallest readable N).
 *   TC.Pictures.simplify(outline, n) → n kept vertices in order (Visvalingam–Whyatt; ties → lowest index), n ≥ 3
 *   TC.Pictures.validateOutline(pic) → null | reason (validate() runs it for every 'parts' picture)
 *   TC.Pictures.list(kind)         template ids of a kind: 'parts' | 'shapes' | 'count' | 'scene' | 'labels'
 *   TC.Pictures.build(id, opt)     → pic (pure, deterministic)
 *       parts : opt none                                                         → 3–4 named parts (TC.PART_NAMES)
 *       shapes: opt.shapes = [shape per slot] (1..maxSlots, TC.SHAPES)          → parts s0.. role 'shape' + body (role 'part')
 *       count : opt.n (1..12), opt.seed                                          → parts spot0.. role 'spot' + figure
 *       scene : opt.animals = [animal per slot] (1..4), opt.sizes? ['big'|'small'] → parts a0.. role 'animal'
 *       labels: opt.labels = [text per bubble] (2..5), opt.kind ('letter'|'number'|…) → parts l0.. role 'label'
 *   TC.Pictures.hit(pic, x, y, pad)  → part id | null. Pass 1: parts that strictly contain the point, smallest area wins
 *       (= the one drawn on top). Pass 2 (only if pass 1 found nothing): the hit shapes grown by pad, smallest area wins.
 *   TC.Pictures.validate(pic)      → null | reason. Besides sizes / box / names it checks the paint-dot disc: every part's
 *       (cx, cy) has a DOT_R = 28 px disc that is fully on that part and not covered by a smaller part (shape slots: a disc of
 *       min(28, 0.2 · min(w, h)) — a star r 48 cannot hold 28); in 'parts' pictures no deco line / fill reaches into it.
 *   TC.Pictures.shapeD(shape, cx, cy, r) → SVG path string of a shape (icons); TC.Pictures.animalIcon(animal) → mini pic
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
(function (TC) {
  'use strict';

  var W = 600, H = 400, NAVY = '#33405E', TAU = Math.PI * 2;
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var CITY_ANIMALS = ['cat', 'dog', 'bird', 'duck', 'mouse', 'rabbit', 'squirrel', 'frog'];
  var PART_NAMES = ['body', 'roof', 'wheels', 'door', 'windows', 'wall', 'awning', 'ladder', 'cab', 'umbrella', 'cart',
    'balloon', 'stripes', 'basket', 'kite', 'tail', 'bows', 'trunk', 'leaves', 'seat', 'chimney', 'boat', 'sail', 'flag',
    'pompom', 'base', 'crust', 'pepperoni'];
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
  function ground(y, fill) { return { sh: rect(0, y, 600, 400, 0), fill: fill || '#EFE8DC' }; }
  function shadow(cx, y, rx) { return { sh: E(cx, y, rx, 10), fill: 'rgba(51,64,94,0.10)' }; }

  // ================================================================ designs (600 × 400 picture coords)
  // design = { pieces: [{ name, shapes:[sh], safe:[x,y], def, line? }], deco: [deco], under?: [under], safe?: [x,y] }
  //   pieces are listed bottom → top. As a one-part figure (scene animals, count / label figures) the pieces are united; a
  //   piece with line !== false (default: every piece but the first) gets its outline drawn on top as a deco line.
  //   design.safe = the figure's safe point (default: the first piece's).
  var D = {};

  // ---------------------------------------------------------------- vehicles (face RIGHT, drive off to the right)
  D.bus = function () {
    var body = R([[40, 150], [560, 150], [560, 330], [40, 330]], [0, 0, 26, 26]);
    var roof = R([[40, 166], [40, 100], [72, 70], [528, 70], [560, 100], [560, 166]], [0, 18, 30, 30, 18, 0]);
    var door = rect(462, 172, 540, 320, [10, 10, 4, 4]);
    var wheels = [E(150, 332, 44), E(398, 332, 44)];
    var deco = [].concat(pane(66, 184, 176, 240, 10, 'body'), pane(194, 184, 304, 240, 10, 'body'), pane(322, 184, 432, 240, 10, 'body'),
      pane(474, 184, 528, 246, 8, 'door'),
      [{ sh: E(548, 296, 10), fill: LIGHT, stroke: NAVY, width: 4, part: 'body' },
       { sh: E(52, 296, 9), fill: '#FFE0C0', stroke: NAVY, width: 4, part: 'body' },
       { sh: rect(500, 56, 540, 72, 5), fill: '#C9CDD6', stroke: NAVY, width: 4, part: 'roof' }],
      wheelDeco(150, 332, 44, 'wheels'), wheelDeco(398, 332, 44, 'wheels'));
    return { pieces: [
      { name: 'body', shapes: [body], safe: [290, 284], def: '#F3D9A4' },
      { name: 'roof', shapes: [roof], safe: [300, 118], def: '#F2EEE6' },
      { name: 'door', shapes: [door], safe: [501, 284], def: '#C9DDE6' },
      { name: 'wheels', shapes: wheels, safe: [150, 332], def: '#8A8F9C' }], deco: deco, under: [shadow(300, 378, 270)] };
  };

  D.car = function () {
    var roof = R([[196, 84], [396, 84], [452, 206], [146, 206]], [34, 34, 6, 6]);
    var body = R([[70, 192], [530, 192], [566, 238], [566, 300], [34, 300], [34, 238]], [24, 30, 16, 20, 20, 16]);
    var wheels = [E(162, 304, 46), E(440, 304, 46)];
    var deco = [{ sh: R([[208, 102], [248, 102], [248, 192], [168, 192]], [14, 6, 4, 4]), fill: GLASS, stroke: NAVY, width: 5, part: 'roof' },
      { sh: R([[352, 102], [384, 102], [428, 192], [352, 192]], [6, 14, 4, 4]), fill: GLASS, stroke: NAVY, width: 5, part: 'roof' },
      line([[200, 168], [226, 122]], 5, false, 'rgba(255,255,255,0.95)'),
      line([[232, 214], [232, 292]], 4, false, SOFT), line([[368, 214], [368, 292]], 4, false, SOFT),
      { sh: rect(244, 216, 266, 226, 4), fill: '#FFFFFF', stroke: NAVY, width: 3 }, { sh: rect(380, 216, 402, 226, 4), fill: '#FFFFFF', stroke: NAVY, width: 3 },
      { sh: E(554, 252, 10), fill: LIGHT, stroke: NAVY, width: 4 }, { sh: E(46, 252, 9), fill: '#FFE0C0', stroke: NAVY, width: 4 }]
      .concat(wheelDeco(162, 304, 46, 'wheels'), wheelDeco(440, 304, 46, 'wheels'));
    deco.forEach(function (d) { if (!d.part) d.part = 'body'; });
    return { pieces: [
      { name: 'body', shapes: [body], safe: [300, 252], def: '#BFD7EA' },
      { name: 'roof', shapes: [roof], safe: [300, 150], def: '#F2EEE6' },
      { name: 'wheels', shapes: wheels, safe: [162, 304], def: '#8A8F9C' }], deco: deco, under: [shadow(300, 352, 250)] };
  };

  D.fire_truck = function () {
    var body = R([[30, 168], [404, 168], [404, 322], [30, 322]], [12, 0, 0, 24]);
    var cab = R([[392, 112], [506, 112], [570, 198], [570, 322], [392, 322]], [16, 30, 12, 24, 0]);
    var ladder = [rect(36, 102, 300, 150, 10), rect(282, 120, 388, 188, 18)];
    var wheels = [E(118, 324, 44), E(482, 324, 44)];
    var deco = [{ sh: R([[410, 130], [498, 130], [546, 198], [410, 198]], [10, 14, 4, 4]), fill: GLASS, stroke: NAVY, width: 5, part: 'cab' },
      line([[426, 182], [446, 146]], 5, false, 'rgba(255,255,255,0.95)'),
      { sh: R([[432, 114], [432, 96], [446, 86], [462, 86], [476, 96], [476, 114]], [0, 8, 8, 8, 8, 0]), fill: LIGHT, stroke: NAVY, width: 4, part: 'cab' },
      { sh: E(560, 288, 9), fill: LIGHT, stroke: NAVY, width: 4, part: 'cab' },
      { sh: rect(52, 186, 152, 292, 10), stroke: SOFT, width: 4, part: 'body' },
      { sh: E(102, 239, 30), fill: '#FFFFFF', stroke: NAVY, width: 4, part: 'body' }, { sh: E(102, 239, 12), fill: '#C9CDD6', stroke: NAVY, width: 3, part: 'body' },
      { sh: rect(280, 206, 380, 292, 10), stroke: SOFT, width: 4, part: 'body' },
      line([[300, 250], [360, 250]], 4, false, SOFT),
      line([[70, 150], [70, 168]], 6, false), line([[260, 150], [260, 168]], 6, false)];
    deco[1].part = 'cab'; deco[8].part = 'body'; deco[9].part = deco[10].part = 'ladder';
    for (var x = 56; x + 26 <= 270; x += 44) deco.push({ sh: rect(x, 114, x + 26, 138, 6), fill: CREAMY, stroke: NAVY, width: 4, part: 'ladder' });
    deco = deco.concat(wheelDeco(118, 324, 44, 'wheels'), wheelDeco(482, 324, 44, 'wheels'));
    return { pieces: [
      { name: 'body', shapes: [body], safe: [215, 250], def: '#F2B8A8' },
      { name: 'cab', shapes: [cab], safe: [448, 254], def: '#F6CDB8' },
      { name: 'ladder', shapes: ladder, safe: [335, 154], def: '#E5E1D8' },
      { name: 'wheels', shapes: wheels, safe: [118, 324], def: '#8A8F9C' }], deco: deco, under: [shadow(300, 370, 270)] };
  };

  D.ice_cream = function () {
    var dome = [];
    for (var a = 180; a <= 360; a += 22.5) dome.push(ellPt(300, 150, 192, 118, a));
    for (var i = 1; i < 8; i++) dome.push([492 - i * 384 / 8, i % 2 ? 170 : 150]);
    var umbrella = S(dome);
    var cart = rect(140, 200, 460, 330, 22);
    var wheels = [E(206, 340, 44), E(394, 340, 44)];
    var deco = [line([[300, 36], [204, 152]], 4, true, SOFT), line([[300, 36], [396, 152]], 4, true, SOFT),
      { sh: rect(293, 150, 307, 204, 4), fill: '#D8CBB6', stroke: NAVY, width: 4 },
      { sh: E(300, 30, 10), fill: CREAMY, stroke: NAVY, width: 4 },
      { sh: rect(158, 218, 442, 300, 14), stroke: SOFT, width: 4 },
      { sh: R([[356, 250], [408, 250], [382, 306]], [6, 6, 4]), fill: '#E8C99A', stroke: NAVY, width: 4 },
      { sh: E(382, 244, 26, 22), fill: '#FFF4E8', stroke: NAVY, width: 4 },
      line([[364, 268], [394, 290]], 3, false, 'rgba(51,64,94,0.5)'), line([[400, 268], [376, 290]], 3, false, 'rgba(51,64,94,0.5)'),
      line([[140, 236], [96, 214]], 9, false), { sh: E(92, 212, 13, 10), fill: CREAMY, stroke: NAVY, width: 4 }];
    deco.forEach(function (d, k) { d.part = k < 4 ? 'umbrella' : 'cart'; });
    deco[2].part = 'cart';
    deco = deco.concat(wheelDeco(206, 340, 44, 'wheels'), wheelDeco(394, 340, 44, 'wheels'));
    return { pieces: [
      { name: 'cart', shapes: [cart], safe: [262, 266], def: '#F6E3C4' },
      { name: 'umbrella', shapes: [umbrella], safe: [300, 98], def: '#F5D5DA' },
      { name: 'wheels', shapes: wheels, safe: [206, 340], def: '#8A8F9C' }], deco: deco, under: [shadow(300, 384, 230)] };
  };

  D.scooter = function () {
    var cowl = S([[52, 266], [64, 218], [116, 194], [244, 194], [314, 222], [338, 266], [312, 306], [80, 306]]);
    var floor = rect(250, 270, 440, 304, 14);
    var column = R([[402, 304], [430, 96], [482, 96], [478, 304]], [8, 10, 10, 8]);
    var seat = S([[96, 170], [118, 140], [178, 136], [262, 142], [306, 160], [314, 190], [300, 210], [104, 210]]);
    var wheels = [E(150, 330, 48), E(462, 330, 48)];
    var deco = [line([[420, 92], [520, 84]], 11), { sh: E(526, 84, 12, 9), fill: CREAMY, stroke: NAVY, width: 4 },
      { sh: E(490, 140, 15), fill: LIGHT, stroke: NAVY, width: 4 },
      { sh: L([[100, 300], [114, 276], [150, 266], [186, 276], [200, 300]], true), stroke: NAVY, width: 5 },
      { sh: L([[412, 300], [426, 276], [462, 266], [498, 276], [512, 300]], true), stroke: NAVY, width: 5 },
      line([[272, 287], [420, 287]], 4, false, SOFT), { sh: E(68, 258, 9), fill: '#FFE0C0', stroke: NAVY, width: 4 }];
    deco.forEach(function (d) { d.part = 'body'; });
    deco = deco.concat(wheelDeco(150, 330, 48, 'wheels'), wheelDeco(462, 330, 48, 'wheels'));
    return { pieces: [
      { name: 'body', shapes: [cowl, floor, column], safe: [200, 244], def: '#CFE6D6' },
      { name: 'seat', shapes: [seat], safe: [200, 172], def: '#E9D6C2' },
      { name: 'wheels', shapes: wheels, safe: [150, 330], def: '#8A8F9C' }], deco: deco, under: [shadow(306, 380, 230)] };
  };

  D.tram = function () {
    var body = rect(30, 142, 570, 332, 30);
    var roof = R([[70, 152], [70, 100], [100, 76], [500, 76], [530, 100], [530, 152]], [0, 16, 26, 26, 16, 0]);
    var door = rect(388, 162, 474, 332, [10, 10, 0, 0]);
    var deco = [].concat(pane(56, 164, 156, 232, 12, 'body'), pane(174, 164, 274, 232, 12, 'body'), pane(292, 164, 370, 232, 12, 'body'),
      [{ sh: R([[490, 164], [540, 164], [558, 232], [490, 232]], [10, 12, 8, 8]), fill: GLASS, stroke: NAVY, width: 5, part: 'body' }],
      pane(400, 176, 462, 246, 8, 'door'),
      [line([[40, 252], [380, 252]], 4, false, SOFT), line([[482, 252], [562, 252]], 4, false, SOFT),
       { sh: E(560, 296, 9), fill: LIGHT, stroke: NAVY, width: 4, part: 'body' },
       { sh: rect(268, 62, 332, 78, 5), fill: '#C9CDD6', stroke: NAVY, width: 4, part: 'roof' },
       { sh: L([[286, 64], [326, 36], [290, 14]]), stroke: NAVY, width: 5, part: 'roof' }, line([[262, 14], [330, 14]], 5),
       { sh: E(96, 338, 17), fill: '#5B6170', stroke: NAVY, width: 4 }, { sh: E(150, 338, 17), fill: '#5B6170', stroke: NAVY, width: 4 },
       { sh: E(452, 338, 17), fill: '#5B6170', stroke: NAVY, width: 4 }, { sh: E(506, 338, 17), fill: '#5B6170', stroke: NAVY, width: 4 }]);
    deco.forEach(function (d) { if (!d.part) d.part = 'body'; });
    deco[deco.length - 5].part = 'roof';
    return { pieces: [
      { name: 'body', shapes: [body], safe: [180, 290], def: '#F3E2B4' },
      { name: 'roof', shapes: [roof], safe: [300, 116], def: '#F2EEE6' },
      { name: 'door', shapes: [door], safe: [431, 292], def: '#C9DDE6' }], deco: deco,
      under: [{ sh: rect(0, 352, 600, 362, 4), fill: '#D9D2C5' }, shadow(300, 356, 280)] };
  };

  // ---------------------------------------------------------------- buildings (glow)
  D.house = function () {
    var wall = rect(110, 188, 490, 378, 8);
    var roof = R([[76, 206], [524, 206], [300, 46]], [14, 14, 26]);
    var chimney = [R([[384, 60], [448, 60], [448, 154], [384, 108]], [2, 2, 0, 0]), rect(374, 34, 458, 62, 6)];
    var door = rect(262, 262, 338, 378, [34, 34, 0, 0]);
    var deco = [].concat(pane(146, 228, 226, 298, 8, 'wall'), pane(374, 228, 454, 298, 8, 'wall'),
      [line([[186, 230], [186, 296]], 4, false, NAVY), line([[148, 263], [224, 263]], 4, false, NAVY),
       line([[414, 230], [414, 296]], 4, false, NAVY), line([[376, 263], [452, 263]], 4, false, NAVY),
       { sh: E(324, 300, 6), fill: CREAMY, stroke: NAVY, width: 3, part: 'door' },
       { sh: rect(140, 298, 232, 311, 5), fill: '#E8DCC8', stroke: NAVY, width: 4, part: 'wall' },
       { sh: rect(368, 298, 460, 311, 5), fill: '#E8DCC8', stroke: NAVY, width: 4, part: 'wall' },
       { sh: E(440, 20, 13, 10), fill: '#F4F4F6', stroke: 'rgba(51,64,94,0.5)', width: 3 }, { sh: E(470, 12, 9, 7), fill: '#F4F4F6', stroke: 'rgba(51,64,94,0.5)', width: 3 }]);
    deco.forEach(function (d, k) { if (!d.part && k < 12) d.part = 'wall'; });
    return { pieces: [
      { name: 'wall', shapes: [wall], safe: [186, 345], def: '#F6E6CC' },
      { name: 'roof', shapes: [roof], safe: [300, 138], def: '#E8B8A0' },
      { name: 'door', shapes: [door], safe: [300, 336], def: '#D8B48A' },
      { name: 'chimney', shapes: chimney, safe: [416, 90], def: '#D9B7A4' }], deco: deco,
      under: [{ sh: rect(0, 370, 600, 400, 0), fill: '#E4EED8' }, { sh: rect(286, 376, 314, 400, 0), fill: '#E9E2D6' }] };
  };

  D.shop = function () {
    var wall = rect(60, 36, 540, 372, 12);
    var aw = [[36, 128], [564, 128], [564, 194]], ar = [8, 8, 4];
    for (var k = 7; k >= 0; k--) { aw.push([36 + 66 * k + 33, 218]); ar.push(30); aw.push([36 + 66 * k, 194]); ar.push(k ? 3 : 4); }
    var awning = R(aw, ar);
    var windows = rect(92, 240, 340, 352, 10);
    var door = rect(380, 236, 508, 372, [10, 10, 0, 0]);
    var deco = [];
    [0, 2, 4, 6].forEach(function (k) { deco.push({ sh: rect(36 + 66 * k, 130, 102 + 66 * k, 194, 0), fill: 'rgba(255,255,255,0.78)', part: 'awning' }); });
    deco.push(line([[38, 194], [562, 194]], 4, false, SOFT));
    deco[deco.length - 1].part = 'awning';
    deco = deco.concat([
      line([[110, 300], [150, 258]], 6, false, 'rgba(255,255,255,0.95)'), line([[128, 330], [190, 264]], 6, false, 'rgba(255,255,255,0.8)'),
      { sh: rect(80, 352, 352, 366, 5), fill: '#E8DCC8', stroke: NAVY, width: 4, part: 'wall' }],
      pane(400, 254, 488, 304, 8, 'door'),
      [{ sh: E(494, 320, 6), fill: CREAMY, stroke: NAVY, width: 3, part: 'door' },
       { sh: E(84, 60, 7), fill: '#C9CDD6', stroke: NAVY, width: 3, part: 'wall' }, { sh: E(516, 60, 7), fill: '#C9CDD6', stroke: NAVY, width: 3, part: 'wall' }]);
    deco[5].part = deco[6].part = 'windows';
    return { pieces: [
      { name: 'wall', shapes: [wall], safe: [300, 84], def: '#F2E2D0' },
      { name: 'awning', shapes: [awning], safe: [267, 162], def: '#F5D5DA' },
      { name: 'windows', shapes: [windows], safe: [222, 300], def: '#E3F0F6' },
      { name: 'door', shapes: [door], safe: [444, 336], def: '#D8B48A' }], deco: deco,
      under: [{ sh: rect(0, 366, 600, 400, 0), fill: '#E9E2D6' }] };
  };

  D.tree = function () {
    var leaves = lumpy(300, 122, 232, 104, 9, 0.12, 0.2);
    var trunk = R([[260, 386], [340, 386], [326, 232], [334, 206], [266, 206], [274, 232]], [10, 10, 6, 4, 4, 6]);
    var seat = rect(386, 306, 510, 378, 22);
    var deco = [line([[400, 214], [400, 306]], 5), line([[496, 186], [496, 306]], 5),
      { sh: L([[146, 84], [160, 95], [174, 84]], true), stroke: SOFT, width: 4 },
      { sh: L([[426, 64], [440, 75], [454, 64]], true), stroke: SOFT, width: 4 },
      { sh: L([[212, 170], [226, 181], [240, 170]], true), stroke: SOFT, width: 4 },
      { sh: L([[358, 166], [372, 177], [386, 166]], true), stroke: SOFT, width: 4 },
      { sh: L([[104, 146], [118, 157], [132, 146]], true), stroke: SOFT, width: 4 },
      { sh: L([[470, 124], [484, 135], [498, 124]], true), stroke: SOFT, width: 4 },
      { sh: L([[284, 264], [290, 300]], true), stroke: SOFT, width: 4, part: 'trunk' }];
    deco.forEach(function (d, k) { if (!d.part) d.part = k < 2 || k === 9 ? 'seat' : 'leaves'; });
    return { pieces: [
      { name: 'leaves', shapes: [leaves], safe: [300, 112], def: '#CFE6C0' },
      { name: 'trunk', shapes: [trunk], safe: [300, 330], def: '#D8B48A' },
      { name: 'seat', shapes: [seat], safe: [448, 342], def: '#EED9B8' }], deco: deco,
      under: [{ sh: rect(0, 372, 600, 400, 0), fill: '#E4EED8' }] };
  };

  // ---------------------------------------------------------------- floaters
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

  D.toy_boat = function () {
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

  // ---------------------------------------------------------------- warm-up shapes: outlines that read as a 3-dot triangle
  D.party_hat = function () {   // a striped cone with a pompom on top (floats away like a balloon)
    var body = R([[300, 66], [500, 330], [100, 330]], [10, 18, 18]);
    var hw = function (y) { return (y - 66) / 264 * 200 - 7; };
    var stripes = [R([[300 - hw(226), 226], [300 + hw(226), 226], [300 + hw(300), 300], [300 - hw(300), 300]], 6)];
    var pompom = flowerSh(300, 50, 38, 7);
    var deco = [{ sh: E(300, 196, 7), fill: '#FF6FA5', part: 'body' }, { sh: E(258, 204, 6), fill: '#FFFFFF', part: 'body' },
      { sh: E(342, 204, 6), fill: '#FFFFFF', part: 'body' }, { sh: E(232, 314, 6), fill: '#FFFFFF', part: 'body' }, { sh: E(368, 314, 6), fill: '#FFFFFF', part: 'body' },
      { sh: L([[262, 128], [232, 176]], true), stroke: 'rgba(255,255,255,0.85)', width: 7, part: 'body' },
      { sh: L([[96, 338], [300, 352], [504, 338]], true), stroke: SOFT, width: 4 }];
    return { pieces: [
      { name: 'body', shapes: [body], safe: [300, 140], def: '#D2E6F4' },
      { name: 'stripes', shapes: stripes, safe: [300, 263], def: '#F7EBC8' },
      { name: 'pompom', shapes: [pompom], safe: [300, 50], def: '#F5D5DA' }], deco: deco };
  };

  D.cone = function () {   // a traffic cone: orange body, two white reflective bands, a dark base (it lights up at night)
    var body = R([[268, 56], [332, 56], [424, 306], [176, 306]], [14, 14, 4, 4]);
    var xl = function (y) { return 268 - (y - 56) / 250 * 92 + 6; }, xr = function (y) { return 332 + (y - 56) / 250 * 92 - 6; };
    var stripes = [R([[xl(146), 146], [xr(146), 146], [xr(220), 220], [xl(220), 220]], 4)];
    var base = rect(110, 288, 490, 360, 14);
    var deco = [{ sh: L([[284, 74], [262, 116]], true), stroke: 'rgba(255,255,255,0.8)', width: 6, part: 'body' },
      { sh: L([[226, 234], [214, 262]], true), stroke: 'rgba(255,255,255,0.6)', width: 5, part: 'body' },
      line([[130, 300], [210, 300]], 4, false, 'rgba(255,255,255,0.35)')];
    deco[2].part = 'base';
    return { pieces: [
      { name: 'body', shapes: [body], safe: [300, 254], def: '#F6CDB8' },
      { name: 'stripes', shapes: stripes, safe: [300, 183], def: '#F2EEE6' },
      { name: 'base', shapes: [base], safe: [300, 326], def: '#C9CDD6' }], deco: deco, under: [shadow(300, 366, 220)] };
  };

  D.pizza = function () {   // a slice, point down: cheese, a crust along the top, three pepperoni (it hops away)
    var body = R([[90, 96], [510, 96], [300, 350]], [8, 8, 18]);
    var crust = rect(64, 40, 536, 112, 30);
    var pepperoni = [E(232, 164, 36), E(368, 164, 36), E(300, 252, 35)];
    var deco = [{ sh: E(300, 120 + 6, 7, 5), fill: 'rgba(255,255,255,0.55)', part: 'body' },
      { sh: E(178, 132, 8, 6), fill: 'rgba(255,255,255,0.55)', part: 'body' }, { sh: E(422, 132, 8, 6), fill: 'rgba(255,255,255,0.55)', part: 'body' },
      { sh: E(258, 214, 6, 5), fill: 'rgba(255,255,255,0.55)', part: 'body' }, { sh: E(342, 214, 6, 5), fill: 'rgba(255,255,255,0.55)', part: 'body' },
      { sh: L([[96, 64], [150, 58]], true), stroke: 'rgba(255,255,255,0.7)', width: 6, part: 'crust' },
      { sh: E(220, 152, 9, 6), fill: 'rgba(255,255,255,0.35)', part: 'pepperoni' }, { sh: E(356, 152, 9, 6), fill: 'rgba(255,255,255,0.35)', part: 'pepperoni' }];
    deco[0].sh = E(300, 198, 7, 5);
    return { pieces: [
      { name: 'body', shapes: [body], safe: [300, 148], def: '#F7EBC8' },
      { name: 'crust', shapes: [crust], safe: [300, 76], def: '#E9D6C2' },
      { name: 'pepperoni', shapes: pepperoni, safe: [300, 252], def: '#F5D5DA' }], deco: deco };
  };

  // ---------------------------------------------------------------- city animals (face RIGHT, chibi: big head)
  D.cat = function () {
    var tail = ribbon([[96, 252], [54, 240], [34, 200], [46, 162], [74, 150]], 30, 22);
    var body = E(150, 212, 92, 58), paws = [E(176, 262, 24, 13), E(232, 258, 24, 13)];
    var ears = [R([[106, 86], [112, 12], [168, 52]], [6, 12, 6]), R([[190, 52], [246, 12], [252, 86]], [6, 12, 6])];
    var head = E(178, 118, 88, 74);
    var deco = [{ sh: R([[120, 70], [122, 34], [150, 56]], [4, 6, 4]), fill: 'rgba(242,170,180,0.75)' },
      { sh: R([[208, 56], [236, 34], [238, 70]], [4, 6, 4]), fill: 'rgba(242,170,180,0.75)' }].concat(
      eye(146, 112, 18, 0.25), eye(212, 112, 18, 0.25),
      [{ sh: R([[170, 134], [194, 134], [182, 146]], [4, 4, 4]), fill: '#F2A0A8', stroke: NAVY, width: 3 },
       { sh: L([[160, 152], [171, 160], [182, 150], [193, 160], [204, 152]], true), stroke: NAVY, width: 4 },
       line([[118, 140], [80, 132]], 4), line([[118, 152], [80, 158]], 4), line([[242, 140], [280, 132]], 4), line([[242, 152], [280, 158]], 4),
       line([[166, 52], [170, 70]], 5, false, SOFT), line([[182, 48], [182, 68]], 5, false, SOFT), line([[198, 52], [194, 70]], 5, false, SOFT),
       cheek(128, 140, 13), cheek(232, 140, 13)]);
    return { pieces: [{ name: 'body', shapes: [body], def: '#F2D7B6' }, { name: 'tail', shapes: [tail], line: false },
      { name: 'paws', shapes: paws }, { name: 'ears', shapes: ears, line: false }, { name: 'head', shapes: [head] }],
      safe: [178, 168], deco: deco };
  };

  D.dog = function () {
    var tail = ribbon([[74, 214], [52, 190], [46, 160], [58, 136]], 28, 20);
    var body = E(150, 214, 90, 56), paws = [E(176, 262, 24, 13), E(230, 258, 24, 13)];
    var head = E(178, 118, 82, 72);
    var ears = [E(104, 128, 26, 52, 0.35), E(252, 128, 26, 52, -0.35)];
    var deco = [{ sh: E(146, 102, 26, 22), fill: 'rgba(168,124,84,0.28)' }].concat(eye(146, 104, 16, 0.25), eye(212, 104, 16, 0.25),
      [{ sh: E(188, 150, 40, 28), fill: 'rgba(255,255,255,0.8)', stroke: NAVY, width: 4 },
       { sh: E(188, 136, 15, 11), fill: NAVY }, { sh: E(183, 132, 5, 3), fill: '#FFFFFF' },
       { sh: L([[166, 158], [177, 166], [188, 156], [199, 166], [210, 158]], true), stroke: NAVY, width: 4 },
       { sh: E(188, 172, 9, 10), fill: '#F5A3B5', stroke: NAVY, width: 3 },
       cheek(128, 140, 12), cheek(240, 140, 12),
       { sh: R([[110, 182], [240, 182], [236, 196], [114, 196]], 6), fill: '#F7EBC8', stroke: NAVY, width: 4 }, ring(176, 206, 8, LIGHT, 3)]);
    return { pieces: [{ name: 'body', shapes: [body], def: '#E9D2B4' }, { name: 'tail', shapes: [tail], line: false },
      { name: 'paws', shapes: paws }, { name: 'head', shapes: [head] }, { name: 'ears', shapes: ears }],
      safe: [178, 152], deco: deco };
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

  D.mouse = function () {
    var ears = [E(144, 78, 46), E(230, 70, 46)];
    var body = E(142, 222, 84, 54), feet = [E(120, 272, 22, 11), E(186, 270, 22, 11)];
    var head = S([[120, 150], [140, 104], [190, 88], [244, 102], [300, 150], [294, 172], [242, 198], [180, 208], [132, 192]]);
    var deco = [{ sh: L([[62, 232], [30, 212], [24, 176], [48, 160]], true), stroke: NAVY, width: 7 },
      { sh: E(144, 80, 28), fill: 'rgba(242,170,180,0.75)' }, { sh: E(230, 72, 28), fill: 'rgba(242,170,180,0.75)' }].concat(
      eye(184, 136, 15, 0.3), eye(236, 132, 15, 0.3),
      [{ sh: E(298, 156, 10), fill: '#F2A0A8', stroke: NAVY, width: 3 },
       smile(244, 172, 30, 4), cheek(206, 168, 12),
       line([[270, 160], [306, 146]], 3), line([[270, 168], [306, 176]], 3)]);
    return { pieces: [{ name: 'body', shapes: [body], def: '#DCD7E2' }, { name: 'feet', shapes: feet }, { name: 'ears', shapes: ears, line: false },
      { name: 'head', shapes: [head] }], safe: [168, 196], deco: deco };
  };

  D.rabbit = function () {
    var ears = [E(156, 66, 25, 68, -0.14), E(216, 62, 25, 68, 0.14)];
    var tail = E(58, 228, 28);
    var body = E(142, 236, 86, 52), feet = [E(170, 282, 28, 12), E(230, 278, 26, 12)];
    var head = E(188, 150, 76, 64);
    var deco = [{ sh: E(156, 68, 12, 48, -0.14), fill: 'rgba(242,170,180,0.75)' }, { sh: E(216, 64, 12, 48, 0.14), fill: 'rgba(242,170,180,0.75)' }].concat(
      eye(160, 144, 15, 0.25), eye(218, 144, 15, 0.25),
      [{ sh: E(190, 168, 9, 7), fill: '#F2A0A8', stroke: NAVY, width: 3 },
       { sh: L([[174, 180], [182, 186], [190, 178], [198, 186], [206, 180]], true), stroke: NAVY, width: 4 },
       { sh: rect(183, 186, 197, 200, 3), fill: '#FFFFFF', stroke: NAVY, width: 3 },
       cheek(140, 172, 12), cheek(240, 172, 12),
       { sh: L([[48, 214], [56, 224], [50, 236]], true), stroke: SOFT, width: 3 }]);
    return { pieces: [{ name: 'body', shapes: [body], def: '#F2ECE6' }, { name: 'tail', shapes: [tail], line: false },
      { name: 'feet', shapes: feet }, { name: 'ears', shapes: ears, line: false }, { name: 'head', shapes: [head] }],
      safe: [186, 158], deco: deco };
  };

  D.squirrel = function () {
    var tail = S([[120, 250], [62, 222], [36, 160], [48, 88], [100, 40], [164, 44], [178, 82], [138, 108], [118, 160], [148, 222]]);
    var body = E(196, 238, 68, 56), feet = [E(170, 288, 24, 10), E(230, 288, 24, 10)];
    var ears = [R([[180, 116], [184, 70], [210, 104]], [4, 8, 4]), R([[228, 102], [250, 66], [256, 112]], [4, 8, 4])];
    var head = E(218, 150, 70, 60);
    var deco = [{ sh: L([[150, 64], [110, 70], [78, 112], [72, 168], [100, 214]], true), stroke: SOFT, width: 5 }].concat(
      eye(200, 144, 14, 0.3), eye(242, 142, 14, 0.3),
      [{ sh: E(232, 166, 8, 6), fill: NAVY }, smile(232, 176, 24, 4), cheek(196, 170, 11), cheek(262, 166, 10),
       { sh: E(222, 236, 22, 24), fill: '#D8B48A', stroke: NAVY, width: 4 },
       { sh: R([[198, 226], [246, 226], [240, 210], [204, 210]], [8, 8, 10, 10]), fill: '#A88452', stroke: NAVY, width: 4 },
       line([[222, 210], [226, 200]], 4),
       { sh: E(194, 246, 13, 9), fill: 'rgba(255,255,255,0.6)', stroke: NAVY, width: 3 }, { sh: E(250, 246, 13, 9), fill: 'rgba(255,255,255,0.6)', stroke: NAVY, width: 3 }]);
    return { pieces: [{ name: 'tail', shapes: [tail], def: '#E9C2A0' }, { name: 'body', shapes: [body] }, { name: 'feet', shapes: feet },
      { name: 'ears', shapes: ears, line: false }, { name: 'head', shapes: [head] }], safe: [216, 160], deco: deco };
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
    if (info.vivid) p.vivid = info.vivid;   // the revealed picture's full colour (Tobi's Chalk Dots); def = the pale default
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

  // ---- parts: one design → its named pieces (3–4 parts each) + a connect-the-dots outline (Tobi's Chalk Dots)
  /* OUTLINE[id] = the picture's outer silhouette as a clockwise (on screen) list of 10–14 vertices in picture px, first
     vertex top-left-ish; inside [40, 560] × [40, 360], every pair ≥ 96 px apart, simple, every vertex within 30 px of the
     silhouette (validate). NAME[id] = the voice key (i18n `pic.<name>`). */
  var NAME = { bus: 'bus', car: 'car', fire_truck: 'firetruck', ice_cream: 'icecream', house: 'house', shop: 'shop',
    balloon: 'balloon', kite: 'kite', scooter: 'scooter', tram: 'tram', tree: 'tree', toy_boat: 'boat',
    party_hat: 'partyhat', cone: 'cone', pizza: 'pizza' };
  var OUTLINE = {
    bus:        [[72, 70], [300, 70], [528, 70], [560, 170], [560, 300], [398, 360], [274, 334], [150, 360], [40, 300], [40, 170]],
    car:        [[196, 84], [296, 84], [396, 84], [470, 192], [560, 250], [440, 350], [300, 302], [162, 350], [40, 290], [130, 192]],
    fire_truck: [[44, 104], [170, 102], [300, 102], [400, 112], [506, 112], [560, 200], [560, 300], [482, 360], [300, 325], [118, 360], [40, 300]],
    ice_cream:  [[164, 67], [300, 40], [436, 67], [492, 150], [456, 250], [394, 360], [300, 330], [206, 360], [144, 250], [108, 150]],
    house:      [[300, 48], [440, 140], [526, 206], [492, 320], [400, 360], [300, 345], [200, 360], [108, 320], [74, 206], [188, 127]],
    shop:       [[64, 44], [300, 44], [536, 44], [556, 140], [536, 240], [536, 360], [300, 360], [64, 360], [64, 240], [44, 140]],
    balloon:    [[245, 42], [355, 42], [442, 92], [448, 190], [375, 265], [356, 360], [244, 360], [225, 265], [152, 190], [158, 92]],
    kite:       [[300, 42], [385, 103], [470, 165], [385, 248], [560, 360], [440, 348], [300, 330], [215, 248], [130, 165], [215, 103]],
    scooter:    [[80, 190], [170, 136], [275, 145], [440, 96], [480, 196], [512, 300], [430, 360], [306, 304], [150, 360], [56, 290]],
    tram:       [[100, 78], [233, 78], [366, 78], [500, 78], [560, 160], [560, 320], [440, 335], [300, 335], [160, 335], [40, 320], [40, 160]],
    tree:       [[190, 44], [300, 40], [410, 44], [520, 96], [478, 189], [380, 214], [300, 360], [220, 214], [120, 180], [75, 95]],
    toy_boat:   [[300, 44], [395, 70], [402, 172], [500, 256], [440, 340], [300, 342], [160, 340], [100, 262], [190, 215], [265, 141]],
    // warm-up shapes: their 3-dot simplification is the thing (a cone / a party hat / a pizza slice)
    party_hat:  [[300, 40], [360, 145], [424, 230], [500, 330], [400, 330], [300, 330], [200, 330], [100, 330], [176, 230], [240, 145]],
    cone:       [[252, 56], [348, 56], [373, 168], [410, 268], [490, 348], [350, 348], [250, 348], [110, 348], [190, 268], [227, 168]],
    pizza:      [[70, 50], [180, 50], [300, 50], [420, 50], [530, 50], [457, 160], [384, 248], [300, 350], [216, 248], [143, 160]]
  };
  /* VIVID[id][part] = the revealed picture's full colour on the dark chalkboard: cheerful, saturated, harmonious (the
     game's answer palette: red #E84A4A, blue #3C8DE8, yellow #FFD23F, green #4CC26B, orange #FF9A2E, pink #FF8FC0). */
  var VIVID = {
    bus: { body: '#FFC93C', roof: '#F4F1E8', door: '#3C8DE8', wheels: '#4A4F5C' },
    car: { body: '#E84A4A', roof: '#FF7B6B', wheels: '#4A4F5C' },
    fire_truck: { body: '#E84A4A', cab: '#FF6A3D', ladder: '#D9DEE6', wheels: '#4A4F5C' },
    ice_cream: { cart: '#7FD6EA', umbrella: '#FF6FA5', wheels: '#4A4F5C' },
    house: { wall: '#FFE38A', roof: '#E84A4A', door: '#8C5A30', chimney: '#C8664A' },
    shop: { wall: '#9EDDC8', awning: '#E84A4A', windows: '#BFE6FF', door: '#8C5A30' },
    balloon: { balloon: '#FF5F7E', stripes: '#FFD23F', basket: '#C08A4E' },
    kite: { kite: '#3C8DE8', tail: '#FFD23F', bows: '#FF6FA5' },
    scooter: { body: '#2EC4A6', seat: '#8C5A30', wheels: '#4A4F5C' },
    tram: { body: '#4CC26B', roof: '#F4F1E8', door: '#FFD23F' },
    tree: { leaves: '#4CC26B', trunk: '#A86B3C', seat: '#3C8DE8' },
    toy_boat: { boat: '#E84A4A', sail: '#FFF8EC', flag: '#3C8DE8' },
    party_hat: { body: '#3C8DE8', stripes: '#FFD23F', pompom: '#FF6FA5' },
    cone: { body: '#FF7A1F', stripes: '#FFFFFF', base: '#5B6577' },
    pizza: { body: '#FFD23F', crust: '#E0A050', pepperoni: '#E84A4A' }
  };
  /* MIN_DOTS[id] (advisory, from the contact sheet docs/art/outlines_parts.png): the smallest N whose simplified outline
     still reads as the thing. Content may prefer templates with minDots ≤ N for small N (warm-up, age 3). */
  var WARM_UP = ['party_hat', 'cone', 'pizza'];   // kept for the 3-dot warm-up rounds (content.js)
  var MIN_DOTS = { bus: 4, car: 5, fire_truck: 4, ice_cream: 4, house: 5, shop: 4, balloon: 5, kite: 3, scooter: 5, tram: 4,
    tree: 4, toy_boat: 5, party_hat: 3, cone: 3, pizza: 3 };
  [['bus', 'drive'], ['car', 'drive'], ['fire_truck', 'drive'], ['ice_cream', 'drive'], ['house', 'glow'], ['shop', 'glow'],
   ['balloon', 'float'], ['kite', 'float'], ['scooter', 'drive'], ['tram', 'drive'], ['tree', 'glow'], ['toy_boat', 'float'],
   ['party_hat', 'float'], ['cone', 'glow'], ['pizza', 'hop']]
    .forEach(function (q) {
      tpl({ id: q[0], kind: 'parts', alive: q[1], name: NAME[q[0]], outline: OUTLINE[q[0]], minDots: MIN_DOTS[q[0]], warmUp: WARM_UP.indexOf(q[0]) >= 0, make: function () {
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
      var an = (opt && opt.animals) || CITY_ANIMALS.slice(0, 2), sizes = opt && opt.sizes, set = slots[an.length];
      if (!set) throw new Error('pictures: ' + id + ' has no layout for ' + an.length + ' animals');
      if (sizes && sizes.length !== an.length) throw new Error('pictures: sizes must match animals');
      var parts = [], deco = [];
      an.forEach(function (a, i) {
        if (!D[a] || CITY_ANIMALS.indexOf(a) < 0) throw new Error('pictures: unknown animal ' + a);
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

  function animalIcon(animal) {   // one animal centred on (0, 0) fitting 200 × 160 (Talk time / previews)
    var d = D[animal] && CITY_ANIMALS.indexOf(animal) >= 0 ? D[animal]() : D.cat();
    var f = figure(d, 'a', fitX(d, 0, 0, 200, 160, 1), { role: 'animal', nameKind: 'animal', nameValue: animal });
    return { id: 'icon_' + animal, kind: 'icon', parts: [f.part], deco: f.deco, under: [] };
  }

  TC.SHAPES = SHAPES;
  TC.CITY_ANIMALS = CITY_ANIMALS;
  TC.PART_NAMES = PART_NAMES;
  TC.Pictures = { TEMPLATES: TEMPLATES, list: list, build: build, hit: hit, validate: validate, shapeD: shapeD, animalIcon: animalIcon,
    hitTest: hitTest, rngOf: rngOf, PART_NAMES: PART_NAMES, ALIVE: ALIVE, DOT_R: DOT_R, MIN_PART: MIN_PART, NAVY: NAVY,
    simplify: simplify, validateOutline: validateOutline, polySimple: polySimple,
    OUTLINE: { min: OUT_MIN, max: OUT_MAX, gap: OUT_GAP, near: OUT_NEAR, box: OUT_BOX, segGap: OUT_SEG } };
})(typeof window !== 'undefined' ? (window.TC = window.TC || {}) : (global.TC = global.TC || {}));
