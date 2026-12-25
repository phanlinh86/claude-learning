// Visual QA screenshots (report-only; never edits game/). Every screen × 4 viewports × en/vi, with emulated notch insets.
//   node tests/visual/qa_visual.js                    → docs/reports/visual/<dev>-<lang>-NN-name.png + geometry.json
//   DEV=ip-p LANG2=vi node tests/visual/qa_visual.js  (one device / language)
//   HERO=1 node tests/visual/qa_visual.js             → a few full-resolution shots (@3 / @2) as hero-*.png
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', '..', 'docs', 'reports', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = {   // viewport, emulated safe-area insets [t, r, b, l]
  'ip-p': { vp: [393, 852], ins: [59, 0, 34, 0], dpr: 3 }, 'ip-l': { vp: [852, 393], ins: [0, 59, 21, 59], dpr: 3 },
  'pad-p': { vp: [820, 1180], ins: [24, 0, 20, 0], dpr: 2 }, 'pad-l': { vp: [1180, 820], ins: [24, 0, 20, 0], dpr: 2 }
};
const TOPIC_AGE = { colors: 4, shapes: 4, size: 3, animals: 4, count: 4, letters: 5, lower: 6, initial: 6, add: 7, sub: 7, oddeven: 7 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HERO = !!process.env.HERO;

async function run(browser, srv, dev, lang, geo) {
  const d = DEVS[dev], dpr = HERO ? d.dpr : 1;
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const until = (fn, arg, t = 60000) => page.waitForFunction(fn, arg, { timeout: t, polling: 20 });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(srv.url + `?mute=1&novoice=1&seed=5&age=4&lang=${lang}`);
  await until(() => window.KS && KS.debug && KS.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await ev(() => window.dispatchEvent(new Event('resize'))); await sleep(500);
  // force a template (and optionally an alive kind) through KS.Content.makeRound
  await ev(() => {
    const orig = KS.Content.makeRound;
    KS.Content.makeRound = function (topic, o) {
      if (!window.__tpl) return orig(topic, o);
      for (let k = 0; k < 400; k++) {
        const r = orig(topic, Object.assign({}, o, { rng: new KS.RNG(k * 7919 + 13), prevPics: [] }));
        if (r.templateId === window.__tpl) { if (window.__alive) { r.pic.alive = window.__alive; r.alive = window.__alive; } return r; }
      }
      return orig(topic, o);
    };
  });
  const G = geo[dev + '-' + lang] = {};
  const tag = `${dev}-${lang}`;
  let n = 0;
  const shot = async (name, file) => {
    const fn = file || `${tag}-${String(++n).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: path.join(OUT, fn) });
    G[name] = await ev(() => {
      const r = id => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden')) return null; const b = e.getBoundingClientRect(); return b.width ? [b.x, b.y, b.width, b.height].map(v => +v.toFixed(1)) : null; };
      const w = KS.debug.world, v = KS.debug.view(), L = w.layout, C = L.canvas, F = L.frame || 0;
      const bt = document.getElementById('bubbleText'), bb = document.getElementById('bubble');
      const dots = (w.dots || []).filter(q => q.state !== 'gone').map(q => { const p = KS.debug.dotScreen(q.id); return p && { id: q.id, st: q.state, k: q.label && q.label.kind, v: q.label && q.label.value, x: +p.x.toFixed(1), y: +p.y.toFixed(1) }; });
      return { mode: KS.debug.mode, state: w.state, phase: w.phase, topic: w.topic, tpl: w.cur && w.cur.templateId, mood: KS.debug.weather.ambient && KS.debug.weather.ambient.mood,
        bubble: r('bubble'), bubbleText: bt ? bt.textContent : '', bubbleOverflow: bb ? [bb.scrollHeight, bb.clientHeight, bb.scrollWidth, bb.clientWidth] : null, hud: r('hud'),
        board: [v.left + (C.x - F) * v.s, v.top + (C.y - F) * v.s, (C.w + 2 * F) * v.s, (C.h + 2 * F) * v.s].map(x => +x.toFixed(1)),
        kiko: [v.left + (L.kiko.x - L.kiko.w / 2) * v.s, v.top + (L.kiko.y - L.kiko.h) * v.s, L.kiko.w * v.s, L.kiko.h * v.s].map(x => +x.toFixed(1)),
        dotR: +(w.cfg.dotR * C.s * v.s).toFixed(1), view: { W: v.W, H: v.H, s: +v.s.toFixed(3), left: v.left, top: v.top }, dots };
    });
  };
  const toDraw = async () => { await ev(() => KS.debug.setSpeed(6)); await until(() => KS.debug.world.interactive); await ev(() => KS.debug.setSpeed(1)); await sleep(350); };
  const level = async (topic, lvl, setup, tpl, alive) => {
    await ev(([t, i, s, tp, al, age]) => {
      window.__tpl = tp || null; window.__alive = al || null;
      KS.debug.setBot(false); const w = KS.debug.world; w.cfg.surpriseTypes = []; w.age = age;
      if (s) (new Function('w', s))(w); w.levels[i] = t; w.startLevel(i); if (s) (new Function('w', s))(w);
    }, [topic, lvl, setup || null, tpl || null, alive || null, TOPIC_AGE[topic] || 4]);
    await toDraw();
    await ev(i => { KS.debug.weather.setWeather(i % 4, { instant: true }); }, lvl); await sleep(250);
  };
  const tapAnswer = () => ev(() => { const w = KS.debug.world, a = w.answer(); if (a) { w.pointerDown(a.x, a.y); w.pointerUp(a.x, a.y); } });
  const fingerHalf = async (u) => {   // a real finger from the pen dot toward the answer, held at fraction u
    const pen = await ev(() => KS.debug.penScreen()), a = await ev(() => KS.debug.answer());
    if (!pen || !a) return false;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pen.x, y: pen.y, id: 1 }] });
    for (let i = 1; i <= 8; i++) { const k = u * i / 8; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pen.x + (a.x - pen.x) * k, y: pen.y + (a.y - pen.y) * k, id: 1 }] }); await sleep(16); }
    await sleep(250); return true;
  };
  const fingerUp = async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200); };

  if (HERO) {   // a handful of full-res shots
    await shot('title', `hero-${tag}-title.png`);
    await ev(() => KS.debug.startGame());
    await level('colors', 2, 'w.round = 2;', 'camper');
    await tapAnswer(); await until(() => KS.debug.world.interactive); await sleep(400);
    await fingerHalf(0.55); await shot('draw', `hero-${tag}-draw.png`); await fingerUp();
    await ctx.close(); return errs;
  }

  // 1 title, 2 settings (real 2.2 s hold on the gear)
  await shot('title');
  const gear = await page.locator('#btnParents').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gear.x + gear.width / 2, y: gear.y + gear.height / 2, id: 2 }] });
  await sleep(1000); await shot('gear-holding');
  await sleep(1400); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400);
  await shot('settings');
  await ev(() => { const b = document.getElementById('btnSettingsDone'); if (b) b.click(); }); await sleep(300);
  await ev(() => KS.debug.startGame());
  await until(() => KS.debug.world.state === 'intro'); await sleep(900); await shot('banner');

  // every topic mid-draw with decoys (step 2 asked, finger drawing halfway)
  const topics = Object.keys(TOPIC_AGE);
  for (let i = 0; i < topics.length; i++) {
    const t = topics[i];
    await level(t, i % 4, 'w.round = 2;');
    await tapAnswer(); await until(() => KS.debug.world.interactive); await sleep(450);
    await fingerHalf(0.5); await shot('topic-' + t); await fingerUp();
    if (t === 'colors') {
      await until(() => KS.debug.world.interactive); await sleep(300);
      await ev(() => KS.debug.world.hint()); await sleep(800); await shot('hint');
      const ok = await ev(() => { const w = KS.debug.world, s = w.stepInfo; if (!s || !s.decoys.length) return false; const d = w.dotScreen(s.decoys[0]); w.pointerDown(d.x, d.y); w.pointerUp(d.x, d.y); return true; });
      if (ok) { await sleep(90); await shot('wrong-wobble'); }
      await sleep(600);
      await page.click('#btnPause'); await sleep(400); await shot('pause');
      await page.click('#btnResume'); await sleep(400);
    }
  }
  // the 4 moods with the same colours round (answer colours on the board)
  for (let m = 0; m < 4; m++) {
    await level('colors', m, 'w.round = 3;', 'cabin');
    await tapAnswer(); await until(() => KS.debug.world.interactive); await sleep(450);
    await shot('mood-' + ['morning', 'noon', 'sunset', 'night'][m]);
  }
  // reveal mid-wipe + alive frames per kind
  const ALIVES = [['drive', 'camper', null], ['float', 'balloon', null], ['float', 'lantern', null], ['glow', 'tent', null], ['glow', 'campfire', null], ['hop', 'backpack', null], ['fly', 'kite', 'fly']];
  for (let i = 0; i < ALIVES.length; i++) {
    const [kind, tpl, force] = ALIVES[i];
    await level('count', i % 4, 'w.round = 1;', tpl, force);
    await ev(() => { KS.debug.setBot(true, 1); KS.debug.setSpeed(3); });
    if (i === 0) { await until(() => KS.debug.world.phase === 'reveal' && KS.debug.world.phaseTime > 0.4); await ev(() => KS.debug.setSpeed(0.02)); await sleep(250); await shot('reveal'); await ev(() => KS.debug.setSpeed(3)); }
    for (const tt of [0.45, 1.2]) {
      await until(tt0 => KS.debug.world.phase === 'alive' && KS.debug.world.phaseTime > tt0, tt); await ev(() => KS.debug.setSpeed(0.02)); await sleep(200);
      await shot(`alive-${kind}-${tpl}-${tt}`); await ev(() => KS.debug.setSpeed(3));
    }
    await ev(() => { KS.debug.setBot(false); KS.debug.setSpeed(1); window.__tpl = null; window.__alive = null; });
  }
  await ev(() => { window.__tpl = null; window.__alive = null; });
  // surprises
  await level('animals', 3, "w.cfg.surpriseTypes = ['ladybug']; w._surpriseOff = 0; w._surpriseRound = 1; w.round = 1;");
  await until(() => KS.debug.world.bug && KS.debug.world.bugHit(), null, 15000).catch(() => {}); await sleep(800); await shot('ladybug');
  const bug = await ev(() => KS.debug.world.bugHit && KS.debug.world.bugHit());
  if (bug) { await ev(b => { const w = KS.debug.world; w.pointerDown(b.x, b.y); w.pointerUp(b.x, b.y); }, bug); await sleep(500); await shot('ladybug-fly'); }
  await level('shapes', 1, "w.cfg.surpriseTypes = ['pigeon']; w._surpriseOff = 0; w._surpriseRound = 1; w.round = 1;");
  await until(() => KS.debug.world.pigeon && KS.debug.world.pigeonHit(), null, 15000).catch(() => {}); await sleep(900); await shot('pigeon');
  const pg = await ev(() => KS.debug.world.pigeonHit && KS.debug.world.pigeonHit());
  if (pg) { await ev(b => { const w = KS.debug.world; w.pointerDown(b.x, b.y); w.pointerUp(b.x, b.y); }, pg); await sleep(450); await shot('pigeon-loop'); }
  // Talk time per topic
  for (let i = 0; i < topics.length; i++) {
    const t = topics[i];
    await ev(([tp, age, lv]) => { const w = KS.debug.world; KS.debug.setBot(false); KS.debug.setSpeed(1); w.age = age; w.level = lv; w.topic = tp; w._startTalk(); }, [t, TOPIC_AGE[t], i % 4]);
    await until(() => KS.debug.mode === 'talk'); await sleep(800); await shot('talk-' + t);
  }
  await ev(() => KS.debug.world.talkAnswer(KS.debug.world.talk.answer)); await sleep(500); await shot('talk-answered');
  await sleep(2200);
  // session done
  await ev(() => { const w = KS.debug.world; w.cfg.surpriseTypes = []; w.startLevel(w.levels.length - 1); w.round = 3; KS.debug.setBot(true, 1); KS.debug.setSpeed(8); });
  await until(() => KS.debug.mode === 'done', null, 240000); await ev(() => KS.debug.setSpeed(1)); await sleep(2500); await shot('done');
  await ctx.close();
  return errs;
}
(async () => {
  const srv = await serve(); const browser = await chromium.launch();
  const devs = (process.env.DEV || Object.keys(DEVS).join(',')).split(',');
  const langs = (process.env.LANG2 || 'en,vi').split(',');
  const geo = {};
  const jobs = [];
  for (const dv of devs) for (const lg of langs) jobs.push(run(browser, srv, dv, lg, geo).then(e => console.log('done', dv, lg, e.length ? 'ERRORS ' + e.slice(0, 5).join(' | ') : 'no errors')).catch(e => console.log('FAIL', dv, lg, e.message)));
  await Promise.all(jobs);
  if (!HERO) {
    const gf = path.join(OUT, `geometry${process.env.DEV ? '-' + process.env.DEV.replace(/,/g, '_') : ''}${process.env.LANG2 ? '-' + process.env.LANG2.replace(/,/g, '_') : ''}.json`);
    fs.writeFileSync(gf, JSON.stringify(geo, null, 1));
  }
  await browser.close(); srv.close();
})();
