// Visual QA capture for Sudoku Studio.
//   node tests/visual/capture.js            (then: python3 tests/visual/sheets.py)
// Captures every screen at six viewports, decorated mid-game boards for every grid size × theme, the 16×16 zoom
// mode, animation strips, custom background pictures, and writes layout metrics (board / cell / pad / tool sizes,
// hint-bar overlap) to tests/out/visual/metrics.json. Never edits the game; drives it through SDK.debug / SDK.Game.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
for (const d of ['screens', 'boards', 'anim', 'pictures', 'misc']) fs.mkdirSync(path.join(OUT, d), { recursive: true });

const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  phoneLand: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  ipadPro: { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  desk720: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  desk1080: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
};
const SIZES = [[2, 2], [3, 2], [2, 3], [4, 2], [3, 3], [5, 2], [4, 3], [5, 3], [4, 4]];
const THEMES = ['paper', 'sea', 'forest', 'night'];
const ONLY = process.argv[2] || 'all';   // screens | boards | anim | pictures | all
const metrics = { screens: {}, boards: {}, notes: {}, hint: {}, zoom: {}, anim: {} };
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(b, vpKey, qs) {
  const ctx = await b.newContext(VIEWPORTS[vpKey]);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(vpKey + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(vpKey + ': ' + e));
  await p.goto(GAME + '?mute=1&seed=11' + (qs || ''));
  await p.waitForFunction(() => window.SDK && SDK.debug && (SDK.debug.mode === 'title' || SDK.debug.mode === 'playing'), null, { timeout: 20000 });
  await sleep(500);
  return { ctx, p };
}
async function game(p, bw, bh, diff, seed) {
  await p.evaluate(o => SDK.debug.newGame(o), { bw, bh, diff: diff || 'medium', seed: seed || 5 });
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 30000 });
  await sleep(1500);   // let the opening ripple finish
}
async function theme(p, k) {
  await p.evaluate(k => { SDK.Game.settings.theme = k; SDK.Game.applyTheme(true); SDK.Game.render(); }, k);
  await sleep(250);
}
// Mid-game state: ~30 % of the empties filled, notes on a handful of cells, one wrong digit (no clash),
// one clash with a given in the same row, mistakes = show, a selected cell holding a common digit.
async function decorate(p) {
  return p.evaluate(() => {
    const G = SDK.Game, g = G.g, n = g.n, Su = SDK.Sudoku, geo = Su.geom(g.bw, g.bh);
    G.settings.mistakes = 'show'; G.settings.same = true;
    g.grid = g.puzzle.slice(); g.notes.fill(0); g.wrong = []; g.mistakes = 0;
    const empties = g.grid.map((v, i) => v ? -1 : i).filter(i => i >= 0);
    // fill every third empty in the bottom half with the solution (looks played, keeps the top for notes)
    empties.filter((i, k) => ((i / n) | 0) >= n / 2 && k % 3 === 0).forEach(i => { g.grid[i] = g.solution[i]; });
    const cand = Su.candidates(g.grid, g.bw, g.bh);
    const em = g.grid.map((v, i) => v ? -1 : i).filter(i => i >= 0);
    // notes: the first ~8 empties in the top rows, full candidate sets
    const noteCells = em.filter(i => ((i / n) | 0) < Math.ceil(n / 2)).slice(0, Math.max(6, n));
    noteCells.forEach(i => { g.notes[i] = cand[i]; });
    // wrong digit without a clash: an empty with ≥ 2 candidates, place a non-solution candidate
    const rest = em.filter(i => !noteCells.includes(i));
    let wrongIdx = -1;
    for (const i of rest) { for (let d = 1; d <= n; d++) if ((cand[i] >> (d - 1)) & 1 && d !== g.solution[i]) { g.grid[i] = d; g.wrong.push(i); wrongIdx = i; break; } if (wrongIdx >= 0) break; }
    // clash: another empty, same row as a given → copy that given's digit
    let clashIdx = -1;
    for (const i of rest) {
      if (i === wrongIdx || g.grid[i]) continue;
      const r = geo.rowOf[i], gv = geo.units[r].find(j => g.given[j]);
      if (gv != null) { g.grid[i] = g.grid[gv]; g.wrong.push(i); clashIdx = i; break; }
    }
    g.mistakes = g.wrong.length;
    // selection: a filled cell whose digit appears most often
    const cnt = new Array(n + 1).fill(0); g.grid.forEach(v => v && cnt[v]++);
    const top = cnt.indexOf(Math.max(...cnt.slice(1)));
    G.sel = g.grid.findIndex((v, i) => v === top && g.given[i] && ((i / n) | 0) < n / 2);
    if (G.sel < 0) G.sel = g.grid.indexOf(top);
    // highlight the selected digit in notes too: make sure at least one note cell has it
    if (noteCells[0] != null) g.notes[noteCells[0]] |= 1 << (top - 1);
    G.render(); G.updateTools();
    return { noteCells: noteCells.length, wrongIdx, clashIdx, sel: G.sel, digit: top };
  });
}
async function measure(p) {
  return p.evaluate(() => {
    const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
    const cs = getComputedStyle(document.documentElement);
    const pad = [...document.querySelectorAll('.pad-btn')], tools = [...document.querySelectorAll('#tools .tool')].filter(t => !t.classList.contains('hidden'));
    const cell = document.querySelector('.cell'), note = document.querySelector('.notes span');
    return {
      vw: innerWidth, vh: innerHeight, land: document.body.classList.contains('land'),
      board: R(document.getElementById('board')), wrap: R(document.getElementById('boardWrap')), side: R(document.getElementById('side')),
      topbar: R(document.getElementById('topbar')), pad: R(document.getElementById('pad')), tools: R(document.getElementById('tools')),
      cellPx: SDK.Game.board.cellPx, cellFont: cs.getPropertyValue('--cellFont').trim(), noteFont: cs.getPropertyValue('--noteFont').trim(),
      notesFull: SDK.Game.board.notesFull, noteSpan: R(note),
      padBtn: R(pad[0]), padBtnLast: R(pad[pad.length - 1]), padCount: pad.length, padFont: pad[0] && getComputedStyle(pad[0]).fontSize,
      tool: R(tools[0]), toolCount: tools.length, toolRows: new Set(tools.map(t => Math.round(t.getBoundingClientRect().top))).size,
      zoomBtn: !document.getElementById('btnZoom').classList.contains('hidden'),
      boardShare: (() => { const b = document.getElementById('board').getBoundingClientRect(); return +(b.width * b.height / (innerWidth * innerHeight)).toFixed(3); })(),
    };
  });
}

async function shotScreens(b) {
  for (const vk of Object.keys(VIEWPORTS)) {
    const { ctx, p } = await open(b, vk);
    const S = name => p.screenshot({ path: `${OUT}/screens/${vk}_${name}.png` });
    const panel = async id => p.evaluate(id => { const e = document.querySelector('#' + id + ' .panel'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }; }, id);
    const m = metrics.screens[vk] = {};
    await S('01_title');
    await p.click('#btnPlay'); await sleep(450); await S('02_new'); m.new = await panel('scrNew');
    // new game with a 5×3 shape (widest label set) + expert
    await p.evaluate(() => { SDK.Game.nw.bw = 5; SDK.Game.nw.bh = 3; SDK.Game.nw.diff = 'expert'; SDK.Game.syncNew(); }); await sleep(300); await S('02b_new_15');
    await p.evaluate(() => SDK.Game.goTitle()); await sleep(300);
    await p.click('#btnHow'); await sleep(450); await S('03_how'); m.how = await panel('scrHow');
    await p.evaluate(() => SDK.Game.closeOverlay()); await sleep(200);
    await p.click('#btnSettings'); await sleep(450); await S('04_settings'); m.settings = await panel('scrSettings');
    await p.evaluate(() => SDK.Game.closeOverlay()); await sleep(200);
    await p.click('#btnCustomize'); await sleep(600); await S('05_pictures'); m.pictures = await panel('scrCustom');
    await p.evaluate(() => SDK.Game.closeOverlay()); await sleep(200);
    // loading (real generation of a 16×16 expert)
    p.evaluate(() => SDK.debug.newGame({ bw: 4, bh: 4, diff: 'expert', seed: 21 }));
    await p.waitForFunction(() => !document.getElementById('loading').classList.contains('hidden') || SDK.debug.mode === 'playing', null, { timeout: 20000 });
    await S('06_loading');
    await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 30000 });
    await game(p, 3, 3, 'easy', 7);
    await S('07_play_9x9');
    await p.click('#btnMenu'); await sleep(450); await S('08_pause'); m.pause = await panel('scrPause');
    await p.click('#btnResume'); await sleep(200);
    await p.evaluate(() => SDK.debug.solveAll()); await sleep(2300); await S('09_solved'); m.over = await panel('scrOver');
    // three strikes
    await game(p, 3, 3, 'easy', 8);
    await p.evaluate(() => {
      const G = SDK.Game, g = G.g; G.settings.mistakes = 'strikes';
      let k = 0; for (let i = 0; i < g.n * g.n && k < 3; i++) if (!g.grid[i]) { G.sel = i; G.place(i, g.solution[i] % g.n + 1); k++; }
    });
    await sleep(900); await S('10_strikes'); m.fail = await panel('scrFail');
    // night title + night solved panel
    await p.evaluate(() => { SDK.Game.settings.theme = 'night'; SDK.Game.settings.mistakes = 'off'; SDK.Game.applyTheme(true); SDK.Game.goTitle(); }); await sleep(500); await S('11_title_night');
    await game(p, 3, 3, 'expert', 9); await p.evaluate(() => SDK.debug.solveAll()); await sleep(2300); await S('12_solved_night');
    await ctx.close();
    console.log('screens', vk);
  }
}

async function shotBoards(b) {
  const plan = { phone: THEMES, ipad: THEMES, phoneLand: ['paper', 'night'], ipadPro: ['paper', 'night'], desk720: ['paper', 'night'], desk1080: ['paper', 'night'] };
  for (const vk of Object.keys(plan)) {
    const { ctx, p } = await open(b, vk);
    for (const [bw, bh] of SIZES) {
      await game(p, bw, bh, 'medium', 5);
      const info = await decorate(p); await sleep(150);
      const key = `${vk}_${bw * bh}_${bw}x${bh}`;
      metrics.boards[key] = Object.assign(await measure(p), { info });
      for (const t of plan[vk]) {
        await theme(p, t); await p.screenshot({ path: `${OUT}/boards/${key}_${t}.png` });
        if (vk === 'phone' || vk === 'ipad') {   // a tight crop of the board for the readability sheets
          const bb = await p.$('#board'); await bb.screenshot({ path: `${OUT}/boards/crop_${key}_${t}.png` });
        }
      }
      // hint flash + the hint bar, measured against the board's top row
      await theme(p, 'paper');
      await p.evaluate(() => SDK.Game.hint()); await sleep(260);
      await p.screenshot({ path: `${OUT}/boards/${key}_hint.png` });
      metrics.hint[key] = await p.evaluate(() => {
        const h = document.getElementById('hintBar').getBoundingClientRect(), b = document.getElementById('board').getBoundingClientRect();
        const c = document.querySelector('.cell').getBoundingClientRect();
        return { hintTop: Math.round(h.top), hintBottom: Math.round(h.bottom), hintW: Math.round(h.width), boardTop: Math.round(b.top), firstRowBottom: Math.round(c.bottom),
          coversTopRow: h.bottom > b.top + 2 && h.top < c.bottom, overlapPx: Math.round(Math.max(0, h.bottom - b.top)) };
      });
      if (bw * bh === 16 && (vk === 'phone' || vk === 'phoneLand')) {
        const z = await p.evaluate(() => !document.getElementById('btnZoom').classList.contains('hidden'));
        metrics.zoom[vk] = { visible: z };
        if (z) {
          await p.click('#btnZoom'); await sleep(500);
          await p.screenshot({ path: `${OUT}/boards/${key}_zoom.png` });
          metrics.zoom[vk].after = await measure(p);
          metrics.zoom[vk].scroll = await p.evaluate(() => { const w = document.getElementById('boardWrap'); return { sw: w.scrollWidth, cw: w.clientWidth, sh: w.scrollHeight, ch: w.clientHeight, sl: w.scrollLeft, st: w.scrollTop }; });
          await p.click('#btnZoom'); await sleep(300);
        }
      }
      // letters mode for one big grid
      if (bw * bh === 16 && vk === 'ipad') {
        await p.evaluate(() => { SDK.Game.settings.digits = 'letters'; SDK.Game.render(); }); await sleep(150);
        await p.screenshot({ path: `${OUT}/boards/${key}_letters.png` });
        await p.evaluate(() => { SDK.Game.settings.digits = 'numbers'; SDK.Game.render(); });
      }
    }
    await ctx.close();
    console.log('boards', vk);
  }
}

// Frames of a CSS animation scrubbed deterministically with the Web Animations API.
async function scrub(p, name, clipSel, times, setup) {
  await p.evaluate(setup);
  await p.evaluate(() => { for (const c of SDK.Game.board.cells) for (const k of Object.keys(c)) if (k.startsWith('_t')) clearTimeout(c[k]); document.getAnimations().forEach(a => a.pause()); });
  const clip = await p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.max(0, r.left - 8), y: Math.max(0, r.top - 8), width: r.width + 16, height: r.height + 16 }; }, clipSel);
  for (let k = 0; k < times.length; k++) {
    await p.evaluate(t => document.getAnimations().forEach(a => { a.currentTime = t; }), times[k]);
    await p.screenshot({ path: `${OUT}/anim/${name}_${String(k).padStart(2, '0')}_${times[k]}ms.png`, clip });
  }
  await p.evaluate(() => document.getAnimations().forEach(a => a.finish && a.play()));
}
async function shotAnim(b) {
  const { ctx, p } = await open(b, 'ipad');
  await game(p, 3, 3, 'easy', 7);
  // place pop on one cell: zoom on its 3×3 neighbourhood (the whole board)
  await scrub(p, 'pop', '#board', [0, 40, 80, 120, 160, 200, 240], () => {
    const G = SDK.Game, g = G.g; const i = g.grid.findIndex(v => !v); G.sel = i; G.place(i, g.solution[i]);
  });
  await sleep(300);
  // unit shimmer: fill row 0 except one, then place the last
  await scrub(p, 'shimmer', '#board', [0, 100, 200, 300, 400, 500, 600, 800, 1000], () => {
    const G = SDK.Game, g = G.g, n = g.n; let last = -1;
    for (let c = 0; c < n; c++) if (!g.grid[c]) { if (last >= 0) g.grid[last] = g.solution[last]; last = c; }
    G.render(); G.sel = last; G.place(last, g.solution[last]);
  });
  await sleep(300);
  // win ripple (scrubbed) …
  await scrub(p, 'ripple', '#board', [0, 150, 300, 450, 600, 750, 900, 1100], () => { SDK.debug.solveAll(1); SDK.debug.solveOne(); });
  // … and the whole celebration on a fresh win with a frozen clock: the game loop is stopped, CSS animations are
  // scrubbed and the ambient canvas is stepped by hand (1/60 s steps), so frames are exact even on a slow machine.
  await sleep(1500);
  await game(p, 3, 3, 'easy', 12);
  await p.evaluate(() => { const G = SDK.Game; G.loop = () => {}; window.__simT = 0; });
  await sleep(100);
  await p.evaluate(() => {
    SDK.debug.solveAll(1); SDK.debug.solveOne();
    const G = SDK.Game; clearTimeout(G._overT);
    for (const c of G.board.cells) for (const k of Object.keys(c)) if (k.startsWith('_t')) clearTimeout(c[k]);
    document.getAnimations().forEach(a => a.pause());
  });
  const step = async t => p.evaluate(t => {
    const G = SDK.Game; while (window.__simT < t - 1e-6) { G.amb.update(1 / 60); window.__simT += 1 / 60; }
    G.amb._acc = 1; G.amb.draw();
    document.getAnimations().forEach(a => { try { a.currentTime = t * 1000; } catch (e) { /* */ } });
    if (t >= 1.3 && document.getElementById('scrOver').classList.contains('hidden')) G.show('scrOver');
    if (t >= 1.3) document.getAnimations().forEach(a => { try { a.currentTime = (t - 1.3) * 1000; } catch (e) { /* */ } });
  }, t);
  for (const t of [0, 0.15, 0.3, 0.5, 0.75, 1.0, 1.25, 1.35, 1.6, 2.0, 2.6, 3.4]) {
    await step(t); await p.screenshot({ path: `${OUT}/anim/confetti_${String(Math.round(t * 100)).padStart(3, '0')}.png` });
  }
  await ctx.close();
  // theme crossfade paper → night, same frozen-clock approach
  const o2 = await open(b, 'ipad'); const q = o2.p;
  await game(q, 3, 3, 'easy', 13);
  await q.evaluate(() => { SDK.Game.settings.theme = 'paper'; SDK.Game.applyTheme(true); SDK.Game.loop = () => {}; window.__simT = 0; });
  await sleep(100);
  await q.evaluate(() => { SDK.Game.settings.theme = 'night'; SDK.Game.applyTheme(false); });
  for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0]) {
    await q.evaluate(t => { const A = SDK.Game.amb; while (window.__simT < t - 1e-6) { A.update(1 / 60); window.__simT += 1 / 60; } A._acc = 1; A.draw(); }, t);
    await q.screenshot({ path: `${OUT}/anim/xfade_${String(Math.round(t * 100)).padStart(3, '0')}.png` });
  }
  await o2.ctx.close();
  console.log('anim done');
}

async function shotPictures(b) {
  // test PNGs are made by sheets.py --make-pictures (busy photo-like + high-contrast stripes + tall portrait)
  const pics = ['busy.png', 'stripes.png', 'portrait.png'].map(f => path.join(OUT, 'pictures', f));
  if (!pics.every(f => fs.existsSync(f))) { console.log('run: python3 tests/visual/sheets.py --make-pictures first'); return; }
  for (const vk of ['phone', 'ipad', 'desk1080']) {
    const { ctx, p } = await open(b, vk);
    const slots = ['paper', 'sea', 'forest'];
    await p.click('#btnCustomize'); await sleep(400);
    for (let k = 0; k < 3; k++) {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(`#slotGrid .slot:nth-child(${k + 1}) .pick`)]);
      await fc.setFiles(pics[k]); await sleep(900);
    }
    await p.screenshot({ path: `${OUT}/pictures/${vk}_slots.png` });
    await p.evaluate(() => SDK.Game.closeOverlay()); await sleep(300);
    for (let k = 0; k < 3; k++) {
      await game(p, 3, 3, 'medium', 5); await decorate(p); await theme(p, slots[k]); await sleep(400);
      await p.screenshot({ path: `${OUT}/pictures/${vk}_play_${slots[k]}.png` });
    }
    await p.evaluate(() => SDK.Game.goTitle()); await sleep(500);
    await p.screenshot({ path: `${OUT}/pictures/${vk}_title_custom.png` });
    await ctx.close();
  }
  console.log('pictures done');
}

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const t = Date.now();
  if (ONLY === 'all' || ONLY === 'screens') await shotScreens(b);
  if (ONLY === 'all' || ONLY === 'boards') await shotBoards(b);
  if (ONLY === 'all' || ONLY === 'anim') await shotAnim(b);
  if (ONLY === 'all' || ONLY === 'pictures') await shotPictures(b);
  await b.close();
  const mf = path.join(OUT, 'metrics.json');
  const old = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : {};
  for (const k of Object.keys(metrics)) if (Object.keys(metrics[k]).length) old[k] = metrics[k];
  old.errors = errs;
  fs.writeFileSync(mf, JSON.stringify(old, null, 1));
  console.log(`done in ${((Date.now() - t) / 1000).toFixed(0)} s; console errors: ${errs.length}`);
  if (errs.length) console.log(errs.slice(0, 20).join('\n'));
})();
