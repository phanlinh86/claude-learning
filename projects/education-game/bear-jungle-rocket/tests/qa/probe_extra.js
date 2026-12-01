// QA probe 5: taps during the aim / flight, Bobo + bubble repeat the question, idle auto-pause, rotate during Talk time.
//   node tests/qa/probe_extra.js [device]
const L = require('./lib');
const log = (dev, name, ok, detail) => console.log((ok ? 'ok  ' : 'BAD ') + dev.padEnd(17) + name + (detail ? '  — ' + JSON.stringify(detail).slice(0, 900) : ''));
const types = evs => evs.map(e => e.type).join(',');
(async () => {
  const dev = process.argv[2] || 'iphone-portrait';
  const srv = await L.serve(); const url = srv.url; const browser = await L.launch();
  const S = await L.open(browser, dev); const { page, cdp } = S;
  try {
    // ---- taps during aim / flight: the other isle, Bobo, the sky — never a miss
    await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 71 });
    const ids = await page.evaluate(() => { const w = BJ.debug.world, a = BJ.debug.answer().id; return { a, o: w.isles.filter(m => m.flight === w.flight && m.id !== a).map(m => m.id) }; });
    const oP = await page.evaluate(i => BJ.debug.isleScreen(i), ids.o[0]);
    const n0 = await L.evLen(page);
    await L.tap(cdp, page, await page.evaluate(i => BJ.debug.isleScreen(i), ids.a), 50);
    await page.waitForTimeout(80);
    await L.tap(cdp, page, oP, 50);   // during aim
    await page.waitForTimeout(500);
    await L.tap(cdp, page, oP, 50);   // during flight
    const b = await page.evaluate(() => BJ.debug.boboScreen());
    await L.tap(cdp, page, { x: b.cx, y: b.cy }, 50);
    await L.waitEv(page, n0, 'dock', 8000);
    const ev = await L.evSince(page, n0);
    const st = await L.state(page);
    log(dev, 'taps during aim / flight are no misses', !ev.some(e => e.type === 'wrong') && st.misses === 0, { seq: types(ev), misses: st.misses });

    // ---- Bobo tap + bubble tap in play repeat the question (log), never a miss
    await L.waitReady(page);
    await page.waitForTimeout(3500);
    let v0 = await page.evaluate(() => BJ.debug.voiceLog.length);
    const b2 = await page.evaluate(() => BJ.debug.boboScreen());
    await L.tap(cdp, page, { x: b2.cx, y: b2.cy }, 60);
    await page.waitForTimeout(400);
    let said = await page.evaluate(v => BJ.debug.voiceLog.slice(v).map(x => x.text), v0);
    const prompt = await page.evaluate(() => document.getElementById('bubbleText').textContent);
    log(dev, 'tap Bobo in play → the question again', said.length >= 1, { said, bubble: prompt });
    await page.waitForTimeout(3500);
    v0 = await page.evaluate(() => BJ.debug.voiceLog.length);
    await L.tapEl(cdp, page, '#bubble');
    await page.waitForTimeout(400);
    said = await page.evaluate(v => BJ.debug.voiceLog.slice(v).map(x => x.text), v0);
    log(dev, 'tap the speech bubble → the question again', said.length >= 1, said);

    // ---- idle: five nudges, then the game pauses itself; resume works
    const n1 = await L.evLen(page);
    await page.evaluate(() => BJ.debug.setSpeed(20));
    const paused = await page.waitForFunction(() => BJ.debug.mode === 'paused', null, { timeout: 60000 }).then(() => true, () => false);
    await page.evaluate(() => BJ.debug.setSpeed(1));
    const idles = (await L.evSince(page, n1)).filter(e => e.type === 'idle').map(e => +e._t.toFixed(0));
    const pv = await page.evaluate(() => !document.getElementById('scrPause').classList.contains('hidden'));
    await L.tapEl(cdp, page, '#btnResume');
    await page.waitForTimeout(500);
    const after = await L.state(page);
    log(dev, 'idle ×5 → auto pause → resume', paused && pv && after.mode === 'play', { idles, after: after.mode });

    // ---- Talk time: rotate while it is open, then answer by a tap
    await page.evaluate(() => { BJ.debug.setBot(true, 1); BJ.debug.setSpeed(8); });
    await page.waitForFunction(() => BJ.debug.world.state === 'talk', null, { timeout: 120000 });
    await page.evaluate(() => { BJ.debug.setBot(false); BJ.debug.setSpeed(1); });
    const vp = S.d.viewport;
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForTimeout(700);
    const tk = await page.evaluate(() => {
      const w = BJ.debug.world, btns = [...document.querySelectorAll('#talkChoices button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, x: r.x, y: r.y, w: r.width, h: r.height, inside: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
      const p = document.querySelector('.talk-panel').getBoundingClientRect();
      return { ans: String(w.talk.answer), btns, panel: { x: p.x, y: p.y, w: p.width, h: p.height, scrollH: document.querySelector('.talk-panel').scrollHeight } };
    });
    const bt = tk.btns.find(x => x.id === tk.ans);
    if (bt && !bt.inside) await page.locator(`#talkChoices button[data-id="${tk.ans}"]`).scrollIntoViewIfNeeded();
    const bb = await page.locator(`#talkChoices button[data-id="${tk.ans}"]`).boundingBox();
    const n2 = await L.evLen(page);
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(400);
    const tr = (await L.evSince(page, n2)).find(e => e.type === 'talkResult');
    log(dev, 'rotate during Talk time, then tap the answer', tr && tr.correct && tk.btns.every(x => x.inside), { tk, tr });
    await page.setViewportSize(vp);

    // ---- language switch mid-session is impossible (settings only on the title), check the title after Home
    await page.evaluate(() => BJ.debug.setSpeed(1));
  } catch (e) { log(dev, 'EXCEPTION', false, e.message.split('\n')[0]); }
  log(dev, 'console', S.errors.length === 0, S.errors.slice(0, 4));
  await browser.close(); srv.close();
})();
