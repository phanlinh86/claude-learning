// Functional QA suite for Ember's Aurora Hop.
// Run from projects/daily-game/dragon-arctic-hop:   node tests/e2e/functional.js [--quick]
// Boots game/index.html over file:// with Playwright (Chromium), prints PASS/FAIL per check, exits 1 on any failure.
// --quick shortens the long bot soak (60 s → 15 s). Screenshots go to tests/out/functional/.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const QUICK = process.argv.includes('--quick');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/functional'); fs.mkdirSync(OUT, { recursive: true });
const REPO = path.resolve(__dirname, '../../../../..');

let pass = 0, fail = 0;
const fails = [];
function check(name, ok, extra) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined && !ok ? '  ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''));
  if (ok) pass++; else { fail++; fails.push(name); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function watch(page, label, errs) {
  page.on('console', m => { if (m.type() === 'error') errs.push(label + ': ' + m.text()); });
  page.on('pageerror', e => errs.push(label + ': ' + e));
}
async function boot(page, qs, mode) {
  await page.goto(GAME + (qs ? '?' + qs : ''));
  await page.waitForFunction(m => window.EAH && EAH.debug && m.split('|').includes(EAH.debug.mode), mode || 'title', { timeout: 15000 });
}
const mode = p => p.evaluate(() => EAH.debug.mode);
const ui = p => p.evaluate(() => EAH.UI.current);
const vis = (p, sel) => p.isVisible(sel);
const hops = p => p.evaluate(() => EAH.debug.world.stats.hops);
async function waitMode(p, m, ms) { try { await p.waitForFunction(m => EAH.debug.mode === m, m, { timeout: ms || 8000 }); return true; } catch (e) { return false; } }
// put Ember just above the water, falling: the next steps splash
const dropInWater = p => p.evaluate(() => { const w = EAH.debug.world, f = w.frog; f.hurtT = 0; f.onGround = false; f.plat = -1; f.rescue = false; f.y = 486; f.prevY = 486; f.vy = 500; });
async function forceGameOver(p) {
  await p.evaluate(() => { EAH.debug.world.hearts = 1; });
  await dropInWater(p);
  return waitMode(p, 'over', 10000);
}
// tiny PNGs made by a canvas in the page
async function makePng(p, w, h, kind) {
  const b64 = await p.evaluate(([w, h, kind]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    if (kind === 'opaque') { g.fillStyle = '#ff00ff'; g.fillRect(0, 0, w, h); }
    else if (kind === 'transparent') { g.fillStyle = '#00ffff'; g.beginPath(); g.arc(w / 2, h / 2, w / 3, 0, 7); g.fill(); }
    else { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#20e020'); gr.addColorStop(1, '#10c010'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    return c.toDataURL('image/png').split(',')[1];
  }, [w, h, kind]);
  return Buffer.from(b64, 'base64');
}
async function makeJpeg(p, w, h) {
  const b64 = await p.evaluate(([w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2040e0'); gr.addColorStop(1, '#a020c0'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, [w, h]);
  return Buffer.from(b64, 'base64');
}
async function pickFile(p, slotIdx, file) {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(`#slotGrid .slot:nth-child(${slotIdx + 1}) [data-act=pick]`)]);
  await fc.setFiles(file);
}
// count pixels of a colour in a screenshot (decoded in the page from a data URL, so never tainted)
async function countColour(p, rgb, tol) {
  const shot = (await p.screenshot()).toString('base64');
  return p.evaluate(async ([b64, rgb, tol]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) <= tol && Math.abs(d[i + 1] - rgb[1]) <= tol && Math.abs(d[i + 2] - rgb[2]) <= tol) n++;
    return n;
  }, [shot, rgb, tol]);
}
// average brightness of a screenshot (file:// taints the game canvas, so read pixels from a screenshot instead)
async function avgBright(p) {
  const shot = (await p.screenshot()).toString('base64');
  return p.evaluate(async b64 => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { s += d[i] + d[i + 1] + d[i + 2]; n++; }
    return s / n;
  }, shot);
}

(async () => {
  const b = await chromium.launch();
  const errs = [];
  try {
    // ======================================================== 1. boot + menus (desktop)
    let ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    let p = await ctx.newPage(); watch(p, 'desktop', errs);
    await boot(p, 'mute=1&seed=7');
    await p.waitForTimeout(1500);
    check('boot: title screen shows, zero console errors', (await vis(p, '#scrTitle')) && errs.length === 0, errs);
    check('boot: title demo bot is playing', (await p.evaluate(() => EAH.debug.world.phase)) === 'playing');
    check('boot: HUD hidden on title', !(await vis(p, '#hud')));

    for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
      await p.click(btn); await p.waitForTimeout(150);
      check(`menu: ${btn} opens ${scr}`, (await ui(p)) === scr && await vis(p, '#' + scr));
      await p.click(`#${scr} .btn-back`); await p.waitForTimeout(150);
      check(`menu: ${scr} back button → title`, (await ui(p)) === 'scrTitle' && !(await vis(p, '#' + scr)));
      await p.click(btn); await p.waitForTimeout(150);
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      check(`menu: Esc closes ${scr}`, (await ui(p)) === 'scrTitle');
    }
    // title: focused (non-Play) button + Space activates THAT button, never starts the game
    await p.focus('#btnHow'); await p.keyboard.press('Space'); await p.waitForTimeout(150);
    check('focus: Space on focused "How to Play" opens it, does not start', (await ui(p)) === 'scrHow' && (await mode(p)) === 'title', { ui: await ui(p), mode: await mode(p) });
    await p.keyboard.press('Escape'); await p.waitForTimeout(80);
    // count startGame calls from here on
    await p.evaluate(() => { const G = EAH.Game, o = G.startGame.bind(G); window.__starts = 0; G.startGame = function () { window.__starts++; return o(); }; });
    await p.focus('#btnPlay'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    check('focus: Enter on focused Play starts exactly once', (await mode(p)) === 'ready' && (await p.evaluate(() => window.__starts)) === 1, await p.evaluate(() => window.__starts));
    check('ready: HUD visible, title hidden', (await vis(p, '#hud')) && !(await vis(p, '#scrTitle')));

    // pause / resume paths
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check('pause: Esc in ready → paused', (await mode(p)) === 'paused' && await vis(p, '#scrPause'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check('pause: Esc again resumes (back to ready)', (await mode(p)) === 'ready' && !(await vis(p, '#scrPause')));
    await p.keyboard.press('Space'); await p.waitForTimeout(150);
    await p.keyboard.press('KeyP'); await p.waitForTimeout(100);
    check('pause: P while playing → paused', (await mode(p)) === 'paused');
    const t0 = await p.evaluate(() => EAH.debug.world.t); await p.waitForTimeout(400);
    check('pause: world frozen while paused', (await p.evaluate(() => EAH.debug.world.t)) === t0);
    await p.click('#btnPauseSettings'); await p.waitForTimeout(120);
    check('pause: Settings opens from pause', (await ui(p)) === 'scrSettings');
    await p.keyboard.press('Escape'); await p.waitForTimeout(120);
    check('pause: Esc in Settings returns to Pause (not title)', (await ui(p)) === 'scrPause' && (await mode(p)) === 'paused');
    await p.click('#btnPauseSettings'); await p.waitForTimeout(120); await p.click('#scrSettings .btn-back'); await p.waitForTimeout(120);
    check('pause: Settings Done returns to Pause', (await ui(p)) === 'scrPause');
    let h0 = await hops(p);
    await p.click('#btnResume'); await p.waitForTimeout(150);
    check('pause: Resume button resumes without a hop', (await mode(p)) === 'playing' && (await hops(p)) === h0);
    h0 = await hops(p);
    await p.click('#btnPause'); await p.waitForTimeout(100);
    check('HUD: pause button pauses and does not hop', (await mode(p)) === 'paused' && (await hops(p)) === h0);
    await p.click('#btnPauseMenu'); await p.waitForTimeout(150);
    check('pause: Main Menu → title', (await mode(p)) === 'title' && (await ui(p)) === 'scrTitle');

    // ======================================================== 2. inputs
    for (const key of ['Space', 'ArrowUp', 'KeyW', 'Enter']) {
      await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(150);
      await p.keyboard.press(key); await p.waitForTimeout(60);
      const st = await p.evaluate(() => ({ m: EAH.debug.mode, vy: EAH.debug.world.frog.vy, h: EAH.debug.world.stats.hops }));
      check(`input: ${key} starts the run and hops`, st.m === 'playing' && st.vy < 0 && st.h === 1, st);
    }
    // double hop: second press in the air
    await p.waitForTimeout(150);
    await p.waitForFunction(() => EAH.debug.world.frog.onGround, null, { timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(100);
    await p.keyboard.press('Space'); await p.waitForTimeout(160);
    const dh0 = await p.evaluate(() => EAH.debug.world.stats.doubleHops);
    await p.keyboard.press('Space'); await p.waitForTimeout(30);
    const dh = await p.evaluate(() => ({ d: EAH.debug.world.stats.doubleHops, air: EAH.debug.world.frog.airHops, vy: EAH.debug.world.frog.vy }));
    check('input: second tap in the air → double hop', dh.d === dh0 + 1 && dh.air === 2 && dh.vy < 0, dh);
    await p.keyboard.press('Space'); await p.waitForTimeout(30);
    check('input: third tap in the air does not hop again', (await p.evaluate(() => EAH.debug.world.stats.doubleHops)) === dh0 + 1);
    // key repeat (held key) never hops twice
    await p.waitForFunction(() => EAH.debug.world.frog.onGround, null, { timeout: 3000 }).catch(() => {});
    h0 = await hops(p);
    await p.keyboard.down('Space'); await p.waitForTimeout(500); await p.keyboard.up('Space');
    check('input: holding Space = one hop (no auto-repeat hops)', (await hops(p)) - h0 <= 1, (await hops(p)) - h0);
    // click start
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(150);
    await p.mouse.click(640, 420); await p.waitForTimeout(60);
    check('input: mouse click starts and hops', (await mode(p)) === 'playing' && (await hops(p)) === 1);
    // mute button click: toggles sound, no hop; then Space with the mute button focused must hop, not re-toggle
    await p.waitForTimeout(600);
    h0 = await hops(p);
    const m0 = await p.evaluate(() => EAH.Game.settings.muted || EAH.Game.urlMute);
    await p.click('#btnMuteHud'); await p.waitForTimeout(60);
    const m1 = await p.evaluate(() => EAH.Game.settings.muted || EAH.Game.urlMute);
    check('HUD: mute button toggles sound, no hop', m1 !== m0 && (await hops(p)) === h0, { m0, m1 });
    await p.waitForFunction(() => EAH.debug.world.frog.onGround, null, { timeout: 3000 }).catch(() => {});
    h0 = await hops(p);
    await p.keyboard.press('Space'); await p.waitForTimeout(60);
    const m2 = await p.evaluate(() => EAH.Game.settings.muted || EAH.Game.urlMute);
    check('focus: Space after clicking Mute hops and does not toggle mute again', (await hops(p)) === h0 + 1 && m2 === m1, { hops: (await hops(p)) - h0, m1, m2 });
    await p.keyboard.press('KeyM'); await p.waitForTimeout(60);
    check('input: M toggles sound', (await p.evaluate(() => EAH.Game.settings.muted || EAH.Game.urlMute)) !== m2);

    // ======================================================== 3. scoring, level change, splash, game over (untainted run)
    await p.evaluate(() => localStorage.clear());
    await boot(p, 'mute=1&seed=7');   // no speed/bot/level/diff → a real run that may save a best
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(150);
    await p.keyboard.press('Space'); await p.waitForTimeout(100);
    // record every world event
    await p.evaluate(() => { const w = EAH.debug.world, o = w._emit.bind(w); window.__ev = []; w._emit = (t, d) => { window.__ev.push(Object.assign({ type: t }, d)); return o(t, d); }; });
    const sc0 = await p.evaluate(() => ({ s: EAH.debug.world.score, n: EAH.debug.world.noteCount }));
    await p.evaluate(() => { const w = EAH.debug.world, f = w.frog; w.notes.push({ id: 9999, x: f.x, y: f.y - w.cfg.bodyY, prevX: f.x, prevY: f.y - w.cfg.bodyY, rot: 0, prevRot: 0, ph: 0, sprite: 'eighth' }); });
    await p.waitForTimeout(80);
    const sc1 = await p.evaluate(() => ({ s: EAH.debug.world.score, n: EAH.debug.world.noteCount, ev: window.__ev.filter(e => e.type === 'note').length }));
    check('score: catching a note = +1 and a note event', sc1.n === sc0.n + 1 && sc1.ev >= 1 && sc1.s >= sc0.s + 1, { sc0, sc1 });
    // let the bot (tainted later) play a while; every score change must be explained by land/note/levelUp events
    await p.evaluate(() => { window.__s0 = EAH.debug.world.score; window.__ev = []; EAH.Game.bot = new EAH.Bot(EAH.debug.world, { skill: 1, seed: 11 }); });
    await p.evaluate(() => { EAH.Game.speed = 8; });
    await p.waitForFunction(() => EAH.debug.world.level >= 1, null, { timeout: 25000 }).catch(() => {});
    await p.evaluate(() => { EAH.Game.speed = 1; });
    const acc = await p.evaluate(() => {
      const w = EAH.debug.world, ev = window.__ev;
      const land = ev.filter(e => e.type === 'land'), note = ev.filter(e => e.type === 'note'), lv = ev.filter(e => e.type === 'levelUp');
      const sum = land.reduce((a, e) => a + (e.score || 0), 0) + note.reduce((a, e) => a + (e.score || 0), 0) + lv.reduce((a, e) => a + (e.bonus || 0), 0);
      return { delta: w.score - window.__s0, sum, landScored: land.filter(e => e.score === 1).length, landOthers: land.filter(e => e.score && e.score !== 1).length, level: w.level, lv: lv.length, zoneVis: EAH.Game.renderer.vis && EAH.Game.renderer.vis.cur };
    });
    check('score: first landing on a platform scores +1 (land events with score 1)', acc.landScored > 0 && acc.landOthers === 0, acc);
    check('score: every point is explained by land/note/clean-planet events', acc.delta === acc.sum, acc);
    check('level: planet 2 reached during play (levelUp event, visuals switch)', acc.level >= 1 && acc.lv >= 1, acc);
    await p.evaluate(() => { EAH.Game.bot = null; });
    // day / night (the twist): world.day, planet curves, fair reveal, glow notes ×2, the renderer gets darker at night
    {
      const dn = await p.evaluate(() => {
        const w = EAH.debug.world, d = w.day || null, L = w.levelLen || 60, curve = z => { let mn = 2, mx = -1, tmin = 0; for (let t = 0; t < L; t += 0.25) { const q = w.dayAt(t, z); if (q.light < mn) { mn = q.light; tmin = t; } mx = Math.max(mx, q.light); } return { mn, mx, tmin }; };
        return { d: d && { light: d.light, phase: d.phase, vis: d.vis, dark: d.dark }, has: typeof w.dayAt === 'function', c: typeof w.dayAt === 'function' ? [0, 1, 2, 3].map(curve) : null, speed: w.scrollSpeed };
      });
      check('day/night: world.day has light 0..1, a phase, vis and dark', !!dn.d && dn.d.light >= 0 && dn.d.light <= 1 && ['day', 'dusk', 'night', 'dawn'].includes(dn.d.phase) && dn.d.vis > 0 && dn.d.dark >= 0, dn.d);
      check('day/night: world.dayAt() exists', dn.has);
      if (dn.c) {
        check('day/night: Snowball Moon (planet 1) never gets deep-dark (light ≥ 0.5)', dn.c[0].mn >= 0.5, dn.c[0]);
        check('day/night: Starlight Planet has a real night (light < 0.35)', dn.c[3].mn < 0.35, dn.c[3]);
        check('day/night: every planet with a night also has daylight (light > 0.6)', dn.c.every(c => c.mn > 0.35 || c.mx > 0.6), dn.c);
        // darkest moment of planet 4: fair reveal + glow note + a darker picture
        await p.evaluate(t => { EAH.debug.gotoLevel(3); }, 0);
        await p.waitForTimeout(1700);   // warp transition over
        const bright = await avgBright(p);
        const dayLight = await p.evaluate(() => EAH.debug.world.day.light);
        await p.evaluate(t => { EAH.debug.world.levelT = t; }, dn.c[3].tmin);
        await p.waitForTimeout(400);
        const nb = await avgBright(p);
        const night = await p.evaluate(b => {
          const w = EAH.debug.world;
          return { b, light: w.day.light, phase: w.day.phase, vis: w.day.vis, speed: w.scrollSpeed, glow: w.notes.filter(q => q.glow).length };
        }, nb);
        check('day/night: the darkest moment of planet 4 is night (phase night, light < 0.35)', night.phase === 'night' && night.light < 0.35, night);
        check('day/night: fair reveal at night (vis / scroll ≥ 1.0 s)', night.vis / night.speed >= 1.0, night);
        check('day/night: the picture is darker at night than earlier on the planet', dayLight - night.light < 0.2 || night.b < bright * 0.85, { bright, dayLight, night });
        await p.evaluate(() => { window.__ev = []; window.__s0 = EAH.debug.world.score; const w = EAH.debug.world, f = w.frog; w.notes.push({ id: 9998, x: f.x, y: f.y - w.cfg.bodyY, prevX: f.x, prevY: f.y - w.cfg.bodyY, rot: 0, prevRot: 0, ph: 0, sprite: 'quarter', glow: true }); });
        await p.waitForTimeout(80);
        const gn = await p.evaluate(() => ({ d: EAH.debug.world.score - window.__s0, ev: window.__ev.filter(e => e.type === 'note').map(e => ({ score: e.score, glow: e.glow })) }));
        check('day/night: a glowing night note is worth +2 (note event glow:true, score 2)', gn.ev.some(e => e.glow && e.score === 2) && gn.d >= 2, gn);
        await p.evaluate(() => EAH.debug.gotoLevel(0)); await p.waitForTimeout(1700);
      }
    }
    // splash
    await p.evaluate(() => { EAH.debug.world.hearts = 3; window.__ev = []; });
    await dropInWater(p); await p.waitForTimeout(120);
    const sp = await p.evaluate(() => ({ h: EAH.debug.world.hearts, ev: window.__ev.filter(e => e.type === 'splash'), hurt: EAH.debug.world.frog.hurtT }));
    check('splash: falling in a puddle costs one heart', sp.h === 2 && sp.ev.length === 1 && sp.ev[0].cost === true && sp.hurt > 0, sp);
    await p.evaluate(() => { const f = EAH.debug.world.frog; f.onGround = false; f.plat = -1; f.y = 486; f.prevY = 486; f.vy = 500; });
    await p.waitForTimeout(120);
    check('splash: a second splash while blinking is free', (await p.evaluate(() => EAH.debug.world.hearts)) === 2);
    // game over (the run was never touched by bot/speed flags via URL, but we drove the bot by hand: make it clean again)
    await boot(p, 'mute=1&seed=7');
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(100);
    await p.keyboard.press('Space'); await p.waitForTimeout(100);
    await p.evaluate(() => { EAH.debug.world.score = 42; EAH.debug.world.noteCount = 17; });
    const over = await forceGameOver(p);
    check('game over: reached after the last heart', over);
    await p.waitForTimeout(150);
    const go = await p.evaluate(() => ({
      score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent,
      medal: document.getElementById('medal').className, medalName: document.getElementById('medalName').textContent,
      stats: document.getElementById('overStats').textContent, newBest: !document.getElementById('newBest').classList.contains('hidden'),
      stored: localStorage.getItem('eah:best_easy'), hud: !document.getElementById('hud').classList.contains('hidden')
    }));
    check('game over: shows score, best, NEW!, bronze medal, stats', go.score === '42' && go.best === '42' && go.newBest && /bronze/.test(go.medal) && /Bronze/.test(go.medalName) && /Notes:\s*17/.test(go.stats) && /Reached/.test(go.stats), go);
    check('game over: HUD hidden', !go.hud);
    check('best: saved for Easy (eah:best_easy = 42)', go.stored === '42', go.stored);
    await p.screenshot({ path: OUT + '/over.png' });
    // restart lock: Enter right away is ignored, after 0.7 s it restarts once
    await p.evaluate(() => { const G = EAH.Game, o = G.startGame.bind(G); window.__starts = 0; G.startGame = function () { window.__starts++; return o(); }; G.overAt = performance.now(); });
    await p.keyboard.press('Enter'); await p.waitForTimeout(60);
    check('restart lock: Enter within 0.7 s of game over is ignored', (await mode(p)) === 'over');
    await p.click('#btnAgain'); await p.waitForTimeout(60);
    check('restart lock: Play Again click within 0.7 s is ignored', (await mode(p)) === 'over');
    await p.waitForTimeout(750);
    await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    check('restart: Enter after 0.7 s restarts exactly once (focused Play Again not double-fired)', (await mode(p)) === 'ready' && (await p.evaluate(() => window.__starts)) === 1, await p.evaluate(() => window.__starts));
    check('restart: Enter that restarted did not also hop', (await p.evaluate(() => EAH.debug.world.stats.hops)) === 0);
    // game over → Menu
    await p.keyboard.press('Space'); await p.waitForTimeout(80);
    await forceGameOver(p); await p.waitForTimeout(800);
    check('game over: best not lowered by a worse run', (await p.evaluate(() => localStorage.getItem('eah:best_easy'))) === '42');
    await p.click('#btnOverMenu'); await p.waitForTimeout(150);
    check('game over: Menu → title shows best 42', (await mode(p)) === 'title' && (await p.textContent('#bestTitle')) === '42');
    // per difficulty
    await p.click('#btnSettings'); await p.click('#setDifficulty [data-v=normal]'); await p.click('#scrSettings .btn-back'); await p.waitForTimeout(100);
    check('best: title best switches to Normal (0)', (await p.textContent('#bestTitle')) === '0');
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(80); await p.keyboard.press('Space');
    await p.evaluate(() => { EAH.debug.world.score = 7; });
    await forceGameOver(p); await p.waitForTimeout(100);
    const bd = await p.evaluate(() => ({ e: localStorage.getItem('eah:best_easy'), n: localStorage.getItem('eah:best_normal'), hearts: EAH.debug.world.maxHearts }));
    check('best: saved per difficulty (easy 42, normal 7)', bd.e === '42' && bd.n === '7', bd);
    // tainted runs never save
    for (const qs of ['bot=1', 'speed=2', 'diff=hard', 'level=2']) {
      await boot(p, 'mute=1&seed=4&' + qs);
      await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(80);
      await p.evaluate(() => EAH.debug.world.hop());
      await p.evaluate(() => { EAH.debug.setBot(false); EAH.debug.world.score = 999; });
      await forceGameOver(p); await p.waitForTimeout(100);
      const st = await p.evaluate(() => ({ e: localStorage.getItem('eah:best_easy'), n: localStorage.getItem('eah:best_normal'), h: localStorage.getItem('eah:best_hard'), nb: !document.getElementById('newBest').classList.contains('hidden') }));
      check(`best: not saved for a ?${qs} run`, st.e === '42' && st.n === '7' && st.h === null && !st.nb, st);
    }
    // debug setSpeed mid-run taints
    await boot(p, 'mute=1&seed=4');
    await p.evaluate(() => EAH.debug.startGame()); await p.keyboard.press('Space');
    await p.evaluate(() => { EAH.debug.setSpeed(2); EAH.debug.world.score = 999; });
    await forceGameOver(p); await p.waitForTimeout(100);
    check('best: not saved after debug.setSpeed()', (await p.evaluate(() => localStorage.getItem('eah:best_normal'))) === '7');
    // debug setSpeed then a fresh game (autorestart path)
    await p.evaluate(() => { EAH.debug.setSpeed(2); EAH.debug.startGame(); });
    await p.keyboard.press('Space'); await p.evaluate(() => { EAH.debug.world.score = 998; });
    await forceGameOver(p); await p.waitForTimeout(100);
    check('best: not saved for a new game started while debug speed ≠ 1', (await p.evaluate(() => localStorage.getItem('eah:best_normal'))) === '7', await p.evaluate(() => localStorage.getItem('eah:best_normal')));
    await p.evaluate(() => EAH.debug.setSpeed(1));

    // ======================================================== 4. settings persistence + ?mute=1
    await boot(p, 'seed=4');
    await p.click('#btnSettings'); await p.waitForTimeout(100);
    await p.click('label.set:has(#setSfx)'); await p.click('label.set:has(#setMusic)'); await p.click('#setDifficulty [data-v=hard]');
    await p.reload(); await p.waitForFunction(() => EAH.debug && EAH.debug.mode === 'title');
    await p.click('#btnSettings'); await p.waitForTimeout(100);
    const ss = await p.evaluate(() => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, diff: document.querySelector('#setDifficulty .on') && document.querySelector('#setDifficulty .on').dataset.v, g: EAH.Game.settings }));
    check('settings: sound off, music off, Hard persist across reload', ss.sfx === false && ss.music === false && ss.diff === 'hard', ss);
    await p.click('label.set:has(#setSfx)'); await p.click('label.set:has(#setMusic)'); await p.click('#setDifficulty [data-v=easy]');
    await boot(p, 'mute=1&seed=4');
    await p.click('#btnSettings'); await p.click('label.set:has(#setSfx)'); await p.click('label.set:has(#setSfx)'); await p.click('#scrSettings .btn-back');
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(80);
    const mu = await p.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('eah:settings') || '{}').muted, audio: EAH.Audio.muted !== undefined ? EAH.Audio.muted : null, url: EAH.Game.urlMute }));
    check('?mute=1: muted in game, but never saved', mu.saved !== true && mu.url === true, mu);
    await boot(p, 'seed=4');
    check('?mute=1: a later normal load is not muted', (await p.evaluate(() => !!(EAH.Game.settings.muted || EAH.Game.urlMute))) === false);
    await p.close(); await ctx.close();

    // ======================================================== 4b. auto-pause, focused-button double starts (QA additions)
    ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    p = await ctx.newPage(); watch(p, 'autopause', errs);
    await boot(p, 'mute=1&seed=6');
    await p.evaluate(() => { const G = EAH.Game, o = G.startGame.bind(G); window.__starts = 0; G.startGame = function () { window.__starts++; return o(); }; });
    await p.focus('#btnPlay'); await p.keyboard.press('Space'); await p.waitForTimeout(200);
    {
      const st = await p.evaluate(() => ({ starts: window.__starts, mode: EAH.debug.mode, hops: EAH.debug.world.stats.hops, focus: document.activeElement && document.activeElement.id }));
      check('focus: Space on focused Play starts exactly once and does not hop', st.starts === 1 && st.mode === 'ready' && st.hops === 0, st);
    }
    await p.keyboard.press('Space'); await p.waitForTimeout(300);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(100);
    check('auto-pause: window blur while playing → paused', (await mode(p)) === 'paused' && (await ui(p)) === 'scrPause');
    await p.click('#btnResume'); await p.waitForTimeout(150);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(100);
    check('auto-pause: visibilitychange (tab hidden / app switched) → paused', (await mode(p)) === 'paused');
    await p.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(200);
    check('auto-pause: coming back stays paused until the child taps Resume', (await mode(p)) === 'paused');
    // blur in 'ready' (hovering before the first hop): does it pause? (DESIGN: auto-pause on blur)
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(150);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(100);
    check('auto-pause: window blur in ready (before the first hop) → paused', (await mode(p)) === 'paused');
    await p.click('#btnResume'); await p.waitForTimeout(150); await p.evaluate(() => document.activeElement && document.activeElement.blur());
    // pause screen: Space with the Resume button focused resumes once and does not hop
    await p.keyboard.press('Space'); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    let hR = await hops(p);
    await p.focus('#btnResume'); await p.keyboard.press('Space'); await p.waitForTimeout(150);
    check('focus: Space on focused Resume resumes without a hop', (await mode(p)) === 'playing' && (await hops(p)) === hR, { mode: await mode(p), d: (await hops(p)) - hR });
    // game over: Space on focused Play Again after the lock = one start, no hop
    await forceGameOver(p); await p.waitForTimeout(800);
    await p.evaluate(() => { window.__starts = 0; });
    await p.focus('#btnAgain'); await p.keyboard.press('Space'); await p.waitForTimeout(200);
    {
      const st = await p.evaluate(() => ({ starts: window.__starts, mode: EAH.debug.mode, hops: EAH.debug.world.stats.hops }));
      check('restart: Space on focused Play Again restarts exactly once, no hop', st.starts === 1 && st.mode === 'ready' && st.hops === 0, st);
    }
    // game over: Space on focused Menu goes to the title, does not restart
    await p.keyboard.press('Space'); await p.waitForTimeout(100);
    await forceGameOver(p); await p.waitForTimeout(800);
    await p.evaluate(() => { window.__starts = 0; });
    await p.focus('#btnOverMenu'); await p.keyboard.press('Space'); await p.waitForTimeout(200);
    check('focus: Space on focused Menu (game over) → title, no restart', (await mode(p)) === 'title' && (await p.evaluate(() => window.__starts)) === 0, { mode: await mode(p) });
    // pause → Restart button
    await p.evaluate(() => EAH.debug.startGame()); await p.keyboard.press('Space'); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await p.waitForTimeout(80);
    await p.evaluate(() => { window.__starts = 0; });
    await p.click('#btnRestart'); await p.waitForTimeout(150);
    check('pause: Restart starts a fresh run exactly once', (await mode(p)) === 'ready' && (await p.evaluate(() => window.__starts)) === 1 && (await hops(p)) === 0);
    await p.close(); await ctx.close();

    // ======================================================== 5. Change Pictures
    ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    p = await ctx.newPage(); watch(p, 'pictures', errs);
    await boot(p, 'mute=1&seed=5');
    await p.click('#btnCustomize'); await p.waitForTimeout(150);
    check('pictures: three slots (Ember, Notes, Background)', (await p.$$eval('#slotGrid .slot', e => e.length)) === 3);
    const opaque = await makePng(p, 300, 300, 'opaque'), transp = await makePng(p, 256, 256, 'transparent'), huge = await makePng(p, 4000, 3000, 'garden');
    await pickFile(p, 0, { name: 'photo.png', mimeType: 'image/png', buffer: opaque });
    await p.waitForFunction(() => EAH.Assets.hasCustom('frog'), null, { timeout: 8000 }).catch(() => {});
    let pc = await p.evaluate(() => ({ img: !!localStorage.getItem('eah:img_frog'), shape: localStorage.getItem('eah:shape_frog'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent, round: document.querySelector('#slotGrid .slot:nth-child(1) [data-shape=circle]').classList.contains('on'), cw: EAH.Assets.custom.frog && EAH.Assets.custom.frog.width }));
    check('pictures: opaque PNG → saved, auto round sticker', pc.img && pc.shape === 'circle' && /Your picture/.test(pc.tag) && pc.round && pc.cw === 512, pc);
    await pickFile(p, 1, { name: 'cutout.png', mimeType: 'image/png', buffer: transp });
    await p.waitForFunction(() => EAH.Assets.hasCustom('note'), null, { timeout: 8000 }).catch(() => {});
    pc = await p.evaluate(() => ({ img: !!localStorage.getItem('eah:img_note'), shape: localStorage.getItem('eah:shape_note') }));
    check('pictures: transparent PNG → saved as whole picture (fit)', pc.img && pc.shape === 'fit', pc);
    await p.click('#slotGrid .slot:nth-child(2) [data-shape=circle]'); await p.waitForTimeout(100);
    check('pictures: shape toggle Round saved', (await p.evaluate(() => localStorage.getItem('eah:shape_note'))) === 'circle');
    const tHuge = Date.now();
    await pickFile(p, 2, { name: 'huge.png', mimeType: 'image/png', buffer: huge });
    await p.waitForFunction(() => EAH.Assets.hasCustom('garden'), null, { timeout: 15000 }).catch(() => {});
    pc = await p.evaluate(async () => { const d = localStorage.getItem('eah:img_garden') || ''; const im = new Image(); im.src = d; try { await im.decode(); } catch (e) {} return { len: d.length, jpeg: d.startsWith('data:image/jpeg'), w: im.naturalWidth, h: im.naturalHeight }; });
    check('pictures: huge 4000×3000 image downscaled (≤1600 px, JPEG) and saved', pc.jpeg && pc.w === 1600 && pc.h === 1200 && pc.len < 2e6, Object.assign(pc, { ms: Date.now() - tHuge }));
    {
      const jpg = await makeJpeg(p, 4000, 3000), tJ = Date.now();
      const old = await p.evaluate(() => localStorage.getItem('eah:img_garden'));
      await pickFile(p, 2, { name: 'camera.jpg', mimeType: 'image/jpeg', buffer: jpg });
      await p.waitForFunction(o => localStorage.getItem('eah:img_garden') !== o, old, { timeout: 15000 }).catch(() => {});
      const pj = await p.evaluate(async () => { const d = localStorage.getItem('eah:img_garden') || ''; const im = new Image(); im.src = d; try { await im.decode(); } catch (e) {} return { len: d.length, jpeg: d.startsWith('data:image/jpeg'), w: im.naturalWidth, h: im.naturalHeight }; });
      check('pictures: big 4000×3000 JPEG (camera photo) → downscaled to 1600×1200 and saved', pj.jpeg && pj.w === 1600 && pj.h === 1200 && pj.len < 2e6, Object.assign(pj, { bytesIn: jpg.length, ms: Date.now() - tJ }));
      await pickFile(p, 2, { name: 'huge.png', mimeType: 'image/png', buffer: huge });
      await p.waitForTimeout(1500);
    }
    const before = await p.evaluate(() => ({ f: localStorage.getItem('eah:img_frog') }));
    await pickFile(p, 0, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await p.waitForTimeout(300);
    const toast = await p.evaluate(() => ({ t: document.getElementById('toast').textContent, shown: !document.getElementById('toast').classList.contains('hidden') }));
    check('pictures: non-image file → friendly error, old picture kept', toast.shown && /picture file/i.test(toast.t) && (await p.evaluate(() => localStorage.getItem('eah:img_frog'))) === before.f, toast);
    await pickFile(p, 0, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
    await p.waitForTimeout(400);
    check('pictures: corrupt .png → friendly error', /could not be opened/i.test(await p.textContent('#toast')), await p.textContent('#toast'));
    await p.screenshot({ path: OUT + '/pictures.png' });
    // persists across reload
    await p.reload(); await p.waitForFunction(() => EAH.debug && EAH.debug.mode === 'title');
    check('pictures: custom pictures survive a reload', await p.evaluate(() => EAH.Assets.hasCustom('frog') && EAH.Assets.hasCustom('note') && EAH.Assets.hasCustom('garden')));
    // render during play (magenta frog sticker, green garden)
    await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(900);
    const mag = await countColour(p, [255, 0, 255], 40), grn = await countColour(p, [24, 208, 24], 40);
    await p.screenshot({ path: OUT + '/pictures_play.png' });
    check('pictures: custom Ember (magenta sticker) is drawn in play', mag > 1500, mag);
    check('pictures: custom garden background is drawn in play', grn > 50000, grn);
    await p.keyboard.press('Space');
    await p.evaluate(() => { const w = EAH.debug.world, f = w.frog; w.notes.push({ id: 9998, x: f.x + 150, y: f.y - 140, prevX: f.x + 150, prevY: f.y - 140, rot: 0, prevRot: 0, ph: 0, sprite: 'eighth' }); EAH.Game.speed = 0.0001; });
    await p.waitForTimeout(200);
    check('pictures: custom note (cyan) is drawn in play', (await countColour(p, [0, 255, 255], 40)) > 200);
    await p.evaluate(() => { EAH.Game.speed = 1; });
    await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await p.click('#btnCustomize'); await p.waitForTimeout(150);
    await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]'); await p.waitForTimeout(150);
    check('pictures: Reset one slot removes only that picture', await p.evaluate(() => !localStorage.getItem('eah:img_frog') && !localStorage.getItem('eah:shape_frog') && !!localStorage.getItem('eah:img_note') && !EAH.Assets.hasCustom('frog')));
    await p.click('#btnResetAll'); await p.waitForTimeout(150);
    check('pictures: Reset all removes every picture', await p.evaluate(() => !['frog', 'note', 'garden'].some(s => localStorage.getItem('eah:img_' + s) || EAH.Assets.hasCustom(s))));
    await p.click('#scrCustom .btn-back'); await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(700);
    check('pictures: after reset the default art is back in play (no magenta)', (await countColour(p, [255, 0, 255], 40)) < 50);
    await p.close(); await ctx.close();

    // ======================================================== 6. layouts
    const sizes = [
      { n: 'desktop 1280×720', vp: { width: 1280, height: 720 } },
      { n: 'desktop 1920×1080', vp: { width: 1920, height: 1080 } },
      { n: 'desktop 1920×1080 DPR2', vp: { width: 1920, height: 1080 }, dpr: 2 },
      { n: 'desktop 800×600', vp: { width: 800, height: 600 } },
      { n: 'phone landscape 844×390', vp: { width: 844, height: 390 }, touch: true, dpr: 3 },
      { n: 'phone portrait 390×844', vp: { width: 390, height: 844 }, touch: true, dpr: 3, portrait: true },
      { n: 'iPad 1024×768', vp: { width: 1024, height: 768 }, touch: true, dpr: 2 },
      { n: 'iPad Pro 1366×1024', vp: { width: 1366, height: 1024 }, touch: true, dpr: 2 }
    ];
    for (const s of sizes) {
      ctx = await b.newContext({ viewport: s.vp, hasTouch: !!s.touch, isMobile: !!s.touch, deviceScaleFactor: s.dpr || 1 });
      p = await ctx.newPage(); const le = []; watch(p, s.n, le);
      await boot(p, 'mute=1&seed=2');
      await p.waitForTimeout(300);
      const tag = s.n.replace(/[^a-z0-9]+/gi, '_');
      const problems = [];
      const fitCheck = async scr => {
        return p.evaluate(([scr, touch]) => {
          const el = document.querySelector('#' + scr + ' .panel, #' + scr + ' .title-wrap'), vw = innerWidth, vh = innerHeight, r = el.getBoundingClientRect();
          const scrolls = el.scrollHeight > el.clientHeight + 2;
          const out = [];
          if (r.left < -1 || r.right > vw + 1) out.push('panel wider than screen ' + Math.round(r.left) + '..' + Math.round(r.right));
          if (!scrolls && (r.top < -1 || r.bottom > vh + 1)) out.push('panel taller than screen and not scrollable');
          // every button reachable: scroll it into view then it must be inside the viewport and topmost at its centre
          for (const bt of el.querySelectorAll('button, .btn, input[type=range]')) {
            if (bt.offsetParent === null) continue;
            bt.scrollIntoView({ block: 'center' });
            const q = bt.getBoundingClientRect(); if (q.width === 0) continue;
            const cx = q.left + q.width / 2, cy = q.top + q.height / 2;
            const top = document.elementFromPoint(cx, cy);
            if (cx < 0 || cx > vw || cy < 0 || cy > vh || !(top && (bt === top || bt.contains(top) || top.contains(bt) || (top.closest('label') && top.closest('label').contains(bt)))))
              out.push('unreachable: ' + (bt.id || bt.textContent.trim().slice(0, 20) || bt.className));
            if (touch && q.height < 30 && !bt.matches('input')) out.push('small target ' + (bt.id || bt.textContent.trim().slice(0, 14)) + ' ' + Math.round(q.height) + 'px');
          }
          if (document.scrollingElement.scrollWidth > vw + 1) out.push('page scrolls sideways');
          return out;
        }, [scr, !!s.touch]);
      };
      problems.push(...(await fitCheck('scrTitle')).map(x => 'title: ' + x));
      await p.screenshot({ path: `${OUT}/layout_${tag}_title.png` });
      for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
        await p.evaluate(b => document.querySelector(b).click(), btn); await p.waitForTimeout(200);
        problems.push(...(await fitCheck(scr)).map(x => scr + ': ' + x));
        await p.screenshot({ path: `${OUT}/layout_${tag}_${scr}.png` });
        await p.evaluate(scr => document.querySelector('#' + scr + ' .btn-back').click(), scr); await p.waitForTimeout(100);
      }
      // play
      await p.evaluate(() => EAH.debug.startGame()); await p.waitForTimeout(300);
      if (s.portrait) {
        const rot = await vis(p, '#rotate');
        check(`layout ${s.n}: rotate prompt shows when held upright`, rot);
        const t1 = await p.evaluate(() => EAH.debug.world.t); await p.waitForTimeout(300);
        check(`layout ${s.n}: game waits behind the rotate prompt`, (await p.evaluate(() => EAH.debug.world.t)) === t1);
        await p.screenshot({ path: `${OUT}/layout_${tag}_rotate.png` });
        await p.tap('#btnRotateOk'); await p.waitForTimeout(200);
        const after = await p.evaluate(() => ({ rot: !document.getElementById('rotate').classList.contains('hidden'), mode: EAH.debug.mode, hops: EAH.debug.world.stats.hops }));
        check(`layout ${s.n}: "Play upright anyway" hides it without a hop`, !after.rot && after.mode === 'ready' && after.hops === 0, after);
        await p.setViewportSize({ width: s.vp.height, height: s.vp.width }); await p.waitForTimeout(400);
        check(`layout ${s.n}: turning the phone sideways keeps the prompt away and the canvas fills the screen`, !(await vis(p, '#rotate')) && await p.evaluate(() => !EAH.Game.renderer.portrait && Math.abs(parseFloat(document.getElementById('game').style.width) - innerWidth) < 2));
        await p.setViewportSize(s.vp); await p.waitForTimeout(400);
      }
      if (s.touch) {
        await p.touchscreen.tap(Math.round(s.vp.width * 0.5), Math.round(s.vp.height * 0.6)); await p.waitForTimeout(120);
        const st = await p.evaluate(() => ({ m: EAH.debug.mode, h: EAH.debug.world.stats.hops }));
        check(`layout ${s.n}: touch tap starts and hops (exactly 1)`, st.m === 'playing' && st.h === 1, st);
        await p.waitForTimeout(400);
        const h1 = await hops(p);
        await p.tap('#btnMuteHud'); await p.waitForTimeout(80);
        check(`layout ${s.n}: tapping Mute does not hop`, (await hops(p)) === h1);
        await p.tap('#btnPause'); await p.waitForTimeout(150);
        check(`layout ${s.n}: tapping Pause pauses, no hop`, (await mode(p)) === 'paused' && (await hops(p)) === h1);
        problems.push(...(await fitCheck('scrPause')).map(x => 'pause: ' + x));
        await p.screenshot({ path: `${OUT}/layout_${tag}_pause.png` });
        await p.tap('#btnResume'); await p.waitForTimeout(120);
        check(`layout ${s.n}: tapping Resume resumes, no hop (no ghost tap)`, (await mode(p)) === 'playing' && (await hops(p)) === h1);
        // double hop by touch: two quick taps
        await p.waitForFunction(() => EAH.debug.world.frog.onGround, null, { timeout: 4000 }).catch(() => {});
        const dt0 = await p.evaluate(() => ({ h: EAH.debug.world.stats.hops, d: EAH.debug.world.stats.doubleHops }));
        await p.touchscreen.tap(Math.round(s.vp.width * 0.5), Math.round(s.vp.height * 0.6)); await p.waitForTimeout(160);
        await p.touchscreen.tap(Math.round(s.vp.width * 0.5), Math.round(s.vp.height * 0.6)); await p.waitForTimeout(40);
        const dt1 = await p.evaluate(() => ({ h: EAH.debug.world.stats.hops, d: EAH.debug.world.stats.doubleHops }));
        check(`layout ${s.n}: two quick touch taps = hop + wing-flap double hop (not blocked by the double-tap guard)`, dt1.d === dt0.d + 1, { dt0, dt1 });
        if (!s.portrait) check(`layout ${s.n}: no rotate prompt when held sideways`, !(await vis(p, '#rotate')));
        // safe area: fake a notch (47 px) + home bar through the probe the game reads; canvas HUD must move inside
        const sa = await p.evaluate(() => {
          const st = document.createElement('style'); st.id = 'qaSafe'; st.textContent = '#safeProbe{padding:47px 47px 21px 47px !important}'; document.head.appendChild(st);
          EAH.Game.relayout(); const R = EAH.Game.renderer, k = R.cssScale;
          const heartsLeftCss = (-R.ox + 14 + R.safe.l + R.ox) * k - 8 * k, heartsTopCss = (-R.oy + 12 + R.safe.t + R.oy) * k - 6 * k;
          const r = { safe: R.safe, heartsLeftCss, heartsTopCss };
          st.remove(); EAH.Game.relayout(); return r;
        });
        check(`layout ${s.n}: canvas HUD (hearts) moves inside a 47 px notch inset`, sa.heartsLeftCss >= 46 && sa.heartsTopCss >= 46, sa);
      } else {
        await p.keyboard.press('Space'); await p.waitForTimeout(400);
      }
      const hud = await p.evaluate(() => { const r = document.getElementById('hud').getBoundingClientRect(), R = EAH.Game.renderer; return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, cw: document.getElementById('game').width, px: R.px }; });
      if (!(hud.l >= 0 && hud.t >= 0 && hud.r <= hud.vw && hud.b <= hud.vh && hud.r - hud.l > 40)) problems.push('HUD outside the screen ' + JSON.stringify(hud));
      await p.screenshot({ path: `${OUT}/layout_${tag}_play.png` });
      await forceGameOver(p); await p.waitForTimeout(300);
      problems.push(...(await fitCheck('scrOver')).map(x => 'over: ' + x));
      await p.screenshot({ path: `${OUT}/layout_${tag}_over.png` });
      check(`layout ${s.n}: panels fit or scroll, all buttons reachable, HUD on screen`, problems.length === 0, problems.join(' | '));
      check(`layout ${s.n}: no console errors`, le.length === 0, le.join(' | '));
      errs.push(...le);
      await ctx.close();
    }

    // ======================================================== 7. long bot soak
    ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    p = await ctx.newPage(); const se = []; watch(p, 'soak', se);
    await boot(p, 'speed=16&bot=1&autorestart=1&autostart=1&mute=1&seed=11&skill=0.3&diff=hard', 'ready|playing|over');
    const soakMs = QUICK ? 15000 : 60000;
    const tS = Date.now(); let maxLevel = 0;
    while (Date.now() - tS < soakMs) { await sleep(500); maxLevel = Math.max(maxLevel, await p.evaluate(() => EAH.debug.world.level || 0)); }
    const soak = await p.evaluate(() => ({ games: EAH.debug.stats.games, scores: EAH.debug.stats.scores.slice(-8), errors: EAH.debug.stats.errors, mode: EAH.debug.mode, best: ['easy', 'normal', 'hard'].map(d => localStorage.getItem('eah:best_' + d)), parts: EAH.debug.weather.particles.length }));
    check(`soak: ${soakMs / 1000} s at speed 16 with the bot, games complete`, soak.games >= 1, soak);
    check('soak: zero errors (console + frame loop)', se.length === 0 && soak.errors.length === 0, se.concat(soak.errors).slice(0, 5));
    check('soak: bot runs never save a best score', soak.best.every(v => v === null), soak.best);
    check('soak: particles under the 260 cap', soak.parts <= 260, soak.parts);
    console.log('  soak info: games ' + soak.games + ', last scores ' + soak.scores.join(',') + ', max level seen ' + maxLevel);
    errs.push(...se);
    await ctx.close();

    // ======================================================== 7b. can a good bot reach the later planets at speed 16?
    for (const diff of ['easy', 'normal']) {
      ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
      p = await ctx.newPage(); const re = []; watch(p, 'reach-' + diff, re);
      await boot(p, `speed=16&bot=1&autorestart=1&autostart=1&mute=1&seed=21&skill=1&diff=${diff}`, 'ready|playing|over');
      const tR = Date.now(), lim = QUICK ? 40000 : 90000; let mx = 0;
      while (Date.now() - tR < lim && mx < 4) { await sleep(2000); mx = Math.max(mx, await p.evaluate(() => Math.max(EAH.debug.world.level || 0, ...(EAH.debug.stats.levels.length ? EAH.debug.stats.levels : [0])))); }
      const rs = await p.evaluate(() => ({ games: EAH.debug.stats.games, scores: EAH.debug.stats.scores.slice(-6), levels: EAH.debug.stats.levels.slice(-6), errors: EAH.debug.stats.errors.length }));
      console.log(`  reach info (${diff}, skill 1): max level ${mx} (planet ${mx + 1}), games ${rs.games}, scores ${rs.scores.join(',')}, levels ${rs.levels.join(',')}`);
      check(`reach: skilled bot on ${diff} reaches planet 4 (Starlight) at speed 16`, mx >= 3, { mx, rs });
      check(`reach: ${diff} run has no errors`, re.length === 0 && rs.errors === 0, re.slice(0, 3));
      errs.push(...re);
      await ctx.close();
    }
  } catch (e) {
    check('suite ran without crashing', false, String(e && e.stack || e));
  }
  await b.close();

  // ======================================================== 8. shared extras check
  try {
    const r = cp.spawnSync('node', ['shared/daily-mobile/test_extras.js', 'projects/daily-game/dragon-arctic-hop'], { cwd: REPO, encoding: 'utf8', timeout: 240000 });
    const outp = (r.stdout || '') + (r.stderr || '');
    const fl = outp.split('\n').filter(l => /^FAIL/.test(l));
    check('test_extras.js passes (' + (outp.match(/^PASS/mg) || []).length + ' checks)', r.status === 0 && fl.length === 0, fl.join(' | ') || outp.slice(-400));
  } catch (e) { check('test_extras.js ran', false, String(e)); }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('Failed: ' + fails.join('; ')); process.exit(1); }
})();
