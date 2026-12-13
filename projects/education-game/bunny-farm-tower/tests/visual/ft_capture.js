// Visual QA capture for Momo's Farm Tower (barn hoist + super hop). Reuses bt_lib (open / freeze / adv / toAsk …).
//   VQA_OUT=docs/reports/visual node tests/visual/ft_capture.js [screens|moods|topics|contrast|nonotch …]  (default: all)
// screens: every screen × 4 devices × en/vi with notch insets; moods: 4 times of day mid-round + robin + breeze;
// topics: every topic at ages 3,4,5,7 (2nd ask of the tallest round + done frame); contrast: every answer colour per mood,
// sampled from the real canvas (crate face/top vs the ring of background around it, and vs Momo's fur/overalls).
const path = require('path'), fs = require('fs');
const V = require('./bt_lib');
const { OUT, mk, sleep, jl, open, shot, geom, domRects } = V;
const want = process.argv.slice(2);
const on = s => !want.length || want.includes(s);
const reset = f => { try { fs.unlinkSync(f); } catch (e) {} };
const DEVS = (process.env.VQA_DEVS || 'iphoneP,iphoneL,ipadP,ipadL').split(',');
const LANGS = (process.env.VQA_LANGS || 'en,vi').split(',');
const settle = async (page, keepFx) => { await sleep(160); if (!keepFx) await page.evaluate(() => { BT.debug.render().fx = []; }); await sleep(120); };
const geo = page => Promise.all([geom(page), page.evaluate(() => {
  const w = BT.debug.world, H = w.hoistPose ? w.hoistPose(1) : null, J = w.momoJump ? w.momoJump(1) : null;
  return { hoist: H && { x: H.x, y: H.y, hx: H.hx, hy: H.hy, rot: H.rot, ropeLen: H.ropeLen, open: H.open, phase: H.phase, pieceId: H.pieceId, beam: H.beam },
    jump: J, paw: w.momoPaw ? w.momoPaw(1) : null, bird: w.bird && { x: w.bird.x, y: w.bird.y, state: w.bird.state },
    lift: (w.pieces || []).filter(p => p.state === 'lift' || p.state === 'fall').map(p => ({ id: p.id, x: p.x, y: p.y, rot: p.rot, bw: p.bw, bh: p.bh, state: p.state, hp: p.hoist && p.hoist.phase })) };
})]).then(([a, b]) => Object.assign(a, b));
const rshot = async (page, J, tag, f, name, keepFx) => { await settle(page, keepFx); await shot(page, f(name)); jl(J, { tag, screen: name, g: await geo(page) }); };
const HELP = () => {   // extra steppers for the farm sequences
  const D = BT.debug;
  D.tapSend = p => { const w = D.world; w.pointerDown(p.x, p.y); D.adv(1 / 30); w.pointerUp(p.x, p.y); };
  D.doneTo = pred => { const w = D.world; D.finishTower(); return D.until(() => w.phase !== 'done' || pred(w), 10); };
};

async function screens() {
  const dir = mk(path.join(OUT, 'screens')), J = path.join(dir, 'screens.jsonl'); reset(J);
  for (const dev of DEVS) for (const lang of LANGS) {
    const tag = `${dev}-${lang}`, f = n => path.join(dir, `${tag}-${n}.png`);
    const { ctx, page } = await open(dev, `age=4&lang=${lang}`);
    await page.evaluate(HELP);
    await sleep(500); await shot(page, f('01-title'));
    jl(J, { tag, screen: 'title', ...(await domRects(page, ['.logo', '#logo1', '#logo2', '#tagline', '#btnPlay', '.title-info', '#titleStars', '#titleAge', '#btnParents'])) });
    await page.evaluate(() => { BT.UI.refreshSettings && BT.UI.refreshSettings(); BT.UI.only('scrSettings'); });
    await sleep(450); await shot(page, f('02-settings'));
    jl(J, { tag, screen: 'settings', ...(await page.evaluate(() => { const p = document.querySelector('.settings-panel') || document.querySelector('#scrSettings .panel'), r = p.getBoundingClientRect();
      const clipped = [...p.querySelectorAll('label, .toggle span, button, h2, p, span')].map(e => ({ t: e.textContent.trim().slice(0, 30), sw: e.scrollWidth, cw: e.clientWidth })).filter(e => e.cw && e.sw > e.cw + 1);
      const ctl = [...p.querySelectorAll('button, input, .toggle')].map(e => { const b = e.getBoundingClientRect(); return { id: e.id || e.className || e.textContent.trim().slice(0, 12), w: Math.round(b.width), h: Math.round(b.height) }; });
      return { panel: [r.top, r.bottom, r.left, r.right, innerWidth, innerHeight].map(Math.round), scroll: p.scrollHeight - p.clientHeight, clipped, ctl }; })) });
    await page.evaluate(() => BT.UI.only('scrTitle'));
    await page.evaluate(() => { const D = BT.debug; D.startGame(); D.freeze(); D.tod(0); D.adv(0.9); });
    await sleep(400); await shot(page, f('03-banner'));
    await page.evaluate(() => BT.debug.toAsk(0, 'colors', 3, 1));
    await rshot(page, J, tag, f, '04-ask');
    // TAP → the hoist: hook dropping, then mid-swing (reel), then the free fall after the hook opens
    await page.evaluate(() => { const D = BT.debug; D.tapSend(D.rightP()); D.adv(0.15); });
    await rshot(page, J, tag, f, '05a-hoist-reach', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.hoist.phase === 'reel', 2); D.adv(0.22); });
    await rshot(page, J, tag, f, '05b-hoist-swing', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.hoist.phase === 'let', 2); D.adv(0.06); });
    await rshot(page, J, tag, f, '05c-hook-open-fall', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.hoist.phase === 'back', 2); D.adv(0.12); });
    await rshot(page, J, tag, f, '05d-hook-back', true);
    await page.evaluate(() => { const D = BT.debug; D.restAll(); D.adv(0.3); });
    // drag (spring-follow + tilt)
    await page.evaluate(() => { const D = BT.debug; D.drag(D.rightP(), 8, true, 0.6); D.adv(0.05); });
    await rshot(page, J, tag, f, '06-drag');
    await page.evaluate(() => { const D = BT.debug, w = D.world; w.cancelDrag(); D.restAll(); });
    // wrong crate (tap → hoisted → bonks off)
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.tapSend(D.wrongP()); D.until(() => w.phase === 'bounce', 4); D.adv(0.1); });
    await rshot(page, J, tag, f, '07-wrong-bounce', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.restAll(); D.adv(0.3); D.tapSend(D.wrongP()); D.until(() => !!w.hintHand, 5); D.adv(0.55); });
    await rshot(page, J, tag, f, '08-hint', true);
    await page.evaluate(() => { BT.debug.render().fx = []; });
    await page.click('#btnPause'); await sleep(450); await shot(page, f('09-pause'));
    jl(J, { tag, screen: 'pause', ...(await domRects(page, ['#scrPause .panel', '#btnResume', '#btnVolDown', '#btnVolUp', '#btnHome', '#volLevel'])) });
    await page.click('#btnResume'); await sleep(200);
    await page.evaluate(() => { const D = BT.debug; D.thaw(); D.freeze(); D.restAll(); D.adv(0.2); D.restAll(); D.drag(D.rightP()); D.adv(0.06); });
    await rshot(page, J, tag, f, '10-falling', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world, n0 = w.tower.blocks.length; D.until(() => w.tower.blocks.length > n0, 3); D.adv(0.04); });
    await rshot(page, J, tag, f, '11-landing', true);
    // done: carrot on + sunflowers lit → crouch → apex (grab) → land → munch → butterflies → hens → clear
    await page.evaluate(() => BT.debug.doneTo(w => w._done && w._done.counted >= w._liveCount() && w.phaseTime > 0.65 + 0.45 * w._liveCount()));
    await rshot(page, J, tag, f, '12-tower-done', true);
    await page.evaluate(() => BT.debug.doneTo(w => w.momoHop && w.momoHop.state === 'crouch'));
    await rshot(page, J, tag, f, '13a-hop-crouch', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.momoHop && w.momoHop.state === 'air' && w.momoHop.t >= w.momoHop.tUp * 0.5, 2); });
    await rshot(page, J, tag, f, '13b-hop-rise', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w._done && w._done.grab, 2); });
    await rshot(page, J, tag, f, '13c-hop-apex', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.momoHop && w.momoHop.state === 'land', 2); D.adv(0.03); });
    await rshot(page, J, tag, f, '13d-hop-land', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.momo.mood === 'blow', 3); D.adv(0.3); });
    await rshot(page, J, tag, f, '14-munch', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w._done && w._done.out, 3); D.adv(0.35); });
    await rshot(page, J, tag, f, '15-butterflies', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w._done && w._done.spr, 3); D.adv(0.05); });
    await sleep(1600); await rshot(page, J, tag, f, '16-hens', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.phase === 'clear', 4); D.adv(0.35); });
    await rshot(page, J, tag, f, '17-clear', true);
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.until(() => w.state !== 'round' && w.state !== 'roundDone', 6); if (w.state !== 'talk') { w.state = 'round'; w._startTalk(); } });
    await sleep(900); await shot(page, f('18-talk'));
    jl(J, { tag, screen: 'talk', ...(await page.evaluate(() => { const p = document.querySelector('.talk-panel'), r = p.getBoundingClientRect();
      const ch = [...document.querySelectorAll('#talkChoices button')].map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height), b.scrollWidth > b.clientWidth + 1, b.textContent.trim()]; });
      const cv = document.getElementById('talkShow').getBoundingClientRect();
      return { panel: [r.top, r.bottom, r.left, r.right, innerWidth, innerHeight].map(Math.round), overflow: p.scrollHeight - p.clientHeight, choices: ch, show: [Math.round(cv.width), Math.round(cv.height)], q: document.getElementById('talkQ').textContent, title: document.getElementById('talkTitle').textContent }; })) });
    await page.evaluate(() => { const D = BT.debug, w = D.world; w.talkAnswer(w.talk.answerId); D.until(() => w.state === 'levelDone', 6); D.adv(0.6); });
    await sleep(500); await shot(page, f('19-chapter'));
    await page.evaluate(() => { const D = BT.debug, w = D.world; w.level = w.levels.length - 1; w._levelDone(); D.until(() => w.state === 'sessionDone', 5); D.thaw(); });
    await sleep(2400); await shot(page, f('20-session-done'));
    jl(J, { tag, screen: 'done', ...(await domRects(page, ['#scrDone .done-panel', '#doneTitle', '#doneStars', '#btnAgain', '#btnDoneHome'])) });
    await ctx.close(); console.log('screens', tag);
  }
}

async function moods() {
  const dir = mk(path.join(OUT, 'moods')), J = path.join(dir, 'moods.jsonl'); reset(J);
  const names = ['morning', 'noon', 'sunset', 'night'];
  for (const dev of DEVS) {
    const { ctx, page } = await open(dev, 'age=4&lang=en', { seed: 9 });
    await page.evaluate(HELP);
    for (let lv = 0; lv < 4; lv++) {
      const ok = await page.evaluate(lv => { const D = BT.debug; const r = D.toAsk(lv, 'colors', 3, 2); D.thaw(); return r; }, lv);
      await sleep(1500); await page.evaluate(() => BT.debug.freeze());
      await settle(page, true); const tag = `${dev}-${lv}-${names[lv]}`;
      await shot(page, path.join(dir, tag + '.png')); jl(J, { tag, ok, mood: await page.evaluate(() => BT.debug.weather.ambient.mood), g: await geo(page) });
      // mid-swing + apex in this mood
      await page.evaluate(() => { const D = BT.debug, w = D.world; D.tapSend(D.rightP()); D.until(() => w.hoist.phase === 'reel', 2); D.adv(0.2); });
      await settle(page, true); await shot(page, path.join(dir, tag + '-swing.png')); jl(J, { tag: tag + '-swing', g: await geo(page) });
      await page.evaluate(() => { const D = BT.debug, w = D.world; D.doneTo(w => w._done && w._done.grab); });
      await settle(page, true); await shot(page, path.join(dir, tag + '-apex.png')); jl(J, { tag: tag + '-apex', g: await geo(page) });
    }
    await page.evaluate(() => { const D = BT.debug, w = D.world; D.toAsk(1, 'colors', 2, 1); D.tod(1); w.tower.omega += 0.6; D.adv(0.25); });
    await settle(page); await page.evaluate(() => { BT.debug.world._mood('hold', 30); }); await sleep(600); await shot(page, path.join(dir, `${dev}-hold.png`));
    jl(J, { tag: dev + '-hold', g: await geo(page) });
    const bird = await page.evaluate(() => { const D = BT.debug, w = D.world; D.toAsk(3, 'colors', 2, 1); D.tod(3); w._beeDone = false; w.bird = null; w._beeAt = w.time + 0.01; D.until(() => w.bird && w.bird.state === 'sit', 8); return w.bird && w.bird.state; });
    await settle(page); await shot(page, path.join(dir, `${dev}-bird-night.png`)); jl(J, { tag: dev + '-bird', bird, g: await geo(page) });
    await ctx.close(); console.log('moods', dev);
  }
}

async function topics() {
  const dir = mk(path.join(OUT, 'topics')), J = path.join(dir, 'topics.jsonl'); reset(J);
  for (const dev of DEVS) for (const lang of LANGS) for (const age of [3, 4, 5, 7]) {
    const { ctx, page } = await open(dev, `age=${age}&lang=${lang}`, { seed: 11 + age });
    await page.evaluate(HELP);
    const pool = await page.evaluate(a => BT.AGE_POOLS[a], age);
    for (let k = 0; k < pool.length; k++) {
      const topic = pool[k], lv = k % 4;
      const ok = await page.evaluate(([lv, topic]) => { const D = BT.debug, w = D.world; D.startGame(); D.freeze(); const ri = w.roundsPerLevel - 1; return D.toAsk(lv, topic, ri, 1); }, [lv, topic]);
      await settle(page);
      const tag = `${dev}-${lang}-a${age}-${topic}`;
      await shot(page, path.join(dir, tag + '.png'));
      jl(J, { tag, ok, g: await geo(page) });
      if (lang === 'en' || dev === 'iphoneL') {
        await page.evaluate(() => BT.debug.doneTo(w => w._done && w._done.grab));
        await settle(page, true);
        await shot(page, path.join(dir, tag + '-apex.png'));
        jl(J, { tag: tag + '-apex', ok, g: await geo(page) });
      }
    }
    await ctx.close(); console.log('topics', dev, lang, age);
  }
}

// every palette colour painted on the tray crates, per mood; average colours read back from the canvas
async function contrast() {
  const dir = mk(path.join(OUT, 'contrast')), J = path.join(dir, 'contrast.jsonl'); reset(J);
  for (const dev of ['iphoneP', 'ipadL']) {
    const { ctx, page } = await open(dev, 'age=5&lang=en', { seed: 3 });
    for (let lv = 0; lv < 4; lv++) {
      await page.evaluate(lv => { const D = BT.debug; D.toAsk(lv, 'colors', 1, 0); D.tod(lv); }, lv);
      await settle(page);
      const res = await page.evaluate(() => {
        const D = BT.debug, w = D.world, r = D.render(), wx = D.weather, cv = document.getElementById('game'), g = cv.getContext('2d');
        const rs = cv.width / w.layout.W, keepP = wx.particles; wx.particles = [];
        const ps = w.pieces.filter(p => p.askIdx === w.ask && p.state === 'rest');
        const keep = ps.map(p => p.block), out = {};
        const avg = (x0, y0, x1, y1, skip) => { x0 = Math.max(0, Math.round(x0 * rs)); y0 = Math.max(0, Math.round(y0 * rs)); x1 = Math.min(cv.width, Math.round(x1 * rs)); y1 = Math.min(cv.height, Math.round(y1 * rs));
          const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data, n = [0, 0, 0]; let c = 0;
          for (let y = 0; y < y1 - y0; y += 2) for (let x = 0; x < x1 - x0; x += 2) { if (skip && skip((x0 + x) / rs, (y0 + y) / rs)) continue; const i = (y * (x1 - x0) + x) * 4; n[0] += d[i]; n[1] += d[i + 1]; n[2] += d[i + 2]; c++; }
          return c ? n.map(v => Math.round(v / c)) : null; };
        const inAny = (x, y) => ps.some(q => Math.abs(x - q.x) < q.bw / 2 + 6 && Math.abs(y - q.y) < q.bh / 2 + 6);
        const Q = w.layout.momo;
        for (const col of Object.keys(BT.PALETTE).concat(['pine'])) {
          ps.forEach(p => { p.block = col === 'pine' ? Object.assign({}, p.block, { kind: 'number', value: 3, color: null }) : Object.assign({}, p.block, { kind: 'color', color: col, value: col }); });
          r.draw(w, wx, { dt: 0, lang: 'en', title: false, done: false });
          const p = ps[0], hw = p.bw / 2, hh = p.bh / 2;
          out[col] = { top: avg(p.x - hw * 0.5, p.y - hh * 0.95, p.x + hw * 0.5, p.y - hh * 0.75), face: avg(p.x - hw * 0.55, p.y - hh * 0.4, p.x + hw * 0.55, p.y + hh * 0.6),
            bg: avg(p.x - hw - 24, p.y - hh - 24, p.x + hw + 24, p.y + hh + 24, inAny), ring: avg(p.x - hw - 24, p.y - hh - 24, p.x + hw + 24, p.y - hh - 4, inAny) };
        }
        // Momo's fur + overalls on screen (sampled once)
        const momo = { fur: avg(Q.x - 0.06 * Q.h, Q.y - 0.62 * Q.h, Q.x + 0.06 * Q.h, Q.y - 0.55 * Q.h), overalls: avg(Q.x - 0.06 * Q.h, Q.y - 0.25 * Q.h, Q.x + 0.06 * Q.h, Q.y - 0.18 * Q.h) };
        ps.forEach((p, i) => { p.block = keep[i]; });
        wx.particles = keepP;
        r.draw(w, wx, { dt: 0, lang: 'en', title: false, done: false });
        return { mood: wx.ambient.mood, out, momo };
      });
      jl(J, { dev, lv, ...res });
      await shot(page, path.join(dir, `${dev}-L${lv}.png`));
    }
    await ctx.close(); console.log('contrast', dev);
  }
}

// same ask with NO notch insets (to compare with the emulated notch)
async function nonotch() {
  const dir = mk(path.join(OUT, 'screens')), J = path.join(dir, 'nonotch.jsonl'); reset(J);
  for (const dev of DEVS) {
    const { ctx, page } = await open(dev, 'age=4&lang=vi', { notch: false });
    await page.evaluate(HELP);
    await page.evaluate(() => BT.debug.toAsk(0, 'colors', 3, 1));
    await rshot(page, J, dev, n => path.join(dir, `${dev}-nonotch-${n}.png`), 'ask');
    await ctx.close();
  }
}

(async () => {
  await V.start();
  try {
    if (on('screens')) await screens();
    if (on('moods')) await moods();
    if (on('contrast')) await contrast();
    if (on('topics')) await topics();
    if (on('nonotch')) await nonotch();
  } catch (e) { console.log('FAILED', e); }
  await V.stop();
  console.log('done');
})();
