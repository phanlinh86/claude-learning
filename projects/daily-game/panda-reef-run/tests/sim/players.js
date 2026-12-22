// Suki's Cupcake Reef — human-like player models for the high-speed playtest (tests/sim/playtest.js).
// Every model drives the world ONLY through world.move(dir) / world.jump(); it may *read* world state
// (that's its "eyes"), but each model limits what it perceives (look-ahead, nearest-only, lapses) and
// acts after a reaction delay, like a person would.
'use strict';

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/**
 * Perceiving player. Parameters:
 *  reaction [a,b] s   delay from seeing something to the finger moving (uniform in [a,b] per action)
 *  look s             how far ahead (time-to-reach) things are noticed
 *  nearestOnly        only the single nearest obstacle (any lane) is considered
 *  predictBall        predicts where a rolling ball will be (else uses its current x)
 *  lapse p            chance an obstacle is never noticed until it is within 0.45 s
 *  wrongSwipe p       chance a dodge swipe goes the wrong way
 *  jumpBias, jumpSd s jump timing error vs. the ideal moment (+ = late)
 *  randomJump /s      Poisson rate of "just because" jumps
 *  middlePull /s      rate of drifting back to the middle lane when nothing is in the way
 *  cakeChase p       chance to go for an cake run seen in an adjacent lane
 *  perceiveEvery s    how often the eyes refresh
 */
class Perceiver {
  constructor(world, rng, p) {
    this.w = world; this.r = rng; this.p = p;
    this.t = 0; this.nextLook = 0; this.chased = new Set(); this.queue = []; this.seen = {}; this.jumpPlanned = {}; this.jumps = [];
    this.intentLane = world.hero.lane; this.stats = { moves: 0, jumps: 0, wrong: 0, randomJumps: 0, lapses: 0 };
  }
  _react() { const [a, b] = this.p.reaction; return this.r.range(a, b); }
  _at(t, fn) { this.queue.push({ at: t, fn }); }

  _xAt(o, tReach) {
    if (o.kind !== 'ball' || !this.p.predictBall) return o.x;
    let x = o.x, vx = o.vx, b = o.bounces, t = tReach;
    if (!o.awake) { const v = Math.max(this.w.speed, 1); t = Math.max(0, t - Math.max(0, (o.z - v * o.wake) / v)); }
    for (let k = 0; k < 60 && t > 0; k++) { const dt = Math.min(t, 0.05); x += vx * dt; t -= dt; if (b < 1 && Math.abs(x) > 1.45 && (x > 0) === (vx > 0)) { vx = -vx * 0.9; b++; } }
    return x;
  }

  _perceive() {
    const w = this.w, v = Math.max(w.speed, 1), p = this.p, out = [];
    for (const o of w.objects) {
      if (o.kind === 'cake' || o.kind === 'magnet' || o.state !== 'live') continue;   // the magnet is a treat, not a danger
      const z = o.z;
      if (z < 0.2) continue;
      const tR = z / v;
      if (tR > p.look || z >= w.vis) continue;          // vis = 36 u (the draw distance) everywhere now
      if (this.seen[o.id] === undefined) {
        // darkLapse k: the lapse chance grows in dim light, × (1 + k·(1 − light)) (night light is 0.6 now)
        const lapse = this.r.chance(p.lapse * (1 + (p.darkLapse || 0) * (1 - w.light)));
        this.seen[o.id] = lapse; if (lapse) this.stats.lapses++;
      }
      if (this.seen[o.id] && tR > 0.45) continue;
      out.push({ o, z, tR, x: this._xAt(o, tR), tall: o.h > 1 });
    }
    out.sort((a, b) => a.z - b.z);
    // a kid sees the nearest *row* (everything at about the same distance), nothing behind it
    return p.nearestOnly && out.length ? out.filter(d => d.z <= out[0].z + 0.6) : out;
  }

  _laneCost(lane, ds, fromLane) {
    const n = Math.abs(lane - fromLane), arrive = n ? (this.p.reaction[0] + this.p.reaction[1]) / 2 + 0.15 * n : 0;
    let c = n * 1.5;
    for (const d of ds) {
      // a two-lane move crosses the middle lane: something tall there while crossing blocks it
      if (n === 2 && d.tall && Math.abs(d.x - (lane + fromLane) / 2) < 0.5 + d.o.w && d.tR > arrive - 0.45 && d.tR < arrive + 0.1) c += 1000;
      if (Math.abs(d.x - lane) >= 0.5 + d.o.w) continue;
      if (n && d.tR + 0.7 / Math.max(this.w.speed, 1) < this.p.reaction[0]) continue;   // fully behind me before I even start moving
      c += d.tall ? 100 + 20 / (0.2 + d.tR) : (d.tR < 0.5 ? 6 : 2);
    }
    return c;
  }

  _schedMove(dir, delay) {
    this._at(this.t + delay, () => { if (this.w.move(dir)) this.stats.moves++; });
  }

  step(dt) {
    const w = this.w, h = w.hero, p = this.p;
    this.t += dt;
    if (w.phase !== 'play') return;
    for (let i = 0; i < this.queue.length; i++) {
      const a = this.queue[i];
      if (a.at <= this.t) { a.fn(); this.queue.splice(i, 1); i--; }
    }
    for (let i = 0; i < this.jumps.length; i++) {
      const j = this.jumps[i], o = j.o, z = o.z;
      if (z < -1 || o.state === 'hit' || o.state === 'gone') { this.jumps.splice(i--, 1); continue; }
      if (this.t >= j.notBefore && z / Math.max(w.speed, 1) <= j.lead) { w.jump(); this.stats.jumps++; this.jumps.splice(i--, 1); }
    }
    if (p.randomJump && this.r.chance(p.randomJump * dt)) { this.stats.randomJumps++; this._at(this.t + 0.05, () => { w.jump(); this.stats.jumps++; }); }
    if (this.t < this.nextLook) return;
    this.nextLook = this.t + p.perceiveEvery;
    const ds = this._perceive(), v = Math.max(w.speed, 1);

    // --- lanes: dodge a tall thing in my (intended) lane
    const busy = this.queue.some(q => q.move);
    const lane = this.intentLane;
    const threat = ds.find(d => d.tall && Math.abs(d.x - lane) < 0.5 + d.o.w);
    if (threat && !busy) {
      let best = lane, bestC = 1e9;
      for (let l = -1; l <= 1; l++) {
        if (l === lane) continue;
        if (p.nearestOnly && Math.abs(l - lane) > 1) continue;          // a kid swipes once
        let c = this._laneCost(l, ds, lane) + (p.middleBias && l === 0 ? -0.5 : 0);
        if (c < bestC) { bestC = c; best = l; }
      }
      if (bestC >= this._laneCost(lane, ds, lane) - 0.5) best = lane;    // nowhere better right now: wait and look again
      let dir = Math.sign(best - lane), n = Math.abs(best - lane);
      if (n && p.wrongSwipe && this.r.chance(p.wrongSwipe)) { dir = -dir || (this.r.chance(0.5) ? 1 : -1); n = 1; this.stats.wrong++; }
      const delay = this._react();
      if (dir) for (let k = 0; k < n; k++) { const q = { at: this.t + delay + k * 0.12, fn: () => { if (p.missSwipe && this.r.chance(p.missSwipe)) { this.stats.missed = (this.stats.missed || 0) + 1; return; } if (w.move(dir)) this.stats.moves++; }, move: true }; this.queue.push(q); }
      this.intentLane = clamp(lane + dir * n, -1, 1);
    } else if (!threat && !busy) {
      // cakes / drift to the middle when nothing is coming
      // magnet-chaser: goes for every magnet it sees, in ANY lane (two swipes if needed), unless something tall is in the way
      if (p.magnetChase) {
        const mg = w.objects.find(o => o.kind === 'magnet' && o.state === 'live' && o.z > 0.5 && o.z / v < p.magnetChase && o.x !== lane && (!w.magnet || w.magnet.t < o.z / v));
        if (mg && !this.chased.has(mg) && this._laneCost(mg.x, ds, lane) < 50) {
          this.chased.add(mg);
          const dir = Math.sign(mg.x - lane), n = Math.abs(mg.x - lane), delay = this._react();
          for (let k = 0; k < n; k++) this.queue.push({ at: this.t + delay + k * 0.12, fn: () => { if (w.move(dir)) this.stats.moves++; }, move: true });
          this.intentLane = mg.x; this.stats.magChases = (this.stats.magChases || 0) + 1;
        }
      }
      if (p.cakeChase && !ds.some(d => d.tR < 1.2) && !this.queue.some(q => q.move)) {
        // the shiny magnet next door is chased like a cake run (a bit more eagerly); pulled cakes come by themselves
        const mg = w.objects.find(o => o.kind === 'magnet' && o.state === 'live' && o.z > 1 && o.z / v < p.look && Math.abs(o.x - lane) === 1);
        const sh = mg || w.objects.find(o => o.kind === 'cake' && o.state === 'live' && !o.arc && !o.pulled && o.z > 1 && o.z / v < p.look && Math.abs(o.x - lane) === 1);
        const key = sh && (sh.kind === 'magnet' ? sh : sh.grp);
        if (sh && !this.chased.has(key)) {
          const go = this.r.chance(sh.kind === 'magnet' ? Math.min(1, p.cakeChase * 1.5) : p.cakeChase); this.chased.add(key);
          // don't go into a lane with something tall soon
          if (go && !ds.some(d => d.tall && Math.abs(d.x - sh.x) < 0.8)) {
            const dir = Math.sign(sh.x - lane);
            this.queue.push({ at: this.t + this._react(), fn: () => { if (w.move(dir)) this.stats.moves++; }, move: true });
            this.intentLane = lane + dir; this.stats.chases = (this.stats.chases || 0) + 1;
          }
        }
      }
      if (p.middlePull && this.intentLane !== 0 && !ds.some(d => d.tR < 1.5) && this._laneCost(0, ds, this.intentLane) < 50 && this.r.chance(p.middlePull * p.perceiveEvery)) {
        const dir = -Math.sign(this.intentLane);
        this.queue.push({ at: this.t + this._react(), fn: () => { if (w.move(dir)) this.stats.moves++; }, move: true });
        this.intentLane = 0; this.stats.pulls = (this.stats.pulls || 0) + 1;
      }
    }
    // keep the belief in sync if the world clamped a move
    if (!this.queue.some(q => q.move)) this.intentLane = h.lane;

    // --- jumps: a low thing in my lane
    for (const d of ds) {
      if (d.tall || this.jumpPlanned[d.o.id]) continue;
      if (Math.abs(d.x - this.intentLane) >= 0.5 + d.o.w) continue;
      this.jumpPlanned[d.o.id] = true;
      // visual timing: take off about half an airtime before it (swim-hop airtime = 2·jumpV/g = 0.8 s), ± the player's timing
      // error, but never before the reaction delay has passed. Re-checked every frame against the real distance.
      const air = 2 * w.jumpV / w.g;
      let lead = (0.5 * air + 0.3 / v) - p.jumpBias - this.r.gauss() * p.jumpSd;
      // a young kid sometimes jumps far too early (lands on / before the log), a bit more often in the dim light
      if (p.earlyJump && this.r.chance(p.earlyJump[0] * (2 - w.light))) { lead += this.r.range(p.earlyJump[1], p.earlyJump[2]); this.stats.early = (this.stats.early || 0) + 1; }
      this.jumps.push({ o: d.o, notBefore: this.t + this._react(), lead });
    }
  }
}

const MODELS = {
  // a 5–6-year-old: slow, nearest thing only, sloppy jumps, likes the middle, sometimes swipes the wrong way
  kid: { reaction: [0.6, 0.9], look: 2.2, nearestOnly: true, predictBall: false, lapse: 0.08,
    wrongSwipe: 0.12, jumpBias: 0.08, jumpSd: 0.14, randomJump: 0.12, middlePull: 0.5, middleBias: true, cakeChase: 0.35, perceiveEvery: 0.15 },
  // a 5-year-old (harsher than `kid`): slower, later jumps, 10 % of swipes not recognised (too short / a tap), and
  // 10 % of jumps (×(2 − light): more at night) go 0.25–0.55 s too early
  kid5: { reaction: [0.65, 0.95], look: 2.0, nearestOnly: true, predictBall: false, lapse: 0.08,
    wrongSwipe: 0.10, missSwipe: 0.10, jumpBias: 0.12, jumpSd: 0.16, earlyJump: [0.1, 0.25, 0.55], randomJump: 0.15, middlePull: 0.5, middleBias: true, cakeChase: 0.35, perceiveEvery: 0.15 },
  // a 4-year-old: slowest, shortest look-ahead, lapses that grow in the dark (×1.68 at night), 12 % swipes not recognised,
  // early jumps (more at night) — the harshest model, a floor for "is the night fair for small kids?"
  kid4: { reaction: [0.7, 1.0], look: 1.8, nearestOnly: true, predictBall: false, lapse: 0.07, darkLapse: 1.0,
    wrongSwipe: 0.12, missSwipe: 0.12, jumpBias: 0.14, jumpSd: 0.18, earlyJump: [0.12, 0.25, 0.55], randomJump: 0.18, middlePull: 0.6, middleBias: true, cakeChase: 0.4, perceiveEvery: 0.15 },
  // a 5-year-old per the playtest brief: reactions 0.9–1.2 s, 15 % of swipes not recognised, 10 % wrong way,
  // jumps late on average with a wide spread and 12 % far too early
  kidSlow: { reaction: [0.9, 1.2], look: 2.4, nearestOnly: true, predictBall: false, lapse: 0.08,
    wrongSwipe: 0.10, missSwipe: 0.15, jumpBias: 0.12, jumpSd: 0.2, earlyJump: [0.12, 0.25, 0.55], randomJump: 0.15, middlePull: 0.5, middleBias: true, cakeChase: 0.35, perceiveEvery: 0.15 },
  // a casual adult who ALWAYS goes for the magnet it sees (≤ 3 s ahead, any lane), still dodging towers
  magChaser: { reaction: [0.3, 0.4], look: 2.0, nearestOnly: false, predictBall: true, lapse: 0.03,
    wrongSwipe: 0.01, jumpBias: 0.02, jumpSd: 0.06, randomJump: 0, middlePull: 0.15, middleBias: false, cakeChase: 0.7, perceiveEvery: 0.1, magnetChase: 3 },
  // a casual adult: quick-ish, sees 2 s ahead and all lanes, decent timing
  adult: { reaction: [0.3, 0.4], look: 2.0, nearestOnly: false, predictBall: true, lapse: 0.03,
    wrongSwipe: 0.01, jumpBias: 0.02, jumpSd: 0.06, randomJump: 0, middlePull: 0.15, middleBias: false, cakeChase: 0.7, perceiveEvery: 0.1 }
};

/** Make a player: returns { step(dt), stats }. kinds: kid, adult, jumpSpam, zigzag, zigJump, idleMid, idleSide,
 *  botAlwaysJump (bot lanes + jump every frame), botNeverJump (bot lanes, jump removed), bot */
function makePlayer(kind, world, SR, seed, opt) {
  opt = opt || {};
  const rng = new SR.RNG('player' + kind + seed);
  if (MODELS[kind]) return new Perceiver(world, rng, Object.assign({}, MODELS[kind], opt.params || {}));
  if (kind === 'bot') return new SR.Bot(world, { skill: opt.skill, seed: seed * 7 + 1 });
  if (kind === 'botAlwaysJump' || kind === 'botNeverJump') {
    const bot = new SR.Bot(world, { skill: opt.skill === undefined ? 0.9 : opt.skill, seed: seed * 7 + 1 });
    if (kind === 'botNeverJump') bot._checkJump = function () {};
    return { stats: bot.stats, step(dt) { bot.step(dt); if (kind === 'botAlwaysJump') world.jump(); } };
  }
  if (kind === 'spamRandom') {        // exploiter: a random swipe ~3 times a second + a jump every frame
    return { stats: {}, step(dt) { world.jump(); if (rng.chance(3 * dt)) world.move(rng.chance(0.5) ? 1 : -1); } };
  }
  let t = 0, nextZ = 0, dir = 1;
  const period = opt.period || 0.25;
  return {
    stats: {},
    step(dt) {
      t += dt;
      if (kind === 'idleSide' && t < 0.1) world.move(-1);
      if (kind === 'jumpSpam' || kind === 'zigJump') world.jump();
      if ((kind === 'zigzag' || kind === 'zigJump') && t >= nextZ) {
        nextZ = t + period;
        if (world.hero.lane === dir) dir = -dir;
        world.move(dir);
      }
    }
  };
}

module.exports = { makePlayer, MODELS, Perceiver };
