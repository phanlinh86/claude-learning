/* Bubu's Teacup Boat — KB.RIN_POINTS (written by tools/art_bubu.py; do not edit by hand).
 * Bubu frames: 300x300 viewBox, Bubu (baby koala baker) seated facing RIGHT. Teacup boat (cart): 340x240 viewBox facing RIGHT.
 * Bubu is drawn at the SAME scale as the boat (1 unit = 1 unit): put Bubu's seat anchor on cart.seat, i.e. draw the
 * Bubu frame at cart offset (cart.seat - seat) = (46, -76). Compose: cart_back -> mast -> Bubu -> cart_front -> wheels -> cargo.
 *   seat       Bubu's seat anchor (bottom of her bottom) in the Bubu frame
 *   trunkTip   the holes of the sprinkle shaker in bubu_spray (emit the sprinkle fountain here, direction up-forward ~ -70 deg)
 *   trunkHold  bubu_hand: bottom-centre of the held treat (just above the paws held out)
 *   mouth      mouth centre; box = union of all seated frames' opaque pixels [x0, y0, x1, y1] (Bubu frame)
 *   cart.ground  the waterline centre; cart.seat where Bubu's seat anchor goes (inside the cup); cart.wheels [cx, cy, r]
 *              (wheel.svg = the biscuit paddle wheel, 80x80 with r 38 -> scale r / 38, its centre (40, 40) on [cx, cy]);
 *              cart.tray bottom-centre of the cargo (the little cargo saucer on the cup handle, at the back);
 *              cart.antenna = the straw-mast root (in its caramel clip on the back of the cup rim; draw the straw
 *              ~70 units straight up from here with the paper flag at the top, pointing forward);
 *              cart.box = the composed Bubu + boat + wheels (idle frame, no mast) bounding box in CART coords
 *              (y0 < 0: Bubu's ears and hat rise above the cart viewBox). */
(function (KB) {
  'use strict';
  KB.RIN_POINTS = { seat: [150, 250], trunkTip: [263, 68], trunkHold: [254, 182],
    mouth: [190, 165], box: [46, 23, 290, 255],
    cart: { ground: [170, 232], seat: [196, 174],
      wheels: [[108, 204, 27], [256, 204, 27]], tray: [44, 128],
      antenna: [98, 116], box: [10, -52, 322, 238] } };
})(typeof window !== 'undefined' ? (window.KB = window.KB || {}) : (globalThis.KB = globalThis.KB || {}));
