/* Bonbon's Candy Chime Tower — BCC.Bot: a player model for autoplay, playtests and pacing sims (DESIGN §6.3)
 *
 *   var bot = new BCC.Bot(world, { skill: 0.5, seed: 3 });
 *   each frame: bot.step(dt); world.update(dt);
 *
 * In phase 'swing' the bot first "looks" for a think time (0.3–0.8 s, shorter with skill). Then it
 * watches world.predictLanding() every frame like a child watching the drop guide: it estimates when
 * the predicted dx will cross its aim point (from the rate of change) and taps then, shifted by a
 * timing error τ ~ N(0, (1 − skill)·0.12 s) drawn once per block (negative = taps early while dx approaches the
 * aim, positive = τ after a real crossing, i.e. a sign change of dx − aim; moving AWAY from the aim never fires).
 * Its aim point is the top block's centre plus a small aim error (sd (1 − skill)·0.12·w) and it lets a chance pass
 * with probability 0.55·(1 − skill) (halving each time); skilled bots (≥ 0.6) also aim a little back against the
 * tower's lean. skill 1 ≈ always perfect, 0.5 ≈ casual player.
 *
 * Floating things (priorities: never miss > golden note > Perfect > notes):
 *  - GOLDEN NOTE: with probability 0.3 + 0.6·skill per block the bot "goes for it": while it waits (up to
 *    1 s + (0.3 + 0.6·skill) swing periods) it taps as soon as predictLanding() says the drop would catch it AND land safely
 *    (|dx| ≤ 0.3·top width: a stay with room to spare, never a miss). Its finger is late by a reaction error
 *    |N(0, (1 − skill)·0.09 s)|, so a slow player sometimes just misses the loop. After the patience it plays normally.
 *  - NOTES: with probability 0.2 + 0.4·skill it takes an early tap when the drop is a Perfect AND catches a note.
 */
(function (BCC) {
  'use strict';
  var M = Math;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = clamp(opts.skill === undefined ? 0.8 : +opts.skill, 0, 1);
    this.rng = new BCC.RNG(opts.seed === undefined ? 99 : opts.seed);
    this.stats = { drops: 0, thinks: 0, passes: 0, giveUps: 0, goldHunts: 0, goldTaps: 0, noteTaps: 0 };
    this._crate = null;
    this._pend = -1;
  }

  Bot.prototype.setSkill = function (s) { this.skill = clamp(+s, 0, 1); };

  Bot.prototype._plan = function (c) {
    var s = this.skill, w = this.world;
    this._crate = c;
    this._think = (0.8 - 0.5 * s) * this.rng.range(0.85, 1.15);
    this._tau = clamp(this.rng.gauss() * (1 - s) * 0.12, -0.3, 0.3);
    var aim = this.rng.gauss() * (1 - s) * 0.12 * c.w;
    if (s >= 0.6) {                                 // lean back against the tower's drift
      var l = w.tower.list, n = l.length;
      if (n >= 2) {
        var m = 0, sx = 0;
        for (var i = 0; i < n; i++) { var mi = l[i].w * l[i].h; m += mi; sx += mi * l[i].x; }
        aim += clamp(-(l[n - 1].x - sx / m) * 0.8 * (s - 0.4), -0.25 * c.w, 0.25 * c.w);
      }
    }
    this._aim = aim;
    this._hesitate = 0.55 * (1 - s);
    this._goldWant = this.rng.chance(0.3 + 0.6 * s);
    this._goldPatience = 1 + (0.3 + 0.6 * s) * 2 * M.PI / w.planet.swingW;   // up to ≈ one swing (Easy swings slowly)
    this._goldReact = M.abs(this.rng.gauss()) * (1 - s) * 0.09;
    this._noteWant = this.rng.chance(0.2 + 0.4 * s);
    this._hunting = false;
    this._pend = -1;
    this._last = null; this._since = -1;
    this._watch = 0;
    this.stats.thinks++;
  };

  Bot.prototype._goldFloating = function () {
    var gl = this.world.goldList || [];
    for (var i = 0; i < gl.length; i++) if (gl[i].state === 'float') return true;
    return false;
  };

  Bot.prototype.step = function (dt) {
    var w = this.world;
    if (w.phase !== 'swing' || !w.held) { this._crate = null; this._pend = -1; return; }
    if (this._crate !== w.held) this._plan(w.held);
    if (this._think > 0) { this._think -= dt; this._last = null; this._since = -1; return; }
    // a committed golden-note tap: the finger lands after the reaction time, whatever the swing does meanwhile
    if (this._pend >= 0) { this._pend -= dt; if (this._pend < 0) { this.stats.goldTaps++; this._fire(); } return; }
    var p = w.predictLanding();
    if (!p) return;
    this._watch += dt;
    // golden note first (never at the cost of a miss)
    var hunt = this._goldWant && this._watch < this._goldPatience && this._goldFloating();
    if (hunt && !this._hunting) { this._hunting = true; this.stats.goldHunts++; }
    if (hunt) {
      if (p.gold && p.ok && M.abs(p.dx) <= 0.3 * p.topW) {
        if (this._goldReact <= dt * 0.5) { this.stats.goldTaps++; this._fire(); }
        else this._pend = this._goldReact;
      }
      this._last = null; this._since = -1;   // while hunting it does not take the plain Perfect
      return;
    }
    // notes: a Perfect that also grabs a note is worth an early tap
    if (this._noteWant && p.perfect && p.notes > 0) { this.stats.noteTaps++; this._fire(); return; }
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
    if (this._watch > 7 + this._goldPatience) { this.stats.giveUps++; this._fire(); }   // never stall the game
  };

  Bot.prototype._fire = function () {
    if (this.world.drop()) this.stats.drops++;
    this._crate = null; this._last = null; this._pend = -1;
  };

  BCC.Bot = Bot;
})(window.BCC = window.BCC || {});
