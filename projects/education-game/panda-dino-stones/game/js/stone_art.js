// BS.StoneArt — code-drawn fossil stones that hop-flip open into sparkly geodes, faces, the dino dig site (rock terrace,
// one ledge per row, pillars, rope fence + dig flags, 4 seasons), colour things, dragonflies, bunting and star for
// Bao's Dino Stones (character artist B). Contract: docs/DESIGN.md §1–§3.
// Classic script; safe to require() in node: document / canvases are only touched lazily inside draw calls (no canvas →
// everything is painted directly, uncached).
//
// Everything is drawn CENTRED at (0,0) in the current transform unless stated:
//   drawLeaf(ctx, w, h, face, open, opt)   (alias drawStone) a round fossil stone in the w × h card: body ≈ 0.96w × 0.86h,
//                                          its BOTTOM resting at y = +h/2 (body centre y = +0.07h). Flip about the
//                                          HORIZONTAL axis: sy = cos(open·π); sy ≥ 0 → the plain stone top (grey-sand,
//                                          speckles, one ammonite print — identical on every stone) scaled vertically by
//                                          sy about the body centre; sy < 0 → the cracked-open geode (cream centre with the
//                                          face, lilac quartz crystal ring, sparkles, jagged crack rim) scaled by −sy;
//                                          a stone-thickness band below the face while turning (never vanishes edge-on);
//                                          open may overshoot to 1.12. The fern frond (bloom) grows from the ledge at the
//                                          stone's lower right (geometry().fern), never wider than x = +0.68w.
//   drawFace(ctx, w, h, face, opt)          the face alone on a cream geode tile (Talk time, title); opt.plain → no tile
//   drawTree(ctx, rect, tree, opt)          NOT centred: the DIG SITE in rect = layout.grid.building
//                                          {x, y, w, h, roofH, pad, rows:[{y (ledge top = stone bottoms), x0, x1}], cw?}
//   drawThing(ctx, obj, colorKey, size)     butterfly | balloon | flower | kite | cup | boot, fits a size × size box
//   drawButterfly(ctx, colorKey, size, flap) a little DRAGONFLY (head up), wingspan ≈ size, flap = phase (rad); hex ok
//   drawGarland(ctx, x0, y0, x1, y1, t)     absolute coords; bunting: small triangle flags on a sagging rope, swaying with t
//   drawStar(ctx, size, text, opt)          as Gigi
//   geometry(w, h, stem)                    the stone's parts in local coords: {top, body, face, bottom, fern, pivot, …}
//   vineY(row, x, t, i, sway)               the ledge top y of the row (flat) = row.y
//
// drawLeaf opt: { light 0..1 (amber match glow + rim), glow 0..1 (soft white-gold hint halo), bloom 0..1.2 (fern unfurls),
//   squash 0..1 (landing squash, anchored at the bottom, widens to keep volume), bounce px / wiggle rad (the picture only),
//   sprite(name, x, y, size), night 0..1 (cool tint), season 0..3 (fern tint only), fern '#hex' (w.building.fern),
//   noFern (true → skip it: the renderer draws drawFern(ctx, x, y, size, bloom, season, color) ledge-fixed itself), alpha }. opt.stem / leaf / vine /
//   flower are ignored (Lolo leftovers). The hop and the rocking are the renderer's transform (about (0, +h/2)).
// face: { kind:'color'|'shape'|'dots'|'number'|'letter'|'text'|'animal'|'home'|'food'|'parity', value, color?, obj?, shape?,
//         sprite?, text?, n?, scale?, parity?:'odd'|'even' (a blue / orange ring round the cream centre on any kind) }
// drawTree tree: the world's w.building {rock, rockDark, ledge, ledgeDark, flag, fern, kind, seed}: rock (ROCKS key | hex,
//   calmed toward sand) = terrace wall + pillars, ledge / ledgeDark = ledge front, flag = one accent pennant (softened),
//   fern = spring moss tint; kind 'block' | 'stack' | 'spire' pillar style (mesa / quarry / cliff and Lolo's kapok / fig /
//   palm map to these); seed = layout variation. Lolo's bark / barkDark / moss / flower still work as a fallback.
// drawTree opt: { season 0..3 (spring moss + flowers | summer dry grass | autumn ginkgo leaves | winter snow caps + cool
//   rock), light 0..1 (cheer glow), night 0..1, t }. Ledge thickness = 0.16·cw where cw = rect.cw if given, else pad / 0.22
//   (pad ≥ 26 → cw ≥ 118 estimate); ledges run 0.3·cw past row.x0 / row.x1.
// Bitmaps cached per (key, size bucket of 2 px, device scale from the context's Y axis): face contents (transparent), the
// stone top, the geode inside per parity, dig sites (≤ 4 bitmaps per season / night, ≤ 2× dpr). Halos, rims, shading,
// the thickness band and the fern are drawn live (a handful of vector paths).
(function (BS) {
  'use strict';

  // ================================================================ palette & colour helpers
  var PALETTE = {
    red: ['#E84A4A', '#A8282E'], blue: ['#3C8DE8', '#1F5BA8'], yellow: ['#FFD23F', '#C99A12'],
    green: ['#4CC26B', '#2A8343'], orange: ['#FF9A2E', '#C4650C'], purple: ['#9B6BE0', '#6840A8'],
    pink: ['#FF8FC0', '#C9558A']
  };
  // the stone (top side, identical on every stone) and the geode inside (DESIGN §3)
  var STONE = { base: '#B8A893', shade: '#8E7F6C', light: '#D9CCB8', line: '#4E4136', speck: '#7A6C5B', fleck: '#EEE5D6',
    side: '#9A8A75', sideDark: '#6F6252', shell: '#A08F7A', shellDark: '#7B6C5A', crack: '#EADFCB' };
  var GEODE = { fill: '#FFF6E4', fill2: '#FBEBD0', rim: '#C9B6E8', line: '#9F8AD0', deep: '#7E68B8', hi: '#E9E0F8', lit: '#FFF1CC' };
  var UNDER = GEODE;   // Lolo's name for the picture side (render / tests may still read UNDER.fill)
  var AMBER = '#FFC857', HINT = '#FFF1C4';
  var FERN = { base: '#7DA650', dark: '#4E7232', light: '#A8C97A' };
  var STEM = { base: '#6E8F3A', dark: '#46612A' };   // flower-thing stems
  var GOLD = AMBER;
  var INK = { ink: '#3D2814', soft: '#EADCC2' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  var THINGS = ['butterfly', 'balloon', 'flower', 'kite', 'cup', 'boot'];
  var DOT_COLORS = ['red', 'blue', 'purple', 'orange', 'red'];   // gem pebbles by n (never yellow/green on the cream)
  // dig-site rock (calm sandy ochres; DESIGN §3: calmer than the answer colours) and pillar styles
  var ROCKS = { sand: ['#DCC29A', '#A98D66'], ochre: ['#DDB989', '#AA8758'], rose: ['#D9B9A0', '#A6836B'], grey: ['#D0C5B2', '#9B8F7C'] };
  var BARKS = ROCKS;   // Lolo's name
  var KINDS = ['block', 'stack', 'spire'];
  var KIND_ALIAS = { kapok: 'block', fig: 'stack', palm: 'spire', mesa: 'block', quarry: 'stack', cliff: 'spire' };
  var SEASON_TINT = [['#CFDDB0', 0.06], ['#F2DDB0', 0.1], ['#E4AE6A', 0.1], ['#C9D0D8', 0.42]];
  var FLAGS = ['#DDA48C', '#7DBDB5', '#E2CB92', '#B9A6DC'];
  var BUNTING = ['#F2B8A0', '#F0DCA8', '#A9D6C9', '#C9B6E8', '#F5C3D6', '#BFD8F0'];
  var WOOD = { base: '#A88560', dark: '#6E543C', rope: '#9C7E5C', ropeDark: '#5E4A36' };
  var MOSS = '#9BBF7A', GINKGO = ['#E6B443', '#C98A2A'], DRYGRASS = ['#CDB273', '#A58C50'], SNOW = ['#FFFFFF', '#D5E2EE'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function hexRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function rgbHex(c) {
    return '#' + c.map(function (v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('').toUpperCase();
  }
  function mix(a, b, t) { var x = hexRgb(a), y = hexRgb(b); return rgbHex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function rgba(hex, a) { var c = hexRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+clamp(num(a, 0), 0, 1)).toFixed(3) + ')'; }
  function lum(hex) {
    var c = hexRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { var la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function chroma(hex) { var c = hexRgb(hex); return (Math.max.apply(null, c) - Math.min.apply(null, c)) / 255; }
  function saturation(hex) {
    var c = hexRgb(hex).map(function (v) { return v / 255; }), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), l = (mx + mn) / 2;
    if (mx === mn) return 0;
    return l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
  }
  function isHex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }

  var COLORS = {};
  Object.keys(PALETTE).forEach(function (k) {
    var base = PALETTE[k][0], dark = PALETTE[k][1];
    COLORS[k] = { base: base, dark: dark, light: mix(base, '#FFFFFF', 0.42), shade: mix(base, dark, 0.5) };
  });
  function col(key) {
    if (COLORS[key]) return COLORS[key];
    if (isHex(key)) {
      var d = mix(key, '#2A1E1A', 0.38);
      return { base: key.toUpperCase(), dark: d, light: mix(key, '#FFFFFF', 0.42), shade: mix(key, d, 0.5) };
    }
    return COLORS.red;
  }
  function pick(v, table, dflt) {   // '#hex' | table key → [base, dark?]
    if (isHex(v)) return [v.toUpperCase(), null];
    if (typeof v === 'string') { var k = v.toLowerCase().replace(/[\s_-]/g, ''); if (table[k]) return [].concat(table[k]); }
    return [].concat(dflt);
  }

  // ================================================================ small path helpers
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function roundPoly(ctx, v, r) {
    var n = v.length;
    ctx.moveTo((v[0][0] + v[n - 1][0]) / 2, (v[0][1] + v[n - 1][1]) / 2);
    for (var i = 0; i < n; i++) {
      var a = v[i], b = v[(i + 1) % n];
      ctx.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, typeof r === 'number' ? r : r[i]);
    }
    ctx.closePath();
  }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2); }
  function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
  function rng(seed) { // mulberry32
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function backOut(x) { x = clamp(x, 0, 1); var c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  // a small pointed leaflet along +x from the origin (length L, width k·L)
  function leaflet(ctx, L, k) {
    var wd = L * (k || 0.36);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(L * 0.25, -wd, L * 0.7, -wd * 0.9, L, 0);
    ctx.bezierCurveTo(L * 0.7, wd * 0.9, L * 0.25, wd, 0, 0);
    ctx.closePath();
  }

  // ================================================================ shapes (unit = s, centred)
  function traceShape(ctx, shape, s) {
    ctx.beginPath();
    switch (shape) {
      case 'square': roundPoly(ctx, [[-0.43 * s, -0.43 * s], [0.43 * s, -0.43 * s], [0.43 * s, 0.43 * s], [-0.43 * s, 0.43 * s]], 0.1 * s); break;
      case 'rect': roundPoly(ctx, [[-0.52 * s, -0.3 * s], [0.52 * s, -0.3 * s], [0.52 * s, 0.3 * s], [-0.52 * s, 0.3 * s]], 0.09 * s); break;
      case 'triangle': roundPoly(ctx, [[0, -0.56 * s], [0.6 * s, 0.46 * s], [-0.6 * s, 0.46 * s]], 0.11 * s); break;
      case 'star': {
        var v = [], rad = [];
        for (var k = 0; k < 10; k++) {
          var ang = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? 0.27 * s : 0.6 * s;
          v.push([Math.cos(ang) * r, Math.sin(ang) * r + 0.06 * s]); rad.push(k % 2 ? 0.05 * s : 0.08 * s);
        }
        roundPoly(ctx, v, rad);
        break;
      }
      case 'heart': {
        ctx.moveTo(0, -0.27 * s);
        ctx.bezierCurveTo(0.08 * s, -0.48 * s, 0.53 * s, -0.5 * s, 0.53 * s, -0.12 * s);
        ctx.bezierCurveTo(0.53 * s, 0.14 * s, 0.22 * s, 0.32 * s, 0, 0.5 * s);
        ctx.bezierCurveTo(-0.22 * s, 0.32 * s, -0.53 * s, 0.14 * s, -0.53 * s, -0.12 * s);
        ctx.bezierCurveTo(-0.53 * s, -0.5 * s, -0.08 * s, -0.48 * s, 0, -0.27 * s);
        ctx.closePath();
        break;
      }
      default: ctx.arc(0, 0, 0.5 * s, 0, Math.PI * 2);
    }
  }
  // a chunky painted shape (sticker-like: white border, cel shade, highlight)
  function drawShapeSolid(ctx, shape, color, size) {
    shape = SHAPES.indexOf(shape) >= 0 ? shape : 'circle';
    var c = col(color), s = size;
    ctx.save();
    ctx.lineJoin = 'round';
    traceShape(ctx, shape, s); ctx.lineWidth = Math.max(3, 0.11 * s); ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    traceShape(ctx, shape, s);
    var g = ctx.createRadialGradient(-0.16 * s, -0.18 * s, 0.03 * s, 0, 0, 0.64 * s);
    g.addColorStop(0, c.light); g.addColorStop(0.45, c.base); g.addColorStop(1, c.shade);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.6, 0.05 * s) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
    var hx = ({ heart: -0.27, triangle: -0.14, rect: -0.3, star: -0.12, square: -0.22 }[shape] || -0.2) * s;
    var hy = ({ heart: -0.18, triangle: 0.02, rect: -0.13, star: -0.1, square: -0.22 }[shape] || -0.2) * s;
    ell(ctx, hx, hy, 0.1 * s, 0.05 * s, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    ctx.restore();
  }

  // ================================================================ things (colour faces) — unit s, fit in s × s
  // outline colour / width factor: yellow gets a darker, 1.5× outline so it reads on the cream underside (QA)
  var YELLOW_LINE = '#A87A00';
  function lineCol(c) { return c.base === PALETTE.yellow[0] ? YELLOW_LINE : c.dark; }
  function lineK(c) { return c.base === PALETTE.yellow[0] ? 1.5 : 1; }
  function outline(ctx, c, s, k) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, (k || 0.045) * s) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke(); }
  function shine(ctx, x, y, rx, ry, rot, a) { ell(ctx, x, y, rx, ry, rot); ctx.fillStyle = 'rgba(255,255,255,' + (a || 0.75) + ')'; ctx.fill(); }

  // butterfly: wingspan ≈ s, open = 0..1 (wing x-scale), front view
  function butterflyBody(ctx, c, s, open) {
    var k = clamp(open, 0.12, 1);
    var body = '#4A3A30', bodyD = '#2E241E';
    function wingUp() {   // right upper wing in wing space
      ctx.beginPath(); ctx.moveTo(0.02 * s, -0.04 * s);
      ctx.bezierCurveTo(0.1 * s, -0.36 * s, 0.38 * s, -0.46 * s, 0.47 * s, -0.33 * s);
      ctx.bezierCurveTo(0.54 * s, -0.2 * s, 0.4 * s, -0.04 * s, 0.03 * s, 0.02 * s);
      ctx.closePath();
    }
    function wingLo() {
      ctx.beginPath(); ctx.moveTo(0.03 * s, 0.02 * s);
      ctx.bezierCurveTo(0.3 * s, 0.02 * s, 0.4 * s, 0.18 * s, 0.33 * s, 0.31 * s);
      ctx.bezierCurveTo(0.26 * s, 0.42 * s, 0.08 * s, 0.32 * s, 0.02 * s, 0.1 * s);
      ctx.closePath();
    }
    for (var side = -1; side <= 1; side += 2) {
      ctx.save(); ctx.scale(side * k, 1);
      wingLo(); ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.04);
      ell(ctx, 0.22 * s, 0.2 * s, 0.05 * s, 0.05 * s, 0); ctx.fillStyle = c.light; ctx.fill();
      wingUp(); ctx.fillStyle = c.base; ctx.fill();
      ctx.save(); wingUp(); ctx.clip();
      ell(ctx, 0.36 * s, -0.3 * s, 0.13 * s, 0.1 * s, -0.4); ctx.fillStyle = rgba(c.dark, 0.35); ctx.fill();
      ctx.restore();
      wingUp(); outline(ctx, c, s, 0.04);
      ell(ctx, 0.3 * s, -0.24 * s, 0.075 * s, 0.065 * s, 0); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
      ell(ctx, 0.3 * s, -0.24 * s, 0.035 * s, 0.03 * s, 0); ctx.fillStyle = c.dark; ctx.fill();
      shine(ctx, 0.16 * s, -0.22 * s, 0.05 * s, 0.025 * s, -0.9, 0.6);
      ctx.restore();
    }
    // antennae
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.2, 0.025 * s); ctx.strokeStyle = bodyD;
    [-1, 1].forEach(function (sd) {
      ctx.beginPath(); ctx.moveTo(sd * 0.02 * s, -0.2 * s); ctx.quadraticCurveTo(sd * 0.05 * s, -0.36 * s, sd * 0.14 * s, -0.4 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(sd * 0.14 * s, -0.4 * s, Math.max(1.2, 0.03 * s), 0, Math.PI * 2); ctx.fillStyle = bodyD; ctx.fill();
    });
    // body
    ell(ctx, 0, 0.04 * s, 0.05 * s, 0.24 * s, 0); ctx.fillStyle = body; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.02 * s); ctx.strokeStyle = bodyD; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -0.2 * s, 0.065 * s, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ell(ctx, -0.015 * s, -0.04 * s, 0.015 * s, 0.08 * s, 0); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
  }
  function thingButterfly(ctx, c, s) { ctx.translate(0, 0.02 * s); butterflyBody(ctx, c, s * 1.05, 1); }

  function balloonBody(ctx, c, s, cx, cy) {
    function body() {
      ctx.beginPath(); ctx.moveTo(cx, cy - 0.38 * s);
      ctx.bezierCurveTo(cx + 0.2 * s, cy - 0.38 * s, cx + 0.31 * s, cy - 0.22 * s, cx + 0.31 * s, cy - 0.04 * s);
      ctx.bezierCurveTo(cx + 0.31 * s, cy + 0.16 * s, cx + 0.16 * s, cy + 0.34 * s, cx, cy + 0.37 * s);
      ctx.bezierCurveTo(cx - 0.16 * s, cy + 0.34 * s, cx - 0.31 * s, cy + 0.16 * s, cx - 0.31 * s, cy - 0.04 * s);
      ctx.bezierCurveTo(cx - 0.31 * s, cy - 0.22 * s, cx - 0.2 * s, cy - 0.38 * s, cx, cy - 0.38 * s);
      ctx.closePath();
    }
    poly(ctx, [[cx, cy + 0.35 * s], [cx + 0.055 * s, cy + 0.43 * s], [cx - 0.055 * s, cy + 0.43 * s]]);
    ctx.fillStyle = c.shade; ctx.fill(); outline(ctx, c, s, 0.03);
    body(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ell(ctx, cx + 0.2 * s, cy + 0.12 * s, 0.3 * s, 0.36 * s, 0.3); ctx.fillStyle = rgba(c.dark, 0.25); ctx.fill();
    ell(ctx, cx - 0.12 * s, cy - 0.16 * s, 0.16 * s, 0.18 * s, 0); ctx.fillStyle = rgba(c.light, 0.55); ctx.fill();
    ctx.restore();
    body(); outline(ctx, c, s);
    shine(ctx, cx - 0.14 * s, cy - 0.2 * s, 0.06 * s, 0.1 * s, 0.5, 0.85);
  }
  function thingBalloon(ctx, c, s) {
    ctx.beginPath(); ctx.moveTo(0, 0.31 * s);
    ctx.bezierCurveTo(0.08 * s, 0.37 * s, -0.08 * s, 0.43 * s, 0.03 * s, 0.5 * s);
    ctx.lineWidth = Math.max(1.2, 0.025 * s); ctx.strokeStyle = '#8C7B6E'; ctx.lineCap = 'round'; ctx.stroke();
    balloonBody(ctx, c, s * 1.08, 0, -0.1 * s);
  }

  function thingFlower(ctx, c, s) {
    // stem + two leaves (olive, never answer green) then a 5-petal daisy-like bloom
    ctx.beginPath(); ctx.moveTo(0, 0.02 * s); ctx.quadraticCurveTo(0.05 * s, 0.25 * s, 0, 0.5 * s);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.4, 0.08 * s); ctx.strokeStyle = STEM.dark; ctx.stroke();
    ctx.lineWidth = Math.max(1.4, 0.045 * s); ctx.strokeStyle = STEM.base; ctx.stroke();
    [[0.02, 0.33, -0.5, 1], [0.01, 0.4, Math.PI + 0.5, -1]].forEach(function (L) {
      ctx.save(); ctx.translate(L[0] * s, L[1] * s); ctx.rotate(L[2]);
      leaflet(ctx, 0.22 * s, 0.42); ctx.fillStyle = STEM.base; ctx.fill(); ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = STEM.dark; ctx.stroke();
      ctx.restore();
    });
    ctx.translate(0, -0.14 * s); ctx.scale(1.15, 1.15);
    var R = 0.3 * s;
    for (var p = 0; p < 5; p++) {
      var a = p * Math.PI * 2 / 5 - Math.PI / 2;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0.06 * s, 0);
      ctx.bezierCurveTo(0.12 * s, -0.17 * s, R + 0.06 * s, -0.17 * s, R + 0.04 * s, 0);
      ctx.bezierCurveTo(R + 0.06 * s, 0.17 * s, 0.12 * s, 0.17 * s, 0.06 * s, 0);
      ctx.closePath();
      ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.04);
      ell(ctx, R * 0.62, -0.035 * s, 0.07 * s, 0.03 * s, 0); ctx.fillStyle = rgba(c.light, 0.85); ctx.fill();
      ctx.restore();
    }
    var cc = c.base === COLORS.yellow.base ? COLORS.orange : COLORS.yellow;
    ctx.beginPath(); ctx.arc(0, 0, 0.12 * s, 0, Math.PI * 2);
    ctx.fillStyle = cc.base; ctx.fill(); ctx.lineWidth = Math.max(1.2, 0.035 * s); ctx.strokeStyle = lineCol(cc); ctx.stroke();
    [[-0.04, -0.03], [0.04, -0.02], [0, 0.04]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0] * s, d[1] * s, 0.017 * s, 0, Math.PI * 2); ctx.fillStyle = cc.dark; ctx.fill(); });
    shine(ctx, -0.05 * s, -0.06 * s, 0.03 * s, 0.018 * s, -0.7, 0.85);
  }

  function thingKite(ctx, c, s) {
    ctx.translate(-0.06 * s, -0.04 * s);
    ctx.beginPath(); ctx.moveTo(0.03 * s, 0.2 * s);
    ctx.bezierCurveTo(0.2 * s, 0.26 * s, 0.04 * s, 0.38 * s, 0.22 * s, 0.42 * s);
    ctx.bezierCurveTo(0.34 * s, 0.45 * s, 0.3 * s, 0.52 * s, 0.42 * s, 0.52 * s);
    ctx.lineWidth = Math.max(1.2, 0.022 * s); ctx.strokeStyle = '#8C7B6E'; ctx.lineCap = 'round'; ctx.stroke();
    [[0.11, 0.29, 0.6], [0.2, 0.41, -0.2], [0.34, 0.49, 0.3]].forEach(function (b) {
      ctx.save(); ctx.translate(b[0] * s, b[1] * s); ctx.rotate(b[2]);
      poly(ctx, [[0, 0], [-0.07 * s, -0.04 * s], [-0.07 * s, 0.04 * s]]); ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.022);
      poly(ctx, [[0, 0], [0.07 * s, -0.04 * s], [0.07 * s, 0.04 * s]]); ctx.fillStyle = c.base; ctx.fill(); outline(ctx, c, s, 0.022);
      ctx.restore();
    });
    ctx.save(); ctx.rotate(-0.12);
    var T = [0, -0.44 * s], R = [0.3 * s, -0.13 * s], B = [0, 0.24 * s], L = [-0.3 * s, -0.13 * s], C = [0, -0.13 * s];
    poly(ctx, [T, R, B, L]); ctx.fillStyle = c.base; ctx.fill();
    poly(ctx, [T, C, L]); ctx.fillStyle = c.light; ctx.fill();
    poly(ctx, [C, R, B]); ctx.fillStyle = c.shade; ctx.fill();
    ctx.lineWidth = Math.max(1, 0.025 * s); ctx.strokeStyle = rgba(c.dark, 0.75);
    ctx.beginPath(); ctx.moveTo(T[0], T[1]); ctx.lineTo(B[0], B[1]); ctx.moveTo(L[0], L[1]); ctx.lineTo(R[0], R[1]); ctx.stroke();
    ctx.beginPath(); roundPoly(ctx, [T, R, B, L], 0.03 * s); outline(ctx, c, s);
    shine(ctx, -0.1 * s, -0.2 * s, 0.05 * s, 0.022 * s, -0.8, 0.8);
    ctx.restore();
  }

  function thingCup(ctx, c, s) {
    ctx.translate(-0.04 * s, 0.02 * s);
    ell(ctx, 0.04 * s, 0.33 * s, 0.46 * s, 0.085 * s, 0); ctx.fillStyle = '#FBF7EE'; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.03 * s); ctx.strokeStyle = '#A8927A'; ctx.stroke();
    ell(ctx, 0.04 * s, 0.33 * s, 0.28 * s, 0.045 * s, 0); ctx.fillStyle = '#EDE3D3'; ctx.fill();
    ctx.beginPath(); ctx.arc(0.31 * s, 0.04 * s, 0.12 * s, -Math.PI / 2 - 0.2, Math.PI / 2 + 0.2);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, 0.12 * s) * (lineK(c) > 1 ? 1.15 : 1); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ctx.lineWidth = Math.max(1.6, 0.065 * s); ctx.strokeStyle = c.base; ctx.stroke();
    function mug() {
      ctx.beginPath(); ctx.moveTo(-0.3 * s, -0.18 * s); ctx.lineTo(0.32 * s, -0.18 * s);
      ctx.lineTo(0.29 * s, 0.2 * s); ctx.quadraticCurveTo(0.28 * s, 0.3 * s, 0.18 * s, 0.3 * s);
      ctx.lineTo(-0.16 * s, 0.3 * s); ctx.quadraticCurveTo(-0.26 * s, 0.3 * s, -0.27 * s, 0.2 * s); ctx.closePath();
    }
    mug(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); mug(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.28); ctx.fillRect(0.15 * s, -0.2 * s, 0.2 * s, 0.52 * s);
    ctx.fillStyle = rgba(c.light, 0.8);
    [[-0.14, 0.02], [0.06, 0.12], [-0.04, -0.06], [0.16, -0.04], [-0.17, 0.2]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0] * s, p[1] * s, 0.035 * s, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    mug(); outline(ctx, c, s);
    ell(ctx, 0.01 * s, -0.18 * s, 0.31 * s, 0.065 * s, 0); ctx.fillStyle = c.light; ctx.fill(); outline(ctx, c, s, 0.035);
    ell(ctx, 0.01 * s, -0.175 * s, 0.25 * s, 0.042 * s, 0); ctx.fillStyle = '#8A5A3C'; ctx.fill();
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, 0.035 * s); ctx.strokeStyle = 'rgba(150,140,120,0.6)';
    [-0.08, 0.1].forEach(function (x) {
      ctx.beginPath(); ctx.moveTo(x * s, -0.26 * s);
      ctx.bezierCurveTo((x - 0.06) * s, -0.32 * s, (x + 0.06) * s, -0.38 * s, x * s, -0.45 * s); ctx.stroke();
    });
    shine(ctx, -0.2 * s, -0.05 * s, 0.025 * s, 0.07 * s, 0, 0.7);
  }

  function thingBoot(ctx, c, s) {
    ctx.translate(-0.06 * s, 0.02 * s);
    function boot() {
      ctx.beginPath(); ctx.moveTo(-0.24 * s, -0.4 * s); ctx.lineTo(0.1 * s, -0.4 * s);
      ctx.lineTo(0.1 * s, 0.06 * s);
      ctx.bezierCurveTo(0.22 * s, 0.07 * s, 0.42 * s, 0.1 * s, 0.44 * s, 0.26 * s);
      ctx.quadraticCurveTo(0.45 * s, 0.38 * s, 0.34 * s, 0.38 * s);
      ctx.lineTo(-0.2 * s, 0.38 * s); ctx.quadraticCurveTo(-0.26 * s, 0.38 * s, -0.26 * s, 0.32 * s);
      ctx.closePath();
    }
    boot(); ctx.fillStyle = c.base; ctx.fill();
    ctx.save(); boot(); ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.28); ctx.fillRect(0.0, -0.42 * s, 0.12 * s, 0.5 * s);
    ctx.beginPath(); ctx.moveTo(0.1 * s, 0.12 * s); ctx.quadraticCurveTo(0.36 * s, 0.14 * s, 0.46 * s, 0.3 * s); ctx.lineTo(0.46 * s, 0.4 * s); ctx.lineTo(0.1 * s, 0.4 * s); ctx.fill();
    ctx.fillStyle = c.dark; ctx.fillRect(-0.3 * s, 0.31 * s, 0.8 * s, 0.08 * s);
    ctx.restore();
    boot(); outline(ctx, c, s);
    rr(ctx, -0.28 * s, -0.47 * s, 0.42 * s, 0.11 * s, 0.04 * s); ctx.fillStyle = c.light; ctx.fill(); outline(ctx, c, s, 0.035);
    ctx.beginPath(); ctx.arc(0.13 * s, -0.415 * s, 0.05 * s, -Math.PI / 2 - 0.3, Math.PI / 2 + 0.3); ctx.lineWidth = Math.max(1.6, 0.035 * s); ctx.strokeStyle = lineCol(c); ctx.stroke();
    shine(ctx, -0.16 * s, -0.17 * s, 0.025 * s, 0.11 * s, 0, 0.7);
  }

  var THING_FN = { butterfly: thingButterfly, balloon: thingBalloon, flower: thingFlower, kite: thingKite, cup: thingCup, boot: thingBoot };
  function drawThing(ctx, obj, colorKey, size) {
    var fn = THING_FN[obj] || thingBalloon;
    ctx.save(); fn(ctx, col(colorKey), num(size, 80)); ctx.restore();
  }

  // ================================================================ star (as Gigi)
  function starPath(ctx, s, ro, ri) {
    var v = [], rad = [];
    for (var k = 0; k < 10; k++) {
      var ang = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? ri : ro;
      v.push([Math.cos(ang) * r * s, Math.sin(ang) * r * s + 0.03 * s]); rad.push(k % 2 ? 0.04 * s : 0.08 * s);
    }
    ctx.beginPath(); roundPoly(ctx, v, rad);
  }
  function fitFont(ctx, text, maxW, px, weight) {
    ctx.font = (weight || 900) + ' ' + px + 'px ' + FONT;
    var w = ctx.measureText(text).width;
    if (w > maxW) { px = Math.max(6, px * maxW / w); ctx.font = (weight || 900) + ' ' + px + 'px ' + FONT; }
    return px;
  }
  function centredText(ctx, text, x, y, fill, outlineC, olw) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var m = ctx.measureText(text), asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
    var by = (asc != null && desc != null && asc + desc > 0) ? y + (asc - desc) / 2 : y + parseFloat(String(ctx.font).replace(/^\D*?(\d+(\.\d+)?)px.*$/, '$1')) * 0.35;
    if (outlineC) { ctx.lineJoin = 'round'; ctx.lineWidth = olw; ctx.strokeStyle = outlineC; ctx.strokeText(text, x, by); }
    ctx.fillStyle = fill; ctx.fillText(text, x, by);
  }
  function drawStar(ctx, size, text, opt) {
    var s = num(size, 40), tw = (opt && opt.twinkle) || 0;
    ctx.save();
    var g = ctx.createRadialGradient(0, 0, 0.15 * s, 0, 0, 0.85 * s);
    g.addColorStop(0, 'rgba(255,240,170,0.75)'); g.addColorStop(0.55, 'rgba(255,220,110,0.28)'); g.addColorStop(1, 'rgba(255,220,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 0.85 * s, 0, Math.PI * 2); ctx.fill();
    starPath(ctx, s, 0.52, 0.27);
    var lg = ctx.createLinearGradient(-0.3 * s, -0.4 * s, 0.3 * s, 0.4 * s);
    lg.addColorStop(0, '#FFE58A'); lg.addColorStop(0.5, '#FFC83A'); lg.addColorStop(1, '#F5A623');
    ctx.fillStyle = lg; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.4, 0.045 * s); ctx.strokeStyle = '#C98612'; ctx.stroke();
    ell(ctx, -0.13 * s, -0.17 * s, 0.07 * s, 0.035 * s, -0.8); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    if (text != null && text !== '') {
      var str = String(text);
      fitFont(ctx, str, 0.5 * s, Math.round(0.34 * s));
      centredText(ctx, str, 0, 0.05 * s, '#5A3208', 'rgba(255,248,215,0.9)', Math.max(1.5, 0.05 * s));
    }
    if (tw > 0) {
      ctx.save(); ctx.translate(0.36 * s, -0.36 * s); ctx.scale(tw, tw);
      ctx.beginPath();
      ctx.moveTo(0, -0.16 * s); ctx.quadraticCurveTo(0, 0, 0.16 * s, 0); ctx.quadraticCurveTo(0, 0, 0, 0.16 * s);
      ctx.quadraticCurveTo(0, 0, -0.16 * s, 0); ctx.quadraticCurveTo(0, 0, 0, -0.16 * s);
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }

  // ================================================================ dots = round jungle berries in a dice layout
  var DOTS = {
    1: [1, 1, [[0, 0]]],
    2: [2, 2, [[1, 0], [0, 1]]],
    3: [3, 3, [[2, 0], [1, 1], [0, 2]]],
    4: [2, 2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
    5: [3, 3, [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]],
    6: [2, 3, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]],
    7: [3, 3, [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]]],
    8: [2, 4, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3]]],
    9: [3, 3, [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]],
    10: [2, 5, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3], [0, 4], [1, 4]]],
    11: [3, 4, [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2], [0, 3], [2, 3], [1, 0.5], [1, 1.5], [1, 2.5]]],
    12: [3, 4, [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3]]]
  };
  function drawBerry(ctx, r, c) {
    var g = ctx.createRadialGradient(-0.32 * r, -0.36 * r, 0.05 * r, 0, 0, r);
    g.addColorStop(0, mix(c.light, '#FFFFFF', 0.4)); g.addColorStop(0.45, c.base); g.addColorStop(1, c.shade);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.2, 0.13 * r) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ell(ctx, -0.34 * r, -0.36 * r, 0.24 * r, 0.15 * r, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fill();
    // a tiny second glint: a polished gem pebble
    ell(ctx, 0.36 * r, 0.34 * r, 0.1 * r, 0.06 * r, -0.7); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  }
  function drawBerries(ctx, n, bw, bh, colorKey) {
    n = clamp(n | 0, 1, 12);
    var L = DOTS[n], cols = L[0], rows = L[1], c = col(colorKey || DOT_COLORS[(n - 1) % DOT_COLORS.length]);
    var cw = bw / cols, ch = bh / rows;
    var r = Math.min(cw, ch) * 0.36;
    if (n === 2 || n === 3) r = bw * (n === 2 ? 0.19 : 0.15);   // diagonal layouts: stay inside the round geode
    r = Math.min(r, bw * (n === 1 ? 0.27 : n <= 3 ? 0.2 : n === 4 ? 0.19 : n <= 6 ? 0.15 : 0.12));
    var gx = n <= 3 ? r * (n === 3 ? 2.2 : 2.35) : Math.min(cw, r * 2.9), gy = n <= 3 ? r * (n === 3 ? 2.2 : 2.35) : Math.min(ch, r * 2.9);
    var x0 = -gx * (cols - 1) / 2, y0 = -gy * (rows - 1) / 2 + 0.06 * r;
    L[2].forEach(function (p) { ctx.save(); ctx.translate(x0 + p[0] * gx, y0 + p[1] * gy); drawBerry(ctx, r, c); ctx.restore(); });
  }

  // ================================================================ offscreen cache
  var cache = {}, cacheN = 0, CACHE_MAX = 160;
  var tcache = [], TCACHE_MAX = 4;
  function makeCanvas(wpx, hpx) {
    if (typeof document !== 'undefined' && document && document.createElement) {
      var c = document.createElement('canvas'); c.width = wpx; c.height = hpx; return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(wpx, hpx);
    return null;
  }
  function ctxScale(ctx) {
    try {
      if (ctx.getTransform) { var m = ctx.getTransform(); var s = Math.sqrt(m.c * m.c + m.d * m.d); if (s > 0 && isFinite(s)) return s; }
    } catch (e) { /* ignore */ }
    return (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  }
  function bucket(v) { return Math.max(8, Math.round(v / 2) * 2); }
  // paints painter(c, W, H) centred into a cached bitmap of the bucketed size and blits it scaled to w × h at (cx, cy)
  function cached(ctx, id, w, h, painter, pad, cx, cy) {
    pad = pad || 2; cx = cx || 0; cy = cy || 0;
    var dpr = Math.min(4, Math.max(1, Math.round(ctxScale(ctx) * 2) / 2));
    var W = bucket(w), H = bucket(h);
    var key = id + '@' + W + 'x' + H + '@' + dpr, e = cache[key];
    if (!e) {
      var cv = makeCanvas(Math.ceil((W + 2 * pad) * dpr), Math.ceil((H + 2 * pad) * dpr));
      if (!cv) { ctx.save(); ctx.translate(cx, cy); ctx.scale(w / W, h / H); painter(ctx, W, H); ctx.restore(); return; }
      var c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, (W / 2 + pad) * dpr, (H / 2 + pad) * dpr);
      painter(c, W, H);
      if (cacheN >= CACHE_MAX) { cache = {}; cacheN = 0; }
      e = cache[key] = { cv: cv, W: W, H: H, pad: pad };
      cacheN++;
    }
    var kx = w / e.W, ky = h / e.H;
    ctx.drawImage(e.cv, cx + (-e.W / 2 - e.pad) * kx, cy + (-e.H / 2 - e.pad) * ky, (e.W + 2 * e.pad) * kx, (e.H + 2 * e.pad) * ky);
  }

  // ================================================================ faces
  function parityOf(face) {
    if (!face) return null;
    if (face.parity === 'odd' || face.parity === 'even') return face.parity;
    if (face.kind === 'parity') { var n = face.n != null ? face.n : +face.value; return isFinite(n) ? (n % 2 ? 'odd' : 'even') : null; }
    return null;
  }
  function isSticker(kind) { return kind === 'animal' || kind === 'food' || kind === 'home'; }
  function faceKind(face) {
    var k = face.kind;
    if (k === 'parity') k = face.dots || face.show === 'dots' || face.as === 'dots' ? 'dots' : 'number';
    return k;
  }
  function faceSig(f) {
    if (!f) return 'none';
    return [faceKind(f), isSticker(f.kind) ? '' : f.value, f.color, f.obj, f.shape, f.n, f.text, f.scale].join('|');
  }
  function stickerName(face) {
    if (face.sprite) return face.sprite;
    var pre = face.kind === 'food' ? 'food_' : face.kind === 'home' ? 'home_' : 'animal_';
    return pre + face.value;
  }
  // the face content alone, transparent background, centred in a bw × bh box (cached)
  function paintContent(ctx, bw, bh, face) {
    var k = face.scale == null ? 1 : num(face.scale, 1), kind = faceKind(face);
    ctx.save();
    if (kind !== 'shape') ctx.scale(k, k);
    switch (kind) {
      case 'color': {
        var sz = Math.min(bw * 1.0, bh * 1.0);
        drawThing(ctx, face.obj || 'balloon', face.color || face.value, sz);
        break;
      }
      case 'shape': {
        var sh = face.shape || face.value; if (SHAPES.indexOf(sh) < 0) sh = 'circle';
        var ls = Math.min(bw, bh) * (sh === 'rect' ? 0.88 : sh === 'triangle' ? 0.84 : sh === 'star' ? 0.9 : sh === 'heart' ? 0.9 : 0.8) * k;
        drawShapeSolid(ctx, sh, face.color || 'red', ls);
        break;
      }
      case 'dots': drawBerries(ctx, face.n != null ? face.n : +face.value, bw, bh, face.color); break;
      case 'animal': case 'food': case 'home': break;   // sprite drawn live by opt.sprite (shadow painted below)
      default: {
        var str = String(face.text != null ? face.text : face.value != null ? face.value : face.n != null ? face.n : '?');
        var isText = kind === 'text' || str.length > 2;
        var px = isText ? 0.4 * bh : str.length === 2 ? 0.7 * bh : 0.88 * bh;
        px = fitFont(ctx, str, bw * (isText ? 1.12 : str.length === 2 ? 0.62 : 1.0), Math.round(px));
        centredText(ctx, str, 0.02 * bw, 0.03 * bh, INK.soft);
        centredText(ctx, str, 0, 0, INK.ink);
      }
    }
    ctx.restore();
    if (isSticker(kind)) {
      var A = stickerBox(bw, bh, k);
      var rb = 0.46 * A.size;
      var gb = ctx.createRadialGradient(0, A.y, rb * 0.2, 0, A.y, rb);
      gb.addColorStop(0, rgba('#F4E6CC', 0.9)); gb.addColorStop(1, rgba('#EAD7B6', 0.9));
      ctx.beginPath(); ctx.arc(0, A.y, rb, 0, Math.PI * 2); ctx.fillStyle = gb; ctx.fill();
      ctx.lineWidth = Math.max(1.2, 0.025 * A.size); ctx.strokeStyle = rgba('#C9A97E', 0.7); ctx.stroke();
      ell(ctx, 0, A.ground + 0.015 * A.sz, 0.34 * A.sz * k, 0.055 * A.sz * Math.max(0.7, k), 0);
      ctx.fillStyle = 'rgba(110,80,40,0.16)'; ctx.fill();
    }
  }
  // sticker box (animals / foods): sz = full box, ground = y of the sticker feet (stickers ≈ 110/128 of the box)
  function stickerBox(bw, bh, k) {
    var sz = Math.min(bw * 1.1, bh * 1.1), ground = 0.43 * sz;
    if (ground > bh * 0.5) ground = bh * 0.5;
    return { sz: sz, ground: ground, y: ground - 0.43 * sz * k, size: sz * k };
  }
  function drawContent(ctx, face, box, opt) {
    var bounce = num(opt && opt.bounce, 0), wig = num(opt && opt.wiggle, 0);
    ctx.save();
    ctx.translate(box.cx, box.cy - bounce);
    if (wig) { ctx.translate(0, box.h * 0.3); ctx.rotate(wig); ctx.translate(0, -box.h * 0.3); }
    cached(ctx, 'c:' + faceSig(face), box.w, box.h, function (c, W, H) { paintContent(c, W, H, face); }, Math.ceil(0.3 * box.w));
    if (isSticker(face.kind) && opt && typeof opt.sprite === 'function') {
      var A = stickerBox(box.w, box.h, face.scale == null ? 1 : num(face.scale, 1));
      opt.sprite(stickerName(face), 0, A.y, A.size);
    }
    ctx.restore();
  }

  // ================================================================ dragonfly (drawButterfly) — head up, top view
  function drawDragonfly(ctx, colorKey, size, flap) {
    var s = Math.max(4, num(size, 40)), f = num(flap, 0), c = col(colorKey);
    var ink = '#3A2E2A';
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // wings: 4 translucent blades from the thorax; flapping = foreshortening (x scale) + a small sweep
    var wings = [[-0.2, -0.18, 0.5, 0.11, f], [-0.13, 0.16, 0.46, 0.1, f + 1.9]];   // [y, sweep, length, width, phase]
    for (var p = 1; p >= 0; p--) {
      var W = wings[p], k = 0.3 + 0.7 * Math.abs(Math.cos(W[4])), sw = W[1] + 0.22 * Math.sin(W[4]);
      for (var sd = -1; sd <= 1; sd += 2) {
        ctx.save(); ctx.translate(0, W[0] * s); ctx.scale(sd * k, 1); ctx.rotate(sw);
        var L = W[2] * s, wd = W[3] * s;
        ctx.beginPath(); ctx.moveTo(0.02 * s, -0.01 * s);
        ctx.bezierCurveTo(0.25 * L, -wd * 1.05, 0.8 * L, -wd * 0.95, L, -wd * 0.15);
        ctx.bezierCurveTo(1.04 * L, wd * 0.45, 0.6 * L, wd * 0.75, 0.02 * s, 0.03 * s);
        ctx.closePath();
        var g = ctx.createLinearGradient(0, 0, L, 0);
        g.addColorStop(0, rgba(c.light, 0.7)); g.addColorStop(1, 'rgba(235,248,255,0.55)');
        ctx.fillStyle = g; ctx.fill();
        ctx.lineWidth = Math.max(0.8, 0.018 * s); ctx.strokeStyle = rgba(c.dark, 0.7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0.03 * s, 0); ctx.quadraticCurveTo(0.5 * L, -wd * 0.35, 0.95 * L, -wd * 0.12);
        ctx.lineWidth = Math.max(0.6, 0.01 * s); ctx.strokeStyle = rgba(c.dark, 0.35); ctx.stroke();
        ell(ctx, 0.86 * L, -wd * 0.3, 0.05 * L, 0.18 * wd, 0); ctx.fillStyle = rgba(c.dark, 0.8); ctx.fill();   // wing spot
        ell(ctx, 0.35 * L, -wd * 0.45, 0.16 * L, 0.12 * wd, 0); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
        ctx.restore();
      }
    }
    // abdomen (segmented, thin) + thorax + big-eyed head
    ctx.beginPath(); ctx.moveTo(-0.035 * s, -0.08 * s); ctx.quadraticCurveTo(-0.03 * s, 0.25 * s, -0.012 * s, 0.48 * s);
    ctx.quadraticCurveTo(0, 0.52 * s, 0.012 * s, 0.48 * s); ctx.quadraticCurveTo(0.03 * s, 0.25 * s, 0.035 * s, -0.08 * s); ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(0.9, 0.02 * s) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ctx.lineWidth = Math.max(0.7, 0.012 * s); ctx.strokeStyle = rgba(c.dark, 0.7);
    for (var i = 0; i < 5; i++) { var y = (0.02 + i * 0.085) * s, hw = (0.032 - i * 0.004) * s; ctx.beginPath(); ctx.moveTo(-hw, y); ctx.lineTo(hw, y); ctx.stroke(); }
    ell(ctx, 0, -0.15 * s, 0.065 * s, 0.09 * s, 0); ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(0.9, 0.02 * s) * lineK(c); ctx.strokeStyle = lineCol(c); ctx.stroke();
    ell(ctx, -0.02 * s, -0.17 * s, 0.02 * s, 0.04 * s, 0); ctx.fillStyle = rgba(c.light, 0.9); ctx.fill();
    [-1, 1].forEach(function (sd) {
      ctx.beginPath(); ctx.arc(sd * 0.045 * s, -0.27 * s, 0.055 * s, 0, Math.PI * 2);
      ctx.fillStyle = mix(c.dark, ink, 0.5); ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.015 * s); ctx.strokeStyle = ink; ctx.stroke();
      ctx.beginPath(); ctx.arc(sd * 0.045 * s - 0.015 * s, -0.29 * s, 0.018 * s, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    });
    ctx.restore();
  }

  // ================================================================ stone geometry (local coords, card centred in w × h)
  function geometry(w, h, stem) {
    w = Math.max(1, num(w, 120)); h = Math.max(1, num(h, w));
    var cy = 0.07 * h, rx = 0.48 * w, ry = 0.43 * h;
    var fw = 0.6 * w, fh = 0.58 * w;
    var fern = { x: 0.4 * w, y: h / 2, size: 0.6 * h };   // = world bloomDx 0.40
    return {
      w: w, h: h, stem: 0, top: cy - ry, notch: cy - ry, tip: { x: 0, y: h / 2 },
      body: { cx: 0, cy: cy, rx: rx, ry: ry, w: 2 * rx, h: 2 * ry },
      // face: x / y = the centre of the cream geode circle; cx / cy / w / h = the picture box (centred there)
      face: { x: 0, y: cy, r: 0.355 * w, rx: 0.355 * w, ry: Math.min(0.335 * w, 0.39 * h), cx: 0, cy: cy, w: fw, h: Math.min(fh, 0.66 * h) },
      bottom: [0, h / 2], fern: fern, orchid: { x: fern.x, y: fern.y, r: 0.12 * w },
      thick: 0.18 * h, pivot: { x: 0, y: h / 2 }
    };
  }
  // the pebble outline centred at (0,0), half sizes a × b: rounder top, flatter bottom, a few gentle lumps (same on all)
  var BODY_N = 64, bodyUnit = null;
  function bodyPts() {
    if (bodyUnit) return bodyUnit;
    bodyUnit = [];
    for (var i = 0; i < BODY_N; i++) {
      var t = i / BODY_N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      var n = s > 0 ? 2.9 : 2.15;   // y down: s > 0 = bottom half (flatter)
      var x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n), y = Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
      var k = 1 + 0.018 * Math.sin(3 * t + 0.7) + 0.012 * Math.sin(5 * t + 2.1);
      if (s > 0.92) k = Math.min(k, 1 / Math.max(0.0001, Math.abs(y)));   // keep the resting point exactly on the bottom
      bodyUnit.push([x * k, y * (s > 0 ? Math.min(1, k) : k)]);
    }
    return bodyUnit;
  }
  function bodyPath(ctx, a, b, k) {
    var P = bodyPts(), n = P.length; k = k || 1;
    ctx.beginPath();
    ctx.moveTo((P[0][0] + P[n - 1][0]) / 2 * a * k, (P[0][1] + P[n - 1][1]) / 2 * b * k);
    for (var i = 0; i < n; i++) { var p = P[i], q = P[(i + 1) % n]; ctx.quadraticCurveTo(p[0] * a * k, p[1] * b * k, (p[0] + q[0]) / 2 * a * k, (p[1] + q[1]) / 2 * b * k); }
    ctx.closePath();
  }
  // the jagged crack rim (radius factor kr of the body) as a closed zigzag
  function crackPts(a, b, kr) {
    var P = bodyPts(), out = [], r = rng(77);
    for (var i = 0; i < P.length; i += 2) {
      var z = i % 4 === 0 ? 1 : 0.93 - 0.03 * r();
      out.push([P[i][0] * a * kr * z, P[i][1] * b * kr * z]);
    }
    return out;
  }
  function sparkle(ctx, x, y, r, a) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fillStyle = 'rgba(255,255,255,' + (a == null ? 1 : a) + ')'; ctx.fill();
  }

  // ---- the plain stone top (identical on every stone): W × H = the body box (cached)
  function paintTop(ctx, W, H) {
    var a = W / 2, b = H / 2, lw = Math.max(2, 0.028 * W);
    bodyPath(ctx, a, b);
    var g = ctx.createRadialGradient(-0.32 * a, -0.42 * b, 0.05 * a, -0.1 * a, -0.05 * b, 1.15 * a);
    g.addColorStop(0, STONE.light); g.addColorStop(0.5, STONE.base); g.addColorStop(1, STONE.shade);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); bodyPath(ctx, a, b); ctx.clip();
    // one-step cel shade: a crescent on the lower right
    ctx.beginPath(); ctx.ellipse(0, 0, 1.2 * a, 1.2 * b, 0, 0, Math.PI * 2); ctx.ellipse(-0.1 * a, -0.13 * b, 0.97 * a, 0.95 * b, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(STONE.shade, 0.5); ctx.fill('evenodd');
    // speckles (fixed positions, away from the fossil)
    var r = rng(4242);
    for (var i = 0; i < 26; i++) {
      var t = r() * Math.PI * 2, d = 0.45 + 0.5 * Math.sqrt(r()), x = Math.cos(t) * d * a * 0.95, y = Math.sin(t) * d * b * 0.92;
      var rr0 = (0.012 + 0.018 * r()) * W;
      ell(ctx, x, y, rr0, rr0 * (0.7 + 0.3 * r()), r() * 3);
      ctx.fillStyle = i % 3 === 0 ? rgba(STONE.fleck, 0.75) : rgba(STONE.speck, 0.5); ctx.fill();
    }
    // the ammonite print (embossed: a sunken disc, a dark spiral groove, a light lip, ribs between the whorls)
    var fx = -0.06 * a, fy = -0.04 * b, R = 0.36 * a;
    ell(ctx, fx, fy, R * 1.08, R * 1.02, 0); ctx.fillStyle = rgba(STONE.shade, 0.28); ctx.fill();
    ell(ctx, fx + 0.03 * R, fy + 0.05 * R, R * 1.0, R * 0.95, 0); ctx.fillStyle = rgba(STONE.light, 0.35); ctx.fill();
    var k = Math.log(0.16) / (2.6 * Math.PI);   // r = R·e^(kθ): from R down to 0.16 R over 1.3 turns
    function spiral(off, col2, lwk) {
      ctx.beginPath();
      for (var j = 0; j <= 90; j++) {
        var th = j / 90 * 2.6 * Math.PI, rad = R * Math.exp(k * th);
        var px = fx + off + Math.cos(th - 0.6) * rad, py = fy + off + Math.sin(th - 0.6) * rad * 0.95;
        if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.lineWidth = Math.max(1, lwk * W); ctx.strokeStyle = col2; ctx.lineCap = 'round'; ctx.stroke();
    }
    // ribs: short strokes across the outer whorl
    ctx.lineCap = 'round';
    for (var q = 0; q < 16; q++) {
      var th2 = q / 16 * 2 * Math.PI, r1 = R * Math.exp(k * th2), r2 = R * Math.exp(k * (th2 + 2 * Math.PI));
      var ax = Math.cos(th2 - 0.6), ay = Math.sin(th2 - 0.6) * 0.95;
      ctx.beginPath(); ctx.moveTo(fx + ax * r1 * 0.94, fy + ay * r1 * 0.94); ctx.lineTo(fx + ax * (r2 * 1.08), fy + ay * (r2 * 1.08));
      ctx.lineWidth = Math.max(0.8, 0.012 * W); ctx.strokeStyle = rgba('#6E604F', 0.45); ctx.stroke();
    }
    spiral(0.012 * W, rgba(STONE.fleck, 0.8), 0.016);
    spiral(0, rgba('#5E5143', 0.75), 0.02);
    ell(ctx, fx - 0.01 * R, fy - 0.02 * R, 0.08 * R, 0.07 * R, 0); ctx.fillStyle = rgba('#5E5143', 0.6); ctx.fill();
    // soft highlight upper left
    ell(ctx, -0.5 * a, -0.55 * b, 0.22 * a, 0.1 * b, -0.5); ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fill();
    ell(ctx, -0.56 * a, -0.6 * b, 0.08 * a, 0.035 * b, -0.5); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
    // a small chip line on the right
    ctx.beginPath(); ctx.moveTo(0.78 * a, 0.12 * b); ctx.lineTo(0.66 * a, 0.2 * b); ctx.lineTo(0.7 * a, 0.32 * b);
    ctx.lineWidth = Math.max(1, 0.012 * W); ctx.strokeStyle = rgba('#5E5143', 0.5); ctx.stroke();
    ctx.restore();
    bodyPath(ctx, a, b); ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = STONE.line; ctx.stroke();
  }
  // ---- the cracked-open geode: shell, jagged crack rim, crystal ring, cream centre (cached per parity)
  function paintGeode(ctx, W, H, parity) {
    var a = W / 2, b = H / 2, lw = Math.max(2, 0.028 * W);
    var cw0 = W / 0.96;   // the card width
    var crx = 0.355 * cw0, cry = Math.min(0.335 * cw0, 0.9 * b);   // cream ellipse half sizes
    // shell
    bodyPath(ctx, a, b);
    var g = ctx.createRadialGradient(0, 0, 0.6 * a, 0, 0, a * 1.05);
    g.addColorStop(0, STONE.shell); g.addColorStop(1, STONE.shellDark);
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); bodyPath(ctx, a, b); ctx.clip();
    // crack rim (light broken stone) then the crystal cavity inside it
    var C = crackPts(a, b, 0.95);
    poly(ctx, C); ctx.fillStyle = STONE.crack; ctx.fill();
    var C2 = crackPts(a, b, 0.885);
    poly(ctx, C2);
    var cg = ctx.createRadialGradient(0, 0, Math.min(crx, cry) * 0.9, 0, 0, a);
    cg.addColorStop(0, GEODE.rim); cg.addColorStop(1, GEODE.deep);
    ctx.fillStyle = cg; ctx.fill();
    // quartz crystals: facetted points from the rim toward the centre
    ctx.save(); poly(ctx, C2); ctx.clip();
    var N = 26, r = rng(99);
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < N; i++) {
        var t = (i + (pass ? 0.5 : 0)) / N * Math.PI * 2 + 0.05, ct = Math.cos(t), st = Math.sin(t);
        var ox = ct * a * 0.9, oy = st * b * 0.9;                                  // base on the rim
        var tl = pass ? 0.98 : 0.9 + 0.06 * r();                                 // tip on the cream edge
        var tx = ct * crx * tl, ty = st * cry * tl;
        var half = (pass ? 0.11 : 0.15) * Math.PI * 2 / N * 6;
        var bx1 = Math.cos(t - half / 6) * a * 0.92, by1 = Math.sin(t - half / 6) * b * 0.92;
        var bx2 = Math.cos(t + half / 6) * a * 0.92, by2 = Math.sin(t + half / 6) * b * 0.92;
        // two facets: light (toward the upper left) and dark
        poly(ctx, [[bx1, by1], [ox, oy], [tx, ty]]); ctx.fillStyle = pass ? GEODE.hi : mix(GEODE.rim, '#FFFFFF', 0.25); ctx.fill();
        poly(ctx, [[ox, oy], [bx2, by2], [tx, ty]]); ctx.fillStyle = pass ? GEODE.rim : GEODE.line; ctx.fill();
        poly(ctx, [[bx1, by1], [bx2, by2], [tx, ty]]);
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(0.7, 0.008 * W); ctx.strokeStyle = rgba(GEODE.deep, 0.75); ctx.stroke();
      }
    }
    ctx.restore();
    // jagged rim edges
    poly(ctx, C2); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.2, 0.014 * W); ctx.strokeStyle = rgba(STONE.shellDark, 0.9); ctx.stroke();
    poly(ctx, C); ctx.lineWidth = Math.max(1, 0.01 * W); ctx.strokeStyle = rgba(STONE.shellDark, 0.6); ctx.stroke();
    ctx.restore();
    // cream centre
    ell(ctx, 0, 0, crx + 0.014 * cw0, cry + 0.014 * cw0, 0); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
    ell(ctx, 0, 0, crx, cry, 0);
    var fg = ctx.createRadialGradient(-0.2 * crx, -0.25 * cry, 0.1 * crx, 0, 0, Math.max(crx, cry));
    fg.addColorStop(0, '#FFFCF4'); fg.addColorStop(0.6, GEODE.fill); fg.addColorStop(1, GEODE.fill2);
    ctx.fillStyle = fg; ctx.fill();
    ctx.lineWidth = Math.max(0.8, 0.008 * W); ctx.strokeStyle = rgba(GEODE.line, 0.55); ctx.stroke();
    if (parity) {
      var pc = parity === 'odd' ? COLORS.blue : COLORS.orange;
      ell(ctx, 0, 0, crx - 0.02 * cw0, cry - 0.02 * cw0, 0); ctx.lineWidth = Math.max(4, 0.05 * cw0); ctx.strokeStyle = pc.base; ctx.stroke();
      ell(ctx, 0, 0, crx - 0.05 * cw0, cry - 0.05 * cw0, 0); ctx.lineWidth = Math.max(1, 0.01 * cw0); ctx.strokeStyle = pc.dark; ctx.stroke();
    }
    // sparkles on the crystals
    [[-0.62, -0.62, 0.07], [0.7, -0.5, 0.05], [0.8, 0.42, 0.06], [-0.78, 0.36, 0.045], [0.12, -0.86, 0.04]].forEach(function (s) {
      sparkle(ctx, s[0] * a, s[1] * b, s[2] * W, 0.95);
    });
    bodyPath(ctx, a, b); ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = STONE.line; ctx.stroke();
  }

  function halo(ctx, rx, ry, cy, color, a, k) {
    a = clamp(a, 0, 1); if (a < 0.01) return;
    var r = Math.max(rx, ry) * (k || 1.4);
    var g = ctx.createRadialGradient(0, cy, r * 0.35, 0, cy, r);
    g.addColorStop(0, rgba(color, 0.6 * a)); g.addColorStop(0.55, rgba(color, 0.28 * a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, cy, r * rx / Math.max(rx, ry), r * ry / Math.max(rx, ry), 0, 0, Math.PI * 2); ctx.fill();
  }

  // ---- the fern frond: base (x, y) on the ledge, size = full height, b 0..1.2 (spiral uncurls, leaflets appear)
  function drawFern(ctx, x, y, size, b, season, color) {
    b = clamp(num(b, 0), 0, 1.3); if (b < 0.01) return;
    var e = 1 - Math.pow(1 - Math.min(1, b), 2.2), over = Math.max(0, b - 1);
    var C = season === 3 ? { base: '#8FAE7A', dark: '#58724A', light: '#C3D6B4' } : season === 2 ? { base: '#A3A24E', dark: '#6A6A2E', light: '#CFCB82' } :
      isHex(color) ? { base: mix(color, FERN.base, 0.35), dark: mix(color, '#2E4A22', 0.5), light: mix(color, '#FFFFFF', 0.35) } : FERN;
    var Lt = size * (0.22 + 0.78 * e) * (1 + 0.12 * over), N = 30, ds = Lt / N;
    var ang = -Math.PI / 2 + 0.62, px = 0, py = 0, P = [[0, 0, ang]];
    for (var i = 0; i < N; i++) {
      var u = (i + 0.5) / N;
      var kap = (0.55 + (1 - e) * 26 * Math.pow(u, 2.2) + e * 4.5 * Math.pow(u, 7)) / Lt;
      ang -= kap * ds; px += Math.cos(ang) * ds; py += Math.sin(ang) * ds; P.push([px, py, ang]);
    }
    ctx.save(); ctx.translate(x, y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var lw = Math.max(1.6, 0.045 * size);
    // leaflets (pinnae) along the uncurled part
    for (var j = 3; j < N - 2; j += 2) {
      var uu = j / N, gr = clamp((e - uu * 0.75) * 3.2, 0, 1) * (1 + 0.1 * over); if (gr <= 0.02) continue;
      var Lf = size * 0.2 * (1 - 0.65 * uu) * gr, pt = P[j];
      for (var sd = -1; sd <= 1; sd += 2) {
        ctx.save(); ctx.translate(pt[0], pt[1]); ctx.rotate(pt[2] + sd * (1.05 - 0.2 * uu));
        leaflet(ctx, Lf, 0.4); ctx.fillStyle = sd < 0 ? C.light : C.base; ctx.fill();
        ctx.lineWidth = Math.max(0.8, 0.014 * size); ctx.strokeStyle = C.dark; ctx.stroke();
        ctx.restore();
      }
    }
    // the stalk (tapering: thick then thin pass)
    ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
    for (var k2 = 1; k2 < P.length; k2++) ctx.lineTo(P[k2][0], P[k2][1]);
    ctx.lineWidth = lw + 2; ctx.strokeStyle = C.dark; ctx.stroke();
    ctx.lineWidth = lw; ctx.strokeStyle = C.base; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
    for (k2 = 1; k2 < Math.round(P.length * 0.6); k2++) ctx.lineTo(P[k2][0] - 0.3 * lw, P[k2][1]);
    ctx.lineWidth = Math.max(0.6, lw * 0.3); ctx.strokeStyle = rgba(C.light, 0.8); ctx.stroke();
    // the fiddlehead knob at the tip
    var tip = P[P.length - 1];
    ctx.beginPath(); ctx.arc(tip[0], tip[1], lw * (0.75 + 0.4 * (1 - e)), 0, Math.PI * 2); ctx.fillStyle = C.base; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = C.dark; ctx.stroke();
    // a tiny tuft at the base
    [-2.4, -0.8].forEach(function (a2, n2) {
      ctx.save(); ctx.rotate(a2); leaflet(ctx, size * 0.12 * Math.min(1, b * 2), 0.42); ctx.fillStyle = n2 ? C.base : C.light; ctx.fill();
      ctx.lineWidth = Math.max(0.8, 0.012 * size); ctx.strokeStyle = C.dark; ctx.stroke(); ctx.restore();
    });
    ctx.restore();
  }

  // ================================================================ public: stone
  function drawLeaf(ctx, w, h, face, open, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    var o = clamp(num(open, 0), -0.25, 1.25);
    var th = o * Math.PI, sy = Math.cos(th), sn = Math.abs(Math.sin(th)), ay = Math.abs(sy);
    var back = sy < 0;
    var light = clamp(num(opt.light, 0), 0, 1), glow = clamp(num(opt.glow, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var bloom = clamp(num(opt.bloom, 0), 0, 1.3), squash = clamp(num(opt.squash, 0), 0, 1);
    var season = num(opt.season, 0) | 0;
    var parity = parityOf(face);
    var G = geometry(w, h), B = G.body, T = G.thick;
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));

    // ---- landing squash: anchored at the bottom contact point, wider to keep the volume
    if (squash > 0.001) {
      var ky = 1 - 0.5 * squash, kx = 1 + 0.42 * squash;
      ctx.translate(0, h / 2); ctx.scale(kx, ky); ctx.translate(0, -h / 2);
    }
    // ---- halos behind
    if (glow > 0.01) halo(ctx, B.rx, B.ry * Math.max(0.45, ay), B.cy, HINT, glow, 1.45);
    if (light > 0.01) halo(ctx, B.rx, B.ry * Math.max(0.45, ay), B.cy, AMBER, 0.85 * light, 1.38);
    if (night > 0.01) halo(ctx, B.rx, B.ry, B.cy, '#9FC2FF', 0.18 * night, 1.25);

    // ---- the turning stone: the face shifts up by half the visible thickness, the side band shows below it
    var band = T * sn, fy = B.cy - band / 2;
    if (band > 0.5) {
      ctx.save(); ctx.translate(0, B.cy + band / 2); ctx.scale(1, Math.max(ay, 0.04));
      bodyPath(ctx, B.rx, B.ry); ctx.fillStyle = STONE.sideDark; ctx.fill();
      ctx.restore();
      // the band between the two outlines (a plain rect is enough: the outlines' widest points line up)
      ctx.fillStyle = STONE.side;
      ctx.fillRect(-B.rx * 0.985, fy, B.rx * 1.97, band);
      ctx.save(); ctx.translate(0, B.cy + band / 2); ctx.scale(1, Math.max(ay, 0.04));
      bodyPath(ctx, B.rx, B.ry); ctx.fillStyle = STONE.side; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-B.rx * 0.99, fy); ctx.lineTo(-B.rx * 0.99, fy + band); ctx.moveTo(B.rx * 0.99, fy); ctx.lineTo(B.rx * 0.99, fy + band);
      ctx.lineWidth = Math.max(1.5, 0.024 * w); ctx.strokeStyle = STONE.line; ctx.stroke();
      ctx.save(); ctx.translate(0, B.cy + band / 2); ctx.scale(1, Math.max(ay, 0.04));
      bodyPath(ctx, B.rx, B.ry); ctx.restore();
      ctx.lineWidth = Math.max(1.5, 0.024 * w); ctx.strokeStyle = STONE.line; ctx.stroke();
      // strata lines on the side band
      ctx.beginPath(); ctx.moveTo(-B.rx * 0.8, fy + band * 0.45); ctx.lineTo(B.rx * 0.8, fy + band * 0.55);
      ctx.lineWidth = Math.max(0.8, 0.01 * w); ctx.strokeStyle = rgba(STONE.sideDark, 0.7); ctx.stroke();
    }
    ctx.save();
    ctx.translate(0, fy);
    var kv = Math.max(ay, 0.02);
    ctx.scale(1, kv);
    if (ay > 0.02) {
      if (!back) cached(ctx, 'st', B.w, B.h, function (c, W, H) { paintTop(c, W, H); }, Math.ceil(0.04 * w));
      else {
        cached(ctx, 'gd:' + (parity || ''), B.w, B.h, function (c, W, H) { paintGeode(c, W, H, parity); }, Math.ceil(0.04 * w));
        if (light > 0.01) { ell(ctx, 0, 0, G.face.rx, G.face.ry, 0); ctx.fillStyle = rgba(GEODE.lit, 0.5 * light); ctx.fill(); }
      }
      // shading while turning (the face tilts away from the light)
      var shade = 0.32 * sn;
      if (shade > 0.01) { bodyPath(ctx, B.rx, B.ry); ctx.fillStyle = rgba('#4A3D30', shade); ctx.fill(); }
      if (night > 0.01) { bodyPath(ctx, B.rx, B.ry); ctx.fillStyle = rgba('#2A3A66', 0.22 * night); ctx.fill(); }
      if (back && face && sy < -0.05) drawContent(ctx, face, { cx: 0, cy: 0, w: G.face.w, h: G.face.h }, opt);
      if (back && light > 0.01) {   // twinkling sparkles on the lit geode
        var tt = num(opt.t, 0);
        for (var s = 0; s < 3; s++) {
          var tw = 0.5 + 0.5 * Math.sin(tt * 5 + s * 2.1 + num(opt.seed, 0));
          sparkle(ctx, [-0.7, 0.72, 0.15][s] * B.rx, [-0.55, -0.4, 0.85][s] * B.ry, (0.05 + 0.03 * tw) * w * light, 0.9 * light);
        }
      }
    } else {   // edge-on: never vanish
      bodyPath(ctx, B.rx, B.ry); ctx.fillStyle = STONE.side; ctx.fill();
    }
    var rimK = 1 / Math.max(kv, 0.35);
    if (light > 0.01) {
      bodyPath(ctx, B.rx, B.ry); ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, 0.06 * w) * rimK; ctx.strokeStyle = rgba(AMBER, light); ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.016 * w) * rimK; ctx.strokeStyle = rgba('#FFFFFF', 0.7 * light); ctx.stroke();
    }
    if (glow > 0.01) {
      bodyPath(ctx, B.rx, B.ry); ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, 0.075 * w) * rimK; ctx.strokeStyle = rgba('#FFE39A', 0.95 * glow); ctx.stroke();
      ctx.lineWidth = Math.max(1.5, 0.025 * w) * rimK; ctx.strokeStyle = rgba('#FFFFFF', 0.9 * glow); ctx.stroke();
    }
    if ((light > 0.01 || glow > 0.01) && ay > 0.02) {   // keep the warm dark outline crisp over the rims
      bodyPath(ctx, B.rx, B.ry); ctx.lineWidth = Math.max(1.2, 0.016 * w) * Math.min(rimK, 1.6); ctx.strokeStyle = rgba(STONE.line, 0.85); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // ---- fern frond unfurling from the ledge at the lower right (not squashed)
    if (bloom > 0.01 && !opt.noFern) {
      ctx.save();
      if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
      drawFern(ctx, G.fern.x, G.fern.y, G.fern.size, bloom, season, opt.fern);
      ctx.restore();
    }
  }

  // the face alone on a cream geode tile (Talk-time pictures, title)
  function drawFace(ctx, w, h, face, opt) {
    opt = opt || {};
    w = Math.max(4, num(w, 120)); h = Math.max(4, num(h, w));
    face = face || { kind: 'number', value: '?' };
    ctx.save();
    if (opt.alpha != null && num(opt.alpha, 1) < 1) ctx.globalAlpha *= Math.max(0, num(opt.alpha, 1));
    if (num(opt.glow, 0) > 0) halo(ctx, w / 2, h / 2, 0, HINT, clamp(opt.glow, 0, 1), 1.3);
    if (!opt.plain) {
      var parity = parityOf(face);
      cached(ctx, 'tile:' + (parity || ''), w, h, function (c, W, H) {
        var r = 0.2 * Math.min(W, H), lw = Math.max(1.5, 0.026 * W), bandW = 0.09 * Math.min(W, H);
        // stone frame
        rr(c, -W / 2 + lw / 2, -H / 2 + lw / 2, W - lw, H - lw, r);
        c.fillStyle = STONE.shell; c.fill(); c.lineWidth = lw; c.strokeStyle = STONE.line; c.stroke();
        // crystal band
        var x0 = -W / 2 + lw + 0.035 * W, y0 = -H / 2 + lw + 0.035 * H, iw = W - 2 * (lw + 0.035 * W), ih = H - 2 * (lw + 0.035 * H);
        rr(c, x0, y0, iw, ih, r * 0.8); c.fillStyle = GEODE.line; c.fill();
        c.save(); rr(c, x0, y0, iw, ih, r * 0.8); c.clip();
        var per = 2 * (iw + ih), n = Math.max(16, Math.round(per / (0.11 * W))), q = rng(5);
        for (var i = 0; i < n; i++) {
          var d = (i + 0.5) / n * per, px, py, nx, ny;
          if (d < iw) { px = x0 + d; py = y0; nx = 0; ny = 1; }
          else if (d < iw + ih) { px = x0 + iw; py = y0 + d - iw; nx = -1; ny = 0; }
          else if (d < 2 * iw + ih) { px = x0 + iw - (d - iw - ih); py = y0 + ih; nx = 0; ny = -1; }
          else { px = x0; py = y0 + ih - (d - 2 * iw - ih); nx = 1; ny = 0; }
          var L = bandW * (1.1 + 0.4 * q()), hw = 0.5 * per / n * 0.95, tx = px + nx * L, ty = py + ny * L;
          poly(c, [[px - ny * hw, py + nx * hw], [px, py], [tx, ty]]); c.fillStyle = mix(GEODE.rim, '#FFFFFF', 0.3); c.fill();
          poly(c, [[px, py], [px + ny * hw, py - nx * hw], [tx, ty]]); c.fillStyle = GEODE.rim; c.fill();
          poly(c, [[px - ny * hw, py + nx * hw], [px + ny * hw, py - nx * hw], [tx, ty]]); c.lineWidth = Math.max(0.6, 0.006 * W); c.strokeStyle = rgba(GEODE.deep, 0.7); c.stroke();
        }
        c.restore();
        // cream centre
        var m = bandW, pc = parity ? (parity === 'odd' ? COLORS.blue : COLORS.orange) : null;
        rr(c, x0 + m, y0 + m, iw - 2 * m, ih - 2 * m, r * 0.6);
        var g = c.createRadialGradient(-0.1 * W, -0.15 * H, 0.05 * W, 0, 0, 0.6 * Math.max(W, H));
        g.addColorStop(0, '#FFFCF4'); g.addColorStop(0.6, GEODE.fill); g.addColorStop(1, GEODE.fill2);
        c.fillStyle = g; c.fill();
        c.lineWidth = pc ? Math.max(4, 0.06 * W) : Math.max(1.5, 0.014 * W); c.strokeStyle = pc ? pc.base : '#FFFFFF'; c.stroke();
        [[-0.4, -0.4, 0.05], [0.42, 0.38, 0.04], [0.4, -0.42, 0.03]].forEach(function (s) { sparkle(c, s[0] * W, s[1] * H, s[2] * W, 0.95); });
      }, Math.ceil(0.08 * w));
    }
    var bw = w * (opt.plain ? 0.94 : 0.66), bh = h * (opt.plain ? 0.94 : 0.66);
    drawContent(ctx, face, { cx: 0, cy: 0, w: bw, h: bh }, opt);
    ctx.restore();
  }

  // ================================================================ public: the dig site
  function isPastel(hex) { return isHex(hex) && lum(hex) > 0.45 && saturation(hex) < 0.75; }
  function siteCols(tree, season) {
    tree = tree || {};
    var rock, dark;
    if (isHex(tree.rock)) {   // the world's own rock colours (calmed a little toward sand so the stones pop)
      rock = mix(tree.rock, ROCKS.sand[0], 0.3); dark = isHex(tree.rockDark) ? mix(tree.rockDark, ROCKS.sand[1], 0.2) : mix(rock, '#5A4632', 0.4);
    } else if (tree.rock != null) { var p = pick(tree.rock, ROCKS, ROCKS.sand); rock = p[0]; dark = p[1] || mix(rock, '#5A4632', 0.4); }
    else if (isHex(tree.bark)) {
      rock = mix(tree.bark, ROCKS.sand[0], 0.7);
      dark = isHex(tree.barkDark) ? mix(tree.barkDark, ROCKS.sand[1], 0.55) : mix(rock, '#5A4632', 0.4);
    } else if (typeof tree.bark === 'string' && ROCKS[tree.bark]) { rock = ROCKS[tree.bark][0]; dark = ROCKS[tree.bark][1]; }
    else { var keys = Object.keys(ROCKS), k = keys[Math.abs(num(tree.seed, 0) | 0) % keys.length]; rock = ROCKS[k][0]; dark = ROCKS[k][1]; }
    var st = SEASON_TINT[clamp(season | 0, 0, 3)];
    rock = mix(rock, st[0], st[1]); dark = mix(dark, st[0], st[1] * 0.7);
    var kind = KINDS.indexOf(tree.kind) >= 0 ? tree.kind : KIND_ALIAS[tree.kind] || KINDS[Math.abs(num(tree.seed, 0) | 0) % 3];
    var ledge = isHex(tree.ledge) ? mix(mix(tree.ledge, rock, 0.35), st[0], st[1]) : mix(rock, dark, 0.38);
    var ledgeDark = isHex(tree.ledgeDark) ? mix(mix(tree.ledgeDark, dark, 0.3), st[0], st[1] * 0.7) : mix(dark, '#5A4632', 0.25);
    var flag = isHex(tree.flag) ? mix(tree.flag, '#F2E6D0', 0.38) : isPastel(tree.flower) ? tree.flower : null;
    return {
      wall: rock, wallLight: mix(rock, '#FFFFFF', 0.22), wallDark: mix(rock, dark, 0.38), dark: dark,
      ledgeTop: mix(rock, '#FFFFFF', 0.5), ledge: ledge, ledgeDark: ledgeDark,
      pillar: mix(rock, dark, 0.12), pillarLight: mix(rock, '#FFFFFF', 0.25),
      line: mix(dark, '#3A2E2A', 0.45),
      moss: isHex(tree.fern) ? mix(tree.fern, MOSS, 0.5) : isHex(tree.moss) ? mix(tree.moss, MOSS, 0.5) : MOSS,
      flag: flag,
      kind: kind, seed: num(tree.seed, 1) >>> 0, season: clamp(season | 0, 0, 3)
    };
  }
  function siteGeom(rect) {
    var R = { x: num(rect.x, 0), y: num(rect.y, 0), w: Math.max(20, num(rect.w, 300)), h: Math.max(20, num(rect.h, 300)) };
    R.pad = Math.max(10, num(rect.pad, 26));
    R.cw = num(rect.cw, 0) > 10 ? num(rect.cw, 0) : Math.max(R.pad / 0.22, 118);
    R.roofH = Math.max(12, num(rect.roofH, 0.3 * R.cw));
    R.th = num(rect.ledgeH, 0) > 2 ? num(rect.ledgeH, 0) : 0.16 * R.cw;
    R.ground = R.y + R.h;
    R.rows = (rect.rows || []).filter(function (q) { return q && isFinite(+q.y); }).map(function (q) {
      var x0 = num(q.x0, R.x + R.pad), x1 = num(q.x1, R.x + R.w - R.pad);
      return { y: +q.y, x0: x0, x1: x1, e0: x0 - 0.3 * R.cw, e1: x1 + 0.3 * R.cw };
    });
    return R;
  }
  function pillarSpec(R, side) {   // [outer x, inner x]; the inner edge never reaches a stone (stones start at x + pad)
    var inner = side < 0 ? R.x + 0.62 * R.pad : R.x + R.w - 0.62 * R.pad, wd = Math.max(16, 1.05 * R.pad);
    return { side: side, x0: side < 0 ? inner - wd : inner, x1: side < 0 ? inner : inner + wd, inner: inner, top: R.y - 0.45 * R.roofH };
  }
  function topEdge(R, x) {   // the terrace's top rim y at x (gentle bumps)
    var u = (x - R.x) / R.w;
    return R.y + R.roofH * (0.06 * Math.sin(u * 9.4 + 0.5) + 0.04 * Math.sin(u * 23 + 1.3));
  }
  function lumpyRect(ctx, x0, y0, x1, y1, r, rr0, amp) {   // a slab: flat top, rounded ends, a lumpy bottom edge
    var n = Math.max(6, Math.round((x1 - x0) / 18)), q = rng(Math.round(x0 * 7 + y0 * 13));
    ctx.beginPath(); ctx.moveTo(x0 + r, y0); ctx.lineTo(x1 - r, y0);
    ctx.quadraticCurveTo(x1, y0, x1, y0 + r); ctx.quadraticCurveTo(x1, y1, x1 - r, y1);
    for (var i = n - 1; i >= 1; i--) { var x = x0 + r + (x1 - x0 - 2 * r) * i / n; ctx.lineTo(x, y1 + (q() - 0.4) * amp); }
    ctx.lineTo(x0 + r, y1); ctx.quadraticCurveTo(x0, y1, x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
    ctx.closePath();
  }
  function drawBone(ctx, x, y, L, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color;
    rr(ctx, -L / 2, -L * 0.08, L, L * 0.16, L * 0.08); ctx.fill();
    [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { ctx.beginPath(); ctx.arc(s * L / 2, t * L * 0.09, L * 0.11, 0, Math.PI * 2); ctx.fill(); }); });
    ctx.restore();
  }
  function drawShell(ctx, x, y, r, color) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, r * 0.18); ctx.lineCap = 'round';
    ctx.beginPath();
    for (var j = 0; j <= 30; j++) { var th = j / 30 * 4 * Math.PI, rad = r * Math.exp(-0.18 * th); if (j) ctx.lineTo(Math.cos(th) * rad, Math.sin(th) * rad); else ctx.moveTo(Math.cos(th) * rad, Math.sin(th) * rad); }
    ctx.stroke(); ctx.restore();
  }
  function tuft(ctx, x, y, s, T, q) {   // season decor on a surface at (x, y)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (T.season === 0) {   // moss + tiny flowers
      ctx.fillStyle = T.moss; ctx.strokeStyle = mix(T.moss, '#2E4A22', 0.45); ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.beginPath(); ctx.moveTo(x - s, y + 1);
      ctx.quadraticCurveTo(x - s * 0.9, y - s * 0.55, x - s * 0.4, y - s * 0.45); ctx.quadraticCurveTo(x - s * 0.1, y - s * 0.85, x + s * 0.35, y - s * 0.5);
      ctx.quadraticCurveTo(x + s * 0.95, y - s * 0.5, x + s, y + 1); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (var i = 0; i < 2; i++) {
        var fx = x + (q() - 0.5) * s * 1.2, fy = y - s * (0.55 + 0.25 * q()), fc = i ? '#F6C9D8' : '#FFFFFF';
        for (var p = 0; p < 5; p++) { var a = p * 1.2566; ctx.beginPath(); ctx.arc(fx + Math.cos(a) * s * 0.12, fy + Math.sin(a) * s * 0.12, s * 0.1, 0, Math.PI * 2); ctx.fillStyle = fc; ctx.fill(); }
        ctx.beginPath(); ctx.arc(fx, fy, s * 0.08, 0, Math.PI * 2); ctx.fillStyle = '#F2C94C'; ctx.fill();
      }
    } else if (T.season === 1) {   // dry grass blades
      for (var b = 0; b < 6; b++) {
        var bx = x + (b - 2.5) * s * 0.22, hgt = s * (0.6 + 0.5 * q()), lean = (q() - 0.5) * s * 0.5;
        ctx.beginPath(); ctx.moveTo(bx, y + 1); ctx.quadraticCurveTo(bx + lean * 0.3, y - hgt * 0.6, bx + lean, y - hgt);
        ctx.lineWidth = Math.max(1.4, s * 0.09); ctx.strokeStyle = DRYGRASS[1]; ctx.stroke();
        ctx.lineWidth = Math.max(0.8, s * 0.045); ctx.strokeStyle = DRYGRASS[0]; ctx.stroke();
      }
    } else if (T.season === 2) {   // fallen ginkgo fans
      for (var g = 0; g < 3; g++) ginkgo(ctx, x + (g - 1) * s * 0.8, y - s * 0.2, s * 0.85, (q() - 0.5) * 1.6 + (g - 1) * 0.5);
    }
  }
  function ginkgo(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); ctx.moveTo(0, 0.1 * s); ctx.lineTo(0, 0.55 * s); ctx.lineWidth = Math.max(1, 0.08 * s); ctx.strokeStyle = GINKGO[1]; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0.12 * s);
    ctx.lineTo(-0.55 * s, -0.42 * s); ctx.quadraticCurveTo(-0.3 * s, -0.62 * s, -0.04 * s, -0.5 * s); ctx.lineTo(0, -0.36 * s);
    ctx.lineTo(0.04 * s, -0.5 * s); ctx.quadraticCurveTo(0.3 * s, -0.62 * s, 0.55 * s, -0.42 * s); ctx.closePath();
    ctx.fillStyle = GINKGO[0]; ctx.fill(); ctx.lineWidth = Math.max(0.8, 0.06 * s); ctx.strokeStyle = GINKGO[1]; ctx.stroke();
    ctx.restore();
  }
  function snowCap(ctx, x0, x1, y, s, q) {   // a lumpy snow cap whose base is y; top ≤ y − 0.28 s; drips below
    var n = Math.max(3, Math.round((x1 - x0) / (s * 1.4)));
    ctx.beginPath(); ctx.moveTo(x0, y + s * 0.15);
    ctx.quadraticCurveTo(x0 - s * 0.15, y - s * 0.15, x0 + s * 0.3, y - s * 0.22);
    for (var i = 1; i <= n; i++) { var x = x0 + (x1 - x0) * i / n; ctx.quadraticCurveTo(x - (x1 - x0) / n / 2, y - s * (0.28 + 0.08 * q()), x - (i === n ? s * 0.3 : 0), y - s * 0.2); }
    ctx.quadraticCurveTo(x1 + s * 0.15, y - s * 0.15, x1, y + s * 0.15);
    for (var j = n; j >= 1; j--) {
      var xd = x0 + (x1 - x0) * (j - 0.5) / n, drip = q() < 0.45 ? s * (0.35 + 0.3 * q()) : s * 0.12;
      ctx.quadraticCurveTo(xd + s * 0.2, y + drip, xd, y + drip * 0.9); ctx.quadraticCurveTo(xd - s * 0.25, y + drip, x0 + (x1 - x0) * (j - 1) / n + 1, y + s * 0.12);
    }
    ctx.closePath();
    var g = ctx.createLinearGradient(0, y - s * 0.3, 0, y + s * 0.6);
    g.addColorStop(0, SNOW[0]); g.addColorStop(1, SNOW[1]);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(1, s * 0.06); ctx.strokeStyle = '#A9BCCF'; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function drawPillar(ctx, R, T, P, q, lw) {
    var x0 = P.x0, x1 = P.x1, top = P.top, bot = R.ground + 2, wd = x1 - x0;
    ctx.lineJoin = 'round';
    if (T.kind === 'stack') {   // stacked boulders, smaller toward the top
      var y = bot, i = 0;
      while (y > top + 4 && i < 30) {
        var k = 1 - 0.25 * (bot - y) / Math.max(1, bot - top), hgt = wd * (1.0 + 0.3 * q()) * k, cx = (x0 + x1) / 2 + (q() - 0.5) * wd * 0.15;
        hgt = Math.min(hgt, y - top + 2);
        ell(ctx, cx, y - hgt / 2, wd * 0.62 * k + 3, hgt / 2 + 2, (q() - 0.5) * 0.25);
        var g = ctx.createLinearGradient(cx - wd / 2, 0, cx + wd / 2, 0);
        g.addColorStop(0, T.pillarLight); g.addColorStop(0.5, T.pillar); g.addColorStop(1, T.wallDark);
        ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
        ell(ctx, cx - wd * 0.18, y - hgt * 0.7, wd * 0.12, hgt * 0.08, -0.4); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill();
        y -= hgt * 0.86; i++;
      }
      return y;
    }
    // block (stacked squared stones) or spire (one tapering column with strata)
    var taper = T.kind === 'spire' ? 0.22 : 0.04;
    function shape() {
      ctx.beginPath();
      ctx.moveTo(x0 - wd * 0.08, bot); ctx.lineTo(x0 + wd * taper, top + wd * 0.18);
      ctx.quadraticCurveTo(x0 + wd * taper, top, x0 + wd * (taper + 0.2), top);
      ctx.lineTo(x1 - wd * (taper + 0.2), top); ctx.quadraticCurveTo(x1 - wd * taper, top, x1 - wd * taper, top + wd * 0.18);
      ctx.lineTo(x1 + wd * 0.08, bot); ctx.closePath();
    }
    shape();
    var g2 = ctx.createLinearGradient(x0, 0, x1, 0);
    g2.addColorStop(0, T.pillarLight); g2.addColorStop(0.45, T.pillar); g2.addColorStop(1, T.wallDark);
    ctx.fillStyle = g2; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = rgba(T.dark, 0.5); ctx.lineWidth = Math.max(1, lw * 0.7); ctx.lineCap = 'round';
    var step = T.kind === 'spire' ? wd * 0.7 : wd * 1.25, row = 0;
    for (var yy = bot - step; yy > top + step * 0.3; yy -= step, row++) {
      ctx.beginPath(); ctx.moveTo(x0 - wd, yy + Math.sin(yy * 0.07) * 2); ctx.lineTo(x1 + wd, yy - Math.sin(yy * 0.05) * 2); ctx.stroke();
      if (T.kind === 'block') { var xj = x0 + wd * (row % 2 ? 0.35 : 0.65); ctx.beginPath(); ctx.moveTo(xj, yy); ctx.lineTo(xj, yy + step); ctx.stroke(); }
    }
    ctx.fillStyle = rgba(T.dark, 0.18); ctx.fillRect(x1 - wd * 0.3, top - 4, wd * 0.5, bot - top + 8);
    ctx.restore();
    shape(); ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    ell(ctx, x0 + wd * 0.3, top + wd * 0.3, wd * 0.1, wd * 0.05, -0.5); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    return top;
  }
  function paintSite(ctx, R, T) {
    var q = rng(T.seed * 7919 + 13), lw = Math.max(1.6, Math.min(3.4, R.cw / 40)), cw = R.cw, th = R.th;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ---- 1. the terrace wall
    var xL = R.x + 0.1 * R.pad, xR = R.x + R.w - 0.1 * R.pad, n = 24;
    ctx.beginPath(); ctx.moveTo(xL - 0.3 * R.pad, R.ground + 2);
    ctx.quadraticCurveTo(xL - 0.25 * R.pad, topEdge(R, xL), xL + 0.3 * R.pad, topEdge(R, xL + 0.3 * R.pad));
    for (var i = 1; i <= n; i++) { var x = xL + 0.3 * R.pad + (xR - xL - 0.6 * R.pad) * i / n; ctx.lineTo(x, topEdge(R, x)); }
    ctx.quadraticCurveTo(xR + 0.25 * R.pad, topEdge(R, xR), xR + 0.3 * R.pad, R.ground + 2);
    ctx.closePath();
    var wg = ctx.createLinearGradient(0, R.y, 0, R.ground);
    wg.addColorStop(0, T.wallLight); wg.addColorStop(0.35, T.wall); wg.addColorStop(1, mix(T.wall, T.wallDark, 0.55));
    ctx.fillStyle = wg; ctx.fill();
    ctx.save(); ctx.clip();
    // strata bands + lines
    var sb = Math.max(18, 0.42 * cw), k = 0;
    for (var y = R.y + sb * 0.6; y < R.ground; y += sb, k++) {
      var ph = q() * 6;
      ctx.beginPath(); ctx.moveTo(R.x - 20, y);
      for (var sx = R.x - 20; sx <= R.x + R.w + 20; sx += 24) ctx.lineTo(sx, y + Math.sin(sx * 0.018 + ph) * sb * 0.12);
      ctx.lineTo(R.x + R.w + 20, y + sb * 0.5); ctx.lineTo(R.x - 20, y + sb * 0.5); ctx.closePath();
      ctx.fillStyle = k % 2 ? rgba(T.wallDark, 0.13) : rgba('#FFFFFF', 0.08); ctx.fill();
      ctx.beginPath(); ctx.moveTo(R.x - 20, y);
      for (sx = R.x - 20; sx <= R.x + R.w + 20; sx += 24) ctx.lineTo(sx, y + Math.sin(sx * 0.018 + ph) * sb * 0.12);
      ctx.lineWidth = Math.max(1, lw * 0.5); ctx.strokeStyle = rgba(T.dark, 0.22); ctx.stroke();
    }
    // the recess behind each row of stones (depth: darker toward the ledge)
    R.rows.forEach(function (row) {
      var g = ctx.createLinearGradient(0, row.y - cw * 1.05, 0, row.y);
      g.addColorStop(0, rgba(T.dark, 0)); g.addColorStop(0.6, rgba(T.dark, 0.12)); g.addColorStop(1, rgba(T.dark, 0.3));
      ctx.fillStyle = g; ctx.fillRect(row.e0, row.y - cw * 1.05, row.e1 - row.e0, cw * 1.05);
    });
    // embedded fossils and pebbles (low contrast)
    var nf = Math.max(3, Math.round(R.w * R.h / 60000));
    for (var f = 0; f < nf; f++) {
      var fx = R.x + R.w * (0.08 + 0.84 * q()), fy = R.y + R.h * (0.1 + 0.85 * q()), kind = f % 3;
      if (kind === 0) drawBone(ctx, fx, fy, cw * (0.22 + 0.1 * q()), (q() - 0.5) * 2, rgba(T.wallLight, 0.75));
      else if (kind === 1) drawShell(ctx, fx, fy, cw * 0.08, rgba(T.dark, 0.3));
      else { ell(ctx, fx, fy, cw * 0.06, cw * 0.04, q()); ctx.fillStyle = rgba(T.wallDark, 0.45); ctx.fill(); }
    }
    ctx.restore();
    ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    // ---- 2. pillars (behind the ledges)
    var PL = pillarSpec(R, -1), PR = pillarSpec(R, 1);
    var topL = drawPillar(ctx, R, T, PL, q, lw), topR = drawPillar(ctx, R, T, PR, q, lw);
    // ---- 3. the fence + dig flags along the top band
    var fx0 = R.x + 0.9 * R.pad, fx1 = R.x + R.w - 0.9 * R.pad, np = Math.max(2, Math.round((fx1 - fx0) / Math.max(60, 0.95 * cw)));
    var postH = 0.72 * R.roofH, posts = [];
    for (var p = 0; p <= np; p++) { var px = fx0 + (fx1 - fx0) * p / np; posts.push([px, topEdge(R, px) + 0.08 * R.roofH]); }
    [0.62, 0.3].forEach(function (hk) {   // two sagging ropes
      ctx.beginPath(); ctx.moveTo(posts[0][0], posts[0][1] - postH * hk);
      for (var j = 1; j < posts.length; j++) {
        var a = posts[j - 1], b = posts[j];
        ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - postH * hk + postH * 0.22, b[0], b[1] - postH * hk);
      }
      ctx.lineWidth = Math.max(2, 0.022 * cw); ctx.strokeStyle = WOOD.ropeDark; ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.011 * cw); ctx.strokeStyle = WOOD.rope; ctx.stroke();
    });
    var pw = Math.max(4, 0.06 * cw);
    posts.forEach(function (pp, j) {
      rr(ctx, pp[0] - pw / 2, pp[1] - postH, pw, postH, pw * 0.35);
      ctx.fillStyle = WOOD.base; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.7); ctx.strokeStyle = WOOD.dark; ctx.stroke();
      if (j % 2 === 0) {   // a pennant on a thin pole
        var poleTop = pp[1] - postH - 0.55 * R.roofH, fc = T.flag && j % 4 === 0 ? T.flag : FLAGS[(j / 2 + T.seed) % FLAGS.length];
        ctx.beginPath(); ctx.moveTo(pp[0], pp[1] - postH); ctx.lineTo(pp[0], poleTop); ctx.lineWidth = Math.max(1.2, 0.014 * cw); ctx.strokeStyle = WOOD.dark; ctx.stroke();
        var fl = 0.28 * R.roofH + 6;
        ctx.beginPath(); ctx.moveTo(pp[0], poleTop); ctx.quadraticCurveTo(pp[0] + fl * 0.9, poleTop + fl * 0.15, pp[0] + fl * 1.3, poleTop + fl * 0.42);
        ctx.quadraticCurveTo(pp[0] + fl * 0.7, poleTop + fl * 0.5, pp[0], poleTop + fl * 0.85); ctx.closePath();
        ctx.fillStyle = fc; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = mix(fc, '#3A2E2A', 0.45); ctx.stroke();
        ctx.beginPath(); ctx.arc(pp[0], poleTop, Math.max(1.5, 0.016 * cw), 0, Math.PI * 2); ctx.fillStyle = WOOD.dark; ctx.fill();
      }
    });
    // ---- 4. ledges (one per row), with their shadow on the wall
    R.rows.forEach(function (row) {
      var y0 = row.y, y1 = row.y + th;
      var sg = ctx.createLinearGradient(0, y1, 0, y1 + 0.28 * cw);
      sg.addColorStop(0, rgba(T.dark, 0.45)); sg.addColorStop(1, rgba(T.dark, 0));
      ctx.fillStyle = sg; ctx.fillRect(row.e0 + 0.1 * cw, y1 - 2, row.e1 - row.e0 - 0.2 * cw, 0.28 * cw);
      lumpyRect(ctx, row.e0, y0, row.e1, y1, Math.min(th * 0.5, 14), 0, th * 0.12);
      var lg = ctx.createLinearGradient(0, y0, 0, y1);
      lg.addColorStop(0, T.ledgeTop); lg.addColorStop(0.28, mix(T.ledgeTop, T.ledge, 0.25)); lg.addColorStop(0.3, T.ledge); lg.addColorStop(1, T.ledgeDark);
      ctx.fillStyle = lg; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = rgba(T.dark, 0.45);
      for (var c = 0; c < Math.max(2, Math.round((row.e1 - row.e0) / 140)); c++) {   // little cracks on the front face
        var cx = row.e0 + (row.e1 - row.e0) * (0.1 + 0.8 * q());
        ctx.beginPath(); ctx.moveTo(cx, y0 + th * 0.34); ctx.lineTo(cx + th * 0.15, y0 + th * 0.6); ctx.lineTo(cx - th * 0.05, y1); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(row.e0, y0 + th * 0.31); ctx.lineTo(row.e1, y0 + th * 0.31); ctx.strokeStyle = rgba(T.dark, 0.35); ctx.stroke();
      ctx.restore();
      lumpyRect(ctx, row.e0, y0, row.e1, y1, Math.min(th * 0.5, 14), 0, th * 0.12);
      ctx.lineWidth = lw; ctx.strokeStyle = T.line; ctx.stroke();
    });
    // ---- 5. season decor (behind the stones: only at ledge ends, pillar bases and the top rim)
    var ds = Math.max(8, 0.13 * cw);
    if (T.season === 3) {   // snow caps
      R.rows.forEach(function (row) { snowCap(ctx, row.e0 - 2, row.e1 + 2, row.y + ds * 0.15, ds * 1.7, q); });
      [PL, PR].forEach(function (P, j) { var tp = j ? topR : topL; snowCap(ctx, P.x0 - 2, P.x1 + 2, tp + ds * 0.15, ds * 1.1, q); });
      snowCap(ctx, R.x + 1.7 * R.pad, R.x + R.w - 1.7 * R.pad, topEdge(R, R.x + R.w / 2) + ds * 0.2, ds * 0.9, q);
      posts.forEach(function (pp) { ell(ctx, pp[0], pp[1] - postH, pw * 0.85, pw * 0.45, 0); ctx.fillStyle = SNOW[0]; ctx.fill(); });
      // snow on the ground at the pillar bases
      [PL, PR].forEach(function (P) { ell(ctx, (P.x0 + P.x1) / 2, R.ground, (P.x1 - P.x0) * 0.9, ds * 0.4, 0); ctx.fillStyle = SNOW[0]; ctx.fill(); });
    } else {
      R.rows.forEach(function (row) {
        tuft(ctx, row.e0 + 0.15 * cw, row.y + 1, ds, T, q);
        tuft(ctx, row.e1 - 0.15 * cw, row.y + 1, ds, T, q);
        if (T.season === 2) {   // a few more ginkgo leaves lying along the ledge lip (they sit behind the stones)
          for (var g = 0; g < Math.max(1, Math.round((row.e1 - row.e0) / 110)); g++) ginkgo(ctx, row.e0 + (row.e1 - row.e0) * (0.08 + 0.84 * q()), row.y + th * 0.45, ds * 0.8, Math.PI + (q() - 0.5) * 1.4);
        }
      });
      [PL, PR].forEach(function (P) { tuft(ctx, (P.x0 + P.x1) / 2, R.ground, ds * 1.2, T, q); });
      tuft(ctx, R.x + 1.4 * R.pad, topEdge(R, R.x + 1.4 * R.pad) + 2, ds, T, q);
      tuft(ctx, R.x + R.w - 1.4 * R.pad, topEdge(R, R.x + R.w - 1.4 * R.pad) + 2, ds, T, q);
    }
  }
  function siteBounds(R) {
    var x0 = R.x - 0.6 * R.pad, x1 = R.x + R.w + 0.6 * R.pad;
    R.rows.forEach(function (r) { x0 = Math.min(x0, r.e0); x1 = Math.max(x1, r.e1); });
    var bx = Math.floor(x0 - 24), by = Math.floor(Math.min(R.y - 0.45 * R.roofH, R.y - 0.72 * R.roofH - 0.55 * R.roofH) - 0.2 * R.roofH - 24);
    return { x: bx, y: by, w: Math.ceil(x1 + 24 - bx), h: Math.ceil(R.ground + 10 - by) };
  }
  function paintSiteAt(c, R, T, night) {
    var Bd = siteBounds(R);
    c.save(); c.translate(-Bd.x, -Bd.y); paintSite(c, R, T); c.restore();
    if (night) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(30,42,74,0.5)'; c.fillRect(0, 0, Bd.w, Bd.h); c.restore(); }
  }
  function siteBitmap(ctx, R, T, night, key) {
    var dpr = Math.min(2, Math.max(1, Math.round(ctxScale(ctx) * 2) / 2)), k = key + (night ? '|n' : '|d');
    for (var i = 0; i < tcache.length; i++) if (tcache[i].key === k && tcache[i].dpr === dpr) return tcache[i];
    var Bd = siteBounds(R), cv = makeCanvas(Math.ceil(Bd.w * dpr), Math.ceil(Bd.h * dpr));
    if (!cv) return null;
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintSiteAt(c, R, T, night);
    var e = { key: k, dpr: dpr, cv: cv, B: Bd };
    tcache.unshift(e); if (tcache.length > TCACHE_MAX) tcache.length = TCACHE_MAX;
    return e;
  }
  // the ledge top of a row (flat; the stones' bottoms rest on it)
  function vineY(row, x, t, i, sway) { return row ? num(row.y, 0) : 0; }
  function drawTree(ctx, rect, tree, opt) {
    opt = opt || {}; rect = rect || {};
    var season = clamp(num(opt.season, 0) | 0, 0, 3);
    var R = siteGeom(rect), T = siteCols(tree, season);
    var light = clamp(num(opt.light, 0), 0, 1), night = clamp(num(opt.night, 0), 0, 1);
    var key = ['s', T.wall, T.dark, T.moss, T.flag, T.kind, T.seed, season, Math.round(R.x), Math.round(R.y), Math.round(R.w), Math.round(R.h),
      Math.round(R.pad), Math.round(R.roofH), Math.round(R.cw), R.rows.map(function (r) { return [Math.round(r.y), Math.round(r.x0), Math.round(r.x1)].join(','); }).join(';')].join('|');
    ctx.save();
    var Bd = siteBounds(R);
    var day = night < 0.999 && opt.cache !== false ? siteBitmap(ctx, R, T, false, key) : null;
    var nt = night > 0.001 && opt.cache !== false ? siteBitmap(ctx, R, T, true, key) : null;
    if (night < 0.999) { if (day) ctx.drawImage(day.cv, Bd.x, Bd.y, Bd.w, Bd.h); else paintSite(ctx, R, T); }
    if (night > 0.001) {
      if (nt) { ctx.globalAlpha *= night; ctx.drawImage(nt.cv, Bd.x, Bd.y, Bd.w, Bd.h); ctx.globalAlpha /= night; }
      else if (night >= 0.999 || !day) {
        if (night >= 0.999) paintSite(ctx, R, T);
        ctx.fillStyle = rgba('#1E2A4A', 0.32 * night); ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
      }
    }
    if (light > 0.01) {   // cheer: warm glow over the dig site
      var g = ctx.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.3, 0, R.x + R.w / 2, R.y + R.h * 0.3, Math.max(R.w, R.h) * 0.8);
      g.addColorStop(0, rgba('#FFF1C2', 0.4 * light)); g.addColorStop(1, rgba('#FFE29A', 0));
      ctx.fillStyle = g; ctx.fillRect(Bd.x, Bd.y, Bd.w, Bd.h);
    }
    ctx.restore();
  }

  // ================================================================ bunting (cheer)
  function drawGarland(ctx, x0, y0, x1, y1, t) {
    x0 = num(x0, 0); y0 = num(y0, 0); x1 = num(x1, x0 + 100); y1 = num(y1, y0); t = num(t, 0);
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), sag = len * (0.08 + 0.01 * Math.sin(t * 1.4));
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag * 2;
    var fs = clamp(len / 16, 9, 26), n = Math.max(3, Math.floor(len / (fs * 1.35)));
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2.4, fs * 0.2); ctx.strokeStyle = WOOD.ropeDark; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, fs * 0.1); ctx.strokeStyle = WOOD.rope; ctx.stroke();
    for (var i = 0; i < n; i++) {
      var u = (i + 0.5) / n, a = 1 - u;
      var px = a * a * x0 + 2 * a * u * mx + u * u * x1, py = a * a * y0 + 2 * a * u * my + u * u * y1;
      var tx = 2 * a * (mx - x0) + 2 * u * (x1 - mx), ty = 2 * a * (my - y0) + 2 * u * (y1 - my);
      var sw = Math.sin(t * 2.6 + i * 0.9) * 0.16, c = BUNTING[i % BUNTING.length];
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(ty, tx) * 0.5 + sw);
      poly(ctx, [[-fs * 0.42, 0], [fs * 0.42, 0], [0, fs * 0.95]]);
      ctx.fillStyle = c; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, fs * 0.07); ctx.strokeStyle = mix(c, '#3A2E2A', 0.45); ctx.stroke();
      poly(ctx, [[-fs * 0.3, fs * 0.08], [-fs * 0.1, fs * 0.08], [-fs * 0.15, fs * 0.35]]); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  BS.StoneArt = {
    YELLOW_LINE: YELLOW_LINE,
    COLORS: COLORS, SHAPES: SHAPES, THINGS: THINGS, STONE: STONE, GEODE: GEODE, UNDER: UNDER, AMBER: AMBER, HINT: HINT, FERN: FERN,
    ROCKS: ROCKS, BARKS: BARKS, KINDS: KINDS, FLAGS: FLAGS, BUNTING: BUNTING, MOSS: MOSS, GINKGO: GINKGO, GOLD: GOLD, INK: INK, STEM: STEM,
    DOT_LAYOUTS: DOTS, SEASONS: ['spring', 'summer', 'autumn', 'winter'],
    drawLeaf: drawLeaf, drawStone: drawLeaf, drawFace: drawFace, drawTree: drawTree, drawSite: drawTree, drawThing: drawThing,
    drawButterfly: drawDragonfly, drawDragonfly: drawDragonfly, drawGarland: drawGarland, drawBunting: drawGarland, drawStar: drawStar,
    drawFern: drawFern, drawShape: drawShapeSolid, traceShape: traceShape,
    geometry: geometry, vineY: vineY, ledgeY: vineY,
    clearCache: function () { cache = {}; cacheN = 0; tcache = []; },
    _contrast: contrast, _saturation: saturation, _chroma: chroma, _lum: lum, _faceSig: faceSig, _mix: mix,
    _site: function (rect, tree, season) { var R = siteGeom(rect || {}); return { R: R, T: siteCols(tree, season), bounds: siteBounds(R) }; },
    _pillarInner: function (rect) {   // innermost x of the left / right pillars (tests: pillars never under a stone)
      var R = siteGeom(rect || {});
      return { left: pillarSpec(R, -1).inner, right: pillarSpec(R, 1).inner, pad: R.pad, x: R.x, w: R.w };
    },
    _cacheSize: function () { return cacheN + tcache.length; }
  };
})(typeof window !== 'undefined' ? (window.BS = window.BS || {}) : (globalThis.BS = globalThis.BS || {}));
