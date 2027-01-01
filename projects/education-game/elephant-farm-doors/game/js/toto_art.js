// FD.TotoArt — Toto the baby elephant boy (straw farmer hat + sage neckerchief): code-drawn right front leg (the pointing
// leg: stumpy blue-grey leg, round foot with three cream toenails), the thin tufted tail, the two neckerchief tips
// fluttering behind him, the two front feet on the stork's striped rope swing + the rope tail his trunk holds, sprite
// anchors (character artist A). See docs/DESIGN.md §1, §3, §4. Classic script; node-safe at load (never touches
// document / window APIs; draw calls only use the ctx passed in; no allocations per draw). SVGs come from
// tools/art_toto.py.
//
//   ANCHORS.body  sit/hop svg (256 box): feet [128,244], socket [128,118], shoulder [152,136], tail [84,220],
//                                        scarf [106,122] (neckerchief knot behind the neck, where drawScarf starts)
//   ANCHORS.hang  hang svg (256 box):    hand [128,18] (the rope end, hidden behind the hat; the front feet grip the rope
//                                        24 body units above it), socket [128,118], tail [84,200], scarf [106,122]
//   ANCHORS.head  head svg (192 box):    joint [96,172] (inside the neckerchief wrapped round the neck), box 0.52
//     (= ANCHORS.headScale). Every head frame wears the straw hat: ANCHORS.head.hat = {cx 96, top 4 (crown top),
//     brimY 62 (brim centre), brimRx 70, tilt −5} head units; the big ears stick out at x 2..190, y ≥ 50.
//     ANCHORS.head.trunk = {rest [150,122] (idle/blink/talk/think/oops: identical trunk), up [172,86] (happy),
//     cheer [174,66]} = the curled trunk tip per frame (head units).
//     ANCHORS.head.helmet [96,92,82] is kept ONLY as a legacy alias = a circle bounding the head + hat.
//     body svg drawn at s = h/256 with feet on layout.bao; head box side = headScale·h (hs = headScale·h/192),
//     translate to the socket, rotate(tilt), drawImage at −joint·hs.           (all anchors unchanged from Yuki's game)
//   ANCHORS.arm   {rest: 74, reach: 116, restAng: 1.0, w: 24, tip: 13} in body units: leg length from the shoulder to the
//     foot centre (rest = foot on the knee, reach = fully pointing); tip = radius of the round foot. armLen(h, ext) → px.
//   ANCHORS.ptero      ptero.svg / ptero_flap.svg (256×192) = a big friendly white STORK (wings down / wings up), front
//                      view, holding a striped rope swing in its feet: feet [128,158] = where the rope stub ends (the
//                      renderer's rope hangs from here down to Toto's feet); body [128,88]. Wings span x 14..242.
//   ANCHORS.pteroBaby  ptero_baby(_flap).svg (128×128) = PIGLET peeking out of a round hay pile (flap = hopping up,
//                      front trotters raised, "oink oink!"): bottom centre [64,124] (the pile's front rim), faces viewer
//   ANCHORS.trike      trike(_hop).svg (192×128) = LAMB (hop = mid-hop, legs stretched): feet on the bottom edge
//                      [96,122], faces right
//   ANCHORS.dragonfly  dragonfly.svg (128×128) = LADYBIRD flying (shell open, wings a blur): centre [64,64], faces right
//   ANCHORS.rope       striped rope swing colours for the renderer {fill cream, dark (brown edge), leaf (= sage stripe),
//                      stripe, hi}
//   drawArm(ctx, sx, sy, ang, len, opt)  right front leg from the shoulder (sx, sy) at screen angle ang (0 = right,
//     −π/2 = up), length len px to the foot centre: a soft-bent stumpy leg with a light edge + round foot (three cream
//     toenails toward the pointing direction). opt: {point (a slightly smaller foot), scale (= h/150, default 1), bend
//     (0..0.3, default 0.14), alpha}
//   drawTail(ctx, x, y, h, phase, opt)   thin baby-elephant tail from the root (x, y) (behind the body), body height h:
//     sweeps out behind him and curls up, ending in a dark hair tuft; phase (rad) swishes the tip. opt: {side −1
//     (default: out to the left = behind a right-facing Toto) | +1 (mirrored), hang (hangs down), alpha}. Stays within
//     68 body units of the root.
//   drawScarf(ctx, x, y, h, phase, opt)  the two sage neckerchief tips fluttering behind him from the knot (x, y)
//     (= ANCHORS.body.scarf / ANCHORS.hang.scarf in body px); draw it right after drawTail (behind the body). phase (rad)
//     waves them; opt: {side −1 (default, behind) | +1, wind (0..2, default 1 = gentle; 2 = streaming during the swing),
//     hang (tips hang lower), alpha}
//   drawHangPaws(ctx, x, y, h, opt)  both front legs coming up beside the hat (elbows out), the feet gripping the rope
//     24 body units ABOVE the hang point (x, y) (= ANCHORS.hang.hand, unchanged), plus the rope's loose tail that loops
//     down the right side of his head past both trunk-tip spots (rest / happy-cheer), so the trunk reads as curled
//     round it. render.js calls this AFTER the head in _baoHang (same transform). opt: {alpha}
//   headTilt(lean, lookX, lookY, x, y) → rad (|a| ≤ 0.3): looking up-right tilts the face up (negative), down → positive.
//   COLORS   palette (DESIGN §3). Legacy keys kept: navy*/fur*/paw* = blue-grey skin, suit/belly/bib = paler belly,
//     kelp*/vine*/rope*/scarf* = the striped rope / neckerchief, hat/hatBand = straw hat / sage band, beanie = hat.
(function (FD) {
  'use strict';

  var COLORS = {
    line: '#3A3340', eye: '#2C2630',
    skin: '#B7C1CE', skinSh: '#9AA6B6', skinHi: '#D3DBE4', skinLn: '#3A3340', skinSh2: '#8794A6',
    belly: '#CBD3DE', bellySh: '#9AA6B6', nail: '#FFF4E2', sole: '#CFC6C4', tuft: '#5E5866',
    ear: '#F4B6BE', cheek: '#F2A7B0', pink: '#F4B6BE',
    hat: '#E8C77A', hatSh: '#D3B063', weave: '#C9A55A', hatBand: '#8FBF8A',
    band: '#8FBF8A', bandSh: '#6E9E6A', bandHi: '#B5D8AE',
    rope: '#F4E6C8', ropeDk: '#8C6A48', ropeStripe: '#8FBF8A', ropeHi: '#FFF8E8',
    cream: '#FFF4E2',
    // legacy keys (Kiki / Popo / Bao / Suri / Bin / Yuki): the leg is an elephant leg now, the rope a striped rope swing
    fur: '#B7C1CE', furSh: '#9AA6B6', furHi: '#D3DBE4', furLn: '#3A3340', bib: '#CBD3DE',
    beanie: '#E8C77A', beanieSh: '#D3B063', rib: '#8FBF8A', pompom: '#FFF4E2',
    scarf: '#8FBF8A', scarfDk: '#6E9E6A', scarfHi: '#B5D8AE', scarfStripe: '#F6F1E2',
    paw: '#B7C1CE', pawSh: '#9AA6B6', pawLn: '#3A3340', pad: '#CFC6C4', bean: '#CFC6C4',
    spine: '#B7C1CE', spineSh: '#9AA6B6', spineTip: '#D3DBE4',
    navy: '#B7C1CE', navySh: '#9AA6B6', navyHi: '#D3DBE4',
    suit: '#CBD3DE', suitSh: '#9AA6B6', white: '#FFF4E2', whiteSh: '#E6D8C0',
    leaf: '#8FBF8A', leafHi: '#B5D8AE',
    vine: '#F4E6C8', vineDk: '#8C6A48', vineHi: '#FFF8E8',
    kelp: '#F4E6C8', kelpDk: '#8C6A48', kelpHi: '#FFF8E8',
    creamSh: '#E6D8C0', creamHi: '#FFF8E8', apricot: '#E8C77A', apricotSh: '#D3B063'
  };
  var HEAD_SCALE = 0.52;
  var ANCHORS = {
    body: { w: 256, h: 256, feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220], scarf: [106, 122] },
    hang: { w: 256, h: 256, hand: [128, 18], socket: [128, 118], tail: [84, 200], scarf: [106, 122] },
    head: { w: 192, h: 192, joint: [96, 172], box: HEAD_SCALE, hat: { cx: 96, top: 4, brimY: 62, brimRx: 70, tilt: -5 },
      trunk: { rest: [150, 122], up: [172, 86], cheer: [174, 66] },
      helmet: [96, 92, 82] },
    headScale: HEAD_SCALE,
    arm: { rest: 74, reach: 116, restAng: 1.0, w: 24, tip: 13 },
    ptero: { w: 256, h: 192, feet: [128, 158], body: [128, 88] },
    pteroBaby: { w: 128, h: 128, feet: [64, 124] },
    trike: { w: 192, h: 128, feet: [96, 122] },
    dragonfly: { w: 128, h: 128, centre: [64, 64] },
    rope: { fill: '#F4E6C8', dark: '#8C6A48', leaf: '#8FBF8A', stripe: '#8FBF8A', hi: '#FFF8E8' }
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
    var r = ANCHORS.arm.tip * u * (point ? 0.9 : 1);      // round foot radius
    var w0 = ANCHORS.arm.w * u, w1 = 21 * u, bulge = 3 * u;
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
    // stumpy blue-grey leg + a round cap on the shoulder (no outline there: it melts into the body)
    ctx.fillStyle = COLORS.skin;
    ctx.beginPath();
    ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, 0, 0, AN, true);
    ribbonBack(ctx, AX, AY, ATX, ATY, AW, AN, -1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, w0 * 0.5, 0, Math.PI * 2); ctx.fill();
    // soft light edge along the upper / outer side
    var sd = (nx * -sa + ny * ca) >= 0 ? -1 : 1;
    ctx.strokeStyle = COLORS.skinHi; ctx.lineWidth = 2.8 * u;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, sd, -3 * u, 3, AN - 3, true); ctx.stroke();
    // outline along both sides, starting a little away from the shoulder
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, lw * 0.3, 2, AN, true); ctx.stroke();
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, -1, lw * 0.3, 2, AN, true); ctx.stroke();
    // two little skin wrinkles at the "wrist"
    ctx.strokeStyle = COLORS.skinSh2; ctx.lineWidth = 2.2 * u;
    for (var q = AN - 5; q <= AN - 4; q++) {
      var wx = AX[q], wy = AY[q], ww = AW[q] * 0.6;
      ctx.beginPath(); ctx.moveTo(wx - ATY[q] * ww, wy + ATX[q] * ww);
      ctx.quadraticCurveTo(wx + ATX[q] * 2 * u, wy + ATY[q] * 2 * u, wx + ATY[q] * ww, wy - ATX[q] * ww);
      ctx.stroke();
    }
    // round foot on top + three cream toenails on its front (toward the pointing direction)
    ctx.fillStyle = COLORS.skin; ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.nail; ctx.lineWidth = 2 * u;
    for (var k = -1; k <= 1; k++) {
      var na = ang + k * 0.5, nr = r * 0.26;
      ctx.beginPath(); ctx.arc(hx + Math.cos(na) * r * 0.8, hy + Math.sin(na) * r * 0.8, nr, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ tail
  // A baby elephant's thin tail: from the root behind his bottom it sweeps out (side) and curls up a little, ending in
  // a dark hair tuft. Sit: tip ≈ (−48, −30) body units, hang: it hangs down (≈ (−30, +50)).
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
    var p1x, p1y, p2x, p2y, p3x, p3y;
    if (hang) { p1x = 14; p1y = 10; p2x = 32; p2y = 28; p3x = 28 + 3 * w; p3y = 44 + 2 * w2; }
    else { p1x = 26; p1y = 10; p2x = 46; p2y = 4; p3x = 44 + 3 * w; p3y = -26 + 3 * w2; }
    for (var i = 0; i <= TN; i++) {
      var t = i / TN, mt = 1 - t;
      var bx = 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t * p3x;
      var by = 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t * p3y;
      TX[i] = x + side * Math.max(0, bx) * s; TY[i] = y + by * s;
    }
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = (8 + 2 * LW) * s;
    tailPath(ctx, 0, TN); ctx.stroke();
    ctx.strokeStyle = COLORS.skin; ctx.lineWidth = 8 * s;
    tailPath(ctx, 0, TN); ctx.stroke();
    ctx.strokeStyle = COLORS.skinHi; ctx.lineWidth = 2.4 * s;
    tailPath(ctx, 2, 9); ctx.stroke();
    // the hair tuft at the tip: three short dark strands fanning out along the tail direction
    var ex = TX[TN], ey = TY[TN], da = Math.atan2(TY[TN] - TY[TN - 2], TX[TN] - TX[TN - 2]);
    ctx.strokeStyle = COLORS.tuft; ctx.lineWidth = 4.4 * s;
    for (var k = -1; k <= 1; k++) {
      var a = da + k * 0.5 + 0.2 * w;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(a) * 9 * s, ey + Math.sin(a) * 9 * s); ctx.stroke();
    }
    ctx.fillStyle = COLORS.tuft;
    ctx.beginPath(); ctx.arc(ex, ey, 4.4 * s, 0, Math.PI * 2); ctx.fill();
    // the root blob that melts it into the body
    ctx.fillStyle = COLORS.skin;
    ctx.beginPath(); ctx.arc(x, y, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ neckerchief tips (fluttering behind)
  var SN = 10;
  var SX = new Float64Array(SN + 1), SY = new Float64Array(SN + 1);
  function scarfEnd(ctx, x, y, s, side, len, droop, wid, phase, amp, col) {
    // centre line: out behind him (side), drooping, waving; a triangle tip: full width at the knot → a point
    for (var i = 0; i <= SN; i++) {
      var t = i / SN;
      SX[i] = x + side * len * t * s;
      SY[i] = y + (droop * t * t + amp * Math.sin(phase - t * 4.2) * t) * s;
    }
    var hw = wid * 0.5 * s;
    ctx.beginPath();
    ctx.moveTo(SX[0], SY[0] - hw);
    for (var a = 1; a <= SN; a++) ctx.lineTo(SX[a], SY[a] - hw * (1 - a / SN * 0.75));
    for (var b = SN; b >= 0; b--) ctx.lineTo(SX[b], SY[b] + hw * (1 - b / SN * 0.75));
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.stroke();
    // a few cream polka dots
    ctx.fillStyle = COLORS.scarfStripe;
    for (var k = 3; k <= 7; k += 2) { ctx.beginPath(); ctx.arc(SX[k], SY[k] + (k === 5 ? hw * 0.3 : -hw * 0.2), 1.8 * s, 0, Math.PI * 2); ctx.fill(); }
  }
  function drawScarf(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, side = num(opt.side, -1) >= 0 ? 1 : -1, wind = clamp(num(opt.wind, 1), 0, 2), hang = !!opt.hang;
    var droop = (hang ? 34 : 26) * (1 - 0.4 * (wind - 1));
    var len = 30 + 10 * wind, amp = 3 + 3 * wind;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3.6 * s;
    scarfEnd(ctx, x, y + 4 * s, s, side, len * 0.84, droop * 1.2, 24, phase * 1.3 + 1.1, amp, COLORS.scarfDk);   // back tip
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3.6 * s;
    scarfEnd(ctx, x, y, s, side, len, droop, 26, phase * 1.3, amp, COLORS.scarf);                                  // front tip
    // the knot
    ctx.fillStyle = COLORS.scarf; ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3.6 * s;
    ctx.beginPath(); ctx.ellipse(x, y + 2 * s, 9 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ front feet on the rope swing (over the hat)
  // rope tail (body units relative to the hang point): from the grip it loops out past the right of the hat, through
  // the happy/cheer trunk tip (≈ 55,27) and the resting trunk tip (≈ 39,61) and ends in a little sage tassel.
  var RT = [[4, -20], [48, -12], [64, 12], [56, 30], [46, 50], [37, 66], [36, 80], [40, 92]];
  function ropeTail(ctx, s, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w * s;
    ctx.beginPath(); ctx.moveTo(RT[0][0] * s, RT[0][1] * s);
    for (var i = 1; i < RT.length - 1; i++) {
      var mx = (RT[i][0] + RT[i + 1][0]) / 2, my = (RT[i][1] + RT[i + 1][1]) / 2;
      ctx.quadraticCurveTo(RT[i][0] * s, RT[i][1] * s, mx * s, my * s);
    }
    ctx.lineTo(RT[RT.length - 1][0] * s, RT[RT.length - 1][1] * s);
    ctx.stroke();
  }
  function drawHangPaws(ctx, x, y, h, opt) {
    x = +x; y = +y; h = +h;
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.translate(x, y);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // the loose rope tail his trunk holds (cream with sage stripes)
    ropeTail(ctx, s, 11, COLORS.ropeDk);
    ropeTail(ctx, s, 6.5, COLORS.rope);
    ctx.setLineDash([4 * s, 9 * s]); ropeTail(ctx, s, 6, COLORS.ropeStripe); ctx.setLineDash([]);
    var e = RT[RT.length - 1];
    ctx.fillStyle = COLORS.band; ctx.strokeStyle = COLORS.line; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(e[0] * s, (e[1] + 4) * s, 6 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // two short front legs coming up from beside the ears to the rope, the feet gripping it 24 body units ABOVE the
    // hang point (over the hat's crown); the far one (right) a little higher and in the shade
    var GY = -24;
    var F = [[26, -14, 9, GY - 1, 17, COLORS.skinSh], [-26, -12, -9, GY + 1, 18, COLORS.skin]];
    for (var i = 0; i < 2; i++) {
      var q = F[i], fx = q[2] * s, fy = q[3] * s;
      ctx.strokeStyle = COLORS.line; ctx.lineWidth = (q[4] + 2 * LW) * s;
      ctx.beginPath(); ctx.moveTo(q[0] * s, q[1] * s); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.strokeStyle = q[5]; ctx.lineWidth = q[4] * s;
      ctx.beginPath(); ctx.moveTo(q[0] * s, q[1] * s); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = q[5]; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
      ctx.beginPath(); ctx.arc(fx, fy, 11 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // three cream toenails on top, toward the rope
      ctx.fillStyle = COLORS.nail; ctx.lineWidth = 1.8 * s;
      for (var k = -1; k <= 1; k++) {
        var na = -Math.PI / 2 + (i ? 0.5 : -0.5) + k * 0.5;
        ctx.beginPath(); ctx.arc(fx + Math.cos(na) * 8.6 * s, fy + Math.sin(na) * 8.6 * s, 2.9 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    // a little rope wrap over the near foot (cream with a sage stripe)
    ctx.strokeStyle = COLORS.ropeDk; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(-11 * s, (GY - 1) * s); ctx.quadraticCurveTo(-1 * s, (GY + 8) * s, 10 * s, (GY + 1) * s); ctx.stroke();
    ctx.strokeStyle = COLORS.rope; ctx.lineWidth = 3.6 * s;
    ctx.beginPath(); ctx.moveTo(-11 * s, (GY - 1) * s); ctx.quadraticCurveTo(-1 * s, (GY + 8) * s, 10 * s, (GY + 1) * s); ctx.stroke();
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

  FD.TotoArt = {
    COLORS: COLORS, ANCHORS: ANCHORS, armLen: armLen,
    drawArm: drawArm, drawTail: drawTail, drawScarf: drawScarf, drawHangPaws: drawHangPaws, headTilt: headTilt
  };
})(typeof window !== 'undefined' ? (window.FD = window.FD || {}) : (globalThis.FD = globalThis.FD || {}));
