/* Mimo's Oasis Tower — OT.BlockArt (character artist B), DESIGN §3 / §4.2.
 *
 *   drawBlock(ctx, block, LW, LH, opt)   a painted SANDSTONE block, origin = CENTRE, LW × LH px (layout.LW / layout.LH).
 *       opt = { glow 0..1, lift 0..1, dpr, id (speckle seed), img(name) → Image|null, t, cache:false }
 *       Soft rounded block seen from the front with a thin top face (top 14 % of LH), corner radius 0.16·LH, a carved
 *       inset border 0.08·LH inside the front, two tiny carved dots in its top corners, a soft speckle texture (from opt.id).
 *       colour blocks: painted in the answer colour (base front, light top, dark outline, speckles a darker tint).
 *       Others: natural sandstone #EFD7A8 / top #F8E8C6 / outline #A87A44 / speckle #DDBE88 with a decoration on a cream
 *       panel #FFF7E6 (70 % of the front): shape | dots (DATES #9A5A2A, highlight #C98A50, dice / ten-frame layout 1–10) |
 *       number (+ dates when block.showDots) | animal (sticker 'animal_<x>') | letter | text | size (small = block.scale
 *       or 0.72 of both dims; an animal size block is sandstone with the sticker) | parity (text or date pairs).
 *       Numerals / letters in dark brown #5A3A1E.
 *       Backward compatible: drawBlock(ctx, block, S, opt) (4th arg not a number) → LW = round(1.12·S), LH = round(0.8·S).
 *       Static faces are cached per (key, LW, LH, dpr, seed) in lazily created offscreen canvases (node → drawn direct).
 *   drawFlower(ctx, h, lit 0..1, out 0..1, t)  a little desert CACTUS FLOWER, origin = BASE (bloom centre 0.29·h above it,
 *                                              radius ≈ 0.19·h) on a round cactus pad: unlit = a closed pink bud; lit → the
 *                                              pale peach-pink petals spring open + warm glow; out → the bloom turns into
 *                                              a peach BUTTERFLY (wings flapping) that lifts −1.6·h, sways and fades
 *   drawBubble(ctx, r, a)                      a soap bubble of radius r, alpha a; origin = centre (kept; unused)
 *   drawPlate(ctx, w, h)                       a low flat STONE SLAB, origin = top-centre of its top surface
 *   drawSprinkle(ctx, len, color, rot)         a soft flower PETAL (len long) tinted color (palette name or hex), rotated rot
 *   drawSeesaw(ctx, len, rot, s)               the PALM SEESAW. origin = pivot top (the plank's underside rests there).
 *                                              The palm-log plank (length len px, thickness SEESAW.thick·s) is rotated by
 *                                              rot (+ = clockwise, i.e. the +x end goes DOWN), with the woven palm-leaf
 *                                              pad on the +x end (block end) and a little stop peg on the −x (coconut)
 *                                              end; the stone fulcrum (not rotated, SEESAW.fulcrum·s tall) sits below
 *                                              the origin. s = scale (1 at LH 99). Geometry helper: seesawPoint(len, rot,
 *                                              s, which) → { x, y } (pivot-relative) of 'pad' (centre of the pad's top
 *                                              surface = bottom-centre of a resting block) or 'hit' (top of the plank
 *                                              where the coconut lands), plus 'end' / 'start' (plank top at ±len/2).
 *   drawCoconut(ctx, r, rot)                   a hairy brown coconut, origin = centre, radius r, texture rotated rot
 *   drawHook(ctx, s, open)                     REMOVED (no-op stub kept so an old render cannot crash)
 *   drawGhostHand(ctx, size, t)                friendly pointing paw that TAPS (bobs down/up, ripple ring on contact);
 *                                              origin = fingertip, finger points UP
 *   drawGlow(ctx, w, h, t, strength)           golden pulsing halo around a w×h box centred at the origin
 *   COLORS = OT.PALETTE ;  faceRect(LW, LH), blockScale(b), layerSize(b, LW, LH), shapePath, bodyPath, clearCache()
 *   Kept for older callers: drawFlame (a twinkle sparkle), drawLeafPad = drawPlate, PINE = SAND = VANILLA = STONE, EGG = DATE.
 */
(function (OT) {
  'use strict';

  var FALLBACK_PALETTE = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }
  };
  function palette() { return OT.PALETTE || FALLBACK_PALETTE; }
  function pal(c) {
    var p = palette()[c] || FALLBACK_PALETTE[c];
    if (p) return p;
    if (typeof c === 'string' && c[0] === '#') return { base: c, dark: mix(c, '#000000', 0.35), light: mix(c, '#FFFFFF', 0.45) };
    return FALLBACK_PALETTE.orange;
  }

  // natural sandstone (DESIGN §3)
  var STONE = { front: '#EFD7A8', top: '#F8E8C6', line: '#A87A44', grain: '#DDBE88', speck: '#DDBE88' };
  var PINE = STONE, SAND = STONE, VANILLA = STONE;       // old names kept
  var LABEL = { fill: '#FFF7E6', line: '#C9A06A', shade: '#F5E6CB' };
  var INK = '#5A3A1E';                   // dark brown: numerals, letters
  var HALO = LABEL.fill;                 // cream halo behind decorations
  var DATE = { fill: '#9A5A2A', rim: '#6A3A18', hl: '#C98A50', cap: '#E2C48C' };
  var EGG = DATE;
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  var TOP = 0.14;                        // top face height (fraction of LH)
  var RAD = 0.16;                        // corner radius (fraction of LH)
  var INSET = 0.08;                      // carved border inset (fraction of LH)
  var SMALL = 0.72;
  var PI2 = Math.PI * 2;

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(seed) { var s = (seed >>> 0) || 1; return function () { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x6D2B79F5) >>> 0; s = (s ^ (s >>> 13)) >>> 0; return (s % 100000) / 100000; }; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v) { v = clamp01(v); return v * v * (3 - 2 * v); }

  // ---------------------------------------------------------------- geometry
  function lineW(LH) { return Math.max(2.5, LH * 0.05); }               // ≈ 5 px at LH 99
  function faceRect(LW, LH) {
    if (LH == null) { var S = LW; LW = Math.round(1.12 * S); LH = Math.round(0.8 * S); }
    var lw = lineW(LH); return { x: -LW / 2 + lw, y: -LH / 2 + TOP * LH, w: LW - 2 * lw, h: LH * (1 - TOP) - lw };
  }

  function roundRect(ctx, x, y, w, h, r, keep) {
    r = Math.min(r, w / 2, h / 2);
    if (!keep) ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
  }
  // silhouette: a rounded box (front + thin top face share it); seed unused (kept for the old signature)
  function bodyPath(ctx, w, h) { roundRect(ctx, -w / 2, -h / 2, w, h, RAD * h); }

  // ---------------------------------------------------------------- the sandstone block
  function blockColors(b) {
    if (isColorBlock(b)) {
      var c = pal(b.color || b.value);
      return {
        colour: true, line: c.dark, front: c.base, top: mix(c.base, c.light, 0.62), speck: mix(c.base, c.dark, 0.22),
        speck2: mix(c.base, c.light, 0.35), groove: c.dark, shade: mix(c.base, c.dark, 0.26), hl: mix(c.base, '#FFFFFF', 0.55)
      };
    }
    return {
      colour: false, line: STONE.line, front: STONE.front, top: STONE.top, speck: STONE.speck, speck2: '#F7E6C2',
      groove: STONE.line, shade: mix(STONE.front, STONE.line, 0.22), hl: mix(STONE.front, '#FFFFFF', 0.6)
    };
  }

  // the carved front panel (inside the inset border) of a w × h block
  function frontRect(w, h) {
    var yT = -h / 2 + TOP * h, ins = INSET * h, lw = lineW(h);
    return { x: -w / 2 + lw * 0.5 + ins, y: yT + ins * 0.8, w: w - lw - 2 * ins, h: h / 2 - yT - ins * 0.8 - lw * 0.5 - ins };
  }

  function drawStone(ctx, w, h, C, seed) {
    var hw = w / 2, hh = h / 2, yT = -hh + TOP * h, lw = lineW(h), fh = hh - yT;
    var R = rnd(seed * 2654435761 + 17), i;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // outline (fat stroke under the fill) + front
    bodyPath(ctx, w, h);
    ctx.lineWidth = lw * 2; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.fillStyle = C.front; ctx.fill();
    ctx.clip();
    // soft speckle texture: a few pale blotches, then fine darker + lighter grains (pattern by seed)
    for (i = 0; i < 4; i++) {
      ctx.fillStyle = rgba(C.speck2, C.colour ? 0.35 : 0.55);
      ctx.beginPath(); ctx.ellipse(-hw + w * R(), yT + fh * R(), w * (0.06 + 0.06 * R()), fh * (0.05 + 0.05 * R()), R() * 3, 0, PI2); ctx.fill();
    }
    var n = Math.round(w * h / (C.colour ? 260 : 170)), sr = Math.max(0.7, h * 0.011);
    for (i = 0; i < n; i++) {
      var dark = R() < 0.72;
      ctx.fillStyle = rgba(dark ? C.speck : C.speck2, dark ? (C.colour ? 0.5 : 0.9) : (C.colour ? 0.55 : 0.8));
      ctx.beginPath(); ctx.arc(-hw + w * R(), -hh + h * R(), sr * (0.6 + R() * 0.9), 0, PI2); ctx.fill();
    }
    // a faint sediment line across the front
    ctx.strokeStyle = rgba(C.speck, C.colour ? 0.45 : 0.7); ctx.lineWidth = Math.max(0.8, h * 0.012);
    var sy = yT + fh * (0.3 + 0.4 * R());
    ctx.beginPath(); ctx.moveTo(-hw, sy); ctx.bezierCurveTo(-hw * 0.3, sy - fh * 0.04, hw * 0.3, sy + fh * 0.05, hw, sy - fh * 0.01); ctx.stroke();
    // cel shade: a darker band along the bottom + the right edge
    ctx.fillStyle = rgba(C.shade, 0.8);
    ctx.fillRect(-hw - 4, hh - 0.09 * h, w + 8, 0.09 * h + 4);
    ctx.fillStyle = rgba(C.shade, 0.5);
    ctx.fillRect(hw - 0.055 * w, yT, 0.055 * w + 4, fh + 4);
    // top face: lighter band + the edge line where it meets the front
    ctx.fillStyle = C.top;
    ctx.fillRect(-hw - 4, -hh - 4, w + 8, TOP * h + 4);
    for (i = 0; i < 5; i++) { ctx.fillStyle = rgba(C.speck, 0.5); ctx.beginPath(); ctx.arc(-hw + w * (0.12 + 0.76 * R()), -hh + TOP * h * (0.35 + 0.4 * R()), sr * 0.8, 0, PI2); ctx.fill(); }
    ctx.strokeStyle = rgba(C.line, 0.8); ctx.lineWidth = Math.max(1.2, lw * 0.45);
    ctx.beginPath(); ctx.moveTo(-hw, yT); ctx.lineTo(hw, yT); ctx.stroke();
    // carved inset border: dark groove + a light lip below/right (chiselled look)
    var F = frontRect(w, h), cr = Math.max(2, (RAD - INSET * 0.6) * h), gw = Math.max(1.3, lw * 0.42);
    roundRect(ctx, F.x + gw * 0.6, F.y + gw * 0.7, F.w, F.h, cr);
    ctx.lineWidth = gw; ctx.strokeStyle = rgba(C.hl, C.colour ? 0.6 : 0.85); ctx.stroke();
    roundRect(ctx, F.x, F.y, F.w, F.h, cr);
    ctx.lineWidth = gw; ctx.strokeStyle = rgba(C.groove, C.colour ? 0.55 : 0.7); ctx.stroke();
    // two tiny carved dots in the top corners
    var dr = Math.max(1.3, 0.028 * h), dx = F.x + F.w - cr * 0.55 - dr, dy = F.y + cr * 0.55 + dr;
    [[-dx, dy], [dx, dy]].forEach(function (d) {
      ctx.fillStyle = rgba(C.hl, C.colour ? 0.6 : 0.85); ctx.beginPath(); ctx.arc(d[0] + dr * 0.35, d[1] + dr * 0.4, dr, 0, PI2); ctx.fill();
      ctx.fillStyle = rgba(C.groove, C.colour ? 0.6 : 0.75); ctx.beginPath(); ctx.arc(d[0], d[1], dr, 0, PI2); ctx.fill();
    });
    // gloss: a streak on the top face + a soft highlight upper-left of the front
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-hw + 0.26 * w, -hh + TOP * h * 0.45, 0.13 * w, 0.022 * h, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (C.colour ? 0.22 : 0.3) + ')';
    ctx.beginPath(); ctx.ellipse(-hw + 0.06 * w, yT + fh * 0.36, 0.022 * w, fh * 0.22, 0, 0, PI2); ctx.fill();
    ctx.restore();
    // crisp outer outline on top
    ctx.save(); bodyPath(ctx, w, h); ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = C.line; ctx.stroke(); ctx.restore();
  }

  // the cream panel (≈ 70 % of the front, inside the carved border); returns its rect
  function labelRect(w, h, wide) {
    var F = frontRect(w, h), yT = -h / 2 + TOP * h, fh = h / 2 - yT;
    var lw2 = wide ? Math.min(F.w - 0.035 * w, 0.86 * w) : Math.min(0.7 * w, F.w - 0.06 * w), lh2 = Math.min(0.72 * fh, F.h - 0.05 * h);
    var cy = F.y + F.h / 2;
    return { x: -lw2 / 2, y: cy - lh2 / 2, w: lw2, h: lh2, cy: cy };
  }
  function drawLabelPanel(ctx, w, h, wide) {
    var r = labelRect(w, h, wide), rr = 0.1 * h, lw = Math.max(1.2, lineW(h) * 0.45);
    ctx.save();
    ctx.fillStyle = 'rgba(120,80,40,0.2)';
    roundRect(ctx, r.x + 0.01 * h, r.y + 0.022 * h, r.w, r.h, rr); ctx.fill();
    roundRect(ctx, r.x, r.y, r.w, r.h, rr);
    ctx.fillStyle = LABEL.fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = LABEL.shade; ctx.fillRect(r.x, r.y + r.h - 0.055 * h, r.w, 0.08 * h);
    ctx.restore();
    roundRect(ctx, r.x, r.y, r.w, r.h, rr);
    ctx.lineWidth = lw; ctx.strokeStyle = LABEL.line; ctx.stroke();
    ctx.restore();
    return r;
  }

  // ---------------------------------------------------------------- shapes
  function shapePath(ctx, shape, r) {
    var i, a;
    ctx.beginPath();
    switch (shape) {
      case 'circle': ctx.arc(0, 0, r, 0, PI2); break;
      case 'square': roundRect(ctx, -r * 0.86, -r * 0.86, r * 1.72, r * 1.72, r * 0.16); break;
      case 'rect': roundRect(ctx, -r * 1.2, -r * 0.62, r * 2.4, r * 1.24, r * 0.14); break;
      case 'oval': ctx.ellipse(0, 0, r * 1.24, r * 0.72, 0, 0, PI2); break;
      case 'diamond':
        ctx.moveTo(0, -r * 1.08); ctx.lineTo(r * 0.78, 0); ctx.lineTo(0, r * 1.08); ctx.lineTo(-r * 0.78, 0); ctx.closePath(); break;
      case 'triangle':
        ctx.moveTo(0, -r * 1.02); ctx.lineTo(r * 1.06, r * 0.82); ctx.lineTo(-r * 1.06, r * 0.82); ctx.closePath(); break;
      case 'star':
        for (i = 0; i < 10; i++) {
          a = -Math.PI / 2 + i * Math.PI / 5;
          var rr = i % 2 ? r * 0.5 : r * 1.08;
          if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr + r * 0.06); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr + r * 0.06);
        }
        ctx.closePath(); break;
      case 'heart':
        ctx.moveTo(0, r * 1.0);
        ctx.bezierCurveTo(-r * 0.35, r * 0.68, -r * 1.12, r * 0.22, -r * 1.06, -r * 0.34);
        ctx.bezierCurveTo(-r * 1.0, -r * 0.92, -r * 0.24, -r * 1.06, 0, -r * 0.5);
        ctx.bezierCurveTo(r * 0.24, -r * 1.06, r * 1.0, -r * 0.92, r * 1.06, -r * 0.34);
        ctx.bezierCurveTo(r * 1.12, r * 0.22, r * 0.35, r * 0.68, 0, r * 1.0);
        ctx.closePath(); break;
      default: ctx.arc(0, 0, r, 0, PI2);
    }
  }

  function drawShape(ctx, shape, r, c, lw) {
    ctx.save();
    ctx.lineJoin = 'round';
    shapePath(ctx, shape, r);
    ctx.lineWidth = lw; ctx.strokeStyle = c.dark; ctx.stroke();
    ctx.fillStyle = c.base; ctx.fill();
    ctx.clip();
    ctx.fillStyle = rgba(c.dark, 0.25);                          // cel shade lower-right
    ctx.beginPath(); ctx.ellipse(r * 0.55, r * 0.75, r * 1.3, r * 0.7, -0.5, 0, PI2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';                    // highlight upper-left
    ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.32, r * 0.15, -0.6, 0, PI2); ctx.fill();
    ctx.restore();
    ctx.save(); shapePath(ctx, shape, r); ctx.lineJoin = 'round'; ctx.lineWidth = lw * 0.55; ctx.strokeStyle = c.dark; ctx.stroke(); ctx.restore();
  }

  // ---------------------------------------------------------------- dates (counting dots)
  var DICE = {
    1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]
  };
  // a plump round date (slightly oval, tilted), r ≈ its half-height; a pale cap on top, a glossy highlight
  function dateDot(ctx, x, y, r, shadow) {
    var rx = r * 0.68, ry = r * 1.02, tilt = -0.38;
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    if (shadow !== 0) { ctx.fillStyle = 'rgba(90,58,30,0.22)'; ctx.beginPath(); ctx.ellipse(r * 0.16, r * 0.18, rx, ry, 0, 0, PI2); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, PI2);
    ctx.fillStyle = DATE.fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = rgba(DATE.rim, 0.45); ctx.beginPath(); ctx.ellipse(rx * 0.5, ry * 0.45, rx * 0.9, ry * 0.8, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = DATE.fill; ctx.beginPath(); ctx.ellipse(-rx * 0.15, -ry * 0.1, rx * 0.78, ry * 0.8, 0, 0, PI2); ctx.fill();
    ctx.strokeStyle = rgba(DATE.rim, 0.55); ctx.lineWidth = Math.max(0.7, r * 0.09); ctx.lineCap = 'round';   // a soft wrinkle
    ctx.beginPath(); ctx.moveTo(rx * 0.3, -ry * 0.35); ctx.quadraticCurveTo(rx * 0.55, 0, rx * 0.25, ry * 0.45); ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, PI2);
    ctx.lineWidth = Math.max(1.1, r * 0.17); ctx.strokeStyle = DATE.rim; ctx.stroke();
    ctx.fillStyle = DATE.hl; ctx.beginPath(); ctx.ellipse(-rx * 0.38, -ry * 0.22, rx * 0.2, ry * 0.42, 0.15, 0, PI2); ctx.fill();
    ctx.fillStyle = '#FFE9C8'; ctx.beginPath(); ctx.ellipse(-rx * 0.4, -ry * 0.42, rx * 0.1, ry * 0.12, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = DATE.cap; ctx.strokeStyle = DATE.rim; ctx.lineWidth = Math.max(0.7, r * 0.09);         // little calyx cap
    ctx.beginPath(); ctx.ellipse(0, -ry * 0.98, rx * 0.34, ry * 0.15, 0, 0, PI2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  var eggDot = dateDot;
  // n 1–6: dice layout (6 = two rows of 3); 7–10: ten-frame (5 on top, the rest below)
  function drawDates(ctx, n, LH, cx, cy, scale) {
    n = Math.max(1, Math.min(10, n | 0)); scale = scale || 1;
    var i, r, d;
    if (n <= 6) {
      r = (n === 1 ? 0.17 : n <= 3 ? 0.14 : n <= 5 ? 0.12 : 0.105) * LH * scale;
      var dx = (n === 6 ? 0.25 : n <= 3 ? 0.27 : 0.25) * LH * scale, dy = (n === 6 ? 0.14 : 0.15) * LH * scale;
      for (i = 0; i < DICE[n].length; i++) dateDot(ctx, cx + DICE[n][i][0] * dx, cy + DICE[n][i][1] * dy, r);
      return;
    }
    r = 0.095 * LH * scale; d = 0.2 * LH * scale;
    var dyy = 0.135 * LH * scale;
    for (i = 0; i < 5; i++) dateDot(ctx, cx + (i - 2) * d, cy - dyy, r);
    for (i = 0; i < n - 5; i++) dateDot(ctx, cx + (i - 2) * d, cy + dyy, r);
  }
  // small counting dates beside a numeral: 1–3 in one row, 4–10 in two rows (top row gets the extra one)
  function drawDateGrid(ctx, n, LH, cx, cy, maxW) {
    n = Math.max(0, Math.min(10, n | 0)); if (!n) return;
    var rows = n > 3 ? 2 : 1, cols = Math.ceil(n / rows);
    var gap = Math.min(0.2 * LH, maxW / Math.max(cols, 2)), r = Math.min(rows > 1 ? 0.092 * LH : 0.13 * LH, gap * 0.52);
    for (var k = 0; k < rows; k++) {
      var cnt = rows > 1 ? (k ? n - cols : cols) : n, y = cy + (rows > 1 ? (k - 0.5) * Math.max(0.22 * LH, r * 2.3) : 0);
      for (var i = 0; i < cnt; i++) dateDot(ctx, cx + (i - (cnt - 1) / 2) * gap, y, r);
    }
  }

  // ---------------------------------------------------------------- dark-brown lettering
  function drawLabel(ctx, txt, cx, cy, maxH, maxW, col) {
    txt = String(txt);
    var fs = Math.round(maxH);
    ctx.font = 'bold ' + fs + 'px ' + FONT;
    var w = ctx.measureText ? ctx.measureText(txt).width : fs * txt.length * 0.6;
    if (w > maxW) { fs = Math.floor(fs * maxW / w); ctx.font = 'bold ' + fs + 'px ' + FONT; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var y = cy + fs * 0.05;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.5, fs * 0.07); ctx.strokeStyle = col; ctx.strokeText(txt, cx, y);     // chunky weight
    ctx.fillStyle = col; ctx.fillText(txt, cx, y);
    ctx.save();                                                                                      // soft top sheen
    ctx.globalAlpha = 0.18; ctx.fillStyle = '#FFFFFF'; ctx.fillText(txt, cx - fs * 0.02, y - fs * 0.035);
    ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.fillText(txt, cx + fs * 0.01, y + fs * 0.01);
    ctx.restore();
  }

  // ---------------------------------------------------------------- animal sticker (or a placeholder paw print)
  function drawSticker(ctx, img, size, cx, cy) {
    if (img) { ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size); return; }
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, 0, size * 0.4, 0, PI2); ctx.fill();
    ctx.fillStyle = '#C49A66';
    ctx.beginPath(); ctx.ellipse(0, size * 0.08, size * 0.14, size * 0.11, 0, 0, PI2); ctx.fill();
    for (var i = 0; i < 4; i++) { var a = -2.5 + i * 0.55; ctx.beginPath(); ctx.arc(Math.cos(a) * size * 0.2, size * 0.06 + Math.sin(a) * size * 0.2, size * 0.055, 0, PI2); ctx.fill(); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- per kind
  function isColorBlock(b) { return b.kind === 'color' || (b.kind === 'size' && !b.animal); }
  function blockScale(b) {
    if (!b || b.kind !== 'size') return 1;
    if ((b.size || b.value) === 'big') return 1;
    if (typeof b.scale === 'number' && b.scale > 0 && b.scale < 1) return b.scale;
    return (b.size || b.value) === 'small' ? SMALL : 1;
  }
  function blockKey(b) {
    return [b.kind, b.value, b.color, b.shape, b.n, b.text, b.animal, b.size, b.showDots ? 1 : 0].join('|');
  }
  function isWide(b) {
    var n = b.n != null ? b.n : +b.value;
    if (b.kind === 'number' && b.showDots) return true;
    if (b.kind === 'dots' && n > 6) return true;
    if (b.kind === 'text' || b.kind === 'parity') return true;
    return false;
  }

  function paintBlock(ctx, b, LW, LH, seed, imgFn) {
    var C = blockColors(b), deco = !C.colour;
    drawStone(ctx, LW, LH, C, seed);
    if (!deco) return;
    var R = drawLabelPanel(ctx, LW, LH, isWide(b)), cy = R.cy, lw = lineW(LH);
    var ink = b.color && b.kind !== 'shape' && b.kind !== 'size' && pal(b.color) ? pal(b.color).dark : INK;
    var maxW = R.w * 0.88, maxH = R.h * 0.9;
    switch (b.kind) {
      case 'shape':
        ctx.save(); ctx.translate(0, cy);
        drawShape(ctx, b.shape || b.value, 0.25 * LH, pal(b.color || 'red'), lw * 0.95);
        ctx.restore();
        break;
      case 'dots':
        drawDates(ctx, b.n != null ? b.n : +b.value, LH, 0, cy);
        break;
      case 'number':
        var num = b.text != null ? b.text : (b.n != null ? b.n : b.value), nn = b.n != null ? b.n : +b.value;
        if (b.showDots && nn > 0) {
          var fs = Math.round((String(num).length > 1 ? 0.44 : 0.54) * LH);
          ctx.font = 'bold ' + fs + 'px ' + FONT;
          var nw = Math.min(0.26 * LW, ctx.measureText ? ctx.measureText(String(num)).width : fs * 0.6 * String(num).length);
          var left = R.x + 0.04 * LW, nx = left + nw / 2;
          drawLabel(ctx, num, nx, cy, fs, 0.26 * LW, ink);
          var a0 = left + nw + 0.03 * LW, a1 = R.x + R.w - 0.03 * LW;
          drawDateGrid(ctx, nn, LH, (a0 + a1) / 2, cy, a1 - a0);
        } else drawLabel(ctx, num, 0, cy, Math.min(0.62 * LH, maxH * 1.05), maxW, ink);
        break;
      case 'letter':
        drawLabel(ctx, b.text != null ? b.text : b.value, 0, cy, Math.min(0.62 * LH, maxH * 1.05), maxW, ink);
        break;
      case 'animal':
      case 'size':
        var an = b.animal || b.value;
        drawSticker(ctx, imgFn ? imgFn('animal_' + an) : null, 0.76 * LH, 0, cy);
        break;
      case 'text':
        var t = String(b.text != null ? b.text : b.value);
        drawLabel(ctx, t, 0, cy, (t.length > 6 ? 0.38 : t.length > 3 ? 0.46 : 0.58) * LH, maxW, ink);
        break;
      case 'parity':
        if (b.text != null) { drawLabel(ctx, b.text, 0, cy, 0.46 * LH, maxW, ink); break; }
        // pairs icon (dates): even = 2 pairs, odd = 2 pairs + 1 alone
        var odd = (b.value === 'odd'), r = 0.09 * LH, g = 0.23 * LH, cols = odd ? 3 : 2, x0 = -(cols - 1) / 2 * 0.28 * LH;
        for (var p = 0; p < cols; p++) for (var q = 0; q < 2; q++) if (!(odd && p === 2 && q === 1)) dateDot(ctx, x0 + p * 0.28 * LH, cy + (q - 0.5) * g, r);
        break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- cache
  var cache = {}, cacheN = 0, MAX_CACHE = 200;
  function makeCanvas(w, h) {
    try {
      if (typeof document !== 'undefined' && document.createElement) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    } catch (e) { }
    return null;
  }
  function imgReady(img) { return img && (img.complete === undefined || img.complete) && (img.naturalWidth === undefined || img.naturalWidth > 0); }
  function needsImg(b) { return b.kind === 'animal' || (b.kind === 'size' && !!b.animal); }

  function faceCanvas(b, w, h, dpr, seed, imgFn) {
    var ni = needsImg(b), img = null;
    if (ni && imgFn) { img = imgFn('animal_' + (b.animal || b.value)); if (!imgReady(img)) img = null; }
    var key = blockKey(b) + '@' + Math.round(w * 10) + 'x' + Math.round(h * 10) + '@' + dpr + '#' + seed;
    var hit = cache[key];
    if (hit) return hit;
    var pad = Math.ceil(lineW(h) * 1.5 + 3), cw = w + 2 * pad, ch = h + 2 * pad;
    var cv = makeCanvas(Math.ceil(cw * dpr), Math.ceil(ch * dpr));
    if (!cv) return null;
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, cw * dpr / 2, ch * dpr / 2);
    paintBlock(g, b, w, h, seed, function () { return img; });
    var entry = { canvas: cv, w: cw, h: ch };
    if (!(ni && !img)) {                                         // never cache a placeholder face: the image may arrive
      if (cacheN >= MAX_CACHE) { cache = {}; cacheN = 0; }
      cache[key] = entry; cacheN++;
    }
    return entry;
  }

  function seedOf(b, opt) {
    var id = opt && opt.id != null ? opt.id : (b.id != null ? b.id : blockKey(b));
    return (typeof id === 'number' ? (id | 0) : hash(id)) % 16;
  }

  /** Drawn size of a block (after the small-size scale). */
  function layerSize(b, LW, LH) { var s = blockScale(b); return { w: Math.round(LW * s), h: Math.round(LH * s) }; }

  // ---------------------------------------------------------------- public
  function drawBlock(ctx, block, LW, LH, opt) {
    if (!block) return;
    if (typeof LH !== 'number') {                                // old API: drawBlock(ctx, block, S, opt)
      opt = LH; var S = LW; LW = Math.round(1.12 * S); LH = Math.round(0.8 * S);
    }
    opt = opt || {};
    var sc = blockScale(block), w = LW * sc, h = LH * sc;
    var glow = +opt.glow || 0, lift = +opt.lift || 0, seed = Math.abs(seedOf(block, opt));
    if (glow > 0.01) drawGlow(ctx, w, h, opt.t != null ? opt.t : nowSec(), glow);
    var dpr = opt.dpr || 1, entry = null;
    if (opt.cache !== false) entry = faceCanvas(block, w, h, dpr, seed, opt.img);
    if (entry) ctx.drawImage(entry.canvas, -entry.w / 2, -entry.h / 2, entry.w, entry.h);
    else paintBlock(ctx, block, w, h, seed, opt.img);
    if (lift > 0.01) {                                           // lifted: a warm sunny sheen
      ctx.save(); bodyPath(ctx, w, h); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,244,214,' + (0.12 * Math.min(1, lift)).toFixed(3) + ')';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }
  function nowSec() { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; }

  function drawGlow(ctx, w, h, t, strength) {
    strength = clamp01(strength == null ? 1 : strength);
    if (!strength) return;
    var wave = Math.sin((t || 0) * 5.5), pulse = 0.85 + 0.15 * wave;
    var m = Math.min(w, h), R = m * (0.3 + 0.03 * wave), cr = m * RAD;
    ctx.save();
    ctx.beginPath(); ctx.rect(-w - 4 * R, -h - 4 * R, 2 * w + 8 * R, 2 * h + 8 * R);
    roundRect(ctx, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, cr, true); ctx.clip('evenodd');
    for (var i = 5; i >= 1; i--) {
      var e = R * i / 5, a = strength * pulse * 0.22 * (1 - (i - 1) / 5);
      roundRect(ctx, -w / 2 - e, -h / 2 - e, w + 2 * e, h + 2 * e, cr + e);
      ctx.fillStyle = 'rgba(255,214,80,' + a.toFixed(3) + ')'; ctx.fill();
    }
    roundRect(ctx, -w / 2 - m * 0.05, -h / 2 - m * 0.05, w + m * 0.1, h + m * 0.1, cr + m * 0.05);
    ctx.lineWidth = m * 0.05; ctx.strokeStyle = 'rgba(255,226,110,' + (0.95 * strength * pulse).toFixed(3) + ')'; ctx.stroke();
    ctx.lineWidth = m * 0.018; ctx.strokeStyle = 'rgba(255,255,235,' + (0.9 * strength).toFixed(3) + ')'; ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- bubble (kept: API compatibility)
  function drawBubble(ctx, r, a) {
    a = a == null ? 1 : clamp01(a);
    if (!(a > 0.003) || !(r > 0.3)) return;
    ctx.save();
    if (ctx.createRadialGradient) {
      var g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.05 * a).toFixed(3) + ')');
      g.addColorStop(0.75, 'rgba(200,240,255,' + (0.14 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(180,232,250,' + (0.32 * a).toFixed(3) + ')');
      ctx.fillStyle = g;
    } else ctx.fillStyle = 'rgba(200,240,255,' + (0.15 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2); ctx.fill();
    var lw = Math.max(1, r * 0.06);
    ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(0, 0, r - lw / 2, 0, PI2); ctx.stroke();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, Math.min(r * 0.12, 1.5 + r * 0.05)); ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 1.08 * Math.PI, 1.4 * Math.PI); ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,240,' + (0.35 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(r * 0.45, r * 0.42, r * 0.22, r * 0.1, -0.8, 0, PI2); ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- desert cactus flower → butterfly
  var BLOOM = { petal: '#F6C2B0', petalIn: '#FBDCCF', petalLine: '#C98272', petalDim: '#E6CFC4', heart: '#E9B64C', heartLine: '#B9862A',
    pad: '#9CC784', padLight: '#BEDDA4', padLine: '#5F8A4E', spine: '#FFF8E8', bud: '#F2B3A2' };
  // the butterfly keeps the bloom's own peach-pink (the child sees the flower BECOME the butterfly), dark outline + body
  var FLY = { wing: '#F6C2B0', wing2: '#F2A58E', line: '#A8604C', spot: '#FFF3E6', body: '#5A3A2E' };
  function sparkle(ctx, x, y, s, a) {
    if (a <= 0.01) return;
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
  }
  function easeOutBack(v) { v = clamp01(v); var k = 2.2, u = v - 1; return 1 + (k + 1) * u * u * u + k * u * u; }

  // a round prickly-pear cactus pad (+ a tiny side pad) from the base up to just under the bloom: ribs + little spines
  function drawPad(ctx, h) {
    var lw = Math.max(1.1, h * 0.026);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function pad(x, y, rx, ry, a) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.strokeStyle = BLOOM.spine; ctx.lineWidth = Math.max(0.7, h * 0.012);       // spines poking out of the rim
      for (var i = 0; i < 9; i++) {
        var t = -Math.PI * 0.95 + i / 8 * Math.PI * 1.9, c = Math.cos(t), sn = Math.sin(t);
        ctx.beginPath(); ctx.moveTo(c * rx * 0.95, sn * ry * 0.95); ctx.lineTo(c * (rx + h * 0.03), sn * (ry + h * 0.03)); ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, PI2);
      ctx.fillStyle = BLOOM.pad; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = BLOOM.padLine; ctx.stroke();
      ctx.save(); ctx.clip();
      ctx.fillStyle = BLOOM.padLight; ctx.beginPath(); ctx.ellipse(-rx * 0.35, -ry * 0.25, rx * 0.4, ry * 0.6, 0, 0, PI2); ctx.fill();
      ctx.strokeStyle = rgba(BLOOM.padLine, 0.45); ctx.lineWidth = Math.max(0.7, h * 0.014);  // soft ribs
      ctx.beginPath(); ctx.moveTo(0, -ry); ctx.lineTo(0, ry); ctx.moveTo(-rx * 0.55, -ry * 0.8); ctx.quadraticCurveTo(-rx * 0.75, 0, -rx * 0.55, ry * 0.8);
      ctx.moveTo(rx * 0.55, -ry * 0.8); ctx.quadraticCurveTo(rx * 0.75, 0, rx * 0.55, ry * 0.8); ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    pad(h * 0.085, -h * 0.065, h * 0.05, h * 0.06, 0.7);
    pad(0, -h * 0.11, h * 0.095, h * 0.105, -0.05);
    ctx.restore();
  }

  function petalPath(ctx, base, len, wd) {
    ctx.beginPath(); ctx.moveTo(base, 0);
    ctx.bezierCurveTo(base + len * 0.3, -wd, base + len * 0.85, -wd * 0.9, base + len, 0);
    ctx.bezierCurveTo(base + len * 0.85, wd * 0.9, base + len * 0.3, wd, base, 0);
    ctx.closePath();
  }

  function drawBloom(ctx, x, y, R, open, lit, scale) {
    if (scale <= 0.01) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.lineJoin = 'round';
    var lwp = Math.max(1, R * 0.085), i;
    var petal = mix(BLOOM.petalDim, BLOOM.petal, 0.35 + 0.65 * lit), petalIn = mix(BLOOM.petalDim, BLOOM.petalIn, 0.35 + 0.65 * lit);
    if (open < 0.35) {                                           // the closed bud (a soft teardrop) with two sepals
      var k = 1 - open / 0.35;
      ctx.save(); ctx.globalAlpha *= k;
      ctx.beginPath(); ctx.moveTo(0, -R * 0.95);
      ctx.bezierCurveTo(R * 0.55, -R * 0.45, R * 0.5, R * 0.4, 0, R * 0.45);
      ctx.bezierCurveTo(-R * 0.5, R * 0.4, -R * 0.55, -R * 0.45, 0, -R * 0.95); ctx.closePath();
      ctx.fillStyle = BLOOM.bud; ctx.fill(); ctx.lineWidth = lwp; ctx.strokeStyle = BLOOM.petalLine; ctx.stroke();
      ctx.strokeStyle = rgba(BLOOM.petalLine, 0.6); ctx.beginPath(); ctx.moveTo(0, -R * 0.8); ctx.quadraticCurveTo(R * 0.12, -R * 0.1, 0, R * 0.4); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-R * 0.18, -R * 0.3, R * 0.08, R * 0.22, 0.2, 0, PI2); ctx.fill();
      ctx.fillStyle = BLOOM.pad; ctx.strokeStyle = BLOOM.padLine;
      for (i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.ellipse(i * R * 0.22, R * 0.38, R * 0.12, R * 0.26, -i * 0.7, 0, PI2); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    if (open > 0.05) {
      var o = clamp01((open - 0.05) / 0.95);
      ctx.save(); ctx.globalAlpha *= clamp01(open / 0.35);
      // outer ring of 8 petals, then 6 lighter inner petals
      var n = 8, pl = R * (0.45 + 0.6 * o), pw = R * (0.2 + 0.12 * o);
      for (var pass = 0; pass < 2; pass++) for (i = 0; i < n; i++) {
        ctx.save(); ctx.rotate(i / n * PI2 + (1 - o) * 0.5 - Math.PI / 2);
        petalPath(ctx, R * 0.08, pl, pw);
        if (pass === 0) { ctx.lineWidth = lwp * 2; ctx.strokeStyle = BLOOM.petalLine; ctx.stroke(); }
        else {
          ctx.fillStyle = petal; ctx.fill();
          ctx.strokeStyle = rgba(BLOOM.petalLine, 0.35); ctx.lineWidth = lwp * 0.6;
          ctx.beginPath(); ctx.moveTo(R * 0.2, 0); ctx.lineTo(R * 0.08 + pl * 0.75, 0); ctx.stroke();
        }
        ctx.restore();
      }
      var m = 6, ql = R * (0.3 + 0.38 * o), qw = R * (0.16 + 0.08 * o);
      for (i = 0; i < m; i++) {
        ctx.save(); ctx.rotate(i / m * PI2 + 0.26 - Math.PI / 2);
        petalPath(ctx, R * 0.05, ql, qw);
        ctx.fillStyle = petalIn; ctx.fill(); ctx.lineWidth = lwp * 0.8; ctx.strokeStyle = rgba(BLOOM.petalLine, 0.7); ctx.stroke();
        ctx.restore();
      }
      // golden heart with stamen dots + a tiny smile when lit
      var dr = R * (0.2 + 0.1 * o);
      ctx.fillStyle = BLOOM.heart; ctx.strokeStyle = BLOOM.heartLine; ctx.lineWidth = lwp;
      ctx.beginPath(); ctx.arc(0, 0, dr, 0, PI2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF0B8';
      for (i = 0; i < 6; i++) { var a = i / 6 * PI2; ctx.beginPath(); ctx.arc(Math.cos(a) * dr * 0.55, Math.sin(a) * dr * 0.55, dr * 0.14, 0, PI2); ctx.fill(); }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawButterfly(ctx, x, y, R, k, t) {
    if (k <= 0.01) return;
    var flap = 0.3 + 0.7 * Math.abs(Math.cos(t * 11)), s = R * 1.05 * 1.6 * k, lw = Math.max(2, s * 0.08);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2.3) * 0.15); ctx.lineJoin = 'round';
    for (var side = -1; side <= 1; side += 2) {
      ctx.save(); ctx.scale(side * flap, 1);
      // upper wing
      ctx.beginPath(); ctx.moveTo(0, -s * 0.05);
      ctx.bezierCurveTo(s * 0.4, -s * 1.05, s * 1.25, -s * 0.85, s * 1.0, -s * 0.05); ctx.quadraticCurveTo(s * 0.5, s * 0.1, 0, -s * 0.05);
      ctx.fillStyle = FLY.wing; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = FLY.line; ctx.stroke();
      ctx.fillStyle = FLY.spot; ctx.beginPath(); ctx.arc(s * 0.62, -s * 0.42, s * 0.16, 0, PI2); ctx.fill();
      ctx.fillStyle = BLOOM.heart; ctx.beginPath(); ctx.arc(s * 0.62, -s * 0.42, s * 0.07, 0, PI2); ctx.fill();
      // lower wing
      ctx.beginPath(); ctx.moveTo(0, s * 0.05);
      ctx.bezierCurveTo(s * 0.7, s * 0.0, s * 0.85, s * 0.75, s * 0.35, s * 0.72); ctx.quadraticCurveTo(s * 0.1, s * 0.6, 0, s * 0.05);
      ctx.fillStyle = FLY.wing2; ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = FLY.body; ctx.beginPath(); ctx.ellipse(0, s * 0.08, s * 0.12, s * 0.48, 0, 0, PI2); ctx.fill();
    ctx.strokeStyle = FLY.body; ctx.lineWidth = Math.max(0.8, s * 0.06); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.04, -s * 0.36); ctx.quadraticCurveTo(-s * 0.12, -s * 0.7, -s * 0.3, -s * 0.78);
    ctx.moveTo(s * 0.04, -s * 0.36); ctx.quadraticCurveTo(s * 0.12, -s * 0.7, s * 0.3, -s * 0.78); ctx.stroke();
    ctx.restore();
  }

  function drawFlower(ctx, h, lit, out, t) {
    lit = clamp01(lit == null ? 1 : lit); out = clamp01(out || 0); t = t || 0;
    var cy = -0.29 * h, R = 0.19 * h;
    var e = smooth(out);
    var hy = cy - 1.6 * h * e + Math.sin(t * 3) * 0.05 * h * e, hx = Math.sin(out * 6 + t * 1.3) * 0.12 * h * e;
    var morph = smooth(out / 0.3), fade = out < 0.8 ? 1 : clamp01(1 - (out - 0.8) / 0.2);
    var open = clamp01(easeOutBack(lit));
    ctx.save();
    var padA = clamp01(1 - out / 0.45);
    if (padA > 0.01) { ctx.save(); ctx.globalAlpha *= padA; drawPad(ctx, h); ctx.restore(); }
    // warm glow halo
    var gl = lit * (1 - morph * 0.7) * fade, tw = 0.88 + 0.12 * Math.sin(t * 6.3);
    if (gl > 0.01 && ctx.createRadialGradient) {
      var gr = R * 2.6 * tw, grd = ctx.createRadialGradient(hx, hy, R * 0.4, hx, hy, gr);
      grd.addColorStop(0, 'rgba(255,240,215,' + (0.75 * gl).toFixed(3) + ')');
      grd.addColorStop(0.55, 'rgba(255,214,170,' + (0.3 * gl).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(255,214,170,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(hx, hy, gr, 0, PI2); ctx.fill();
    }
    if (fade > 0.01) {
      ctx.save(); ctx.globalAlpha *= fade;
      if (morph < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - morph; drawBloom(ctx, hx, hy, R, open, lit, 1 - 0.6 * morph); ctx.restore(); }
      drawButterfly(ctx, hx, hy, R, morph, t);
      if (lit > 0.5 && morph < 0.5) sparkle(ctx, hx + R * 1.05, hy - R * 1.05, R * (0.45 + 0.3 * Math.sin(t * 5.1)), (lit - 0.5) * 2 * (0.6 + 0.4 * Math.sin(t * 4.3)) * (1 - morph * 2));
      ctx.restore();
    }
    ctx.restore();
  }
  /** Legacy: drawFlame(ctx, size, lit, out, t) → a twinkling light at the origin. */
  function drawFlame(ctx, size, lit, out, t) {
    lit = clamp01(lit == null ? 1 : lit) * clamp01(1 - (out || 0));
    if (lit <= 0.01) return;
    ctx.save();
    sparkle(ctx, 0, -size * 0.4, size * 0.4 * (0.8 + 0.2 * Math.sin((t || 0) * 6)), lit);
    ctx.restore();
  }

  // ---------------------------------------------------------------- plate: a low flat stone slab
  var SLAB = { top: '#F3E0B8', front: '#E3C792', shade: '#CDAE78', line: '#9C7A48', strata: '#D4B57E' };
  function drawPlate(ctx, w, h) {
    var hw = w / 2, lw = Math.max(2, h * 0.08), topH = h * 0.36, r = h * 0.3;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(110,80,40,0.2)';                                          // soft shadow on the sand
    ctx.beginPath(); ctx.ellipse(0, h + h * 0.06, hw * 1.03, h * 0.2, 0, 0, PI2); ctx.fill();
    function slab() {                                                                // slightly irregular rounded slab
      ctx.beginPath();
      ctx.moveTo(-hw + r, 0); ctx.lineTo(hw - r * 1.2, -h * 0.02); ctx.quadraticCurveTo(hw, 0, hw + h * 0.02, r);
      ctx.lineTo(hw - h * 0.04, h - r * 0.8); ctx.quadraticCurveTo(hw - h * 0.08, h, hw - r * 1.4, h);
      ctx.lineTo(-hw + r * 1.3, h); ctx.quadraticCurveTo(-hw + h * 0.04, h, -hw + h * 0.02, h - r * 0.8);
      ctx.lineTo(-hw - h * 0.02, r); ctx.quadraticCurveTo(-hw, 0, -hw + r, 0); ctx.closePath();
    }
    slab(); ctx.lineWidth = lw * 2; ctx.strokeStyle = SLAB.line; ctx.stroke();
    ctx.fillStyle = SLAB.front; ctx.fill();
    ctx.save(); slab(); ctx.clip();
    ctx.fillStyle = SLAB.shade; ctx.fillRect(-hw - 4, h * 0.78, w + 8, h);
    ctx.strokeStyle = rgba(SLAB.strata, 0.95); ctx.lineWidth = Math.max(1, h * 0.05);
    ctx.beginPath(); ctx.moveTo(-hw, h * 0.6); ctx.bezierCurveTo(-hw * 0.4, h * 0.55, hw * 0.2, h * 0.68, hw, h * 0.6); ctx.stroke();
    ctx.fillStyle = SLAB.top; ctx.fillRect(-hw - 4, -4, w + 8, topH + 4);
    ctx.strokeStyle = rgba(SLAB.line, 0.75); ctx.lineWidth = Math.max(1, lw * 0.5);
    ctx.beginPath(); ctx.moveTo(-hw, topH); ctx.quadraticCurveTo(0, topH + h * 0.04, hw, topH); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-hw * 0.5, topH * 0.45, hw * 0.25, topH * 0.16, 0, 0, PI2); ctx.fill();
    var R = rnd(7);
    for (var i = 0; i < Math.round(w / 9); i++) { ctx.fillStyle = rgba(SLAB.shade, 0.8); ctx.beginPath(); ctx.arc(-hw + w * R(), topH + (h - topH) * R(), Math.max(0.8, h * 0.035), 0, PI2); ctx.fill(); }
    ctx.restore();
    slab(); ctx.lineWidth = lw; ctx.strokeStyle = SLAB.line; ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- confetti: a soft flower petal
  function drawSprinkle(ctx, len, color, rot) {
    var c = color && color[0] === '#' ? { base: color, dark: mix(color, '#000000', 0.25) } : pal(color || 'pink');
    var L = Math.max(4, len), wd = L * 0.24, lw = Math.max(0.7, L * 0.05);
    ctx.save(); ctx.rotate(rot || 0); ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-L * 0.5, 0);
    ctx.bezierCurveTo(-L * 0.25, -wd * 1.25, L * 0.3, -wd * 1.2, L * 0.48, -wd * 0.25);
    ctx.quadraticCurveTo(L * 0.42, 0, L * 0.48, wd * 0.25);                       // a tiny notch at the tip
    ctx.bezierCurveTo(L * 0.3, wd * 1.2, -L * 0.25, wd * 1.25, -L * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = rgba(c.dark, 0.8); ctx.stroke();
    if (L >= 8) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.6, L * 0.045); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-L * 0.38, 0); ctx.quadraticCurveTo(0, -wd * 0.25, L * 0.3, -wd * 0.05); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(-L * 0.05, -wd * 0.5, L * 0.18, wd * 0.22, -0.1, 0, PI2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- the palm seesaw + coconut
  // px at s = 1 (LH 99): plank thickness, pad height / width, hit inset (coconut spot from the −x end), fulcrum height / base width
  var SEESAW = { thick: 18, padH: 8, padW: 150, padInset: 4, hitInset: 26, fulcrum: 44, fulcrumW: 80 };
  var LOG = { bark: '#B98A5A', ring: '#946A42', line: '#6E4A2C', light: '#D3A877', end: '#E2BE8C' };
  var WEAVE = { a: '#C9D58E', b: '#9DB574', line: '#5F7E48', tip: '#8FB06E' };
  var FULC = { fill: '#CDB38A', light: '#E3CDA6', shade: '#AE9468', line: '#7E6440' };
  var COCO = { fill: '#8A5A34', shade: '#6C4426', line: '#4A2E18', hair: '#B07A4C', hair2: '#5E3A20', eye: '#3A2414' };

  function padW(len, s) { return Math.min(SEESAW.padW * s, 0.46 * len); }
  /** Pivot-relative point on the rotated plank: 'pad' = centre of the pad's top (a resting block's bottom-centre),
   *  'hit' = top of the plank where the coconut lands, 'end' / 'start' = plank top at +len/2 / −len/2. */
  function seesawPoint(len, rot, s, which) {
    s = s || 1; rot = rot || 0;
    var T = SEESAW.thick * s, x, y;
    if (which === 'pad') { var pw = padW(len, s); x = len / 2 - SEESAW.padInset * s - pw / 2; y = -T - SEESAW.padH * s; }
    else if (which === 'hit') { x = -len / 2 + SEESAW.hitInset * s; y = -T; }
    else if (which === 'start') { x = -len / 2; y = -T; }
    else { x = len / 2; y = -T; }
    var c = Math.cos(rot), sn = Math.sin(rot);
    return { x: x * c - y * sn, y: x * sn + y * c };
  }

  function drawFulcrum(ctx, s) {
    var H = SEESAW.fulcrum * s, B = SEESAW.fulcrumW * s / 2, lw = Math.max(1.6, 2.6 * s);
    ctx.save(); ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(110,80,40,0.22)'; ctx.beginPath(); ctx.ellipse(0, H + 1.5 * s, B * 1.15, 5 * s, 0, 0, PI2); ctx.fill();
    function body() {
      ctx.beginPath(); ctx.moveTo(-7 * s, 2 * s); ctx.quadraticCurveTo(0, -3 * s, 7 * s, 2 * s);
      ctx.lineTo(B - 3 * s, H - 4 * s); ctx.quadraticCurveTo(B + 1 * s, H, B - 6 * s, H);
      ctx.lineTo(-B + 6 * s, H); ctx.quadraticCurveTo(-B - 1 * s, H, -B + 3 * s, H - 4 * s); ctx.closePath();
    }
    body(); ctx.lineWidth = lw * 2; ctx.strokeStyle = FULC.line; ctx.stroke(); ctx.fillStyle = FULC.fill; ctx.fill();
    ctx.save(); body(); ctx.clip();
    ctx.fillStyle = FULC.shade; ctx.beginPath(); ctx.moveTo(2 * s, 0); ctx.lineTo(B + 4, H + 4); ctx.lineTo(B * 0.25, H + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = FULC.light; ctx.beginPath(); ctx.moveTo(-3 * s, 2 * s); ctx.lineTo(-B * 0.62, H * 0.82); ctx.lineTo(-B * 0.36, H * 0.82); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(FULC.line, 0.55); ctx.lineWidth = Math.max(1, 1.6 * s); ctx.lineCap = 'round';   // stacked-stone joints
    ctx.beginPath(); ctx.moveTo(-B * 0.42, H * 0.5); ctx.quadraticCurveTo(0, H * 0.46, B * 0.42, H * 0.52);
    ctx.moveTo(-B * 0.75, H * 0.78); ctx.quadraticCurveTo(0, H * 0.74, B * 0.75, H * 0.8);
    ctx.moveTo(-B * 0.05, H * 0.5); ctx.lineTo(-B * 0.1, H * 0.77); ctx.moveTo(B * 0.35, H * 0.78); ctx.lineTo(B * 0.3, H); ctx.moveTo(-B * 0.45, H * 0.8); ctx.lineTo(-B * 0.5, H); ctx.stroke();
    ctx.restore();
    body(); ctx.lineWidth = lw; ctx.strokeStyle = FULC.line; ctx.stroke();
    ctx.restore();
  }

  function drawSeesaw(ctx, len, rot, s) {
    s = s || 1; rot = rot || 0; len = Math.max(40, len || 300);
    var T = SEESAW.thick * s, hl = len / 2, lw = Math.max(1.6, 2.8 * s), i;
    drawFulcrum(ctx, s);
    ctx.save(); ctx.rotate(rot); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the palm log: rounded ends
    function log() { roundRect(ctx, -hl, -T, len, T, T * 0.5); }
    log(); ctx.lineWidth = lw * 2; ctx.strokeStyle = LOG.line; ctx.stroke(); ctx.fillStyle = LOG.bark; ctx.fill();
    ctx.save(); log(); ctx.clip();
    ctx.fillStyle = LOG.light; ctx.fillRect(-hl, -T, len, T * 0.32);
    ctx.fillStyle = rgba(LOG.ring, 0.6); ctx.fillRect(-hl, -T * 0.25, len, T * 0.3);
    // palm-trunk ring bands: soft chevrons every ~20 px
    ctx.strokeStyle = LOG.ring; ctx.lineWidth = Math.max(1, 1.7 * s);
    var step = 20 * s;
    for (var x = -hl + step * 0.7; x < hl - step * 0.3; x += step) {
      ctx.beginPath(); ctx.moveTo(x - 2 * s, -T); ctx.quadraticCurveTo(x + 3 * s, -T * 0.5, x - 2 * s, 0); ctx.stroke();
    }
    ctx.restore();
    // end-grain discs at both ends
    [-1, 1].forEach(function (sd) {
      var ex = sd * (hl - T * 0.42);
      ctx.fillStyle = LOG.end; ctx.strokeStyle = LOG.line; ctx.lineWidth = Math.max(1, 1.6 * s);
      ctx.beginPath(); ctx.ellipse(ex, -T / 2, T * 0.3, T * 0.4, 0, 0, PI2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(LOG.ring, 0.8); ctx.lineWidth = Math.max(0.8, 1.1 * s);
      ctx.beginPath(); ctx.ellipse(ex, -T / 2, T * 0.15, T * 0.2, 0, 0, PI2); ctx.stroke();
    });
    log(); ctx.lineWidth = lw; ctx.strokeStyle = LOG.line; ctx.stroke();
    // the pivot bolt (wooden peg) over the fulcrum
    ctx.fillStyle = LOG.line; ctx.beginPath(); ctx.arc(0, -T / 2, T * 0.26, 0, PI2); ctx.fill();
    ctx.fillStyle = LOG.end; ctx.beginPath(); ctx.arc(-T * 0.06, -T * 0.56, T * 0.13, 0, PI2); ctx.fill();
    // the woven palm-leaf pad on the +x end
    var pw = padW(len, s), PH = SEESAW.padH * s, px1 = hl - SEESAW.padInset * s, px0 = px1 - pw, py0 = -T - PH, ph = PH + 2 * s;
    // frayed leaf tips poking out of both ends
    ctx.fillStyle = WEAVE.tip; ctx.strokeStyle = WEAVE.line; ctx.lineWidth = Math.max(1, 1.3 * s);
    [[px0, -1], [px1, 1]].forEach(function (e) {
      for (var k = 0; k < 2; k++) {
        ctx.save(); ctx.translate(e[0], py0 + ph * (0.3 + 0.4 * k)); ctx.rotate(e[1] * (k ? 0.35 : -0.35));
        ctx.beginPath(); ctx.moveTo(0, -2.2 * s); ctx.quadraticCurveTo(e[1] * 7 * s, -1.5 * s, e[1] * 11 * s, 0); ctx.quadraticCurveTo(e[1] * 7 * s, 1.5 * s, 0, 2.2 * s); ctx.closePath();
        ctx.fill(); ctx.stroke(); ctx.restore();
      }
    });
    roundRect(ctx, px0, py0, pw, ph, 3 * s);
    ctx.fillStyle = WEAVE.a; ctx.fill();
    ctx.save(); roundRect(ctx, px0, py0, pw, ph, 3 * s); ctx.clip();
    var cw = 9 * s, rows = 2, rh = ph / rows;
    for (var r = 0; r < rows; r++) for (i = 0; px0 + i * cw < px1; i++) if ((i + r) % 2) { ctx.fillStyle = WEAVE.b; ctx.fillRect(px0 + i * cw, py0 + r * rh, cw, rh); }
    ctx.strokeStyle = rgba(WEAVE.line, 0.6); ctx.lineWidth = Math.max(0.7, 0.9 * s);
    ctx.beginPath(); ctx.moveTo(px0, py0 + rh); ctx.lineTo(px1, py0 + rh); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(px0, py0, pw, ph * 0.22);
    ctx.restore();
    roundRect(ctx, px0, py0, pw, ph, 3 * s); ctx.lineWidth = Math.max(1.2, 1.8 * s); ctx.strokeStyle = WEAVE.line; ctx.stroke();
    ctx.restore();
  }

  function drawCoconut(ctx, r, rot) {
    r = Math.max(2, r || 14); rot = rot || 0;
    var lw = Math.max(1.4, r * 0.13), i;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2);
    ctx.fillStyle = COCO.fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = COCO.shade; ctx.beginPath(); ctx.arc(r * 0.35, r * 0.4, r * 0.95, 0, PI2); ctx.fill();
    ctx.fillStyle = COCO.fill; ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.12, r * 0.82, 0, PI2); ctx.fill();
    // hairy fibre texture + the three eyes (rotate with the nut)
    ctx.rotate(rot);
    var R = rnd(29);
    for (i = 0; i < 22; i++) {
      var a = R() * PI2, d = r * (0.25 + 0.7 * R()), x = Math.cos(a) * d, y = Math.sin(a) * d, ta = a + 1.3 + (R() - 0.5) * 0.6, L = r * (0.16 + 0.14 * R());
      ctx.strokeStyle = i % 3 ? rgba(COCO.hair, 0.85) : rgba(COCO.hair2, 0.8); ctx.lineWidth = Math.max(0.7, r * 0.055);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(ta) * L / 2, y - Math.sin(ta) * L / 2); ctx.lineTo(x + Math.cos(ta) * L / 2, y + Math.sin(ta) * L / 2); ctx.stroke();
    }
    ctx.fillStyle = COCO.eye;
    [[-0.2, -0.5], [0.2, -0.5], [0, -0.22]].forEach(function (e) { ctx.beginPath(); ctx.ellipse(e[0] * r, e[1] * r, r * 0.1, r * 0.12, 0, 0, PI2); ctx.fill(); });
    ctx.restore();
    // light highlight (fixed upper-left)
    ctx.fillStyle = 'rgba(255,236,210,0.4)'; ctx.beginPath(); ctx.ellipse(-r * 0.42, -r * 0.42, r * 0.26, r * 0.15, -0.75, 0, PI2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-r * 0.52, -r * 0.3, r * 0.07, 0, PI2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2); ctx.lineWidth = lw; ctx.strokeStyle = COCO.line; ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- the barn hoist hook — removed (no-op stub)
  var HOOK = { reach: 66, bottom: 72, width: 30 };                 // kept only so an old render cannot crash
  function drawHook() { }

  // ---------------------------------------------------------------- ghost hand (taps)
  function drawGhostHand(ctx, size, t) {
    var s = size, F = '#F7EBDB', L = '#9C7B5C', SH = '#E3CDB2';
    t = t || 0;
    var P = 1.1, ph = (t % P) / P;                               // one tap per 1.1 s
    // hover high (0..0.35) → press down (0.35..0.5) → hold (0.5..0.6) → lift (0.6..1)
    var lift;
    if (ph < 0.35) lift = 1;
    else if (ph < 0.5) { var k = (ph - 0.35) / 0.15; lift = 1 - k * k; }
    else if (ph < 0.6) lift = 0;
    else { var u = (ph - 0.6) / 0.4; lift = u * u * (3 - 2 * u); }
    ctx.save();
    if (ph >= 0.5) {                                             // ripple ring at the fingertip after contact
      var rp = (ph - 0.5) / 0.5;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * (1 - rp)).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.ellipse(0, 0, s * (0.08 + 0.26 * rp), s * (0.05 + 0.15 * rp), 0, 0, PI2); ctx.stroke();
    }
    ctx.translate(0, s * 0.2 * lift);
    var sq = 1 - 0.05 * (1 - lift);                              // tiny squash on contact
    ctx.scale(1 + (1 - sq) * 0.6, sq);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function rr(x, y, w, h, r) {
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
      ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
      ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
    }
    function hand() {
      ctx.beginPath();
      rr(-s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rr(-s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      ctx.moveTo(-s * 0.2, s * 0.5);
      ctx.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, PI2);
    }
    ctx.globalAlpha *= 0.95;
    hand(); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = SH; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = '#F2A5A0';                                   // rosy paw pad on the fingertip
    ctx.beginPath(); ctx.ellipse(0, s * 0.07, s * 0.045, s * 0.035, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(-s * 0.03, s * 0.18, s * 0.025, s * 0.07, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = '#9CC5B4'; ctx.strokeStyle = '#6E9C8C'; ctx.lineWidth = s * 0.04;          // Mimo's teal-sage vest cuff
    ctx.beginPath(); rr(-s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  OT.BlockArt = {
    drawBlock: drawBlock, drawGhostHand: drawGhostHand, drawFlower: drawFlower, drawFlame: drawFlame, drawPlate: drawPlate,
    drawSprinkle: drawSprinkle, drawBubble: drawBubble, drawGlow: drawGlow, drawHook: drawHook,
    drawSeesaw: drawSeesaw, drawCoconut: drawCoconut, seesawPoint: seesawPoint,
    drawLeafPad: drawPlate,
    get COLORS() { return palette(); },
    faceRect: faceRect, blockScale: blockScale, layerSize: layerSize, shapePath: shapePath, bodyPath: bodyPath,
    clearCache: function () { cache = {}; cacheN = 0; },
    STONE: STONE, PINE: PINE, LABEL: LABEL, DATE: DATE, EGG: EGG, HOOK: HOOK, SEESAW: SEESAW, SAND: SAND, VANILLA: VANILLA,
    INK: INK, FONT: FONT, SMALL: SMALL, TOP: TOP, RAD: RAD, INSET: INSET, _mix: mix
  };
})(typeof window !== 'undefined' ? (window.OT = window.OT || {}) : (globalThis.OT = globalThis.OT || {}));
