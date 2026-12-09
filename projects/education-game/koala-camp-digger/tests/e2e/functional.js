// Functional QA (Lala's Little Digger, namespace KD, storage kd:) — REAL CDP touch input (Input.dispatchTouchEvent) on
// isMobile / hasTouch contexts: iPhone 393×852 @3 (portrait + landscape 852×393), iPad 820×1180 / 1180×820 @2.
// Report-only: never edits game/. KD.debug is used to READ state, to jump to a chapter topic / round, and (said in the check
// name) to force Talk time or a surprise round; every child action (tap → the digger digs, optional rub, the digger itself,
// Lala, sand, Talk answer, chipmunk, robin, buttons, gear, slider) is a touch.
// Core loop (docs/MECHANICS.md §0): ONE tap on a sand mound → the wooden toy digger DRIVES to its park spot beside the mound
// (`drive` → `park`), scoops by itself (`scoop` bite → `dump` clod → `clodLand`), the thing rises (`reveal`); a right find is
// lifted by the bucket (`fountain` = lift start), floats to the camp bunting (`hop` / `shelved`), a sapling grows (`oasis`,
// m.oasis → 1). Round end = the party: the digger drives to its party spot (w._partyAt), Lala hops on (`slide`), sits (`pounce`), wheelie +
// honk ×2 (`honk` i 1, 2), hops off (`popOut`). A tap on the digger = `honk {tap}` (never a mistake).
//   node tests/e2e/functional.js                 (all groups)
//   node tests/e2e/functional.js dig rotate      (some groups)
// Groups: layout boot lang gate persist audio dig scoop party count help talk pause rotate multi surprise bots
// Writes tests/out/functional/results.json; exits 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');

const OUT = path.join(__dirname, '..', 'out', 'functional'); fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  iphoneP: { viewport: { width: 393, height: 852 }, dpr: 3 }, iphoneL: { viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { viewport: { width: 820, height: 1180 }, dpr: 2 }, ipadL: { viewport: { width: 1180, height: 820 }, dpr: 2 }
};
const ONLY = process.argv.slice(2);
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// words of the games this one was forked from (Sasa's / Lala's Oasis Dig: desert, whirlwind, carpet; the snow dig before it):
// never in a voice line / bubble / page string (EN word-bounded; VI syllable-bounded). "gấu" / "cáo" are toy animals here.
const OLD_EN = /\b(snow\w*|aurora|polar|arctic|igloo|seals?|terns?|nuka|oasis|deserts?|dunes?|whirlwinds?|carpets?|fennec|sasa|palms?|camels?|fountains?|seashells?)\b/i;
const OLD_VI = /(^|[\s,.!?:;"'“”—-])(tuyết|cực quang|bắc cực|hải cẩu|nhạn biển|ốc đảo|sa mạc|cồn cát|đụn cát|lốc xoáy|gió lốc|thảm bay|cáo lala|cáo sa mạc|vỏ ốc|lạc đà)(?=$|[\s,.!?:;"'“”—-])/i;
const snowWords = lines => lines.filter(t => OLD_EN.test(t) || OLD_VI.test(t));
const SNOW_EN = OLD_EN, SNOW_VI = OLD_VI;
const VI_RE = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũầấậẩẫềếệểễồốộổỗờớợởỡừứựửữằắặẳẵ]/i;
let srv, browser;

// ---------------------------------------------------------------- page helpers
async function newCtx(dev) {
  const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.dpr, isMobile: true, hasTouch: true, locale: 'en-US' });
  // record the Web Audio graph (the compressor is a local in audio.js, so the connections are the only way to see it)
  await ctx.addInitScript(() => {
    window.__ag = [];
    const AN = window.AudioNode && AudioNode.prototype;
    if (!AN) return;
    const name = n => (n instanceof GainNode ? 'gain' : n instanceof DynamicsCompressorNode ? 'comp' : n instanceof AudioDestinationNode ? 'dest' : n.constructor.name);
    const oc = AN.connect;
    AN.connect = function (d) { if (d instanceof AudioNode) window.__ag.push({ from: this, to: d, f: name(this), t: name(d) }); return oc.apply(this, arguments); };
  });
  return ctx;
}
async function attach(ctx, page) {
  const P = { ctx, page, errors: [] };
  page.on('console', m => { if (m.type() === 'error') P.errors.push(m.text()); });
  page.on('pageerror', e => P.errors.push(String(e)));
  page.on('requestfailed', r => P.errors.push('REQFAIL ' + r.url() + ' ' + (r.failure() && r.failure().errorText)));
  page.on('response', r => { if (r.status() >= 400) P.errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  page.on('crash', () => P.errors.push('PAGE CRASH'));
  P.cdp = await ctx.newCDPSession(page);
  return P;
}
async function instrument(P) {
  await P.page.waitForFunction(() => window.KD && KD.debug && KD.debug.world && (KD.debug.mode === 'title' || KD.debug.mode === 'play'), null, { timeout: 20000 });
  await P.page.evaluate(() => {
    const w = KD.debug.world; window.__ev = [];
    const o = w.drainEvents.bind(w);
    w.drainEvents = function () { const e = o(); for (const x of e) window.__ev.push(Object.assign({ t: performance.now(), wt: w.time }, x, { talk: undefined, treasures: undefined, thing: x.thing ? { kind: x.thing.kind, color: x.thing.color } : undefined })); return e; };
    window.__drops = []; let prevH = 0, prevW = 0, sess = KD.debug.stats.sessions;
    setInterval(() => {
      const m = KD.debug.mode, s = KD.debug.stats.sessions;
      if (s !== sess || m === 'title') { sess = s; prevH = 0; prevW = 0; return; }
      const h = +document.getElementById('hudStars').textContent || 0, ws = KD.debug.world.stars || 0;
      if (h < prevH || ws < prevW) window.__drops.push({ m, h, prevH, ws, prevW });
      prevH = Math.max(prevH, h); prevW = Math.max(prevW, ws);
    }, 100);
    // a CSS-px screen point: inside the viewport, outside the DOM HUD / bubble, outside the logical HUD / bubble / shelf
    // keep-outs, and the canvas is what the finger hits
    window.__probe = function (p) {
      if (!p) return { ok: false, why: 'null' };
      const vw = innerWidth, vh = innerHeight, inR = r => r.width > 0 && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
      const hud = document.getElementById('hud'), bub = document.getElementById('bubble');
      const hr = hud.classList.contains('hidden') ? { width: 0 } : hud.getBoundingClientRect();
      const br = bub.classList.contains('hidden') ? { width: 0 } : bub.getBoundingClientRect();
      const v = KD.debug.view(), L = KD.debug.world.layout, lx = (p.x - v.left) / v.s, ly = (p.y - v.top) / v.s;
      const inB = b => b && lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h;
      const el = document.elementFromPoint(p.x, p.y);
      const r = { x: Math.round(p.x), y: Math.round(p.y), inside: p.x >= 2 && p.y >= 2 && p.x <= vw - 2 && p.y <= vh - 2, domHud: inR(hr), domBubble: inR(br),
        lHud: inB(L.hud), lBubble: inB(L.bubble), lShelf: inB(L.shelf), el: el ? (el.id || el.tagName) : null };
      r.ok = r.inside && !r.domHud && !r.domBubble && !r.lHud && !r.lBubble && !r.lShelf && r.el === 'game';
      return r;
    };
  });
}
async function open(dev, q = 'mute=1') {
  const ctx = await newCtx(dev); const page = await ctx.newPage();
  const P = await attach(ctx, page);
  await page.goto(srv.url + '?' + q);
  await instrument(P);
  return P;
}
const W = (P, fn, arg) => P.page.evaluate(fn, arg);
const until = (P, fn, arg, t = 30000) => P.page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
async function touch(P, type, pts) { await P.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : pts }); }
async function tap(P, p, hold = 70) { await touch(P, 'touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(hold); await touch(P, 'touchEnd'); await sleep(50); }
const center = (P, sel) => W(P, s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, sel);
async function tapEl(P, sel, hold) { const c = await center(P, sel); if (!c || !c.w) throw new Error('no visible ' + sel); await tap(P, c, hold); }
async function hold(P, sel, ms) {   // returns how long the page saw the finger down
  const c = await center(P, sel);
  await W(P, s => { const e = document.querySelector(s); window.__hold = {}; e.addEventListener('pointerdown', () => { window.__hold.d = performance.now(); }, { once: true, capture: true }); window.addEventListener('pointerup', () => { window.__hold.u = performance.now(); }, { once: true, capture: true }); }, sel);
  await touch(P, 'touchStart', [{ x: c.x, y: c.y, id: 1 }]); await sleep(ms); await touch(P, 'touchEnd'); await sleep(250);
  return W(P, () => window.__hold.u - window.__hold.d);
}
const evs = (P, type) => W(P, t => window.__ev.filter(e => e.type === t), type);
const evTypes = P => W(P, () => window.__ev.map(e => e.type));
const clearEv = P => W(P, () => { window.__ev.length = 0; });
const vlog = (P, from = 0) => W(P, f => KD.debug.voiceLog.slice(f).map(x => ({ lang: x.lang, text: x.text })), from);
const vlen = P => W(P, () => KD.debug.voiceLog.length);
const moundPt = (P, id) => W(P, i => KD.debug.moundScreen(i), id);
const state = P => W(P, () => KD.debug.getState());
// jump to a chapter topic (a level), optionally a later round; setup runs before and after startLevel (world internals)
async function startTopic(P, topic, lvl = 0, setup) {
  await W(P, ({ topic, lvl, setup }) => {
    if (KD.debug.mode !== 'play') KD.debug.startGame();
    const w = KD.debug.world;
    if (setup) (new Function('w', setup))(w);
    w.levels[lvl] = topic; w.startLevel(lvl);
    if (setup) (new Function('w', setup))(w);
    KD.debug.setSpeed(5);
  }, { topic, lvl, setup: setup || null });
  await until(P, () => KD.debug.world.interactive);
  await W(P, () => KD.debug.setSpeed(1));
  await sleep(150);
}
async function playRoundByTouch(P, max = 60) {   // finish the round with real taps on the right mound
  for (let i = 0; i < max; i++) {
    const s = await W(P, () => ({ st: KD.debug.world.state, ph: KD.debug.world.phase }));
    if (s.st !== 'round') return true;
    const a = await W(P, () => { const a = KD.debug.answer(); return a ? { id: a.mound, dig: !!a.digging, p: KD.debug.moundScreen(a.mound) } : null; });
    if (a && a.p) await tap(P, a.p);
    await sleep(a ? (a.dig ? 200 : 350) : 200);
  }
  return false;
}
// a real RUB by touch: touchStart at p, `swings` zig-zags of ±amp CSS px (each swing sent as `sub` touchMoves, like a
// 60 Hz finger), touchEnd. Optional mid(i) runs after swing i (e.g. a rotation). Returns the CSS points used.
async function rub(P, p, { amp = 50, swings = 5, sub = 5, dt = 12, hold = 0, mid = null, end = true, stop = null } = {}) {
  await touch(P, 'touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(30 + hold);
  let x = p.x;
  for (let i = 0; i < swings; i++) {
    const to = p.x + (i % 2 ? -amp : amp);
    for (let k = 1; k <= sub; k++) { const xx = x + (to - x) * k / sub; await touch(P, 'touchMove', [{ x: xx, y: p.y + (k % 2 ? 2 : -2), id: 1 }]); await sleep(dt); }
    x = to;
    if (mid) await mid(i);
    if (stop && await stop()) break;
  }
  if (end) { await touch(P, 'touchEnd'); await sleep(60); }
}
// an empty-sand point inside the dig site (logical _inField), clear of dunes (+pad), Lala and the keep-outs
const sandSpot = (P, pad = 40) => W(P, pad => {
  const w = KD.debug.world, L = w.layout, B = w._bunBox();
  for (let y = L.groundY - 20; y > L.field.y0 - 30; y -= 13) for (let x = L.field.x1; x > L.field.x0; x -= 13) {
    if (w._moundAt(x, y) || w._diggerHit(x, y)) continue; if (x >= B.x - 60 && x <= B.x + B.w + 60 && y >= B.y && y <= B.y + B.h) continue;
    let near = false; for (const m of w.mounds) { const h = w.moundHit(m.id); if (Math.hypot(h.x - x, h.y - y) < h.r + w.cfg.rubPad + pad) near = true; } if (near) continue;
    if (!w._inField(x, y) || !w._inField(x - pad, y) || !w._inField(x + pad, y)) continue;
    const p = KD.debug.toScreen(x, y); if (window.__probe(p).ok) return Object.assign(p, { lx: x, ly: y });
  }
  return null;
}, pad);
// ---------------------------------------------------------------- digger helpers
// start sampling the digger (every 16 ms real) — boxes in logical px; id = the mound being dug (optional)
const digSample = (P, id = null) => W(P, id => {
  clearInterval(window.__dgT); window.__dg = [];
  window.__dgT = setInterval(() => {
    const w = KD.debug.world, d = w.digger, L = w.layout, m = id != null ? w.moundById(id) : null;
    const arm = KD.World.diggerArm(d, w.cfg);
    window.__dg.push({ st: d.state, x: d.x, y: d.y, face: d.face, wheelie: d.wheelie, honk: d.honk, driving: !!d._drive, dig: w.dig ? w.dig.phase : null,
      body: w._diggerBodyBox(), foot: w._bodyAt(d.x, d.y), box: w.diggerBox(), bun: w._bunBox(), keep: L.keep.map(k => ({ x: k.x, y: k.y, w: k.w, h: k.h, kind: k.kind })), ins: L.ins, W: L.W, H: L.H, item: L.item,
      size: d.size, home: w._partyAt ? { x: w._partyAt.x, y: w._partyAt.y, face: w._partyAt.face == null ? 1 : w._partyAt.face } : L.digHome, sink: w.cfg.liftSink || 0, gY: L.groundY, shelf: L.shelf && { x: L.shelf.x, y: L.shelf.y, w: L.shelf.w, h: L.shelf.h },
      m: m && { x: m.x, y: m.y, w: m.w, st: m.state, after: m.after, jet: m.jet || 0, oasis: m.oasis || 0, tx: m.thingX, ty: m.thingY, has: m.hasThing, size: m.size },
      cup: { x: d.x + arm.cup.x, y: d.y + arm.cup.y }, sand: w.sand.length, state: w.state, bubble: L.bubble,
      fin: [d.x, d.y, d.tilt, d.bounce, d.reachX, d.reachY, d.curl, d.wheel].every(Number.isFinite), wt: w.time, pb: w.pounceBox(), mood: w.bun.mood,
      sl: w.bun.slide, slX: w.bun.slideX, jY: w.bun.jumpY });
  }, 16);
}, id);
const digStop = P => W(P, () => { clearInterval(window.__dgT); return window.__dg; });
// box helpers (node side)
const ovl = (a, b) => !!a && !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const offScreen = (b, s, pad = 1) => { const i = s.ins || { left: 0, right: 0, top: 0, bottom: 0 }; return b.x < i.left - pad || b.x + b.w > s.W - i.right + pad || b.y < i.top - pad || b.y + b.h > s.H + pad; };
// digger frames: off the safe screen, over the bubble / HUD, NaN
function diggerBad(S) {
  const off = [], over = [], nan = [];
  for (const s of S) {
    if (!s.fin) nan.push(s.wt);
    if (offScreen(s.box, s)) off.push({ box: s.box, W: s.W, H: s.H, ins: s.ins, st: s.st, dig: s.dig });
    for (const k of s.keep) if ((k.kind === 'bubble' || k.kind === 'hud' || k.kind === 'hudKeep') && ovl(s.box, k)) { over.push({ kind: k.kind, k, box: s.box, st: s.st, dig: s.dig }); break; }
  }
  return { off, over, nan };
}
// the spec reveal time of a dig from its events: drive T (0 when already parked) + firstScoop + (n − 1)·autoScoop
const revealSpec = (E, cfg, n) => {
  const d = E.find(e => e.type === 'dig' && !e.again), i = E.indexOf(d);
  const dr = E.slice(i).find(e => e.type === 'drive' && e.then === 'dig' && Math.abs(e.wt - d.wt) < 0.02);
  return { drive: dr ? dr.T : 0, spec: (dr ? dr.T : 0) + cfg.firstScoop + (n - 1) * cfg.autoScoop };
};
// a screen point on the digger's body that is not on a mound, not on Lala and clear of HUD / bubble / bunting
const diggerSpot = P => W(P, () => {
  const w = KD.debug.world, b = w._diggerBodyBox(), B = w._bunBox();
  for (let y = b.y + b.h * 0.75; y > b.y + 4; y -= 5) for (let x = b.x + b.w / 2, k = 0; k < 2 * b.w / 5; k++) {
    const xx = x + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * 5;
    if (xx < b.x || xx > b.x + b.w) continue;
    if (w._moundAt(xx, y) || (xx >= B.x && xx <= B.x + B.w && y >= B.y && y <= B.y + B.h) || !w._diggerHit(xx, y)) continue;
    const p = KD.debug.toScreen(xx, y); if (window.__probe(p).ok) return Object.assign(p, { lx: xx, ly: y });
  }
  return null;
});
const noErr = (check, tag, P) => check(`${tag}: no console errors / failed requests`, P.errors.length === 0, P.errors.slice(0, 5));

// ---------------------------------------------------------------- groups
const G = {
  // every mound tap point (and Lala's) on 4 viewports × ages 3–7 × every topic of the age pool × rounds 0–3 × 3 rerolls
  async layout(check) {
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'mute=1&seed=21&age=4');
      await tapEl(P, '#btnPlay');
      await until(P, () => KD.debug.mode === 'play' && KD.debug.world.state === 'round', null, 20000);
      await sleep(300);
      for (const age of [3, 4, 5, 6, 7]) {
        const r = await W(P, age => {
          const w = KD.debug.world, bad = [], hitBad = [], wrongHit = [], seen = {};
          let n = 0, rounds = 0;
          // the bubble at its tallest: the longest VI prompt with "Next one!"
          const I = KD.I18N, longTxt = I.ask('vi', 'p.shapes5', { shape: 'diamond', color: 'purple' }, { next: true });
          KD.UI.say(longTxt);
          w.setAge(age); w.newSession({});
          const pool = (KD.AGE_POOLS && KD.AGE_POOLS[age]) || KD.AGE_TOPICS[age];
          for (const topic of pool) for (let lvl = 0; lvl < 4; lvl++) for (let k = 0; k < 4; k++) for (let rep = 0; rep < 2; rep++) {
            w.levels[lvl] = topic; w.startLevel(lvl); w.round = k;
            try { w._beginRound(); } catch (e) { bad.push({ topic, k, err: String(e) }); continue; }
            rounds++;
            for (const m of w.mounds) m.pop = 1;   // as after the enter phase (_moundAt skips mounds still popping up)
            for (const m of w.mounds) {
              n++;
              const p = KD.debug.moundScreen(m.id), pr = window.__probe(p);
              if (!pr.ok) bad.push({ topic, lvl, k, id: m.id, n: w.mounds.length, pr });
              const t = w.moundTap(m.id), got = w._moundAt(t.x, t.y);
              if (!got || got.id !== m.id) wrongHit.push({ topic, k, id: m.id, got: got && got.id });
              // the whole hit circle vs the keep-out boxes (info)
              const h = w.moundHit(m.id);
              for (const b of w.layout.keep) {
                const cx = Math.max(b.x, Math.min(h.x, b.x + b.w)), cy = Math.max(b.y, Math.min(h.y, b.y + b.h));
                if (Math.hypot(h.x - cx, h.y - cy) < h.r * 0.5) { const key = b.kind + ':' + w.mounds.length + ':' + m.row; if (!seen[key]) { seen[key] = 1; hitBad.push({ topic, k, id: m.id, row: m.row, kind: b.kind, n: w.mounds.length }); } }
              }
              // thing (peek) inside the screen
              if (m.x - m.w / 2 < -1 || m.x + m.w / 2 > w.layout.W + 1 || m.y > w.layout.H + 1) bad.push({ topic, k, id: m.id, offscreen: [m.x, m.y, m.w] });
            }
          }
          const b = KD.debug.bunScreen(), bp = window.__probe(b), bunOverMound = w.mounds.some(m => w._moundAt(w.bunHit().x, w.bunHit().y));
          return { n, rounds, bad: bad.slice(0, 6), nbad: bad.length, wrongHit: wrongHit.slice(0, 4), nwrong: wrongHit.length, hitBad: hitBad.slice(0, 6), nhit: hitBad.length, bun: bp, bunOverMound, L: { W: w.layout.W, H: w.layout.H, cap: w.layout.capacity, item: w.layout.item } };
        }, age);
        check(`${n} age ${age}: every mound tap point (${r.n} in ${r.rounds} rounds) inside the screen, clear of DOM HUD/bubble and logical HUD/bubble/shelf, hits the canvas`, r.nbad === 0, { nbad: r.nbad, bad: r.bad, L: r.L });
        check(`${n} age ${age}: moundTap(id) hits that same mound (nearest centre)`, r.nwrong === 0, r.wrongHit);
        check(`${n} age ${age}: no hit circle half under a keep-out box (info)`, r.nhit === 0, r.hitBad);
        check(`${n} age ${age}: Lala tap point hits the canvas, not a mound`, r.bun.ok && !r.bunOverMound, r.bun);
      }
      noErr(check, n + ' layout', P);
      await P.ctx.close();
    }
  },
  async boot(check) {
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'mute=1&seed=3&age=4');
      const t = await W(P, () => ({ title: !document.getElementById('scrTitle').classList.contains('hidden'), loading: document.getElementById('loading').classList.contains('hidden'),
        logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, hud: document.getElementById('hud').classList.contains('hidden') }));
      check(`${n} boot: title shown, loader gone, HUD hidden (${t.logo})`, t.title && t.loading && t.hud, t);
      const pl = await center(P, '#btnPlay');
      check(`${n} boot: Play button ≥ 88 CSS px and on screen`, pl && pl.w >= 88 && pl.h >= 88 && pl.y + pl.h / 2 <= d.viewport.height, pl);
      const g = await center(P, '#btnParents');
      check(`${n} boot: gear on screen`, g && g.w > 30 && g.x > 0 && g.y > 0);
      await tapEl(P, '#btnPlay');
      await until(P, () => window.__ev.some(e => e.type === 'ask'), null, 15000).catch(() => {});
      const s = await state(P);
      check(`${n} boot: real tap on Play → play mode, chapter 1 round 0 asks`, s.mode === 'play' && s.level === 0 && (await evs(P, 'ask')).length >= 1, s);
      const hudPause = await W(P, () => { const b = document.getElementById('btnPause').getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { w: b.width, h: b.height, hit: !!(e && e.closest('#btnPause')) }; });
      check(`${n} boot: pause button ≥ 44 px and tappable`, hudPause.w >= 44 && hudPause.h >= 44 && hudPause.hit, hudPause);
      noErr(check, n + ' boot', P);
      await P.ctx.close();
    }
  },
  async lang(check) {
    const P = await open(DEV.iphoneP, 'mute=1&seed=3&age=4');
    await tapEl(P, '#scrTitle [data-lang="vi"]'); await sleep(250);
    const ti = await W(P, () => ({ lang: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, tag: document.getElementById('tagline').textContent, on: document.querySelector('#scrTitle [data-lang="vi"]').classList.contains('on') }));
    check('lang: VI chip tap → title UI in Vietnamese', ti.lang === 'vi' && VI_RE.test(ti.logo + ti.tag) && ti.on, ti);
    const w1 = await vlog(P);
    check('lang: VI chip → welcome line logged in vi', w1.length >= 1 && w1[w1.length - 1].lang === 'vi', w1);
    await tapEl(P, '#btnPlay');
    await until(P, () => window.__ev.some(e => e.type === 'ask'), null, 15000);
    await sleep(200);
    let txt = await W(P, () => document.getElementById('bubbleText').textContent);
    let lg = await vlog(P);
    check('lang VI: bubble prompt is Vietnamese', VI_RE.test(txt), txt);
    check('lang VI: every voice line is lang vi with Vietnamese text', lg.length > 1 && lg.every(l => l.lang === 'vi') && lg.slice(1).some(l => VI_RE.test(l.text)), lg.slice(0, 4));
    await tapEl(P, '#btnPause'); await sleep(200); await tapEl(P, '#btnHome'); await sleep(250);
    check('lang: pause → Home returns to the title', await W(P, () => KD.debug.mode === 'title'));
    await hold(P, '#btnParents', 2300);
    await tapEl(P, '#scrSettings [data-lang="en"]'); await sleep(150);
    check('lang: settings EN chip → both switches agree', await W(P, () => document.querySelector('#scrTitle [data-lang="en"]').classList.contains('on') && document.querySelector('#scrSettings [data-lang="en"]').classList.contains('on') && document.documentElement.lang === 'en'));
    await tapEl(P, '#btnSettingsDone'); await sleep(150);
    const n0 = await vlen(P); await clearEv(P);
    await tapEl(P, '#btnPlay');
    await until(P, () => window.__ev.some(e => e.type === 'ask'), null, 15000);
    await sleep(200);
    txt = await W(P, () => document.getElementById('bubbleText').textContent);
    lg = await vlog(P, n0);
    check('lang EN: bubble prompt is English', /[a-z]/i.test(txt) && !VI_RE.test(txt), txt);
    check('lang EN: new voice lines are lang en, English text', lg.length > 0 && lg.every(l => l.lang === 'en' && !VI_RE.test(l.text)), lg.slice(0, 4));
    // every string literal in i18n.js / content.js / index.html text: no word of the forked snow game (static scan)
    const lits = [];
    for (const f of ['js/i18n.js', 'js/content.js']) {
      const src = fs.readFileSync(path.join(__dirname, '..', '..', 'game', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) lits.push(f + ': ' + m[1]);
    }
    const html = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
    lits.push('index.html: ' + html);
    // identifiers ('oasis', 'fountain' are kept EVENT / KEY names, MECHANICS §0) are not text a child sees or hears
    const sw = lits.map(t => [t.split(': ')[0], t.replace(/^[^:]+: /, '')]).filter(([, s]) => !/^[\w.$-]+$/.test(s)).filter(([, s]) => SNOW_EN.test(s) || SNOW_VI.test(s)).map(x => x.join(': '));
    check(`lang: no desert / oasis / whirlwind / carpet / snow words in ${lits.length} i18n / content / page strings (EN + VI)`, sw.length === 0, sw.slice(0, 8));
    const ti2 = await W(P, () => document.title + ' | ' + document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent);
    check(`lang: EN title is the digger game (${ti2})`, /Lala/.test(ti2) && /Little Digger/i.test(ti2) && !/Oasis/i.test(ti2), ti2);
    check(`lang: VI title on the title screen earlier was the digger game (${ti.logo})`, /Máy Xúc/i.test(ti.logo), ti);
    noErr(check, 'lang', P);
    await P.ctx.close();
  },
  async gate(check) {
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL], ['iphoneL', DEV.iphoneL]]) {
      const P = await open(d, 'mute=1&seed=13');
      const closed = () => W(P, () => document.getElementById('scrSettings').classList.contains('hidden'));
      await tapEl(P, '#btnParents'); await sleep(300);
      check(`${n} gate: a short tap on the gear does not open settings`, await closed());
      const held = await hold(P, '#btnParents', 1000);
      check(`${n} gate: a 1 s hold (page saw ${Math.round(held)} ms) does not open settings`, held >= 1900 || await closed(), held);
      await hold(P, '#btnParents', 2300);
      check(`${n} gate: a 2 s hold opens settings`, !(await closed()));
      check(`${n} gate: still on the title, game not started`, await W(P, () => KD.debug.mode === 'title' && KD.debug.stats.sessions === 0));
      const vis = await W(P, () => { const r = document.getElementById('btnSettingsDone').getBoundingClientRect(); const p = document.querySelector('.settings-panel'); return { done: r.bottom <= innerHeight || p.scrollHeight > p.clientHeight, r: [r.top, r.bottom, innerHeight] }; });
      check(`${n} gate: settings Done reachable (on screen or panel scrolls)`, vis.done, vis);
      noErr(check, n + ' gate', P);
      await P.ctx.close();
    }
  },
  async persist(check) {
    const ctx = await newCtx(DEV.ipadP); const page = await ctx.newPage(); const P = await attach(ctx, page);
    await page.goto(srv.url + '?mute=1'); await instrument(P);
    await hold(P, '#btnParents', 2300);
    await tapEl(P, '#ageChips [data-age="6"]'); await sleep(100);
    check('persist: settings stay open after an age-chip tap', await W(P, () => !document.getElementById('scrSettings').classList.contains('hidden')));
    await tapEl(P, '#scrSettings [data-lang="vi"]'); await sleep(100);
    await tapEl(P, '#inpName'); await page.keyboard.type('Mai'); await sleep(150);
    const vr = await W(P, () => { const r = document.getElementById('optVolume').getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height / 2 }; });
    await tap(P, vr); await sleep(150);
    let vol = await W(P, () => KD.debug.getState().settings.volume);
    check('persist: a real tap on the volume slider track changes the volume', vol < 0.9, vol);
    if (!(vol < 0.9)) { await page.fill('#optVolume', '30'); await W(P, () => document.getElementById('optVolume').dispatchEvent(new Event('input'))); }
    const before = await W(P, () => KD.debug.getState().settings);
    await tapEl(P, '#btnSettingsDone');
    const raw0 = await W(P, () => localStorage.getItem('kd:settings'));
    await page.reload(); await instrument(P);
    const after = await W(P, () => KD.debug.getState().settings);
    check('persist: age 6 / vi / name Mai / volume survive a reload', after.age === 6 && after.lang === 'vi' && after.name === 'Mai' && Math.abs(after.volume - before.volume) < 1e-9, { before, after, raw0 });
    check('persist: title shows Vietnamese + age after reload', await W(P, () => document.documentElement.lang === 'vi' && /6/.test(document.getElementById('titleAge').textContent)), await W(P, () => document.getElementById('titleAge').textContent));
    check('persist: audio volume applied from storage', await W(P, v => Math.abs(KD.debug.audio().volume - v) < 1e-9, before.volume));
    // URL flags never saved
    await page.goto(srv.url + '?mute=1&age=3&lang=en&speed=2&seed=4'); await instrument(P);
    check('flags: ?lang=en and ?age=3 applied for the session', await W(P, () => document.documentElement.lang === 'en' && /3/.test(document.getElementById('titleAge').textContent)));
    await hold(P, '#btnParents', 2300);
    await tap(P, await center(P, 'label:has(#optSfx)')); await sleep(100);   // forces a save
    await tap(P, await center(P, 'label:has(#optSfx)')); await sleep(100);
    await tapEl(P, '#btnSettingsDone');
    await tapEl(P, '#btnPlay'); await sleep(600);   // starting a game must not save flags either
    const raw = await W(P, () => JSON.parse(localStorage.getItem('kd:settings')));
    check('flags: ?age= / ?lang= / ?speed= never written to storage', raw.age === 6 && raw.lang === 'vi' && raw.speed === undefined && raw.seed === undefined, raw);
    await page.goto(srv.url + '?mute=1'); await instrument(P);
    const s2 = await W(P, () => KD.debug.getState().settings);
    check('flags: reload without flags → saved age 6 / vi back', s2.age === 6 && s2.lang === 'vi', s2);
    check('persist: every storage key uses the kd: prefix', await W(P, () => { const k = []; for (let i = 0; i < localStorage.length; i++) k.push(localStorage.key(i)); return k.every(x => x.startsWith('kd:')); }), await W(P, () => Object.keys(localStorage)));
    noErr(check, 'persist', P);
    await ctx.close();
  },
  async audio(check) {
    const ctx = await newCtx(DEV.iphoneP); const page = await ctx.newPage(); const P = await attach(ctx, page);
    await page.goto(srv.url + '?seed=12&age=4&novoice=1'); await instrument(P);   // NOT muted: the real chain
    await tapEl(P, '#btnPlay'); await sleep(600);
    const ch = await W(P, () => {
      const A = KD.debug.audio(), g = window.__ag;
      const outs = n => g.filter(e => e.from === n);
      const comp = g.find(e => e.from === A.master && e.t === 'comp');
      const c2u = comp && g.some(e => e.from === comp.to && e.to === A.user);
      const u2d = g.some(e => e.from === A.user && e.t === 'dest');
      const C = comp && comp.to;
      return { ctx: !!A.ctx, state: A.ctx && A.ctx.state, sfx2m: outs(A.sfx).some(e => e.to === A.master), mus2m: outs(A.music).some(e => e.to === A.master), amb2m: A.amb ? outs(A.amb).some(e => e.to === A.master) : null,
        m2c: !!comp, c2u, u2d, comp: C ? { th: C.threshold.value, knee: C.knee.value, ratio: C.ratio.value, att: +C.attack.value.toFixed(4), rel: +C.release.value.toFixed(3) } : null,
        exposed: !!A.comp && A.comp === C, gain: A.user && A.user.gain.value, vol: A.volume };
    });
    check('audio: chain sfx/music/amb → master → DynamicsCompressor → user gain → destination', ch.ctx && ch.sfx2m && ch.mus2m && ch.m2c && ch.c2u && ch.u2d, ch);
    check('audio: compressor −18 dB / knee 12 / ratio 4 / 4 ms / 180 ms', ch.comp && ch.comp.th === -18 && ch.comp.knee === 12 && ch.comp.ratio === 4 && ch.comp.att === 0.004 && ch.comp.rel === 0.18, ch.comp);
    check('audio: user gain = volume × 1.6 makeup', Math.abs(ch.gain - ch.vol * 1.6) < 0.05, ch);
    check('audio: KD.debug.audio().comp is the compressor in the chain (skill: QA checks the gains)', ch.exposed, ch);
    // the digger sounds are synthesized without errors (play each once on the live context)
    const snd = await W(P, () => { const A = KD.debug.audio(), bad = []; for (const n of ['motor', 'brake', 'scoop', 'dump', 'sandLand', 'honk', 'lift', 'sprout', 'plonk', 'hop', 'hopUp', 'shimmer', 'chime', 'reveal', 'found', 'boing']) { try { A.play(n, { T: 0.3, i: 1 }); } catch (e) { bad.push(n + ': ' + e); } } return bad; });
    check('audio: every digger sound (motor, brake, scoop, dump, sandLand, honk, lift, sprout, plonk, hop…) plays without throwing', snd.length === 0, snd);
    await tapEl(P, '#btnPause'); await sleep(200);
    await tapEl(P, '#btnVolDown'); await sleep(100); await tapEl(P, '#btnVolDown'); await sleep(400);
    const v = await W(P, () => ({ txt: document.getElementById('volLevel').textContent, vol: KD.debug.audio().volume, gain: KD.debug.audio().user.gain.value }));
    check('audio: pause − − → 80 % and the user gain follows (1.28)', v.txt === '80%' && Math.abs(v.vol - 0.8) < 1e-6 && Math.abs(v.gain - 1.28) < 0.05, v);
    await tapEl(P, '#btnVolUp'); await sleep(100); await tapEl(P, '#btnVolUp'); await sleep(100); await tapEl(P, '#btnVolUp'); await sleep(300);
    const v1 = await W(P, () => KD.debug.audio().volume);
    check('audio: + + + caps at 100 %', Math.abs(v1 - 1) < 1e-6, v1);
    await tapEl(P, '#btnVolDown'); await sleep(100); await tapEl(P, '#btnVolDown'); await sleep(200);
    await page.reload(); await instrument(P);
    const v2 = await W(P, () => ({ vol: KD.debug.getState().settings.volume, a: KD.debug.audio().volume }));
    check('audio: volume 80 % persists across reload', Math.abs(v2.vol - 0.8) < 1e-6 && Math.abs(v2.a - 0.8) < 1e-6, v2);
    await tapEl(P, '#btnPlay'); await sleep(300); await tapEl(P, '#btnPause'); await sleep(200);
    check('audio: pause menu shows the saved 80 %', await W(P, () => document.getElementById('volLevel').textContent === '80%'));
    const as = await W(P, () => ({ type: navigator.audioSession ? navigator.audioSession.type : 'n/a' }));
    check(`audio: audioSession (${as.type}) — WebKit-only, n/a in Chromium (info)`, true);
    noErr(check, 'audio', P);
    await ctx.close();
  },
  // tap rules of the dig phase, all by touch
  async dig(check) {
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL], ['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP]]) {
      const P = await open(d, 'mute=1&seed=5&age=4');
      // ---- A. correct dig by ONE real tap: dig → drive → park → scoop/dump ×n → clodLand → reveal → found → fountain (lift)
      //      → hop (float) → shelved; oasis (sapling) after hop
      await startTopic(P, 'colors', 0, 'w.cfg.surpriseTypes = [];');
      let info = await W(P, () => { const w = KD.debug.world, s = w.stepInfo, c = w.cfg; return { target: s.targets[0], others: w.mounds.filter(m => m.id !== s.targets[0]).map(m => m.id), n: w.mounds.length, scoops: w.cur.scoops,
        cfg: { firstScoop: c.firstScoop, autoScoop: c.autoScoop, driveMax: c.driveMax, liftH: c.liftH } }; });
      await clearEv(P);
      await digSample(P, info.target);
      await tap(P, await moundPt(P, info.target));
      await until(P, () => window.__ev.some(e => e.type === 'shelved'), null, 9000).catch(() => {});
      await until(P, id => { const m = KD.debug.world.moundById(id); return m && m.oasis >= 1; }, info.target, 5000).catch(() => {});
      await sleep(600);   // the last clods land / fade
      let S = await digStop(P);
      let E = await W(P, () => window.__ev);
      let ty = E.map(e => e.type);
      const seq = ['dig', 'park', 'scoop', 'dump', 'reveal', 'found', 'fountain', 'hop', 'shelved'];
      let pos = -1; const order = seq.every(t => { const i = ty.indexOf(t, pos + 1); if (i < 0) return false; pos = i; return true; });
      check(`${n} dig: one real tap on the right mound → dig → (drive) → park → scoop → dump → reveal → found → fountain (lift) → hop → shelved; oasis after hop`, order && ty.indexOf('oasis') > ty.indexOf('hop'), ty);
      check(`${n} dig: none of the removed events (fling / sandLand / twirl / rubDemo / slidePuff / hatch)`, !ty.some(t => ['fling', 'sandLand', 'twirl', 'rubDemo', 'slidePuff', 'hatch'].includes(t)), ty);
      const dg0 = E.filter(e => e.type === 'dig'), dr0 = E.filter(e => e.type === 'drive'), pk0 = E.filter(e => e.type === 'park'), sc0 = E.filter(e => e.type === 'scoop'), du0 = E.filter(e => e.type === 'dump'),
        cl0 = E.filter(e => e.type === 'clodLand'), rv0 = E.filter(e => e.type === 'reveal'), fo0 = E.filter(e => e.type === 'fountain'), oa0 = E.filter(e => e.type === 'oasis'), fd0 = E.filter(e => e.type === 'found');
      const pkDig = pk0.find(e => e.state === 'dig');
      check(`${n} drive: the dig carries its park spot; a drive {then: 'dig'} to it (T ${dr0[0] && dr0[0].T.toFixed(2)} s in [driveMin, driveMax]) and a park {state: 'dig'} there`, dg0.length === 1 && dg0[0].park && (dr0.length === 0 || (dr0[0].then === 'dig' && dr0[0].T >= 0.22 - 1e-6 && dr0[0].T <= info.cfg.driveMax + 1e-6 && Math.hypot(dr0[0].toX - dg0[0].park.x, dr0[0].toY - dg0[0].park.y) < 1)) && pkDig && Math.hypot(pkDig.x - dg0[0].park.x, pkDig.y - dg0[0].park.y) < 1, { dg: dg0[0], dr0, pk0 });
      // parked beside the mound: not on top of it, not on Lala, never over the bubble / HUD, inside the safe screen
      const parked = S.filter(s => s.st === 'dig' && !s.driving && s.dig === 'scoop' && s.m);
      // the contract box = the parked footprint (World._bodyAt, no pitch); the pitched box (bite rock) is reported as info
      const onTop = parked.filter(s => s.foot.x < s.m.x + 0.25 * s.item && s.foot.x + s.foot.w > s.m.x - 0.25 * s.item);
      const rock = Math.max(0, ...parked.map(s => Math.min(s.body.x + s.body.w - (s.m.x - 0.25 * s.item), s.m.x + 0.25 * s.item - s.body.x)));
      check(`${n} park: the pitched body (bite rock) intrudes ≤ 6 px into the mound's middle (info: ${rock.toFixed(1)} px)`, rock <= 6, rock);
      const onLala = S.filter(s => !s.driving && (s.st === 'dig' || s.st === 'wait' || s.st === 'home' || s.st === 'lift') && ovl(s.body, s.bun));
      const side = parked.length ? (parked[0].x - parked[0].m.x) / parked[0].size : null;
      check(`${n} park: the parked digger stands BESIDE the mound (footprint clear of its middle ± 0.25 item; ${parked.length} parked frames, offset ${side && side.toFixed(2)} size)`, parked.length > 5 && onTop.length === 0 && Math.abs(Math.abs(side) - 0.9) < 0.2, { n: parked.length, onTop: onTop.slice(0, 2).map(s => ({ foot: s.foot, mx: s.m.x, item: s.item })) });
      check(`${n} park: the digger body never stands on Lala`, onLala.length === 0, onLala.slice(0, 2).map(s => ({ body: s.body, bun: s.bun, st: s.st })));
      const db = diggerBad(S);
      check(`${n} digger: whole box (body + arm + bucket) inside the safe screen in all ${S.length} frames`, S.length > 20 && db.off.length === 0, db.off.slice(0, 2));
      check(`${n} digger: never over the speech bubble / HUD`, db.over.length === 0, db.over.slice(0, 2));
      check(`${n} digger: no NaN in its pose`, db.nan.length === 0, db.nan.slice(0, 3));
      check(`${n} scoop: ${info.scoops} scoops by itself from one tap (scoop i 1..n), one dump each, ≥ 1 big clodLand per dump`, sc0.length === info.scoops && sc0.every((e, i) => e.i === i + 1 && e.n === info.scoops) && du0.length === info.scoops && cl0.filter(e => e.big).length >= du0.length && du0.every((e, i) => e.wt > sc0[i].wt), { sc: sc0.map(e => [e.i, e.n]), du: du0.length, big: cl0.filter(e => e.big).length, cl: cl0.length });
      check(`${n} scoop: clods land on the digger's ground line, inside the screen; sand bits ≤ 80`, cl0.every(e => e.x >= 0 && e.x <= S[0].W && e.y <= S[0].gY + 9) && Math.max(...S.map(s => s.sand)) <= 80, { cl: cl0.map(e => [Math.round(e.x), Math.round(e.y)]), maxSand: Math.max(...S.map(s => s.sand)) });
      const rs = revealSpec(E, info.cfg, info.scoops);
      const openT = rv0.length && dg0.length ? rv0[0].wt - dg0[0].wt : null;
      check(`${n} reveal: tap → reveal ${openT && openT.toFixed(2)} s (spec drive ${rs.drive.toFixed(2)} + ${info.cfg.firstScoop} + ${info.scoops - 1}·${info.cfg.autoScoop} = ${rs.spec.toFixed(2)} s; age 4 contract 1.39–2.09 s)`, openT != null && Math.abs(openT - rs.spec) < 0.06 && openT >= 1.35 && openT <= 2.15 && !dg0[0].rub, { openT, rs });
      // the lift: the find rides IN the bucket's cup, rises, floats off from there
      const lift = S.filter(s => s.m && s.m.after === 'lift' && s.m.jet > 0.05);
      const cupErr = lift.length ? Math.max(...lift.map(s => Math.hypot(s.m.tx - s.cup.x, s.m.ty - (s.cup.y + s.sink * (s.m.size || 0))))) : null;
      const maxJet = Math.max(0, ...S.filter(s => s.m).map(s => s.m.jet)), last = S[S.length - 1];
      check(`${n} lift: one fountain (= lift start) after found, h ${fo0[0] && fo0[0].h.toFixed(0)} px (0 < h ≤ liftH), the lift progress reaches 1 and falls back to 0`, fo0.length === 1 && fo0[0].id === info.target && fo0[0].h > 0 && fo0[0].h <= info.cfg.liftH + 1e-6 && fd0.length === 1 && fo0[0].wt >= fd0[0].wt && maxJet > 0.99 && last.m && last.m.jet === 0, { fo0, maxJet, end: last.m });
      check(`${n} lift: the find sits in the bucket's cup (sunk liftSink·size into it) while it rides (max ${cupErr && cupErr.toFixed(1)} px off, ${lift.length} frames) and the digger is in state 'lift'`, lift.length > 3 && cupErr < 12 && lift.every(s => s.st === 'lift'), { cupErr, n: lift.length, st: [...new Set(lift.map(s => s.st))] });
      const hp = E.find(e => e.type === 'hop'), sv = E.find(e => e.type === 'shelved');
      const liftEnd = lift.length ? lift[lift.length - 1] : null;
      check(`${n} float: hop {float: true} leaves from the bucket (x = thingX ${hp && hp.x.toFixed(0)}, last riding x ${liftEnd && liftEnd.m.tx.toFixed(0)}), shelved n = 1`, hp && hp.float === true && sv && sv.n === 1 && hp.wt >= fo0[0].wt && liftEnd && Math.abs(hp.x - liftEnd.m.tx) < 25, { hp, sv });
      check(`${n} sapling: one 'oasis' (= sapling) event after the lift, m.oasis grows to 1`, oa0.length === 1 && oa0[0].id === info.target && last.m && last.m.oasis >= 1 && oa0[0].wt > hp.wt, { oa0, end: last.m });
      const ms = await W(P, id => { const w = KD.debug.world, m = w.moundById(id), it = w.shelfItems[0], S = w.layout.shelf; return { state: m && m.state, oasis: m && m.oasis, hasThing: m && m.hasThing, shelf: w.shelfItems.length, aur: w.aurora && w.aurora.n, kind: it && it.thing && it.thing.kind, itId: it && it.id,
        onBunting: it && it.x >= S.x && it.x <= S.x + S.w && it.y >= S.y && it.y <= S.y + S.h + 4, dstate: w.digger.state }; }, info.target);
      check(`${n} bunting: the mug lands on the camp bunting (w.aurora.n = 1), the mound stays 'found' with its sapling`, ms.state === 'found' && ms.oasis >= 1 && !ms.hasThing && ms.shelf === 1 && ms.aur === 1 && ms.kind === 'mug' && ms.itId === info.target && ms.onBunting, ms);
      await until(P, () => window.__ev.some(e => e.type === 'roundDone'), null, 8000).catch(() => {});
      const rd = await evs(P, 'roundDone');
      check(`${n} dig: warm-up round done with 3 stars (no misses)`, rd.length === 1 && rd[0].stars === 3, rd);

      // ---- B. wrong dig + already + busy + Lala + empty sand + soft in a later round (≥ 3 mounds)
      await startTopic(P, 'colors', 1, 'w.cfg.surpriseTypes = []; w.round = 1;');
      info = await W(P, () => { const w = KD.debug.world, s = w.stepInfo; return { target: s.targets[0], others: w.mounds.filter(m => !s.targets.includes(m.id)).map(m => m.id), n: w.mounds.length, steps: w.cur.steps.length }; });
      const wrongId = info.others[0];
      let n0 = await vlen(P); await clearEv(P);
      // long press 1.3 s on empty sand → soft hold, no dig, no miss (a still press ON a dune digs it: unit-tested)
      const wp = await moundPt(P, wrongId);
      const emptyPt = await W(P, () => {
        const w = KD.debug.world, L = w.layout, B = w._bunBox();
        for (let y = L.groundY - 20; y > L.field.y0 - 30; y -= 13) for (let x = L.field.x0; x < L.field.x1; x += 13) {
          if (w._moundAt(x, y) || w._diggerHit(x, y)) continue; if (x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h) continue;
          let near = false; for (const m of w.mounds) { const h = w.moundHit(m.id); if (Math.hypot(h.x - x, h.y - y) < h.r + 40) near = true; } if (near) continue;
          return KD.debug.toScreen(x, y);
        }
        return null;
      });
      // tapTime is measured on the WORLD clock (1.0 s); headless frames can be slow, so hold 2 s real and report the world time seen
      let holdWT = null;
      if (emptyPt) { const t0 = await W(P, () => KD.debug.world.time); await touch(P, 'touchStart', [{ x: emptyPt.x, y: emptyPt.y, id: 1 }]); await sleep(2000); await touch(P, 'touchEnd'); holdWT = (await W(P, () => KD.debug.world.time)) - t0; await sleep(300); }
      let sf = await evs(P, 'soft');
      check(`${n} soft: a 2 s press on empty sand (world ${holdWT && holdWT.toFixed(2)} s) digs nothing (soft hold, no miss)`, emptyPt && sf.length === 1 && sf[0].kind === 'hold' && (await evs(P, 'dig')).length === 0 && await W(P, () => KD.debug.world.misses === 0), { ev: await evTypes(P), holdWT });
      // a press that jumps straight off the dune (one big move outside hit r + rubPad) → soft drag, no rub, no dig
      await clearEv(P);
      const off = await W(P, id => { const w = KD.debug.world, h = w.moundHit(id), s = KD.debug.view().s, L = w.layout; const ly = Math.max(L.shelf.y + L.shelf.h + 10, h.y - h.r - w.cfg.rubPad - 60); return KD.debug.toScreen(h.x, ly); }, wrongId);
      await touch(P, 'touchStart', [{ x: wp.x, y: wp.y, id: 1 }]); await sleep(30);
      await touch(P, 'touchMove', [{ x: off.x, y: off.y, id: 1 }]); await sleep(60);
      await touch(P, 'touchEnd'); await sleep(300);
      sf = await evs(P, 'soft');
      check(`${n} soft: a press that drags straight off the dune digs nothing (soft drag, no rub)`, sf.length === 1 && sf[0].kind === 'drag' && (await evs(P, 'dig')).length === 0 && (await evs(P, 'rub')).length === 0, await evTypes(P));
      // a small 8 px wobble is still a tap → digs (use the wrong mound: this is our wrong dig)
      await clearEv(P);
      await touch(P, 'touchStart', [{ x: wp.x, y: wp.y, id: 1 }]); await touch(P, 'touchMove', [{ x: wp.x + 8, y: wp.y + 3, id: 1 }]); await sleep(60); await touch(P, 'touchEnd'); await sleep(250);
      check(`${n} tap: an 8 px wobble is still a tap (wrong dune starts digging)`, (await evs(P, 'dig')).length === 1, await evTypes(P));
      // tap another mound while digging → busy, no miss
      await tap(P, await moundPt(P, info.target)); await sleep(150);
      const bz = await evs(P, 'busy');
      check(`${n} busy: tap on another mound while the digger works → busy, no dig there, no miss`, bz.length === 1 && await W(P, id => KD.debug.world.moundById(id).state === 'buried', info.target), await W(P, () => window.__ev.map(e => e.type === 'soft' ? 'soft:' + e.kind + (e.held ? ':held' : '') : e.type)));
      // tap the digger ITSELF while it digs (wait until it is parked and scooping) → honk {tap}, never busy / a mistake
      await until(P, () => KD.debug.world.dig && KD.debug.world.dig.phase === 'scoop' && KD.debug.world.dig.scoops < 1, null, 4000).catch(() => {});
      {
        const ds = await diggerSpot(P);
        const s0 = await W(P, () => ({ mi: KD.debug.world.misses, np: KD.debug.world._noProg }));
        const k0 = (await W(P, () => window.__ev.length));
        if (ds) {
          await tap(P, ds); await sleep(200);
          const after = await W(P, k => window.__ev.slice(k).map(e => e.type + (e.tap ? ':tap' : '')), k0);
          const s1 = await W(P, () => ({ mi: KD.debug.world.misses, np: KD.debug.world._noProg }));
          const nw = after.filter(t => t === 'wrong').length;   // the running wrong dig may be judged meanwhile (its own miss)
          check(`${n} digger tap (while digging): a real tap on the toy → honk {tap}, no busy / sandTap / dig / miss / no-progress of its own`, after.includes('honk:tap') && !after.some(t => ['busy', 'sandTap', 'dig', 'pokeBun'].includes(t)) && s1.mi === s0.mi + nw && s1.np === s0.np + nw, { after, s0, s1, ds });
        } else check(`${n} digger tap (while digging): found a tappable point on the digger body (not on a mound / Lala / HUD)`, false, await W(P, () => KD.debug.world._diggerBodyBox()));
      }
      await until(P, () => window.__ev.some(e => e.type === 'wrong'), null, 6000).catch(() => {});
      const we = await evs(P, 'wrong');
      check(`${n} wrong: the wrong mug → wrong {kind:'thing'} once`, we.length === 1 && we[0].kind === 'thing' && we[0].id === wrongId, we);
      const st1 = await W(P, id => ({ misses: KD.debug.world.misses, state: KD.debug.world.state, phase: KD.debug.world.phase, m: KD.debug.world.moundById(id).state, stars: KD.debug.world.stars }), wrongId);
      check(`${n} wrong: 1 miss, the round goes on (no fail state), the mug stays in its open hole, no lift (fountain), stars still 3`, st1.misses === 1 && st1.state === 'round' && st1.phase === 'dig' && st1.m === 'open' && (await evs(P, 'fountain')).length === 0 && st1.stars === 3, st1);
      // the digger after a wrong dig: waits parked or backs off to the rest spot — never on Lala, inside the screen
      await sleep(900);
      {
        const dgw = await W(P, () => { const w = KD.debug.world, b = w._diggerBodyBox(), B = w._bunBox(); return { st: w.digger.state, body: b, bun: B, box: w.diggerBox(), W: w.layout.W, H: w.layout.H, ins: w.layout.ins }; });
        check(`${n} digger after the wrong dig: '${dgw.st}', not on Lala, inside the screen`, ['wait', 'home'].includes(dgw.st) && !ovl(dgw.body, dgw.bun) && !offScreen(dgw.box, dgw), dgw);
        // tap the idle digger twice quickly → one honk per waitTapGap 0.35 s (world time)
        const ds = await diggerSpot(P);
        if (ds) {
          await clearEv(P); const s0 = await W(P, () => ({ mi: KD.debug.world.misses, np: KD.debug.world._noProg }));
          await tap(P, ds, 40); await tap(P, ds, 40); await sleep(500); await tap(P, ds, 40); await sleep(200);
          const hk = (await evs(P, 'honk')).filter(e => e.tap), s1 = await W(P, () => ({ mi: KD.debug.world.misses, np: KD.debug.world._noProg }));
          const gaps = hk.slice(1).map((e, i) => e.wt - hk[i].wt);
          check(`${n} digger tap (idle): 3 taps → ${hk.length} honks, ≥ 0.35 s apart (world), honk i = 0; no sandTap / miss / no-progress`, hk.length >= 2 && hk.length <= 3 && gaps.every(g => g >= 0.35 - 1e-6) && hk.every(e => e.i === 0) && (await evs(P, 'sandTap')).length === 0 && s1.mi === s0.mi && s1.np === s0.np, { hk: hk.map(e => +e.wt.toFixed(2)), gaps, s0, s1, ev: await evTypes(P) });
        } else check(`${n} digger tap (idle): found a tappable point on the digger body`, false, dgw);
      }
      await sleep(300);
      let lg = await vlog(P, n0);
      const names = await W(P, ({ a, b }) => [KD.I18N.name('en', 'color', a), KD.I18N.name('en', 'color', b)], { a: we[0] && we[0].got && we[0].got.nameValue, b: we[0] && we[0].want && we[0].want.nameValue });
      check(`${n} wrong: the kind line names what was dug and the goal (${names.join(' → ')})`, lg.some(l => names.every(x => l.text.toLowerCase().includes(String(x).toLowerCase()))), lg);
      check(`${n} wrong: no negative words`, lg.every(l => !/\b(no|not|wrong|bad|oops|sorry|fail)\b/i.test(l.text)), lg);
      // tap the open hole → already (not a mistake)
      await sleep(1500); await clearEv(P);
      await tap(P, await moundPt(P, wrongId)); await sleep(300);
      check(`${n} already: tapping the open hole → already, still 1 miss`, (await evs(P, 'already')).length === 1 && (await evs(P, 'dig')).length === 0 && await W(P, () => KD.debug.world.misses === 1), await evTypes(P));
      // sand tap
      const sand = await W(P, () => {
        const w = KD.debug.world, L = w.layout, v = KD.debug.view(), B = w._bunBox();
        for (let y = L.groundY - 20; y > L.field.y0 - 30; y -= 13) for (let x = L.field.x0; x < L.field.x1; x += 13) {
          if (w._moundAt(x, y) || w._diggerHit(x, y)) continue; if (x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h) continue;
          let near = false; for (const m of w.mounds) { const h = w.moundHit(m.id); if (Math.hypot(h.x - x, h.y - y) < h.r + 40) near = true; } if (near) continue;
          const p = KD.debug.toScreen(x, y); if (window.__probe(p).ok) return p;
        }
        return null;
      });
      if (sand) {
        await clearEv(P); const m0 = await W(P, () => KD.debug.world.misses);
        await tap(P, sand); await sleep(250);
        check(`${n} sand: tap on empty sand → sandTap, no line, no miss`, (await evs(P, 'sandTap')).length === 1 && await W(P, m => KD.debug.world.misses === m, m0), await evTypes(P));
      } else check(`${n} sand: found an empty sand spot to tap`, false, 'none');
      // tap Lala → the prompt again (needs > 3 s after the ask)
      await sleep(3200);
      n0 = await vlen(P); await clearEv(P);
      const bub = await W(P, () => document.getElementById('bubbleText').textContent);
      await tap(P, await W(P, () => KD.debug.bunScreen())); await sleep(350);
      lg = await vlog(P, n0);
      check(`${n} Lala: tap → pokeBun and the prompt is said again word for word`, (await evs(P, 'pokeBun')).length === 1 && lg.some(l => l.text === bub), { bub, lg, ev: await evTypes(P) });
      // the right mound, tapping along → digs faster
      await clearEv(P);
      const tp = await moundPt(P, info.target);
      const tStart = Date.now();
      await tap(P, tp, 50);
      for (let i = 0; i < 5; i++) { await sleep(110); await tap(P, tp, 50); }
      await until(P, () => window.__ev.some(e => e.type === 'reveal'), null, 6000).catch(() => {});
      const dg = await evs(P, 'dig'), rv = await evs(P, 'reveal');
      const fastT = rv.length && dg.length ? rv[0].wt - dg[0].wt : null;
      const cf = await W(P, () => ({ firstScoop: KD.debug.world.cfg.firstScoop, autoScoop: KD.debug.world.cfg.autoScoop, n: KD.debug.world.cur.scoops }));
      const single = revealSpec(await W(P, () => window.__ev), cf, cf.n).spec;
      check(`${n} faster: re-tapping the digging mound → dig{again, added} and the reveal comes sooner (${fastT && fastT.toFixed(2)} s vs ${single.toFixed(2)} s for one tap with the same drive)`, dg.some(e => e.again && e.added) && fastT != null && fastT < single - 0.1, { dg: dg.map(e => [e.again, e.added, e.queued]), fastT, single, wall: Date.now() - tStart });
      check(`${n} faster: extra taps on the digging mound are not busy / misses`, (await evs(P, 'busy')).length === 0 && await W(P, () => KD.debug.world.misses === 1));
      const done = await playRoundByTouch(P);
      await until(P, () => window.__ev.some(e => e.type === 'roundDone'), null, 10000).catch(() => {});
      const rd2 = await evs(P, 'roundDone');
      check(`${n} wrong: round finishes by touch; the star count is lower (2 stars after 1 miss)`, done && rd2.length === 1 && rd2[0].stars === 2, { done, rd2, steps: info.steps });
      await sleep(1600);
      const hs = await W(P, () => ({ hud: +document.getElementById('hudStars').textContent, w: KD.debug.world.stars }));
      check(`${n} stars: HUD shows 3 + 2 = 5 = world.stars`, hs.hud === 5 && hs.w === 5, hs);
      check(`${n} stars never drop`, (await W(P, () => window.__drops)).length === 0);
      noErr(check, n + ' dig', P);
      await P.ctx.close();
    }
  },
  // the digger from one tap in later chapters + the optional RUB gesture (strokes queue fast scoops, never needed)
  // + the once-per-session TAP demo, all by real CDP touch
  async scoop(check) {
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL], ['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP]]) {
      const P = await open(d, 'mute=1&seed=5&age=4');
      // ---- baseline: ONE tap, the digger drives over and keeps scooping by itself (firstScoop, then autoScoop)
      await startTopic(P, 'colors', 2, 'w.cfg.surpriseTypes = []; w.round = 1;');
      let tgt = await W(P, () => KD.debug.world.stepInfo.targets[0]);
      await clearEv(P);
      await tap(P, await moundPt(P, tgt));
      await until(P, () => window.__ev.some(e => e.type === 'reveal'), null, 8000).catch(() => {});
      let dg = await evs(P, 'dig'), rv = await evs(P, 'reveal');
      const tapT = rv.length && dg.length ? rv[0].wt - dg[0].wt : null;
      const cf = await W(P, () => ({ firstScoop: KD.debug.world.cfg.firstScoop, autoScoop: KD.debug.world.cfg.autoScoop, n: KD.debug.world.cur.scoops }));
      const rs = revealSpec(await W(P, () => window.__ev), cf, cf.n);
      check(`${n} tap: one tap, chapter 3 — the digger opens the mound alone (reveal after ${tapT && tapT.toFixed(2)} s; spec drive ${rs.drive.toFixed(2)} + ${cf.firstScoop} + ${cf.n - 1}·${cf.autoScoop} = ${rs.spec.toFixed(2)} s, contract ≤ 2.09 s)`, tapT != null && Math.abs(tapT - rs.spec) < 0.06 && tapT <= 2.15 && dg.length === 1 && !dg[0].rub && (await evs(P, 'scoop')).length === cf.n, { tapT, rs, dg });

      // one round (colors, chapter 2, round 2: ≥ 3 mounds): C empty sand → D wrong dune (+ busy rub on the target while
      // it digs) → B the open wrong hole → A the right drift (timing). Rubs use ONE touchMove per swing (±50 CSS px):
      // CDP touch dispatch is slow here (≈ 0.2–0.45 s per event under load), so 5 sub-moves per swing would be a very slow rub.
      await startTopic(P, 'colors', 1, 'w.cfg.surpriseTypes = []; w.round = 1;');
      const info = await W(P, () => { const w = KD.debug.world, s = w.stepInfo; return { target: s.targets[0], others: w.mounds.filter(m => !s.targets.includes(m.id)).map(m => m.id), steps: w.cur.steps.length }; });
      tgt = info.target;
      // ---- C. rub EMPTY sand inside the dig site → sandTap {rub}, not a no-progress tap
      {
        const sc = await W(P, () => KD.debug.view().s);
        const ampCss = 30, spot = await sandSpot(P, ampCss / sc + 10);
        if (spot) {
          const s0 = await W(P, () => ({ np: KD.debug.world._noProg, mi: KD.debug.world.misses }));
          await clearEv(P);
          const t0 = await W(P, () => KD.debug.world.time);
          await rub(P, spot, { amp: ampCss, swings: 8, sub: 2 });
          await sleep(200);
          const t1 = await W(P, () => KD.debug.world.time);
          const st = await evs(P, 'sandTap'), s1 = await W(P, () => ({ np: KD.debug.world._noProg, mi: KD.debug.world.misses }));
          check(`${n} rub empty sand: sandTap {rub: true} puffs, at most every 0.25 s (${st.length} in ${(t1 - t0).toFixed(2)} s)`, st.length >= 1 && st.every(e => e.rub) && st.length <= Math.ceil((t1 - t0) / 0.25) + 1, { st: st.map(e => [e.rub, +e.wt.toFixed(2)]), ev: await evTypes(P) });
          check(`${n} rub empty sand: not a mistake / no-progress (noProg ${s0.np}→${s1.np}, misses ${s0.mi}→${s1.mi}), no hint, no dig, no soft`, s1.np === s0.np && s1.mi === s0.mi && (await evs(P, 'hint')).length === 0 && (await evs(P, 'dig')).length === 0 && (await evs(P, 'soft')).length === 0, { s0, s1, ev: await evTypes(P) });
        } else check(`${n} rub empty sand: found an empty sand spot ≥ amp from every dune`, false, 'none');
      }
      // ---- D. rub a WRONG dune → a wrong dig, judged when it pops out; meanwhile rub the target → busy only
      const wrongId = info.others[0];
      await clearEv(P);
      await rub(P, await moundPt(P, wrongId), { amp: 50, swings: 2, sub: 1 });
      const dW = await evs(P, 'dig');
      const m0 = await W(P, () => KD.debug.world.misses);
      const tb0 = await W(P, () => KD.debug.world.time);
      await rub(P, await moundPt(P, tgt), { amp: 50, swings: 3, sub: 1 });
      const tb1 = await W(P, () => KD.debug.world.time);
      const bz = await evs(P, 'busy');
      const tState = await W(P, id => KD.debug.world.moundById(id).state, tgt);
      check(`${n} rub busy: rubbing another dune while one digs → busy (${bz.length} in ${(tb1 - tb0).toFixed(2)} s, ≤ 1 per 0.25 s), it stays buried, no miss yet`, bz.length >= 1 && bz.length <= Math.ceil((tb1 - tb0) / 0.25) + 1 && tState === 'buried' && await W(P, m => KD.debug.world.misses === m, m0), { bz: bz.length, tState, ev: await evTypes(P) });
      await until(P, () => window.__ev.some(e => e.type === 'wrong' || e.type === 'found'), null, 8000).catch(() => {});
      const we = await evs(P, 'wrong');
      check(`${n} rub wrong dune: dig {rub} there → one wrong {kind:'thing'}, 1 miss, no soft`, dW[0] && dW[0].rub && dW[0].id === wrongId && we.length === 1 && we[0].id === wrongId && (await evs(P, 'soft')).length === 0 && await W(P, () => KD.debug.world.misses === 1), { dW, ev: await evTypes(P) });
      // ---- B. rub the OPEN wrong hole → exactly one 'already'
      await until(P, () => KD.debug.world.interactive, null, 8000).catch(() => {});
      await sleep(300);
      await clearEv(P);
      await rub(P, await moundPt(P, wrongId), { amp: 50, swings: 6, sub: 1 });
      await sleep(200);
      check(`${n} rub: rubbing an already-open hole → one 'already' per press, no dig, no new miss, no soft`, (await evs(P, 'already')).length === 1 && (await evs(P, 'dig')).length === 0 && (await evs(P, 'soft')).length === 0 && await W(P, () => KD.debug.world.misses === 1), await evTypes(P));
      // ---- A. rub the RIGHT dune: queues extra gusts (not slower than a tap), never a mistake / soft
      await until(P, () => KD.debug.world.interactive, null, 8000).catch(() => {});
      const n0 = await vlen(P); await clearEv(P);
      // like a child: keep rubbing until the thing pops out (≤ 12 swings)
      await rub(P, await moundPt(P, tgt), { amp: 50, swings: 12, sub: 1, stop: () => W(P, () => window.__ev.some(e => e.type === 'reveal')) });
      await until(P, () => window.__ev.some(e => e.type === 'reveal'), null, 8000).catch(() => {});
      dg = await evs(P, 'dig'); rv = await evs(P, 'reveal');
      const rubs = await evs(P, 'rub');
      const rubT = rv.length && dg.length ? rv[0].wt - dg[0].wt : null;
      const lgRub = await vlog(P, n0);
      check(`${n} rub: zig-zag ±50 px on the right dune → dig {rub: true} + rub strokes on that dune`, dg.length >= 1 && dg[0].rub === true && dg[0].id === tgt && rubs.length >= 2 && rubs.every(e => e.id === tgt), { dg: dg.map(e => [e.id, e.again, e.rub, e.added]), rubs: rubs.map(e => [e.id, e.result, e.dir, +e.wt.toFixed(2)]) });
      const rsRub = revealSpec(await W(P, () => window.__ev), cf, cf.n);
      check(`${n} rub: rubbing is a bonus — not slower than one tap with the same drive (reveal ${rubT && rubT.toFixed(2)} s vs ${rsRub.spec.toFixed(2)} s)`, rubT != null && rubT <= rsRub.spec + 0.02, { rubT, rsRub, rubs: rubs.map(e => +(e.wt - dg[0].wt).toFixed(2)) });
      check(`${n} rub: queued scoops ≤ rubMaxQueued 3 and never more than the scoops needed`, dg.every(e => (e.queued || 0) <= 3) && (await evs(P, 'scoop')).length === (await W(P, () => KD.debug.world.cur.scoops)), { q: dg.map(e => e.queued), sc: (await evs(P, 'scoop')).length });
      const strokeLines = await W(P, () => { const s = new Set(); for (let i = 0; i < 80; i++) { s.add(KD.I18N.t('en', 'scoop')); s.add(KD.I18N.t('en', 'rub')); } return [...s]; });
      const perStroke = lgRub.filter(l => strokeLines.includes(l.text));
      check(`${n} rub: no voice line per stroke (≤ 1 scoop / tap-hint line while rubbing; ${lgRub.length} lines incl. found)`, perStroke.length <= 1, lgRub);
      await until(P, () => window.__ev.some(e => e.type === 'found' || e.type === 'wrong'), null, 6000).catch(() => {});
      check(`${n} rub: never a mistake, never 'soft', never busy / sandTap / pokeBun`, (await evs(P, 'found')).length === 1 && (await evs(P, 'wrong')).length === 0 && (await evs(P, 'soft')).length === 0 && (await evs(P, 'busy')).length === 0 && (await evs(P, 'sandTap')).length === 0 && (await evs(P, 'pokeBun')).length === 0 && await W(P, () => KD.debug.world.misses === 1), await evTypes(P));
      const done = await playRoundByTouch(P);
      check(`${n} rub: the round finishes by touch`, done);
      noErr(check, n + ' rub', P);
      await P.ctx.close();
    }
    // ---- tap demo: the first ask of the session (chapter 1 round 1) → the ghost hand TAPS the right dune once (no rubDemo)
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL]]) {
      const P = await open(d, 'mute=1&seed=17&age=4');
      await tapEl(P, '#btnPlay');
      await until(P, () => window.__ev.some(e => e.type === 'tapDemo'), null, 15000).catch(() => {});
      await sleep(150);
      const td = await evs(P, 'tapDemo');
      const hh = await W(P, () => { const w = KD.debug.world, h = w.hintHand, a = KD.debug.answer(); return { rub: h && h.rub, demo: h && h.demo, id: h && h.id, ans: a && a.mound, glow: a && w.moundById(a.mound).glow, lvl: w.level, rd: w.round }; });
      check(`${n} tapDemo: first ask of the session → tapDemo on the right dune, hand taps (hintHand.rub false), no glow, no rubDemo`, td.length === 1 && hh.demo === true && !hh.rub && hh.id === hh.ans && td[0].id === hh.ans && hh.glow < 0.05 && hh.lvl === 0 && hh.rd === 0 && (await evs(P, 'rubDemo')).length === 0, { td, hh });
      const lines = await W(P, () => { const s = new Set(); for (let i = 0; i < 60; i++) s.add(KD.I18N.t('en', 'rub')); return [...s]; });
      await sleep(2500);
      const lg = await vlog(P);
      check(`${n} tapDemo: the tap hint line ("${lines[0]}") is queued after the prompt, and it is about tapping (no "rub")`, lg.some(l => lines.includes(l.text)) && lg.findIndex(l => lines.includes(l.text)) > 0 && lines.every(t => /tap/i.test(t) && !/\brub/i.test(t)), { lines, lg });
      await clearEv(P);
      const tg = await W(P, () => KD.debug.answer().mound);
      await tap(P, await moundPt(P, tg));
      await sleep(150);
      check(`${n} tapDemo: a real tap digs and ends the demo hand`, (await evs(P, 'dig')).length === 1 && !(await W(P, () => KD.debug.world.hintHand && KD.debug.world.hintHand.demo)), await evTypes(P));
      for (let r = 0; r < 2; r++) { await playRoundByTouch(P); await until(P, () => KD.debug.world.state === 'round' && KD.debug.world.phase === 'dig', null, 15000).catch(() => {}); }
      await sleep(1500);
      check(`${n} tapDemo: only once per session (none in later rounds)`, (await evs(P, 'tapDemo')).length === 0 && (await evs(P, 'rubDemo')).length === 0, await evTypes(P));
      noErr(check, n + ' tapDemo', P);
      await P.ctx.close();
    }
  },
  // the round-end PARTY in the cheer: the digger drives to digHome → Lala hops on (slide) → sits (pounce) → wheelie + honk ×2 →
  // hops off (popOut) → back home. Lala's pose box, the whole-move box (slideBox) and the digger box stay on screen (safe
  // insets), clear of the bubble — all 4 viewports + rotating mid-party
  async party(check) {
    const cases = [['iphoneP', DEV.iphoneP], ['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP], ['ipadL', DEV.ipadL], ['iphone L→P mid-party', DEV.iphoneL, DEV.iphoneP], ['ipad L→P mid-party', DEV.ipadL, DEV.ipadP], ['iphone P→L mid-party', DEV.iphoneP, DEV.iphoneL]];
    for (const [n, d, d2] of cases) {
      const P = await open(d, 'mute=1&seed=6&age=4');
      await startTopic(P, 'colors', 0, 'w.cfg.surpriseTypes = [];');
      await clearEv(P);
      await digSample(P, null);
      const ok = await playRoundByTouch(P);
      if (d2) { await until(P, () => KD.debug.world.bun.mood === 'jump' && KD.debug.world.bun.slideX > 20, null, 8000).catch(() => {}); await P.page.setViewportSize(d2.viewport); await sleep(300); }
      await until(P, () => window.__ev.some(e => e.type === 'popOut') && KD.debug.world.state !== 'roundDone', null, 12000).catch(() => {});
      await sleep(250);
      const S = (await digStop(P)).filter(s => s.state === 'roundDone' || s.sl > 0 || s.slX > 0 || s.jY > 0);
      const E = await W(P, () => window.__ev);
      const at = t => E.findIndex(e => e.type === t), cnt = t => E.filter(e => e.type === t).length;
      const honks = E.filter(e => e.type === 'honk' && !e.tap), sl = E.find(e => e.type === 'slide'), po = E.find(e => e.type === 'pounce'), pop = E.find(e => e.type === 'popOut');
      const rd = E.find(e => e.type === 'roundDone');
      const order = at('roundDone') >= 0 && at('roundDone') < at('slide') && at('slide') < at('pounce') && at('pounce') < at('popOut');
      check(`${n} party: round done by touch → slide (hop on, dist ${sl && sl.dist.toFixed(0)}) → pounce (sits) → popOut (hops off), once each`, ok && order && cnt('slide') === 1 && cnt('pounce') === 1 && cnt('popOut') === 1 && sl.dist > 0, { ok, order, ty: E.map(e => e.type).slice(-30) });
      check(`${n} party: two honks (i 1, 2) while she rides, between pounce and popOut`, honks.length === 2 && honks[0].i === 1 && honks[1].i === 2 && po && pop && honks.every(h => h.wt >= po.wt && h.wt <= pop.wt), honks.map(h => [h.i, +h.wt.toFixed(2)]));
      // the digger drove home first (layout.digHome, face +1); Lala takes off only once it is parked
      const dh = E.filter(e => e.type === 'drive' && rd && e.wt >= rd.wt);
      const atSlide = S.find(s => sl && s.wt >= sl.wt - 1e-6) || S[S.length - 1];
      check(`${n} party: the digger is parked at the party spot (w._partyAt, QA fix: never on a mound) when Lala hops on (${dh.length} drive(s) home)`, !!atSlide && !atSlide.driving && Math.hypot(atSlide.x - atSlide.home.x, atSlide.y - atSlide.home.y) < 2 && atSlide.face === (atSlide.home.face || 1), atSlide && { x: atSlide.x, y: atSlide.y, home: atSlide.home, face: atSlide.face, driving: atSlide.driving, dh });
      const ride = S.filter(s => s.mood === 'dive');
      const maxW = Math.max(0, ...S.map(s => s.wheelie)), moods = [...new Set(S.map(s => s.mood))];
      check(`${n} party: moods jump → dive (riding) seen, a wheelie (max ${maxW.toFixed(2)}), digger state 'party' while riding`, ['jump', 'dive'].every(m => moods.includes(m)) && maxW > 0.5 && ride.some(s => s.st === 'party'), { moods, maxW, st: [...new Set(ride.map(s => s.st))] });
      const badPose = S.filter(s => offScreen(s.pb, s)), badBub = S.filter(s => (s.sl > 0 || s.jY > 0) && ovl(s.pb, s.bubble));
      check(`${n} party: Lala's pose box stays inside the screen (safe insets) in all ${S.length} samples`, S.length > 10 && badPose.length === 0, badPose.slice(0, 2).map(s => ({ pb: s.pb, W: s.W, H: s.H, ins: s.ins, mood: s.mood })));
      check(`${n} party: Lala's hop / ride pose never overlaps the speech bubble`, badBub.length === 0, badBub.slice(0, 2).map(s => ({ pb: s.pb, bub: s.bubble, mood: s.mood })));
      const sb = await W(P, () => { const w = KD.debug.world, L = w.layout; return { box: w.slideBox(), W: L.W, H: L.H, ins: L.ins }; });
      check(`${n} party: the whole-move box (slideBox) is inside the screen`, !offScreen(sb.box, sb), sb);
      const db = diggerBad(S);
      check(`${n} party: the digger (incl. wheelie) stays inside the safe screen, off the bubble / HUD, no NaN`, db.off.length === 0 && db.over.length === 0 && db.nan.length === 0, { off: db.off.slice(0, 2), over: db.over.slice(0, 2), nan: db.nan.length });
      const end = await W(P, () => { const w = KD.debug.world, b = w.bun; return { sl: b.slide, x: b.slideX, j: b.jumpY, mood: b.mood, wheelie: w.digger.wheelie, dst: w.digger.state, state: w.state }; });
      check(`${n} party: Lala is back home on her feet (slide 0, slideX 0, jumpY 0), wheelie 0 after the cheer`, end.sl === 0 && Math.abs(end.x) < 0.5 && Math.abs(end.j) < 0.5 && end.wheelie === 0, end);
      check(`${n} party: cheer length ≤ cheerMax 6 s (roundDone → clear ${rd && E.find(e => e.type === 'clear') ? (E.find(e => e.type === 'clear').wt - rd.wt).toFixed(2) : '?'} s)`, rd && E.find(e => e.type === 'clear') && E.find(e => e.type === 'clear').wt - rd.wt <= 6 + 1.2, E.filter(e => ['roundDone', 'clear'].includes(e.type)).map(e => [e.type, e.wt]));
      noErr(check, n + ' party', P);
      await P.ctx.close();
    }
  },
  async count(check) {
    for (const [n, d, age, L] of [['ipadP', DEV.ipadP, 4, 'en'], ['iphoneL', DEV.iphoneL, 5, 'vi'], ['iphoneP', DEV.iphoneP, 6, 'en']]) {
      const P = await open(d, `mute=1&seed=7&age=${age}&lang=${L}`);
      await startTopic(P, 'count', 1, 'w.cfg.surpriseTypes = []; w.round = 2;');
      const info = await W(P, () => { const w = KD.debug.world, s = w.stepInfo; return { need: s.need, targets: s.targets.slice(), mode: s.mode, n: w.mounds.length, steps: w.cur.steps.map(x => x.mode), scoops: w.cur.scoops }; });
      check(`${n} count: count step with N + spares (N ${info.need}, mounds ${info.n})`, info.mode === 'count' && info.n > info.need, info);
      const n0 = await vlen(P); await clearEv(P);
      for (let i = 0; i < info.need; i++) {
        await tap(P, await moundPt(P, info.targets[i]));
        await until(P, k => window.__ev.filter(e => e.type === 'found').length >= k, i + 1, 8000).catch(() => {});
        if (i === 0) {
          await sleep(1200);
          await tap(P, await moundPt(P, info.targets[0])); await sleep(250);
          check(`${n} count: re-tapping a dug hole → already, not counted`, (await evs(P, 'already')).length >= 1 && await W(P, () => KD.debug.world.misses === 0), await evTypes(P));
        }
      }
      await until(P, () => window.__ev.some(e => e.type === 'stepDone'), null, 8000).catch(() => {});
      const fe = (await evs(P, 'found')).filter(e => e.count);
      check(`${n} count: N finds counted 1..N`, fe.length === info.need && fe.every((e, i) => e.count.i === i + 1 && e.count.n === info.need), fe.map(e => e.count));
      check(`${n} count: the counted finds are pinecones (thing.kind 'cone')`, fe.length === info.need && fe.every(e => e.thing && e.thing.kind === 'cone'), fe.map(e => e.thing));
      check(`${n} count: counting digs take 2 scoops (MECHANICS §0)`, info.scoops === 2 && (await evs(P, 'scoop')).length >= 2 * info.need && (await evs(P, 'scoop')).length <= 2 * info.need + 2, { scoops: info.scoops, ev: (await evs(P, 'scoop')).length });
      await until(P, k => window.__ev.filter(e => e.type === 'fountain').length >= k, info.need, 6000).catch(() => {});
      {   // a new dig while the bucket still lifts floats the find off at once (MECHANICS §0): every find is lifted unless the
          // next dig started before the lift could begin (liftUnder 0.25 s); every find reaches the bunting
        await until(P, k => window.__ev.filter(e => e.type === 'shelved').length >= k, info.need, 6000).catch(() => {});
        const E = await W(P, () => window.__ev), fd = E.filter(e => e.type === 'found'), fo = E.filter(e => e.type === 'fountain');
        const miss = fd.filter(f => !fo.some(x => x.id === f.id) && !E.some(e => e.type === 'dig' && !e.again && e.wt >= f.wt - 1e-6 && e.wt <= f.wt + 0.25 + 0.02));
        check(`${n} count: the bucket lifts every counted pinecone (${fo.length} lifts; ${fd.length - fo.length} floated off early by the next tap), all ${info.need} reach the bunting`, miss.length === 0 && E.filter(e => e.type === 'shelved').length === info.need, { miss, fo: fo.length, shelved: E.filter(e => e.type === 'shelved').length });
      }
      // event-based (the next round may already have started when this runs): no dig / reveal on a spare before stepDone
      const after = await W(P, sp => { const E = window.__ev, k = E.findIndex(e => e.type === 'stepDone'); return { k, touched: E.slice(0, k < 0 ? E.length : k).filter(e => ['dig', 'reveal', 'found', 'wrong'].includes(e.type) && sp.includes(e.id)).map(e => e.type + ':' + e.id) }; }, info.targets.slice(info.need));
      check(`${n} count: the step ends at N, the spares stay buried`, after.k >= 0 && after.touched.length === 0, after);
      await sleep(800);
      const lg = await vlog(P, n0), words = await W(P, ({ N, L }) => { const a = []; for (let i = 1; i <= N; i++) a.push(KD.I18N.sayCount(L, i)); return a; }, { N: info.need, L });
      check(`${n} count: counted aloud in ${L} (${words.join(' ')})`, words.every(w => lg.some(l => l.text === w && l.lang === L)), { words, lg: lg.map(l => l.text) });
      const ok = await playRoundByTouch(P);
      check(`${n} count: the round finishes by touch`, ok);
      noErr(check, n + ' count', P);
      await P.ctx.close();
    }
  },
  // help: hint after 2 taps without progress, assist after 4 (age 4), idle nudge, bubble tap repeats
  async help(check) {
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL]]) {
      const P = await open(d, 'mute=1&seed=9&age=4');
      await startTopic(P, 'animals', 1, 'w.cfg.surpriseTypes = []; w.round = 1;');
      const want = await W(P, () => KD.debug.world.stepInfo.targets[0]);
      const sand = await W(P, () => {
        const w = KD.debug.world, L = w.layout, B = w._bunBox();
        for (let y = L.groundY - 20; y > L.field.y0 - 30; y -= 13) for (let x = L.field.x1; x > L.field.x0; x -= 13) {
          if (w._moundAt(x, y) || w._diggerHit(x, y)) continue; if (x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h) continue;
          let near = false; for (const m of w.mounds) { const h = w.moundHit(m.id); if (Math.hypot(h.x - x, h.y - y) < h.r + 30) near = true; } if (near) continue;
          if (!w._inField(x, y)) continue;
          const p = KD.debug.toScreen(x, y); if (window.__probe(p).ok) return p;
        }
        return null;
      });
      if (!sand) { check(`${n} help: an empty sand spot inside the dig site exists`, false); await P.ctx.close(); continue; }
      await clearEv(P);
      await tap(P, sand); await sleep(150);
      check(`${n} hint: none after 1 sand tap`, (await evs(P, 'hint')).length === 0);
      await tap(P, sand); await sleep(250);
      const h = await evs(P, 'hint');
      const g = await W(P, id => ({ glow: KD.debug.world.moundById(id).glow, hand: !!KD.debug.world.hintHand }), want);
      check(`${n} hint: 2nd tap without progress → hint on the right mound, glow + ghost hand`, h.length === 1 && h[0].id === want && g.glow > 0.1 && g.hand, { h, g });
      for (let i = 0; i < 2; i++) { await tap(P, sand); await sleep(120); }
      await clearEv(P);
      await tap(P, sand); await sleep(300);
      const as = await evs(P, 'assist'), dg = await evs(P, 'dig');
      check(`${n} assist: after 4 taps (assistAfter, ages ≤ 4) without progress a sand tap digs the right mound`, as.length === 1 && as[0].id === want && dg.length === 1 && dg[0].id === want && dg[0].assist, await evTypes(P));
      check(`${n} assist: sand taps are never misses`, await W(P, () => KD.debug.world.misses === 0));
      await until(P, () => window.__ev.some(e => e.type === 'found'), null, 6000).catch(() => {});
      check(`${n} assist: the assisted dig is found`, (await evs(P, 'found')).length === 1);
      // idle nudge (speed 6 → ~2 s real) and bubble tap
      await startTopic(P, 'shapes', 2, 'w.cfg.surpriseTypes = [];');
      await clearEv(P); let n0 = await vlen(P);
      await W(P, () => KD.debug.setSpeed(6));
      await until(P, () => window.__ev.some(e => e.type === 'idle'), null, 15000).catch(() => {});
      await W(P, () => KD.debug.setSpeed(1));
      const bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n} idle: nudge after ~12 s without a touch, logged with the prompt (voice is log-only at speed > 1)`, (await evs(P, 'idle')).length >= 1, await evTypes(P));
      await sleep(3300);
      n0 = await vlen(P);
      await tapEl(P, '#bubble'); await sleep(300);
      const lg = await vlog(P, n0);
      check(`${n} bubble: a tap on the speech bubble repeats the prompt`, lg.some(l => l.text === bub), { bub, lg });
      check(`${n} bubble: the bubble tap does not reach the canvas`, (await evs(P, 'sandTap')).length === 0 && (await evs(P, 'dig')).length === 0);
      noErr(check, n + ' help', P);
      await P.ctx.close();
    }
  },
  async talk(check) {
    for (const [n, d, L] of [['iphoneL', DEV.iphoneL, 'en'], ['ipadP', DEV.ipadP, 'vi'], ['iphoneP', DEV.iphoneP, 'en'], ['ipadL', DEV.ipadL, 'en']]) {
      const P = await open(d, `mute=1&seed=8&age=4&lang=${L}`);
      for (const [right, topic] of [[true, 'shapes'], [false, 'count']]) {
        await startTopic(P, topic, right ? 1 : 2, 'w.cfg.surpriseTypes = [];');
        const s0 = await W(P, () => KD.debug.world.stars);
        await W(P, () => KD.debug.world._startTalk());   // forced via world internals (Talk normally follows round 4)
        await until(P, () => KD.debug.mode === 'talk');
        await sleep(500);
        const b = await W(P, r => {
          const w = KD.debug.world, btn = [...document.querySelectorAll('#talkChoices button')];
          const t = btn.find(x => r ? x.dataset.id === String(w.talk.answer) : x.dataset.id !== String(w.talk.answer));
          const q = t.getBoundingClientRect(), vis = btn.every(x => { const g = x.getBoundingClientRect(); return g.top >= 0 && g.bottom <= innerHeight && g.left >= 0 && g.right <= innerWidth && g.width >= 60 && g.height >= 60; });
          const e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
          return { p: { x: q.x + q.width / 2, y: q.y + q.height / 2 }, vis, el: !!(e && e.closest('button') === t), n: btn.length, sizes: btn.map(x => Math.round(x.getBoundingClientRect().width) + 'x' + Math.round(x.getBoundingClientRect().height)) };
        }, right);
        check(`${n} talk ${topic}: every choice on screen, ≥ 60 px, tappable`, b.vis && b.el, b);
        await clearEv(P);
        const n0 = await vlen(P);
        await tap(P, b.p); await sleep(400);
        const r = await evs(P, 'talkResult');
        check(`${n} talk ${topic}: tap the ${right ? 'right' : 'other'} answer → talkResult correct=${right}`, r.length === 1 && r[0].correct === right && !r[0].auto, r);
        await tap(P, b.p); await sleep(200);
        check(`${n} talk ${topic}: a second tap does not answer twice`, (await evs(P, 'talkResult')).length === 1);
        const lg = await vlog(P, n0);
        check(`${n} talk ${topic}: ${right ? 'praise' : 'kind'} line in ${L}, clean`, lg.length >= 1 && lg.every(l => l.lang === L && !/undefined|\{|\}|NaN/.test(l.text)) && lg.every(l => !/\b(no|not|wrong|oops)\b/i.test(l.text)), lg);
        await until(P, () => KD.debug.world.state !== 'talk' && KD.debug.mode === 'play', null, 8000).catch(() => {});   // talkAfterAnswer 1.6 s (world time)
        await sleep(300);
        const s1 = await W(P, () => KD.debug.world.stars);
        check(`${n} talk ${topic}: stars ${right ? '+1' : 'unchanged'} (${s0} → ${s1})`, s1 === s0 + (right ? 1 : 0));
        check(`${n} talk ${topic}: Talk time closes, play goes on`, await W(P, () => KD.debug.mode === 'play' && KD.debug.world.state !== 'talk' && document.getElementById('scrTalk').classList.contains('hidden')), await state(P));
      }
      noErr(check, n + ' talk', P);
      await P.ctx.close();
    }
  },
  async pause(check) {
    const P = await open(DEV.iphoneL, 'mute=1&seed=9&age=4');
    await startTopic(P, 'colors', 0, 'w.cfg.surpriseTypes = [];');
    await tapEl(P, '#btnPause'); await sleep(300);
    check('pause: pause button tap → paused, pause screen shown', await W(P, () => KD.debug.mode === 'paused' && !document.getElementById('scrPause').classList.contains('hidden')));
    const t0 = await W(P, () => KD.debug.world.time); await sleep(500);
    check('pause: world frozen', await W(P, t => KD.debug.world.time === t, t0));
    await clearEv(P);
    const a = await W(P, () => KD.debug.world.stepInfo.targets[0]);
    await tap(P, await moundPt(P, a)); await sleep(200);
    check('pause: a tap where the mound is does not dig', (await evs(P, 'dig')).length === 0 && await W(P, () => KD.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(500);
    check('pause: Resume → play, the prompt is repeated', await W(P, () => KD.debug.mode === 'play') && (await evs(P, 'ask')).length + (await vlog(P)).length > 0);
    // pause mid-dig: the dig waits and then completes
    await clearEv(P);
    await tap(P, await moundPt(P, a)); await sleep(250);
    await tapEl(P, '#btnPause'); await sleep(600);
    const dp = await W(P, () => ({ dig: !!KD.debug.world.dig, ev: window.__ev.map(e => e.type) }));
    await tapEl(P, '#btnResume');
    await until(P, () => window.__ev.some(e => e.type === 'found'), null, 6000).catch(() => {});
    check('pause mid-dig: the dig holds while paused and completes after Resume', dp.dig && !dp.ev.includes('reveal') && (await evs(P, 'found')).length === 1, { dp, ev: await evTypes(P) });
    // visibilitychange
    await startTopic(P, 'shapes', 1, 'w.cfg.surpriseTypes = [];');
    const hide = (h) => W(P, h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true); await sleep(200);
    check('visibility: hidden → paused', await W(P, () => KD.debug.mode === 'paused'));
    await hide(false); await sleep(200);
    check('visibility: visible again → stays paused until Resume', await W(P, () => KD.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(300);
    await clearEv(P);
    await tap(P, await moundPt(P, await W(P, () => KD.debug.answer().mound))); await sleep(300);
    check('visibility: after Resume a real tap digs again', (await evs(P, 'dig')).length === 1);
    // Talk time: pause button reachable and hide → paused → back to Talk
    await until(P, () => KD.debug.world.state === 'round' && !KD.debug.world.dig, null, 8000).catch(() => {});
    await W(P, () => KD.debug.world._startTalk()); await until(P, () => KD.debug.mode === 'talk');
    check('pause: the pause button is reachable during Talk time', await W(P, () => { const b = document.getElementById('btnPause'), r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && !!e && !!e.closest('#btnPause'); }));
    await hide(true); await sleep(150); await hide(false); await sleep(150);
    check('pause: Talk time pauses on hide', await W(P, () => KD.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(300);
    check('pause: Resume returns to Talk time with its choices', await W(P, () => KD.debug.mode === 'talk' && !document.getElementById('scrTalk').classList.contains('hidden') && document.querySelectorAll('#talkChoices button').length > 1));
    noErr(check, 'pause', P);
    await P.ctx.close();
  },
  async rotate(check) {
    const pairs = [['iphone P→L', DEV.iphoneP, DEV.iphoneL], ['iphone L→P', DEV.iphoneL, DEV.iphoneP], ['ipad L→P', DEV.ipadL, DEV.ipadP], ['ipad P→L', DEV.ipadP, DEV.ipadL]];
    for (const [n, d1, d2] of pairs) {
      const P = await open(d1, 'mute=1&seed=11&age=5');
      await startTopic(P, 'shapes', 1, 'w.cfg.surpriseTypes = []; w.round = 2;');
      const nm = await W(P, () => KD.debug.world.mounds.length);
      const a = await W(P, () => KD.debug.answer().mound);
      await clearEv(P);
      await tap(P, await moundPt(P, a)); await sleep(350);
      const mid = await W(P, id => ({ dig: !!KD.debug.world.dig, d: KD.debug.world.moundById(id).dig }), a);
      await P.page.setViewportSize(d2.viewport); await sleep(700);
      const L = await W(P, () => ({ W: KD.debug.world.layout.W, H: KD.debug.world.layout.H, portrait: KD.debug.world.layout.portrait }));
      check(`${n} rotate mid-dig (dig ${mid.d.toFixed(2)}): layout re-flows to the new orientation`, mid.dig && (L.W > L.H) === (d2.viewport.width > d2.viewport.height), { mid, L });
      await digSample(P, a);
      const pr = await W(P, () => { const w = KD.debug.world, bad = []; for (const m of w.mounds) { const r = window.__probe(KD.debug.moundScreen(m.id)); if (!r.ok) bad.push({ id: m.id, r }); if (m.x - m.w / 2 < 0 || m.x + m.w / 2 > w.layout.W || m.y > w.layout.H) bad.push({ id: m.id, off: [m.x, m.y, m.w] }); if (m.hasThing && m.state !== 'digging' && (m.thingX < 0 || m.thingX > w.layout.W || m.thingY - m.size < 0 || m.thingY > w.layout.H)) bad.push({ id: m.id, thing: [m.thingX, m.thingY, m.size] }); } for (const f of w.flying) if (f.x < 0 || f.x > w.layout.W || f.y < 0 || f.y > w.layout.H) bad.push({ flying: [f.x, f.y] }); return { bad }; });
      check(`${n} rotate: all ${nm} mounds (and the things not mid-dig) inside the new screen, tap points clear of HUD/bubble/bunting`, pr.bad.length === 0, pr.bad.slice(0, 3));
      await until(P, () => window.__ev.some(e => e.type === 'found' || e.type === 'wrong'), null, 6000).catch(() => {});
      await until(P, () => window.__ev.some(e => e.type === 'shelved'), null, 6000).catch(() => {});
      const sh = await W(P, id => { const w = KD.debug.world, s = w.layout.shelf; return { found: window.__ev.some(e => e.type === 'found' && e.id === id), shelved: window.__ev.some(e => e.type === 'shelved'), items: w.shelfItems.map(i => [Math.round(i.x), Math.round(i.y)]), shelf: [s.x, s.y, s.w, s.h] }; }, a);
      const SR = await digStop(P), dbr = diggerBad(SR);
      const parkedR = SR.filter(s => s.st === 'dig' && !s.driving && s.dig === 'scoop' && s.m), onTopR = parkedR.filter(s => s.foot.x < s.m.x + 0.25 * s.item && s.foot.x + s.foot.w > s.m.x - 0.25 * s.item);
      check(`${n} rotate: after the turn the digger (${SR.length} frames) stays inside the safe screen, off the bubble / HUD, no NaN`, SR.length > 10 && dbr.off.length === 0 && dbr.over.length === 0 && dbr.nan.length === 0, { off: dbr.off.slice(0, 2), over: dbr.over.slice(0, 2), nan: dbr.nan.length });
      check(`${n} rotate: the digger re-parks beside the mound (not on it, not on Lala)`, onTopR.length === 0 && !SR.some(s => !s.driving && ['dig', 'wait', 'lift'].includes(s.st) && ovl(s.body, s.bun)), { onTop: onTopR.slice(0, 2).map(s => ({ foot: s.foot, mx: s.m.x })) });
      check(`${n} rotate: the running dig completes (found + shelved)`, sh.found && sh.shelved, sh);
      check(`${n} rotate: finds sit on the new camp bunting`, sh.items.every(([x, y]) => x >= sh.shelf[0] && x <= sh.shelf[0] + sh.shelf[2] && y >= sh.shelf[1] && y <= sh.shelf[1] + sh.shelf[3] + 4), sh);
      // rotate back while a second dig runs, then finish the round
      const b = await W(P, () => { const x = KD.debug.answer(); return x && x.mound; });
      if (b) { await tap(P, await moundPt(P, b)); await sleep(200); await P.page.setViewportSize(d1.viewport); await sleep(700); }
      const ok = await playRoundByTouch(P);
      await until(P, () => window.__ev.some(e => e.type === 'roundDone'), null, 10000).catch(() => {});
      check(`${n} rotate back mid-dig: the round still finishes by touch (roundDone)`, ok && (await evs(P, 'roundDone')).length >= 1);
      noErr(check, n + ' rotate', P);
      await P.ctx.close();
    }
    // rotation MID-RUB: the finger is down and rubbing when the screen turns; the drag cancels cleanly, the moves that
    // follow (same finger, old coordinates) do nothing, the mounds re-flow inside the new screen, the dig still completes
    for (const [n, d1, d2] of pairs) {
      const P = await open(d1, 'mute=1&seed=12&age=4');
      await startTopic(P, 'colors', 1, 'w.cfg.surpriseTypes = []; w.round = 1;');
      const a = await W(P, () => KD.debug.answer().mound);
      await clearEv(P);
      let atRot = null;
      await rub(P, await moundPt(P, a), { amp: 50, swings: 6, mid: async i => {
        if (i !== 2) return;
        const before = await W(P, () => ({ rubs: window.__ev.filter(e => e.type === 'rub').length, dig: !!KD.debug.world.dig, press: !!KD.debug.world._press }));
        await P.page.setViewportSize(d2.viewport);
        await until(P, wd => (KD.debug.world.layout.W > KD.debug.world.layout.H) === wd, d2.viewport.width > d2.viewport.height, 4000).catch(() => {});
        await sleep(100);
        atRot = await W(P, b => ({ before: b, press: !!KD.debug.world._press, n: window.__ev.length, rubs: window.__ev.filter(e => e.type === 'rub').length, W: KD.debug.world.layout.W, H: KD.debug.world.layout.H }), before);
      } });
      await sleep(200);
      const after = await W(P, k => ({ press: !!KD.debug.world._press, late: window.__ev.slice(k).filter(e => ['rub', 'dig', 'soft', 'sandTap', 'busy', 'wrong', 'already', 'pokeBun'].includes(e.type)).map(e => e.type) }), atRot ? atRot.n : 0);
      check(`${n} rotate mid-rub (rubbing: ${atRot && atRot.before.rubs} strokes, dig ${atRot && atRot.before.dig}): the press is dropped on resize (world._press null)`, atRot && atRot.before.press && atRot.before.dig && !atRot.press && (atRot.W > atRot.H) === (d2.viewport.width > d2.viewport.height), atRot);
      check(`${n} rotate mid-rub: later moves / the lift of that finger do nothing (no rub / dig / soft / sandTap / busy / wrong)`, after.late.length === 0 && !after.press, after);
      const pr = await W(P, () => { const w = KD.debug.world, bad = []; for (const m of w.mounds) { const r = window.__probe(KD.debug.moundScreen(m.id)); if (!r.ok) bad.push({ id: m.id, r }); if (m.x - m.w / 2 < 0 || m.x + m.w / 2 > w.layout.W || m.y > w.layout.H) bad.push({ id: m.id, off: [m.x, m.y, m.w] }); } return bad; });
      check(`${n} rotate mid-rub: mounds inside the new screen, tap points clear of HUD/bubble/shelf`, pr.length === 0, pr.slice(0, 3));
      await until(P, () => window.__ev.some(e => e.type === 'found' || e.type === 'wrong'), null, 8000).catch(() => {});
      check(`${n} rotate mid-rub: the dig the rub started completes (found, no wrong, no miss)`, (await evs(P, 'found')).length === 1 && (await evs(P, 'wrong')).length === 0 && await W(P, () => KD.debug.world.misses === 0), await evTypes(P));
      await clearEv(P);
      const b = await W(P, () => { const x = KD.debug.answer(); return x && x.mound; });
      if (b) { await until(P, () => KD.debug.world.interactive, null, 8000).catch(() => {}); await rub(P, await moundPt(P, b), { sub: 1 }); await sleep(200); check(`${n} rotate mid-rub: a new rub after the rotation digs again`, (await evs(P, 'dig')).some(e => e.rub), await evTypes(P)); }
      const ok = await playRoundByTouch(P);
      check(`${n} rotate mid-rub: the round still finishes by touch`, ok);
      noErr(check, n + ' rotate mid-rub', P);
      await P.ctx.close();
    }
  },
  async multi(check) {
    for (const [n, d] of [['ipadL', DEV.ipadL], ['iphoneP', DEV.iphoneP]]) {
      const P = await open(d, 'mute=1&seed=15&age=4');
      await startTopic(P, 'colors', 1, 'w.cfg.surpriseTypes = []; w.round = 1;');
      const ids = await W(P, () => { const w = KD.debug.world, t = w.stepInfo.targets[0]; return { right: t, wrong: w.mounds.find(m => m.id !== t).id }; });
      const right = await moundPt(P, ids.right), wrong = await moundPt(P, ids.wrong);
      const rest = await W(P, () => { const L = KD.debug.world.layout; return KD.debug.toScreen(L.W / 2, L.H - 6); });
      await clearEv(P);
      // finger 1 rests, finger 2 taps the right mound → ignored
      await touch(P, 'touchStart', [{ x: rest.x, y: rest.y, id: 1 }]); await sleep(60);
      await touch(P, 'touchStart', [{ x: rest.x, y: rest.y, id: 1 }, { x: right.x, y: right.y, id: 2 }]); await sleep(70);
      await touch(P, 'touchMove', [{ x: rest.x, y: rest.y, id: 1 }]); await sleep(60);
      await touch(P, 'touchEnd'); await sleep(400);
      check(`${n} multi: a second finger on a mound is ignored (no dig)`, (await evs(P, 'dig')).length === 0, await evTypes(P));
      // finger 1 on the right mound, finger 2 on a wrong one → one dig, no mistake
      await clearEv(P);
      await touch(P, 'touchStart', [{ x: right.x, y: right.y, id: 1 }]); await sleep(40);
      await touch(P, 'touchStart', [{ x: right.x, y: right.y, id: 1 }, { x: wrong.x, y: wrong.y, id: 2 }]); await sleep(40);
      await touch(P, 'touchEnd'); await sleep(2400);
      const ds = await evs(P, 'dig');
      check(`${n} multi: first finger digs, the second makes no dig and no mistake`, ds.length === 1 && ds[0].id === ids.right && (await evs(P, 'wrong')).length === 0 && (await evs(P, 'busy')).length === 0, await evTypes(P));
      noErr(check, n + ' multi', P);
      await P.ctx.close();
    }
  },
  async surprise(check) {
    for (const [n, d] of Object.entries(DEV)) {
      for (const kind of ['chipmunk', 'robin']) {
        const P = await open(d, 'mute=1&seed=14&age=4');
        // forced: the surprise type and round via world.cfg / _surpriseRound (one surprise round per chapter normally)
        await startTopic(P, 'animals', 1, `w.cfg.surpriseTypes = ['${kind}']; w._surpriseRound = 1; w.round = 1;`);
        const got = await W(P, () => KD.debug.world.surprise);
        const fn = kind === 'chipmunk' ? () => !!KD.debug.chipmunkScreen() : () => { const p = KD.debug.robinScreen(); return !!p && p.x > 60 && p.x < innerWidth - 60; };
        let seen = true;
        await until(P, fn, null, 20000).catch(() => { seen = false; });
        if (!seen) { check(`${n} ${kind}: surprise appears and becomes tappable (round surprise=${got})`, false, await W(P, () => ({ chipmunk: KD.debug.world.chipmunk, robin: KD.debug.world.robin && { x: KD.debug.world.robin.x, y: KD.debug.world.robin.y }, L: KD.debug.world.layout.robinY, ev: window.__ev.map(e => e.type) }))); await P.ctx.close(); continue; }
        await sleep(kind === 'chipmunk' ? 300 : 0);
        const p = await W(P, k => { if (k === 'chipmunk') return KD.debug.chipmunkScreen(); const q = KD.debug.robinScreen(), pt = KD.debug.world.robin, s = KD.debug.view().s; return { x: q.x + pt.dir * 170 * 0.06 * s, y: q.y, r: q.r }; }, kind);
        const pr = await W(P, p => window.__probe(p), p);
        check(`${n} ${kind}: tap point on screen, clear of HUD/bubble, hits the canvas`, pr.inside && !pr.domHud && !pr.domBubble && pr.el === 'game', pr);
        const s0 = await W(P, () => ({ stars: KD.debug.world.stars, misses: KD.debug.world.misses, noProg: KD.debug.world._noProg }));
        await clearEv(P);
        const n0 = await vlen(P);
        await tap(P, p); await sleep(400);
        const tapEv = kind + 'Tap';
        check(`${n} ${kind}: real tap → ${tapEv}`, (await evs(P, tapEv)).length === 1, await evTypes(P));
        const s1 = await W(P, () => ({ stars: KD.debug.world.stars, misses: KD.debug.world.misses, noProg: KD.debug.world._noProg }));
        check(`${n} ${kind}: no score / miss / no-progress change, no dig`, JSON.stringify(s0) === JSON.stringify(s1) && (await evs(P, 'wrong')).length === 0 && (await evs(P, 'dig')).length === 0 && (await evs(P, 'sandTap')).length === 0, { s0, s1 });
        const lg = await vlog(P, n0);
        check(`${n} ${kind}: a tap line is logged`, lg.length >= 1, lg);
        const ok = await playRoundByTouch(P);
        check(`${n} ${kind}: round still finishes by touch`, ok);
        noErr(check, `${n} ${kind}`, P);
        await P.ctx.close();
      }
    }
  },
  async bots(check) {
    const jobs = [];
    let scoopSaid = 0;
    const devs = Object.entries(DEV);
    let k = 0;
    for (const age of [3, 4, 5, 6, 7]) for (const [dn, dev] of devs) jobs.push({ age, dn, dev, lang: (k++ % 2) ? 'vi' : 'en' });
    const run = async j => {
      const P = await open(j.dev, `mute=1&seed=${30 + j.age}&age=${j.age}&lang=${j.lang}&speed=8&bot=1&autostart=1`);
      const t0 = Date.now();
      let ok = true, info = null;
      try { await P.page.waitForFunction(() => KD.debug.mode === 'done', null, { timeout: 300000, polling: 250 }); }
      catch (e) { ok = false; info = await W(P, () => KD.debug.getState()); }
      await sleep(1200);
      const r = await W(P, L => {
        const sd = window.__ev.filter(e => e.type === 'sessionDone')[0];
        const lines = KD.debug.voiceLog.map(x => x.text);
        const ty = {}; window.__ev.forEach(e => { ty[e.type] = (ty[e.type] || 0) + 1; });
        const done = document.getElementById('scrDone'), btn = document.getElementById('btnAgain').getBoundingClientRect();
        return { sd: sd && sd.stars, world: KD.debug.world.stars, hud: +document.getElementById('hudStars').textContent, done: +document.getElementById('doneStars').textContent,
          doneShown: !done.classList.contains('hidden'), againOn: btn.width > 0 && btn.bottom <= innerHeight,
          drops: window.__drops, stats: KD.debug.stats, wrongLang: KD.debug.voiceLog.filter(x => x.lang !== L).length,
          badLines: lines.filter(t => !t.trim() || /[{}]|undefined|NaN|\bnull\b/.test(t)).slice(0, 3), vi: lines.filter(t => /[ạàáảãđươ]/i.test(t)).length, lines: lines.length,
          levels: ty.level, talks: ty.talk, surprises: (ty.chipmunk || 0) + (ty.robin || 0),
          found: ty.found || 0, fountain: ty.fountain || 0, oasis: ty.oasis || 0, shelved: ty.shelved || 0, slide: ty.slide || 0, pounce: ty.pounce || 0, popOut: ty.popOut || 0, roundDone: ty.roundDone || 0,
          removed: ['twirl', 'rubDemo', 'slidePuff', 'hatch', 'fling', 'sandLand'].filter(t => ty[t]),
          scoop: ty.scoop || 0, dump: ty.dump || 0, bigLand: window.__ev.filter(e => e.type === 'clodLand' && e.big).length, reveal: ty.reveal || 0, wrong: ty.wrong || 0,
          drive: ty.drive || 0, park: ty.park || 0, rideHonk: window.__ev.filter(e => e.type === 'honk' && !e.tap).length,
          digIds: window.__ev.filter(e => e.type === 'dig' && !e.again).length, tapDemo: ty.tapDemo || 0, rubDig: window.__ev.filter(e => e.type === 'dig' && !e.again && e.rub).length, digs: window.__ev.filter(e => e.type === 'dig' && !e.again).length,
          texts: lines.concat([document.getElementById('bubbleText').textContent]),
          scoopLine: (() => { const s = new Set(); for (let i = 0; i < 80; i++) s.add(KD.I18N.t(L, 'scoop')); return lines.some(t => s.has(t)); })(),
          jets: KD.debug.world.mounds.every(m => [m.jet || 0, m.oasis || 0].every(Number.isFinite)) };
      }, j.lang);
      const tag = `bot ${j.dn} ${j.lang} age ${j.age}`;
      check(`${tag}: reaches the done screen (${((Date.now() - t0) / 1000).toFixed(0)} s, ${r.stats.rounds} rounds, ${r.talks} talks, ${r.surprises} surprises)`, ok && r.doneShown && r.againOn, info || r);
      check(`${tag}: 4 chapters × 4 rounds, Talk time after each chapter`, r.stats.rounds === 16 && r.talks === 4, { rounds: r.stats.rounds, talks: r.talks });
      check(`${tag}: stars only go up; sessionDone = world = HUD = done panel (${r.sd})`, r.drops.length === 0 && r.sd === r.world && r.done === r.sd, r);
      check(`${tag}: mostly taps — rub digs ${r.rubDig} of ${r.digs} first digs (bot pRub 0.1)`, r.digs > 0 && r.rubDig <= r.digs * 0.35, { rubDig: r.rubDig, digs: r.digs });
      check(`${tag}: every right find is lifted (fountain ${r.fountain} vs found ${r.found}; ≥ 0.85 — a new dig during the lift floats it off early) and lands on the bunting (shelved ${r.shelved}), saplings ${r.oasis}`, r.found > 0 && r.fountain <= r.found && r.fountain >= r.found * 0.85 && r.shelved === r.found && r.oasis >= r.found * 0.8 && r.jets, { found: r.found, fountain: r.fountain, oasis: r.oasis, shelved: r.shelved });
      check(`${tag}: every dig reveals (reveal ${r.reveal} = found + wrong ${r.found + r.wrong}); a dump per scoop (${r.dump} / ${r.scoop}), a big clod lands per dump (${r.bigLand}); drives ${r.drive}, parks ${r.park}`, r.reveal === r.found + r.wrong && r.dump === r.scoop && r.bigLand >= r.dump - 2 && r.park >= r.drive * 0.8 && r.park <= r.drive + 1, { reveal: r.reveal, found: r.found, wrong: r.wrong, scoop: r.scoop, dump: r.dump, bigLand: r.bigLand, drive: r.drive, park: r.park });
      check(`${tag}: a party per round (slide ${r.slide} / pounce ${r.pounce} / popOut ${r.popOut} vs roundDone ${r.roundDone}), 2 ride honks per round (${r.rideHonk}), one tapDemo, no removed events`, r.roundDone > 0 && r.slide === r.roundDone && r.pounce === r.roundDone && r.popOut === r.roundDone && r.rideHonk === 2 * r.roundDone && r.tapDemo === 1 && r.removed.length === 0, { slide: r.slide, pounce: r.pounce, popOut: r.popOut, rd: r.roundDone, rideHonk: r.rideHonk, tapDemo: r.tapDemo, removed: r.removed });
      if (r.scoopLine) scoopSaid++;
      const sw = snowWords(r.texts);
      check(`${tag}: no desert / oasis / whirlwind / carpet / snow words in ${r.texts.length} voice lines`, sw.length === 0, sw.slice(0, 5));
      check(`${tag}: voice lines clean and all in ${j.lang}`, r.badLines.length === 0 && r.wrongLang === 0 && (j.lang === 'vi' ? r.vi > r.lines * 0.5 : r.vi === 0), r);
      noErr(check, tag, P);
      await P.ctx.close();
    };
    const q = jobs.slice();
    await Promise.all(Array.from({ length: 3 }, async () => { while (q.length) await run(q.shift()); }));
    check(`bots: the "Dig, dig!" scoop line (VOICE.md) is said in some session (${scoopSaid}/${jobs.length} sessions; log-only at speed > 1)`, scoopSaid > 0, { scoopSaid, sessions: jobs.length });
  }
};

(async () => {
  srv = await serve(); browser = await chromium.launch();
  for (const n of Object.keys(G)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const log = [];
    const check = (name, ok, info) => { results.push({ group: n, name, ok: !!ok, info: ok ? '' : info }); log.push((ok ? 'PASS ' : 'FAIL ') + name + (ok || info == null ? '' : '  -- ' + JSON.stringify(info).slice(0, 700))); };
    const t0 = Date.now();
    try { await G[n](check); } catch (e) { check(`${n}: group crashed`, false, String(e && e.stack || e).slice(0, 700)); }
    console.log(`[${n}] ${((Date.now() - t0) / 1000).toFixed(0)} s\n  ` + log.join('\n  '));
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  const fails = results.filter(r => !r.ok);
  console.log(`\n${results.length - fails.length}/${results.length} checks passed` + (fails.length ? `, ${fails.length} FAILED` : ''));
  process.exit(fails.length ? 1 : 0);
})();
