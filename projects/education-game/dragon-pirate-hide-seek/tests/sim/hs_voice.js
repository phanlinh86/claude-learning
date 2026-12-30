#!/usr/bin/env node
// Kai's Pirate Island Hide & Seek — SPEECH QUEUE playtest (report-only; never edits game/js).
//   node tests/sim/hs_voice.js [--n 60] [--ages 3,4,5,6,7] [--models typical,slow3,spammer,kaiSand] [--config '{…}'] [--rate 12.5]
// Emulates main.js onEvent → speak() with the REAL i18n text (game/js/i18n.js, sayFound / sayWrong / talkWrong …) and the
// voice.js queue rules (interrupt = flush + cancel; MAXQ 2 dropping the oldest non-priority; non-priority lines older than
// 5 s are dropped as stale; speakPrompt protects the prompt for 300 + 72·chars ms from canInterrupt lines; 50 ms kick after
// an interrupt). A line lasts 0.25 s + chars / RATE s (RATE ≈ 12.5 chars/s ≈ iOS TTS at rate 0.9).
// Reports per line kind: said, finished, CUT (interrupted after it started), DROPPED (never started) — and lines / min,
// share of time Kai is speaking, longest silence while the child can tap, latency of the prompt (ask → prompt starts).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const L = require('./lib');
const HR = require('./hs_rules');
const PK = L.PK;
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'i18n.js'), 'utf8'), { filename: 'i18n.js' });
const I = PK.I18N;
// --i18n '{"countNum.3":{"en":["…"]}}' replaces a key's text (per language: string or array of variants) in the sim only;
// --gather0 quiet → main.js would not speak the gather line on a chapter's first round (the chapter + weather lines just played).
const I18N_OVR = JSON.parse((process.argv.includes('--i18n') ? process.argv[process.argv.indexOf('--i18n') + 1] : '') || '{}');
if (Object.keys(I18N_OVR).length) {
  const t0 = I.t;
  I.t = function (lang, key, params, rng) {
    const o = I18N_OVR[key] && I18N_OVR[key][lang === 'vi' ? 'vi' : 'en'];
    if (o != null) { const a = Array.isArray(o) ? o : [o]; return a[rng ? Math.floor(rng.next() * a.length) : 0]; }
    return t0.apply(this, arguments);
  };
}
const GATHER0 = process.argv.includes('--gather0') ? process.argv[process.argv.indexOf('--gather0') + 1] : '';
require('./patches').apply(PK, (process.argv.includes('--patch') ? process.argv[process.argv.indexOf('--patch') + 1] : ''));

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 60), config = JSON.parse(get('config', '{}')), RATE = +get('rate', 12.5), TAG = get('tag', 'base');
const MODELS = get('models', 'typical,slow3,bot0.8,spammer,kaiSand').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS);
const dur = s => 0.25 + s.length / RATE;

class Q {   // voice.js queue on the world clock
  constructor(S) { this.S = S; this.q = []; this.cur = null; this.kickAt = null; this.promptUntil = -1; }
  stat(kind, k) { const o = this.S.kinds[kind] || (this.S.kinds[kind] = { said: 0, done: 0, cut: 0, drop: 0, stale: 0 }); o[k]++; }
  by(kind, how, who) { const k = kind + ' ' + how + ' by ' + who; this.S.by[k] = (this.S.by[k] || 0) + 1; }
  say(t, kind, text, o) {
    o = o || {}; if (!text) return;
    this.stat(kind, 'said');
    const it = { kind, text, t, pri: !!o.priority };
    if (o.interrupt) {
      for (const x of this.q) { this.stat(x.kind, 'drop'); this.by(x.kind, 'drop', kind); } this.q = [];
      if (this.cur) { this.stat(this.cur.kind, 'cut'); this.by(this.cur.kind, 'cut', kind); this.S.cutEx[this.cur.kind] = this.S.cutEx[this.cur.kind] || this.cur.text + '  ⟵ by ' + kind; this.cur = null; }
      this.q.push(it); this.kickAt = t + 0.05; return;
    }
    this.q.push(it);
    while (this.q.length > 2) { let i = this.q.findIndex((x, j) => j < this.q.length - 1 && !x.pri); if (i < 0) i = 0; this.stat(this.q.splice(i, 1)[0].kind, 'drop'); }
    if (!this.cur && this.kickAt == null) this.kickAt = t;
  }
  tick(t) {
    if (this.cur && t >= this.cur.end) { this.stat(this.cur.kind, 'done'); this.S.speakT += this.cur.end - this.cur.start; this.cur = null; if (this.kickAt == null) this.kickAt = t; }
    if (!this.cur && this.kickAt != null && t >= this.kickAt) {
      this.kickAt = null;
      while (this.q.length) {
        const it = this.q.shift();
        if (!it.pri && t - it.t > 5) { this.stat(it.kind, 'stale'); continue; }
        it.start = t; it.end = t + dur(it.text); this.cur = it;
        if (it.kind === 'prompt' && it.askT != null) this.S.promptLat.push(t - it.askT);
        break;
      }
    }
  }
  speaking() { return !!this.cur; }
}

function runOne(o) {
  const vp = L.VIEWPORTS[o.vp];
  const w = new PK.World({ seed: o.seed, age: o.age, lang: o.lang, config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  const d = HR.makeModel(o.model, w, o.age, o.seed + 1);
  const S = { kinds: {}, by: {}, cutEx: {}, speakT: 0, promptLat: [], lines: 0, silentMax: 0, time: 0, done: false, paused: false };
  const V = new Q(S), lang = o.lang, rng = new PK.RNG(o.seed + 3), T = (k, p) => I.t(lang, k, p || null, rng);
  let lastAsk = null, lastPrompt = '', surpriseLine = '', lastRound = null, idleSaid = 0, lastWrong = -9, lastGrab = -9, silentT0 = 0;
  const speakPrompt = (t, txt, op) => { V.promptUntil = t + 0.3 + 0.072 * txt.length; V.say(t, 'prompt', txt, op); const it = V.q[V.q.length - 1]; if (it && it.kind === 'prompt') it.askT = t; };
  const canI = t => t > V.promptUntil;
  const ev2 = e => Object.assign({ topic: w.topic }, lastAsk ? { promptKey: lastAsk.promptKey, params: lastAsk.params } : {}, e);
  w.newSession();
  const dt = 1 / 30;
  let t = 0;
  while (w.state !== 'sessionDone' && t < 1500) {
    d.step(dt); w.update(dt); t += dt;
    const now = w.time;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'level': V.say(now, 'chapter', T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true }); V.say(now, 'weather', T('weather.' + e.level)); break;
        case 'round': lastRound = e; idleSaid = 0; if (e.surprise) surpriseLine = T('surprise.' + e.surprise); break;
        case 'gather': if (GATHER0 === 'quiet' && w.round % 4 === 0) break; V.say(now, 'gather', T('gather'), { interrupt: canI(now) }); break;
        case 'countNum': V.say(now, 'count', T('countNum.' + e.n), { interrupt: true }); break;
        case 'ask': {
          lastAsk = e; idleSaid = 0; lastPrompt = T(e.promptKey, e.params || {});
          speakPrompt(now, lastPrompt, { priority: true });
          if (surpriseLine && lastRound && lastRound.surprise === 'critter') { V.say(now, 'surprise', surpriseLine); surpriseLine = ''; }
          break;
        }
        case 'found': V.promptUntil = -1; V.say(now, 'found', I.sayFound(lang, ev2(e), rng) || T('praise'), { interrupt: true }); break;
        case 'wrong': if (now - lastWrong > 1.5) { lastWrong = now; V.say(now, 'wrong', I.sayWrong(lang, ev2(e), rng), { interrupt: canI(now) }); } break;
        case 'hint': if (!e.idle) V.say(now, 'hint', T('hint')); break;
        case 'idle': if (++idleSaid <= 4) V.say(now, 'idle', T('idle') + ' ' + lastPrompt); else if (idleSaid >= 5) { S.paused = true; } break;
        case 'empty': if (now - lastGrab > 1.5) { lastGrab = now; V.say(now, 'empty', I.sayEmpty(lang, ev2(e), rng), { interrupt: canI(now) }); } break;
        case 'pokePip': if (lastAsk && w.state === 'round') { V.promptUntil = -1; speakPrompt(now, lastPrompt, { interrupt: true }); } break;
        case 'swap': if (surpriseLine) { V.say(now, 'surprise', surpriseLine, { interrupt: true }); surpriseLine = ''; } break;
        case 'critter': if (surpriseLine) { V.say(now, 'surprise', surpriseLine); surpriseLine = ''; } break;
        case 'critterTap': V.say(now, 'critterTap', T('critter.tap'), { interrupt: canI(now) }); break;
        case 'roundDone': V.say(now, 'party', T('party')); break;
        case 'talk': { const tk = e.talk || w.talk; if (tk) { const q = T(tk.promptKey, tk.params || {}); V.promptUntil = now + 0.3 + 0.072 * q.length; V.say(now, 'talkIntro', T('talk.intro') + ' ' + q, { priority: true }); } break; }
        case 'talkAsk': { const tk = e.talk || w.talk; if (tk && e.n <= 3) V.say(now, 'talkReask', T(tk.promptKey, tk.params || {}), { priority: true }); if (e.n >= 4) S.paused = true; break; }
        case 'talkResult': {
          const ans = (w.talk && w.talk.choices.find(c => c.id === e.answerId)) || {};
          V.say(now, e.correct ? 'talkRight' : 'talkWrong', e.correct ? T('talk.right') : I.talkWrong(lang, ans.kind, ans.value), { interrupt: true }); break;
        }
        case 'sessionDone': V.say(now, 'done', T('session.done', { stars: e.stars || 0 }), { interrupt: true }); break;
      }
    }
    V.tick(now);
    const canTap = w.state === 'round' && w.phase === 'ask';
    if (V.speaking() || !canTap) silentT0 = now; else S.silentMax = Math.max(S.silentMax, now - silentT0);
    if (S.paused) break;
  }
  S.done = w.state === 'sessionDone'; S.time = w.time;
  return S;
}

module.exports = { runOne };
if (require.main === module) {
  const t0 = Date.now();
  let md = `## Speech queue playtest "${TAG}" — real i18n text, voice.js queue rules, ${RATE} chars/s${Object.keys(config).length ? ' · config ' + JSON.stringify(config) : ''}\n\n`;
  md += '| age | model | sessions | lines said / min | Kai speaking % of time | prompt start latency mean / p90 (s) | longest silence while child can tap (s, p90) | cut % (all) | dropped+stale % (all) | worst kinds (cut / dropped %) |\n|---|---|---|---|---|---|---|---|---|---|\n';
  const allK = {}, cutEx = {}, BY = {};
  for (const age of AGES) for (const model of MODELS) {
    const A = [];
    for (let k = 0; k < N; k++) A.push(runOne({ age, model, seed: 31000 + k * 53 + age * 7, lang: k % 2 ? 'vi' : 'en', vp: VPS[k % VPS.length], config }));
    const K = {};
    for (const s of A) { for (const [k, v] of Object.entries(s.kinds)) { const o = K[k] || (K[k] = { said: 0, done: 0, cut: 0, drop: 0, stale: 0 }); for (const f in v) o[f] += v[f]; const a = allK[k] || (allK[k] = { said: 0, done: 0, cut: 0, drop: 0, stale: 0 }); for (const f in v) a[f] += v[f]; } Object.assign(cutEx, s.cutEx, cutEx); for (const [k, v] of Object.entries(s.by)) BY[k] = (BY[k] || 0) + v; }
    const said = Object.values(K).reduce((a, v) => a + v.said, 0), cut = Object.values(K).reduce((a, v) => a + v.cut, 0), drop = Object.values(K).reduce((a, v) => a + v.drop + v.stale, 0);
    const tm = A.reduce((a, s) => a + s.time, 0), lat = [].concat(...A.map(s => s.promptLat));
    const worst = Object.entries(K).filter(([, v]) => v.said >= 20).map(([k, v]) => [k, 100 * v.cut / v.said, 100 * (v.drop + v.stale) / v.said]).filter(x => x[1] + x[2] >= 10)
      .sort((a, b) => b[1] + b[2] - a[1] - a[2]).slice(0, 4).map(x => `${x[0]} ${x[1].toFixed(0)}/${x[2].toFixed(0)}`).join(', ') || '–';
    md += `| ${age} | ${model} | ${A.length} | ${(60 * said / tm).toFixed(1)} | ${(100 * A.reduce((a, s) => a + s.speakT, 0) / tm).toFixed(0)} | ${L.mean(lat).toFixed(2)} / ${L.pct(lat, 0.9).toFixed(2)} | ${L.pct(A.map(s => s.silentMax), 0.9).toFixed(0)} | ${(100 * cut / said).toFixed(1)} | ${(100 * drop / said).toFixed(1)} | ${worst} |\n`;
  }
  md += '\n### All sessions, per line kind\n\n| kind | said | finished % | cut % | dropped % | stale % |\n|---|---|---|---|---|---|\n';
  for (const [k, v] of Object.entries(allK).sort((a, b) => b[1].said - a[1].said)) md += `| ${k} | ${v.said} | ${(100 * v.done / v.said).toFixed(0)} | ${(100 * v.cut / v.said).toFixed(1)} | ${(100 * v.drop / v.said).toFixed(1)} | ${(100 * v.stale / v.said).toFixed(1)} |\n`;
  md += '\n### Who cuts / drops whom (top 14)\n\n' + Object.entries(BY).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `- ${k}: ${v}`).join('\n') + '\n';
  md += '\n### First cut example per kind\n\n' + Object.entries(cutEx).map(([k, x]) => `- **${k}**: ${x}`).join('\n') + '\n';
  md += `\n_${((Date.now() - t0) / 1000).toFixed(0)} s wall_\n`;
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'hs_voice_' + TAG + '.md'), md);
  console.log(md);
}
