/* Coco's Coconut Rocket - CR.COCO_POINTS + CR.ROCKET_POINTS (written by tools/art_coco.py; do not edit by hand).
 * COCO_POINTS: points in Coco's frames (CR.BOBO_POINTS is an alias: the world/render code keeps that name).
 *   waist    anchor of the 200x200 ride frames (characters/coco_ride_*.svg) = where it goes on ROCKET_POINTS.seat
 *   box      hit box [x0, y0, x1, y1] of the ride frames (hat to the rim, shell to the snout)
 *   head     head centre in the ride frames; hatTop = top of the tricorne (ride frames)
 *   stand    the 300x300 standing frames (coco_stand / coco_dance / coco_title): feet anchor + hit box
 * ROCKET_POINTS: points in the rocket's 160x280 viewBox (rocket_back.svg / rocket_front.svg, nose UP).
 *   nozzle   anchor = nozzle bottom (the flame's top-centre (30,0) goes here)
 *   seat     where Coco's waist anchor sits; draw: back -> Coco frame -> front, all with the same rotation
 *   boboScale  draw the 200x200 ride frame at boboScale x the rocket's px scale (s = rocketH / 280):
 *            frame px = 200 * s * boboScale = 0.62 * rocketH = layout.boboH
 *   nose     top of the whole rocket incl. seated Coco (her hat); bodyTop = y of the rocket's own top (windshield tip)
 *   rim      y of the cockpit rim line; com = centre of mass (rotate about it in flight); w = width incl. fins */
(function (CR) {
  'use strict';
  CR.COCO_POINTS = { waist: [100, 188], box: [24, 6, 182, 196], head: [108, 88], hatTop: [106, 10],
    stand: { feet: [150, 290], box: [72, 16, 236, 292] } };
  CR.BOBO_POINTS = CR.COCO_POINTS;
  CR.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 163], nose: [80, 8], bodyTop: 106, com: [80, 196],
    rim: 146, w: 116, boboScale: 0.868 };
})(typeof window !== 'undefined' ? (window.CR = window.CR || {}) : (globalThis.CR = globalThis.CR || {}));
