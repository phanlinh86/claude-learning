/* Mika's Garden Rocket - KG.MIKA_POINTS + KG.ROCKET_POINTS (written by tools/art_mika.py; do not edit by hand).
 * MIKA_POINTS: points in Mika's frames.
 *   waist    anchor of the 200x200 ride frames (characters/mika_ride_*.svg) = where it goes on ROCKET_POINTS.seat
 *   box      hit box [x0, y0, x1, y1] of the ride frames (sprout tip to the rim, scarf tails to the raised paws)
 *   head     head centre in the ride frames; hatTop = top of the flower-pot helmet (ride frames)
 *   stand    the 300x300 standing frames (mika_stand / mika_dance / mika_title): feet anchor + hit box
 * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).
 *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)
 *   seat     where Mika's waist anchor sits; draw: back -> Mika frame -> front, all with the same rotation
 *   mikaScale  draw the 200x200 ride frame at mikaScale x the rocket's px scale (s = rocketH / 280):
 *            frame px = 200 * s * mikaScale = 0.62 * rocketH = layout.mikaH
 *   nose     top of the whole rocket incl. seated Mika (her pot's sprout); bodyTop = y of the rocket's own top (the brass rose)
 *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */
(function (KG) {
  'use strict';
  KG.MIKA_POINTS = { waist: [100, 188], box: [14, 1, 194, 198], head: [109, 96], hatTop: [110, 28],
    stand: { feet: [150, 290], box: [48, 14, 240, 294] } };
  KG.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 163], nose: [80, 3], bodyTop: 109, com: [80, 196],
    rim: 146, w: 110, mikaScale: 0.868 };
})(typeof window !== 'undefined' ? (window.KG = window.KG || {}) : (globalThis.KG = globalThis.KG || {}));
