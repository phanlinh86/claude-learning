/* Bibo's City Rocket - BC.BIBO_POINTS + BC.ROCKET_POINTS (written by tools/art_bibo.py; do not edit by hand).
 * BIBO_POINTS: points in Bibo's frames.
 *   waist    anchor of the 200x200 ride frames (characters/bibo_ride_*.svg) = where it goes on ROCKET_POINTS.seat
 *   box      hit box [x0, y0, x1, y1] of the ride frames (ear tips to the rim, scarf to the windshield side)
 *   head     head centre in the ride frames; hatTop = top of the pilot helmet (ride frames)
 *   stand    the 300x300 standing frames (bibo_stand / bibo_dance / bibo_title): feet anchor + hit box
 * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).
 *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)
 *   seat     where Bibo's waist anchor sits; draw: back -> Bibo frame -> front, all with the same rotation
 *   biboScale  draw the 200x200 ride frame at biboScale x the rocket's px scale (s = rocketH / 280):
 *            frame px = 200 * s * biboScale = 0.62 * rocketH = layout.biboH; her helmet top is at y 43, her ear tips at y 2
 *   nose     top of the whole rocket incl. seated Bibo (her ears); bodyTop = y of the rocket's own top (the nose-cone tuft)
 *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */
(function (BC) {
  'use strict';
  BC.BIBO_POINTS = { waist: [100, 188], box: [26, 2, 178, 196], head: [106, 90], hatTop: [98, 43],
    stand: { feet: [150, 290], box: [84, 14, 230, 292] } };
  BC.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 163], nose: [80, 2], bodyTop: 50, com: [80, 196],
    rim: 146, w: 110, biboScale: 0.868 };
})(typeof window !== 'undefined' ? (window.BC = window.BC || {}) : (globalThis.BC = globalThis.BC || {}));
