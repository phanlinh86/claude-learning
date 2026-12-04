/* Lumi's Ice Band — IB.DrumArt (character artist B), DESIGN §0.1 (overrides) / §3 / §4.2. Everything here is drawn by code on a 2D canvas.
 * Arctic look: frosty white hoops with tiny snow caps, cream skins, pale birch neutral bodies, gold snowflake on the big drum,
 * arctic animals (seal, walrus, owl, wolf, bear, fox; unknown → seal) with a slate sticker border, ice floes on the sea,
 * ice-crystal lanterns between two snow-capped crystals, a cymbal on a snow block, a frosty number card, glitter snowflakes.
 *
 *   drawDrum(ctx, thing, size, opt)  origin = the BOTTOM CENTRE of the drum (where it sits on its cushion); the body
 *       stands UP (−y). size = the longest side of the body.
 *       thing = { kind: 'drum'|'shape'|'big'|'dots'|'animal'|'glyph', color?, shape?, n?, animal?, text?, big? }
 *       opt   = { glow 0..1, ring 0..1 (rim flash + sound rings), dull 0|1 (wrong: no flash / rings), sq (vertical squash,
 *                 1 = rest; width × 1/√sq, bottom stays at the anchor), skin 0..1 + skinPh rad (membrane ripple), dim 0..1,
 *                 night 0..1 (moonlight rim, never darkens), pop 0..1.5 (scale about the anchor), count -1|0..n (dots drum:
 *                 the first `count` dots get a white ring), sing 0..1 (animal mouth open + song lines) }
 *   bodyBox(thing, size) → { w, h, cy }   visible box in px (w, h ≤ size); cy = body centre offset from the anchor (< 0)
 *   drawCushion(ctx, x, y, w, opt)        ICE FLOE on the water, origin = its TOP centre; opt { dent −0.4..1 (pushed into the water:
 *                                         the water rises up its side by cushionDip; splash drops > 0.5), rip 0..1 (1 = fresh splash:
 *                                         ripple ellipses expand 0.6 w → 1.6 w and fade as rip → 0), t (bob), wind 0..1 (sway),
 *                                         tilt rad (floe tilt; the water stays level), alpha, pop 0..1.5 (< 1 sinks it, > 1 rides high) }
 *   cushionDip(w, dent) → px              how far the floe sinks relative to the water (≤ 0.12 w). Sink padY by exactly this so the
 *                                         drawn water line stays put on screen (the floe art keeps the water at rest level − dip).
 *   drawGarland(ctx, garland, lanterns, opt)   silver-blue string between two snow-capped ice crystals; lanterns[i] = {x, y
 *                                         (crystal CENTRE, on the string), lit, color|null, swing, flash}; opt { t, wind 0..1, r (22) }
 *   drawCymbal(ctx, cym, opt)             cym = {x, y (snow block bottom centre), s (or h → s = h / 150)}; cymbal top ≈ y − 142·s;
 *                                         opt { tilt rad, ring 0..1, night, t }
 *   drawCard(ctx, x, y, n, opt)           beat-mode number card, origin = CENTRE; opt { lit, pop, flash, size (card height 150) }
 *   drawNote(ctx, x, y, size, opt)        ♪ centred at (x, y), size = height; opt { color, alpha, rot }
 *   drawIcon(ctx, thing, size)            centred in a size × size box: any drum thing, or number {n} | color {color} |
 *                                         size {big, color?} | sound {animal} | letter {text}
 *   drawGhostHand(ctx, size, press)       friendly pointing hand, origin = fingertip (finger points UP-LEFT), press 0..1
 *   drawFirefly(ctx, x, y, r, glow)       glitter snowflake (6 arms) with a soft white-gold glow, r ≈ flake radius / 1.5 (px)
 *   Helpers: pal(color), PALETTE, BRASS, WOOD, SILVER, SKIN, CLOUD, FONT, SHAPES, ANIMALS, KINDS, thingKey, lanternRadius,
 *            cushionDip, clearCache.
 *
 * Drums are designed in a 100-unit box (x −50..50, y −100..0, anchor at (0, 0)); the ctx is scaled by size / 100.
 * Path2D objects are cached per part (size independent — equivalent to per thing+size because the ctx is scaled).
 * Node-safe at load (no DOM). Without Path2D (node tests) paths are rebuilt on the ctx each draw.
 */
(function (G) {
  'use strict';
  var IB = G.IB = G.IB || {};

  var TAU = Math.PI * 2, LW = 3.6;            // outline width in the 100-unit design box (≈ 4 px at 112)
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
  var BRASS = { base: '#D8B26A', dark: '#9C7838', light: '#F3DFAE' };
  var WOOD = { base: '#D9B48A', dark: '#9E7550', light: '#F0D6B4' };          // pale birch (never blue: the sea is blue)
  var SILVER = { base: '#EEF6FC', dark: '#9DB4C8', light: '#FFFFFF', line: '#7E98B0' };   // frosty white hoops / stands
  var SNOW = { base: '#FFFFFF', shade: '#DCEAF5', line: '#9DB4C8' };
  var SKIN = { base: '#FFF6E6', dark: '#EADBC0', light: '#FFFFFF', line: '#B89B72' };
  var CREAM = { base: '#FFF6E6', dark: '#B89B72', light: '#FFFFFF' };          // cream body of the shape drums
  var CORD = '#F6EBD3', CORD_LINE = '#B89B72';
  var CLOUD = { base: '#F4FAFF', shade: '#CFE3F2', line: '#8FB3CC', light: '#FFFFFF', side: '#BFD9EC', side2: '#9CC3DE' };   // ice floe
  var GOLD = { base: '#E9B949', dark: '#9C7838', light: '#F8E3A6' };          // notes / lanterns with no colour
  var STAR = { base: '#FFD23F', dark: '#B8860B', light: '#FFF1B0' };          // gold star emblem / lit card dots
  var INK = '#4A5A8C', SLATE = '#5B6B85';                                                          // numerals on the card
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  var ANIMALS = ['seal', 'walrus', 'owl', 'wolf', 'bear', 'fox'];
  var KINDS = ['drum', 'shape', 'big', 'dots', 'animal', 'glyph'];
  var EYE = '#2F2A3A', CHEEK = '#F4A9A0', NOSE = '#4E3426', MOUTH = '#7A2E3A', TONGUE = '#F28B9A';

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function pal(name) {
    var P = IB.PALETTE, c = P && P[name] && P[name].base ? P[name] : FALLBACK[name];
    return c || null;
  }
  function lineOf(c) { return c.base === '#FFD23F' ? '#A87E0A' : c.dark; }   // yellow gets a deeper outline so it reads
  function shadeOf(c) { return mix(c.base, c.dark, 0.36); }

  // ---------------------------------------------------------------- path recorder (bbox) + Path2D cache
  function Rec() { this.c = []; this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1e9; this.y1 = -1e9; this.px = 0; this.py = 0; }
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
    var d = a1 - a0;
    if (!ccw) { while (d < 0) d += TAU; } else { while (d > 0) d -= TAU; }
    if (Math.abs(d) > TAU) d = d > 0 ? TAU : -TAU;
    var cr = Math.cos(rot), sr = Math.sin(rot), ex = 0, ey = 0;
    for (var i = 0; i <= 32; i++) {
      var a = a0 + d * i / 32; ex = rx * Math.cos(a); ey = ry * Math.sin(a);
      this._p(x + ex * cr - ey * sr, y + ex * sr + ey * cr);
    }
    this.px = x + ex * cr - ey * sr; this.py = y + ex * sr + ey * cr;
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
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], ri = typeof r === 'number' ? r : (r ? r[i] : 0);
      var d0 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1, d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
      var k0 = Math.min(ri, d0 / 2) / d0, k2 = Math.min(ri, d2 / 2) / d2;
      var ax = p1[0] + (p0[0] - p1[0]) * k0, ay = p1[1] + (p0[1] - p1[1]) * k0, bx = p1[0] + (p2[0] - p1[0]) * k2, by = p1[1] + (p2[1] - p1[1]) * k2;
      if (i === 0) t.moveTo(ax, ay); else t.lineTo(ax, ay);
      t.quadraticCurveTo(p1[0], p1[1], bx, by);
    }
    t.closePath();
  }
  function mirror(pts) { return pts.map(function (p) { return [-p[0], p[1]]; }).reverse(); }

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
    if (o.under) { ctx.strokeStyle = o.line || lineOf(c); ctx.lineWidth = 2 * (o.lw || LW); strokeP(ctx, p); }   // union outline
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
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.closePath(); ctx.fill();
  }
  function starPts(cx, cy, ro, ri) {
    var pts = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? ri : ro; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }
  function starPath(t, cx, cy, ro, ri, rr) { rpoly(t, starPts(cx, cy, ro, ri), rr == null ? ro * 0.14 : rr); }
  /** 6-arm snowflake strokes (arms + two V branches each) centred at (cx, cy), arm length r */
  function flakeStrokes(t, cx, cy, r, a0, simple) {
    for (var i = 0; i < 6; i++) {
      var a = (a0 == null ? -Math.PI / 2 : a0) + i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
      t.moveTo(cx, cy); t.lineTo(cx + ca * r, cy + sa * r);
      (simple ? [[0.58, 0.3]] : [[0.52, 0.34], [0.8, 0.22]]).forEach(function (q) {
        var bx = cx + ca * r * q[0], by = cy + sa * r * q[0], L = r * q[1];
        [-1, 1].forEach(function (sd) { var b = a + sd * 0.95; t.moveTo(bx, by); t.lineTo(bx + Math.cos(b) * L, by + Math.sin(b) * L); });
      });
    }
  }
  /** chunky gold (or c) snowflake emblem with a white sticker edge */
  function snowflake(ctx, cx, cy, r, c, edge) {   // arms at 0°, 60°, … (two arms horizontal: fits a short drum front)
    var w = r * 0.15;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = edge || '#FFFFFF'; ctx.lineWidth = w + 5; ctx.beginPath(); flakeStrokes(ctx, cx, cy, r, 0, true); ctx.stroke();
    ctx.strokeStyle = c.dark; ctx.lineWidth = w + 2.4; ctx.beginPath(); flakeStrokes(ctx, cx, cy, r, 0, true); ctx.stroke();
    ctx.strokeStyle = c.base; ctx.lineWidth = w; ctx.beginPath(); flakeStrokes(ctx, cx, cy, r, 0, true); ctx.stroke();
    ctx.fillStyle = c.base; ctx.strokeStyle = c.dark; ctx.lineWidth = 1.4; ctx.beginPath();
    for (var j = 0; j < 6; j++) { var b = j * Math.PI / 3 + Math.PI / 6; if (j) ctx.lineTo(cx + Math.cos(b) * r * 0.2, cy + Math.sin(b) * r * 0.2); else ctx.moveTo(cx + Math.cos(b) * r * 0.2, cy + Math.sin(b) * r * 0.2); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(c.light, 0.95); ctx.lineWidth = Math.max(0.8, w * 0.35); ctx.beginPath();
    [Math.PI, Math.PI * 4 / 3, Math.PI * 5 / 3].forEach(function (a) { ctx.moveTo(cx + Math.cos(a) * r * 0.32 - 0.4, cy + Math.sin(a) * r * 0.32 - 0.4); ctx.lineTo(cx + Math.cos(a) * r * 0.8 - 0.4, cy + Math.sin(a) * r * 0.8 - 0.4); });
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- faces
  function eye(ctx, x, y, r, happy) {
    if (happy) {
      ctx.strokeStyle = EYE; ctx.lineWidth = r * 0.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.35); ctx.quadraticCurveTo(x, y - r * 1.1, x + r, y + r * 0.35); ctx.stroke();
      return;
    }
    oval(ctx, x, y, r, r * 1.15, 0, EYE);
    dot(ctx, x - r * 0.3, y - r * 0.4, r * 0.42, '#FFFFFF');
    dot(ctx, x + r * 0.35, y + r * 0.42, r * 0.17, 'rgba(255,255,255,0.8)');
  }
  function cheek(ctx, x, y, r) { oval(ctx, x, y, r, r * 0.62, 0, rgba(CHEEK, 0.8)); }
  /** a small mouth: closed smile, or (open > 0) an open singing "o"-smile */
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
      ctx.fillStyle = TONGUE; ctx.beginPath(); ell(ctx, x, y + h * 0.82, w * 0.55, h * 0.3, 0); ctx.fill();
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

  // ================================================================= DRUM GEOMETRY (all kinds share one builder)
  // R = body half width, yt/rt = top skin ellipse centre / half height, yb/rb = bottom ellipse, ht/hb = hoop band heights.
  var GEO = {
    drum:   { R: 44, rt: 12.5, yt: -74, rb: 10, yb: -12, ht: 8, hb: 7, bulge: 3.6, cords: 8 },
    shape:  { R: 44, rt: 10, yt: -77, rb: 9, yb: -11, ht: 6.5, hb: 6, bulge: 3.2, cords: 0 },
    big:    { R: 44, rt: 13, yt: -80, rb: 10, yb: -21, ht: 8.5, hb: 7.5, bulge: 3.6, cords: 8, legs: true },
    dots:   { R: 44, rt: 11.5, yt: -75, rb: 10, yb: -12, ht: 7.5, hb: 7, bulge: 3.4, cords: 8 },
    glyph:  { R: 44, rt: 11.5, yt: -75, rb: 10, yb: -12, ht: 7.5, hb: 7, bulge: 3.4, cords: 8 },
    animal: { R: 33, rt: 8.5, yt: -40, rb: 7.5, yb: -9.5, ht: 6, hb: 5.5, bulge: 3, cords: 6 }
  };
  function rh(g) { return g.R + 2.5; }                      // hoop radius
  function frontTop(g) { return g.yt + g.ht + g.rt; }       // the front edge under the top hoop (centre)
  function frontBot(g) { return g.yb - g.hb + g.rb; }       // the front edge over the bottom hoop (centre)
  function geoBox(g) {
    var top = g.yt - g.rt - LW / 2;
    return { w: 2 * (Math.max(rh(g), g.R + g.bulge) + LW / 2), h: -top, top: top };
  }
  var GB = {}, FLASH = 0;
  function gp(k, name) {        // geometry paths (built once per kind)
    var g = GEO[k], R = g.R, H = rh(g), key = 'g.' + k + '.' + name;
    var B = GB[key];
    if (B) return B;
    if (name === 'body') B = function (t) {
      var my = (g.yt + g.yb) / 2;
      t.moveTo(-R, g.yt); t.quadraticCurveTo(-R - g.bulge * 2, my, -R, g.yb);
      t.ellipse(0, g.yb, R, g.rb, 0, Math.PI, 0, true);
      t.quadraticCurveTo(R + g.bulge * 2, my, R, g.yt);
      t.ellipse(0, g.yt, R, g.rt, 0, 0, Math.PI, true);
      t.closePath();
    };
    else if (name === 'sil') B = function (t) {     // body + hoops outline (glow / flash / night rims)
      var my = (g.yt + g.yb) / 2;
      t.moveTo(-H, g.yt); t.quadraticCurveTo(-g.R - g.bulge * 2, my, -H, g.yb);
      t.ellipse(0, g.yb, H, g.rb, 0, Math.PI, 0, true);
      t.quadraticCurveTo(g.R + g.bulge * 2, my, H, g.yt);
      t.ellipse(0, g.yt, H, g.rt, 0, 0, Math.PI, true);
      t.closePath();
    };
    else if (name === 'bandT') B = function (t) { band(t, H, g.yt, g.ht, g.rt); };
    else if (name === 'bandB') B = function (t) { band(t, H, g.yb - g.hb, g.hb, g.rb); };
    else if (name === 'ring') B = function (t) { ell(t, 0, g.yt, H, g.rt, 0); };
    else if (name === 'skin') B = function (t) { ell(t, 0, g.yt, H - 4.5, g.rt - 2.4, 0); };
    GB[key] = B;
    return B;
  }
  /** the front of a hoop: from the upper ellipse's front half down to the lower one's front half */
  function band(t, H, y, h, ry) {
    t.moveTo(-H, y); t.ellipse(0, y, H, ry, 0, Math.PI, 0, true);
    t.lineTo(H, y + h); t.ellipse(0, y + h, H, ry, 0, 0, Math.PI, false); t.closePath();
  }

  /** silver hoop band with a bright upper edge and a darker right side */
  function hoop(ctx, k, name) {
    var g = GEO[k], H = rh(g), B = gp(k, name), p = P('g.' + k + '.' + name, B);
    ctx.fillStyle = SILVER.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = mix(SILVER.base, SILVER.dark, 0.45); ctx.fillRect(H * 0.45, g.yt - 30, H, 140);
    ctx.fillStyle = mix(SILVER.base, SILVER.dark, 0.25); ctx.fillRect(H * 0.1, g.yt - 30, H * 0.35, 140);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-H * 0.72, g.yt - 30, H * 0.18, 140);
    var y = name === 'bandT' ? g.yt : g.yb - g.hb, ry = name === 'bandT' ? g.rt : g.rb;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(0, y + 1.6, H - 1, ry, 0, Math.PI * 0.95, Math.PI * 0.35, true); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = SILVER.line; ctx.lineWidth = 2.8; strokeP(ctx, p);
  }
  /** cream zig-zag tension cords between the hoops, following the front curve */
  function cords(ctx, k) {
    var g = GEO[k], N = g.cords, pts = [], i;
    if (!N) return;
    for (i = 0; i <= N; i++) {
      var a = Math.PI - 0.2 - i * (Math.PI - 0.4) / N, x = g.R * 1.02 * Math.cos(a), s = Math.sin(a);
      pts.push(x, i % 2 ? (g.yb - g.hb + g.rb * s - 0.6) : (g.yt + g.ht + g.rt * s + 0.6));
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    line(ctx, pts, CORD_LINE, k === 'animal' ? 3.6 : 4.4);
    line(ctx, pts, CORD, k === 'animal' ? 1.9 : 2.4);
    // tiny tension knots where the cord meets the hoops
    for (i = 0; i < pts.length; i += 2) dot(ctx, pts[i], pts[i + 1], k === 'animal' ? 1.6 : 2, CORD_LINE);
  }
  /** the drum body (cylinder) with toy gloss; c = colour {base, dark, light}; shade optional */
  function body(ctx, k, c, shade) {
    var g = GEO[k], R = g.R, B = gp(k, 'body'), p = P('g.' + k + '.body', B);
    ctx.fillStyle = c.base; fillP(ctx, p);
    ctx.save(); clipP(ctx, p);
    ctx.fillStyle = shade || shadeOf(c); ctx.beginPath(); ell(ctx, R * 1.05, (g.yt + g.yb) / 2, R * 0.62, 80, 0); ctx.fill();
    ctx.fillStyle = rgba(c.dark, 0.28); ctx.beginPath(); ell(ctx, R * 1.25, (g.yt + g.yb) / 2, R * 0.5, 80, 0); ctx.fill();
    ctx.fillStyle = rgba(mix(c.light, '#FFFFFF', 0.3), 0.55); ctx.beginPath(); ell(ctx, -R * 1.02, (g.yt + g.yb) / 2, R * 0.3, 80, 0); ctx.fill();
    if (c === WOOD) {   // birch grain: soft wavy streaks + two tiny knots
      ctx.strokeStyle = rgba(WOOD.dark, 0.22); ctx.lineWidth = 1.3;
      [[-0.62, 0.3], [-0.2, 0.55], [0.28, 0.4], [0.7, 0.6]].forEach(function (q, i) {
        var x = R * q[0], y0 = g.yt + 4, y1 = g.yb - 2;
        ctx.beginPath(); ctx.moveTo(x, y0);
        ctx.bezierCurveTo(x + 3 * q[1], y0 + (y1 - y0) * 0.35, x - 3 * q[1], y0 + (y1 - y0) * 0.65, x + (i % 2 ? 2 : -2), y1); ctx.stroke();
      });
      oval(ctx, -R * 0.38, (g.yt + g.yb) / 2 + 6, 2.4, 1.3, 0, rgba(WOOD.dark, 0.35));
      oval(ctx, R * 0.5, (g.yt + g.yb) / 2 - 4, 1.8, 1, 0, rgba(WOOD.dark, 0.3));
    }
    // shadow under the top hoop (follows the ellipse)
    ctx.strokeStyle = rgba(c.dark, 0.32); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, g.yt + g.ht + 2.5, R + 3, g.rt, 0, Math.PI, 0, true); ctx.stroke();
    // glossy streak + glint (toy plastic / lacquer)
    var y0 = frontTop(g) + 4, y1 = frontBot(g) - 5;
    if (y1 - y0 > 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); rrect(ctx, -R * 0.7, y0, R * 0.13, (y1 - y0) * 0.62, R * 0.065); ctx.fill();
      dot(ctx, -R * 0.635, y0 + (y1 - y0) * 0.78, R * 0.06, 'rgba(255,255,255,0.5)');
    }
    ctx.restore();
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = LW; strokeP(ctx, p);
  }
  /** top hoop ring + the cream skin with ripple; skin 0..1, ph rad; strong = big drum */
  function skinTop(ctx, k, skin, ph, strong, flash) {
    var g = GEO[k], H = rh(g), pr = P('g.' + k + '.ring', gp(k, 'ring')), ps = P('g.' + k + '.skin', gp(k, 'skin'));
    var rx = H - 4.5, ry = g.rt - 2.4, A = skin * 6 * (strong ? 1.3 : 1), sn = Math.sin(ph);
    ctx.fillStyle = SILVER.base; fillP(ctx, pr);
    ctx.strokeStyle = SILVER.line; ctx.lineWidth = 2.8; strokeP(ctx, pr);
    ctx.fillStyle = SKIN.dark; fillP(ctx, ps);
    ctx.save(); clipP(ctx, ps);
    ctx.fillStyle = SKIN.base; ctx.beginPath(); ell(ctx, 0, g.yt + 1.8, rx, ry, 0); ctx.fill();
    if (A > 0.05) {
      // the membrane bulges (lighter dome) / dips (darker dish), and concentric ripples run outwards
      var d = A * sn;
      if (d > 0) {   // a raised dome: shadow under its front, bright cap on top
        ctx.fillStyle = rgba('#D8C3A0', Math.min(0.85, 0.14 * d)); ctx.beginPath(); ell(ctx, 1.5, g.yt + 1.5, rx * 0.66, ry * 0.66, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, 0.2 * d).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, -1, g.yt - d * 0.55, rx * 0.56, ry * 0.56, 0); ctx.fill();
      } else {       // a dish: darker centre with a light front lip
        ctx.fillStyle = rgba('#D2BB94', Math.min(0.85, -0.14 * d)); ctx.beginPath(); ell(ctx, 0, g.yt - d * 0.25, rx * 0.6, ry * 0.6, 0); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,' + Math.min(0.9, -0.15 * d).toFixed(3) + ')'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, g.yt - d * 0.25, rx * 0.6, ry * 0.6, 0, 0.2, Math.PI - 0.2); ctx.stroke();
      }
      for (var j = 0; j < 3; j++) {
        var f = ((ph / TAU + j / 3) % 1 + 1) % 1, a = skin * (1 - f) * 0.9;
        if (a < 0.03) continue;
        ctx.strokeStyle = rgba(SKIN.line, a * 0.75); ctx.lineWidth = 1.6;
        ctx.beginPath(); ell(ctx, 0, g.yt + 0.5 - d * 0.3 * (1 - f), rx * (0.15 + 0.85 * f), ry * (0.15 + 0.85 * f), 0); ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(184,155,114,0.16)'; ctx.lineWidth = 1.2; ctx.beginPath(); ell(ctx, 0, g.yt + 0.6, rx * 0.5, ry * 0.5, 0); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ell(ctx, -rx * 0.42, g.yt - ry * 0.1, rx * 0.2, ry * 0.22, -0.12); ctx.fill();
    if (flash > 0.01) { ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * flash).toFixed(3) + ')'; ctx.fillRect(-H, g.yt - 20, 2 * H, 40); }
    ctx.restore();
    ctx.strokeStyle = rgba(SILVER.dark, 0.9); ctx.lineWidth = 1.4; strokeP(ctx, ps);
    if (flash > 0.01) { ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * flash).toFixed(3) + ')'; ctx.lineWidth = 3 + 2 * flash; strokeP(ctx, pr); }
  }
  /** the whole standing drum of kind k in colour c; deco(ctx) draws the front decoration over the cords */
  function standDrum(ctx, k, c, o, deco, shade) {
    var g = GEO[k];
    if (g.legs) {   // little stand: two splayed silver legs with rubber feet (behind the body)
      [-1, 1].forEach(function (sd) {
        ctx.lineCap = 'round';
        line(ctx, [sd * 22, g.yb, sd * 33, -3], SILVER.line, 7);
        line(ctx, [sd * 22, g.yb, sd * 33, -3], SILVER.base, 4);
        oval(ctx, sd * 34, -2.6, 6.5, 2.8, 0, '#7E98B0');
      });
      line(ctx, [-26, -10, 26, -10], SILVER.line, 4.6); line(ctx, [-26, -10, 26, -10], SILVER.base, 2.2);
    }
    body(ctx, k, c, shade);
    cords(ctx, k);
    if (deco) deco(ctx);
    hoop(ctx, k, 'bandB');
    hoop(ctx, k, 'bandT');
    skinTop(ctx, k, clamp01(o.skin), num(o.skinPh, 0), k === 'big', FLASH);
    snowCaps(ctx, k);
  }
  /** a few tiny snow caps sitting on the top hoop (angles on the rim ellipse; + = front) */
  var CAPS = { drum: [[-2.72, 0.8], [2.35, 1], [0.62, 0.85]], shape: [[-2.72, 0.75], [2.4, 0.9], [0.55, 0.8]], big: [[-2.7, 0.85], [2.3, 1.05], [0.7, 0.9]],
    dots: [[-2.72, 0.8], [2.4, 0.95], [0.6, 0.8]], glyph: [[-2.72, 0.8], [2.4, 0.95], [0.6, 0.8]], animal: [[1.57, 0.8]] };
  function capPath(t, x, y, k) {
    circ(t, x - 4.2 * k, y + 0.2 * k, 3.1 * k); circ(t, x + 0.6 * k, y - 1.2 * k, 4 * k); circ(t, x + 5 * k, y + 0.4 * k, 2.8 * k);
    ell(t, x + 1.2 * k, y + 3.2 * k, 1.9 * k, 3 * k, 0);
  }
  function snowCaps(ctx, k) {
    var g = GEO[k], H = rh(g), L = CAPS[k] || [];
    for (var i = 0; i < L.length; i++) {
      var a = L[i][0], kk = L[i][1], x = H * Math.cos(a) * 0.98, y = g.yt + g.rt * Math.sin(a) - 0.6;
      if (Math.sin(a) < 0) y -= 0.6;
      var b = function (t) { capPath(t, x, y, kk); };
      ctx.lineJoin = 'round';
      ctx.strokeStyle = SNOW.line; ctx.lineWidth = 2.4; ctx.beginPath(); b(ctx); ctx.stroke();
      ctx.fillStyle = SNOW.shade; ctx.beginPath(); b(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); b(ctx); ctx.clip();
      ctx.translate(-0.6 * kk, -1.2 * kk); ctx.fillStyle = SNOW.base; ctx.beginPath(); b(ctx); ctx.fill();
      ctx.restore();
      dot(ctx, x - 0.8 * kk, y - 2.6 * kk, 0.9 * kk, '#FFFFFF');
    }
  }

  // ================================================================= DRUM (coloured tom)
  var DRUM = {
    g: 'drum',
    col: function (th) { return pal(th.color) || FALLBACK.red; },
    draw: function (ctx, th, o) { standDrum(ctx, 'drum', this.col(th), o); }
  };

  // ================================================================= SHAPE drum (cream body + big emblem)
  var SHAPE = {   // emblems in a −50..50 × 11..98 design box (centre ≈ 55), scaled onto the drum front
    circle:   { b: function (t) { circ(t, 0, 55, 44); }, k: 1 },
    square:   { b: function (t) { rrect(t, -42, 13, 84, 84, 10); }, k: 1.1 },
    triangle: { b: function (t) { rpoly(t, [[0, 8], [52, 96], [-52, 96]], [9, 9, 9]); }, k: 1, dy: 3 },
    star:     { b: function (t) { rpoly(t, starPts(0, 59, 52, 23), [5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5, 5, 2.5]); }, k: 1.05, dy: 2 },
    heart:    { b: function (t) {
      t.moveTo(0, 96);
      t.bezierCurveTo(-14, 85, -48, 66, -48, 38);
      t.bezierCurveTo(-48, 22, -36, 13, -23.5, 13);
      t.bezierCurveTo(-11, 13, -3, 20, 0, 29);
      t.bezierCurveTo(3, 20, 11, 13, 23.5, 13);
      t.bezierCurveTo(36, 13, 48, 22, 48, 38);
      t.bezierCurveTo(48, 66, 14, 85, 0, 96);
      t.closePath();
    }, k: 1 },
    rect:     { b: function (t) { rrect(t, -58, 26, 116, 60, 9); }, k: 1 },
    diamond:  { b: function (t) { rpoly(t, [[0, 7], [36, 55], [0, 103], [-36, 55]], [7, 7, 7, 7]); }, k: 1 },
    oval:     { b: function (t) { ell(t, 0, 55, 31, 45, 0); }, k: 1 }
  };
  function shapeOf(th) { return SHAPE[th.shape] ? th.shape : 'circle'; }
  var EMB_H = 43;   // emblem height (design units) — ≈ 82 % of the front between the hoops
  function emblem(ctx, s, c) {
    var g = GEO.shape, S = SHAPE[s], b = bbox('emb.' + s, S.b), k = EMB_H / 90 * S.k;
    var cy = (frontTop(g) + frontBot(g)) / 2 + (S.dy || 0) * k;
    if (b.w * k > 80) k = 80 / b.w;
    ctx.save(); ctx.translate(0, cy); ctx.scale(k, k); ctx.translate(0, -(b.y + b.h / 2));
    var p = P('emb.' + s, S.b);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 9 / k; ctx.lineJoin = 'round'; strokeP(ctx, p);     // sticker edge
    cel(ctx, 'emb.' + s, S.b, c, {
      s: 5, lw: 3.6 / k, line: lineOf(c),
      hl: [b.x + b.w * 0.3, b.y + b.h * 0.27, b.w * 0.12, b.h * 0.07, -0.6]
    });
    ctx.restore();
  }
  var SHAPED = {
    g: 'shape',
    col: function (th) { return pal(th.color) || FALLBACK.blue; },
    draw: function (ctx, th, o) {
      var c = this.col(th), s = shapeOf(th);
      standDrum(ctx, 'shape', CREAM, o, function (x) { emblem(x, s, c); }, SKIN.dark);
    }
  };

  // ================================================================= BIG bass drum (beat mode)
  var BIG = {
    g: 'big',
    col: function () { return WOOD; },
    draw: function (ctx, th, o) {
      var g = GEO.big, cy = (frontTop(g) + frontBot(g)) / 2;
      standDrum(ctx, 'big', WOOD, o, function (x) { snowflake(x, 0, cy + 1, 21, STAR); });
    }
  };

  // ================================================================= DOTS drum (counting, age 5+)
  var DOTC = FALLBACK.red;
  var PANEL = { x: -40, w: 80 };
  function panelRect(k) { var g = GEO[k], y0 = frontTop(g) + 3, y1 = frontBot(g) - 3.5; return { x: PANEL.x, y: y0, w: PANEL.w, h: y1 - y0 }; }
  function panel(ctx, k) {
    var r = panelRect(k), key = 'panel.' + k;
    var b = function (t) { rrect(t, r.x, r.y, r.w, r.h, 8); };
    cel(ctx, key, b, { base: '#FFF8EC', dark: '#D8C3A0', light: '#FFFFFF' }, {
      s: -2.2, shade: '#EBDCC0', line: '#9C7650', lw: 2.6, hl: false
    });
    return r;
  }
  function dotLayout(n, r) {
    var out = [], i, cx = 0, cy = r.y + r.h / 2, rr, sp;
    if (n <= 3) { sp = 22; rr = 9; for (i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * sp, cy, rr]); return out; }
    if (n <= 5) { sp = 15.5; rr = 6.8; for (i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * sp, cy, rr]); return out; }
    // 6–10: ten-frame (rows of 5); 11–12: two rows of 6 — always two rows so the dots stay big enough to count on a phone
    var per = n <= 10 ? 5 : 6;
    sp = n <= 10 ? 14.8 : 12.6; rr = n <= 10 ? 6.2 : 5.4;
    for (i = 0; i < n; i++) {
      var row = Math.floor(i / per), col = i % per, inRow = row ? n - per : per;
      out.push([cx + (col - (row ? (per - 1) / 2 : (inRow - 1) / 2)) * sp, cy + (row ? 7.6 : -7.6), rr]);   // the second row starts under the first
    }
    return out;
  }
  var DOTS = {
    g: 'dots',
    col: function () { return WOOD; },
    draw: function (ctx, th, o) {
      var n = Math.max(1, Math.min(12, Math.round(num(th.n, 3)))), cnt = o.count == null ? -1 : num(o.count, -1);
      standDrum(ctx, 'dots', WOOD, o, function (x) {
        var L = dotLayout(n, panel(x, 'dots'));
        for (var i = 0; i < L.length; i++) {
          var d = L[i];
          dot(x, d[0] + 0.6, d[1] + 1.1, d[2], 'rgba(150,110,70,0.25)');
          dot(x, d[0], d[1], d[2], DOTC.base);
          x.strokeStyle = DOTC.dark; x.lineWidth = 1.6; x.beginPath(); circ(x, d[0], d[1], d[2]); x.stroke();
          oval(x, d[0] - d[2] * 0.32, d[1] - d[2] * 0.36, d[2] * 0.34, d[2] * 0.24, -0.6, 'rgba(255,255,255,0.75)');
          if (cnt >= 0 && i < cnt) {
            x.strokeStyle = '#E8A21A'; x.lineWidth = 4.2; x.beginPath(); circ(x, d[0], d[1], d[2] + 2.4); x.stroke();
            x.strokeStyle = '#FFFFFF'; x.lineWidth = 2.2; x.beginPath(); circ(x, d[0], d[1], d[2] + 2.4); x.stroke();
          }
        }
      });
    }
  };

  // ================================================================= GLYPH drum
  function glyphText(t) { var s = t.text != null ? String(t.text) : t.n != null ? String(t.n) : '?'; return s.length ? s.slice(0, 2) : '?'; }
  function glyphFont(px) { return '900 ' + Math.round(px * 10) / 10 + 'px ' + FONT; }
  /** chunky carved text centred at (x, y) fitting maxW × maxH; col = ink colour */
  function carvedText(ctx, txt, x, y, maxW, maxH, col) {
    var px = maxH * 1.12;
    ctx.font = glyphFont(px);
    var m = ctx.measureText ? ctx.measureText(txt) : null, w = m && m.width > 0 ? m.width : px * 0.64 * txt.length;
    if (w > maxW) { px *= maxW / w; ctx.font = glyphFont(px); m = ctx.measureText ? ctx.measureText(txt) : null; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var asc = m && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : px * 0.72,
      desc = m && m.actualBoundingBoxDescent >= 0 && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxDescent : 0;
    var by = y + (asc - desc) / 2;
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillText(txt, x + 0.9, by + 1.6);       // the lip catches light
    ctx.fillStyle = mix(col, '#2F2A3A', 0.35); ctx.fillText(txt, x - 0.5, by - 0.6);       // inner wall
    ctx.fillStyle = col; ctx.fillText(txt, x, by);
  }
  var GLYPH = {
    g: 'glyph',
    col: function () { return WOOD; },
    draw: function (ctx, th, o) {
      var c = pal(th.color), txt = glyphText(th), ink = c ? (c.base === '#FFD23F' ? '#C99A12' : c.base) : '#5B6B9A';
      standDrum(ctx, 'glyph', WOOD, o, function (x) {
        var r = panel(x, 'glyph');
        carvedText(x, txt, 0, r.y + r.h / 2, txt.length > 1 ? 54 : 40, r.h * 0.74, ink);
      });
    }
  };

  // ================================================================= ARCTIC ANIMALS peeking over a small birch drum
  // Heads are designed around (0, 0) = head centre (≈ radius 22, nothing above −27) and drawn at (0, HY).
  // Slate sticker border (DESIGN §0.1: white animals must read on snow). front(ctx, c, open) = parts drawn OVER the drum
  // (walrus tusks hang over the rim).
  var HY = -67, BORDER = 3.8;
  var PAWX = 21, PAWY = -44.5;
  var FLECK = '#3B3F4A';
  function fleck(ctx, x, y, w, rot) {   // a small dark feather tip: a filled little drop pointing down
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = FLECK; ctx.beginPath(); ctx.moveTo(-w * 0.75, -w * 0.3); ctx.quadraticCurveTo(0, -w * 0.55, w * 0.75, -w * 0.3);
    ctx.quadraticCurveTo(w * 0.3, w * 0.7, 0, w * 0.75); ctx.quadraticCurveTo(-w * 0.3, w * 0.7, -w * 0.75, -w * 0.3); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function blackNose(ctx, x, y, rx, ry) {
    cel(ctx, 'nose.' + rx + '.' + ry, function (t) {
      t.moveTo(x - rx, y - ry * 0.55); t.quadraticCurveTo(x, y - ry * 1.25, x + rx, y - ry * 0.55);
      t.quadraticCurveTo(x + rx * 0.9, y + ry * 0.9, x, y + ry); t.quadraticCurveTo(x - rx * 0.9, y + ry * 0.9, x - rx, y - ry * 0.55); t.closePath();
    }, { base: '#2F2A3A', dark: '#1C1824', light: '#6E6880' }, { lw: 1.2, s: 0.8, hl: [x - rx * 0.35, y - ry * 0.35, rx * 0.32, ry * 0.22, -0.3], hlc: 'rgba(255,255,255,0.75)' });
  }
  var WALRUS_PAD = { base: '#D9B08C', dark: '#94663F', light: '#F2DCC4' };
  function walrusPad(ctx, o) {
    if (o > 0.05) {   // mouth opens under the pad, between the tusks
      var h = 3 + 6 * o;
      oval(ctx, 0, 14 + h * 0.4, 4.6, h * 0.55 + 1, 0, MOUTH);
      oval(ctx, 0, 14 + h * 0.62, 2.6, Math.max(0.5, h * 0.22), 0, TONGUE);
    }
    cel(ctx, 'walrus.pad', function (t) { circ(t, -7.2, 5.6, 9); circ(t, 7.2, 5.6, 9); }, WALRUS_PAD, { lw: 2.2, s: 1.8, under: true, line: '#94663F', hl: [-9.5, 1.5, 3.4, 1.8, -0.4] });
    ctx.fillStyle = rgba('#7A5236', 0.7);
    [[-11, 4], [-7, 3], [-3, 5], [-12, 8.5], [-8, 7.5], [-4, 9.5], [-9, 11.5], [11, 4], [7, 3], [3, 5], [12, 8.5], [8, 7.5], [4, 9.5], [9, 11.5]]
      .forEach(function (q) { ctx.beginPath(); circ(ctx, q[0], q[1], 0.9); ctx.fill(); });
    ctx.strokeStyle = rgba('#7A5236', 0.6); ctx.lineWidth = 0.9; ctx.beginPath();
    [-1, 1].forEach(function (sd) { [5.5, 8.5, 11.5].forEach(function (y, i) { ctx.moveTo(sd * 15.5, y); ctx.lineTo(sd * (22 + i), y + (i - 1) * 2.2); }); });
    ctx.stroke();
  }
  var AN = {
    seal: {   // grey harbour seal: round head, big dark eyes, puffy spotted whisker pads, no ears
      c: { base: '#A7B0BB', dark: '#5F6A78', light: '#DCE2E8' }, paw: 'flipper',
      parts: [['head', function (t) { ell(t, 0, -1, 23.5, 21, 0); }]],
      face: function (ctx, c, o) {
        ctx.save(); clipP(ctx, P('seal.head', AN.seal.parts[0][1]));
        [[-12, -14, 2.4], [8, -17, 2], [15, -8, 1.6], [-18, -5, 1.5], [1, -12, 1.4], [19, 3, 1.3], [-5, -19, 1.3]].forEach(function (q) { dot(ctx, q[0], q[1], q[2], rgba(c.dark, 0.38)); });
        oval(ctx, 0, 10, 18, 9, 0, rgba(c.light, 0.55));
        ctx.restore();
        eye(ctx, -9.5, -5.5, 4.9); eye(ctx, 9.5, -5.5, 4.9);
        cheek(ctx, -16.5, 4, 3.4); cheek(ctx, 16.5, 4, 3.4);
        if (o > 0.05) mouth(ctx, 0, 12.5, 4, o, c.dark);
        cel(ctx, 'seal.pad', function (t) { circ(t, -5.4, 6.8, 6.4); circ(t, 5.4, 6.8, 6.4); }, { base: '#E2E7EC', dark: '#7D8896', light: '#FFFFFF' }, { lw: 1.8, s: 1.4, under: true, line: '#7D8896', hl: false });
        [[-7, 6], [-4, 8.5], [-8, 9.5], [7, 6], [4, 8.5], [8, 9.5]].forEach(function (q) { dot(ctx, q[0], q[1], 0.8, rgba(c.dark, 0.8)); });
        blackNose(ctx, 0, 1.8, 3.8, 2.8);
        whiskers(ctx, 8, 11, 26, rgba('#3E4652', 0.6));
        if (o <= 0.05) { ctx.strokeStyle = c.dark; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-2.4, 13.4); ctx.quadraticCurveTo(0, 15.4, 2.4, 13.4); ctx.stroke(); }
      }
    },
    walrus: {   // brown, small eyes, a big bristly whisker pad and two white tusks hanging over the drum rim
      c: { base: '#B88A68', dark: '#7A5236', light: '#E3C3A5' }, paw: 'flipper',
      parts: [['head', function (t) { ell(t, 0, -2, 24, 20.5, 0); }]],
      face: function (ctx, c, o) {
        ctx.strokeStyle = rgba(c.dark, 0.45); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(-5, -16); ctx.quadraticCurveTo(0, -18, 5, -16); ctx.moveTo(-3.5, -13); ctx.quadraticCurveTo(0, -14.5, 3.5, -13); ctx.stroke();
        eye(ctx, -10, -7.5, 3.4); eye(ctx, 10, -7.5, 3.4);
        cheek(ctx, -17.5, -0.5, 3.4); cheek(ctx, 17.5, -0.5, 3.4);
        oval(ctx, -2.6, -2.2, 1.4, 1, 0.3, rgba(c.dark, 0.9)); oval(ctx, 2.6, -2.2, 1.4, 1, -0.3, rgba(c.dark, 0.9));
        walrusPad(ctx, o);
      },
      front: function (ctx, c, o) {
        [-1, 1].forEach(function (sd) {
          cel(ctx, 'walrus.tusk' + sd, function (t) {
            t.moveTo(sd * 2.6, 11); t.quadraticCurveTo(sd * 2.4, 22, sd * 4.6, 29.5); t.quadraticCurveTo(sd * 6.4, 30.5, sd * 7.4, 28.5);
            t.quadraticCurveTo(sd * 8.6, 20, sd * 8.6, 11); t.closePath();
          }, { base: '#FFF9EC', dark: '#B8A27A', light: '#FFFFFF' }, { lw: 2, s: sd > 0 ? 1.4 : -1.2, hl: false });
        });
        walrusPad(ctx, o);   // the tusks come out from under the pad
      }
    },
    owl: {   // snowy owl: white, round head, big yellow eyes, black flecks, little dark hooked beak
      c: { base: '#FBFAF5', dark: '#8C8478', light: '#FFFFFF' }, paw: 'wing', fleck: true,
      parts: [['head', function (t) {
        t.moveTo(-23, 2); t.bezierCurveTo(-25, -14, -16, -23, 0, -23); t.bezierCurveTo(16, -23, 25, -14, 23, 2);
        t.bezierCurveTo(21, 15, 11, 20, 0, 20); t.bezierCurveTo(-11, 20, -21, 15, -23, 2); t.closePath();
      }]],
      face: function (ctx, c, o) {
        [[-14, -16, 0.5], [-6.5, -19.5, 0.15], [3, -20, -0.1], [11.5, -17, -0.45], [-20.5, -7, 0.9], [20.5, -7, -0.9], [-1.5, -15.5, 0], [7, -14, -0.2], [-17, -12.5, 0.6], [17.5, -12, -0.6]]
          .forEach(function (q) { fleck(ctx, q[0], q[1], 2.4, q[2]); });
        // facial disc rims
        ctx.strokeStyle = rgba(c.dark, 0.32); ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.arc(-9.5, -1.5, 10, Math.PI * 0.7, Math.PI * 1.75); ctx.moveTo(9.5 + 10 * Math.cos(-Math.PI * 0.75), -1.5 + 10 * Math.sin(-Math.PI * 0.75));
        ctx.arc(9.5, -1.5, 10, -Math.PI * 0.75, Math.PI * 0.3); ctx.stroke();
        [-9.5, 9.5].forEach(function (x) {
          dot(ctx, x, -2.5, 7, '#F7C531'); ctx.strokeStyle = '#B9870E'; ctx.lineWidth = 1.5; ctx.beginPath(); circ(ctx, x, -2.5, 7); ctx.stroke();
          dot(ctx, x + 0.4, -2.2, 3.9, '#1F2230');
          dot(ctx, x - 1.2, -3.8, 1.6, '#FFFFFF'); dot(ctx, x + 1.6, -0.6, 0.7, 'rgba(255,255,255,0.8)');
        });
        cheek(ctx, -15.5, 8, 3); cheek(ctx, 15.5, 8, 3);
        var BK = '#4A4F5A';
        ctx.lineJoin = 'round';
        if (o > 0.05) {
          oval(ctx, 0, 9 + 2.4 * o, 3.4, 1.6 + 2.6 * o, 0, MOUTH);
          ctx.fillStyle = BK; ctx.beginPath(); rpoly(ctx, [[-3.6, 3.5], [3.6, 3.5], [0, 8.2]], 1.1); ctx.fill();
          ctx.beginPath(); rpoly(ctx, [[-2.8, 10 + 3 * o], [2.8, 10 + 3 * o], [0, 12.5 + 3 * o]], 0.8); ctx.fill();
        } else {
          ctx.fillStyle = BK; ctx.beginPath(); rpoly(ctx, [[-3.6, 3.5], [3.6, 3.5], [0.6, 11]], 1.2); ctx.fill();
          dot(ctx, -1.2, 5, 0.8, 'rgba(255,255,255,0.6)');
        }
        // soft white feathers over the beak root
        ctx.strokeStyle = c.base; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-3.5, 3.4); ctx.quadraticCurveTo(0, 2, 3.5, 3.4); ctx.stroke();
      }
    },
    wolf: {   // grey arctic wolf: pointed ears, ruff cheeks, lighter muzzle, black nose
      c: { base: '#8E97A6', dark: '#4E5666', light: '#C5CBD5' }, paw: 'paw',
      parts: [
        ['earL', function (t) { rpoly(t, [[-22, -9], [-17, -27], [-5, -17]], [3, 2.6, 3]); }],
        ['earR', function (t) { rpoly(t, mirror([[-22, -9], [-17, -27], [-5, -17]]), [3, 2.6, 3]); }],
        ['head', function (t) { rpoly(t, [[-14, -19], [14, -19], [22, -9], [27, 5], [18, 9], [9, 17], [0, 19], [-9, 17], [-18, 9], [-27, 5], [-22, -9]], [6, 6, 6, 3, 4, 5, 6, 5, 4, 3, 6]); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = '#D9C3C8'; ctx.beginPath(); rpoly(ctx, [[-18.5, -11], [-16.5, -22], [-9, -16.5]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-18.5, -11], [-16.5, -22], [-9, -16.5]]), 2); ctx.fill();
        ctx.save(); clipP(ctx, P('wolf.head', AN.wolf.parts[2][1]));
        ctx.fillStyle = '#EEF0F4'; ctx.beginPath();
        rpoly(ctx, [[-27, 5], [-17, 0], [-8, 4], [0, 1], [8, 4], [17, 0], [27, 5], [12, 22], [-12, 22]], 3); ctx.fill();
        ctx.fillStyle = rgba(c.dark, 0.22); ctx.beginPath(); rpoly(ctx, [[-10, -19], [10, -19], [3, -6], [-3, -6]], 3); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = rgba(c.dark, 0.5); ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(-13, -10); ctx.lineTo(-6, -8.5); ctx.moveTo(13, -10); ctx.lineTo(6, -8.5); ctx.stroke();
        eye(ctx, -9, -4.5, 3.5); eye(ctx, 9, -4.5, 3.5);
        cheek(ctx, -16, 5, 3); cheek(ctx, 16, 5, 3);
        cel(ctx, 'wolf.muz', function (t) { ell(t, 0, 6.5, 9.5, 8, 0); }, { base: '#F6F7FA', dark: '#9AA2AF', light: '#FFFFFF' }, { lw: 1.8, s: 1.4, hl: false });
        blackNose(ctx, 0, 1.8, 4.4, 3.2);
        if (o > 0.05) mouth(ctx, 0, 9.5, 4, o, c.dark);
        else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 8.5);
          ctx.moveTo(-4.5, 8.5); ctx.quadraticCurveTo(-2.2, 11.6, 0, 8.5); ctx.quadraticCurveTo(2.2, 11.6, 4.5, 8.5); ctx.stroke();
        }
      }
    },
    bear: {   // polar bear: soft cream fur, round ears, light muzzle, big black nose
      c: { base: '#F3EBD8', dark: '#A88A5E', light: '#FFFDF6' }, paw: 'paw', beans: true,
      parts: [
        ['earL', function (t) { circ(t, -16, -15.5, 7.2); }], ['earR', function (t) { circ(t, 16, -15.5, 7.2); }],
        ['head', function (t) { ell(t, 0, 0, 23, 20, 0); }]
      ],
      face: function (ctx, c, o) {
        dot(ctx, -16, -15.5, 3.8, '#E2D0AE'); dot(ctx, 16, -15.5, 3.8, '#E2D0AE');
        eye(ctx, -9, -4.5, 3.5); eye(ctx, 9, -4.5, 3.5);
        cheek(ctx, -15.5, 4.5, 3.4); cheek(ctx, 15.5, 4.5, 3.4);
        cel(ctx, 'bear.muz', function (t) { ell(t, 0, 7, 11, 8.2, 0); }, { base: '#FCF8EE', dark: '#C2A57A', light: '#FFFFFF' }, { lw: 1.8, s: 1.6, hl: false });
        blackNose(ctx, 0, 3.4, 5, 3.6);
        if (o > 0.05) mouth(ctx, 0, 10.5, 4, o, '#7A6040');
        else {
          ctx.strokeStyle = '#7A6040'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(0, 10);
          ctx.moveTo(-4.4, 10); ctx.quadraticCurveTo(-2.2, 12.8, 0, 10); ctx.quadraticCurveTo(2.2, 12.8, 4.4, 10); ctx.stroke();
        }
      }
    },
    fox: {   // arctic fox: white, big pointy ears with grey insides, fluffy cheeks, small black nose on a pointy chin
      c: { base: '#FCFCFB', dark: '#8A909C', light: '#FFFFFF' }, paw: 'paw',
      parts: [
        ['earL', function (t) { rpoly(t, [[-23, -5], [-21, -27], [-6, -16]], [3, 3, 3]); }],
        ['earR', function (t) { rpoly(t, mirror([[-23, -5], [-21, -27], [-6, -16]]), [3, 3, 3]); }],
        ['head', function (t) { rpoly(t, [[-13, -17], [13, -17], [21, -8], [28, 5], [16, 8], [5, 17], [-5, 17], [-16, 8], [-28, 5], [-21, -8]], [7, 7, 6, 2.5, 4, 4, 4, 4, 2.5, 6]); }]
      ],
      face: function (ctx, c, o) {
        ctx.fillStyle = '#BFC5CF'; ctx.beginPath(); rpoly(ctx, [[-19.5, -8], [-19.5, -22.5], [-10, -15]], 2); ctx.fill();
        ctx.beginPath(); rpoly(ctx, mirror([[-19.5, -8], [-19.5, -22.5], [-10, -15]]), 2); ctx.fill();
        ctx.save(); clipP(ctx, P('fox.head', AN.fox.parts[2][1]));
        ctx.fillStyle = 'rgba(168,175,188,0.35)'; ctx.beginPath(); ell(ctx, 0, -17, 14, 7, 0); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(138,144,156,0.45)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(-21, 4); ctx.lineTo(-16, 3.5); ctx.moveTo(21, 4); ctx.lineTo(16, 3.5); ctx.stroke();
        eye(ctx, -8.5, -4, 3.5); eye(ctx, 8.5, -4, 3.5);
        cheek(ctx, -14, 4.5, 3); cheek(ctx, 14, 4.5, 3);
        blackNose(ctx, 0, 8.6, 3.4, 2.5);
        whiskers(ctx, 10, 5, 17, 'rgba(110,116,128,0.5)');
        if (o > 0.05) mouth(ctx, 0, 12.2, 3.2, o, c.dark);
        else {
          ctx.strokeStyle = c.dark; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, 11); ctx.lineTo(0, 12.6);
          ctx.moveTo(-3, 12.6); ctx.quadraticCurveTo(-1.5, 14.6, 0, 12.6); ctx.quadraticCurveTo(1.5, 14.6, 3, 12.6); ctx.stroke();
        }
      }
    }
  };
  function animalOf(th) { return th && AN[th.animal] ? th.animal : 'seal'; }
  function headParts(t, a) { a.parts.forEach(function (p) { p[1](t); }); }
  function stickerHead(ctx, a, name, w, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round';
    for (var i = 0; i < a.parts.length; i++) { var p = P(name + '.' + a.parts[i][0], a.parts[i][1]); strokeP(ctx, p); fillP(ctx, p); }
  }
  /** the head (sticker border + parts + face) at the current origin */
  function drawHead(ctx, name, open) {
    var a = AN[name];
    ctx.save(); ctx.translate(0.8, 1.6); stickerHead(ctx, a, name, 2 * BORDER + 1.6, 'rgba(40,50,70,0.2)'); ctx.restore();
    stickerHead(ctx, a, name, 2 * BORDER, SLATE);
    for (var i = 0; i < a.parts.length; i++) {
      var pp = a.parts[i], main = pp[0] === 'head';
      cel(ctx, name + '.' + pp[0], pp[1], pp[2] || a.c, { lw: 2.6, s: main ? 3.4 : 2, shade: mix(a.c.base, a.c.dark, 0.26) });
    }
    a.face(ctx, a.c, open);
  }
  function pawPath(kind, sd) {
    var x = sd * PAWX, y = PAWY;
    if (kind === 'flipper') return function (t) { ell(t, x + sd * 1, y + 0.5, 11, 5.6, sd * 0.22); };
    if (kind === 'wing') return function (t) { ell(t, x, y - 0.5, 10.5, 6.2, sd * 0.2); circ(t, x + sd * 6.2, y + 3.4, 3.6); circ(t, x + sd * 0.6, y + 4.6, 3.6); circ(t, x - sd * 4.8, y + 4, 3.2); };
    return function (t) { ell(t, x, y, 8.6, 6.2, 0); };
  }
  function drawPaws(ctx, name) {
    var a = AN[name], kind = a.paw || 'paw';
    [-1, 1].forEach(function (sd) {
      var b = pawPath(kind, sd), key = name + '.paw' + sd, p = P(key, b);
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2 * BORDER - 0.6; ctx.lineJoin = 'round'; strokeP(ctx, p);
      ctx.fillStyle = SLATE; fillP(ctx, p);
      cel(ctx, key, b, a.c, { lw: 2.2, s: 1.6, hl: false, under: kind === 'wing', shade: mix(a.c.base, a.c.dark, 0.26) });
      var x = sd * PAWX, y = PAWY;
      ctx.lineCap = 'round';
      if (kind === 'flipper') {
        [-4, 0, 4].forEach(function (dx) { line(ctx, [x + sd * 3 + dx, y + 1.4, x + sd * 3 + dx + sd * 0.6, y + 4.4], rgba(a.c.dark, 0.85), 1.3); });
      } else if (kind === 'wing') {
        if (a.fleck) { fleck(ctx, x - sd * 6, y - 2, 2, 0.3 * sd); fleck(ctx, x + sd * 1, y - 3.4, 2, 0); fleck(ctx, x + sd * 7.5, y - 1, 1.8, -0.3 * sd); fleck(ctx, x - sd * 2.5, y + 1.4, 1.8, 0.1); }
        else { ctx.strokeStyle = rgba(a.c.dark, 0.5); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x - sd * 6, y - 1); ctx.quadraticCurveTo(x, y + 1.5, x + sd * 6, y - 0.5); ctx.stroke(); }
      } else {
        line(ctx, [x - 2.7, y + 1.5, x - 2.7, y + 5.2], rgba(a.c.dark, 0.85), 1.3);
        line(ctx, [x + 2.7, y + 1.5, x + 2.7, y + 5.2], rgba(a.c.dark, 0.85), 1.3);
        if (a.beans) { [-3.6, 0, 3.6].forEach(function (dx) { dot(ctx, x + dx, y - 2.6 + Math.abs(dx) * 0.25, 1.25, '#6A5848'); }); }
      }
    });
  }
  function songLines(ctx, s) {
    if (s < 0.05) return;
    ctx.save(); ctx.globalAlpha *= clamp01(s * 1.5); ctx.lineCap = 'round';
    [[11, 1], [17.5, 0.8]].forEach(function (q, i) {
      var r = q[0], cx = 23, cy = HY - 12;
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(cx, cy, r, -0.85, 0.15); ctx.stroke();
      ctx.strokeStyle = SLATE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(cx, cy, r, -0.85, 0.15); ctx.stroke();
      if (!i) {
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(-cx, cy, r, Math.PI - 0.15, Math.PI + 0.85); ctx.stroke();
        ctx.strokeStyle = SLATE; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(-cx, cy, r, Math.PI - 0.15, Math.PI + 0.85); ctx.stroke();
      }
    });
    ctx.restore();
  }
  var ANIMAL = {
    g: 'animal',
    col: function () { return WOOD; },
    headBox: function (name) {
      return bbox('head.' + name, function (t) { headParts(t, AN[name]); });
    },
    box: function (th) {
      var name = animalOf(th), hb = this.headBox(name), gb = geoBox(GEO.animal), pad = BORDER + 0.4;
      var w = Math.max(gb.w, 2 * Math.max(-(hb.x - pad), hb.x + hb.w + pad), 2 * (PAWX + 10 + BORDER));
      var h = Math.max(gb.h, -(HY + hb.y - pad));
      return { w: Math.min(100, w), h: Math.min(100, h), cy: -Math.min(100, h) / 2 };
    },
    sil: function (t, th) {     // the head parts only (the drum has its own silhouette)
      var name = animalOf(th);
      var a = AN[name];
      a.parts.forEach(function (p) { var q = { moveTo: function (x, y) { t.moveTo(x, y + HY); }, lineTo: function (x, y) { t.lineTo(x, y + HY); },
        quadraticCurveTo: function (a1, b1, x, y) { t.quadraticCurveTo(a1, b1 + HY, x, y + HY); },
        bezierCurveTo: function (a1, b1, a2, b2, x, y) { t.bezierCurveTo(a1, b1 + HY, a2, b2 + HY, x, y + HY); },
        ellipse: function (x, y, rx, ry, r, a0, a1, ccw) { t.ellipse(x, y + HY, rx, ry, r, a0, a1, ccw); },
        arc: function (x, y, r, a0, a1, ccw) { t.arc(x, y + HY, r, a0, a1, ccw); }, closePath: function () { t.closePath(); } };
        p[1](q); });
    },
    draw: function (ctx, th, o) {
      var name = animalOf(th), open = clamp01(o.sing);
      ctx.save(); ctx.translate(0, HY - 1.5 * open); drawHead(ctx, name, open); ctx.restore();
      standDrum(ctx, 'animal', WOOD, o);
      if (AN[name].front) { ctx.save(); ctx.translate(0, HY - 1.5 * open); AN[name].front(ctx, AN[name].c, open); ctx.restore(); }
      drawPaws(ctx, name);
      songLines(ctx, open);
    }
  };

  var K = { drum: DRUM, shape: SHAPED, big: BIG, dots: DOTS, animal: ANIMAL, glyph: GLYPH };
  function kindOf(th) { return K[th && th.kind] || DRUM; }
  function boxU(th) {           // design-unit box {w, h, cy}
    var Kd = kindOf(th);
    if (Kd.box) return Kd.box(th);
    var b = geoBox(GEO[Kd.g]);
    return { w: Math.min(100, b.w), h: Math.min(100, b.h), cy: -b.h / 2 };
  }
  function silOf(Kd, th) { return Kd.sil ? function (t) { Kd.sil(t, th); } : gp(Kd.g, 'sil'); }

  // ================================================================= PUBLIC: drums
  function bodyBox(thing, size) {
    size = num(size, 112);
    var b = boxU(thing || {}), s = size / 100;
    return { w: Math.min(size, b.w * s), h: Math.min(size, b.h * s), cy: b.cy * s };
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
    var b = boxU(thing), c = Kd.col(thing), s = size / 100 * pop;
    var glow = clamp01(o.glow), dull = !!(+o.dull), ring = dull ? 0 : clamp01(o.ring), dim = clamp01(o.dim), night = clamp01(o.night);
    var sq = Math.max(0.5, Math.min(1.5, num(o.sq, 1))), sx = 1 / Math.sqrt(sq);
    var g = GEO[Kd.g], cy = b.cy, sil = Kd === ANIMAL ? P('sil.head.' + animalOf(thing), silOf(Kd, thing)) : null;
    ctx.save();
    ctx.scale(s, s);
    if (dim > 0) ctx.globalAlpha *= 1 - 0.55 * dim;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // soft gold halo (not squashed)
    if (glow > 0.01) {
      var R = 64 + 16 * glow;
      var gr = ctx.createRadialGradient(0, cy, R * 0.2, 0, cy, R);
      gr.addColorStop(0, 'rgba(255,230,140,' + (0.75 * glow).toFixed(3) + ')');
      gr.addColorStop(0.55, 'rgba(255,214,100,' + (0.42 * glow).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, 0, cy, R); ctx.fill();
    }
    ctx.scale(sx, sq);
    // rims behind the body: gold glow, cool moonlight (never darkens the body), white strike flash.
    // Animals: the head silhouette carries the sticker border, so its rim is that much wider.
    var dsil = P('g.' + Kd.g + '.sil', gp(Kd.g, 'sil'));
    var rim = function (col, w, dx, dy) {
      ctx.save(); ctx.translate(dx || 0, dy || 0); ctx.strokeStyle = col;
      ctx.lineWidth = w; strokeP(ctx, dsil);
      if (Kd === ANIMAL) { ctx.lineWidth = w + 2 * BORDER; strokeP(ctx, sil); }
      ctx.restore();
    };
    if (glow > 0.01) rim('rgba(255,236,160,' + (0.9 * glow).toFixed(3) + ')', 8 + 6 * glow);
    // a thin light rim always (purple / pink pop on dusky skies) + a pale halo (≈ 3 px at 112) once night > 0.3
    var halo = night > 0.3 ? Math.min(1, (night - 0.3) / 0.4) : 0;
    rim('rgba(255,255,255,' + (0.55 + 0.35 * halo).toFixed(3) + ')', LW + 2.4 + 3.2 * halo);
    if (night > 0.01) rim('rgba(214,226,255,' + (0.3 * night).toFixed(3) + ')', LW + 9 * halo + 2, -0.8, -1);
    if (ring > 0.01) rim('rgba(255,255,255,' + (0.9 * ring).toFixed(3) + ')', 5 + 8 * ring);
    FLASH = ring;
    try { Kd.draw(ctx, thing, o); } finally { FLASH = 0; }
    // moonlight inside the body: a cool rim along the upper-left edge
    if (night > 0.01) {
      var pb = P('g.' + Kd.g + '.body', gp(Kd.g, 'body'));
      ctx.save(); clipP(ctx, pb);
      ctx.translate(2.6, 2.2); ctx.strokeStyle = 'rgba(214,226,255,' + (0.55 * night).toFixed(3) + ')'; ctx.lineWidth = 3; strokeP(ctx, pb);
      ctx.restore();
    }
    // sound rings rising from the skin: )) (( arcs on both sides, expanding and fading
    if (ring > 0.01) {
      var ac = c === WOOD || c === CREAM ? GOLD : c, H = rh(g);
      for (var k = 0; k < 3; k++) {
        var f = (1 - ring) * 0.9 + k * 0.22, a = ring * (1 - k * 0.26);
        if (a < 0.03) continue;
        var rx = H * (0.86 + 0.34 * f), ry = rx * 0.55, yy = g.yt - 6 - f * 14, span = 0.5 - k * 0.07;
        for (var side = 0; side < 2; side++) {
          var a0 = side ? -span : Math.PI - span, a1 = side ? span : Math.PI + span;
          ctx.strokeStyle = rgba(ac.base, a * 0.85); ctx.lineWidth = 5.4;
          ctx.beginPath(); ctx.ellipse(0, yy, rx, ry, 0, a0, a1); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.95).toFixed(3) + ')'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.ellipse(0, yy, rx, ry, 0, a0, a1); ctx.stroke();
        }
      }
      sparkle(ctx, H * 0.62, g.yt - 14 - 10 * (1 - ring), 4 + 5 * ring, 'rgba(255,255,255,' + (0.95 * ring).toFixed(3) + ')');
    }
    ctx.restore();
  }

  // ================================================================= ICE FLOE (was the cloud cushion; same API)
  // Designed for w = 100 units; origin = the floe's TOP centre (the drum sits there). Top ellipse rx 48 × ry 13 with a gently
  // irregular rim, side face 16 deep; the water plane meets the side at WL (rest 9 below the top centre). dent sinks the floe
  // (the water rises up the side), rip draws expanding ripple ellipses, pop raises it out of / sinks it into the water.
  var FLOE = { rx: 48, ry: 13, T: 16, WL: 9, N: 40 };
  var SEA_TINT = '#3E86B8';
  function floeR(a) { return 1 + 0.035 * Math.sin(3 * a + 0.7) + 0.025 * Math.sin(5 * a + 2.1); }
  function floePt(a, dy) { var m = floeR(a); return [FLOE.rx * m * Math.cos(a), FLOE.ry * m * Math.sin(a) + (dy || 0)]; }
  function floeTop(t) {
    for (var i = 0; i < FLOE.N; i++) { var p = floePt(i * TAU / FLOE.N); if (i) t.lineTo(p[0], p[1]); else t.moveTo(p[0], p[1]); }
    t.closePath();
  }
  /** the front half of the rim (θ 0 → π) shifted down by dy, optionally reversed; first point moveTo when start */
  function floeFront(t, dy, rev, start) {
    var n = FLOE.N / 2;
    for (var i = 0; i <= n; i++) {
      var k = rev ? n - i : i, p = floePt(k * Math.PI / n, dy);
      if (!i && start) t.moveTo(p[0], p[1]); else t.lineTo(p[0], p[1]);
    }
  }
  function floeSide(t) { floeFront(t, 0, false, true); floeFront(t, FLOE.T, true, false); t.closePath(); }
  function floeSil(t) {   // top + side silhouette
    var n = FLOE.N;
    for (var i = 0; i <= n / 2; i++) { var p = floePt(i * Math.PI / (n / 2), FLOE.T); if (i) t.lineTo(p[0], p[1]); else t.moveTo(p[0], p[1]); }
    for (i = n / 2; i <= n; i++) { var q = floePt(i * TAU / n); t.lineTo(q[0], q[1]); }
    t.closePath();
  }
  function dipU(dent) { dent = Math.max(-0.4, Math.min(1, num(dent, 0))); return dent >= 0 ? 12 * dent : 6 * dent; }
  /** px the floe sinks (relative to the water) for that dent: up to 0.12 w; negative dent → it rides up a little */
  function cushionDip(w, dent) { return num(w, 140) / 100 * dipU(dent); }
  function ripple(ctx, wl, rip, front) {
    if (rip < 0.02) return;
    var p = 1 - rip;
    for (var k = 0; k < 3; k++) {
      var f = Math.max(0, Math.min(1, p * 1.15 - k * 0.17 + 0.3)), a = Math.min(1, rip * 1.3) * (1 - k * 0.22) * (1 - 0.45 * f);
      if (a < 0.03) continue;
      var rx = 30 + 50 * f, ry = rx * 0.27, a0 = front ? 0 : Math.PI, a1 = front ? Math.PI : TAU;
      ctx.strokeStyle = 'rgba(30,90,140,' + (0.3 * a).toFixed(3) + ')'; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.ellipse(0, wl + 1.4, rx, ry, 0, a0, a1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')'; ctx.lineWidth = 3 - 0.6 * k;
      ctx.beginPath(); ctx.ellipse(0, wl, rx, ry, 0, a0, a1); ctx.stroke();
    }
  }
  function drawFloe(ctx, o) {
    var dent = Math.max(-0.4, Math.min(1, num(o.dent, 0))), t = num(o.t, 0), wind = clamp01(o.wind), rip = clamp01(o.rip);
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    var bob = 0.7 * Math.sin(t * 1.6), popSink = (1 - pop) * 36;
    var ww = FLOE.WL - dipU(dent) + bob;                                // the water plane on screen (local coords; never moves with pop)
    var wl = ww - popSink;                                              // … and in floe coordinates (the floe sinks by popSink)
    var tilt = num(o.tilt, 0) + wind * 0.03 * Math.sin(t * 1.9) + 0.006 * Math.sin(t * 1.1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // water around the floe: a darker shadow under it, a pale halo on the waterline, the back half of the ripples
    var wa = Math.min(1, pop * 1.5);
    oval(ctx, 2, ww + FLOE.ry + 5, 50, 11, 0, 'rgba(20,70,115,' + (0.16 * wa).toFixed(3) + ')');
    ctx.strokeStyle = 'rgba(225,242,252,' + (0.42 * wa).toFixed(3) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ell(ctx, 0, ww + 0.5, 55, 16, 0); ctx.stroke();
    ripple(ctx, ww, rip, false);
    ctx.save(); ctx.translate(0, popSink); ctx.rotate(tilt);
    var pTop = P('floe.top', floeTop), pSide = P('floe.side', floeSide), pSil = P('floe.sil', floeSil);
    // outline (under), side face, its facets
    ctx.strokeStyle = CLOUD.line; ctx.lineWidth = 4.4; strokeP(ctx, pSil);
    var sg = ctx.createLinearGradient(0, 0, 0, FLOE.ry + FLOE.T);
    sg.addColorStop(0, CLOUD.side); sg.addColorStop(1, CLOUD.side2);
    ctx.fillStyle = sg; fillP(ctx, pSide);
    ctx.save(); clipP(ctx, pSide);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-52, 0, 26, 40);                       // lit left
    ctx.fillStyle = 'rgba(90,140,180,0.18)'; ctx.fillRect(26, 0, 30, 40);                         // shaded right
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath();
    [-30, -9, 14, 33].forEach(function (x, i) { ctx.moveTo(x, 8); ctx.lineTo(x + (i % 2 ? 2 : -2), 34); }); ctx.stroke();
    // under the water: sea-tinted, darker the deeper
    ctx.beginPath(); floeFront(ctx, wl, false, true); ctx.lineTo(60, 80); ctx.lineTo(-60, 80); ctx.closePath();
    var wg = ctx.createLinearGradient(0, wl, 0, wl + FLOE.ry + 18);
    wg.addColorStop(0, rgba(SEA_TINT, 0.42)); wg.addColorStop(1, rgba(SEA_TINT, 0.78));
    ctx.fillStyle = wg; ctx.fill();
    ctx.restore();
    // top surface: ice white with a cool shade crescent, a few snow puffs and soft cracks
    ctx.fillStyle = CLOUD.shade; fillP(ctx, pTop);
    ctx.save(); clipP(ctx, pTop);
    ctx.translate(-2.4, -2.6); ctx.fillStyle = CLOUD.base; fillP(ctx, pTop); ctx.translate(2.4, 2.6);
    ctx.strokeStyle = 'rgba(143,179,204,0.55)'; ctx.lineWidth = 1.1; ctx.beginPath();
    ctx.moveTo(-30, 2); ctx.lineTo(-22, 4.5); ctx.lineTo(-16, 3.5); ctx.moveTo(24, -5); ctx.lineTo(30, -2); ctx.lineTo(37, -3.2); ctx.stroke();
    [[-34, -3, 7, 2.6], [31, 4.5, 6, 2.2], [-6, -8.5, 8, 2]].forEach(function (q) { oval(ctx, q[0], q[1], q[2], q[3], 0, 'rgba(255,255,255,0.95)'); });
    oval(ctx, -26, -6, 9, 1.8, -0.08, 'rgba(255,255,255,0.9)');
    ctx.restore();
    ctx.strokeStyle = CLOUD.line; ctx.lineWidth = 1.6; strokeP(ctx, pTop);
    // the waterline: a bright foam lip where the sea meets the ice (only while it is on the side face)
    if (wl > -FLOE.ry && wl < FLOE.T + 2) {
      ctx.save(); clipP(ctx, pSil);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4; ctx.beginPath(); floeFront(ctx, wl, false, true); ctx.stroke();
      ctx.restore();
    }
    // sunk under (pop sinking / rising): the whole floe goes sea-coloured
    if (wl < 2) {
      var sub = Math.min(0.85, (2 - wl) / 16);
      ctx.fillStyle = rgba(SEA_TINT, sub); fillP(ctx, pSil);
    }
    ctx.restore();
    // foam ends where the waterline leaves the floe, then the front of the ripples, then splash droplets
    if (wl > -FLOE.ry && wl < FLOE.T + 2) {
      [-1, 1].forEach(function (sd) { oval(ctx, sd * (FLOE.rx + 2.5), ww + 0.6, 5, 1.8, 0, 'rgba(255,255,255,0.75)'); });
    }
    ripple(ctx, ww, rip, true);
    if (dent > 0.5) {
      var sp = (dent - 0.5) * 2;
      [[-52, 1], [-44, 0.7], [47, 0.85], [55, 0.6], [-58, 0.5]].forEach(function (q, i) {
        var y = ww - 4 - 9 * sp * q[1] - (i % 2) * 3, r = 1.6 + 1.4 * q[1];
        oval(ctx, q[0], y, r * 0.85, r * 1.15, 0, 'rgba(255,255,255,' + (0.9 * sp).toFixed(3) + ')');
        ctx.strokeStyle = 'rgba(62,134,184,' + (0.6 * sp).toFixed(3) + ')'; ctx.lineWidth = 0.9; ctx.beginPath(); ell(ctx, q[0], y, r * 0.85, r * 1.15, 0); ctx.stroke();
      });
    }
  }
  function drawCushion(ctx, x, y, w, opt) {
    if (!ctx) return;
    var o = opt || {}, W = num(w, 140); if (!(W > 0)) return;
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1))), al = o.alpha == null ? 1 : clamp01(o.alpha);
    if (pop <= 0.001 || al <= 0.001) return;
    var s = W / 100;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.scale(s, s); ctx.globalAlpha *= al * Math.min(1, pop * 2.5);
    drawFloe(ctx, o);
    ctx.restore();
  }

  // ================================================================= GARLAND + ICE-CRYSTAL LANTERNS
  var LANTERN_R = 22;
  function lanternRadius() { return LANTERN_R; }
  function hexPrism(t, x, y, w, h, rot) {
    var c = Math.cos(rot), s = Math.sin(rot), q = w * 0.38;
    var pts = [[0, -h / 2], [w / 2, -h / 2 + q], [w / 2, h / 2 - 2], [0, h / 2], [-w / 2, h / 2 - 2], [-w / 2, -h / 2 + q]]
      .map(function (p) { return [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]; });
    rpoly(t, pts, 1.6);
  }
  var CRYS = [[-11, 3, 10, 26, -0.45], [12, 4, 10, 24, 0.42], [0, -3, 13, 36, 0]];
  /** a small floating cluster of ice crystals with a snow cap, centred at the origin (≈ 50 × 52 px) */
  function drawCrystal(ctx, wob) {
    ctx.save(); ctx.translate(0, 1.5 * Math.sin(wob)); ctx.lineJoin = 'round';
    oval(ctx, 0, 21, 20, 4.5, 0, 'rgba(60,100,140,0.14)');
    CRYS.forEach(function (q, i) {
      var b = function (t) { hexPrism(t, q[0], q[1], q[2], q[3], q[4]); };
      ctx.strokeStyle = '#7E98B0'; ctx.lineWidth = 2.6; ctx.beginPath(); b(ctx); ctx.stroke();
      var g = ctx.createLinearGradient(q[0] - q[2] / 2, 0, q[0] + q[2] / 2, 0);
      g.addColorStop(0, '#F2FAFF'); g.addColorStop(0.5, '#D6EAF7'); g.addColorStop(0.51, '#B9D7EC'); g.addColorStop(1, '#A4C8E2');
      ctx.fillStyle = g; ctx.beginPath(); b(ctx); ctx.fill();
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(q[4]);
      line(ctx, [-q[2] * 0.22, -q[3] * 0.3, -q[2] * 0.22, q[3] * 0.32], 'rgba(255,255,255,0.85)', 1.4);
      ctx.restore();
    });
    // snow cap over the tips + a little snowball base it floats on
    var cap = function (t) { circ(t, -8, -16, 5); circ(t, 0, -21, 6.2); circ(t, 7.5, -15.5, 5); ell(t, 2, -14, 3, 4.5, 0); };
    var base = function (t) { ell(t, 0, 16, 17, 5.5, 0); circ(t, -9, 14.5, 5); circ(t, 8, 14, 5.5); };
    [cap, base].forEach(function (b) {
      ctx.strokeStyle = SNOW.line; ctx.lineWidth = 4.4; ctx.beginPath(); b(ctx); ctx.stroke();
      ctx.fillStyle = SNOW.shade; ctx.beginPath(); b(ctx); ctx.fill();
      ctx.save(); ctx.beginPath(); b(ctx); ctx.clip(); ctx.translate(-1, -2); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); b(ctx); ctx.fill(); ctx.restore();
    });
    sparkle(ctx, 13, -24, 3.6 + 1.4 * Math.sin(wob * 1.7), 'rgba(255,255,255,0.95)');
    ctx.restore();
  }
  function crystalPts(R) {   // a rounded 6-point ice crystal (12 vertices)
    var pts = [];
    for (var i = 0; i < 12; i++) { var a = -Math.PI / 2 + i * Math.PI / 6, r = i % 2 ? R * 0.4 : R; pts.push([Math.cos(a) * r, Math.sin(a) * r + 1]); }
    return pts;
  }
  function drawLantern(ctx, L, R, extraSwing, dx, dy) {
    var lit = clamp01(L.lit), flash = clamp01(L.flash), c = L.color ? (pal(L.color) || GOLD) : GOLD;
    var tone = L.color ? c.light : '#BFE6FF';
    ctx.save(); ctx.translate(num(L.x, 0) + dx, num(L.y, 0) + dy);
    if (lit > 0.01 || flash > 0.01) {
      var gR = R * (2.6 + 1.4 * flash), gc = mix(tone, '#FFF3B0', 0.3), g = ctx.createRadialGradient(0, 0, R * 0.3, 0, 0, gR);
      g.addColorStop(0, rgba(gc, Math.min(1, 0.7 * lit + 0.4 * flash)));
      g.addColorStop(0.45, rgba(gc, 0.25 * lit + 0.2 * flash));
      g.addColorStop(1, rgba(gc, 0));
      ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, gR); ctx.fill();
    }
    ctx.translate(0, -R); ctx.rotate(num(L.swing, 0) + extraSwing); ctx.translate(0, R);
    // a little frosty loop where the crystal hangs on the string
    ctx.strokeStyle = SILVER.line; ctx.lineWidth = 2.6; ctx.beginPath(); circ(ctx, 0, -R - 2, 3); ctx.stroke();
    ctx.strokeStyle = SILVER.base; ctx.lineWidth = 1.2; ctx.beginPath(); circ(ctx, 0, -R - 2, 3); ctx.stroke();
    var pts = crystalPts(R), st = function (q) { rpoly(q, pts, R * 0.14); };
    if (lit > 0.01) {
      var fill = mix('#EEF6FC', tone, lit), bg = ctx.createRadialGradient(-R * 0.15, -R * 0.15, 1, 0, 0, R);
      bg.addColorStop(0, mix('#FFFFFF', fill, 0.3)); bg.addColorStop(0.7, fill); bg.addColorStop(1, mix(fill, c.base, 0.35 * lit));
      ctx.fillStyle = bg;
    } else ctx.fillStyle = 'rgba(236,246,253,0.88)';
    ctx.beginPath(); st(ctx); ctx.fill();
    // facets: light lines to the tips, soft darker lines to the notches
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = lit > 0.01 ? 'rgba(255,255,255,' + (0.5 + 0.4 * lit).toFixed(3) + ')' : 'rgba(255,255,255,0.95)'; ctx.beginPath();
    for (var i = 0; i < 12; i += 2) { ctx.moveTo(0, 1); ctx.lineTo(pts[i][0] * 0.78, 1 + (pts[i][1] - 1) * 0.78); } ctx.stroke();
    // little side branches on each arm so the crystal reads as a snowflake (not a star)
    ctx.beginPath();
    for (i = 0; i < 12; i += 2) {
      var ax = pts[i][0], ay = pts[i][1] - 1, bx = ax * 0.55, by = ay * 0.55, px = -ay * 0.2, py = ax * 0.2;
      ctx.moveTo(bx, 1 + by); ctx.lineTo(ax * 0.72 + px, 1 + ay * 0.72 + py); ctx.moveTo(bx, 1 + by); ctx.lineTo(ax * 0.72 - px, 1 + ay * 0.72 - py);
    }
    ctx.stroke();
    ctx.strokeStyle = lit > 0.01 ? rgba(lineOf(c), 0.28 * lit) : 'rgba(126,152,176,0.4)'; ctx.beginPath();
    for (i = 1; i < 12; i += 2) { ctx.moveTo(0, 1); ctx.lineTo(pts[i][0] * 0.85, 1 + (pts[i][1] - 1) * 0.85); } ctx.stroke();
    ctx.strokeStyle = lit > 0.01 ? mix('#9DB4C8', lineOf(c), lit) : '#8FA8C0'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
    ctx.beginPath(); st(ctx); ctx.stroke();
    dot(ctx, 0, 1, R * 0.13, lit > 0.01 ? 'rgba(255,255,255,0.9)' : 'rgba(200,222,238,0.9)');
    if (lit > 0.01) { ctx.fillStyle = 'rgba(255,255,255,' + (0.75 * lit).toFixed(3) + ')'; ctx.beginPath(); ell(ctx, -R * 0.3, -R * 0.36, R * 0.13, R * 0.08, -0.6); ctx.fill(); }
    if (flash > 0.01) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * flash).toFixed(3) + ')'; ctx.lineWidth = 3;
      var big = crystalPts(R + 4.5); ctx.beginPath(); rpoly(ctx, big, R * 0.2); ctx.stroke();
      sparkle(ctx, R * 0.85, -R * 0.75, 4 + 6 * flash, 'rgba(255,255,255,' + flash.toFixed(3) + ')');
      sparkle(ctx, -R * 0.95, R * 0.55, 2 + 4 * flash, 'rgba(255,255,255,' + (0.8 * flash).toFixed(3) + ')');
    }
    ctx.restore();
  }
  function drawGarland(ctx, garland, lanterns, opt) {
    if (!ctx || !garland) return;
    var o = opt || {}, g = garland, sag = num(g.sag, 22), x0 = num(g.x0, 0), x1 = num(g.x1, 0), gy = num(g.y, 0), mx = (x0 + x1) / 2;
    var R = num(o.r, LANTERN_R), t = num(o.t, 0), wind = clamp01(o.wind);
    // wind: the string's middle drifts sideways / bellies a little; lanterns ride it and flutter
    var cdx = wind * 10 * Math.sin(t * 0.9), cdy = wind * 3.5 * Math.sin(t * 1.3 + 0.6) + wind * 2;
    ctx.save(); ctx.lineCap = 'round';
    var str = function (x) { x.moveTo(x0, gy); x.quadraticCurveTo(mx + cdx, gy + 2 * sag + 2 * cdy, x1, gy); };
    ctx.strokeStyle = '#7E98B0'; ctx.lineWidth = 3.2; ctx.beginPath(); str(ctx); ctx.stroke();
    ctx.strokeStyle = '#DDEBF6'; ctx.lineWidth = 1.4; ctx.beginPath(); str(ctx); ctx.stroke();
    // tiny frost beads along the string
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (var b = 1; b < 24; b++) {
      var u = b / 24, bx = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * (mx + cdx) + u * u * x1, by = (1 - u) * (1 - u) * gy + 2 * u * (1 - u) * (gy + 2 * sag + 2 * cdy) + u * u * gy;
      ctx.beginPath(); circ(ctx, bx, by, 1.3); ctx.fill();
    }
    // two little snow-capped ice crystals hold the ends of the string
    [x0, x1].forEach(function (x, i) { ctx.save(); ctx.translate(x + (i ? 6 : -6), gy - 6); drawCrystal(ctx, t * 1.4 + i * 2); ctx.restore(); });
    var Ls = lanterns || [], span = x1 - x0 || 1;
    for (var i = 0; i < Ls.length; i++) {
      var L = Ls[i]; if (!L) continue;
      var uu = Math.max(0, Math.min(1, (num(L.x, 0) - x0) / span)), k = 2 * uu * (1 - uu);
      drawLantern(ctx, L, R, wind * 0.07 * Math.sin(t * 2.6 + i * 1.3), k * cdx, k * 2 * cdy);
    }
    ctx.restore();
  }

  // ================================================================= CYMBAL on a slim stand on a snow block
  var CYM_H = 150;
  function drawCymbal(ctx, cym, opt) {
    if (!ctx || !cym) return;
    var o = opt || {}, s = cym.s != null ? num(cym.s, 1) : (cym.h ? num(cym.h, CYM_H) / CYM_H : 1);
    if (!(s > 0)) return;
    var tilt = num(o.tilt, 0), ring = clamp01(o.ring), t = num(o.t, 0);
    ctx.save(); ctx.translate(num(cym.x, 0), num(cym.y, 0)); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the snow block (origin = its bottom centre): a soft rounded brick with a snowy top
    oval(ctx, 0, -1, 40, 5, 0, 'rgba(60,100,140,0.18)');
    var blk = function (q) { rrect(q, -34, -24, 68, 24, 7); };
    cel(ctx, 'cym.block', blk, { base: '#F4FAFF', dark: '#8FB3CC', light: '#FFFFFF' }, { s: 2.4, shade: '#D3E5F2', lw: 2.6, hl: false,
      inner: function (x) {
        x.strokeStyle = 'rgba(143,179,204,0.55)'; x.lineWidth = 1.2; x.beginPath();
        x.moveTo(-33, -11); x.lineTo(33, -11); x.moveTo(-8, -11); x.lineTo(-8, 0); x.moveTo(14, -24); x.lineTo(14, -11); x.stroke();
      } });
    var cap = function (q) { circ(q, -24, -24, 7); circ(q, -10, -26, 8.5); circ(q, 6, -25.5, 8); circ(q, 21, -24, 7.5); ell(q, -17, -19.5, 3, 4, 0); ell(q, 15, -20, 2.6, 3.4, 0); };
    ctx.strokeStyle = SNOW.line; ctx.lineWidth = 4.4; ctx.beginPath(); cap(ctx); ctx.stroke();
    ctx.fillStyle = SNOW.shade; ctx.beginPath(); cap(ctx); ctx.fill();
    ctx.save(); ctx.beginPath(); cap(ctx); ctx.clip(); ctx.translate(-1, -2.2); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); cap(ctx); ctx.fill(); ctx.restore();
    // slim tripod + pole (frosty), feet planted in the snow
    [[-20, -28], [20, -28], [6, -31]].forEach(function (f) { line(ctx, [0, -52, f[0], f[1]], SILVER.line, 4.8); line(ctx, [0, -52, f[0], f[1]], SILVER.base, 2.4); });
    [[-20, -28], [20, -28]].forEach(function (f) { oval(ctx, f[0], f[1], 4, 2, 0, '#FFFFFF'); });
    line(ctx, [0, -50, 0, -92], SILVER.line, 6); line(ctx, [0, -50, 0, -92], SILVER.base, 3.4); line(ctx, [-0.8, -52, -0.8, -90], '#FFFFFF', 1);
    line(ctx, [0, -90, 0, -134], SILVER.line, 4.4); line(ctx, [0, -90, 0, -134], SILVER.base, 2.2);
    ctx.fillStyle = SILVER.base; ctx.strokeStyle = SILVER.line; ctx.lineWidth = 2;
    ctx.beginPath(); rrect(ctx, -4.5, -96, 9, 8, 2.5); ctx.fill(); ctx.stroke();            // height clamp
    ctx.beginPath(); rrect(ctx, -4, -56, 8, 8, 2.5); ctx.fill(); ctx.stroke();               // leg joint
    oval(ctx, -1.5, -98, 4.5, 2, 0, '#FFFFFF');                                               // a pinch of snow on the clamp
    // the brass cymbal (tilts about the top of the pole)
    ctx.save(); ctx.translate(0, -134); ctx.rotate(tilt);
    var disc = function (q) { ell(q, 0, 0, 48, 10.5, 0); };
    cel(ctx, 'cym.disc', disc, BRASS, {
      s: 2.6, lw: 3, hl: false,
      inner: function (x) {
        x.strokeStyle = rgba(BRASS.dark, 0.35); x.lineWidth = 1;
        [36, 26, 17].forEach(function (r) { x.beginPath(); ell(x, 0, -0.5, r, r * 0.22, 0); x.stroke(); });
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); ell(x, -24, -3, 13, 2.2, -0.05); x.fill();
        var sh = 0.5 + 0.5 * Math.sin(t * 2.3);
        x.fillStyle = 'rgba(255,250,225,' + (0.25 + 0.25 * sh).toFixed(3) + ')'; x.beginPath(); ell(x, 22, -1, 6, 1.6, 0); x.fill();
      }
    });
    cel(ctx, 'cym.bell', function (q) { ell(q, 0, -3.5, 12.5, 6, 0); }, BRASS, { s: 1.6, lw: 2.4, hl: [-4, -6, 4, 1.6, -0.2] });
    ctx.fillStyle = '#7E98B0'; ctx.strokeStyle = '#5B6B85'; ctx.lineWidth = 1.4;
    ctx.beginPath(); rrect(ctx, -4.5, -12.5, 9, 5, 2); ctx.fill(); ctx.stroke();            // felt + wing nut
    if (ring > 0.01) {
      for (var k = 0; k < 3; k++) {
        var f = (1 - ring) * 0.9 + k * 0.25, a = ring * (1 - k * 0.28), rx = 52 + f * 36;
        if (a < 0.03) continue;
        ctx.strokeStyle = rgba(BRASS.light, a * 0.9); ctx.lineWidth = 5; ctx.beginPath(); ell(ctx, 0, 0, rx, rx * 0.24 + 4, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ell(ctx, 0, 0, rx, rx * 0.24 + 4, 0); ctx.stroke();
      }
      sparkle(ctx, -30, -10, 4 + 6 * ring, 'rgba(255,255,255,' + ring.toFixed(3) + ')');
      sparkle(ctx, 34, -6, 3 + 5 * ring, 'rgba(255,255,255,' + (0.9 * ring).toFixed(3) + ')');
    }
    ctx.restore();
    ctx.restore();
  }

  // ================================================================= NUMBER CARD (beat mode)
  function cardDots(n) {
    var out = [], i, one = n <= 5, top = one ? n : Math.ceil(n / 2), sp = n <= 3 ? 22 : one ? 17 : 13.4, r = n <= 3 ? 8.2 : one ? 6.9 : 5.4;
    for (i = 0; i < n; i++) {
      var row = one ? 0 : (i < top ? 0 : 1), inRow = row ? n - top : top, col = row ? i - top : i;
      out.push([(col - (inRow - 1) / 2) * sp, one ? 28 : 21 + row * 14.5, r]);
    }
    return out;
  }
  /** little frosty snowflakes in the four corners */
  function cardCorners(ctx, w, h) {
    ctx.save(); ctx.lineCap = 'round';
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      var x = c[0] * (w / 2 - 10.5), y = c[1] * (h / 2 - 10.5);
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3.2; ctx.beginPath(); flakeStrokes(ctx, x, y, 5.6); ctx.stroke();
      ctx.strokeStyle = '#93B7D3'; ctx.lineWidth = 1.5; ctx.beginPath(); flakeStrokes(ctx, x, y, 5.6); ctx.stroke();
    });
    ctx.restore();
  }
  function cardFace(ctx, n, lit, flash) {
    var w = n <= 3 ? 80 : 96, h = 100, txt = String(n);
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(40,80,120,0.18)'; ctx.beginPath(); rrect(ctx, -w / 2 + 2, -h / 2 + 4, w, h, 16); ctx.fill();
    if (flash > 0.01) { ctx.strokeStyle = 'rgba(255,236,150,' + (0.8 * flash).toFixed(3) + ')'; ctx.lineWidth = 6 + 10 * flash; ctx.beginPath(); rrect(ctx, -w / 2, -h / 2, w, h, 16); ctx.stroke(); }
    var card = function (q) { rrect(q, -w / 2, -h / 2, w, h, 16); };
    cel(ctx, 'card.' + w, card, { base: '#F7FBFF', dark: '#7E98B0', light: '#FFFFFF' }, { s: -2.6, shade: '#DCEAF5', lw: 3.2, hl: false });
    ctx.strokeStyle = 'rgba(143,179,204,0.5)'; ctx.lineWidth = 1.6; ctx.beginPath(); rrect(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 11); ctx.stroke();
    cardCorners(ctx, w, h);
    carvedText(ctx, txt, 0, n > 5 ? -20 : -17, txt.length > 1 ? 64 : 48, n > 5 ? 36 : 40, INK);
    var D = cardDots(n);
    for (var i = 0; i < D.length; i++) {
      var d = D[i], on = i < lit;
      if (on) {
        var gr = ctx.createRadialGradient(d[0], d[1], 1, d[0], d[1], d[2] * 3);
        gr.addColorStop(0, 'rgba(255,225,120,0.85)'); gr.addColorStop(1, 'rgba(255,225,120,0)');
        ctx.fillStyle = gr; ctx.beginPath(); circ(ctx, d[0], d[1], d[2] * 3); ctx.fill();
        var r = d[2] * 1.22;
        dot(ctx, d[0], d[1], r, STAR.base); ctx.strokeStyle = STAR.dark; ctx.lineWidth = 1.8; ctx.beginPath(); circ(ctx, d[0], d[1], r); ctx.stroke();
        oval(ctx, d[0] - r * 0.3, d[1] - r * 0.35, r * 0.34, r * 0.22, -0.6, 'rgba(255,255,255,0.9)');
      } else {
        dot(ctx, d[0], d[1], d[2], '#DCE9F4'); ctx.strokeStyle = '#6F8CA8'; ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, d[0], d[1], d[2]); ctx.stroke();
      }
    }
    if (lit > 0 && lit <= D.length) { var L = D[lit - 1]; sparkle(ctx, L[0] + L[2] * 1.3, L[1] - L[2] * 1.4, 3.6, '#FFFFFF'); }
  }
  function drawCard(ctx, x, y, n, opt) {
    if (!ctx) return;
    var o = opt || {}, N = Math.max(1, Math.min(12, Math.round(num(n, 1)))), H = num(o.size, 150);
    var pop = o.pop == null ? 1 : Math.max(0, Math.min(1.5, num(o.pop, 1)));
    if (pop <= 0.001 || !(H > 0)) return;
    var lit = Math.max(0, Math.min(N, Math.round(num(o.lit, 0)))), flash = clamp01(o.flash), s = H / 100 * pop * (1 + 0.05 * flash);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    cardFace(ctx, N, lit, flash);
    ctx.restore();
  }

  // ================================================================= NOTE ♪
  function drawNote(ctx, x, y, size, opt) {
    if (!ctx) return;
    var o = opt || {}, s = num(size, 40) / 100, c = o.color ? (pal(o.color) || GOLD) : GOLD, a = o.alpha == null ? 1 : clamp01(o.alpha);
    if (a <= 0.001 || !(s > 0)) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(num(o.rot, 0)); ctx.scale(s, s); ctx.globalAlpha *= a;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var g = ctx.createRadialGradient(0, 0, 8, 0, 0, 72);
    g.addColorStop(0, rgba(mix(c.light, '#FFFFFF', 0.3), 0.8)); g.addColorStop(1, rgba(c.light, 0));
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, 72); ctx.fill();
    var shape = function (q) {
      ell(q, -12, 30, 20, 14, -0.38);
      q.moveTo(2, 28); q.lineTo(2, -46); q.lineTo(12, -46); q.lineTo(12, 26); q.closePath();
      q.moveTo(8, -48); q.bezierCurveTo(16, -30, 40, -26, 36, 2); q.bezierCurveTo(32, -14, 20, -18, 10, -22); q.closePath();
    };
    ctx.strokeStyle = lineOf(c); ctx.lineWidth = 9; ctx.beginPath(); shape(ctx); ctx.stroke();
    ctx.fillStyle = c.base; ctx.beginPath(); shape(ctx); ctx.fill();
    oval(ctx, -17, 25, 6, 3.4, -0.4, 'rgba(255,255,255,0.75)');
    line(ctx, [5.5, -38, 5.5, 14], 'rgba(255,255,255,0.45)', 2.4);
    ctx.restore();
  }

  // ================================================================= FIREFLY → glitter snowflake (rainbow chapter surprise)
  function drawFirefly(ctx, x, y, r, glow) {
    if (!ctx) return;
    r = num(r, 4); var gl = clamp01(glow == null ? 1 : glow);
    if (!(r > 0)) return;
    ctx.save(); ctx.translate(num(x, 0), num(y, 0)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var gr = r * (4 + 2.5 * gl), g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, gr);
    g.addColorStop(0, 'rgba(255,250,225,' + (0.85 * gl).toFixed(3) + ')');
    g.addColorStop(0.35, 'rgba(255,240,180,' + (0.32 * gl).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = g; ctx.beginPath(); circ(ctx, 0, 0, gr); ctx.fill();
    var R = r * 1.8;
    ctx.strokeStyle = mix('#A9BFD6', '#D9B65A', gl); ctx.lineWidth = Math.max(1, r * 0.62); ctx.beginPath(); flakeStrokes(ctx, 0, 0, R); ctx.stroke();
    ctx.strokeStyle = mix('#F2F7FC', '#FFFBEA', gl); ctx.lineWidth = Math.max(0.6, r * 0.32); ctx.beginPath(); flakeStrokes(ctx, 0, 0, R); ctx.stroke();
    dot(ctx, 0, 0, r * 0.42, '#FFFFFF');
    if (gl > 0.05) sparkle(ctx, r * 1.1, -r * 1.2, r * (0.5 + 0.7 * gl), 'rgba(255,255,255,' + (0.95 * gl).toFixed(3) + ')');
    ctx.restore();
  }

  // ================================================================= ICON
  function drawIcon(ctx, thing, size) {
    if (!ctx || !thing) return;
    size = num(size, 100); if (!(size > 0)) return;
    var t = thing, k = t.kind;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (K[k]) {
      var bu = boxU(t), sz = size * (k === 'animal' ? 0.98 : 0.92) * 100 / Math.max(bu.w, bu.h, 60);
      ctx.translate(0, -bu.cy * sz / 100); drawDrum(ctx, t, sz, {});
    } else if (k === 'letter') {
      var th = { kind: 'glyph', text: t.text, color: t.color }, bg = boxU(th), sg = size * 0.9 * 100 / Math.max(bg.w, bg.h);
      ctx.translate(0, -bg.cy * sg / 100); drawDrum(ctx, th, sg, {});
    } else if (k === 'number') {
      var n = Math.round(num(t.n != null ? t.n : t.text, 1)), s1 = size / 100;
      ctx.scale(s1, s1);
      if (n >= 1 && n <= 12) { ctx.scale(0.9, 0.9); cardFace(ctx, n, 0, 0); }
      else {
        cel(ctx, 'ic.card', function (q) { rrect(q, -40, -46, 80, 92, 16); }, { base: '#F7FBFF', dark: '#7E98B0', light: '#FFFFFF' }, { s: -2.6, shade: '#DCEAF5', lw: 3, hl: false });
        carvedText(ctx, String(n), 0, 0, 66, 56, INK);
      }
    } else if (k === 'color') {
      var c = pal(t.color) || FALLBACK.red, s2 = size / 100;
      ctx.scale(s2, s2);
      var blob = function (x) {
        x.moveTo(40, 0);
        for (var j = 1; j <= 9; j++) { var a = j * TAU / 9, am = a - TAU / 18, ro = j % 2 ? 44 : 38; x.quadraticCurveTo(Math.cos(am) * 48, Math.sin(am) * 46, Math.cos(a) * ro, Math.sin(a) * ro * 0.95); }
        x.closePath();
      };
      cel(ctx, 'ic.blob', blob, c, { s: 5, hl: [-16, -18, 10, 6, -0.6] });
      dot(ctx, 30, 34, 6, c.base); ctx.strokeStyle = lineOf(c); ctx.lineWidth = 2.4; ctx.beginPath(); circ(ctx, 30, 34, 6); ctx.stroke();
      dot(ctx, 4, -24, 3.5, 'rgba(255,255,255,0.7)');
    } else if (k === 'size') {
      var big = t.big === true || t.size === 'big', inner = { kind: 'drum', color: t.color || 'red' }, ib = boxU(inner);
      if (big) { var sb = size * 0.92; ctx.translate(0, -ib.cy * sb / 100); drawDrum(ctx, inner, sb, {}); }
      else {
        ctx.strokeStyle = 'rgba(120,100,80,0.28)'; ctx.setLineDash && ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); rrect(ctx, -size * 0.44, -size * 0.44, size * 0.88, size * 0.88, size * 0.12); ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]);
        ctx.translate(0, size * 0.4); drawDrum(ctx, inner, size * 0.5, {});
      }
    } else if (k === 'sound' || k === 'head') {
      var name = animalOf(t), hb = ANIMAL.headBox(name), ext = Math.max(hb.w, hb.h) + 2 * BORDER, s3 = size * 0.98 / ext;
      ctx.scale(s3, s3); ctx.translate(-(hb.x + hb.w / 2), -(hb.y + hb.h / 2));
      drawHead(ctx, name, clamp01(t.sing));
    } else {
      dot(ctx, 0, 0, size * 0.35, '#E9D7B9'); ctx.strokeStyle = '#A8875E'; ctx.lineWidth = 3; ctx.beginPath(); circ(ctx, 0, 0, size * 0.35); ctx.stroke();
    }
    ctx.restore();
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
    // cuff: Lumi's white sailor collar cloth with a slate trim stripe
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#5B6478'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); rrect(ctx, -s * 0.25, s * 0.76, s * 0.46, s * 0.15, s * 0.06); ctx.fill(); ctx.stroke();
    line(ctx, [-s * 0.2, s * 0.835, s * 0.16, s * 0.835], '#5B6478', s * 0.025);
    ctx.restore();
  }

  function clearCache() { pcache = {}; pN = 0; bcache = {}; }

  IB.DrumArt = {
    drawDrum: drawDrum, bodyBox: bodyBox, drawCushion: drawCushion, cushionDip: cushionDip, drawGarland: drawGarland,
    drawCymbal: drawCymbal, drawCard: drawCard, drawNote: drawNote, drawIcon: drawIcon, drawGhostHand: drawGhostHand,
    drawFirefly: drawFirefly,
    pal: function (n) { return pal(n) || null; }, PALETTE: FALLBACK, BRASS: BRASS, WOOD: WOOD, SILVER: SILVER, SKIN: SKIN,
    CLOUD: CLOUD, FLOE: CLOUD, SNOW: SNOW, SLATE: SLATE, FONT: FONT, SHAPES: SHAPES, ANIMALS: ANIMALS, KINDS: KINDS, CYMBAL_H: CYM_H,
    thingKey: thingKey, lanternRadius: lanternRadius, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
