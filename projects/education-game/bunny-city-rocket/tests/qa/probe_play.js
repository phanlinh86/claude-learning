// QA probe 2: in-game touches (real CDP touch events) on every device shape.
//   node tests/qa/probe_play.js [device,…] [test,…]
const L = require('./lib');
const out = [];
const log = (dev, name, ok, detail) => { out.push({ dev, name, ok, detail }); console.log((ok ? 'ok  ' : 'BAD ') + dev.padEnd(17) + name + (detail ? '  — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); };
const types = evs => evs.map(e => e.type).join(',');
const T = {};

const wrongId = page => page.evaluate(() => { const w = BC.debug.world; const m = w.isles.find(m => m.flight === w.flight && !m.target && m.state === 'rest' && BC.debug.isleScreen(m.id)); return m && m.id; });
const tapIsle = async (cdp, page, id, h = 70) => { const p = await page.evaluate(i => BC.debug.isleScreen(i), id); if (!p) throw new Error('isle not tappable ' + id); await L.tap(cdp, page, p, h); return p; };
const outside = page => page.evaluate(() => {
  const w = BC.debug.world, bad = [];
  for (const m of w.isles) {
    if (m.state === 'gone' || m.state === 'hidden' || m.state === 'sink') continue;
    const p = BC.debug.toScreen(m.x, m.y), r = 0.45 * w.layout.S * (m.scale || 1) * BC.debug.view().s;
    if (p.x - r < -2 || p.x + r > innerWidth + 2 || p.y - 2 * r < -2 || p.y > innerHeight + 2) bad.push(m.id + ' ' + m.state + ' @' + Math.round(p.x) + ',' + Math.round(p.y));
  }
  const r = BC.debug.toScreen(w.rocket.x, w.rocket.y);
  if (r.x < 0 || r.x > innerWidth || r.y < 0 || r.y > innerHeight + 1) bad.push('rocket @' + Math.round(r.x) + ',' + Math.round(r.y));
  return bad;
});
async function finishRoundByTaps(cdp, page) {
  for (let k = 0; k < 6; k++) {
    await page.evaluate(() => BC.debug.setSpeed(4));
    await page.waitForFunction(() => { const w = BC.debug.world; return (w.interactive && L_READY()) || w.state !== 'round' || w.phase === 'finale' || w.phase === 'wipe'; }, null, { timeout: 30000, polling: 'raf' }).catch(() => {});
    const st = await page.evaluate(() => { const w = BC.debug.world, a = BC.debug.answer(); return { ok: w.state === 'round' && w.phase === 'play' && w.interactive && a, a: a && a.id }; });
    if (!st.ok) break;
    await page.evaluate(() => BC.debug.setSpeed(1));
    await tapIsle(cdp, page, st.a);
  }
}
const INSTALL_READY = page => page.evaluate(() => { window.L_READY = () => { const w = BC.debug.world, a = BC.debug.answer(); return w.interactive && w.phase === 'play' && a && BC.debug.isleScreen(a.id) && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest'); }; });
async function waitRoundDone(page, n0) { await page.evaluate(() => BC.debug.setSpeed(4)); await L.waitEv(page, n0, 'roundDone', 40000); await page.evaluate(() => BC.debug.setSpeed(1)); }

T.right = async ({ page, cdp, url, dev }) => {
  await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 11 });
  const n0 = await L.evLen(page);
  const a = await page.evaluate(() => BC.debug.answer().id);
  await tapIsle(cdp, page, a);
  await L.waitEv(page, n0, 'garland', 15000);
  const ev = await L.evSince(page, n0);
  const ty = ev.map(e => e.type);
  const order = ['right', 'aim', 'launch', 'dock', 'garland'].map(t => ty.indexOf(t));
  const dock = ev.find(e => e.type === 'dock');
  const okOrder = order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1]));
  log(dev, 'tap_right → aim → launch → dock → garland', okOrder && dock && dock.err <= 2 && dock.time >= 1.2 && dock.time <= 2.45 && !ty.includes('wrong'), { seq: types(ev.filter(e => !/^(count|stone|sink)$/.test(e.type))), dockErr: dock && dock.err, flightT: dock && dock.time });
  const ui = await page.evaluate(() => ({ bubble: document.getElementById('bubbleText').textContent, lanterns: BC.debug.world.garland.length }));
  log(dev, 'right: bubble + lantern', ui.lanterns === 1, ui);
};
T.wrong = async ({ page, cdp, url, dev }) => {
  await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 12 });
  await INSTALL_READY(page);
  const n0 = await L.evLen(page);
  const w = await wrongId(page);
  await tapIsle(cdp, page, w);
  await page.waitForTimeout(250);
  await tapIsle(cdp, page, w);   // same isle < 1 s → squish, no new miss
  await page.waitForTimeout(400);
  const ev = await L.evSince(page, n0);
  const st = await L.state(page);
  const vl = await page.evaluate(() => BC.debug.voiceLog.slice(-3).map(x => x.text));
  log(dev, 'tap_wrong (+ same isle again = squish)', ev.filter(e => e.type === 'wrong').length === 1 && ev.some(e => e.type === 'squish') && st.misses === 1 && st.phase === 'play', { seq: types(ev), misses: st.misses, said: vl });
  // the 2nd miss → hint
  await page.waitForTimeout(1100);
  const n1 = await L.evLen(page);
  const w2 = await page.evaluate(id => { const w = BC.debug.world; const m = w.isles.find(m => m.flight === w.flight && !m.target && m.state === 'rest' && m.id !== id); return (m && m.id) || id; }, w);
  await tapIsle(cdp, page, w2);
  await page.waitForTimeout(500);
  const ev2 = await L.evSince(page, n1);
  const glow = await page.evaluate(() => { const w = BC.debug.world; return { hand: !!w.hintHand, glow: w.isles.filter(m => m.glow > 0 || m._glowT > 0).map(m => m.id), misses: w.misses }; });
  log(dev, 'hint after 2 misses', ev2.some(e => e.type === 'hint') && glow.misses === 2, { seq: types(ev2), glow, said: await page.evaluate(() => BC.debug.voiceLog.slice(-2).map(x => x.text)) });
  // finish the round by real taps → stars must be 1 (2 misses)
  await finishRoundByTaps(cdp, page);
  await waitRoundDone(page, n0);
  const rd = (await L.evSince(page, n0)).find(e => e.type === 'roundDone');
  log(dev, 'stars: 2 misses → 1★', rd && rd.stars === 1, rd);
};
T.stars = async ({ page, cdp, url, dev }) => {
  // 0 misses → 3; 1 miss → 2; assisted (4 sky presses + the assist) → ≤ 2
  await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 21 });
  await INSTALL_READY(page);
  let n0 = await L.evLen(page);
  await finishRoundByTaps(cdp, page); await waitRoundDone(page, n0);
  let rd = (await L.evSince(page, n0)).find(e => e.type === 'roundDone');
  const s0 = rd && rd.stars;
  await L.waitReady(page); n0 = await L.evLen(page);
  await tapIsle(cdp, page, await wrongId(page)); await page.waitForTimeout(300);
  await finishRoundByTaps(cdp, page); await waitRoundDone(page, n0);
  rd = (await L.evSince(page, n0)).find(e => e.type === 'roundDone');
  const s1 = rd && rd.stars;
  await L.waitReady(page); n0 = await L.evLen(page);
  for (let i = 0; i < 5; i++) { const p = await L.softPoint(page); if (p) await L.tap(cdp, page, p); await page.waitForTimeout(1000); }
  const ev = await L.evSince(page, n0);
  await finishRoundByTaps(cdp, page); await waitRoundDone(page, n0);
  rd = (await L.evSince(page, n0)).find(e => e.type === 'roundDone');
  log(dev, 'stars 3 / 2 / assisted ≤ 2', s0 === 3 && s1 === 2 && rd && rd.stars <= 2, { s0, s1, assistedRound: rd, softSeq: types(ev) });
};
T.soft_bibo_hud = async ({ page, cdp, url, dev }) => {
  await L.setupTopic(page, url, { topic: 'shapes', age: 4, seed: 13 });
  let n0 = await L.evLen(page);
  const p = await L.softPoint(page);
  await L.tap(cdp, page, p);
  await page.waitForTimeout(300);
  let ev = await L.evSince(page, n0); let st = await L.state(page);
  log(dev, 'empty sky → soft (no miss)', ev.some(e => e.type === 'soft') && !ev.some(e => e.type === 'wrong') && st.misses === 0, { p, seq: types(ev) });
  await page.waitForTimeout(1000);
  n0 = await L.evLen(page);
  const b = await page.evaluate(() => BC.debug.biboScreen());
  await L.tap(cdp, page, { x: b.cx, y: b.cy }, 80);
  await page.waitForTimeout(400);
  ev = await L.evSince(page, n0); st = await L.state(page);
  log(dev, 'tap Bibo → pokeBibo, never a miss', ev.some(e => e.type === 'pokeBibo') && st.misses === 0 && !ev.some(e => e.type === 'wrong' || e.type === 'soft'), { seq: types(ev), b });
  // HUD + bubble + pause-button area: nothing reaches the world
  n0 = await L.evLen(page);
  const pts = await page.evaluate(() => {
    const c = el => { const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, id: el.id || el.className } : null; };
    return [c(document.querySelector('.hud-stars')), c(document.getElementById('hudDots')), c(document.getElementById('bubble'))].filter(Boolean);
  });
  for (const q of pts) { await L.tap(cdp, page, q); await page.waitForTimeout(250); }
  ev = await L.evSince(page, n0);
  const reached = ev.filter(e => /soft|wrong|right|pokeBibo|squish/.test(e.type));
  log(dev, 'tap on HUD / bubble never reaches the canvas', reached.length === 0, { pts, reached: types(reached) });
  // two fingers: first on the sky, a second finger on the right isle → ignored
  await page.waitForTimeout(1200);
  n0 = await L.evLen(page);
  const a = await page.evaluate(() => BC.debug.isleScreen(BC.debug.answer().id));
  const s = await L.softPoint(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s.x, y: s.y, id: 1 }] });
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s.x, y: s.y, id: 1 }, { x: Math.round(a.x), y: Math.round(a.y), id: 2 }] });
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: s.x, y: s.y, id: 1 }] });
  await page.waitForTimeout(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  ev = await L.evSince(page, n0);
  log(dev, 'second finger ignored', !ev.some(e => e.type === 'right' || e.type === 'wrong'), types(ev));
  // a simultaneous two-finger touch (both down at once) on two isles
  await page.waitForTimeout(1200);
  n0 = await L.evLen(page);
  const wi = await wrongId(page), wp = await page.evaluate(i => BC.debug.isleScreen(i), wi);
  const a2 = await page.evaluate(() => BC.debug.isleScreen(BC.debug.answer().id));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(wp.x), y: Math.round(wp.y), id: 1 }, { x: Math.round(a2.x), y: Math.round(a2.y), id: 2 }] });
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  ev = await L.evSince(page, n0);
  log(dev, 'two fingers at once → at most one judgement', ev.filter(e => e.type === 'right' || e.type === 'wrong').length <= 1, types(ev));
};
T.idle = async ({ page, url, dev }) => {
  await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 14 });
  const n0 = await L.evLen(page), v0 = await page.evaluate(() => BC.debug.voiceLog.length);
  await page.evaluate(() => BC.debug.setSpeed(8));
  await L.waitEv(page, n0, 'idle', 20000);
  await page.waitForFunction(n => window.__ev.slice(n).filter(e => e.type === 'idle').length >= 2, n0, { timeout: 30000 });
  await page.evaluate(() => BC.debug.setSpeed(1));
  const ev = await L.evSince(page, n0);
  const lines = await page.evaluate(v => BC.debug.voiceLog.slice(v).map(x => x.text), v0);
  const idles = ev.filter(e => e.type === 'idle');
  log(dev, 'idle nudge (12 s, backs off) + 2nd idle hints', idles.length >= 2 && ev.some(e => e.type === 'hint') && lines.length >= 2, { gaps: idles.map(e => +e._t.toFixed(1)), seq: types(ev), lines });
};
T.surprises = async ({ page, cdp, url, dev }) => {
  const got = {};
  for (const [kind, level, off] of [['pigeon', 0, 0], ['squirrel', 0, 1], ['snowflakes', 3, 0]]) {
    await L.boot(page, `${url}?mute=1&seed=${30 + level}&age=4&lang=en`);
    await INSTALL_READY(page);
    await page.evaluate(([lv, off]) => { BC.debug.startGame(); const w = BC.debug.world; w.levels[lv] = 'colors'; w.startLevel(lv); w._surpriseRound = 1; w._surpriseOff = off; BC.debug.setBot(true, 1); BC.debug.setSpeed(6); }, [level, off]);
    await page.waitForFunction(() => { const w = BC.debug.world; return w.round === 1 && w.state === 'round' && w.phase === 'rise'; }, null, { timeout: 60000 });
    await page.evaluate(() => { BC.debug.setBot(false); BC.debug.setSpeed(3); });
    const fn = kind + 'Screen';
    const ok = await page.waitForFunction(f => !!BC.debug[f]() || BC.debug.world.state !== 'round', fn, { timeout: 20000, polling: 'raf' }).then(() => true, () => false);
    await page.evaluate(() => BC.debug.setSpeed(0.5));
    const s = await page.evaluate(f => BC.debug[f](), fn);
    const sp = await page.evaluate(() => BC.debug.world.surprise);
    if (!s) { got[kind] = 'not shown (surprise=' + sp + ')'; continue; }
    const n0 = await L.evLen(page);
    const m0 = (await L.state(page)).misses;
    await L.tap(cdp, page, { x: s.x, y: s.y });
    await page.waitForTimeout(300);
    const ev = await L.evSince(page, n0);
    got[kind] = { tapped: ev.some(e => e.type === kind + 'Tap'), seq: types(ev), missDelta: (await L.state(page)).misses - m0 };
  }
  log(dev, 'surprise taps (pigeon / squirrel / snowflakes)', Object.values(got).every(g => typeof g === 'string' || (g.tapped && g.missDelta === 0)), got);
};
T.count = async ({ page, cdp, url, dev }) => {
  // find a countSeq and a countSel round in the 'count' chapter (age 4/5)
  const res = {};
  for (const want of ['countSeq', 'countSel']) {
    await L.boot(page, `${url}?mute=1&seed=40&age=5&lang=en`);
    await INSTALL_READY(page);
    await page.evaluate(() => { BC.debug.startGame(); const w = BC.debug.world; w.levels[1] = 'count'; w.startLevel(1); BC.debug.setSpeed(6); });
    if (want === 'countSel') {
      await page.evaluate(() => BC.debug.setBot(true, 1));
      await page.waitForFunction(() => { const w = BC.debug.world; return w.round === 1 && w.phase === 'rise'; }, null, { timeout: 60000, polling: 'raf' });
      await page.evaluate(() => BC.debug.setBot(false));
    }
    await page.waitForFunction(() => BC.debug.world.cur && (BC.debug.world.phase === 'rise' || BC.debug.world.phase === 'play'), null, { timeout: 60000 });
    const m = await page.evaluate(() => BC.debug.world.cur.mode);
    if (m !== want) { res[want] = 'round mode ' + m; continue; }
    await L.waitReady(page);
    const n0 = await L.evLen(page);
    const v0 = await page.evaluate(() => BC.debug.voiceLog.length);
    if (want === 'countSeq') {
      // tap the LAST number first (should be wrong), then the right order
      const k = await page.evaluate(() => BC.debug.world.cur.k);
      const order = [];
      const wr = await wrongId(page);
      if (wr) { await tapIsle(cdp, page, wr); await page.waitForTimeout(500); }
      for (let j = 0; j < k; j++) {
        await L.waitReady(page);
        const a = await page.evaluate(() => { const w = BC.debug.world, a = BC.debug.answer(); const m = w.isleById(a.id); return { id: a.id, n: m.thing.n != null ? m.thing.n : m.thing.value }; });
        order.push(a.n);
        await tapIsle(cdp, page, a.id);
      }
      await waitRoundDone(page, n0);
      const ev = await L.evSince(page, n0);
      const lines = await page.evaluate(v => BC.debug.voiceLog.slice(v).map(x => x.text), v0);
      res.countSeq = { k, order, ascending: order.every((v, i) => v === i + 1), wrongFirst: ev.filter(e => e.type === 'wrong').length, rights: ev.filter(e => e.type === 'right').map(e => e.count), lines };
    } else {
      await L.waitReady(page);
      const a = await page.evaluate(() => { const w = BC.debug.world, a = BC.debug.answer(); return { id: a.id, n: w.isleById(a.id).thing.n }; });
      await tapIsle(cdp, page, a.id);
      await finishRoundByTaps(cdp, page);
      await waitRoundDone(page, n0);
      const ev = await L.evSince(page, n0);
      const firstCollect = ev.findIndex(e => e.type === 'collect' || e.type === 'garland'); const cnt = ev.filter((e, i) => e.type === 'count' && !e.finale && (firstCollect < 0 || i < firstCollect)).map(e => e.i);
      const lines = await page.evaluate(v => BC.debug.voiceLog.slice(v).map(x => x.text), v0);
      res.countSel = { n: a.n, counts: cnt, ok: cnt.length >= a.n && cnt.slice(0, a.n).every((v, i) => v === i + 1), lines };
    }
  }
  const ok = res.countSeq && res.countSeq.ascending && res.countSeq.rights.every((v, i) => v === i + 1) && res.countSel && res.countSel.ok;
  log(dev, 'countSeq order 1→2→3 / countSel counting', !!ok, res);
};
T.talk = async ({ page, url, dev }) => {
  await L.boot(page, `${url}?mute=1&seed=55&age=4&lang=en`);
  await page.evaluate(() => { BC.debug.startGame(); BC.debug.setBot(true, 1); BC.debug.setSpeed(8); });
  await page.waitForFunction(() => BC.debug.world.state === 'talk', null, { timeout: 120000 });
  await page.evaluate(() => { BC.debug.setBot(false); BC.debug.setSpeed(1); });
  await page.waitForTimeout(900);
  const n0 = await L.evLen(page);
  const ans = await page.evaluate(() => String(BC.debug.world.talk.answer));
  const vis = await page.evaluate(() => !document.getElementById('scrTalk').classList.contains('hidden'));
  const b = await page.locator(`#talkChoices button[data-id="${ans}"]`).boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(400);
  const ev = await L.evSince(page, n0);
  const tr = ev.find(e => e.type === 'talkResult');
  await page.evaluate(() => BC.debug.setSpeed(4));
  const ok2 = await page.waitForFunction(() => BC.debug.world.state !== 'talk', null, { timeout: 20000 }).then(() => true, () => false);
  const after = await L.state(page);
  log(dev, 'Talk time answered by a tap', vis && tr && tr.correct && ok2, { tr, after: after.state + '/' + after.mode, btn: b });
  await page.evaluate(() => BC.debug.setSpeed(1));
};
T.pause = async ({ page, cdp, url, dev }) => {
  await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 15 });
  await L.tapEl(cdp, page, '#btnPause');
  await page.waitForTimeout(300);
  const t1 = await page.evaluate(() => ({ mode: BC.debug.mode, t: BC.debug.world.time, vis: !document.getElementById('scrPause').classList.contains('hidden') }));
  await page.waitForTimeout(800);
  const t2 = await page.evaluate(() => BC.debug.world.time);
  // a tap on the canvas area under the pause panel must not reach the world
  const n0 = await L.evLen(page);
  await L.tap(cdp, page, { x: 20, y: (await page.viewportSize()).height - 20 });
  await page.waitForTimeout(200);
  const leaked = (await L.evSince(page, n0)).filter(e => /soft|right|wrong/.test(e.type));
  const v0 = await page.evaluate(() => BC.debug.voiceLog.length);
  await L.tapEl(cdp, page, '#btnResume');
  await page.waitForTimeout(700);
  const t3 = await page.evaluate(v => ({ mode: BC.debug.mode, said: BC.debug.voiceLog.slice(v).map(x => x.text) }), v0);
  log(dev, 'pause / resume (time frozen, prompt re-said)', t1.mode === 'paused' && t1.vis && Math.abs(t2 - t1.t) < 1e-6 && t3.mode === 'play' && t3.said.length >= 1 && leaked.length === 0, { t1, frozen: t2 - t1.t, t3, leaked: types(leaked) });
  // visibilitychange: hidden → paused, audio suspended
  await page.evaluate(() => BC.debug.audio().unlock());
  await page.waitForTimeout(200);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  const h = await page.evaluate(() => ({ mode: BC.debug.mode, ctx: BC.debug.audio().ctx && BC.debug.audio().ctx.state }));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  const v = await page.evaluate(() => ({ mode: BC.debug.mode, ctx: BC.debug.audio().ctx && BC.debug.audio().ctx.state, pauseShown: !document.getElementById('scrPause').classList.contains('hidden') }));
  log(dev, 'visibilitychange → pause + audio suspended', h.mode === 'paused' && h.ctx === 'suspended' && v.mode === 'paused' && v.pauseShown, { hidden: h, back: v });
  await L.tapEl(cdp, page, '#btnResume');
  // pause mid-flight then resume: flight continues and docks
  await L.waitReady(page);
  const n1 = await L.evLen(page);
  await tapIsle(cdp, page, await page.evaluate(() => BC.debug.answer().id));
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'launch'), n1, { timeout: 5000 });
  await page.waitForTimeout(300);
  await L.tapEl(cdp, page, '#btnPause');
  await page.waitForTimeout(600);
  await L.tapEl(cdp, page, '#btnResume');
  await L.waitEv(page, n1, 'dock', 10000);
  const dk = (await L.evSince(page, n1)).find(e => e.type === 'dock');
  log(dev, 'pause mid-flight → still docks', dk && dk.err <= 2, dk);
};
T.rotate = async ({ page, cdp, url, dev, d }) => {
  await L.setupTopic(page, url, { topic: 'colors', age: 4, seed: 16 });
  await INSTALL_READY(page);
  const vp = d.viewport, rot = { width: vp.height, height: vp.width };
  // mid-round (play)
  await page.setViewportSize(rot);
  await page.waitForTimeout(900);
  const bad1 = await outside(page);
  const n0 = await L.evLen(page);
  await L.waitReady(page);
  const a = await page.evaluate(() => BC.debug.answer().id);
  await tapIsle(cdp, page, a);
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'launch'), n0, { timeout: 5000 });
  // mid-flight: rotate back
  await page.waitForTimeout(350);
  await page.setViewportSize(vp);
  await L.waitEv(page, n0, 'dock', 10000);
  await page.waitForTimeout(300);
  const ev = await L.evSince(page, n0);
  const dock = ev.find(e => e.type === 'dock');
  const lp = await page.evaluate(() => { const w = BC.debug.world, m = w.isleById(w.chosen), p = w.landPt(m); return { dx: w.rocket.x - p.x, dy: w.rocket.y - p.y, state: w.rocket.state }; });
  await page.waitForTimeout(600);
  const bad2 = await outside(page);
  // nothing stuck: the round goes on to the next flight / finale
  await page.evaluate(() => BC.debug.setSpeed(4));
  const going = await page.waitForFunction(() => { const w = BC.debug.world; return L_READY() || w.phase === 'finale' || w.state !== 'round'; }, null, { timeout: 20000 }).then(() => true, () => false);
  await page.evaluate(() => BC.debug.setSpeed(1));
  log(dev, 'rotate mid-round + mid-flight', bad1.length === 0 && bad2.length === 0 && dock && dock.err <= 2 && Math.hypot(lp.dx, lp.dy) <= 3 && going, { bad1, bad2, dock: dock && { err: dock.err, time: dock.time }, rocketVsLand: lp, going });
  // rotate several times during the finale + wipe
  await page.evaluate(() => BC.debug.setSpeed(1));
  for (let i = 0; i < 4; i++) { await page.setViewportSize(i % 2 ? vp : rot); await page.waitForTimeout(450); }
  await page.setViewportSize(vp);
  await page.evaluate(() => { BC.debug.setBot(true, 1); BC.debug.setSpeed(4); });
  const r0 = await page.evaluate(() => BC.debug.world.round);
  const moved = await page.waitForFunction(r => BC.debug.world.round !== r || BC.debug.world.state === 'talk', r0, { timeout: 40000 }).then(() => true, () => false);
  await page.evaluate(() => { BC.debug.setBot(false); BC.debug.setSpeed(1); });
  log(dev, 'rotate ×4 then continue (not stuck)', moved, await L.state(page));
};

(async () => {
  const devs = (process.argv[2] && process.argv[2] !== 'all') ? process.argv[2].split(',') : Object.keys(L.DEVICES);
  const tests = process.argv[3] ? process.argv[3].split(',') : Object.keys(T);
  const srv = await L.serve(); const url = srv.url;
  const browser = await L.launch();
  await Promise.all(devs.map(async dev => {
    const S = await L.open(browser, dev);
    for (const name of tests) {
      const e0 = S.errors.length;
      try { await T[name]({ page: S.page, cdp: S.cdp, url, dev, d: S.d }); }
      catch (e) { let st = ''; try { st = JSON.stringify(await L.state(S.page)); } catch (x) {} log(dev, name + ' EXCEPTION', false, e.message.split('\n')[0] + ' ' + st); }
      const errs = S.errors.slice(e0);
      if (errs.length) log(dev, name + ' console', false, errs.slice(0, 4));
    }
    await S.ctx.close();
  }));
  await browser.close(); srv.close();
  require('fs').writeFileSync(__dirname + '/../out/qa/out_play.json', JSON.stringify(out, null, 1));
})();
