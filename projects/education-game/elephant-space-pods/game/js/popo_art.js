// SP.PopoArt — Bao the little panda cub explorer: code-drawn right arm + stubby round tail, sprite anchors (character
// artist A). See docs/DESIGN.md §1, §3, §4. Classic script; node-safe at load (never touches document / window APIs; draw
// calls only use the ctx passed in; no allocations per draw call). SVGs come from tools/art_popo.py.
//
//   ANCHORS.body  sit/hop svg (256 box): feet [128,244], socket [128,118], shoulder [152,136], tail [84,220]
//   ANCHORS.hang  hang svg (256 box):    hand [128,18],  socket [128,118], tail [84,200]
//   ANCHORS.head  head svg (192 box):    joint [96,172], box 0.52 (= ANCHORS.headScale)
//     body svg drawn at s = h/256 with feet on layout.bao; head box side = headScale·h (hs = headScale·h/192),
//     translate to the socket, rotate(tilt), drawImage at −joint·hs.
//   ANCHORS.arm   {rest: 74, reach: 116, restAng: 1.0, w: 20} in body units: arm length from the shoulder to the paw centre
//     (rest = paw on the knee, reach = fully pointing). armLen(h, ext) → px.
//   ANCHORS.ptero      ptero.svg / ptero_flap.svg (256×192): feet [128,158] = where the rope leaves the knot in its feet
//                      (rope hangs straight down from there to Bao's hand); body centre [128,104]
//   ANCHORS.pteroBaby  ptero_baby(_flap).svg (128×128): feet [64,124] (bottom centre), faces right
//   ANCHORS.trike      trike(_hop).svg (192×128): feet on the bottom edge [96,124], faces right
//   ANCHORS.dragonfly  dragonfly.svg (128×128): centre [64,64], faces right
//   ANCHORS.rope       rope colours for the renderer {fill, dark}
//   drawArm(ctx, sx, sy, ang, len, opt)  right arm from the shoulder (sx, sy) at screen angle ang (0 = right, −π/2 = up),
//     length len px to the paw centre: soft-bent tapered black-brown fur arm (outline) + cream mitten paw.
//     opt: {point (a little claw/finger out), scale (= h/150, default 1), bend (0..0.3, default 0.14), alpha}
//   drawTail(ctx, x, y, h, phase, opt)   stubby round white panda tail at the root (x, y) (peeks out just behind the body),
//     body height h; phase (rad) gives it a tiny wiggle. opt: {side −1 (default: sticks out to the left = behind a
//     right-facing Bao) | +1 (mirrored), hang (hangs a little lower), alpha}
//   drawHangPaws(ctx, x, y, h, opt)  the two cream paws gripping the rope at the hang hand point (x, y) (= ANCHORS.hang.hand),
//     with short black-brown wrists. The hang body svg has them too, but the head (and its explorer hat) is drawn over them,
//     so render.js calls this AFTER the head in _baoHang (same transform). opt: {alpha}
//   headTilt(lean, lookX, lookY, x, y) → rad (|a| ≤ 0.3): looking up-right tilts the face up (negative), down → positive.
//   COLORS                                palette (DESIGN §3)
(function (SP) {
  'use strict';

  var COLORS = {
    fur: '#2E2A2B', furHi: '#4E4648', furLn: '#1F1A1B', line: '#3A2E2A',
    white: '#FAF7F2', whiteSh: '#E3DACD',
    paw: '#FBEFDC', pawSh: '#E8D5B8', pawLn: '#B59C7E', pad: '#EDB9B0',
    eye: '#241E1F', cheek: '#F5AFB4', hat: '#D9B27A', band: '#3FA7A3', bandDk: '#2A7C79',
    rope: '#CFA968', ropeDk: '#8A6A3E'
  };
  var HEAD_SCALE = 0.52;
  var ANCHORS = {
    body: { w: 256, h: 256, feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220] },
    hang: { w: 256, h: 256, hand: [128, 18], socket: [128, 118], tail: [84, 200] },
    head: { w: 192, h: 192, joint: [96, 172], box: HEAD_SCALE },
    headScale: HEAD_SCALE,
    arm: { rest: 74, reach: 116, restAng: 1.0, w: 20 },
    ptero: { w: 256, h: 192, feet: [128, 158], body: [128, 104] },
    pteroBaby: { w: 128, h: 128, feet: [64, 124] },
    trike: { w: 192, h: 128, feet: [96, 124] },
    dragonfly: { w: 128, h: 128, centre: [64, 64] },
    rope: { fill: '#CFA968', dark: '#8A6A3E' }
  };
  var LW = 4.2;            // outline width in body units (same as the SVGs)
  var U150 = 150 / 256;    // px per body unit at h = 150 (opt.scale = 1)

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ------------------------------------------------------------------ arm
  var AN = 12;
  var AX = new Float64Array(AN + 1), AY = new Float64Array(AN + 1), ATX = new Float64Array(AN + 1), ATY = new Float64Array(AN + 1);
  var AW = new Float64Array(AN + 1);

  // the shoulder sits just below the right side of the big head: visually the arm stays in [−1.75, 2.2] rad
  // (from slightly past straight up, round the front, to down-forward) so it never sweeps across the face or the belly.
  var ANG_MIN = -1.75, ANG_MAX = 2.2;
  var ANG_MID = (ANG_MIN + ANG_MAX - 2 * Math.PI) / 2;   // middle of the forbidden arc (≈ −2.92)
  function clampAng(a) {
    a = Math.atan2(Math.sin(a), Math.cos(a));            // (−π, π]
    if (a < ANG_MIN) return a < ANG_MID ? ANG_MAX : ANG_MIN;   // snap to the nearer end of the allowed range
    if (a > ANG_MAX) return ANG_MAX;
    return a;
  }

  function armLen(h, ext) {
    var e = clamp(num(ext, 0), 0, 1);
    return (ANCHORS.arm.rest + (ANCHORS.arm.reach - ANCHORS.arm.rest) * e) * num(h, 150) / 256;
  }

  function ribbon(ctx, X, Y, TX, TY, W, n, side, off, i0, move) {
    for (var i = i0; i <= n; i++) {
      var r = W[i] + off;
      var x = X[i] - TY[i] * side * r, y = Y[i] + TX[i] * side * r;
      if (i === i0 && move) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
  function ribbonBack(ctx, X, Y, TX, TY, W, n, side) {
    for (var i = n; i >= 0; i--) ctx.lineTo(X[i] - TY[i] * side * W[i], Y[i] + TX[i] * side * W[i]);
  }

  function drawHand(ctx, x, y, r, ca, sa, point, u) {
    var lw = LW * u;
    ctx.lineWidth = lw;
    ctx.strokeStyle = COLORS.line;
    if (point) {   // a little finger / claw out of the mitten along the arm direction (cream, rounded tip)
      var fl = r * 1.45, fw = r * 0.34;
      var fx = x + ca * fl, fy = y + sa * fl;
      ctx.lineCap = 'round';
      ctx.lineWidth = fw * 2 + lw * 2; ctx.strokeStyle = COLORS.line;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.lineWidth = fw * 2; ctx.strokeStyle = COLORS.paw;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.lineWidth = lw; ctx.strokeStyle = COLORS.line;
    }
    ctx.fillStyle = COLORS.paw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // a pink palm bean facing us + toe creases (or a curled-toes crease when pointing)
    ctx.fillStyle = COLORS.pad;
    ctx.beginPath(); ctx.arc(x - ca * r * 0.15, y - sa * r * 0.15, r * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COLORS.pawLn; ctx.lineWidth = 2.2 * u; ctx.lineCap = 'round';
    ctx.beginPath();
    if (point) {
      ctx.moveTo(x + ca * r * 0.25 - sa * r * 0.55, y + sa * r * 0.25 + ca * r * 0.55);
      ctx.lineTo(x + ca * r * 0.75 - sa * r * 0.45, y + sa * r * 0.75 + ca * r * 0.45);
    } else {
      for (var k = -1; k <= 1; k += 2) {
        var o = 0.34 * k;
        ctx.moveTo(x + ca * r * 0.5 - sa * r * o, y + sa * r * 0.5 + ca * r * o);
        ctx.lineTo(x + ca * r * 0.95 - sa * r * o * 1.05, y + sa * r * 0.95 + ca * r * o * 1.05);
      }
    }
    ctx.stroke();
  }

  function drawArm(ctx, sx, sy, ang, len, opt) {
    sx = +sx; sy = +sy; ang = +ang; len = +len;
    if (!ctx || !isFinite(sx) || !isFinite(sy) || !isFinite(ang) || !isFinite(len)) return;
    opt = opt || {};
    var u = num(opt.scale, 1) * U150;                     // px per body unit
    if (!(u > 0)) return;
    var r = 10.5 * u, w0 = ANCHORS.arm.w * u, w1 = 15 * u;
    len = Math.max(len, r * 0.8);
    ang = clampAng(ang);
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var nx = -sa, ny = ca;
    if (ny < -0.3) { nx = -nx; ny = -ny; }                // the elbow bends down / forward, never up over the head
    // pointing up: the elbow swings out to the right so the arm passes beside the face, not over it
    var up = clamp((-sa - 0.45) / 0.5, 0, 1);
    var bend = clamp(num(opt.bend, 0.14), -0.3, 0.3) * len * (1 + 1.3 * up);
    var hx = sx + ca * len, hy = sy + sa * len;
    var ex = sx + ca * len * 0.5 + nx * bend * 2, ey = sy + sa * len * 0.5 + ny * bend * 2;   // quad control (peak = bend)
    for (var i = 0; i <= AN; i++) {
      var t = i / AN, mt = 1 - t;
      AX[i] = mt * mt * sx + 2 * mt * t * ex + t * t * hx;
      AY[i] = mt * mt * sy + 2 * mt * t * ey + t * t * hy;
      var tx = 2 * mt * (ex - sx) + 2 * t * (hx - ex), ty = 2 * mt * (ey - sy) + 2 * t * (hy - ey);
      var tl = Math.sqrt(tx * tx + ty * ty) || 1;
      ATX[i] = tx / tl; ATY[i] = ty / tl;
      AW[i] = (w0 + (w1 - w0) * t) * 0.5;
    }
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // fur ribbon + a round fur cap on the shoulder (no outline there: it melts into the body)
    ctx.fillStyle = COLORS.fur;
    ctx.beginPath();
    ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, 0, 0, true);
    ribbonBack(ctx, AX, AY, ATX, ATY, AW, AN, -1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, w0 * 0.5, 0, Math.PI * 2); ctx.fill();
    // soft fur sheen along the inner / upper side (opposite the elbow) so the dark arm reads as round
    var sd = (nx * -sa + ny * ca) >= 0 ? -1 : 1;
    ctx.strokeStyle = COLORS.furHi; ctx.lineWidth = w0 * 0.2;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, sd, -w0 * 0.2, 2, true); ctx.stroke();
    // outline along both sides, starting a little away from the shoulder
    ctx.strokeStyle = COLORS.furLn; ctx.lineWidth = LW * u;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, LW * u * 0.3, 2, true); ctx.stroke();
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, -1, LW * u * 0.3, 2, true); ctx.stroke();
    drawHand(ctx, hx, hy, r, ca, sa, !!opt.point, u);
    ctx.restore();
  }

  // ------------------------------------------------------------------ tail
  // A panda's tail is a short white puff. Drawn first (behind the body), so its centre sits out past the body's back edge:
  // 17 body units to the side of the root and a little up; radius 13 units. phase wiggles it ±2 units / ±0.12 rad.
  function drawTail(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, hang = !!opt.hang, side = num(opt.side, -1) >= 0 ? 1 : -1;
    var w = Math.sin(phase), w2 = Math.cos(phase * 0.5);
    var cx = x + side * (17 + 2 * w) * s, cy = y + ((hang ? 4 : -3) + 1.2 * w2) * s;
    var r = 13 * s, rx = r * (1.05 + 0.04 * w), ry = r * (0.95 - 0.04 * w);
    var rot = 0.12 * w * side;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = COLORS.white; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // two little fluff notches on the outer edge
    ctx.beginPath();
    ctx.moveTo(cx + side * rx * 0.62, cy - ry * 0.78);
    ctx.lineTo(cx + side * rx * 0.86, cy - ry * 0.5);
    ctx.moveTo(cx + side * rx * 0.98, cy + ry * 0.05);
    ctx.lineTo(cx + side * rx * 0.8, cy + ry * 0.32);
    ctx.stroke();
    // soft cel shade at the bottom
    ctx.fillStyle = COLORS.whiteSh;
    ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.42, rx * 0.66, ry * 0.36, rot, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ hang paws (over the hat)
  function drawHangPaws(ctx, x, y, h, opt) {
    x = +x; y = +y; h = +h;
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, r = 11 * s;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // forearms: from just outside the hat dome's sides (where the svg arms come up behind the head) in to the paws
    var W = [[-36, 30, -3, 8, COLORS.fur], [36, 20, 3, -10, COLORS.furHi]];
    for (var i = 0; i < 2; i++) {
      var w = W[i];
      ctx.strokeStyle = COLORS.furLn; ctx.lineWidth = (17 + 2 * LW) * s;
      ctx.beginPath(); ctx.moveTo(x + w[0] * s, y + w[1] * s); ctx.lineTo(x + w[2] * s, y + w[3] * s); ctx.stroke();
      ctx.strokeStyle = w[4]; ctx.lineWidth = 17 * s;
      ctx.beginPath(); ctx.moveTo(x + w[0] * s, y + w[1] * s); ctx.lineTo(x + w[2] * s, y + w[3] * s); ctx.stroke();
    }
    // paws: far one above (a little shaded), near one below; a grip crease on each
    var P = [[3, -10, COLORS.pawSh], [-3, 8, COLORS.paw]];
    for (i = 0; i < 2; i++) {
      var px = x + P[i][0] * s, py = y + P[i][1] * s;
      ctx.fillStyle = P[i][2]; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = COLORS.pawLn; ctx.lineWidth = 2.2 * s;
      ctx.beginPath(); ctx.moveTo(px - r * 0.7, py + r * 0.15); ctx.quadraticCurveTo(px, py + r * 0.7, px + r * 0.7, py + r * 0.15); ctx.stroke();
    }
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

  SP.PopoArt = {
    COLORS: COLORS, ANCHORS: ANCHORS, armLen: armLen,
    drawArm: drawArm, drawTail: drawTail, drawHangPaws: drawHangPaws, headTilt: headTilt
  };
})(typeof window !== 'undefined' ? (window.SP = window.SP || {}) : (globalThis.SP = globalThis.SP || {}));
