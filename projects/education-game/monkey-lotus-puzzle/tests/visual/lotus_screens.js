// Visual QA (report-only) for Tibu's Lotus Pond Puzzle (DESIGN §E): every screen × 4 viewports × EN/VI with notch insets.
//   node tests/visual/lotus_screens.js [--only=ip-p,pad-l] [--langs=en,vi] [--parts=main,topics,enter,surprise,finale]
//   -> tests/out/visual/lotus/<vp>-<lang>-<screen>.png + geo.json (layout boxes, overlap checks)
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'lotus'); fs.mkdirSync(OUT, { recursive: true });
const arg = (k, d) => { const a = process.argv.find(s => s.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
// [w, h, dpr, sa-top, sa-right, sa-bottom, sa-left]
const ALL = { 'ip-p': [393, 852, 3, 59, 0, 34, 0], 'ip-l': [852, 393, 3, 0, 59, 21, 59], 'pad-p': [820, 1180, 2, 24, 0, 20, 0], 'pad-l': [1180, 820, 2, 24, 0, 20, 0] };
const ONLY = arg('only', Object.keys(ALL).join(',')).split(','), LANGS = arg('langs', 'en,vi').split(','), PARTS = arg('parts', 'main,topics,enter,surprise,finale').split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const GEO = path.join(OUT, 'geo.json'); const geo = fs.existsSync(GEO) ? JSON.parse(fs.readFileSync(GEO, 'utf8')) : {};   // merged across runs

async function open(b, dev, lang, q) {
  const d = ALL[dev];
  const ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: d[2], isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page._errs = [];
  page.on('pageerror', e => page._errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page._errs.push('console: ' + m.text()); });
  await page.goto(page._url = (srv.url + `?mute=1&novoice=1&seed=7&lang=${lang}` + (q || '')));
  await page.waitForFunction(() => window.LP && LP.debug && LP.debug.mode === 'title', null, { timeout: 30000 });
  await page.addStyleTag({ content: `:root{--sa-t:${d[3]}px!important;--sa-r:${d[4]}px!important;--sa-b:${d[5]}px!important;--sa-l:${d[6]}px!important}` });
  await page.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(600);
  return { ctx, page };
}
const shot = (page, name, clip) => page.screenshot({ path: path.join(OUT, name + '.png'), clip });
const waitPlay = page => page.waitForFunction(() => LP.debug.world.interactive && LP.debug.answer(), null, { timeout: 40000 });
async function level(page, lv, topic) {
  await page.evaluate(([lv, topic]) => {
    const w = LP.debug.world; if (topic) w.levels[lv] = topic; LP.debug.setSpeed(3); w.startLevel(lv);
    w._chickNext = -1; w._bubbleNext = -1; w.chick = null; w.bubbles = []; w.surprise = null;
    LP.debug.weather.setWeather(lv % 4, { instant: true });
  }, [lv, topic || null]);
  await waitPlay(page);
  await page.evaluate(() => { LP.debug.setSpeed(1); const w = LP.debug.world; w._chickNext = -1; w._bubbleNext = -1; });
  await sleep(1400);
}
// collect boxes in CSS px: tibu, board, leaves, pieces, bubble DOM, HUD DOM, overlaps
async function boxes(page) {
  return page.evaluate(() => {
    const D = LP.debug, w = D.world, L = w.layout, v = D.view(), s = v.s;
    const bx = b => ({ x: Math.round(v.left + b.x * s), y: Math.round(v.top + b.y * s), w: Math.round(b.w * s), h: Math.round(b.h * s) });
    const dom = id => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden') || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return r.width ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null; };
    const th = w.tibuHit ? w.tibuHit() : null;
    const tibu = L.tibu ? bx({ x: L.tibu.x - L.tibu.h * 0.45, y: L.tibu.y - L.tibu.h, w: L.tibu.h * 0.9, h: L.tibu.h }) : null;
    const board = bx({ x: L.board.x - L.frame, y: L.board.y - L.frame, w: L.board.w + 2 * L.frame, h: L.board.h + 2 * L.frame });
    const pieces = (w.pieces || []).filter(p => p.state === 'rest').map(p => { const c = D.pieceScreen(p.id); return { id: p.id, thing: p.thing && (p.thing.color || p.thing.shape || p.thing.animal || p.thing.kind), x: Math.round(c.x), y: Math.round(c.y), r: Math.round(c.r), size: Math.round(p.size * s), top: Math.round(v.top + (p.y - p.size / 2) * s) }; });
    const leaves = (w.leaves || []).map(f => ({ x: Math.round(v.left + f.x * s), y: Math.round(v.top + f.y * s), w: Math.round(f.w * s) }));
    return { W: L.W, H: L.H, s: +s.toFixed(3), ins: L.ins, item: L.item, itemCss: Math.round(L.item * s), tibu, tibuHit: th, board, bubble: dom('bubble'), hud: dom('hud'), pause: dom('btnPause'),
      pieces, leaves, topic: w.topic, season: w.weather, groundY: Math.round(v.top + L.groundY * s), vw: innerWidth, vh: innerHeight };
  });
}
function overlaps(g) {
  const out = [], ov = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const pcs = g.pieces.map(p => ({ x: p.x - p.size / 2, y: p.y - p.size / 2, w: p.size, h: p.size, id: p.id }));
  for (const p of pcs) {
    if (ov(p, g.tibu)) out.push('piece ' + p.id + ' x tibu');
    if (ov(p, g.board)) out.push('piece ' + p.id + ' x board');
    if (ov(p, g.bubble)) out.push('piece ' + p.id + ' x bubble');
    if (ov(p, g.hud)) out.push('piece ' + p.id + ' x hud');
    if (p.x < 0 || p.y < 0 || p.x + p.w > g.vw || p.y + p.h > g.vh) out.push('piece ' + p.id + ' off-screen');
  }
  for (let i = 0; i < pcs.length; i++) for (let j = i + 1; j < pcs.length; j++) if (ov(pcs[i], pcs[j])) out.push('piece ' + pcs[i].id + ' x ' + pcs[j].id);
  if (ov(g.bubble, g.board)) out.push('bubble x board');
  if (ov(g.bubble, g.hud)) out.push('bubble x hud');
  if (ov(g.tibu, g.board)) out.push('tibu x board');
  if (ov(g.bubble, g.tibu)) out.push('bubble x tibu');
  return out;
}

async function mainPart(b, dev, lang) {
  const P = `${dev}-${lang}-`, { ctx, page } = await open(b, dev, lang, '&age=4'); const G = geo[P] = {};
  await shot(page, P + 'title');
  await page.evaluate(() => { LP.UI.refreshSettings && LP.UI.refreshSettings(); LP.UI.only('scrSettings'); }); await sleep(450);
  await shot(page, P + 'settings');
  await page.evaluate(() => { LP.UI.only('scrTitle'); LP.debug.startGame(); });
  // banner (intro) right after start
  await page.waitForFunction(() => LP.debug.world.state === 'intro' && LP.debug.world.stateTime > 0.5, null, { timeout: 10000 }).catch(() => {});
  await shot(page, P + 'banner');
  const topics = ['colors', 'shapes', 'count', 'animals'];
  for (let lv = 0; lv < 4; lv++) {
    await level(page, lv, topics[lv]);
    await shot(page, P + 'play-s' + lv);
    const g = await boxes(page); g.overlaps = overlaps(g); G['play-s' + lv] = g;
    if (lv === 0 || lv === 2 || lv === 3) {
      // drag: hold the answer piece half-way to its slot
      await page.evaluate(() => { const w = LP.debug.world, a = w.answer(), h = w.pieceHit(a.piece), d = w.slotDrop(a.slot); w.pointerDown(h.x, h.y); window._dragTo = [h.x + (d.x - h.x) * 0.55, h.y + (d.y - h.y) * 0.55]; });
      for (let k = 1; k <= 10; k++) { await page.evaluate(k => { const w = LP.debug.world, [x, y] = window._dragTo; const h0 = w.held && w.pieceById ? null : null; w.pointerMove(x - (10 - k) * 6, y + (10 - k) * 4); }, k); await sleep(40); }
      await sleep(250); await shot(page, P + 'drag-s' + lv);
      await page.evaluate(() => { const w = LP.debug.world; const p = w.answer(); w.pointerUp(-500, -500); }); await sleep(1800);
      // wrong: drop a non-answer piece onto the answer slot
      const wr = await page.evaluate(() => { const w = LP.debug.world, a = w.answer(); const o = w.pieces.find(p => p.state === 'rest' && p.id !== a.piece); if (!o) return false; const h = w.pieceHit(o.id), d = w.slotDrop(a.slot); w.pointerDown(h.x, h.y); w.pointerMove((h.x + d.x) / 2, (h.y + d.y) / 2); w.pointerMove(d.x, d.y); window._wd = d; return true; });
      if (wr) { await sleep(120); await page.evaluate(() => { const d = window._wd; LP.debug.world.pointerUp(d.x, d.y); }); await sleep(350); await shot(page, P + 'wrong-s' + lv); await sleep(1400); await shot(page, P + 'wrong-after-s' + lv); }
      await page.waitForFunction(() => LP.debug.world.interactive, null, { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => { const w = LP.debug.world; w._lastHintT = -1e9; w.hint(); }); await sleep(900);
      await shot(page, P + 'hint-s' + lv);
      await sleep(3000);
    }
  }
  // pause
  await page.evaluate(() => document.getElementById('btnPause').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await sleep(200);
  if (await page.evaluate(() => LP.debug.mode) !== 'paused') { await page.click('#btnPause').catch(() => {}); await sleep(300); }
  await shot(page, P + 'pause'); G.pauseMode = await page.evaluate(() => LP.debug.mode);
  await page.click('#btnResume').catch(() => {}); await sleep(400);
  // Talk time (winter chapter)
  await page.evaluate(() => { LP.debug.world._startTalk(); }); await sleep(500);
  await page.evaluate(() => { const m = document.getElementById('btnMic'); if (m) m.classList.remove('hidden'); }); await sleep(700);
  await shot(page, P + 'talk');
  G.talk = await page.evaluate(() => [...document.querySelectorAll('#talkChoices > *')].map(e => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), txt: e.textContent.trim().slice(0, 30), over: e.scrollWidth > e.clientWidth + 1 }; }));
  await page.evaluate(() => { const w = LP.debug.world; w.levels[3] = w.levels[3]; w.talk.glowAnswer = true; }); await sleep(600); await shot(page, P + 'talk-glow');
  await page.evaluate(() => { const w = LP.debug.world; w.level = 0; w.talkAnswer(w.talk.answer); }); await sleep(700);
  await shot(page, P + 'talk-right');
  await page.waitForFunction(() => LP.debug.world.state === 'levelDone', null, { timeout: 15000 }).catch(() => {});
  await sleep(500); await shot(page, P + 'chapterdone');
  await page.waitForFunction(() => LP.debug.world.state === 'intro', null, { timeout: 15000 }).catch(() => {});
  await sleep(700); await shot(page, P + 'chapter2-banner');
  G.errors = page._errs; await ctx.close();
}

async function finalePart(b, dev, lang) {
  const P = `${dev}-${lang}-`, { ctx, page } = await open(b, dev, lang, '&age=4');
  // headless rendering at dpr 3 runs ~2 fps: play chapters 1-3 + the chapter-4 rounds with the bot in a tight world loop
  // (no rendering), feeding events to the bot only; then hand the last Talk time to main so sessionDone flows normally.
  await page.evaluate(() => {
    LP.debug.startGame(); LP.debug.setSpeed(0.1);
    const w = LP.debug.world, bot = new LP.Bot(w, { skill: 1, seed: 7 });
    for (let i = 0; i < 30 * 60 * 12; i++) {
      if (w.level === 3 && w.state === 'talk') break;
      bot.step(1 / 30); w.update(1 / 30); const ev = w.drainEvents(); for (const e of ev) if (bot.onEvent) bot.onEvent(e);
    }
    LP.debug.weather.setWeather(3, { instant: true }); LP.debug.setBot(true, 1); LP.debug.setSpeed(4);
  });
  await page.waitForFunction(() => LP.debug.world.state === 'sessionDone' && LP.debug.world.bloom, null, { timeout: 120000, polling: 200 });
  await page.evaluate(() => LP.debug.setSpeed(1));
  await page.waitForFunction(() => LP.debug.world.bloom && LP.debug.world.bloom.t > 0.5, null, { timeout: 20000 });
  await shot(page, P + 'done-rise');
  await page.waitForFunction(() => LP.debug.world.bloom && LP.debug.world.bloom.open > 0.9, null, { timeout: 20000 }).catch(() => {});
  await sleep(800); await shot(page, P + 'done-open');
  await sleep(3000); await shot(page, P + 'done-late');
  geo[P + 'done'] = await page.evaluate(() => { const r = id => { const e = document.getElementById(id).getBoundingClientRect(); return { x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.width), h: Math.round(e.height) }; }; const w = LP.debug.world, D = LP.debug; const bl = w.bloom; return { title: r('doneTitle'), again: r('btnAgain'), home: r('btnDoneHome'), flowers: w.flowers.length, bloom: bl && Object.assign(D.toScreen(bl.x, bl.y), { size: Math.round(bl.size * D.view().s) }), text: document.getElementById('doneTitle').textContent }; });
  geo[P + 'done'].errors = page._errs; await ctx.close();
}

async function topicsPart(b, dev, lang) {
  const POOLS = { 3: ['colors', 'shapes', 'size', 'animals', 'count'], 4: ['colors', 'size', 'shapes', 'count', 'animals'], 5: ['colors', 'shapes', 'count', 'letters', 'animals'], 6: ['letters', 'lower', 'initial', 'add', 'count'], 7: ['count', 'initial', 'add', 'sub', 'oddeven'] };
  let k = 0;
  for (const age of [3, 4, 5, 6, 7]) {
    const { ctx, page } = await open(b, dev, lang, '&age=' + age);
    await page.evaluate(() => LP.debug.startGame());
    for (const t of POOLS[age]) {
      const lv = k++ % 4;
      await level(page, lv, t);
      const name = `${dev}-${lang}-topic-a${age}-${t}-s${lv}`;
      await shot(page, name);
      const g = await boxes(page); g.overlaps = overlaps(g); g.bubbleText = await page.evaluate(() => document.getElementById('bubbleText').textContent); geo[name] = g;
    }
    geo[`${dev}-${lang}-topics-a${age}-errors`] = page._errs; await ctx.close();
  }
}

async function enterPart(b, dev, lang) {
  const { ctx, page } = await open(b, dev, lang, '&age=4');
  await page.evaluate(() => LP.debug.startGame());
  for (const lv of [0, 3]) {
    await page.evaluate(lv => { const w = LP.debug.world; w.levels[lv] = 'colors'; LP.debug.setSpeed(1); w.startLevel(lv); LP.debug.weather.setWeather(lv, { instant: true }); }, lv);
    await page.waitForFunction(() => LP.debug.world.state === 'round', null, { timeout: 15000 });
    await page.evaluate(() => LP.debug.setSpeed(0.25));
    for (const t of [0.05, 0.12, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9, 1.2]) {
      await page.waitForFunction(t => { const w = LP.debug.world; return w.state === 'round' && w.stateTime >= t; }, t, { timeout: 20000, polling: 16 }).catch(() => {});
      await page.evaluate(() => LP.debug.setSpeed(0.1));
      await shot(page, `${dev}-${lang}-enter-s${lv}-t${t}`);
      geo[`${dev}-${lang}-enter-s${lv}-t${t}`] = await page.evaluate(() => (LP.debug.world.leaves || []).map(f => ({ unfurl: +f.unfurl.toFixed(2), sink: +(f.sink || 0).toFixed(2) })).concat((LP.debug.world.pieces || []).map(p => ({ id: p.id, st: p.state, pop: +(p.pop || 0).toFixed(2), ph: p.ch && p.ch.ph }))));
      await page.evaluate(() => LP.debug.setSpeed(0.25));
    }
    // round end: leftover leaves sink — finish round with bot
    await page.evaluate(() => { LP.debug.setSpeed(2); LP.debug.setBot(true, 1); });
    await page.waitForFunction(() => LP.debug.world.phase === 'turn' || LP.debug.world.state === 'roundDone', null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => { LP.debug.setBot(false); LP.debug.setSpeed(0.3); });
    for (const t of [0.2, 0.8, 1.6]) { await sleep(t * 1000 / 0.3 * 0.4); await shot(page, `${dev}-${lang}-out-s${lv}-${t}`); }
  }
  geo[`${dev}-${lang}-enter-errors`] = page._errs; await ctx.close();
}

async function surprisePart(b, dev, lang) {
  const { ctx, page } = await open(b, dev, lang, '&age=4');
  await page.evaluate(() => LP.debug.startGame());
  for (const lv of [0, 2, 3]) {
    await level(page, lv, 'colors');
    await page.evaluate(() => { const w = LP.debug.world; w.surprise = 'chick'; w._chickTimes = 0; w._chickNext = 0.05; });
    await page.waitForFunction(() => LP.debug.world.chick && LP.debug.world.chick.state === 'walk', null, { timeout: 10000 }).catch(() => {});
    await sleep(1200);
    const c = await page.evaluate(() => LP.debug.chickScreen());
    await shot(page, `${dev}-${lang}-frog-s${lv}`);
    if (c) {
      const cl = { x: Math.max(0, c.x - 110), y: Math.max(0, c.y - 130), width: 220, height: 200 };
      await shot(page, `${dev}-${lang}-frog-crop-s${lv}`, cl);
      await page.evaluate(() => { const w = LP.debug.world, h = w.chickHit(); w.pointerDown(h.x, h.y); w.pointerUp(h.x, h.y); }); await sleep(500);
      await shot(page, `${dev}-${lang}-frog-tap-s${lv}`, { x: Math.max(0, c.x - 110), y: Math.max(0, c.y - 200), width: 220, height: 270 });
    }
    geo[`${dev}-${lang}-frog-s${lv}`] = c;
    await sleep(2500);
    await page.evaluate(() => { const w = LP.debug.world; w.chick = null; w._chickNext = -1; w.surprise = 'bubbles'; w._bubbleWaves = 0; w._bubblesLeft = 0; w._bubbleNext = 0.05; });
    await page.waitForFunction(() => LP.debug.world.fish && LP.debug.world.fish.a > 0.9 && LP.debug.world.bubbles.length >= 2, null, { timeout: 10000 }).catch(() => {});
    await sleep(500);
    await shot(page, `${dev}-${lang}-koi-s${lv}`);
    const f = await page.evaluate(() => { const w = LP.debug.world; return w.fish ? LP.debug.toScreen(w.fish.x, w.fish.y) : null; });
    if (f) await shot(page, `${dev}-${lang}-koi-crop-s${lv}`, { x: Math.max(0, f.x - 120), y: Math.max(0, f.y - 160), width: 240, height: 230 });
    geo[`${dev}-${lang}-koi-s${lv}`] = f;
    // Tibu crop (scarf in winter)
    const t = await page.evaluate(() => { const L = LP.debug.world.layout, D = LP.debug, s = D.view().s; const p = D.toScreen(L.tibu.x - L.tibu.h * 0.6, L.tibu.y - L.tibu.h * 1.1); return { x: p.x, y: p.y, w: L.tibu.h * 1.2 * s, h: L.tibu.h * 1.15 * s }; });
    await shot(page, `${dev}-${lang}-tibu-s${lv}`, { x: Math.max(0, t.x), y: Math.max(0, t.y), width: t.w, height: t.h });
    await sleep(2000);
  }
  geo[`${dev}-${lang}-surprise-errors`] = page._errs; await ctx.close();
}

let srv;
(async () => {
  srv = await serve();
  for (const dev of ONLY) for (const lang of LANGS) {
    const t0 = Date.now(), b = await chromium.launch();   // one browser per device × language (a long run can crash the renderer)
    try {
      if (PARTS.includes('main')) await mainPart(b, dev, lang);
      if (PARTS.includes('surprise')) await surprisePart(b, dev, lang);
      if (PARTS.includes('enter') && lang === 'en') await enterPart(b, dev, lang);
      if (PARTS.includes('topics') && ((dev === 'ip-l' && lang === 'en') || (dev === 'ip-p' && lang === 'vi') || (dev === 'pad-p' && lang === 'en'))) await topicsPart(b, dev, lang);
      if (PARTS.includes('finale')) await finalePart(b, dev, lang);
    } catch (e) { console.log(dev, lang, 'FAILED', e.message.split('\n')[0]); geo[dev + '-' + lang + '-fail'] = e.message; }
    console.log(dev, lang, ((Date.now() - t0) / 1000).toFixed(0) + 's');
    fs.writeFileSync(GEO, JSON.stringify(geo, null, 1));
    await b.close().catch(() => {});
  }
  srv.close();
})();
