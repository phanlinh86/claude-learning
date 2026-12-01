/* Bobo's Jungle Rocket - BJ.BOBO_POINTS + BJ.ROCKET_POINTS (written by tools/art_bobo.py; do not edit by hand).
 * BOBO_POINTS: points in Bobo's frames.
 *   waist    anchor of the 200x200 ride frames (characters/bobo_ride_*.svg) = where it goes on ROCKET_POINTS.seat
 *   box      hit box [x0, y0, x1, y1] of the ride frames (cap/ears to the rim, scarf to the windshield side)
 *   head     head centre in the ride frames; hatTop = top of the cap (ride frames)
 *   stand    the 300x300 standing frames (bobo_stand / bobo_dance / bobo_title): feet anchor + hit box
 * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).
 *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)
 *   seat     where Bobo's waist anchor sits; draw: back -> Bobo frame -> front, all with the same rotation
 *   boboScale  draw the 200x200 ride frame at boboScale x the rocket's px scale (s = rocketH / 280):
 *            frame px = 200 * s * boboScale = 0.62 * rocketH = layout.boboH; Bobo's cap top is at y 26, his ears at y 16
 *   nose     top of the whole rocket incl. seated Bobo (his ears); bodyTop = y of the rocket's own top (windshield tip)
 *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */
(function (BJ) {
  'use strict';
  BJ.BOBO_POINTS = { waist: [100, 188], box: [24, 18, 178, 196], head: [106, 84], hatTop: [96, 30],
    stand: { feet: [150, 290], box: [84, 28, 230, 292] } };
  BJ.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 163], nose: [80, 16], bodyTop: 108, com: [80, 196],
    rim: 146, w: 110, boboScale: 0.868 };
})(typeof window !== 'undefined' ? (window.BJ = window.BJ || {}) : (globalThis.BJ = globalThis.BJ || {}));
