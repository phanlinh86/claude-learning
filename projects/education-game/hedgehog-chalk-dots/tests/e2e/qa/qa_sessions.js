// QA: whole chapters / sessions played by REAL touch with a "competent child" tempo; timing, stuck states, star monotony,
// Talk time answered right / wrong / ignored, surprises tapped. node tests/e2e/qa/qa_sessions.js [ages|vi|ignore]
const L = require('./lib');
const { DEV, sleep, W, tap, stroke, touch, evs, evTypes, st, info, dotPt, penPt, answerPt, until, untilOk, vlog, center, VI_RE, BAD_RE } = L;

/** play by touch until `stopFn(state)` is true. tempo: think ms before each answer (/speed). Returns a log. */
async function childPlay(P, { speed = 1, think = 900, seqThink = 450, drawEvery = 3, talkPlan = ['right', 'wrong'], stopAt, maxMs = 400000, tapSurprise = true } = {}) {
  const t0 = Date.now(); let acts = 0, talks = 0, surpriseTaps = 0, lastKey = '';
  const out = { talkTaps: [], err: null };
  while (Date.now() - t0 < maxMs) {
    const s = await W(P, () => { const w = TC.debug.world; return { mode: TC.debug.mode, s: w.state, ph: w.phase, inter: w.interactive, level: w.level, step: w.step, round: w.round, talkAnswered: !!w.talkAnswered, mode2: w.cur && w.cur.mode, bug: TC.debug.bugScreen(), pig: TC.debug.pigeonScreen() }; });
    if (stopAt && stopAt(s)) break;
    if (s.mode === 'done' || s.mode === 'title') break;
    if (s.mode === 'paused') { out.err = 'paused unexpectedly'; break; }
    if (tapSurprise && (s.bug || s.pig) && s.s === 'round' && surpriseTaps < 4) {
      const p = s.bug || s.pig; await tap(P, p, 40); surpriseTaps++; await sleep(200); continue;
    }
    if (s.mode === 'talk' && !s.talkAnswered) {
      const plan = talkPlan[talks % talkPlan.length]; talks++;
      if (plan === 'ignore') { await until(P, () => TC.debug.mode !== 'talk' || TC.debug.world.talkAnswered, null, 120000 / speed).catch(() => {}); continue; }
      await sleep(1500 / speed);
      const b = await W(P, r => { const w = TC.debug.world, btn = [...document.querySelectorAll('#talkChoices button')]; const t = btn.find(x => r ? x.dataset.id === String(w.talk.answer) : x.dataset.id !== String(w.talk.answer)); if (!t) return null; const q = t.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, plan === 'right');
      if (b) { await tap(P, b); out.talkTaps.push(plan); }
      await sleep(300); continue;
    }
    if (s.mode === 'play' && s.inter) {
      const key = s.level + ':' + s.round + ':' + s.step;
      if (key !== lastKey) { lastKey = key; await sleep((s.mode2 === 'seq' && s.step > 0 ? seqThink : think) / speed); }
      const a = await answerPt(P);
      if (!a) { await sleep(40); continue; }
      acts++;
      if (drawEvery && acts % drawEvery === 0) { const pen = await penPt(P); if (pen) await stroke(P, pen, a, { steps: 10, dt: 16 }); else await tap(P, a); }
      else await tap(P, a);
      await sleep(80);
      continue;
    }
    await sleep(60);
  }
  out.ms = Date.now() - t0; out.acts = acts; out.talks = talks; out.surpriseTaps = surpriseTaps;
  return out;
}
const chapterTimes = P => W(P, () => {
  const E = window.__ev, res = []; let cur = null;
  for (const e of E) {
    if (e.type === 'level') cur = { level: e.level, topic: e.topic, t0: e.wt };
    if (e.type === 'talk' && cur) { cur.play = +(e.wt - cur.t0).toFixed(1); cur.rounds = E.filter(x => x.type === 'roundDone' && x.wt > cur.t0 && x.wt <= e.wt).length; }
    if (e.type === 'levelDone' && cur) { cur.total = +(e.wt - cur.t0).toFixed(1); res.push(cur); cur = null; }
  }
  return res;
});
const roundTimes = P => W(P, () => {
  const E = window.__ev, out = []; let r0 = null, ask = null;
  for (const e of E) {
    if (e.type === 'round') r0 = e.wt;
    if (e.type === 'ask' && e.first) ask = e.wt;
    if (e.type === 'roundDone' && r0 != null) { out.push({ total: +(e.wt - r0).toFixed(1), firstAsk: ask != null ? +(ask - r0).toFixed(1) : null }); r0 = null; ask = null; }
  }
  return out;
});
const gapReport = P => W(P, () => { const g = window.__gap; const l = g.list.slice().sort((a, b) => b.d - a.d); const by = {}; for (const x of g.list) { if (x.d > 3) by[x.where] = Math.max(by[x.where] || 0, x.d); } return { max: +g.max.toFixed(2), where: g.maxWhere, top: l.slice(0, 5), over3: by }; });

async function ageChapter(check, infoLog, age, dev, devName) {
  const P = await L.open(dev, `mute=1&age=${age}&seed=${100 + age}`);
  await L.tapEl(P, '#btnPlay');
  await until(P, () => TC.debug.mode === 'play');
  const r = await childPlay(P, { speed: 1, stopAt: s => s.level >= 1 || s.s === 'levelDone' && false, maxMs: 260000 });
  const ch = await chapterTimes(P), rt = await roundTimes(P), gap = await gapReport(P);
  const drops = await W(P, () => window.__drops), stuck = await W(P, () => window.__stuck), stats = await W(P, () => TC.debug.stats);
  const c0 = ch[0];
  infoLog(`age ${age} ${devName}: chapter 1`, { chapter: c0, rounds: rt, gap, acts: r.acts, talkTaps: r.talkTaps, surpriseTaps: r.surpriseTaps, misses: stats.wrong, bugTaps: stats.bugTaps, pigeonTaps: stats.pigeonTaps });
  check('P1', `age ${age} ${devName}: chapter 1 completed by real touch (talk answered, next chapter starts)`, !!c0 && !r.err, { r, ch });
  check('P3', `age ${age} ${devName}: chapter 1 play time with a competent child in 50–110 s (${c0 && c0.play} s, target 60–100)`, c0 && c0.play >= 50 && c0.play <= 110, c0);
  check('P1', `age ${age} ${devName}: stars never go down`, drops.length === 0, drops);
  check('P1', `age ${age} ${devName}: no stuck state`, stuck.length === 0, stuck.slice(0, 3));
  check('P1', `age ${age} ${devName}: no console errors`, P.errors.length === 0, P.errors);
  check('P3', `age ${age} ${devName}: no console warnings`, P.warnings.length === 0, P.warnings.slice(0, 3));
  await P.ctx.close();
  return { age, c0, gap, rt };
}

async function run(check, infoLog, only) {
  const on = k => !only || !only.length || only.includes(k);
  if (on('ages')) {
    // every age 3–7, one chapter each, at real speed, in parallel (the world clock is what we measure)
    const plan = [[3, DEV.iphoneP, 'iphoneP'], [4, DEV.ipadL, 'ipadL'], [5, DEV.iphoneL, 'iphoneL'], [6, DEV.ipadP, 'ipadP'], [7, DEV.iphoneP, 'iphoneP']];
    const res = await Promise.all(plan.map(([a, d, n]) => ageChapter(check, infoLog, a, d, n)));
    const over = res.filter(x => x.gap.max > 3).map(x => ({ age: x.age, max: x.gap.max, where: x.gap.where, over3: x.gap.over3 }));
    infoLog('stretches with no meaningful input (> 3 s world time)', over);
    check('P3', 'no stretch > 3 s where nothing the child does matters (the picture celebration last connect → close → reveal → alive → next board is ≈ 6.3 s)',
      res.every(x => x.gap.max <= 3), over);
    check('P1', 'no stretch > 12 s without meaningful input in a whole chapter', res.every(x => x.gap.max <= 12), over);
  }
  if (on('vi')) {
    // Vietnamese session end-to-end by touch, iPhone landscape, ×3 speed (tempo scaled)
    const P = await L.open(DEV.iphoneL, 'mute=1&age=4&seed=77&lang=vi&speed=3');
    await L.tapEl(P, '#btnPlay');
    await until(P, () => TC.debug.mode === 'play');
    const r = await childPlay(P, { speed: 3, talkPlan: ['right', 'wrong', 'right', 'wrong'], maxMs: 300000 });
    await untilOk(P, () => TC.debug.mode === 'done', null, 20000);
    const ch = await chapterTimes(P), lg = await vlog(P);
    const done = await W(P, () => ({ mode: TC.debug.mode, title: document.getElementById('doneTitle').textContent, stars: +document.getElementById('doneStars').textContent, hud: TC.debug.world.stars, again: !!document.getElementById('btnAgain').getBoundingClientRect().width }));
    const notVi = lg.filter(x => x.lang !== 'vi'), dirty = lg.filter(x => BAD_RE.test(x.text)), enWords = lg.filter(x => /\b(the|find|great|tap|dot|where)\b/i.test(x.text));
    infoLog('VI session', { chapters: ch, talkTaps: r.talkTaps, done, lines: lg.length, sample: lg.slice(0, 6).map(x => x.text) });
    check('P1', 'VI: full session (4 chapters) reaches the done screen by real touch', done.mode === 'done' && ch.length === 4, { done, ch: ch.length, err: r.err });
    check('P1', 'VI: done title Vietnamese, clean; done stars = world stars', VI_RE.test(done.title) && !BAD_RE.test(done.title) && done.stars === done.hud, done);
    check('P2', 'VI: every voice line lang vi, no template junk', notVi.length === 0 && dirty.length === 0, { notVi: notVi.slice(0, 3), dirty: dirty.slice(0, 3) });
    check('P2', 'VI: no English words leaked into Vietnamese voice lines', enWords.length === 0, enWords.slice(0, 5));
    check('P1', 'VI: stars never go down', (await W(P, () => window.__drops)).length === 0);
    check('P1', 'VI: no stuck state', (await W(P, () => window.__stuck)).length === 0);
    check('P1', 'VI: no console errors', P.errors.length === 0, P.errors);
    // Play again from the done screen by touch
    await L.tapEl(P, '#btnAgain');
    check('P1', 'VI: Play again starts a new session that becomes interactive', await untilOk(P, () => TC.debug.mode === 'play' && TC.debug.world.interactive, null, 20000));
    await P.ctx.close();
  }
  if (on('ignore')) {
    // Talk time ignored: Tobi re-asks, glows the answer, then moves on by itself. ×4 speed; voice log read, times in world s
    const P = await L.open(DEV.ipadP, 'mute=1&age=4&seed=88');
    await W(P, () => { TC.debug.startGame(); TC.debug.world._startTalk(); });
    await until(P, () => TC.debug.mode === 'talk');
    const t0 = await W(P, () => TC.debug.world.time);
    await W(P, () => TC.debug.setSpeed(4));
    const ok = await untilOk(P, () => TC.debug.world.state !== 'talk', null, 60000);
    const t1 = await W(P, () => TC.debug.world.time);
    const ta = await evs(P, 'talkAsk'), tr = await evs(P, 'talkResult');
    infoLog('talk ignored', { asks: ta.map(e => ({ n: e.n, t: +(e.wt - t0).toFixed(1) })), result: tr, leftAfter: +(t1 - t0).toFixed(1) });
    check('P1', 'talk ignored: Tobi re-asks and then moves on by himself (no stuck Talk time)', ok && ta.length >= 2 && tr.length === 1 && tr[0].auto, { ta: ta.length, tr });
    check('P2', `talk ignored: moves on within 60 s (took ${(t1 - t0).toFixed(0)} s)`, t1 - t0 <= 60, t1 - t0);
    check('P1', 'talk ignored: no star given for an auto answer', (await W(P, () => TC.debug.world.stars)) === 0);
    await W(P, () => TC.debug.setSpeed(1));
    check('P1', 'talk ignored: the next chapter becomes interactive', await untilOk(P, () => TC.debug.mode === 'play' && TC.debug.world.interactive, null, 20000));
    // tapping a Talk choice after the auto answer does nothing
    check('P1', 'talk ignored: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  }
}
module.exports = { run, childPlay };
if (require.main === module) (async () => {
  await L.up(); const C = L.makeChecker('sessions');
  try { await run(C.check, C.info, process.argv.slice(2)); } catch (e) { console.error(e); C.check('P1', 'sessions suite crashed', false, String(e.stack || e)); }
  await L.down();
  require('fs').writeFileSync(require('path').join(L.OUT, 'sessions.json'), JSON.stringify(C.results, null, 1));
  process.exit(C.results.some(r => r.pri === 'P1' && r.ok === false) ? 1 : 0);
})();
