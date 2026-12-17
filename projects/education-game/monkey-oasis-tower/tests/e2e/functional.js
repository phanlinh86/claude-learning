// Functional QA suite for Mimo's Oasis Tower (palm seesaw) — REAL touch input (CDP Input.dispatchTouchEvent) on iPhone/iPad-sized
// mobile contexts (isMobile + hasTouch).
//   node tests/e2e/functional.js                        (all groups)
//   node tests/e2e/functional.js drag wrong rotate      (only some groups)
//   JOBS=2 node tests/e2e/functional.js                 (groups run in parallel pages; default 2)
// Groups: boot lang gate settings flags volume drag wrong miss tap poke multi talk pause visibility rotate idle countup
//         bot done layout bird tapx words seesaw beside animals slowtap hens talkretry
// Prints PASS/FAIL per check + a per-group summary, writes tests/out/functional/results.json (+ screenshots),
// exits 1 on any FAIL. Never edits the game: it only reads OT.debug / world state and touches the screen.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');

const OUT = path.join(__dirname, '..', 'out', 'functional'); fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  iphoneP: { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 },
  iphoneL: { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 },
  ipadL: { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
};
const ALL = [DEV.iphoneP, DEV.iphoneL, DEV.ipadP, DEV.ipadL];
const ONLY = process.argv.slice(2);
const JOBS = Math.max(1, +process.env.JOBS || 2);
const HEAVY = Math.max(1, +process.env.HEAVY || 2);   // parallel pages inside the bot group
const BOT_SPEED = +process.env.BOT_SPEED || 20;

const results = [];
function checker(group, log) {
  return function check(name, ok, info) {
    results.push({ group, name, ok: !!ok, info: ok || info == null ? '' : info });
    log.push((ok ? 'PASS ' : 'FAIL ') + name + (ok || info == null ? '' : '  -- ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 700)));
    return !!ok;
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VI_RE = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũờởỡợứừửữựấầẩẫậắằẳẵặếềểễệốồổỗộớ]/i;
const NEG_RE = /\b(no|nope|wrong|bad|incorrect|oops)\b|\bsai\b|không đúng|không phải/i;
function badText(s) {
  if (s == null) return null;
  s = String(s);
  if (!s.trim()) return 'empty';
  if (/[{}]/.test(s)) return 'brace';
  if (/\bundefined\b|\bNaN\b|\bnull\b|\[object/.test(s)) return 'undefined/NaN/null';
  if (/\b(p|ui|topic|talk|say|session|weather|surprise|stack|count|bird|blow|mango)\.[a-zA-Z0-9]/.test(s)) return 'raw i18n key';
  return null;
}

/* Leftovers from Koko's Cake Tower, Pip's Reef Tower and Momo's Farm Tower (EN + VI). "bee" is allowed only as the spoken name of the letter B. */
const OLD_RE = /\b(cakes?|cupcakes?|koalas?|koko|cherr(y|ies)|candles?|frosting|icing|reef|seas?|ocean|octopus|bubbles?|pearls?|starfish|jellyfish|puffer|shells?|coral|seabed|underwater)\b|bánh kem|bánh ngọt|\bnến\b|anh đào|gấu túi|con ong|\bkoko\b|biển|san hô|bạch tuộc|sao biển|con sứa|vỏ sò|bong bóng|cá nóc/i;
const FARM_RE = /\b(farms?|barns?|hoists?|hooks?|crates?|carrots?|bunn(y|ies)|rabbits?|hens?|chickens?|robins?|sunflowers?|hay ?bales?|eggs?|cows?|pigs?|sheep|horses?|oink|moo)\b|thùng|\bthỏ\b|cà rốt|trứng|nông trại|hướng dương|ròng rọc|con gà|con bò|con heo|con lợn|con cừu|con ngựa/i;
function oldWord(s) {
  s = String(s || '');
  if (OLD_RE.test(s) || FARM_RE.test(s)) return true;
  const bee = s.replace(/\b(letter|big|small) bee\b/gi, '').replace(/\bbee is for\b/gi, '').replace(/(^|[\s"“(])bee([!.?,”")]|$)/gi, '$1$2');
  return /\bbees?\b/i.test(bee);
}

let srv, browser;
const ctxOpts = d => ({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true, locale: 'en-US' });
async function open(dev, q = '', opt = {}) {
  const ctx = opt.ctx || await browser.newContext(ctxOpts(dev));
  if (opt.init) await ctx.addInitScript(opt.init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.goto(srv.url + (q ? '?' + q : ''));
  await waitTitle(page);
  await installEv(page);
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, errors, cdp, dev, close: () => (opt.ctx ? page.close() : ctx.close()) };
}
async function waitTitle(page) {
  await page.waitForFunction(() => window.OT && OT.debug && OT.debug.mode === 'title', null, { timeout: 15000 });
}
/* Record a COPY of every world event (main still drains and handles them), every voice line (unbounded; OT.Voice.log
 * is trimmed at 600), every world.pointerDown call and every setViewport. */
async function installEv(page) {
  await page.evaluate(() => {
    const DONE_T = new Set(['towerDone', 'mango', 'mangoOn', 'count', 'superHop', 'grabMango', 'munch', 'blow', 'flowersOut', 'sprinkles', 'roundDone']);
    window.__ev = window.__ev || []; window.__downs = window.__downs || 0; window.__vl = window.__vl || [];
    window.__downLog = window.__downLog || []; window.__vpLog = window.__vpLog || [];
    if (OT.Voice && !OT.Voice.__hooked) {
      OT.Voice.__hooked = true;
      const vs = OT.Voice.say;
      OT.Voice.say = function (text, opts) { window.__vl.push({ lang: (opts && opts.lang) || OT.Voice.getLang(), text: String(text == null ? '' : text), ev: window.__ev.length }); return vs.apply(this, arguments); };
    }
    const w = OT.debug.world;
    if (w.__hooked) return;
    w.__hooked = true;
    const o = w._emit;
    w._emit = function (e) {
      const c = Object.assign({ at: performance.now(), wt: this.time, ph: this.phase, st: this.state, lv: this.level, rd: this.round, vl: window.__vl.length }, e);
      if (DONE_T.has(e.type)) { c.nc = this.flowers ? this.flowers.length : -1; c.nt = this.tower ? this.tower.blocks.length : -1; c.lit = (this.flowers || []).filter(k => k.lit > 0.5).length; c.gs = this.goal ? this.goal.state : null; c.hop = this.mimoHop ? this.mimoHop.state : null; }
      if (e.block && e.block.kind === 'animal') c.bAnimal = e.block.animal || e.block.value;
      if (e.talk) c.tk = { promptKey: e.talk.promptKey, params: e.talk.params, answerId: e.talk.answerId };
      delete c.talk; delete c.block; delete c.want;
      window.__ev.push(c);
      if (window.__ev.length > 20000) window.__ev.splice(0, 5000);
      if (e.type === 'talk' && window.__stopBotOnTalk) { OT.debug.setBot(false); OT.debug.setSpeed(1); }
      if (e.type === 'bird' && window.__stopBotOnBird) { window.__stopBotOnBird = false; OT.debug.setBot(false); OT.debug.setSpeed(1); this.cancelDrag(); }
      return o.call(this, e);
    };
    const pd = w.pointerDown;
    w.pointerDown = function (x, y) {
      window.__downs++;
      const ph = this.phase, st = this.state;
      const r = pd.call(this, x, y); window.__lastDown = r;
      window.__downLog.push({ ph, st, x: Math.round(x), y: Math.round(y), r: r == null ? null : r });
      if (window.__downLog.length > 500) window.__downLog.splice(0, 100);
      return r;
    };
    const sv = w.setViewport;
    w.setViewport = function (W, H, ins) {
      const pressed = !!this._press;
      window.__vpLog.push({ W, H, ph: this.phase, st: this.state, pressed, states: (this.pieces || []).map(p => p.state).join() });
      return sv.call(this, W, H, ins);
    };
  });
}
/* The done sequence of every finished tower (farm): towerDone → mango (→ mangoOn) → count 1…n → superHop → grabMango
 * (mango 'held', Mimo in the air) → munch → flowersOut → sprinkles → roundDone (n = crates), sunflowers = n, all lit
 * before the hop. Timing: towerDone→roundDone between 1.5 s and 4.5 + 0.45·n s game time. Returns problems. */
const DONE_TYPES = ['towerDone', 'mango', 'mangoOn', 'count', 'superHop', 'grabMango', 'munch', 'flowersOut', 'sprinkles', 'roundDone'];
const doneSeq = page => page.evaluate(T => {
  const ev = window.__ev.filter(e => T.includes(e.type)), out = [];
  let towers = 0;
  for (let i = 0; i < ev.length; i++) {
    if (ev[i].type !== 'towerDone') continue;
    const j = ev.findIndex((e, k) => k > i && e.type === 'roundDone');
    if (j < 0) { if (i < ev.length - 1) out.push(`tower @${ev[i].lv}:${ev[i].rd}: no roundDone after towerDone`); continue; }
    towers++;
    const seq = ev.slice(i, j + 1), n = ev[i].n, tag = `tower ${ev[i].lv}:${ev[i].rd} n=${n}`;
    const want = ['towerDone', 'mango'].concat(Array(n).fill('count'), ['superHop', 'grabMango', 'munch', 'flowersOut', 'sprinkles', 'roundDone']);
    const got = seq.map(e => e.type).filter(t => t !== 'mangoOn');
    if (got.join() !== want.join()) out.push(`${tag}: order ${seq.map(e => e.type).join('>')}`);
    const cnt = seq.filter(e => e.type === 'count');
    if (cnt.map(e => e.i).join() !== want.filter(t => t === 'count').map((_, k) => k + 1).join() || cnt.some(e => e.n != null && e.n !== n)) out.push(`${tag}: count i ${cnt.map(e => e.i + '/' + e.n).join()}`);
    if (ev[i].nt !== n) out.push(`${tag}: towerDone n ≠ tower crates ${ev[i].nt}`);
    const co = seq.find(e => e.type === 'flowersOut'), hop = seq.find(e => e.type === 'superHop'), gr = seq.find(e => e.type === 'grabMango');
    if (!co || co.nc !== n) out.push(`${tag}: flowersOut flowers=${co && co.nc}`);
    if (hop && (hop.nc !== n || hop.lit !== n)) out.push(`${tag}: at superHop flowers=${hop.nc} lit=${hop.lit}`);
    if (gr && gr.gs !== 'held') out.push(`${tag}: at grabMango goal.state=${gr.gs} (want held)`);
    const dt = ev[j].wt - ev[i].wt;
    if (dt < 1.5 || dt > 4.5 + 0.45 * n) out.push(`${tag}: towerDone→roundDone ${dt.toFixed(2)} s`);
  }
  return { towers, out };
}, DONE_TYPES);
const evOf = (page, t) => page.evaluate(t => window.__ev.filter(e => e.type === t), t);
const evTypes = page => page.evaluate(() => window.__ev.map(e => e.type));
const clearEv = page => page.evaluate(() => { window.__ev = []; window.__downLog = []; });
const mode = page => page.evaluate(() => OT.debug.mode);
const downs = page => page.evaluate(() => window.__downs);
const vlen = page => page.evaluate(() => window.__vl.length);
const vsince = (page, n) => page.evaluate(n => window.__vl.slice(n).map(l => l.text), n);
const visible = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return !!e && !e.classList.contains('hidden') && e.getBoundingClientRect().width > 0; }, id);
async function shot(c, name) { try { await c.page.screenshot({ path: path.join(OUT, `${c.dev.name}-${name}.png`) }); } catch (e) { /* ignore */ } }
const wstate = page => page.evaluate(() => { const w = OT.debug.world; return { mode: OT.debug.mode, state: w.state, phase: w.phase, round: w.round, level: w.level, topic: w.topic, ask: w.ask, asks: w.asks, stars: w.stars, misses: w.misses, askMisses: w.askMisses, tower: w.tower ? w.tower.blocks.length : 0 }; });
const setSpeed = (page, s) => page.evaluate(s => OT.debug.setSpeed(s), s);
const towerN = page => page.evaluate(() => OT.debug.world.tower.blocks.length);

async function waitAsk(page, timeout = 25000) {
  await page.waitForFunction(() => { const w = OT.debug.world; return OT.debug.mode === 'play' && w.state === 'round' && w.phase === 'ask' && OT.debug.answerId() != null && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout });
  await sleep(60);
}
/* The current ask's choice blocks (CSS px hit boxes) + state; the right one flagged. */
const piecesInfo = page => page.evaluate(() => {
  const w = OT.debug.world, a = OT.debug.answerId();
  return w.pieces.filter(p => p.askIdx === w.ask && p.state !== 'out').map(p => Object.assign({ id: p.id, right: p.id === a, state: p.state, glow: p.glow || 0, homeX: p.homeX, homeY: p.homeY, lx: p.x, ly: p.y }, OT.debug.pieceScreen(p.id)));
});
const pieceState = (page, id) => page.evaluate(id => { const p = OT.debug.world.pieceById(id); return p && { state: p.state, x: p.x, y: p.y, homeX: p.homeX, homeY: p.homeY, atHome: Math.hypot(p.x - p.homeX, p.y - p.homeY) < 3 }; }, id);
const waitRest = (page, id, timeout = 6000) => page.waitForFunction(id => { const p = OT.debug.world.pieceById(id); return !p || (p.state === 'rest' && Math.hypot(p.x - p.homeX, p.y - p.homeY) < 3); }, id, { timeout }).then(() => true).catch(() => false);
const waitEv = (page, t, timeout = 5000) => page.waitForFunction(t => window.__ev.some(e => e.type === t), t, { timeout }).then(() => true).catch(() => false);

/* CDP raw touches. */
async function touch(cdp, type, pts) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id || 0, radiusX: 4, radiusY: 4, force: 1 })) });
}
/* A real one-finger drag from → to (CSS px) in `steps` moves `dt` ms apart, then lift. */
async function drag(c, from, to, o = {}) {
  const steps = o.steps || 12, dt = o.dt || 16;
  await touch(c.cdp, 'touchStart', [{ x: from.x, y: from.y, id: 1 }]);
  for (let k = 1; k <= steps; k++) {
    const u = k / steps, arc = Math.sin(Math.PI * u) * (o.arc || 0);
    await touch(c.cdp, 'touchMove', [{ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u - arc, id: 1 }]);
    await sleep(dt);
  }
  if (o.hold) await sleep(o.hold);
  if (!o.keep) await touch(c.cdp, 'touchEnd', []);
}
async function tapAt(c, p, ms = 70) {
  await touch(c.cdp, 'touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(ms); await touch(c.cdp, 'touchEnd', []);
}
const dropPt = page => page.evaluate(() => OT.debug.dropScreen());
async function dragPiece(c, id, to, o) {
  const from = await c.page.evaluate(id => OT.debug.pieceScreen(id), id);
  if (!from) throw new Error('no piece ' + id);
  await drag(c, from, to || await dropPt(c.page), Object.assign({ arc: 20 }, o || {}));
}
async function dragRight(c, o) { const id = await c.page.evaluate(() => OT.debug.answerId()); await dragPiece(c, id, null, o); return id; }
/* A point on the grass (CSS px) outside the drop zone, clear of Mimo, the blocks, HUD and bubble. */
const grassPt = page => page.evaluate(() => {
  const w = OT.debug.world, L = w.layout, D = L.drop;
  const xs = L.portrait ? [D.x1 + 30, D.x0 - 30, L.W * 0.5] : [D.x1 + 22, (D.x0 + (L.mimo.x + 0.3 * L.mimo.h)) / 2];
  for (const x of xs) {
    const y = L.groundY - 8;
    if (x >= D.x0 && x <= D.x1 && y < D.y1) continue;
    const s = OT.debug.toScreen(x, y);
    const e = document.elementFromPoint(s.x, s.y);
    if (e && e.id === 'game' && w._hit(x, y) == null) return s;
  }
  return OT.debug.toScreen(xs[0], L.groundY - 8);
});
async function elCenter(page, sel) {
  const bb = await page.locator(sel).first().boundingBox();
  if (!bb) throw new Error('no box for ' + sel);
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
}
async function tapEl(c, sel) { const p = await elCenter(c.page, sel); await c.page.touchscreen.tap(p.x, p.y); await sleep(100); }
async function startGame(c, speed = 1) { await c.page.evaluate(s => { OT.debug.setSpeed(s); OT.debug.startGame(); }, speed); }
async function openSettingsByHold(c) {
  const g = await elCenter(c.page, '#btnParents');
  await touch(c.cdp, 'touchStart', [g]); await sleep(2300); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  return visible(c.page, 'scrSettings');
}
const hidePage = (page, h) => page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, h);
async function begin(c, speed = 4) { await startGame(c, speed); await waitAsk(c.page); await setSpeed(c.page, 1); }
/* Every resting choice block, the tower top and Mimo inside the screen. */
const sceneAudit = page => page.evaluate(() => {
  const w = OT.debug.world, out = [], vw = innerWidth, vh = innerHeight;
  for (const p of w.pieces || []) {
    if (p.state === 'out' || p.state === 'in') continue;
    const c0 = OT.debug.toScreen(p.homeX, p.homeY), vs = OT.debug.view().s, b = { x: c0.x, y: c0.y, w: (p.bw || w.layout.LW) * vs, h: (p.bh || w.layout.LH) * vs };   // the drawn block at its slot (hit boxes are padded)
    if (!isFinite(b.x) || b.x - b.w / 2 < -2 || b.x + b.w / 2 > vw + 2 || b.y - b.h / 2 < -2 || b.y + b.h / 2 > vh + 2) out.push(`piece ${p.id} (${p.state}) off screen ${JSON.stringify(b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), vw, vh, W: w.layout.W, H: w.layout.H, lx: Math.round(p.x), ly: Math.round(p.y), hx: Math.round(p.homeX), hy: Math.round(p.homeY) })}`);
  }
  const t = w.towerTop(), ts = OT.debug.toScreen(t.x, t.y);
  if (!isFinite(ts.x) || ts.x < 0 || ts.x > vw || ts.y < 0 || ts.y > vh) out.push('tower top off screen');
  const l = OT.debug.mimoScreen();
  if (!l || l.x < 0 || l.x > vw || l.y < 0 || l.y > vh) out.push('Mimo off screen');
  return out;
});

/* ======================================================================= groups */
async function gBoot(check) {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=3');
    await sleep(700);
    const st = await c.page.evaluate(() => ({ mode: OT.debug.mode, title: !document.getElementById('scrTitle').classList.contains('hidden'),
      loading: !document.getElementById('loading').classList.contains('hidden'), logo: document.querySelector('.logo').textContent.trim(),
      play: document.getElementById('btnPlay').getBoundingClientRect().toJSON(), W: OT.debug.getState().W, H: OT.debug.getState().H, sw: document.documentElement.scrollWidth, iw: innerWidth }));
    check(`boot/${d.name}: title shown, loader gone, logo "Mimo's Oasis Tower"`, st.mode === 'title' && st.title && !st.loading && /Mimo/.test(st.logo) && /Oasis Tower/.test(st.logo), st);
    check(`boot/${d.name}: play button on screen & ≥ 60 px`, st.play.width >= 60 && st.play.left >= 0 && st.play.right <= d.viewport.width && st.play.bottom <= d.viewport.height, st.play);
    check(`boot/${d.name}: logical short side 720`, Math.min(st.W, st.H) === 720, { W: st.W, H: st.H });
    check(`boot/${d.name}: no horizontal overflow`, st.sw <= st.iw + 1, { sw: st.sw, iw: st.iw });
    await shot(c, 'boot-title');
    await tapEl(c, '#btnPlay'); await sleep(400);
    check(`boot/${d.name}: Play (touch) starts the game`, (await mode(c.page)) === 'play' && await visible(c.page, 'hud'), await mode(c.page));
    await setSpeed(c.page, 4);
    await waitAsk(c.page).catch(() => {});
    await setSpeed(c.page, 1);
    const pl = await piecesInfo(c.page);
    // the DRAWN layer (bw × bh at its slot) must be on screen; the hit box is padded (h = 2·(0.6·S + 14)) and may poke out
    const drawn = await c.page.evaluate(() => { const w = OT.debug.world, v = OT.debug.view(); return w.pieces.filter(p => p.askIdx === w.ask && p.state !== 'out').map(p => { const s = OT.debug.toScreen(p.homeX, p.homeY); return { id: p.id, x: s.x, y: s.y, w: p.bw * v.s, h: p.bh * v.s }; }); });
    const onS = b => b.x - b.w / 2 >= -2 && b.x + b.w / 2 <= d.viewport.width + 2 && b.y - b.h / 2 >= -2 && b.y + b.h / 2 <= d.viewport.height + 2;
    check(`boot/${d.name}: first ask has ≥ 2 layers, all drawn on screen, exactly one right`, pl.length >= 2 && pl.filter(i => i.right).length === 1 && drawn.length === pl.length && drawn.every(onS), { pl, drawn });
    check(`boot/${d.name}: block hit boxes ≥ 44 CSS px`, pl.every(b => b.w >= 44 && b.h >= 44), pl.map(b => [Math.round(b.w), Math.round(b.h)]));
    const bub = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
    check(`boot/${d.name}: bubble shows the prompt (clean)`, !badText(bub), bub);
    await shot(c, 'boot-ask');
    check(`boot/${d.name}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

async function gLang(check) {
  const ctx = await browser.newContext(ctxOpts(DEV.iphoneP));
  const c = await open(DEV.iphoneP, 'mute=1', { ctx });
  const read = () => c.page.evaluate(() => ({ l1: document.getElementById('logo1').textContent, l2: document.getElementById('logo2').textContent,
    title: document.title, lang: document.documentElement.lang, on: [...document.querySelectorAll('.title-screen [data-lang]')].filter(b => b.classList.contains('on')).map(b => b.dataset.lang),
    tag: document.getElementById('tagline').textContent, age: document.getElementById('titleAge').textContent }));
  const a = await read();
  check('lang: default EN title/logo (Mimo’s / Oasis Tower)', a.lang === 'en' && /Mimo/.test(a.l1) && /Oasis Tower/.test(a.l2) && /Oasis Tower/.test(a.title) && a.on.join() === 'en', a);
  await tapEl(c, '.title-screen [data-lang="vi"]');
  const b = await read();
  check('lang: VI chip → logo "Khỉ Mimo" / "Xếp Tháp Ốc Đảo", document.title, html lang', b.lang === 'vi' && b.l1 === 'Khỉ Mimo' && b.l2 === 'Xếp Tháp Ốc Đảo' && /Ốc Đảo/.test(b.title) && b.on.join() === 'vi', b);
  check('lang: VI tagline / age translated (diacritics)', VI_RE.test(b.tag) && !badText(b.tag) && /Tuổi/.test(b.age), b);
  const vl = await c.page.evaluate(() => window.__vl.slice(-1)[0]);
  check('lang: switching says a welcome line in VI', vl && vl.lang === 'vi' && !badText(vl.text) && VI_RE.test(vl.text), vl);
  await c.page.reload(); await waitTitle(c.page);
  const r = await read();
  check('lang: VI choice persists across reload', r.lang === 'vi' && r.l1 === 'Khỉ Mimo', r);
  await installEv(c.page);
  await tapEl(c, '.title-screen [data-lang="en"]');
  const e = await read();
  check('lang: back to EN', e.lang === 'en' && /Oasis Tower/.test(e.title) && e.l1 !== 'Khỉ Mimo', e);
  // in-game bubble language
  await c.page.goto(srv.url + '?mute=1&seed=5&lang=vi'); await waitTitle(c.page); await installEv(c.page);
  await begin(c);
  const bub = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
  check('lang: ?lang=vi → Vietnamese prompt in the bubble (diacritics)', VI_RE.test(bub) && !badText(bub), bub);
  const n0 = await vlen(c.page);
  await dragRight(c);
  await waitEv(c.page, 'stack', 4000); await sleep(400);
  const fl = await c.page.evaluate(n => window.__vl.slice(n).map(l => l.lang + ':' + l.text), n0);
  check('lang: VI lines after a right stack are Vietnamese & clean', fl.length >= 1 && fl.every(l => l.startsWith('vi:') && !badText(l.slice(3))), fl);
  await c.page.goto(srv.url + '?mute=1&seed=5&lang=en'); await waitTitle(c.page); await installEv(c.page);
  await begin(c);
  const bubE = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
  check('lang: ?lang=en → English prompt in the bubble', !VI_RE.test(bubE) && /[a-z]/i.test(bubE) && !badText(bubE), bubE);
  check('lang: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

async function gGate(check) {
  const c = await open(DEV.iphoneP, 'mute=1');
  const g = await elCenter(c.page, '#btnParents');
  await c.page.touchscreen.tap(g.x, g.y); await sleep(400);
  check('gate: short tap on ⚙ does NOT open settings', !(await visible(c.page, 'scrSettings')));
  await touch(c.cdp, 'touchStart', [g]); await sleep(1000); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  check('gate: 1 s hold does NOT open settings', !(await visible(c.page, 'scrSettings')));
  await touch(c.cdp, 'touchStart', [g]); await sleep(400);
  await touch(c.cdp, 'touchMove', [{ x: g.x - 150, y: g.y + 200 }]); await sleep(1900); await touch(c.cdp, 'touchEnd', []); await sleep(200);
  check('gate: hold that slides off the gear is cancelled', !(await visible(c.page, 'scrSettings')));
  await touch(c.cdp, 'touchStart', [g]); await sleep(1000);
  const mid = await c.page.evaluate(() => +document.getElementById('btnParents').style.getPropertyValue('--p'));
  await sleep(1300); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  check('gate: hold shows progress', mid > 0.3 && mid < 0.8, mid);
  check('gate: 2 s hold with real touch opens settings', await visible(c.page, 'scrSettings'));
  check('gate: title hidden behind settings', !(await visible(c.page, 'scrTitle')));
  await shot(c, 'settings');
  check('gate: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

async function gSettings(check) {
  const ctx = await browser.newContext(ctxOpts(DEV.iphoneP));
  const c = await open(DEV.iphoneP, 'mute=1', { ctx });
  check('settings: opened by hold', await openSettingsByHold(c));
  await tapEl(c, '#ageChips [data-age="5"]');
  await c.page.locator('#inpName').fill('Mầm');
  await tapEl(c, '#scrSettings label.toggle:has(#optMusic)');
  await tapEl(c, '#scrSettings [data-lang="vi"]');
  await c.page.evaluate(() => { const e = document.getElementById('optVolume'); e.value = 60; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const s1 = await c.page.evaluate(() => JSON.parse(localStorage.getItem('ot:settings') || '{}'));
  check('settings: saved to localStorage ot:settings', s1.age === 5 && s1.name === 'Mầm' && s1.music === false && s1.lang === 'vi' && Math.abs(s1.volume - 0.6) < 1e-6, s1);
  await tapEl(c, '#btnSettingsDone');
  check('settings: Done returns to title', await visible(c.page, 'scrTitle') && !(await visible(c.page, 'scrSettings')));
  const ageTxt = await c.page.evaluate(() => document.getElementById('titleAge').textContent);
  check('settings: title shows the new age', /5/.test(ageTxt), ageTxt);
  await c.page.reload(); await waitTitle(c.page);
  const st = await c.page.evaluate(() => OT.debug.getState().settings);
  check('settings: persist across reload (age, name, music, lang, volume)', st.age === 5 && st.name === 'Mầm' && st.music === false && st.lang === 'vi' && Math.abs(st.volume - 0.6) < 1e-6, st);
  const chips = await c.page.evaluate(() => { OT.UI.refreshSettings(); return { on: [...document.querySelectorAll('#ageChips .chip.on')].map(b => b.dataset.age), name: document.getElementById('inpName').value, vol: document.getElementById('optVolume').value }; });
  check('settings: panel shows saved values after reload', chips.on.join() === '5' && chips.name === 'Mầm' && chips.vol === '60', chips);
  await installEv(c.page); await begin(c);
  check('settings: saved age 5 is played', (await c.page.evaluate(() => OT.debug.world.age)) === 5);
  const praise = await c.page.evaluate(() => { const o = []; for (let i = 0; i < 40; i++) o.push(OT.I18N.t('vi', 'great', { child: 'Mầm' })); return o; });
  check('settings: the child\'s name is used in praise', praise.some(l => /Mầm/.test(l)) && praise.every(l => !badText(l)), [...new Set(praise)]);
  const keys = await c.page.evaluate(() => Object.keys(localStorage));
  check('settings: only ot: keys in localStorage', keys.length > 0 && keys.every(k => k.startsWith('ot:')), keys);
  check('settings: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

async function gFlags(check) {
  const ctx = await browser.newContext(ctxOpts(DEV.iphoneP));
  const c = await open(DEV.iphoneP, 'mute=1&lang=vi&age=7&speed=2&seed=9', { ctx });
  const t1 = await c.page.evaluate(() => ({ l1: document.getElementById('logo1').textContent, age: document.getElementById('titleAge').textContent, ls: localStorage.getItem('ot:settings') }));
  check('flags: ?lang=vi&age=7 applied for the session', t1.l1 === 'Khỉ Mimo' && /7/.test(t1.age), t1);
  check('flags: nothing saved just by loading with flags', t1.ls == null, t1.ls);
  await begin(c);
  check('flags: ?age=7 is played', (await c.page.evaluate(() => OT.debug.world.age)) === 7);
  await c.page.evaluate(() => OT.debug.goTitle());
  await openSettingsByHold(c);
  await tapEl(c, '#scrSettings label.toggle:has(#optSfx)');
  const s2 = await c.page.evaluate(() => JSON.parse(localStorage.getItem('ot:settings') || '{}'));
  check('flags: saving another setting does not store the flag values (lang/age/speed/seed/mute/level)', s2.lang === 'en' && s2.age === 4 && s2.sfx === false && !('speed' in s2) && !('seed' in s2) && !('mute' in s2) && !('level' in s2) && !('bot' in s2), s2);
  const keys = await c.page.evaluate(() => Object.keys(localStorage));
  check('flags: only ot: keys in localStorage', keys.every(k => k.startsWith('ot:')), keys);
  await tapEl(c, '#btnSettingsDone');
  await c.page.goto(srv.url + '?mute=1'); await waitTitle(c.page);
  const t2 = await c.page.evaluate(() => ({ l1: document.getElementById('logo1').textContent, age: document.getElementById('titleAge').textContent, s: OT.debug.getState().settings, sp: OT.debug.getState().speed }));
  check('flags: without flags → saved EN, age 4, normal speed again', t2.l1 !== 'Khỉ Mimo' && /Mimo/.test(t2.l1) && /4/.test(t2.age) && t2.s.sfx === false && t2.sp === 1, t2);
  check('flags: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

async function gVolume(check) {
  const ctx = await browser.newContext(ctxOpts(DEV.iphoneP));
  await ctx.addInitScript(() => {   // record real DynamicsCompressor nodes
    const P = (window.AudioContext || window.webkitAudioContext).prototype, o = P.createDynamicsCompressor;
    P.createDynamicsCompressor = function () { const n = o.apply(this, arguments); (window.__comp = window.__comp || []).push(n); return n; };
  });
  const c = await open(DEV.iphoneP, 'mute=1', { ctx });
  const A0 = await c.page.evaluate(async () => {
    const A = OT.debug.audio(); A.unlock(); await new Promise(r => setTimeout(r, 300));
    return { hasCtx: !!A.ctx, master: !!A.master, user: !!A.user, sfx: !!A.sfx, music: !!A.music, gain: A.user && A.user.gain.value, vol: A.volume, mgain: A.master && A.master.gain.value };
  });
  check('volume: audio chain exists (ctx, master, user gain, sfx, music)', A0.hasCtx && A0.master && A0.user && A0.sfx && A0.music, A0);
  const comp = await c.page.evaluate(() => (window.__comp || []).map(n => ({ thr: n.threshold.value, ratio: n.ratio.value, sameCtx: n.context === OT.debug.audio().ctx })));
  check('volume: a DynamicsCompressor is created on the game AudioContext', comp.length >= 1 && comp.some(n => n.sameCtx), comp);
  check('volume: user gain = volume × 1.6 makeup', A0.user && Math.abs(A0.gain - A0.vol * 1.6) < 0.05, A0);
  check('volume: ?mute=1 silences the master gain', A0.mgain != null && A0.mgain < 0.01, A0);
  await openSettingsByHold(c);
  await c.page.evaluate(() => { const e = document.getElementById('optVolume'); e.value = 30; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(400);
  const v = await c.page.evaluate(() => ({ S: OT.debug.getState().settings.volume, A: OT.debug.audio().volume, g: OT.debug.audio().user.gain.value, saved: JSON.parse(localStorage.getItem('ot:settings') || '{}').volume }));
  check('volume: slider 30 % → setting, saved, audio gain 0.48', Math.abs(v.S - 0.3) < 1e-6 && Math.abs(v.saved - 0.3) < 1e-6 && Math.abs(v.A - 0.3) < 1e-6 && Math.abs(v.g - 0.48) < 0.05, v);
  await tapEl(c, '#btnSettingsDone');
  await c.page.reload(); await waitTitle(c.page);
  const r = await c.page.evaluate(() => ({ S: OT.debug.getState().settings.volume, A: OT.debug.audio().volume, el: +document.getElementById('optVolume').value }));
  check('volume: persists across reload (setting, audio, slider)', Math.abs(r.S - 0.3) < 1e-6 && Math.abs(r.A - 0.3) < 1e-6 && r.el === 30, r);
  await installEv(c.page); await begin(c);
  const d0 = await downs(c.page);
  await tapEl(c, '#btnPause'); await sleep(200);
  const lv0 = await c.page.evaluate(() => document.getElementById('volLevel').textContent);
  check('volume: pause menu shows the level', lv0 === '30%', lv0);
  await tapEl(c, '#btnVolUp'); await tapEl(c, '#btnVolUp');
  const up = await c.page.evaluate(() => ({ S: OT.debug.getState().settings.volume, saved: JSON.parse(localStorage.getItem('ot:settings')).volume, lv: document.getElementById('volLevel').textContent, A: OT.debug.audio().volume }));
  check('volume: + + in pause → 50 %, saved, audio volume follows', Math.abs(up.S - 0.5) < 1e-6 && Math.abs(up.saved - 0.5) < 1e-6 && up.lv === '50%' && Math.abs(up.A - 0.5) < 1e-6, up);
  for (let i = 0; i < 7; i++) await tapEl(c, '#btnVolDown');
  await sleep(300);
  const dn = await c.page.evaluate(() => ({ S: OT.debug.getState().settings.volume, lv: document.getElementById('volLevel').textContent, g: OT.debug.audio().user.gain.value }));
  check('volume: − clamps at 0 % (user gain → 0)', dn.S === 0 && dn.lv === '0%' && dn.g < 0.02, dn);
  check('volume: pause −/+ taps never reach the world', (await downs(c.page)) === d0, await downs(c.page));
  await c.page.reload(); await waitTitle(c.page);
  check('volume: 0 % persists across reload', (await c.page.evaluate(() => OT.debug.getState().settings.volume)) === 0);
  check('volume: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

/* REAL drag of the right block onto the tower → drop / land / stack, tower +1, next ask. */
async function gDrag(check) {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    const tag = `drag/${d.name}`;
    await begin(c);
    await clearEv(c.page);
    const n0 = await towerN(c.page), s0 = await wstate(c.page), v0 = await vlen(c.page);
    const id = await dragRight(c);
    await waitEv(c.page, 'stack', 4000);
    await sleep(200);
    const ev = await c.page.evaluate(() => window.__ev.filter(e => ['grab', 'drop', 'land', 'stack', 'wrong', 'miss', 'tapPiece'].includes(e.type)).map(e => ({ t: e.type, id: e.pieceId, right: e.right, n: e.n })));
    const types = ev.map(e => e.t).join();
    check(`${tag}: real drag → grab, drop(right), land, stack (in order)`, types === 'grab,drop,land,stack' && ev[1].right === true && ev[1].id === id && ev[2].id === id, ev);
    const n1 = await towerN(c.page);
    const inT = await c.page.evaluate(id => OT.debug.world.tower.blocks.some(b => b.id === id), id);
    check(`${tag}: tower +1 and holds that block`, n1 === n0 + 1 && inT && ev[3] && ev[3].n === n1, { n0, n1, inT });
    const lines = await vsince(c.page, v0);
    check(`${tag}: a clean praise line is spoken`, lines.length >= 1 && lines.every(l => !badText(l)), lines);
    const land = (await evOf(c.page, 'land'))[0];
    const off = await c.page.evaluate(() => { const w = OT.debug.world, T = w.tower, b = T.blocks[T.blocks.length - 1]; return Math.abs(b.dx) / w.layout.LW; });
    check(`${tag}: landing within ± 0.18·LW of the axis, impact 0..1`, off <= 0.181 && land && land.impact >= 0 && land.impact <= 1, { off, impact: land && land.impact });
    if (s0.asks > 1) {
      await c.page.waitForFunction(() => OT.debug.world.ask === 1 && OT.debug.world.phase === 'ask', null, { timeout: 6000 }).catch(() => {});
      check(`${tag}: next ask follows`, (await wstate(c.page)).ask === 1, await wstate(c.page));
      await waitAsk(c.page).catch(() => {});
      await dragRight(c);
      await waitEv(c.page, 'towerDone', 5000);
    }
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'roundDone'), null, { timeout: 12000 }).catch(() => {});
    const rd = await evOf(c.page, 'roundDone'), cnt = (await evOf(c.page, 'count')).map(e => e.i);
    check(`${tag}: tower done → count 1…n bottom-up, roundDone 3 stars`, rd.length === 1 && rd[0].stars === 3 && cnt.join() === [...Array(s0.asks)].map((_, i) => i + 1).join(), { rd, cnt });
    const ds = await doneSeq(c.page);
    check(`${tag}: done sequence towerDone→mango→count×n→superHop→grabMango→munch→flowersOut→sprinkles→roundDone, flowers = blocks, timing`, ds.towers === 1 && ds.out.length === 0, ds);
    await shot(c, 'drag-done');
    await c.page.waitForFunction(() => OT.debug.world.round === 1 && OT.debug.world.phase === 'ask', null, { timeout: 15000 }).catch(() => {});
    await sleep(800);
    const s2 = await wstate(c.page);
    const hud = await c.page.evaluate(() => +document.getElementById('hudStars').textContent);
    check(`${tag}: next tower starts (round 1 asks), tower empty, HUD stars 3`, s2.round === 1 && s2.phase === 'ask' && s2.tower === 0 && hud === 3 && s2.stars === 3, { s2, hud });
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Wrong block → bounces off (tower unchanged), flies home, kind words; tap lock; 2nd wrong → hint (glow + hand). */
async function gWrong(check) {
  for (const d of [DEV.iphoneP, DEV.ipadL, DEV.iphoneL]) {
    const c = await open(d, 'mute=1&seed=17&age=4');
    const tag = `wrong/${d.name}`;
    await begin(c);
    const s0 = await wstate(c.page);
    const wr = (await piecesInfo(c.page)).filter(i => !i.right);
    await clearEv(c.page);
    const n0 = await vlen(c.page);
    await dragPiece(c, wr[0].id);
    const got = await waitEv(c.page, 'wrong', 4000);
    const w1 = await evOf(c.page, 'wrong'), dr = await evOf(c.page, 'drop');
    check(`${tag}: wrong block dropped → drop(right=false) + wrong event (misses 1)`, got && dr.length === 1 && dr[0].right === false && w1.length === 1 && w1[0].pieceId === wr[0].id && w1[0].misses === 1, { dr, w1 });
    // tap lock: press the right block during the bounce → 'locked', no grab
    const rp = (await piecesInfo(c.page)).find(i => i.right);
    await tapAt(c, rp, 60); await sleep(60);
    const lk = await evOf(c.page, 'locked');
    check(`${tag}: a press during the bounce / lock → 'locked', no grab`, lk.length >= 1 && (await evOf(c.page, 'grab')).filter(e => e.pieceId === rp.id).length === 0, await evTypes(c.page));
    const home = await waitRest(c.page, wr[0].id, 6000);
    const ps = await pieceState(c.page, wr[0].id), s1 = await wstate(c.page);
    check(`${tag}: the wrong block returns to its slot (rest at home)`, home && ps.atHome, ps);
    check(`${tag}: tower unchanged, no land/stack, same ask`, s1.tower === s0.tower && s1.ask === s0.ask && (await evOf(c.page, 'stack')).length === 0 && (await evOf(c.page, 'land')).length === 0, { s0, s1 });
    check(`${tag}: no hint after the 1st wrong drop`, (await evOf(c.page, 'hint')).length === 0);
    await sleep(300);
    const lines = await vsince(c.page, n0);
    check(`${tag}: a kind voice line, no negative words`, lines.length >= 1 && lines.every(l => !badText(l) && !NEG_RE.test(l)), lines);
    // 2nd wrong drop → hint on the right block
    await waitAsk(c.page).catch(() => {});
    await clearEv(c.page);
    await dragPiece(c, (wr[1] || wr[0]).id);
    await waitEv(c.page, 'wrong', 4000);
    await sleep(250);
    const h = await evOf(c.page, 'hint'), aid = await c.page.evaluate(() => OT.debug.answerId());
    check(`${tag}: 2nd wrong drop → hint on the right block`, h.length === 1 && h[0].pieceId === aid && !h[0].idle, { h, aid, ev: await evTypes(c.page) });
    const hh = await c.page.evaluate(() => { const w = OT.debug.world, a = OT.debug.answerId(), p = w.pieceById(a); return { glow: p && p.glow, hand: w.hintHand && { pieceId: w.hintHand.pieceId, alpha: w.hintHand.alpha } }; });
    check(`${tag}: the right block glows and the ghost hand shows`, hh.glow > 0 && hh.hand && hh.hand.pieceId === aid, hh);
    await shot(c, 'wrong-hint');
    await waitAsk(c.page).catch(() => {});
    await clearEv(c.page);
    await dragRight(c);
    check(`${tag}: the right drag after misses still stacks`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
    if (s0.asks === 1 || (await wstate(c.page)).asks === s0.asks) {
      // finish the tower to see the stars (warm-up tower: 2 blocks at age 4)
      for (let k = 0; k < 6 && !(await c.page.evaluate(() => window.__ev.some(e => e.type === 'towerDone'))); k++) {
        await waitAsk(c.page, 8000).catch(() => {});
        if (await c.page.evaluate(() => window.__ev.some(e => e.type === 'towerDone'))) break;
        await dragRight(c); await waitEv(c.page, 'stack', 4000); await sleep(150);
      }
      await waitEv(c.page, 'roundDone', 12000);
      const rd = await evOf(c.page, 'roundDone');
      check(`${tag}: 2 wrong drops → 1 star (no fail state)`, rd.length === 1 && rd[0].stars === 1 && rd[0].misses === 2, rd);
    }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Let go on the grass → 'miss': block flies home, not a mistake; the 3rd soft tap hints. */
async function gMiss(check) {
  for (const d of [DEV.iphoneP, DEV.iphoneL, DEV.ipadP]) {
    const c = await open(d, 'mute=1&seed=23&age=4');
    const tag = `miss/${d.name}`;
    await begin(c);
    const s0 = await wstate(c.page);
    const g = await grassPt(c.page);
    await clearEv(c.page);
    const id = await c.page.evaluate(() => OT.debug.answerId());
    await dragPiece(c, id, g, { arc: 0 });
    await waitEv(c.page, 'miss', 3000);
    const ms = await evOf(c.page, 'miss');
    check(`${tag}: release on the grass → miss event`, ms.length === 1 && ms[0].pieceId === id && (await evOf(c.page, 'drop')).length === 0, { ev: await evTypes(c.page), g });
    const home = await waitRest(c.page, id, 5000), s1 = await wstate(c.page);
    check(`${tag}: the block flies home`, home, await pieceState(c.page, id));
    check(`${tag}: not a mistake (misses / askMisses unchanged, no wrong), tower unchanged`, s1.misses === s0.misses && s1.askMisses === 0 && s1.tower === s0.tower && (await evOf(c.page, 'wrong')).length === 0, { s0, s1 });
    check(`${tag}: no hint after one grass release`, (await evOf(c.page, 'hint')).length === 0);
    // two more grass releases → the 3rd soft tap hints
    for (let k = 0; k < 2; k++) { await waitAsk(c.page).catch(() => {}); await dragPiece(c, id, g, { arc: 0 }); await waitRest(c.page, id, 5000); }
    await sleep(200);
    const h = await evOf(c.page, 'hint');
    check(`${tag}: 3rd grass release → hint on the right block (soft-tap rule)`, h.length === 1 && h[0].pieceId === id, await evTypes(c.page));
    // tap assist: once hinted, a TAP on the right block hops it onto the tower
    await waitAsk(c.page).catch(() => {});
    await clearEv(c.page);
    const rp = (await piecesInfo(c.page)).find(i => i.right);
    await tapAt(c, rp, 70);
    const st = await waitEv(c.page, 'stack', 4000);
    const ta = await evOf(c.page, 'tapPiece'), da = await evOf(c.page, 'drop');
    check(`${tag}: tap on the hinted right block → sent onto the tower (stack)`, st && ta.length === 1 && da.length === 1, await evTypes(c.page));
    await waitAsk(c.page, 8000).catch(() => {});
    if ((await wstate(c.page)).phase === 'ask') {
      await clearEv(c.page);
      await dragRight(c);
      check(`${tag}: a real drag still stacks afterwards`, await waitEv(c.page, 'stack', 4000));
    }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* TAP TO SEND: a short tap (< 24 px, < 0.35 s) on a block names it and the palm seesaw launches it onto the tower:
 * a wrong crate bonks off and arcs home (kind words, tower unchanged); the right crate drops onto the tower (stack). */
async function gTap(check) {
  for (const [d, lang] of [[DEV.iphoneP, 'en'], [DEV.ipadL, 'vi'], [DEV.iphoneL, 'en']]) {
    const c = await open(d, `mute=1&seed=29&age=4&lang=${lang}`);
    const tag = `tap/${d.name} ${lang}`;
    await begin(c);
    await sleep(800);   // the 700 ms name throttle after the start
    const s0 = await wstate(c.page);
    const p = (await piecesInfo(c.page)).find(i => !i.right);
    await clearEv(c.page);
    const n0 = await vlen(c.page);
    await tapAt(c, p, 80);
    await sleep(300);
    const tp = await evOf(c.page, 'tapPiece');
    check(`${tag}: tap on a wrong block → tapPiece (send) + drop, no grab / miss`, tp.length === 1 && tp[0].pieceId === p.id && (await evOf(c.page, 'grab')).length === 0 && (await evOf(c.page, 'miss')).length === 0 && (await evOf(c.page, 'drop')).length === 1, await evTypes(c.page));
    const nm = tp[0] && await c.page.evaluate(([l, k, v]) => OT.I18N.name(l, k, v), [lang, tp[0].nameKind, tp[0].nameValue]);
    await waitEv(c.page, 'wrong', 4000);
    const lines = await vsince(c.page, n0);
    const norm = s => String(s).toLowerCase().replace(/[!.?,]/g, '').trim();
    check(`${tag}: the voice log has the block's name ("${nm}")`, lines.length >= 1 && lines.some(l => norm(l).includes(norm(nm))) && lines.every(l => !badText(l)), { lines, nm });
    if (lang === 'vi') check(`${tag}: VI name has diacritics or is a number/letter`, lines.some(l => VI_RE.test(l) || /\d|^[A-ZĐ]/.test(l)), lines);
    check(`${tag}: the wrong block bonks off (wrong event)`, (await evOf(c.page, 'wrong')).length === 1, await evTypes(c.page));
    await waitRest(c.page, p.id, 5000);
    const s1 = await wstate(c.page);
    check(`${tag}: no stack, tower unchanged, still asking`, s1.tower === s0.tower && s1.ask === s0.ask && (await evOf(c.page, 'stack')).length === 0, s1);
    // a tap on the RIGHT block sends it onto the tower
    await waitAsk(c.page, 6000).catch(() => {});
    await sleep(300);
    await clearEv(c.page);
    const r = (await piecesInfo(c.page)).find(i => i.right);
    await tapAt(c, r, 80);
    const st = await waitEv(c.page, 'stack', 5000);
    check(`${tag}: a tap on the right block sends it and stacks it`, st && (await evOf(c.page, 'tapPiece')).length === 1, await evTypes(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Tap on Mimo → pokeMimo, the prompt is repeated word for word; bubble tap too. */
async function gPoke(check) {
  for (const d of [DEV.iphoneL, DEV.ipadP, DEV.iphoneP]) {
    const c = await open(d, 'mute=1&seed=61&age=4');
    const tag = `poke/${d.name}`;
    await begin(c); await sleep(3300);   // taps on Mimo < 3 s after the prompt started are ignored (playtest P1-1)
    const prompt = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
    // a point on Mimo that the DOM bubble does not cover
    const pp = await c.page.evaluate(() => {
      const b = OT.debug.mimoScreen();
      for (const f of [0.25, 0.1, 0.35, 0, -0.15]) { const p = { x: b.x, y: b.y + f * b.h }; const e = document.elementFromPoint(p.x, p.y); if (e && e.id === 'game' && OT.debug.world._hit((p.x - OT.debug.view().left) / OT.debug.view().s, (p.y - OT.debug.view().top) / OT.debug.view().s) === 'mimo') return p; }
      return { x: b.x, y: b.y, fallback: true };
    });
    const grassP = await grassPt(c.page);
    const n0 = await vlen(c.page);
    await clearEv(c.page);
    await tapAt(c, pp); await sleep(300);
    const ev = await evTypes(c.page);
    const lines = await vsince(c.page, n0);
    check(`${tag}: short tap on Mimo → pokeMimo event`, ev.includes('pokeMimo') && !ev.includes('grab') && !ev.includes('wrong'), { ev, pp });
    check(`${tag}: voice repeats the same prompt`, lines.includes(prompt), { lines, prompt });
    check(`${tag}: phase still ask`, (await wstate(c.page)).phase === 'ask');
    // long press on Mimo → not a poke
    await clearEv(c.page);
    await touch(c.cdp, 'touchStart', [pp]); await sleep(700); await touch(c.cdp, 'touchEnd', []); await sleep(150);
    check(`${tag}: long press on Mimo is not a poke`, !(await evTypes(c.page)).includes('pokeMimo'), await evTypes(c.page));
    // bubble tap repeats (wait > 320 ms after the last touchend: kidProof's double-tap-zoom guard eats a quick 2nd tap)
    await sleep(450);
    const n1 = await vlen(c.page), d0 = await downs(c.page);
    await tapEl(c, '#bubble'); await sleep(300);
    const l2 = await vsince(c.page, n1);
    check(`${tag}: tap on the bubble repeats the prompt`, l2.includes(prompt), { l2, prompt });
    check(`${tag}: bubble tap never reaches the world`, (await downs(c.page)) === d0);
    // a quick bubble tap right after a tap elsewhere (a child tapping Mimo, then the bubble) must still repeat the prompt
    await sleep(3300);
    await tapAt(c, grassP, 40); await sleep(120);
    const n2 = await vlen(c.page);
    await tapEl(c, '#bubble'); await sleep(300);
    check(`${tag}: bubble tapped 150 ms after another tap still repeats the prompt`, (await vsince(c.page, n2)).includes(prompt), { l: await vsince(c.page, n2), prompt });
    for (let i = 0; i < 8; i++) { await tapAt(c, pp, 30); await sleep(40); }
    check(`${tag}: rapid Mimo taps → still asking, no crash`, (await wstate(c.page)).phase === 'ask');
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Multi-finger: a second finger never steals or adds a drag; touchcancel sends the block home. */
async function gMulti(check) {
  for (const d of [DEV.iphoneL, DEV.ipadP]) {
    const c = await open(d, 'mute=1&seed=301&age=4');
    const tag = `multi/${d.name}`;
    await begin(c);
    const pl = await piecesInfo(c.page), wrongP = pl.find(i => !i.right), right = pl.find(i => i.right);
    const to = await dropPt(c.page), n0 = await towerN(c.page), d0 = await downs(c.page);
    await clearEv(c.page);
    const f1 = { x: right.x, y: right.y, id: 1 };
    await touch(c.cdp, 'touchStart', [f1]);
    for (let k = 1; k <= 4; k++) { await touch(c.cdp, 'touchMove', [{ x: right.x + (to.x - right.x) * k / 12, y: right.y + (to.y - right.y) * k / 12, id: 1 }]); await sleep(16); }
    const f1m = { x: right.x + (to.x - right.x) / 3, y: right.y + (to.y - right.y) / 3, id: 1 };
    // second finger lands on a wrong block and drags it to the tower
    await touch(c.cdp, 'touchStart', [f1m, { x: wrongP.x, y: wrongP.y, id: 2 }]); await sleep(16);
    for (let k = 1; k <= 8; k++) { await touch(c.cdp, 'touchMove', [f1m, { x: wrongP.x + (to.x - wrongP.x) * k / 8, y: wrongP.y + (to.y - wrongP.y) * k / 8, id: 2 }]); await sleep(16); }
    await touch(c.cdp, 'touchMove', [f1m]); await sleep(30);   // finger 2 lifts
    const wp = await pieceState(c.page, wrongP.id);
    check(`${tag}: second finger does not move the wrong block`, wp.state === 'rest' && wp.atHome, wp);
    for (let k = 5; k <= 12; k++) { await touch(c.cdp, 'touchMove', [{ x: right.x + (to.x - right.x) * k / 12, y: right.y + (to.y - right.y) * k / 12, id: 1 }]); await sleep(16); }
    await touch(c.cdp, 'touchEnd', []);
    await waitEv(c.page, 'stack', 4000); await sleep(200);
    const ev = await evTypes(c.page);
    check(`${tag}: the first finger's drag still stacks; no wrong`, ev.includes('stack') && !ev.includes('wrong') && (await towerN(c.page)) === n0 + 1, ev);
    check(`${tag}: world.pointerDown called once (the 2nd finger never reached the world)`, (await downs(c.page)) - d0 === 1, (await downs(c.page)) - d0);
    // touchcancel mid-drag → block flies home, no drop / miss event
    await waitAsk(c.page).catch(() => {});
    const r2 = (await piecesInfo(c.page)).find(i => i.right);
    await clearEv(c.page);
    await drag(c, r2, to, { keep: true });
    await touch(c.cdp, 'touchCancel', []);
    const home = await waitRest(c.page, r2.id, 5000);
    const ev2 = await evTypes(c.page);
    check(`${tag}: touchcancel mid-drag → block home, no drop / miss / stack`, home && !ev2.includes('drop') && !ev2.includes('miss') && !ev2.includes('stack'), ev2);
    await waitAsk(c.page).catch(() => {});
    await clearEv(c.page);
    await dragRight(c);
    check(`${tag}: next real drag works after the cancel`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Talk time answered by tapping a choice. */
async function toTalk(c) {
  await c.page.evaluate(() => { window.__stopBotOnTalk = true; OT.debug.setBot(true, 1); OT.debug.setSpeed(20); });
  await c.page.waitForFunction(() => OT.debug.mode === 'talk' && OT.debug.world.state === 'talk', null, { timeout: 120000, polling: 200 });
  await c.page.evaluate(() => { window.__stopBotOnTalk = false; OT.debug.setBot(false); OT.debug.setSpeed(1); });
  await sleep(500);
}
async function gTalk(check) {
  for (const [d, lang] of [[DEV.ipadL, 'en'], [DEV.iphoneP, 'vi'], [DEV.iphoneL, 'en']]) {
    const c = await open(d, `mute=1&seed=71&age=4&lang=${lang}`);
    const tag = `talk/${d.name} ${lang}`;
    await startGame(c, 2);
    await toTalk(c);
    check(`${tag}: Talk time screen opens after the chapter`, await visible(c.page, 'scrTalk'));
    await shot(c, 'talk');
    const tk = await c.page.evaluate(() => { const t = OT.debug.world.talk; return { answerId: t.answerId, ids: t.choices.map(c => c.id), q: document.getElementById('talkQ').textContent, btns: [...document.querySelectorAll('#talkChoices button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom }; }) }; });
    check(`${tag}: 2–4 choice buttons ≥ 64 px, on screen`, tk.btns.length >= 2 && tk.btns.length <= 4 && tk.btns.every(b => b.w >= 64 && b.h >= 64 && b.l >= 0 && b.t >= 0 && b.r <= d.viewport.width && b.b <= d.viewport.height), tk.btns);
    check(`${tag}: question text clean${lang === 'vi' ? ' (VI diacritics)' : ''}`, !badText(tk.q) && (lang !== 'vi' || VI_RE.test(tk.q)), tk.q);
    const tq = await c.page.evaluate(() => window.__vl.slice(-6).map(l => l.text));
    check(`${tag}: the Talk question is spoken`, tq.some(l => l.includes(tk.q)), { tq, q: tk.q });
    if (d === DEV.ipadL) {   // app switch during Talk time → paused; resume returns to the question
      await hidePage(c.page, true); await sleep(150); await hidePage(c.page, false); await sleep(150);
      check(`${tag}: hidden during Talk → paused`, (await mode(c.page)) === 'paused' && await visible(c.page, 'scrPause'));
      const nq = await vlen(c.page);
      await tapEl(c, '#btnResume'); await sleep(300);
      check(`${tag}: resume → Talk screen back, question repeated`, (await mode(c.page)) === 'talk' && await visible(c.page, 'scrTalk') && (await vsince(c.page, nq)).some(l => l.includes(tk.q)), { m: await mode(c.page), l: await vsince(c.page, nq) });
    }
    const s0 = await c.page.evaluate(() => OT.debug.world.stars);
    await clearEv(c.page);
    const d0 = await downs(c.page);
    await tapEl(c, `#talkChoices button[data-id="${tk.answerId}"]`); await sleep(300);
    const tr = await evOf(c.page, 'talkResult');
    check(`${tag}: right answer by tap → talkResult correct`, tr.length === 1 && tr[0].correct === true, tr);
    check(`${tag}: stars +1`, (await c.page.evaluate(() => OT.debug.world.stars)) === s0 + 1, { s0, s1: await c.page.evaluate(() => OT.debug.world.stars) });
    check(`${tag}: choice taps never reach the world`, (await downs(c.page)) === d0);
    const other = tk.ids.find(i => i !== tk.answerId);
    await tapEl(c, `#talkChoices button[data-id="${other}"]`); await sleep(200);
    check(`${tag}: a second answer is ignored`, (await evOf(c.page, 'talkResult')).length === 1);
    await sleep(1500);
    await setSpeed(c.page, 3);
    await c.page.waitForFunction(() => OT.debug.world.level === 1 && OT.debug.mode === 'play', null, { timeout: 15000 }).catch(() => {});
    check(`${tag}: next chapter (next time of day) starts, talk screen closed`, (await c.page.evaluate(() => OT.debug.world.level)) === 1 && (await c.page.evaluate(() => OT.debug.world.weather)) === 1 && !(await visible(c.page, 'scrTalk')) && (await mode(c.page)) === 'play', await wstate(c.page));
    await waitAsk(c.page).catch(() => {});
    await setSpeed(c.page, 1);
    await sleep(800);
    const hud = await c.page.evaluate(() => +document.getElementById('hudStars').textContent);
    const ws = await c.page.evaluate(() => OT.debug.world.stars);
    check(`${tag}: HUD star count = world stars`, hud === ws, { hud, ws });
    await clearEv(c.page);
    await dragRight(c);
    check(`${tag}: real drag works in chapter 2`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Pause / resume via the pause button. */
async function gPause(check) {
  const c = await open(DEV.iphoneP, 'mute=1&seed=81&age=4');
  await begin(c);
  await tapEl(c, '#btnPause'); await sleep(200);
  check('pause: pause button → paused, pause screen', (await mode(c.page)) === 'paused' && await visible(c.page, 'scrPause'));
  await shot(c, 'pause');
  const t0 = await c.page.evaluate(() => OT.debug.world.time);
  await sleep(800);
  const t1 = await c.page.evaluate(() => OT.debug.world.time);
  check('pause: world time frozen while paused', t1 === t0, { t0, t1 });
  const d0 = await downs(c.page);
  const rp = await c.page.evaluate(() => { for (let gy = 1; gy < 20; gy++) for (let gx = 1; gx < 10; gx++) { const x = innerWidth * gx / 10, y = innerHeight * gy / 20, e = document.elementFromPoint(x, y); if (e && !e.closest('button,input,label') && e.closest('#scrPause')) return { x, y }; } return { x: 10, y: 10 }; });
  await tapAt(c, rp); await sleep(100);
  check('pause: taps while paused do not reach the world', (await downs(c.page)) === d0 && (await mode(c.page)) === 'paused');
  const n0 = await vlen(c.page);
  await tapEl(c, '#btnResume'); await sleep(700);
  check('pause: resume → play, pause screen hidden', (await mode(c.page)) === 'play' && !(await visible(c.page, 'scrPause')));
  check('pause: resume tap does not reach the world', (await downs(c.page)) === d0);
  const prompt = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
  check('pause: resume repeats the prompt', (await vsince(c.page, n0)).includes(prompt), { l: await vsince(c.page, n0), prompt });
  await clearEv(c.page);
  await dragRight(c);
  check('pause: a real drag stacks after resume', await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
  // pause while the block falls → resume → it lands
  await waitAsk(c.page).catch(() => {});
  await clearEv(c.page);
  await dragRight(c);
  await tapEl(c, '#btnPause'); await sleep(300);
  const ph = await c.page.evaluate(() => OT.debug.world.phase);
  await tapEl(c, '#btnResume');
  check(`pause: paused mid-fall (${ph}) → resume → the block lands and stacks`, await waitEv(c.page, 'stack', 5000), await evTypes(c.page));
  // Home
  await setSpeed(c.page, 3);
  await waitAsk(c.page).catch(() => {});
  await tapEl(c, '#btnPause'); await tapEl(c, '#btnHome'); await sleep(300);
  check('pause: Home → title (HUD + bubble hidden)', (await mode(c.page)) === 'title' && await visible(c.page, 'scrTitle') && !(await visible(c.page, 'hud')) && !(await visible(c.page, 'bubble')));
  await tapEl(c, '#btnPlay'); await sleep(300);
  await waitAsk(c.page).catch(() => {});
  const s = await wstate(c.page);
  check('pause: Play after Home starts a fresh session', s.mode === 'play' && s.level === 0 && s.round === 0 && s.stars === 0 && s.tower === 0, s);
  check('pause: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

async function gVisibility(check) {
  const c = await open(DEV.ipadP, 'mute=1&seed=82&age=4');
  await begin(c);
  const hide = h => c.page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); await sleep(200);
  check('visibility: hidden page → paused', (await mode(c.page)) === 'paused');
  const t0 = await c.page.evaluate(() => OT.debug.world.time); await sleep(400);
  await hide(false); await sleep(300);
  check('visibility: back visible → still paused (waits for the child)', (await mode(c.page)) === 'paused' && await visible(c.page, 'scrPause'));
  check('visibility: world did not run while hidden', (await c.page.evaluate(() => OT.debug.world.time)) === t0);
  await tapEl(c, '#btnResume');
  await waitAsk(c.page).catch(() => {});
  await clearEv(c.page); await dragRight(c);
  check('visibility: play continues after resume (real drag stacks)', await waitEv(c.page, 'stack', 4000));
  // hidden in the MIDDLE of a drag → paused, the drag is cancelled, the block goes home after resume
  await waitAsk(c.page).catch(() => {});
  const r = (await piecesInfo(c.page)).find(i => i.right);
  await clearEv(c.page);
  await drag(c, r, await dropPt(c.page), { keep: true, steps: 6 });
  await hide(true); await sleep(100);
  await touch(c.cdp, 'touchEnd', []);
  await hide(false); await sleep(100);
  check('visibility: hidden mid-drag → paused, drag cancelled', (await mode(c.page)) === 'paused' && (await c.page.evaluate(() => OT.debug.world._press)) == null);
  await tapEl(c, '#btnResume');
  const home = await waitRest(c.page, r.id, 5000);
  check('visibility: after resume the block is home, no drop / stack', home && !(await evTypes(c.page)).some(t => t === 'drop' || t === 'stack'), await evTypes(c.page));
  await waitAsk(c.page).catch(() => {});
  await dragRight(c);
  check('visibility: the next real drag stacks', await waitEv(c.page, 'stack', 4000));
  check('visibility: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

/* Rotate the device while a block is being dragged: the drag is cancelled, everything stays inside, the game continues. */
async function gRotate(check) {
  const pairs = [[DEV.iphoneP, DEV.iphoneL], [DEV.iphoneL, DEV.iphoneP], [DEV.ipadL, DEV.ipadP], [DEV.ipadP, DEV.ipadL]];
  for (const [a, b] of pairs) {
    const c = await open(a, 'mute=1&seed=91&age=4');
    const tag = `rotate/${a.name}→${b.name}`;
    await begin(c);
    const r = (await piecesInfo(c.page)).find(i => i.right), to = await dropPt(c.page), n0 = await towerN(c.page);
    await clearEv(c.page);
    await c.page.evaluate(() => { window.__vpLog = []; });
    await drag(c, r, { x: (r.x + to.x) / 2, y: (r.y + to.y) / 2 }, { keep: true, steps: 6 });
    const dragging = await c.page.evaluate(id => OT.debug.world.pieceById(id).state, r.id);
    await c.page.setViewportSize(b.viewport);
    await c.page.waitForFunction(() => window.__vpLog.some(v => v.W !== window.__vpLog[0].W || true) && window.__vpLog.length > 0, null, { timeout: 5000 }).catch(() => {});
    await sleep(250);
    const vp = await c.page.evaluate(() => window.__vpLog.slice());
    const st = await c.page.evaluate(id => ({ press: OT.debug.world._press, p: OT.debug.world.pieceById(id) && OT.debug.world.pieceById(id).state }), r.id);
    check(`${tag}: rotated while dragging (${dragging}) → drag cancelled`, dragging === 'drag' && vp.length >= 1 && st.press == null && st.p !== 'drag', { dragging, vp, st });
    // the finger keeps moving and lifts over the (old) drop point: nothing may be dropped
    await touch(c.cdp, 'touchMove', [{ x: to.x, y: to.y, id: 1 }]); await sleep(30);
    await touch(c.cdp, 'touchEnd', []);
    await waitRest(c.page, r.id, 5000);
    await sleep(200);
    const ev = await evTypes(c.page);
    check(`${tag}: the stale finger lifting drops nothing`, !ev.includes('drop') && !ev.includes('stack') && !ev.includes('wrong') && (await towerN(c.page)) === n0, ev);
    const v1 = await sceneAudit(c.page);
    const ps = await pieceState(c.page, r.id);
    check(`${tag}: blocks / tower / Mimo inside the rotated screen, block home`, v1.length === 0 && ps.state === 'rest' && ps.atHome, { v1, ps });
    const ssR = await seesawSane(c.page, true);
    check(`${tag}: seesaw idle + sane after the mid-drag rotation (pivot / pad on screen, no coconut)`, ssR.length === 0, ssR);
    const W = await c.page.evaluate(() => OT.debug.getState());
    check(`${tag}: logical size switched orientation`, (b.viewport.width > b.viewport.height) === (W.W > W.H), { W: W.W, H: W.H });
    await shot({ page: c.page, dev: b }, 'rotate-after-drag');
    await waitAsk(c.page).catch(() => {});
    await clearEv(c.page);
    await dragRight(c);
    check(`${tag}: a real drag on the new layout stacks`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
    // rotate again while the right block FALLS → it still lands
    await waitAsk(c.page, 8000).catch(() => {});
    const s = await wstate(c.page);
    if (s.phase === 'ask') {
      await clearEv(c.page);
      await dragRight(c);
      await c.page.setViewportSize(a.viewport);
      check(`${tag}: rotated during the fall → it still lands (stack)`, await waitEv(c.page, 'stack', 5000), await evTypes(c.page));
    }
    await c.page.evaluate(() => { OT.debug.setBot(true, 1); OT.debug.setSpeed(4); });
    const k0 = await c.page.evaluate(() => OT.debug.world.level * 10 + OT.debug.world.round);
    const prog = await c.page.waitForFunction(k0 => { const w = OT.debug.world; return w.level * 10 + w.round > k0 && w.phase === 'ask'; }, k0, { timeout: 30000 }).then(() => true).catch(() => false);
    check(`${tag}: the game continues to the next tower`, prog, await wstate(c.page));
    const v2 = await sceneAudit(c.page);
    check(`${tag}: next tower inside the screen`, v2.length === 0, v2);
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Count chapter: towers 0, 1 and 2 count up (tower 3, when the chapter reaches it, asks by dots in ascending order) (p.countUp n = 1, 2, 3 … bottom-up; ages 6–7 count on from 2…5). */
async function gCountUp(check) {
  for (const [d, age] of [[DEV.iphoneL, 4], [DEV.ipadP, 5], [DEV.iphoneP, 6]]) {
    let c = null, idx = -1, seed = 0;
    for (const s of [77, 78, 79, 80, 81, 82, 83, 84]) {
      c = await open(d, `mute=1&seed=${s}&age=${age}`);
      await startGame(c, 1);
      await c.page.waitForFunction(() => OT.debug.world.levels && OT.debug.world.levels.length, null, { timeout: 8000 });
      idx = await c.page.evaluate(() => OT.debug.world.levels.indexOf('count'));
      seed = s;
      if (idx >= 0) break;
      await c.close();
    }
    const tag = `countup/${d.name} age${age}`;
    check(`${tag}: found a session with a count chapter (seed ${seed})`, idx >= 0);
    if (idx < 0) continue;
    await c.page.evaluate(i => { window.__ev = []; OT.debug.gotoLevel(i); OT.debug.setBot(true, 1); OT.debug.setSpeed(6); }, idx);
    await c.page.waitForFunction(() => window.__ev.some(e => (e.type === 'ask' && e.rd === 3 && e.ask >= 1) || e.type === 'levelDone' || e.type === 'talk'), null, { timeout: 90000 }).catch(() => {});
    await c.page.evaluate(() => OT.debug.setBot(false));
    const byR = await c.page.evaluate(() => { const o = {}; let cur = null; for (const e of window.__ev) { if (e.type === 'round') { cur = e.round; o[cur] = { topic: e.topic, n: e.n, asks: [] }; } else if (e.type === 'ask' && cur != null) o[cur].asks.push({ k: e.promptKey, n: e.params && e.params.n }); } return o; });
    for (const r of [0, 1, 2]) {
      const R = byR[r];
      if (r === 2 && !R) continue;   // the chapter time limit may end after 2 towers
      const ok = R && R.topic === 'count' && R.asks.length === R.n && R.asks.every(a => a.k === 'p.countUp') && R.asks.every((a, i) => a.n === R.asks[0].n + i) && (age >= 6 ? R.asks[0].n >= 1 : R.asks[0].n === 1);
      check(`${tag}: tower ${r} counts up in order (p.countUp n = ${age >= 6 ? 'k, k+1' : '1, 2'}, …)`, ok, R);
    }
    const R3 = byR[3];
    if (R3) check(`${tag}: tower 3 asks by dice dots in ascending order (p.count)`, R3.asks.length >= 1 && R3.asks.every(a => a.k === 'p.count') && R3.asks.every((a, i) => i === 0 || a.n > R3.asks[i - 1].n), R3);
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
    // ?level=N starts straight in that chapter
    const c2 = await open(d, `mute=1&seed=${seed}&age=${age}&level=${idx}`);
    await startGame(c2, 4); await waitAsk(c2.page).catch(() => {});
    const s2 = await wstate(c2.page), a2 = (await evOf(c2.page, 'ask'))[0];
    check(`${tag}: ?level=${idx} → chapter ${idx}, topic count, first ask p.countUp`, s2.level === idx && s2.topic === 'count' && a2 && a2.promptKey === 'p.countUp', { s2, a2: a2 && { k: a2.promptKey, p: a2.params } });
    const ls = await c2.page.evaluate(() => JSON.parse(localStorage.getItem('ot:settings') || 'null'));
    check(`${tag}: ?level is never saved`, !ls || !('level' in ls), ls);
    check(`${tag}: ?level page: zero console errors`, c2.errors.length === 0, c2.errors);
    await c2.close();
  }
}

/* Full bot sessions at high speed: ages 3..7 in both languages; every chapter's prompts must be spoken. */
async function gBot(check) {
  const devs = [DEV.iphoneP, DEV.ipadL, DEV.iphoneL, DEV.ipadP];
  const runs = [];
  [3, 4, 5, 6, 7].forEach((age, i) => ['en', 'vi'].forEach((lang, j) => runs.push([age, lang, devs[(i * 2 + j) % 4]])));
  await pool(runs, HEAVY, async ([age, lang, d]) => {
    const c = await open(d, `mute=1&seed=${100 + age}&age=${age}&lang=${lang}`);
    const tag = `bot/age${age} ${lang} ${d.name}`;
    await c.page.evaluate(s => { OT.debug.setBot(true, 0.7); OT.debug.setSpeed(s); OT.debug.startGame(); }, BOT_SPEED);
    const t0 = Date.now();
    let ok = true;
    try { await c.page.waitForFunction(() => OT.debug.mode === 'done', null, { timeout: 150000, polling: 500 }); } catch (e) { ok = false; }
    const st = await c.page.evaluate(() => ({ s: OT.debug.getState(), stats: OT.debug.stats, age: OT.debug.world.age, levels: OT.debug.world.levels, t: OT.debug.world.time }));
    check(`${tag}: session reaches mode done`, ok, st);
    check(`${tag}: played at age ${age}`, st.age === age, st.age);
    const cnt = await c.page.evaluate(() => { const n = t => window.__ev.filter(e => e.type === t).length; return { level: n('level'), talk: n('talk'), round: n('round'), roundDone: n('roundDone'), towerDone: n('towerDone'), sessionDone: n('sessionDone'), wrong: n('wrong'), stack: n('stack'), asks: n('ask'), mangoOn: n('mangoOn'), sprinkles: n('sprinkles'), flowersOut: n('flowersOut') }; });
    check(`${tag}: 4 chapters, 4 talks, ≥ 2 towers per chapter, every tower done, one stack per ask`, cnt.level === 4 && cnt.talk === 4 && cnt.round === cnt.roundDone && cnt.round === cnt.towerDone && cnt.round >= 8 && cnt.sessionDone === 1 && cnt.stack === cnt.asks && cnt.mangoOn === cnt.round && cnt.sprinkles === cnt.round && cnt.flowersOut === cnt.round, cnt);
    const ds = await doneSeq(c.page);
    check(`${tag}: every tower's done sequence in order, flowers = layers, timing`, ds.towers === cnt.round && ds.out.length === 0, { towers: ds.towers, out: ds.out.slice(0, 6) });
    // every ask's prompt spoken (one of the prompt's wordings, in the session language), chapter by chapter
    const pr = await c.page.evaluate(lang => {
      const vl = window.__vl, out = { perLevel: {}, missing: [] };
      const variants = (key, params) => { const s = new Set(); for (let i = 0; i < 48; i++) s.add(OT.I18N.t(lang, key, Object.assign({ child: '' }, params || {}), () => (i + 0.5) / 48)); return s; };
      for (const e of window.__ev) {
        if (e.type !== 'ask' && e.type !== 'talk') continue;
        const key = e.type === 'ask' ? e.promptKey : e.tk.promptKey, params = e.type === 'ask' ? e.params : e.tk.params;
        const V = variants(key, params);
        const L = out.perLevel[e.lv] = out.perLevel[e.lv] || { asks: 0, spoken: 0, talk: 0, topic: null, keys: new Set() };
        const hit = vl.slice(e.vl, e.vl + 40).some(l => l.lang === lang && (V.has(l.text) || [...V].some(v => l.text.endsWith(' ' + v))));
        if (e.type === 'ask') { L.asks++; if (hit) L.spoken++; L.keys.add(key); } else if (hit) L.talk++;
        if (!hit && out.missing.length < 6) out.missing.push({ lv: e.lv, type: e.type, key, params, near: vl.slice(e.vl, e.vl + 4).map(l => l.text) });
      }
      for (const k in out.perLevel) out.perLevel[k].keys = [...out.perLevel[k].keys];
      return out;
    }, lang);
    const lvOk = [0, 1, 2, 3].every(i => pr.perLevel[i] && pr.perLevel[i].asks > 0 && pr.perLevel[i].spoken === pr.perLevel[i].asks && pr.perLevel[i].talk >= 1);
    check(`${tag}: every chapter's prompts + Talk question are spoken in ${lang}`, lvOk && pr.missing.length === 0, pr);
    // count-up order in a count chapter
    const cu = await c.page.evaluate(() => { const o = []; let cur = null; for (const e of window.__ev) { if (e.type === 'round') { cur = { lv: e.lv, round: e.round, topic: e.topic, n: e.n, ns: [] }; o.push(cur); } else if (e.type === 'ask' && cur && e.promptKey === 'p.countUp') cur.ns.push(e.params.n); } return o.filter(r => r.topic === 'count'); });
    if (cu.length) {
      const bad = cu.filter(r => (r.round <= 2) !== (r.ns.length > 0) || (r.round <= 2 && (r.ns.length !== r.n || r.ns.some((n, i) => n !== r.ns[0] + i) || (age <= 5 && r.ns[0] !== 1))));
      check(`${tag}: count chapter: towers 0–2 count up in order`, bad.length === 0, bad);
    }
    const vl = await c.page.evaluate(() => window.__vl.map(l => l.lang + '|' + l.text));
    const bad = vl.filter(t => badText(t.slice(3)) !== null).map(t => t);
    check(`${tag}: no raw keys / undefined in voice lines`, bad.length === 0, bad.slice(0, 5));
    function badText(s) { if (!s.trim()) return 'empty'; if (/[{}]|\bundefined\b|\bNaN\b|\[object/.test(s)) return 'x'; if (/\b(p|ui|topic|talk|session|weather|surprise|stack)\.[a-zA-Z0-9]/.test(s)) return 'key'; return null; }
    const wrongLang = vl.filter(t => !t.startsWith(lang + '|'));
    check(`${tag}: every voice line in ${lang}`, wrongLang.length === 0, wrongLang.slice(0, 5));
    const old = vl.filter(t => oldWord(t.slice(3)));
    check(`${tag}: no cake/reef/farm-era words (cake/sea/bubble/crate/hoist/bunny/carrot/hen…) in any voice line`, old.length === 0, [...new Set(old)].slice(0, 6));
    const neg = vl.filter(t => NEG_RE.test(t.slice(3)));
    check(`${tag}: no negative words in any voice line`, neg.length === 0, [...new Set(neg)].slice(0, 6));
    if (lang === 'vi') { const viShare = vl.filter(t => VI_RE.test(t)).length / Math.max(1, vl.length); check(`${tag}: VI lines carry Vietnamese diacritics (≥ 80 %)`, viShare >= 0.8, { viShare, sample: vl.filter(t => !VI_RE.test(t)).slice(0, 8) }); }
    const done = await c.page.evaluate(() => ({ t: document.getElementById('doneTitle').textContent, s: +document.getElementById('doneStars').textContent, ws: OT.debug.world.stars }));
    check(`${tag}: done screen with stars = world stars`, await visible(c.page, 'scrDone') && done.s === done.ws && done.s > 0 && !badText(done.t), done);
    const sway = await c.page.evaluate(() => Math.abs(OT.debug.world.tower.theta || 0));
    check(`${tag}: numbers stay finite (tower theta)`, isFinite(sway), sway);
    c.note = `${tag}: ${((Date.now() - t0) / 1000).toFixed(1)} s real, ${st.t.toFixed(0)} s game, stars ${done.ws}, topics ${(st.levels || []).join('/')}, ${JSON.stringify(cnt)}`;
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors.slice(0, 5));
    console.log('      ' + c.note);
    await c.close();
  });
}

/* Session done screen, Play again, Home. */
async function gDone(check) {
  for (const [d, p] of [[DEV.iphoneP, 'again'], [DEV.ipadL, 'home']]) {
    const c = await open(d, 'mute=1&seed=120&age=4');
    const tag = `done/${d.name}`;
    await c.page.evaluate(s => { OT.debug.setBot(true, 1); OT.debug.setSpeed(s); OT.debug.startGame(); }, BOT_SPEED);
    await c.page.waitForFunction(() => OT.debug.mode === 'done', null, { timeout: 150000, polling: 500 }).catch(() => {});
    await c.page.evaluate(() => { OT.debug.setBot(false); OT.debug.setSpeed(1); });
    await sleep(1200);
    const st = await c.page.evaluate(() => ({ mode: OT.debug.mode, title: document.getElementById('doneTitle').textContent, stars: +document.getElementById('doneStars').textContent, ws: OT.debug.world.stars }));
    check(`${tag}: party screen shown with stars`, st.mode === 'done' && await visible(c.page, 'scrDone') && st.stars === st.ws && st.stars > 0 && !badText(st.title), st);
    await shot(c, 'done');
    const btns = await c.page.evaluate(() => ['btnAgain', 'btnDoneHome'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, w: r.width, h: r.height, b: r.bottom, r: r.right }; }));
    check(`${tag}: Play again / Home buttons ≥ 44 px & on screen`, btns.every(b => b.w >= 44 && b.h >= 44 && b.b <= d.viewport.height && b.r <= d.viewport.width), btns);
    if (p === 'again') {
      await tapEl(c, '#btnAgain'); await sleep(300);
      await setSpeed(c.page, 4);
      await waitAsk(c.page).catch(() => {});
      await setSpeed(c.page, 1);
      const s = await wstate(c.page);
      check(`${tag}: Play again → new session (level 0, round 0, stars 0, HUD 0)`, s.mode === 'play' && s.level === 0 && s.round === 0 && s.stars === 0 && (await c.page.evaluate(() => document.getElementById('hudStars').textContent)) === '0' && !(await visible(c.page, 'scrDone')), s);
      const lv = await c.page.evaluate(() => OT.debug.world.levels);
      check(`${tag}: the new session plans 4 chapters`, lv && lv.length === 4, lv);
      await clearEv(c.page);
      await dragRight(c);
      check(`${tag}: real drags work in the new session`, await waitEv(c.page, 'stack', 4000));
    } else {
      await tapEl(c, '#btnDoneHome'); await sleep(300);
      const t = await c.page.evaluate(() => ({ mode: OT.debug.mode, stars: +document.getElementById('titleStars').textContent }));
      check(`${tag}: Home → title, total stars = session stars`, t.mode === 'title' && await visible(c.page, 'scrTitle') && t.stars === st.ws, { t, st });
      await c.page.reload(); await waitTitle(c.page);
      const t2 = await c.page.evaluate(() => +document.getElementById('titleStars').textContent);
      check(`${tag}: total stars persist across reload`, t2 === t.stars, { t2, t: t.stars });
    }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Every ask for a while (bot) on every device: blocks on screen, not under the DOM HUD/bubble, the centre of each hit box
 * picks that block, the drop point is on screen and on the canvas. */
const askAudit = page => page.evaluate(() => {
  const w = OT.debug.world, out = [];
  const all = w.pieces.filter(p => p.askIdx === w.ask);
  if (w.state !== 'round' || w.phase !== 'ask' || !all.length || !all.every(p => p.state === 'rest')) return null;   // checked atomically (the bot runs in rAF)
  const ps = all;
  const v = OT.debug.view();
  for (const p of ps) {
    const b = OT.debug.pieceScreen(p.id), c0 = OT.debug.toScreen(p.homeX, p.homeY), hw = (p.bw || w.layout.LW) * v.s / 2, hh = (p.bh || w.layout.LH) * v.s / 2;
    if (c0.x - hw < -2 || c0.y - hh < -2 || c0.x + hw > innerWidth + 2 || c0.y + hh > innerHeight + 2) out.push(`piece ${p.id} drawn off screen`);
    if (b.x - b.w / 2 < -40 || b.y - b.h / 2 < -40 || b.x + b.w / 2 > innerWidth + 40 || b.y + b.h / 2 > innerHeight + 40) out.push(`piece ${p.id} hit box far off screen`);
    const e = document.elementFromPoint(b.x, b.y);
    if (!e || e.id !== 'game') out.push(`piece ${p.id} centre under #${e && (e.id || e.className)}`);
    const h = w.pieceHit(p.id), hit = w._hit(h.x, h.y);
    if (hit !== p) out.push(`centre of piece ${p.id} resolves to ${hit && hit.id != null ? 'piece ' + hit.id : hit}`);
  }
  const dp = OT.debug.dropScreen(), de = dp && document.elementFromPoint(dp.x, dp.y);
  if (!dp || dp.x < 0 || dp.y < 0 || dp.x > innerWidth || dp.y > innerHeight) out.push('drop point off screen');
  else if (!de || de.id !== 'game') out.push(`drop point under #${de && (de.id || de.className)}`);
  const a = OT.debug.answerId();
  if (ps.filter(p => p.id === a).length !== 1) out.push('answer not among the resting blocks');
  return { out, n: ps.length, topic: w.topic, k: w.level + ':' + w.round + ':' + w.ask };
});
async function gLayout(check) {
  const runs = [[DEV.iphoneP, 5], [DEV.iphoneL, 6], [DEV.ipadP, 3], [DEV.ipadL, 7]];
  for (const [d, age] of runs) {
    const c = await open(d, `mute=1&seed=${200 + age}&age=${age}`);
    const tag = `layout/${d.name} age${age}`;
    await c.page.evaluate(() => { OT.debug.setBot(true, 1); OT.debug.setSpeed(5); OT.debug.startGame(); });
    const seen = new Set(), viol = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 35000) {
      const s = await c.page.evaluate(() => ({ mode: OT.debug.mode, st: OT.debug.world.state, ph: OT.debug.world.phase, k: OT.debug.world.level + ':' + OT.debug.world.round + ':' + OT.debug.world.ask, rest: OT.debug.world.pieces.filter(p => p.askIdx === OT.debug.world.ask).every(p => p.state === 'rest') }));
      if (s.mode === 'done') break;
      if (s.st === 'round' && s.ph === 'ask' && s.rest && !seen.has(s.k)) {
        const r = await askAudit(c.page);
        if (!r) continue;
        seen.add(s.k);
        r.out.forEach(o => viol.push(`${s.k} ${r.topic}: ${o}`));
      }
      await sleep(30);
    }
    check(`${tag}: audited ≥ 10 asks`, seen.size >= 10, seen.size);
    check(`${tag}: every audited ask: blocks on screen, on the canvas, hits resolve, drop point clear`, viol.length === 0, viol.slice(0, 8).concat(viol.length > 8 ? ['… ' + viol.length + ' total'] : []));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors.slice(0, 5));
    await c.close();
  }
}

/* Idle help: 12 s without a grab → idle nudge (prompt again), the 2nd idle hints, ≈ 2 min → auto-pause. */
async function gIdle(check) {
  const c = await open(DEV.iphoneL, 'mute=1&seed=311&age=4');
  await begin(c);
  await clearEv(c.page);
  const n0 = await vlen(c.page);
  await setSpeed(c.page, 8);
  await c.page.waitForFunction(() => window.__ev.filter(e => e.type === 'idle').length >= 2, null, { timeout: 15000 }).catch(() => {});
  await setSpeed(c.page, 1);
  const idl = await evOf(c.page, 'idle'), hi = await evOf(c.page, 'hint');
  check('idle: nudges at 12 s, then ×1.5 (18 s)', idl.length >= 2 && Math.abs((idl[1].wt - idl[0].wt) - 18) < 1.5, idl.map(i => i.wt));
  check('idle: the 2nd idle hints (glow + hand)', hi.some(h => h.idle) && (await c.page.evaluate(() => !!OT.debug.world.hintHand || OT.debug.world.pieces.some(p => p._hinted))), hi);
  const prompt = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
  const lines = await vsince(c.page, n0);
  check('idle: the nudge repeats the prompt', lines.some(l => l.endsWith(prompt)), { lines, prompt });
  check('idle: still playing after 2 nudges', (await mode(c.page)) === 'play');
  await setSpeed(c.page, 12);
  await c.page.waitForFunction(() => OT.debug.mode === 'paused', null, { timeout: 30000 }).catch(() => {});
  await setSpeed(c.page, 1);
  check('idle: ≈ 2 min without a grab → auto-pause', (await mode(c.page)) === 'paused', { m: await mode(c.page), idle: (await evOf(c.page, 'idle')).length });
  await tapEl(c, '#btnResume'); await sleep(300);
  await waitAsk(c.page).catch(() => {});
  await clearEv(c.page); await dragRight(c);
  check('idle: a real drag works after the auto-pause', await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
  check('idle: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

/* The bird surprise: a real tap on the bird (in / sit) → birdTap, loop-the-loop; a 2nd tap during the loop is ignored; the
 * tap never grabs a layer nor counts as a mistake; the round continues. */
async function gBird(check) {
  for (const d of [DEV.iphoneP, DEV.ipadL, DEV.iphoneL]) {
    const c = await open(d, 'mute=1&seed=41&age=3');
    const tag = `bird/${d.name}`;
    await c.page.evaluate(() => { window.__stopBotOnBird = true; OT.debug.setBot(true, 1); OT.debug.setSpeed(8); OT.debug.startGame(); });
    const came = await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'bird'), null, { timeout: 120000, polling: 100 }).then(() => true).catch(() => false);
    check(`${tag}: a bird arrives during play (age 3 surprise tower)`, came, await wstate(c.page));
    if (!came) { await c.close(); continue; }
    await c.page.evaluate(() => { OT.debug.setBot(false); OT.debug.setSpeed(1); });
    const sat = await c.page.waitForFunction(() => { const B = OT.debug.world.bird; return B && B.state === 'sit'; }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    const b0 = await c.page.evaluate(() => { const w = OT.debug.world; return { st: w.bird && w.bird.state, hit: w.birdHit(), misses: w.misses, tower: w.tower.blocks.length, phase: w.phase, scr: OT.debug.birdScreen(), under: (() => { const s = OT.debug.birdScreen(); const e = s && document.elementFromPoint(s.x, s.y); return e && (e.id || e.className); })() }; });
    check(`${tag}: the bird sits on the tower, on screen, tappable (birdHit), on the canvas`, sat && b0.hit && b0.scr && b0.scr.x > 0 && b0.scr.x < d.viewport.width && b0.scr.y > 0 && b0.scr.y < d.viewport.height && b0.under === 'game', b0);
    await clearEv(c.page);
    const n0 = await vlen(c.page);
    const p = await c.page.evaluate(() => OT.debug.birdScreen());
    await tapAt(c, p, 60); await sleep(120);
    const after = await c.page.evaluate(() => { const w = OT.debug.world; return { st: w.bird && w.bird.state, down: window.__lastDown, misses: w.misses }; });
    const ev = await evTypes(c.page);
    check(`${tag}: real tap on the bird → birdTap, bird loops`, ev.filter(t => t === 'birdTap').length === 1 && after.down === 'bird' && after.st === 'loop', { ev, after });
    check(`${tag}: bird tap is not a grab / drop / wrong, misses unchanged`, !ev.some(t => ['grab', 'drop', 'wrong', 'miss', 'tapPiece'].includes(t)) && after.misses === b0.misses, { ev, after });
    await sleep(300);
    const lines = await vsince(c.page, n0);
    check(`${tag}: a clean bird line is spoken`, lines.length >= 1 && lines.every(l => !badText(l)), lines);
    const p2 = await c.page.evaluate(() => OT.debug.birdScreen());
    if (p2) { await tapAt(c, p2, 50); await sleep(100); }
    check(`${tag}: a 2nd tap during the loop gives no 2nd birdTap`, (await evTypes(c.page)).filter(t => t === 'birdTap').length === 1, await evTypes(c.page));
    const gone = await c.page.waitForFunction(() => !OT.debug.world.bird, null, { timeout: 6000 }).then(() => true).catch(() => false);
    check(`${tag}: the bird flies away afterwards`, gone, await c.page.evaluate(() => OT.debug.world.bird && OT.debug.world.bird.state));
    await waitAsk(c.page, 8000).catch(() => {});
    await clearEv(c.page);
    await dragRight(c).catch(() => {});
    check(`${tag}: play continues (real drag stacks after the bird)`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Per-frame recorder of one piece (logical px, state) + the tower sway, until stopRec. */
const startRec = (page, id) => page.evaluate(id => {
  window.__rec = []; window.__recOn = true;
  const loop = () => {
    if (!window.__recOn) return;
    const w = OT.debug.world, p = w.pieceById(id), L = w.layout;
    if (p) { const s = OT.debug.toScreen(p.x, p.y), v = OT.debug.view(); window.__rec.push({ t: w.time, st: p.state, x: p.x, y: p.y, vx: p.vx || 0, vy: p.vy || 0, sx: s.x, sy: s.y, hw: p.bw * v.s / 2, hh: p.bh * v.s / 2, ph: w.phase, th: Math.abs(w.tower.theta || 0), W: L.W, H: L.H }); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}, id);
const stopRec = page => page.evaluate(() => { window.__recOn = false; return window.__rec; });
/* The motion of a wrong bounce: stays on screen, peak speed, how long it takes to get home. */
function bounceStats(rec, vw, vh) {
  const mv = rec.filter(r => r.st !== 'rest' && r.st !== 'drag');
  const off = mv.filter(r => r.sx - r.hw < -4 || r.sx + r.hw > vw + 4 || r.sy - r.hh < -4 || r.sy + r.hh > vh + 4);
  const b = rec.filter(r => r.st === 'bounce' || r.st === 'home');
  const peak = Math.max(0, ...b.map(r => Math.hypot(r.vx, r.vy)));
  const t0 = mv.length ? mv[0].t : 0, tEnd = (rec.slice().reverse().find(r => r.st !== 'rest') || {}).t || t0;
  return { frames: rec.length, states: [...new Set(rec.map(r => r.st))].join('>'), off: off.length, offSample: off.slice(0, 2), peak: Math.round(peak), dur: +(tEnd - t0).toFixed(2), maxTheta: +Math.max(0, ...rec.map(r => r.th)).toFixed(3) };
}

/* TAP extras: wrong tap ×2 (gentle bounce on screen, counts as a miss, 2nd → hint + glow), taps during the lift ignored,
 * double-tap sends one block, rotation mid-lift (right and wrong) and mid-bounce never leaves a stuck state. */
async function gTapX(check) {
  for (const [d, rot] of [[DEV.iphoneP, DEV.iphoneL], [DEV.ipadL, DEV.ipadP], [DEV.iphoneL, DEV.iphoneP]]) {
    const c = await open(d, 'mute=1&seed=37&age=4');
    const tag = `tapx/${d.name}`;
    await begin(c); await sleep(800);
    const s0 = await wstate(c.page);
    let pl = await piecesInfo(c.page);
    const wr = pl.filter(i => !i.right);
    // --- wrong tap #1: gentle bounce home, counts as a miss, no hint yet
    await clearEv(c.page);
    await startRec(c.page, wr[0].id);
    await tapAt(c, wr[0], 70);
    const gotW = await waitEv(c.page, 'wrong', 4000);
    const home1 = await waitRest(c.page, wr[0].id, 6000);
    await sleep(100);
    const bs = bounceStats(await stopRec(c.page), d.viewport.width, d.viewport.height);
    const w1 = await evOf(c.page, 'wrong'), s1 = await wstate(c.page);
    check(`${tag}: wrong tap → lift > fall > bounce > home > rest, wrong event, back home`, gotW && home1 && /lift/.test(bs.states) && /bounce/.test(bs.states) && /home/.test(bs.states), bs);
    check(`${tag}: wrong tap counts as a miss (askMisses 1), tower unchanged, no hint yet`, w1.length === 1 && w1[0].misses === 1 && s1.askMisses === 1 && s1.tower === s0.tower && (await evOf(c.page, 'hint')).length === 0, { w1, s1 });
    check(`${tag}: the bounce is gentle: block always on screen, home within 2.5 s, tower sway ≤ 0.12 rad`, bs.off === 0 && bs.dur <= 2.5 && bs.maxTheta <= 0.12, bs);
    check(`${tag}: bounce/home speed stays gentle (peak ≤ 2400 px/s; now ${bs.peak})`, bs.peak <= 2400, bs);
    // --- wrong tap #2 (same or other wrong block) → hint on the right block, glow
    await waitAsk(c.page).catch(() => {}); await sleep(200);
    await clearEv(c.page);
    pl = await piecesInfo(c.page);
    const w2 = pl.find(i => !i.right && i.id !== wr[0].id) || pl.find(i => !i.right);
    await tapAt(c, w2, 70);
    await waitEv(c.page, 'wrong', 4000); await sleep(300);
    const h = await evOf(c.page, 'hint'), aid = await c.page.evaluate(() => OT.debug.answerId());
    const gl = await c.page.evaluate(() => { const w = OT.debug.world, p = w.pieceById(OT.debug.answerId()); return { glow: p && p.glow, glowT: p && p._glowT, hand: w.hintHand && w.hintHand.pieceId, misses: w.askMisses }; });
    check(`${tag}: 2nd wrong TAP → hint on the right block, it glows, ghost hand on it`, h.length === 1 && h[0].pieceId === aid && gl.glow > 0.05 && gl.hand === aid && gl.misses === 2, { h, gl, ev: await evTypes(c.page) });
    await shot(c, 'tapx-hint');
    // --- taps during the seesaw send are ignored: tap right, then tap it again + the other block while it hops / rides the seesaw
    await waitAsk(c.page).catch(() => {}); await sleep(350);
    await clearEv(c.page);
    pl = await piecesInfo(c.page);
    const r = pl.find(i => i.right), o = pl.find(i => !i.right && i.state === 'rest');
    const n0 = await towerN(c.page);
    await tapAt(c, r, 60);
    await sleep(120);
    const stL = (await pieceState(c.page, r.id)).state;
    const dl0 = await c.page.evaluate(() => window.__downLog.length);
    await tapAt(c, r, 50); await sleep(40);
    if (o) { await tapAt(c, o, 50); }
    const midDowns = await c.page.evaluate(n => window.__downLog.slice(n), dl0);
    await waitEv(c.page, 'stack', 4000); await sleep(300);
    const tpL = await evOf(c.page, 'tapPiece');
    check(`${tag}: taps during the lift (${stL}) are ignored: one tapPiece, one drop, one stack, tower +1, other block still home`,
      stL === 'lift' && tpL.length === 1 && (await evOf(c.page, 'drop')).length === 1 && (await evOf(c.page, 'stack')).length === 1 && (await towerN(c.page)) === n0 + 1 && midDowns.every(x => x.r == null || x.r === 'locked') && (!o || (await evOf(c.page, 'wrong')).length === 0),
      { stL, tpL: tpL.length, midDowns, ev: await evTypes(c.page) });
    // --- double tap (two taps 90 ms apart) on the right block of the next ask → one block sent
    const more = await c.page.waitForFunction(() => { const w = OT.debug.world; return (w.phase === 'ask' && w.state === 'round') || w.state !== 'round' || window.__ev.some(e => e.type === 'towerDone'); }, null, { timeout: 8000 }).then(() => true).catch(() => false);
    if (more && (await wstate(c.page)).phase === 'ask' && !(await c.page.evaluate(() => window.__ev.some(e => e.type === 'towerDone')))) {
      await waitAsk(c.page).catch(() => {}); await sleep(350);
      await clearEv(c.page);
      const r2 = (await piecesInfo(c.page)).find(i => i.right), n1 = await towerN(c.page);
      await tapAt(c, r2, 40); await sleep(90); await tapAt(c, r2, 40);
      await waitEv(c.page, 'stack', 4000); await sleep(400);
      check(`${tag}: double tap on the right block → exactly one tapPiece + one stack`, (await evOf(c.page, 'tapPiece')).length === 1 && (await evOf(c.page, 'stack')).length === 1 && (await towerN(c.page)) === n1 + 1, await evTypes(c.page));
    }
    // --- rotate mid-lift (right block): it still lands, scene inside, next ask normal
    await setSpeed(c.page, 3);
    await c.page.waitForFunction(() => { const w = OT.debug.world; return w.state === 'round' && w.phase === 'ask' && OT.debug.answerId() != null && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout: 20000 }).catch(() => {});
    await setSpeed(c.page, 1); await sleep(350);
    await clearEv(c.page);
    let ri = (await piecesInfo(c.page)).find(i => i.right);
    const n2 = await towerN(c.page), rd0 = (await wstate(c.page)).round;
    await tapAt(c, ri, 60); await sleep(150);
    const stR = (await pieceState(c.page, ri.id) || {}).state;
    await c.page.setViewportSize(rot.viewport); await sleep(500);
    const ok1 = await waitEv(c.page, 'stack', 4000);
    await sleep(300);
    const au1 = await sceneAudit(c.page), ws1 = await wstate(c.page);
    check(`${tag}: rotated → ${rot.name} mid-lift (${stR}) → the right block still stacks, nothing off screen`, stR === 'lift' && ok1 && au1.length === 0 && (ws1.tower === n2 + 1 || ws1.round > rd0 || ws1.phase === 'done'), { stR, ok1, au1, ws1, n2 });
    // --- rotate mid-lift with a WRONG block: bounce resolves, phase back to ask, no stuck press / lock
    await setSpeed(c.page, 3);
    const back = await c.page.waitForFunction(() => { const w = OT.debug.world; return w.state === 'round' && w.phase === 'ask' && OT.debug.answerId() != null && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest') && w.pieces.filter(p => p.askIdx === w.ask && !p.right).length > 0; }, null, { timeout: 25000 }).then(() => true).catch(() => false);
    await setSpeed(c.page, 1); await sleep(350);
    if (back) {
      await clearEv(c.page);
      const wi = (await piecesInfo(c.page)).find(i => !i.right);
      await tapAt(c, wi, 60); await sleep(150);
      const stW = (await pieceState(c.page, wi.id) || {}).state;
      await c.page.setViewportSize(d.viewport); await sleep(400);
      const after = await c.page.evaluate(id => { const w = OT.debug.world, p = w.pieceById(id); return { phase: w.phase, press: w._press, p: p && p.state, locked: w._locked() }; }, wi.id);
      const asking = await c.page.waitForFunction(() => { const w = OT.debug.world; return w.phase === 'ask' && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout: 4000 }).then(() => true).catch(() => false);
      const au2 = await sceneAudit(c.page);
      check(`${tag}: rotated back mid-lift of a WRONG block (${stW}) → block home, phase ask again, no stuck press, all on screen`, ['lift', 'fall'].includes(stW) && asking && after.press == null && au2.length === 0, { stW, after, asking, au2, ev: await evTypes(c.page) });
      await c.page.waitForFunction(() => !OT.debug.world._locked(), null, { timeout: 4000 }).catch(() => {}); await sleep(200);   // wrongLock is 1.3 s (playtest P2-1)
      await clearEv(c.page);
      ri = (await piecesInfo(c.page)).find(i => i.right);
      if (ri) { await tapAt(c, ri, 60); check(`${tag}: after the rotation a tap on the right block stacks`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page)); }
      // --- rotate during the bounce of a wrong block
      await setSpeed(c.page, 3);
      const back2 = await c.page.waitForFunction(() => { const w = OT.debug.world; return w.state === 'round' && w.phase === 'ask' && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest') && w.pieces.some(p => p.askIdx === w.ask && !p.right); }, null, { timeout: 25000 }).then(() => true).catch(() => false);
      await setSpeed(c.page, 1); await sleep(350);
      if (back2) {
        await clearEv(c.page);
        const wb = (await piecesInfo(c.page)).find(i => !i.right);
        await tapAt(c, wb, 60);
        const inB = await c.page.waitForFunction(id => { const p = OT.debug.world.pieceById(id); return p && p.state === 'bounce'; }, wb.id, { timeout: 3000, polling: 'raf' }).then(() => true).catch(() => false);
        await c.page.setViewportSize(rot.viewport); await sleep(400);
        const asking2 = await c.page.waitForFunction(() => { const w = OT.debug.world; return w.phase === 'ask' && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout: 4000 }).then(() => true).catch(() => false);
        const au3 = await sceneAudit(c.page);
        check(`${tag}: rotated mid-bounce (${inB ? 'bounce' : 'missed the bounce'}) → phase ask again, all on screen`, inB && asking2 && au3.length === 0, { inB, asking2, au3, ws: await wstate(c.page) });
        await c.page.waitForFunction(() => !OT.debug.world._locked(), null, { timeout: 4000 }).catch(() => {}); await sleep(200); await clearEv(c.page);
        const rr = (await piecesInfo(c.page)).find(i => i.right);
        if (rr) { await tapAt(c, rr, 60); check(`${tag}: a tap on the right block stacks after the mid-bounce rotation`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page)); }
      }
    }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Every text string (EN + VI) and the title/settings DOM: no cake- or reef-era words. */
async function gWords(check) {
  const c = await open(DEV.iphoneP, 'mute=1');
  for (const lang of ['en', 'vi']) {
    const bad = await c.page.evaluate(lang => OT.I18N.keys(lang).map(k => [k, OT.I18N.raw(lang, k)]).filter(([, v]) => v != null).map(([k, v]) => [k, Array.isArray(v) ? v.join(' | ') : typeof v === 'object' ? JSON.stringify(v) : String(v)]), lang);
    const hits = bad.filter(([, v]) => oldWord(v));
    check(`words: no cake/reef/farm/hoist/crate/bee words in any ${lang} string (${bad.length} keys)`, hits.length === 0, hits.slice(0, 8));
    if (lang === 'vi') await tapEl(c, '.title-screen [data-lang="vi"]');
    const dom = await c.page.evaluate(() => document.body.innerText + ' ' + document.title);
    check(`words: page text (${lang}) has no cake/reef/farm-era words`, !oldWord(dom), [].concat(dom.match(OLD_RE_SRC) || [], dom.match(FARM_RE) || []).slice(0, 5));
  }
  check('words: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}
const OLD_RE_SRC = OLD_RE;

async function pool(items, n, fn) {
  const q = items.slice(); const ws = [];
  for (let i = 0; i < Math.min(n, q.length); i++) ws.push((async () => { while (q.length) await fn(q.shift()); })());
  await Promise.all(ws);
}

/* THE PALM SEESAW (DESIGN §2 / §5.2, MECHANICS §seesaw): a real tap on the right block → it hops onto the pad (pad), a coconut
 * drops from the palm (cocoFall) onto the coconut end (thunk), the plank snaps over and the block flies a solved ballistic arc
 * with one somersault (launch) onto dropPoint() → land {sand} → stack. The coconut bounces away from the tower, fades, a new
 * one grows (cocoGrow); the plank settles back to its rest tilt. A wrong block is launched too and comes home. The "seesaw"
 * line is spoken at most once a session. Rotation mid-send (hop / pad / flight) still finishes cleanly.
 * Then the SUPER HOP: crouch → air → land, Mimo rises, grabs the mango in the air beside (never over) the tower, munches. */
/* State of the seesaw + coconut: problems (insane numbers, stale piece, coconut visible over a resting block, off screen). */
const seesawSane = (page, idle) => page.evaluate(idle => {
  const w = OT.debug.world, Ss = w.seesaw, L = w.layout, S = L.seesaw, c = w.cfg, out = [];
  if (!Ss || !S || !L.palm) return ['no w.seesaw / layout.seesaw / layout.palm'];
  if ('hoist' in w && w.hoist) out.push('w.hoist still exists');
  if (!isFinite(Ss.rot) || Ss.rot < c.plankMin - 0.01 || Ss.rot > c.plankMax + 0.01) out.push('plank rot ' + Ss.rot);
  if (Ss.pieceId != null) { const p = w.pieceById(Ss.pieceId); if (!p || p.state !== 'lift' || !p.see) out.push('seesaw.pieceId ' + Ss.pieceId + ' but piece ' + (p ? p.state : 'gone')); }
  const lifted = w.pieces.filter(p => p.state === 'lift');
  if (lifted.length > 1) out.push(lifted.length + ' blocks on the seesaw');
  if (lifted.length === 1 && Ss.pieceId !== lifted[0].id) out.push('lifted piece ' + lifted[0].id + ' not on the seesaw (' + Ss.pieceId + ')');
  Ss.crown.forEach((k, j) => { if (!(k.grow >= 0 && k.grow <= 1)) out.push('crown ' + j + ' grow ' + k.grow); });
  const sp = OT.debug.toScreen(S.x, S.y), pad = OT.debug.toScreen(S.padX, S.padY);
  for (const [n, q] of [['pivot', sp], ['pad', pad]]) if (!(q.x >= 0 && q.x <= innerWidth && q.y >= 0 && q.y <= innerHeight)) out.push(n + ' off screen ' + JSON.stringify(q));
  const K = Ss.coco;
  if (K && K.state !== 'gone') {
    if (![K.x, K.y, K.vx, K.vy, K.a].every(isFinite)) out.push('coconut NaN');
    const q = OT.debug.toScreen(K.x, K.y);
    if (K.a > 0.05 && (q.x < -40 || q.y < -40 || q.y > innerHeight + 40)) out.push('coconut visible off screen (left/top/bottom) ' + JSON.stringify(q));   // (portrait: it rolls off the RIGHT edge by design)
    if (K.a > 0.3 && K.state !== 'fall') for (const p of w.pieces) if (p.state === 'rest' && Math.abs(K.x - p.x) < p.bw / 2 + K.r * 0.5 && Math.abs(K.y - p.y) < p.bh / 2 + K.r * 0.5) out.push(`coconut (${K.state}, a ${K.a.toFixed(2)}) over resting block ${p.id}`);
  }
  if (idle) {
    if (Ss.pieceId != null) out.push('idle: pieceId ' + Ss.pieceId);
    if (K && K.state !== 'gone' && K.a > 0.05) out.push('idle: coconut still visible (' + K.state + ')');
    if (Math.abs(Ss.rot - c.seesawTilt) > 0.03) out.push('idle: plank not at rest ' + Ss.rot.toFixed(3));
    if (Ss.crown.some(k => k.grow < 0.999 && !k.growing)) out.push('idle: crown not regrowing ' + JSON.stringify(Ss.crown));
  }
  return out;
}, !!idle);
const startSeesawRec = page => page.evaluate(() => {
  window.__sr = []; window.__srOn = true;
  const loop = () => {
    if (!window.__srOn) return;
    const w = OT.debug.world, Ss = w.seesaw, L = w.layout;
    let J = null; try { J = typeof w.mimoJump === 'function' ? w.mimoJump() : null; } catch (e) { J = null; }
    const p = Ss && Ss.pieceId != null ? w.pieceById(Ss.pieceId) : null, K = Ss && Ss.coco;
    let over = null;
    if (K && K.state !== 'gone' && K.state !== 'fall' && K.a > 0.3) for (const q of w.pieces) if (q.state === 'rest' && Math.abs(K.x - q.x) < q.bw / 2 + K.r * 0.5 && Math.abs(K.y - q.y) < q.bh / 2 + K.r * 0.5) over = q.id;
    window.__sr.push({ t: w.time, ph: Ss && Ss.phase, rot: Ss && Ss.rot, pid: Ss ? Ss.pieceId : undefined, pst: p && p.state, sph: p && p.see && p.see.phase, prot: p ? p.rot || 0 : 0,
      kx: K && K.state !== 'gone' ? K.x : null, ky: K && K.state !== 'gone' ? K.y : null, ka: K ? K.a : 0, kst: K && K.state, over, wph: w.phase,
      jst: J && J.state, jdx: J ? J.dx || 0 : 0, jdy: J ? J.dy || 0 : 0, gs: w.goal && w.goal.state, mx: L.mimo && L.mimo.x, tx: L.tower && L.tower.x, LW: L.LW, ev: window.__ev.length });
    if (window.__sr.length > 5000) window.__sr.splice(0, 1000);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
const stopSeesawRec = page => page.evaluate(() => { window.__srOn = false; return window.__sr; });
const towerDoneSeen = page => page.evaluate(() => window.__ev.some(e => e.type === 'towerDone'));
const waitIdleSeesaw = (page, timeout = 5000) => page.waitForFunction(() => { const S = OT.debug.world.seesaw; return S && S.phase == null && S.pieceId == null && (!S.coco || S.coco.state === 'gone') && S.crown.every(k => k.grow >= 1); }, null, { timeout }).then(() => true).catch(() => false);
const ROT_OF = d => d === DEV.iphoneP ? DEV.iphoneL : d === DEV.iphoneL ? DEV.iphoneP : d === DEV.ipadP ? DEV.ipadL : DEV.ipadP;
async function gSeesaw(check) {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    const tag = `seesaw/${d.name}`;
    // the default first tower is a 1-block warm-up: this group needs a 3-block tower (right, wrong, rotation, hop)
    await c.page.evaluate(() => { OT.debug.world.cfg.blocksByRound = [3, 3, 4, 4]; });
    await begin(c); await sleep(800);
    const geo = await c.page.evaluate(() => { const w = OT.debug.world, L = w.layout; return { seesaw: !!L.seesaw, palm: !!L.palm, beam: 'beam' in L, hoist: 'hoist' in w && !!w.hoist, pose: !!(w.seesawPose && w.seesawPose()), palmPose: !!(w.palmPose && w.palmPose()), ph: w.seesaw && w.seesaw.phase }; });
    check(`${tag}: layout.seesaw + layout.palm, w.seesaw / seesawPose() / palmPose(); no beam / hoist`, geo.seesaw && geo.palm && geo.pose && geo.palmPose && !geo.beam && !geo.hoist, geo);
    const s0 = await seesawSane(c.page, true);
    check(`${tag}: idle seesaw at the start: empty, at rest tilt, crown full, on screen`, s0.length === 0, s0);
    // --- right block: the full send
    await clearEv(c.page);
    const n0 = await towerN(c.page), v0 = await vlen(c.page);
    const r = (await piecesInfo(c.page)).find(i => i.right), o = (await piecesInfo(c.page)).find(i => !i.right);
    const drop0 = await c.page.evaluate(() => OT.debug.world.dropPoint());
    await startSeesawRec(c.page);
    await tapAt(c, r, 70);
    // a tap on ANOTHER block during the send is ignored (locked)
    await sleep(150);
    const dl0 = await c.page.evaluate(() => window.__downLog.length);
    if (o) await tapAt(c, o, 50);
    const midDowns = await c.page.evaluate(n => window.__downLog.slice(n), dl0);
    await sleep(250); await shot(c, 'seesaw-pad');
    const ok = await waitEv(c.page, 'stack', 5000);
    await sleep(400);
    const midSane = await seesawSane(c.page);
    const idle = await waitIdleSeesaw(c.page, 5000);
    await sleep(100);
    const rec = await stopSeesawRec(c.page);
    const ev = await c.page.evaluate(() => window.__ev.map(e => ({ t: e.type, wt: e.wt, x: e.x, y: e.y, sand: e.sand, id: e.pieceId, T: e.T, tx: e.tx, ty: e.ty, via: e.via, impact: e.impact, spot: e.spot })));
    const types = ev.map(e => e.t).filter(t => ['tapPiece', 'drop', 'pad', 'cocoFall', 'thunk', 'launch', 'land', 'stack'].includes(t));
    check(`${tag}: tap → tapPiece > drop(tap) > pad > cocoFall > thunk > launch > land > stack (each once)`, ok && types.join() === 'tapPiece,drop,pad,cocoFall,thunk,launch,land,stack' && (ev.find(e => e.t === 'drop') || {}).via === 'tap', types);
    check(`${tag}: never emits hook / creak / hookOpen`, !ev.some(e => ['hook', 'creak', 'hookOpen'].includes(e.t)), ev.map(e => e.t));
    check(`${tag}: a tap on another block during the send is ignored (locked / null), no 2nd send`, (!o || midDowns.every(x => x.r == null || x.r === 'locked')) && ev.filter(e => e.t === 'pad').length === 1 && ev.filter(e => e.t === 'tapPiece').length === 1, midDowns);
    const phases = [...new Set(rec.map(q => q.ph).filter(Boolean))], sph = [...new Set(rec.map(q => q.sph).filter(Boolean))];
    check(`${tag}: seesaw phases hop → drop → launch → settle and block phases hop → pad → ride → fly seen`, ['hop', 'drop', 'launch', 'settle'].every(p => phases.includes(p)) && ['hop', 'pad', 'fly'].every(p => sph.includes(p)), { phases, sph });
    const onSee = rec.filter(q => q.pid === r.id);
    check(`${tag}: while on the seesaw the block is state 'lift' and the seesaw carries it`, onSee.length > 5 && onSee.every(q => q.pst === 'lift'), onSee.slice(0, 3));
    const fly = rec.filter(q => q.sph === 'fly'), minRot = Math.min(0, ...fly.map(q => q.prot));
    check(`${tag}: one somersault in flight (rot reaches ≤ −4.5 rad)`, fly.length >= 2 && minRot <= -4.5, { frames: fly.length, minRot: +minRot.toFixed(2) });
    const tp = ev.find(e => e.t === 'tapPiece'), pd = ev.find(e => e.t === 'pad'), cf = ev.find(e => e.t === 'cocoFall'), th = ev.find(e => e.t === 'thunk'), la = ev.find(e => e.t === 'launch'), ld = ev.find(e => e.t === 'land'), st = ev.find(e => e.t === 'stack');
    check(`${tag}: hop 0.25–0.40 s, coconut fall 0.28–0.45 s, flight T 0.55–0.75 s`, pd && cf && th && la && pd.wt - tp.wt >= 0.25 && pd.wt - tp.wt <= 0.40 && th.wt - cf.wt >= 0.28 && th.wt - cf.wt <= 0.45 && la.T >= 0.549 && la.T <= 0.751, pd && th && la && { hop: +(pd.wt - tp.wt).toFixed(3), fall: +(th.wt - cf.wt).toFixed(3), T: la.T });
    check(`${tag}: the launch arc aims at dropPoint() (± 3 px)`, la && Math.abs(la.tx - drop0.x) <= 3 && Math.abs(la.ty - drop0.y) <= 3, { la, drop0 });
    check(`${tag}: whole send ≤ 1.7 s game time (tap → stack)`, tp && st && st.wt - tp.wt <= 1.7, tp && st && +(st.wt - tp.wt).toFixed(2));
    check(`${tag}: the landing is on sand (land.sand), block upright`, ld && ld.sand === true && Math.abs((await c.page.evaluate(id => { const b = OT.debug.world.tower.blocks.find(b => b.id === id); return b ? b.rot || 0 : 9; }, r.id))) < 0.2, ld);
    check(`${tag}: tower +1`, (await towerN(c.page)) === n0 + 1);
    const kr = rec.filter(q => q.kx != null && q.kst !== 'fall');
    const towerX = await c.page.evaluate(() => OT.debug.world.layout.tower.x);
    const away = kr.length >= 2 && Math.abs(kr[kr.length - 1].kx - towerX) > Math.abs(kr[0].kx - towerX);
    check(`${tag}: the coconut bounces / rolls AWAY from the tower, then fades (cocoGrow)`, away && ev.some(e => e.t === 'cocoGrow' && e.spot === cf.spot), { first: kr[0] && Math.round(kr[0].kx), last: kr.length && Math.round(kr[kr.length - 1].kx), towerX, grow: ev.filter(e => e.t === 'cocoGrow') });
    const over = rec.filter(q => q.over != null);
    check(`${tag}: the coconut is never drawn over a resting block`, over.length === 0, over.slice(0, 3).map(q => ({ kst: q.kst, ka: q.ka, over: q.over, wph: q.wph })));
    check(`${tag}: no insane seesaw state 0.4 s after the stack`, midSane.length === 0, midSane);
    check(`${tag}: afterwards the seesaw is idle again (empty, at rest, coconut gone, crown regrown) within 5 s`, idle, await c.page.evaluate(() => { const S = OT.debug.world.seesaw; return { ph: S.phase, pid: S.pieceId, rot: S.rot, coco: S.coco && { st: S.coco.state, a: S.coco.a, t: S.coco.t }, crown: S.crown }; }));
    const seeLines = await c.page.evaluate(() => [].concat(OT.I18N.raw('en', 'seesaw') || [], OT.I18N.raw('vi', 'seesaw') || []).map(String));
    // --- a wrong block: launched too, bonks off, comes home
    await waitAsk(c.page, 8000).catch(() => {}); await sleep(300);
    if ((await wstate(c.page)).phase === 'ask' && !(await towerDoneSeen(c.page))) {
      await clearEv(c.page);
      const wr = (await piecesInfo(c.page)).find(i => !i.right);
      if (wr) {
        await startSeesawRec(c.page);
        await tapAt(c, wr, 70);
        const gotW = await waitEv(c.page, 'wrong', 5000);
        const home = await waitRest(c.page, wr.id, 6000);
        const recW = await stopSeesawRec(c.page);
        const evw = await evTypes(c.page);
        const tw = await c.page.evaluate(() => window.__ev.filter(e => e.type === 'tapPiece' || e.type === 'wrong').map(e => e.wt));
        check(`${tag}: wrong block → pad > launch > wrong → back home ≤ 2.6 s, tower unchanged`, gotW && home && evw.indexOf('pad') >= 0 && evw.indexOf('launch') > evw.indexOf('pad') && evw.indexOf('wrong') > evw.indexOf('launch') && !evw.includes('stack') && (await towerN(c.page)) === n0 + 1, evw);
        const overW = recW.filter(q => q.over != null);
        check(`${tag}: wrong send: coconut never over a resting block`, overW.length === 0, overW.slice(0, 3));
        const sw = await seesawSane(c.page);
        check(`${tag}: wrong send: seesaw sane afterwards`, sw.length === 0, sw);
      }
    }
    const said = (await vsince(c.page, v0)).filter(l => seeLines.some(h => h && l.includes(h)));
    check(`${tag}: the "seesaw" line is spoken at most once in the session`, said.length <= 1, said);
    // --- finish the tower and watch the SUPER HOP
    await c.page.waitForFunction(() => !OT.debug.world._locked(), null, { timeout: 5000 }).catch(() => {});
    await startSeesawRec(c.page);
    for (let k = 0; k < 6 && !(await towerDoneSeen(c.page)); k++) {
      await waitAsk(c.page, 8000).catch(() => {});
      if (await towerDoneSeen(c.page)) break;
      const rr = (await piecesInfo(c.page)).find(i => i.right); if (!rr) break;
      await tapAt(c, rr, 60); await waitEv(c.page, 'stack', 5000); await sleep(150);
    }
    const gotGrab = await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'grabMango'), null, { timeout: 10000 }).then(() => true).catch(() => false);
    await sleep(150); await shot(c, 'superhop');
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'roundDone'), null, { timeout: 10000 }).catch(() => {});
    const hr = await stopSeesawRec(c.page);
    const jst = [...new Set(hr.map(q => q.jst).filter(Boolean))];
    const minDy = Math.min(0, ...hr.map(q => q.jdy));
    const grabEv = (await evOf(c.page, 'grabMango'))[0], gAt = grabEv ? hr.find(q => q.t >= grabEv.wt - 0.001) : null;
    check(`${tag}: super hop: mimoJump states crouch → air → land, Mimo rises ≥ 40 px`, gotGrab && ['crouch', 'air', 'land'].every(s => jst.includes(s)) && minDy <= -40, { jst, minDy, gotGrab });
    check(`${tag}: grabs the mango in the air (state air, goal held) beside the tower, never over a block`, gAt && gAt.jst === 'air' && gAt.gs === 'held' && gAt.mx + gAt.jdx <= gAt.tx - gAt.LW * 0.5, gAt);
    check(`${tag}: munch after landing`, (await evTypes(c.page)).includes('munch'), await evTypes(c.page));
    const ds = await doneSeq(c.page);
    check(`${tag}: done sequence in order`, ds.towers >= 1 && ds.out.length === 0, ds);
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
  // --- rotation mid-send, in each phase (right and wrong): nothing stuck, everything inside, the seesaw reset
  const cases = [];
  for (const d of [DEV.iphoneP, DEV.ipadL, DEV.iphoneL]) for (const [kind, at] of [['right', 'hop'], ['right', 'pad'], ['right', 'fly'], ['wrong', 'pad'], ['wrong', 'fly']]) cases.push([d, kind, at]);
  for (const [d, kind, at] of cases) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    const b = ROT_OF(d), tag = `seesaw-rotate/${d.name}→${b.name} ${kind} in ${at}`;
    await c.page.evaluate(() => { OT.debug.world.cfg.blocksByRound = [3, 3, 4, 4]; });
    await begin(c); await sleep(300);
    await clearEv(c.page);
    const p = (await piecesInfo(c.page)).find(i => kind === 'right' ? i.right : !i.right), n0 = await towerN(c.page);
    await tapAt(c, p, 50);
    const got = await c.page.waitForFunction(([id, at]) => { const q = OT.debug.world.pieceById(id); return q && q.see && q.see.phase === at; }, [p.id, at], { timeout: 3000, polling: 'raf' }).then(() => true).catch(() => false);
    await c.page.setViewportSize(b.viewport);
    await c.page.waitForFunction(land => (OT.debug.world.layout.W > OT.debug.world.layout.H) === land, b.viewport.width > b.viewport.height, { timeout: 3000, polling: 'raf' }).catch(() => {});
    const sane1 = await seesawSane(c.page);
    let ok;
    if (kind === 'right') ok = await waitEv(c.page, 'stack', 3000); else ok = (await waitEv(c.page, 'wrong', 3000)) && await waitRest(c.page, p.id, 5000);
    const back = await c.page.waitForFunction(() => { const w = OT.debug.world; return w.phase === 'ask' && !w._locked() && w.pieces.filter(p => p.askIdx === w.ask).every(p => p.state === 'rest'); }, null, { timeout: 6000 }).then(() => true).catch(() => false);
    const au = await sceneAudit(c.page), sane2 = await seesawSane(c.page, true), n1 = await towerN(c.page);
    check(`${tag}: caught in phase (${got}) → ${kind === 'right' ? 'stacks (tower +1)' : 'wrong + home (tower same)'}, back to ask, seesaw idle + sane, all on screen`,
      got && ok && back && au.length === 0 && sane1.length === 0 && sane2.length === 0 && n1 === n0 + (kind === 'right' ? 1 : 0), { got, ok, back, au, sane1, sane2, n0, n1, ev: await evTypes(c.page) });
    await shot({ page: c.page, dev: b }, `seesaw-rotate-${kind}-${at}`);
    await clearEv(c.page);
    const rr = (await piecesInfo(c.page)).find(i => i.right);
    if (rr && back) { await tapAt(c, rr, 60); check(`${tag}: the next tap on the new layout sends and stacks`, await waitEv(c.page, 'stack', 4000), await evTypes(c.page)); }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* DESIGN §5.2 / MECHANICS "tap vs drag": a block LIFTED and let go beside the tower (outside the drop zone, ≥ 0.6·LH above its
 * slot, above the ground) is sent with the seesaw (drop via 'beside' → pad → launch → stack); let go low near its slot → quiet miss. */
async function gBeside(check) {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=21&age=4');
    const tag = `beside/${d.name}`;
    await begin(c); await sleep(300);
    const r = (await piecesInfo(c.page)).find(i => i.right);
    const tgt = await c.page.evaluate(id => {
      const w = OT.debug.world, L = w.layout, D = L.drop, p = w.pieceById(id), LW = L.LW, LH = L.LH;
      const y = Math.max(L.ins.top + LH, Math.min(p.homeY - 1.6 * LH, L.groundY - 1.2 * LH));
      for (const x of [D.x1 + 0.7 * LW, D.x0 - 0.7 * LW, D.x1 + 0.55 * LW]) {
        if (x - LW / 2 < 4 || x + LW / 2 > L.W - 4) continue;
        const s = OT.debug.toScreen(x, y), e = document.elementFromPoint(s.x, s.y);
        if (e && e.id === 'game' && !(w._hit(x, y) === 'mimo')) return { x: s.x, y: s.y, lx: Math.round(x), ly: Math.round(y), D: [Math.round(D.x0), Math.round(D.x1), Math.round(D.y1)] };
      }
      return null;
    }, r.id);
    check(`${tag}: found a point beside the tower, above the ground, on the canvas`, !!tgt, tgt);
    if (tgt) {
      await clearEv(c.page);
      const n0 = await towerN(c.page);
      await drag(c, r, tgt, { steps: 14, dt: 18 });
      const st = await waitEv(c.page, 'stack', 5000);
      const ev = await c.page.evaluate(() => window.__ev.filter(e => ['grab', 'drop', 'pad', 'launch', 'land', 'stack', 'miss', 'wrong'].includes(e.type)).map(e => e.type + (e.via ? '/' + e.via : '')));
      check(`${tag}: lifted + let go beside the tower → drop/beside > pad > launch > land > stack`, st && ev.join() === 'grab,drop/beside,pad,launch,land,stack' && (await towerN(c.page)) === n0 + 1, { ev, tgt });
      await waitAsk(c.page, 8000).catch(() => {});
      const sn = await seesawSane(c.page);
      check(`${tag}: seesaw sane after a beside-send`, sn.length === 0, sn);
    }
    // low release near its own slot (lifted < 0.6·LH, sideways) → a quiet miss
    if ((await wstate(c.page)).phase === 'ask') {
      await sleep(300); await clearEv(c.page);
      const p2 = (await piecesInfo(c.page)).find(i => i.right);
      const low = await c.page.evaluate(id => { const w = OT.debug.world, L = w.layout, p = w.pieceById(id); const x = p.homeX + (p.homeX > L.drop.x1 ? 0.45 : -0.45) * L.LW, y = p.homeY - 0.3 * L.LH; return OT.debug.toScreen(x, y); }, p2.id);
      const n0 = await towerN(c.page), s0 = await wstate(c.page);
      await drag(c, p2, low, { steps: 8 });
      await waitEv(c.page, 'miss', 3000);
      const home = await waitRest(c.page, p2.id, 5000);
      const ev = await evTypes(c.page), s1 = await wstate(c.page);
      check(`${tag}: let go low near its slot → quiet miss, home, no seesaw, not a mistake`, ev.includes('miss') && !ev.includes('drop') && !ev.includes('pad') && home && (await towerN(c.page)) === n0 && s1.misses === s0.misses, { ev, s0: s0.misses, s1: s1.misses });
    }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Animals chapter: asked by name and (age ≥ 4) by SOUND ("Who says hee-haw?"); the answer block is the animal that makes that
 * sound; the stacked animal says hello (OT.Audio.animal); prompts spoken in the session language. */
async function gAnimals(check) {
  for (const [d, age, lang] of [[DEV.iphoneP, 4, 'en'], [DEV.ipadL, 5, 'vi'], [DEV.iphoneL, 3, 'en']]) {   // (animals is a topic for ages 3–5 only)
    let c = null, idx = -1, seed = 0;
    for (const s of [7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
      c = await open(d, `mute=1&seed=${s}&age=${age}&lang=${lang}`);
      await startGame(c, 1);
      await c.page.waitForFunction(() => OT.debug.world.levels && OT.debug.world.levels.length, null, { timeout: 8000 });
      idx = await c.page.evaluate(() => OT.debug.world.levels.indexOf('animals'));
      seed = s;
      if (idx >= 0) break;
      await c.close();
    }
    const tag = `animals/${d.name} age${age} ${lang}`;
    check(`${tag}: found a session with an animals chapter (seed ${seed})`, idx >= 0);
    if (idx < 0) continue;
    await c.page.evaluate(() => { window.__anim = []; const A = OT.Audio, o = A.animal; A.animal = function (n) { window.__anim.push(n); return o.apply(this, arguments); }; });
    await c.page.evaluate(i => { window.__ev = []; window.__vl = []; OT.debug.gotoLevel(i); OT.debug.setBot(true, 1); OT.debug.setSpeed(6); }, idx);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'talk' || e.type === 'levelDone'), null, { timeout: 120000, polling: 250 }).catch(() => {});
    await c.page.evaluate(() => { OT.debug.setBot(false); OT.debug.setSpeed(1); });
    await sleep(600);
    const res = await c.page.evaluate(lang => {
      const E = window.__ev, out = { asks: 0, byName: 0, bySound: 0, bad: [], stacks: 0, animalStacks: 0, unspoken: [] };
      let last = null;
      const variants = (key, params) => { const s = new Set(); for (let i = 0; i < 48; i++) s.add(OT.I18N.t(lang, key, Object.assign({ child: '' }, params || {}), () => (i + 0.5) / 48)); return s; };
      for (const e of E) {
        if (e.type === 'ask') {
          last = e; out.asks++;
          if (e.promptKey === 'p.sound') { out.bySound++; if (!e.params || OT.ANIMAL_SOUND[e.params.animal] !== e.params.sound) out.bad.push({ k: e.promptKey, p: e.params }); }
          else if (e.promptKey === 'p.animals') out.byName++;
          else out.bad.push({ k: e.promptKey });
          const V = variants(e.promptKey, e.params);
          if (!window.__vl.slice(e.vl, e.vl + 40).some(l => l.lang === lang && (V.has(l.text) || [...V].some(v => l.text.endsWith(' ' + v))))) out.unspoken.push(e.promptKey);
        } else if (e.type === 'stack') {
          out.stacks++;
          if (e.bAnimal) out.animalStacks++;
          if (last && last.params && last.params.animal && e.bAnimal !== last.params.animal) out.bad.push({ stacked: e.bAnimal, asked: last.params });
        }
      }
      out.sounds = window.__anim.slice(); out.lv = OT.debug.world.level;
      return out;
    }, lang);
    check(`${tag}: every ask is p.animals / p.sound, clue matches the animal, stacked block = asked animal`, res.asks >= 3 && res.bad.length === 0, res);
    if (age >= 4) check(`${tag}: some asks are by sound (p.sound)`, res.bySound >= 1, res);
    check(`${tag}: every animal prompt is spoken in ${lang}`, res.unspoken.length === 0, res.unspoken);
    check(`${tag}: each stacked animal says hello (OT.Audio.animal called per stack)`, res.animalStacks === res.stacks && res.sounds.length >= res.stacks, { stacks: res.stacks, animalStacks: res.animalStacks, sounds: res.sounds });
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Functional QA P1-1: a SLOW tap (finger still, held 0.45 / 0.9 s) on the right block sends it with the seesaw — never a miss. */
async function gSlowTap(check) {
  for (const d of [DEV.iphoneP, DEV.ipadL]) for (const ms of [450, 900]) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    const tag = `slowtap/${d.name} ${ms} ms`;
    await begin(c); await sleep(300);
    await clearEv(c.page);
    const r = (await piecesInfo(c.page)).find(i => i.right);
    await tapAt(c, r, ms);
    const st = await waitEv(c.page, 'stack', 5000);
    const ev = await evTypes(c.page);
    check(`${tag}: still press → tapPiece + drop (tap) → stack, no miss`, st && ev.includes('tapPiece') && ev.includes('grab') && !ev.includes('miss') && (await evOf(c.page, 'drop')).some(e => e.via === 'tap'), ev);
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Visual QA P2-3: the finale hens are gone (cleared on 'deal') before the next round's crates can be tapped; they are drawn
 * behind the crates. A bot plays 3 towers at speed 1. */
async function gHens(check) {
  for (const d of [DEV.iphoneL, DEV.iphoneP]) {
    const c = await open(d, 'mute=1&seed=41&age=4');
    const tag = `hens/${d.name}`;
    await c.page.evaluate(() => {
      window.__hen = { seen: 0, bad: [] };
      const R = OT.debug.render(), fx0 = R._fx.bind(R);
      R._fx = function (dt) {
        const w = OT.debug.world, hens = this.fx.filter(f => f.k === 'hen' && f.t >= 0).length;
        if (hens) window.__hen.seen++;
        if (hens && w.state === 'round' && (w.phase === 'ask' || (w.phase === 'deal' && w.pieces.some(p => p.askIdx === w.ask))))
          window.__hen.bad.push({ phase: w.phase, round: w.round, ask: w.ask });
        return fx0(dt);
      };
    });
    await c.page.evaluate(() => { OT.debug.setBot(true, 1); OT.debug.setSpeed(2); OT.debug.startGame(); });
    await c.page.waitForFunction(() => window.__ev.filter(e => e.type === 'roundDone').length >= 3 || OT.debug.world.state === 'talk', null, { timeout: 120000, polling: 250 }).catch(() => {});
    await c.page.waitForFunction(() => OT.debug.world.state !== 'round' || OT.debug.world.phase === 'ask', null, { timeout: 15000, polling: 100 }).catch(() => {});
    await sleep(500);
    const h = await c.page.evaluate(() => window.__hen);
    check(`${tag}: the baby camel came out at the finale`, h.seen > 0, h);
    check(`${tag}: no baby camel on screen once the next round's blocks are dealt`, h.bad.length === 0, h.bad.slice(0, 5));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Functional QA P3-3: Talk time — a wrong answer, then a tap on the glowing right one → talkRetry ("Yes!"), no extra star. */
async function gTalkRetry(check) {
  for (const [d, lang] of [[DEV.iphoneL, 'en'], [DEV.ipadP, 'vi']]) {
    const c = await open(d, `mute=1&seed=71&age=4&lang=${lang}`);
    const tag = `talkretry/${d.name} ${lang}`;
    await startGame(c, 2);
    await toTalk(c);
    const tk = await c.page.evaluate(() => { const t = OT.debug.world.talk; return { answerId: t.answerId, ids: t.choices.map(c => c.id) }; });
    const s0 = await c.page.evaluate(() => OT.debug.world.stars);
    await clearEv(c.page);
    await tapEl(c, `#talkChoices button[data-id="${tk.ids.find(i => i !== tk.answerId)}"]`); await sleep(300);
    const tr = await evOf(c.page, 'talkResult');
    const glow = await c.page.evaluate(id => document.querySelector(`#talkChoices button[data-id="${id}"]`).className, tk.answerId);
    check(`${tag}: wrong answer → talkResult wrong, the right one glows`, tr.length === 1 && tr[0].correct === false && /glow/.test(glow), { tr, glow });
    const n0 = await vlen(c.page);
    await tapEl(c, `#talkChoices button[data-id="${tk.answerId}"]`); await sleep(300);
    const rr = await evOf(c.page, 'talkRetry'), lines = await vsince(c.page, n0);
    const yes = await c.page.evaluate(l => [].concat(OT.I18N.raw(l, 'talk.yes')), lang);
    check(`${tag}: tap on the glowing right one → talkRetry + "Yes!" line, no star`, rr.length === 1 && lines.some(l => yes.includes(l)) && (await c.page.evaluate(() => OT.debug.world.stars)) === s0, { rr, lines, yes });
    await setSpeed(c.page, 3);
    const nx = await c.page.waitForFunction(() => OT.debug.world.level === 1 && OT.debug.mode === 'play', null, { timeout: 15000 }).then(() => true).catch(() => false);
    check(`${tag}: the next chapter starts`, nx, await wstate(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

const GROUPS = { boot: gBoot, lang: gLang, gate: gGate, settings: gSettings, flags: gFlags, volume: gVolume, drag: gDrag, wrong: gWrong,
  miss: gMiss, tap: gTap, poke: gPoke, multi: gMulti, talk: gTalk, pause: gPause, visibility: gVisibility, rotate: gRotate,
  idle: gIdle, countup: gCountUp, bot: gBot, done: gDone, layout: gLayout, bird: gBird, tapx: gTapX, words: gWords, seesaw: gSeesaw, beside: gBeside, animals: gAnimals,
  slowtap: gSlowTap, hens: gHens, talkretry: gTalkRetry };

(async () => {
  const bad = ONLY.filter(g => !GROUPS[g]);
  if (bad.length) { console.error('unknown group(s): ' + bad.join(', ') + '\nknown: ' + Object.keys(GROUPS).join(' ')); process.exit(2); }
  srv = await serve(process.env.JT_GAME_ROOT || undefined);
  browser = await chromium.launch();
  const T0 = Date.now();
  // heavy groups first so the pool finishes evenly
  const order = ['bot', 'layout', 'rotate', 'seesaw', 'countup', 'done', 'talk'];
  const names = Object.keys(GROUPS).filter(g => !ONLY.length || ONLY.includes(g)).sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)));
  const time = {};
  await pool(names, JOBS, async g => {
    const log = [], check = checker(g, log), t0 = Date.now();
    try { await GROUPS[g](check); } catch (e) { check(`${g}: group ran without exception`, false, String(e && e.stack || e).slice(0, 600)); }
    time[g] = (Date.now() - t0) / 1000;
    console.log(`--- ${g} (${time[g].toFixed(0)} s)\n` + log.join('\n'));
  });
  await browser.close(); srv.close();
  const fails = results.filter(r => !r.ok);
  const byG = {};
  results.forEach(r => { byG[r.group] = byG[r.group] || { pass: 0, fail: 0 }; byG[r.group][r.ok ? 'pass' : 'fail']++; });
  console.log('\n=== summary');
  for (const g of Object.keys(GROUPS)) if (byG[g]) console.log(`${g.padEnd(11)} ${String(byG[g].pass).padStart(3)} pass ${String(byG[g].fail).padStart(3)} fail  ${String(Math.round(time[g] || 0)).padStart(4)} s`);
  console.log(`TOTAL ${results.length - fails.length} pass, ${fails.length} fail, ${((Date.now() - T0) / 1000).toFixed(0)} s`);
  if (fails.length) { console.log('\n=== failures'); fails.forEach(f => console.log(`[${f.group}] ${f.name}  -- ${(typeof f.info === 'string' ? f.info : JSON.stringify(f.info)).slice(0, 500)}`)); }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  process.exit(fails.length ? 1 : 0);
})();
