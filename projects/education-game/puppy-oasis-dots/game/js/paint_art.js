/* Coco's Oasis Dots — OD.PaintArt (character artist B; kept from Kiki Paints the City), DESIGN §3 / §4.2. Everything here is drawn by code on a 2D canvas.
 *
 *   drawCanvasFrame(ctx, box, opt)       the wooden easel board: warm wood frame with grain, two brass clips, a ledge, easel
 *                                        legs down to the sidewalk, a clip-lamp on top; box = {x, y, w, h} (= layout.canvas
 *                                        inner area, the picture box); opt {glow 0..1, night 0..1 (lamp lit + a warm cone over
 *                                        the board), groundY? (feet of the legs; default ≈ 0.3·h below the board), time}
 *   drawPicture(ctx, pic, st, opt)       origin = picture top-left (600 × 400 picture px; the caller scales). st = { partId:
 *       { color: name|hex|null, t 0..1, ox, oy, glow 0..1, wob px, sparkle 0..1, dot: name|hex|null, dotPop 0..1, dotJig 0..1 } }
 *       (an array of objects with `id` works too).
 *       Order: under → every part (area desc = small parts on top): navy outline (drawn under its fill, so the visible line
 *       is 6 px) + white fill + colour (radial grow from (ox, oy) with a wobbly wet edge, clipped; at t = 1 full fill +
 *       highlight upper-left + shade lower-right) → glow rims (gold halo + pulsing dashed gold outline) → paint dots (on parts
 *       with t < 0.5: a wobbly splotch r 24 at (cx, cy), 3 px white rim, 2 px navy hairline, 2 satellite drops; scales in with
 *       dotPop (overshoot), jiggles with dotJig, fades out as the fill passes t 0 → 0.5) → deco → label text → sparkles.
 *       opt {time (s), alpha, chalkRim (true | rim px, default 6: a soft cream rim + warm glow outside the silhouette so
 *       the picture pops on the teal tile wall), under (false → skip pic.under ground strips / shadows)}
 *       Animal icons (drawIcon 'animal') come from OD.Pictures.animalIcon, so every OASIS_ANIMAL (camel, fennec, lizard,
 *       tortoise, meerkat, frog, duck, bird) draws through it.
 *   drawPaintShell(ctx, color, r, opt)   a PAINT CAN (name kept): silver tin, wire handle, a thick paint blob bulging out of the
 *                                        top, a drip down the front; origin = centre, ≈ 2r wide;
 *                                        opt {lift 0..1, wob px, glow 0..1, selected bool|0..1, dim bool|0..1, time}
 *   drawBrush(ctx, color, size, angle, opt)  chunky painter's brush; origin = bristle tip; angle 0 = handle straight up
 *                                        (radians, clockwise); size = total length; color null → clean bristles; opt {drip 0..1}
 *   drawBlob(ctx, color, r, stretch, angle)  a flying paint blob at the origin: round head leading along angle (0 = right),
 *                                        tail stretched behind (stretch 1 = round … 3)
 *   drawDot(ctx, color, r, opt)          one paint dot at the origin (opt {seed 0..1, time, jig 0..1})
 *   drawSplash(ctx, color, r, t)         paint splash burst at the origin, t 0..1
 *   drawIcon(ctx, thing, size)           centred on the origin in a size × size box. thing.kind: 'blob' {color} · 'dot' {color}
 *       · 'shape' {shape, color?} · 'animal' {animal, color?} · 'number' {n} · 'letter' {text} · 'dots' {n} · 'size' {size, animal, color?}
 *   drawGhostHand(ctx, size, t)          friendly pointing hand, origin = fingertip (finger points UP), t = 0..1 tap phase
 *   Helpers: pal(color) → {base, dark, light} | null, PALETTE (fallback table), FONT, NAVY, CREAM, DOT_R, clearCache().
 * Path2D objects are cached per path string (node: nothing is drawn, nothing is cached).
 */
(function (OD) {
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
  var NAVY = '#33405E', NAVY_DK = '#1E2740', CREAM = '#FFF8EC', LW = 6, DOT_R = 24;   // board colour: DESIGN §3
  var FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  var TAU = Math.PI * 2;

  // ---------------------------------------------------------------- colour helpers
  function rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(A[i] + (B[i] - A[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function clamp01(v) { v = +v || 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lum(h) {   // relative luminance (WCAG) of a #rrggbb colour
    var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function smooth01(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function nowSec() { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; }
  function pal(c) {
    if (!c) return null;
    var P = OD.PALETTE || FALLBACK_PALETTE, p = (P && P[c]) || FALLBACK_PALETTE[c];
    if (p && typeof p === 'object' && p.base) return { base: p.base, dark: p.dark || mix(p.base, '#000000', 0.35), light: p.light || mix(p.base, '#FFFFFF', 0.45) };
    if (typeof p === 'string') c = p;
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c)) return { base: c, dark: mix(c, '#000000', 0.32), light: mix(c, '#FFFFFF', 0.5) };
    return null;
  }
  function hash(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h % 1000) / 1000; }
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
  }

  // ---------------------------------------------------------------- Path2D cache
  var cache = {}, cacheN = 0, MAX_CACHE = 600;
  function P2(d) {
    if (typeof Path2D === 'undefined') return null;
    var p = cache[d];
    if (!p) {
      if (cacheN > MAX_CACHE) { cache = {}; cacheN = 0; }
      p = cache[d] = new Path2D(d); cacheN++;
    }
    return p;
  }
  function clearCache() { cache = {}; cacheN = 0; iconPics = {}; }
  var sortedOf = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function sortedParts(pic) {
    var s = sortedOf && sortedOf.get(pic);
    if (!s || s.n !== pic.parts.length) {
      s = { n: pic.parts.length, list: pic.parts.slice().sort(function (a, b) { return (b.area || 0) - (a.area || 0); }) };
      if (sortedOf) sortedOf.set(pic, s);
    }
    return s.list;
  }
  function stateMap(st) {
    if (!st) return {};
    if (!Array.isArray(st)) return st;
    var m = {}; st.forEach(function (q) { if (q && q.id != null) m[q.id] = q; }); return m;
  }
  function bboxOf(part) {
    if (part.bbox) return part.bbox;
    var r = 60; return [part.cx - r, part.cy - r, part.cx + r, part.cy + r];
  }

  // ================================================================ PICTURE
  function wobblyBlob(ctx, ox, oy, r, seed, time) {   // the wet paint edge: a slightly wavy circle
    var n = 30;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = i / n * TAU;
      var k = 1 + 0.06 * Math.sin(a * 3 + seed * 9 + time * 1.7) + 0.04 * Math.sin(a * 7 - seed * 5 + time * 2.3) + 0.025 * Math.sin(a * 11 + seed * 3);
      var x = ox + Math.cos(a) * r * k, y = oy + Math.sin(a) * r * k;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
  function paintFill(ctx, part, path, s, c, time) {
    var t = clamp01(s.t), b = bboxOf(part), w = b[2] - b[0], h = b[3] - b[1];
    ctx.save();
    ctx.clip(path);
    if (t >= 1) { ctx.fillStyle = c.base; ctx.fillRect(b[0] - 8, b[1] - 8, w + 16, h + 16); }
    else {
      var ox = s.ox == null ? part.cx : s.ox, oy = s.oy == null ? part.cy : s.oy;
      var far = 0;
      [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].forEach(function (q) { far = Math.max(far, Math.hypot(q[0] - ox, q[1] - oy)); });
      var r = (far + 16) * t, seed = hash(part.id);
      wobblyBlob(ctx, ox, oy, r, seed, time);
      ctx.fillStyle = c.base; ctx.fill();
      ctx.lineWidth = 7; ctx.strokeStyle = rgba(c.light, 0.55 * (1 - t)); ctx.stroke();   // wet rim
      ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(c.dark, 0.35 * (1 - t)); ctx.stroke();
    }
    var k = s.flat ? 0 : smooth01((t - 0.72) / 0.28);   // flat: a sticker at full colour, no shade / shine veil
    if (k > 0) {
      var g = ctx.createLinearGradient(b[0], b[1], b[2], b[3]);
      g.addColorStop(0, rgba(c.dark, 0)); g.addColorStop(0.58, rgba(c.dark, 0)); g.addColorStop(1, rgba(c.dark, 0.2 * k));
      ctx.fillStyle = g; ctx.fillRect(b[0] - 8, b[1] - 8, w + 16, h + 16);
      var m = Math.min(w, h), hx = b[0] + w * 0.32, hy = b[1] + h * 0.27;
      var hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, m * 0.42);
      hg.addColorStop(0, 'rgba(255,255,255,' + (0.5 * k).toFixed(3) + ')'); hg.addColorStop(0.55, 'rgba(255,255,255,' + (0.18 * k).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg; ctx.fillRect(b[0] - 8, b[1] - 8, w + 16, h + 16);
    }
    ctx.restore();
  }
  function backOut(v) { v = clamp01(v); var c = 1.9; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); }
  function splotch(ctx, r, seed, time) {   // a wobbly paint-dot outline around the origin
    var n = 28;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = i / n * TAU, k = 1 + 0.045 * Math.sin(a * 4 + seed * 11) + 0.025 * Math.sin(a * 7 - seed * 7 + time * 1.2);
      var x = Math.cos(a) * r * k, y = Math.sin(a) * r * k;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
  /** One paint dot at the origin: colour splotch, 3 px white rim, 2 px navy hairline, 2 satellite drops, a shine. */
  function drawDot(ctx, color, r, opt) {
    opt = opt || {};
    var c = pal(color); if (!c || !(r > 0)) return;
    var seed = opt.seed == null ? 0.3 : opt.seed, time = opt.time || 0, jig = clamp01(opt.jig);
    ctx.save(); ctx.lineJoin = 'round';
    if (jig > 0) { var q = 1 + 0.14 * jig * Math.sin(time * 34); ctx.scale(q, 2 - q); ctx.rotate(0.12 * jig * Math.sin(time * 27)); }
    var k = r / DOT_R, rim = 3 * k, hair = 2 * k;
    var drops = [[seed * 6.28 + 0.7, 1.36, 0.15], [seed * 6.28 + 1.45, 1.28, 0.1]];
    function all(rad, extra) {
      splotch(ctx, rad + extra, seed, time); ctx.fill();
      drops.forEach(function (d) { ctx.beginPath(); ctx.arc(Math.cos(d[0]) * r * d[1], Math.sin(d[0]) * r * d[1], r * d[2] + extra, 0, TAU); ctx.fill(); });
    }
    ctx.fillStyle = NAVY; all(r, rim + hair);
    ctx.fillStyle = '#FFFFFF'; all(r, rim);
    ctx.fillStyle = c.base; all(r, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.3, r * 0.15, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function sparkleStar(ctx, x, y, r, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var q = i % 2 ? r * 0.28 : r, an = i * Math.PI / 4; if (i) ctx.lineTo(Math.cos(an) * q, Math.sin(an) * q); else ctx.moveTo(q, 0); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  /** Coco's Oasis Dots: a soft cream rim (≈ 6 px) outside the whole silhouette so the picture pops off the teal tile wall —
   *  a wide warm glow, a soft halo, then the rim (the inner half is covered by the fills drawn after it). */
  function drawChalkRim(ctx, parts, S, rimOpt) {
    var w = typeof rimOpt === 'number' ? rimOpt : 6, base = LW * 2;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function each(fn) {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], path = P2(p.d), wob = +((S[p.id] || {}).wob) || 0;
        if (!path) continue;
        if (wob) { ctx.save(); ctx.translate(wob, 0); fn(path); ctx.restore(); } else fn(path);
      }
    }
    // Coco's Oasis Dots: a soft cream rim that pops on the teal tile wall — a wide warm glow, a soft halo, the cream rim
    ctx.lineWidth = base + w * 2 + 22; ctx.strokeStyle = 'rgba(255,236,170,0.10)'; each(function (q) { ctx.stroke(q); });
    ctx.lineWidth = base + w * 2 + 10; ctx.strokeStyle = 'rgba(255,246,220,0.22)'; each(function (q) { ctx.stroke(q); });
    ctx.lineWidth = base + w * 2; ctx.strokeStyle = 'rgba(255,246,220,0.96)'; each(function (q) { ctx.stroke(q); });
    ctx.restore();
  }
  function drawPicture(ctx, pic, st, opt) {
    if (!pic || !pic.parts) return;
    opt = opt || {};
    var time = opt.time == null ? nowSec() : opt.time, S = stateMap(st), parts = sortedParts(pic), i, p, s, path;
    var wobOf = {};
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha *= clamp01(opt.alpha);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (opt.under !== false) (pic.under || []).forEach(function (u) { var q = P2(u.d); if (q) { ctx.fillStyle = u.fill || '#EEF6F4'; ctx.fill(q); } });
    if (opt.chalkRim) drawChalkRim(ctx, parts, S, opt.chalkRim);
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; s = S[p.id] || {}; path = P2(p.d);
      if (!path) continue;
      var wob = +s.wob || 0; wobOf[p.id] = wob;
      ctx.save();
      if (wob) ctx.translate(wob, 0);
      var c = pal(s.color), dark = !!(c && s.t > 0.4 && lum(c.base) < 0.2);
      // purple / blue / red fills: a darker outline + a thin light inner line so the shape still reads (visual P2-6)
      ctx.lineWidth = LW * 2; ctx.strokeStyle = dark ? NAVY_DK : NAVY; ctx.stroke(path);
      ctx.fillStyle = '#FFFFFF'; ctx.fill(path);
      if (!(c && s.t >= 1)) {   // unpainted: a faint inner shadow lifts the white part off the cream board
        ctx.save(); ctx.clip(path); ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(51,64,94,0.09)'; ctx.stroke(path); ctx.restore();
      }
      if (c && s.t > 0) paintFill(ctx, p, path, s, c, time);
      if (dark) {
        ctx.save(); ctx.clip(path); ctx.lineWidth = 4 + LW * 2;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * smooth01((s.t - 0.4) / 0.6)).toFixed(3) + ')'; ctx.stroke(path);
        ctx.lineWidth = LW * 2; ctx.strokeStyle = NAVY_DK; ctx.stroke(path);
        ctx.restore();
      }
      ctx.restore();
    }
    // glow rims (the target that shines)
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; s = S[p.id];
      if (!s || !(s.glow > 0)) continue;
      path = P2(p.d);
      // a steady target glow reads strong on big parts too (visual P2-5): boosted level + a soft gold fill over the whole area
      var gl = clamp01(s.glow * 1.3), pulse = 0.5 + 0.5 * Math.sin(time * 6);
      ctx.save();
      if (wobOf[p.id]) ctx.translate(wobOf[p.id], 0);
      ctx.fillStyle = 'rgba(255,214,90,' + ((s.t > 0 ? 0.12 : 0.26) * gl * (0.6 + 0.4 * pulse)).toFixed(3) + ')'; ctx.fill(path);
      ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(255,206,70,' + (0.30 * gl * (0.55 + 0.45 * pulse)).toFixed(3) + ')'; ctx.stroke(path);
      ctx.lineWidth = 15; ctx.strokeStyle = 'rgba(255,236,150,' + (0.45 * gl).toFixed(3) + ')'; ctx.stroke(path);
      if (ctx.setLineDash) { ctx.setLineDash([18, 12]); ctx.lineDashOffset = -time * 40; }
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(232,160,20,' + (0.95 * gl).toFixed(3) + ')'; ctx.stroke(path);
      if (ctx.setLineDash) ctx.setLineDash([]);
      ctx.restore();
    }
    // paint dots (matchDot): on unpainted parts, above the glow rims, below the deco
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; s = S[p.id];
      if (!s || !s.dot) continue;
      var t0 = clamp01(s.t), fade = 1 - smooth01(t0 / 0.5), pop = s.dotPop == null ? 1 : clamp01(s.dotPop);
      if (fade <= 0 || pop <= 0) continue;
      ctx.save();
      ctx.translate(p.cx + (wobOf[p.id] || 0), p.cy);
      ctx.globalAlpha *= fade;
      drawDot(ctx, s.dot, DOT_R * (opt.dotScale > 1 ? Math.min(1.3, opt.dotScale) : 1) * backOut(pop), { seed: hash(p.id), time: time, jig: s.dotJig });
      ctx.restore();
    }
    // deco (eyes, windows, wheels…) on top of the fills
    (pic.deco || []).forEach(function (q) {
      var dp = P2(q.d); if (!dp) return;
      var wb = q.part ? wobOf[q.part] || 0 : 0;
      if (wb) { ctx.save(); ctx.translate(wb, 0); }
      if (q.fill) { ctx.fillStyle = q.fill; ctx.fill(dp); }
      if (q.stroke) { ctx.lineWidth = q.width || 5; ctx.strokeStyle = q.stroke; ctx.stroke(dp); }
      if (wb) ctx.restore();
    });
    // labels
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (p.text == null || p.text === '') continue;
      var b = bboxOf(p), r = Math.min(b[2] - b[0], b[3] - b[1]) / 2, txt = String(p.text);
      var fs = r * (txt.length > 2 ? 0.78 : txt.length > 1 ? 0.98 : 1.18);
      ctx.save();
      if (wobOf[p.id]) ctx.translate(wobOf[p.id], 0);
      ctx.font = '800 ' + Math.round(fs) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var tx = (b[0] + b[2]) / 2, ty = (b[1] + b[3]) / 2 + fs * 0.05;
      ctx.lineWidth = Math.max(6, fs * 0.16); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.strokeText(txt, tx, ty);
      ctx.fillStyle = NAVY; ctx.fillText(txt, tx, ty);
      ctx.restore();
    }
    // sparkles
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; s = S[p.id];
      if (!s || !(s.sparkle > 0)) continue;
      var bb = bboxOf(p), cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, rad = Math.min(bb[2] - bb[0], bb[3] - bb[1]) * 0.42;
      var sp = clamp01(s.sparkle), seed = hash(p.id) * 10;
      ctx.save(); ctx.fillStyle = 'rgba(255,250,220,' + (0.95 * sp).toFixed(3) + ')';
      for (var k = 0; k < 5; k++) {
        var a = seed + k * 1.257 + time * 0.8, tw = 0.6 + 0.4 * Math.sin(time * 7 + k * 2.1);
        sparkleStar(ctx, cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.8, (8 + 6 * tw) * (0.5 + 0.5 * sp), a);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // ================================================================ CANVAS FRAME (wooden easel board)
  var WOOD = { base: '#C89B6A', dark: '#9C7046', light: '#DDB688', line: '#7A5534', grain: 'rgba(122,85,52,0.28)' };
  var BRASS = { base: '#D9A441', dark: '#9A6E1E', light: '#F3D27A' };
  function woodFill(ctx, x0, y0, x1, y1, vertical) {
    var g = vertical ? ctx.createLinearGradient(x0, 0, x1, 0) : ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, WOOD.light); g.addColorStop(0.45, WOOD.base); g.addColorStop(1, WOOD.dark);
    return g;
  }
  function leg(ctx, x0, y0, x1, y1, w) {   // a tapered easel leg from (x0, y0) to the foot (x1, y1)
    var dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * w / 2, y0 + ny * w / 2); ctx.lineTo(x1 + nx * w * 0.36, y1 + ny * w * 0.36);
    ctx.quadraticCurveTo(x1, y1 + w * 0.3, x1 - nx * w * 0.36, y1 - ny * w * 0.36);
    ctx.lineTo(x0 - nx * w / 2, y0 - ny * w / 2); ctx.closePath();
    ctx.fillStyle = woodFill(ctx, Math.min(x0, x1) - w, 0, Math.max(x0, x1) + w, 0, true); ctx.fill();
    ctx.lineWidth = Math.max(2, w * 0.12); ctx.strokeStyle = WOOD.line; ctx.stroke();
  }
  function clip(ctx, cx, cy, s) {   // a brass bulldog clip biting the top of the board
    ctx.save(); ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    ctx.beginPath(); rr(ctx, -s * 0.62, -s * 0.5, s * 1.24, s * 0.86, s * 0.2);
    var g = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.4); g.addColorStop(0, BRASS.light); g.addColorStop(0.55, BRASS.base); g.addColorStop(1, BRASS.dark);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(1.5, s * 0.09); ctx.strokeStyle = BRASS.dark; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * 0.44, -s * 0.14); ctx.lineTo(s * 0.44, -s * 0.14); ctx.strokeStyle = 'rgba(154,110,30,0.7)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -s * 0.62, s * 0.3, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = Math.max(2, s * 0.12); ctx.strokeStyle = '#8E95A3'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); rr(ctx, -s * 0.48, -s * 0.42, s * 0.42, s * 0.14, s * 0.07); ctx.fill();
    ctx.restore();
  }
  function lamp(ctx, cx, top, s, on) {   // the little clip-lamp on the top of the easel; on 0..1
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (on > 0) {
      var hg = ctx.createRadialGradient(cx, top - s * 0.5, 0, cx, top - s * 0.5, s * 2.4);
      hg.addColorStop(0, 'rgba(255,217,138,' + (0.75 * on).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, top - s * 0.5, s * 2.4, 0, TAU); ctx.fill();
    }
    ctx.lineWidth = Math.max(3, s * 0.16); ctx.strokeStyle = '#5B6170';
    ctx.beginPath(); ctx.moveTo(cx - s * 0.9, top + s * 0.1); ctx.quadraticCurveTo(cx - s * 0.9, top - s * 1.3, cx, top - s * 1.25); ctx.stroke();
    // shade (a dome tipped towards the board)
    ctx.save(); ctx.translate(cx + s * 0.15, top - s * 1.05); ctx.rotate(0.35);
    ctx.beginPath(); ctx.moveTo(-s * 0.62, s * 0.28); ctx.quadraticCurveTo(-s * 0.58, -s * 0.5, 0, -s * 0.52); ctx.quadraticCurveTo(s * 0.58, -s * 0.5, s * 0.62, s * 0.28); ctx.closePath();
    var sg = ctx.createLinearGradient(-s * 0.6, 0, s * 0.6, 0); sg.addColorStop(0, '#8FA6A0'); sg.addColorStop(1, '#5E746F');
    ctx.fillStyle = sg; ctx.fill(); ctx.lineWidth = Math.max(1.5, s * 0.08); ctx.strokeStyle = '#3E4E4A'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, s * 0.3, s * 0.4, s * 0.14, 0, 0, TAU);
    ctx.fillStyle = on > 0 ? mix('#E9E4D8', '#FFF6D0', on) : '#E9E4D8'; ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  function drawCanvasFrame(ctx, box, opt) {
    opt = opt || {};
    var x = box.x, y = box.y, w = box.w, h = box.h, F = Math.max(14, Math.min(30, Math.min(w, h) * 0.05));
    var X = x - F, Y = y - F, WW = w + 2 * F, HH = h + 2 * F, R0 = F * 0.7, night = clamp01(opt.night);
    var foot = opt.groundY != null ? Math.max(Y + HH + F, opt.groundY) : Y + HH + Math.min(h * 0.3, 130);
    var lw = Math.max(12, F * 0.9);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // easel legs (behind the board) + their soft shadow on the sidewalk
    ctx.fillStyle = 'rgba(40,36,30,0.18)'; ctx.beginPath(); ctx.ellipse(x + w / 2, foot + 2, WW * 0.42, Math.max(6, F * 0.45), 0, 0, TAU); ctx.fill();
    leg(ctx, x + w / 2, Y + F * 0.5, x + w / 2, foot - 2, lw * 0.85);                          // back leg
    leg(ctx, X + WW * 0.24, Y + HH * 0.55, X + WW * 0.1, foot, lw);
    leg(ctx, X + WW * 0.76, Y + HH * 0.55, X + WW * 0.9, foot, lw);
    if (opt.glow > 0) {
      var gl = clamp01(opt.glow);
      ctx.beginPath(); rr(ctx, X - 6, Y - 6, WW + 12, HH + 12, R0 + 6);
      ctx.lineWidth = 18; ctx.strokeStyle = 'rgba(255,214,90,' + (0.45 * gl).toFixed(3) + ')'; ctx.stroke();
    }
    // drop shadow + wooden frame with grain
    ctx.fillStyle = 'rgba(40,36,30,0.22)'; ctx.beginPath(); rr(ctx, X + 4, Y + 9, WW, HH, R0); ctx.fill();
    ctx.beginPath(); rr(ctx, X, Y, WW, HH, R0); ctx.fillStyle = woodFill(ctx, X, Y, X, Y + HH, false); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = WOOD.grain; ctx.lineWidth = 2;
    for (var gy = 0; gy < 3; gy++) {
      var yy = Y + F * (0.3 + gy * 0.22);
      ctx.beginPath(); ctx.moveTo(X, yy); ctx.bezierCurveTo(X + WW * 0.3, yy - 3, X + WW * 0.6, yy + 4, X + WW, yy - 1); ctx.stroke();
      var yb = Y + HH - F * (0.3 + gy * 0.22);
      ctx.beginPath(); ctx.moveTo(X, yb); ctx.bezierCurveTo(X + WW * 0.35, yb + 3, X + WW * 0.7, yb - 4, X + WW, yb + 1); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fillRect(X, Y, WW, Math.max(3, F * 0.18));
    ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = WOOD.line; ctx.beginPath(); rr(ctx, X, Y, WW, HH, R0); ctx.stroke();
    // the cream board, a soft inner shadow + bevel line
    ctx.beginPath(); rr(ctx, x, y, w, h, F * 0.3); ctx.fillStyle = CREAM; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(122,85,52,0.13)'; ctx.beginPath(); rr(ctx, x - 3, y - 3, w + 6, h + 6, F * 0.3); ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(122,85,52,0.7)'; ctx.beginPath(); rr(ctx, x, y, w, h, F * 0.3); ctx.stroke();
    // the ledge the board rests on
    var ly = Y + HH - F * 0.15, lh = F * 0.9;
    ctx.beginPath(); rr(ctx, X - F * 0.5, ly, WW + F, lh, lh * 0.35); ctx.fillStyle = woodFill(ctx, 0, ly, 0, ly + lh, false); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = WOOD.line; ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,210,0.45)'; ctx.fillRect(X - F * 0.3, ly + 2, WW + F * 0.6, Math.max(2, lh * 0.16));
    // brass clips
    var cs = Math.max(14, F * 1.05);
    clip(ctx, X + WW * 0.3, Y + F * 0.45, cs); clip(ctx, X + WW * 0.7, Y + F * 0.45, cs);
    // the clip-lamp: always there, lit at night (a warm cone over the board)
    if (night > 0) {
      var cg = ctx.createRadialGradient(x + w / 2, Y, 0, x + w / 2, Y, Math.max(w, h) * 0.95);
      cg.addColorStop(0, 'rgba(255,217,138,' + (0.30 * night).toFixed(3) + ')'); cg.addColorStop(0.6, 'rgba(255,217,138,' + (0.12 * night).toFixed(3) + ')');
      cg.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.save(); ctx.beginPath(); ctx.moveTo(x + w / 2 - F, Y); ctx.lineTo(X - F, Y + HH + F); ctx.lineTo(X + WW + F, Y + HH + F); ctx.lineTo(x + w / 2 + F, Y); ctx.closePath();
      ctx.fillStyle = cg; ctx.fill(); ctx.restore();
    }
    lamp(ctx, x + w / 2, Y + F * 0.2, Math.max(16, F * 1.2), night);
    ctx.restore();
  }

  // ================================================================ PAINT CAN (drawPaintShell keeps its name)
  var TIN = { a: '#EEF1F5', b: '#C3CAD5', c: '#8E97A6', line: '#5F6878' };
  function drawPaintShell(ctx, color, r, opt) {
    opt = opt || {};
    var c = pal(color) || { base: '#DDDDDD', dark: '#999999', light: '#F2F2F2' };
    var lift = clamp01(opt.lift), wob = +opt.wob || 0, time = opt.time == null ? nowSec() : opt.time;
    var sel = opt.selected === true ? 1 : clamp01(opt.selected), dim = opt.dim === true ? 1 : clamp01(opt.dim), glow = clamp01(opt.glow);
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(40,36,30,' + (0.22 * (1 - 0.45 * lift)).toFixed(3) + ')';   // shadow on the sidewalk
    ctx.beginPath(); ctx.ellipse(0, r * 0.84, r * (0.86 - 0.15 * lift), r * 0.15, 0, 0, TAU); ctx.fill();
    ctx.translate(wob, -r * 0.24 * lift); ctx.rotate(wob * 0.02);
    var sc = 1 + 0.06 * lift + 0.04 * sel; ctx.scale(sc, sc);
    if (dim) ctx.globalAlpha *= 1 - 0.55 * dim;
    if (glow > 0 || sel > 0) {
      var pulse = 0.75 + 0.25 * Math.sin(time * 6), gg = Math.max(glow, sel * 0.8) * pulse;
      var hg = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.45);
      hg.addColorStop(0, 'rgba(255,220,100,' + (0.55 * gg).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(255,220,100,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0, TAU); ctx.fill();
    }
    var lw = Math.max(2, r * 0.07), cw = r * 0.8, top = -r * 0.26, bot = r * 0.76, ery = r * 0.2;
    // wire handle (behind)
    ctx.beginPath(); ctx.moveTo(-cw * 0.98, top + r * 0.08); ctx.bezierCurveTo(-cw * 0.95, -r * 1.25, cw * 0.95, -r * 1.25, cw * 0.98, top + r * 0.08);
    ctx.lineWidth = Math.max(2.5, r * 0.08); ctx.strokeStyle = TIN.line; ctx.stroke();
    ctx.lineWidth = Math.max(1.2, r * 0.035); ctx.strokeStyle = TIN.a; ctx.stroke();
    // tin body
    ctx.beginPath(); ctx.moveTo(-cw, top); ctx.lineTo(-cw, bot - ery * 0.6); ctx.ellipse(0, bot - ery * 0.6, cw, ery, 0, Math.PI, 0, true); ctx.lineTo(cw, top); ctx.closePath();
    var tg = ctx.createLinearGradient(-cw, 0, cw, 0); tg.addColorStop(0, TIN.b); tg.addColorStop(0.28, TIN.a); tg.addColorStop(0.7, TIN.b); tg.addColorStop(1, TIN.c);
    ctx.fillStyle = tg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = TIN.line; ctx.stroke();
    // two rolled rings + a cream band with a colour swatch (no text)
    ctx.lineWidth = Math.max(1.5, r * 0.04); ctx.strokeStyle = 'rgba(95,104,120,0.6)';
    [top + r * 0.2, bot - r * 0.2].forEach(function (yy) { ctx.beginPath(); ctx.ellipse(0, yy, cw, ery * 0.55, 0, 0.1, Math.PI - 0.1); ctx.stroke(); });
    ctx.beginPath(); rr(ctx, -cw * 0.62, top + r * 0.38, cw * 1.24, r * 0.4, r * 0.08); ctx.fillStyle = '#FFF6E6'; ctx.fill(); ctx.lineWidth = Math.max(1.5, r * 0.035); ctx.strokeStyle = TIN.line; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, top + r * 0.58, r * 0.13, 0, TAU); ctx.fillStyle = c.base; ctx.fill(); ctx.strokeStyle = c.dark; ctx.stroke();
    // open rim
    ctx.beginPath(); ctx.ellipse(0, top, cw, ery, 0, 0, TAU); ctx.fillStyle = TIN.c; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = TIN.line; ctx.stroke();
    // the paint: a full surface + a thick blob bulging out of the can
    ctx.beginPath(); ctx.ellipse(0, top + r * 0.02, cw * 0.86, ery * 0.78, 0, 0, TAU); ctx.fillStyle = c.base; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-cw * 0.86, top + r * 0.02);
    ctx.bezierCurveTo(-cw * 0.9, top - r * 0.36, -cw * 0.3, top - r * 0.5, 0, top - r * 0.42);
    ctx.bezierCurveTo(cw * 0.36, top - r * 0.52, cw * 0.92, top - r * 0.34, cw * 0.86, top + r * 0.02);
    ctx.quadraticCurveTo(0, top + r * 0.2, -cw * 0.86, top + r * 0.02); ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(2, r * 0.06); ctx.strokeStyle = c.dark; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.ellipse(-r * 0.26, top - r * 0.24, r * 0.17, r * 0.07, -0.25, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.08, top - r * 0.32, r * 0.045, 0, TAU); ctx.fill();
    // a drip down the front
    ctx.beginPath(); ctx.moveTo(r * 0.12, top + r * 0.1);
    ctx.lineTo(r * 0.12, top + r * 0.34); ctx.quadraticCurveTo(r * 0.12, top + r * 0.46, r * 0.21, top + r * 0.46); ctx.quadraticCurveTo(r * 0.3, top + r * 0.46, r * 0.3, top + r * 0.34);
    ctx.lineTo(r * 0.3, top + r * 0.12); ctx.closePath();
    ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(1.2, r * 0.035); ctx.strokeStyle = c.dark; ctx.stroke();
    if (sel > 0) {   // selected: a white dashed ring with a navy edge
      ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 1.12, r * 1.02, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(51,64,94,' + (0.9 * sel).toFixed(3) + ')'; ctx.lineWidth = r * 0.16; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + sel.toFixed(3) + ')'; ctx.lineWidth = r * 0.09;
      if (ctx.setLineDash) { ctx.setLineDash([r * 0.26, r * 0.1]); ctx.lineDashOffset = -time * 30; }
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // ================================================================ BRUSH (a chunky painter's brush)
  function drawBrush(ctx, color, size, angle, opt) {
    opt = opt || {};
    var s = size, c = pal(color);
    ctx.save(); ctx.rotate(angle || 0); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var lw = Math.max(1.6, s * 0.02);
    // wooden handle: fat, tapering to a rounded end with a hanging hole
    ctx.beginPath();
    ctx.moveTo(-s * 0.068, -s * 0.42); ctx.bezierCurveTo(-s * 0.09, -s * 0.62, -s * 0.05, -s * 0.82, -s * 0.05, -s * 0.93);
    ctx.quadraticCurveTo(0, -s * 1.0, s * 0.05, -s * 0.93); ctx.bezierCurveTo(s * 0.05, -s * 0.82, s * 0.09, -s * 0.62, s * 0.068, -s * 0.42); ctx.closePath();
    var hg = ctx.createLinearGradient(-s * 0.08, 0, s * 0.08, 0); hg.addColorStop(0, '#E7B27A'); hg.addColorStop(0.45, '#C98B4E'); hg.addColorStop(1, '#9C6634');
    ctx.fillStyle = hg; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = '#6E4626'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,215,0.55)'; ctx.beginPath(); ctx.ellipse(-s * 0.035, -s * 0.66, s * 0.012, s * 0.2, 0.04, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6E4626'; ctx.beginPath(); ctx.arc(0, -s * 0.9, s * 0.016, 0, TAU); ctx.fill();
    // ferrule: wide grey metal with crimp lines
    ctx.beginPath(); rr(ctx, -s * 0.092, -s * 0.44, s * 0.184, s * 0.15, s * 0.024);
    var fg = ctx.createLinearGradient(-s * 0.092, 0, s * 0.092, 0); fg.addColorStop(0, '#E4E8EE'); fg.addColorStop(0.5, '#BCC3CE'); fg.addColorStop(1, '#8E97A6');
    ctx.fillStyle = fg; ctx.fill(); ctx.strokeStyle = '#5F6878'; ctx.stroke();
    ctx.strokeStyle = 'rgba(95,104,120,0.65)'; ctx.beginPath(); ctx.moveTo(-s * 0.085, -s * 0.395); ctx.lineTo(s * 0.085, -s * 0.395); ctx.moveTo(-s * 0.085, -s * 0.35); ctx.lineTo(s * 0.085, -s * 0.35); ctx.stroke();
    // bristles: a flat chunky tuft with a rounded tip
    function bristles() {
      ctx.beginPath(); ctx.moveTo(-s * 0.088, -s * 0.29);
      ctx.bezierCurveTo(-s * 0.1, -s * 0.16, -s * 0.07, -s * 0.03, -s * 0.02, 0);
      ctx.quadraticCurveTo(0, s * 0.008, s * 0.02, 0);
      ctx.bezierCurveTo(s * 0.07, -s * 0.03, s * 0.1, -s * 0.16, s * 0.088, -s * 0.29); ctx.closePath();
    }
    bristles(); ctx.fillStyle = '#F2E4C8'; ctx.fill();
    if (c) {
      ctx.save(); bristles(); ctx.clip();
      ctx.fillStyle = c.base; ctx.beginPath(); ctx.moveTo(-s * 0.12, -s * 0.16); ctx.quadraticCurveTo(-s * 0.04, -s * 0.21, 0, -s * 0.17); ctx.quadraticCurveTo(s * 0.05, -s * 0.13, s * 0.12, -s * 0.18);
      ctx.lineTo(s * 0.12, s * 0.03); ctx.lineTo(-s * 0.12, s * 0.03); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(-s * 0.034, -s * 0.1, s * 0.012, s * 0.045, 0.2, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(120,96,60,0.45)'; ctx.lineWidth = lw * 0.7;
    ctx.beginPath(); ctx.moveTo(-s * 0.04, -s * 0.27); ctx.lineTo(-s * 0.02, -s * 0.07); ctx.moveTo(s * 0.04, -s * 0.27); ctx.lineTo(s * 0.02, -s * 0.07); ctx.moveTo(0, -s * 0.28); ctx.lineTo(0, -s * 0.05); ctx.stroke();
    bristles(); ctx.lineWidth = lw; ctx.strokeStyle = c ? c.dark : '#9C8256'; ctx.stroke();
    if (c && opt.drip > 0) {
      var dr = clamp01(opt.drip), dy = s * 0.05 + s * 0.08 * dr, rd = s * 0.03 * (0.6 + 0.4 * dr);
      ctx.fillStyle = c.base; ctx.strokeStyle = c.dark;
      ctx.beginPath(); ctx.moveTo(-rd * 0.5, s * 0.0); ctx.quadraticCurveTo(-rd, dy - rd, 0, dy + rd); ctx.quadraticCurveTo(rd, dy - rd, rd * 0.5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================ FLYING PAINT BLOB
  /** A paint blob in flight, centred on the origin: a round head leading along `angle` (radians, 0 = moving right), a tail
   *  stretched behind it; stretch 1 = round, 2 = twice as long (the caller derives it from the speed). */
  function drawBlob(ctx, color, r, stretch, angle) {
    var c = pal(color) || { base: '#DDDDDD', dark: '#999999', light: '#F2F2F2' };
    var k = Math.max(1, Math.min(3, +stretch || 1)), tail = r * (1 + 1.6 * (k - 1)), rh = r / Math.sqrt(0.6 + 0.4 * k);
    ctx.save(); ctx.rotate(angle || 0); ctx.lineJoin = 'round';
    ctx.beginPath();
    if (k < 1.08) { ctx.arc(0, 0, r, 0, TAU); tail = 0; } else {
    ctx.moveTo(-tail, 0);
    ctx.bezierCurveTo(-tail * 0.55, -rh * 0.35, -rh * 0.4, -rh, rh * 0.15, -rh);
    ctx.bezierCurveTo(rh * 0.75, -rh, rh * 1.08, -rh * 0.5, rh * 1.08, 0);
    ctx.bezierCurveTo(rh * 1.08, rh * 0.5, rh * 0.75, rh, rh * 0.15, rh);
    ctx.bezierCurveTo(-rh * 0.4, rh, -tail * 0.55, rh * 0.35, -tail, 0);
    }
    ctx.closePath();
    if (!tail) rh = r;
    ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeStyle = c.dark; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.ellipse(rh * 0.3, -rh * 0.42, rh * 0.32, rh * 0.16, -0.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ================================================================ SPLASH
  function drawSplash(ctx, color, r, t) {
    var c = pal(color) || { base: '#FFFFFF', dark: '#AAAAAA', light: '#FFFFFF' };
    t = clamp01(t);
    if (t >= 1) return;
    var e = 1 - Math.pow(1 - t, 3), a = Math.pow(1 - t, 0.7);
    ctx.save(); ctx.globalAlpha *= a;
    var cs = r * (0.35 + 0.35 * e);
    ctx.fillStyle = c.base; ctx.beginPath();
    for (var i = 0; i <= 16; i++) { var an = i / 16 * TAU, k = i % 2 ? 0.72 : 1; if (i) ctx.lineTo(Math.cos(an) * cs * k, Math.sin(an) * cs * k); else ctx.moveTo(cs, 0); }
    ctx.closePath(); ctx.fill();
    for (var j = 0; j < 9; j++) {
      var ang = j * 0.698 + 0.3, d = r * (0.4 + 0.75 * e) * (0.8 + 0.25 * ((j * 7) % 3) / 2), rs = r * 0.11 * (1 - 0.6 * t) * (1 + (j % 3) * 0.3);
      ctx.beginPath(); ctx.arc(Math.cos(ang) * d, Math.sin(ang) * d, rs, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(-cs * 0.3, -cs * 0.3, cs * 0.22, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ================================================================ ICONS
  var iconPics = {};
  function iconPic(animal) {
    if (!iconPics[animal] && OD.Pictures && OD.Pictures.animalIcon) iconPics[animal] = OD.Pictures.animalIcon(animal);
    return iconPics[animal];
  }
  function bubbleBack(ctx, r) {
    ctx.fillStyle = '#E8F5FA'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.07); ctx.strokeStyle = NAVY; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.74, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
  }
  function bigText(ctx, txt, s) {
    var fs = s * (txt.length > 2 ? 0.4 : txt.length > 1 ? 0.5 : 0.62);
    ctx.font = '800 ' + Math.round(fs) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, fs * 0.14); ctx.strokeStyle = '#FFFFFF'; ctx.strokeText(txt, 0, fs * 0.05);
    ctx.fillStyle = NAVY; ctx.fillText(txt, 0, fs * 0.05);
  }
  /* sticker colours (star-button animal stickers): the animal's own colour at full strength — the pale def colours are
     for the paint-the-picture board and look milky on the dark teal pebble buttons */
  var STICKER = { camel: '#C9935A', fennec: '#EDC48C', lizard: '#9DBB6A', tortoise: '#A9AE62', meerkat: '#D2B88E', frog: '#4CC26B',
    duck: '#FFD23F', bird: '#4FA3E8' };
  function drawAnimalIcon(ctx, animal, color, k, sticker) {
    var p = iconPic(animal); if (!p) return;
    var st = {}; st[p.parts[0].id] = { color: color || (sticker && STICKER[animal]) || p.parts[0].def, t: 1, flat: !!sticker };
    ctx.save(); ctx.scale(k, k); drawPicture(ctx, p, st, { time: 0 }); ctx.restore();
  }
  /** Talk time "How many balloons?": n party balloons (red / blue / yellow / green), each with a shine, a knot and a
   *  curly string, in rows of `per`, fitting the s × s box. */
  function drawBalloons(ctx, n, per, s) {
    var COLS = ['red', 'blue', 'yellow', 'green'], rows = Math.ceil(n / Math.max(1, per));
    var cw = s * 0.92 / Math.max(per, 2), rh = s * 0.94 / Math.max(rows, 1);
    var r = Math.min(cw * 0.4, rh / 3.1), i;
    for (i = 0; i < n; i++) {
      var row = Math.floor(i / per), inRow = Math.min(per, n - row * per), col = i - row * per;
      var x = (col - (inRow - 1) / 2) * cw, y = (row - (rows - 1) / 2) * rh - r * 0.45;
      var c = pal(COLS[i % COLS.length]) || pal('red'), ry = r * 1.16;
      // the string: from the knot, a gentle S curve down
      ctx.lineWidth = Math.max(1.5, r * 0.08); ctx.strokeStyle = NAVY;
      ctx.beginPath(); ctx.moveTo(x, y + ry + r * 0.16);
      ctx.bezierCurveTo(x - r * 0.35, y + ry + r * 0.6, x + r * 0.35, y + ry + r * 0.95, x - r * 0.05, y + ry + r * 1.35); ctx.stroke();
      // the knot
      ctx.fillStyle = c.dark; ctx.beginPath();
      ctx.moveTo(x, y + ry - r * 0.04); ctx.lineTo(x - r * 0.16, y + ry + r * 0.2); ctx.lineTo(x + r * 0.16, y + ry + r * 0.2); ctx.closePath(); ctx.fill();
      // the balloon: slightly egg-shaped, navy outline, light top-left, darker bottom-right
      ctx.beginPath(); ctx.ellipse(x, y, r, ry, 0, 0, TAU);
      var bg = ctx.createRadialGradient(x - r * 0.35, y - ry * 0.4, r * 0.1, x, y, ry);
      bg.addColorStop(0, c.light); bg.addColorStop(0.55, c.base); bg.addColorStop(1, c.dark);
      ctx.fillStyle = bg; ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.1); ctx.strokeStyle = NAVY; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - ry * 0.42, r * 0.2, r * 0.32, -0.5, 0, TAU); ctx.fill();
    }
  }
  function drawIcon(ctx, thing, size) {
    if (!thing) return;
    var s = size || 100, c;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    switch (thing.kind) {
      case 'blob':
        c = pal(thing.color) || pal('#DDDDDD');
        ctx.beginPath();
        ctx.moveTo(-s * 0.36, s * 0.1);
        ctx.bezierCurveTo(-s * 0.42, -s * 0.28, -s * 0.1, -s * 0.4, s * 0.04, -s * 0.36);
        ctx.bezierCurveTo(s * 0.34, -s * 0.34, s * 0.44, -s * 0.08, s * 0.36, s * 0.14);
        ctx.bezierCurveTo(s * 0.3, s * 0.3, s * 0.18, s * 0.2, s * 0.14, s * 0.32);
        ctx.bezierCurveTo(s * 0.1, s * 0.42, -s * 0.02, s * 0.42, -s * 0.04, s * 0.3);
        ctx.bezierCurveTo(-s * 0.08, s * 0.22, -s * 0.3, s * 0.32, -s * 0.36, s * 0.1);
        ctx.closePath();
        ctx.fillStyle = c.base; ctx.fill(); ctx.lineWidth = Math.max(2, s * 0.04); ctx.strokeStyle = c.dark; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-s * 0.14, -s * 0.18, s * 0.1, s * 0.05, -0.4, 0, TAU); ctx.fill();
        break;
      case 'dot': drawDot(ctx, thing.color, s * 0.3, { seed: 0.3, time: 0 }); break;
      case 'shape': {
        var d = OD.Pictures && OD.Pictures.shapeD ? OD.Pictures.shapeD(thing.shape, 0, 0, s * 0.38) : null, p = d && P2(d);
        if (!p) break;
        c = pal(thing.color);
        ctx.lineWidth = Math.max(4, s * 0.09); ctx.strokeStyle = NAVY; ctx.stroke(p);
        ctx.fillStyle = c ? c.base : '#FFFFFF'; ctx.fill(p);
        if (c) {
          ctx.save(); ctx.clip(p);
          var hg = ctx.createRadialGradient(-s * 0.14, -s * 0.16, 0, -s * 0.14, -s * 0.16, s * 0.3);
          hg.addColorStop(0, 'rgba(255,255,255,0.5)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = hg; ctx.fillRect(-s / 2, -s / 2, s, s);
          var sg = ctx.createLinearGradient(-s * 0.4, -s * 0.4, s * 0.4, s * 0.4); sg.addColorStop(0.55, rgba(c.dark, 0)); sg.addColorStop(1, rgba(c.dark, 0.22));
          ctx.fillStyle = sg; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
        }
        break;
      }
      case 'animal': drawAnimalIcon(ctx, thing.animal, thing.color, s * 0.92 / 220, !!thing.sticker); break;
      case 'size': {
        var small = thing.size === 'small', k = s * 0.92 / 220 * (small ? 0.58 : 1);
        ctx.translate(0, small ? s * 0.18 : 0);
        drawAnimalIcon(ctx, thing.animal, thing.color, k);
        break;
      }
      case 'number': bubbleBack(ctx, s * 0.44); bigText(ctx, String(thing.n), s); break;
      case 'letter': bubbleBack(ctx, s * 0.44); bigText(ctx, String(thing.text), s); break;
      case 'dots': {
        var n = Math.max(0, Math.min(20, thing.n | 0)), per = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : n <= 10 ? 5 : 5;
        if (thing.spot === 'balloon') { drawBalloons(ctx, n, per, s); break; }
        // round cream counters with a navy rim and a shine (neutral: never an answer colour)
        var rows = Math.ceil(n / Math.max(1, per)), gap = s * 0.86 / Math.max(per, rows, 2), r = gap * 0.42;
        for (var i = 0; i < n; i++) {
          var row = Math.floor(i / per), inRow = Math.min(per, n - row * per), col = i - row * per;
          var x = (col - (inRow - 1) / 2) * gap, y = (row - (rows - 1) / 2) * gap;
          var bg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
          bg.addColorStop(0, '#FFF8E2'); bg.addColorStop(1, '#F6DFA8');
          ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
          ctx.lineWidth = Math.max(2, r * 0.14); ctx.strokeStyle = NAVY; ctx.stroke();
          ctx.lineWidth = Math.max(1.5, r * 0.1); ctx.strokeStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, r * 0.84, 0, TAU); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(x - r * 0.34, y - r * 0.36, r * 0.22, r * 0.13, -0.6, 0, TAU); ctx.fill();
        }
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  // ================================================================ GHOST HAND
  function drawGhostHand(ctx, size, t) {
    var s = size, F = '#FFF4E4', L = '#B9835A', SH = '#F1D6B8';
    var ph = ((t || 0) % 1 + 1) % 1;
    var press = ph < 0.18 ? 1 - ph / 0.18 : ph > 0.85 ? (ph - 0.85) / 0.15 : 0;
    ctx.save();
    if (ph < 0.3) {
      var q = ph / 0.3;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.arc(0, 0, s * (0.08 + 0.22 * q), 0, TAU); ctx.stroke();
    }
    ctx.translate(0, s * 0.05 * (1 - press));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function hand() {
      ctx.beginPath();
      rr(ctx, -s * 0.085, 0, s * 0.17, s * 0.52, s * 0.085);
      rr(ctx, -s * 0.26, s * 0.36, s * 0.47, s * 0.42, s * 0.14);
      ctx.moveTo(-s * 0.2, s * 0.5);
      ctx.ellipse(-s * 0.27, s * 0.46, s * 0.07, s * 0.15, -0.6, 0, TAU);
    }
    ctx.globalAlpha *= 0.95;
    // a navy edge + soft shadow: the cream hand reads on the cream board and the sidewalk
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    hand(); ctx.lineWidth = s * 0.07 + 6; ctx.strokeStyle = NAVY; ctx.stroke();
    ctx.restore();
    hand(); ctx.lineWidth = s * 0.07; ctx.strokeStyle = L; ctx.stroke();
    hand(); ctx.fillStyle = F; ctx.fill();
    ctx.strokeStyle = SH; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.62); ctx.lineTo(s * 0.18, s * 0.62); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(-s * 0.03, s * 0.12, s * 0.025, s * 0.07, 0, 0, TAU); ctx.fill();
    // cuff: Coco's soft koala grey with a cream painter's-cap stripe
    ctx.fillStyle = '#A9AFBA'; ctx.strokeStyle = '#5B6170'; ctx.lineWidth = s * 0.04;
    ctx.beginPath(); rr(ctx, -s * 0.24, s * 0.76, s * 0.44, s * 0.14, s * 0.05); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = NAVY; ctx.stroke();
    ctx.fillStyle = '#F4EBDD'; ctx.fillRect(-s * 0.2, s * 0.81, s * 0.36, s * 0.035);
    ctx.restore();
  }

  OD.PaintArt = {
    drawCanvasFrame: drawCanvasFrame, drawPicture: drawPicture, drawPaintShell: drawPaintShell, drawBrush: drawBrush,
    drawSplash: drawSplash, drawIcon: drawIcon, drawGhostHand: drawGhostHand, drawBlob: drawBlob, drawDot: drawDot,
    pal: pal, PALETTE: FALLBACK_PALETTE, FONT: FONT, NAVY: NAVY, CREAM: CREAM, DOT_R: DOT_R, clearCache: clearCache
  };
})(typeof window !== 'undefined' ? (window.OD = window.OD || {}) : (global.OD = global.OD || {}));
