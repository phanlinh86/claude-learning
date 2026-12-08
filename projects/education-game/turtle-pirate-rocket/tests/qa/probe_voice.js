// QA probe 3: is the lift-off countdown ("Three, two, one, go!") really spoken? Voice ON, speed 1, a fake speech engine with a
// realistic speaking rate, real touches. Two child models: "listener" (taps after the question ended) and "eager" (taps while
// Bobo is still asking). Records, per flight: the right line and the countdown — handed to the engine? started? order? delay
// after `aim`? the reason a dropped one gave.
//   node tests/qa/probe_voice.js [engine=normal|slow] [lang] [model]
const L = require('./lib');
const READY_INIT = `window.L_READY_V = () => { const w = CR.debug.world, a = CR.debug.answer(); return w.interactive && w.phase === 'play' && a && CR.debug.isleScreen(a.id) && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest'); };`;
const ENGINES = { normal: { base: 250, perChar: 70, lat: 40 }, slow: { base: 300, perChar: 90, lat: 300 } };

async function run(browser, url, { engine, lang, model, dev = 'iphone-portrait', flights = 8 }) {
  const S = await L.open(browser, dev, { fake: ENGINES[engine] });
  const { page, cdp } = S;
  await S.ctx.addInitScript(READY_INIT);
  await L.boot(page, `${url}?seed=${model === 'eager' ? 61 : 62}&age=4&lang=${lang}`);
  await page.evaluate(() => {
    window.__lift = []; window.__dock = [];
    const w = CR.debug.world, oe = w._emit; w._emit = function (e) { if (e.type === 'dock') window.__dock.push(performance.now()); return oe.call(this, e); };
    const V = CR.Voice, o = V.sayLiftoff;
    const os = V.say; V.say = function (t, op) { if (op && op.tag === 'right') window.__lastName = String(t); return os.apply(this, arguments); };
    V.sayLiftoff = function (opts) { const t0 = performance.now(), rec = { t0, wt: CR.debug.world.time, cur: V.currentTag(), q: V.queuedTags().join(',') }; window.__lift.push(rec); const p = o.apply(this, arguments); p.then(r => { rec.res = r.reason; rec.dt = Math.round(performance.now() - t0); }); return p; };
  });
  await L.tapEl(cdp, page, '#btnPlay');   // the unlock gesture
  const rows = [];
  for (let f = 0; f < flights; f++) {
    // wait for a tappable answer at speed 1 (a finale / wipe / talk in between runs at speed 1 too, voice ON)
    const ok = await page.waitForFunction(() => { const w = CR.debug.world; if (w.state === 'talk' && !w.talkAnswered && w.talk) { const b = document.querySelector('#talkChoices button[data-id="' + w.talk.answer + '"]'); if (b) b.click(); } return L_READY_V(); }, null, { timeout: 60000, polling: 100 }).then(() => true, () => false);
    if (!ok) break;
    if (model === 'listener') {
      // wait until nothing is spoken (the question ended), + 300 ms
      await page.waitForFunction(() => !CR.Voice.isSpeaking() && CR.Voice.queuedTags().length === 0, null, { timeout: 15000, polling: 50 }).catch(() => {});
      await page.waitForTimeout(300);
    } else {
      // eager: 700 ms after the isles are ready, whatever Bobo is saying
      await page.waitForTimeout(700);
    }
    const st = await page.evaluate(() => ({ cur: CR.Voice.currentTag(), q: CR.Voice.queuedTags().join(','), s0: window.__synth.started.length, sp0: window.__synth.spoke.length, l0: window.__lift.length, a: CR.debug.answer() && CR.debug.answer().id }));
    if (!st.a) continue;
    const p = await page.evaluate(i => CR.debug.isleScreen(i), st.a);
    if (!p) continue;
    await L.tap(cdp, page, p);
    await page.waitForTimeout(6000);   // fix round 2: the name line comes at the dock (≈ 1.3 s aim + ≤ 2.4 s flight + engine latency)
    const r = await page.evaluate(st => {
      const sy = window.__synth, lf = window.__lift[st.l0];
      const started = sy.started.slice(st.s0).map(x => ({ text: x.text, t: Math.round(x.t - (lf ? lf.t0 : 0)) }));
      const liftStarted = started.find(x => /three, two, one|ba, hai, một/i.test(x.text));
      const dk = lf ? window.__dock.find(t => t > lf.t0) : null, dockMs = dk ? Math.round(dk - lf.t0) : null;
      // the name line (fix round 2): the first non-countdown line started after the tap that is not a question
      const nameL = started.find(x => !/three, two, one|ba, hai, một/i.test(x.text) && x.t >= 0 && x.text === window.__lastName);
      return { atTap: st.cur + '|' + st.q, lift: lf && { res: lf.res, dt: lf.dt, curAtAim: lf.cur, queuedAtAim: lf.q }, liftStartMs: liftStarted ? liftStarted.t : null, dockMs, nameMs: nameL ? nameL.t : null, nameText: nameL ? nameL.text : null, started: started.map(x => x.t + 'ms ' + x.text) };
    }, st);
    rows.push(r);
  }
  const vlog = await page.evaluate(() => CR.debug.voiceLog.map(x => x.text));
  await S.ctx.close();
  return { rows, vlog, errors: S.errors };
}

(async () => {
  const engines = process.argv[2] ? process.argv[2].split(',') : ['normal', 'slow'];
  const langs = process.argv[3] ? process.argv[3].split(',') : ['en', 'vi'];
  const models = process.argv[4] ? process.argv[4].split(',') : ['listener', 'eager'];
  const srv = await L.serve(); const browser = await L.launch();
  const summary = [];
  const jobs = [];
  for (const engine of engines) for (const lang of langs) for (const model of models) jobs.push({ engine, lang, model });
  await Promise.all(jobs.map(async j => {
    const res = await run(browser, srv.url, j);
    const n = res.rows.length, spoken = res.rows.filter(r => r.liftStartMs != null).length;
    const reasons = {}; res.rows.forEach(r => { const k = r.lift ? r.lift.res : 'none'; reasons[k] = (reasons[k] || 0) + 1; });
    const beforeName = res.rows.filter(r => { const i = r.started.findIndex(x => /three, two, one|ba, hai, một/i.test(x)); return i === 0 && r.started.length > 1; }).length;
    const ls = res.rows.map(r => r.liftStartMs).filter(v => v != null), nd = res.rows.filter(r => r.nameMs != null && r.dockMs != null).map(r => r.nameMs - r.dockMs);
    summary.push(Object.assign({}, j, { flights: n, countdownSpoken: spoken, reasons: JSON.stringify(reasons), countdownFirst: beforeName,
      liftStartMs: ls.length ? Math.min(...ls) + '–' + Math.max(...ls) : '-', nameMinusDockMs: nd.length ? Math.min(...nd) + '–' + Math.max(...nd) : '-', nameBeforeDock: nd.filter(v => v < -30).length, errors: res.errors.length }));
    require('fs').writeFileSync(`${__dirname}/../out/qa/out_voice_${j.engine}_${j.lang}_${j.model}.json`, JSON.stringify(res, null, 1));
  }));
  console.table(summary);
  await browser.close(); srv.close();
})();
