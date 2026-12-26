// Visual QA screenshots for Bubu's Teacup Boat (report-only QA; does not touch game code).
// Every screen x 4 viewports x EN/VI, every chapter (sunny/breezy/rain/rainbow) at ages 3/4/5/6, phases build/load/drive/return/arrive/
// wrong/hint/party/wipe, surprises (robot, shooting star, snow), Talk time, pause, banner, session done, notch insets on.
// CSS-px screenshots (deviceScaleFactor 1). Out: tests/out/visual/<device>-<lang>-<name>.png + measure-<device>-<lang>.json
//   node tests/visual/shots.js [devices] [langs] [parts]   parts: title,play,phases,surprise,talk  (default all)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, ins: { t: 59, r: 0, b: 34, l: 0 } },
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, ins: { t: 0, r: 59, b: 21, l: 59 } },
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, ins: { t: 24, r: 0, b: 20, l: 0 } },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, ins: { t: 24, r: 0, b: 20, l: 0 } }
];
const wantD = (process.argv[2] || '').split(',').filter(Boolean);
const wantL = (process.argv[3] || 'en,vi').split(',').filter(Boolean);
const parts = (process.argv[4] || 'title,play,phases,surprise,talk').split(',');
const DPR = +(process.env.DPR || 1);
const waitFor = (page, fn, arg, timeout = 60000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
const PLANET = ['sunny', 'breezy', 'rain', 'rainbow'];
const TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'] };

(async () => {
  const srv = await serve(), browser = await chromium.launch();
  for (const d of DEVICES) for (const lang of wantL) {
    if (wantD.length && !wantD.includes(d.name)) continue;
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errs = [], report = {};
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push(String(e)));
    const tag = `${d.name}-${lang}` + (DPR !== 1 ? `-x${DPR}` : '');
    const shot = async name => {
      try { await page.screenshot({ path: path.join(OUT, `${tag}-${name}.png`) }); report[name] = await measure(page); }
      catch (e) { errs.push(name + ': ' + e.message.split('\n')[0]); }
    };
    const insets = async on => {
      await page.evaluate(([i, on]) => {
        const r = document.documentElement.style;
        for (const [k, v] of [['--sa-t', i.t], ['--sa-r', i.r], ['--sa-b', i.b], ['--sa-l', i.l]]) r.setProperty(k, (on ? v : 0) + 'px');
        window.dispatchEvent(new Event('resize'));
      }, [d.ins, on]);
      await page.waitForTimeout(350);
    };
    const fresh = async (q = {}) => {
      await page.goto(`${srv.url}?mute=1&novoice=1&seed=${q.seed || 3}&age=${q.age || 4}&lang=${lang}`);
      await waitFor(page, () => window.KB && KB.debug && KB.debug.mode === 'title', null, 20000);
      await insets(!q.noInsets);
    };
    const start = async (topic, level, settle = true) => {
      await page.evaluate(([t, lv]) => { KB.debug.startGame(); const w = KB.debug.world; w.levels[lv] = t; w.startLevel(lv); KB.debug.setSpeed(6); }, [topic, level]);
      await waitFor(page, () => KB.debug.world.interactive && KB.debug.world.phaseTime > 0.8);
      await page.evaluate(() => KB.debug.setSpeed(1));
      if (settle) await page.waitForTimeout(level % 4 === 0 ? 300 : 2700);
    };
    const freeze = async () => { await page.evaluate(() => KB.debug.setSpeed(0.1)); await page.waitForTimeout(120); };
    const tapHouse = wantRight => page.evaluate(r => {
      const w = KB.debug.world, a = w.answer(), h = w.houses.find(x => r ? x.id === a.houseId : x.id !== a.houseId);
      const b = w.houseHit(h.id); w.pointerDown(b.cx, b.cy); w.pointerUp(b.cx, b.cy); return h.id;
    }, wantRight);
    const step = async (name, fn) => { try { await fn(); } catch (e) { errs.push(name + ': ' + e.message.split('\n')[0]); } };

    if (parts.includes('title')) await step('title', async () => {
      await fresh({}); await page.waitForTimeout(1500); await shot('00-title');
      await fresh({ noInsets: true }); await page.waitForTimeout(1200); await shot('00-title-noinsets');
      await fresh({});
      const gb = await (await page.$('#btnParents')).boundingBox();
      await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down(); await page.waitForTimeout(2300); await page.mouse.up();
      await page.waitForTimeout(400); await shot('01-settings');
      // banner
      await page.goto(`${srv.url}?mute=1&novoice=1&seed=3&age=4&lang=${lang}`);
      await waitFor(page, () => window.KB && KB.debug && KB.debug.mode === 'title', null, 20000); await insets(true);
      for (const lv of [0, 2]) {
        await page.evaluate(lv => { KB.debug.startGame(); const w = KB.debug.world; w.levels[lv] = 'colors'; w.startLevel(lv); KB.debug.setSpeed(1); }, lv);
        await waitFor(page, () => KB.debug.world.state === 'intro' && KB.debug.world.stateTime > 0.7);
        await freeze(); await shot(`02-banner-${PLANET[lv]}`);
      }
    });

    if (parts.includes('play')) for (const age of [3, 4, 5, 6]) for (let lv = 0; lv < 4; lv++) await step(`play${age}-${lv}`, async () => {
      await fresh({ seed: 10 + age * 4 + lv, age }); await start(TOPICS[age][lv], lv); await shot(`10-play-age${age}-${PLANET[lv]}-${TOPICS[age][lv]}`);
    });
    if (parts.includes('play')) for (let lv = 1; lv < 4; lv++) await step(`colors${lv}`, async () => {
      await fresh({ seed: 40 + lv, age: 4 }); await start('colors', lv); await shot(`11-play-colors-${PLANET[lv]}`);
    });
    if (parts.includes('play')) for (let lv = 0; lv < 4; lv++) await step(`shapes5${lv}`, async () => {   // age 5 shapes = mixed colours incl. pink
      await fresh({ seed: 60 + lv, age: 5 }); await start('shapes', lv); await page.evaluate(() => { KB.debug.setSpeed(6); });
      await waitFor(page, () => KB.debug.world.round >= 1 || KB.debug.world.phase === 'party', null, 1000).catch(() => {});
      await page.evaluate(() => KB.debug.setSpeed(1)); await shot(`11-play-shapes5-${PLANET[lv]}`);
    });

    if (parts.includes('phases')) await step('phases', async () => {
      await fresh({ seed: 6 });
      await page.evaluate(() => { KB.debug.startGame(); const w = KB.debug.world; w.levels[0] = 'colors'; w.startLevel(0); KB.debug.setSpeed(1); });
      await waitFor(page, () => KB.debug.world.state === 'round' && KB.debug.world.phase === 'build' && KB.debug.world.phaseTime > 0.7, null, 20000);
      await freeze(); await shot('20-build');
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.world.phase === 'load' && KB.debug.world.phaseTime > 0.35, null, 20000);
      await freeze(); await shot('21-load');
      await page.evaluate(() => KB.debug.setSpeed(4));
      await waitFor(page, () => KB.debug.world.interactive && KB.debug.world.phaseTime > 0.5, null, 20000);
      // wrong
      await page.evaluate(() => KB.debug.setSpeed(1));
      await tapHouse(false);
      await waitFor(page, () => KB.debug.events.some(e => e.type === 'wrong'), null, 20000);
      await page.waitForTimeout(450); await freeze(); await shot('22-wrong');
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.world.cart.state === 'auto' || KB.debug.world.cart.state === 'return' || KB.debug.world.cart.vel < -50, null, 5000).catch(() => {});
      await page.waitForTimeout(250); await freeze(); await shot('23-reverse');
      await page.evaluate(() => KB.debug.setSpeed(3));
      await waitFor(page, () => KB.debug.world.interactive, null, 20000);
      await page.evaluate(() => { KB.debug.setSpeed(1); KB.debug.world.hint(); });
      await waitFor(page, () => { const w = KB.debug.world; return w.hintHand && w.hintHand.alpha > 0.8 && (w.hintGlow || 0) > 0.5; }, null, 10000).catch(() => {});
      await shot('24-hint');
      await page.evaluate(() => KB.debug.setSpeed(0.6));
      await tapHouse(true);
      await waitFor(page, () => { const c = KB.debug.world.cart; return c.state !== 'wait' && c.edge !== 'trunk' && Math.abs(c.vel) > 200; }, null, 15000).catch(() => {});
      await freeze(); await shot('25-drive');
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.world.phase === 'arrive' && KB.debug.world.phaseTime > 0.25, null, 20000).catch(() => {});
      await freeze(); await shot('26-arrive');
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.events.some(e => e.type === 'hearts'), null, 20000).catch(() => {});
      await page.waitForTimeout(300); await freeze(); await shot('27-deliver');
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.world.phase === 'return' && KB.debug.world.phaseTime > 0.3, null, 20000).catch(() => {});
      await freeze(); await shot('28-return');   // boat sailing back (left in landscape / down in portrait)
      await page.evaluate(() => { KB.debug.setSpeed(3); KB.debug.setBot(true, 1); });
      await waitFor(page, () => { const w = KB.debug.world; return w.phase === 'party' && (w.sprinkles || []).length > 25; }, null, 60000);
      await page.evaluate(() => KB.debug.setBot(false)); await freeze(); await shot('29-party');
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => { const p = KB.debug.world.wipe; return p && p.t > 0.32 && p.t < 0.45; }, null, 30000);
      await page.evaluate(() => KB.debug.setSpeed(0.02)); await page.waitForTimeout(150); await shot('30-wipe');
      await page.evaluate(() => KB.debug.setSpeed(4));
      await waitFor(page, () => KB.debug.world.interactive, null, 30000);
      await page.evaluate(() => KB.debug.setSpeed(1));
      await page.click('#btnPause'); await page.waitForTimeout(500); await shot('31-pause');
    });

    if (parts.includes('surprise')) for (const [type, lv] of [['mouse', 0], ['bird', 1], ['mouse', 2], ['snow', 3], ['bird', 3]]) await step('surprise-' + type, async () => {
      await fresh({ seed: 70 + lv, age: 4 }); await start(TOPICS[4][lv], lv);
      await page.evaluate(t => { const w = KB.debug.world; w.surprise = t; w._spawnSurprise(); }, type);
      await page.waitForTimeout(1500); await shot(`40-${type}-${PLANET[lv]}`);
      await page.evaluate(() => { const d = KB.debug, w = d.world; const c = w.mouseHit && w.mouseHit() || w.birdHit && w.birdHit() || w.snowHit && w.snowHit(); if (c) { w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); } });
      await page.waitForTimeout(type === 'bird' ? 500 : 600); await freeze(); await shot(`41-${type}-tap-${PLANET[lv]}`);
    });

    if (parts.includes('talk')) await step('talk', async () => {
      await fresh({ seed: 9, age: 4 });
      await page.evaluate(() => { KB.debug.startGame(); const w = KB.debug.world; w.levels[3] = 'count'; w.startLevel(w.levels.length - 1); KB.debug.setBot(true, 1); KB.debug.setSpeed(8);
        const b = KB.debug.bot, st = b.step.bind(b); b.step = s => { if (KB.debug.world.state === 'talk' && !window.__talkOk) return; st(s); }; });
      await waitFor(page, () => KB.debug.world.state === 'talk' && KB.debug.mode === 'talk', null, 240000);
      await page.evaluate(() => KB.debug.setSpeed(1)); await page.waitForTimeout(1200); await shot('50-talk-count');
      await page.evaluate(() => { window.__talkOk = true; KB.debug.setSpeed(8); });
      await waitFor(page, () => KB.debug.mode === 'done', null, 240000);
      await page.evaluate(() => KB.debug.setSpeed(1)); await page.waitForTimeout(2500); await shot('52-done');
      for (const [age, topic] of [[3, 'colors'], [6, 'add']]) {
        await fresh({ seed: 12, age });
        await page.evaluate(t => { window.__talkOk = false; KB.debug.startGame(); const w = KB.debug.world; w.levels[0] = t; w.startLevel(0); KB.debug.setBot(true, 1); KB.debug.setSpeed(8);
          const b = KB.debug.bot, st = b.step.bind(b); b.step = s => { if (KB.debug.world.state === 'talk' && !window.__talkOk) return; st(s); }; }, topic);
        await waitFor(page, () => KB.debug.world.state === 'talk' && KB.debug.mode === 'talk', null, 240000);
        await page.evaluate(() => KB.debug.setSpeed(1)); await page.waitForTimeout(1200); await shot(`51-talk-age${age}-${topic}`);
      }
    });

    fs.writeFileSync(path.join(OUT, `measure-${tag}.json`), JSON.stringify({ errs, report }, null, 1));
    console.log(tag, errs.length ? 'ERRORS ' + errs.slice(0, 6).join(' | ') : 'ok');
    await ctx.close();
  }
  await browser.close(); srv.close();
})();

function measure(page) {
  return page.evaluate(() => {
    const w = KB.debug.world, v = KB.debug.view(), L = w.layout;
    const r = el => { const e = document.getElementById(el); if (!e || e.classList.contains('hidden')) return null; const b = e.getBoundingClientRect(); return b.width ? b : null; };
    const toW = b => b && { x0: (b.left - v.left) / v.s, y0: (b.top - v.top) / v.s, x1: (b.right - v.left) / v.s, y1: (b.bottom - v.top) / v.s };
    const ov = (a, b) => a && b ? Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) : 0;
    const bub = toW(r('bubble')), hud = toW(r('hud'));
    const out = { mode: KB.debug.mode, state: w.state, phase: w.phase, topic: w.topic, W: L.W, H: L.H, s: +v.s.toFixed(3), ins: L.ins, wall: L.wall, bubble: bub && Object.fromEntries(Object.entries(bub).map(([k, x]) => [k, Math.round(x)])) };
    const houses = (w.houses || []).filter(h => (h.appear || 0) > 0.5).map(h => ({ id: h.id, S: h.S, box: w._houseBox ? w._houseBox(h) : null, sign: h.sign }));
    out.houseS = houses.map(h => h.S);
    out.signs = houses.map(h => h.sign && (h.sign.color || h.sign.kind + ':' + (h.sign.text || h.sign.n || h.sign.shape || h.sign.animal || h.sign.home || h.sign.obj || '')));
    out.houseUnderBubble = houses.map(h => Math.round(ov(h.box, bub))).filter(Boolean);
    out.houseUnderHud = houses.map(h => Math.round(ov(h.box, hud))).filter(Boolean);
    if (w.cart) out.cart = { state: w.cart.state, face: w.cart.face, faceS: +(w.cart.faceS || 0).toFixed(2), dir: w.cart.dir, x: Math.round(w.cart.x), y: Math.round(w.cart.y) };
    const clip = [];
    for (const e of document.querySelectorAll('.screen:not(.hidden) *, #bubble:not(.hidden) *, #hud:not(.hidden) *, #talk *')) {
      if (!e.offsetParent) continue;
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible' && e.clientWidth) clip.push((e.id || e.className || e.tagName) + ' ' + e.scrollWidth + '>' + e.clientWidth);
      if (e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflow !== 'visible' && e.clientHeight) clip.push('V ' + (e.id || e.className || e.tagName) + ' ' + e.scrollHeight + '>' + e.clientHeight);
      const b = e.getBoundingClientRect();
      if (b.width && (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1 || b.top < -1)) clip.push('OFF ' + (e.id || e.className || e.tagName) + ' ' + [b.left, b.top, b.right, b.bottom].map(Math.round).join(','));
    }
    out.domClip = clip.slice(0, 8);
    const b = document.getElementById('bubble'); if (b && !b.classList.contains('hidden')) out.bubbleText = b.innerText.slice(0, 120);
    return out;
  });
}
