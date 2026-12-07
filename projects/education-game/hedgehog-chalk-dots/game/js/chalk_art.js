/* Tobi's Chalk Dots — TC.ChalkArt (character artist B), DESIGN §3 / §4.2. Everything is drawn by code on a 2D canvas.
 * Node-safe at load (no DOM is touched until something is drawn). Deterministic: every rough edge comes from a seed.
 *
 * Coordinates: drawDot / drawChalkLine / drawLiveLine / drawReveal / drawDust draw in the CURRENT transform — render calls
 * them with the board transform (origin = picture top-left, 1 unit = 1 picture px of the 600 × 400 box). drawBoard works in
 * whatever space `box` is given in (screen px). drawChalk draws at the current transform too (length opt.len, default 64).
 *
 *   drawBoard(ctx, box, opt)   box = {x, y, w, h, frame?} = layout.canvas (the inner writing area) + frame thickness
 *       (default clamp(0.06·min(w, h), 14, 34)). Draws A-frame legs down to opt.groundY, the warm wood frame, the charcoal
 *       board with eraser smudges + chalk residue, the chalk tray with 3 sticks. opt {groundY, night 0..1 (café string
 *       lights + a warm glow), wipe 0..1 (damp sponge sweep, left → right; also see drawWipe), glow 0..1 (hint rim), time}
 *   drawWipe(ctx, box, u, opt)  the sponge + wet streak alone, to draw ON TOP of the old picture/lines during a wipe;
 *       wipeEdge(box, u) → the screen x of the sponge's trailing edge (everything left of it is already clean).
 *   drawDot(ctx, x, y, label, state, opt)
 *       label {kind 'plain'|'color'|'shape'|'number'|'letter'|'animal'|'sum', value, color?, size? 'big'|'small', pips?,
 *              a?, b?, op?}  (null → plain)
 *       state 'future'|'active'|'decoy'|'done'|'pen'|'gone'
 *       opt {mode 'seq'|'pick' (future dots: seq → full dot at 0.85 alpha, otherwise a faint speck), pop 0..1.1, jig
 *            (signed scale offset), glow 0..1, alpha, time (s: pen ring pulse, glow pulse), seed}
 *   drawChalkLine(ctx, x0, y0, x1, y1, t, opt)   opt {seed, width (9), alpha (1)}; t 0..1 grows from A toward B.
 *   drawLiveLine(ctx, x0, y0, x1, y1, opt)       the finger's line: chalk at 0.8 alpha + a dashed tail + a dust tip.
 *   drawChalk(ctx, x, y, angle, opt)  a fat chalk stick with its worn TIP at (x, y); angle 0 = the stick runs up-right from
 *       the tip (radians, clockwise +); opt {press 0..1, len (64), color '#F4F1E8', shadow (true)}
 *   drawReveal(ctx, pic, st, u, opt)  the full-colour picture blooming in: a soft diagonal wipe (top-left → bottom-right)
 *       with a chalk-sparkle edge; uses TC.PaintArt.drawPicture(ctx, pic, st, opt) (opt.chalkRim defaults to true). u ≥ 1
 *       just draws the picture. opt {time, alpha, chalkRim}
 *   drawDust(ctx, x, y, r, alpha)  a chalk-dust puff (cached sprite; cheap enough for particles).
 *   Constants: DOT_R 34, CHALK '#F4F1E8', BOARD '#2B3236', FONT. clearCache().
 */
(function (TC) {
  'use strict';

  var TAU = Math.PI * 2;
  var CHALK = '#F4F1E8', BOARD = '#2B3236', BOARD_LT = '#343C41', BOARD_DK = '#222829';
  var WOOD = { base: '#B9824F', dark: '#8C5A30', light: '#D9A574', line: '#6E4424' };
  var STICKS = ['#F4F1E8', '#F5C6D6', '#F6E7A1'];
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
    if (TC.PaintArt && TC.PaintArt.pal) { var p = TC.PaintArt.pal(c); if (p) return p; }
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
  function noise1(seed, i) { var r = rng(String(seed) + ':' + i); return r() * 2 - 1; }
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

  // small LRU-ish caches
  var dotCache = {}, dotN = 0, lineCache = {}, lineN = 0, boardCache = null, dustSprite = null, revealCache = null;
  function clearCache() { dotCache = {}; dotN = 0; lineCache = {}; lineN = 0; boardCache = null; dustSprite = null; revealCache = null; }

  // ================================================================ chalk primitives
  /** A rough chalk circle outline (several jittered rings) of radius r, width w, around the origin. */
  function roughRing(ctx, r, w, seed, color, alpha) {
    var R = rng('ring' + seed), n = Math.max(20, Math.round(r * 0.9));
    for (var k = 0; k < 3; k++) {
      var ph = R() * TAU, amp = 0.9 + R() * 1.1;
      ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var a = i / n * TAU, rad = r + amp * Math.sin(a * 3 + ph) + (R() - 0.5) * 1.2 + (k - 1) * w * 0.12;
        var x = Math.cos(a) * rad, y = Math.sin(a) * rad;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.lineWidth = w * (k === 1 ? 0.8 : 0.55);
      ctx.strokeStyle = rgba(color, alpha * (k === 1 ? 0.95 : 0.55));
      ctx.stroke();
    }
  }
  /** Board-coloured specks (chalk grain gaps) over a region already drawn: a disc of radius r, n specks. */
  function grainDisc(ctx, r, n, seed, color, alpha, sz) {
    var R = rng('grain' + seed); ctx.fillStyle = rgba(color, alpha);
    for (var i = 0; i < n; i++) {
      var a = R() * TAU, d = Math.sqrt(R()) * r, s = (sz || 1.6) * (0.5 + R());
      ctx.fillRect(Math.cos(a) * d - s / 2, Math.sin(a) * d - s / 2, s, s * (0.6 + R() * 0.8));
    }
  }
  function chalkText(ctx, txt, x, y, size, color) {
    ctx.font = '800 ' + Math.round(size) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, size * 0.07); ctx.strokeStyle = rgba(color || CHALK, 0.9); ctx.strokeText(txt, x, y);   // extra-bold chalk
    ctx.fillStyle = color || CHALK; ctx.fillText(txt, x, y);

  }

  // ================================================================ DOTS
  function labelKey(l) {
    if (!l) return 'plain';
    return [l.kind, l.value, l.color || '', l.size || '', l.pips ? 1 : 0, l.a, l.b, l.op].join('|');
  }
  function isSmallLabel(l) { return l && l.kind === 'shape' && l.size === 'small'; }
  function sizeK(l) { return !l ? 1 : l.size === 'big' ? 1.16 : l.size === 'small' ? 0.82 : 1; }   // small ≥ 16 CSS px radius on iPhone

  /** The full dot (disc + ring + label), drawn centred on the origin at radius DOT_R·k. */
  function paintFullDot(ctx, label, R0, seed) {
    var l = label || { kind: 'plain' }, kind = l.kind || 'plain', c, rimW = 5 * R0 / DOT_R;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // soft dark halo so the dot lifts off the board
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(0, R0 * 0.08, R0 + rimW * 0.9, 0, TAU); ctx.fill();
    // inner fill
    var fill = '#3D474D';
    if (kind === 'color') { c = pal(l.value) || pal('red'); fill = c.base; }
    else if (kind === 'shape') fill = '#20272A';
    else if (kind === 'animal') fill = '#46525A';   // a darker slate disc: the pale animals pop (visual QA P2-3)
    else if (kind === 'plain') fill = CHALK;
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.fill();
    if (kind === 'color') {   // chalky pigment: a lighter top-left bloom, darker lower edge, grain specks of both
      var g = ctx.createRadialGradient(-R0 * 0.35, -R0 * 0.4, R0 * 0.05, 0, 0, R0);
      // dark pigments (purple, blue, red, green) read as "a dark dot" on the charcoal board: a stronger bloom + a light rim
      var darkHue = l.value === 'purple' || l.value === 'blue' || l.value === 'red' || l.value === 'green';
      g.addColorStop(0, rgba(c.light, darkHue ? 0.8 : 0.55)); g.addColorStop(0.55, rgba(c.base, 0)); g.addColorStop(1, rgba(c.dark, 0.35));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.2, 0, TAU); ctx.fill();
      grainDisc(ctx, R0 * 0.9, 70, seed, '#FFFFFF', 0.22, 1.5);
      grainDisc(ctx, R0 * 0.9, 50, seed + 7, c.dark, 0.35, 1.4);
      if (darkHue) roughRing(ctx, R0 - rimW * 1.5, 3 * R0 / DOT_R, seed + 5, c.light, 0.9);
    } else if (kind === 'plain') {
      grainDisc(ctx, R0 * 0.85, 40, seed, BOARD, 0.25, 1.6);
    } else if (kind !== 'animal') {
      grainDisc(ctx, R0 * 0.9, 40, seed, '#FFFFFF', 0.06, 1.6);
    }
    // the white chalk ring
    roughRing(ctx, R0, rimW, seed, CHALK, 1);
    // label
    var s = R0 / DOT_R;
    switch (kind) {
      case 'shape': {
        if (l.value === 'circle') {   // a chalk RING, so the circle never looks like a plain chalk dot (visual QA P2-4)
          var cc = pal(l.color);
          ctx.lineWidth = 11 * s; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, TAU); ctx.stroke();
          ctx.lineWidth = 7.5 * s; ctx.strokeStyle = cc ? cc.base : CHALK; ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, TAU); ctx.stroke();
          if (cc) roughRing(ctx, 18 * s, 2.5 * s, seed + 9, cc.light, 0.7);
          break;
        }
        var d = TC.Pictures && TC.Pictures.shapeD ? TC.Pictures.shapeD(l.value, 0, 0, 26 * s) : null;
        if (d && typeof Path2D !== 'undefined') {
          var p = new Path2D(d), sc = pal(l.color);
          ctx.lineWidth = 4 * s; ctx.strokeStyle = CHALK;
          ctx.fillStyle = sc ? sc.base : '#E6E1D4'; ctx.fill(p);
          if (sc) { ctx.save(); ctx.clip(p); grainDisc(ctx, 28 * s, 30, seed + 3, '#FFFFFF', 0.25, 1.4); ctx.restore(); }
          else { ctx.save(); ctx.clip(p); grainDisc(ctx, 28 * s, 40, seed + 3, BOARD, 0.16, 1.4); ctx.restore(); }
          ctx.stroke(p);
        }
        break;
      }
      case 'number': case 'letter': {
        var txt = String(l.value), pips = kind === 'number' && l.pips && +l.value >= 1 && +l.value <= 5 ? +l.value : 0;
        var fs = (txt.length > 2 ? 30 : txt.length > 1 ? 38 : 48) * s, ty = pips ? -7 * s : 2 * s;
        chalkText(ctx, txt, 0, ty, pips ? fs * 0.86 : fs, CHALK);
        if (pips) {
          var pr = 4.5 * s, gap = 10 * s;
          ctx.fillStyle = '#FFE9A0';
          for (var i = 0; i < pips; i++) { ctx.beginPath(); ctx.arc((i - (pips - 1) / 2) * gap, 19 * s, pr, 0, TAU); ctx.fill(); }
        }
        break;
      }
      case 'sum': {
        var t2 = l.a + ' ' + (l.op || '+') + ' ' + l.b;
        chalkText(ctx, t2, 0, 2 * s, (t2.length > 6 ? 17 : 21) * s, CHALK);
        break;
      }
      case 'animal': {
        if (TC.PaintArt && TC.PaintArt.drawIcon) {
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.4, 0, TAU); ctx.clip();
          ctx.translate(0, 3 * s);
          // a white sticker halo under the animal so its outline reads on the slate disc, then the animal, bigger
          // (canvas filters only; where ctx.filter is missing the halo is skipped)
          ctx.save(); ctx.filter = 'brightness(0) invert(1)';
          if (ctx.filter === 'brightness(0) invert(1)') [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(function (o) {
            ctx.save(); ctx.translate(o[0] * s, o[1] * s);
            TC.PaintArt.drawIcon(ctx, { kind: 'animal', animal: l.value, color: l.color || null }, 82 * s); ctx.restore();
          });
          ctx.restore();
          TC.PaintArt.drawIcon(ctx, { kind: 'animal', animal: l.value, color: l.color || null }, 82 * s);
          ctx.restore();
        }
        break;
      }
      default: break;
    }
    // chalk dust on the ring: tiny specks just outside
    var Rr = rng('dust' + seed); ctx.fillStyle = rgba(CHALK, 0.45);
    for (var k = 0; k < 10; k++) { var a = Rr() * TAU, dd = R0 + rimW * (0.6 + Rr() * 1.2), ss = 1 + Rr() * 1.4; ctx.fillRect(Math.cos(a) * dd, Math.sin(a) * dd, ss, ss); }
    ctx.restore();
  }
  /** A small solid chalk dot (done / pen / speck). */
  function paintSmallDot(ctx, r, seed, alpha) {
    ctx.save();
    ctx.fillStyle = rgba(CHALK, alpha); ctx.beginPath();
    var R = rng('sd' + seed), n = 18;
    for (var i = 0; i <= n; i++) { var a = i / n * TAU, rad = r * (1 + (R() - 0.5) * 0.12); if (i) ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    ctx.fill();
    if (r > 6) grainDisc(ctx, r * 0.85, Math.round(r * 1.5), seed, BOARD, 0.3 * alpha, 1.2);
    ctx.restore();
  }
  /** Cached sprite of a full dot: {c (canvas), half (units)} or null (no DOM). */
  function dotSprite(ctx, label, R0, seed) {
    var sc = scaleOf(ctx), bucket = Math.max(0.5, Math.round(sc * 4) / 4);
    var key = labelKey(label) + '#' + R0.toFixed(1) + '#' + bucket + '#' + (seed % 7);
    var hit = dotCache[key];
    if (hit) return hit;
    var half = R0 + 12, px = Math.ceil(half * 2 * bucket), c = makeCanvas(px, px);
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
    g.addColorStop(0, 'rgba(255,240,170,' + (0.75 * a).toFixed(3) + ')'); g.addColorStop(0.45, 'rgba(255,226,120,' + (0.35 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,226,120,0)');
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
    if (state === 'future' && !full) {   // a faint speck: nothing to read yet
      paintSmallDot(ctx, 10, seed, 0.35);
    } else if (state === 'done') {
      paintSmallDot(ctx, 12, seed, 1);
    } else if (state === 'pen') {
      var ph = (time * 1.4) % 1;
      if (glow > 0) drawGlow(ctx, 18, glow, time);
      ctx.lineWidth = 3; ctx.strokeStyle = rgba(CHALK, 0.55 * (1 - ph));
      ctx.beginPath(); ctx.arc(0, 0, 16 + 18 * ph, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(CHALK, 0.35);
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.stroke();
      paintSmallDot(ctx, 14, seed, 1);
    } else {
      if (state === 'future') ctx.globalAlpha *= 0.85;
      var R0 = (plainKind ? 22 : DOT_R) * sizeK(label);
      if (glow > 0) drawGlow(ctx, R0, glow, time);
      var sp = dotSprite(ctx, label, R0, seed);
      if (sp) ctx.drawImage(sp.c, -sp.half, -sp.half, sp.half * 2, sp.half * 2);
      else paintFullDot(ctx, label, R0, seed % 7);
      if (glow > 0) {   // a bright pulsing ring on top so the hint reads on any fill
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,236,150,' + (0.9 * glow * (0.6 + 0.4 * Math.sin(time * 5))).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(0, 0, R0 + 9, 0, TAU); ctx.stroke();
      }
    }
    ctx.restore();
    void isSmallLabel;
  }

  // ================================================================ CHALK LINES
  /** Stroke data for a line of length L along +x: 4 jittered strokes + grain gaps. Cached as Path2D when available. */
  function lineGeo(L, seed, w) {
    var key = seed + '|' + Math.round(L) + '|' + w;
    var hit = lineCache[key]; if (hit) return hit;
    var strokes = [], seg = 14, n = Math.max(1, Math.ceil(L / seg)), R = rng('line' + seed);
    var widths = [1.0, 0.72, 0.55, 0.42], alphas = [0.7, 0.55, 0.45, 0.35], offs = [0, 0.18, -0.2, 0.3];
    for (var k = 0; k < 4; k++) {
      var pts = [];
      for (var i = 0; i <= n; i++) {
        var x = Math.min(L, i * seg), j = noise1(seed + '/' + k, i) * (k ? 1.6 : 0.8);
        pts.push([x, offs[k] * w + j]);
      }
      strokes.push({ pts: pts, w: w * widths[k], a: alphas[k], path: null });
    }
    // grain: board-coloured specks along the line (gaps in the chalk), and a few loose dust specks outside it
    var specks = [], dust = [], m = Math.round(L / 3.2);
    for (var q = 0; q < m; q++) specks.push([R() * L, (R() - 0.5) * w * 0.95, 0.8 + R() * 1.8, 0.6 + R() * 1.2]);
    for (q = 0; q < Math.round(L / 22); q++) dust.push([R() * L, (R() < 0.5 ? -1 : 1) * (w * 0.55 + R() * w * 0.5), 0.8 + R() * 1.2]);
    var geo = { strokes: strokes, specks: specks, dust: dust, sp: null, dp: null };
    if (typeof Path2D !== 'undefined') {
      strokes.forEach(function (s) { var p = new Path2D(); s.pts.forEach(function (q2, i2) { if (i2) p.lineTo(q2[0], q2[1]); else p.moveTo(q2[0], q2[1]); }); s.path = p; });
      geo.sp = new Path2D(); specks.forEach(function (s) { geo.sp.rect(s[0], s[1] - s[3] / 2, s[2], s[3]); });
      geo.dp = new Path2D(); dust.forEach(function (s) { geo.dp.rect(s[0], s[1], s[2], s[2]); });
    }
    if (lineN > 200) { lineCache = {}; lineN = 0; }
    lineN++;
    return (lineCache[key] = geo);
  }
  function strokeGeo(ctx, geo, len, w, alpha, tipR) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    geo.strokes.forEach(function (s) {
      ctx.lineWidth = s.w; ctx.strokeStyle = rgba(CHALK, s.a * alpha);
      if (s.path) ctx.stroke(s.path);
      else { ctx.beginPath(); s.pts.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke(); }
    });
    ctx.fillStyle = rgba(BOARD, 0.55 * alpha);
    if (geo.sp) ctx.fill(geo.sp); else geo.specks.forEach(function (s) { ctx.fillRect(s[0], s[1] - s[3] / 2, s[2], s[3]); });
    ctx.fillStyle = rgba(CHALK, 0.35 * alpha);
    if (geo.dp) ctx.fill(geo.dp); else geo.dust.forEach(function (s) { ctx.fillRect(s[0], s[1], s[2], s[2]); });
    void len; void tipR;
  }
  function drawChalkLine(ctx, x0, y0, x1, y1, t, opt) {
    opt = opt || {};
    t = t == null ? 1 : clamp01(t); if (!(t > 0)) return;
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    var w = opt.width || LINE_W, alpha = opt.alpha == null ? 1 : clamp01(opt.alpha), seed = opt.seed == null ? 1 : opt.seed;
    if (!(alpha > 0)) return;
    var geo = lineGeo(L, seed, w), end = L * t;
    ctx.save();
    ctx.translate(x0, y0); ctx.rotate(Math.atan2(dy, dx));
    if (t < 1) { ctx.beginPath(); ctx.rect(-w * 2, -w * 3, end + w * 2, w * 6); ctx.clip(); }
    strokeGeo(ctx, geo, L, w, alpha);
    ctx.restore();
    if (t < 1) {   // the fresh round tip (clipping cut the cap off)
      ctx.save(); ctx.fillStyle = rgba(CHALK, 0.8 * alpha);
      ctx.beginPath(); ctx.arc(x0 + dx / L * end, y0 + dy / L * end, w * 0.46, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
  function drawLiveLine(ctx, x0, y0, x1, y1, opt) {
    opt = opt || {};
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 2) return;
    var w = opt.width || LINE_W, alpha = (opt.alpha == null ? 1 : clamp01(opt.alpha)) * 0.8, ux = dx / L, uy = dy / L;
    var tail = Math.min(70, L * 0.4), solid = L - tail;
    if (solid > 2) {
      // the solid part: the same chalk look, jitter keyed by distance so it does not shimmer while the finger moves
      var geo = lineGeo(Math.ceil(solid / 14) * 14 + 14, opt.seed == null ? 'live' : opt.seed, w);
      ctx.save(); ctx.translate(x0, y0); ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath(); ctx.rect(-w * 2, -w * 3, solid + w * 0.5, w * 6); ctx.clip();
      strokeGeo(ctx, geo, solid, w, alpha);
      ctx.restore();
    }
    // the dashed tail towards the finger, fading in
    ctx.save(); ctx.lineCap = 'round';
    var dash = 12, gap = 10;
    for (var s = Math.max(0, solid) + gap * 0.5, k = 0; s < L - 4; s += dash + gap, k++) {
      var e = Math.min(L - 4, s + dash), f = 1 - (s - solid) / Math.max(1, tail) * 0.55;
      ctx.lineWidth = w * 0.75; ctx.strokeStyle = rgba(CHALK, alpha * Math.max(0.25, f));
      ctx.beginPath(); ctx.moveTo(x0 + ux * s, y0 + uy * s); ctx.lineTo(x0 + ux * e, y0 + uy * e); ctx.stroke();
    }
    ctx.restore();
    drawDust(ctx, x1, y1, w * 1.3, 0.55 * alpha);
  }

  // ================================================================ CHALK STICK
  function drawChalk(ctx, x, y, angle, opt) {
    opt = opt || {};
    var len = opt.len || 64, wd = len * 0.3, press = clamp01(opt.press), col = opt.color || CHALK;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((angle || 0) - Math.PI / 4);   // local +x runs from the tip toward the butt (up-right at angle 0)
    ctx.scale(1 - 0.08 * press, 1 + 0.07 * press);
    ctx.lineJoin = 'round';
    if (opt.shadow !== false) {   // a soft shadow on the board, offset down-right in screen space
      ctx.save(); ctx.rotate(-((angle || 0) - Math.PI / 4)); ctx.translate(4, 7); ctx.rotate((angle || 0) - Math.PI / 4);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); rr(ctx, 2, -wd / 2, len, wd, wd * 0.4); ctx.fill(); ctx.restore();
    }
    // body: a worn, rounded tip at 0, a flat butt at len
    ctx.beginPath();
    ctx.moveTo(len, -wd / 2); ctx.lineTo(wd * 0.75, -wd / 2);
    ctx.quadraticCurveTo(0, -wd * 0.42, 0, 0); ctx.quadraticCurveTo(0, wd * 0.42, wd * 0.75, wd / 2);
    ctx.lineTo(len, wd / 2); ctx.quadraticCurveTo(len + wd * 0.12, 0, len, -wd / 2); ctx.closePath();
    var g = ctx.createLinearGradient(0, -wd / 2, 0, wd / 2);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.35, col); g.addColorStop(1, col === CHALK ? '#CFC9BB' : rgba(col, 1));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1.2, len * 0.025); ctx.strokeStyle = 'rgba(120,112,98,0.75)'; ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, wd * 0.18, len + 4, wd);   // lower shade
    var R = rng('stick' + col);
    ctx.fillStyle = 'rgba(150,140,124,0.35)';
    for (var i = 0; i < 26; i++) ctx.fillRect(wd * 0.5 + R() * (len - wd * 0.5), (R() - 0.5) * wd, 1 + R() * 1.6, 1 + R() * 1.2);
    ctx.restore();
    // the butt end face + a highlight stripe
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(wd * 0.9, -wd * 0.3, len - wd * 1.2, Math.max(1.5, wd * 0.12));
    ctx.beginPath(); ctx.ellipse(len, 0, wd * 0.1, wd * 0.48, 0, 0, TAU); ctx.fillStyle = 'rgba(200,192,176,0.9)'; ctx.fill();
    // dust at the tip
    ctx.fillStyle = rgba(CHALK, 0.6);
    for (i = 0; i < 6; i++) { var a = Math.PI * (0.5 + R()), d = wd * (0.2 + R() * 0.5); ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.6, 1.6); }
    ctx.restore();
  }

  // ================================================================ DUST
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
    var R = rng('dust');
    for (var i = 0; i < 7; i++) {
      var a = R() * TAU, d = r * 0.35 * R(), rr2 = r * (0.35 + R() * 0.3), cx = Math.cos(a) * d, cy = Math.sin(a) * d;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr2);
      g.addColorStop(0, rgba(CHALK, 0.42 * alpha)); g.addColorStop(1, rgba(CHALK, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr2, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = rgba(CHALK, 0.8 * alpha);
    for (i = 0; i < 22; i++) { var b = R() * TAU, e = r * (0.2 + 0.75 * R()), s = 1 + R() * 2.2; ctx.fillRect(Math.cos(b) * e, Math.sin(b) * e, s, s); }
  }
  function drawDust(ctx, x, y, r, alpha) {
    alpha = alpha == null ? 1 : clamp01(alpha); if (!(alpha > 0) || !(r > 0)) return;
    var sp = dustSpriteGet();
    ctx.save(); ctx.globalAlpha *= alpha;
    if (sp) { var k = r / 52; ctx.drawImage(sp, x - 64 * k, y - 64 * k, 128 * k, 128 * k); }
    else { ctx.translate(x, y); paintDust(ctx, r, 1); }
    ctx.restore();
  }

  // ================================================================ BOARD
  function frameOf(box) { return box.frame || Math.max(14, Math.min(34, Math.min(box.w, box.h) * 0.06)); }
  function woodGrad(ctx, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, WOOD.light); g.addColorStop(0.45, WOOD.base); g.addColorStop(1, WOOD.dark); return g;
  }
  function legPath(ctx, xTop, yTop, xFoot, yFoot, w) {
    var dx = xFoot - xTop, dy = yFoot - yTop, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
    ctx.beginPath(); ctx.moveTo(xTop + nx, yTop + ny); ctx.lineTo(xFoot + nx * 0.85, yFoot + ny * 0.85);
    ctx.lineTo(xFoot - nx * 0.85, yFoot - ny * 0.85); ctx.lineTo(xTop - nx, yTop - ny); ctx.closePath();
  }
  /** The board surface (charcoal + smudges + residue), cached as an image per size and device scale. */
  function boardSurface(ctx, w, h, rad) {
    var sc = Math.max(0.5, Math.round(scaleOf(ctx) * 4) / 4), key = Math.round(w) + 'x' + Math.round(h) + '@' + sc;
    if (boardCache && boardCache.key === key) return boardCache.c;
    var c = makeCanvas(w * sc, h * sc); if (!c) return null;
    var g = c.getContext('2d'); if (!g) return null;
    g.scale(sc, sc);
    paintSurface(g, w, h, rad);
    boardCache = { key: key, c: c };
    return c;
  }
  function paintSurface(g, w, h, rad) {
    g.save(); g.beginPath(); rr(g, 0, 0, w, h, rad); g.clip();
    g.fillStyle = BOARD; g.fillRect(0, 0, w, h);
    var vg = g.createRadialGradient(w * 0.45, h * 0.4, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(255,255,255,0.035)'); vg.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    var R = rng('board'), i, k;
    // eraser smudges: wide soft arcs (0.04–0.07 white)
    g.lineCap = 'round';
    for (i = 0; i < 9; i++) {
      var cx = R() * w, cy = R() * h, r = Math.min(w, h) * (0.18 + R() * 0.3), a0 = R() * TAU, sw = Math.min(w, h) * (0.05 + R() * 0.07);
      g.lineWidth = sw; g.strokeStyle = 'rgba(255,255,255,' + (0.04 + R() * 0.03).toFixed(3) + ')';
      g.beginPath(); g.arc(cx, cy, r, a0, a0 + 0.8 + R() * 1.6); g.stroke();
    }
    for (i = 0; i < 5; i++) {   // horizontal eraser strokes
      var y = R() * h, x = R() * w * 0.6;
      g.lineWidth = Math.min(w, h) * (0.04 + R() * 0.05); g.strokeStyle = 'rgba(255,255,255,' + (0.03 + R() * 0.03).toFixed(3) + ')';
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.15, y - 8, x + w * 0.3, y + 10, x + w * (0.3 + R() * 0.3), y + (R() - 0.5) * 20); g.stroke();
    }
    // ghosts of old chalk lines
    g.lineWidth = 3;
    for (i = 0; i < 6; i++) {
      g.strokeStyle = 'rgba(255,255,255,0.035)';
      var px = R() * w, py = R() * h; g.beginPath(); g.moveTo(px, py);
      for (k = 0; k < 3; k++) { px += (R() - 0.5) * w * 0.3; py += (R() - 0.5) * h * 0.3; g.lineTo(px, py); }
      g.stroke();
    }
    // fine chalk residue grain
    var n = Math.round(w * h / 260);
    for (i = 0; i < n; i++) {
      g.fillStyle = R() < 0.8 ? 'rgba(255,255,255,' + (0.03 + R() * 0.06).toFixed(3) + ')' : 'rgba(0,0,0,0.12)';
      var s = 0.8 + R() * 1.6; g.fillRect(R() * w, R() * h, s, s);
    }
    // inner shadow under the frame
    g.lineWidth = 14; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); rr(g, -5, -5, w + 10, h + 10, rad + 4); g.stroke();
    g.restore();
  }
  function stringLights(ctx, X, Y, WW, F, night, time) {
    var y0 = Y - F * 0.15, sag = F * 1.3, n = 9, x0 = X - F * 0.4, x1 = X + WW + F * 0.4;
    function at(t) { return [x0 + (x1 - x0) * t, y0 + sag * 4 * t * (1 - t) * 0.55 + Math.sin(t * Math.PI * 3) * F * 0.08]; }
    ctx.save();
    ctx.lineWidth = Math.max(1.5, F * 0.08); ctx.strokeStyle = '#3B3330';
    ctx.beginPath(); for (var i = 0; i <= 40; i++) { var p = at(i / 40); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke();
    var br = Math.max(4, F * 0.26);
    for (i = 0; i < n; i++) {
      var q = at((i + 0.5) / n), tw = 0.8 + 0.2 * Math.sin((time || 0) * 2.3 + i * 1.7);
      if (night > 0) {
        var hg = ctx.createRadialGradient(q[0], q[1] + br, 0, q[0], q[1] + br, br * 5);
        hg.addColorStop(0, 'rgba(255,217,138,' + (0.55 * night * tw).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(255,217,138,0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(q[0], q[1] + br, br * 5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#4A403A'; ctx.fillRect(q[0] - br * 0.35, q[1] - br * 0.2, br * 0.7, br * 0.6);
      ctx.beginPath(); ctx.ellipse(q[0], q[1] + br * 0.95, br * 0.62, br * 0.85, 0, 0, TAU);
      ctx.fillStyle = night > 0 ? 'rgba(255,' + Math.round(226 + 20 * tw) + ',160,' + (0.55 + 0.45 * night).toFixed(3) + ')' : '#EFE6D2'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(90,70,50,0.6)'; ctx.stroke();
    }
    ctx.restore();
  }
  function drawBoard(ctx, box, opt) {
    opt = opt || {};
    var x = box.x, y = box.y, w = box.w, h = box.h, F = frameOf(box), night = clamp01(opt.night), time = opt.time || 0;
    var X = x - F, Y = y - F, WW = w + 2 * F, HH = h + 2 * F, R0 = F * 0.45;
    var foot = opt.groundY != null ? Math.max(Y + HH + F, opt.groundY) : Y + HH + Math.min(h * 0.28, 120);
    var lw = Math.max(10, F * 0.75);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // A-frame: back legs (darker, splayed further), shadow, front legs, a spreader bar
    ctx.fillStyle = 'rgba(40,36,30,0.2)'; ctx.beginPath(); ctx.ellipse(x + w / 2, foot + 2, WW * 0.48, Math.max(6, F * 0.4), 0, 0, TAU); ctx.fill();
    [[X + F * 1.4, X - F * 0.6], [X + WW - F * 1.4, X + WW + F * 0.6]].forEach(function (q) {
      legPath(ctx, q[0], Y + HH * 0.2, q[1] + (q[1] < x ? F * 0.9 : -F * 0.9), foot - 3, lw * 0.85);
      ctx.fillStyle = WOOD.dark; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = WOOD.line; ctx.stroke();
    });
    [[X + F * 0.5, X - F * 0.9], [X + WW - F * 0.5, X + WW + F * 0.9]].forEach(function (q) {
      legPath(ctx, q[0], Y + F * 0.4, q[1], foot, lw);
      ctx.fillStyle = woodGrad(ctx, Math.min(q[0], q[1]) - lw, 0, Math.max(q[0], q[1]) + lw, 0); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = WOOD.line; ctx.stroke();
    });
    var by = Y + HH + (foot - Y - HH) * 0.55;
    ctx.beginPath(); rr(ctx, X - F * 0.2, by - lw * 0.22, WW + F * 0.4, lw * 0.44, lw * 0.2);
    ctx.fillStyle = WOOD.dark; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = WOOD.line; ctx.stroke();
    if (opt.glow > 0) {
      ctx.beginPath(); rr(ctx, X - 6, Y - 6, WW + 12, HH + 12, R0 + 6);
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,226,120,' + (0.5 * clamp01(opt.glow)).toFixed(3) + ')'; ctx.stroke();
    }
    // frame
    ctx.fillStyle = 'rgba(30,24,18,0.28)'; ctx.beginPath(); rr(ctx, X + 4, Y + 8, WW, HH, R0); ctx.fill();
    ctx.beginPath(); rr(ctx, X, Y, WW, HH, R0); ctx.fillStyle = woodGrad(ctx, X, Y, X, Y + HH); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(110,68,36,0.3)'; ctx.lineWidth = 1.6;
    for (var gi = 0; gi < 3; gi++) {
      var yy = Y + F * (0.25 + gi * 0.24), yb = Y + HH - F * (0.25 + gi * 0.24), xl = X + F * (0.25 + gi * 0.24), xr = X + WW - F * (0.25 + gi * 0.24);
      ctx.beginPath(); ctx.moveTo(X, yy); ctx.bezierCurveTo(X + WW * 0.3, yy - 2, X + WW * 0.6, yy + 3, X + WW, yy - 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X, yb); ctx.bezierCurveTo(X + WW * 0.35, yb + 2, X + WW * 0.7, yb - 3, X + WW, yb + 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xl, Y); ctx.bezierCurveTo(xl - 2, Y + HH * 0.4, xl + 3, Y + HH * 0.7, xl, Y + HH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xr, Y); ctx.bezierCurveTo(xr + 2, Y + HH * 0.3, xr - 3, Y + HH * 0.6, xr, Y + HH); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,236,200,0.35)'; ctx.fillRect(X, Y, WW, Math.max(2, F * 0.16));
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = WOOD.line; ctx.beginPath(); rr(ctx, X, Y, WW, HH, R0); ctx.stroke();
    // board surface
    var rad = F * 0.2, surf = boardSurface(ctx, w, h, rad);
    if (surf) ctx.drawImage(surf, x, y, w, h);
    else { ctx.save(); ctx.translate(x, y); paintSurface(ctx, w, h, rad); ctx.restore(); }
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(70,44,22,0.8)'; ctx.beginPath(); rr(ctx, x, y, w, h, rad); ctx.stroke();
    // night: a warm glow so the board stays clear
    if (night > 0) {
      var cg = ctx.createRadialGradient(x + w / 2, y - h * 0.05, 0, x + w / 2, y + h * 0.3, Math.max(w, h) * 0.8);
      cg.addColorStop(0, 'rgba(255,217,138,' + (0.16 * night).toFixed(3) + ')'); cg.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = cg; ctx.fillRect(x, y, w, h);
    }
    // wipe streak on the board itself
    if (opt.wipe > 0 && opt.wipe < 1) paintWipe(ctx, box, clamp01(opt.wipe), false);
    // chalk tray on the bottom rail + 3 sticks
    var ty = Y + HH - F * 0.2, th = Math.max(8, F * 0.55);
    ctx.beginPath(); rr(ctx, X + F * 0.3, ty, WW - F * 0.6, th, th * 0.3);
    ctx.fillStyle = woodGrad(ctx, 0, ty, 0, ty + th); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = WOOD.line; ctx.stroke();
    ctx.fillStyle = 'rgba(244,241,232,0.35)'; ctx.fillRect(X + F * 0.6, ty + 1.5, WW - F * 1.2, Math.max(1.5, th * 0.14));   // chalk dust in the tray
    var sl = Math.max(26, Math.min(70, w * 0.07));
    [[0.66, STICKS[0], -0.05], [0.74, STICKS[1], 0.04], [0.8, STICKS[2], -0.02]].forEach(function (q) {
      drawChalk(ctx, X + WW * q[0], ty + th * 0.05, Math.PI / 4 + q[2], { len: sl, color: q[1], shadow: false });
    });
    // café string lights (always there, lit at night)
    stringLights(ctx, X, Y, WW, F, night, time);
    ctx.restore();
  }
  function wipeGeo(box, u) { var band = box.w * 0.22; return { band: band, lead: box.x - band + (box.w + band * 2) * clamp01(u), sw: Math.max(36, band * 0.55) }; }
  /** Screen x left of which the old drawing is already wiped away (the middle of the sponge). */
  function wipeEdge(box, u) { var g = wipeGeo(box, u); return g.lead - g.sw * 0.5; }
  /** The wet streak (and optionally the sponge) of a wipe at progress u: the sponge's leading edge at x = lead. */
  function paintWipe(ctx, box, u, sponge) {
    var x = box.x, y = box.y, w = box.w, h = box.h, G = wipeGeo(box, u), band = G.band, lead = G.lead;
    ctx.save(); ctx.beginPath(); rr(ctx, x, y, w, h, frameOf(box) * 0.2); ctx.clip();
    var g = ctx.createLinearGradient(lead - band * 2.2, 0, lead, 0);
    g.addColorStop(0, 'rgba(18,22,24,0)'); g.addColorStop(0.6, 'rgba(18,22,24,0.22)'); g.addColorStop(1, 'rgba(18,22,24,0.38)');
    ctx.fillStyle = g; ctx.fillRect(lead - band * 2.2, y, band * 2.2, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2;   // streaks
    for (var i = 0; i < 7; i++) { var yy = y + h * (0.08 + i * 0.14); ctx.beginPath(); ctx.moveTo(lead - band * 2, yy); ctx.lineTo(lead - 4, yy + (i % 2 ? 3 : -3)); ctx.stroke(); }
    ctx.restore();
    if (sponge) {
      var sw = G.sw, sh = Math.min(h * 0.9, Math.max(80, h * 0.5)), sy = y + h * 0.5 - sh / 2 + Math.sin(u * 9) * h * 0.18;
      sy = Math.max(y + 4, Math.min(y + h - sh - 4, sy));
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); rr(ctx, lead - sw + 5, sy + 7, sw, sh, sw * 0.28); ctx.fill();
      ctx.beginPath(); rr(ctx, lead - sw, sy, sw, sh, sw * 0.28);
      var sg = ctx.createLinearGradient(lead - sw, 0, lead, 0); sg.addColorStop(0, '#E6D49A'); sg.addColorStop(1, '#F4E7B8');
      ctx.fillStyle = sg; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#B79F5E'; ctx.stroke();
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(183,159,94,0.55)'; var R = rng('sponge');
      for (i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(lead - sw + R() * sw, sy + R() * sh, 1.5 + R() * 3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(120,150,160,0.35)'; ctx.fillRect(lead - sw, sy + sh * 0.78, sw, sh * 0.22);   // wet bottom
      ctx.restore();
      ctx.restore();
    }
  }
  function drawWipe(ctx, box, u, opt) {
    u = clamp01(u); if (u <= 0 || u >= 1) return;
    paintWipe(ctx, box, u, !(opt && opt.sponge === false));
  }

  // ================================================================ REVEAL
  function picImage(ctx, pic, st, opt) {
    var sc = Math.max(0.5, Math.round(scaleOf(ctx) * 4) / 4), rim = opt.chalkRim !== false;
    if (revealCache && revealCache.pic === pic && revealCache.sc === sc && revealCache.rim === rim && revealCache.st === st && revealCache.under === opt.under) return revealCache;
    var pad = 20, c = makeCanvas((600 + pad * 2) * sc, (400 + pad * 2) * sc); if (!c) return null;
    var g = c.getContext('2d'); if (!g) return null;
    g.scale(sc, sc); g.translate(pad, pad);
    TC.PaintArt.drawPicture(g, pic, st, { time: opt.time || 0, chalkRim: rim, under: opt.under });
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
    if (!pic || !TC.PaintArt || !TC.PaintArt.drawPicture) return;
    u = clamp01(u); if (u <= 0) return;
    var popt = { time: opt.time, chalkRim: opt.chalkRim !== false, under: opt.under };
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (u >= 1) { TC.PaintArt.drawPicture(ctx, pic, st, popt); ctx.restore(); return; }
    var bb = picBox(pic), lo = bb[0] + DIAG * bb[1], hi = bb[2] + DIAG * bb[3];
    var soft = 90, front = lo + (hi - lo + soft) * u;   // value of x + DIAG·y at the front (u 0 → nothing, 1 → all)
    var img = picImage(ctx, pic, st, opt);
    if (img && img.tmp) {
      var tg = img.tmp.getContext('2d'), W2 = img.c.width, H2 = img.c.height, k = img.sc;
      tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, W2, H2);
      tg.drawImage(img.c, 0, 0);
      tg.globalCompositeOperation = 'destination-in';
      tg.setTransform(k, 0, 0, k, img.pad * k, img.pad * k);
      // gradient along the (1, DIAG) direction, opaque behind the front, transparent ahead of it
      var n2 = 1 + DIAG * DIAG, a0 = (front - soft) / n2, a1 = front / n2;
      var gr = tg.createLinearGradient(a0, a0 * DIAG, a1, a1 * DIAG);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      tg.fillStyle = gr; tg.fillRect(-img.pad, -img.pad, 600 + img.pad * 2, 400 + img.pad * 2);
      tg.globalCompositeOperation = 'source-over'; tg.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(img.tmp, -img.pad, -img.pad, 600 + img.pad * 2, 400 + img.pad * 2);
    } else {   // no offscreen canvas: hard clip
      ctx.save(); ctx.beginPath(); ctx.moveTo(-40, -40); ctx.lineTo(front - soft / 2 + 40 * DIAG, -40);
      ctx.lineTo(front - soft / 2 - 440 * DIAG, 440); ctx.lineTo(-40, 440); ctx.closePath(); ctx.clip();
      TC.PaintArt.drawPicture(ctx, pic, st, popt); ctx.restore();
    }
    // chalk sparkles riding the front
    var R = rng('rev' + (pic.id || '')), t = opt.time || 0, fx = front - soft * 0.5;
    ctx.save();
    for (var i = 0; i < 16; i++) {
      var yy = bb[1] + R() * (bb[3] - bb[1]), xx = fx - DIAG * yy + (R() - 0.5) * 40;
      if (xx < bb[0] - 10 || xx > bb[2] + 10) continue;
      var tw = 0.55 + 0.45 * Math.sin(t * 9 + i * 1.9), sz = (5 + R() * 8) * tw;
      ctx.fillStyle = 'rgba(255,252,236,' + (0.85 * tw).toFixed(3) + ')';
      ctx.beginPath();
      for (var j = 0; j < 8; j++) { var q = j % 2 ? sz * 0.28 : sz, an = j * Math.PI / 4 + i; ctx.lineTo(xx + Math.cos(an) * q, yy + Math.sin(an) * q); }
      ctx.closePath(); ctx.fill();
      if (i % 3 === 0) drawDust(ctx, xx, yy, 14 + R() * 10, 0.5);
    }
    ctx.restore();
    ctx.restore();
  }

  TC.ChalkArt = {
    drawBoard: drawBoard, drawWipe: drawWipe, wipeEdge: wipeEdge, drawDot: drawDot, drawChalkLine: drawChalkLine,
    drawLiveLine: drawLiveLine, drawChalk: drawChalk, drawReveal: drawReveal, drawDust: drawDust, clearCache: clearCache,
    DOT_R: DOT_R, LINE_W: LINE_W, CHALK: CHALK, BOARD: BOARD, BOARD_LT: BOARD_LT, BOARD_DK: BOARD_DK, STICKS: STICKS, FONT: FONT,
    frameOf: frameOf
  };
})(typeof window !== 'undefined' ? (window.TC = window.TC || {}) : (global.TC = global.TC || {}));
