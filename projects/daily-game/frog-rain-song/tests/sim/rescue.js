// does the aimed rescue boing (the unit-test scenario) land, per seed and config?
const PRS = require('./load')(['rng.js', 'world.js']);
const cfgs = { base: {}, s235: { scrollSpeed: 235 }, z05: { zoneSpeedStep: 0.05 }, lift: { gustLift: 0.15 }, all: { scrollSpeed: 235, zoneSpeedStep: 0.05, gustLift: 0.15, notesPerHeart: 60 }, s240: { scrollSpeed: 240 }, s230: { scrollSpeed: 230 } };
for (const k in cfgs) {
  let miss = [];
  for (let seed = 1; seed <= 200; seed++) for (const delay of [0.3, 0.9]) {
    const w = new PRS.World({ seed, difficulty: 'normal', config: cfgs[k] });
    w.hop(); for (let i = 0; i < Math.round(delay * 120); i++) w.update(1 / 120); w.drainEvents();
    Object.assign(w.frog, { onGround: false, plat: -1, y: 470, prevY: 470, vy: 400, airHops: 2 });
    for (let i = 0; i < 10; i++) w.update(1 / 120);
    Object.assign(w.frog, { y: 480, prevY: 480, vy: 400, vx: 0 });
    for (let i = 0; i < 10; i++) w.update(1 / 120);
    w.drainEvents(); let land = 0, spl = 0;
    for (let i = 0; i < 300; i++) { w.update(1 / 120); for (const e of w.drainEvents()) { if (e.type === 'land') land++; if (e.type === 'splash') spl++; } }
    if (!(land >= 1 && spl === 0)) miss.push(seed + '@' + delay);
  }
  console.log(k.padEnd(5), 'misses', miss.length, '/400', miss.slice(0, 12).join(' '));
}
