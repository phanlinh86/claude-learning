// KC.KikiArt — Kiki the little candy-maker penguin: code-drawn right flipper (the pointing arm) + little penguin tail,
// flipper tips on the balloon string, sprite anchors (character artist A). See docs/DESIGN.md §1, §3, §4. Classic script;
// node-safe at load (never touches document / window APIs; draw calls only use the ctx passed in; no allocations per draw).
// SVGs come from tools/art_kiki.py.
//
//   ANCHORS.body  sit/hop svg (256 box): feet [128,244], socket [128,118], shoulder [152,136], tail [84,220]
//   ANCHORS.hang  hang svg (256 box):    hand [128,18] (flipper tips on the string), socket [128,118], tail [84,200]
//   ANCHORS.head  head svg (192 box):    joint [96,172], box 0.52 (= ANCHORS.headScale); the bandana knot stays inside the box
//     body svg drawn at s = h/256 with feet on layout.bao; head box side = headScale·h (hs = headScale·h/192),
//     translate to the socket, rotate(tilt), drawImage at −joint·hs.          (all anchors unchanged from Popo's game)
//   ANCHORS.arm   {rest: 74, reach: 116, restAng: 1.0, w: 22, tip: 7} in body units: flipper length from the shoulder to the
//     tip centre (rest = tip on the lap, reach = fully pointing); tip = radius of the round flipper tip. armLen(h, ext) → px.
//   ANCHORS.ptero      ptero.svg / ptero_flap.svg (256×192) = a bunch of 5 COTTON-CANDY BALLOONS (flap = the bunch swayed):
//                      feet [128,158] = where the string leaves the ribbon knot (hangs straight down from there to Kiki's
//                      flippers); body [128,80] = middle of the bunch. Balloons fill y 18..140 of the box.
//   ANCHORS.pteroBaby  ptero_baby(_flap).svg (128×128) = little BLUEBIRD: feet [64,124] (toes, bottom centre), faces right
//   ANCHORS.trike      trike(_hop).svg (192×128) = COTTON-CANDY LAMB: hooves on the bottom edge [96,124], faces right
//   ANCHORS.dragonfly  dragonfly.svg (128×128) = LOLLIPOP BUTTERFLY: centre [64,64], front view, head up
//   ANCHORS.rope       balloon-string colours for the renderer {fill, dark}
//   drawArm(ctx, sx, sy, ang, len, opt)  right flipper from the shoulder (sx, sy) at screen angle ang (0 = right, −π/2 = up),
//     length len px to the tip centre: soft-bent navy flipper blade (bulging, tapering) with a light edge + round tip.
//     opt: {point (a slimmer, sharper tip), scale (= h/150, default 1), bend (0..0.3, default 0.14), alpha}
//   drawTail(ctx, x, y, h, phase, opt)   short pointed navy penguin tail at the root (x, y) (peeks out just behind the body),
//     body height h; phase (rad) gives it a tiny waggle. opt: {side −1 (default: sticks out to the left = behind a
//     right-facing Kiki) | +1 (mirrored), hang (points a little lower), alpha}
//   drawHangPaws(ctx, x, y, h, opt)  the two flipper tips wrapped round the balloon string at the hang point (x, y)
//     (= ANCHORS.hang.hand). The head (and its bandana) is drawn over the hang body, so render.js calls this AFTER the head
//     in _baoHang (same transform). opt: {alpha}
//   headTilt(lean, lookX, lookY, x, y) → rad (|a| ≤ 0.3): looking up-right tilts the face up (negative), down → positive.
//   COLORS   palette (DESIGN §3). Legacy keys kept: fur/furHi = flipper navy, paw* = flipper tip, suit = belly white.
(function (KC) {
  'use strict';

  var COLORS = {
    navy: '#3E4C6E', navySh: '#2F3A57', navyHi: '#5A6A90', belly: '#FBFAF7', bellySh: '#E4E2EA',
    beak: '#F5A97F', beakSh: '#E08A62', feet: '#F5A97F', cheek: '#F7B5B5', eye: '#2A2233',
    mint: '#9ED9C8', mintSh: '#7CC2AF', cream: '#FFF3DC', creamSh: '#EBD8B6', caramel: '#D9A066', rose: '#F2B8B0',
    line: '#4A2E3A',
    // legacy keys (Popo / Bao): the arm is a flipper now
    fur: '#3E4C6E', furHi: '#5A6A90', furLn: '#4A2E3A', suit: '#FBFAF7', suitSh: '#E4E2EA', white: '#FBFAF7', whiteSh: '#E4E2EA',
    skin: '#3E4C6E', skinSh: '#2F3A57', skinLn: '#4A2E3A', paw: '#3E4C6E', pawSh: '#2F3A57', pawLn: '#4A2E3A',
    rope: '#FFF3DC', ropeDk: '#B98A7A'
  };
  var HEAD_SCALE = 0.52;
  var ANCHORS = {
    body: { w: 256, h: 256, feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220] },
    hang: { w: 256, h: 256, hand: [128, 18], socket: [128, 118], tail: [84, 200] },
    head: { w: 192, h: 192, joint: [96, 172], box: HEAD_SCALE },
    headScale: HEAD_SCALE,
    arm: { rest: 74, reach: 116, restAng: 1.0, w: 22, tip: 7 },
    ptero: { w: 256, h: 192, feet: [128, 158], body: [128, 80] },
    pteroBaby: { w: 128, h: 128, feet: [64, 124] },
    trike: { w: 192, h: 128, feet: [96, 124] },
    dragonfly: { w: 128, h: 128, centre: [64, 64] },
    rope: { fill: '#FFF3DC', dark: '#B98A7A' }
  };
  var LW = 4.2;            // outline width in body units (same as the SVGs)
  var U150 = 150 / 256;    // px per body unit at h = 150 (opt.scale = 1)

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ------------------------------------------------------------------ flipper (pointing arm)
  var AN = 14;
  var AX = new Float64Array(AN + 1), AY = new Float64Array(AN + 1), ATX = new Float64Array(AN + 1), ATY = new Float64Array(AN + 1);
  var AW = new Float64Array(AN + 1);

  // the shoulder sits just below the right side of the big head: the flipper stays in [−1.75, 2.2] rad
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
    var r = ANCHORS.arm.tip * u * (point ? 0.8 : 1);      // round tip radius (= half the tip width)
    var w0 = ANCHORS.arm.w * u, w1 = 2 * r, bulge = 9 * u;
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
      AW[i] = (w0 + (w1 - w0) * t + bulge * Math.sin(Math.PI * t)) * 0.5;   // a flipper: bulges, then tapers
    }
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var lw = LW * u;
    // round tip: outline + fill first (the blade covers its inner half)
    ctx.fillStyle = COLORS.navy; ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // blade + a round cap on the shoulder (no outline there: it melts into the body)
    ctx.beginPath();
    ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, 0, 0, AN, true);
    ribbonBack(ctx, AX, AY, ATX, ATY, AW, AN, -1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, w0 * 0.5, 0, Math.PI * 2); ctx.fill();
    // soft light edge along the upper / outer side so the flipper reads as a rounded blade
    var sd = (nx * -sa + ny * ca) >= 0 ? -1 : 1;
    ctx.strokeStyle = COLORS.navyHi; ctx.lineWidth = 3.2 * u;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, sd, -3.4 * u, 3, AN - 2, true); ctx.stroke();
    // outline along both sides, starting a little away from the shoulder
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, lw * 0.3, 2, AN, true); ctx.stroke();
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, -1, lw * 0.3, 2, AN, true); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ tail
  // A penguin's tail: a short pointed navy wedge poking out behind and a little down. Drawn first (behind the body).
  // All points lie on the `side` of the root: tip ≈ 28 body units out (±2 with phase).
  function drawTail(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, hang = !!opt.hang, side = num(opt.side, -1) >= 0 ? 1 : -1;
    var w = Math.sin(phase * 1.6), w2 = Math.cos(phase);
    var tx = x + side * (28 + 2 * w) * s, ty = y + ((hang ? 16 : 8) + 2 * w2) * s;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = COLORS.navySh; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
    ctx.beginPath();
    ctx.moveTo(x, y - 9 * s);
    ctx.quadraticCurveTo(x + side * 16 * s, y - 6 * s, tx, ty);
    ctx.quadraticCurveTo(x + side * 14 * s, y + 10 * s, x, y + 10 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // root blob melts it into the body edge + one feather line
    ctx.fillStyle = COLORS.navySh;
    ctx.beginPath(); ctx.arc(x, y, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COLORS.navyHi; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(x + side * 6 * s, y); ctx.lineTo(x + side * 18 * s, y + (hang ? 8 : 4) * s); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ flipper tips on the string (over the bandana)
  function drawHangPaws(ctx, x, y, h, opt) {
    x = +x; y = +y; h = +h;
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // two flipper ends from just outside the head's sides in to the string; far one above and darker
    var F = [[40, 26, 5, -8, 16, COLORS.navySh], [-40, 34, -5, 8, 18, COLORS.navy]];
    for (var i = 0; i < 2; i++) {
      var q = F[i];
      ctx.strokeStyle = COLORS.line; ctx.lineWidth = (q[4] + 2 * LW) * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(x + q[2] * s, y + q[3] * s); ctx.stroke();
      ctx.strokeStyle = q[5]; ctx.lineWidth = q[4] * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(x + q[2] * s, y + q[3] * s); ctx.stroke();
      if (i === 1) {
        ctx.strokeStyle = COLORS.navyHi; ctx.lineWidth = 3 * s;
        ctx.beginPath(); ctx.moveTo(x - 32 * s, y + 24 * s); ctx.lineTo(x - 10 * s, y + 6 * s); ctx.stroke();
      }
    }
    // a little ribbon wrap of the string over the near tip
    ctx.strokeStyle = COLORS.ropeDk; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 2 * s); ctx.quadraticCurveTo(x, y + 6 * s, x + 7 * s, y + 1 * s); ctx.stroke();
    ctx.strokeStyle = COLORS.rope; ctx.lineWidth = 2.4 * s;
    ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 2 * s); ctx.quadraticCurveTo(x, y + 6 * s, x + 7 * s, y + 1 * s); ctx.stroke();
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

  KC.KikiArt = {
    COLORS: COLORS, ANCHORS: ANCHORS, armLen: armLen,
    drawArm: drawArm, drawTail: drawTail, drawHangPaws: drawHangPaws, headTilt: headTilt
  };
})(typeof window !== 'undefined' ? (window.KC = window.KC || {}) : (globalThis.KC = globalThis.KC || {}));
