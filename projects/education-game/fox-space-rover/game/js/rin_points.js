/* Rin's Moon Rover — MR.RIN_POINTS (written by tools/art_rin.py; do not edit by hand).
 * Rin frames: 300x300 viewBox, Rin (baby fox astronaut) seated facing RIGHT. Rover (cart): 340x240 viewBox facing RIGHT.
 * Rin is drawn at the SAME scale as the rover (1 unit = 1 unit): put Rin's seat anchor on cart.seat, i.e. draw the
 * Rin frame at cart offset (cart.seat - seat) = (62, -90). Compose: cart_back -> Rin -> cargo -> cart_front -> wheels.
 *   seat       Rin's seat anchor (bottom of her bottom) in the Rin frame
 *   trunkTip   the star of the sparkler wand in rin_spray (emit the sparkle fountain here, direction up-forward ~ -70 deg)
 *   trunkHold  rin_hand: bottom-centre of the held parcel (just above the cupped paws)
 *   mouth      mouth centre; box = union of all seated frames' opaque pixels [x0, y0, x1, y1] (Rin frame)
 *   cart.ground  wheel contact point; cart.seat where Rin's seat anchor goes; cart.wheels [cx, cy, r] (wheel.svg is
 *              80x80 with r 38 -> scale r / 38, its centre (40, 40) on [cx, cy]); cart.tray bottom-centre of the cargo
 *              (the tub's lip in cart_front covers the bottom ~10 units); cart.antenna = the antenna root (top of the
 *              solar panel; draw the springy line ~70 units straight up from here, ball at the tip);
 *              cart.box = the composed Rin + rover + wheels (idle frame, no antenna) bounding box in CART coords
 *              (y0 < 0: Rin's helmet rises above the cart viewBox). */
(function (MR) {
  'use strict';
  MR.RIN_POINTS = { seat: [150, 250], trunkTip: [274, 60], trunkHold: [265, 166],
    mouth: [205, 136], box: [40, 20, 299, 255],
    cart: { ground: [170, 232], seat: [212, 160],
      wheels: [[84, 194, 38], [262, 194, 38]], tray: [56, 130],
      antenna: [90, 26], box: [1, -70, 335, 232] } };
})(typeof window !== 'undefined' ? (window.MR = window.MR || {}) : (globalThis.MR = globalThis.MR || {}));
