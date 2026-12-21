// Mobile functional QA (essentials) for the iPhone / iPad platform layer of Tilly's Firefly Tower.
// Real touch (CDP Input.dispatchTouchEvent + page.touchscreen) in isMobile/hasTouch contexts. Covers what
// tests/e2e/mobile.js does not: rotation while a finger is down, pointercancel, three fingers, fingers that start on
// the HUD or jump button, menu taps that never move Tilly, visibilitychange pause + audio suspend/resume, first-touchend audio
// unlock, kid-proofing (pinch / double-tap / long-press blocked, panels still scroll), items only dropping inside the
// reachable play range (bot at speed 8), magnet bubbles come up and the HUD timer shows only while active,
// manifest + icons + texts of this game (no leftovers), ocp: storage keys, zero console errors.
// Usage: node tests/e2e/mobile_qa.js [--quick]   (--quick = 10 s bot runs)  → PASS/FAIL lines, exit 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../game');
const GAME = 'file://' + path.join(ROOT, 'index.html');
const OUT = path.resolve(__dirname, '../out/mobile_qa'); fs.mkdirSync(OUT, { recursive: true });
const QUICK = process.argv.includes('--quick');
const BOT_MS = QUICK ? 10000 : 30000;

let pass = 0, fail = 0; const fails = [];
const check = (name, ok, info) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; fails.push(name); console.log('FAIL ' + name + (info !== undefined ? '  — ' + JSON.stringify(info).slice(0, 400) : '')); }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOBILE = [['iphone-portrait', 393, 852, 3], ['iphone-landscape', 852, 393, 3], ['ipad-portrait', 820, 1180, 2], ['ipad-landscape', 1180, 820, 2]];

async function openDev(b, [name, w, h, dsf], q) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p._errs = [];
  p.on('console', m => { if (m.type() === 'error') p._errs.push(m.text()); }); p.on('pageerror', e => p._errs.push(String(e)));
  await p.goto(GAME + '?mute=1&seed=4' + (q || ''));
  await p.waitForFunction(() => window.TFT && TFT.debug && TFT.debug.mode && TFT.debug.mode !== 'boot', null, { timeout: 15000 });
  const cdp = await ctx.newCDPSession(p);
  p.touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] != null ? q[2] : i })) });
  p.sceneToCss = (x, y) => p.evaluate(([x, y]) => { const R = TFT.Game.renderer, c = document.getElementById('game').getBoundingClientRect(); return [c.left + (x + R.SX) / R.VW * c.width, c.top + (y + R.SY) / R.VH * c.height]; }, [x, y]);
  p.center = sel => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
  return { ctx, p };
}
const quiet = p => p.evaluate(() => { const w = TFT.debug.world; w.items.length = 0; w._nextSpawn = 1e9; w._nextPumpkin = 1e9; w.otter.invuln = 99; });

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const dev of MOBILE) {
    const name = dev[0];
    const { ctx, p } = await openDev(b, dev);
    // audio unlock on the first touchend (iOS rule): the context exists after a tap on the title
    await p.touchscreen.tap(5, 5); await sleep(100);
    check(`${name}: first touch creates / resumes the audio context`, await p.evaluate(() => !!TFT.Audio.ctx));
    // a tap on How to Play never starts or steers anything; its panel scrolls (kid-proofing exempts panels)
    await p.touchscreen.tap(...await p.center('#btnHow')); await sleep(300);
    check(`${name}: How to Play opens by touch`, (await p.evaluate(() => TFT.UI.current)) === 'scrHow');
    const blocked = await p.evaluate(() => {
      const mk = (target) => { const e = new Event('touchmove', { bubbles: true, cancelable: true }); target.dispatchEvent(e); return e.defaultPrevented; };
      return { canvas: mk(document.getElementById('game')), panel: mk(document.querySelector('#scrHow .panel')) };
    });
    check(`${name}: touchmove blocked on the canvas, allowed inside panels`, blocked.canvas && !blocked.panel, blocked);
    const gz = await p.evaluate(() => { const e = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; });
    check(`${name}: pinch-zoom gesture blocked`, gz);
    // QA: the OK button must be tappable without scrolling (a child won't scroll); report it on its own, then scroll
    // it into view so one layout bug doesn't cascade into every later check on this device
    const okVis = await p.evaluate(() => { const b = document.querySelector('#scrHow .btn-back'), r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && b.contains(h); });
    check(`${name}: How to Play OK button tappable without scrolling`, okVis);
    await p.evaluate(() => document.querySelector('#scrHow .btn-back').scrollIntoView({ block: 'nearest' })); await sleep(150);
    await p.touchscreen.tap(...await p.center('#scrHow .btn-back')); await sleep(300);
    check(`${name}: How to Play OK returns to the title`, (await p.evaluate(() => TFT.UI.current)) === 'scrTitle');
    check(`${name}: ghost click after the Back tap did not start a game`, (await p.evaluate(() => TFT.debug.mode)) === 'title');
    // play
    await p.touchscreen.tap(...await p.center('#btnPlay')); await sleep(400);
    await p.waitForFunction(() => TFT.debug.world.state === 'playing', null, { timeout: 5000 }).catch(() => {});
    await quiet(p);
    const rg = await p.evaluate(() => [TFT.debug.world.cfg.xMin, TFT.debug.world.cfg.xMax]);
    // a finger that starts on the HUD pause button pauses and never steers
    const x0 = await p.evaluate(() => TFT.debug.world.otter.x);
    const pb = await p.center('#btnPause');
    await p.touch('touchStart', [[pb[0], pb[1], 1]]); await sleep(60); await p.touch('touchMove', [[pb[0] - 5, pb[1] + 4, 1]]);   /* a real tap wiggles a little (sliding off the button cancels it) */ await p.touch('touchEnd', []); await sleep(300);
    const st = await p.evaluate(() => ({ mode: TFT.debug.mode, x: TFT.debug.world.otter.x, down: TFT.Game.pointerDown }));
    check(`${name}: finger on HUD pause pauses and never steers`, st.mode === 'paused' && Math.abs(st.x - x0) < 2 && !st.down, st);
    await p.touchscreen.tap(...await p.center('#btnResume')); await sleep(300);
    // a finger that starts on the jump button hops but never steers
    const ab = await p.center('#btnAction');
    await p.evaluate(() => { const w = TFT.debug.world; w.otter.air = false; w.otter.y = w.cfg.otterRestY || 446; w.otter.vy = 0; });
    const j0 = await p.evaluate(() => TFT.Game.run.jumps);
    await p.touch('touchStart', [[ab[0], ab[1], 3]]); await sleep(60); await p.touch('touchMove', [[ab[0] - 60, ab[1], 3]]); await sleep(300);
    const sa = await p.evaluate(() => ({ jumps: TFT.Game.run.jumps, down: TFT.Game.pointerDown }));
    await p.touch('touchEnd', []); await sleep(100);
    check(`${name}: finger on the jump button hops and does not steer`, sa.jumps === j0 + 1 && !sa.down, sa);
    // three fingers: the first steers, the others hop at most once each, nothing breaks
    const L = await p.sceneToCss(rg[0] + 40, 300), M = await p.sceneToCss(480, 250), N = await p.sceneToCss(520, 200);
    await p.evaluate(() => { const w = TFT.debug.world; w.otter.air = false; w.otter.y = w.cfg.otterRestY || 446; w.otter.vy = 0; });
    await p.touch('touchStart', [[L[0], L[1], 1]]); await sleep(50);
    await p.touch('touchStart', [[L[0], L[1], 1], [M[0], M[1], 2]]); await sleep(50);
    await p.touch('touchStart', [[L[0], L[1], 1], [M[0], M[1], 2], [N[0], N[1], 3]]); await sleep(1600);
    const s3 = await p.evaluate(() => ({ x: TFT.debug.world.otter.x, err: TFT.debug.stats.errors.length }));
    check(`${name}: three fingers: Tilly follows finger 1`, Math.abs(s3.x - (rg[0] + 40)) < 30 && s3.err === 0, s3);
    // pointercancel (iOS system gesture): steering stops
    await p.touch('touchCancel', []); await sleep(150);
    check(`${name}: touchcancel releases the steering finger`, await p.evaluate(() => !TFT.Game.pointerDown));
    // rotation while a finger is down: the finger is released, Tilly stays in range
    await p.touch('touchStart', [[L[0], L[1], 1]]); await sleep(300);
    await p.setViewportSize({ width: dev[2], height: dev[1] }); await sleep(600);
    const rot = await p.evaluate(() => { const w = TFT.debug.world; return { down: TFT.Game.pointerDown, x: w.otter.x, xMin: w.cfg.xMin, xMax: w.cfg.xMax }; });
    check(`${name}: rotating with a finger down releases it and keeps Tilly in range`, !rot.down && rot.x >= rot.xMin - 1 && rot.x <= rot.xMax + 1, rot);
    await p.touch('touchEnd', []); await sleep(100);
    await p.setViewportSize({ width: dev[1], height: dev[2] }); await sleep(600);
    // visibilitychange: pause + audio suspend, resume restores audio
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(200);
    const hid = await p.evaluate(() => ({ mode: TFT.debug.mode, hidden: TFT.Audio._hidden }));
    check(`${name}: app switch pauses the game and suspends audio`, hid.mode === 'paused' && hid.hidden === true, hid);
    await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(100);
    check(`${name}: coming back un-suspends audio (game stays paused until Resume)`, await p.evaluate(() => TFT.Audio._hidden === false && TFT.debug.mode === 'paused'));
    await p.touchscreen.tap(...await p.center('#btnResume')); await sleep(200);
    // bot at speed 8: every drop lands inside the reachable play range
    await p.evaluate(() => {
      window._drops = []; const G = TFT.Game, o = G.handleEvents.bind(G);
      window._mag = { puffs: 0, pops: 0, hudOff: 0, hudOn: 0 };
      G.handleEvents = function (ev) { for (const e of ev) { if (e.type === 'puff') window._drops.push(e.x); if (e.type === 'puff' && e.kind === 'magnet') window._mag.puffs++; if (e.type === 'magnet') window._mag.pops++; } return o(ev); };
      const w = TFT.debug.world; w.otter.invuln = 0; TFT.debug.gotoLevel(0); TFT.debug.setBot(true, 1); TFT.debug.setSpeed(8);
    });
    // sample the HUD magnet-timer box while the bot plays: red ring pixels only while getState().magnet.t > 0
    const t0 = Date.now(), hudBad = [];
    while (Date.now() - t0 < BOT_MS) {
      await sleep(400);
      const h = await p.evaluate(() => {
        const R = TFT.Game.renderer, c = document.getElementById('game'), g = c.getContext('2d'), k = c.width / R.VW, w = TFT.debug.world, hm = w.heartsMax || 3;
        const X = Math.round((R.ins.left + 14 + 24 + 30 * hm + 10 + 10) * k), Y = Math.round((R.ins.top + 16) * k), W = Math.round(38 * k), H = Math.round(38 * k);
        const d = g.getImageData(X, Y, W, H).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 225 && d[i + 1] > 60 && d[i + 1] < 130 && d[i + 2] > 75 && d[i + 2] < 145) n++;
        return { t: w.magnet.t, n: n / (k * k) };
      });
      if (h.t > 0.3) { if (h.n > 15) await p.evaluate(() => window._mag.hudOn++); }
      else if (h.t === 0) { if (h.n > 15) hudBad.push(h); else await p.evaluate(() => window._mag.hudOff++); }
    }
    const mag = await p.evaluate(() => window._mag);
    check(`${name}: bot ×8: magnet bubbles come up (${mag.puffs}) and get popped (${mag.pops})`, mag.puffs >= 1 && mag.pops >= 1, mag);
    check(`${name}: HUD magnet timer only while the magnet is on (seen on ${mag.hudOn}×, off ${mag.hudOff}×)`, hudBad.length === 0 && mag.hudOff > 0 && (mag.pops === 0 || mag.hudOn > 0), { hudBad: hudBad.slice(0, 3), mag });
    const dr = await p.evaluate(() => ({ drops: window._drops, xMin: TFT.debug.world.cfg.xMin, xMax: TFT.debug.world.cfg.xMax, lv: TFT.debug.world.level, err: TFT.debug.stats.errors }));
    const out = dr.drops.filter(x => x < dr.xMin - 0.5 || x > dr.xMax + 0.5);
    check(`${name}: bot ×8: ${dr.drops.length} drops all inside the play range [${Math.round(dr.xMin)}, ${Math.round(dr.xMax)}]`, dr.drops.length > 10 && out.length === 0, { out: out.slice(0, 5), n: dr.drops.length });
    await p.screenshot({ path: `${OUT}/${name}_bot.png` });
    check(`${name}: no console / runtime errors`, p._errs.length === 0 && dr.err.length === 0, p._errs.concat(dr.err).slice(0, 3));
    await ctx.close();
  }
  // manifest + icons
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  check('manifest: name, standalone/fullscreen display, icons listed', /Tilly/.test(man.name) && /fullscreen|standalone/.test(man.display) && man.icons.length >= 2, man.name);
  const icons = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'].map(f => [f, fs.existsSync(path.join(ROOT, 'assets/icons', f))]);
  check('icons: 180 / 192 / 512 PNGs present', icons.every(i => i[1]), icons);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('index.html: viewport-fit=cover, apple-touch-icon, manifest link', /viewport-fit=cover/.test(html) && /apple-touch-icon/.test(html) && /manifest\.webmanifest/.test(html));
  check('manifest + index.html: this game\'s names (Firefly Tower), no leftovers of the old game', /Firefly Tower/.test(man.short_name) && /Firefly Tower/.test(html) &&
    !/sprocket|aurora|arctic|robot|shield|\bgems?\b|pap:/i.test(JSON.stringify(man) + html), { short: man.short_name });
  check('index.html: extras use the ocp: storage prefix and the TFT namespace', /data-prefix="ocp:"/.test(html) && /data-ns="TFT"/.test(html));
  { // storage keys written during a phone session all use ocp:
    const { ctx, p } = await openDev(b, MOBILE[0], '&autostart=1');
    await p.evaluate(() => { TFT.Game.setSetting('difficulty', 'easy'); TFT.Game.setSetting('difficulty', 'normal'); });
    const keys = await p.evaluate(() => Object.keys(localStorage));
    check('storage (phone): every key uses the ocp: prefix', keys.length > 0 && keys.every(k => k.startsWith('ocp:')), keys);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
})();
