// Functional QA probe (independent of functional.js) — REAL CDP touch on isMobile/hasTouch contexts.
//   node tests/e2e/qa_probe.js [group ...]
// Groups: slowtap wobble beside multi pauseseesaw rotate tts gate talk tapspam still bot robin talk3 coco
// (palm seesaw: w.seesaw / seesawPose(); events pad, cocoFall, thunk, launch, cocoGrow — no hoist / hook / beam)
// Report-only: prints JSON findings per group; never edits the game.
const { chromium } = require('playwright');
const serve = require('./serve');
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, '..', 'out', 'qa'); fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  iphoneP: { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 },
  iphoneL: { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 },
  ipadL: { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
};
const ONLY = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let srv, browser;
const R = {};
function log(g, k, v) { (R[g] = R[g] || {})[k] = v; console.log(`[${g}] ${k}: ${JSON.stringify(v).slice(0, 900)}`); }

const FAKE_TTS = () => {
  window.__tts = [];
  function U(t) { this.text = t; this.lang = ''; this.volume = 1; this.rate = 1; this.pitch = 1; }
  window.SpeechSynthesisUtterance = U;
  const synth = {
    speaking: false, paused: false, pending: false, _cur: null, onvoiceschanged: null,
    getVoices() { return [{ name: 'Samantha', lang: 'en-US', localService: true, default: true, voiceURI: 's' }, { name: 'Linh', lang: 'vi-VN', localService: true, voiceURI: 'l' }]; },
    addEventListener() {}, removeEventListener() {},
    speak(u) {
      if (this._cur) { /* real engines queue; the game never calls speak while speaking */ }
      this._cur = u; this.speaking = true;
      const rec = { text: u.text, t0: performance.now(), end: null }; u._rec = rec; window.__tts.push(rec);
      setTimeout(() => { if (this._cur === u && u.onstart) u.onstart({}); }, 30);
      u._timer = setTimeout(() => { if (this._cur !== u) return; this._cur = null; this.speaking = false; rec.end = 'end'; rec.t1 = performance.now(); if (u.onend) u.onend({}); }, 350 + 65 * u.text.length);
    },
    cancel() { const u = this._cur; if (u) { clearTimeout(u._timer); this._cur = null; this.speaking = false; u._rec.end = 'cancel'; u._rec.t1 = performance.now(); if (u.onerror) u.onerror({ error: 'interrupted' }); } },
    pause() {}, resume() {}
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
};

async function open(dev, q = '', opt = {}) {
  const ctx = opt.ctx || await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.dpr, isMobile: true, hasTouch: true, locale: 'en-US' });
  if (opt.init) await ctx.addInitScript(opt.init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e)));
  await page.goto(srv.url + (q ? '?' + q : ''));
  await page.waitForFunction(() => window.OT && OT.debug && OT.debug.mode === 'title', null, { timeout: 15000 });
  await page.evaluate(() => {
    window.__ev = [];
    const w = OT.debug.world, o = w._emit;
    w._emit = function (e) { window.__ev.push(Object.assign({ wt: this.time, ph: this.phase, at: performance.now() }, e, { block: undefined, want: undefined, talk: undefined })); return o.call(this, e); };
  });
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, errors, cdp, dev, close: () => ctx.close() };
}
async function touch(cdp, type, pts) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id || 0, radiusX: 4, radiusY: 4, force: 1 })) }); }
async function tapAt(c, p, ms = 70) { await touch(c.cdp, 'touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(ms); await touch(c.cdp, 'touchEnd', []); }
async function drag(c, from, to, o = {}) {
  const steps = o.steps || 12, dt = o.dt || 16;
  await touch(c.cdp, 'touchStart', [{ x: from.x, y: from.y, id: 1 }]);
  for (let k = 1; k <= steps; k++) { const u = k / steps; await touch(c.cdp, 'touchMove', [{ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u, id: 1 }]); await sleep(dt); }
  if (o.hold) await sleep(o.hold);
  if (!o.keep) await touch(c.cdp, 'touchEnd', []);
}
const ev = (c, types) => c.page.evaluate(t => window.__ev.filter(e => !t || t.includes(e.type)).map(e => ({ t: e.type, id: e.pieceId, right: e.pieceId != null ? e.pieceId === OT.debug.answerId() || e.right : e.right, wt: +e.wt.toFixed(2), via: e.via })), types || null);
const clearEv = c => c.page.evaluate(() => { window.__ev = []; });
const st = c => c.page.evaluate(() => { const w = OT.debug.world; return { mode: OT.debug.mode, state: w.state, phase: w.phase, round: w.round, level: w.level, ask: w.ask, tower: w.tower ? w.tower.blocks.length : 0, misses: w.misses, askMisses: w.askMisses, seesaw: w.seesaw && { ph: w.seesaw.phase, pid: w.seesaw.pieceId, coco: w.seesaw.coco ? w.seesaw.coco.state : null }, locked: w._locked(), pieces: w.pieces.filter(p => p.askIdx === w.ask).map(p => p.state).join() }; });
async function waitAsk(c, timeout = 25000) {
  await c.page.waitForFunction(() => { const w = OT.debug.world; return (OT.debug.mode === 'play') && w.state === 'round' && w.phase === 'ask' && OT.debug.answerId() != null && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout });
  await sleep(80);
}
const pieces = c => c.page.evaluate(() => { const w = OT.debug.world, a = OT.debug.answerId(); return w.pieces.filter(p => p.askIdx === w.ask && p.state !== 'out').map(p => Object.assign({ id: p.id, right: p.id === a, state: p.state, glow: p.glow || 0 }, OT.debug.pieceScreen(p.id))); });
const right = async c => (await pieces(c)).find(p => p.right);
const wrong = async c => (await pieces(c)).find(p => !p.right);
async function begin(c, speed = 4) { await c.page.evaluate(s => { OT.debug.setSpeed(s); OT.debug.startGame(); }, speed); await waitAsk(c); await c.page.evaluate(() => OT.debug.setSpeed(1)); }
const waitEv = (c, t, timeout = 5000) => c.page.waitForFunction(t => window.__ev.some(e => e.type === t), t, { timeout }).then(() => true).catch(() => false);
const settle = (c, timeout = 8000) => c.page.waitForFunction(() => { const w = OT.debug.world; return w.phase === 'ask' && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout }).then(() => true).catch(() => false);
const vis = (c, id) => c.page.evaluate(i => { const e = document.getElementById(i); return !!e && !e.classList.contains('hidden') && e.getBoundingClientRect().width > 0; }, id);
async function elC(c, sel) { const bb = await c.page.locator(sel).first().boundingBox(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }; }
const hidePage = (c, h) => c.page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, h);

const G = {};
/* 1. slow tap: a 4-year-old presses the right block and lifts after 0.4–1.2 s without moving. */
G.slowtap = async () => {
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    await begin(c);
    for (const ms of [150, 300, 420, 600, 900, 1300]) {
      await settle(c); await clearEv(c);
      const r = await right(c), n0 = (await st(c)).tower;
      await tapAt(c, r, ms);
      await sleep(2200);
      const e = await ev(c, ['tapPiece', 'grab', 'drop', 'miss', 'stack', 'wrong']);
      log('slowtap', `${d.name} hold ${ms} ms on RIGHT block`, { events: e.map(x => x.t).join('>'), tower: `${n0}→${(await st(c)).tower}` });
      if ((await st(c)).phase !== 'ask') { await c.page.evaluate(() => OT.debug.setSpeed(4)); await settle(c, 20000); await c.page.evaluate(() => OT.debug.setSpeed(1)); }
    }
    const lines = await c.page.evaluate(() => OT.Voice.log.slice(-30).map(l => l.text));
    log('slowtap', `${d.name} last lines`, lines);
    log('slowtap', `${d.name} errors`, c.errors);
    await c.close();
  }
};
/* 2. a wobbly tap: 10–30 px within 0.25 s. */
G.wobble = async () => {
  const d = DEV.iphoneP; const c = await open(d, 'mute=1&seed=13&age=4');
  await begin(c);
  const s = await c.page.evaluate(() => OT.debug.view().s);
  for (const px of [6, 12, 18, 23, 30]) {   // CSS px of finger slide
    await settle(c); await clearEv(c);
    const r = await right(c);
    await touch(c.cdp, 'touchStart', [{ x: r.x, y: r.y, id: 1 }]); await sleep(60);
    await touch(c.cdp, 'touchMove', [{ x: r.x + px * 0.6, y: r.y - px * 0.8, id: 1 }]); await sleep(60);
    await touch(c.cdp, 'touchEnd', []);
    await sleep(2200);
    log('wobble', `${px} CSS px (${(px / s).toFixed(0)} logical) slide in 0.12 s`, (await ev(c, ['tapPiece', 'grab', 'miss', 'stack', 'wrong'])).map(x => x.t).join('>'));
    if ((await st(c)).phase !== 'ask') { await c.page.evaluate(() => OT.debug.setSpeed(4)); await settle(c, 20000); await c.page.evaluate(() => OT.debug.setSpeed(1)); }
  }
  log('wobble', 'errors', c.errors); await c.close();
};
/* 3. drag release positions: above the top, beside (just outside), far beside, below the top on the column, back on grass. */
G.beside = async () => {
  for (const d of [DEV.iphoneP, DEV.ipadL, DEV.iphoneL]) {
    const c = await open(d, 'mute=1&seed=21&age=4');
    await begin(c);
    const geo = async () => c.page.evaluate(() => { const w = OT.debug.world, L = w.layout, D = L.drop, t = w.towerTop(); const S = OT.debug.toScreen; return { D: { x0: S(D.x0, 0).x, x1: S(D.x1, 0).x, y1: S(0, D.y1).y }, top: S(t.x, t.y), ground: S(0, L.groundY).y, W: innerWidth, H: innerHeight }; });
    const cases = [['above', g => ({ x: g.top.x, y: g.top.y - 80 })], ['beside +60 css', g => ({ x: g.D.x1 + 60, y: g.top.y - 40 })], ['below top on column', g => ({ x: g.top.x, y: Math.min(g.ground - 20, g.top.y + 60) })], ['far beside', g => ({ x: Math.min(g.W - 10, g.D.x1 + 160), y: g.top.y - 60 })]];
    for (const [name, f] of cases) {
      await settle(c); await clearEv(c);
      const g = await geo(), r = await right(c), n0 = (await st(c)).tower;
      const to = f(g);
      await drag(c, r, to, { steps: 14, dt: 18 });
      await sleep(2500);
      const e = await ev(c, ['grab', 'drop', 'pad', 'launch', 'miss', 'land', 'stack', 'wrong']);
      log('beside', `${d.name} release ${name} at ${Math.round(to.x)},${Math.round(to.y)} (drop x ${Math.round(g.D.x0)}..${Math.round(g.D.x1)}, y1 ${Math.round(g.D.y1)})`, { events: e.map(x => x.t + (x.via ? '/' + x.via : '')).join('>'), tower: `${n0}→${(await st(c)).tower}` });
      if ((await st(c)).phase !== 'ask') { await c.page.evaluate(() => OT.debug.setSpeed(4)); await settle(c, 20000); await c.page.evaluate(() => OT.debug.setSpeed(1)); }
    }
    log('beside', `${d.name} errors`, c.errors); await c.close();
  }
};
/* 4. multi-finger */
G.multi = async () => {
  const d = DEV.ipadP; const c = await open(d, 'mute=1&seed=33&age=4');
  await begin(c);
  await c.page.evaluate(() => { window.__pl = []; ['pointerdown', 'pointerup', 'pointercancel'].forEach(t => document.getElementById('game').addEventListener(t, e => window.__pl.push(t + '#' + e.pointerId + (e.isPrimary ? 'P' : '')))); });
  let ps = await pieces(c), r = ps.find(p => p.right), w = ps.find(p => !p.right);
  // two fingers land together on two blocks, lift together
  await clearEv(c);
  await touch(c.cdp, 'touchStart', [{ x: w.x, y: w.y, id: 1 }, { x: r.x, y: r.y, id: 2 }]); await sleep(80); await touch(c.cdp, 'touchEnd', []);
  await sleep(2400);
  log('multi', 'two fingers down together on wrong+right block (palm)', { events: (await ev(c, ['tapPiece', 'grab', 'miss', 'stack', 'wrong'])).map(x => x.t + ':' + (x.right ? 'R' : 'W')).join('>'), st: await st(c) });
  await c.page.evaluate(() => OT.debug.setSpeed(4)); await settle(c, 20000); await c.page.evaluate(() => OT.debug.setSpeed(1));
  // finger 1 drags the right block (moving); finger 2 taps the wrong one meanwhile; finger 2 lifts; finger 1 releases above tower
  await clearEv(c);
  ps = await pieces(c); r = ps.find(p => p.right); w = ps.find(p => !p.right);
  const top = await c.page.evaluate(() => { const t = OT.debug.world.towerTop(); return OT.debug.toScreen(t.x, t.y - 90); });
  await touch(c.cdp, 'touchStart', [{ x: r.x, y: r.y, id: 1 }]);
  for (let k = 1; k <= 5; k++) { await touch(c.cdp, 'touchMove', [{ x: r.x + (top.x - r.x) * k / 10, y: r.y + (top.y - r.y) * k / 10, id: 1 }]); await sleep(16); }
  const mid = { x: r.x + (top.x - r.x) * 0.5, y: r.y + (top.y - r.y) * 0.5 };
  await touch(c.cdp, 'touchStart', [{ ...mid, id: 1 }, { x: w.x, y: w.y, id: 2 }]); await sleep(60);
  await touch(c.cdp, 'touchEnd', [{ x: w.x, y: w.y, id: 2 }]);   // finger 2 lifts, finger 1 still down
  for (let k = 6; k <= 10; k++) { await touch(c.cdp, 'touchMove', [{ x: r.x + (top.x - r.x) * k / 10, y: r.y + (top.y - r.y) * k / 10, id: 1 }]); await sleep(16); }
  await touch(c.cdp, 'touchEnd', []);
  await sleep(2400);
  log('multi', '2nd finger taps wrong block during a moving drag', { events: (await ev(c, ['tapPiece', 'grab', 'drop', 'miss', 'stack', 'wrong'])).map(x => x.t + ':' + (x.right ? 'R' : 'W')).join('>') });
  log('multi', 'pointer log', await c.page.evaluate(() => window.__pl));
  log('multi', 'errors', c.errors); await c.close();
};
/* 5. pause mid-seesaw-send / resume */
G.pauseseesaw = async () => {
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    await begin(c); await clearEv(c);
    const r = await right(c), n0 = (await st(c)).tower;
    await tapAt(c, r, 60); await sleep(350);
    const s1 = await st(c);
    const pb = await elC(c, '#btnPause'); await c.page.touchscreen.tap(pb.x, pb.y); await sleep(1500);
    const s2 = await st(c);
    const rb = await elC(c, '#btnResume'); await c.page.touchscreen.tap(rb.x, rb.y); await sleep(2500);
    const s3 = await st(c);
    log('pauseseesaw', d.name, { during: s1, paused: s2, after: s3, events: (await ev(c, ['tapPiece', 'pad', 'cocoFall', 'thunk', 'launch', 'land', 'stack'])).map(x => x.t).join('>'), towerGrew: s3.tower === n0 + 1 || s3.round > s1.round });
    // pause during a drag (finger down) then lift the finger on the pause screen
    await settle(c, 8000); await clearEv(c);
    const r2 = await right(c);
    await touch(c.cdp, 'touchStart', [{ x: r2.x, y: r2.y, id: 1 }]);
    for (let k = 1; k <= 6; k++) { await touch(c.cdp, 'touchMove', [{ x: r2.x, y: r2.y - k * 15, id: 1 }]); await sleep(16); }
    await hidePage(c, true); await sleep(200);
    await touch(c.cdp, 'touchEnd', []); await hidePage(c, false); await sleep(600);
    const sv = await st(c);
    const rb2 = await elC(c, '#btnResume'); await c.page.touchscreen.tap(rb2.x, rb2.y); await sleep(1500);
    log('pauseseesaw', d.name + ' visibility hidden mid-drag', { paused: sv.mode, pieces: sv.pieces, after: await st(c), events: (await ev(c)).map(x => x.t).join('>') });
    log('pauseseesaw', d.name + ' errors', c.errors); await c.close();
  }
};
/* 6. rotation mid-seesaw-send (each phase) and mid-bounce: nothing stuck, items inside */
G.rotate = async () => {
  const pairs = [[DEV.iphoneP, DEV.iphoneL], [DEV.ipadL, DEV.ipadP]];
  for (const [a, b] of pairs) {
    for (const [kind, delay] of [['right', 120], ['right', 450], ['right', 850], ['wrong', 450], ['wrong', 1200]]) {
      const c = await open(a, 'mute=1&seed=13&age=4');
      await begin(c); await clearEv(c);
      const p = kind === 'right' ? await right(c) : await wrong(c);
      await tapAt(c, p, 60); await sleep(delay);
      const before = await st(c);
      await c.page.setViewportSize(b.viewport); await sleep(2600);
      const after = await st(c);
      const audit = await c.page.evaluate(() => { const w = OT.debug.world, v = OT.debug.view(), out = []; for (const p of w.pieces) { if (p.state === 'out') continue; const s = OT.debug.toScreen(p.x, p.y); if (s.x < 0 || s.x > innerWidth || s.y < 0 || s.y > innerHeight) out.push({ id: p.id, st: p.state, s }); } const h = w.seesaw, S = w.layout.seesaw, hs = OT.debug.toScreen(S.x, S.y), K = h && h.coco; return { off: out, seesaw: h && { ph: h.phase, pid: h.pieceId, rot: +h.rot.toFixed(3), x: Math.round(hs.x), y: Math.round(hs.y), on: hs.x >= 0 && hs.x <= innerWidth && hs.y >= 0 && hs.y <= innerHeight, coco: K && K.state !== 'gone' ? { st: K.state, a: +K.a.toFixed(2) } : null, crown: h.crown.map(k => +k.grow.toFixed(2)) } }; });
      const e = (await ev(c, ['tapPiece', 'pad', 'cocoFall', 'thunk', 'launch', 'land', 'stack', 'wrong'])).map(x => x.t).join('>');
      await c.page.evaluate(() => OT.debug.setSpeed(4));
      const ok = await settle(c, 20000);
      log('rotate', `${a.name}→${b.name} ${kind} +${delay} ms (seesaw ${before.seesaw && before.seesaw.ph})`, { e, after: { phase: after.phase, tower: after.tower, pieces: after.pieces }, audit, recovers: ok, err: c.errors });
      await c.close();
    }
  }
};
/* 7. fake TTS at speed 1, bot plays: is every prompt actually spoken to the end (not cancelled)? */
G.tts = async () => {
  for (const [lang, d, age] of [['en', DEV.iphoneP, 4], ['vi', DEV.ipadL, 3]]) {
    const c = await open(d, `seed=5&age=${age}&lang=${lang}`, { init: FAKE_TTS });
    const pb = await elC(c, '#btnPlay'); await c.page.touchscreen.tap(pb.x, pb.y); await sleep(300);
    await c.page.evaluate(() => OT.debug.setBot(true, 0.75));
    const T0 = Date.now();
    await c.page.waitForFunction(() => OT.debug.world.level >= 2 || OT.debug.mode === 'done', null, { timeout: 420000, polling: 1000 }).catch(() => {});
    const res = await c.page.evaluate(lang => {
      const tts = window.__tts, asks = window.__ev.filter(e => e.type === 'ask');
      const variants = (key, params) => { const s = new Set(); for (let i = 0; i < 48; i++) s.add(OT.I18N.t(lang, key, Object.assign({ child: '' }, params || {}), () => (i + 0.5) / 48)); return [...s].map(t => OT.Voice.spoken(lang, t)); };
      const out = { asks: asks.length, full: 0, cut: 0, never: 0, cutSamples: [], neverSamples: [], gapToTap: [] };
      for (const a of asks) {
        const V = variants(a.promptKey, a.params);
        const recs = tts.filter(r => r.t0 >= a.at - 50 && r.t0 < a.at + 15000 && V.some(v => r.text === v || r.text.endsWith(v)));
        if (!recs.length) { out.never++; if (out.neverSamples.length < 4) out.neverSamples.push({ key: a.promptKey, near: tts.filter(r => r.t0 >= a.at - 50).slice(0, 3).map(r => r.text + ' [' + r.end + ']') }); continue; }
        if (recs.some(r => r.end === 'end')) out.full++; else { out.cut++; if (out.cutSamples.length < 4) out.cutSamples.push({ text: recs[0].text, by: tts.filter(r => r.t0 > recs[0].t0).slice(0, 2).map(r => r.text) }); }
      }
      const cancels = tts.filter(r => r.end === 'cancel');
      out.cancelled = cancels.length; out.total = tts.length; out.cancelSamples = cancels.slice(0, 8).map(r => r.text);
      out.sea = tts.filter(r => /\b(sea|reef|octopus|bubble|pearl|starfish|jellyfish|shell|coral|ocean|underwater)\b|biển|san hô|bạch tuộc|bong bóng|ngọc trai|sao biển|con sứa|vỏ sò/i.test(r.text)).map(r => r.text);
      out.stats = OT.debug.stats; out.level = OT.debug.world.level;
      return out;
    }, lang);
    log('tts', `${lang} age ${age} ${d.name} (${((Date.now() - T0) / 1000) | 0} s real)`, res);
    log('tts', `${lang} errors`, c.errors);
    await c.close();
  }
};
/* 8. parent gate & settings persistence & flags */
G.gate = async () => {
  const d = DEV.ipadP; const c = await open(d, 'mute=1');
  const g = await elC(c, '#btnParents');
  const res = {};
  for (const ms of [100, 600, 1500, 1900]) { await touch(c.cdp, 'touchStart', [g]); await sleep(ms); await touch(c.cdp, 'touchEnd', []); await sleep(250); res['hold' + ms] = await vis(c, 'scrSettings'); }
  // two quick taps ("double tap") + a tap while another finger rests
  await c.page.touchscreen.tap(g.x, g.y); await sleep(80); await c.page.touchscreen.tap(g.x, g.y); await sleep(250); res.doubleTap = await vis(c, 'scrSettings');
  await touch(c.cdp, 'touchStart', [g]); await sleep(2200); await touch(c.cdp, 'touchEnd', []); await sleep(300); res.hold2200 = await vis(c, 'scrSettings');
  log('gate', 'opens?', res);
  // settings: age 6, VI, name, sound off, volume 40
  await c.page.locator('#ageChips [data-age="6"]').tap(); await c.page.locator('#scrSettings [data-lang="vi"]').tap();
  await c.page.locator('#inpName').fill('Mầm'); await c.page.locator('#optSfx').evaluate(e => { e.checked = false; e.dispatchEvent(new Event('change')); });
  await c.page.evaluate(() => { const e = document.getElementById('optVolume'); e.value = 40; e.dispatchEvent(new Event('input')); });
  await c.page.locator('#btnSettingsDone').tap();
  await c.page.reload(); await c.page.waitForFunction(() => OT.debug && OT.debug.mode === 'title');
  log('gate', 'after reload', await c.page.evaluate(() => ({ s: OT.debug.getState().settings, ls: localStorage.getItem('ot:settings'), age: document.getElementById('titleAge').textContent, logo: document.getElementById('logo1').textContent })));
  // URL flags never saved: ?lang=en&age=3 then change name in settings → saved lang/age must stay vi / 6
  await c.page.goto(srv.url + '?mute=1&lang=en&age=3&speed=3&seed=9'); await c.page.waitForFunction(() => OT.debug && OT.debug.mode === 'title');
  const g2 = await elC(c, '#btnParents'); await touch(c.cdp, 'touchStart', [g2]); await sleep(2200); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  const chipOn = await c.page.evaluate(() => [...document.querySelectorAll('#ageChips .chip.on')].map(b => b.dataset.age));
  await c.page.locator('#inpName').fill('Bo'); await c.page.locator('#btnSettingsDone').tap();
  log('gate', 'with ?lang=en&age=3: saved', await c.page.evaluate(() => JSON.parse(localStorage.getItem('ot:settings'))));
  log('gate', 'with ?lang=en&age=3: settings chip shows age', chipOn);
  // the settings language chip under ?lang=en: which one is lit?
  log('gate', 'lang chips lit in settings under ?lang=en', await c.page.evaluate(() => [...document.querySelectorAll('#scrSettings [data-lang].on')].map(b => b.dataset.lang)));
  log('gate', 'errors', c.errors); await c.close();
};
/* 9. Talk time: wrong first, re-ask glow, empty-room pause */
G.talk = async () => {
  const d = DEV.iphoneL; const c = await open(d, 'mute=1&seed=71&age=4');
  await c.page.evaluate(() => { OT.debug.setBot(true, 1); OT.debug.setSpeed(10); OT.debug.startGame(); });
  await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'talk'), null, { timeout: 120000 });
  await c.page.evaluate(() => { OT.debug.setBot(false); OT.debug.setSpeed(1); });
  await sleep(500);
  const tk = await c.page.evaluate(() => { const t = OT.debug.world.talk; return { a: t.answerId, ids: t.choices.map(c => c.id), btn: [...document.querySelectorAll('#talkChoices button')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.id, Math.round(r.width), Math.round(r.height), Math.round(r.top), Math.round(r.bottom)]; }), panel: document.querySelector('.talk-panel').getBoundingClientRect().toJSON(), vh: innerHeight, mic: !document.getElementById('btnMic').classList.contains('hidden') }; });
  log('talk', 'layout iphone-landscape', tk);
  // speed up to see re-asks + glow + empty-room pause
  await c.page.evaluate(() => OT.debug.setSpeed(6)); await clearEv(c);
  await c.page.waitForFunction(() => OT.debug.mode === 'paused' || window.__ev.filter(e => e.type === 'talkAsk').length >= 4, null, { timeout: 60000 }).catch(() => {});
  log('talk', 'no answer', { mode: await c.page.evaluate(() => OT.debug.mode), asks: (await ev(c, ['talkAsk'])).map(x => x.wt), glow: await c.page.evaluate(() => [...document.querySelectorAll('#talkChoices button.glow')].map(b => b.dataset.id)) });
  await c.page.evaluate(() => OT.debug.setSpeed(1));
  if (await vis(c, 'scrPause')) { const rb = await elC(c, '#btnResume'); await c.page.touchscreen.tap(rb.x, rb.y); await sleep(400); }
  const wrongId = tk.ids.find(i => i !== tk.a);
  await clearEv(c);
  { const q = await elC(c, `#talkChoices button[data-id="${wrongId}"]`); await c.page.touchscreen.tap(q.x, q.y); } await sleep(400);
  const after = await c.page.evaluate(() => ({ cls: [...document.querySelectorAll('#talkChoices button')].map(b => b.dataset.id + ':' + b.className), line: OT.Voice.log.slice(-1)[0].text }));
  { const q = await elC(c, `#talkChoices button[data-id="${tk.a}"]`); await c.page.touchscreen.tap(q.x, q.y); } await sleep(300);
  log('talk', 'wrong tap then right tap', { after, events: (await ev(c, ['talkResult'])).length, res: await c.page.evaluate(() => window.__ev.filter(e => e.type === 'talkResult').map(e => e.correct)) });
  await sleep(4000);
  log('talk', 'state after', await st(c));
  log('talk', 'errors', c.errors); await c.close();
};
/* 10. spam: rapid taps everywhere during seesaw sends / bounce / done sequence */
G.tapspam = async () => {
  const d = DEV.iphoneP; const c = await open(d, 'mute=1&seed=44&age=3');
  await begin(c);
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < 45000) {
    const ps = await pieces(c);
    const tgt = ps.length ? ps[n % ps.length] : { x: 200, y: 600 };
    await tapAt(c, { x: tgt.x + (n % 3 - 1) * 8, y: tgt.y }, 30); n++;
    await sleep(90);
  }
  const s = await st(c);
  const e = await c.page.evaluate(() => { const n = t => window.__ev.filter(e => e.type === t).length; return { stack: n('stack'), wrong: n('wrong'), roundDone: n('roundDone'), locked: n('locked'), hint: n('hint'), miss: n('miss') }; });
  await sleep(4000);
  const ok = await settle(c, 15000);
  log('tapspam', `${n} taps in 45 s`, { e, s, recovers: ok, stars: await c.page.evaluate(() => OT.debug.world.stars), err: c.errors });
  await c.close();
};
/* 11. a thumb resting on a block (still drag) */
G.still = async () => {
  const d = DEV.ipadL; const c = await open(d, 'mute=1&seed=13&age=4');
  await begin(c); await clearEv(c);
  const w = await wrong(c), r = await right(c);
  await touch(c.cdp, 'touchStart', [{ x: w.x, y: w.y, id: 1 }]); await sleep(7000);
  const mid = await st(c);
  await touch(c.cdp, 'touchEnd', []); await sleep(1500);
  log('still', 'finger rests 7 s on a WRONG block, lifts', { mid, events: (await ev(c)).map(x => x.t).join('>'), lines: await c.page.evaluate(() => OT.Voice.log.slice(-3).map(l => l.text)) });
  // resting thumb 2 s on one block + other finger taps the right one
  await settle(c); await clearEv(c);
  await c.page.evaluate(() => { window.__pl = []; const t0 = performance.now(); ['pointerdown', 'pointerup', 'pointercancel', 'pointermove'].forEach(t => document.getElementById('game').addEventListener(t, e => window.__pl.push(t + '#' + e.pointerId + (e.isPrimary ? 'P' : '') + '@' + Math.round(performance.now() - t0) + ' ' + Math.round(e.clientX) + ',' + Math.round(e.clientY)))); });
  await touch(c.cdp, 'touchStart', [{ x: w.x, y: w.y, id: 1 }]); await sleep(1800);
  await touch(c.cdp, 'touchStart', [{ x: w.x, y: w.y, id: 1 }, { x: r.x, y: r.y, id: 2 }]); await sleep(70);
  await touch(c.cdp, 'touchEnd', [{ x: r.x, y: r.y, id: 2 }]); await sleep(2500);   // finger 2 lifts after 70 ms, thumb stays
  await touch(c.cdp, 'touchEnd', []); await sleep(500);
  log('still', 'thumb rests 1.8 s, other finger taps right block', (await ev(c, ['tapPiece', 'grab', 'miss', 'stack', 'wrong'])).map(x => x.t + ':' + (x.right ? 'R' : 'W')).join('>'));
  log('still', 'pointer log', await c.page.evaluate(() => window.__pl.filter(x => !x.startsWith('pointermove')).concat(window.__pl.filter(x => x.startsWith('pointermove')).slice(0, 4))));
  log('still', 'errors', c.errors); await c.close();
};
/* 12. bot sessions per age, full: timings & stuck detection; old words; done screen; Play again */
G.bot = async () => {
  const runs = [[3, 'en', DEV.iphoneP], [4, 'vi', DEV.iphoneL], [5, 'en', DEV.ipadP], [7, 'vi', DEV.ipadL]];
  await Promise.all(runs.map(async ([age, lang, d]) => {
    const c = await open(d, `mute=1&seed=${300 + age}&age=${age}&lang=${lang}`);
    await c.page.evaluate(() => { OT.debug.setBot(true, 0.6); OT.debug.setSpeed(16); OT.debug.startGame(); });
    const ok = await c.page.waitForFunction(() => OT.debug.mode === 'done', null, { timeout: 240000, polling: 500 }).then(() => true).catch(() => false);
    const res = await c.page.evaluate(() => {
      const E = window.__ev, n = t => E.filter(e => e.type === t).length;
      // longest gap between asks (game s) and per-chapter durations
      const lv = E.filter(e => e.type === 'level' || e.type === 'levelDone').map(e => [e.type, +e.wt.toFixed(1)]);
      let gap = 0, last = 0; for (const e of E) if (e.type === 'ask' || e.type === 'talk') { gap = Math.max(gap, e.wt - last); last = e.wt; }
      const vl = OT.Voice.log.map(l => l.text);
      const old = vl.filter(t => /\b(sea|reef|octopus|bubbles?|pearls?|starfish|jellyfish|puffer|shells?|coral|ocean|underwater|cake|koala|candles?|cherr(y|ies)|farm|barn|hoist|crates?|carrots?|bunny|hens?|sunflowers?|hay bales?)\b|thùng|cà rốt|nông trại|ròng rọc|biển|san hô|bạch tuộc|bong bóng|ngọc trai|sao biển|con sứa|vỏ sò|bánh kem|gấu túi/i.test(t));
      return { stats: OT.debug.stats, levels: OT.debug.world.levels, time: +OT.debug.world.time.toFixed(0), lv, maxGap: +gap.toFixed(1), counts: { round: n('round'), stack: n('stack'), wrong: n('wrong'), hint: n('hint'), talk: n('talk'), bird: n('bird'), gust: n('gust'), stars: OT.debug.world.stars }, old: [...new Set(old)].slice(0, 6), done: document.getElementById('doneTitle').textContent };
    });
    log('bot', `age ${age} ${lang} ${d.name} done=${ok}`, res);
    if (ok) { const b = await elC(c, '#btnAgain'); await c.page.touchscreen.tap(b.x, b.y); await sleep(800); log('bot', `age ${age} play again`, await st(c)); }
    log('bot', `age ${age} errors`, c.errors);
    await c.close();
  }));
};
/* 13. sparrow (bird) + super hop at speed 1 on iPhone portrait; tap Mimo mid-hop; tap bubble */
G.robin = async () => {
  const d = DEV.iphoneP; const c = await open(d, 'mute=1&seed=41&age=3');
  await c.page.evaluate(() => { const w = OT.debug.world, o = w._emit; w._emit = function (e) { if (e.type === 'bird' && !window.__bs) { window.__bs = 1; OT.debug.setBot(false); OT.debug.setSpeed(1); this.cancelDrag(); } return o.call(this, e); }; OT.debug.setBot(true, 1); OT.debug.setSpeed(8); OT.debug.startGame(); });
  const came = await c.page.waitForFunction(() => { const B = OT.debug.world.bird; return B && B.state === 'sit'; }, null, { timeout: 150000, polling: 50 }).then(() => true).catch(() => false);
  await c.page.evaluate(() => { OT.debug.setBot(false); OT.debug.setSpeed(1); OT.debug.world.cancelDrag(); });
  if (came) {
    await sleep(300);
    const b = await c.page.evaluate(() => { const s = OT.debug.birdScreen(), w = OT.debug.world; return { s, hit: w.birdHit && w.birdHit(), under: (document.elementFromPoint(s.x, s.y) || {}).id }; });
    // tap a bit off-centre (a child's finger) — 25 CSS px below
    await clearEv(c);
    await tapAt(c, { x: b.s.x + 10, y: b.s.y + 25 }, 80); await sleep(300);
    log('robin', 'tap 25 px below robin centre', { b, events: (await ev(c)).map(x => x.t).join('>') });
  } else log('robin', 'robin never sat', await st(c));
  // run to a tower top and tap Mimo mid-hop
  await c.page.evaluate(() => { OT.debug.setBot(true, 1); OT.debug.setSpeed(2); });
  await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'superHop'), null, { timeout: 60000 }).catch(() => {});
  await c.page.evaluate(() => OT.debug.setBot(false));
  const m = await c.page.evaluate(() => OT.debug.mimoScreen());
  await clearEv(c);
  if (m) await tapAt(c, m, 60);
  await sleep(3000);
  log('robin', 'tap Mimo mid super hop', { events: (await ev(c)).map(x => x.t).join('>'), st: await st(c) });
  log('robin', 'errors', c.errors); await c.close();
};
/* 14. Talk answers per age with a perfect bot: is the answer id always right? */
G.talk3 = async () => {
  for (const age of [3, 4]) for (const seed of [303, 11]) {
    const c = await open(DEV.iphoneP, `mute=1&seed=${seed}&age=${age}`);
    await c.page.evaluate(() => { OT.debug.setBot(true, 1); OT.debug.setSpeed(16); OT.debug.startGame(); });
    await c.page.waitForFunction(() => OT.debug.mode === 'done', null, { timeout: 200000, polling: 500 }).catch(() => {});
    log('talk3', `age ${age} seed ${seed} skill 1`, await c.page.evaluate(() => ({ bot: OT.debug.bot && OT.debug.bot.stats && { talks: OT.debug.bot.stats.talks, talkRight: OT.debug.bot.stats.talkRight }, res: window.__ev.filter(e => e.type === 'talkResult').map(e => e.correct), talks: window.__ev.filter(e => e.type === 'talk').length })));
    await c.close();
  }
};

/* 15. coconut audit: 20 sends per device at speed 1 — the coconut's whole life (fall, bounce, roll, fade), where it is when the
 * next ask opens, and every frame it is visible (a > 0.3) over a resting block. */
G.coco = async () => {
  for (const d of [DEV.iphoneP, DEV.iphoneL, DEV.ipadP, DEV.ipadL]) {
    const c = await open(d, 'mute=1&seed=55&age=5');
    await c.page.evaluate(() => {
      window.__cr = { frames: 0, over: [], atAsk: [], life: [], offRight: 0 };
      const loop = () => {
        const w = OT.debug.world, S = w.seesaw;
        if (S && S.coco && S.coco.state !== 'gone') {
          const K = S.coco; window.__cr.frames++;
          const q = OT.debug.toScreen(K.x, K.y); if (q.x > innerWidth && K.a > 0.05) window.__cr.offRight++;
          if (K.a > 0.3 && K.state !== 'fall') for (const p of w.pieces) if (p.state === 'rest' && Math.abs(K.x - p.x) < p.bw / 2 + K.r * 0.5 && Math.abs(K.y - p.y) < p.bh / 2 + K.r * 0.5) { if (window.__cr.over.length < 12) window.__cr.over.push({ id: p.id, st: K.state, a: +K.a.toFixed(2), ph: w.phase, t: +K.t.toFixed(2) }); }
          if (w.phase === 'ask' && K.a > 0.3 && window.__cr.atAsk.length < 12) window.__cr.atAsk.push({ st: K.state, a: +K.a.toFixed(2), t: +K.t.toFixed(2) });
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      const w = OT.debug.world, o = w._emit;
      w._emit = function (e) { if (e.type === 'cocoFall') window.__cf = this.time; if (e.type === 'cocoGrow' && window.__cf != null) window.__cr.life.push(+(this.time - window.__cf).toFixed(2)); return o.call(this, e); };
      OT.debug.setBot(true, 0.8); OT.debug.setSpeed(1); OT.debug.startGame();
    });
    await c.page.waitForFunction(() => window.__ev.filter(e => e.type === 'pad').length >= 20 || OT.debug.mode === 'done', null, { timeout: 240000, polling: 500 }).catch(() => {});
    const r = await c.page.evaluate(() => { const L = window.__cr.life; return Object.assign({}, window.__cr, { life: { n: L.length, min: Math.min(...L), max: Math.max(...L), mean: +(L.reduce((a, b) => a + b, 0) / Math.max(1, L.length)).toFixed(2) }, sends: window.__ev.filter(e => e.type === 'pad').length }); });
    log('coco', d.name, r);
    log('coco', d.name + ' errors', c.errors);
    await c.close();
  }
};

(async () => {
  srv = await serve();
  browser = await chromium.launch();
  const names = ONLY.length ? ONLY : Object.keys(G);
  for (const n of names) {
    const t = Date.now();
    try { await G[n](); } catch (e) { log(n, 'EXCEPTION', String(e && e.stack || e).slice(0, 600)); }
    console.log(`--- ${n} ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  fs.writeFileSync(path.join(OUT, 'qa_probe.json'), JSON.stringify(R, null, 1));
  await browser.close(); srv.close();
})();
