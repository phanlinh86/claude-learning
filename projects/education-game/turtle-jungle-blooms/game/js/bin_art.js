// JB.BinArt — Bin the little baby turtle in his cream explorer hat: code-drawn right front leg (the pointing leg, mint-olive
// skin with a round foot and three tiny cream toenails), the tiny pointed turtle tail, the two front feet on the hornbill's
// liana vine, sprite anchors (character artist A). See docs/DESIGN.md §1, §3, §4. Classic script; node-safe at load (never
// touches document / window APIs; draw calls only use the ctx passed in; no allocations per draw). SVGs come from
// tools/art_bin.py.
//
//   ANCHORS.body  sit/hop svg (256 box): feet [128,244], socket [128,118], shoulder [152,136], tail [84,220]
//   ANCHORS.hang  hang svg (256 box):    hand [128,18] (front feet on the vine, just above the hat), socket [128,118],
//                                        tail [84,200]
//   ANCHORS.head  head svg (192 box):    joint [96,172] (inside the cream shell-opening rim round the neck),
//     box 0.52 (= ANCHORS.headScale). Every head frame wears the explorer hat: ANCHORS.head.hat = {cx 96, top 8,
//     brimY 62, brimRx 72} head units (tilted −6°). ANCHORS.head.helmet [96,92,82] is kept ONLY as a legacy alias =
//     a circle bounding the head + hat (Bin has no bubble helmet any more: no air bubbles from it, DESIGN §8).
//     body svg drawn at s = h/256 with feet on layout.bao; head box side = headScale·h (hs = headScale·h/192),
//     translate to the socket, rotate(tilt), drawImage at −joint·hs.           (all anchors unchanged from Suri's game)
//   ANCHORS.arm   {rest: 74, reach: 116, restAng: 1.0, w: 20, tip: 10} in body units: leg length from the shoulder to the
//     foot centre (rest = foot on the lap, reach = fully pointing); tip = radius of the round foot. armLen(h, ext) → px.
//   ANCHORS.ptero      ptero.svg / ptero_flap.svg (256×192) = a friendly HORNBILL (wings down / wings up), front view,
//                      holding a liana vine in its feet: feet [128,158] = where the vine stub ends (the renderer's vine
//                      hangs from here down to Bin's feet); body [128,88] = middle of the bird. Wings span x 18..238.
//   ANCHORS.pteroBaby  ptero_baby(_flap).svg (128×128) = little TREE FROG on a leaf (flap = throat balloon puffed,
//                      "ribbit"): bottom centre [64,124], faces right
//   ANCHORS.trike      trike(_hop).svg (192×128) = little GECKO (hop = jumping, legs out): feet on the bottom edge
//                      [96,122], faces right
//   ANCHORS.dragonfly  dragonfly.svg (128×128) = little HUMMINGBIRD hovering (wings a blur): centre [64,64], faces right
//   ANCHORS.rope       liana-vine colours for the renderer {fill, dark, leaf}
//   drawArm(ctx, sx, sy, ang, len, opt)  right front leg from the shoulder (sx, sy) at screen angle ang (0 = right,
//     −π/2 = up), length len px to the foot centre: soft-bent stubby leg with a light edge + round foot (3 toenails
//     toward the pointing direction). opt: {point (a slightly smaller foot), scale (= h/150, default 1), bend (0..0.3,
//     default 0.14), alpha}
//   drawTail(ctx, x, y, h, phase, opt)   tiny pointed turtle tail peeking out from under the shell at the root (x, y),
//     body height h; phase (rad) gives it a tiny wiggle. opt: {side −1 (default: sticks out to the left = behind a
//     right-facing Bin) | +1 (mirrored), hang (points a little lower), alpha}
//   drawHangPaws(ctx, x, y, h, opt)  both front legs coming up beside the hat (elbows up), the feet gripping the vine
//     24 body units ABOVE the hang point (x, y) (= ANCHORS.hang.hand, unchanged), i.e. just over the hat crown; the
//     vine itself still ends at (x, y), hidden behind the hat, so the whole hat stays visible. render.js calls this
//     AFTER the head in _baoHang (same transform). opt: {alpha}
//   headTilt(lean, lookX, lookY, x, y) → rad (|a| ≤ 0.3): looking up-right tilts the face up (negative), down → positive.
//   COLORS   palette (DESIGN §3). Legacy keys kept: navy*/fur*/skin* = leg skin, paw* = the foot (skin), suit/belly = cream
//     belly plate, kelp*/rope* = liana vine.
(function (JB) {
  'use strict';

  var COLORS = {
    line: '#2E3A2C', eye: '#26302A',
    skin: '#B5CF98', skinSh: '#98B67E', skinHi: '#D3E5BC', skinLn: '#2E3A2C', nail: '#F4E6C4',
    shell: '#C08A55', shellSh: '#A37042', plate: '#DDB077', rim: '#F2DDB4',
    cream: '#F4E6C4', creamSh: '#E1CDA0', creamHi: '#FFF8E8', belly: '#F4E6C4', bellySh: '#E1CDA0',
    cheek: '#F2A9A0', hat: '#EFE2C2', hatBand: '#6FB3A8', leaf: '#7FA06E', leafHi: '#A9C29A',
    vine: '#8A7A4E', vineDk: '#5C5034', vineHi: '#B3A274',
    // legacy keys (Kiki / Popo / Bao / Suri): the leg is a turtle leg now, the rope a liana vine
    fur: '#B5CF98', furSh: '#98B67E', furHi: '#D3E5BC', furLn: '#2E3A2C',
    paw: '#B5CF98', pawSh: '#98B67E', pawLn: '#2E3A2C', pad: '#F4E6C4',
    spine: '#B5CF98', spineSh: '#98B67E', spineTip: '#D3E5BC',
    navy: '#B5CF98', navySh: '#98B67E', navyHi: '#D3E5BC',
    suit: '#F4E6C4', suitSh: '#E1CDA0', white: '#F4E6C4', whiteSh: '#E1CDA0',
    kelp: '#8A7A4E', kelpDk: '#5C5034', kelpHi: '#B3A274',
    rope: '#8A7A4E', ropeDk: '#5C5034'
  };
  var HEAD_SCALE = 0.52;
  var ANCHORS = {
    body: { w: 256, h: 256, feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220] },
    hang: { w: 256, h: 256, hand: [128, 18], socket: [128, 118], tail: [84, 200] },
    head: { w: 192, h: 192, joint: [96, 172], box: HEAD_SCALE, hat: { cx: 96, top: 8, brimY: 62, brimRx: 72, tilt: -6 },
      helmet: [96, 92, 82] },
    headScale: HEAD_SCALE,
    arm: { rest: 74, reach: 116, restAng: 1.0, w: 20, tip: 10 },
    ptero: { w: 256, h: 192, feet: [128, 158], body: [128, 88] },
    pteroBaby: { w: 128, h: 128, feet: [64, 124] },
    trike: { w: 192, h: 128, feet: [96, 122] },
    dragonfly: { w: 128, h: 128, centre: [64, 64] },
    rope: { fill: '#8A7A4E', dark: '#5C5034', leaf: '#7FA06E' }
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
    var w0 = ANCHORS.arm.w * u, w1 = 16 * u, bulge = 3 * u;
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
    // stubby skin leg + a round cap on the shoulder (no outline there: it melts into the body)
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
    // round foot on top + three tiny cream toenails round its front (toward the pointing direction)
    ctx.fillStyle = COLORS.skin; ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.nail; ctx.lineWidth = 1.8 * u;
    for (var k = -1; k <= 1; k++) {
      var na = ang + k * 0.62, nx2 = hx + Math.cos(na) * r * 0.78, ny2 = hy + Math.sin(na) * r * 0.78;
      ctx.beginPath(); ctx.ellipse(nx2, ny2, r * 0.26, r * 0.22, na, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ tail
  // A baby turtle's tail: a tiny pointed mint-olive tail peeking out from under the back of the shell, a little down.
  // Drawn first (behind the body). All points lie on the `side` of the root: tip ≈ 30 body units out (±2 with phase).
  function drawTail(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, hang = !!opt.hang, side = num(opt.side, -1) >= 0 ? 1 : -1;
    var w = Math.sin(phase * 1.6), w2 = Math.cos(phase);
    var tx = x + side * (30 + 2 * w) * s, ty = y + ((hang ? 14 : 8) + 2 * w2) * s;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = COLORS.skin; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
    ctx.beginPath();
    ctx.moveTo(x, y - 10 * s);
    ctx.quadraticCurveTo(x + side * 14 * s, y - 6 * s, tx, ty);
    ctx.quadraticCurveTo(x + side * 10 * s, y + 12 * s, x, y + 9 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // root blob melts it into the shell edge + a soft light line along the top
    ctx.fillStyle = COLORS.skin;
    ctx.beginPath(); ctx.arc(x, y, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COLORS.skinHi; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(x + side * 5 * s, y - 3 * s); ctx.lineTo(x + side * 15 * s, y + (hang ? 4 : 1) * s); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ front feet on the liana vine (over the hat top)
  function drawHangPaws(ctx, x, y, h, opt) {
    x = +x; y = +y; h = +h;
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // two short forearms coming DOWN from above-beside the crown (elbows up; they never cross the brim, band or dome
    // sides, so the hat stays visible) to the vine, gripping it 24 body units ABOVE the hang point (over the hat top);
    // far one (right) above and darker
    var GY = -24;   // the feet grip the vine just ABOVE the hat crown; the vine runs on behind the hat to (x, y)
    var F = [[38, -14, 8, GY - 1, 14, COLORS.skinSh], [-38, -12, -8, GY + 1, 15, COLORS.skin]];
    for (var i = 0; i < 2; i++) {
      var q = F[i], fx = x + q[2] * s, fy = y + q[3] * s;
      ctx.strokeStyle = COLORS.line; ctx.lineWidth = (q[4] + 2 * LW) * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.strokeStyle = q[5]; ctx.lineWidth = q[4] * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = q[5]; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
      ctx.beginPath(); ctx.arc(fx, fy, 8 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // two toenails peeking over the vine
      ctx.fillStyle = COLORS.nail; ctx.lineWidth = 1.6 * s;
      for (var k = 0; k < 2; k++) {
        ctx.beginPath(); ctx.arc(fx + (i ? -3 : 3) * s + (k ? 0 : (i ? -4 : 4)) * s, fy - 7 * s + k * 3 * s, 2.4 * s, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    }
    // a little vine wrap over the near foot
    ctx.strokeStyle = COLORS.vineDk; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.moveTo(x - 9 * s, y + (GY - 1) * s); ctx.quadraticCurveTo(x - 1 * s, y + (GY + 8) * s, x + 8 * s, y + (GY + 1) * s); ctx.stroke();
    ctx.strokeStyle = COLORS.vine; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(x - 9 * s, y + (GY - 1) * s); ctx.quadraticCurveTo(x - 1 * s, y + (GY + 8) * s, x + 8 * s, y + (GY + 1) * s); ctx.stroke();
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

  JB.BinArt = {
    COLORS: COLORS, ANCHORS: ANCHORS, armLen: armLen,
    drawArm: drawArm, drawTail: drawTail, drawHangPaws: drawHangPaws, headTilt: headTilt
  };
})(typeof window !== 'undefined' ? (window.JB = window.JB || {}) : (globalThis.JB = globalThis.JB || {}));
