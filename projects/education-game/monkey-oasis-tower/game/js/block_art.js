/* Mimo's Farm Tower — OT.BlockArt (character artist B), DESIGN §3 / §4.2.
 *
 *   drawBlock(ctx, block, LW, LH, opt)   a chunky WOODEN FARM CRATE, origin = CENTRE, LW × LH px (layout.LW / layout.LH).
 *       opt = { glow 0..1, lift 0..1, dpr, id (grain seed), img(name) → Image|null, t, cache:false }
 *       Front view with a thin top face (top 14 % of LH), corner radius 0.16·LH, two corner posts, 3 horizontal planks with
 *       soft grain lines + a knot (pattern from opt.id), 4 nail heads on the posts, a slightly darker frame.
 *       color crates: painted in the answer colour (base front, light top, dark outline, grain = darker tint).
 *       Others: natural pine #EDCB92 / top #F7E2B8 / outline #A8763E / grain #D9B27A with a decoration on a cream label
 *       panel #FFF6E4: shape | dots (little EGGS #FFFDF6 with a brown rim #9A6B3E, dice / ten-frame layout 1–10) |
 *       number (+ eggs when block.showDots) | animal (sticker 'animal_<x>') | letter | text | size (small = block.scale
 *       or 0.72 of both dims; an animal size crate is pine with the sticker) | parity (text or egg pairs). Numerals /
 *       letters in dark brown #5A3A1E.
 *       Backward compatible: drawBlock(ctx, block, S, opt) (4th arg not a number) → LW = round(1.12·S), LH = round(0.8·S).
 *       Static faces are cached per (key, LW, LH, dpr, seed) in lazily created offscreen canvases (node → drawn direct).
 *   drawFlower(ctx, h, lit 0..1, out 0..1, t)  a little SUNFLOWER, origin = BASE (head centre 0.29·h above it, head
 *                                              radius ≈ 0.19·h): unlit = a closed green bud; lit → it pops open (petals
 *                                              spring out) + warm glow; out → the head turns into a pastel BUTTERFLY
 *                                              (wings flapping) that lifts −1.6·h, sways and fades
 *   drawBubble(ctx, r, a)                      a soap bubble of radius r, alpha a; origin = centre (kept; unused on the farm)
 *   drawPlate(ctx, w, h)                       a low wooden PALLET, origin = top-centre of its deck
 *   drawSprinkle(ctx, len, color, rot)         a soft flower PETAL (len long) tinted color (palette name or hex), rotated rot
 *   drawHook(ctx, s, open)                     the barn-hoist hook: iron shackle + wooden pulley block + swivel + iron hook
 *                                              with a spring latch; origin = rope end (top of the shackle), s = scale (1 at
 *                                              LH 99), open 0..1 (0 = closed, holding). HOOK.reach·s = where a hanging
 *                                              crate's TOP edge sits below the origin; HOOK.bottom·s = lowest point.
 *   drawGhostHand(ctx, size, t)                friendly pointing paw that TAPS (bobs down/up, ripple ring on contact);
 *                                              origin = fingertip, finger points UP
 *   drawGlow(ctx, w, h, t, strength)           golden pulsing halo around a w×h box centred at the origin
 *   COLORS = OT.PALETTE ;  faceRect(LW, LH), blockScale(b), layerSize(b, LW, LH), shapePath, bodyPath, clearCache()
 *   Kept for older callers: drawFlame (a twinkle sparkle), drawLeafPad = drawPlate, SAND = VANILLA = PINE.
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

  // natural pine crate (DESIGN §3)
  var PINE = { front: '#EDCB92', top: '#F7E2B8', line: '#A8763E', grain: '#D9B27A' };
  var SAND = PINE, VANILLA = PINE;       // old names kept
  var LABEL = { fill: '#FFF6E4', line: '#C49A66', shade: '#F3E3C6' };
  var INK = '#5A3A1E';                   // dark brown: numerals, letters
  var HALO = LABEL.fill;                 // cream halo behind decorations
  var EGG = { fill: '#FFFDF6', rim: '#9A6B3E', shade: '#F1E4CF' };
  var NAIL = { head: '#6F6158', rim: '#4E433C', hl: '#D9D0C6' };
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  var TOP = 0.14;                        // top face height (fraction of LH)
  var RAD = 0.16;                        // corner radius (fraction of LH)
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
  function postW(w, h) { return Math.max(4, Math.min(0.085 * w, 0.13 * h)); }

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

  // ---------------------------------------------------------------- the crate
  function blockColors(b) {
    if (isColorBlock(b)) {
      var c = pal(b.color || b.value);
      return {
        colour: true, line: c.dark, front: c.base, post: mix(c.base, c.dark, 0.17), top: mix(c.base, c.light, 0.62),
        grain: mix(c.base, c.dark, 0.34), groove: c.dark, shade: mix(c.base, c.dark, 0.3), hl: mix(c.base, '#FFFFFF', 0.5)
      };
    }
    return {
      colour: false, line: PINE.line, front: PINE.front, post: mix(PINE.front, PINE.line, 0.16), top: PINE.top,
      grain: PINE.grain, groove: PINE.line, shade: mix(PINE.front, PINE.line, 0.28), hl: mix(PINE.front, '#FFFFFF', 0.6)
    };
  }

  function nail(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(60,40,20,0.22)'; ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.35, r * 1.05, 0, PI2); ctx.fill();
    ctx.fillStyle = NAIL.rim; ctx.beginPath(); ctx.arc(x, y, r, 0, PI2); ctx.fill();
    ctx.fillStyle = NAIL.head; ctx.beginPath(); ctx.arc(x - r * 0.08, y - r * 0.08, r * 0.74, 0, PI2); ctx.fill();
    ctx.fillStyle = NAIL.hl; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.3, 0, PI2); ctx.fill();
  }

  // a soft wavy grain line from x0 to x1 around y (amplitude a)
  function grainLine(ctx, x0, x1, y, a, ph) {
    var n = 3, dx = (x1 - x0) / n;
    ctx.beginPath(); ctx.moveTo(x0, y);
    for (var i = 0; i < n; i++) {
      var xa = x0 + dx * (i + 0.5), xb = x0 + dx * (i + 1), s = ((i + ph) % 2 ? 1 : -1);
      ctx.quadraticCurveTo(xa, y + s * a, xb, y);
    }
    ctx.stroke();
  }

  function drawCrate(ctx, w, h, C, seed) {
    var hw = w / 2, hh = h / 2, yT = -hh + TOP * h, lw = lineW(h), pw = postW(w, h), fh = hh - yT;
    var R = rnd(seed * 2654435761 + 17), i;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // outline (fat stroke under the fill) + front
    bodyPath(ctx, w, h);
    ctx.lineWidth = lw * 2; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.fillStyle = C.front; ctx.fill();
    ctx.clip();
    // planks: grooves between the 3 boards (dark line + light lip below)
    var ph = fh / 3, gw = Math.max(1.2, lw * 0.42);
    for (i = 1; i < 3; i++) {
      var gy = yT + ph * i;
      ctx.strokeStyle = rgba(C.groove, C.colour ? 0.6 : 0.75); ctx.lineWidth = gw;
      ctx.beginPath(); ctx.moveTo(-hw, gy); ctx.lineTo(hw, gy); ctx.stroke();
      ctx.strokeStyle = rgba(C.hl, 0.55); ctx.lineWidth = Math.max(0.8, gw * 0.6);
      ctx.beginPath(); ctx.moveTo(-hw, gy + gw * 0.95); ctx.lineTo(hw, gy + gw * 0.95); ctx.stroke();
    }
    // grain: two soft wavy lines per plank, varied by seed; one knot
    ctx.strokeStyle = rgba(C.grain, C.colour ? 0.75 : 0.95); ctx.lineWidth = Math.max(0.9, h * 0.013);
    var ix0 = -hw + pw, ix1 = hw - pw, iw = ix1 - ix0;
    for (i = 0; i < 3; i++) {
      for (var k = 0; k < 2; k++) {
        var gx0 = ix0 + iw * (k ? 0.45 + R() * 0.2 : R() * 0.15), len = iw * (0.32 + R() * 0.25);
        var gyy = yT + ph * i + ph * (0.3 + 0.4 * R());
        grainLine(ctx, gx0, Math.min(ix1 + 2, gx0 + len), gyy, ph * 0.09, (seed + i + k) % 2);
      }
    }
    var kp = seed % 3, kx = (seed & 1 ? -1 : 1) * iw * (0.3 + 0.08 * ((seed >> 2) % 3)), ky = yT + ph * (kp + 0.5);
    ctx.save(); ctx.translate(kx, ky);
    ctx.fillStyle = rgba(C.grain, C.colour ? 0.55 : 0.9);
    ctx.beginPath(); ctx.ellipse(0, 0, ph * 0.2, ph * 0.12, 0, 0, PI2); ctx.fill();
    ctx.strokeStyle = rgba(C.groove, 0.35); ctx.lineWidth = Math.max(0.8, h * 0.01);
    ctx.beginPath(); ctx.ellipse(0, 0, ph * 0.2, ph * 0.12, 0, 0, PI2); ctx.stroke();
    ctx.strokeStyle = rgba(C.grain, C.colour ? 0.7 : 0.95); ctx.lineWidth = Math.max(0.9, h * 0.012);
    ctx.beginPath(); ctx.ellipse(0, 0, ph * 0.36, ph * 0.24, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.restore();
    // corner posts (slightly darker frame) with a vertical grain line and an inner edge
    ctx.fillStyle = C.post;
    ctx.fillRect(-hw - 4, yT, pw + 4, fh + 4); ctx.fillRect(hw - pw, yT, pw + 4, fh + 4);
    ctx.strokeStyle = rgba(C.groove, 0.6); ctx.lineWidth = gw;
    ctx.beginPath(); ctx.moveTo(-hw + pw, yT); ctx.lineTo(-hw + pw, hh + 2); ctx.moveTo(hw - pw, yT); ctx.lineTo(hw - pw, hh + 2); ctx.stroke();
    ctx.strokeStyle = rgba(C.hl, 0.5); ctx.lineWidth = Math.max(0.8, gw * 0.6);
    ctx.beginPath(); ctx.moveTo(-hw + pw + gw, yT); ctx.lineTo(-hw + pw + gw, hh + 2); ctx.moveTo(hw - pw + gw, yT); ctx.lineTo(hw - pw + gw, hh + 2); ctx.stroke();
    ctx.strokeStyle = rgba(C.grain, C.colour ? 0.6 : 0.9); ctx.lineWidth = Math.max(0.8, h * 0.011);
    ctx.beginPath(); ctx.moveTo(-hw + pw * 0.45, yT + fh * 0.3); ctx.lineTo(-hw + pw * 0.5, yT + fh * 0.62);
    ctx.moveTo(hw - pw * 0.5, yT + fh * 0.4); ctx.lineTo(hw - pw * 0.45, yT + fh * 0.72); ctx.stroke();
    // cel shade: a darker strip along the bottom + the right post
    ctx.fillStyle = rgba(C.shade, 0.75);
    ctx.fillRect(-hw - 4, hh - 0.085 * h, w + 8, 0.085 * h + 4);
    ctx.fillStyle = rgba(C.shade, 0.45);
    ctx.fillRect(hw - pw * 0.55, yT, pw, fh + 4);
    // top face: lighter band + the edge line where it meets the front
    ctx.fillStyle = C.top;
    ctx.fillRect(-hw - 4, -hh - 4, w + 8, TOP * h + 4);
    ctx.strokeStyle = rgba(C.grain, C.colour ? 0.45 : 0.7); ctx.lineWidth = Math.max(0.8, h * 0.01);
    ctx.beginPath(); ctx.moveTo(-hw + pw * 1.6, -hh + TOP * h * 0.55); ctx.lineTo(-hw + w * 0.42, -hh + TOP * h * 0.55);
    ctx.moveTo(hw - w * 0.36, -hh + TOP * h * 0.5); ctx.lineTo(hw - pw * 1.3, -hh + TOP * h * 0.5); ctx.stroke();
    ctx.strokeStyle = rgba(C.line, 0.85); ctx.lineWidth = Math.max(1.2, lw * 0.5);
    ctx.beginPath(); ctx.moveTo(-hw, yT); ctx.lineTo(hw, yT); ctx.stroke();
    // gloss: a streak on the top face + a soft highlight upper-left of the front
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-hw + 0.24 * w, -hh + TOP * h * 0.42, 0.12 * w, 0.02 * h, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (C.colour ? 0.2 : 0.28) + ')';
    ctx.beginPath(); ctx.ellipse(-hw + pw * 0.5, yT + fh * 0.32, pw * 0.22, fh * 0.2, 0, 0, PI2); ctx.fill();
    // 4 nails on the posts
    var nr = Math.max(1.4, 0.03 * h), ny0 = yT + fh * 0.2, ny1 = hh - fh * 0.24, nx = hw - pw * 0.5;
    nail(ctx, -nx, ny0, nr); nail(ctx, nx, ny0, nr); nail(ctx, -nx, ny1, nr); nail(ctx, nx, ny1, nr);
    ctx.restore();
    // crisp outer outline on top
    ctx.save(); bodyPath(ctx, w, h); ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = C.line; ctx.stroke(); ctx.restore();
  }

  // the cream label panel; returns its rect
  function labelRect(w, h, wide) {
    var yT = -h / 2 + TOP * h, fh = h / 2 - yT, pw = postW(w, h);
    var lw2 = wide ? Math.min(w - 2 * pw - 0.04 * w, 0.88 * w) : 0.7 * w, lh2 = 0.76 * fh;
    return { x: -lw2 / 2, y: yT + (fh - lh2) / 2, w: lw2, h: lh2, cy: yT + fh / 2 };
  }
  function drawLabelPanel(ctx, w, h, wide) {
    var r = labelRect(w, h, wide), rr = 0.11 * h, lw = Math.max(1.2, lineW(h) * 0.5);
    ctx.save();
    ctx.fillStyle = 'rgba(90,58,30,0.22)';
    roundRect(ctx, r.x + 0.01 * h, r.y + 0.025 * h, r.w, r.h, rr); ctx.fill();
    roundRect(ctx, r.x, r.y, r.w, r.h, rr);
    ctx.fillStyle = LABEL.fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = LABEL.shade; ctx.fillRect(r.x, r.y + r.h - 0.06 * h, r.w, 0.08 * h);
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

  // ---------------------------------------------------------------- eggs
  var DICE = {
    1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]
  };
  function eggPath(ctx, x, y, rx, ry) {
    ctx.beginPath();
    ctx.moveTo(x, y - ry);
    ctx.bezierCurveTo(x + rx * 0.72, y - ry, x + rx, y - ry * 0.1, x + rx, y + ry * 0.28);
    ctx.bezierCurveTo(x + rx, y + ry * 0.76, x + rx * 0.56, y + ry, x, y + ry);
    ctx.bezierCurveTo(x - rx * 0.56, y + ry, x - rx, y + ry * 0.76, x - rx, y + ry * 0.28);
    ctx.bezierCurveTo(x - rx, y - ry * 0.1, x - rx * 0.72, y - ry, x, y - ry);
    ctx.closePath();
  }
  // a little egg; r ≈ its half-height
  function eggDot(ctx, x, y, r, shadow) {
    var rx = r * 0.8, ry = r;
    if (shadow !== 0) { ctx.fillStyle = 'rgba(90,58,30,0.22)'; eggPath(ctx, x + r * 0.12, y + r * 0.2, rx * 1.02, ry * 1.0); ctx.fill(); }
    eggPath(ctx, x, y, rx, ry);
    ctx.fillStyle = EGG.fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = EGG.shade; ctx.beginPath(); ctx.ellipse(x + rx * 0.45, y + ry * 0.5, rx * 0.95, ry * 0.75, -0.4, 0, PI2); ctx.fill();
    ctx.fillStyle = EGG.fill; ctx.beginPath(); ctx.ellipse(x - rx * 0.12, y - ry * 0.08, rx * 0.8, ry * 0.8, 0, 0, PI2); ctx.fill();
    ctx.restore();
    eggPath(ctx, x, y, rx, ry);
    ctx.lineWidth = Math.max(1.1, r * 0.2); ctx.strokeStyle = EGG.rim; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(x - rx * 0.36, y - ry * 0.4, rx * 0.2, ry * 0.15, -0.6, 0, PI2); ctx.fill();
  }
  // n 1–6: dice layout (6 = two rows of 3); 7–10: ten-frame (5 on top, the rest below)
  function drawEggs(ctx, n, LH, cx, cy, scale) {
    n = Math.max(1, Math.min(10, n | 0)); scale = scale || 1;
    var i, r, d;
    if (n <= 6) {
      r = (n <= 3 ? 0.15 : n <= 5 ? 0.125 : 0.11) * LH * scale;
      var dx = (n === 6 ? 0.25 : n <= 3 ? 0.28 : 0.26) * LH * scale, dy = (n === 6 ? 0.145 : 0.16) * LH * scale;
      for (i = 0; i < DICE[n].length; i++) eggDot(ctx, cx + DICE[n][i][0] * dx, cy + DICE[n][i][1] * dy, r);
      return;
    }
    r = 0.1 * LH * scale; d = 0.205 * LH * scale;
    var dyy = 0.14 * LH * scale;
    for (i = 0; i < 5; i++) eggDot(ctx, cx + (i - 2) * d, cy - dyy, r);
    for (i = 0; i < n - 5; i++) eggDot(ctx, cx + (i - 2) * d, cy + dyy, r);
  }
  // small counting eggs beside a numeral: 1–3 in one row, 4–10 in two rows (top row gets the extra one)
  function drawEggGrid(ctx, n, LH, cx, cy, maxW) {
    n = Math.max(0, Math.min(10, n | 0)); if (!n) return;
    var rows = n > 3 ? 2 : 1, cols = Math.ceil(n / rows);
    var gap = Math.min(0.2 * LH, maxW / Math.max(cols, 2)), r = Math.min(rows > 1 ? 0.098 * LH : 0.14 * LH, gap * 0.5);
    for (var k = 0; k < rows; k++) {
      var cnt = rows > 1 ? (k ? n - cols : cols) : n, y = cy + (rows > 1 ? (k - 0.5) * Math.max(0.235 * LH, r * 2.3) : 0);
      for (var i = 0; i < cnt; i++) eggDot(ctx, cx + (i - (cnt - 1) / 2) * gap, y, r);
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
    drawCrate(ctx, LW, LH, C, seed);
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
        drawEggs(ctx, b.n != null ? b.n : +b.value, LH, 0, cy);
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
          drawEggGrid(ctx, nn, LH, (a0 + a1) / 2, cy, a1 - a0);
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
        // pairs icon: even = 2 pairs, odd = 2 pairs + 1 alone
        var odd = (b.value === 'odd'), r = 0.09 * LH, g = 0.23 * LH, cols = odd ? 3 : 2, x0 = -(cols - 1) / 2 * 0.28 * LH;
        for (var p = 0; p < cols; p++) for (var q = 0; q < 2; q++) if (!(odd && p === 2 && q === 1)) eggDot(ctx, x0 + p * 0.28 * LH, cy + (q - 0.5) * g, r);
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

  // ---------------------------------------------------------------- sunflower → butterfly
  var SUN = { petal: '#F7D774', petalLine: '#C99A3A', petalDim: '#E9D9A6', disc: '#8A5A2E', discLine: '#5E3A1C', seed: '#6B421F',
    stem: '#7FB069', stemLine: '#4F7F3E', bud: '#9CC67E' };
  // visual QA P2-4: the sunflower's own yellow (the child sees the flower BECOME the butterfly), a dark outline, a dark body
  var FLY = { wing: '#F7D774', wing2: '#F2B544', line: '#8A5A2E', spot: '#FFF6D8', body: '#4A3226' };
  function sparkle(ctx, x, y, s, a) {
    if (a <= 0.01) return;
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
  }
  function easeOutBack(v) { v = clamp01(v); var k = 2.2, u = v - 1; return 1 + (k + 1) * u * u * u + k * u * u; }

  function drawStem(ctx, h, cy, R) {
    var sw = Math.max(1.5, h * 0.055);
    ctx.lineCap = 'round';
    ctx.strokeStyle = SUN.stemLine; ctx.lineWidth = sw + Math.max(1.2, h * 0.03);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(h * 0.03, cy * 0.5, 0, cy + R * 0.3); ctx.stroke();
    ctx.strokeStyle = SUN.stem; ctx.lineWidth = sw;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(h * 0.03, cy * 0.5, 0, cy + R * 0.3); ctx.stroke();
    // a leaf
    ctx.save(); ctx.translate(h * 0.02, -h * 0.08); ctx.rotate(-0.5);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(h * 0.09, -h * 0.07, h * 0.19, 0); ctx.quadraticCurveTo(h * 0.09, h * 0.06, 0, 0);
    ctx.fillStyle = SUN.stem; ctx.fill(); ctx.lineWidth = Math.max(1, h * 0.02); ctx.strokeStyle = SUN.stemLine; ctx.stroke();
    ctx.restore();
  }

  function drawSunHead(ctx, x, y, R, open, lit, scale, t) {
    if (scale <= 0.01) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    var n = 12, i, lwp = Math.max(1, R * 0.09);
    var petal = mix(SUN.petalDim, SUN.petal, lit);
    if (open < 0.999) {                                        // the green bud behind the petals
      ctx.fillStyle = SUN.bud; ctx.strokeStyle = SUN.stemLine; ctx.lineWidth = lwp;
      ctx.beginPath(); ctx.arc(0, R * 0.1, R * 0.58 * (1 - open * 0.4), 0, PI2); ctx.fill(); ctx.stroke();
    }
    var pl = R * (0.42 + 0.62 * open), pw = R * (0.2 + 0.08 * open), base = R * 0.3 * (0.4 + 0.6 * open);
    for (var pass = 0; pass < 2; pass++) for (i = 0; i < n; i++) {
      var a = i / n * PI2 + (i % 2 ? 0.08 : 0) + (1 - open) * 0.3;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(base + pl * 0.5, 0, pl * 0.55, pw, 0, 0, PI2);
      if (pass === 0) { ctx.lineWidth = lwp * 2; ctx.strokeStyle = SUN.petalLine; ctx.stroke(); }
      else { ctx.fillStyle = petal; ctx.fill(); }
      ctx.restore();
    }
    if (open < 0.6) {                                           // sepals closing over the bud
      ctx.fillStyle = SUN.stem; ctx.strokeStyle = SUN.stemLine; ctx.lineWidth = lwp;
      for (i = -1; i <= 1; i++) {
        ctx.save(); ctx.rotate(i * 0.7); ctx.globalAlpha *= clamp01(1 - open / 0.6);
        ctx.beginPath(); ctx.ellipse(0, R * 0.34, R * 0.2, R * 0.42, 0, 0, PI2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    // disc with seeds + a tiny smile when lit
    var dr = R * (0.36 + 0.12 * open);
    ctx.fillStyle = SUN.disc; ctx.strokeStyle = SUN.discLine; ctx.lineWidth = lwp;
    ctx.beginPath(); ctx.arc(0, 0, dr, 0, PI2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = SUN.seed;
    for (i = 0; i < 7; i++) { var sa = i * 2.4, sr = dr * 0.55 * Math.sqrt((i + 0.5) / 7); ctx.beginPath(); ctx.arc(Math.cos(sa) * sr, Math.sin(sa) * sr, dr * 0.1, 0, PI2); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,240,200,0.35)'; ctx.beginPath(); ctx.ellipse(-dr * 0.35, -dr * 0.38, dr * 0.32, dr * 0.2, -0.6, 0, PI2); ctx.fill();
    if (lit > 0.4 && R * scale > 6) {
      ctx.strokeStyle = 'rgba(255,236,190,' + ((lit - 0.4) / 0.6).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, dr * 0.16); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, dr * 0.05, dr * 0.42, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
    }
    ctx.restore();
    void t;
  }

  function drawButterfly(ctx, x, y, R, k, t) {
    if (k <= 0.01) return;
    var flap = 0.3 + 0.7 * Math.abs(Math.cos(t * 11)), s = R * 1.05 * 1.6 * k, lw = Math.max(2, s * 0.08);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2.3) * 0.15);
    for (var side = -1; side <= 1; side += 2) {
      ctx.save(); ctx.scale(side * flap, 1);
      // upper wing
      ctx.beginPath(); ctx.moveTo(0, -s * 0.05);
      ctx.bezierCurveTo(s * 0.4, -s * 1.05, s * 1.25, -s * 0.85, s * 1.0, -s * 0.05); ctx.quadraticCurveTo(s * 0.5, s * 0.1, 0, -s * 0.05);
      ctx.fillStyle = FLY.wing; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = FLY.line; ctx.stroke();
      ctx.fillStyle = FLY.spot; ctx.beginPath(); ctx.arc(s * 0.62, -s * 0.42, s * 0.16, 0, PI2); ctx.fill();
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
    var stemA = clamp01(1 - out / 0.45);
    if (stemA > 0.01) { ctx.save(); ctx.globalAlpha *= stemA; drawStem(ctx, h, cy, R); ctx.restore(); }
    // warm glow halo
    var gl = lit * (1 - morph * 0.7) * fade, tw = 0.88 + 0.12 * Math.sin(t * 6.3);
    if (gl > 0.01 && ctx.createRadialGradient) {
      var gr = R * 2.6 * tw, grd = ctx.createRadialGradient(hx, hy, R * 0.4, hx, hy, gr);
      grd.addColorStop(0, 'rgba(255,246,200,' + (0.75 * gl).toFixed(3) + ')');
      grd.addColorStop(0.55, 'rgba(255,226,140,' + (0.3 * gl).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(255,226,140,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(hx, hy, gr, 0, PI2); ctx.fill();
    }
    if (fade > 0.01) {
      ctx.save(); ctx.globalAlpha *= fade;
      if (morph < 0.99) { ctx.save(); ctx.globalAlpha *= 1 - morph; drawSunHead(ctx, hx, hy, R, open, lit, 1 - 0.6 * morph, t); ctx.restore(); }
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

  // ---------------------------------------------------------------- plate: a low wooden pallet
  function drawPlate(ctx, w, h) {
    var hw = w / 2, lw = Math.max(2, h * 0.08), deck = h * 0.34, foot0 = deck, foot1 = h * 0.76, bot = h;
    var WOOD = '#DDB57E', WTOP = '#EED3A4', LINE = '#8E6434', SHADE = '#C29A62', GAP = '#5E4028', GR = '#C9A06A';
    ctx.save(); ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(60,70,30,0.18)';                                          // soft shadow on the grass
    ctx.beginPath(); ctx.ellipse(0, bot + h * 0.05, hw * 1.02, h * 0.18, 0, 0, PI2); ctx.fill();
    // dark gap behind the feet
    ctx.fillStyle = GAP; ctx.fillRect(-hw + lw, foot0, w - 2 * lw, foot1 - foot0);
    // three feet blocks
    var fw = w * 0.17;
    [-hw + fw / 2 + lw * 0.2, 0, hw - fw / 2 - lw * 0.2].forEach(function (fx) {
      roundRect(ctx, fx - fw / 2, foot0 - 1, fw, foot1 - foot0 + 2, h * 0.04);
      ctx.fillStyle = SHADE; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = LINE; ctx.stroke();
      ctx.fillStyle = rgba('#FFFFFF', 0.18); ctx.fillRect(fx - fw / 2 + lw * 0.5, foot0 + lw * 0.4, fw * 0.25, foot1 - foot0 - lw);
    });
    // bottom board
    roundRect(ctx, -hw, foot1, w, bot - foot1, h * 0.06);
    ctx.fillStyle = SHADE; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = LINE; ctx.stroke();
    // top deck board (front edge) with slat seams, grain and nails
    roundRect(ctx, -hw, 0, w, deck, h * 0.08);
    ctx.fillStyle = WOOD; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = WTOP; ctx.fillRect(-hw, 0, w, deck * 0.28);
    ctx.strokeStyle = rgba(LINE, 0.55); ctx.lineWidth = Math.max(1, lw * 0.5);
    for (var i = 1; i < 5; i++) { var sx = -hw + w * i / 5; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, deck); ctx.stroke(); }
    ctx.strokeStyle = rgba(GR, 0.9); ctx.lineWidth = Math.max(0.8, h * 0.035);
    for (i = 0; i < 5; i++) { var gx = -hw + w * (i + 0.2) / 5; grainLine(ctx, gx, gx + w * 0.11, deck * 0.62, deck * 0.08, i % 2); }
    ctx.restore();
    roundRect(ctx, -hw, 0, w, deck, h * 0.08);
    ctx.lineWidth = lw; ctx.strokeStyle = LINE; ctx.stroke();
    var nr = Math.max(1.2, h * 0.055);
    for (i = 0; i < 5; i++) nail(ctx, -hw + w * (i + 0.5) / 5, deck * 0.58, nr);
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

  // ---------------------------------------------------------------- the barn-hoist hook
  var HOOK = { reach: 66, bottom: 72, width: 30 };                 // px at s = 1 (LH 99)
  var IRON = { fill: '#8A909A', dark: '#4E535C', hl: '#D3D7DE' };
  var BLOCKW = { fill: '#B98552', dark: '#6E4A26', hl: '#DDB17E' };
  function drawHook(ctx, s, open) {
    s = s || 1; open = clamp01(open || 0);
    ctx.save(); ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var OL = 2.4;
    // shackle (rope end at the origin)
    ctx.lineWidth = 4 + OL * 2; ctx.strokeStyle = IRON.dark;
    ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(-5, 4); ctx.arc(0, 4, 5, Math.PI, 0); ctx.lineTo(5, 10); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = IRON.fill; ctx.stroke();
    // pulley block: wooden cheek with an iron strap and the sheave wheel
    roundRect(ctx, -13, 9, 26, 28, 7);
    ctx.fillStyle = BLOCKW.fill; ctx.fill(); ctx.lineWidth = OL; ctx.strokeStyle = BLOCKW.dark; ctx.stroke();
    ctx.save(); roundRect(ctx, -13, 9, 26, 28, 7); ctx.clip();
    ctx.fillStyle = rgba(BLOCKW.hl, 0.6); ctx.fillRect(-13, 9, 6, 28);
    ctx.fillStyle = rgba(BLOCKW.dark, 0.25); ctx.fillRect(7, 9, 6, 28);
    ctx.restore();
    ctx.fillStyle = IRON.fill; ctx.strokeStyle = IRON.dark; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.rect(-14, 12, 28, 3.5); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(-14, 31, 28, 3.5); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 23, 7.5, 0, PI2); ctx.fillStyle = IRON.fill; ctx.fill(); ctx.lineWidth = OL; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 23, 4.6, 0, PI2); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(IRON.dark, 0.7); ctx.stroke();
    ctx.fillStyle = IRON.dark; ctx.beginPath(); ctx.arc(0, 23, 1.9, 0, PI2); ctx.fill();
    ctx.fillStyle = IRON.hl; ctx.beginPath(); ctx.arc(-2.6, 20.2, 1.4, 0, PI2); ctx.fill();
    // swivel eye
    ctx.lineWidth = 3.4 + OL * 2; ctx.strokeStyle = IRON.dark;
    ctx.beginPath(); ctx.ellipse(0, 41, 3.6, 4.4, 0, 0, PI2); ctx.stroke();
    ctx.lineWidth = 3.4; ctx.strokeStyle = IRON.fill; ctx.stroke();
    // the hook: tilts open about the swivel (the bowl swings down-right to let go)
    ctx.save(); ctx.translate(0, 44); ctx.rotate(open * 0.55);
    var hookP = function () { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 16); ctx.arc(9, 16, 9, Math.PI, 0, true); ctx.lineTo(18, 10); };
    hookP(); ctx.lineWidth = 6 + OL * 2; ctx.strokeStyle = IRON.dark; ctx.stroke();
    hookP(); ctx.lineWidth = 6; ctx.strokeStyle = IRON.fill; ctx.stroke();
    ctx.fillStyle = IRON.fill; ctx.strokeStyle = IRON.dark; ctx.lineWidth = OL * 0.8;   // pointed tip
    ctx.beginPath(); ctx.moveTo(14.5, 11); ctx.lineTo(18, 4.5); ctx.lineTo(21.5, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = IRON.hl; ctx.lineWidth = 1.6;                                        // shine
    ctx.beginPath(); ctx.moveTo(-1.2, 3); ctx.lineTo(-1.2, 14); ctx.arc(9, 16, 10.2, Math.PI, Math.PI * 0.72, true); ctx.stroke();
    // spring latch: closed = bridging shank → tip; open = swung down inside the bowl
    var la = open * 1.15, lx = Math.cos(-0.33 + la) * 18, ly = Math.sin(-0.33 + la) * 18;
    ctx.strokeStyle = IRON.dark; ctx.lineWidth = 2.6 + OL;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(lx, 6 + ly + 4.5); ctx.stroke();
    ctx.strokeStyle = '#B9BEC6'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = IRON.dark; ctx.beginPath(); ctx.arc(0, 6, 2, 0, PI2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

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
    ctx.fillStyle = '#B6A7C9'; ctx.strokeStyle = '#8A7AA3'; ctx.lineWidth = s * 0.04;          // Mimo's lilac overall cuff
    ctx.beginPath(); rr(-s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  OT.BlockArt = {
    drawBlock: drawBlock, drawGhostHand: drawGhostHand, drawFlower: drawFlower, drawFlame: drawFlame, drawPlate: drawPlate,
    drawSprinkle: drawSprinkle, drawBubble: drawBubble, drawGlow: drawGlow, drawHook: drawHook,
    drawLeafPad: drawPlate,
    get COLORS() { return palette(); },
    faceRect: faceRect, blockScale: blockScale, layerSize: layerSize, shapePath: shapePath, bodyPath: bodyPath,
    clearCache: function () { cache = {}; cacheN = 0; },
    PINE: PINE, LABEL: LABEL, EGG: EGG, HOOK: HOOK, SAND: SAND, VANILLA: VANILLA, INK: INK, FONT: FONT, SMALL: SMALL, TOP: TOP, RAD: RAD, _mix: mix
  };
})(typeof window !== 'undefined' ? (window.OT = window.OT || {}) : (globalThis.OT = globalThis.OT || {}));
