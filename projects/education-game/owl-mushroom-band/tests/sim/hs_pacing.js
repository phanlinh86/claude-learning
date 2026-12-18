#!/usr/bin/env node
// Tutu's Mushroom Band — PACING + MOTION sanity at high speed (report-only; never edits game/js). Complements hs_playtest.js:
//   node tests/sim/hs_pacing.js [--n 200] [--ages 3,4] [--models typical,slow3] [--config '{…}'] [--proto '{…}'] [--jobs 2] [--tag x]
// Per model × age: rounds per chapter (how often the 4-dot chapter is cut to 3 / 2 rounds), chapter s p50 / p90 / max, session min
// p50 / p90 / max, chapters > 100 s %, sessions > 8 min %; the REAL spoken prompt length (TB.I18N.ask + the fake-TTS formula of
// hs_voiceflow: 300 ms + 75 ms × chars / 0.9) vs when the surprise appears (does it pop in while Tutu is still asking?); hint
// spacing (no two miss hints < hintCooldown apart); motion extremes over every frame (dent, squash, tilt, hop above the pad, lid
// lift = 0.20·size·skin·|sin skinPh| as drawn by drum_art, lantern swing, NaN). Writes tests/sim/out/pacing_<tag>.json.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { fork } = require('child_process');
const L = require('./lib');
const TB = L.TB;
if (!TB.I18N) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'i18n.js'), 'utf8'), { filename: 'i18n.js' });

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 200), CONFIG = JSON.parse(get('config', '{}')), PROTO = JSON.parse(get('proto', '{}'));
const MODELS = get('models', 'typical,slow3').split(','), AGES = get('ages', '3,4').split(',').map(Number), TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);
const speakS = t => (300 + 75 * String(t).length / 0.9) / 1000;

function runOne(o) {
  const w = L.mkWorld(o), d = L.makeModel(o.model, w, o.age, o.seed + 1);
  const wx = new TB.Weather({ width: w.layout.W, height: w.layout.H, groundY: w.layout.groundY, seed: o.seed + 7 });
  w.newSession();
  const S = { chapters: [], time: 0, done: false, nan: false, surp: [], hintGaps: [], promptS: [], beatPromptS: [], mot: { dentMin: 0, dentMax: 0, sqMin: 1, sqMax: 1, tilt: 0, hop: 0, skin: 0, lid: 0, lidOverSize: 0, swing: 0, rip: [0, 0] } };
  let chap = null, firstAskT = -1, curPromptEnd = 0, lastHint = -1e9, t = 0;
  const dt = 1 / 30;
  while (w.state !== 'sessionDone' && t < 1800) {
    d.step(dt); wx.update(dt); w.setWind(wx.ambient.wind); w.update(dt); t += dt;
    const M = S.mot;
    for (const c of w.drums) {
      if (![c.dent, c.sq, c.tilt, c.hop, c.skin, c.skinPh, c.padY, c.rip].every(Number.isFinite)) S.nan = true;
      M.dentMin = Math.min(M.dentMin, c.dent); M.dentMax = Math.max(M.dentMax, c.dent); M.sqMin = Math.min(M.sqMin, c.sq); M.sqMax = Math.max(M.sqMax, c.sq);
      M.tilt = Math.max(M.tilt, Math.abs(c.tilt)); M.skin = Math.max(M.skin, c.skin);
      M.rip[0] = Math.min(M.rip[0], c.rip); M.rip[1] = Math.max(M.rip[1], c.rip);
      if (c.state === 'stand') M.hop = Math.max(M.hop, c.hop);   // hop = px above its pot holder while standing
      const lid = 0.2 * c.size * c.skin * Math.abs(Math.sin(c.skinPh));
      if (lid > M.lid) { M.lid = lid; M.lidOverSize = lid / Math.max(1, c.size); }
    }
    for (const l of w.lanterns) M.swing = Math.max(M.swing, Math.abs(l.swing));
    if (S.nan) break;
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      if (e.type === 'level') { wx.setWeather(e.weather != null ? e.weather : e.level); chap = { level: e.level, topic: e.topic, t0: w.time, rounds: 0 }; }
      if (e.type === 'ask') {
        const txt = TB.I18N.ask(o.lang, e.promptKey, Object.assign({ child: '' }, e.params || {}), { next: !e.first && e.step > 0 });
        const s = speakS(txt); (e.mode === 'beat' ? S.beatPromptS : S.promptS).push(s); curPromptEnd = w.time + s;
        if (e.first) firstAskT = w.time;
      }
      if (e.type === 'lamb' || e.type === 'bird' || e.type === 'fireflies') S.surp.push({ after: w.time - firstAskT, duringPrompt: w.time < curPromptEnd, kind: e.type });
      if (e.type === 'hint' && !e.idle) { if (lastHint > 0) S.hintGaps.push(w.time - lastHint); lastHint = w.time; }
      if (e.type === 'right') lastHint = -1e9;
      if (e.type === 'drumsOut' && chap) chap.rounds++;
      if (e.type === 'levelDone' && chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); chap = null; }
      if (e.type === 'sessionDone') S.done = true;
    }
  }
  S.time = w.time;
  return S;
}

const mean = L.mean, pct = L.pct, f1 = L.f1;
function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|'), ch = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done).map(s => s.time / 60);
    const rpc = [4, 3, 2].map(n => ch.filter(c => c.rounds === n).length / Math.max(1, ch.length) * 100);
    const sp = ss.flatMap(s => s.surp), hg = ss.flatMap(s => s.hintGaps), M = ss.map(s => s.mot);
    rows.push({ model, age: +age, n: ss.length, nan: ss.filter(s => s.nan).length, r4: rpc[0], r3: rpc[1], r2: rpc[2],
      chP50: pct(ch.map(c => c.dur), 0.5), chP90: pct(ch.map(c => c.dur), 0.9), chMax: Math.max(0, ...ch.map(c => c.dur)), ch100: ch.filter(c => c.dur > 100).length / Math.max(1, ch.length) * 100,
      sP50: pct(done, 0.5), sP90: pct(done, 0.9), sMax: Math.max(0, ...done), s8: done.filter(x => x > 8).length / Math.max(1, done.length) * 100,
      prompt: mean(ss.flatMap(s => s.promptS)), promptP90: pct(ss.flatMap(s => s.promptS), 0.9), beatPrompt: mean(ss.flatMap(s => s.beatPromptS)),
      surpN: sp.length / Math.max(1, ch.length), surpAfter: mean(sp.map(x => x.after)), surpDuring: sp.filter(x => x.duringPrompt).length / Math.max(1, sp.length) * 100,
      hintGapMin: hg.length ? Math.min(...hg) : 0, hintUnder6: hg.filter(g => g < 6 - 1e-6).length,
      dent: [Math.min(...M.map(m => m.dentMin)), Math.max(...M.map(m => m.dentMax))], sq: [Math.min(...M.map(m => m.sqMin)), Math.max(...M.map(m => m.sqMax))],
      tilt: Math.max(...M.map(m => m.tilt)), hop: Math.max(...M.map(m => m.hop)), skin: Math.max(...M.map(m => m.skin)), lid: Math.max(...M.map(m => m.lid)), lidK: Math.max(...M.map(m => m.lidOverSize)), swing: Math.max(...M.map(m => m.swing)),
      rip: [Math.min(...M.map(m => m.rip[0])), Math.max(...M.map(m => m.rip[1]))] });
  }
  return rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
}
function table(rows) {
  const o = ['| model | age | n | chapters with 4 / 3 / 2 rounds % | chapter s p50 / p90 / max | chapters > 100 s % | session min p50 / p90 / max | sessions > 8 min % | prompt s mean / p90 (beat) | surprises / chapter · s after 1st ask · during the prompt % | miss-hint gap min s (< 6 s) | NaN |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.n} | ${f1(r.r4)} / ${f1(r.r3)} / ${f1(r.r2)} | ${f1(r.chP50)} / ${f1(r.chP90)} / ${f1(r.chMax)} | ${f1(r.ch100)} | ${r.sP50.toFixed(2)} / ${r.sP90.toFixed(2)} / ${r.sMax.toFixed(2)} | ${f1(r.s8)} | ${r.prompt.toFixed(2)} / ${r.promptP90.toFixed(2)} (${r.beatPrompt.toFixed(2)}) | ${r.surpN.toFixed(2)} · ${f1(r.surpAfter)} · ${f1(r.surpDuring)} | ${r.hintGapMin.toFixed(1)} (${r.hintUnder6}) | ${r.nan} |`);
  o.push('', '| model | age | dent min / max | squash min / max | max |tilt| rad | max hop px | max skin | max lid lift px (× size) | max lantern |swing| | rip range |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.dent[0].toFixed(2)} / ${r.dent[1].toFixed(2)} | ${r.sq[0].toFixed(2)} / ${r.sq[1].toFixed(2)} | ${r.tilt.toFixed(3)} | ${f1(r.hop)} | ${r.skin.toFixed(2)} | ${f1(r.lid)} (${r.lidK.toFixed(3)}) | ${r.swing.toFixed(3)} | ${r.rip[0].toFixed(2)}–${r.rip[1].toFixed(2)} |`);
  return o.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => { const res = []; for (const j of jobs) { try { const s = runOne(j); s.model = j.model; s.age = j.age; res.push(s); } catch (e) { console.error(e.stack); } } process.send(res, () => process.exit(0)); });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < N; i++) jobs.push({ model, age, seed: 5000 + i * 37 + age * 7, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config: CONFIG, proto: PROTO });
  const parts = Array.from({ length: JOBS }, () => []); jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => { const c = fork(__filename, ['--worker']); c.on('message', res); c.on('error', rej); c.send(p); }))).then(rs => {
    const rows = summarize(rs.flat()), md = table(rows);
    console.log(`# hs_pacing ${TAG} — ${jobs.length} sessions, config ${JSON.stringify(CONFIG)} proto ${JSON.stringify(PROTO)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n` + md);
    fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'out', 'pacing_' + TAG + '.json'), JSON.stringify({ config: CONFIG, proto: PROTO, rows }, null, 1));
  });
}
