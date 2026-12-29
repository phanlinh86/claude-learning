/* Coco's Oasis Dots — OD.SandArt (character artist B), DESIGN §0 / §3 / §4.2. Everything is drawn by code on a 2D canvas.
 * Node-safe at load (no DOM is touched until something is drawn). Deterministic: every sparkle comes from a seed (+ opt.time).
 *
 * Coordinates: drawDot / drawChalkLine / drawLiveLine / drawReveal / drawDust draw in the CURRENT transform — render calls
 * them with the board transform (origin = picture top-left, 1 unit = 1 picture px of the 600 × 400 box). drawBoard works in
 * whatever space `box` is given in (screen px). drawChalk (Glim) draws at the current transform too (size from opt.len).
 *
 *   drawBoard(ctx, box, opt)   box = {x, y, w, h, frame?} = layout.canvas (the inner tile area) + frame thickness F
 *       (default clamp(0.06·min(w, h), 14, 34)). Draws the TILE WALL (environment artist): deep-teal glazed tiles in a carved
 *       sandstone frame (top rail centred on y − F/2) with a pointed-arch crest (inset star-tile), two sandstone pillars down
 *       to opt.groundY and a clay pot at each foot. opt {groundY, winter 0..1 (alias night: the crest lantern lit + a warm glow
 *       on the tiles, lantern pots), season 'spring'|'summer'|'autumn'|'winter' | 0..3 (the pot plants; default from winter),
 *       wipe 0..1 (the ripple rinse sweeping left → right; also see drawWipe), glow 0..1 (hint rim), time}
 *   drawWipe(ctx, box, u, opt)  the ripple-rinse band alone (light-aqua wave + 3 ripple lines, the old dots sparkle out),
 *       drawn ON TOP of the old picture / lines; wipeEdge(box, u) → the screen x of the band's trailing edge (left: clean).
 *   drawDot(ctx, x, y, label, state, opt)   a PEBBLE dot: smooth round disc r DOT_R 34, pale-cream rim #FFF3DA (5 px) with a
 *       thin dark outer edge, a soft contact shadow and a glossy white highlight top-left
 *       label {kind 'plain'|'color'|'shape'|'number'|'letter'|'animal'|'sum', value, color?, size? 'big'|'small', pips?,
 *              a?, b?, op?}  (null → plain: a sandy pebble with a little aqua drop; colour = glossy answer-coloured
 *              pebble; shapes / numbers / letters / animals / sums on a slate-teal pebble #2E5F6B)
 *       state 'future'|'active'|'decoy'|'done'|'pen'|'gone'   (done = a small shiny water drop, pen = a brighter drop
 *              with a pulsing ripple ring, pick-mode future = a tiny faint bubble)
 *       opt {mode 'seq'|'pick' (future dots: seq → full dot at 0.85 alpha, otherwise a speck), pop 0..1.1, jig
 *            (signed scale offset), glow 0..1 (warm white hint halo), alpha, time (s: glints, ripple, glow pulse), seed}
 *   drawChalkLine(ctx, x0, y0, x1, y1, t, opt)   the WATER STREAM: outer glow, mid, near-white core + a flow shimmer (2–3
 *       light dashes travelling A → B every 1.6 s of opt.time) + 2–4 droplet sparkles from opt.seed. opt {seed, width
 *       (9 = the mid stroke), alpha (1), time}; t 0..1 grows from A toward B with a splash crown at the tip while t < 1.
 *   drawLiveLine(ctx, x0, y0, x1, y1, opt)       the finger's stream: the same at 0.8 alpha + a dotted tail of drops + a splash tip.
 *   drawChalk(ctx, x, y, angle, opt)  ZIP THE DRAGONFLY (≈ 0.8·len long, 51 px at len 64): a chubby turquoise dragonfly in side
 *       view whose HEAD is AT (x, y); angle 0 = the body runs up-right from the head (radians, clockwise +); never upside
 *       down; four lilac wings flicker with opt.time. opt {press 0..1 (squash), len, time, shadow (false: no soft aqua aura)}
 *   drawReveal(ctx, pic, st, u, opt)  the full-colour picture blooming in: a soft diagonal wipe (top-left → bottom-right)
 *       with a star-sparkle edge; uses OD.PaintArt.drawPicture(ctx, pic, st, opt) (opt.chalkRim defaults to true = the soft
 *       cream rim). u ≥ 1 just draws the picture. opt {time, alpha, chalkRim, under}
 *   drawDust(ctx, x, y, r, alpha)  a little puff of 6 aqua-white droplets + one twinkle (cached sprite; cheap enough for particles).
 *   Constants: DOT_R 34, LINE_W 9, CHALK (water stream core), BOARD (teal tile), RIM, STITCH, FONT. clearCache().
 */
(function (OD) {
  'use strict';

  var TAU = Math.PI * 2;
  var CHALK = '#F0FCFF', BOARD = '#1F4F5B', BOARD_LT = '#2A6271', BOARD_DK = '#153A44';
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
    if (OD.PALETTE && OD.PALETTE[c] && OD.PALETTE[c].base) return OD.PALETTE[c];
    if (OD.PaintArt && OD.PaintArt.pal) { var p = OD.PaintArt.pal(c); if (p) return p; }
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

  // ================================================================ pebble helpers (character artist A)
  var PEBBLE_RIM = '#FFF3DA', PEBBLE_SLATE = '#2E5F6B', PEBBLE_EDGE = 'rgba(8,36,44,0.45)';
  var ANIMAL_DISC = ['#CFEDE8', '#B4DDD6'];   // pale mint pebble for animal stickers (the tan / olive desert animals pop on it)
  var AQUA = '#BFEFF5', AQUA_MID = 'rgb(160,228,245)', AQUA_GLOW = 'rgb(110,205,230)', STREAM_CORE = '#F0FCFF';
  /** A few soft stone speckles over a disc of radius r (very subtle; deterministic from the seed). */
  function stoneSpeckles(ctx, r, n, seed, light, dark) {
    var R = rng('pebble' + seed);
    for (var i = 0; i < n; i++) {
      var a = R() * TAU, d = Math.sqrt(R()) * r, s = 0.6 + R() * 1.1;
      ctx.fillStyle = R() < 0.55 ? light : dark;
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, s, 0, TAU); ctx.fill();
    }
  }
  function starText(ctx, txt, x, y, size, color) {
    ctx.font = '800 ' + Math.round(size) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = 'rgba(8,36,44,0.6)'; ctx.strokeText(txt, x, y + size * 0.03);
    ctx.lineWidth = Math.max(2, size * 0.06); ctx.strokeStyle = rgba(color || CREAM, 0.9); ctx.strokeText(txt, x, y);
    ctx.fillStyle = color || CREAM; ctx.fillText(txt, x, y);
  }

  // ================================================================ DOTS (pebble dots)
  function labelKey(l) {
    if (!l) return 'plain';
    return [l.kind, l.value, l.color || '', l.size || '', l.pips ? 1 : 0, l.a, l.b, l.op].join('|');
  }
  function sizeK(l) { return !l ? 1 : l.size === 'big' ? 1.16 : l.size === 'small' ? 0.82 : 1; }   // small ≥ 16 CSS px radius on iPhone
  function darkHueOf(l) { return l && (l.value === 'purple' || l.value === 'blue' || l.value === 'red' || l.value === 'green'); }

  /** The full pebble dot (shadow, smooth disc, pale-cream rim, label, glossy highlight), centred on the origin at radius R0. */
  function paintFullDot(ctx, label, R0, seed) {
    var l = label || { kind: 'plain' }, kind = l.kind || 'plain', c, rimW = 5 * R0 / DOT_R, s = R0 / DOT_R, Ri = R0 - rimW * 0.2;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // a soft contact shadow (lower right) so the pebble sits ON the tiles
    ctx.fillStyle = 'rgba(6,28,34,0.38)'; ctx.beginPath(); ctx.ellipse(R0 * 0.06, R0 * 0.14, R0 + rimW * 0.7, R0 + rimW * 0.55, 0, 0, TAU); ctx.fill();
    // inner fill
    var fill = PEBBLE_SLATE;
    if (kind === 'color') { c = pal(l.value) || pal('red'); fill = c.base; }
    else if (kind === 'plain') fill = '#F3E6CC';
    else if (kind === 'animal') fill = ANIMAL_DISC[0];
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, Ri, 0, TAU); ctx.fill();
    if (kind === 'color') {   // a glossy enamel pebble: lighter top-left dome, deeper lower edge
      var g = ctx.createRadialGradient(-R0 * 0.32, -R0 * 0.38, R0 * 0.05, 0, 0, R0);
      var dark = darkHueOf(l);
      g.addColorStop(0, rgba(c.light, dark ? 0.85 : 0.65)); g.addColorStop(0.5, rgba(c.base, 0)); g.addColorStop(1, rgba(c.dark, 0.38));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, Ri, 0, TAU); ctx.fill();
      stoneSpeckles(ctx, R0 * 0.8, 14, seed, 'rgba(255,255,255,0.18)', rgba(c.dark, 0.22));
      if (dark) {   // a light inner rim so dark pigments never read as "a dark dot" on the teal tiles
        ctx.lineWidth = 2.6 * s; ctx.strokeStyle = rgba(c.light, 0.9);
        ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 1.25, 0, TAU); ctx.stroke();
      }
    } else if (kind === 'plain') {   // a sandy cream pebble with a little aqua drop in the middle
      var pg = ctx.createRadialGradient(-R0 * 0.3, -R0 * 0.35, 0, 0, 0, R0);
      pg.addColorStop(0, '#FFFDF6'); pg.addColorStop(1, '#E6D2AC');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, Ri, 0, TAU); ctx.fill();
      stoneSpeckles(ctx, R0 * 0.8, 12, seed, 'rgba(255,255,255,0.5)', 'rgba(150,120,80,0.25)');
    } else if (kind === 'animal') {   // pale mint pebble: lighter top-left, a deeper lower edge, a darker inner edge line
      var ag = ctx.createRadialGradient(-R0 * 0.3, -R0 * 0.35, 0, 0, 0, R0);
      ag.addColorStop(0, '#EEFAF7'); ag.addColorStop(0.6, rgba(ANIMAL_DISC[0], 1)); ag.addColorStop(1, ANIMAL_DISC[1]);
      ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, 0, Ri, 0, TAU); ctx.fill();
    } else {   // slate-teal pebble: a soft inner light and a few speckles
      var ig = ctx.createRadialGradient(-R0 * 0.3, -R0 * 0.4, 0, 0, 0, R0);
      ig.addColorStop(0, 'rgba(255,255,255,0.18)'); ig.addColorStop(0.7, 'rgba(255,255,255,0)'); ig.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(0, 0, Ri, 0, TAU); ctx.fill();
      stoneSpeckles(ctx, R0 * 0.82, 16, seed, 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0.12)');
    }
    // the pale-cream rim + a thin dark edge outside it (reads on light sand too) + a faint inner bevel
    ctx.lineWidth = rimW; ctx.strokeStyle = PEBBLE_RIM; ctx.beginPath(); ctx.arc(0, 0, R0, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.4 * s; ctx.strokeStyle = PEBBLE_EDGE; ctx.beginPath(); ctx.arc(0, 0, R0 + rimW * 0.5 + 0.5 * s, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.6 * s; ctx.strokeStyle = 'rgba(190,160,110,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, R0 + rimW * 0.05, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();   // rim shade (lower half)
    if (kind === 'animal') { ctx.lineWidth = 1.8 * s; ctx.strokeStyle = 'rgba(46,95,107,0.7)'; ctx.beginPath(); ctx.arc(0, 0, R0 - rimW * 0.55, 0, TAU); ctx.stroke(); }
    // label
    switch (kind) {
      case 'shape': {
        var cc = pal(l.color);
        if (l.value === 'circle') {   // a RING, so the circle never looks like a plain pebble
          ctx.lineWidth = 11 * s; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(0, 1.5 * s, 18 * s, 0, TAU); ctx.stroke();
          ctx.lineWidth = 7.5 * s; ctx.strokeStyle = cc ? cc.base : CREAM; ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, TAU); ctx.stroke();
          if (cc) { ctx.lineWidth = 2 * s; ctx.strokeStyle = rgba(cc.light, 0.8); ctx.beginPath(); ctx.arc(0, 0, 15.5 * s, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke(); }
          break;
        }
        var d = OD.Pictures && OD.Pictures.shapeD ? OD.Pictures.shapeD(l.value, 0, 0, 26 * s) : null;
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
        if (pips) {   // little aqua droplets to count
          var pr = 4.5 * s, gap = 10 * s;
          for (var i = 0; i < pips; i++) {
            var px = (i - (pips - 1) / 2) * gap;
            ctx.fillStyle = AQUA; ctx.beginPath(); ctx.arc(px, 19 * s, pr, 0, TAU); ctx.fill();
            ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(px - pr * 0.35, 19 * s - pr * 0.35, pr * 0.35, 0, TAU); ctx.fill();
          }
        }
        break;
      }
      case 'sum': {
        var t2 = l.a + ' ' + (l.op || '+') + ' ' + l.b;
        starText(ctx, t2, 0, 2 * s, (t2.length > 6 ? 17 : 21) * s, CREAM);
        break;
      }
      case 'animal': {
        if (OD.PaintArt && OD.PaintArt.drawIcon) {
          // wide animals (bird, duck, frog …) shrink to 0.85 so the disc does not crop their beak / tail
          var wide = l.value === 'bird' || l.value === 'duck' || l.value === 'frog' || l.value === 'lizard' || l.value === 'camel' || l.value === 'tortoise';
          var isz = 82 * (wide ? 0.85 : 1) * s, icon = { kind: 'animal', animal: l.value, color: l.color || null, sticker: true };
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, Ri, 0, TAU); ctx.clip();
          ctx.translate(0, 3 * s);
          // the animal at full colour on the pale mint disc (no halo needed: the dark sticker outline reads on it)
          OD.PaintArt.drawIcon(ctx, icon, isz);
          ctx.restore();
        }
        break;
      }
      case 'plain': {   // a little aqua water drop in the middle of the sandy pebble
        paintDrop(ctx, R0 * 0.36, 0.95, 0);
        break;
      }
      default: break;   // colour discs carry no label
    }
    // the glossy highlight top-left (not over an animal sticker: it would veil the ears)
    if (kind !== 'animal') {
      ctx.fillStyle = 'rgba(255,255,255,' + (kind === 'color' ? 0.55 : 0.32) + ')';
      ctx.beginPath(); ctx.ellipse(-R0 * 0.4, -R0 * 0.48, R0 * 0.22, R0 * 0.11, -0.65, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-R0 * 0.12, -R0 * 0.62, R0 * 0.045, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  /** A water drop (teardrop, tip up) of radius r centred on the origin: aqua body, deeper lower edge, white shine. */
  function paintDrop(ctx, r, alpha, wob) {
    var k = 1 + (wob || 0) * 0.06;
    ctx.save(); ctx.scale(1 / k, k);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.45);
    ctx.bezierCurveTo(r * 0.35, -r * 0.9, r, -r * 0.35, r, r * 0.15);
    ctx.arc(0, r * 0.15, r, 0, Math.PI, false);
    ctx.bezierCurveTo(-r, -r * 0.35, -r * 0.35, -r * 0.9, 0, -r * 1.45);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -r * 1.4, 0, r * 1.2);
    g.addColorStop(0, rgba('#F4FDFF', alpha)); g.addColorStop(0.55, rgba(AQUA, alpha)); g.addColorStop(1, rgba('#7FD3E2', alpha));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.16); ctx.strokeStyle = rgba('#3E9FB2', 0.75 * alpha); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * alpha).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.05, r * 0.2, r * 0.36, 0.35, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.35, r * 0.5, r * 0.11, 0, TAU); ctx.fill();
    ctx.restore();
  }
  /** A tiny faint bubble (pick-mode future speck). */
  function paintBubble(ctx, r, alpha, time, seed) {
    var b = 1 + 0.06 * Math.sin((time || 0) * 2.3 + (seed || 0));
    ctx.save();
    ctx.fillStyle = rgba(AQUA, 0.22 * alpha); ctx.beginPath(); ctx.arc(0, 0, r * b, 0, TAU); ctx.fill();
    ctx.lineWidth = 1.8; ctx.strokeStyle = rgba('#E8FBFF', 0.85 * alpha); ctx.beginPath(); ctx.arc(0, 0, r * b, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * alpha).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(-r * 0.38, -r * 0.38, r * 0.22, 0, TAU); ctx.fill();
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
  function drawGlow(ctx, r, glow, time) {   // warm white hint halo
    var pulse = 0.75 + 0.25 * Math.sin((time || 0) * 5), a = clamp01(glow) * pulse;
    var g = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.9);
    g.addColorStop(0, 'rgba(255,250,232,' + (0.85 * a).toFixed(3) + ')'); g.addColorStop(0.45, 'rgba(255,240,200,' + (0.4 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,240,200,0)');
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
    if (state === 'future' && !full) {   // a tiny faint bubble: nothing to read yet
      paintBubble(ctx, 9, 0.55, time, seed);
    } else if (state === 'done') {       // a small shiny water drop
      glowAt(ctx, 0, 0, 22, AQUA, 0.35);
      paintDrop(ctx, 12 * 0.78, 1, Math.sin(time * 2.4 + seed) * 0.5);
    } else if (state === 'pen') {        // a brighter drop with a pulsing ripple ring
      var ph = (time * 1.1) % 1, ph2 = (ph + 0.5) % 1;
      if (glow > 0) drawGlow(ctx, 18, glow, time);
      glowAt(ctx, 0, 0, 30, '#E4FBFF', 0.55);
      ctx.lineWidth = 3; ctx.strokeStyle = rgba('#E8FBFF', 0.75 * (1 - ph));
      ctx.beginPath(); ctx.ellipse(0, 2, 15 + 20 * ph, (15 + 20 * ph) * 0.82, 0, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = rgba(AQUA, 0.6 * (1 - ph2));
      ctx.beginPath(); ctx.ellipse(0, 2, 15 + 20 * ph2, (15 + 20 * ph2) * 0.82, 0, 0, TAU); ctx.stroke();
      paintDrop(ctx, 14 * 0.8, 1, Math.sin(time * 3.2) * 0.8);
    } else {
      if (state === 'future') ctx.globalAlpha *= 0.85;
      var R0 = (plainKind ? 22 : DOT_R) * sizeK(label);
      if (glow > 0) drawGlow(ctx, R0, glow, time);
      var sp = dotSprite(ctx, label, R0, seed);
      if (sp) ctx.drawImage(sp.c, -sp.half, -sp.half, sp.half * 2, sp.half * 2);
      else paintFullDot(ctx, label, R0, seed % 7);
      // a wet glint slides over the gloss now and then
      var tw = Math.max(0, Math.sin(time * 1.7 + seed));
      if (tw > 0.6) sparkle(ctx, -R0 * 0.45, -R0 * 0.45, R0 * 0.24 * (tw - 0.6) / 0.4, (tw - 0.6) / 0.4, 0, '#FFFFFF');
      if (glow > 0) {   // a bright pulsing ring on top so the hint reads on any fill
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,246,215,' + (0.9 * glow * (0.6 + 0.4 * Math.sin(time * 5))).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(0, 0, R0 + 12, 0, TAU); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ================================================================ WATER STREAM
  var FLOW_PERIOD = 1.6;
  /** Droplet sparkle positions along a stream of length L (fraction, side offset, size, phase), from the seed. */
  function streamDrops(L, seed) {
    var R = rng('stream' + seed), n = Math.max(2, Math.min(4, Math.round(L / 90) + 1)), out = [];
    for (var i = 0; i < n; i++) out.push({ f: (i + 0.2 + R() * 0.6) / n, side: (R() < 0.5 ? -1 : 1) * (0.55 + R() * 0.5), r: 0.7 + R() * 0.5, ph: R() * TAU, sp: 2 + R() * 2.5 });
    return out;
  }
  function strokeStream(ctx, x0, y0, x1, y1, w, alpha) {
    var k = w / LINE_W;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.lineWidth = 11.5 * k; ctx.strokeStyle = 'rgba(40,130,160,' + (0.22 * alpha).toFixed(3) + ')'; ctx.stroke();
    ctx.lineWidth = 18 * k; ctx.strokeStyle = 'rgba(110,205,230,' + (0.30 * alpha).toFixed(3) + ')'; ctx.stroke();
    ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(160,228,245,' + (0.75 * alpha).toFixed(3) + ')'; ctx.stroke();
    ctx.lineWidth = 4 * k; ctx.strokeStyle = rgba(STREAM_CORE, alpha); ctx.stroke();
  }
  /** 2–3 short light dashes travelling A → B (period FLOW_PERIOD s), only on the first `len` px of the stream. */
  function flowShimmer(ctx, x0, y0, ux, uy, len, k, alpha, time, seed) {
    if (len < 24) return;
    var n = len > 160 ? 3 : 2, dl = Math.min(18 * k, len * 0.2);
    ctx.lineCap = 'round'; ctx.lineWidth = 2.6 * k;
    for (var i = 0; i < n; i++) {
      var f = ((time / FLOW_PERIOD) + i / n + (seed % 13) * 0.071) % 1, d = f * len, a = Math.sin(Math.PI * f);
      var d0 = Math.max(0, d - dl), d1 = Math.min(len, d);
      if (d1 - d0 < 1) continue;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * a * alpha).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(x0 + ux * d0 - uy * 1.6 * k, y0 + uy * d0 + ux * 1.6 * k); ctx.lineTo(x0 + ux * d1 - uy * 1.6 * k, y0 + uy * d1 + ux * 1.6 * k); ctx.stroke();
    }
  }
  /** A tiny round droplet with a shine (stream sparkles, splash, dust). */
  function droplet(ctx, x, y, r, a) {
    if (!(a > 0) || !(r > 0)) return;
    ctx.fillStyle = rgba(AQUA, 0.95 * a); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(0.6, r * 0.28); ctx.strokeStyle = rgba('#5FB9CC', 0.55 * a); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.38, 0, TAU); ctx.fill();
  }
  /** The splash crown at a growing tip (ux, uy = flow direction): 3 droplets thrown forward + a little ripple. */
  function splashCrown(ctx, x, y, ux, uy, k, alpha, time) {
    var ph = (time * 2.2) % 1, bob = Math.sin(time * 14) * 0.5 + 0.5;
    glowAt(ctx, x, y, 20 * k, '#DDF8FF', 0.85 * alpha);
    ctx.lineWidth = 2.2 * k; ctx.strokeStyle = 'rgba(240,252,255,' + (0.8 * (1 - ph) * alpha).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, (7 + 10 * ph) * k, 0, TAU); ctx.stroke();
    [-0.9, 0, 0.9].forEach(function (da, i) {
      var c = Math.cos(da), s = Math.sin(da), dx = ux * c - uy * s, dy = uy * c + ux * s, d = (11 + 5 * (i === 1 ? bob : 1 - bob)) * k;
      droplet(ctx, x + dx * d, y + dy * d - 2 * k, (i === 1 ? 4 : 3.2) * k, alpha);
    });
    ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, 4 * k, 0, TAU); ctx.fill();
  }
  function drawChalkLine(ctx, x0, y0, x1, y1, t, opt) {
    opt = opt || {};
    t = t == null ? 1 : clamp01(t); if (!(t > 0)) return;
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    var w = opt.width || LINE_W, alpha = opt.alpha == null ? 1 : clamp01(opt.alpha), seed = opt.seed == null ? 1 : opt.seed, time = opt.time || 0;
    if (!(alpha > 0)) return;
    var ex = x0 + dx * t, ey = y0 + dy * t, ux = dx / L, uy = dy / L, k = w / LINE_W, sd = typeof seed === 'number' ? seed : hashStr(seed);
    ctx.save();
    strokeStream(ctx, x0, y0, ex, ey, w, alpha);
    flowShimmer(ctx, x0, y0, ux, uy, L * t, k, alpha, time, sd);
    // tiny droplet sparkles beside it (deterministic from the seed; twinkle with time)
    streamDrops(L, seed).forEach(function (s) {
      if (s.f > t) return;
      var tw = 0.6 + 0.4 * Math.sin(time * s.sp + s.ph), px = x0 + dx * s.f - uy * s.side * 10 * k, py = y0 + dy * s.f + ux * s.side * 10 * k;
      droplet(ctx, px, py, (1.6 + 1.2 * s.r) * k * (0.85 + 0.15 * tw), alpha * tw);
    });
    if (t < 1) splashCrown(ctx, ex, ey, ux, uy, k, alpha, time);
    ctx.restore();
  }
  function drawLiveLine(ctx, x0, y0, x1, y1, opt) {
    opt = opt || {};
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 2) return;
    var w = opt.width || LINE_W, alpha = (opt.alpha == null ? 1 : clamp01(opt.alpha)) * 0.8, ux = dx / L, uy = dy / L, k = w / LINE_W;
    var time = opt.time || 0, tail = Math.min(70, L * 0.4), solid = L - tail;
    ctx.save();
    if (solid > 2) {
      strokeStream(ctx, x0, y0, x0 + ux * solid, y0 + uy * solid, w, alpha);
      flowShimmer(ctx, x0, y0, ux, uy, solid, k, alpha, time, 5);
      // droplets keyed by distance from A so they do not jump while the finger moves
      for (var d = 52, i = 0; d < solid - 10; d += 96, i++) {
        var tw = 0.6 + 0.4 * Math.sin(time * 3 + d * 0.05), side = i % 2 ? 1 : -1;
        droplet(ctx, x0 + ux * d - uy * side * 10 * k, y0 + uy * d + ux * side * 10 * k, 2.2 * k, alpha * tw);
      }
    }
    // the dotted tail of little drops towards the finger, fading
    for (var s = Math.max(0, solid) + 8; s < L - 6; s += 14) {
      var f = 1 - (s - solid) / Math.max(1, tail) * 0.6;
      glowAt(ctx, x0 + ux * s, y0 + uy * s, 7 * k, '#BFEFF5', 0.4 * alpha * f);
      droplet(ctx, x0 + ux * s, y0 + uy * s, 2.6 * k, alpha * Math.max(0.35, f));
    }
    splashCrown(ctx, x1, y1, ux, uy, k, alpha, time);
    ctx.restore();
  }

  // ================================================================ ZIP THE DRAGONFLY
  /** Zip: a chubby turquoise dragonfly in side view, HEAD at (x, y); local +x runs from the head along the body to the
   *  tail. angle 0 = the body runs up-right from the head (like the old chalk stick: tip at (x, y)). Never upside down. */
  function drawChalk(ctx, x, y, angle, opt) {
    opt = opt || {};
    var L = (opt.len || 64) * 0.8, press = clamp01(opt.press), time = opt.time == null ? 0 : +opt.time;
    var rot = (angle || 0) - Math.PI / 4;
    var flip = Math.cos(rot) < 0;           // mirror across the body so the wings stay on top
    var hr = L * 0.21, lw = Math.max(1.2, L * 0.04), ol = '#1F6670';
    ctx.save();
    ctx.translate(x, y);
    if (opt.shadow !== false) glowAt(ctx, L * 0.25 * Math.cos(rot), L * 0.25 * Math.sin(rot), L * 0.75, '#CFF6FF', 0.35);
    ctx.rotate(rot);
    if (flip) ctx.scale(1, -1);
    ctx.scale(1 - 0.08 * press, 1 + 0.07 * press);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // four clear lilac wings from the thorax, flickering fast (a faint blur copy for the motion)
    var flap = Math.sin(time * 52), wx = L * 0.34, wy = -L * 0.08, wl = L * 0.46, wh = L * 0.1;
    function wing(a, len, al, fill) {
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(len * 0.5, 0, len * 0.5, wh, 0, 0, TAU);
      ctx.fillStyle = 'rgba(220,215,255,' + (0.55 * al * fill).toFixed(3) + ')'; ctx.fill();
      ctx.lineWidth = lw * 0.7; ctx.strokeStyle = 'rgba(120,110,170,' + (0.6 * al).toFixed(3) + ')'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(len * 0.06, 0); ctx.lineTo(len * 0.92, 0); ctx.lineWidth = lw * 0.45; ctx.strokeStyle = 'rgba(150,140,200,' + (0.45 * al).toFixed(3) + ')'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.6 * al).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(len * 0.3, -wh * 0.35, len * 0.14, wh * 0.25, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    var back = [-1.95 - 0.22 * flap, -2.3 - 0.18 * flap], front = [-1.25 + 0.22 * flap, -0.88 + 0.18 * flap];
    wing(back[0] - 0.3, wl * 0.92, 0.35, 0.6); wing(back[0], wl * 0.92, 1, 1); wing(back[1], wl * 0.85, 1, 1);
    // the segmented abdomen: turquoise → teal, tapering to a little tail, cream belly stripes
    var ax0 = L * 0.4, ax1 = L * 1.0;
    ctx.beginPath();
    ctx.moveTo(ax0, -L * 0.1);
    ctx.quadraticCurveTo(L * 0.72, -L * 0.095, ax1, -L * 0.045);
    ctx.quadraticCurveTo(ax1 + L * 0.06, 0, ax1, L * 0.045);
    ctx.quadraticCurveTo(L * 0.72, L * 0.1, ax0, L * 0.105);
    ctx.closePath();
    var bg = ctx.createLinearGradient(ax0, 0, ax1, 0); bg.addColorStop(0, '#36B8C4'); bg.addColorStop(1, '#2C8C9A');
    ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke();
    ctx.lineWidth = lw * 0.9; ctx.strokeStyle = '#FFF3DA';
    for (var i = 0; i < 4; i++) {
      var sx = L * (0.52 + i * 0.11), hh = L * (0.09 - i * 0.012);
      ctx.beginPath(); ctx.moveTo(sx, -hh * 0.85); ctx.lineTo(sx, hh * 0.85); ctx.stroke();
    }
    // thorax (chubby) + tiny legs
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = ol;
    [0.27, 0.36].forEach(function (f) { ctx.beginPath(); ctx.moveTo(L * f, L * 0.11); ctx.lineTo(L * (f - 0.05), L * 0.21); ctx.stroke(); });
    ctx.beginPath(); ctx.ellipse(L * 0.32, 0, L * 0.15, L * 0.135, 0, 0, TAU);
    var tg = ctx.createRadialGradient(L * 0.28, -L * 0.05, 0, L * 0.32, 0, L * 0.16); tg.addColorStop(0, '#5ED0DA'); tg.addColorStop(1, '#2C8C9A');
    ctx.fillStyle = tg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke();
    // front wings (over the thorax)
    wing(front[0] + 0.3, wl, 0.35, 0.6); wing(front[0], wl, 1, 1); wing(front[1], wl * 0.9, 1, 1);
    // the big round head at the origin with huge friendly turquoise eyes
    ctx.beginPath(); ctx.arc(0, 0, hr, 0, TAU);
    var hg = ctx.createRadialGradient(-hr * 0.3, -hr * 0.4, 0, 0, 0, hr); hg.addColorStop(0, '#6FD8E0'); hg.addColorStop(1, '#2C9AA6');
    ctx.fillStyle = hg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke();
    var ex = -hr * 0.12, ey = -hr * 0.3, er = hr * 0.62;
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fillStyle = '#36B8C4'; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = ol; ctx.stroke();
    ctx.fillStyle = '#1E2A36'; ctx.beginPath(); ctx.arc(ex - er * 0.22, ey + er * 0.1, er * 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(ex - er * 0.36, ey - er * 0.12, er * 0.24, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(ex - er * 0.05, ey + er * 0.32, er * 0.1, 0, TAU); ctx.fill();
    // smile + rosy cheek
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = ol;
    ctx.beginPath(); ctx.arc(-hr * 0.38, hr * 0.38, hr * 0.26, 0.5, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(244,169,160,0.85)'; ctx.beginPath(); ctx.ellipse(hr * 0.2, hr * 0.48, hr * 0.2, hr * 0.13, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ================================================================ DUST → droplet sparkles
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
    var R = rng('droplets');
    glowAt(ctx, 0, 0, r * 0.9, AQUA, 0.3 * alpha);
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * TAU + R() * 0.6, d = r * (0.25 + R() * 0.5), sz = r * (0.07 + R() * 0.07);
      droplet(ctx, Math.cos(a) * d, Math.sin(a) * d, sz, alpha * (0.8 + R() * 0.2));
    }
    sparkle(ctx, r * 0.08, -r * 0.1, r * 0.3, alpha, 0, '#FFFFFF');   // one twinkle
  }
  function drawDust(ctx, x, y, r, alpha) {
    alpha = alpha == null ? 1 : clamp01(alpha); if (!(alpha > 0) || !(r > 0)) return;
    var sp = dustSpriteGet();
    ctx.save(); ctx.globalAlpha *= alpha;
    if (sp) { var k = r / 52; ctx.drawImage(sp, x - 64 * k, y - 64 * k, 128 * k, 128 * k); }
    else { ctx.translate(x, y); paintDust(ctx, r, 1); }
    ctx.restore();
  }

  // ================================================================ BOARD (the tile wall in a carved sandstone frame — environment artist)
  // DESIGN §00: deep-teal glazed tiles (grout on a ≈ 64 px grid, faint glaze sheen) inside a carved sandstone frame with a low
  // pointed-arch crest on the top rail (a small inset star-tile; winter: a warm lantern hangs in it), two short sandstone
  // pillars down to the ground with a clay pot at each foot (spring blooms / summer leaves / autumn dry grass / winter a
  // little lantern). opt {groundY, winter 0..1 (alias: night — render passes the lamps ambient), season 'spring'|'summer'|
  // 'autumn'|'winter' or 0..3 (the pots; default: winter ≥ 0.5 → 'winter', else 'summer'), wipe 0..1 (ripple rinse), glow 0..1
  // (hint rim), time}. The frame's top rail is centred on y − F/2 (= world.layout.rail.y, where the jerboa hops).
  var TILE = '#1F4F5B', TILE_LT = '#2A6271', TILE_DK = '#153A44';
  var SANDST = { base: '#E3C08C', shade: '#C29A62', light: '#F2DCB0', line: '#9E7848' };
  var POT = { base: '#C9774A', shade: '#A65E38', light: '#E39C70', line: '#7E4428' };
  var SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'];
  function frameOf(box) { return box.frame || Math.max(14, Math.min(34, Math.min(box.w, box.h) * 0.06)); }
  function stoneGrad(ctx, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, SANDST.light); g.addColorStop(0.42, SANDST.base); g.addColorStop(1, SANDST.shade); return g;
  }
  /** Tile-wall geometry (screen px) from the inner box. Legacy names (bx/by/bw/bh, topY, botY, dx0/dx1, pl/pr, poleW,
   *  poleTop) are kept for older callers. */
  function geo(box) {
    var F = frameOf(box), x = box.x, y = box.y, w = box.w, h = box.h;
    var fx = x - F, fy = y - F, fw = w + F * 2, fh = h + F * 2;
    var archW = Math.max(F * 5.6, Math.min(F * 9, w * 0.2)), archH = F * 2.7;
    var pw = Math.max(11, F * 1.15), inset = Math.max(F * 1.6, Math.min(w * 0.1, F * 5));
    var pl = fx + inset, pr = fx + fw - inset;
    return { F: F, fx: fx, fy: fy, fw: fw, fh: fh, rad: F * 0.9, archW: archW, archH: archH, cx: x + w / 2, crestTop: fy - archH,
      pw: pw, pl: pl, pr: pr, panelR: Math.max(3, F * 0.3),
      bx: fx, by: fy, bw: fw, bh: fh, topY: y - F / 2, botY: y + h + F / 2, dx0: fx, dx1: fx + fw, poleW: pw, poleTop: fy - archH,
      knob: F * 0.5, dr: F * 0.5 };
  }
  /** The glazed tile panel (cached per size and device scale). */
  function tileSurface(ctx, w, h, F) {
    var sc = Math.max(0.5, Math.round(scaleOf(ctx) * 4) / 4), key = 'tile' + Math.round(w) + 'x' + Math.round(h) + 'f' + Math.round(F) + '@' + sc;
    if (boardCache && boardCache.key === key) return boardCache.c;
    var c = makeCanvas(w * sc, h * sc); if (!c) return null;
    var g = c.getContext('2d'); if (!g) return null;
    g.scale(sc, sc);
    paintTiles(g, w, h, F);
    boardCache = { key: key, c: c };
    return c;
  }
  function paintTiles(g, w, h, F) {
    var rad = Math.max(3, F * 0.3), R = rng('tile-wall'), i, j;
    g.save(); g.beginPath(); rr(g, 0, 0, w, h, rad); g.clip();
    g.fillStyle = TILE; g.fillRect(0, 0, w, h);
    // a ≈ 64 px grid centred on the panel; every tile a hair lighter / darker (hand-glazed), very subtle
    var n = Math.max(3, Math.round(w / 64)), m = Math.max(2, Math.round(h / 64)), tw = w / n, th = h / m;
    for (i = 0; i < n; i++) for (j = 0; j < m; j++) {
      var v = R();
      g.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (0.012 + v * 0.03).toFixed(3) + ')' : 'rgba(6,24,30,' + (0.02 + (v - 0.5) * 0.06).toFixed(3) + ')';
      g.fillRect(i * tw, j * th, tw, th);
      // a soft glaze pool in one corner of the tile (glazes gather at the edges)
      var gg = g.createRadialGradient(i * tw + tw * 0.3, j * th + th * 0.28, 0, i * tw + tw * 0.3, j * th + th * 0.28, tw * 0.7);
      gg.addColorStop(0, 'rgba(255,255,255,0.025)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gg; g.fillRect(i * tw, j * th, tw, th);
    }
    // the light falls from the upper left: a gentle vignette
    var vg = g.createRadialGradient(w * 0.38, h * 0.3, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(120,200,205,0.07)'); vg.addColorStop(1, 'rgba(4,18,24,0.26)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    // grout: a dark seam with a faint light lip (rgba(255,255,255,0.06))
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(6,26,32,0.22)'; g.beginPath();
    for (i = 1; i < n; i++) { g.moveTo(i * tw + 1, 0); g.lineTo(i * tw + 1, h); }
    for (j = 1; j < m; j++) { g.moveTo(0, j * th + 1); g.lineTo(w, j * th + 1); }
    g.stroke();
    g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,255,255,0.06)'; g.beginPath();
    for (i = 1; i < n; i++) { g.moveTo(i * tw, 0); g.lineTo(i * tw, h); }
    for (j = 1; j < m; j++) { g.moveTo(0, j * th); g.lineTo(w, j * th); }
    g.stroke();
    // tiny four-petal diamonds where the grout lines cross (a faint zellige hint)
    g.fillStyle = 'rgba(255,255,255,0.045)';
    for (i = 1; i < n; i++) for (j = 1; j < m; j++) { var cx = i * tw, cy = j * th, d = Math.min(tw, th) * 0.09; g.beginPath(); g.moveTo(cx, cy - d); g.lineTo(cx + d, cy); g.lineTo(cx, cy + d); g.lineTo(cx - d, cy); g.closePath(); g.fill(); }
    // glaze sheen bands (rgba(255,255,255,0.05)), diagonal
    g.save(); g.translate(w * 0.5, h * 0.5); g.rotate(-0.5);
    var L = Math.hypot(w, h);
    [[-0.28, 0.07], [-0.18, 0.025], [0.22, 0.05]].forEach(function (b) {
      var bg = g.createLinearGradient(0, b[0] * L - b[1] * L, 0, b[0] * L + b[1] * L);
      bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.5, 'rgba(255,255,255,0.05)'); bg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = bg; g.fillRect(-L, b[0] * L - b[1] * L, L * 2, b[1] * L * 2);
    });
    g.restore();
    // inner shade along the edges (the panel is set back into the frame)
    g.lineWidth = Math.max(6, F * 0.6); g.strokeStyle = 'rgba(4,16,22,0.3)'; g.beginPath(); rr(g, -2, -2, w + 4, h + 4, rad + 2); g.stroke();
    g.restore();
  }
  /** A pointed (ogee-ish) arch outline: base corners (x0, yb) / (x1, yb), apex (cx, yt). */
  function archPath(ctx, x0, x1, yb, yt) {
    var cx = (x0 + x1) / 2, hw = (x1 - x0) / 2, hh = yb - yt;
    ctx.moveTo(x0, yb);
    ctx.bezierCurveTo(x0, yb - hh * 0.55, cx - hw * 0.35, yt + hh * 0.22, cx, yt);
    ctx.bezierCurveTo(cx + hw * 0.35, yt + hh * 0.22, x1, yb - hh * 0.55, x1, yb);
    ctx.closePath();
  }
  function star8(ctx, x, y, r) {
    ctx.beginPath();
    for (var i = 0; i < 16; i++) { var a = -Math.PI / 2 + i * Math.PI / 8, q = i % 2 ? r * 0.62 : r; if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.closePath();
  }
  /** A small Moroccan lantern hanging from (x, y) (the hook), size s (≈ glass height); lit 0..1. */
  function oasisLantern(ctx, x, y, s, lit, time, ph) {
    var tw = 0.9 + 0.1 * Math.sin((time || 0) * 3.1 + (ph || 0));
    if (lit > 0) { glowAt(ctx, x, y + s * 1.1, s * 5, '#FFD98A', 0.4 * lit * tw); glowAt(ctx, x, y + s * 1.1, s * 2, '#FFE9B0', 0.6 * lit * tw); }
    ctx.save(); ctx.lineJoin = 'round';
    var lw = Math.max(1, s * 0.09), ink = '#5A4430', brass = '#B88A48', brassL = '#DDB672';
    ctx.lineWidth = lw; ctx.strokeStyle = ink;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + s * 0.22); ctx.stroke();
    // domed cap with a finial
    ctx.fillStyle = brass; ctx.beginPath(); ctx.moveTo(x - s * 0.42, y + s * 0.52); ctx.quadraticCurveTo(x - s * 0.36, y + s * 0.2, x, y + s * 0.18); ctx.quadraticCurveTo(x + s * 0.36, y + s * 0.2, x + s * 0.42, y + s * 0.52); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = brassL; ctx.beginPath(); ctx.arc(x, y + s * 0.16, s * 0.07, 0, TAU); ctx.fill();
    // the glass body: a faceted lantern shape with fretwork bars
    ctx.beginPath(); ctx.moveTo(x - s * 0.46, y + s * 0.52); ctx.lineTo(x + s * 0.46, y + s * 0.52); ctx.lineTo(x + s * 0.52, y + s * 1.05); ctx.lineTo(x + s * 0.3, y + s * 1.42); ctx.lineTo(x - s * 0.3, y + s * 1.42); ctx.lineTo(x - s * 0.52, y + s * 1.05); ctx.closePath();
    var gg = ctx.createRadialGradient(x, y + s, 0, x, y + s, s * 0.7);
    if (lit > 0) { gg.addColorStop(0, '#FFFFFF'); gg.addColorStop(0.45, '#FFE8A0'); gg.addColorStop(1, rgba('#F5B85A', 0.95)); }
    else { gg.addColorStop(0, '#FFF3DA'); gg.addColorStop(1, '#E4CFA4'); }
    ctx.fillStyle = gg; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgba(ink, 0.7); ctx.lineWidth = lw * 0.8; ctx.beginPath();
    ctx.moveTo(x, y + s * 0.52); ctx.lineTo(x, y + s * 1.42); ctx.moveTo(x - s * 0.5, y + s * 1.05); ctx.lineTo(x + s * 0.5, y + s * 1.05); ctx.stroke();
    ctx.fillStyle = brass; ctx.strokeStyle = ink; ctx.lineWidth = lw;
    ctx.beginPath(); rr(ctx, x - s * 0.34, y + s * 1.4, s * 0.68, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  /** A short carved sandstone pillar from the frame bottom (top) to the ground (foot), centre x px. */
  function pillar(ctx, G, px, top, foot) {
    var F = G.F, pw = Math.max(G.pw, Math.min(F * 2.2, (foot - top) * 0.045)), capH = Math.min(F * 0.7, (foot - top) * 0.3), baseH = Math.min(F * 0.6, (foot - top) * 0.25);
    ctx.fillStyle = 'rgba(90,60,30,0.22)'; ctx.beginPath(); ctx.ellipse(px + pw * 0.2, foot + 1, pw * 1.2, Math.max(2.5, pw * 0.22), 0, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(1.2, F * 0.09); ctx.strokeStyle = SANDST.line;
    // shaft
    ctx.beginPath(); ctx.rect(px - pw / 2, top, pw, foot - top);
    ctx.fillStyle = stoneGrad(ctx, px - pw / 2, 0, px + pw / 2, 0); ctx.fill(); ctx.stroke();
    // fluting
    if (foot - top > capH + baseH + 6) {
      ctx.strokeStyle = rgba(SANDST.line, 0.35); ctx.lineWidth = Math.max(1, pw * 0.08); ctx.beginPath();
      [-0.2, 0.08, 0.32].forEach(function (k) { ctx.moveTo(px + pw * k, top + capH + 2); ctx.lineTo(px + pw * k, foot - baseH - 2); }); ctx.stroke();
      ctx.strokeStyle = rgba('#FFFFFF', 0.35); ctx.beginPath(); ctx.moveTo(px - pw * 0.32, top + capH + 2); ctx.lineTo(px - pw * 0.32, foot - baseH - 2); ctx.stroke();
    }
    // tall pillars (portrait): carved rings every ≈ 10 F so they read as stone columns, not poles
    var nb = Math.floor((foot - top) / (F * 10));
    for (var bi = 1; bi < nb; bi++) {
      var byy = top + (foot - top) * bi / nb;
      ctx.beginPath(); rr(ctx, px - pw * 0.6, byy - F * 0.2, pw * 1.2, F * 0.4, F * 0.15);
      ctx.fillStyle = stoneGrad(ctx, px - pw, 0, px + pw, 0); ctx.fill(); ctx.lineWidth = Math.max(1, F * 0.07); ctx.strokeStyle = SANDST.line; ctx.stroke();
    }
    // capital + base blocks
    ctx.strokeStyle = SANDST.line; ctx.lineWidth = Math.max(1.2, F * 0.09);
    [[top, capH], [foot - baseH, baseH]].forEach(function (b) {
      ctx.beginPath(); rr(ctx, px - pw * 0.72, b[0], pw * 1.44, b[1], Math.min(3, b[1] * 0.4));
      ctx.fillStyle = stoneGrad(ctx, px - pw, b[0], px + pw, b[0] + b[1]); ctx.fill(); ctx.stroke();
    });
  }
  /** A clay pot standing on the ground at (x, foot), height hgt (pot + plant ≤ maxH); season plant; winter → a lantern. */
  function claypot(ctx, x, foot, hgt, season, lit, time, side) {
    var ph = hgt * 0.58, pw = ph * 1.05, top = foot - ph, lw = Math.max(1, ph * 0.06);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the plant (behind the rim)
    var r = rng('pot' + side), i;
    if (season === 'spring' || season === 'summer') {
      for (i = 0; i < 7; i++) {
        var a = -Math.PI / 2 + (i - 3) * 0.32, l = (hgt - ph) * (0.75 + r() * 0.35);
        var tx = x + Math.cos(a) * l * 0.9, ty = top + Math.sin(a) * l;
        ctx.fillStyle = i % 2 ? '#6FA067' : '#83B477'; ctx.strokeStyle = '#4E7E4A'; ctx.lineWidth = lw * 0.8;
        ctx.beginPath(); ctx.moveTo(x - pw * 0.06, top + 1); ctx.quadraticCurveTo(x + (tx - x) * 0.3 - l * 0.22, top + (ty - top) * 0.6, tx, ty);
        ctx.quadraticCurveTo(x + (tx - x) * 0.3 + l * 0.22, top + (ty - top) * 0.6, x + pw * 0.06, top + 1); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      if (season === 'spring') for (i = 0; i < 4; i++) {
        var bx = x + (i - 1.5) * pw * 0.28, by = top - (hgt - ph) * (0.55 + 0.35 * ((i * 7) % 3) / 2), br = Math.max(2, ph * 0.13);
        ctx.fillStyle = i % 2 ? '#FFF4EE' : '#F6A9C2';
        for (var k = 0; k < 5; k++) { var an = k * TAU / 5; ctx.beginPath(); ctx.arc(bx + Math.cos(an) * br * 0.75, by + Math.sin(an) * br * 0.75, br * 0.62, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#F2D98E'; ctx.beginPath(); ctx.arc(bx, by, br * 0.42, 0, TAU); ctx.fill();
      }
    } else if (season === 'autumn') {
      ctx.strokeStyle = '#C9A262'; ctx.lineWidth = Math.max(1, lw * 0.9);
      for (i = 0; i < 9; i++) {
        var a2 = -Math.PI / 2 + (i - 4) * 0.16, l2 = (hgt - ph) * (0.7 + r() * 0.4), tx2 = x + Math.cos(a2) * l2 * 1.2, ty2 = top + Math.sin(a2) * l2;
        ctx.beginPath(); ctx.moveTo(x + (i - 4) * pw * 0.04, top + 1); ctx.quadraticCurveTo(x + (tx2 - x) * 0.2, top + (ty2 - top) * 0.6, tx2, ty2); ctx.stroke();
        if (i % 2 === 0) { ctx.fillStyle = '#DDBB7A'; ctx.beginPath(); ctx.ellipse(tx2, ty2, Math.max(1.2, lw * 0.9), Math.max(2.4, lw * 2.2), a2 + Math.PI / 2, 0, TAU); ctx.fill(); }
      }
    }
    // the pot: a rounded clay body, a rim, a wavy band, a highlight
    ctx.fillStyle = 'rgba(90,50,20,0.25)'; ctx.beginPath(); ctx.ellipse(x + pw * 0.08, foot + 1, pw * 0.62, Math.max(2, ph * 0.1), 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - pw * 0.42, top + ph * 0.14);
    ctx.bezierCurveTo(x - pw * 0.62, top + ph * 0.55, x - pw * 0.4, foot, x - pw * 0.24, foot);
    ctx.lineTo(x + pw * 0.24, foot); ctx.bezierCurveTo(x + pw * 0.4, foot, x + pw * 0.62, top + ph * 0.55, x + pw * 0.42, top + ph * 0.14); ctx.closePath();
    var pg = ctx.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0); pg.addColorStop(0, POT.light); pg.addColorStop(0.45, POT.base); pg.addColorStop(1, POT.shade);
    ctx.fillStyle = pg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = POT.line; ctx.stroke();
    ctx.strokeStyle = rgba('#F3D2B0', 0.8); ctx.lineWidth = lw * 0.9; ctx.beginPath();
    for (i = 0; i <= 8; i++) { var wx = x - pw * 0.46 + i * pw * 0.115, wy = top + ph * 0.5 + (i % 2 ? -1 : 1) * ph * 0.06; if (i) ctx.lineTo(wx, wy); else ctx.moveTo(wx, wy); }
    ctx.stroke();
    ctx.beginPath(); rr(ctx, x - pw * 0.5, top, pw, ph * 0.18, ph * 0.08); ctx.fillStyle = POT.base; ctx.fill(); ctx.strokeStyle = POT.line; ctx.lineWidth = lw; ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,220,0.4)'; ctx.beginPath(); ctx.ellipse(x - pw * 0.24, top + ph * 0.45, pw * 0.06, ph * 0.18, 0.2, 0, TAU); ctx.fill();
    ctx.restore();
    if (season === 'winter') {   // a little lantern standing on the rim
      var s = Math.max(6, (hgt - ph) * 0.62);
      oasisLantern(ctx, x, top - s * 1.55, s, lit, time, side);
    }
  }
  function drawBoard(ctx, box, opt) {
    opt = opt || {};
    var x = box.x, y = box.y, w = box.w, h = box.h, time = opt.time || 0;
    var wint = clamp01(opt.winter != null ? opt.winter : opt.night);
    var season = typeof opt.season === 'number' ? SEASON_IDS[((opt.season | 0) % 4 + 4) % 4] : SEASON_IDS.indexOf(opt.season) >= 0 ? opt.season : (wint >= 0.5 ? 'winter' : 'summer');
    var G = geo(box), F = G.F, fbot = G.fy + G.fh;
    var foot = opt.groundY != null ? Math.max(fbot + F * 0.8, opt.groundY) : fbot + Math.min(h * 0.22, 90);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // pillars (behind the frame) down to the ground
    pillar(ctx, G, G.pl, fbot - F * 0.5, foot);
    pillar(ctx, G, G.pr, fbot - F * 0.5, foot);
    if (wint > 0) {   // moonlit: the pillars sink a little into the evening (the panel itself stays bright and clear)
      var pwk = Math.max(G.pw, Math.min(F * 2.2, (foot - fbot) * 0.045)) * 0.75 + 2;
      ctx.fillStyle = 'rgba(36,48,94,' + (0.3 * wint).toFixed(3) + ')';
      [G.pl, G.pr].forEach(function (px) { ctx.fillRect(px - pwk, fbot, pwk * 2, foot - fbot + 1); });
    }
    // hint glow round the whole wall
    if (opt.glow > 0) {
      ctx.beginPath(); rr(ctx, G.fx - 8, G.fy - 8, G.fw + 16, G.fh + 16, G.rad + 6);
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,240,170,' + (0.5 * clamp01(opt.glow)).toFixed(3) + ')'; ctx.stroke();
    }
    // soft drop shadow, then the frame body with the arch crest
    ctx.fillStyle = 'rgba(70,45,20,0.22)'; ctx.beginPath(); rr(ctx, G.fx + F * 0.25, G.fy + F * 0.45, G.fw, G.fh, G.rad); ctx.fill();
    var cx = G.cx, aw = G.archW, ab = G.fy + F * 0.55, at = G.crestTop;
    ctx.beginPath(); archPath(ctx, cx - aw / 2, cx + aw / 2, ab, at);
    ctx.fillStyle = stoneGrad(ctx, 0, at, 0, ab + F); ctx.fill();
    ctx.lineWidth = Math.max(1.4, F * 0.1); ctx.strokeStyle = SANDST.line; ctx.stroke();
    ctx.beginPath(); rr(ctx, G.fx, G.fy, G.fw, G.fh, G.rad);
    ctx.fillStyle = stoneGrad(ctx, 0, G.fy, 0, G.fy + G.fh); ctx.fill(); ctx.stroke();
    // re-fill the crest over the rail's outline (one carved piece), then its niche
    ctx.beginPath(); archPath(ctx, cx - aw / 2 + F * 0.12, cx + aw / 2 - F * 0.12, G.fy + F * 0.9, at + F * 0.12);
    ctx.fillStyle = stoneGrad(ctx, 0, at, 0, G.fy + F); ctx.fill();
    var nw = aw * 0.44, nb = G.fy + F * 0.25, nt = at + F * 0.5;
    ctx.beginPath(); archPath(ctx, cx - nw / 2 - F * 0.14, cx + nw / 2 + F * 0.14, nb + F * 0.1, nt - F * 0.16); ctx.fillStyle = SANDST.shade; ctx.fill();
    ctx.beginPath(); archPath(ctx, cx - nw / 2, cx + nw / 2, nb, nt); ctx.fillStyle = TILE; ctx.fill();
    ctx.lineWidth = Math.max(1, F * 0.07); ctx.strokeStyle = rgba(SANDST.line, 0.8); ctx.stroke();
    if (wint < 0.5) {   // the inset star-tile
      var sr = Math.min(nw * 0.3, (nb - nt) * 0.28), sy = nb - (nb - nt) * 0.4;
      star8(ctx, cx, sy, sr); ctx.fillStyle = '#9FD6D2'; ctx.fill(); ctx.lineWidth = Math.max(1, F * 0.06); ctx.strokeStyle = '#E8F7F2'; ctx.stroke();
      ctx.fillStyle = '#E8C77E'; ctx.beginPath(); ctx.arc(cx, sy, sr * 0.3, 0, TAU); ctx.fill();
    }
    // carved crest outline highlight (upper-left light)
    ctx.save(); ctx.beginPath(); archPath(ctx, cx - aw / 2 + F * 0.3, cx + aw / 2 - F * 0.3, G.fy + F * 0.2, at + F * 0.32);
    ctx.lineWidth = Math.max(1, F * 0.08); ctx.strokeStyle = 'rgba(255,248,228,0.55)'; ctx.stroke(); ctx.restore();
    // frame bevels: a light outer lip (top-left), the carved inner step, little carved notches along the rails
    ctx.beginPath(); rr(ctx, G.fx + F * 0.18, G.fy + F * 0.18, G.fw - F * 0.36, G.fh - F * 0.36, G.rad * 0.8);
    ctx.lineWidth = Math.max(1, F * 0.08); ctx.strokeStyle = 'rgba(255,248,228,0.6)'; ctx.stroke();
    ctx.beginPath(); rr(ctx, x - F * 0.32, y - F * 0.32, w + F * 0.64, h + F * 0.64, G.panelR + F * 0.3);
    ctx.lineWidth = Math.max(2, F * 0.22); ctx.strokeStyle = SANDST.shade; ctx.stroke();
    ctx.fillStyle = rgba(SANDST.shade, 0.75);
    var step = Math.max(F * 1.7, 22), k0, nx;
    [[G.fy + F * 0.42, 1], [fbot - F * 0.42, 0]].forEach(function (rail) {
      nx = Math.floor((G.fw - G.rad * 2) / step);
      for (k0 = 0; k0 <= nx; k0++) {
        var px = G.fx + G.rad + (G.fw - G.rad * 2) * (nx ? k0 / nx : 0.5), py = rail[0];
        if (rail[1] && Math.abs(px - cx) < aw * 0.55) continue;   // not under the crest
        ctx.beginPath(); ctx.moveTo(px, py - F * 0.14); ctx.lineTo(px + F * 0.12, py); ctx.lineTo(px, py + F * 0.14); ctx.lineTo(px - F * 0.12, py); ctx.closePath(); ctx.fill();
      }
    });
    var ny = Math.floor((G.fh - G.rad * 2) / step);
    [G.fx + F * 0.42, G.fx + G.fw - F * 0.42].forEach(function (px) {
      for (k0 = 1; k0 < ny; k0++) { var py = G.fy + G.rad + (G.fh - G.rad * 2) * k0 / ny; ctx.beginPath(); ctx.arc(px, py, F * 0.09, 0, TAU); ctx.fill(); }
    });
    // the tile panel
    var surf = tileSurface(ctx, w, h, F);
    if (surf) ctx.drawImage(surf, x, y, w, h);
    else { ctx.save(); ctx.translate(x, y); paintTiles(ctx, w, h, F); ctx.restore(); }
    // winter: the warm crest lantern's light on the panel + a whisper of cool moonlight, so the wall stays clear
    if (wint > 0) {
      ctx.save(); ctx.beginPath(); rr(ctx, x, y, w, h, G.panelR); ctx.clip();
      var cg = ctx.createRadialGradient(cx, y, 0, cx, y, Math.max(w, h) * 0.62);
      cg.addColorStop(0, 'rgba(255,217,138,' + (0.16 * wint).toFixed(3) + ')'); cg.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = cg; ctx.fillRect(x, y, w, h);
      var mg = ctx.createRadialGradient(x + w * 0.8, y + h * 0.2, 0, x + w * 0.8, y + h * 0.2, Math.max(w, h) * 0.7);
      mg.addColorStop(0, 'rgba(190,210,255,' + (0.07 * wint).toFixed(3) + ')'); mg.addColorStop(1, 'rgba(190,210,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(x, y, w, h);
      ctx.restore();
      oasisLantern(ctx, cx, nt + F * 0.12, Math.max(9, Math.min((nb - nt) * 0.62, F * 0.95)), wint, time, 0);
    }
    // the ripple rinse on the tiles themselves
    if (opt.wipe > 0 && opt.wipe < 1) paintWipe(ctx, box, clamp01(opt.wipe), false, time);
    // clay pots at the pillars' feet (inboard), plant + pot fitting under the panel (they may overlap the bottom rail)
    var room = foot - (y + h) - 2, ph2 = Math.max(F * 1.4, Math.min(F * 3.4, room));
    [[G.pl + G.pw * 0.5 + ph2 * 0.42, 1], [G.pr - G.pw * 0.5 - ph2 * 0.42, 2]].forEach(function (p) {
      claypot(ctx, p[0], foot, ph2, season, wint, time, p[1]);
    });
    ctx.restore();
  }
  function wipeGeo(box, u) { var band = box.w * 0.22; return { band: band, lead: box.x - band + (box.w + band * 2) * clamp01(u), sw: Math.max(36, band * 0.55) }; }
  /** Screen x left of which the old drawing is already rinsed away (the middle of the ripple band). */
  function wipeEdge(box, u) { var g = wipeGeo(box, u); return g.lead - g.sw * 0.5; }
  /** The ripple rinse at progress u: a light-aqua wave band with 3 curved ripple lines, its leading edge at x = lead;
   *  `stars` → the old dots sparkle out at the band (aqua-white droplet twinkles). */
  function paintWipe(ctx, box, u, stars, time) {
    var x = box.x, y = box.y, w = box.w, h = box.h, G = wipeGeo(box, u), band = G.band, lead = G.lead, F = frameOf(box), t = time || 0;
    ctx.save(); ctx.beginPath(); rr(ctx, x, y, w, h, Math.max(3, F * 0.3)); ctx.clip();
    var g = ctx.createLinearGradient(lead - band * 1.8, 0, lead, 0);
    g.addColorStop(0, 'rgba(170,230,240,0)'); g.addColorStop(0.5, 'rgba(170,230,240,0.16)'); g.addColorStop(0.86, 'rgba(170,230,240,0.25)'); g.addColorStop(1, 'rgba(210,245,250,0)');
    ctx.fillStyle = g; ctx.fillRect(lead - band * 1.8, y, band * 1.8, h);
    // curved ripple lines bulging forward (to the right), gently wobbling
    ctx.lineCap = 'round';
    [[0.08, 0.5, 1], [0.45, 0.34, 0.8], [0.9, 0.2, 0.6]].forEach(function (r, i) {
      var xx = lead - band * r[0], bulge = band * 0.18 * r[2], wob = Math.sin(t * 3 + i * 1.7 + u * 9) * band * 0.03;
      ctx.beginPath(); ctx.moveTo(xx - bulge, y - 4);
      ctx.bezierCurveTo(xx + bulge * 0.9 + wob, y + h * 0.28, xx + bulge * 0.9 - wob, y + h * 0.72, xx - bulge, y + h + 4);
      ctx.lineWidth = Math.max(2, F * 0.2) * r[2]; ctx.strokeStyle = 'rgba(225,250,255,' + r[1].toFixed(3) + ')'; ctx.stroke();
    });
    if (stars) {
      var R = rng('rinse');
      for (var i = 0; i < 14; i++) {
        var yy = y + h * (0.04 + 0.92 * R()), xx2 = lead - band * (0.1 + 1.2 * R()), ph = R() * TAU;
        var tw = Math.max(0, Math.sin(u * 14 + ph + t * 3));
        sparkle(ctx, xx2, yy, (4 + R() * 7) * tw * Math.max(0.6, Math.min(1.4, F / 22)), 0.85 * tw, ph, '#E6FBFF');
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
    OD.PaintArt.drawPicture(g, pic, st, { time: opt.time || 0, chalkRim: rim, under: opt.under });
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
    if (!pic || !OD.PaintArt || !OD.PaintArt.drawPicture) return;
    u = clamp01(u); if (u <= 0) return;
    var popt = { time: opt.time, chalkRim: opt.chalkRim !== false, under: opt.under };
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    if (u >= 1) { OD.PaintArt.drawPicture(ctx, pic, st, popt); ctx.restore(); return; }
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
      OD.PaintArt.drawPicture(ctx, pic, st, popt); ctx.restore();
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

  OD.SandArt = {
    drawBoard: drawBoard, drawWipe: drawWipe, wipeEdge: wipeEdge, drawDot: drawDot, drawChalkLine: drawChalkLine,
    drawLiveLine: drawLiveLine, drawChalk: drawChalk, drawReveal: drawReveal, drawDust: drawDust, clearCache: clearCache,
    DOT_R: DOT_R, LINE_W: LINE_W, CHALK: CHALK, BOARD: BOARD, BOARD_LT: BOARD_LT, BOARD_DK: BOARD_DK, STICKS: STICKS, FONT: FONT,
    RIM: RIM, STITCH: STITCH, frameOf: frameOf, boardGeo: geo
  };
})(typeof window !== 'undefined' ? (window.OD = window.OD || {}) : (global.OD = global.OD || {}));
