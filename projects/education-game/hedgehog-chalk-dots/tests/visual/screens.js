// Integration screenshots (Tobi's Chalk Dots): title, a pick-mode round mid-drawing (a real finger on the screen), a
// counting (seq) round, the reveal, the alive picture, Talk time, a night round with the ladybug, the session-done parade
// — on iPhone landscape / portrait and iPad landscape, with emulated notch insets.
//   node tests/visual/screens.js           → docs/reports/integration/<dev>-NN-name.png (+ layout.json)
//   DEV=ip-l LANG=vi node tests/visual/screens.js
// Report-only: drives the page through TC.debug (+ CDP touches for the drawing), never edits game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', '..', 'docs', 'reports', 'integration'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = {   // viewport, dpr, emulated safe-area insets [t, r, b, l]
  'ip-l': { vp: [852, 393], dpr: 2, ins: [0, 59, 21, 59] }, 'ip-p': { vp: [393, 852], dpr: 2, ins: [59, 0, 34, 0] },
  'pad-l': { vp: [1180, 820], dpr: 1.5, ins: [24, 0, 20, 0] }
};
const LANG = process.env.LANG_GAME || process.env.LANG2 || (process.env.LANG && /^(en|vi)$/.test(process.env.LANG) ? process.env.LANG : 'en');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const geo = {};

async function run(browser, srv, dev) {
  const d = DEVS[dev];
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const until = (fn, arg, t = 60000) => page.waitForFunction(fn, arg, { timeout: t, polling: 20 });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(srv.url + `?mute=1&novoice=1&seed=5&age=4&lang=${LANG}`);
  await until(() => window.TC && TC.debug && TC.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await ev(() => window.dispatchEvent(new Event('resize'))); await sleep(500);
  const G = geo[dev] = {};
  const shot = async n => {
    await page.screenshot({ path: path.join(OUT, `${dev}-${n}.png`) });
    G[n] = await ev(() => {
      const r = id => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden')) return null; const b = e.getBoundingClientRect(); return b.width ? [b.x, b.y, b.width, b.height].map(v => +v.toFixed(1)) : null; };
      const w = TC.debug.world, v = TC.debug.view(), L = w.layout, C = L.canvas, F = L.frame || 0;
      return { mode: TC.debug.mode, state: w.state, phase: w.phase, topic: w.topic, tpl: w.cur && w.cur.templateId, mood: TC.debug.weather.ambient && TC.debug.weather.ambient.mood,
        bubble: r('bubble'), hud: r('hud'), board: [v.left + (C.x - F) * v.s, v.top + (C.y - F) * v.s, (C.w + 2 * F) * v.s, (C.h + 2 * F) * v.s].map(x => +x.toFixed(1)),
        tobi: [v.left + (L.tobi.x - L.tobi.w / 2) * v.s, v.top + (L.tobi.y - L.tobi.h) * v.s, L.tobi.w * v.s, L.tobi.h * v.s].map(x => +x.toFixed(1)), dotR: +(w.cfg.dotR * C.s * v.s).toFixed(1) };
    });
  };
  const toDraw = async () => { await ev(() => TC.debug.setSpeed(6)); await until(() => TC.debug.world.interactive); await ev(() => TC.debug.setSpeed(1)); await sleep(450); };
  const level = async (topic, lvl, setup) => {
    await ev(([t, i, s]) => { TC.debug.setBot(false); const w = TC.debug.world; w.cfg.surpriseTypes = []; if (s) (new Function('w', s))(w); w.levels[i] = t; w.startLevel(i); if (s) (new Function('w', s))(w); }, [topic, lvl, setup || null]);
    await toDraw();
  };
  const tapAnswer = () => ev(() => { const w = TC.debug.world, a = w.answer(); if (a) { w.pointerDown(a.x, a.y); w.pointerUp(a.x, a.y); } });

  await shot('01-title');
  await ev(() => TC.debug.startGame());
  await level('colors', 0, 'w.round = 2;');
  await tapAnswer(); await sleep(900);
  // a real finger drawing from the pen dot, held halfway to the answer
  const pen = await ev(() => TC.debug.penScreen()), a = await ev(() => TC.debug.answer());
  if (pen && a) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pen.x, y: pen.y, id: 1 }] });
    for (let i = 1; i <= 10; i++) { const u = 0.85 * i / 10; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pen.x + (a.x - pen.x) * u, y: pen.y + (a.y - pen.y) * u, id: 1 }] }); await sleep(16); }
    await sleep(350); await shot('02-pick-mid-draw');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
  }
  await ev(() => TC.debug.world.hint()); await sleep(700); await shot('03-hint');
  await level('count', 1, 'w.round = 2;');
  await shot('04-seq-count');
  await tapAnswer(); await sleep(300); await tapAnswer(); await sleep(500); await shot('05-seq-counting');
  await ev(() => { TC.debug.setBot(true, 1); TC.debug.setSpeed(3); });
  await until(() => TC.debug.world.phase === 'reveal' && TC.debug.world.phaseTime > 0.35); await ev(() => TC.debug.setSpeed(0.02)); await sleep(250); await shot('06-reveal');
  await ev(() => TC.debug.setSpeed(3));
  await until(() => TC.debug.world.phase === 'alive' && TC.debug.world.phaseTime > 0.9); await ev(() => TC.debug.setSpeed(0.02)); await sleep(250); await shot('07-alive');
  await ev(() => { TC.debug.setBot(false); TC.debug.setSpeed(1); TC.debug.world._startTalk(); });
  await until(() => TC.debug.mode === 'talk'); await sleep(700); await shot('08-talk');
  await ev(() => TC.debug.world.talkAnswer(TC.debug.world.talk.answer)); await sleep(2600);
  await level('animals', 3, "w.cfg.surpriseTypes = ['ladybug']; w._surpriseOff = 0; w._surpriseRound = 1; w.round = 1;");
  await ev(() => TC.debug.setSpeed(4)); await until(() => TC.debug.weather.ambient && TC.debug.weather.ambient.envMix >= 1, null, 20000).catch(() => {});
  await ev(() => TC.debug.setSpeed(1)); await sleep(1200); await shot('09-night-ladybug');
  const bug = await ev(() => TC.debug.world.bugHit());
  if (bug) { await ev(b => { const w = TC.debug.world; w.pointerDown(b.x, b.y); w.pointerUp(b.x, b.y); }, bug); await sleep(450); await shot('10-ladybug-fly'); }
  await ev(() => { TC.debug.setBot(true, 1); TC.debug.setSpeed(8); });
  await until(() => TC.debug.mode === 'done', null, 240000); await ev(() => TC.debug.setSpeed(1)); await sleep(2500); await shot('11-done-parade');
  if (errs.length) console.log(dev, 'ERRORS', errs.slice(0, 5));
  await ctx.close();
}
(async () => {
  const srv = await serve(); const browser = await chromium.launch();
  const devs = (process.env.DEV || Object.keys(DEVS).join(',')).split(',');
  for (const dv of devs) { await run(browser, srv, dv); console.log('done', dv); }
  fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify(geo, null, 1));
  await browser.close(); srv.close();
})();
