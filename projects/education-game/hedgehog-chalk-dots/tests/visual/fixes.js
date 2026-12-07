// Screenshots of the screens changed by the 2026-12-07 fix pass (deviceScaleFactor 1):
//   a pick round (colours: purple / red dots, the bubble tail), a warm-up reveal (a new 3-dot shape), a reveal in vivid
//   colour, animals stickers, shapes (circle ring), Talk time "How many balloons?", the session-done parade.
//   node tests/visual/fixes.js            → docs/reports/fixes/<dev>-NN-name.png (+ layout.json)
//   DEV=ip-p node tests/visual/fixes.js
// Drives the page through TC.debug only; never edits game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', '..', 'docs', 'reports', 'fixes'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = {   // viewport, emulated safe-area insets [t, r, b, l]
  'ip-p': { vp: [393, 852], ins: [59, 0, 34, 0] }, 'ip-l': { vp: [852, 393], ins: [0, 59, 21, 59] },
  'pad-p': { vp: [820, 1180], ins: [24, 0, 20, 0] }
};
const LANG = process.env.LANG_GAME || 'en';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const geo = {};

async function run(browser, srv, dev) {
  const d = DEVS[dev];
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const until = (fn, arg, t = 90000) => page.waitForFunction(fn, arg, { timeout: t, polling: 20 });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(srv.url + `?mute=1&novoice=1&seed=11&age=4&lang=${LANG}`);
  await until(() => window.TC && TC.debug && TC.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await ev(() => window.dispatchEvent(new Event('resize'))); await sleep(500);
  const G = geo[dev] = {};
  const shot = async n => {
    await page.screenshot({ path: path.join(OUT, `${dev}-${n}.png`) });
    G[n] = await ev(() => {
      const r = id => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden')) return null; const b = e.getBoundingClientRect(); return b.width ? [b.x, b.y, b.width, b.height].map(v => +v.toFixed(1)) : null; };
      const w = TC.debug.world, v = TC.debug.view(), L = w.layout, C = L.canvas, F = L.frame || 0;
      return { state: w.state, phase: w.phase, topic: w.topic, tpl: w.cur && w.cur.templateId, bubble: r('bubble'), hud: r('hud'),
        board: [v.left + (C.x - F) * v.s, v.top + (C.y - F) * v.s, (C.w + 2 * F) * v.s, (C.h + 2 * F) * v.s].map(x => +x.toFixed(1)),
        tobi: [v.left + (L.tobi.x - L.tobi.w / 2) * v.s, v.top + (L.tobi.y - L.tobi.h) * v.s, L.tobi.w * v.s, L.tobi.h * v.s].map(x => +x.toFixed(1)),
        fishFree: L.fishFree, touchBias: TC.debug.touchBias };
    });
  };
  const toDraw = async () => { await ev(() => TC.debug.setSpeed(6)); await until(() => TC.debug.world.interactive); await ev(() => TC.debug.setSpeed(1)); await sleep(500); };
  const level = async (topic, lvl, setup) => {
    await ev(([t, i, s]) => { TC.debug.setBot(false); const w = TC.debug.world; w.cfg.surpriseTypes = []; w.levels[i] = t; w.startLevel(i); if (s) (new Function('w', s))(w); }, [topic, lvl, setup || null]);
    await toDraw();
  };
  const toPhase = async (ph, t) => {
    await ev(() => { TC.debug.setBot(true, 1); TC.debug.setSpeed(3); });
    await until(([p, tt]) => TC.debug.world.phase === p && TC.debug.world.phaseTime > tt, [ph, t]);
    await ev(() => { TC.debug.setBot(false); TC.debug.setSpeed(0.02); }); await sleep(300);
  };
  await ev(() => TC.debug.startGame());
  // a warm-up (3 dots, a new shape) through its reveal
  await level('colors', 0, 'w.round = 0;');
  await shot('01-warmup-pick');
  await toPhase('alive', 0.3); await shot('02-warmup-reveal');
  // a pick round mid-chapter (purple / red / blue dots on the board) and its vivid reveal
  await ev(() => TC.debug.setSpeed(1));
  await level('colors', 0, 'w.round = 2;');
  await shot('03-pick-colors');
  await toPhase('reveal', 0.8); await shot('04-reveal-vivid');
  await ev(() => TC.debug.setSpeed(1));
  await level('animals', 1, 'w.round = 2;'); await shot('05-pick-animals');
  await level('shapes', 2, 'w.round = 2;'); await shot('06-pick-shapes');
  // Talk time: How many balloons?
  for (let k = 0; k < 8; k++) {
    await ev(() => { TC.debug.setBot(false); TC.debug.setSpeed(1); const w = TC.debug.world; w.levels[3] = 'count'; w.startLevel(3); w._startTalk(); });
    await until(() => TC.debug.mode === 'talk');
    if (await ev(() => !!(TC.debug.world.talk && TC.debug.world.talk.show && TC.debug.world.talk.show.kind === 'dots'))) break;
  }
  await sleep(900); await shot('07-talk-balloons');
  await ev(() => TC.debug.world.talkAnswer(TC.debug.world.talk.answer)); await sleep(2600);
  // the session-done parade
  await ev(() => { TC.debug.startGame(); TC.debug.setBot(true, 1); TC.debug.setSpeed(8); });   // a whole session: 16 pictures
  await until(() => TC.debug.mode === 'done', null, 300000); await ev(() => TC.debug.setSpeed(1)); await sleep(3000); await shot('08-done-parade');
  await sleep(2500); await shot('09-done-parade-later');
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
