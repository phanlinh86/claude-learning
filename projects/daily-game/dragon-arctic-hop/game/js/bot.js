/* Ember's Aurora Hop — EAH.Bot autopilot (high-speed playtests + the title-screen demo)
 *
 *   const bot = new EAH.Bot(world, { skill: 0..1, seed, startDelay });
 *   bot.step(dt);   // call each frame BEFORE world.update(dt); may call world.hop()
 *   bot.stats       // { hops, doubles, starts, lapses, decisions, time }
 *
 * Strategy: every frame while Ember stands on a platform it asks the world to simulate "hop now"
 * (w.simulate: the world's own integrator, calm air, the real gravity / hopV, platforms shifted by the scroll).
 * It hops when the landing is on a platform ahead with a margin and the landing point has reached the
 * near-centre of that platform (or the edge is close, or a note lies on the arc). In the air (walked off,
 * or a bad hop) it simulates "no tap" and, if that ends in a splash, "double hop (wing flap) now".
 * Plays fair: at skill < 1 it only reacts to platforms it can SEE, i.e. whose left edge is within
 * world.day.vis ahead of Ember (at night that is her warm glow). Skill 1 sees everything.
 * Lower skill: a reaction delay, a sloppier landing preference, now-and-then lapses (a random early hop)
 * and a missed double-hop save.
 */
(function (EAH) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = opts.skill === undefined ? 1 : clamp(opts.skill, 0, 1);
    this.rng = new EAH.RNG(opts.seed !== undefined ? opts.seed : 99);
    this.startDelay = opts.startDelay === undefined ? 0.6 : opts.startDelay;
    this.enabled = true;
    this.stats = { hops: 0, doubles: 0, starts: 0, lapses: 0, decisions: 0, time: 0 };
    this._s = { x: 0, y: 0, vx: 0, vy: 0, aimed: false };
    this.reset();
  }

  Bot.prototype.reset = function () {
    this._readyT = 0;
    this._pending = -1;       // s until a committed tap
    this._platId = -2;
    this._lapseAt = -1;       // s on this platform after which a lapse hop happens
    this._onT = 0;
    this._pref = -0.55;
    this._airPlan = 0;
  };

  Bot.prototype._tap = function () {
    var w = this.world, wasGround = w.frog.onGround || w.coyoteT > 0, ah = w.frog.airHops;
    if (w.hop()) {
      this.stats.hops++;
      if (!wasGround && ah < 2 && w.frog.airHops === 2) this.stats.doubles++;
      return true;
    }
    return false;
  };

  Bot.prototype._commit = function () {
    if (this._pending >= 0) return;
    var s = this.skill;
    this._pending = s >= 1 ? 0 : (1 - s) * this.rng.range(0.03, 0.22);
  };

  Bot.prototype.step = function (dt) {
    if (!this.enabled) return;
    var w = this.world, c = w.cfg, p = w.frog;
    dt = dt || 0;
    this.stats.time += dt;
    if (w.phase === 'ready') {
      this._readyT += dt;
      if (this._readyT >= this.startDelay) { this._readyT = 0; if (w.hop()) { this.stats.starts++; this.stats.hops++; } }
      return;
    }
    this._readyT = 0;
    if (w.phase !== 'playing') { this._pending = -1; return; }

    if (this._pending >= 0) {
      this._pending -= dt;
      if (this._pending <= 0) { this._pending = -1; this._tap(); }
      return;
    }
    if (p.rescue) return;

    var sk = this.skill, S = this._s;
    var visX = sk < 1 && w.day ? p.x + w.day.vis : undefined;   // what she can see (skill 1: everything)
    if (p.onGround) {
      var A = w.platById(p.plat);
      if (!A) return;
      if (A.id !== this._platId) {            // new platform: draw this platform's habits
        this._platId = A.id; this._onT = 0;
        this._pref = sk >= 1 ? -0.55 : -0.55 + this.rng.next() * 1.4 * (1 - sk);
        this._lapseAt = this.rng.next() < (1 - sk) * 0.25 ? this.rng.range(0, 0.5) : -1;
      }
      this._onT += dt;
      if (this._lapseAt >= 0 && this._onT >= this._lapseAt) { this._lapseAt = -1; this.stats.lapses++; this._commit(); return; }
      this.stats.decisions++;
      S.x = p.x; S.y = p.y; S.vx = 0; S.vy = -c.hopV; S.aimed = false;
      var r = w.simulate(S, { plats: true, exclude: A.id, notes: true, maxT: 3, visX: visX });
      var good = r && r.plat && r.plat.x > A.x && Math.abs(r.relPlat) <= r.plat.halfW - 8;
      var timeLeft = (A.x + A.halfW + c.footSlack - p.x) / Math.max(30, w.scrollSpeed);
      if (good) {
        var rel = r.relPlat / r.plat.halfW;
        if (rel >= this._pref || timeLeft < 0.07 || (r.notes > 0 && rel >= -0.6)) this._commit();
      }
      return;
    }
    // airborne
    if (p.airHops === 0 && w.coyoteT > 0) {
      S.x = p.x; S.y = p.y; S.vx = p.vx; S.vy = -c.hopV; S.aimed = p.aimed;
      var rc = w.simulate(S, { plats: true, maxT: 3, visX: visX });
      if (rc && rc.plat) { this._commit(); return; }
    }
    if (p.airHops < 2) {
      this._airPlan -= dt;
      if (this._airPlan > 0) return;
      this._airPlan = 1 / 30;
      S.x = p.x; S.y = p.y; S.vx = p.vx; S.vy = p.vy; S.aimed = p.aimed;
      var r0 = w.simulate(S, { plats: true, maxT: 3, visX: visX });
      if (r0 && r0.plat) return;               // will land: nothing to do
      S.x = p.x; S.y = p.y; S.vx = p.vx; S.vy = -c.hopV2; S.aimed = false;
      var r2 = w.simulate(S, { plats: true, maxT: 3, visX: visX });
      if (r2 && r2.plat && Math.abs(r2.relPlat) <= r2.plat.halfW) {
        if (sk >= 1 || this.rng.next() < 0.35 + 0.65 * sk) this._commit();
        else this._airPlan = 0.25;
      }
    }
  };

  EAH.Bot = Bot;
})(window.EAH = window.EAH || {});
