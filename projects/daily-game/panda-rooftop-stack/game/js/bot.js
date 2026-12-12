/* Tofu's Cupcake Skyline — TCS.Bot: a player model for autoplay, playtests and pacing sims (DESIGN §5.3)
 *
 *   var bot = new TCS.Bot(world, { skill: 0.5, seed: 3 });
 *   each frame: bot.step(dt); world.update(dt);
 *
 * In phase 'swing' the bot first "looks" for a think time (0.3–0.8 s, shorter with skill). Then it
 * watches world.predictLanding() every frame like a child watching the drop guide: it estimates when
 * the predicted dx will cross its aim point (from the rate of change) and taps then, shifted by a
 * timing error τ ~ N(0, (1 − skill)·0.12 s) drawn once per crate (negative = taps early while dx approaches the
 * aim, positive = τ after a real crossing, i.e. a sign change of dx − aim; moving AWAY from the aim never fires).
 * Its aim point is the top crate's centre plus a small aim error (sd (1 − skill)·0.12·w) and it lets a chance pass with probability 0.55·(1 − skill) (halving each time); skilled bots
 * (≥ 0.6) also aim a little back against the tower's lean. skill 1 ≈ always perfect, 0.5 ≈ casual player.
 * Floating things: the bot never steers for cupcakes (it catches the ones on its path). A floating MAGNET near the
 * drop path is a low-priority target: with probability 0.35 + 0.5·skill it shifts its aim toward the magnet by up to
 * 0.3·(1 − 0.7·skill) box (a skilled player keeps the Perfect), never while a magnet charge is left. With charges the drop guide
 * (predictLanding) already includes the magnetic pull, so the bot aims at the plain centre (no lean correction) and
 * simply enjoys a wider Perfect window.
 * There is no darkness noise any more (DESIGN §1).
 */
(function (TCS) {
  'use strict';
  var M = Math;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = clamp(opts.skill === undefined ? 0.8 : +opts.skill, 0, 1);
    this.rng = new TCS.RNG(opts.seed === undefined ? 99 : opts.seed);
    this.stats = { drops: 0, thinks: 0, passes: 0, giveUps: 0, magnetAims: 0 };
    this._crate = null;
  }

  Bot.prototype.setSkill = function (s) { this.skill = clamp(+s, 0, 1); };

  Bot.prototype._plan = function (c) {
    var s = this.skill, w = this.world;
    this._crate = c;
    this._think = (0.8 - 0.5 * s) * this.rng.range(0.85, 1.15);
    this._tau = clamp(this.rng.gauss() * (1 - s) * 0.12, -0.3, 0.3);
    var aim = this.rng.gauss() * (1 - s) * 0.12 * c.w;
    var pl = w.predictLanding(), magnetic = !!(pl && pl.magnetic);
    // a magnetic box is pulled to the top centre anyway: aim there (an off-centre aim is unreachable inside the
    // magnet's reach, and chasing it would make the bot fire out in the steep fade band)
    if (magnetic) { this._aim = aim; this._hesitate = 0.55 * (1 - s); this._last = null; this._since = -1; this._watch = 0; this.stats.thinks++; return; }
    if (s >= 0.6) {                                 // lean back against the tower's drift
      var l = w.tower.list, n = l.length;
      if (n >= 2) {
        var m = 0, sx = 0;
        for (var i = 0; i < n; i++) { var mi = l[i].w * l[i].h; m += mi; sx += mi * l[i].x; }
        aim += clamp(-(l[n - 1].x - sx / m) * 0.8 * (s - 0.4), -0.25 * c.w, 0.25 * c.w);
      }
    }
    // low priority: a floating magnet close to the drop path (it is caught on the way down if the box passes it)
    var ml = w.magnetList || [], mag = w.magnet;
    if (mag && mag.charges === 0 && this.rng.chance(0.35 + 0.5 * s)) {
      for (var k = 0; k < ml.length; k++) {
        var m = ml[k], off = m.x - w.tower.topX;
        if (m.state !== 'float' || M.abs(off) > 0.9 * c.w) continue;
        var cap = 0.3 * (1 - 0.7 * s) * c.w;        // a skilled player won't give up a Perfect for it
        aim += clamp(0.6 * off, -cap, cap);
        this.stats.magnetAims++;
        break;
      }
    }
    this._aim = aim;
    this._hesitate = 0.55 * (1 - s);
    this._last = null; this._since = -1;
    this._watch = 0;
    this.stats.thinks++;
  };

  Bot.prototype.step = function (dt) {
    var w = this.world;
    if (w.phase !== 'swing' || !w.held) { this._crate = null; return; }
    if (this._crate !== w.held) this._plan(w.held);
    if (this._think > 0) { this._think -= dt; this._last = null; this._since = -1; return; }
    var p = w.predictLanding();
    if (!p) return;
    this._watch += dt;
    var e = p.dx - this._aim;
    if (this._last !== null && dt > 0) {
      var rate = (e - this._last) / dt;
      // a real crossing = the sign of e changed since the last frame (time since then ≈ e / rate)
      if ((e > 0) !== (this._last > 0) && M.abs(rate) > 1) this._since = M.max(0, e / rate);
      else if (this._since >= 0) this._since += dt;
      var tz = -e / rate;                           // time until the aim point is crossed (only meaningful when approaching)
      var early = this._tau < 0 && M.abs(rate) > 1 && tz >= 0 && tz + this._tau < dt * 0.5;
      var onTime = this._since >= 0 && this._since + dt * 0.5 >= this._tau && this._since <= M.max(0, this._tau) + 0.06 + dt;
      if (early || onTime) {
        // a casual player often lets a chance pass and waits for the next swing (pacing realism)
        if (this._hesitate && this.rng.chance(this._hesitate)) { this._hesitate *= 0.5; this.stats.passes++; this._last = null; this._since = -1; return; }
        this._fire(); return;
      }
      if (this._since > M.max(0, this._tau) + 0.06 + dt) this._since = -1;   // that chance is gone
    }
    this._last = e;
    if (this._watch > 7) { this.stats.giveUps++; this._fire(); }   // never stall the game
  };

  Bot.prototype._fire = function () {
    if (this.world.drop()) this.stats.drops++;
    this._crate = null; this._last = null;
  };

  TCS.Bot = Bot;
})(window.TCS = window.TCS || {});
