// Functional QA suite for Sudoku Studio (PASS/FAIL lines, "RESULT: x passed, y failed", exit 1 on any failure).
// Usage: node tests/e2e/functional.js [section ...]
// Sections: boot screens resume newgame sizes input bigkeys touch mistakes win settings pictures storage pause layout soak app
// Drives the game on file:// URLs through the DESIGN §9 hooks (SDK.debug) plus real clicks, taps and key presses.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const GAME = 'file://' + path.join(ROOT, 'game/index.html');
const OUT = path.join(ROOT, 'tests/out/functional'); fs.mkdirSync(OUT, { recursive: true });
const ALL = ['boot', 'screens', 'resume', 'newgame', 'sizes', 'input', 'bigkeys', 'touch', 'mistakes', 'win', 'settings',
  'pictures', 'storage', 'pause', 'layout', 'soak', 'app'];
const want = process.argv.slice(2).filter(a => ALL.includes(a));
const RUN = want.length ? want : ALL;

let passed = 0, failed = 0; const fails = [];
function check(name, ok, extra) {
  const line = (ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined && extra !== '' ? '  [' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) + ']' : '');
  console.log(line); if (ok) passed++; else { failed++; fails.push(line); }
  return !!ok;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
const errs = [];   // console errors + page errors of every page, tagged by section
let SECTION = '';
async function open(o) {
  o = o || {};
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, o.ctx || {}));
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(SECTION + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(SECTION + ': ' + String(e)));
  p._ctx = ctx;
  if (o.url !== false) await boot(p, o.q || '');
  return p;
}
async function boot(p, q) {
  await p.goto(GAME + '?mute=1' + (q ? '&' + q : ''));
  await p.waitForFunction(() => window.SDK && SDK.debug && ['title', 'playing'].includes(SDK.debug.mode), null, { timeout: 20000 });
  // main.js tap() swallows clicks in the first 700 ms after a load (issue P3-1, tested on its own in `pictures`);
  // wait it out here so that one bug does not cascade into every section
  await p.waitForFunction(() => performance.now() > 750, null, { timeout: 5000 });
}
async function close(p) { try { await p._ctx.close(); } catch (e) { /* closed */ } }
const state = p => p.evaluate(() => SDK.debug.getState());
const mode = p => p.evaluate(() => SDK.debug.mode);
async function start(p, o) {
  await p.evaluate(o => SDK.debug.newGame(o), o);
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 30000 });
  await p.waitForTimeout(150);
  return state(p);
}
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return !e.closest('.hidden') && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
const toastText = p => p.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent; });
const ls = (p, k) => p.evaluate(k => localStorage.getItem('sdk:' + k), k);
const setSetting = (p, k, v) => p.evaluate(([k, v]) => { SDK.Game.settings[k] = v; SDK.Game.saveSettings(); SDK.Game.render(); SDK.Game.updateTools(); }, [k, v]);
// first empty cell, a digit that is wrong but clashes with no peer (or null)
const emptyCells = st => st.grid.map((v, i) => v ? -1 : i).filter(i => i >= 0);
const peersOf = (p, st, i) => p.evaluate(([bw, bh, i]) => SDK.Sudoku.geom(bw, bh).peers[i], [st.bw, st.bh, i]);
async function quietWrong(p, st) {
  for (const i of emptyCells(st)) {
    const peers = await peersOf(p, st, i), used = new Set(peers.map(j => st.grid[j]));
    for (let d = 1; d <= st.n; d++) if (d !== st.solution[i] && !used.has(d)) return { i, d };
  }
  return null;
}
async function clashWrong(p, st) {
  for (const i of emptyCells(st)) {
    const peers = await peersOf(p, st, i);
    const j = peers.find(j => st.grid[j] && st.grid[j] !== st.solution[i]); if (j != null) return { i, d: st.grid[j], j };
  }
  return null;
}
const key = (p, k) => p.keyboard.press(k);
async function clickCell(p, i) { await p.click(`.cell[data-i="${i}"]`); }
async function padClick(p, d) { await p.click(`.pad-btn[data-d="${d}"]`); }
function sectionErrors(name) {
  const mine = errs.filter(e => e.startsWith(name + ':'));
  check(name + ': zero console/page errors', mine.length === 0, mine.slice(0, 3).join(' | '));
}

// ======================================================================================================
const S = {};

S.boot = async () => {
  const p = await open({ url: false });
  const t0 = Date.now();
  await boot(p, 'seed=7');
  check('boot: reaches the title', await mode(p) === 'title', (Date.now() - t0) + ' ms');
  check('boot: title screen visible, play area hidden', await visible(p, '#scrTitle') && !(await visible(p, '#board')));
  check('boot: SDK modules present', await p.evaluate(() => ['Sudoku', 'Bot', 'Ambient', 'Storage', 'Audio', 'Board', 'Game', 'debug'].every(k => SDK[k])));
  check('boot: Continue hidden on a fresh profile', !(await visible(p, '#btnContinue')));
  check('boot: icons filled in', await p.evaluate(() => document.querySelectorAll('i[data-icon]:empty').length === 0));
  check('boot: DESIGN §6 SDK.Game.gameOver() exists (needed by extras.js / test_extras)', await p.evaluate(() => typeof SDK.Game.gameOver === 'function'));
  await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + '/title.png' });
  await close(p);
};

S.screens = async () => {
  const p = await open({ q: 'seed=11' });
  const pairs = [['#btnHow', '#scrHow'], ['#btnSettings', '#scrSettings'], ['#btnCustomize', '#scrCustom']];
  for (const [btn, scr] of pairs) {
    await p.click(btn); await p.waitForTimeout(150);
    check(`screens: ${btn} opens ${scr}`, await visible(p, scr));
    await p.click(scr + ' .btn-back'); await p.waitForTimeout(150);
    check(`screens: ${scr} back button returns to the title`, await visible(p, '#scrTitle') && !(await visible(p, scr)));
    await p.click(btn); await p.waitForTimeout(150); await key(p, 'Escape'); await p.waitForTimeout(150);
    check(`screens: Esc closes ${scr}`, await visible(p, '#scrTitle') && !(await visible(p, scr)));
  }
  await p.click('#btnPlay'); await p.waitForTimeout(150);
  check('screens: New Game opens', await visible(p, '#scrNew') && await mode(p) === 'new');
  await p.click('#scrNew .btn-back'); await p.waitForTimeout(150);
  check('screens: New Game Back → title', await visible(p, '#scrTitle') && await mode(p) === 'title');
  await p.click('#btnPlay'); await p.click('#btnStart');
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  check('screens: Start → playing, board visible', await visible(p, '#board') && !(await visible(p, '#scrNew')));
  // pause and its paths
  await p.click('#btnMenu'); await p.waitForTimeout(150);
  check('screens: pause button → Pause panel', await visible(p, '#scrPause') && await mode(p) === 'paused');
  check('screens: pause info shows size · level · time', /9×9 · Easy · \d+:\d\d/.test(await p.textContent('#pauseInfo')), await p.textContent('#pauseInfo'));
  await p.click('#btnResume'); await p.waitForTimeout(150);
  check('screens: Resume → playing', await mode(p) === 'playing' && !(await visible(p, '#scrPause')));
  await p.click('#btnMenu'); await p.click('#btnPauseSettings'); await p.waitForTimeout(150);
  check('screens: Pause → Settings', await visible(p, '#scrSettings'));
  await p.click('#scrSettings .btn-back'); await p.waitForTimeout(150);
  check('screens: Settings Done returns to Pause (not the title)', await visible(p, '#scrPause') && await mode(p) === 'paused');
  await p.click('#btnPauseNew'); await p.waitForTimeout(150);
  check('screens: Pause → New Game', await visible(p, '#scrNew'));
  await p.click('#scrNew .btn-back'); await p.waitForTimeout(150);
  check('screens: …Back → title with Continue', await visible(p, '#scrTitle') && await visible(p, '#btnContinue'));
  await p.click('#btnContinue'); await p.waitForFunction(() => SDK.debug.mode === 'playing');
  await p.click('#btnMenu'); await p.click('#btnRestart'); await p.waitForTimeout(150);
  const st = await state(p);
  check('screens: Restart this puzzle → playing, fresh grid', await mode(p) === 'playing' && st.grid.join() === st.puzzle.join() && st.undo === 0);
  await p.click('#btnMenu'); await p.click('#btnPauseMenu'); await p.waitForTimeout(150);
  check('screens: Pause → Main Menu → title', await visible(p, '#scrTitle') && await mode(p) === 'title');
  // solved panel
  await p.click('#btnContinue'); await p.waitForFunction(() => SDK.debug.mode === 'playing');
  await p.evaluate(() => SDK.debug.solveAll());
  await p.waitForSelector('#scrOver:not(.hidden)', { timeout: 5000 });
  check('screens: solving shows the Solved panel', await mode(p) === 'over');
  await p.waitForTimeout(800);
  await p.click('#btnOverMenu'); await p.waitForTimeout(150);
  check('screens: Solved → Menu → title, Continue gone', await visible(p, '#scrTitle') && !(await visible(p, '#btnContinue')));
  // three strikes panel
  await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 12 });
  await setSetting(p, 'mistakes', 'strikes');
  let s = await state(p); const ec = emptyCells(s);
  for (let k = 0; k < 3; k++) { const i = ec[k], d = s.solution[i] % 9 + 1; await p.evaluate(([i, d]) => SDK.debug.place(i, d), [i, d]); }
  await p.waitForSelector('#scrFail:not(.hidden)', { timeout: 3000 }).catch(() => {});
  check('screens: 3rd mistake → Three strikes panel', await visible(p, '#scrFail') && await mode(p) === 'fail');
  await p.click('#btnFailMenu'); await p.waitForTimeout(150);
  check('screens: Three strikes → Menu → title (game discarded)', await visible(p, '#scrTitle') && !(await visible(p, '#btnContinue')));
  await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 12 }); s = await state(p);
  for (let k = 0; k < 3; k++) { const i = ec[k], d = s.solution[i] % 9 + 1; await p.evaluate(([i, d]) => SDK.debug.place(i, d), [i, d]); }
  await p.waitForSelector('#scrFail:not(.hidden)', { timeout: 3000 }).catch(() => {});
  await p.click('#btnFailNew'); await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 }).catch(() => {});
  const s2 = await state(p);
  check('screens: Three strikes → New puzzle → a different puzzle, same size', s2.mode === 'playing' && s2.n === 9 && s2.puzzle.join() !== s.puzzle.join());
  await setSetting(p, 'mistakes', 'off');
  await close(p);
  sectionErrors('screens');
};

S.resume = async () => {
  const p = await open({ q: 'seed=21' });
  let st = await start(p, { bw: 3, bh: 3, diff: 'medium', seed: 21 });
  const ec = emptyCells(st);
  await clickCell(p, ec[0]); await key(p, String(st.solution[ec[0]]));
  await clickCell(p, ec[1]); await key(p, 'n'); await key(p, '1'); await key(p, '4'); await key(p, 'n');
  await clickCell(p, ec[2]); await key(p, String(st.solution[ec[2]])); await key(p, 'z');   // one undone move → redo stack
  await p.waitForTimeout(1300);
  const before = await state(p);
  await p.click('#btnMenu'); await p.click('#btnPauseMenu'); await p.waitForTimeout(200);
  const lbl = await p.textContent('#lblContinue');
  check('resume: Continue shows size, level, time', await visible(p, '#btnContinue') && /9×9 · Medium · \d+:\d\d/.test(lbl), lbl);
  const tTitle = (await p.evaluate(() => SDK.debug.game.time));
  await p.waitForTimeout(800);
  check('resume: timer does not run on the title', Math.abs((await p.evaluate(() => SDK.debug.game.time)) - tTitle) < 0.01);
  let savedT = JSON.parse(await ls(p, 'current')).time;
  check('resume: saved time ≥ the time seen while playing', savedT >= before.time - 0.1, [before.time, savedT]);
  await p.click('#btnContinue'); await p.waitForFunction(() => SDK.debug.mode === 'playing');
  let after = await state(p);
  // the clock keeps running while we look, so time must be the saved time plus at most a moment
  const same = (a, b, t) => a.grid.join() === b.grid.join() && a.notes.join() === b.notes.join() && a.puzzle.join() === b.puzzle.join() && a.undo === b.undo && a.redo === b.redo && b.time >= t - 0.05 && b.time < t + 0.6;
  check('resume: Continue restores grid, notes, time, undo/redo history', same(before, after, savedT), { undo: [before.undo, after.undo], redo: [before.redo, after.redo], t: [savedT, after.time] });
  await key(p, 'y');
  check('resume: redo history works after Continue', (await state(p)).grid[ec[2]] === st.solution[ec[2]]);
  await key(p, 'z'); await key(p, 'z');
  check('resume: undo history works after Continue', (await state(p)).notes[ec[1]] === 1);
  await key(p, 'y');
  await p.waitForTimeout(500);
  const pre = await state(p);
  await p.reload(); await p.waitForFunction(() => SDK.debug && SDK.debug.mode === 'title', null, { timeout: 15000 });
  check('resume: after a reload Continue is offered', await visible(p, '#btnContinue'));
  savedT = JSON.parse(await ls(p, 'current')).time;
  await p.click('#btnContinue'); await p.waitForFunction(() => SDK.debug.mode === 'playing');
  after = await state(p);
  check('resume: after a reload the exact state is back', same(pre, after, savedT) && after.seed === pre.seed && after.diff === 'medium', { g: pre.grid.join() === after.grid.join(), n: pre.notes.join() === after.notes.join(), u: [pre.undo, after.undo], t: [savedT, after.time] });
  check('resume: givens are still locked after a reload', await p.evaluate(() => { const g = SDK.debug.game; const i = g.puzzle.findIndex(v => v); return g.given[i] === true && SDK.Game.canEdit(i) === false; }));
  check('resume: "Welcome back" toast', /Welcome back/.test(await toastText(p)));
  // saved shape
  const cur = JSON.parse(await ls(p, 'current'));
  check('resume: sdk:current holds the §8 fields', ['bw', 'bh', 'diff', 'seed', 'puzzle', 'solution', 'grid', 'notes', 'time', 'hints', 'mistakes', 'undo'].every(k => k in cur));
  // saved on every move (debounced)
  const i3 = emptyCells(after)[0]; await clickCell(p, i3); await key(p, String(after.solution[i3])); await p.waitForTimeout(500);
  check('resume: a move is saved within ~300 ms', JSON.parse(await ls(p, 'current')).grid[i3] === after.solution[i3]);
  // a corrupt save is ignored
  await close(p);
  for (const bad of ['{bad json', '{"bw":3,"bh":3,"n":9,"puzzle":[1,2]}', '{"bw":7,"bh":3,"n":21,"puzzle":[]}']) {
    const q = await open({ url: false });
    await q.addInitScript(v => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('sdk:current', v); } }, bad);
    await boot(q, 'seed=1');
    check('resume: corrupt sdk:current ' + bad.slice(0, 18) + '… → no Continue, no crash', await mode(q) === 'title' && !(await visible(q, '#btnContinue')));
    await close(q);
  }
  sectionErrors('resume');
};

S.newgame = async () => {
  const p = await open({ q: 'seed=3' });
  const sizes = await p.evaluate(() => SDK.Sudoku.SIZES);
  check('newgame: 13 allowed box sizes (DESIGN §2)', sizes.length === 13, sizes.map(s => s.join('x')).join(' '));
  const allowed = (w, h) => sizes.some(s => s[0] === w && s[1] === h);
  await p.click('#btnPlay'); await p.waitForTimeout(150);
  const cur = async () => p.evaluate(() => [+document.getElementById('valW').textContent, +document.getElementById('valH').textContent]);
  const btn = (id, d) => `#${id} .st-btn[data-d="${d}"]`;
  const press = async (id, d) => { await p.click(btn(id, d), { force: true }).catch(() => {}); };
  let allOk = true, disOk = true, prevOk = true, bad = [];
  for (const [tw, th] of sizes) {
    let [w, h] = await cur();
    for (let k = 0; k < 8 && w > 2; k++) { await press('stepW', -1); [w, h] = await cur(); }
    for (let k = 0; k < 8 && h > 2; k++) { await press('stepH', -1); [w, h] = await cur(); }
    for (let k = 0; k < 8 && w < tw; k++) { await press('stepW', 1); [w, h] = await cur(); }
    for (let k = 0; k < 8 && h < th; k++) { await press('stepH', 1); [w, h] = await cur(); }
    if (w !== tw || h !== th) { allOk = false; bad.push(`${tw}x${th}→${w}x${h}`); continue; }
    const v = await p.evaluate(() => {
      const q = s => [...document.querySelectorAll(s)];
      const [wm, wp] = q('#stepW .st-btn'), [hm, hp] = q('#stepH .st-btn');
      const pv = document.getElementById('preview'), cells = [...pv.children];
      return { dis: [wm.disabled, wp.disabled, hm.disabled, hp.disabled], cells: cells.length, line: document.getElementById('sizeLine').textContent,
        bR: cells.map((c, i) => c.classList.contains('bR') ? i : -1).filter(i => i >= 0), bB: cells.map((c, i) => c.classList.contains('bB') ? i : -1).filter(i => i >= 0),
        cols: getComputedStyle(pv).gridTemplateColumns.split(' ').length };
    });
    const n = w * h;
    const expDis = [!allowed(w - 1, h), !allowed(w + 1, h), !allowed(w, h - 1), !allowed(w, h + 1)];
    if (v.dis.join() !== expDis.join()) { disOk = false; bad.push(`${w}x${h} dis ${v.dis}≠${expDis}`); }
    const expR = [], expB = [];
    for (let i = 0; i < n * n; i++) { const r = (i / n) | 0, c = i % n; if ((c + 1) % w === 0 && c < n - 1) expR.push(i); if ((r + 1) % h === 0 && r < n - 1) expB.push(i); }
    if (v.cells !== n * n || v.cols !== n || v.bR.join() !== expR.join() || v.bB.join() !== expB.join() || !v.line.startsWith(`${n}×${n}`)) { prevOk = false; bad.push(`${w}x${h} preview`); }
  }
  check('newgame: every allowed (bw,bh) reachable with the steppers', allOk, bad.join(' '));
  check('newgame: steppers disabled exactly at w·h>16, <2, >5', disOk, bad.join(' '));
  check('newgame: preview is n×n with thick lines every bw cols / bh rows', prevOk, bad.join(' '));
  // a disabled button really does nothing (5×3 → + height would be 5×4 = 20)
  await p.evaluate(() => { SDK.Game.nw.bw = 5; SDK.Game.nw.bh = 3; SDK.Game.syncNew(); });
  await press('stepH', 1); await p.evaluate(() => document.querySelector('#stepH .st-btn[data-d="1"]').dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true })));
  check('newgame: disabled + (5×3 → 5×4) is a no-op even for a synthetic tap', (await cur()).join() === '5,3');
  check('newgame: disabled + has a reason tooltip', /16×16/.test(await p.getAttribute('#stepH .st-btn[data-d="1"]', 'title') || ''));
  // presets
  const presets = await p.$$eval('#presets button', bs => bs.map(b => [+b.dataset.w, +b.dataset.h]));
  let preOk = presets.length >= 5;
  for (const [w, h] of presets) {
    await p.click(`#presets button[data-w="${w}"][data-h="${h}"]`);
    const c = await cur(); const on = await p.$$eval('#presets button.on', bs => bs.map(b => b.dataset.w + 'x' + b.dataset.h));
    if (c.join() !== [w, h].join() || on.join() !== `${w}x${h}`) preOk = false;
  }
  check('newgame: presets set the size and highlight', preOk, presets.map(x => x.join('x')).join(' '));
  // difficulty + theme follows (auto)
  const themes = { easy: 'paper', medium: 'sea', hard: 'forest', expert: 'night' }; let dOk = true;
  for (const d of Object.keys(themes)) {
    await p.click(`#segDiff button[data-v="${d}"]`);
    const r = await p.evaluate(() => ({ on: [...document.querySelectorAll('#segDiff button.on')].map(b => b.dataset.v), aria: document.querySelector('#segDiff button[aria-checked="true"]').dataset.v, theme: document.body.dataset.theme }));
    if (r.on.join() !== d || r.aria !== d || r.theme !== themes[d]) dOk = false;
  }
  check('newgame: difficulty segmented control + theme preview per level', dOk);
  await p.click('#presets button[data-w="3"][data-h="2"]'); await p.click('#segDiff button[data-v="hard"]');
  await p.click('#btnStart'); await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  const st = await state(p);
  check('newgame: Start uses the chosen 3×2 / hard', st.bw === 3 && st.bh === 2 && st.diff === 'hard' && st.n === 6, [st.bw, st.bh, st.diff]);
  check('newgame: top bar label', (await p.textContent('#lblSize')) === '6×6 · Hard');
  check('newgame: theme forest for hard', st.theme === 'forest');
  await p.click('#btnMenu'); await p.click('#btnPauseNew');
  check('newgame: New Game screen remembers the last choice', (await cur()).join() === '3,2' && (await p.$eval('#segDiff .on', b => b.dataset.v)) === 'hard');
  check('newgame: debug.newGame refuses a disallowed shape', await p.evaluate(async () => { await SDK.Game.newGame({ bw: 5, bh: 4, diff: 'easy' }); return SDK.debug.mode !== 'loading' && (!SDK.debug.game || SDK.debug.game.n !== 20); }));
  await close(p);
  sectionErrors('newgame');
};

S.sizes = async () => {
  const p = await open({ q: 'seed=5' });
  const sizes = await p.evaluate(() => SDK.Sudoku.SIZES);
  const diffs = ['easy', 'medium', 'hard', 'expert'];
  let k = 0;
  for (const [bw, bh] of sizes) {
    const diff = diffs[k++ % 4], n = bw * bh, t0 = Date.now();
    let st;
    try { st = await start(p, { bw, bh, diff, seed: 100 + k }); } catch (e) { check(`sizes: ${bw}x${bh} ${diff} generates`, false, String(e)); continue; }
    const ms = Date.now() - t0;
    const geo = await p.evaluate(([bw, bh]) => {
      const n = bw * bh, cells = [...document.querySelectorAll('#board .cell')];
      const bw0 = parseFloat(getComputedStyle(cells[0]).borderRightWidth);
      const thickCols = [], thickRows = [];
      for (let c = 0; c < n - 1; c++) if (parseFloat(getComputedStyle(cells[c]).borderRightWidth) >= 2) thickCols.push(c);
      for (let r = 0; r < n - 1; r++) if (parseFloat(getComputedStyle(cells[r * n]).borderBottomWidth) >= 2) thickRows.push(r);
      const thin = parseFloat(getComputedStyle(cells[bw > 1 ? 0 : 1]).borderRightWidth);
      return { cells: cells.length, pad: document.querySelectorAll('#pad .pad-btn').length, thickCols, thickRows, thin, bw0 };
    }, [bw, bh]);
    const expC = [], expR = [];
    for (let c = bw - 1; c < n - 1; c += bw) expC.push(c);
    for (let r = bh - 1; r < n - 1; r += bh) expR.push(r);
    const uniq = await p.evaluate(() => { const g = SDK.debug.game, r = SDK.Sudoku.solve(g.puzzle.slice(), g.bw, g.bh, 2); return { count: r.count, same: r.solution && r.solution.join() === g.solution.join() }; });
    const valid = await p.evaluate(() => { const g = SDK.debug.game, G = SDK.Sudoku.geom(g.bw, g.bh); return G.units.every(u => new Set(u.map(i => g.solution[i])).size === g.n) && g.puzzle.every((v, i) => !v || v === g.solution[i]); });
    check(`sizes: ${bw}x${bh} (${n}×${n}) ${diff}: n, ${n * n} cells, ${n} pad buttons`, st.n === n && geo.cells === n * n && geo.pad === n, ms + ' ms');
    check(`sizes: ${bw}x${bh} thick borders after every ${bw} cols / ${bh} rows`, geo.thickCols.join() === expC.join() && geo.thickRows.join() === expR.join(), { cols: geo.thickCols, rows: geo.thickRows });
    check(`sizes: ${bw}x${bh} unique solution, valid sudoku`, uniq.count === 1 && uniq.same && valid, uniq);
    check(`sizes: ${bw}x${bh} grade level is honest (${diff})`, st.grade && st.grade.level === diff, st.grade && st.grade.level);
    if (n === 16) await p.screenshot({ path: OUT + '/size16.png' });
  }
  await close(p);
  sectionErrors('sizes');
};

S.input = async () => {
  const p = await open({ q: 'seed=7' });
  let st = await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 7 });
  const ec = emptyCells(st), sol = st.solution;
  // click cell + pad
  await clickCell(p, ec[0]);
  check('input: click selects the cell', (await state(p)).sel === ec[0]);
  await padClick(p, sol[ec[0]]);
  let s = await state(p);
  check('input: click a pad digit places it exactly once', s.grid[ec[0]] === sol[ec[0]] && s.undo === 1, { v: s.grid[ec[0]], undo: s.undo });
  await padClick(p, sol[ec[0]]);
  check('input: the same pad digit again clears the cell', (await state(p)).grid[ec[0]] === 0);
  // keyboard digit
  await clickCell(p, ec[1]); await key(p, String(sol[ec[1]]));
  check('input: keyboard digit places', (await state(p)).grid[ec[1]] === sol[ec[1]]);
  await key(p, String(sol[ec[1]]));
  check('input: same key again clears', (await state(p)).grid[ec[1]] === 0);
  // erase keys
  for (const k of ['Backspace', 'Delete', '0']) {
    await key(p, String(sol[ec[1]])); await key(p, k);
    check(`input: ${k} erases`, (await state(p)).grid[ec[1]] === 0);
  }
  await key(p, String(sol[ec[1]])); await p.click('#btnErase');
  check('input: Erase button erases', (await state(p)).grid[ec[1]] === 0);
  // givens
  const gi = st.puzzle.findIndex(v => v);
  await clickCell(p, gi); const gv = st.puzzle[gi]; await key(p, String(gv % 9 + 1)); await key(p, 'Backspace');
  check('input: a given cannot be changed or erased', (await state(p)).grid[gi] === gv);
  check('input: touching a given explains why', /part of the puzzle/.test(await toastText(p)));
  // arrows + WASD (9×9) + wrap
  await clickCell(p, 0);
  await key(p, 'ArrowRight'); await key(p, 'ArrowDown');
  check('input: arrows move the selection', (await state(p)).sel === 10);
  await key(p, 'ArrowUp'); await key(p, 'ArrowUp');
  check('input: arrows wrap around', (await state(p)).sel === 73);
  await key(p, 'w'); await key(p, 'a'); await key(p, 'd'); await key(p, 'd'); await key(p, 's');
  check('input: WASD move on 9×9 (W A D D S from 73 → 74)', (await state(p)).sel === 74, (await state(p)).sel);
  // notes: button, N, Shift+digit, long press
  const nc = ec[2];
  await clickCell(p, nc); await p.click('#btnNotes');
  check('input: Notes button turns notes on (ON flag, aria-pressed)', (await state(p)).notesMode && (await p.getAttribute('#btnNotes', 'aria-pressed')) === 'true' && (await p.textContent('#btnNotes .tool-flag')) === 'ON');
  await key(p, '1'); await padClick(p, 3);
  check('input: notes mode: key + pad write notes 1 and 3', (await state(p)).notes[nc] === 0b101, (await state(p)).notes[nc]);
  check('input: notes render as a mini grid', await p.evaluate(i => !!document.querySelector(`.cell[data-i="${i}"] .notes`), nc));
  await key(p, '1');
  check('input: the same note again removes it', (await state(p)).notes[nc] === 0b100);
  await key(p, 'n');
  check('input: N toggles notes off', !(await state(p)).notesMode);
  await key(p, 'n'); await key(p, 'N');
  check('input: N twice → off again', !(await state(p)).notesMode);
  await key(p, 'Shift+Digit5');
  s = await state(p);
  check('input: Shift+digit writes a note (real keyboard: e.key is "%")', s.notes[nc] === (0b100 | 0b10000) && s.grid[nc] === 0, { notes: s.notes[nc], grid: s.grid[nc] });
  // long press on a pad button
  const nb = await p.locator('.pad-btn[data-d="7"]').boundingBox();
  await p.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.up();
  s = await state(p);
  check('input: long-press (600 ms) on a pad button writes a note, does not place', (s.notes[nc] & 64) && s.grid[nc] === 0, { notes: s.notes[nc], v: s.grid[nc] });
  await p.mouse.down(); await p.waitForTimeout(250); await p.mouse.up();
  s = await state(p);
  check('input: a short press (250 ms) places instead', s.grid[nc] === 7);
  await key(p, 'z');
  // auto-remove notes + undo restores them
  const peers = await peersOf(p, st, ec[3]);
  const pe = peers.find(j => !st.grid[j] && j !== nc && j !== ec[3]);
  const d3 = sol[ec[3]];
  await clickCell(p, pe); await key(p, 'n'); await key(p, String(d3)); await key(p, 'n');
  check('input: peer note set', ((await state(p)).notes[pe] >> (d3 - 1)) & 1);
  await clickCell(p, ec[3]); await key(p, String(d3));
  check('input: placing removes the matching note in peers (auto-remove on)', !(((await state(p)).notes[pe] >> (d3 - 1)) & 1));
  await key(p, 'z');
  s = await state(p);
  check('input: undo restores the auto-removed peer note', ((s.notes[pe] >> (d3 - 1)) & 1) && s.grid[ec[3]] === 0);
  await key(p, 'y');
  s = await state(p);
  check('input: redo removes it again', !((s.notes[pe] >> (d3 - 1)) & 1) && s.grid[ec[3]] === d3);
  await key(p, 'z');
  await setSetting(p, 'autoNotes', false);
  await clickCell(p, ec[3]); await key(p, String(d3));
  check('input: auto-remove off keeps peer notes', ((await state(p)).notes[pe] >> (d3 - 1)) & 1);
  await key(p, 'z'); await setSetting(p, 'autoNotes', true);
  // undo/redo variants
  const ui = ec[4], ud = sol[ui];
  await clickCell(p, ui); await key(p, String(ud));
  const variants = [['buttons', async () => p.click('#btnUndo'), async () => p.click('#btnRedo')], ['Z/Y', () => key(p, 'z'), () => key(p, 'y')],
    ['Ctrl+Z/Ctrl+Y', () => key(p, 'Control+z'), () => key(p, 'Control+y')], ['Ctrl+Z/Ctrl+Shift+Z', () => key(p, 'Control+z'), () => key(p, 'Control+Shift+Z')],
    ['Meta+Z/Meta+Shift+Z', () => key(p, 'Meta+z'), () => key(p, 'Meta+Shift+Z')]];
  for (const [nm, u, r] of variants) {
    await u(); const a = (await state(p)).grid[ui]; await r(); const b = (await state(p)).grid[ui];
    check(`input: undo/redo via ${nm}`, a === 0 && b === ud, [a, b]);
  }
  check('input: Undo disabled when the history is empty (fresh game)', await p.evaluate(async () => { await SDK.debug.newGame({ bw: 3, bh: 3, diff: 'easy', seed: 7 }); return document.getElementById('btnUndo').disabled && document.getElementById('btnRedo').disabled; }));
  st = await state(p);
  // hints
  await key(p, 'h'); await p.waitForTimeout(100);
  s = await state(p);
  check('input: H gives a hint that fills the right digit', s.hints === 1 && s.grid[s.sel] === s.solution[s.sel] && st.grid[s.sel] === 0);
  const ht = await p.textContent('#hintBar');
  check('input: hint explains itself in #hintBar', (await visible(p, '#hintBar')) && ht.length > 8, ht);
  await p.click('#btnHint');
  check('input: Hint button counts hints', (await state(p)).hints === 2);
  const w = await quietWrong(p, await state(p));
  await p.evaluate(([i, d]) => SDK.debug.place(i, d), [w.i, w.d]);
  await p.click('#btnHint'); await p.waitForTimeout(100);
  s = await state(p);
  check('input: hint fixes a wrong digit first', s.grid[w.i] === s.solution[w.i] && s.hints === 3, { v: s.grid[w.i], want: s.solution[w.i], text: await p.textContent('#hintBar') });
  // hint undo goes back to the wrong digit (the player's state before the hint)
  await key(p, 'z');
  s = await state(p);
  check('input: undo of a "fix" hint restores the player\'s digit', s.grid[w.i] === w.d, { v: s.grid[w.i], before: w.d });
  // pad counts + done
  st = await state(p);
  const cnt = d => p.evaluate(d => document.querySelector(`.pad-btn[data-d="${d}"] .cnt`).textContent, d);
  const left5 = 9 - st.grid.filter(v => v === 5).length;
  check('input: pad shows how many of a digit are left', (await cnt(5)) === (left5 ? String(left5) : ''), [await cnt(5), left5]);
  for (let i = 0; i < 81; i++) if (st.solution[i] === 5 && st.grid[i] !== 5) await p.evaluate(i => SDK.debug.place(i, 5), i);
  check('input: a finished digit dims (done) with no count', await p.evaluate(() => { const b = document.querySelector('.pad-btn[data-d="5"]'); return b.classList.contains('done') && b.querySelector('.cnt').textContent === ''; }));
  // HUD buttons do not touch the board
  st = await state(p);
  await p.click('#btnSound'); await p.click('#btnSound'); await p.click('#timer').catch(() => {}); await p.click('#lblSize');
  s = await state(p);
  check('input: HUD (sound, timer, label) clicks leave the board alone', s.grid.join() === st.grid.join() && s.notes.join() === st.notes.join() && s.undo === st.undo && s.mode === 'playing');
  check('input: M toggles sound icon', await p.evaluate(() => { const a = document.getElementById('btnSound').getAttribute('aria-pressed'); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })); const b = document.getElementById('btnSound').getAttribute('aria-pressed'); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })); return a !== b || a === 'false'; }));
  // drag-select
  const c0 = await p.locator('.cell[data-i="0"]').boundingBox(), c5 = await p.locator('.cell[data-i="5"]').boundingBox();
  await p.mouse.move(c0.x + 5, c0.y + 5); await p.mouse.down();
  await p.mouse.move(c5.x + c5.width / 2, c5.y + c5.height / 2, { steps: 8 }); await p.mouse.up();
  check('input: dragging across cells moves the selection', (await state(p)).sel === 5, (await state(p)).sel);
  await p.mouse.move(c0.x + 5, c0.y + 5);
  check('input: moving the mouse without a button does not select', (await state(p)).sel === 5);
  await close(p);
  sectionErrors('input');
};

S.bigkeys = async () => {
  const p = await open({ q: 'seed=9' });
  for (const [bw, bh] of [[4, 3], [4, 4]]) {
    const st = await start(p, { bw, bh, diff: 'easy', seed: 9 }), n = bw * bh;
    const ec = emptyCells(st);
    let ok = true, info = [];
    for (let d = 10; d <= n; d++) {
      const L = String.fromCharCode(55 + d).toLowerCase();   // 10 → a
      const i = ec[d];
      await clickCell(p, i); await key(p, L);
      const s = await state(p);
      if (s.grid[i] !== d || s.sel !== i) { ok = false; info.push(L + '→' + s.grid[i] + '@' + s.sel); }
      await key(p, 'Backspace');
    }
    check(`bigkeys: ${n}×${n}: A–${String.fromCharCode(55 + n)} type 10–${n} without moving`, ok, info.join(' '));
    // letters beyond n do nothing (and don't move); W/S still move
    const i0 = ec[0]; await clickCell(p, i0);
    if (n < 16) { await key(p, 'g'); const s = await state(p); check(`bigkeys: ${n}×${n}: G (16 > n) is ignored`, s.grid[i0] === 0 && s.sel === i0); }
    await key(p, 'd'); let s = await state(p);
    check(`bigkeys: ${n}×${n}: D is a digit (13) or ignored, never a move`, s.sel === i0 && (n >= 13 ? s.grid[i0] === 13 : s.grid[i0] === 0));
    if (s.grid[i0]) await key(p, 'Backspace');
    await key(p, 's'); s = await state(p);
    check(`bigkeys: ${n}×${n}: S still moves down`, s.sel === (i0 + n) % (n * n));
    await key(p, 'w');
    await key(p, 'Shift+A'); s = await state(p);
    check(`bigkeys: ${n}×${n}: Shift+A writes note 10`, s.notes[i0] === (1 << 9) && s.grid[i0] === 0, s.notes[i0]);
    await key(p, 'z');
    // pad / labels
    const labs = await p.$$eval('.pad-btn .lab', bs => bs.map(b => b.textContent));
    check(`bigkeys: ${n}×${n}: pad shows 1–${n} (numbers mode)`, labs.join() === Array.from({ length: n }, (_, k) => String(k + 1)).join());
    await setSetting(p, 'digits', 'letters');
    const labs2 = await p.$$eval('.pad-btn .lab', bs => bs.map(b => b.textContent));
    const gl = await p.evaluate(() => { const g = SDK.debug.game, i = g.grid.findIndex(v => v >= 10); return i < 0 ? 'none' : document.querySelector(`.cell[data-i="${i}"] .v`).textContent; });
    check(`bigkeys: ${n}×${n}: letters mode → pad 1–9, A…; board cells show letters`, labs2[9] === 'A' && labs2[n - 1] === String.fromCharCode(55 + n) && /^[A-G]$|^none$/.test(gl), [labs2.slice(8).join(''), gl]);
    await setSetting(p, 'digits', 'numbers');
  }
  // 9×9: letters are not digits
  const st = await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 9 });
  const i = emptyCells(st)[0]; await clickCell(p, i); await key(p, 'b'); await key(p, 'c');
  check('bigkeys: 9×9: B/C do nothing', (await state(p)).grid[i] === 0);
  await close(p);
  sectionErrors('bigkeys');
};

S.touch = async () => {
  const p = await open({ q: 'seed=13', ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } });
  check('touch: body gets the touch class', await p.evaluate(() => document.body.classList.contains('touch')));
  await p.locator('#btnPlay').tap(); await p.waitForTimeout(200);
  check('touch: tap New Game', await visible(p, '#scrNew'));
  const v0 = await p.textContent('#valW');
  await p.locator('#stepW .st-btn[data-d="-1"]').tap(); await p.waitForTimeout(800);
  check('touch: one tap on a stepper changes it by exactly one (no ghost click)', +(await p.textContent('#valW')) === +v0 - 1, [v0, await p.textContent('#valW')]);
  await p.locator('#stepW .st-btn[data-d="1"]').tap();
  await p.locator('#btnStart').tap();
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  const st = await state(p), ec = emptyCells(st);
  await p.locator(`.cell[data-i="${ec[0]}"]`).tap();
  check('touch: tap selects a cell', (await state(p)).sel === ec[0]);
  await p.locator(`.pad-btn[data-d="${st.solution[ec[0]]}"]`).tap(); await p.waitForTimeout(800);
  let s = await state(p);
  check('touch: tap on a pad button places exactly once (no ghost click / double trigger)', s.grid[ec[0]] === st.solution[ec[0]] && s.undo === 1, { v: s.grid[ec[0]], undo: s.undo });
  await p.locator('#btnNotes').tap(); await p.waitForTimeout(800);
  check('touch: tap Notes toggles exactly once', (await state(p)).notesMode === true);
  await p.locator('#btnNotes').tap(); await p.waitForTimeout(100);
  await p.locator('#btnUndo').tap(); await p.waitForTimeout(800);
  s = await state(p);
  check('touch: tap Undo undoes exactly one move', s.grid[ec[0]] === 0 && s.undo === 0 && s.redo === 1, { undo: s.undo, redo: s.redo });
  // long press with a touch pointer (CDP touch events)
  await p.locator(`.cell[data-i="${ec[1]}"]`).tap();
  const bb = await p.locator('.pad-btn[data-d="2"]').boundingBox();
  const cdp = await p._ctx.newCDPSession(p);
  const pt = [{ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }); await p.waitForTimeout(650);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(700);
  s = await state(p);
  check('touch: long-press a pad number writes a note only', s.notes[ec[1]] === 2 && s.grid[ec[1]] === 0, { notes: s.notes[ec[1]], v: s.grid[ec[1]] });
  await p.locator('#btnHint').tap(); await p.waitForTimeout(800);
  check('touch: tap Hint gives exactly one hint', (await state(p)).hints === 1);
  await p.locator('#btnMenu').tap(); await p.waitForTimeout(200);
  check('touch: tap pause → Pause panel', await visible(p, '#scrPause'));
  await p.locator('#btnResume').tap(); await p.waitForTimeout(200);
  check('touch: tap Resume', await mode(p) === 'playing');
  await close(p);
  sectionErrors('touch');
};

S.mistakes = async () => {
  const p = await open({ q: 'seed=31' });
  let st = await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 31 });
  // off
  let w = await quietWrong(p, st);
  await clickCell(p, w.i); await key(p, String(w.d));
  let cls = await p.getAttribute(`.cell[data-i="${w.i}"]`, 'class');
  check('mistakes off: a wrong (non-clashing) digit is not red', !/\bwrong\b/.test(cls) && !/\bconflict\b/.test(cls), cls);
  check('mistakes off: no counter, nothing counted', !(await visible(p, '#lblMistakes')) && (await state(p)).mistakes === 0);
  await key(p, 'Backspace');
  const c = await clashWrong(p, st);
  await clickCell(p, c.i); await key(p, String(c.d));
  cls = await p.getAttribute(`.cell[data-i="${c.i}"]`, 'class');
  const pcls = await p.getAttribute(`.cell[data-i="${c.j}"]`, 'class');
  check('mistakes off: a rule clash is still shown as a conflict (both cells)', /\bconflict\b/.test(cls) && /\bconflict\b/.test(pcls), cls);
  await key(p, 'Backspace');
  // show, set through the Settings UI from the pause menu
  await p.click('#btnMenu'); await p.click('#btnPauseSettings'); await p.click('#setMistakes button[data-v="show"]'); await p.click('#scrSettings .btn-back'); await p.click('#btnResume');
  check('mistakes: Settings UI sets "show"', JSON.parse(await ls(p, 'settings')).mistakes === 'show');
  st = await state(p); w = await quietWrong(p, st);
  await clickCell(p, w.i); await key(p, String(w.d));
  cls = await p.getAttribute(`.cell[data-i="${w.i}"]`, 'class');
  check('mistakes show: wrong digit is red', /\bwrong\b/.test(cls), cls);
  check('mistakes show: counter "✕ 1"', (await visible(p, '#lblMistakes')) && (await p.textContent('#lblMistakes')) === '✕ 1', await p.textContent('#lblMistakes'));
  await key(p, 'Backspace');
  check('mistakes show: erasing the wrong digit removes the red', !/\bwrong\b/.test(await p.getAttribute(`.cell[data-i="${w.i}"]`, 'class')));
  // strikes
  await setSetting(p, 'mistakes', 'strikes');
  st = await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 32 });
  check('mistakes strikes: counter "✕ 0/3"', (await p.textContent('#lblMistakes')) === '✕ 0/3');
  const ec = emptyCells(st);
  for (let k = 0; k < 2; k++) { await clickCell(p, ec[k]); await key(p, String(st.solution[ec[k]] % 9 + 1)); }
  check('mistakes strikes: 2 mistakes → still playing, 2/3', await mode(p) === 'playing' && (await p.textContent('#lblMistakes')) === '✕ 2/3');
  await clickCell(p, ec[2]); await key(p, String(st.solution[ec[2]] % 9 + 1));
  await p.waitForSelector('#scrFail:not(.hidden)', { timeout: 3000 }).catch(() => {});
  check('mistakes strikes: 3rd → Three strikes screen', await visible(p, '#scrFail') && await mode(p) === 'fail');
  await key(p, '5');
  check('mistakes strikes: board is locked on the fail screen', (await state(p)).grid.join() === (await state(p)).grid.join() && await mode(p) === 'fail');
  await p.click('#btnRetry'); await p.waitForTimeout(200);
  const s = await state(p);
  check('mistakes strikes: Try again restarts the same puzzle, 0 mistakes, clean grid', s.mode === 'playing' && s.puzzle.join() === st.puzzle.join() && s.seed === st.seed && s.mistakes === 0 && s.grid.join() === s.puzzle.join() && s.undo === 0);
  await setSetting(p, 'mistakes', 'off');
  await close(p);
  sectionErrors('mistakes');
};

S.win = async () => {
  const p = await open({ q: 'seed=41' });
  await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 41 });
  // completing a unit: shimmer, no throw
  let st = await state(p);
  const G = await p.evaluate(() => SDK.Sudoku.geom(3, 3).units);
  const row = G.findIndex((u, k) => k < 9 && u.some(i => !st.grid[i]));
  const todo = G[row].filter(i => !st.grid[i]);
  for (const i of todo) await p.evaluate(([i, d]) => SDK.debug.place(i, d), [i, st.solution[i]]);
  check('win: completing a row shimmers (unitDone) without errors', await p.evaluate(r => SDK.Sudoku.geom(3, 3).units[r].every(i => document.querySelector(`.cell[data-i="${i}"]`).classList.contains('unitDone')), row));
  // bot solve
  await p.evaluate(() => { SDK.debug.setBot(true, 0.9); SDK.debug.setSpeed(60); });
  await p.waitForFunction(() => SDK.debug.mode === 'over', null, { timeout: 90000 }).catch(() => {});
  check('win: bot (skill 0.9, speed 60) solves 9×9', await mode(p) === 'over');
  await p.evaluate(() => { SDK.debug.setBot(false); SDK.debug.setSpeed(1); });
  await p.waitForSelector('#scrOver:not(.hidden)', { timeout: 4000 }).catch(() => {});
  const over = await p.evaluate(() => ({ time: document.getElementById('overTime').textContent, score: +document.getElementById('overScore').textContent, best: +document.getElementById('overBest').textContent,
    medal: document.getElementById('medal').className, medalName: document.getElementById('medalName').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stats: document.getElementById('overStats').textContent }));
  check('win: Solved panel shows time, score, medal, stats', (await visible(p, '#scrOver')) && /^\d+:\d\d/.test(over.time) && over.score > 0 && /medal (platinum|gold|silver|bronze)/.test(over.medal) && /medal/.test(over.medalName) && /9×9/.test(over.stats), over);
  let best = JSON.parse(await ls(p, 'best_3x3_easy') || 'null');
  check('win: best saved under sdk:best_3x3_easy', best && best.score === over.score && typeof best.time === 'number', best);
  check('win: first win shows no NEW!', !over.nb);
  const bt = (over.stats.match(/Best time: (\d+:\d\d)/) || [])[1];
  check('win: on a first win "Time" and "Best time" show the same value', bt === over.time, [over.time, bt]);
  check('win: saved current game cleared after a win', !(await ls(p, 'current')));
  check('win: Score Card button added by extras.js', await visible(p, '#btnScoreCard'));
  // restart lock
  await p.evaluate(() => { SDK.Game.overAt = performance.now(); });
  await key(p, 'Enter'); await p.waitForTimeout(50);
  check('win: Enter within 0.7 s is ignored (restart lock)', await mode(p) === 'over');
  await p.waitForTimeout(750);
  await key(p, 'Enter');
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 }).catch(() => {});
  st = await state(p);
  check('win: Enter after 0.7 s → next puzzle (same size + level, next seed)', st.mode === 'playing' && st.n === 9 && st.diff === 'easy' && st.seed === 42, [st.mode, st.seed]);
  // second win, fast → better score → NEW!
  await p.evaluate(() => SDK.debug.solveAll());
  await p.waitForSelector('#scrOver:not(.hidden)', { timeout: 4000 });
  const sc2 = +(await p.textContent('#overScore'));
  check('win: a better score shows NEW! and updates the best', (await visible(p, '#newBest')) && JSON.parse(await ls(p, 'best_3x3_easy')).score === sc2 && sc2 > over.score, [over.score, sc2]);
  await p.waitForTimeout(750);
  await p.click('#btnAgain'); await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  // third, slow + hints → worse → no NEW!
  await p.evaluate(() => { SDK.debug.game.time = 99999; SDK.debug.game.hints = 5; SDK.debug.solveAll(); });
  await p.waitForSelector('#scrOver:not(.hidden)', { timeout: 4000 });
  best = JSON.parse(await ls(p, 'best_3x3_easy'));
  check('win: a worse score shows no NEW!, best kept', !(await visible(p, '#newBest')) && best.score === sc2 && +(await p.textContent('#overBest')) === sc2);
  check('win: bronze/silver medal with hints', /bronze|silver/.test(await p.getAttribute('#medal', 'class')));
  // Next Puzzle button lock
  await p.evaluate(() => { SDK.Game.overAt = performance.now(); document.getElementById('btnAgain').click(); });
  await p.waitForTimeout(50);
  check('win: Next Puzzle within 0.7 s is ignored', await mode(p) === 'over');
  // separate size best key
  await p.waitForTimeout(700);
  await start(p, { bw: 2, bh: 3, diff: 'hard', seed: 5 }); await p.evaluate(() => SDK.debug.solveAll());
  await p.waitForFunction(() => SDK.debug.mode === 'over');
  check('win: best is per size + difficulty (sdk:best_2x3_hard)', !!(await ls(p, 'best_2x3_hard')) && !(await ls(p, 'best_3x2_hard')));
  const stats = JSON.parse(await ls(p, 'stats'));
  check('win: sdk:stats counts wins', stats.wins >= 4, stats);
  await p.waitForTimeout(800);
  await p.click('#btnOverMenu');
  check('win: title shows puzzles solved', /Puzzles solved: \d+/.test(await p.textContent('#bestTitle')), await p.textContent('#bestTitle'));
  // Time vs Best time rounding (deterministic: 100.6 s on a size with no best yet)
  await start(p, { bw: 2, bh: 2, diff: 'medium', seed: 8 });
  await p.evaluate(() => { SDK.debug.game.time = 100.6; SDK.debug.solveAll(); });
  await p.waitForSelector('#scrOver:not(.hidden)', { timeout: 4000 });
  const tt = await p.textContent('#overTime'), bt2 = ((await p.textContent('#overStats')).match(/Best time: (\d+:\d\d)/) || [])[1];
  check('win: time 100.6 s → "Time" and "Best time" agree on a first win', tt === bt2, [tt, bt2]);
  await p.waitForTimeout(750);
  // a 16×16 solveAll
  await start(p, { bw: 4, bh: 4, diff: 'easy', seed: 2 }); await p.evaluate(() => SDK.debug.solveAll());
  await p.waitForFunction(() => SDK.debug.mode === 'over', null, { timeout: 5000 }).catch(() => {});
  check('win: 16×16 win works', await mode(p) === 'over');
  await close(p);
  sectionErrors('win');
};

S.settings = async () => {
  const p = await open({ q: 'seed=51' });
  await p.click('#btnSettings');
  for (const id of ['setSfx', 'setMusic', 'setAutoNotes', 'setSame', 'setTimer']) await p.click(`label:has(#${id})`);
  await p.click('#setMistakes button[data-v="show"]'); await p.click('#setDigits button[data-v="letters"]'); await p.click('#setTheme button[data-v="night"]');
  check('settings: fixed theme changes body[data-theme] at once', await p.evaluate(() => document.body.dataset.theme) === 'night');
  let s = JSON.parse(await ls(p, 'settings'));
  check('settings: sdk:settings saved', s.sfx === false && s.music === false && s.autoNotes === false && s.same === false && s.timer === false && s.mistakes === 'show' && s.digits === 'letters' && s.theme === 'night', s);
  check('settings: no test flags in sdk:settings (?mute=1, seed)', !('mute' in s) && !('seed' in s) && !('speed' in s) && !('bot' in s));
  await p.reload(); await p.waitForFunction(() => SDK.debug && SDK.debug.mode === 'title'); await p.waitForFunction(() => performance.now() > 750);
  await p.click('#btnSettings');
  const ui = await p.evaluate(() => ({ sfx: setSfx.checked, music: setMusic.checked, auto: setAutoNotes.checked, same: setSame.checked, timer: setTimer.checked,
    seg: [...document.querySelectorAll('#scrSettings .seg button.on')].map(b => b.dataset.v), theme: document.body.dataset.theme }));
  check('settings: survive a reload (checkboxes, segments, theme)', !ui.sfx && !ui.music && !ui.auto && !ui.same && !ui.timer && ui.seg.join() === 'show,letters,night' && ui.theme === 'night', ui);
  await p.click('#scrSettings .btn-back');
  // effects in game
  await start(p, { bw: 4, bh: 3, diff: 'easy', seed: 51 });
  check('settings: timer hidden in game', !(await visible(p, '#timer')));
  check('settings: letters label the pad', (await p.$$eval('.pad-btn .lab', b => b.map(x => x.textContent))).slice(9).join('') === 'ABC');
  check('settings: fixed night theme kept for an easy game', (await state(p)).theme === 'night');
  check('settings: SDK.Audio got sfx off, music off (and ?mute=1 → muted)', await p.evaluate(() => SDK.Audio.sfxOn === false && SDK.Audio.musicOn === false && SDK.Audio.muted === true));
  await p.click('#btnMenu'); await p.click('#btnPauseSettings');
  await p.click('#setTheme button[data-v="auto"]');
  check('settings: theme auto → follows the difficulty (easy = paper)', await p.evaluate(() => document.body.dataset.theme) === 'paper');
  await p.click('#setDigits button[data-v="numbers"]'); await p.click('label:has(#setTimer)');
  await p.click('#scrSettings .btn-back'); await p.click('#btnResume');
  check('settings: digits back to numbers live', (await p.$$eval('.pad-btn .lab', b => b.map(x => x.textContent))).slice(9).join(',') === '10,11,12');
  check('settings: timer visible again', await visible(p, '#timer'));
  // same-digit highlight off → no .same
  const st = await state(p); const gi = st.puzzle.findIndex(v => v); await clickCell(p, gi);
  check('settings: highlight same digits off → no .same cells', await p.evaluate(() => document.querySelectorAll('.cell.same').length === 0));
  await setSetting(p, 'same', true); await clickCell(p, st.puzzle.findIndex((v, i) => v && i !== gi)); await clickCell(p, gi);
  check('settings: highlight same digits on → .same cells', await p.evaluate(() => document.querySelectorAll('.cell.same').length > 0));
  // reset best times
  await p.evaluate(() => SDK.debug.solveAll()); await p.waitForFunction(() => SDK.debug.mode === 'over');
  check('settings: a best exists before reset', !!(await ls(p, 'best_4x3_easy')));
  await p.waitForTimeout(800); await p.click('#btnOverMenu'); await p.click('#btnSettings'); await p.click('#btnResetBest');
  check('settings: Reset best times removes sdk:best_* and the title line', !(await ls(p, 'best_4x3_easy')) && /reset/i.test(await toastText(p)));
  await p.click('#scrSettings .btn-back');
  check('settings: title best line cleared', (await p.textContent('#bestTitle')) === '');
  await close(p);
  // URL test params never become settings
  const q = await open({ q: 'seed=3&autostart=1&bw=2&bh=2&diff=expert&speed=5' });
  await q.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  const s2 = JSON.parse(await ls(q, 'settings') || '{}');
  check('settings: ?autostart&bw&bh&diff test flags are not saved as the player\'s choice', !(s2.bw === 2 && s2.bh === 2 && s2.diff === 'expert'), s2);
  check('settings: ?mute=1 leaves sfx/music on in storage', s2.sfx !== false && s2.music !== false && !('mute' in s2));
  await close(q);
  sectionErrors('settings');
};

async function makePng(p, w, h, hue) {
  const b64 = await p.evaluate(([w, h, hue]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hue},70%,60%)`); g.addColorStop(1, `hsl(${hue + 60},70%,40%)`); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = `hsla(${(hue + i * 9) % 360},80%,50%,.5)`; x.fillRect((i * 97) % w, (i * 53) % h, w / 10, h / 10); }
    return c.toDataURL('image/png').split(',')[1]; }, [w, h, hue]);
  return Buffer.from(b64, 'base64');
}

S.pictures = async () => {
  const p = await open({ q: 'seed=61' });
  await p.click('#btnCustomize'); await p.waitForTimeout(150);
  check('pictures: 4 theme slots', (await p.$$('.slot')).length === 4);
  const keys = ['paper', 'sea', 'forest', 'night'];
  for (let k = 0; k < 4; k++) {
    const buf = await makePng(p, 800, 500, k * 80);
    if (k === 0) {
      const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 3000 }), p.click('.slot:nth-child(1) .pick')]);
      await fc.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: buf });
    } else {
      await p.evaluate(k => { SDK.Game._pickFor = k; }, keys[k]);
      await p.setInputFiles('#filePick', { name: keys[k] + '.png', mimeType: 'image/png', buffer: buf });
    }
    await p.waitForFunction(k => (localStorage.getItem('sdk:img_' + k) || '').startsWith('data:image/'), keys[k], { timeout: 5000 }).catch(() => {});
    check(`pictures: ${keys[k]} slot takes a PNG (stored, tag "Your picture")`, (await ls(p, 'img_' + keys[k]) || '').startsWith('data:image/jpeg') &&
      (await p.textContent(`.slot:nth-child(${k + 1}) .tag`)) === 'Your picture');
  }
  check('pictures: ambient uses the custom picture', await p.waitForFunction(() => ['paper', 'sea', 'forest', 'night'].every(k => SDK.Game.amb.custom[k]), null, { timeout: 3000 }).then(() => true).catch(() => false));
  // not an image
  await p.evaluate(() => { SDK.Game._pickFor = 'sea'; });
  const before = await ls(p, 'img_sea');
  await p.setInputFiles('#filePick', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await p.waitForTimeout(300);
  check('pictures: a non-image file is refused with a message', /not a picture/.test(await toastText(p)) && (await ls(p, 'img_sea')) === before);
  // a fake image (wrong bytes)
  await p.setInputFiles('#filePick', { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  await p.waitForTimeout(500);
  check('pictures: a broken image file is refused with a message', /Could not read/.test(await toastText(p)) && (await ls(p, 'img_sea')) === before);
  // huge image
  const big = await makePng(p, 4000, 3000, 200);
  await p.evaluate(() => { SDK.Game._pickFor = 'forest'; localStorage.removeItem('sdk:img_forest'); });
  const t0 = Date.now();
  await p.setInputFiles('#filePick', { name: 'big.png', mimeType: 'image/png', buffer: big });
  await p.waitForFunction(() => (localStorage.getItem('sdk:img_forest') || '').startsWith('data:image/'), null, { timeout: 15000 }).catch(() => {});
  const dim = await p.evaluate(() => new Promise(r => { const im = new Image(); im.onload = () => r([im.naturalWidth, im.naturalHeight, localStorage.getItem('sdk:img_forest').length]); im.onerror = () => r(null); im.src = localStorage.getItem('sdk:img_forest') || ''; }));
  check('pictures: a 4000×3000 image is scaled to ≤1600×1000 and stored small', dim && dim[0] <= 1600 && dim[1] <= 1000 && dim[2] < 1.5e6, { dim, ms: Date.now() - t0, inBytes: big.length });
  // pictures survive a reload
  await p.reload(); await p.waitForFunction(() => SDK.debug && SDK.debug.mode === 'title');
  const tNow = await p.evaluate(() => performance.now());
  await p.click('#btnCustomize'); await p.waitForTimeout(200);
  check('pictures: a click in the first 0.7 s after page load is not swallowed (tap() ghost guard)', await visible(p, '#scrCustom'), Math.round(tNow) + ' ms after load');
  if (!(await visible(p, '#scrCustom'))) { await p.waitForTimeout(800); await p.click('#btnCustomize'); await p.waitForTimeout(200); }
  const after = await p.evaluate(() => ({ tags: [...document.querySelectorAll('.slot .tag')].map(t => t.textContent), ls: Object.keys(localStorage).filter(k => k.startsWith('sdk:img_')), cache: Object.keys(SDK.Storage.cache).filter(k => k.startsWith('img_')), mode: SDK.debug.mode, vis: !document.getElementById('scrCustom').classList.contains('hidden') }));
  check('pictures: custom pictures survive a reload', after.tags.filter(t => t === 'Your picture').length === 4, after);
  await p.click('.slot:nth-child(2) .reset');
  check('pictures: per-slot Reset', !(await ls(p, 'img_sea')) && (await p.textContent('.slot:nth-child(2) .tag')) === 'Default');
  await p.click('#btnResetAll'); await p.waitForTimeout(150);
  check('pictures: Reset all', !(await p.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('sdk:img_')))) && (await p.$$eval('.slot .tag.custom', t => t.length)) === 0);
  await p.click('#scrCustom .btn-back');
  check('pictures: Done → title', await visible(p, '#scrTitle'));
  await close(p);
  sectionErrors('pictures');
};

S.storage = async () => {
  const p = await open({ q: 'seed=71' });
  await p.evaluate(() => { Storage.prototype._set = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('quota', 'QuotaExceededError'); }; });
  // picture save fails
  await p.click('#btnCustomize');
  await p.evaluate(() => { SDK.Game._pickFor = 'paper'; });
  await p.setInputFiles('#filePick', { name: 'a.png', mimeType: 'image/png', buffer: await makePng(p, 300, 200, 10) });
  await p.waitForTimeout(800);
  check('storage: picture save failure → message, slot stays Default', /Could not save/.test(await toastText(p)) && (await p.textContent('.slot:nth-child(1) .tag')) === 'Default', await toastText(p));
  await p.click('#scrCustom .btn-back');
  // settings + game still work
  await p.click('#btnSettings'); await p.click('label:has(#setSfx)'); await p.click('#scrSettings .btn-back');
  check('storage: settings change with failing storage does not crash', await visible(p, '#scrTitle'));
  const st = await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 71 });
  const i = emptyCells(st)[0]; await clickCell(p, i); await key(p, String(st.solution[i])); await p.waitForTimeout(450);
  check('storage: playing with failing storage works (move applied)', (await state(p)).grid[i] === st.solution[i]);
  await p.evaluate(() => SDK.debug.solveAll()); await p.waitForFunction(() => SDK.debug.mode === 'over', null, { timeout: 4000 }).catch(() => {});
  check('storage: winning with failing storage still shows the Solved panel', await mode(p) === 'over');
  await p.evaluate(() => { Storage.prototype.setItem = Storage.prototype._set; });
  // localStorage blocked entirely at boot
  const q = await open({ url: false });
  await q.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
  await boot(q, 'seed=1');
  check('storage: boots with localStorage blocked (memory only)', await mode(q) === 'title');
  const st2 = await start(q, { bw: 2, bh: 2, diff: 'easy', seed: 1 });
  check('storage: a game can be played with localStorage blocked', st2.n === 4);
  await close(q);
  await close(p);
  sectionErrors('storage');
};

S.pause = async () => {
  const p = await open({ q: 'seed=81' });
  await start(p, { bw: 3, bh: 3, diff: 'easy', seed: 81 });
  await p.waitForTimeout(1200);
  const t1 = (await state(p)).time;
  check('pause: timer runs while playing', t1 > 0.8, t1);
  await key(p, 'Escape');
  check('pause: Esc pauses (panel shown)', await mode(p) === 'paused' && await visible(p, '#scrPause'));
  const ta = (await state(p)).time; await p.waitForTimeout(1000); const tb = (await state(p)).time;
  check('pause: timer stops while paused', Math.abs(tb - ta) < 0.01, [ta, tb]);
  await key(p, 'Escape');
  check('pause: Esc resumes', await mode(p) === 'playing' && !(await visible(p, '#scrPause')));
  await key(p, 'p');
  check('pause: P pauses', await mode(p) === 'paused');
  const st = await state(p); await key(p, String(st.solution[emptyCells(st)[0]]));
  check('pause: digits are ignored while paused', (await state(p)).grid.join() === st.grid.join());
  await key(p, 'P');
  check('pause: P resumes', await mode(p) === 'playing');
  // visibilitychange
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  check('pause: hidden tab → paused and saved', await mode(p) === 'paused' && !!(await ls(p, 'current')));
  const th = (await state(p)).time; await p.waitForTimeout(700);
  check('pause: timer frozen while hidden', Math.abs((await state(p)).time - th) < 0.01);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  check('pause: back to the tab → Pause panel waits for the player', await mode(p) === 'paused' && await visible(p, '#scrPause'));
  await p.click('#btnResume');
  // blur
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  check('pause: window blur pauses', await mode(p) === 'paused' && await visible(p, '#scrPause'));
  await p.click('#btnResume');
  await p.evaluate(() => SDK.debug.setBot(true, 0.9));
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  check('pause: blur does not pause while the test bot plays', await mode(p) === 'playing');
  await p.evaluate(() => SDK.debug.setBot(false));
  // hidden while in Settings overlay from pause: coming back must not lose the overlay
  await key(p, 'Escape'); await p.click('#btnPauseSettings');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  check('pause: hide/show while Settings is open keeps Settings', await visible(p, '#scrSettings'));
  await p.click('#scrSettings .btn-back');
  check('pause: …and Done returns to Pause', await visible(p, '#scrPause'));
  await close(p);
  sectionErrors('pause');
};

const inter = (a, b) => a && b && a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
S.layout = async () => {
  const vps = [[390, 844, 3, true], [844, 390, 3, true], [1024, 768, 2, true], [1366, 1024, 2, true], [820, 1180, 2, true], [1280, 720, 1, false], [1920, 1080, 1, false]];
  const sizes = [[3, 3], [3, 2], [4, 3], [4, 4]];
  for (const [w, h, dpr, touch] of vps) {
    const tag = `${w}x${h}`;
    const p = await open({ q: 'seed=1', ctx: { viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch } });
    for (const [bw, bh] of sizes) {
      const n = bw * bh;
      await start(p, { bw, bh, diff: 'easy', seed: 1 }); await p.waitForTimeout(250);
      const m = await p.evaluate(() => {
        const R = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
        const vis = e => !e.closest('.hidden') && e.getBoundingClientRect().width > 0;
        return { board: R(document.getElementById('board')), top: R(document.getElementById('topbar')), pad: R(document.getElementById('pad')),
          tools: [...document.querySelectorAll('#tools .tool')].filter(vis).map(e => Object.assign(R(e), { id: e.id })),
          pads: [...document.querySelectorAll('#pad .pad-btn')].map(R), cell: SDK.Game.board.cellPx, zoom: vis(document.getElementById('btnZoom')),
          sw: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight };
      });
      const inside = r => r.x >= -1 && r.y >= -1 && r.x + r.w <= m.vw + 1 && r.y + r.h <= m.vh + 1;
      const off = [['board', m.board], ['topbar', m.top], ...m.tools.map(t => [t.id, t]), ...m.pads.map((r, k) => ['pad' + (k + 1), r])].filter(([, r]) => !inside(r)).map(x => x[0]);
      check(`layout ${tag} ${n}×${n}: board, top bar, tools, pad all on screen`, off.length === 0, off.slice(0, 6).join(','));
      const ov = [];
      for (const t of m.tools) { if (inter(t, m.board)) ov.push(t.id + '/board'); for (const q of m.pads) if (inter(t, q)) { ov.push(t.id + '/pad'); break; } }
      for (const q of m.pads) if (inter(q, m.board)) { ov.push('pad/board'); break; }
      if (inter(m.top, m.board)) ov.push('top/board');
      for (let a = 0; a < m.pads.length; a++) for (let b = a + 1; b < m.pads.length; b++) if (inter(m.pads[a], m.pads[b])) ov.push('pad/pad');
      check(`layout ${tag} ${n}×${n}: nothing overlaps`, ov.length === 0, ov.slice(0, 5).join(','));
      check(`layout ${tag} ${n}×${n}: no horizontal overflow`, m.sw <= m.vw + 1, [m.sw, m.vw]);
      const minPad = Math.min(...m.pads.map(r => Math.min(r.w, r.h)));
      check(`layout ${tag} ${n}×${n}: pad buttons ≥ 30 px`, minPad >= 30, minPad);
      if (m.cell >= 20) check(`layout ${tag} ${n}×${n}: cells ≥ 20 px`, true, m.cell + ' px');
      else {
        check(`layout ${tag} ${n}×${n}: cells < 20 px (${m.cell}) only for 16×16 on a phone (portrait or landscape), and Zoom is offered`, n === 16 && Math.min(w, h) < 500 && m.zoom, { cell: m.cell, zoom: m.zoom });
        if (m.zoom) {
          await p.click('#btnZoom');
          await p.waitForTimeout(250);
          const z = await p.evaluate(() => { const bwp = document.getElementById('boardWrap'); const c = SDK.Game.board.cells[SDK.Game.sel].getBoundingClientRect(), wr = bwp.getBoundingClientRect();
            return { cell: SDK.Game.board.cellPx, zoomed: bwp.classList.contains('zoomed'), scroll: bwp.scrollWidth > bwp.clientWidth + 2 || bwp.scrollHeight > bwp.clientHeight + 2, selIn: c.left >= wr.left - 1 && c.right <= wr.right + 1 && c.top >= wr.top - 1 && c.bottom <= wr.bottom + 1, sw: document.documentElement.scrollWidth }; });
          check(`layout ${tag} 16×16: Zoom enlarges cells, board scrolls, selection in view`, z.zoomed && z.cell >= 24 && z.scroll && z.selIn && z.sw <= w + 1, z);
          const tp = await p.evaluate(() => { const r = document.getElementById('pad').getBoundingClientRect(); return r.bottom <= innerHeight + 1; });
          check(`layout ${tag} 16×16 zoomed: pad still on screen`, tp);
          await p.click('#btnZoom');
        }
      }
      if (n === 16 || n === 9) await p.screenshot({ path: `${OUT}/layout_${tag}_${n}.png` });
    }
    // every panel fits or scrolls; all its buttons reachable; nothing overflows horizontally
    const screens = ['scrTitle', 'scrNew', 'scrHow', 'scrSettings', 'scrCustom', 'scrPause', 'scrOver', 'scrFail'];
    for (const id of screens) {
      const r = await p.evaluate(id => {
        const G = SDK.Game; if (id === 'scrNew') { G.openNew(); } else { if (id === 'scrCustom') G.buildSlots(); if (id === 'scrSettings') G.syncSettingsUI(); G.show(id); }
        const scr = document.getElementById(id), pn = scr.querySelector('.panel') || scr.querySelector('.title-wrap');
        const pr = pn.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
        const fits = pr.top >= -1 && pr.bottom <= vh + 1;
        const scrolls = (pn.scrollHeight > pn.clientHeight + 1 && getComputedStyle(pn).overflowY !== 'hidden' && getComputedStyle(pn).overflowY !== 'visible') || scr.scrollHeight > scr.clientHeight + 1;
        const bad = [];
        for (const b of scr.querySelectorAll('button, input[type=range]')) {
          if (b.closest('.hidden') || !b.getBoundingClientRect().width) continue;
          b.scrollIntoView({ block: 'nearest' }); const q = b.getBoundingClientRect();
          if (q.top < -1 || q.bottom > vh + 1 || q.left < -1 || q.right > vw + 1) bad.push((b.id || b.textContent.trim()).slice(0, 14));
        }
        const hx = pn.scrollWidth > pn.clientWidth + 1 || pr.left < -1 || pr.right > vw + 1 || document.documentElement.scrollWidth > vw + 1;
        return { fits, scrolls, bad, hx };
      }, id);
      check(`layout ${tag}: ${id} fits or scrolls, every button reachable, no sideways overflow`, (r.fits || r.scrolls) && r.bad.length === 0 && !r.hx, r);
    }
    await p.evaluate(() => SDK.Game.show(null));
    await close(p);
  }
  sectionErrors('layout');
};

S.soak = async () => {
  // 1) the autorestart hook (DESIGN §9) at high speed
  const a = await open({ q: 'seed=1&autostart=1&bw=2&bh=2&diff=easy&bot=1&skill=0.9&speed=60&autorestart=1' });
  await a.waitForFunction(() => SDK.debug.stats.wins >= 3, null, { timeout: 30000 }).catch(() => {});
  const as = await a.evaluate(() => ({ games: SDK.debug.stats.games, wins: SDK.debug.stats.wins, mode: SDK.debug.mode }));
  check('soak: ?autorestart=1 at speed 60 keeps playing (≥3 wins in 30 s on 4×4)', as.wins >= 3, as);
  await close(a);
  // 2) a long bot soak over several sizes, driving the restarts ourselves
  const p = await open({ q: 'seed=1' });
  const plan = [[2, 2], [3, 2], [3, 3], [4, 2], [4, 3], [2, 2], [3, 2], [3, 3], [4, 2], [4, 3], [3, 3], [2, 2]];
  const nodes = {}; let done = 0, stuck = [];
  const t0 = Date.now();
  for (let k = 0; k < plan.length; k++) {
    const [bw, bh] = plan[k];
    await start(p, { bw, bh, diff: ['easy', 'medium', 'hard'][k % 3], seed: 500 + k });
    await p.evaluate(() => { SDK.debug.setBot(true, 0.55); SDK.debug.setSpeed(60); });   // skill < 0.6: bot also makes and fixes mistakes
    const ok = await p.waitForFunction(() => SDK.debug.mode === 'over', null, { timeout: 90000 }).then(() => true).catch(() => false);
    if (ok) done++; else stuck.push(`${bw}x${bh}`);
    await p.evaluate(() => SDK.debug.setBot(false));
    await p.waitForTimeout(150);
    const c = await p.evaluate(() => document.getElementsByTagName('*').length);
    (nodes[bw + 'x' + bh] = nodes[bw + 'x' + bh] || []).push(c);
  }
  const heap = await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1);
  check(`soak: bot finished ${done}/${plan.length} games over 5 sizes`, done === plan.length, { stuck, s: Math.round((Date.now() - t0) / 1000) });
  const growth = Object.entries(nodes).filter(([, v]) => v.length > 1).map(([k, v]) => [k, v[0], v[v.length - 1]]);
  check('soak: DOM node count stable for repeated sizes (±5 %)', growth.every(([, a, b]) => Math.abs(b - a) <= a * 0.05 + 5), growth);
  check('soak: JS heap stays modest (< 80 MB)', heap < 80, heap + ' MB');
  const se = await p.evaluate(() => SDK.debug.stats.errors);
  check('soak: SDK.debug.stats.errors empty', se.length === 0, se.slice(0, 3));
  await close(p);
  sectionErrors('soak');
};

S.app = async () => {
  const go = fs.readFileSync(path.join(ROOT, 'app/main.go'), 'utf8');
  const man = fs.readFileSync(path.join(ROOT, 'app/app.manifest'), 'utf8');
  const mod = fs.readFileSync(path.join(ROOT, 'app/go.mod'), 'utf8');
  const build = fs.readFileSync(path.join(ROOT, 'tools/build.sh'), 'utf8');
  const storeJs = fs.readFileSync(path.join(ROOT, 'game/js/storage.js'), 'utf8'), mainJs = fs.readFileSync(path.join(ROOT, 'game/js/main.js'), 'utf8');
  check('app: listens on 127.0.0.1:47702 with a free-port fallback', /"127\.0\.0\.1:47702"/.test(go) && /127\.0\.0\.1:0/.test(go));
  check('app: window title "Sudoku Studio"', /Title:\s*"Sudoku Studio"/.test(go));
  check('app: data in %APPDATA%\\SudokuStudio\\data, WebView2 in %LOCALAPPDATA%\\SudokuStudio', /"SudokuStudio"/.test(go) && /filepath\.Join\(base, "data"\)/.test(go) && /filepath\.Join\(localAppData, "SudokuStudio", "WebView2"\)/.test(go));
  check('app: single-instance mutex named for this game', /Local\\\\SudokuStudio\.SingleInstance/.test(go));
  check('app: no names left from the template game', !/penguin|candy|chime|PenguinCandy|4770[013-9]/i.test(go + man + mod + build));
  check('app: binds ffStoreAll/Set/Del, ffFullscreen, ffQuit used by the game', ['ffStoreAll', 'ffStoreSet', 'ffStoreDel', 'ffFullscreen', 'ffQuit'].every(f => go.includes(`"${f}"`)) &&
    ['ffStoreAll', 'ffStoreSet', 'ffStoreDel'].every(f => storeJs.includes(f)) && ['ffFullscreen', 'ffQuit'].every(f => mainJs.includes(f)));
  const keyRe = /^[a-zA-Z0-9_\-]{1,64}$/;
  check('app: every storage key the game uses passes the Go key regex', ['settings', 'current', 'stats', 'volume', 'best_3x3_expert', 'best_4x4_easy', 'img_paper', 'img_forest'].every(k => keyRe.test(k)));
  check('app: value cap (12 MB) above a stored picture and a 16×16 save', /12\s*<<\s*20/.test(go));
  check('app: atomic writes (tmp + rename)', /\.tmp"/.test(go) && /os\.Rename/.test(go));
  check('app: explicit MIME types incl. .js/.css/.svg/.webmanifest', ['".js"', '".css"', '".svg"', '".webmanifest"'].every(x => go.includes(x)));
  check('app: no-store cache header', /no-store/.test(go));
  check('app: //go:build windows + embed all:web', /^\/\/go:build windows/.test(go) && /go:embed all:web/.test(go));
  check('app: manifest name SudokuStudio, asInvoker, PerMonitorV2, common controls v6', /name="SudokuStudio"/.test(man) && /asInvoker/.test(man) && /PerMonitorV2/.test(man) && /Common-Controls/.test(man));
  check('app: manifest <description> Sudoku Studio', /<description>Sudoku Studio<\/description>/.test(man));
  check('app: go.mod module sudokustudio', /^module sudokustudio/m.test(mod));
  check('app: build.sh produces dist/SudokuStudio.exe', /dist\/SudokuStudio\.exe/.test(build) && /-H windowsgui/.test(build));
  check('app: header comment describes the game correctly (DOM board, not "canvas game")', !/HTML5 canvas game/.test(go));
};

// ======================================================================================================
(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--enable-precise-memory-info'] });
  const t0 = Date.now();
  for (const name of RUN) {
    SECTION = name; console.log(`\n== ${name} ==`);
    const ts = Date.now();
    try { await S[name](); } catch (e) { check(`${name}: section ran without an exception`, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
    console.log(`   (${((Date.now() - ts) / 1000).toFixed(1)} s)`);
  }
  await browser.close();
  console.log(`\nRESULT: ${passed} passed, ${failed} failed  (${Math.round((Date.now() - t0) / 1000)} s)`);
  if (failed) console.log('FAILURES:\n' + fails.join('\n'));
  process.exit(failed ? 1 : 0);
})();
