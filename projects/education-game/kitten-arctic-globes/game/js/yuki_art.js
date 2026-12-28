// YG.YukiArt — Yuki the little kitten girl in her teal-mint knitted beanie + scarf: code-drawn right front leg (the pointing
// paw: fluffy cream fur, round paw with two toe creases), the fluffy apricot-striped tail, the long scarf ends fluttering
// behind her, the two front paws on the snow goose's knitted scarf rope, sprite anchors (character artist A). See
// docs/DESIGN.md §1, §3, §4. Classic script; node-safe at load (never touches document / window APIs; draw calls only use
// the ctx passed in; no allocations per draw). SVGs come from tools/art_yuki.py.
//
//   ANCHORS.body  sit/hop svg (256 box): feet [128,244], socket [128,118], shoulder [152,136], tail [84,220],
//                                        scarf [106,122] (knot behind the neck, where drawScarf starts)
//   ANCHORS.hang  hang svg (256 box):    hand [128,18] (front paws on the rope, just above the pompom), socket [128,118],
//                                        tail [84,200], scarf [106,122]
//   ANCHORS.head  head svg (192 box):    joint [96,172] (inside the scarf wrapped round the neck), box 0.52
//     (= ANCHORS.headScale). Every head frame wears the knitted beanie: ANCHORS.head.hat = {cx 96, top 4 (pompom top),
//     brimY 62 (rib band), brimRx 70, tilt −5} head units; the kitten ears poke out at x 18..174, y ≥ 8.
//     ANCHORS.head.helmet [96,92,82] is kept ONLY as a legacy alias = a circle bounding the head + beanie.
//     body svg drawn at s = h/256 with feet on layout.bao; head box side = headScale·h (hs = headScale·h/192),
//     translate to the socket, rotate(tilt), drawImage at −joint·hs.           (all anchors unchanged from Bin's game)
//   ANCHORS.arm   {rest: 74, reach: 116, restAng: 1.0, w: 21, tip: 11} in body units: leg length from the shoulder to the
//     paw centre (rest = paw on the lap, reach = fully pointing); tip = radius of the round paw. armLen(h, ext) → px.
//   ANCHORS.ptero      ptero.svg / ptero_flap.svg (256×192) = a big friendly SNOW GOOSE (wings down / wings up), front
//                      view, holding a knitted scarf rope in its feet: feet [128,158] = where the rope stub ends (the
//                      renderer's rope hangs from here down to Yuki's paws); body [128,88]. Wings span x 18..238.
//   ANCHORS.pteroBaby  ptero_baby(_flap).svg (128×128) = BABY SEAL peeking out of a round ice hole (flap = flippers up,
//                      clapping, "arf arf!"): bottom centre [64,124] (the hole's front rim), faces the viewer
//   ANCHORS.trike      trike(_hop).svg (192×128) = ARCTIC HARE (hop = mid-hop, legs stretched): feet on the bottom edge
//                      [96,122], faces right
//   ANCHORS.dragonfly  dragonfly.svg (128×128) = PUFFIN flying (wings a blur): centre [64,64], faces right
//   ANCHORS.rope       knitted scarf rope colours for the renderer {fill teal, dark, leaf (= cream stripe / fringe),
//                      stripe, hi}
//   drawArm(ctx, sx, sy, ang, len, opt)  right front leg from the shoulder (sx, sy) at screen angle ang (0 = right,
//     −π/2 = up), length len px to the paw centre: soft-bent fluffy leg with a light edge + round paw (two toe creases
//     toward the pointing direction). opt: {point (a slightly smaller paw), scale (= h/150, default 1), bend (0..0.3,
//     default 0.14), alpha}
//   drawTail(ctx, x, y, h, phase, opt)   fluffy kitten tail from the root (x, y) (behind the body), body height h: sweeps
//     out behind her and curls up, cream with apricot stripes and an apricot tip; phase (rad) swishes the tip. opt:
//     {side −1 (default: out to the left = behind a right-facing Yuki) | +1 (mirrored), hang (hangs down, tip curls),
//     alpha}. Stays within 68 body units of the root.
//   drawScarf(ctx, x, y, h, phase, opt)  NEW: the two long knitted scarf ends fluttering behind her from the knot (x, y)
//     (= ANCHORS.body.scarf / ANCHORS.hang.scarf in body px); draw it right after drawTail (behind the body). phase (rad)
//     waves them; opt: {side −1 (default, behind) | +1, wind (0..2, default 1 = gentle; 2 = streaming during the swing),
//     hang (ends hang lower), alpha}
//   drawHangPaws(ctx, x, y, h, opt)  both front legs coming up beside the beanie (elbows out), the paws gripping the
//     rope 24 body units ABOVE the hang point (x, y) (= ANCHORS.hang.hand, unchanged), i.e. just over the pompom; the
//     rope itself still ends at (x, y), hidden behind the head. render.js calls this AFTER the head in _baoHang (same
//     transform). opt: {alpha}
//   headTilt(lean, lookX, lookY, x, y) → rad (|a| ≤ 0.3): looking up-right tilts the face up (negative), down → positive.
//   COLORS   palette (DESIGN §3). Legacy keys kept: navy*/skin*/paw* = cream fur, suit/belly = white chest bib,
//     kelp*/vine*/rope* = the knitted scarf rope, hat/hatBand = beanie / rib band.
(function (YG) {
  'use strict';

  var COLORS = {
    line: '#2E3A4A', eye: '#26303C', iris: '#56728E',
    fur: '#FBF3E8', furSh: '#EAD9C6', furHi: '#FFFFFF', furLn: '#2E3A4A', bib: '#FFFDF8',
    apricot: '#F1C597', apricotSh: '#DDA676', pink: '#F4A7A6', bean: '#F4A7A6',
    beanie: '#7FC4C0', beanieSh: '#62A8A4', rib: '#F4E9D6', pompom: '#FFF8EC',
    scarf: '#6FB7B4', scarfDk: '#3F7E80', scarfHi: '#9FD3CF', scarfStripe: '#F4E9D6',
    cheek: '#F6B0AE', cream: '#F4E9D6', creamSh: '#DCCDB4', creamHi: '#FFF8EC',
    // legacy keys (Kiki / Popo / Bao / Suri / Bin): the leg is a kitten leg now, the rope a knitted scarf rope
    skin: '#FBF3E8', skinSh: '#EAD9C6', skinHi: '#FFFFFF', skinLn: '#2E3A4A', nail: '#F4A7A6',
    belly: '#FFFDF8', bellySh: '#EAD9C6', hat: '#7FC4C0', hatBand: '#F4E9D6',
    paw: '#FBF3E8', pawSh: '#EAD9C6', pawLn: '#2E3A4A', pad: '#F4A7A6',
    spine: '#FBF3E8', spineSh: '#EAD9C6', spineTip: '#FFFFFF',
    navy: '#FBF3E8', navySh: '#EAD9C6', navyHi: '#FFFFFF',
    suit: '#FFFDF8', suitSh: '#EAD9C6', white: '#FFFDF8', whiteSh: '#EAD9C6',
    leaf: '#F4E9D6', leafHi: '#FFF8EC',
    vine: '#6FB7B4', vineDk: '#3F7E80', vineHi: '#9FD3CF',
    kelp: '#6FB7B4', kelpDk: '#3F7E80', kelpHi: '#9FD3CF',
    rope: '#6FB7B4', ropeDk: '#3F7E80'
  };
  var HEAD_SCALE = 0.52;
  var ANCHORS = {
    body: { w: 256, h: 256, feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220], scarf: [106, 122] },
    hang: { w: 256, h: 256, hand: [128, 18], socket: [128, 118], tail: [84, 200], scarf: [106, 122] },
    head: { w: 192, h: 192, joint: [96, 172], box: HEAD_SCALE, hat: { cx: 96, top: 4, brimY: 62, brimRx: 70, tilt: -5 },
      helmet: [96, 92, 82] },
    headScale: HEAD_SCALE,
    arm: { rest: 74, reach: 116, restAng: 1.0, w: 21, tip: 11 },
    ptero: { w: 256, h: 192, feet: [128, 158], body: [128, 88] },
    pteroBaby: { w: 128, h: 128, feet: [64, 124] },
    trike: { w: 192, h: 128, feet: [96, 122] },
    dragonfly: { w: 128, h: 128, centre: [64, 64] },
    rope: { fill: '#6FB7B4', dark: '#3F7E80', leaf: '#F4E9D6', stripe: '#F4E9D6', hi: '#9FD3CF' }
  };
  var LW = 5;              // outline width in body units (same as the SVGs)
  var U150 = 150 / 256;    // px per body unit at h = 150 (opt.scale = 1)

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ------------------------------------------------------------------ arm (pointing)
  var AN = 14;
  var AX = new Float64Array(AN + 1), AY = new Float64Array(AN + 1), ATX = new Float64Array(AN + 1), ATY = new Float64Array(AN + 1);
  var AW = new Float64Array(AN + 1);

  // the shoulder sits just below the right side of the big head: the arm stays in [−1.75, 2.2] rad
  // (from slightly past straight up, round the front, to down-forward) so it never sweeps across the face or the belly.
  var ANG_MIN = -1.75, ANG_MAX = 2.2;
  var ANG_MID = (ANG_MIN + ANG_MAX - 2 * Math.PI) / 2;   // middle of the forbidden arc (≈ −2.92)
  function clampAng(a) {
    a = Math.atan2(Math.sin(a), Math.cos(a));            // (−π, π]
    if (a < ANG_MIN) return a < ANG_MID ? ANG_MAX : ANG_MIN;
    if (a > ANG_MAX) return ANG_MAX;
    return a;
  }

  function armLen(h, ext) {
    var e = clamp(num(ext, 0), 0, 1);
    return (ANCHORS.arm.rest + (ANCHORS.arm.reach - ANCHORS.arm.rest) * e) * num(h, 150) / 256;
  }

  function ribbon(ctx, X, Y, TX, TY, W, n, side, off, i0, i1, move) {
    for (var i = i0; i <= i1; i++) {
      var r = W[i] + off;
      var x = X[i] - TY[i] * side * r, y = Y[i] + TX[i] * side * r;
      if (i === i0 && move) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
  function ribbonBack(ctx, X, Y, TX, TY, W, n, side) {
    for (var i = n; i >= 0; i--) ctx.lineTo(X[i] - TY[i] * side * W[i], Y[i] + TX[i] * side * W[i]);
  }

  function drawArm(ctx, sx, sy, ang, len, opt) {
    sx = +sx; sy = +sy; ang = +ang; len = +len;
    if (!ctx || !isFinite(sx) || !isFinite(sy) || !isFinite(ang) || !isFinite(len)) return;
    opt = opt || {};
    var u = num(opt.scale, 1) * U150;                     // px per body unit
    if (!(u > 0)) return;
    var point = !!opt.point;
    var r = ANCHORS.arm.tip * u * (point ? 0.9 : 1);      // round paw radius
    var w0 = ANCHORS.arm.w * u, w1 = 17 * u, bulge = 3 * u;
    len = Math.max(len, r * 0.8);
    ang = clampAng(ang);
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var nx = -sa, ny = ca;
    if (ny < -0.3) { nx = -nx; ny = -ny; }                // the elbow bends down / forward, never up over the head
    var up = clamp((-sa - 0.45) / 0.5, 0, 1);
    var bend = clamp(num(opt.bend, 0.14), -0.3, 0.3) * len * (1 + 1.3 * up);
    var hx = sx + ca * len, hy = sy + sa * len;
    var ex = sx + ca * len * 0.5 + nx * bend * 2, ey = sy + sa * len * 0.5 + ny * bend * 2;
    for (var i = 0; i <= AN; i++) {
      var t = i / AN, mt = 1 - t;
      AX[i] = mt * mt * sx + 2 * mt * t * ex + t * t * hx;
      AY[i] = mt * mt * sy + 2 * mt * t * ey + t * t * hy;
      var tx = 2 * mt * (ex - sx) + 2 * t * (hx - ex), ty = 2 * mt * (ey - sy) + 2 * t * (hy - ey);
      var tl = Math.sqrt(tx * tx + ty * ty) || 1;
      ATX[i] = tx / tl; ATY[i] = ty / tl;
      AW[i] = (w0 + (w1 - w0) * t + bulge * Math.sin(Math.PI * t)) * 0.5;
    }
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var lw = LW * u;
    // fluffy cream leg + a round cap on the shoulder (no outline there: it melts into the body)
    ctx.fillStyle = COLORS.fur;
    ctx.beginPath();
    ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, 0, 0, AN, true);
    ribbonBack(ctx, AX, AY, ATX, ATY, AW, AN, -1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, w0 * 0.5, 0, Math.PI * 2); ctx.fill();
    // soft white light edge along the upper / outer side
    var sd = (nx * -sa + ny * ca) >= 0 ? -1 : 1;
    ctx.strokeStyle = COLORS.furHi; ctx.lineWidth = 2.8 * u;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, sd, -3 * u, 3, AN - 3, true); ctx.stroke();
    // outline along both sides, starting a little away from the shoulder
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, lw * 0.3, 2, AN, true); ctx.stroke();
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, -1, lw * 0.3, 2, AN, true); ctx.stroke();
    // a little fur tuft at the wrist
    var wx = AX[AN - 3], wy = AY[AN - 3];
    ctx.strokeStyle = COLORS.furSh; ctx.lineWidth = 2.2 * u;
    ctx.beginPath(); ctx.moveTo(wx - ATY[AN - 3] * AW[AN - 3] * 0.6, wy + ATX[AN - 3] * AW[AN - 3] * 0.6);
    ctx.lineTo(wx - ATY[AN - 3] * AW[AN - 3] * 0.6 - ATX[AN - 3] * 4 * u, wy + ATX[AN - 3] * AW[AN - 3] * 0.6 - ATY[AN - 3] * 4 * u);
    ctx.stroke();
    // round paw on top + two toe creases on its front (toward the pointing direction)
    ctx.fillStyle = COLORS.fur; ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2.2 * u;
    for (var k = -1; k <= 1; k += 2) {
      var na = ang + k * 0.38;
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(na) * r * 0.45, hy + Math.sin(na) * r * 0.45);
      ctx.lineTo(hx + Math.cos(na) * r * 0.98, hy + Math.sin(na) * r * 0.98);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ tail
  // A kitten's fluffy tail: from the root behind her bottom it sweeps out (side) and curls up; cream with two apricot
  // stripes and an apricot tip. Sit: tip ≈ (−50, −40) body units, hang: it hangs down and curls (≈ (−34, +52)).
  // Drawn as a thick polyline (outline, fur, stripes) so every point stays on the `side` of the root.
  var TN = 16;
  var TX = new Float64Array(TN + 1), TY = new Float64Array(TN + 1);
  function tailPath(ctx, i0, i1) {
    ctx.beginPath(); ctx.moveTo(TX[i0], TY[i0]);
    for (var i = i0 + 1; i <= i1; i++) ctx.lineTo(TX[i], TY[i]);
  }
  function drawTail(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, hang = !!opt.hang, side = num(opt.side, -1) >= 0 ? 1 : -1;
    var w = Math.sin(phase * 1.6), w2 = Math.cos(phase);
    // cubic control points in body units (x outward = positive, then mirrored by side)
    var p1x, p1y, p2x, p2y, p3x, p3y;
    if (hang) { p1x = 20; p1y = 10; p2x = 42; p2y = 30; p3x = 34 + 3 * w; p3y = 52 + 2 * w2; }
    else { p1x = 30; p1y = 14; p2x = 56; p2y = 6; p3x = 50 + 4 * w; p3y = -38 + 3 * w2; }
    for (var i = 0; i <= TN; i++) {
      var t = i / TN, mt = 1 - t;
      var bx = 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t * p3x;
      var by = 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t * p3y;
      TX[i] = x + side * Math.max(0, bx) * s; TY[i] = y + by * s;
    }
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // outline, then the fluffy cream fill
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = (17 + 2 * LW) * s;
    tailPath(ctx, 0, TN); ctx.stroke();
    ctx.strokeStyle = COLORS.fur; ctx.lineWidth = 17 * s;
    tailPath(ctx, 0, TN); ctx.stroke();
    // apricot stripes + tip
    ctx.strokeStyle = COLORS.apricot; ctx.lineWidth = 16 * s; ctx.lineCap = 'butt';
    tailPath(ctx, 7, 8); ctx.stroke();
    tailPath(ctx, 11, 12); ctx.stroke();
    ctx.lineCap = 'round';
    tailPath(ctx, 14, TN); ctx.stroke();
    ctx.fillStyle = COLORS.apricot;
    ctx.beginPath(); ctx.arc(TX[TN], TY[TN], 6.5 * s, 0, Math.PI * 2); ctx.fill();
    // soft light along the top + the root blob that melts it into the body
    ctx.strokeStyle = COLORS.furHi; ctx.lineWidth = 3 * s;
    tailPath(ctx, 2, 6); ctx.stroke();
    ctx.fillStyle = COLORS.fur;
    ctx.beginPath(); ctx.arc(x, y, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ scarf ends (fluttering behind)
  var SN = 10;
  var SX = new Float64Array(SN + 1), SY = new Float64Array(SN + 1);
  function scarfEnd(ctx, x, y, s, side, len, droop, wid, phase, amp, col) {
    // centre line: out behind her (side), drooping, waving; then a ribbon of width wid with a fringe at the end
    for (var i = 0; i <= SN; i++) {
      var t = i / SN;
      SX[i] = x + side * len * t * s;
      SY[i] = y + (droop * t * t + amp * Math.sin(phase - t * 4.2) * t) * s;
    }
    var hw = wid * 0.5 * s;
    ctx.beginPath();
    ctx.moveTo(SX[0], SY[0] - hw);
    for (var a = 1; a <= SN; a++) ctx.lineTo(SX[a], SY[a] - hw);
    for (var b = SN; b >= 0; b--) ctx.lineTo(SX[b], SY[b] + hw);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.stroke();
    // cream stripes across the knit
    ctx.save();
    ctx.strokeStyle = COLORS.scarfStripe; ctx.lineWidth = 4 * s;
    for (var k = 4; k <= 7; k += 3) { ctx.beginPath(); ctx.moveTo(SX[k], SY[k] - hw * 0.8); ctx.lineTo(SX[k], SY[k] + hw * 0.8); ctx.stroke(); }
    // fringe
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = 2.6 * s;
    for (var f = -1; f <= 1; f++) {
      var fx = SX[SN], fy = SY[SN] + f * hw * 0.6;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + side * 7 * s, fy + 1.5 * s); ctx.stroke();
    }
    ctx.restore();
  }
  function drawScarf(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, side = num(opt.side, -1) >= 0 ? 1 : -1, wind = clamp(num(opt.wind, 1), 0, 2), hang = !!opt.hang;
    var droop = (hang ? 46 : 38) * (1 - 0.4 * (wind - 1));
    var len = 44 + 14 * wind, amp = 3 + 3 * wind;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3.6 * s;
    scarfEnd(ctx, x, y + 4 * s, s, side, len * 0.86, droop * 1.15, 15, phase * 1.3 + 1.1, amp, COLORS.scarfDk);   // back end
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3.6 * s;
    scarfEnd(ctx, x, y, s, side, len, droop, 17, phase * 1.3, amp, COLORS.scarf);                                 // front end
    // the knot
    ctx.fillStyle = COLORS.scarf; ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3.6 * s;
    ctx.beginPath(); ctx.ellipse(x, y + 2 * s, 9 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ front paws on the scarf rope (over the pompom)
  function drawHangPaws(ctx, x, y, h, opt) {
    x = +x; y = +y; h = +h;
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // two short forearms coming up from beside the ears (elbows out; they never cross the beanie's rib band, so the
    // beanie stays visible) to the rope, gripping it 24 body units ABOVE the hang point (over the pompom); far one
    // (right) a little higher and in the shade
    var GY = -24;   // the paws grip the rope just ABOVE the pompom; the rope runs on behind the head to (x, y)
    var F = [[38, -14, 8, GY - 1, 15, COLORS.furSh], [-38, -12, -8, GY + 1, 16, COLORS.fur]];
    for (var i = 0; i < 2; i++) {
      var q = F[i], fx = x + q[2] * s, fy = y + q[3] * s;
      ctx.strokeStyle = COLORS.line; ctx.lineWidth = (q[4] + 2 * LW) * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.strokeStyle = q[5]; ctx.lineWidth = q[4] * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = q[5]; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
      ctx.beginPath(); ctx.arc(fx, fy, 9 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // two toe creases curling over the rope
      ctx.lineWidth = 2 * s;
      for (var k = 0; k < 2; k++) {
        var tx = fx + (i ? -1 : 1) * (1 + k * 4) * s;
        ctx.beginPath(); ctx.moveTo(tx, fy - 8 * s); ctx.lineTo(tx, fy - 3 * s); ctx.stroke();
      }
    }
    // a little rope wrap over the near paw (knitted teal with a cream stripe)
    ctx.strokeStyle = COLORS.scarfDk; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(x - 10 * s, y + (GY - 1) * s); ctx.quadraticCurveTo(x - 1 * s, y + (GY + 8) * s, x + 9 * s, y + (GY + 1) * s); ctx.stroke();
    ctx.strokeStyle = COLORS.scarf; ctx.lineWidth = 3.6 * s;
    ctx.beginPath(); ctx.moveTo(x - 10 * s, y + (GY - 1) * s); ctx.quadraticCurveTo(x - 1 * s, y + (GY + 8) * s, x + 9 * s, y + (GY + 1) * s); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ head tilt
  function headTilt(lean, lookX, lookY, x, y) {
    var l = num(lean, 0) * 0.15;
    var dx = num(lookX, NaN) - num(x, NaN), dy = num(lookY, NaN) - num(y, NaN);
    var look = 0;
    if (isFinite(dx) && isFinite(dy) && dx * dx + dy * dy > 1) {
      var el = Math.atan2(dy, Math.abs(dx));        // −π/2 (straight up) … +π/2 (straight down)
      look = 0.3 * el * (dx >= 0 ? 1 : 0.5);        // looking behind (left): a smaller tilt
    }
    return clamp(look + l, -0.3, 0.3);
  }

  YG.YukiArt = {
    COLORS: COLORS, ANCHORS: ANCHORS, armLen: armLen,
    drawArm: drawArm, drawTail: drawTail, drawScarf: drawScarf, drawHangPaws: drawHangPaws, headTilt: headTilt
  };
})(typeof window !== 'undefined' ? (window.YG = window.YG || {}) : (globalThis.YG = globalThis.YG || {}));
