// Visual QA screenshots (Bibi's Rain Trails). Report-only: drives the page through RT.debug, never edits game/.
//   node tests/visual/screens.js            → docs/reports/visual/<vp>-<lang>-NN-<name>.jpg  + <vp>-<lang>.json (geometry)
//   ONLY=ip-p LANGS=en SWEEPS=0 node tests/visual/screens.js   (narrow; SWEEPS=0 skips the age / mood sweeps)
// Per viewport × language: title, settings, chapter banner, ask (HUD + bubble), mid-trace (water + sprouts) for colours /
// shapes / count / animals, each reward (bloom, pond, count flowers, animal hop), the flower flying, the flower box,
// Bibi's round-end splash + stars, butterfly + mole surprises, Talk time, pause, session done.
// Sweeps: every chapter topic at ages 3–7 (mid-trace) and the colour bed in all 4 moods (morning / noon / sunset / night).
// Safe-area insets are emulated with CSS overrides of --sa-t/r/b/l on :root. dpr 1 JPEG so the set stays small.
// Exits 1 on console errors.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = process.env.OUT || path.join(__dirname, '..', '..', 'docs', 'reports', 'visual'); fs.mkdirSync(OUT, { recursive: true });
// insets [top, right, bottom, left] in CSS px (iPhone notch / home indicator; iPad status bar + indicator)
const VPS = {
  'ip-p': { vp: [393, 852], ins: [47, 0, 34, 0] }, 'ip-l': { vp: [852, 393], ins: [0, 59, 21, 59] },
  'pad-p': { vp: [820, 1180], ins: [24, 0, 20, 0] }, 'pad-l': { vp: [1180, 820], ins: [24, 0, 20, 0] }
};
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const LANGS = (process.env.LANGS || 'en,vi').split(',');
const SWEEPS = process.env.SWEEPS !== '0';
const SWEEP_VPS = (process.env.SWEEP_VPS || 'ip-p,ip-l,pad-l').split(',');
const until = (page, fn, arg, t = 30000) => page.waitForFunction(fn, arg, { timeout: t, polling: 20 });

/** geometry probe (CSS px): DOM bubble / HUD, bed, Bibi, flower box + slots, molehill, path heads + goals, safe area;
 *  flags = touch targets under the bubble/HUD/notch, things outside the safe area, text overflow. */
async function probe(page, tag) {
  return page.evaluate(tag => {
    const w = RT.debug.world, v = RT.debug.view(), L = w.layout, s = v.s;
    const R = (x, y, ww, hh) => ({ x: +(v.left + x * s).toFixed(1), y: +(v.top + y * s).toFixed(1), w: +(ww * s).toFixed(1), h: +(hh * s).toFixed(1) });
    const P = (x, y) => ({ x: +(v.left + x * s).toFixed(1), y: +(v.top + y * s).toFixed(1) });
    const dom = id => { const e = typeof id === 'string' ? document.getElementById(id) : id; if (!e || e.closest('.hidden')) return null; const r = e.getBoundingClientRect(); return r.width ? { x: +r.left.toFixed(1), y: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } : null; };
    const F = L.frame || 0, B = L.bed;
    const cs = getComputedStyle(document.documentElement);
    const ins = ['--sa-t', '--sa-r', '--sa-b', '--sa-l'].map(k => parseFloat(cs.getPropertyValue(k)) || 0);
    const safe = { x: ins[3], y: ins[0], w: innerWidth - ins[1] - ins[3], h: innerHeight - ins[0] - ins[2] };
    const g = {
      tag, vw: innerWidth, vh: innerHeight, viewS: +s.toFixed(3), bedS: +B.s.toFixed(3), ins, safe,
      bubble: dom('bubble'), hud: dom('hud'), pauseBtn: dom('btnPause'),
      bed: R(B.x - F, B.y - F, B.w + 2 * F, B.h + 2 * F), bedInner: R(B.x, B.y, B.w, B.h),
      bibi: (() => { const b = w._bibiBox(); return R(b.x, b.y, b.w, b.h); })(),
      border: L.border ? R(L.border.x, L.border.y, L.border.w, L.border.h) : null,
      slots: L.border ? L.border.slots.map(q => P(q.x, q.y)) : [], flowerSize: L.border ? +(L.border.size * s).toFixed(1) : 0,
      molehill: L.molehill ? R(L.molehill.x - L.molehill.w / 2, L.molehill.y - L.molehill.h, L.molehill.w, L.molehill.h) : null,
      // guide sizes on screen: start drop r ≈ 20 picture px, dots r ≈ 7 picture px (DESIGN §4.2)
      startR: +(20 * B.s * s).toFixed(1), dotR: +(7 * B.s * s).toFixed(1), tol: +(w.tol * B.s * s).toFixed(1), startHitR: +(w.startR * B.s * s).toFixed(1),
      heads: (w.paths || []).map(p => { const h = w.headScreen(p.id); return Object.assign({ id: p.id, right: p.right, color: p.color }, P(h.x, h.y)); }),
      goals: (w.goals || []).map(q => { const c = w.picToScreen(q.x, q.y); const z = q.size * B.s * s; return { kind: q.kind, color: q.color, animal: q.animal, x: +(v.left + c.x * s - z / 2).toFixed(1), y: +(v.top + c.y * s - z).toFixed(1), w: +z.toFixed(1), h: +z.toFixed(1) }; }),
      planted: (w.planted || []).length, state: w.state, phase: w.phase, topic: w.topic, age: w.age, level: w.level
    };
    const ov = (a, b, m = 0) => a && b && a.x < b.x + b.w - m && a.x + a.w > b.x + m && a.y < b.y + b.h - m && a.y + a.h > b.y + m;
    const inside = (a, b, m = 0) => a && b && a.x >= b.x - m && a.y >= b.y - m && a.x + a.w <= b.x + b.w + m && a.y + a.h <= b.y + b.h + m;
    const flags = [];
    const covers = [['bubble', g.bubble], ['hud', g.hud]];
    const things = [['bed', g.bed], ['bibi', g.bibi], ['border', g.border], ['molehill', g.molehill]].concat(g.goals.map((q, i) => ['goal' + i + ':' + (q.color || q.animal), q]));
    for (const [cn, c] of covers) for (const [tn, t] of things) if (ov(c, t, 2)) flags.push(`${cn} overlaps ${tn}`);
    for (const h of g.heads) for (const [cn, c] of covers) { const hb = { x: h.x - g.startR, y: h.y - g.startR, w: 2 * g.startR, h: 2 * g.startR }; if (ov(c, hb)) flags.push(`${cn} covers start drop ${h.id}`); }
    for (const [tn, t] of things) if (t && !inside(t, g.safe, 1)) flags.push(`${tn} outside safe area`);
    for (const h of g.heads) if (h.x - g.startR < g.safe.x || h.x + g.startR > g.safe.x + g.safe.w || h.y - g.startR < g.safe.y || h.y + g.startR > g.safe.y + g.safe.h) flags.push(`start drop ${h.id} outside safe area`);
    if (g.hud && !inside(g.hud, g.safe, 1)) flags.push('hud outside safe area');
    if (g.bubble && !inside(g.bubble, g.safe, 1)) flags.push('bubble outside safe area');
    for (let i = 0; i < g.goals.length; i++) for (let j = i + 1; j < g.goals.length; j++) if (ov(g.goals[i], g.goals[j], 2)) flags.push(`goals ${i}/${j} overlap`);
    if (g.startR < 14) flags.push(`start drop small r=${g.startR}`);
    // text overflow of visible DOM text
    const txt = [];
    document.querySelectorAll('#bubbleText, h1, h2, .btn, .chip, .talk-q, .talk-choices button, .tagline, .title-info, .set-row label, .toggle span, .gear-tip').forEach(e => {
      if (e.closest('.hidden') || !e.getBoundingClientRect().width) return;
      const r = e.getBoundingClientRect(), lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.2;
      const o = { sel: (e.id ? '#' + e.id : e.className || e.tagName).toString().slice(0, 30), text: e.textContent.trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), lines: Math.round(r.height / lh), fs: getComputedStyle(e).fontSize };
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflow !== 'visible') { o.clip = true; flags.push('text clipped: ' + o.text); }
      if (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1) { o.off = true; flags.push('text off screen: ' + o.text); }
      txt.push(o);
    });
    g.text = txt; g.flags = flags;
    return g;
  }, tag);
}

/** jump into chapter `topic` at `age` (level index lv → mood) until the trace step is interactive */
async function toTrace(page, topic, age, lv, opts = {}) {
  await page.evaluate(({ topic, age, lv, sp, round }) => {
    RT.debug.setBot(false); const w = RT.debug.world;
    w.setAge(age); w.age = age; w._pendingAge = age;
    w.cfg.surpriseTypes = sp ? [sp] : [];
    w.levels = w.levels.length ? w.levels : ['colors', 'shapes', 'count', 'animals'];
    w.levels[lv] = topic; w.startLevel(lv);
    if (round != null) { w.round = round; w._surpriseRound = round; }
    RT.debug.setSpeed(8);
  }, { topic, age, lv, sp: opts.surprise || null, round: opts.round == null ? 1 : opts.round });
  await until(page, () => RT.debug.world.interactive);
  if (opts.step2) {   // finish step 1 so the second (fuller) step shows
    await traceAll(page);
    await until(page, () => RT.debug.world.interactive && RT.debug.world.step === 1);
  }
  await page.evaluate(() => RT.debug.setSpeed(1));
}
/** trace the right path all the way (every stroke) through the world input API (logical px) */
async function traceAll(page) {
  for (let k = 0; k < 8; k++) {
    const more = await page.evaluate(() => {
      const w = RT.debug.world; if (!w.interactive) return false; const a = w.answer(); if (!a || !a.pts.length) return false;
      const p = a.pts; w.pointerDown(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) w.pointerMove(p[i][0], p[i][1]);
      w.pointerUp(p[p.length - 1][0], p[p.length - 1][1]); return true;
    });
    if (!more) return;
    await page.waitForTimeout(60);
  }
}
/** press at the right head and slide a fraction of the current stroke (finger stays down) */
async function partTrace(page, frac) {
  await page.evaluate(f => {
    const w = RT.debug.world, a = w.answer(); if (!a) return; const pts = a.pts;
    w.pointerDown(pts[0][0], pts[0][1]);
    const n = Math.max(1, Math.floor((pts.length - 1) * f));
    for (let i = 1; i <= n; i++) w.pointerMove(pts[i][0], pts[i][1]);
    window.__finger = pts[n];
  }, frac);
  await page.waitForTimeout(450);
}
const lift = page => page.evaluate(() => { const w = RT.debug.world, f = window.__finger; if (w._press && f) w.pointerUp(f[0], f[1]); });

(async () => {
  const srv = await serve(), browser = await chromium.launch();
  const errors = [];
  for (const [vp, d] of Object.entries(VPS)) for (const lang of LANGS) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(vp)) continue;
    const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(vp + ' ' + m.text()); });
    page.on('pageerror', e => errors.push(vp + ' ' + String(e)));
    const key = vp + '-' + lang, geo = {};
    const shot = async (n, probeIt = true) => {
      await page.screenshot({ path: path.join(OUT, `${key}-${n}.jpg`), type: 'jpeg', quality: 60 });
      if (probeIt) geo[n] = await probe(page, n).catch(e => ({ err: String(e) }));
    };
    const slow = async (ms = 250) => { await page.evaluate(() => RT.debug.setSpeed(0.1)); await page.waitForTimeout(ms); };
    await page.goto(srv.url + `?mute=1&novoice=1&seed=5&age=4&lang=${lang}`);
    await until(page, () => window.RT && RT.debug && RT.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
    await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await page.waitForTimeout(700);
    await shot('01-title');
    await page.evaluate(() => { document.getElementById('scrTitle').classList.add('hidden'); RT.UI.refreshSettings && RT.UI.refreshSettings(); document.getElementById('scrSettings').classList.remove('hidden'); });
    await page.waitForTimeout(400); await shot('02-settings');
    await page.evaluate(() => document.getElementById('scrSettings').classList.add('hidden'));

    // chapter banner → ask (bubble + HUD) → mid-trace → bloom → flying flower → flower box
    await page.evaluate(() => { RT.debug.startGame(); const w = RT.debug.world; w.cfg.surpriseTypes = []; w.levels = ['colors', 'shapes', 'count', 'animals']; w.startLevel(0); w.round = 1; });
    await page.waitForTimeout(900); await shot('03-banner');
    await page.evaluate(() => RT.debug.setSpeed(8));
    await until(page, () => RT.debug.world.interactive);
    await traceAll(page); await until(page, () => RT.debug.world.interactive && RT.debug.world.step === 1);
    await page.evaluate(() => RT.debug.setSpeed(1)); await page.waitForTimeout(500); await shot('04-ask-colors');
    await partTrace(page, 0.6); await shot('05-trace-colors');
    await lift(page); await traceAll(page);
    await until(page, () => RT.debug.world.phase === 'reward' && RT.debug.world.phaseTime > 0.9); await slow(); await shot('06-bloom');
    await page.evaluate(() => RT.debug.setSpeed(1));
    await until(page, () => RT.debug.world.flyer && RT.debug.world.flyer.t > 0.45 * RT.debug.world.flyer.T); await slow(); await shot('07-flower-fly');
    await page.evaluate(() => RT.debug.setSpeed(1));
    await until(page, () => RT.debug.world.phase === 'splash' && RT.debug.world._splash && RT.debug.world._splash.t > 0.45); await slow(); await shot('08-splash');
    await page.evaluate(() => RT.debug.setSpeed(1));
    await until(page, () => RT.debug.world.state === 'roundDone'); await page.waitForTimeout(120); await slow(150); await shot('09-round-end');
    await page.evaluate(() => RT.debug.setSpeed(1));
    // shapes: mid-trace + pond (noon)
    await toTrace(page, 'shapes', 4, 1, { step2: true }); await partTrace(page, 0.5); await shot('10-trace-shapes');
    await lift(page); await traceAll(page);
    await until(page, () => RT.debug.world.phase === 'reward' && RT.debug.world.phaseTime > 1.1); await slow(); await shot('11-pond');
    // count: mid-trace + count flowers (sunset)
    await toTrace(page, 'count', 4, 2, { step2: true, round: 2 }); await partTrace(page, 0.55); await shot('12-trace-count');
    await lift(page); await traceAll(page);
    await until(page, () => RT.debug.world.phase === 'reward' && RT.debug.world._rw && RT.debug.world._rw.t > RT.debug.world._rw.doneAt); await slow(); await shot('13-count-flowers');
    // animals: mid-trace + hop (night)
    await toTrace(page, 'animals', 4, 3, { step2: true }); await partTrace(page, 0.5); await shot('14-trace-animals');
    await lift(page); await traceAll(page);
    await until(page, () => { const R = RT.debug.world._rw; return RT.debug.world.phase === 'reward' && R && R.goal && R.goal.hop > 25; }); await slow(); await shot('15-animal-hop');
    // flower box with many flowers (plant through a few steps)
    await page.evaluate(() => RT.debug.setSpeed(8));
    for (let k = 0; k < 4; k++) { try { await until(page, () => RT.debug.world.interactive, null, 15000); } catch (e) { break; } await traceAll(page); }
    await until(page, () => RT.debug.world.phase === 'splash' || RT.debug.world.state !== 'round', null, 20000).catch(() => {});
    await page.evaluate(() => RT.debug.setSpeed(1)); await page.waitForTimeout(150);
    await page.evaluate(() => RT.debug.setSpeed(0.1)); await shot('16-flower-box-full');
    // surprises
    await page.evaluate(() => RT.debug.setSpeed(1));
    await toTrace(page, 'colors', 4, 0, { surprise: 'butterfly' });
    await page.evaluate(() => RT.debug.setSpeed(3));
    await until(page, () => { const b = RT.debug.world.butterfly, L = RT.debug.world.layout; return b && b.x > L.W * 0.35 && b.x < L.W * 0.65; }, null, 15000).catch(() => {});
    await slow(); await shot('17-butterfly');
    await page.evaluate(() => RT.debug.setSpeed(1));
    await toTrace(page, 'shapes', 4, 1, { surprise: 'mole' });
    await page.evaluate(() => RT.debug.setSpeed(3));
    await until(page, () => RT.debug.world.mole && RT.debug.world.mole.peek > 0.9, null, 15000).catch(() => {});
    await slow(); await shot('18-mole');
    // Talk time
    await page.evaluate(() => { RT.debug.setSpeed(1); RT.debug.world._startTalk(); });
    await page.waitForTimeout(900); await shot('19-talk');
    // pause
    await page.evaluate(() => { RT.debug.world.skipTalk(); });
    await toTrace(page, 'colors', 4, 0);
    await page.click('#btnPause'); await page.waitForTimeout(500); await shot('20-pause');
    await page.click('#btnResume').catch(() => {});
    // session done (bot, fast)
    await page.evaluate(() => { RT.debug.setBot(true, 0.9); RT.debug.setSpeed(40); RT.debug.startGame(); });
    await until(page, () => RT.debug.mode === 'done', null, 300000);
    await page.evaluate(() => { RT.debug.setBot(false); RT.debug.setSpeed(1); }); await page.waitForTimeout(1500); await shot('21-done');

    // sweeps
    if (SWEEPS && SWEEP_VPS.includes(vp)) {
      await page.evaluate(() => RT.debug.goTitle()); await page.evaluate(() => RT.debug.startGame());
      for (const age of [3, 4, 5, 6, 7]) for (let i = 0; i < 4; i++) {
        const topic = AGE_TOPICS[age][i];
        await toTrace(page, topic, age, i, { step2: true, round: 2 });
        await partTrace(page, 0.35); await shot(`a${age}-${i}-${topic}`); await lift(page);
      }
      if (lang === 'en') for (let lv = 0; lv < 4; lv++) {
        await toTrace(page, 'colors', 5, lv, { step2: true, round: 2 });
        await page.evaluate(() => RT.debug.setSpeed(1)); await page.waitForTimeout(1200);   // let the mood crossfade settle
        await partTrace(page, 0.4); await shot(`m${lv}-${MOODS[lv]}-colors5`); await lift(page);
      }
    }
    fs.writeFileSync(path.join(OUT, key + '.json'), JSON.stringify(geo, null, 1));
    await ctx.close();
    console.log('screens', key, Object.keys(geo).length);
  }
  await browser.close(); srv.close();
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no console errors', '→', OUT);
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
