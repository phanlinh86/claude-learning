// Visual QA sweep (Kiki Paints the City): every screen x EN/VI on 4 device shapes with emulated notch insets.
//   node tests/visual/screens.js        -> docs/reports/visual/<dev>-<lang>-NN-name.png + geometry-<devs>.json
//   DEV=ip-p,pad-l  LANGS=en  (defaults: all four devices, en+vi)
// Report-only: drives the page through KC.debug, never edits game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', '..', 'docs', 'reports', 'visual'); fs.mkdirSync(OUT, { recursive: true });
// emulated safe-area insets in CSS px [t, r, b, l] (iPhone 15 Dynamic Island; iPad home indicator)
const DEVS = {
  'ip-p': { vp: [393, 852], ins: [59, 0, 34, 0] }, 'ip-l': { vp: [852, 393], ins: [0, 59, 21, 59] },
  'pad-p': { vp: [820, 1180], ins: [24, 0, 20, 0] }, 'pad-l': { vp: [1180, 820], ins: [24, 0, 20, 0] }
};
const until = (page, fn, arg, t = 60000) => page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
const geo = {};

async function run(browser, srv, dev, lang) {
  const d = DEVS[dev], key = dev + '-' + lang;
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(srv.url + `?mute=1&novoice=1&seed=5&age=4&lang=${lang}`);
  await until(page, () => window.KC && KC.debug && KC.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await page.waitForTimeout(400);
  const G = geo[key] = {};
  const shot = async (n) => {
    await page.screenshot({ path: path.join(OUT, `${key}-${n}.png`) });
    G[n] = await page.evaluate(() => {
      const r = id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) } : null; };
      const w = KC.debug.world, v = KC.debug.view(), L = w.layout, sc = b => b && { x: +(v.left + b.x * v.s).toFixed(1), y: +(v.top + b.y * v.s).toFixed(1), w: +((b.w || 0) * v.s).toFixed(1), h: +((b.h || 0) * v.s).toFixed(1) };
      const bt = document.getElementById('bubbleText');
      return { mode: KC.debug.mode, state: w.state, phase: w.phase, topic: w.topic, age: w.age, tpl: w.cur && w.cur.templateId, alive: w.picture && w.picture.alive,
        stepMode: w.stepInfo && w.stepInfo.mode, mood: KC.debug.weather.ambient && KC.debug.weather.ambient.mood,
        ins: v.ins, s: v.s, W: v.W, H: v.H, bubble: r('bubble'), bubbleText: bt && bt.textContent, hud: r('hud'),
        canvas: L && sc({ x: L.canvas.x - (L.frame || 0), y: L.canvas.y - (L.frame || 0), w: L.canvas.w + 2 * (L.frame || 0), h: L.canvas.h + 2 * (L.frame || 0) }),
        kiki: L && L.kiki && sc({ x: L.kiki.x - (L.kiki.w || 0) / 2, y: L.kiki.y - L.kiki.h, w: L.kiki.w, h: L.kiki.h }),
        shells: L && L.palette && L.palette.slots.map(q => ({ x: +(v.left + q.x * v.s).toFixed(1), y: +(v.top + q.y * v.s).toFixed(1), r: +((q.r || w.cfg.shellR) * v.s).toFixed(1) })),
        pot: L && L.pot && sc({ x: L.pot.x - L.pot.w / 2, y: L.pot.y - L.pot.h, w: L.pot.w, h: L.pot.h }),
        pigeon: w.pigeon && { x: +(v.left + w.pigeon.x * v.s).toFixed(1), y: +(v.top + w.pigeon.y * v.s).toFixed(1) },
        overflowText: [...document.querySelectorAll('.screen:not(.hidden) *, #bubble, #hud *')].filter(e => e.offsetParent !== null && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && e.children.length === 0 && e.textContent.trim()).map(e => (e.id || e.className) + ':' + e.textContent.trim().slice(0, 30)),
        offscreen: [...document.querySelectorAll('.screen:not(.hidden) button, .screen:not(.hidden) h1, .screen:not(.hidden) h2, #hud, #bubble')].filter(e => e.offsetParent !== null).map(e => [e.id || e.className, e.getBoundingClientRect()]).filter(([, b]) => b.width && (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)).map(([n, b]) => n + ' ' + [b.left, b.top, b.right, b.bottom].map(Math.round).join(','))
      };
    });
  };
  const ev = (fn, a) => page.evaluate(fn, a);
  const toPaint = async () => { await ev(() => KC.debug.setSpeed(6)); await until(page, () => KC.debug.world.interactive); await ev(() => KC.debug.setSpeed(1)); await page.waitForTimeout(450); };
  const level = async (topic, age, li) => {
    await ev(([t, a, i]) => { KC.debug.setBot(false); const w = KC.debug.world; w.cfg.surpriseTypes = []; if (a) w.age = a; w.levels[i] = t; w.startLevel(i); }, [topic, age, li]);
    await toPaint();
  };
  const tapAnswer = async () => {   // load the brush if needed (paint cans), then tap the part
    const a = await ev(() => KC.debug.world.answer());
    if (a && a.shell) { await ev(() => { const w = KC.debug.world, h = w.shellHit(w.answer().shell); w.tap(h.x, h.y); }); await page.waitForTimeout(1000); }
    await ev(() => { const w = KC.debug.world, a = w.answer(); if (a && a.part) { const p = w.partTap(a.part); w.tap(p.x, p.y); } });
  };

  await page.waitForTimeout(500); await shot('01-title');
  const g = await page.$('#btnParents'); const gb = await g.boundingBox();
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down(); await page.waitForTimeout(2300); await page.mouse.up();
  await page.waitForTimeout(400); await shot('02-settings');
  await page.click('#btnSettingsDone').catch(() => {}); await page.waitForTimeout(300);

  await ev(() => { KC.debug.startGame(); const w = KC.debug.world; w.cfg.surpriseTypes = []; w.levels[0] = 'colors'; w.startLevel(0); });
  await page.waitForTimeout(700); await shot('03-banner');
  await toPaint(); await shot('04-colors');
  await tapAnswer(); await page.waitForTimeout(70); await shot('05-blob-fly');
  await page.waitForTimeout(260); await shot('06-splat-fill');
  await page.waitForTimeout(900);
  await ev(() => KC.debug.world.hint()); await page.waitForTimeout(700); await shot('07-hint');
  await page.click('#btnPause'); await page.waitForTimeout(400); await shot('08-pause');
  await page.click('#btnResume'); await page.waitForTimeout(300);
  await ev(() => { KC.debug.setBot(true, 1); KC.debug.setSpeed(3); });
  await until(page, () => KC.debug.world.phase === 'finish'); await ev(() => KC.debug.setSpeed(0.3)); await page.waitForTimeout(250); await shot('09-finish');
  await ev(() => KC.debug.setSpeed(3));
  await until(page, () => KC.debug.world.phase === 'alive' && KC.debug.world.phaseTime > 0.6); await ev(() => KC.debug.setSpeed(0.1)); await page.waitForTimeout(150); await shot('10-alive');
  await ev(() => KC.debug.setBot(false));

  // topics / step types
  const steps = [['shapes', 4], ['shapes5', 5], ['count', 4], ['animals', 4], ['size', 3], ['letters', 5], ['lower', 6], ['add', 6], ['initial', 7], ['sub', 7], ['oddeven', 7]];
  for (const [t, a] of steps) {
    await level(t.replace(/\d$/, ''), a, 1); await shot('11-step-' + t);
    if (t === 'shapes5') { await ev(() => { const w = KC.debug.world, a = w.answer(); if (a && a.shell) { const h = w.shellHit(a.shell); w.tap(h.x, h.y); } }); await page.waitForTimeout(160); await shot('11-step-shapes5-brushfly'); }
  }
  await ev(() => { KC.debug.world.age = 4; });

  // times of day (chapters 1-4)
  for (let i = 0; i < 4; i++) { await level('colors', 4, i); await page.waitForTimeout(1600); await shot('12-mood-' + i); }

  // alive kinds (EN only)
  if (lang === 'en') for (const kind of ['drive', 'hop', 'fly', 'float', 'glow']) {
    let ok = false;
    for (let k = 0; k < 40 && !ok; k++) {
      const topic = ['colors', 'shapes', 'count', 'animals'][k % 4];
      await ev(t => { KC.debug.setBot(false); const w = KC.debug.world; w.cfg.surpriseTypes = []; w.levels[0] = t; w.startLevel(0); KC.debug.setSpeed(8); }, topic);
      await until(page, () => KC.debug.world.state === 'round' && KC.debug.world.picture);
      ok = await ev(kd => KC.World.aliveKind(KC.debug.world.picture.alive) === kd, kind);
    }
    if (!ok) { console.log('no template for', kind); continue; }
    await ev(() => { KC.debug.setBot(true, 1); KC.debug.setSpeed(4); });
    await until(page, () => KC.debug.world.phase === 'alive' && KC.debug.world.phaseTime > 0.45);
    await ev(() => KC.debug.setSpeed(0.1)); await page.waitForTimeout(120); await shot('13-alive-' + kind);
    await ev(() => KC.debug.setSpeed(1)); await page.waitForTimeout(400);
    await ev(() => KC.debug.setSpeed(0.1)); await shot('13-alive-' + kind + '-b');
    await ev(() => KC.debug.setBot(false));
  }

  // pot + pigeon surprises
  for (const sp of ['pot', 'pigeon']) {
    await ev(sp => { KC.debug.setBot(false); const w = KC.debug.world; w.cfg.surpriseTypes = [sp]; w.levels[1] = 'animals'; w.startLevel(1); w._surpriseRound = 1; w.round = 1; KC.debug.setSpeed(6); }, sp);
    await until(page, () => KC.debug.world.state === 'round' && KC.debug.world.interactive);
    if (sp === 'pigeon') await until(page, () => !!KC.debug.world.pigeon && KC.debug.world.pigeon.x > 250 && KC.debug.world.pigeon.x < KC.debug.world.layout.W - 250, null, 20000).catch(() => {});
    await ev(() => KC.debug.setSpeed(1)); await page.waitForTimeout(150); await shot('14-' + sp);
    await ev(sp => { const w = KC.debug.world, c = sp === 'pot' ? w.potHit && w.potHit() : w.pigeonHit && w.pigeonHit(); if (c) w.pointerDown(c.x, c.y); }, sp);
    await page.waitForTimeout(sp === 'pigeon' ? 250 : 600); await shot('14-' + sp + '-tap');
  }
  await ev(() => { KC.debug.world.cfg.surpriseTypes = []; });

  // Talk time
  const talks = [['colors', 4], ['shapes', 4], ['animals', 4], ['initial', 6], ['oddeven', 7]];
  for (const [t, a] of talks) {
    await ev(([t, a]) => { KC.debug.setBot(false); const w = KC.debug.world; w.age = a; w.levels[2] = t; w.startLevel(2); KC.debug.setSpeed(6); }, [t, a]);
    await until(page, () => KC.debug.world.state === 'round');
    await ev(() => { KC.debug.world._startTalk(); KC.debug.setSpeed(1); });
    await page.waitForTimeout(700); await shot('15-talk-' + t);
  }
  await ev(() => { KC.debug.world.age = 4; });

  await ev(() => { KC.debug.goTitle(); KC.debug.setBot(true, 0.85); KC.debug.setSpeed(40); KC.debug.startGame(); });
  await until(page, () => KC.debug.mode === 'done', null, 300000);
  await ev(() => KC.debug.setSpeed(1)); await page.waitForTimeout(1600); await shot('16-done');
  await ctx.close();
  return errs;
}

(async () => {
  const srv = await serve(), browser = await chromium.launch();
  const devs = (process.env.DEV || Object.keys(DEVS).join(',')).split(','), langs = (process.env.LANGS || 'en,vi').split(',');
  const all = [];
  for (const dev of devs) for (const lang of langs) {
    const t0 = Date.now();
    try { const e = await run(browser, srv, dev, lang); all.push(...e.map(x => dev + '-' + lang + ' ' + x)); }
    catch (e) { all.push(dev + '-' + lang + ' FAIL ' + e.message.split('\n')[0]); }
    console.log(dev, lang, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  fs.writeFileSync(path.join(OUT, 'geometry-' + devs.join('_') + '.json'), JSON.stringify(geo, null, 1));
  await browser.close(); srv.close();
  console.log(all.length ? 'ERRORS\n' + all.join('\n') : 'no console errors');
})();
