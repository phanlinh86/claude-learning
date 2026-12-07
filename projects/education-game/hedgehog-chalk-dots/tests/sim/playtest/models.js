// Tobi's Chalk Dots — extra child models for the high-speed playtest (report-only; game code is never edited).
// Built on tests/sim/lib.js (Kid / Finger / profiles). All coordinates are LOGICAL px (short side 720) — a finger offset given
// in CSS px is converted with `cssK` = 720 / the device's short side in CSS px (iPhone 393, iPad 768 / 820).
//   high       taps the dot 30–60 CSS px ABOVE its centre (the finger covers the dot, the child aims at its top / "drops high")
//   sloppy     draws ≈ every connection with curved, wandering strokes (a bulge of 40–120 px, a slow wander ± 25 px)
//   wrongstart always DRAWS and always starts on the wrong dot: reverse (from the asked dot back to the pen), from a done /
//              decoy dot to the asked dot, or from the asked dot on to the next one (seq) / off into the board (pick)
//   decoyfirst taps every decoy of the step on purpose before the right dot (seq: the number after the asked one first)
'use strict';
const L = require('../lib');
const TC = L.TC;

function quadPts(a, b, bulge, wander, ph, n) {
  const dx = b.x - a.x, dy = b.y - a.y, D = Math.hypot(dx, dy) || 1, nx = -dy / D, ny = dx / D;
  const cx = (a.x + b.x) / 2 + nx * bulge, cy = (a.y + b.y) / 2 + ny * bulge, out = [];
  for (let i = 1; i <= n; i++) {
    const u = i / n, m = 1 - u;
    let x = m * m * a.x + 2 * m * u * cx + u * u * b.x, y = m * m * a.y + 2 * m * u * cy + u * u * b.y;
    if (i < n) { const w = wander * Math.sin(ph + u * 7.5) * Math.sin(Math.PI * u); x += nx * w; y += ny * w; }   // the end stays on the dot
    out.push({ x, y });
  }
  return out;
}

class High extends L.Kid {
  constructor(w, prof, seed, cssK) { super(w, prof, seed); this.cssK = cssK || 1; this.stats.highMiss = 0; }
  jit(pt) { const j = this.p.jitter * 0.5; return { x: pt.x + this.r.float(-j, j), y: pt.y - this.r.float(30, 60) * this.cssK }; }
}

class Sloppy extends L.Kid {
  doStroke(c) {
    const w = this.w, r = this.r, p = this.p, pen = w.penScreen();
    if (!pen) return false;
    const ids = [c.id];
    if (c.right && w.cur.mode === 'seq' && r.chance(p.pChain)) {
      const more = r.int(1, 2);
      for (let k = 1; k <= more && w.step + k < w.cur.steps.length; k++) ids.push(w.cur.steps[w.step + k].target);
    }
    let a = { x: pen.x + r.float(-10, 10), y: pen.y + r.float(-10, 10) };
    const pts = [a];
    for (const id of ids) {
      const b = this.jit(w.dotScreen(id));
      const bulge = r.float(40, 120) * (r.chance(0.5) ? 1 : -1);
      pts.push(...quadPts(a, b, bulge, r.float(0, 25), r.float(0, 6.28), 14));
      a = b;
    }
    const early = r.chance(p.pLift) ? r.float(80, 160) : 0;
    if (early) this.stats.lifts++;
    this.stats.strokes++;
    this._intent = c;
    this.f.stroke(pts, this.rf(p.drawSpeed), r.float(0, 6), early, r);
    return true;
  }
}

class WrongStart extends L.Kid {
  constructor(w, prof, seed) { super(w, prof, seed); this.stats.kinds = { reverse: 0, fromOther: 0, onward: 0 }; this.p.pDraw = 1; this.p.pPoke = 0; }
  doStroke(c) {
    const w = this.w, r = this.r;
    const tgt = w.dotScreen(c.id), pen = w.penScreen();
    if (!pen) return false;
    const kind = r.pick(['reverse', 'fromOther', 'onward']);
    let from, to;
    if (kind === 'reverse') { from = tgt; to = pen; }
    else if (kind === 'fromOther') {
      const others = w.dots.filter(d => d.id !== w.pen && d.id !== c.id && d.pop > 0.3 && d.state !== 'gone' && d.state !== 'future');
      from = others.length ? w.dotScreen(r.pick(others).id) : { x: tgt.x + 140, y: tgt.y };
      to = tgt;
    } else {
      from = tgt;
      const nxt = w.cur.mode === 'seq' && w.step + 1 < w.cur.steps.length ? w.dotScreen(w.cur.steps[w.step + 1].target) : null;
      to = nxt || { x: tgt.x + r.float(-160, 160), y: tgt.y + r.float(-120, 120) };
    }
    this.stats.kinds[kind]++;
    this.stats.strokes++;
    this._intent = c;
    this.f.stroke([this.jit(from), this.jit(to)], this.rf(this.p.drawSpeed), r.float(0, this.p.drawWob), 0, r);
    return true;
  }
  step(dt) {   // as Kid, but every action is a drawing
    const w = this.w;
    if (w.state === 'talk') { this.f.cancel(); return this.talk(dt); }
    this.talkT = -1;
    if (w.state !== 'round') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    this._intent = null;
    if (!w.interactive) return;
    if (this.t < 0) this.t = this.rf(this.p.between);
    this.t -= dt; if (this.t > 0) return;
    const c = this.aim();
    this.t = w.cur.mode === 'seq' ? this.rf(this.p.seqGap) : this.rf(this.p.between);
    if (c && c.id !== undefined) this.doStroke(c);
  }
}

class DecoyFirst extends L.Kid {
  constructor(w, prof, seed) { super(w, prof, seed); this.tried = {}; }
  aim() {
    const w = this.w, a = w.answer();
    if (!a) return null;
    const k = w.level + ':' + w.round + ':' + w.step;
    const done = this.tried[k] || (this.tried[k] = []);
    let wrong;
    if (w.cur.mode === 'seq') {
      const n = w.step + 1 < w.cur.steps.length ? w.cur.steps[w.step + 1].target : -1;
      wrong = n >= 0 ? [n] : [];
    } else wrong = w.stepInfo.decoys.filter(id => w.dots[id].state === 'decoy');
    const left = wrong.filter(id => done.indexOf(id) < 0);
    if (left.length) { done.push(left[0]); return { id: left[0], right: false }; }
    return { id: a.dot, right: true };
  }
}

/** name, world, age, seed, cssK → a model with step(dt) / onEvent(e) / stats */
function makeModel(name, w, age, seed, cssK) {
  const prof = L.typicalProfile(age);
  if (name === 'high') return new High(w, Object.assign(prof, { pDraw: 0.1, pPoke: 0.02 }), seed, cssK);
  if (name === 'sloppy') return new Sloppy(w, Object.assign(prof, { pDraw: 0.95, pChain: 0.6, pLift: 0.08 }), seed);
  if (name === 'wrongstart') return new WrongStart(w, prof, seed);
  if (name === 'decoyfirst') return new DecoyFirst(w, Object.assign(prof, { skill: 1, followHint: 1, pPoke: 0, pDraw: 0.2 }), seed);
  return L.makeModel(name, w, age, seed);
}
module.exports = { makeModel, quadPts };
