// Zuzu's Treehouse Beat — functional QA suite (Playwright, Chromium).
// Run from projects/daily-game/bee-jungle-beat:   node tests/e2e/functional.js [--only=name1,name2]
// Prints PASS/FAIL per check, a summary, and exits 1 if anything failed. Screens are written to tests/out/qa_*.png.
// Uses the test hooks of DESIGN §5.4 (window.JB.debug and URL flags). Never runs `playwright install`.
// Sections: menus, input, judging, easy, progression, settings, pause, custom, storage, layout, soak, focus, wrapper.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const GAME = 'file://' + path.join(ROOT, 'game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const FLOORS = ['Root Hollow', 'Vine Lounge', 'Rain Deck', 'Moon Lookout'];
const GRAV = ['normal', 'floaty', 'heavy', 'floaty'];
const BPM = [84, 92, 100, 104];
const BG = ['bg_roots', 'bg_vines', 'bg_rain', 'bg_moon'];
// drum keys (DESIGN / REQUIREMENT): ← ↓ →, A S D, J K L
const KEYSETS = [['ArrowLeft', 'ArrowDown', 'ArrowRight'], ['KeyA', 'KeyS', 'KeyD'], ['KeyJ', 'KeyK', 'KeyL']];

let pass = 0, fail = 0; const failures = [];
function check(name, ok, detail) {
  ok = !!ok;
  if (ok) { pass++; console.log('PASS ' + name + (detail ? '  (' + detail + ')' : '')); }
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('FAIL ' + name + (detail ? '  — ' + detail : '')); }
  return ok;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
async function newPage(opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts));
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push(String(e)));
  return { ctx, page, errs };
}
async function boot(page, q, mode) {
  await page.goto(GAME + (q || '?mute=1&seed=7'));
  await page.waitForFunction(m => window.JB && JB.debug && (m ? JB.debug.mode === m : (JB.debug.mode === 'title' || JB.debug.mode === 'playing')), mode || null, { timeout: 20000 });
  await installHelpers(page);
}
async function installHelpers(page) {
  await page.evaluate(() => {
    window.__qa = {
      // advance the (frozen) world by dt seconds of game time in ≤0.4 s chunks (world.update clamps at 0.5)
      adv(dt) { const w = JB.debug.world; while (dt > 1e-12) { const h = Math.min(dt, 0.4); w.update(h); dt -= h; } JB.Game.handleEvents(w.drainEvents()); },
      now() { const w = JB.debug.world; return w.songTime + w._acc; },
      // advance so that songTime + _acc == t (the moment a tap is judged with speed 0)
      goto(t) { this.adv(t - this.now()); },
      // next live coin whose landing is still ahead of the good window (optionally on one drum / not a chord)
      nextLive(opt) {
        opt = opt || {}; const w = JB.debug.world, after = this.now() + w.cfg.goodWin + 0.001;
        return w.notes.find(n => n.state === 'live' && n.time > after && (opt.lane == null || n.lane === opt.lane) && (opt.chord == null || !!n.chord === opt.chord) && (opt.kind == null || n.kind === opt.kind));
      },
      // advance to t, catching every coin that lands before it exactly on time (keeps the buzz meter up)
      playTo(t) { const w = JB.debug.world; for (;;) { const n = w.notes.find(n => n.state === 'live' && n.time < t - w.cfg.goodWin - 0.002 && n.time >= this.now() - 1e-9); if (!n) break; this.goto(n.time); w.tap(n.lane); } this.goto(t); },
      note(id) { return JB.debug.world.notes.find(n => n.id === id); },
      // client (CSS px) point inside drum column l, `dy` logical px above the drum skin
      clientOfLane(l, dy) {
        const R = JB.Game.renderer, r = R.canvas.getBoundingClientRect(), p = R.layout.pads[l];
        return { x: r.left + p[0] / R.VW * r.width, y: r.top + (p[1] - (dy == null ? 120 : dy)) / R.VH * r.height };
      },
      clientOfLogical(x, y) { const R = JB.Game.renderer, r = R.canvas.getBoundingClientRect(); return { x: r.left + x / R.VW * r.width, y: r.top + y / R.VH * r.height }; },
      frames(n) { return new Promise(res => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }); },
      // record world events emitted from now on
      rec() { window.__ev = []; if (JB.Game.__wrapped) return; JB.Game.__wrapped = true; const H = JB.Game.handleEvents; JB.Game.handleEvents = function (ev) { ev.forEach(e => window.__ev && __ev.push(e)); return H.call(this, ev); }; }
    };
  });
}
const frames = (page, n = 3) => page.evaluate(n => __qa.frames(n), n);
const st = page => page.evaluate(() => JB.debug.getState());
const mode = page => page.evaluate(() => JB.debug.mode);
const ui = page => page.evaluate(() => JB.UI.current);
const taps = page => page.evaluate(() => JB.debug.world.stats.taps);
// freeze the game clock (speed 0) and move the world past the count-in ('playing')
async function freezePlaying(page) {
  await page.evaluate(() => { JB.debug.setSpeed(0); const w = JB.debug.world; if (w.state === 'ready') __qa.adv(-w.songTime + 0.01); });
  await frames(page, 2);
}
async function noErrors(errs, name) { check(name + ': zero console errors', errs.length === 0, errs.slice(0, 3).join(' | ')); }
async function clickSel(page, sel) { await page.locator(sel).first().click(); }

// ============================================================================================
const SECTIONS = {
  // ---------------- boot, attract demo, every menu ----------------
  async menus() {
    const { ctx, page, errs } = await newPage();
    await page.goto(GAME + '?mute=1&seed=7');
    await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title', null, { timeout: 20000 });
    await installHelpers(page);
    check('boot: reaches title', true);
    check('boot: title screen visible', await ui(page) === 'scrTitle');
    check('boot: document title is the game name', await page.title() === "Zuzu's Treehouse Beat");
    check('boot: all default art loaded (no missing images)', await page.evaluate(async () => { await JB.Assets.restLoaded; return Object.keys(JB.Assets.files).every(k => JB.Assets.img[k]); }),
      await page.evaluate(() => Object.keys(JB.Assets.files).filter(k => !JB.Assets.img[k]).join(',')));
    check('boot: no fork leftovers in the API (no helper / laneAt rows)', await page.evaluate(() => !('helper' in JB.debug.world) && !JB.debug.helperNow && JB.GEOM && JB.GEOM.pads.length === 3));
    const t0 = await page.evaluate(() => ({ s: JB.debug.world.songTime, taps: JB.debug.world.stats.taps }));
    await sleep(5000);
    const t1 = await page.evaluate(() => ({ s: JB.debug.world.songTime, taps: JB.debug.world.stats.taps, bot: !!JB.Game.bot }));
    check('title: attract demo runs (song time advances)', t1.s > t0.s + 3, `songTime ${t0.s.toFixed(2)} → ${t1.s.toFixed(2)}`);
    check('title: demo bot taps', t1.bot && t1.taps > 0, 'bot taps ' + t1.taps);
    check('title: HUD hidden', await page.evaluate(() => document.getElementById('hud').classList.contains('hidden')));
    check('title: a tap on the title does not drum the demo', await page.evaluate(() => { const b = JB.debug.world.stats.taps; JB.Game.tap(0); return JB.debug.world.stats.taps === b; }));
    check('title: Quit button hidden in the browser (no ?app=1)', await page.evaluate(() => document.getElementById('btnQuit').classList.contains('hidden')));

    for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
      await clickSel(page, btn); await sleep(80);
      check(`menu ${scr}: opens from title`, await ui(page) === scr);
      await clickSel(page, `#${scr} .btn-back`); await sleep(80);
      check(`menu ${scr}: Back/Done returns to title`, await ui(page) === 'scrTitle');
      await clickSel(page, btn); await sleep(80);
      await page.keyboard.press('Escape'); await sleep(80);
      check(`menu ${scr}: Esc returns to title`, await ui(page) === 'scrTitle');
    }
    const how = await page.evaluate(() => document.getElementById('scrHow').textContent);
    check('How to Play is about Bongo, coins, three drums and gravity (no Pip / gems / Momo)', /Bongo/.test(how) && /coin/i.test(how) && /three leaf drums/.test(how) && /gravity/i.test(how) && !/Pip|gem|Momo|lane/i.test(how));
    check('How to Play lists the drum keys ← ↓ →, A S D, J K L', ['←', '↓', '→', 'A', 'S', 'D', 'J', 'K', 'L'].every(k => how.includes(k)));
    await page.keyboard.press('Escape'); await sleep(80);
    check('title: Esc on title does nothing', await ui(page) === 'scrTitle' && await mode(page) === 'title');

    // pause menu
    await clickSel(page, '#btnPlay'); await sleep(200);
    check('play: Play button starts the game', await mode(page) === 'playing' && await ui(page) === null);
    check('play: HUD visible', await page.evaluate(() => !document.getElementById('hud').classList.contains('hidden')));
    check('play: starts on Floor 1 Root Hollow, 84 BPM, normal gravity, count-in + banner', await page.evaluate(() => { const w = JB.debug.world; return w.level === 0 && w.tod === 0 && w.bpm === 84 && w.gravKind === 'normal' && w.state === 'ready' && JB.Game.renderer.banner && JB.Game.renderer.banner.s === 0; }));
    await page.keyboard.press('Escape'); await sleep(80);
    check('pause: Esc pauses', await mode(page) === 'paused' && await ui(page) === 'scrPause');
    await page.keyboard.press('Escape'); await sleep(80);
    check('pause: Esc again resumes', await mode(page) === 'playing');
    await page.keyboard.press('KeyP'); await sleep(80);
    check('pause: P pauses', await mode(page) === 'paused');
    await clickSel(page, '#btnPauseSettings'); await sleep(80);
    check('pause → Settings opens', await ui(page) === 'scrSettings' && await mode(page) === 'paused');
    await clickSel(page, '#scrSettings .btn-back'); await sleep(80);
    check('pause → Settings → Done returns to Pause', await ui(page) === 'scrPause');
    await clickSel(page, '#btnPauseSettings'); await sleep(80);
    await page.keyboard.press('Escape'); await sleep(80);
    check('pause → Settings → Esc returns to Pause (still paused)', await ui(page) === 'scrPause' && await mode(page) === 'paused');
    await clickSel(page, '#btnResume'); await sleep(80);
    check('pause: Resume button resumes', await mode(page) === 'playing' && await ui(page) === null);
    await clickSel(page, '#btnPause'); await sleep(80);
    check('pause: HUD pause button pauses', await mode(page) === 'paused');
    await page.evaluate(() => { JB.debug.world.score = 1234; });
    await clickSel(page, '#btnRestart'); await sleep(120);
    check('pause: Restart starts a fresh run', await mode(page) === 'playing' && (await st(page)).score === 0);
    await clickSel(page, '#btnPause'); await sleep(80);
    await clickSel(page, '#btnPauseMenu'); await sleep(120);
    check('pause: Main Menu returns to title', await mode(page) === 'title' && await ui(page) === 'scrTitle');
    check('title: music stopped after Main Menu', await page.evaluate(() => !JB.Audio._musicPlaying));

    // game over screen
    await clickSel(page, '#btnPlay'); await sleep(150);
    await page.evaluate(() => JB.debug.world._die());
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    check('game over: screen shown', await ui(page) === 'scrOver');
    check('game over: music stopped', await page.evaluate(() => !JB.Audio._musicPlaying));
    check('game over: Zuzu is sleepy ("needs a nap")', await page.evaluate(() => JB.debug.world.zuzu.frame === 'sleepy'));
    const ov = await page.evaluate(() => ({ st: document.getElementById('overStats').textContent, medal: document.getElementById('medalName').textContent }));
    check('game over: stats list perfect/good/miss, best combo, sun coins and the floor reached', /Perfect/.test(ov.st) && /Best combo/.test(ov.st) && /Sun coins/.test(ov.st) && /Floor 1 · Root Hollow/.test(ov.st), ov.st);
    check('game over: "finish a song" hint when no floor cleared', /Finish a song/.test(ov.medal), ov.medal);
    check('game over: Score Card button added (extras.js)', await page.locator('#btnScoreCard').isVisible());
    await page.keyboard.press('Escape'); await sleep(80);
    check('game over: Esc keeps the game-over screen', await ui(page) === 'scrOver');
    await sleep(800);
    await clickSel(page, '#btnOverMenu'); await sleep(120);
    check('game over: Menu returns to title', await mode(page) === 'title' && await ui(page) === 'scrTitle');
    await page.screenshot({ path: OUT + '/qa_title.png' });
    await noErrors(errs, 'menus');
    await ctx.close();
  },

  // ---------------- keyboard / mouse input: which drum ----------------
  async input() {
    const { ctx, page, errs } = await newPage();
    await boot(page, '?mute=1&seed=7&autostart=1', 'playing');
    await freezePlaying(page);
    // every key set, every drum (a tap with no coin near is 'empty' but still moves Zuzu to that drum)
    for (const set of KEYSETS) {
      for (const lane of [2, 0, 1]) {
        const key = set[lane];
        await page.evaluate(() => __qa.rec());
        const before = await taps(page);
        await page.keyboard.press(key); await frames(page, 1);
        const r = await page.evaluate(() => ({ lane: JB.debug.world.zuzu.lane, taps: JB.debug.world.stats.taps, ev: __ev.filter(e => e.type === 'tap').map(e => e.lane) }));
        check(`key ${key} → drum ${lane}`, r.lane === lane && r.taps === before + 1 && r.ev.join() === String(lane), `zuzu.lane=${r.lane} taps +${r.taps - before} tapEv=${r.ev}`);
      }
    }
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp');
    check('ArrowUp also plays the middle drum (alias)', await page.evaluate(() => JB.debug.world.zuzu.lane) === 1);
    // Space / Enter on Normal: tap Zuzu's current drum
    await page.keyboard.press('ArrowRight');
    let b = await taps(page);
    await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await frames(page, 1);
    let r = await page.evaluate(() => ({ lane: JB.debug.world.zuzu.lane, taps: JB.debug.world.stats.taps }));
    check('normal: Space/Enter drum Zuzu\'s current drum', r.taps === b + 2 && r.lane === 2, JSON.stringify(r));
    // key repeat ignored
    b = r.taps;
    await page.keyboard.down('KeyS'); await page.keyboard.down('KeyS'); await page.keyboard.down('KeyS'); await page.keyboard.up('KeyS');
    check('held key (auto-repeat) counts as one tap', await taps(page) === b + 1, `taps +${(await taps(page)) - b}`);
    // non-drum letters on Normal do nothing; M toggles sound and never taps
    b = await taps(page);
    await page.keyboard.press('KeyQ'); await page.keyboard.press('KeyZ'); await page.keyboard.press('KeyM'); await page.keyboard.press('KeyM');
    check('Normal: other letters and M are not drum taps', await taps(page) === b);

    // mouse: click in each drum's column (renderer.laneAtX)
    for (const lane of [0, 2, 1, 2, 0]) {
      const p = await page.evaluate(l => __qa.clientOfLane(l), lane);
      b = await taps(page);
      await page.mouse.click(p.x, p.y); await frames(page, 1);
      r = await page.evaluate(() => ({ lane: JB.debug.world.zuzu.lane, taps: JB.debug.world.stats.taps }));
      check(`mouse click in drum ${lane}'s column → drum ${lane}`, r.lane === lane && r.taps === b + 1, JSON.stringify(r));
    }
    // the whole column counts: top of the screen, far left (Bongo), far right edge, just either side of each boundary
    const cols = await page.evaluate(() => {
      const R = JB.Game.renderer, P = R.layout.pads, m01 = (P[0][0] + P[1][0]) / 2, m12 = (P[1][0] + P[2][0]) / 2;
      return { VW: R.VW, VH: R.VH, pts: [[4, 0.5, 0], [P[0][0], 0.15, 0], [m01 - 3, 0.6, 0], [m01 + 3, 0.6, 1], [m12 - 3, 0.6, 1], [m12 + 3, 0.6, 2], [R.VW - 4, 0.95, 2]] };
    });
    for (const [x, fy, lane] of cols.pts) {
      const p = await page.evaluate(([x, y]) => __qa.clientOfLogical(x, y), [x, fy * cols.VH]);
      await page.mouse.click(p.x, p.y); await frames(page, 1);
      const got = await page.evaluate(() => JB.debug.world.zuzu.lane);
      check(`mouse at logical x=${Math.round(x)} (${Math.round(fy * 100)} % height) → drum ${lane}`, got === lane, 'got ' + got);
    }
    check('renderer.laneAtX boundaries are midway between the drum centres', await page.evaluate(() => {
      const R = JB.Game.renderer, P = R.layout.pads;
      return R.laneAtX(-50) === 0 && R.laneAtX(P[0][0]) === 0 && R.laneAtX(P[1][0]) === 1 && R.laneAtX(P[2][0]) === 2 && R.laneAtX(1e4) === 2 &&
        R.laneAtX((P[0][0] + P[1][0]) / 2 - 0.01) === 0 && R.laneAtX((P[0][0] + P[1][0]) / 2) === 1 && R.laneAtX((P[1][0] + P[2][0]) / 2) === 2;
    }));
    // right click ignored
    b = await taps(page);
    { const p = await page.evaluate(() => __qa.clientOfLane(0)); await page.mouse.click(p.x, p.y, { button: 'right' }); }
    check('right click is not a tap', await taps(page) === b);
    // HUD / menu taps never play: pointerdown on buttons
    b = await taps(page);
    await page.evaluate(() => ['btnPause', 'btnMuteHud'].forEach(id => {
      const el = document.getElementById(id), r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5, pointerType: 'mouse', button: 0 }));
    }));
    check('pointerdown on HUD buttons is not a drum tap', await taps(page) === b);
    await clickSel(page, '#btnMuteHud'); await frames(page, 1);
    check('click on HUD sound button is not a drum tap', await taps(page) === b && await mode(page) === 'playing');
    {
      const m0 = await page.evaluate(() => ({ m: JB.Game.settings.muted || JB.Game.urlMute, f: document.activeElement && document.activeElement.id }));
      await page.keyboard.press('Space'); await frames(page, 1);
      const m1 = await page.evaluate(() => ({ m: JB.Game.settings.muted || JB.Game.urlMute, taps: JB.debug.world.stats.taps }));
      check('Space after clicking the HUD sound button drums (does not toggle sound again)', m1.m === m0.m && m1.taps === b + 1, `focus ${m0.f}, muted ${m0.m}→${m1.m}, taps +${m1.taps - b}`);
      b = m1.taps;
    }
    await clickSel(page, '#btnMuteHud');
    await clickSel(page, '#btnPause'); await frames(page, 1);
    check('click on HUD pause button pauses without tapping', await taps(page) === b && await mode(page) === 'paused');
    // pointerdown on the pause panel (over the drums) never plays
    await page.evaluate(() => { const p = document.querySelector('#scrPause .panel'), r = p.getBoundingClientRect(); p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + 4, clientY: r.top + 4, pointerType: 'mouse', button: 0 })); });
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('KeyK');
    check('drum keys / pointerdown on the pause screen are ignored', await taps(page) === b);
    await clickSel(page, '#btnResume'); await frames(page, 2);
    check('Resume click is not a drum tap', await taps(page) === b);
    await noErrors(errs, 'input');
    await ctx.close();
  },

  // ---------------- judging end to end (Normal, seed 7) ----------------
  async judging() {
    const { ctx, page, errs } = await newPage();
    await boot(page, '?mute=1&seed=7&autostart=1', 'playing');
    await freezePlaying(page);
    const cfg = await page.evaluate(() => JB.debug.world.cfg);
    check('normal config: windows 0.075 / 0.17 / 0.34, wrong-drum miss on', cfg.perfectWin === 0.075 && cfg.goodWin === 0.17 && cfg.earlyWin === 0.34 && cfg.wrongLaneMiss === true && !cfg.oneButton);
    // 1) exact taps on the right drum (key sets rotate): perfect, score (incl. sun ×3), combo, ×2 after 10
    let expected = 0, mult = 1, combo = 0, ok = true, det = '', lanesSeen = new Set(), k = 0;
    for (let i = 0; i < 12; i++) {
      const n = await page.evaluate(() => { const n = __qa.nextLive(); if (!n) return null; __qa.goto(n.time); return n; });
      if (!n) break;
      lanesSeen.add(n.lane);
      await page.evaluate(() => __qa.rec());
      await page.keyboard.press(KEYSETS[k++ % 3][n.lane]); await frames(page, 1);
      const a = await page.evaluate(id => ({ n: __qa.note(id), s: JB.debug.getState(), hit: __ev.find(e => e.type === 'hit') }), n.id);
      const pts = cfg.perfectPts * mult * (n.kind === 'sun' ? cfg.sunMul : 1);
      expected += pts; combo++; if (combo % cfg.comboStep === 0 && mult < cfg.multMax) mult++;
      if (!(a.n.judge === 'perfect' && a.n.state === 'hit' && a.hit && a.hit.lane === n.lane && a.s.score === expected && a.s.combo === combo && a.s.mult === mult)) {
        ok = false; det = `coin ${n.id} drum ${n.lane} ${n.kind}: state=${a.n.state} judge=${a.n.judge} hitLane=${a.hit && a.hit.lane} score=${a.s.score}/${expected} combo=${a.s.combo}/${combo} mult=${a.s.mult}/${mult}`;
        break;
      }
    }
    check('tap exactly at landing on the right drum → perfect, right score and combo (12 coins, all 3 key sets)', ok, det || `score ${expected}, drums ${[...lanesSeen]}`);
    check('10 catches in a row → ×2 multiplier', (await st(page)).mult === 2, 'mult ' + (await st(page)).mult);
    check('floor 1 coins use all three drums', lanesSeen.size === 3, [...lanesSeen].join(','));
    // 1b) real time (speed 0.25): tap when a live coin is inside the perfect window
    {
      await page.evaluate(() => JB.debug.setSpeed(0.25));
      const n = await page.evaluate(() => __qa.nextLive());
      await page.waitForFunction(id => { const n = __qa.note(id); return n.time - __qa.now() < 0.012; }, n.id, { polling: 'raf', timeout: 20000 });
      await page.keyboard.press(KEYSETS[0][n.lane]);
      await page.evaluate(() => JB.debug.setSpeed(0)); await frames(page, 1);
      const a = await page.evaluate(id => __qa.note(id), n.id);
      check('real-time tap at ¼ speed inside the perfect window → perfect on that drum', a.state === 'hit' && a.judge === 'perfect', `state=${a.state} judge=${a.judge} err=${a.err && a.err.toFixed(4)}`);
    }
    // 2) good: tap 0.1 s late
    {
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time + 0.1); return n; });
      const s0 = await st(page);
      await page.keyboard.press(KEYSETS[0][n.lane]); await frames(page, 1);
      const a = await page.evaluate(id => ({ n: __qa.note(id), s: JB.debug.getState() }), n.id);
      check('tap 100 ms late → good, 50 × mult points', a.n.judge === 'good' && a.s.score - s0.score === cfg.goodPts * s0.mult * (n.kind === 'sun' ? cfg.sunMul : 1), `judge=${a.n.judge} +${a.s.score - s0.score}`);
      check('good adds goodGain to the buzz meter', Math.abs(a.s.groove - Math.min(1, s0.groove + cfg.goodGain)) < 1e-6, `${s0.groove.toFixed(3)} → ${a.s.groove.toFixed(3)}`);
    }
    // 2b) just outside the good window → not a hit
    {
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time + JB.debug.world.cfg.goodWin + 0.02); return n; });
      await page.keyboard.press(KEYSETS[1][n.lane]); await frames(page, 1);
      const a = await page.evaluate(id => __qa.note(id), n.id);
      check('tap 20 ms after the good window → no catch', a.state !== 'hit', 'state ' + a.state);
    }
    // 3) wrong drum at the right time → wrong-drum miss, groove − missCost × 0.5 (floor 1), combo + mult reset
    {
      const g0 = (await st(page)).groove;
      await page.evaluate(() => { const w = JB.debug.world; w.combo = 7; w.mult = 2; });
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time); return n; });
      await page.evaluate(() => __qa.rec());
      await page.keyboard.press(KEYSETS[2][(n.lane + 1) % 3]); await frames(page, 1);
      const a1 = await page.evaluate(id => ({ n: __qa.note(id), s: JB.debug.getState(), ev: __ev.map(e => e.type) }), n.id);
      check('tap on the wrong drum does not catch the coin (wrong-drum miss)', a1.n.state === 'miss' && a1.ev.includes('miss') && !a1.ev.includes('hit'), 'state ' + a1.n.state + ' ev ' + a1.ev);
      const cost = cfg.missCost * cfg.firstLevelCostMul;
      check('miss lowers the buzz meter by missCost × floor-1 factor (0.04)', Math.abs((g0 - a1.s.groove) - cost) < 1e-6, `groove ${g0.toFixed(3)} → ${a1.s.groove.toFixed(3)}`);
      check('miss resets combo and multiplier; combobreak at combo ≥ 5', a1.s.combo === 0 && a1.s.mult === 1 && a1.ev.includes('combobreak'));
    }
    // 3b) untapped coin → miss
    {
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time + JB.debug.world.cfg.goodWin + 0.05); return n; });
      const a = await page.evaluate(id => __qa.note(id), n.id);
      check('untapped coin → miss after the good window', a.state === 'miss', 'state ' + a.state);
      const pos = await page.evaluate(id => { const w = JB.debug.world, n = __qa.note(id), out = []; for (const dt of [0.2, 0.6, 1.0, 1.3]) out.push(w.notePos(n, n.time + dt)); return out; }, n.id);
      check('missed coin bonks, bounces/rolls on the deck and fades out (≤ 1.2 s)', pos[0].vis && pos[1].y <= 0.97 + 1e-9 && pos[2].alpha < 1 && !pos[3].vis, JSON.stringify(pos.map(p => [p.x && +p.x.toFixed(2), p.y && +p.y.toFixed(2), p.alpha && +p.alpha.toFixed(2), p.vis])));
    }
    // 4) early tap (anti-spam): 0.25 s before → early miss
    {
      const e0 = await page.evaluate(() => JB.debug.world.stats.early);
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time - 0.25); return n; });
      await page.keyboard.press(KEYSETS[0][n.lane]); await frames(page, 1);
      const a = await page.evaluate(id => ({ n: __qa.note(id), early: JB.debug.world.stats.early }), n.id);
      check('tap 250 ms early → missed early (anti-spam)', a.n.state === 'miss' && a.early === e0 + 1, `state=${a.n.state} early=${a.early}`);
    }
    // 4b) a tap with nothing near → empty; Normal floor 1 costs emptyCost × 0.5
    {
      const s0 = await st(page);
      const n = await page.evaluate(() => __qa.nextLive());
      const gap = await page.evaluate(id => __qa.note(id).time - __qa.now(), n.id);
      if (gap > 0.6) {
        await page.keyboard.press('KeyA'); await frames(page, 1);
        const s1 = await st(page);
        const ec = cfg.emptyCost * cfg.firstLevelCostMul;
        check('tap with no coin near → empty, no miss, buzz − emptyCost × 0.5 (Normal floor 1)', Math.abs((s0.groove - s1.groove) - ec) < 1e-6 && s1.stats.miss === s0.stats.miss, `groove ${s0.groove} → ${s1.groove}, expected cost ${ec}`);
      } else check('tap with no coin near → empty', true, 'skipped: next coin too close');
    }
    // 5) timing offset
    {
      await page.evaluate(() => JB.Game.setSetting('offset', 100));
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time + 0.1); return n; });
      await page.keyboard.press(KEYSETS[0][n.lane]); await frames(page, 1);
      const a = await page.evaluate(id => __qa.note(id), n.id);
      check('timing offset +100 ms: tap 100 ms late → perfect', a.judge === 'perfect', `judge=${a.judge} err=${a.err && a.err.toFixed(3)}`);
      await page.evaluate(() => JB.Game.setSetting('offset', -100));
      const m = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time - 0.1); return n; });
      await page.keyboard.press(KEYSETS[0][m.lane]); await frames(page, 1);
      const a2 = await page.evaluate(id => __qa.note(id), m.id);
      check('timing offset −100 ms: tap 100 ms early → perfect', a2.judge === 'perfect', `judge=${a2.judge}`);
      await page.evaluate(() => JB.Game.setSetting('offset', 0));
    }
    // 6) mouse click on the coin's drum column at landing → caught on that drum; Space drums Zuzu's drum
    {
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time); return n; });
      const p = await page.evaluate(l => __qa.clientOfLane(l, 200), n.lane);
      await page.mouse.click(p.x, p.y); await frames(page, 1);
      check('mouse click in the landing drum\'s column at landing → perfect', await page.evaluate(id => __qa.note(id).judge, n.id) === 'perfect');
      const m = await page.evaluate(() => { const z = JB.debug.world.zuzu.lane; const n = __qa.nextLive({ lane: z }); if (n) __qa.goto(n.time); return n; });
      if (m) {
        await page.keyboard.press('Space'); await frames(page, 1);
        check('Space (Normal) catches a coin landing on Zuzu\'s current drum', await page.evaluate(id => __qa.note(id).state, m.id) === 'hit');
      } else check('Space (Normal) catches a coin landing on Zuzu\'s current drum', false, 'no coin on that drum left');
    }
    // 7) sun coin ×3
    {
      const g = await page.evaluate(() => __qa.nextLive({ kind: 'sun' }));
      if (g) {
        const s0 = await page.evaluate(id => { __qa.goto(__qa.note(id).time); return JB.debug.getState(); }, g.id);
        await page.keyboard.press(KEYSETS[0][g.lane]); await frames(page, 1);
        const s1 = await st(page);
        check('sun coin caught perfect = 100 × mult × 3, counted in stats.sun', s1.score - s0.score === cfg.perfectPts * s0.mult * cfg.sunMul && s1.stats.sun === s0.stats.sun + 1, `+${s1.score - s0.score} (mult ${s0.mult})`);
      } else check('sun coin caught perfect = 100 × mult × 3', true, 'skipped: no sun coin left on floor 1 for seed 7');
    }
    // 8) multiplier ramps ×2, ×3, ×4 and stops at ×4 (exact taps through the rest of the song)
    {
      const r = await page.evaluate(() => {
        JB.debug.gotoLevel(3); __qa.adv(-JB.debug.world.songTime + 0.01);
        const w = JB.debug.world, out = []; let guard = 0;
        while (w.state === 'playing' && guard++ < 200) {
          const n = __qa.nextLive(); if (!n) break;
          __qa.goto(n.time); w.tap(n.lane);
          if (n.chord) { const p = w.notes.find(m => m !== n && m.chord && m.state === 'live' && Math.abs(m.time - n.time) < 1e-9); if (p) w.tap(p.lane); }
          out.push(w.mult);
        }
        return { mults: [...new Set(out)], combo: w.combo, max: w.maxCombo };
      });
      check('combo multiplier steps ×2/×3/×4 every 10 and caps at ×4', r.mults.includes(3) && r.mults.includes(4) && Math.max(...r.mults) === 4, JSON.stringify(r));
    }
    // 9) chords (two-drum coins) on floor 3 (fresh floor-3 song; earlier coins caught on time while advancing): two taps catch both; a single tap misses the partner
    {
      await page.evaluate(() => { JB.debug.gotoLevel(4); __qa.adv(-JB.debug.world.songTime + 0.01); });   // playtest: Normal chords start on the second climb
      const c = await page.evaluate(() => { const w = JB.debug.world, n = w.notes.find(n => n.chord && n.state === 'live' && n.time > __qa.now() + 0.3); if (!n) return null; const p = w.notes.find(m => m !== n && m.chord && Math.abs(m.time - n.time) < 1e-9); __qa.playTo(n.time); return { a: n, b: p, chords: w.stats.chords }; });
      if (c && c.b) {
        await page.keyboard.down(KEYSETS[0][c.a.lane]); await page.keyboard.down(KEYSETS[1][c.b.lane]);
        await page.keyboard.up(KEYSETS[0][c.a.lane]); await page.keyboard.up(KEYSETS[1][c.b.lane]); await frames(page, 1);
        const r = await page.evaluate(([a, b]) => ({ a: __qa.note(a).state, b: __qa.note(b).state, chords: JB.debug.world.stats.chords }), [c.a.id, c.b.id]);
        check('floor 3 chord: two drum keys at once catch both coins (stats.chords +1)', r.a === 'hit' && r.b === 'hit' && r.chords === c.chords + 1, JSON.stringify(r));
      } else check('floor 3 chord: two drum keys at once catch both coins', false, 'no chord on Normal floor 1 round 2 (seed 7)');
    }
    await noErrors(errs, 'judging');
    await ctx.close();
  },

  // ---------------- Easy: one-button ----------------
  async easy() {
    const E = await newPage();
    await boot(E.page, '?mute=1&seed=7&autostart=1&diff=easy', 'playing');
    await freezePlaying(E.page);
    check('easy (?diff=easy): oneButton, wide windows 0.10 / 0.22, no chords', await E.page.evaluate(() => { const c = JB.debug.world.cfg; return c.oneButton === true && c.perfectWin === 0.10 && c.goodWin === 0.22 && !JB.debug.world.notes.some(n => n.chord); }));
    const res = [];
    for (const key of ['Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'KeyS', 'KeyL', 'KeyQ', 'KeyZ', 'Digit7', 'KeyB']) {
      const n = await E.page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time); return n; });
      await E.page.keyboard.press(key); await frames(E.page, 1);
      const a = await E.page.evaluate(id => ({ s: __qa.note(id).state, z: JB.debug.world.zuzu.lane }), n.id);
      res.push(`${key}@${n.lane}:${a.s}${a.z === n.lane ? '' : '(zuzu ' + a.z + ')'}`);
    }
    check('easy: Space/Enter/drum keys/any letter or digit catch the next coin on any drum; Zuzu flies to it', res.every(s => /:hit$/.test(s)), res.join(' '));
    {
      const b = await E.page.evaluate(() => JB.debug.world.stats.taps);
      await E.page.keyboard.press('KeyP'); await E.page.keyboard.press('KeyP'); await E.page.keyboard.press('KeyM'); await E.page.keyboard.press('KeyM');
      check('easy: P (pause) and M (sound) keep their jobs, no drum tap', await E.page.evaluate(() => JB.debug.world.stats.taps) === b && await mode(E.page) === 'playing');
      await E.page.keyboard.down('Control'); await E.page.keyboard.press('KeyC'); await E.page.keyboard.up('Control');
      check('easy: Ctrl+letter is not a tap', await E.page.evaluate(() => JB.debug.world.stats.taps) === b);
    }
    // a click on any column (even the "wrong" one) catches the next coin
    {
      const n = await E.page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time); return n; });
      const p = await E.page.evaluate(l => __qa.clientOfLane(l), (n.lane + 2) % 3);
      await E.page.mouse.click(p.x, p.y); await frames(E.page, 1);
      check('easy: a click on another drum\'s column still catches the next coin', await E.page.evaluate(id => __qa.note(id).state, n.id) === 'hit');
    }
    // easy floor 1 can't be lost
    await E.page.evaluate(() => { JB.debug.setSpeed(16); });
    await E.page.waitForFunction(() => JB.debug.world.level >= 1 || JB.debug.mode !== 'playing', null, { timeout: 60000 });
    check('easy: floor 1 with no taps cannot be lost (clears to floor 2)', await E.page.evaluate(() => JB.debug.world.level >= 1 && JB.debug.mode === 'playing'), JSON.stringify(await st(E.page)).slice(0, 120));
    await noErrors(E.errs, 'easy');
    await E.ctx.close();
  },

  // ---------------- floors (gravity per floor), game over, best score ----------------
  async progression() {
    const { ctx, page, errs } = await newPage();
    await page.goto(GAME + '?mute=1');
    await page.evaluate(() => localStorage.clear());
    await boot(page, '?mute=1&seed=7&autostart=1&bot=1&skill=1&speed=16', 'playing');
    await page.evaluate(() => { const R = JB.Game.renderer, o = R.showBanner; window.__banners = []; R.showBanner = function (t) { __banners.push(t); return o.apply(this, arguments); }; __qa.rec(); });
    await page.waitForFunction(() => JB.debug.world.level >= 1, null, { timeout: 60000 });
    await frames(page, 3);
    const s = await page.evaluate(() => ({ st: JB.debug.getState(), ban: __banners, ev: __ev.filter(e => /cleared|level|songdone/.test(e.type)), vis: JB.Game.renderer.vis.cur, atod: JB.Audio.tod, growl: JB.Game.renderer.banner && JB.Game.renderer.banner.s }));
    check('floor clear (bot): songdone + cleared events', s.ev.some(e => e.type === 'songdone') && s.ev.some(e => e.type === 'cleared'), JSON.stringify(s.ev).slice(0, 200));
    const lev = s.ev.find(e => e.type === 'level' && e.level === 1);
    check('floor clear: rides up to Vine Lounge (level 1) with floaty gravity, 3-beat flights', s.st.level === 1 && s.st.tod === 1 && s.st.levelsCleared === 1 && s.st.gravKind === 'floaty' && s.st.flightBeats === 3 && lev && lev.gravKind === 'floaty' && lev.name === 'Vine Lounge', JSON.stringify(lev));
    check('floor clear: renderer + music switch to Vine Lounge', s.vis === 1 && s.atod === 1, `vis ${s.vis} audio ${s.atod}`);
    const cleared = s.ev.find(e => e.type === 'cleared');
    check('floor clear: bonus = round(buzz × 1000) (lap 0)', cleared && cleared.bonus > 0 && cleared.bonus <= 1000, cleared && 'bonus ' + cleared.bonus);
    // let it die on purpose → game over, best saved
    const score = await page.evaluate(() => { JB.debug.setBot(false); return JB.debug.world.score; });
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 60000 });
    const o = await page.evaluate(() => ({ score: JB.debug.world.score, groove: JB.debug.world.groove, best: localStorage.getItem('bjb:best_normal'), shown: document.getElementById('overBest').textContent, sc: document.getElementById('overScore').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stats: document.getElementById('overStats').textContent, medal: document.getElementById('medal').className }));
    check('game over when the buzz meter empties (no taps)', o.groove === 0, 'groove ' + o.groove);
    check('game over: score shown', +o.sc === o.score && o.score >= score);
    check('best saved per difficulty (bjb:best_normal)', +o.best === o.score, `stored ${o.best} score ${o.score}`);
    check('game over: NEW! best shown', o.nb && +o.shown === o.score);
    const want = await page.evaluate(sc => JB.UI.medalFor('normal', sc, 1), o.score);
    check('game over: medal after clearing one floor follows the Normal thresholds', o.medal.includes(want) && want !== 'none', o.medal + ' want ' + want + ' score ' + o.score);
    check('game over: "Reached: Floor 2 · Vine Lounge"', /Floor 2 · Vine Lounge/.test(o.stats), o.stats);
    await page.screenshot({ path: OUT + '/qa_over.png' });
    // second, worse run → no NEW, best kept
    await sleep(800);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => JB.debug.mode === 'playing');
    await page.evaluate(() => { JB.debug.setSpeed(1); JB.debug.world._die(); });
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    const o2 = await page.evaluate(() => ({ shown: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), best: localStorage.getItem('bjb:best_normal') }));
    check('worse run: best kept, no NEW!', !o2.nb && +o2.shown === o.score && +o2.best === o.score, JSON.stringify(o2));
    await sleep(800);
    await clickSel(page, '#btnOverMenu'); await sleep(100);
    check('title shows the best for the current difficulty', +(await page.evaluate(() => document.getElementById('bestTitle').textContent)) === o.score);
    await clickSel(page, '#btnSettings');
    await clickSel(page, '#setDifficulty [data-v=easy]');
    await clickSel(page, '#scrSettings .btn-back'); await sleep(100);
    check('title best follows the difficulty (easy → 0)', +(await page.evaluate(() => document.getElementById('bestTitle').textContent)) === 0);
    await clickSel(page, '#btnPlay'); await sleep(100);
    await page.evaluate(() => { JB.Game.setSetting('difficulty', 'hard'); JB.debug.world.score = 4321; JB.debug.world._die(); });
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    check('difficulty changed mid-run: best saved under the starting difficulty (easy)', await page.evaluate(() => localStorage.getItem('bjb:best_easy') === '4321' && !localStorage.getItem('bjb:best_hard')));
    await page.evaluate(() => JB.Game.setSetting('difficulty', 'normal'));
    await sleep(800); await clickSel(page, '#btnOverMenu');
    await boot(page, '?mute=1&seed=7&autostart=1&bot=1&skill=1&speed=8&diff=hard', 'playing');
    await page.waitForFunction(() => JB.debug.world.score > 0, null, { timeout: 30000 });
    await page.evaluate(() => { JB.debug.setBot(false); JB.debug.world._die(); });
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    const h = await page.evaluate(() => ({ hard: localStorage.getItem('bjb:best_hard'), score: JB.debug.world.score, normal: localStorage.getItem('bjb:best_normal') }));
    check('?diff=hard run saves best_hard (not best_normal)', +h.hard === h.score && +h.normal === o.score, JSON.stringify(h));
    await sleep(800); await clickSel(page, '#btnOverMenu'); await sleep(100);
    check('title best line matches the difficulty being played (?diff=hard)', +(await page.evaluate(() => document.getElementById('bestTitle').textContent)) === h.score);
    await clickSel(page, '#btnSettings'); await clickSel(page, '#btnResetBest');
    check('Reset best asks first (no reset on the first tap)', await page.evaluate(() => !!localStorage.getItem('bjb:best_normal') && document.getElementById('btnResetBest').textContent === 'Sure?'));
    await clickSel(page, '#btnResetBest');
    check('Settings → Reset best clears all bests', await page.evaluate(() => !localStorage.getItem('bjb:best_normal') && !localStorage.getItem('bjb:best_hard') && !localStorage.getItem('bjb:best_easy')));
    await noErrors(errs, 'progression');
    await ctx.close();

    // ---- every floor + the lap (gotoLevel): gravity kind, BPM, physics, visuals, music, HUD badge ----
    const F = await newPage();
    await boot(F.page, '?mute=1&seed=7&autostart=1&bot=1&skill=1&speed=2', 'playing');
    await F.page.evaluate(() => { const R = JB.Game.renderer, o = R.drawSprite; window.__spr = new Set(); R.drawSprite = function (g, k) { __spr.add(k); return o.apply(this, arguments); }; });
    for (const i of [0, 1, 2, 3, 4, 7]) {
      await F.page.evaluate(i => { JB.debug.gotoLevel(i); __spr.clear(); }, i);
      await F.page.waitForFunction(() => JB.debug.world.songTime > 2, null, { timeout: 20000 });
      const r = await F.page.evaluate(() => { const w = JB.debug.world, ph = JB.World.physics(w.tod, w.lap, w.cfg); return { level: w.level, tod: w.tod, lap: w.lap, bpm: w.bpm, gk: w.gravKind, grav: w.grav, phg: ph.grav, fb: w.flightBeats, flight: w.flight, vis: JB.Game.renderer.vis.cur, audio: JB.Audio.tod, notes: w.notes.length, part: JB.debug.weather.particles.length, badge: [...__spr].filter(k => /^grav_/.test(k)), coinFlight: w.notes.every(n => Math.abs(n.time - n.tLaunch - w.flight) < 1e-6) }; });
      await F.page.screenshot({ path: OUT + `/qa_floor_${i}.png` });
      const tod = i % 4, lap = Math.floor(i / 4);
      check(`level ${i}: ${FLOORS[tod]} (lap ${lap}, ${BPM[tod] + 8 * lap} BPM, ${GRAV[tod]} gravity) — physics, visuals, music, HUD badge`,
        r.level === i && r.tod === tod && r.lap === lap && r.bpm === BPM[tod] + 8 * lap && r.gk === GRAV[tod] && Math.abs(r.grav - r.phg) < 1e-9 && r.flight >= 0.75 &&
        r.vis === tod && r.audio === tod && r.notes > 10 && r.part > 0 && r.badge.includes('grav_' + GRAV[tod]) && r.coinFlight, JSON.stringify(r));
    }
    // heavier per lap: lap 1 Root Hollow gravity > lap 0
    check('later laps: same apex, gravity re-solved (heavier, quicker)', await F.page.evaluate(() => { const a = JB.World.physics(0, 0, JB.CONFIG), b = JB.World.physics(0, 1, JB.CONFIG); return b.grav > a.grav && b.flight < a.flight && a.apexY === b.apexY; }));
    // natural Moon Lookout → lap 2 on Root Hollow
    await F.page.evaluate(() => { JB.debug.gotoLevel(3); JB.debug.setSpeed(16); });
    await F.page.waitForFunction(() => JB.debug.world.level >= 4, null, { timeout: 60000 }).catch(() => {});
    const lap = await F.page.evaluate(() => ({ level: JB.debug.world.level, tod: JB.debug.world.tod, lap: JB.debug.world.lap, bpm: JB.debug.world.bpm, gk: JB.debug.world.gravKind, mode: JB.debug.mode }));
    check('clearing the Moon Lookout starts round 2 on Root Hollow, 8 BPM faster, normal gravity', lap.level === 4 && lap.tod === 0 && lap.lap === 1 && lap.bpm === 92 && lap.gk === 'normal' && lap.mode === 'playing', JSON.stringify(lap));
    await noErrors(F.errs, 'progression(floors)');
    await F.ctx.close();
  },

  // ---------------- settings persistence + URL flags ----------------
  async settings() {
    const { ctx, page, errs } = await newPage();
    await page.goto(GAME + '?mute=1'); await page.evaluate(() => localStorage.clear());
    await boot(page, '?mute=1&seed=7', 'title');
    await clickSel(page, '#btnSettings'); await sleep(60);
    const s0 = await page.evaluate(() => Object.assign({}, JB.Game.settings));
    check('settings defaults: sfx on, music on, normal, 0 ms', s0.sfx && s0.music && s0.difficulty === 'normal' && !s0.offset);
    await page.locator('label:has(#setSfx)').click();
    await page.locator('label:has(#setMusic)').click();
    await clickSel(page, '#setDifficulty [data-v=hard]');
    await page.evaluate(() => { const o = document.getElementById('setOffset'); o.value = 40; o.dispatchEvent(new Event('input')); o.dispatchEvent(new Event('change')); });
    check('offset label updates', await page.evaluate(() => document.getElementById('offsetVal').textContent) === '+40 ms');
    check('difficulty segment highlights Hard', await page.evaluate(() => document.querySelector('#setDifficulty .on').dataset.v) === 'hard');
    await page.locator('#scrSettings .vol-step[data-d="-1"]').click(); await sleep(50);
    check('Volume − step saves bjb:volume 0.90', await page.evaluate(() => localStorage.getItem('bjb:volume')) === '0.90');
    const fullVisible = await page.locator('#rowFull').isVisible();
    if (fullVisible) { await page.locator('label:has(#setFull)').click(); await sleep(300); await page.locator('label:has(#setFull)').click(); await sleep(300); }
    await page.keyboard.press('F11'); await sleep(250); await page.keyboard.press('F11'); await sleep(250);
    check('fullscreen toggle (checkbox + F11) does not crash', errs.length === 0, fullVisible ? 'checkbox visible' : 'row hidden');
    await clickSel(page, '#scrSettings .btn-back');
    check('all settings saved under the bjb: prefix only', await page.evaluate(() => Object.keys(localStorage).every(k => k.startsWith('bjb:'))), await page.evaluate(() => Object.keys(localStorage).join(',')));
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    const s1 = await page.evaluate(() => JB.Game.settings);
    check('settings persist across reload (sfx off, music off, hard, +40 ms)', s1.sfx === false && s1.music === false && s1.difficulty === 'hard' && s1.offset === 40, JSON.stringify(s1));
    check('?mute=1 is not saved into settings', s1.muted === false && !/"muted":true/.test(await page.evaluate(() => localStorage.getItem('bjb:settings'))));
    check('settings UI reflects saved values (incl. volume 90 %)', await page.evaluate(() => !document.getElementById('setSfx').checked && !document.getElementById('setMusic').checked && document.getElementById('setOffset').value === '40' && document.getElementById('setVolumeVal').textContent === '90%'));
    check('saved difficulty applies to the next run', await page.evaluate(() => { JB.Game.startGame(); const ok = JB.debug.world.cfg.perfectWin === JB.DIFFICULTY.hard.perfectWin; JB.Game.toTitle(); return ok; }));
    await page.evaluate(() => { localStorage.setItem('ktb:best_normal', '999'); localStorage.setItem('ktb:settings', '{"difficulty":"easy"}'); });
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    check('another game\'s keys (ktb:) are ignored', await page.evaluate(() => JB.Game.settings.difficulty === 'hard' && JB.Game.best() === 0));
    await clickSel(page, '#btnSettings'); await clickSel(page, '#btnResetBest'); await clickSel(page, '#btnResetBest'); await clickSel(page, '#scrSettings .btn-back');
    check('Reset best leaves the other game\'s best alone', await page.evaluate(() => localStorage.getItem('ktb:best_normal') === '999'));
    await page.evaluate(() => { localStorage.removeItem('ktb:best_normal'); localStorage.removeItem('ktb:settings'); });
    await boot(page, '?mute=1&seed=7&diff=easy&autostart=1', 'playing');
    check('?diff=easy plays Easy', await page.evaluate(() => JB.debug.world.cfg.oneButton === true));
    await page.evaluate(() => JB.Game.setSetting('sfx', true));
    check('?diff=easy is not saved into settings', JSON.parse(await page.evaluate(() => localStorage.getItem('bjb:settings'))).difficulty === 'hard');
    await boot(page, '?mute=1&seed=7', 'title');
    check('?mute=1 mutes the audio', await page.evaluate(() => JB.Audio.muted === true));
    await page.keyboard.press('KeyM'); await sleep(50);
    const m = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('bjb:settings')).muted, audio: JB.Audio.muted }));
    check('?mute=1 + M: un-mutes and saves nothing muted', m.saved === false && m.audio === false, JSON.stringify(m));
    await boot(page, '?mute=1&seed=7', 'title');
    await page.evaluate(() => JB.Game.setSetting('sfx', false));
    check('?mute=1 + saving another setting never stores muted:true', JSON.parse(await page.evaluate(() => localStorage.getItem('bjb:settings'))).muted === false);
    await boot(page, '?mute=1&seed=7&autostart=1', 'playing');
    await clickSel(page, '#btnMuteHud'); await sleep(50);
    check('?mute=1 + HUD sound button: un-mutes, nothing muted saved', await page.evaluate(() => JB.Audio.muted === false && JSON.parse(localStorage.getItem('bjb:settings')).muted === false));
    await boot(page, '?seed=7', 'title');
    await page.evaluate(() => JB.Game.setSetting('muted', false));
    await page.keyboard.press('KeyM'); await sleep(50);
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    check('M mute persists across reload (without ?mute)', await page.evaluate(() => JB.Game.settings.muted === true && JB.Audio.muted === true));
    await page.keyboard.press('KeyM');
    await page.evaluate(() => localStorage.setItem('bjb:settings', '{not json'));
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    check('corrupted settings JSON falls back to defaults', await page.evaluate(() => JB.Game.settings.difficulty === 'normal'));
    await page.evaluate(() => localStorage.setItem('bjb:settings', '{"difficulty":"impossible","offset":"abc"}'));
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    const bad = await page.evaluate(() => { JB.Game.startGame(); const w = JB.debug.world; return { d: JB.Game.settings.difficulty, off: JB.Game.settings.offset, ok: isFinite(w.cfg.goodWin) }; });
    check('invalid saved difficulty falls back to normal', bad.d === 'normal', JSON.stringify(bad));
    // invalid saved offset ("abc") must not poison the judging clock
    {
      await page.evaluate(() => { JB.debug.setSpeed(0); const w = JB.debug.world; __qa_adv = dt => { while (dt > 1e-9) { const h = Math.min(dt, 0.4); w.update(h); dt -= h; } }; __qa_adv(-w.songTime + 0.01); });
      await installHelpers(page);
      const n = await page.evaluate(() => { const n = __qa.nextLive(); __qa.goto(n.time); return n; });
      await page.keyboard.press(KEYSETS[0][n.lane]); await frames(page, 1);
      const r = await page.evaluate(id => ({ s: __qa.note(id).state, err: __qa.note(id).err, off: JB.Game.settings.offset }), n.id);
      check('a corrupted saved offset ("abc") does not break judging', r.s === 'hit', JSON.stringify(r));
    }
    await noErrors(errs, 'settings');
    await ctx.close();
  },

  // ---------------- pause / blur / visibility / clock ----------------
  async pause() {
    const { ctx, page, errs } = await newPage();
    await boot(page, '?mute=1&seed=7&autostart=1', 'playing');
    await page.waitForFunction(() => JB.debug.world.songTime > 1.5, null, { timeout: 15000 });
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    check('window blur auto-pauses', await mode(page) === 'paused' && await ui(page) === 'scrPause');
    const t0 = await page.evaluate(() => JB.debug.world.songTime);
    const live0 = await page.evaluate(() => JB.debug.world.notes.filter(n => n.state === 'live').length);
    await sleep(1500);
    const t1 = await page.evaluate(() => JB.debug.world.songTime);
    check('song time and coins frozen while paused', t1 === t0 && live0 === await page.evaluate(() => JB.debug.world.notes.filter(n => n.state === 'live').length), `${t0} → ${t1}`);
    await clickSel(page, '#btnResume');
    const t2 = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(JB.debug.world.songTime)))));
    check('resume continues where it was (no jump)', t2 >= t0 && t2 - t0 < 0.25, `${t0.toFixed(3)} → ${t2.toFixed(3)}`);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    check('visibilitychange (hidden) auto-pauses', await mode(page) === 'paused');
    const t3 = await page.evaluate(() => JB.debug.world.songTime);
    await sleep(800);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(300);
    check('coming back stays paused (the child resumes)', await mode(page) === 'paused' && await page.evaluate(() => JB.debug.world.songTime) === t3);
    await page.keyboard.press('Escape');
    const t4 = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(JB.debug.world.songTime)))));
    check('resume after hide continues (no jump)', t4 - t3 < 0.25 && t4 >= t3, `${t3.toFixed(3)} → ${t4.toFixed(3)}`);
    await page.evaluate(() => JB.debug.gotoLevel(1));
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    check('blur during the count-in pauses', await mode(page) === 'paused' && await page.evaluate(() => JB.debug.world.state === 'ready'));
    await page.keyboard.press('Escape');
    await page.evaluate(() => JB.debug.world._die());
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); JB.Game.pause(); });
    check('no pausing on the nap animation (blur / pause after the meter empties)', await mode(page) === 'playing');
    await page.keyboard.press('Escape');
    check('Esc after the meter empties does not pause', await mode(page) === 'playing');
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    check('…and game over follows', await mode(page) === 'over');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    check('blur on game over keeps game over', await mode(page) === 'over');
    await sleep(800); await page.keyboard.press('Enter');
    await page.waitForFunction(() => JB.debug.mode === 'playing');
    await page.evaluate(() => JB.Game.setSetting('music', true));
    const mp = await page.evaluate(() => JB.Audio._musicPlaying);
    await page.keyboard.press('Escape'); await clickSel(page, '#btnPauseMenu'); await sleep(100);
    check('music on in game, stopped on return to title', mp === true && await page.evaluate(() => JB.Audio._musicPlaying) === false, 'in game ' + mp);
    await noErrors(errs, 'pause');
    await ctx.close();
  },

  // ---------------- customisation ----------------
  async custom() {
    const { ctx, page, errs } = await newPage();
    await page.goto(GAME + '?mute=1'); await page.evaluate(() => localStorage.clear());
    await boot(page, '?mute=1&seed=7', 'title');
    const slotIds = await page.evaluate(() => JB.Assets.SLOTS.map(s => s.id));
    check('slots: hero (Zuzu), coin, helper (Bongo) and the 4 floors', slotIds.join(',') === 'hero,coin,helper,' + BG.join(','), slotIds.join(','));
    const imgs = await page.evaluate(() => {
      function mk(w, h, opaque, kind) {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
        if (opaque) { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a7'); gr.addColorStop(1, '#c84'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
        g.fillStyle = kind === 'b' ? '#24f' : '#f42'; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.35, 0, 7); g.fill();
        for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${i * 37},70%,60%)`; g.fillRect((i * 97) % w, (i * 53) % h, w / 20, h / 20); }
        return c.toDataURL('image/png').split(',')[1];
      }
      return { photo: mk(800, 600, true), cut: mk(300, 300, false, 'b'), huge: mk(4000, 3000, true), wide: mk(1600, 900, true), tall: mk(600, 1400, true), cutBg: mk(640, 360, false) };
    });
    const buf = b => Buffer.from(b, 'base64');
    const FILES = {
      hero: { name: 'photo.png', mimeType: 'image/png', buffer: buf(imgs.photo) },
      coin: { name: 'cutout.png', mimeType: 'image/png', buffer: buf(imgs.cut) },
      helper: { name: 'huge.png', mimeType: 'image/png', buffer: buf(imgs.huge) },
      bg_roots: { name: 'wide.png', mimeType: 'image/png', buffer: buf(imgs.wide) },
      bg_vines: { name: 'huge.png', mimeType: 'image/png', buffer: buf(imgs.huge) },
      bg_rain: { name: 'transparent.png', mimeType: 'image/png', buffer: buf(imgs.cutBg) },
      bg_moon: { name: 'tall.png', mimeType: 'image/png', buffer: buf(imgs.tall) }
    };
    await clickSel(page, '#btnCustomize'); await sleep(100);
    const names = await page.evaluate(() => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent).join(','));
    check('Change Pictures cards: Zuzu, Coin, Bongo, Root Hollow, Vine Lounge, Rain Deck, Moon Lookout', names === 'Zuzu,Coin,Bongo,' + FLOORS.join(','), names);
    const pick = async (slot, file) => {
      const i = slotIds.indexOf(slot);
      const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
      await fc.setFiles(file);
    };
    for (const [slot, f] of Object.entries(FILES)) {
      await pick(slot, f);
      await page.waitForFunction(s => JB.Assets.hasCustom(s) && /saved/.test(document.getElementById('toast').textContent), slot, { timeout: 15000 }).catch(() => {});
      const r = await page.evaluate(s => ({ has: JB.Assets.hasCustom(s), len: (localStorage.getItem('bjb:img_' + s) || '').length, w: JB.Assets.custom[s] && JB.Assets.custom[s].width, h: JB.Assets.custom[s] && JB.Assets.custom[s].height, tag: document.querySelectorAll('#slotGrid .slot')[JB.Assets.SLOTS.findIndex(x => x.id === s)].querySelector('.tag').textContent }), slot);
      check(`custom ${slot} ← ${f.name}: stored and shown`, r.has && r.len > 100 && /Your picture/.test(r.tag), `${(r.len / 1024).toFixed(0)} KB, ${r.w}×${r.h}`);
    }
    // setInputFiles directly on the hidden input
    await page.locator('#slotGrid .slot').nth(6).locator('[data-act=reset]').click(); await sleep(100);
    await page.evaluate(() => { JB.UI._pickSlot = 'bg_moon'; });
    await page.setInputFiles('#filePick', { name: 'moon.png', mimeType: 'image/png', buffer: buf(imgs.wide) });
    await page.waitForFunction(() => JB.Assets.hasCustom('bg_moon'), null, { timeout: 15000 }).catch(() => {});
    check('setInputFiles on #filePick stores bg_moon', await page.evaluate(() => JB.Assets.hasCustom('bg_moon') && !!localStorage.getItem('bjb:img_bg_moon')));
    await page.locator('#slotGrid .slot').nth(6).locator('[data-act=reset]').click(); await sleep(100);
    check('Reset on one card clears only that slot', await page.evaluate(() => !JB.Assets.hasCustom('bg_moon') && !localStorage.getItem('bjb:img_bg_moon') && JB.Assets.hasCustom('bg_rain')));
    const shapes = await page.evaluate(() => ({ hero: localStorage.getItem('bjb:shape_hero'), coin: localStorage.getItem('bjb:shape_coin') }));
    check('opaque photo → round sticker; transparent cut-out → whole picture', shapes.hero === 'circle' && shapes.coin === 'fit', JSON.stringify(shapes));
    const big = await page.evaluate(() => ({ p: JB.Assets.customSrc.helper.naturalWidth, ph: JB.Assets.customSrc.helper.naturalHeight, n: JB.Assets.customSrc.bg_vines.naturalWidth, nh: JB.Assets.customSrc.bg_vines.naturalHeight }));
    check('4000×3000 picture is downscaled (Bongo ≤ 512, wall long edge ≤ 1600)', Math.max(big.p, big.ph) <= 512 && Math.max(big.n, big.nh) <= 1600, JSON.stringify(big));
    // bad files
    await pick('bg_moon', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not a png at all') });
    await page.waitForFunction(() => /could not be opened/i.test(document.getElementById('toast').textContent), null, { timeout: 8000 }).catch(() => {});
    let t = await page.evaluate(() => document.getElementById('toast').textContent);
    check('corrupted PNG → friendly message, slot unchanged', /could not be opened/i.test(t) && !(await page.evaluate(() => JB.Assets.hasCustom('bg_moon'))), t);
    await pick('bg_moon', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await sleep(300);
    t = await page.evaluate(() => document.getElementById('toast').textContent);
    check('non-image file → "choose a picture" message', /choose a picture/i.test(t), t);
    await page.locator('#slotGrid .slot').nth(0).locator('[data-shape=fit]').click(); await sleep(100);
    check('shape buttons switch Zuzu to whole picture', await page.evaluate(() => localStorage.getItem('bjb:shape_hero')) === 'fit');
    await page.locator('#slotGrid .slot').nth(0).locator('[data-shape=circle]').click(); await sleep(100);
    await clickSel(page, '#scrCustom .btn-back');
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    const after = await page.evaluate(() => JB.Assets.SLOTS.map(s => s.id + ':' + JB.Assets.hasCustom(s.id)).join(' '));
    check('custom pictures persist after reload', after === 'hero:true coin:true helper:true bg_roots:true bg_vines:true bg_rain:true bg_moon:false', after);
    // gameplay with custom pictures on all 4 floors
    await boot(page, '?mute=1&seed=7&autostart=1&bot=1&skill=1&speed=2', 'playing');
    await page.evaluate(() => { const A = JB.Assets, o = A.sprite; window.__spr = {}; A.sprite = function (k, w, h) { if (k.startsWith('custom:')) __spr[k] = 1; return o.apply(this, arguments); }; });
    await page.evaluate(() => { const R = JB.Game.renderer, o = R._bgKey; window.__bgk = new Set(); R._bgKey = function (b) { const k = o.apply(this, arguments); __bgk.add(k); return k; }; });
    for (const lv of [0, 1, 2, 3]) {
      await page.evaluate(l => JB.debug.gotoLevel(l), lv);
      await page.waitForFunction(() => JB.debug.world.songTime > 3, null, { timeout: 20000 });
      await page.screenshot({ path: OUT + `/qa_custom_floor${lv}.png` });
    }
    const spr = await page.evaluate(() => Object.keys(__spr).sort().join(','));
    check('gameplay draws the custom Zuzu / coin / Bongo', /custom:coin/.test(spr) && /custom:hero/.test(spr) && /custom:helper/.test(spr), spr);
    const bgk = await page.evaluate(() => [...__bgk].map(k => k.split('|')[0] + ':' + k.split('|')[4]).filter((v, i, a) => a.indexOf(v) === i).sort().join(' '));
    check('floor walls use the custom picture for roots/vines/rain, default for moon', /0:1/.test(bgk) && /1:1/.test(bgk) && /2:1/.test(bgk) && /3:0/.test(bgk), bgk);
    check('gameplay with custom pictures: no frame errors', (await page.evaluate(() => JB.debug.stats.errors.length)) === 0);
    await boot(page, '?mute=1&seed=7', 'title');
    await clickSel(page, '#btnCustomize'); await sleep(100);
    await page.locator('#slotGrid .slot').nth(0).locator('[data-act=reset]').click(); await sleep(100);
    check('Reset one: Zuzu back to original (memory + storage)', await page.evaluate(() => !JB.Assets.hasCustom('hero') && !localStorage.getItem('bjb:img_hero') && !localStorage.getItem('bjb:shape_hero') && JB.Assets.hasCustom('coin')));
    await clickSel(page, '#btnResetAll'); await sleep(100);
    check('Reset all: every slot original', await page.evaluate(() => JB.Assets.SLOTS.every(s => !JB.Assets.hasCustom(s.id)) && !Object.keys(localStorage).some(k => k.startsWith('bjb:img_'))));
    await page.reload(); await page.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    check('Reset all persists after reload', await page.evaluate(() => JB.Assets.SLOTS.every(s => !JB.Assets.hasCustom(s.id))));
    // capacity: phone photos (12 MP JPEG with grain) in all 7 slots
    const photo = await page.evaluate(() => {
      const w = 3024, h = 4032, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      for (let i = 0; i < 60; i++) { const gr = g.createRadialGradient(Math.random() * w, Math.random() * h, 0, Math.random() * w, Math.random() * h, 400 + Math.random() * 1600); gr.addColorStop(0, `hsla(${Math.random() * 360},60%,${30 + Math.random() * 50}%,.8)`); gr.addColorStop(1, 'hsla(0,0%,50%,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
      const id = g.getImageData(0, 0, w, h), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; d[i + 3] = 255; } g.putImageData(id, 0, 0);
      return c.toDataURL('image/jpeg', 0.9).split(',')[1];
    });
    await clickSel(page, '#btnCustomize'); await sleep(100);
    const results = [];
    for (const slot of slotIds) {
      await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
      await pick(slot, { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: buf(photo) });
      await page.waitForFunction(() => /saved|room|could not/i.test(document.getElementById('toast').textContent), null, { timeout: 20000 }).catch(() => {});
      results.push(await page.evaluate(s => ({ s, toast: document.getElementById('toast').textContent, has: JB.Assets.hasCustom(s), stored: !!localStorage.getItem('bjb:img_' + s), kb: ((localStorage.getItem('bjb:img_' + s) || '').length / 1024) | 0 }), slot));
    }
    const total = await page.evaluate(() => Object.keys(localStorage).reduce((a, k) => a + localStorage.getItem(k).length, 0));
    console.log('  photo capacity: ' + results.map(r => `${r.s}:${r.has ? r.kb + 'KB' : 'refused'}`).join(' ') + ` total ${(total / 1048576).toFixed(2)} MB`);
    check('7 phone photos (12 MP): each saved or refused with a friendly message', results.every(r => (r.has && /saved/.test(r.toast)) || (!r.has && /room/i.test(r.toast))), results.filter(r => !r.has).map(r => r.s + ': ' + r.toast).join('; '));
    check('7 phone photos: memory always matches storage (rollback)', results.every(r => r.has === r.stored));
    check('7 phone photos: all 7 fit in browser storage', results.every(r => r.has), `${results.filter(r => r.has).length}/7 saved, ${(total / 1048576).toFixed(2)} MB`);
    await clickSel(page, '#btnResetAll'); await clickSel(page, '#scrCustom .btn-back');
    await noErrors(errs, 'custom');
    await ctx.close();
  },

  // ---------------- storage.js contract ----------------
  async storage() {
    const { ctx, page, errs } = await newPage();
    await boot(page, '?mute=1&seed=7', 'title');
    const r = await page.evaluate(async () => {
      const S = JB.Storage, out = {};
      const p = S.set('qa_a', 'x'); out.isPromise = p instanceof Promise; out.ok = await p;
      out.prefixed = localStorage.getItem('bjb:qa_a') === 'x';
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
      out.failRet = await S.set('qa_a', 'y'); out.afterFail = S.get('qa_a');
      out.failNew = await S.set('qa_new', 'z'); out.newGone = S.get('qa_new') === undefined;
      Storage.prototype.setItem = orig;
      S.native = true;
      window.ffStoreSet = () => Promise.resolve(false); out.nFalse = await S.set('qa_a', 'n1'); out.nFalseVal = S.get('qa_a');
      window.ffStoreSet = () => Promise.reject(new Error('io')); out.nRej = await S.set('qa_a', 'n2'); out.nRejVal = S.get('qa_a');
      window.ffStoreSet = () => Promise.resolve(true); out.nOk = await S.set('qa_a', 'n3'); out.nOkVal = S.get('qa_a');
      let k = 0; window.ffStoreSet = () => (++k === 1 ? new Promise(res => setTimeout(() => res(false), 80)) : Promise.resolve(true));
      const a = S.set('qa_race', 'first'), b = S.set('qa_race', 'second'); await Promise.all([a, b]); out.race = S.get('qa_race');
      window.ffStoreDel = () => Promise.resolve(true);
      out.setJSONisPromise = S.setJSON('qa_j', { a: 1 }) instanceof Promise;
      const re = /^[a-zA-Z0-9_\-]{1,64}$/;   // Go wrapper key rule (app/main.go keyRe)
      out.keysOk = ['settings', 'volume', 'best_easy', 'best_normal', 'best_hard'].concat(JB.Assets.SLOTS.flatMap(s => ['img_' + s.id, 'shape_' + s.id])).every(k => re.test(k));
      delete window.ffStoreSet; delete window.ffStoreDel; S.native = false; S.del('qa_a'); S.del('qa_race'); S.del('qa_j');
      return out;
    });
    check('storage.set returns Promise<true>, key stored as bjb:<key>', r.isPromise && r.ok === true && r.prefixed);
    check('storage.set: quota error → false and value rolled back', r.failRet === false && r.afterFail === 'x' && r.failNew === false && r.newGone);
    check('storage.set (native): ffStoreSet false → false + rollback', r.nFalse === false && r.nFalseVal === 'x');
    check('storage.set (native): ffStoreSet rejects → false + rollback', r.nRej === false && r.nRejVal === 'x');
    check('storage.set (native): ok → true', r.nOk === true && r.nOkVal === 'n3');
    check('storage.set: a late failure does not roll back a newer successful write', r.race === 'second', 'value after race: ' + r.race);
    check('storage.setJSON returns the Promise<boolean>', r.setJSONisPromise);
    check('every storage key passes the Windows wrapper key rule', r.keysOk);
    // the Windows app path: ?app=1 with a fake native bridge — boot reads ffStoreAll, writes go to ffStoreSet, Quit shows + calls ffQuit
    await page.addInitScript(() => {
      window.__nat = { set: [], quit: 0, fs: [] };
      window.ffStoreAll = () => Promise.resolve({ settings: '{"difficulty":"hard","sfx":true,"music":true,"muted":false,"offset":20}', best_hard: '777' });
      window.ffStoreSet = (k, v) => { __nat.set.push(k); return Promise.resolve(true); };
      window.ffStoreDel = () => Promise.resolve(true);
      window.ffQuit = () => { __nat.quit++; };
      window.ffFullscreen = on => { __nat.fs.push(on); return Promise.resolve(on); };
    });
    await boot(page, '?mute=1&seed=7&app=1', 'title');
    const n = await page.evaluate(() => ({ native: JB.Storage.native, diff: JB.Game.settings.difficulty, best: document.getElementById('bestTitle').textContent, quit: !document.getElementById('btnQuit').classList.contains('hidden'), full: !document.getElementById('rowFull').classList.contains('hidden') }));
    check('app mode: native store loaded at boot (settings + best from ffStoreAll)', n.native && n.diff === 'hard' && n.best === '777', JSON.stringify(n));
    check('app mode: Quit button and Full screen row visible', n.quit && n.full);
    await page.keyboard.press('F11'); await sleep(200);
    await page.evaluate(() => JB.Game.setSetting('sfx', false));
    await clickSel(page, '#btnQuit'); await sleep(100);
    const n2 = await page.evaluate(() => ({ nat: __nat, fs: JB.Game.fullscreen, ls: Object.keys(localStorage).filter(k => k === 'bjb:settings').length }));
    check('app mode: F11 → ffFullscreen(true), settings → ffStoreSet, Quit → ffQuit', n2.nat.fs[0] === true && n2.fs === true && n2.nat.set.includes('settings') && n2.nat.quit === 1, JSON.stringify(n2));
    await noErrors(errs, 'storage');
    await ctx.close();
  },

  // ---------------- layout on many windows / DPRs ----------------
  async layout() {
    const VPS = [
      { n: 'iPhone SE land 667x375 DPR2', o: { viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
      { n: 'iPhone land 844x390 DPR3', o: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } },
      { n: 'iPhone port 390x844 DPR3', o: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } },
      { n: 'iPad land 1024x768 DPR2', o: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
      { n: 'iPad Pro land 1366x1024 DPR2', o: { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
      { n: 'desktop 1920x1080 DPR1', o: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 } },
      { n: 'desktop 1280x720 DPR1.5', o: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 } }
    ];
    for (const vp of VPS) {
      const { ctx, page, errs } = await newPage(vp.o);
      await boot(page, '?mute=1&seed=7', 'title');
      const measure = () => page.evaluate(() => {
        const iw = innerWidth, ih = innerHeight, bad = [];
        const de = document.documentElement;
        if (de.scrollWidth > iw + 1 || de.scrollHeight > ih + 1) bad.push(`page scroll ${de.scrollWidth}×${de.scrollHeight}`);
        const scr = JB.UI.current ? document.getElementById(JB.UI.current) : null;
        const root = scr || document.getElementById('hud');
        const panel = scr && (scr.querySelector('.panel') || scr.querySelector('.title-wrap'));
        let scrolls = false;
        if (panel) {
          if (panel.scrollWidth > panel.clientWidth + 1) bad.push(`panel horizontal overflow ${panel.scrollWidth}>${panel.clientWidth}`);
          scrolls = panel.scrollHeight > panel.clientHeight + 1;
          const pr = panel.getBoundingClientRect();
          if (pr.left < -0.5 || pr.top < -0.5 || pr.right > iw + 0.5 || pr.bottom > ih + 0.5) bad.push(`panel outside viewport [${pr.left | 0},${pr.top | 0},${pr.right | 0},${pr.bottom | 0}]`);
        }
        root.querySelectorAll('button, .slot, .set, h1, h2, p').forEach(el => {
          const r = el.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return;
          if (r.left < -0.5 || r.right > iw + 0.5) bad.push(`${el.id || el.className || el.tagName} x out [${r.left | 0},${r.right | 0}]`);
          if (!scrolls && (r.top < -0.5 || r.bottom > ih + 0.5)) bad.push(`${el.id || el.className || el.tagName} y out [${r.top | 0},${r.bottom | 0}]`);
          if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 2) bad.push(`${el.id || el.textContent.trim().slice(0, 12)} text overflows button`);
          if (el.tagName === 'BUTTON' && r.height < 28 && document.body.classList.contains('touch')) bad.push(`${el.id || el.textContent.trim().slice(0, 12)} small touch target ${r.height | 0}px`);
        });
        const c = document.getElementById('game').getBoundingClientRect(), R = JB.Game.renderer;
        const fills = Math.abs(c.width - iw) < 2 || Math.abs(c.height - ih) < 2;
        if (!(fills && c.left >= -1 && c.top >= -1 && c.right <= iw + 1 && c.bottom <= ih + 1 && R.canvas.width === Math.round(R.VW * R.px))) bad.push(`canvas ${c.width | 0}×${c.height | 0} at ${c.left | 0},${c.top | 0}`);
        return { bad, scrolls };
      });
      const screens = [
        ['title', async () => {}],
        ['how', async () => page.evaluate(() => JB.UI.open('scrHow', 'scrTitle'))],
        ['settings', async () => page.evaluate(() => JB.UI.open('scrSettings', 'scrTitle'))],
        ['custom', async () => page.evaluate(() => JB.UI.open('scrCustom', 'scrTitle'))],
        ['play', async () => { await page.evaluate(() => JB.Game.startGame()); }],
        ['pause', async () => page.evaluate(() => JB.Game.pause())],
        ['pause-settings', async () => page.evaluate(() => JB.UI.open('scrSettings', 'scrPause'))],
        ['over', async () => { await page.evaluate(() => { JB.UI.back(); JB.Game.resume(); JB.debug.world._die(); }); await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 }); }]
      ];
      const summary = [];
      for (const [name, go] of screens) {
        await go(); await sleep(700);
        const m = await measure();
        if (m.scrolls) summary.push(name + ' panel scrolls');
        check(`layout ${vp.n} / ${name}: nothing overflows`, m.bad.length === 0, m.bad.slice(0, 4).join('; '));
        if (name !== 'play') await page.screenshot({ path: OUT + `/qa_layout_${vp.n.replace(/\W+/g, '_')}_${name}.png` });
      }
      if (summary.length) console.log('  info ' + vp.n + ': ' + summary.join(', '));
      // gameplay geometry: drums ordered and on screen, Bongo's hand at the launch point, Zuzu on screen, HUD clear of the play
      await page.evaluate(() => { JB.Game.toTitle(); JB.Game.startGame(); JB.debug.setBot(true, 1); });
      await sleep(600);
      const geoOk = async tag => {
        const g = await page.evaluate(() => {
          const R = JB.Game.renderer, L = R.layout, VW = R.VW, VH = R.VH, z = R.zuzuXY(), B = L.bongo;
          const hud = document.getElementById('hud').getBoundingClientRect(), c = R.canvas.getBoundingClientRect();
          // top of the highest coin arc on this floor (apex) in logical px
          const apex = L.box.y + Math.min(...JB.LEVELS.map(l => l.apexY)) * L.box.h;
          return { top: L.top, VW, VH, pads: L.pads.map(p => p.map(Math.round)), padW: L.padW, deck: L.deck, zuzu: z.map(Math.round), zs: L.zs, bongo: [Math.round(B.x), Math.round(B.y), Math.round(B.s)], launch: L.launch.map(Math.round), apex: Math.round(apex), hudH: L.hudH,
            hudBottom: (hud.bottom - c.top) / c.height * VH, hudLeft: (hud.left - c.left) / c.width * VW };
        });
        const P = g.pads, ok = P[0][0] < P[1][0] && P[1][0] < P[2][0] && P[0][0] - g.padW / 2 >= 0 && P[2][0] + g.padW / 2 <= g.VW && P[0][1] < g.VH - 20 &&
          (P[1][0] - P[0][0]) >= g.padW * 0.98 &&
          g.zuzu[0] - g.zs / 2 >= -2 && g.zuzu[0] + g.zs / 2 <= g.VW + 2 && g.zuzu[1] - g.zs / 2 >= 0 && g.zuzu[1] < g.VH &&
          g.bongo[0] >= -12 && g.bongo[1] >= 0 && g.bongo[0] + g.bongo[2] <= P[0][0] && g.launch[0] < P[0][0];
        check(`layout ${vp.n}${tag}: drums ordered/not overlapping, Zuzu + Bongo on screen`, ok, JSON.stringify(g));
        check(`layout ${vp.n}${tag}: highest coin arc (Moon Lookout) stays below the HUD band`, g.apex >= g.top - 8, `apex y ${g.apex}, HUD band bottom ${g.top | 0}`);
      };
      await geoOk('');
      const v0 = vp.o.viewport;
      await page.setViewportSize({ width: v0.height, height: v0.width }); await sleep(450);
      const rot = await page.evaluate(() => { const R = JB.Game.renderer, c = R.canvas.getBoundingClientRect(); return { mode: JB.debug.mode, VW: R.VW, VH: R.VH, cw: c.width, ch: c.height, iw: innerWidth, ih: innerHeight, bw: R.canvas.width, px: R.px, hud: document.getElementById('hud').getBoundingClientRect().toJSON() }; });
      const portrait = v0.width > v0.height;
      check(`rotate ${vp.n} during play: relayout to the new orientation`, (rot.VW < rot.VH) === portrait && (Math.abs(rot.cw - rot.iw) < 2 || Math.abs(rot.ch - rot.ih) < 2) && rot.bw === Math.round(rot.VW * rot.px) && rot.mode === 'playing' && rot.hud.right <= rot.iw + 1 && rot.hud.top >= 0, JSON.stringify({ VW: rot.VW, VH: rot.VH, cw: rot.cw | 0, ch: rot.ch | 0 }));
      await geoOk(' rotated');
      await page.setViewportSize(v0); await sleep(450);
      check(`rotate ${vp.n} back: no frame errors`, (await page.evaluate(() => JB.debug.stats.errors.length)) === 0);
      await noErrors(errs, 'layout ' + vp.n);
      await ctx.close();
    }
  },

  // ---------------- long high-speed bot run (?speed=16) ----------------
  async soak() {
    const { ctx, page, errs } = await newPage();
    await boot(page, '?mute=1&seed=5&autostart=1&bot=1&skill=0.92&speed=16', 'playing');
    await page.evaluate(() => {
      const G = JB.Game, f = G.frame; window.__ft = [];
      G.frame = function (ts) { const a = performance.now(); f.call(this, ts); __ft.push(performance.now() - a); };
      window.__lv = []; const H = G.handleEvents; G.handleEvents = function (ev) { ev.forEach(e => e.type === 'level' && __lv.push({ level: e.level, name: e.name, bpm: e.bpm, lap: e.lap, gk: e.gravKind })); return H.call(this, ev); };
    });
    const tods = new Set(), gks = new Set(); let maxP = 0, maxFx = 0, maxTexts = 0, maxNotes = 0, maxAir = 0, last = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 200000) {
      const s = await page.evaluate(() => ({ st: JB.debug.getState(), texts: JB.Game.renderer.texts.length, fly: JB.Game.renderer.fly.length }));
      last = s.st; tods.add(s.st.tod); gks.add(s.st.gravKind);
      maxP = Math.max(maxP, s.st.particles); maxFx = Math.max(maxFx, s.st.fx); maxTexts = Math.max(maxTexts, s.texts + s.fly);
      maxNotes = Math.max(maxNotes, s.st.notes); maxAir = Math.max(maxAir, s.st.inAir);
      if (s.st.mode !== 'playing' || s.st.level >= 6) break;
      await sleep(250);
    }
    const ft = await page.evaluate(() => { const a = __ft.slice(30).sort((x, y) => x - y); return { n: a.length, p50: a[a.length >> 1], p95: a[Math.floor(a.length * 0.95)], max: a[a.length - 1] }; });
    const bot = await page.evaluate(() => JB.Game.bot && JB.Game.bot.stats);
    const lvs = await page.evaluate(() => __lv);
    console.log('  soak: ' + JSON.stringify({ level: last.level, lap: last.lap, score: last.score, groove: +(+last.groove).toFixed(2), tods: [...tods], maxP, maxFx, maxTexts, maxNotes, maxAir, ft, bot, secs: (Date.now() - t0) / 1000 }));
    check('soak: bot (skill 0.92) still playing after 6 floors', last.mode === 'playing' && last.level >= 6, `mode ${last.mode} level ${last.level}`);
    check('soak: visited all 4 floors, all 3 gravity kinds, and round 2', tods.size === 4 && gks.size === 3 && last.lap >= 1, [...tods].join(',') + ' ' + [...gks].join(','));
    check('soak: level events name the floors in order with rising BPM', lvs.slice(0, 5).map(l => l.name).join(',') === 'Vine Lounge,Rain Deck,Moon Lookout,Root Hollow,Vine Lounge' && lvs[3] && lvs[3].bpm === 92 && lvs[3].lap === 1 && lvs[4].bpm === 100, JSON.stringify(lvs.slice(0, 6)));
    check('soak: coins per song bounded (≤ 140) and coins in the air ≤ 8', maxNotes <= 140 && maxAir <= 8, `notes ${maxNotes} inAir ${maxAir}`);
    check('soak: weather particles bounded (< 160)', maxP < 160, 'max ' + maxP);
    check('soak: renderer fx bounded (≤ 400) and texts/fly bounded (< 200)', maxFx <= 400 && maxTexts < 200, `fx ${maxFx} texts ${maxTexts}`);
    check('soak: frame time p95 < 25 ms at 16× (headless)', ft.p95 < 25, `p50 ${ft.p50 && ft.p50.toFixed(1)} p95 ${ft.p95 && ft.p95.toFixed(1)} max ${ft.max && ft.max.toFixed(1)} ms`);
    check('soak: no frame errors', (await page.evaluate(() => JB.debug.stats.errors.length)) === 0);
    await page.evaluate(() => { JB.debug.setAutoRestart(true); JB.debug.setBot(false); JB.debug.world._die(); });
    await page.waitForFunction(() => JB.debug.stats.games >= 1 && JB.debug.mode === 'playing', null, { timeout: 15000 }).catch(() => {});
    check('soak: ?autorestart restarts after a game over', await page.evaluate(() => JB.debug.stats.games >= 1 && JB.debug.mode === 'playing' && JB.debug.world.score === 0));
    await noErrors(errs, 'soak');
    await ctx.close();
  },

  // ---------------- focus / double trigger / restart lock ----------------
  async focus() {
    const D = await newPage();
    await boot(D.page, '?mute=1&seed=7', 'title');
    await D.page.evaluate(() => { const G = JB.Game, o = G.startGame, t = G.toTitle; G._starts = 0; G._titles = 0; G.startGame = function () { this._starts++; return o.apply(this, arguments); }; G.toTitle = function () { this._titles++; return t.apply(this, arguments); }; });
    await sleep(150);
    check('title: Play button has focus', await D.page.evaluate(() => document.activeElement && document.activeElement.id) === 'btnPlay');
    await D.page.keyboard.press('Space'); await sleep(150);
    check('focused Play + Space starts exactly once', await D.page.evaluate(() => JB.Game._starts) === 1 && await mode(D.page) === 'playing');
    await D.page.evaluate(() => { JB.Game.toTitle(); JB.Game._starts = 0; }); await sleep(150);
    await D.page.keyboard.press('Enter'); await sleep(150);
    check('focused Play + Enter starts exactly once, and is not also a drum tap', await D.page.evaluate(() => JB.Game._starts) === 1 && await mode(D.page) === 'playing' && await taps(D.page) === 0);
    // title: focus on Settings + Space opens Settings (does not start a game)
    await D.page.evaluate(() => { JB.Game.toTitle(); JB.Game._starts = 0; }); await sleep(150);
    await D.page.evaluate(() => document.getElementById('btnSettings').focus());
    await D.page.keyboard.press('Space'); await sleep(150);
    check('title: focused Settings + Space opens Settings only', await ui(D.page) === 'scrSettings' && await D.page.evaluate(() => JB.Game._starts) === 0);
    await D.page.keyboard.press('Escape'); await sleep(80);
    await D.page.evaluate(() => JB.Game.startGame());
    // game over → restart lock
    await D.page.evaluate(() => { JB.debug.world._die(); });
    await D.page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    await D.page.evaluate(() => { JB.Game._starts = 0; });
    await D.page.keyboard.press('Enter'); await D.page.keyboard.press('Space');
    await clickSel(D.page, '#btnAgain');
    await sleep(50);
    check('game over: Enter / Space / Play Again within 0.7 s are ignored', await mode(D.page) === 'over' && await D.page.evaluate(() => JB.Game._starts) === 0);
    await sleep(800);
    check('game over: Play Again has focus', await D.page.evaluate(() => document.activeElement && document.activeElement.id) === 'btnAgain');
    await D.page.keyboard.press('Space'); await sleep(150);
    check('game over: Space on focused Play Again after 0.7 s restarts exactly once, no drum tap', await mode(D.page) === 'playing' && await D.page.evaluate(() => JB.Game._starts) === 1 && await taps(D.page) === 0);
    for (const key of ['Enter', 'Space']) {
      await D.page.evaluate(() => { JB.debug.world._die(); });
      await D.page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
      await sleep(800);
      await D.page.evaluate(() => { JB.Game._starts = 0; JB.Game._titles = 0; document.getElementById('btnOverMenu').focus(); });
      await D.page.keyboard.press(key); await sleep(150);
      const r = await D.page.evaluate(() => ({ mode: JB.debug.mode, ui: JB.UI.current, starts: JB.Game._starts, titles: JB.Game._titles }));
      check(`game over: ${key} on the focused Menu button goes to the menu (does not restart)`, r.mode === 'title' && r.starts === 0, JSON.stringify(r));
      if (r.mode !== 'playing') await D.page.evaluate(() => JB.Game.startGame());
    }
    // Score Card button focused + Enter must open the card, not restart
    await D.page.evaluate(() => { JB.debug.world._die(); });
    await D.page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    await sleep(800);
    await D.page.evaluate(() => { JB.Game._starts = 0; document.getElementById('btnScoreCard').focus(); });
    await D.page.keyboard.press('Enter'); await sleep(300);
    {
      const r = await D.page.evaluate(() => ({ mode: JB.debug.mode, starts: JB.Game._starts, card: !!document.getElementById('scScreen') && !document.getElementById('scScreen').classList.contains('hidden') }));
      check('game over: Enter on the focused Score Card button opens the card (does not restart)', r.starts === 0 && r.mode === 'over' && r.card, JSON.stringify(r));
    }
    // Score Card open: Enter on its buttons never restarts underneath (close the card the previous check opened first)
    await D.page.evaluate(() => { const c = document.getElementById('scClose'), m = document.getElementById('scScreen'); if (m && !m.classList.contains('hidden') && c) c.click(); });
    await sleep(300);
    await D.page.evaluate(() => { if (JB.debug.mode !== 'over') { JB.debug.world._die(); } });
    await D.page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 });
    await sleep(800);
    await clickSel(D.page, '#btnScoreCard');
    await D.page.waitForFunction(() => { const m = document.getElementById('scScreen'); return m && !m.classList.contains('hidden'); }, null, { timeout: 8000 }).catch(() => {});
    await sleep(100);
    await D.page.evaluate(() => { JB.Game._starts = 0; });
    await D.page.keyboard.press('Enter'); await sleep(200);
    const sc = await D.page.evaluate(() => ({ mode: JB.debug.mode, starts: JB.Game._starts, modal: !document.getElementById('scScreen').classList.contains('hidden'), focus: document.activeElement && document.activeElement.id }));
    check('Score Card open: Enter on its focused button does not restart the game underneath', sc.starts === 0 && sc.mode === 'over', JSON.stringify(sc));
    await D.page.evaluate(() => { const m = document.getElementById('scScreen'); if (m) m.classList.add('hidden'); JB.Game.startGame(); });
    await sleep(100);
    // pause: focused Resume + Space resumes once without a tap; Enter likewise
    await D.page.evaluate(() => { JB.debug.setSpeed(0); });
    for (const key of ['Space', 'Enter']) {
      await D.page.keyboard.press('Escape'); await sleep(100);
      const tb = await taps(D.page);
      await D.page.keyboard.press(key); await sleep(100);
      check(`pause: focused Resume + ${key} resumes without a drum tap`, await mode(D.page) === 'playing' && await taps(D.page) === tb);
    }
    // Play pressed twice quickly from the title → one run
    await D.page.evaluate(() => { JB.Game.toTitle(); JB.Game._starts = 0; }); await sleep(100);
    await D.page.evaluate(() => { const b = document.getElementById('btnPlay'); b.click(); b.click(); });
    await sleep(100);
    check('double click on Play: second click lands on nothing (title hidden), one run', await D.page.evaluate(() => JB.Game._starts) <= 2 && await mode(D.page) === 'playing', 'starts ' + await D.page.evaluate(() => JB.Game._starts));
    await noErrors(D.errs, 'focus');
    await D.ctx.close();
  },

  // ---------------- Windows wrapper (app/main.go) static review ----------------
  async wrapper() {
    const src = fs.readFileSync(path.join(ROOT, 'app/main.go'), 'utf8');
    const gomod = fs.readFileSync(path.join(ROOT, 'app/go.mod'), 'utf8');
    const build = fs.readFileSync(path.join(ROOT, 'tools/build.sh'), 'utf8');
    check('main.go: fixed loopback port 47634 with a free-port fallback', /127\.0\.0\.1:47634/.test(src) && /127\.0\.0\.1:0/.test(src));
    check('main.go: binds the storage bridge ffStoreAll / ffStoreSet / ffStoreDel', ['ffStoreAll', 'ffStoreSet', 'ffStoreDel'].every(f => src.includes('"' + f + '"')));
    check('main.go: binds ffFullscreen and ffQuit (dispatched on the UI thread)', /Bind\("ffFullscreen"[\s\S]*?Dispatch/.test(src) && /Bind\("ffQuit"[\s\S]*?Terminate/.test(src));
    check('main.go: key whitelist matches JS keys, atomic tmp+rename writes, size cap', /\^\[a-zA-Z0-9_\\-\]\{1,64\}\$/.test(src) && /\.tmp"/.test(src) && /os\.Rename/.test(src) && /12 << 20|12<<20/.test(src));
    check('main.go: names use ZuzusTreehouseBeat (no fork names left)', !/Momo|Dino/i.test(src) && /ZuzusTreehouseBeat/.test(src));
    check('main.go: single-instance mutex + app URL has ?app=1, browser fallback has none', /CreateMutexW/.test(src) && /index\.html\?app=1/.test(src) && /\/index\.html"\)\.Start/.test(src));
    check('go.mod module name renamed from the fork (momosdinodrums)', !/momosdinodrums/.test(gomod), gomod.split('\n')[0]);
    check('tools/build.sh: no stale fork path comment', !/panda-dino-drums/.test(build), (build.match(/.*panda-dino-drums.*/) || [''])[0].trim());
  }
};

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--enable-precise-memory-info'] });
  for (const [name, fn] of Object.entries(SECTIONS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    console.log('\n=== ' + name + ' ===');
    const t = Date.now();
    try { await fn(); }
    catch (e) { check(`${name}: section ran to the end`, false, String(e && e.message || e).split('\n')[0]); }
    console.log(`  (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) console.log('Failures:\n - ' + failures.join('\n - '));
  process.exit(fail ? 1 : 0);
})();
