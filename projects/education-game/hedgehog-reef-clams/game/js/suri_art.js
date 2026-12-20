// SC.SuriArt — Suri the little hedgehog in her bubble diving helmet: code-drawn right arm (the pointing arm, furry hazel
// with a round cream paw), the tiny hedgehog tail, the two paws on the manta's kelp rope, sprite anchors (character artist A).
// See docs/DESIGN.md §1, §3, §4. Classic script; node-safe at load (never touches document / window APIs; draw calls only use
// the ctx passed in; no allocations per draw). SVGs come from tools/art_suri.py.
//
//   ANCHORS.body  sit/hop svg (256 box): feet [128,244], socket [128,118], shoulder [152,136], tail [84,220]
//   ANCHORS.hang  hang svg (256 box):    hand [128,18] (paws on the kelp rope, just above the helmet), socket [128,118],
//                                        tail [84,200]
//   ANCHORS.head  head svg (192 box):    joint [96,172] (inside the brass helmet collar), box 0.52 (= ANCHORS.headScale).
//     The glass bubble helmet is part of every head frame: centre (96,92), r 82 head units; the whole head stays inside
//     the box. body svg drawn at s = h/256 with feet on layout.bao; head box side = headScale·h (hs = headScale·h/192),
//     translate to the socket, rotate(tilt), drawImage at −joint·hs.           (all anchors unchanged from Kiki's game)
//   ANCHORS.arm   {rest: 74, reach: 116, restAng: 1.0, w: 20, tip: 9.5} in body units: arm length from the shoulder to the
//     paw centre (rest = paw on the lap, reach = fully pointing); tip = radius of the round paw. armLen(h, ext) → px.
//   ANCHORS.ptero      ptero.svg / ptero_flap.svg (256×192) = a friendly MANTA RAY (wings down / wings up) with a kelp
//                      rope tied to its tail: feet [128,158] = where the kelp rope stub ends (the renderer's rope hangs
//                      from here straight down to Suri's paws); body [128,88] = middle of the manta. Wings span x 18..238.
//   ANCHORS.pteroBaby  ptero_baby(_flap).svg (128×128) = little PUFFER FISH (flap = puffed up round): bottom centre
//                      [64,124], faces right
//   ANCHORS.trike      trike(_hop).svg (192×128) = HERMIT CRAB in a spiral shell: legs on the bottom edge [96,122],
//                      faces right
//   ANCHORS.dragonfly  dragonfly.svg (128×128) = little SEAHORSE: centre [64,64], side view facing right
//   ANCHORS.rope       kelp-rope colours for the renderer {fill, dark}
//   drawArm(ctx, sx, sy, ang, len, opt)  right arm from the shoulder (sx, sy) at screen angle ang (0 = right, −π/2 = up),
//     length len px to the paw centre: soft-bent furry arm with a light edge + round cream paw (pink pad).
//     opt: {point (a slightly smaller paw), scale (= h/150, default 1), bend (0..0.3, default 0.14), alpha}
//   drawTail(ctx, x, y, h, phase, opt)   tiny round hedgehog tail (a soft brown nub with a tuft) at the root (x, y),
//     body height h; phase (rad) gives it a tiny wiggle. opt: {side −1 (default: sticks out to the left = behind a
//     right-facing Suri) | +1 (mirrored), hang (points a little lower), alpha}
//   drawHangPaws(ctx, x, y, h, opt)  both forearms coming round the helmet top with the paws holding the kelp rope at the
//     hang point (x, y) (= ANCHORS.hang.hand). The head (and its helmet) is drawn over the hang body, so render.js calls
//     this AFTER the head in _baoHang (same transform). opt: {alpha}
//   headTilt(lean, lookX, lookY, x, y) → rad (|a| ≤ 0.3): looking up-right tilts the face up (negative), down → positive.
//   COLORS   palette (DESIGN §3). Legacy keys kept: navy*/fur*/skin* = arm fur, paw* = cream paw, suit/belly = cream.
(function (SC) {
  'use strict';

  var COLORS = {
    line: '#24384A', eye: '#1E2C3A',
    cream: '#F6E3C8', creamSh: '#E6CBA9', creamHi: '#FFF4E4', belly: '#F6E3C8', bellySh: '#E6CBA9',
    spine: '#9C6B4A', spineSh: '#7A5038', spineTip: '#C79A72',
    fur: '#A8775A', furSh: '#8A5E45', furHi: '#C79A72', furLn: '#24384A',
    paw: '#F6E3C8', pawSh: '#E6CBA9', pawLn: '#24384A', pad: '#F2C1B4',
    nose: '#7A4A48', cheek: '#F4AFA8',
    vest: '#A9D8CF', vestSh: '#86BFB4', fin: '#5FA39A', brass: '#D8B26A', glass: 'rgba(190,235,240,.25)',
    kelp: '#7FA88A', kelpDk: '#36574C', kelpHi: '#A9CBA9',
    // legacy keys (Kiki / Popo / Bao): the arm is a furry hedgehog arm now
    navy: '#A8775A', navySh: '#8A5E45', navyHi: '#C79A72',
    suit: '#F6E3C8', suitSh: '#E6CBA9', white: '#F6E3C8', whiteSh: '#E6CBA9',
    skin: '#A8775A', skinSh: '#8A5E45', skinLn: '#24384A',
    rope: '#7FA88A', ropeDk: '#36574C'
  };
  var HEAD_SCALE = 0.52;
  var ANCHORS = {
    body: { w: 256, h: 256, feet: [128, 244], socket: [128, 118], shoulder: [152, 136], tail: [84, 220] },
    hang: { w: 256, h: 256, hand: [128, 18], socket: [128, 118], tail: [84, 200] },
    head: { w: 192, h: 192, joint: [96, 172], box: HEAD_SCALE, helmet: [96, 92, 82] },
    headScale: HEAD_SCALE,
    arm: { rest: 74, reach: 116, restAng: 1.0, w: 20, tip: 9.5 },
    ptero: { w: 256, h: 192, feet: [128, 158], body: [128, 88] },
    pteroBaby: { w: 128, h: 128, feet: [64, 124] },
    trike: { w: 192, h: 128, feet: [96, 122] },
    dragonfly: { w: 128, h: 128, centre: [64, 64] },
    rope: { fill: '#7FA88A', dark: '#36574C' }
  };
  var LW = 5;              // outline width in body units (same as the SVGs)
  var U150 = 150 / 256;    // px per body unit at h = 150 (opt.scale = 1)

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ------------------------------------------------------------------ arm (pointing)
  var AN = 14;
  var AX = new Float64Array(AN + 1), AY = new Float64Array(AN + 1), ATX = new Float64Array(AN + 1), ATY = new Float64Array(AN + 1);
  var AW = new Float64Array(AN + 1);

  // the shoulder sits just below the right side of the big helmet: the arm stays in [−1.75, 2.2] rad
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
    var w0 = ANCHORS.arm.w * u, w1 = 14 * u, bulge = 3 * u;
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
    // furry arm + a round cap on the shoulder (no outline there: it melts into the body)
    ctx.fillStyle = COLORS.fur;
    ctx.beginPath();
    ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, 0, 0, AN, true);
    ribbonBack(ctx, AX, AY, ATX, ATY, AW, AN, -1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, w0 * 0.5, 0, Math.PI * 2); ctx.fill();
    // soft light edge along the upper / outer side
    var sd = (nx * -sa + ny * ca) >= 0 ? -1 : 1;
    ctx.strokeStyle = COLORS.furHi; ctx.lineWidth = 2.8 * u;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, sd, -3 * u, 3, AN - 3, true); ctx.stroke();
    // outline along both sides, starting a little away from the shoulder
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, 1, lw * 0.3, 2, AN, true); ctx.stroke();
    ctx.beginPath(); ribbon(ctx, AX, AY, ATX, ATY, AW, AN, -1, lw * 0.3, 2, AN, true); ctx.stroke();
    // round cream paw on top (+ a little pink pad toward the pointing direction)
    ctx.fillStyle = COLORS.paw; ctx.strokeStyle = COLORS.line; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.pad;
    ctx.beginPath(); ctx.arc(hx + ca * r * 0.3, hy + sa * r * 0.3, r * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ tail
  // A hedgehog's tail: a tiny soft brown nub with a little rounded tuft, poking out behind and a little down.
  // Drawn first (behind the body). All points lie on the `side` of the root: tip ≈ 24 body units out (±2 with phase).
  function drawTail(ctx, x, y, h, phase, opt) {
    x = +x; y = +y; h = +h; phase = num(+phase, 0);
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256, hang = !!opt.hang, side = num(opt.side, -1) >= 0 ? 1 : -1;
    var w = Math.sin(phase * 1.6), w2 = Math.cos(phase);
    var tx = x + side * (24 + 2 * w) * s, ty = y + ((hang ? 12 : 6) + 2 * w2) * s;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = COLORS.spine; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
    ctx.beginPath();
    ctx.moveTo(x, y - 10 * s);
    ctx.quadraticCurveTo(x + side * 18 * s, y - 10 * s, tx, ty);
    ctx.quadraticCurveTo(x + side * 16 * s, y + 12 * s, x, y + 10 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // root blob melts it into the body edge + a soft tip highlight
    ctx.fillStyle = COLORS.spine;
    ctx.beginPath(); ctx.arc(x, y, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COLORS.spineTip; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(x + side * 6 * s, y - 2 * s); ctx.lineTo(x + side * 16 * s, y + (hang ? 6 : 2) * s); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ paws on the kelp rope (over the helmet top)
  function drawHangPaws(ctx, x, y, h, opt) {
    x = +x; y = +y; h = +h;
    if (!ctx || !isFinite(x) || !isFinite(y) || !(h > 0)) return;
    opt = opt || {};
    var s = h / 256;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(num(opt.alpha, 1), 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // two forearms from the helmet rim in to the rope; far one (right) above and darker
    var F = [[50, 20, 7, -3, 15, COLORS.furSh, COLORS.pawSh], [-50, 24, -7, 5, 16, COLORS.fur, COLORS.paw]];
    for (var i = 0; i < 2; i++) {
      var q = F[i];
      ctx.strokeStyle = COLORS.line; ctx.lineWidth = (q[4] + 2 * LW) * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(x + q[2] * s, y + q[3] * s); ctx.stroke();
      ctx.strokeStyle = q[5]; ctx.lineWidth = q[4] * s;
      ctx.beginPath(); ctx.moveTo(x + q[0] * s, y + q[1] * s); ctx.lineTo(x + q[2] * s, y + q[3] * s); ctx.stroke();
      ctx.fillStyle = q[6]; ctx.strokeStyle = COLORS.line; ctx.lineWidth = LW * s;
      ctx.beginPath(); ctx.arc(x + q[2] * s, y + q[3] * s, 8.5 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // a little kelp wrap over the near paw
    ctx.strokeStyle = COLORS.kelpDk; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 1 * s); ctx.quadraticCurveTo(x - 1 * s, y + 7 * s, x + 7 * s, y + 1 * s); ctx.stroke();
    ctx.strokeStyle = COLORS.kelp; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 1 * s); ctx.quadraticCurveTo(x - 1 * s, y + 7 * s, x + 7 * s, y + 1 * s); ctx.stroke();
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

  SC.SuriArt = {
    COLORS: COLORS, ANCHORS: ANCHORS, armLen: armLen,
    drawArm: drawArm, drawTail: drawTail, drawHangPaws: drawHangPaws, headTilt: headTilt
  };
})(typeof window !== 'undefined' ? (window.SC = window.SC || {}) : (globalThis.SC = globalThis.SC || {}));
