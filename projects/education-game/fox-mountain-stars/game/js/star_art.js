/* Kiko's Star Camp — KS.StarArt (character artist B), DESIGN §0 / §3 / §4.2. Everything is drawn by code on a 2D canvas.
 * Node-safe at load (no DOM is touched until something is drawn). Deterministic: every sparkle comes from a seed (+ opt.time).
 *
 * Coordinates: drawDot / drawChalkLine / drawLiveLine / drawReveal / drawDust draw in the CURRENT transform — render calls
 * them with the board transform (origin = picture top-left, 1 unit = 1 picture px of the 600 × 400 box). drawBoard works in
 * whatever space `box` is given in (screen px). drawChalk (Glim) draws at the current transform too (size from opt.len).
 *
 *   drawBoard(ctx, box, opt)   box = {x, y, w, h, frame?} = layout.canvas (the inner star-map area) + frame thickness
 *       (default clamp(0.06·min(w, h), 14, 34)). Draws the STAR MAP: a deep-indigo felt banner (felt grain + faint specks),
 *       a hand-stitched cream running-stitch border, a wooden dowel along the top and the bottom with round end knobs, two
 *       rope loops tying the top dowel to two wooden poles staked into the meadow down to opt.groundY (each with a guy rope
 *       and a little peg) and a small camp lantern hanging on each pole. opt {groundY, night 0..1 (lanterns lit + a warm glow
 *       on the banner), wipe 0..1 (a soft shimmer band sweeping left → right; also see drawWipe), glow 0..1 (hint rim), time}
 *   drawWipe(ctx, box, u, opt)  the shimmer band alone (with the old stars twinkling out), drawn ON TOP of the old picture /
 *       lines during a wipe; wipeEdge(box, u) → the screen x of the band's trailing edge (left of it the map is clean).
 *   drawDot(ctx, x, y, label, state, opt)   a star-button: disc r DOT_R 34, a pale-cream rim with 5 tiny ray points
 *       label {kind 'plain'|'color'|'shape'|'number'|'letter'|'animal'|'sum', value, color?, size? 'big'|'small', pips?,
 *              a?, b?, op?}  (null → plain)
 *       state 'future'|'active'|'decoy'|'done'|'pen'|'gone'   (done = a small cream 4-point twinkle star, pen = a brighter
 *              one with a pulsing soft ring, pick-mode future = a tiny faint star)
 *       opt {mode 'seq'|'pick' (future dots: seq → full dot at 0.85 alpha, otherwise a faint speck), pop 0..1.1, jig
 *            (signed scale offset), glow 0..1, alpha, time (s: twinkle, pen ring pulse, glow pulse), seed}
 *   drawChalkLine(ctx, x0, y0, x1, y1, t, opt)   the STAR-THREAD: outer glow, mid, cream core + 3–5 tiny 4-point sparkles
 *       placed from opt.seed, twinkling with opt.time. opt {seed, width (9 = the mid stroke), alpha (1), time}; t 0..1 grows
 *       from A toward B (a bright star tip rides the end while it grows).
 *   drawLiveLine(ctx, x0, y0, x1, y1, opt)       the finger's thread: the same at 0.8 alpha + a dotted tail + a sparkle tip.
 *   drawChalk(ctx, x, y, angle, opt)  GLIM THE FIREFLY: her glowing tail light is AT (x, y); angle 0 = her body runs up-right
 *       from the tail (radians, clockwise +); she never turns upside down; wings flutter with opt.time. opt {press 0..1
 *       (squash), len (64 → Glim ≈ 40 px long), time, shadow (true: the soft glow pool)}
 *   drawReveal(ctx, pic, st, u, opt)  the full-colour picture blooming in: a soft diagonal wipe (top-left → bottom-right)
 *       with a star-sparkle edge; uses KS.PaintArt.drawPicture(ctx, pic, st, opt) (opt.chalkRim defaults to true = the soft
 *       cream rim). u ≥ 1 just draws the picture. opt {time, alpha, chalkRim, under}
 *   drawDust(ctx, x, y, r, alpha)  a little puff of 4–6 gold-cream star sparkles (cached sprite; cheap enough for particles).
 *   Constants: DOT_R 34, LINE_W 9, CHALK (thread core cream), BOARD (felt indigo), RIM, STITCH, FONT. clearCache().
 */
(function (KS) {
  'use strict';

  var TAU = Math.PI * 2;
  var CHALK = '#FFF8E4', BOARD = '#28305C', BOARD_LT = '#323B6C', BOARD_DK = '#1E2448';
  var RIM = '#FFF6DC', STITCH = '#EDE3C8', CREAM = '#FFF6DC', SLATE = '#3A4372', GOLD = '#FFE7A3';
  var WOOD = { base: '#B9824F', dark: '#8C5A30', light: '#D9A574', line: '#6E4424' };
  var ROPE = { base: '#D8C49A', dark: '#A88F62' };
  var STICKS = [CHALK, '#F5C6D6', '#F6E7A1'];   // kept for API compatibility (no chalk tray on the star map)
  var DOT_R = 34, LINE_W = 9;
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, system-ui, sans-serif';
  var FALLBACK = {
    red: ['#E84A4A', '#A8282E', '#F7A0A0'], blue: ['#3C8DE8', '#1F5BA8', '#A6CCF5'], yellow: ['#FFD23F', '#C99A12', '#FFEB9C'],
    green: ['#4CC26B', '#2A8343', '#A8E6B8'], orange: ['#FF9A2E', '#C4650C', '#FFCB8E'], purple: ['#8E44AD', '#6840A8', '#D2BDF3'],
    pink: ['#FF8FC0', '#C9558A', '#FFCCE2']
  };

  // ---------------------------------------------------------------- helpers
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function pal(c) {
    if (!c) return null;
    if (KS.PALETTE && KS.PALETTE[c] && KS.PALETTE[c].base) return KS.PALETTE[c];
    if (KS.PaintArt && KS.PaintArt.pal) { var p = KS.PaintArt.pal(c); if (p) return p; }
    var f = FALLBACK[c]; if (f) return { base: f[0], dark: f[1], light: f[2] };
    return /^#[0-9A-Fa-f]{6}$/.test(String(c)) ? { base: c, dark: c, light: c } : null;
  }
  function hashStr(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {   // mulberry32 from any seed (number or string)
    var a = (typeof seed === 'number' ? (seed * 2654435761) >>> 0 : hashStr(seed)) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hasDOM() { return typeof document !== 'undefined' && !!document.createElement; }
  function makeCanvas(w, h) {
    if (!hasDOM()) return null;
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function scaleOf(ctx) {   // current transform's uniform scale (device px per unit)
    if (ctx.getTransform) { var m = ctx.getTransform(); return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1; }
    return 1;
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
  }
  function backOut(v) { v = Math.max(0, v); if (v >= 1) return v; var c = 1.7; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); }
  /** A 4-point twinkle star path (long rays r, waist r·k) around (x, y), rotated a. */
  function star4(ctx, x, y, r, k, a) {
    k = k == null ? 0.3 : k; a = a || 0;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var an = a + i * Math.PI / 4, q = i % 2 ? r * k : r;
      if (i) ctx.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); else ctx.moveTo(x + Math.cos(an) * q, y + Math.sin(an) * q);
    }
    ctx.closePath();
  }
  /** A soft round glow (radial gradient) of colour `c` at alpha a. */
  function glowAt(ctx, x, y, r, c, a) {
    if (!(a > 0) || !(r > 0)) return;
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a)); g.addColorStop(0.45, rgba(c, a * 0.45)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  /** A twinkle sparkle: a glow, a 4-point star and a white heart. */
  function sparkle(ctx, x, y, r, a, rot, col) {
    if (!(a > 0) || !(r > 0)) return;
    glowAt(ctx, x, y, r * 1.5, col || GOLD, 0.45 * a);
    ctx.fillStyle = rgba(col || CREAM, 0.95 * a); star4(ctx, x, y, r, 0.26, rot || 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (a).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, r * 0.2), 0, TAU); ctx.fill();
  }

  // small caches
  var dotCache = {}, dotN = 0, boardCache = null, dustSprite = null, revealCache = null;
  function clearCache() { dotCache = {}; dotN = 0; boardCache = null; dustSprite = null; revealCache = null; }

  // ================================================================ felt helpers
  /** Felt speckles over a disc of radius r (lighter + darker fibres). */
  function feltDisc(ctx, r, n, seed, light, dark) {
    var R = rng('felt' + seed);
    for (var i = 0; i < n; i++) {
      var a = R() * TAU, d = Math.sqrt(R()) * r, s = 0.8 + R() * 1.3, lt = R() < 0.6;
      ctx.fillStyle = lt ? light : dark;
      ctx.save(); ctx.translate(Math.cos(a) * d, Math.sin(a) * d); ctx.rotate(R() * Math.PI);
      ctx.fillRect(-s, -0.45, s * 2, 0.9); ctx.restore();
    }
  }
  function starText(ctx, txt, x, y, size, color) {
    ctx.font = '800 ' + Math.round(size) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = 'rgba(20,24,56,0.55)'; ctx.strokeText(txt, x, y + size * 0.03);
    ctx.lineWidth = Math.max(2, size * 0.06); ctx.strokeStyle = rgba(color || CREAM, 0.9); ctx.strokeText(txt, x, y);
    ctx.fillStyle = color || CREAM; ctx.fillText(txt, x, y);
  }

  // ================================================================ DOTS (star buttons)
  function labelKey(l) {
    if (!l) return 'plain';
    return [l.kind, l.value, l.color || '', l.size || '', l.pips ? 1 : 0, l.a, l.b, l.op].join('|');
  }
  function sizeK(l) { return !l ? 1 : l.size === 'big' ? 1.16 : l.size === 'small' ? 0.82 : 1; }   // small ≥ 16 CSS px radius on iPhone

  /** The 5 tiny ray points around a star-button of radius R0 (rim width w). */
  function rays(ctx, R0, w, col, a) {
    ctx.fillStyle = rgba(col, a);
    for (var i = 0; i < 5; i++) {
      var an = -Math.PI / 2 + i * TAU / 5, c = Math.cos(an), s = Math.sin(an), nx = -s, ny = c;
      var r0 = R0 + w * 0.2, r1 = R0 + w * 0.55 + R0 * 0.2, hw = R0 * 0.085;
      ctx.beginPath();
      ctx.moveTo(c * r0 + nx * hw, s * r0 + ny * hw);
      ctx.quadraticCurveTo(c * (r0 + (r1 - r0) * 0.55) + nx * hw * 0.35, s * (r0 + (r1 - r0) * 0.55) + ny * hw * 0.35, c * r1, s * r1);
      ctx.quadraticCurveTo(c * (r0 + (r1 - r0) * 0.55) - nx * hw * 0.35, s * (r0 + (r1 - r0) * 0.55) - ny * hw * 0.35, c * r0 - nx * hw, s * r0 - ny * hw);
      ctx.closePath(); ctx.fill();
    }
  }
  /** The full star-button (disc + rim + rays + label), drawn centred on the origin at radius R0. */
  function paintFullDot(ctx, label, R0, seed) {
    var l = label || { kind: 'plain' }, kind = l.kind || 'plain', c, rimW = 5 * R0 / DOT_R, s = R0 / DOT_R;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // a soft warm halo so the button lifts off the indigo felt, and a little drop shadow
    glowAt(ctx, 0, 0, R0 * 1.55, '#FFF1C4', 0.16);
    ctx.fillStyle = 'rgba(10,12,36,0.35)'; ctx.beginPath(); ctx.arc(0, R0 * 0.1, R0 + rimW * 0.6, 0, TAU); ctx.fill();
    rays(ctx, R0, rimW, RIM, 0.95);
    // inner fill
    var fill = SLATE;
    if (kind === 'color') { c = pal(l.value) || pal('red'); fill = c.base; }
    else if (kind === 'shape') fill = BOARD_DK;
    else if (kind === 'plain') fill = CREAM;
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.fill();
    if (kind === 'color') {   // felt pigment: a lighter top-left bloom, a darker lower edge, felt fibres of both
      var g = ctx.createRadialGradient(-R0 * 0.35, -R0 * 0.4, R0 * 0.05, 0, 0, R0);
      var darkHue = l.value === 'purple' || l.value === 'blue' || l.value === 'red' || l.value === 'green';
      g.addColorStop(0, rgba(c.light, darkHue ? 0.75 : 0.55)); g.addColorStop(0.55, rgba(c.base, 0)); g.addColorStop(1, rgba(c.dark, 0.3));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.fill();
      feltDisc(ctx, R0 * 0.86, 46, seed, 'rgba(255,255,255,0.22)', rgba(c.dark, 0.3));
      if (darkHue) {   // a light inner rim so dark pigments never read as "a dark dot" on the indigo felt
        ctx.lineWidth = 2.6 * s; ctx.strokeStyle = rgba(c.light, 0.9);
        ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 1.25, 0, TAU); ctx.stroke();
      }
    } else if (kind === 'plain') {
      var pg = ctx.createRadialGradient(-R0 * 0.3, -R0 * 0.35, 0, 0, 0, R0);
      pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(1, '#F1E2B8');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.fill();
    } else {   // slate / dark felt discs: a soft inner light and a few fibres
      var ig = ctx.createRadialGradient(-R0 * 0.3, -R0 * 0.4, 0, 0, 0, R0);
      ig.addColorStop(0, 'rgba(255,255,255,0.14)'); ig.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.fill();
      feltDisc(ctx, R0 * 0.86, 30, seed, 'rgba(255,255,255,0.07)', 'rgba(0,0,0,0.12)');
    }
    // the pale-cream rim (a stitched look: a solid ring + a fine darker running stitch inside)
    ctx.lineWidth = rimW; ctx.strokeStyle = RIM; ctx.beginPath(); ctx.arc(0, 0, R0, 0, TAU); ctx.stroke();
    if (ctx.setLineDash && kind !== 'plain') {
      ctx.setLineDash([3.2 * s, 3.4 * s]); ctx.lineWidth = 1.4 * s; ctx.strokeStyle = 'rgba(255,246,220,0.55)';
      ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 1.1 - (kind === 'color' && darkHueOf(l) ? 2.4 * s : 0), 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    // label
    switch (kind) {
      case 'shape': {
        var cc = pal(l.color);
        if (l.value === 'circle') {   // a RING, so the circle never looks like a plain star button
          ctx.lineWidth = 11 * s; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(0, 1.5 * s, 18 * s, 0, TAU); ctx.stroke();
          ctx.lineWidth = 7.5 * s; ctx.strokeStyle = cc ? cc.base : CREAM; ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, TAU); ctx.stroke();
          if (cc) { ctx.lineWidth = 2 * s; ctx.strokeStyle = rgba(cc.light, 0.8); ctx.beginPath(); ctx.arc(0, 0, 15.5 * s, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke(); }
          break;
        }
        var d = KS.Pictures && KS.Pictures.shapeD ? KS.Pictures.shapeD(l.value, 0, 0, 26 * s) : null;
        if (d && typeof Path2D !== 'undefined') {
          var p = new Path2D(d);
          ctx.save(); ctx.translate(0, 2 * s); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill(p); ctx.restore();
          ctx.fillStyle = cc ? cc.base : CREAM; ctx.fill(p);
          ctx.save(); ctx.clip(p);
          var sg = ctx.createLinearGradient(0, -26 * s, 0, 26 * s);
          sg.addColorStop(0, 'rgba(255,255,255,0.35)'); sg.addColorStop(0.5, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.12)');
          ctx.fillStyle = sg; ctx.fillRect(-30 * s, -30 * s, 60 * s, 60 * s);
          ctx.restore();
          ctx.lineWidth = 2.5 * s; ctx.strokeStyle = cc ? rgba(cc.light, 0.95) : '#FFFFFF'; ctx.stroke(p);
        }
        break;
      }
      case 'number': case 'letter': {
        var txt = String(l.value), pips = kind === 'number' && l.pips && +l.value >= 1 && +l.value <= 5 ? +l.value : 0;
        var fs = (txt.length > 2 ? 30 : txt.length > 1 ? 38 : 46) * s, ty = pips ? -7 * s : 2 * s;
        starText(ctx, txt, 0, ty, pips ? fs * 0.84 : fs, CREAM);
        if (pips) {
          var pr = 4.5 * s, gap = 10 * s;
          for (var i = 0; i < pips; i++) { var px = (i - (pips - 1) / 2) * gap; ctx.fillStyle = '#FFD86B'; star4(ctx, px, 19 * s, pr * 1.45, 0.42, 0); ctx.fill(); }
        }
        break;
      }
      case 'sum': {
        var t2 = l.a + ' ' + (l.op || '+') + ' ' + l.b;
        starText(ctx, t2, 0, 2 * s, (t2.length > 6 ? 17 : 21) * s, CREAM);
        break;
      }
      case 'animal': {
        if (KS.PaintArt && KS.PaintArt.drawIcon) {
          // wide animals (bird, duck, frog) shrink to 0.85 so the disc does not crop their beak / tail
          var wide = l.value === 'bird' || l.value === 'duck' || l.value === 'frog';
          var isz = 82 * (wide ? 0.85 : 1) * s, icon = { kind: 'animal', animal: l.value, color: l.color || null, sticker: true };
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.clip();
          ctx.translate(0, 3 * s);
          // a thin (1 px, 60 %) white sticker halo so the outline reads on the felt disc (canvas filters only); then the
          // animal itself at full colour, no veil
          ctx.save(); ctx.filter = 'brightness(0) invert(1)';
          if (ctx.filter === 'brightness(0) invert(1)') {
            ctx.globalAlpha *= 0.6;
            [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (o) {
              ctx.save(); ctx.translate(o[0] * s, o[1] * s); KS.PaintArt.drawIcon(ctx, icon, isz); ctx.restore();
            });
          }
          ctx.restore();
          KS.PaintArt.drawIcon(ctx, icon, isz);
          ctx.restore();
        }
        break;
      }
      case 'plain': {   // a tiny gold star in the middle of the cream button
        ctx.fillStyle = 'rgba(232,186,80,0.85)'; star4(ctx, 0, 0, R0 * 0.42, 0.34, 0); ctx.fill();
        break;
      }
      default: break;   // colour discs carry no label
    }
    // a small gloss highlight top-left (not over an animal sticker: it would veil the ears)
    if (kind !== 'animal') { ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.beginPath(); ctx.ellipse(-R0 * 0.42, -R0 * 0.5, R0 * 0.2, R0 * 0.1, -0.6, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function darkHueOf(l) { return l && (l.value === 'purple' || l.value === 'blue' || l.value === 'red' || l.value === 'green'); }
  /** A small 4-point twinkle star (done / pen / speck). */
  function paintSmallStar(ctx, r, alpha, time, seed, bright) {
    var tw = 0.88 + 0.12 * Math.sin((time || 0) * 3.1 + (seed || 0) * 1.7);
    ctx.save();
    glowAt(ctx, 0, 0, r * (bright ? 2.4 : 1.9), bright ? '#FFF1B0' : GOLD, (bright ? 0.6 : 0.42) * alpha);
    ctx.fillStyle = rgba(CREAM, alpha); star4(ctx, 0, 0, r * tw, 0.34, 0); ctx.fill();
    ctx.fillStyle = rgba(CREAM, 0.75 * alpha); star4(ctx, 0, 0, r * 0.58 * tw, 0.3, Math.PI / 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, TAU); ctx.fill();
    ctx.restore();
  }
  /** Cached sprite of a full dot: {c (canvas), half (units)} or null (no DOM). */
  function dotSprite(ctx, label, R0, seed) {
    var sc = scaleOf(ctx), bucket = Math.max(0.5, Math.round(sc * 4) / 4);
    var key = labelKey(label) + '#' + R0.toFixed(1) + '#' + bucket + '#' + (seed % 7);
    var hit = dotCache[key];
    if (hit) return hit;
    var half = R0 * 1.6 + 6, px = Math.ceil(half * 2 * bucket), c = makeCanvas(px, px);
    if (!c) return null;
    var g = c.getContext('2d'); if (!g) return null;
    g.scale(bucket, bucket); g.translate(half, half);
    paintFullDot(g, label, R0, seed % 7);
    if (dotN > 260) { dotCache = {}; dotN = 0; }
    dotN++;
    return (dotCache[key] = { c: c, half: half });
  }
  function drawGlow(ctx, r, glow, time) {
    var pulse = 0.75 + 0.25 * Math.sin((time || 0) * 5), a = clamp01(glow) * pulse;
    var g = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.9);
    g.addColorStop(0, 'rgba(255,250,225,' + (0.8 * a).toFixed(3) + ')'); g.addColorStop(0.45, 'rgba(255,238,170,' + (0.38 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,238,170,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, TAU); ctx.fill();
  }
  function drawDot(ctx, x, y, label, state, opt) {
    opt = opt || {};
    if (state === 'gone') return;
    var pop = opt.pop == null ? 1 : +opt.pop; if (!(pop > 0)) return;
    var alpha = opt.alpha == null ? 1 : clamp01(opt.alpha); if (!(alpha > 0)) return;
    var time = opt.time || 0, seed = opt.seed == null ? (hashStr(labelKey(label) + Math.round(x) + ',' + Math.round(y)) % 997) : opt.seed | 0;
    var sc = backOut(Math.min(1.1, pop)) * (1 + (+opt.jig || 0)), glow = clamp01(opt.glow);
    var full = state === 'active' || state === 'decoy' || (state === 'future' && opt.mode === 'seq');
    var plainKind = !label || !label.kind || label.kind === 'plain';
    ctx.save();
    ctx.translate(x, y);
    if (opt.jig) ctx.rotate((+opt.jig) * 0.6);
    ctx.scale(sc, sc);
    ctx.globalAlpha *= alpha;
    if (state === 'future' && !full) {   // a tiny faint star: nothing to read yet
      paintSmallStar(ctx, 10, 0.38, time, seed, false);
    } else if (state === 'done') {
      paintSmallStar(ctx, 12, 1, time, seed, false);
    } else if (state === 'pen') {
      var ph = (time * 1.4) % 1;
      if (glow > 0) drawGlow(ctx, 18, glow, time);
      ctx.lineWidth = 3; ctx.strokeStyle = rgba(CREAM, 0.6 * (1 - ph));
      ctx.beginPath(); ctx.arc(0, 0, 16 + 18 * ph, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(GOLD, 0.45);
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
      paintSmallStar(ctx, 14, 1, time * 1.6, seed, true);
    } else {
      if (state === 'future') ctx.globalAlpha *= 0.85;
      var R0 = (plainKind ? 22 : DOT_R) * sizeK(label);
      if (glow > 0) drawGlow(ctx, R0, glow, time);
      var sp = dotSprite(ctx, label, R0, seed);
      if (sp) ctx.drawImage(sp.c, -sp.half, -sp.half, sp.half * 2, sp.half * 2);
      else paintFullDot(ctx, label, R0, seed % 7);
      // the ray points twinkle a little (a soft sparkle on one ray, moving round)
      var k = Math.floor(((time * 0.8) + seed * 0.37) % 5), an = -Math.PI / 2 + k * TAU / 5, tw = Math.max(0, Math.sin(time * 2.2 + seed));
      if (tw > 0.05) sparkle(ctx, Math.cos(an) * (R0 + R0 * 0.3), Math.sin(an) * (R0 + R0 * 0.3), R0 * 0.2 * tw, 0.8 * tw, 0);
      if (glow > 0) {   // a bright pulsing ring on top so the hint reads on any fill
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,240,170,' + (0.9 * glow * (0.6 + 0.4 * Math.sin(time * 5))).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(0, 0, R0 + 12, 0, TAU); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ================================================================ STAR-THREAD
  /** Sparkle positions along a thread of length L (fractions + size + phase), from the seed. */
  function threadSparks(L, seed) {
    var R = rng('thread' + seed), n = Math.max(3, Math.min(5, Math.round(L / 70) + 1)), out = [];
    for (var i = 0; i < n; i++) out.push({ f: (i + 0.25 + R() * 0.5) / n, side: (R() - 0.5) * 0.9, r: 0.7 + R() * 0.5, ph: R() * TAU, sp: 2 + R() * 2.5, rot: R() * 0.6 });
    return out;
  }
  function strokeThread(ctx, x0, y0, x1, y1, w, alpha) {
    var k = w / LINE_W;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.lineWidth = 18 * k; ctx.strokeStyle = 'rgba(255,232,160,' + (0.30 * alpha).toFixed(3) + ')'; ctx.stroke();
    ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(255,240,190,' + (0.65 * alpha).toFixed(3) + ')'; ctx.stroke();
    ctx.lineWidth = 4 * k; ctx.strokeStyle = rgba(CHALK, alpha); ctx.stroke();
  }
  function drawChalkLine(ctx, x0, y0, x1, y1, t, opt) {
    opt = opt || {};
    t = t == null ? 1 : clamp01(t); if (!(t > 0)) return;
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    var w = opt.width || LINE_W, alpha = opt.alpha == null ? 1 : clamp01(opt.alpha), seed = opt.seed == null ? 1 : opt.seed, time = opt.time || 0;
    if (!(alpha > 0)) return;
    var ex = x0 + dx * t, ey = y0 + dy * t, ux = dx / L, uy = dy / L, k = w / LINE_W;
    ctx.save();
    strokeThread(ctx, x0, y0, ex, ey, w, alpha);
    // sparkles along it (deterministic from the seed; twinkle with time)
    threadSparks(L, seed).forEach(function (s, i) {
      if (s.f > t) return;
      var tw = 0.55 + 0.45 * Math.sin(time * s.sp + s.ph), px = x0 + dx * s.f - uy * s.side * 9 * k, py = y0 + dy * s.f + ux * s.side * 9 * k;
      sparkle(ctx, px, py, (7 + 4 * s.r) * k * tw, alpha * (0.6 + 0.4 * tw), s.rot + i);
    });
    if (t < 1) sparkle(ctx, ex, ey, 11 * k, alpha, time * 3);   // the bright growing tip
    ctx.restore();
  }
  function drawLiveLine(ctx, x0, y0, x1, y1, opt) {
    opt = opt || {};
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 2) return;
    var w = opt.width || LINE_W, alpha = (opt.alpha == null ? 1 : clamp01(opt.alpha)) * 0.8, ux = dx / L, uy = dy / L, k = w / LINE_W;
    var time = opt.time || 0, tail = Math.min(70, L * 0.4), solid = L - tail;
    ctx.save();
    if (solid > 2) {
      strokeThread(ctx, x0, y0, x0 + ux * solid, y0 + uy * solid, w, alpha);
      // sparkles keyed by distance from A so they do not shimmer while the finger moves
      for (var d = 46; d < solid - 10; d += 92) {
        var tw = 0.55 + 0.45 * Math.sin(time * 3 + d * 0.05);
        sparkle(ctx, x0 + ux * d, y0 + uy * d, 8 * k * tw, alpha * tw, d * 0.01);
      }
    }
    // the dotted tail towards the finger, fading
    for (var s = Math.max(0, solid) + 8, n = 0; s < L - 6; s += 14, n++) {
      var f = 1 - (s - solid) / Math.max(1, tail) * 0.6;
      glowAt(ctx, x0 + ux * s, y0 + uy * s, 7 * k, '#FFE8A0', 0.35 * alpha * f);
      ctx.fillStyle = rgba(CHALK, alpha * Math.max(0.3, f)); ctx.beginPath(); ctx.arc(x0 + ux * s, y0 + uy * s, 2.6 * k, 0, TAU); ctx.fill();
    }
    sparkle(ctx, x1, y1, 10 * k, alpha, time * 2);
    ctx.restore();
  }

  // ================================================================ GLIM THE FIREFLY
  function drawChalk(ctx, x, y, angle, opt) {
    opt = opt || {};
    var L = (opt.len || 64) * 0.62, press = clamp01(opt.press), time = opt.time == null ? 0 : +opt.time;
    var rot = (angle || 0) - Math.PI / 4;   // local +x runs from the tail light toward the head (up-right at angle 0)
    var flip = Math.cos(rot) < 0;           // never upside down: mirror so the wings stay on top
    var pulse = 0.85 + 0.15 * Math.sin(time * 4.2);
    ctx.save();
    ctx.translate(x, y);
    // the glow pool around the tail light (screen space, so it is round)
    if (opt.shadow !== false) glowAt(ctx, 0, 0, L * 1.25, '#DCFF8C', 0.55 * pulse);
    glowAt(ctx, 0, 0, L * 0.55, '#F6FFC8', 0.8 * pulse);
    ctx.rotate(rot);
    if (flip) ctx.scale(1, -1);
    ctx.scale(1 - 0.08 * press, 1 + 0.07 * press);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var ol = '#2E2236', lw = Math.max(1.2, L * 0.045);
    // wings (behind the body): two clear wings fluttering fast
    var flap = Math.sin(time * 38), wl = L * 0.36, wh = L * (0.16 + 0.09 * flap);
    [[-0.5, 0.75], [-0.95, 1]].forEach(function (q, i) {
      ctx.save(); ctx.translate(L * 0.5, -L * 0.12); ctx.rotate(q[0] - flap * 0.18 * (i ? 1 : 0.7));
      ctx.beginPath(); ctx.ellipse(wl * 0.55, 0, wl * q[1], Math.max(1, wh * q[1]), 0, 0, TAU);
      ctx.fillStyle = 'rgba(225,240,255,0.55)'; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(wl * 0.1, 0); ctx.lineTo(wl * 1.1 * q[1], 0); ctx.lineWidth = lw * 0.5; ctx.strokeStyle = 'rgba(160,190,220,0.6)'; ctx.stroke();
      ctx.restore();
    });
    // the glowing abdomen (tail light) — its tip sits at the origin
    ctx.beginPath(); ctx.ellipse(L * 0.24, 0, L * 0.25, L * 0.2, 0, 0, TAU);
    var ag = ctx.createRadialGradient(L * 0.12, 0, 0, L * 0.24, 0, L * 0.26);
    ag.addColorStop(0, '#FFFFFF'); ag.addColorStop(0.45, '#F3F0A0'); ag.addColorStop(1, '#D6E070');
    ctx.fillStyle = ag; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(120,130,50,0.8)'; ctx.stroke();
    ctx.lineWidth = lw * 0.7; ctx.strokeStyle = 'rgba(150,150,60,0.55)';
    [0.3, 0.4].forEach(function (f) { ctx.beginPath(); ctx.ellipse(L * f, 0, L * 0.02, L * 0.17, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); });
    // tiny legs
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = ol;
    [0.5, 0.6].forEach(function (f) { ctx.beginPath(); ctx.moveTo(L * f, L * 0.12); ctx.lineTo(L * (f - 0.04), L * 0.24); ctx.stroke(); });
    // thorax + head: dark plum, a big round head with friendly eyes
    ctx.beginPath(); ctx.ellipse(L * 0.53, 0, L * 0.13, L * 0.15, 0, 0, TAU); ctx.fillStyle = '#4A3550'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke();
    ctx.beginPath(); ctx.arc(L * 0.76, -L * 0.02, L * 0.19, 0, TAU);
    var hg = ctx.createRadialGradient(L * 0.7, -L * 0.1, 0, L * 0.76, -L * 0.02, L * 0.2); hg.addColorStop(0, '#6B5174'); hg.addColorStop(1, '#4A3550');
    ctx.fillStyle = hg; ctx.fill(); ctx.stroke();
    // antennae
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = ol;
    [[-0.16, -0.36], [-0.04, -0.3]].forEach(function (q) {
      ctx.beginPath(); ctx.moveTo(L * 0.8, -L * 0.17); ctx.quadraticCurveTo(L * (0.86 + q[1] * 0.2), L * (q[0] - 0.2), L * (0.98 + q[1] * 0.1), L * (q[0] - 0.22)); ctx.stroke();
      ctx.fillStyle = '#F3F0A0'; ctx.beginPath(); ctx.arc(L * (0.98 + q[1] * 0.1), L * (q[0] - 0.22), L * 0.04, 0, TAU); ctx.fill();
    });
    // eyes (big, white catch-lights) + a little smile + a rosy cheek
    [[0.73, -0.06], [0.86, -0.04]].forEach(function (q) {
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(L * q[0], L * q[1], L * 0.07, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1E1424'; ctx.beginPath(); ctx.arc(L * (q[0] + 0.012), L * (q[1] + 0.01), L * 0.045, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(L * (q[0] - 0.006), L * (q[1] - 0.016), L * 0.016, 0, TAU); ctx.fill();
    });
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = '#F7D6E6';
    ctx.beginPath(); ctx.arc(L * 0.8, L * 0.05, L * 0.05, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(244,169,160,0.75)'; ctx.beginPath(); ctx.ellipse(L * 0.67, L * 0.06, L * 0.035, L * 0.025, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // a twinkle on the light itself
    ctx.save(); ctx.translate(x, y); sparkle(ctx, 0, 0, L * 0.16 * pulse, 0.9, time * 1.5); ctx.restore();
  }

  // ================================================================ DUST → star sparkles
  function dustSpriteGet() {
    if (dustSprite !== null) return dustSprite;
    var S = 128, c = makeCanvas(S, S);
    if (!c) { dustSprite = false; return false; }
    var g = c.getContext('2d'); if (!g) { dustSprite = false; return false; }
    g.translate(S / 2, S / 2);
    paintDust(g, 52, 1);
    dustSprite = c;
    return c;
  }
  function paintDust(ctx, r, alpha) {
    var R = rng('sparkpuff');
    glowAt(ctx, 0, 0, r * 0.9, '#FFE7A3', 0.32 * alpha);
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * TAU + R() * 0.6, d = r * (0.18 + R() * 0.5), sz = r * (0.14 + R() * 0.16);
      sparkle(ctx, Math.cos(a) * d, Math.sin(a) * d, sz, alpha * (0.75 + R() * 0.25), R() * 0.8, i % 2 ? '#FFE7A3' : CREAM);
    }
    ctx.fillStyle = rgba(CREAM, 0.85 * alpha);
    for (i = 0; i < 10; i++) { var b = R() * TAU, e = r * (0.2 + 0.7 * R()), s = 1 + R() * 1.8; ctx.beginPath(); ctx.arc(Math.cos(b) * e, Math.sin(b) * e, s, 0, TAU); ctx.fill(); }
  }
  function drawDust(ctx, x, y, r, alpha) {
    alpha = alpha == null ? 1 : clamp01(alpha); if (!(alpha > 0) || !(r > 0)) return;
    var sp = dustSpriteGet();
    ctx.save(); ctx.globalAlpha *= alpha;
    if (sp) { var k = r / 52; ctx.drawImage(sp, x - 64 * k, y - 64 * k, 128 * k, 128 * k); }
    else { ctx.translate(x, y); paintDust(ctx, r, 1); }
    ctx.restore();
  }

  // ================================================================ BOARD (the felt star map on two camp poles)
  function frameOf(box) { return box.frame || Math.max(14, Math.min(34, Math.min(box.w, box.h) * 0.06)); }
  function woodGrad(ctx, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, WOOD.light); g.addColorStop(0.45, WOOD.base); g.addColorStop(1, WOOD.dark); return g;
  }
  /** Banner geometry (screen px) from the inner box. */
  function geo(box) {
    var F = frameOf(box), x = box.x, y = box.y, w = box.w, h = box.h;
    var bx = x - F * 0.8, by = y - F * 0.55, bw = w + F * 1.6, bh = h + F * 1.1;
    var dr = Math.max(4.5, F * 0.32), knob = Math.max(6.5, F * 0.44);
    var poleW = Math.max(8, F * 0.5), gap = knob * 2 + poleW * 0.9;
    return { F: F, bx: bx, by: by, bw: bw, bh: bh, dr: dr, knob: knob, topY: by - dr * 0.2, botY: by + bh + dr * 0.2,
      dx0: bx - knob * 0.9, dx1: bx + bw + knob * 0.9, poleW: poleW, pl: bx - gap, pr: bx + bw + gap, poleTop: by - F * 1.7 };
  }
  /** The felt surface (indigo + grain + faint specks + the running stitch), cached per size and device scale. */
  function feltSurface(ctx, w, h, F) {
    var sc = Math.max(0.5, Math.round(scaleOf(ctx) * 4) / 4), key = Math.round(w) + 'x' + Math.round(h) + 'f' + Math.round(F) + '@' + sc;
    if (boardCache && boardCache.key === key) return boardCache.c;
    var c = makeCanvas(w * sc, h * sc); if (!c) return null;
    var g = c.getContext('2d'); if (!g) return null;
    g.scale(sc, sc);
    paintFelt(g, w, h, F);
    boardCache = { key: key, c: c };
    return c;
  }
  function paintFelt(g, w, h, F) {
    var rad = Math.max(3, F * 0.18);
    g.save(); g.beginPath(); rr(g, 0, 0, w, h, rad); g.clip();
    g.fillStyle = BOARD; g.fillRect(0, 0, w, h);
    var vg = g.createRadialGradient(w * 0.45, h * 0.38, Math.min(w, h) * 0.15, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(120,135,210,0.10)'); vg.addColorStop(1, 'rgba(8,10,34,0.28)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    var R = rng('felt-board'), i, n = Math.round(w * h / 90);
    // felt fibres: short light / dark hairs at random angles
    for (i = 0; i < n; i++) {
      var light = R() < 0.62;
      g.strokeStyle = light ? 'rgba(255,255,255,' + (0.025 + R() * 0.035).toFixed(3) + ')' : 'rgba(6,8,30,' + (0.08 + R() * 0.08).toFixed(3) + ')';
      g.lineWidth = 0.7 + R() * 0.6;
      var px = R() * w, py = R() * h, a = R() * Math.PI, l = 1.5 + R() * 3.5;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
    }
    // lighter specks (the "star dust" in the felt) — very faint so the real stars pop
    for (i = 0; i < Math.round(w * h / 1800); i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.04 + R() * 0.05).toFixed(3) + ')';
      g.beginPath(); g.arc(R() * w, R() * h, 0.6 + R() * 1.1, 0, TAU); g.fill();
    }
    for (i = 0; i < Math.round(w * h / 22000); i++) {   // a few tiny embroidered stars
      g.fillStyle = 'rgba(255,246,220,' + (0.08 + R() * 0.06).toFixed(3) + ')';
      star4(g, R() * w, R() * h, 2.5 + R() * 3, 0.3, 0); g.fill();
    }
    // inner shade along the edges (the felt is thick)
    g.lineWidth = Math.max(6, F * 0.5); g.strokeStyle = 'rgba(8,10,34,0.25)'; g.beginPath(); rr(g, -2, -2, w + 4, h + 4, rad + 2); g.stroke();
    g.restore();
    // the hand-stitched cream running stitch ≈ 10 px inside the edge
    var ins = Math.max(5, F * 0.42);
    g.save(); g.lineCap = 'round';
    if (g.setLineDash) g.setLineDash([Math.max(4, F * 0.42), Math.max(3, F * 0.3)]);
    g.lineWidth = Math.max(1.6, F * 0.11);
    g.strokeStyle = 'rgba(10,12,36,0.45)'; g.beginPath(); rr(g, ins, ins + 1, w - ins * 2, h - ins * 2, rad); g.stroke();
    g.strokeStyle = STITCH; g.beginPath(); rr(g, ins, ins, w - ins * 2, h - ins * 2, rad); g.stroke();
    if (g.setLineDash) g.setLineDash([]);
    g.restore();
  }
  function dowel(ctx, G, yc) {
    var x0 = G.dx0, x1 = G.dx1, r = G.dr;
    ctx.beginPath(); rr(ctx, x0, yc - r, x1 - x0, r * 2, r);
    ctx.fillStyle = woodGrad(ctx, 0, yc - r, 0, yc + r); ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.3); ctx.strokeStyle = WOOD.line; ctx.stroke();
    ctx.fillStyle = 'rgba(255,236,200,0.45)'; ctx.fillRect(x0 + r, yc - r * 0.62, x1 - x0 - r * 2, Math.max(1, r * 0.28));
    [x0, x1].forEach(function (kx) {
      ctx.beginPath(); ctx.arc(kx, yc, G.knob, 0, TAU);
      var kg = ctx.createRadialGradient(kx - G.knob * 0.35, yc - G.knob * 0.4, 0, kx, yc, G.knob);
      kg.addColorStop(0, WOOD.light); kg.addColorStop(1, WOOD.dark);
      ctx.fillStyle = kg; ctx.fill(); ctx.lineWidth = Math.max(1.2, r * 0.3); ctx.strokeStyle = WOOD.line; ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,210,0.6)'; ctx.beginPath(); ctx.arc(kx - G.knob * 0.3, yc - G.knob * 0.35, G.knob * 0.25, 0, TAU); ctx.fill();
    });
  }
  function rope(ctx, pts, w) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.lineWidth = w + 1.4; ctx.strokeStyle = ROPE.dark; ctx.stroke();
    ctx.lineWidth = w; ctx.strokeStyle = ROPE.base; ctx.stroke();
    if (ctx.setLineDash) { ctx.setLineDash([w * 0.9, w * 1.1]); ctx.lineWidth = w * 0.45; ctx.strokeStyle = 'rgba(140,110,60,0.6)'; ctx.stroke(); ctx.setLineDash([]); }
  }
  function lantern(ctx, x, y, s, lit, time, side) {   // a small camp lantern hanging at (x, y) (the hook), size s
    var tw = 0.9 + 0.1 * Math.sin((time || 0) * 3 + side * 2);
    if (lit > 0) {
      glowAt(ctx, x, y + s * 1.1, s * 5.5, '#FFD98A', 0.42 * lit * tw);
      glowAt(ctx, x, y + s * 1.1, s * 2.2, '#FFE9B0', 0.7 * lit * tw);
    }
    ctx.save(); ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.2, s * 0.12); ctx.strokeStyle = '#3B3330';
    ctx.beginPath(); ctx.arc(x, y + s * 0.35, s * 0.35, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#C24A3C'; ctx.beginPath(); rr(ctx, x - s * 0.55, y + s * 0.3, s * 1.1, s * 0.32, s * 0.12); ctx.fill(); ctx.stroke();
    ctx.beginPath(); rr(ctx, x - s * 0.48, y + s * 0.6, s * 0.96, s * 1.05, s * 0.36);
    var gg = ctx.createRadialGradient(x, y + s * 1.1, 0, x, y + s * 1.1, s * 0.7);
    if (lit > 0) { gg.addColorStop(0, '#FFFFFF'); gg.addColorStop(0.4, '#FFE58A'); gg.addColorStop(1, rgba('#FFC85A', 0.9)); }
    else { gg.addColorStop(0, '#FFF6DC'); gg.addColorStop(1, '#E6D6B0'); }
    ctx.fillStyle = gg; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#C24A3C'; ctx.beginPath(); rr(ctx, x - s * 0.58, y + s * 1.58, s * 1.16, s * 0.3, s * 0.12); ctx.fill(); ctx.stroke();
    if (lit > 0) { ctx.fillStyle = 'rgba(255,150,50,' + (0.9 * lit).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(x, y + s * 1.15, s * 0.12, s * 0.22, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function pole(ctx, G, px, foot, side, night, time, inboard) {
    var pw = G.poleW, top = G.poleTop, F = G.F;
    // guy rope from near the top, outward to a little peg in the meadow
    var gx = px + side * Math.min(F * 3.2, Math.max(F * 2, (foot - top) * 0.3)), gy = foot + Math.max(2, F * 0.15);
    rope(ctx, [[px + side * pw * 0.3, top + F * 0.6], [gx, gy - F * 0.25]], Math.max(1.4, F * 0.09));
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(side * 0.35);
    ctx.fillStyle = WOOD.dark; ctx.beginPath(); ctx.moveTo(-F * 0.16, -F * 0.5); ctx.lineTo(F * 0.16, -F * 0.5); ctx.lineTo(0, F * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = WOOD.light; ctx.fillRect(-F * 0.24, -F * 0.62, F * 0.48, F * 0.16);
    ctx.restore();
    // the pole: a peeled-wood post, darker on the shade side, a rounded top, a little dirt mound at its foot
    ctx.fillStyle = 'rgba(60,44,30,0.22)'; ctx.beginPath(); ctx.ellipse(px, foot + 1, pw * 1.5, Math.max(2.5, pw * 0.35), 0, 0, TAU); ctx.fill();
    ctx.beginPath(); rr(ctx, px - pw / 2, top, pw, foot - top, pw * 0.45);
    ctx.fillStyle = woodGrad(ctx, px - pw / 2, 0, px + pw / 2, 0); ctx.fill();
    ctx.lineWidth = Math.max(1.2, pw * 0.14); ctx.strokeStyle = WOOD.line; ctx.stroke();
    ctx.strokeStyle = 'rgba(110,68,36,0.35)'; ctx.lineWidth = 1;
    for (var k = 0; k < 4; k++) { var ky = top + (foot - top) * (0.2 + k * 0.2); ctx.beginPath(); ctx.moveTo(px - pw * 0.3, ky); ctx.lineTo(px + pw * 0.15, ky + pw * 0.6); ctx.stroke(); }
    ctx.fillStyle = '#9C7A52'; ctx.beginPath(); ctx.ellipse(px, foot, pw * 0.95, Math.max(2, pw * 0.3), 0, Math.PI, 0); ctx.fill();
    // a small arm near the top with the hanging lantern (outside the banner) — unless the pole stands at the screen edge:
    // then drawBoard hangs the lantern inboard from the top dowel end instead (it would be off screen)
    if (inboard) return;
    var ay = top + F * 0.35, ax = px + side * F * 1.1;
    ctx.lineWidth = Math.max(2, pw * 0.35); ctx.strokeStyle = WOOD.dark; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, ay); ctx.lineTo(ax, ay); ctx.stroke();
    lantern(ctx, ax, ay, Math.max(10, F * 0.8), night, time, side);
  }
  function drawBoard(ctx, box, opt) {
    opt = opt || {};
    var x = box.x, y = box.y, w = box.w, h = box.h, night = clamp01(opt.night), time = opt.time || 0;
    var G = geo(box), F = G.F;
    var foot = opt.groundY != null ? Math.max(G.botY + F * 1.5, opt.groundY) : G.botY + Math.min(h * 0.3, 120);
    // keep both poles on screen (portrait: the banner spans the whole width, so the poles stand just inside the edges)
    var cv = ctx.canvas, m = ctx.getTransform ? ctx.getTransform() : null, inL = false, inR = false, e0 = -Infinity, e1 = Infinity;
    if (cv && m && m.a > 0 && !m.b && !m.c) {
      e0 = (-m.e) / m.a; e1 = (cv.width - m.e) / m.a;
      var lo = e0 + G.poleW * 0.9, hi = e1 - G.poleW * 0.9;
      if (hi - lo > G.bw * 0.5) { G.pl = Math.max(G.pl, lo); G.pr = Math.min(G.pr, hi); }
      // a pole within 14 px of the screen edge (iPhone portrait: the banner fills the width): its outboard lantern would be
      // invisible, so that lantern hangs inboard from the top dowel end, just inside the rope loop
      inL = G.pl - G.poleW / 2 - e0 < 14; inR = e1 - (G.pr + G.poleW / 2) < 14;
    }
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // poles behind the banner
    pole(ctx, G, G.pl, foot, -1, night, time, inL);
    pole(ctx, G, G.pr, foot, 1, night, time, inR);
    // hint glow round the whole banner
    if (opt.glow > 0) {
      ctx.beginPath(); rr(ctx, G.bx - 8, G.by - 8, G.bw + 16, G.bh + 16, F * 0.5);
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,236,150,' + (0.5 * clamp01(opt.glow)).toFixed(3) + ')'; ctx.stroke();
    }
    // the felt banner: a soft drop shadow, then the cached felt
    ctx.fillStyle = 'rgba(10,12,30,0.28)'; ctx.beginPath(); rr(ctx, G.bx + F * 0.2, G.by + F * 0.4, G.bw, G.bh, F * 0.2); ctx.fill();
    var surf = feltSurface(ctx, G.bw, G.bh, F);
    if (surf) ctx.drawImage(surf, G.bx, G.by, G.bw, G.bh);
    else { ctx.save(); ctx.translate(G.bx, G.by); paintFelt(ctx, G.bw, G.bh, F); ctx.restore(); }
    // night: a warm lantern glow on the banner so it stays clear
    if (night > 0) {
      ctx.save(); ctx.beginPath(); rr(ctx, G.bx, G.by, G.bw, G.bh, F * 0.18); ctx.clip();
      [G.bx, G.bx + G.bw].forEach(function (gx) {
        var cg = ctx.createRadialGradient(gx, G.by, 0, gx, G.by, Math.max(w, h) * 0.55);
        cg.addColorStop(0, 'rgba(255,217,138,' + (0.22 * night).toFixed(3) + ')'); cg.addColorStop(1, 'rgba(255,217,138,0)');
        ctx.fillStyle = cg; ctx.fillRect(G.bx, G.by, G.bw, G.bh);
      });
      var mg = ctx.createRadialGradient(x + w / 2, y + h * 0.4, 0, x + w / 2, y + h * 0.4, Math.max(w, h) * 0.7);
      mg.addColorStop(0, 'rgba(160,175,255,' + (0.08 * night).toFixed(3) + ')'); mg.addColorStop(1, 'rgba(160,175,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(G.bx, G.by, G.bw, G.bh);
      ctx.restore();
    }
    // the shimmer sweep on the felt itself
    if (opt.wipe > 0 && opt.wipe < 1) paintWipe(ctx, box, clamp01(opt.wipe), false, time);
    // the dowels with knobs (top + bottom) and the rope loops tying the top dowel to the poles
    dowel(ctx, G, G.topY);
    dowel(ctx, G, G.botY);
    var rw = Math.max(1.6, F * 0.13), ry = G.topY;
    [[G.dx0, G.pl, -1], [G.dx1, G.pr, 1]].forEach(function (q) {
      var kx = q[0], px = q[1], s = q[2], ly = G.poleTop + F * 0.95;
      rope(ctx, [[kx - s * G.knob * 0.2, ry - G.knob * 0.6], [kx + (px - kx) * 0.5, ly + F * 0.1], [px, ly]], rw);
      // the loop round the pole
      ctx.save(); ctx.lineWidth = rw * 1.3; ctx.strokeStyle = ROPE.dark;
      ctx.beginPath(); ctx.ellipse(px, ly, G.poleW * 0.62, rw * 1.4, 0, 0, TAU); ctx.stroke();
      ctx.lineWidth = rw; ctx.strokeStyle = ROPE.base; ctx.beginPath(); ctx.ellipse(px, ly, G.poleW * 0.62, rw * 1.4, 0, 0, Math.PI); ctx.stroke();
      ctx.restore();
      // the bottom dowel is tied to the pole too (a short rope)
      rope(ctx, [[kx + s * G.knob * 0.6, G.botY], [px, G.botY + F * 0.15]], rw * 0.85);
    });
    // inboard lanterns (poles at the screen edge): hung from the top dowel, just inside the knob and its rope loop
    var ls = Math.max(10, F * 0.8);
    [[inL, G.dx0, -1], [inR, G.dx1, 1]].forEach(function (q) {
      if (!q[0]) return;
      var hx = q[1] - q[2] * (G.knob * 1.2 + ls * 0.7), hy = G.topY + G.dr * 0.4;
      hx = q[2] < 0 ? Math.max(hx, e0 + ls * 1.1) : Math.min(hx, e1 - ls * 1.1);   // fully on screen, clear of the edge
      lantern(ctx, hx, hy, ls, night, time, q[2]);
    });
    ctx.restore();
  }
  function wipeGeo(box, u) { var band = box.w * 0.22; return { band: band, lead: box.x - band + (box.w + band * 2) * clamp01(u), sw: Math.max(36, band * 0.55) }; }
  /** Screen x left of which the old drawing is already wiped away (the middle of the shimmer band). */
  function wipeEdge(box, u) { var g = wipeGeo(box, u); return g.lead - g.sw * 0.5; }
  /** The shimmer band at progress u: its leading edge at x = lead; `stars` → the old stars twinkle out at the band. */
  function paintWipe(ctx, box, u, stars, time) {
    var x = box.x, y = box.y, w = box.w, h = box.h, G = wipeGeo(box, u), band = G.band, lead = G.lead, F = frameOf(box);
    ctx.save(); ctx.beginPath(); rr(ctx, x - F * 0.6, y - F * 0.4, w + F * 1.2, h + F * 0.8, F * 0.2); ctx.clip();
    var g = ctx.createLinearGradient(lead - band * 1.8, 0, lead, 0);
    g.addColorStop(0, 'rgba(190,200,255,0)'); g.addColorStop(0.55, 'rgba(200,210,255,0.12)'); g.addColorStop(0.85, 'rgba(255,246,220,0.22)'); g.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = g; ctx.fillRect(lead - band * 1.8, y - F, band * 1.8, h + F * 2);
    if (stars) {
      var R = rng('shimmer');
      for (var i = 0; i < 14; i++) {
        var yy = y + h * (0.04 + 0.92 * R()), xx = lead - band * (0.1 + 1.2 * R()), ph = R() * TAU;
        var tw = Math.max(0, Math.sin(u * 14 + ph + (time || 0) * 3));
        sparkle(ctx, xx, yy, (4 + R() * 7) * tw * Math.max(0.6, Math.min(1.4, F / 22)), 0.85 * tw, ph);
      }
    }
    ctx.restore();
  }
  function drawWipe(ctx, box, u, opt) {
    u = clamp01(u); if (u <= 0 || u >= 1) return;
    paintWipe(ctx, box, u, !(opt && opt.sponge === false), opt && opt.time);
  }

  // ================================================================ REVEAL
  function picImage(ctx, pic, st, opt) {
    var sc = Math.max(0.5, Math.round(scaleOf(ctx) * 4) / 4), rim = opt.chalkRim !== false;
    if (revealCache && revealCache.pic === pic && revealCache.sc === sc && revealCache.rim === rim && revealCache.st === st && revealCache.under === opt.under) return revealCache;
    var pad = 20, c = makeCanvas((600 + pad * 2) * sc, (400 + pad * 2) * sc); if (!c) return null;
    var g = c.getContext('2d'); if (!g) return null;
    g.scale(sc, sc); g.translate(pad, pad);
    KS.PaintArt.drawPicture(g, pic, st, { time: opt.time || 0, chalkRim: rim, under: opt.under });
    var tmp = makeCanvas(c.width, c.height);
    revealCache = { pic: pic, st: st, sc: sc, rim: rim, under: opt.under, c: c, tmp: tmp, pad: pad };
    return revealCache;
  }
  function picBox(pic) {
    if (pic._box) return pic._box;
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    (pic.parts || []).forEach(function (p) { if (p.bbox) { b[0] = Math.min(b[0], p.bbox[0]); b[1] = Math.min(b[1], p.bbox[1]); b[2] = Math.max(b[2], p.bbox[2]); b[3] = Math.max(b[3], p.bbox[3]); } });
    if (!isFinite(b[0])) b = [0, 0, 600, 400];
    try { Object.defineProperty(pic, '_box', { value: b, enumerable: false }); } catch (e) { /* frozen */ }
    return b;
  }
  var DIAG = 0.55;   // the wipe front: x + DIAG·y = const (a soft diagonal, top-left first)
  function drawReveal(ctx, pic, st, u, opt) {
    opt = opt || {};
    if (!pic || !KS.PaintArt || !KS.PaintArt.drawPicture) return;
    u = clamp01(u); if (u <= 0) return;
    var popt = { time: opt.time, chalkRim: opt.chalkRim !== false, under: opt.under };
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (u >= 1) { KS.PaintArt.drawPicture(ctx, pic, st, popt); ctx.restore(); return; }
    var bb = picBox(pic), lo = bb[0] + DIAG * bb[1], hi = bb[2] + DIAG * bb[3];
    var soft = 90, front = lo + (hi - lo + soft) * u;   // value of x + DIAG·y at the front (u 0 → nothing, 1 → all)
    var img = picImage(ctx, pic, st, opt);
    if (img && img.tmp) {
      var tg = img.tmp.getContext('2d'), W2 = img.c.width, H2 = img.c.height, k = img.sc;
      tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, W2, H2);
      tg.drawImage(img.c, 0, 0);
      tg.globalCompositeOperation = 'destination-in';
      tg.setTransform(k, 0, 0, k, img.pad * k, img.pad * k);
      var n2 = 1 + DIAG * DIAG, a0 = (front - soft) / n2, a1 = front / n2;
      var gr = tg.createLinearGradient(a0, a0 * DIAG, a1, a1 * DIAG);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      tg.fillStyle = gr; tg.fillRect(-img.pad, -img.pad, 600 + img.pad * 2, 400 + img.pad * 2);
      tg.globalCompositeOperation = 'source-over'; tg.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(img.tmp, -img.pad, -img.pad, 600 + img.pad * 2, 400 + img.pad * 2);
    } else {   // no offscreen canvas: hard clip
      ctx.save(); ctx.beginPath(); ctx.moveTo(-40, -40); ctx.lineTo(front - soft / 2 + 40 * DIAG, -40);
      ctx.lineTo(front - soft / 2 - 440 * DIAG, 440); ctx.lineTo(-40, 440); ctx.closePath(); ctx.clip();
      KS.PaintArt.drawPicture(ctx, pic, st, popt); ctx.restore();
    }
    // star sparkles riding the front
    var R = rng('rev' + (pic.id || '')), t = opt.time || 0, fx = front - soft * 0.5;
    ctx.save();
    for (var i = 0; i < 16; i++) {
      var yy = bb[1] + R() * (bb[3] - bb[1]), xx = fx - DIAG * yy + (R() - 0.5) * 40, sz0 = 6 + R() * 9, ph = R() * TAU;
      if (xx < bb[0] - 10 || xx > bb[2] + 10) continue;
      var tw = 0.55 + 0.45 * Math.sin(t * 9 + ph);
      sparkle(ctx, xx, yy, sz0 * tw, 0.95 * tw, ph, i % 3 ? CREAM : '#FFE7A3');
    }
    ctx.restore();
    ctx.restore();
  }

  KS.StarArt = {
    drawBoard: drawBoard, drawWipe: drawWipe, wipeEdge: wipeEdge, drawDot: drawDot, drawChalkLine: drawChalkLine,
    drawLiveLine: drawLiveLine, drawChalk: drawChalk, drawReveal: drawReveal, drawDust: drawDust, clearCache: clearCache,
    DOT_R: DOT_R, LINE_W: LINE_W, CHALK: CHALK, BOARD: BOARD, BOARD_LT: BOARD_LT, BOARD_DK: BOARD_DK, STICKS: STICKS, FONT: FONT,
    RIM: RIM, STITCH: STITCH, frameOf: frameOf, boardGeo: geo
  };
})(typeof window !== 'undefined' ? (window.KS = window.KS || {}) : (global.KS = global.KS || {}));
