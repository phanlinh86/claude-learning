// Functional QA suite for Coco's Chalk Dots — REAL touch input (CDP Input.dispatchTouchEvent) on isMobile / hasTouch
// contexts: iPhone 393×852 @3 (portrait + landscape), iPad 820×1180 / 1180×820 @2. Report-only: never edits game/.
// OD.debug is used only to READ state, to jump to a chapter topic, or to force a surprise; every child action is a touch
// (taps AND finger drawings from the pen dot).
//   node tests/e2e/functional.js                 (all groups)
//   node tests/e2e/functional.js pick drag       (some groups)
// Groups: boot layout lang gate persist pick seq drag help talk pause rotate surprise audio bots
// Writes tests/out/functional/results.json, exits 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');

const OUT = path.join(__dirname, '..', 'out', 'functional'); fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  iphoneP: { viewport: { width: 393, height: 852 }, dpr: 3 }, iphoneL: { viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { viewport: { width: 820, height: 1180 }, dpr: 2 }, ipadL: { viewport: { width: 1180, height: 820 }, dpr: 2 }
};
const ONLY = process.argv.slice(2);
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VI_RE = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũầấậẩẫềếệểễồốộổỗờớợởỡừứựửữằắặẳẵ]/i;
const BAD_RE = /[{}]|undefined|NaN|\bnull\b|\[object/;
let srv, browser;

async function newCtx(dev) {
  return browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.dpr, isMobile: true, hasTouch: true, locale: 'en-US' });
}
async function attach(ctx, page) {
  const P = { ctx, page, errors: [] };
  page.on('console', m => { if (m.type() === 'error') P.errors.push(m.text()); });
  page.on('pageerror', e => P.errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) P.errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  P.cdp = await ctx.newCDPSession(page);
  return P;
}
async function instrument(P) {
  await P.page.waitForFunction(() => window.OD && OD.debug && (OD.debug.mode === 'title' || OD.debug.mode === 'play'), null, { timeout: 20000 });
  await P.page.evaluate(() => {
    const w = OD.debug.world; window.__ev = [];
    const o = w.drainEvents.bind(w);
    w.drainEvents = function () { const e = o(); for (const x of e) window.__ev.push(Object.assign({ t: performance.now() }, x, { talk: undefined, gallery: undefined })); return e; };
    window.__drops = []; let prevH = 0, prevW = 0, sess = OD.debug.stats.sessions;
    setInterval(() => {
      const m = OD.debug.mode, s = OD.debug.stats.sessions;
      if (s !== sess || m === 'title') { sess = s; prevH = 0; prevW = 0; return; }
      const h = +document.getElementById('hudStars').textContent || 0, ws = OD.debug.world.stars || 0;
      if (h < prevH || ws < prevW) window.__drops.push({ m, h, prevH, ws, prevW });
      prevH = Math.max(prevH, h); prevW = Math.max(prevW, ws);
    }, 100);
  });
}
async function open(dev, q = 'mute=1') {
  const ctx = await newCtx(dev); const page = await ctx.newPage();
  const P = await attach(ctx, page);
  await page.goto(srv.url + '?' + q);
  await instrument(P);
  return P;
}
const until = (P, fn, arg, t = 30000) => P.page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
async function touch(P, type, pts) { await P.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : pts }); }
async function tap(P, p, hold = 70) { await touch(P, 'touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(hold); await touch(P, 'touchEnd'); await sleep(60); }
/** a finger stroke a → b with `steps` move samples; `lift` false keeps the finger down (returns) */
async function stroke(P, a, b, { steps = 14, lift = true, endHold = 40 } = {}) {
  await touch(P, 'touchStart', [{ x: a.x, y: a.y, id: 1 }]); await sleep(40);
  for (let i = 1; i <= steps; i++) { const u = i / steps; await touch(P, 'touchMove', [{ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, id: 1 }]); await sleep(16); }
  await sleep(endHold);
  if (lift) { await touch(P, 'touchEnd'); await sleep(60); }
}
const center = (P, sel) => P.page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, sel);
async function tapEl(P, sel, hold) { const c = await center(P, sel); if (!c || !c.w) throw new Error('no visible ' + sel); await tap(P, c, hold); }
async function hold(P, sel, ms) {   // returns how long the page saw the finger down
  const c = await center(P, sel);
  await W(P, s => { const e = document.querySelector(s); window.__hold = {}; e.addEventListener('pointerdown', () => { window.__hold.d = performance.now(); }, { once: true, capture: true }); window.addEventListener('pointerup', () => { window.__hold.u = performance.now(); }, { once: true, capture: true }); }, sel);
  await touch(P, 'touchStart', [{ x: c.x, y: c.y, id: 1 }]); await sleep(ms); await touch(P, 'touchEnd'); await sleep(250);
  return W(P, () => window.__hold.u - window.__hold.d);
}
const evs = (P, type) => P.page.evaluate(t => window.__ev.filter(e => e.type === t), type);
const clearEv = P => P.page.evaluate(() => { window.__ev.length = 0; });
const vlog = (P, from = 0) => P.page.evaluate(f => OD.debug.voiceLog.slice(f).map(x => ({ lang: x.lang, text: x.text })), from);
const vlen = P => P.page.evaluate(() => OD.debug.voiceLog.length);
const W = (P, fn, arg) => P.page.evaluate(fn, arg);
async function startTopic(P, topic, lvl = 0, setup) {
  await P.page.evaluate(({ topic, lvl, setup }) => {
    OD.debug.startGame(); const w = OD.debug.world;
    w.cfg.surpriseTypes = [];
    if (setup) (new Function('w', setup))(w);
    w.levels[lvl] = topic; w.startLevel(lvl);
    if (setup) (new Function('w', setup))(w);
    OD.debug.setSpeed(5);
  }, { topic, lvl, setup: setup || null });
  await until(P, () => OD.debug.world.interactive);
  await P.page.evaluate(() => OD.debug.setSpeed(1));
  await sleep(200);
}
const waitInteractive = (P, t = 15000) => until(P, () => OD.debug.world.interactive, null, t).then(() => true, () => false);
const answerPt = P => W(P, () => OD.debug.answer());
const dotPt = (P, id) => W(P, x => OD.debug.dotScreen(x), id);
const info = P => W(P, () => {
  const w = OD.debug.world, s = w.stepInfo;
  return { mode: w.cur && w.cur.mode, target: s && s.target, decoys: s ? s.decoys.slice() : [], pen: w.pen, misses: w.misses, step: w.step, steps: w.cur ? w.cur.steps.length : 0,
    dots: w.dots.map(d => ({ id: d.id, x: d.x, y: d.y, state: d.state, role: d.role, order: d.order, label: d.label })), params: s && s.params, nameKind: s && s.nameKind, nameValue: s && s.nameValue };
});
/** a board point (CSS px) far from every live dot / line, for a drawing that ends on nothing */
const emptyBoardPt = P => W(P, () => {
  const w = OD.debug.world, D = w.dots.filter(d => d.state !== 'gone');
  let best = null;
  for (let x = 60; x <= 540; x += 30) for (let y = 60; y <= 340; y += 30) {
    const m = Math.min(...D.map(d => Math.hypot(d.x - x, d.y - y)));
    if (!best || m > best.m) best = { x, y, m };
  }
  const p = w.boardToScreen(best.x, best.y); return Object.assign(OD.debug.toScreen(p.x, p.y), { m: best.m });
});
const PROBE = `(function (p) {
  if (!p) return { ok: false, why: 'null' };
  const vw = innerWidth, vh = innerHeight, inR = (r) => r.width > 0 && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  const hud = document.getElementById('hud'), bub = document.getElementById('bubble');
  const hr = hud.classList.contains('hidden') ? { width: 0 } : hud.getBoundingClientRect(), br = bub.classList.contains('hidden') ? { width: 0 } : bub.getBoundingClientRect();
  const el = document.elementFromPoint(p.x, p.y);
  const inside = p.x >= 4 && p.y >= 4 && p.x <= vw - 4 && p.y <= vh - 4;
  const r = { inside, hud: inR(hr), bubble: inR(br), el: el ? (el.id || el.tagName) : null };
  r.ok = inside && !r.hud && !r.bubble && r.el === 'game';
  return r;
})`;
async function probeAll(P) {
  return W(P, src => {
    const probe = eval(src), w = OD.debug.world, bad = [];
    let n = 0;
    for (const d of w.dots) {
      if (d.state === 'gone' || !(d.pop > 0.5)) continue;
      n++;
      const p = OD.debug.dotScreen(d.id), r = probe(p); if (!r.ok) bad.push({ dot: d.id, state: d.state, p, r });
      if (p.r < 40 * OD.debug.view().s - 0.5) bad.push({ dot: d.id, small: p.r });
    }
    const t = OD.debug.cocoScreen(), rn = probe({ x: t.x, y: t.y });   // cocoScreen = centre + size
    const L = w.layout, C = L.canvas, F = L.frame || 0, cin = C.x - F >= 0 && C.y - F >= 0 && C.x + C.w + F <= L.W + 0.5 && C.y + C.h + F <= L.H + 0.5;
    return { bad, n, coco: rn, canvasIn: cin, C };
  }, PROBE);
}
/** connect the rest of the round by touch: taps, or drawings from the pen dot when `draw` */
async function playRoundByTouch(P, maxActs = 40, draw = false) {
  for (let i = 0; i < maxActs; i++) {
    const st = await W(P, () => ({ s: OD.debug.world.state, ph: OD.debug.world.phase }));
    if (st.s !== 'round' || (st.ph !== 'draw' && st.ph !== 'enter')) return true;
    const a = await answerPt(P);
    if (a) {
      const pen = draw ? await W(P, () => OD.debug.penScreen()) : null;
      if (pen) await stroke(P, pen, a); else await tap(P, a);
    }
    await sleep(a ? 250 : 150);
  }
  return false;
}

const G = {
  async boot(check) {
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'seed=2&age=4');   // not muted: the real boot
      const s = await W(P, () => { const r = document.getElementById('btnPlay').getBoundingClientRect(); return { play: [r.width, r.height], title: document.title, missing: (OD.Assets && OD.Assets.missing) || [], mode: OD.debug.mode, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, titleVis: !document.getElementById('scrTitle').classList.contains('hidden'), loading: !document.getElementById('loading').classList.contains('hidden') }; });
      check(`${n} boot: title screen shown, loader gone`, s.mode === 'title' && s.titleVis && !s.loading, s);
      check(`${n} boot: document title / logo "Coco's Oasis Dots"`, /Coco/.test(s.title) && /Oasis Dots/.test(s.title) && /Coco/.test(s.logo) && /Oasis\s+Dots/.test(s.logo), s);
      check(`${n} boot: Play button ≥ 100 px`, s.play[0] >= 100 && s.play[1] >= 100, s.play);
      check(`${n} boot: every asset loads`, s.missing.length === 0, s.missing);
      await tapEl(P, '#btnPlay');
      const ok = await until(P, () => OD.debug.mode === 'play', null, 8000).then(() => true, () => false);
      check(`${n} boot: real tap on Play starts the game`, ok);
      check(`${n} boot: the first round becomes interactive`, await waitInteractive(P, 20000));
      check(`${n} boot: zero console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async layout(check) {
    const sets = [['3', ['colors', 'shapes', 'size', 'animals']], ['4', ['colors', 'count', 'animals']], ['5', ['shapes', 'count', 'letters']], ['7', ['lower', 'initial', 'add', 'sub', 'oddeven']]];
    for (const [n, d] of Object.entries(DEV)) {
      for (const [age, topics] of sets) {
        const P = await open(d, `mute=1&seed=21&age=${age}`);
        for (const t of topics) {
          for (const lvl of [0, 2]) {
            await startTopic(P, t, 0, lvl ? `w.round = ${lvl};` : null);
            await sleep(350);
            const r = await probeAll(P);
            check(`${n} age ${age} ${t} r${lvl}: every live dot on screen, clear of HUD/bubble, hits the canvas, hit r ≥ 40 px (${r.n})`, r.bad.length === 0 && r.canvasIn && r.n >= 2, { bad: r.bad.slice(0, 3), C: r.C });
            check(`${n} age ${age} ${t} r${lvl}: Coco tap point hits canvas`, r.coco.ok, r.coco);
          }
        }
        check(`${n} age ${age}: no console errors`, P.errors.length === 0, P.errors);
        await P.ctx.close();
      }
    }
  },
  async lang(check) {
    const P = await open(DEV.iphoneP, 'mute=1&seed=3&age=4');
    const en = await W(P, () => ({ logo: document.getElementById('logo2').textContent, tag: document.getElementById('tagline').textContent }));
    await tapEl(P, '#scrTitle [data-lang="vi"]'); await sleep(200);
    const vi = await W(P, () => ({ lang: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, tag: document.getElementById('tagline').textContent, title: document.title }));
    check('lang: VI chip → title texts change to Vietnamese with diacritics', vi.lang === 'vi' && vi.logo !== en.logo && VI_RE.test(vi.logo + vi.tag + vi.title), { en, vi });
    check('lang: VI logo says "Cún Coco"', /Cún Coco/.test(vi.logo), vi.logo);
    await tapEl(P, '#btnPlay');
    await until(P, () => window.__ev.some(e => e.type === 'ask'), null, 15000);
    await sleep(200);
    let txt = await W(P, () => document.getElementById('bubbleText').textContent);
    let lg = await vlog(P);
    check('lang VI: bubble prompt is Vietnamese', VI_RE.test(txt) && !BAD_RE.test(txt), txt);
    check('lang VI: every voice line is lang vi with Vietnamese text', lg.length > 0 && lg.every(l => l.lang === 'vi') && lg.some(l => VI_RE.test(l.text)), lg.slice(0, 4));
    await tapEl(P, '#btnPause'); await sleep(200);
    const pz = await W(P, () => document.getElementById('btnResume').textContent);
    check('lang VI: pause menu in Vietnamese', VI_RE.test(pz), pz);
    await tapEl(P, '#btnHome'); await sleep(200);
    const hd = await hold(P, '#btnParents', 2300);
    const sv = await W(P, () => ({ mode: OD.debug.mode, vis: [...document.querySelectorAll('.screen')].filter(e => !e.classList.contains('hidden')).map(e => e.id) }));
    check('lang: after Home, a 2 s hold on ⚙ opens settings', sv.vis.includes('scrSettings'), { held: hd, sv });
    if (!sv.vis.includes('scrSettings')) { await hold(P, '#btnParents', 2300); }
    await tapEl(P, '#scrSettings [data-lang="en"]'); await sleep(150);
    check('lang: settings and title switches agree', await W(P, () => document.querySelector('#scrTitle [data-lang="en"]').classList.contains('on') && document.querySelector('#scrSettings [data-lang="en"]').classList.contains('on')));
    await tapEl(P, '#btnSettingsDone'); await sleep(150);
    const n0 = await vlen(P); await clearEv(P);
    await tapEl(P, '#btnPlay');
    await until(P, () => window.__ev.some(e => e.type === 'ask'), null, 15000);
    await sleep(200);
    txt = await W(P, () => document.getElementById('bubbleText').textContent);
    lg = await vlog(P, n0);
    check('lang EN: bubble prompt is English', /[a-z]/i.test(txt) && !VI_RE.test(txt), txt);
    check('lang EN: new voice lines are lang en and English', lg.length > 0 && lg.every(l => l.lang === 'en' && !VI_RE.test(l.text)), lg.slice(0, 4));
    check('lang: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  },
  async gate(check) {
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL]]) {
      const P = await open(d, 'mute=1&seed=13');
      const closed = () => W(P, () => document.getElementById('scrSettings').classList.contains('hidden'));
      await tapEl(P, '#btnParents'); await sleep(300);
      check(`${n} gate: a short tap on ⚙ does NOT open settings`, await closed());
      const held = await hold(P, '#btnParents', 1000);
      check(`${n} gate: a 1 s hold (page saw ${Math.round(held)} ms) does not open settings`, held >= 1900 || await closed(), held);
      await hold(P, '#btnParents', 2300);
      check(`${n} gate: a 2 s hold opens settings`, !(await closed()));
      check(`${n} gate: still on the title (game not started)`, await W(P, () => OD.debug.mode === 'title'));
      await P.ctx.close();
    }
  },
  async persist(check) {
    const ctx = await newCtx(DEV.ipadP); const page = await ctx.newPage(); const P = await attach(ctx, page);
    await page.goto(srv.url + '?mute=1'); await instrument(P);
    await hold(P, '#btnParents', 2300);
    const scr = () => W(P, () => ['scrTitle', 'scrSettings'].filter(i => !document.getElementById(i).classList.contains('hidden')).join());
    const h1 = await scr();
    await tapEl(P, '#ageChips [data-age="6"]'); await sleep(100);
    check('persist: settings open after the hold and stay open after an age-chip tap', h1 === 'scrSettings' && (await scr()) === 'scrSettings', h1);
    await tapEl(P, '#scrSettings [data-lang="vi"]'); await sleep(100);
    await tapEl(P, '#inpName'); await page.keyboard.type('Mai'); await sleep(100);
    const vr = await W(P, () => { const r = document.getElementById('optVolume').getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height / 2 }; });
    await tap(P, vr); await sleep(150);
    let vol = await W(P, () => OD.debug.getState().settings.volume);
    check('persist: a tap on the volume slider changes the volume', vol < 0.9, vol);
    if (!(vol < 0.9)) { await page.fill('#optVolume', '30'); await W(P, () => document.getElementById('optVolume').dispatchEvent(new Event('input'))); }
    for (const id of ['optSfx', 'optMusic', 'optVoice', 'optMic']) { await tap(P, await center(P, `label:has(#${id})`)); await sleep(80); }
    const before = await W(P, () => OD.debug.getState().settings);
    check('persist: toggles flipped by touch', !before.sfx && !before.music && !before.voice && !before.mic, before);
    await tapEl(P, '#btnSettingsDone');
    await page.reload(); await instrument(P);
    const after = await W(P, () => OD.debug.getState().settings);
    check('persist: age / lang / name / volume / sfx / music / voice / mic survive reload',
      after.age === 6 && after.lang === 'vi' && after.name === 'Mai' && Math.abs(after.volume - before.volume) < 1e-9 && !after.sfx && !after.music && !after.voice && !after.mic, { before, after });
    check('persist: UI shows the saved language after reload', await W(P, () => document.documentElement.lang === 'vi'));
    await page.goto(srv.url + '?mute=1&age=3&lang=en&speed=2&seed=5'); await instrument(P);
    check('flags: ?lang=en applied for the session', await W(P, () => document.documentElement.lang === 'en'));
    await hold(P, '#btnParents', 2300);
    check('flags: settings shows age 3 from ?age=', await W(P, () => { const c = document.querySelector('#ageChips .chip.on'); return !!c && c.dataset.age === '3'; }));
    await tap(P, await center(P, 'label:has(#optSfx)')); await sleep(100);   // forces saveSettings
    await tapEl(P, '#btnSettingsDone');
    const raw = await W(P, () => JSON.parse(localStorage.getItem('od:settings')));
    check('flags: ?age= / ?lang= / ?speed= are not written to storage', raw && raw.age === 6 && raw.lang === 'vi' && raw.speed == null, raw);
    await page.goto(srv.url + '?mute=1'); await instrument(P);
    const s2 = await W(P, () => OD.debug.getState().settings);
    check('flags: after reload without flags the saved age 6 / vi come back', s2.age === 6 && s2.lang === 'vi' && s2.sfx === true, s2);
    const keys = await W(P, () => { const k = []; for (let i = 0; i < localStorage.length; i++) k.push(localStorage.key(i)); return k; });
    check('persist: storage keys all use the od: prefix', keys.length > 0 && keys.every(x => x.startsWith('od:')), keys);
    check('persist: no console errors', P.errors.length === 0, P.errors);
    await ctx.close();
  },
  async pick(check) {   // choice mode: wrong decoy / future speck (notYet) / right / done dot (already), by touch
    for (const [n0_, d, L, topic, age] of [['iphoneL', DEV.iphoneL, 'en', 'colors', 4], ['ipadP', DEV.ipadP, 'en', 'shapes', 5], ['iphoneP', DEV.iphoneP, 'vi', 'animals', 4], ['ipadL', DEV.ipadL, 'vi', 'colors', 3]]) {
      const n = `${n0_} ${L} ${topic}`;
      const P = await open(d, `mute=1&seed=5&age=${age}&lang=${L}`);
      await startTopic(P, topic, 0, 'w.round = 2;');
      let I = await info(P);
      check(`${n}: pick mode, target active + ${I.decoys.length} decoy(s) on the board`, I.mode === 'pick' && I.decoys.length >= 1 && I.dots[I.target].state === 'active' && I.decoys.every(id => I.dots[id].state === 'decoy'), I);
      const bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n}: prompt clean${L === 'vi' ? ' + Vietnamese' : ''}`, bub.length > 3 && !BAD_RE.test(bub) && (L !== 'vi' || VI_RE.test(bub)), bub);
      // wrong decoy → wrong (a mistake), the line names what was tapped then the goal
      let v0 = await vlen(P); await clearEv(P);
      const decoy = I.decoys[0];
      await tap(P, await dotPt(P, decoy)); await sleep(350);
      const we = await evs(P, 'wrong');
      check(`${n}: decoy tap → wrong {kind:dot} once, misses 1`, we.length === 1 && we[0].dot === decoy && await W(P, () => OD.debug.world.misses === 1), we);
      const names = await W(P, ({ g, t, L }) => [OD.I18N.dotPhrase(L, g), OD.I18N.dotPhrase(L, t)], { g: I.dots[decoy].label, t: I.dots[I.target].label, L });
      let lg = await vlog(P, v0);
      check(`${n}: wrong line names the tapped dot and the goal (${names.join(' → ')})`, lg.some(l => { const t = l.text.toLowerCase(); return names.every(x => t.includes(String(x).toLowerCase())); }) && lg.every(l => !BAD_RE.test(l.text)), lg);
      check(`${n}: the decoy stays, no line drawn`, await W(P, id => OD.debug.world.dots[id].state === 'decoy' && OD.debug.world.lines.length === 0, decoy));
      // a faint future speck → notYet, NOT a mistake
      const fut = await W(P, () => {
        const w = OD.debug.world, live = w.dots.filter(d => d.state === 'active' || d.state === 'decoy');
        const f = w.dots.find(d => d.state === 'future' && live.every(q => Math.hypot(q.x - d.x, q.y - d.y) > 80));
        return f ? f.id : null;
      });
      if (fut != null) {
        await sleep(300); await clearEv(P); v0 = await vlen(P);
        await tap(P, await dotPt(P, fut)); await sleep(350);
        const ny = await evs(P, 'notYet');
        check(`${n}: future speck → notYet, misses still 1`, ny.length === 1 && ny[0].dot === fut && await W(P, () => OD.debug.world.misses === 1), await W(P, () => window.__ev.map(e => e.type)));
        lg = await vlog(P, v0);
        check(`${n}: notYet line spoken, clean`, lg.length >= 1 && lg.every(l => !BAD_RE.test(l.text)), lg);
      } else check(`${n}: (no future speck far enough from the live dots)`, null);
      // the right dot → connect, a chalk line grows from the pen, the decoys puff away
      await clearEv(P);
      const pen0 = I.pen;
      await tap(P, await dotPt(P, I.target)); await sleep(500);
      const ce = await evs(P, 'connect');
      I = await info(P);
      check(`${n}: right dot → connect, pen moved, line drawn`, ce.length === 1 && ce[0].dot !== pen0 && I.pen === ce[0].dot && await W(P, () => OD.debug.world.lines.length === 1 && OD.debug.world.lines[0].t > 0.99), { ce, pen: I.pen });
      check(`${n}: the step's decoys puffed away (chalk dust)`, (await evs(P, 'dust')).some(e => e.kind === 'decoy') && await W(P, ids => ids.every(id => OD.debug.world.dots[id].state === 'gone'), we.length ? [decoy] : []));
      // a done dot → already, not a mistake
      if (await waitInteractive(P, 8000)) {
        await sleep(2600); await clearEv(P);
        const m0 = await W(P, () => OD.debug.world.misses);
        await tap(P, await dotPt(P, pen0)); await sleep(350);
        check(`${n}: done dot → already, not a mistake`, (await evs(P, 'already')).length === 1 && await W(P, m => OD.debug.world.misses === m, m0), await W(P, () => window.__ev.map(e => e.type)));
      }
      check(`${n}: round finishes by touch`, await playRoundByTouch(P));
      await until(P, () => OD.debug.world.phase === 'alive' || OD.debug.world.state !== 'round', null, 8000).catch(() => {});
      check(`${n}: close → reveal → alive`, (await evs(P, 'reveal')).length === 1 && (await evs(P, 'close')).length === 1, await W(P, () => window.__ev.map(e => e.type)));
      check(`${n}: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async seq(check) {   // in-order chapters: counting / letters; out of order = wrong, counted aloud
    for (const [n, d, age, L, topic] of [['ipadP', DEV.ipadP, 4, 'en', 'count'], ['iphoneL', DEV.iphoneL, 5, 'vi', 'count'], ['iphoneP', DEV.iphoneP, 5, 'en', 'letters']]) {
      const P = await open(d, `mute=1&seed=7&age=${age}&lang=${L}`);
      await startTopic(P, topic, 0, 'w.round = 2;');
      let I = await info(P);
      const outline = I.dots.filter(x => x.role === 'outline').sort((a, b) => a.order - b.order);
      check(`${n} ${topic}: seq mode, every dot labelled in order (${outline.map(x => x.label.value).join(' ')})`, I.mode === 'seq' && outline.length >= 3 && outline.every(x => x.label && (x.label.kind === 'number' || x.label.kind === 'letter')), outline.map(x => x.label));
      // out of order → wrong (ordering is the skill)
      const skip = outline[2];
      let v0 = await vlen(P); await clearEv(P);
      await tap(P, await dotPt(P, skip.id)); await sleep(350);
      const we = await evs(P, 'wrong');
      check(`${n} ${topic}: tapping ${skip.label.value} before ${outline[1].label.value} → wrong, misses 1`, we.length === 1 && await W(P, () => OD.debug.world.misses === 1), we);
      const wl = await vlog(P, v0);
      check(`${n} ${topic}: the wrong line is kind and clean`, wl.length >= 1 && wl.every(l => !BAD_RE.test(l.text)), wl);
      // then in order by touch, half tapped and half drawn
      v0 = await vlen(P); await clearEv(P);
      for (let k = 1; k < outline.length; k++) {
        const a = await dotPt(P, outline[k].id);
        if (k % 2) await tap(P, a); else { const pen = await W(P, () => OD.debug.penScreen()); await stroke(P, pen, a); }
        await sleep(300);
      }
      await sleep(600);
      const ce = await evs(P, 'connect');
      check(`${n} ${topic}: ${outline.length - 1} connects in order`, ce.length === outline.length - 1 && ce.every((e, i) => e.dot === outline[i + 1].id), ce.map(e => e.dot));
      const lg = await vlog(P, v0);
      if (topic === 'count') {
        const words = await W(P, ({ vals, L }) => vals.map(v => OD.I18N.sayCount(L, v)), { vals: outline.slice(1).map(x => x.label.value), L });
        // each count word is said, alone (the last one) or as the start of ONE line with the next prompt ("Three! … Now four!")
        check(`${n} count: counted aloud (${words.join(' ')})`, words.every(w => lg.some(l => l.text === w || l.text.startsWith(w + ' … '))), { words, lg: lg.map(l => l.text) });
      } else check(`${n} letters: every connect named, clean`, lg.length >= outline.length - 1 && lg.every(l => !BAD_RE.test(l.text)), lg.map(l => l.text));
      await until(P, () => window.__ev.some(e => e.type === 'reveal'), null, 6000).catch(() => {});
      check(`${n} ${topic}: the closing line → reveal names the picture`, (await evs(P, 'reveal')).length === 1);
      check(`${n} ${topic}: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async drag(check) {   // draw-to-connect with a real finger: connect, wrong by drawing, release on nothing (cancel), lift on pen
    for (const [n, d, topic] of [['iphoneP', DEV.iphoneP, 'colors'], ['ipadL', DEV.ipadL, 'count'], ['iphoneL', DEV.iphoneL, 'animals']]) {
      const P = await open(d, 'mute=1&seed=19&age=4');
      await startTopic(P, topic, 0, 'w.round = 1;');
      // 1. a drawing that ends on nothing → dragCancel, not a mistake, the line retracts, said once per round
      const pen = await W(P, () => OD.debug.penScreen());
      const empty = await emptyBoardPt(P);
      let v0 = await vlen(P); await clearEv(P);
      await stroke(P, pen, empty, { lift: false });
      const mid = await W(P, () => ({ drag: !!OD.debug.world.drag, chalk: OD.debug.world.chalk.state }));
      check(`${n} ${topic}: finger down on the pen + move → a live line (w.drag), chalk follows the finger`, mid.drag && mid.chalk === 'drag', mid);
      await touch(P, 'touchEnd'); await sleep(120);
      const r1 = await W(P, () => ({ drag: !!OD.debug.world.drag, retract: !!OD.debug.world.retract, misses: OD.debug.world.misses }));
      check(`${n} ${topic}: release on the empty board → dragCancel, line retracts, no miss`, (await evs(P, 'dragCancel')).length === 1 && !r1.drag && r1.misses === 0 && (await evs(P, 'connect')).length === 0, { r1, ev: await W(P, () => window.__ev.map(e => e.type)) });
      let lg = await vlog(P, v0);
      check(`${n} ${topic}: dragCancel line spoken once`, lg.length === 1 && !BAD_RE.test(lg[0].text), lg);
      await sleep(400); v0 = await vlen(P); await clearEv(P);
      await stroke(P, await W(P, () => OD.debug.penScreen()), empty); await sleep(200);
      const dcLines = await W(P, () => [].concat(OD.I18N.raw('en', 'dragCancel') || [], OD.I18N.raw('vi', 'dragCancel') || []));
      check(`${n} ${topic}: a second cancel in the round says no dragCancel line (the 2-miss hint may speak)`, (await evs(P, 'dragCancel')).length === 1 && !(await vlog(P, v0)).some(l => dcLines.includes(l.text)), { lines: await vlog(P, v0), dcLines });
      // 2. a drawing from the pen dot to the right dot → connect byDrag
      await sleep(200); await clearEv(P);
      const a = await answerPt(P);
      await stroke(P, await W(P, () => OD.debug.penScreen()), a); await sleep(400);
      const ce = await evs(P, 'connect');
      check(`${n} ${topic}: drawn line to the right dot → connect byDrag`, ce.length >= 1 && ce[0].byDrag === true && ce[0].dot === a.dot, ce);
      check(`${n} ${topic}: the drawn line is in w.lines (kind drag)`, await W(P, () => OD.debug.world.lines.some(l => l.kind === 'drag')));
      // 3. a drawing that ends on a wrong dot → wrong (pick: a decoy; seq: another number)
      await waitInteractive(P, 8000);
      const wrongId = await W(P, () => { const w = OD.debug.world, s = w.stepInfo; if (s.decoys.length) return s.decoys[0]; const o = w.dots.find(x => x.state === 'active' && x.id !== s.target); return o ? o.id : null; });
      if (wrongId != null) {
        await sleep(1700); await clearEv(P);
        const m0 = await W(P, () => OD.debug.world.misses);
        // aim at the wrong dot's centre from the pen (the world forgives grazing; the centre is a real "enter")
        await stroke(P, await W(P, () => OD.debug.penScreen()), await dotPt(P, wrongId), { steps: 18 }); await sleep(300);
        const wr = await evs(P, 'wrong');
        check(`${n} ${topic}: drawing onto a wrong dot → wrong, byDrag, line retracts`, wr.length === 1 && wr[0].byDrag === true && await W(P, m => OD.debug.world.misses === m + 1 && !OD.debug.world.drag, m0), await W(P, () => window.__ev.map(e => e.type)));
      } else check(`${n} ${topic}: (no wrong dot to draw onto)`, null);
      check(`${n} ${topic}: the rest of the round by drawing`, await playRoundByTouch(P, 40, true));
      check(`${n} ${topic}: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async help(check) {
    const P = await open(DEV.iphoneP, 'mute=1&seed=9&age=4');
    await startTopic(P, 'colors', 0, 'w.round = 1;');
    const I = await info(P);
    await clearEv(P); let n0 = await vlen(P);
    await tap(P, await dotPt(P, I.decoys[0])); await sleep(300);
    check('hint: none after 1 miss', (await evs(P, 'hint')).length === 0);
    await tap(P, await dotPt(P, I.decoys[1] != null ? I.decoys[1] : I.decoys[0])); await sleep(400);
    const h = await evs(P, 'hint');
    check('hint: after 2 misses → hint on the right dot', h.length === 1 && h[0].target === 'dot' && h[0].dot === I.target, h);
    const g = await W(P, id => ({ glow: OD.debug.world.dots[id].glow, hand: !!OD.debug.world.hintHand }), I.target);
    check('hint: the right dot glows + ghost hand shown', g.glow > 0.2 && g.hand, g);
    check('hint: hint voice line spoken', (await vlog(P, n0)).length >= 2);
    await sleep(3200);
    await clearEv(P); n0 = await vlen(P);
    await W(P, () => OD.debug.setSpeed(6));
    await until(P, () => window.__ev.some(e => e.type === 'idle'), null, 15000).catch(() => {});
    await W(P, () => OD.debug.setSpeed(1));
    check('idle: nudge event after ~12 s without a touch', (await evs(P, 'idle')).length >= 1);
    const bub = await W(P, () => document.getElementById('bubbleText').textContent);
    check('idle: nudge says the prompt again', (await vlog(P, n0)).some(l => l.text.includes(bub)), { bub, lg: await vlog(P, n0) });
    await sleep(3300);
    await clearEv(P); n0 = await vlen(P);
    const nb = await W(P, () => OD.debug.cocoScreen());
    await tap(P, { x: nb.x, y: nb.y }); await sleep(300);   // cocoScreen = centre + size
    check('Coco tap → pokeCoco', (await evs(P, 'pokeCoco')).length === 1);
    check('Coco tap → the prompt is spoken again', (await vlog(P, n0)).some(l => l.text === bub));
    check('help: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  },
  async talk(check) {
    for (const [n, d, L] of [['iphoneL', DEV.iphoneL, 'en'], ['ipadP', DEV.ipadP, 'vi'], ['iphoneP', DEV.iphoneP, 'en']]) {
      const P = await open(d, `mute=1&seed=8&age=4&lang=${L}`);
      await startTopic(P, 'colors');
      for (const right of [true, false]) {
        const s0 = await W(P, () => OD.debug.world.stars);
        await W(P, () => OD.debug.world._startTalk());
        await until(P, () => OD.debug.mode === 'talk');
        await sleep(400);
        const b = await W(P, r => {
          const w = OD.debug.world, btn = [...document.querySelectorAll('#talkChoices button')];
          const t = btn.find(x => r ? x.dataset.id === String(w.talk.answer) : x.dataset.id !== String(w.talk.answer));
          const q = t.getBoundingClientRect(), vis = btn.every(x => { const g = x.getBoundingClientRect(); return g.top >= 0 && g.bottom <= innerHeight && g.left >= 0 && g.right <= innerWidth && g.width >= 60 && g.height >= 60; });
          return { p: { x: q.x + q.width / 2, y: q.y + q.height / 2 }, vis, n: btn.length, el: document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2).closest('button') === t, q: document.getElementById('talkQ').textContent };
        }, right);
        check(`${n} talk: every choice on screen, ≥ 60 px and tappable (${b.n})`, b.vis && b.el, b);
        check(`${n} talk: question text clean${L === 'vi' ? ' + Vietnamese' : ''}`, !BAD_RE.test(b.q) && (L !== 'vi' || VI_RE.test(b.q)), b.q);
        await clearEv(P);
        const n0 = await vlen(P);
        await tap(P, b.p); await sleep(400);
        const r = await evs(P, 'talkResult');
        check(`${n} talk: tap ${right ? 'right' : 'wrong'} answer → talkResult correct=${right}`, r.length === 1 && r[0].correct === right && !r[0].auto, r);
        await tap(P, b.p); await sleep(200);
        check(`${n} talk: a second tap does not answer twice`, (await evs(P, 'talkResult')).length === 1);
        const lg = await vlog(P, n0);
        check(`${n} talk: ${right ? 'praise' : 'kind'} line spoken, clean`, lg.length >= 1 && lg.every(l => !BAD_RE.test(l.text)), lg);
        await sleep(2400);
        const s1 = await W(P, () => OD.debug.world.stars);
        check(`${n} talk: stars ${right ? '+1' : 'unchanged'} (${s0} → ${s1})`, s1 === s0 + (right ? 1 : 0));
        check(`${n} talk: leaves Talk time`, await W(P, () => OD.debug.mode === 'play' && OD.debug.world.state !== 'talk'));
      }
      check(`${n} talk: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async pause(check) {
    const P = await open(DEV.iphoneL, 'mute=1&seed=9&age=4');
    await startTopic(P, 'colors', 0, 'w.round = 1;');
    await tapEl(P, '#btnPause'); await sleep(300);
    check('pause: ⏸ tap pauses', await W(P, () => OD.debug.mode === 'paused'));
    const t0 = await W(P, () => OD.debug.world.time); await sleep(500);
    check('pause: world frozen', await W(P, t => OD.debug.world.time === t, t0));
    await clearEv(P);
    // a dot point that is not under a pause-menu button (stay ≥ 40 px away: Chromium's touch adjustment snaps onto buttons)
    const ap = await W(P, () => {
      const btns = [...document.querySelectorAll('#scrPause button')].map(b => b.getBoundingClientRect());
      const far = s => btns.every(r => s.x < r.left - 40 || s.x > r.right + 40 || s.y < r.top - 40 || s.y > r.bottom + 40);
      const cands = OD.debug.world.dots.filter(d => d.state !== 'gone').map(d => OD.debug.dotScreen(d.id)).concat([{ x: 24, y: innerHeight / 2 }, { x: innerWidth - 24, y: innerHeight * 0.6 }]);
      for (const s of cands) { const e = document.elementFromPoint(s.x, s.y); if (e && !e.closest('button') && far(s)) return { p: s, el: e.id || e.className }; }
      return null;
    });
    if (ap) { await tap(P, ap.p); await sleep(200); }
    check('pause: a tap on the pause screen (off the buttons) does not connect / unpause', !!ap && (await evs(P, 'connect')).length === 0 && (await evs(P, 'wrong')).length === 0 && await W(P, () => OD.debug.mode === 'paused'), ap);
    await tapEl(P, '#btnResume'); await sleep(300);
    check('pause: resume → play', await W(P, () => OD.debug.mode === 'play'));
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(200);
    check('visibility: hidden → paused', await W(P, () => OD.debug.mode === 'paused'));
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(200);
    check('visibility: back → stays paused until Resume', await W(P, () => OD.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(300);
    const a = await answerPt(P); await clearEv(P); if (a) await tap(P, a); await sleep(500);
    check('visibility: play continues after resume (a real tap connects)', (await evs(P, 'connect')).length === 1);
    await waitInteractive(P, 8000).catch(() => {});
    await W(P, () => OD.debug.world._startTalk()); await until(P, () => OD.debug.mode === 'talk');
    check('pause: the ⏸ button is reachable during Talk time', await W(P, () => { const b = document.getElementById('btnPause'), r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && !!e && !!e.closest('#btnPause'); }));
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(150);
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    check('pause: Talk time pauses on hide', await W(P, () => OD.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(300);
    check('pause: resume returns to Talk time with the choices', await W(P, () => OD.debug.mode === 'talk' && !document.getElementById('scrTalk').classList.contains('hidden')));
    check('pause: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  },
  async rotate(check) {
    const pairs = [['iphone', DEV.iphoneP, DEV.iphoneL], ['ipad', DEV.ipadL, DEV.ipadP]];
    for (const [n, d1, d2] of pairs) {
      const P = await open(d1, 'mute=1&seed=11&age=4');
      await startTopic(P, 'count', 0, 'w.round = 1;');
      // rotate mid-drawing: the finger is down with a live line when the screen turns
      const pen = await W(P, () => OD.debug.penScreen()), empty = await emptyBoardPt(P);
      await clearEv(P);
      await stroke(P, pen, { x: (pen.x + empty.x) / 2, y: (pen.y + empty.y) / 2 }, { lift: false });
      const was = await W(P, () => !!OD.debug.world.drag);
      await P.page.setViewportSize(d2.viewport); await sleep(700);
      await touch(P, 'touchEnd'); await sleep(200);
      let st = await W(P, () => ({ W: OD.debug.world.layout.W, H: OD.debug.world.layout.H, drag: !!OD.debug.world.drag, misses: OD.debug.world.misses, ev: window.__ev.map(e => e.type) }));
      check(`${n} rotate mid-drag: layout re-flows, the live line is cancelled, nothing connected, no miss`, was && (st.W > st.H) === (d2.viewport.width > d2.viewport.height) && !st.drag && st.misses === 0 && !st.ev.includes('connect') && !st.ev.includes('wrong'), st);
      await waitInteractive(P, 8000);
      let r = await probeAll(P);
      check(`${n} rotate: every live dot still tappable, board inside the screen`, r.bad.length === 0 && r.canvasIn, { bad: r.bad.slice(0, 3), C: r.C });
      const dom = await W(P, () => { const bad = []; for (const id of ['hud', 'bubble', 'btnPause']) { const e = document.getElementById(id); if (e.classList.contains('hidden')) continue; const g = e.getBoundingClientRect(); if (g.width && (g.left < -1 || g.top < -1 || g.right > innerWidth + 1 || g.bottom > innerHeight + 1)) bad.push({ id, g: [g.left, g.top, g.right, g.bottom] }); } const c = document.getElementById('game').getBoundingClientRect(); return { bad, canvas: [c.left, c.top, c.right, c.bottom], vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }; });
      check(`${n} rotate: HUD / bubble / canvas inside the screen, no page scroll`, dom.bad.length === 0 && dom.canvas[0] >= -1 && dom.canvas[2] <= dom.vw + 1 && dom.sw <= dom.vw && dom.sh <= dom.vh, dom);
      // rotate back while a tapped line is still growing
      const b = await answerPt(P);
      if (b) {
        await clearEv(P);
        await tap(P, b, 30);
        await P.page.setViewportSize(d1.viewport); await sleep(900);
        st = await W(P, id => ({ pen: OD.debug.world.pen, lines: OD.debug.world.lines.map(l => l.t) }), b.dot);
        check(`${n} rotate mid-line: the line completes, the pen moved`, st.pen === b.dot && st.lines.every(t => t > 0.99), st);
      }
      check(`${n} rotate: the round still finishes by touch`, await playRoundByTouch(P));
      await until(P, () => window.__ev.some(e => e.type === 'roundDone'), null, 15000).catch(() => {});
      check(`${n} rotate: roundDone reached`, (await evs(P, 'roundDone')).length >= 1);
      check(`${n} rotate: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async surprise(check) {
    for (const [n, d] of Object.entries(DEV)) {
      for (const kind of ['pigeon', 'ladybug']) {
        const P = await open(d, 'mute=1&seed=14&age=4');
        await startTopic(P, 'animals', 0, `w.cfg.surpriseTypes = ['${kind}']; w._surpriseOff = 0; w._surpriseRound = 1; w.round = 1;`);
        const got = await W(P, () => OD.debug.world.surprise);
        check(`${n} ${kind}: the round's surprise is ${kind}`, got === kind, got);
        const fn = kind === 'pigeon' ? 'pigeonScreen' : 'bugScreen';
        await until(P, f => !!OD.debug[f](), fn, 20000).catch(() => {});
        await sleep(200);
        const p = await W(P, f => OD.debug[f](), fn);
        if (!p && kind === 'pigeon' && await W(P, () => { const w = OD.debug.world; return w._owlPerchU(1) == null && w._owlPerchU(-1) == null; })) {
          // by design the owl only comes where it can perch without crossing a star / Coco / the bubble / HUD (normal play
          // then swaps the surprise to the squirrel; this test forced the owl alone)
          check(`${n} ${kind}: no safe perch on this layout → the owl stays away (never flies through the stars)`, true); await P.ctx.close(); continue;
        }
        if (!p) { check(`${n} ${kind}: appears and is tappable`, false, got); await P.ctx.close(); continue; }
        const pr = await W(P, ({ src, p }) => eval(src)(p), { src: PROBE, p });
        check(`${n} ${kind}: tap point on screen and hits the canvas`, pr.ok, pr);
        const s0 = await W(P, () => ({ stars: OD.debug.world.stars, misses: OD.debug.world.misses, hud: document.getElementById('hudStars').textContent }));
        await clearEv(P);
        // aim a little below the centre: on phones the ladybug's rail runs right under the speech bubble, and Chromium's
        // touch adjustment snaps a finger that close onto the bubble (a tap there repeats the prompt)
        const live = (await W(P, f => OD.debug[f](), fn)) || p;
        await tap(P, { x: live.x, y: live.y + (kind === 'ladybug' ? live.r * 0.45 : 0) }); await sleep(400);
        const tapEv = kind === 'pigeon' ? 'pigeonTap' : 'bugTap';
        check(`${n} ${kind}: real tap → ${tapEv}`, (await evs(P, tapEv)).length === 1, await W(P, () => window.__ev.map(e => e.type)));
        if (kind === 'ladybug') {
          await sleep(300);
          check(`${n} ladybug: it opens its wings and flies a loop`, await W(P, () => { const b = OD.debug.world.bug; return !!b && (b.state === 'fly' || b.state === 'land'); }));
        }
        const s1 = await W(P, () => ({ stars: OD.debug.world.stars, misses: OD.debug.world.misses, hud: document.getElementById('hudStars').textContent }));
        check(`${n} ${kind}: no score / miss change`, JSON.stringify(s0) === JSON.stringify(s1) && (await evs(P, 'wrong')).length === 0, { s0, s1 });
        check(`${n} ${kind}: no console errors`, P.errors.length === 0, P.errors);
        await P.ctx.close();
      }
    }
  },
  async audio(check) {
    const ctx = await newCtx(DEV.iphoneP); const page = await ctx.newPage(); const P = await attach(ctx, page);
    await page.goto(srv.url + '?seed=12&age=4'); await instrument(P);
    await tapEl(P, '#btnPlay'); await sleep(500);
    const ch = await W(P, () => { const A = OD.debug.audio(); return { ctx: !!A.ctx, state: A.ctx && A.ctx.state, master: !!A.master, user: !!A.user, sfx: !!A.sfx, music: !!A.music, gain: A.user && A.user.gain.value, vol: A.volume }; });
    check('audio: chain sfx/music → master → compressor → user volume', ch.ctx && ch.master && ch.user && ch.sfx && ch.music, ch);
    // every sound the game uses plays without throwing
    const bad = await W(P, () => { const A = OD.debug.audio(), out = []; for (const s of ['tik', 'scratch', 'connect', 'count', 'boing', 'notYet', 'soft', 'pat', 'hint', 'close', 'reveal', 'wipe', 'dust', 'alive', 'hop', 'pigeon', 'coo', 'buzz', 'wheee', 'chime', 'star', 'level', 'fanfare', 'chapter', 'click', 'talkRight', 'listen', 'pop']) { try { A.play(s, { n: 3, T: 0.3, kind: 'drive' }); } catch (e) { out.push(s + ': ' + e.message); } } return out; });
    check('audio: every game sound synthesizes without an error', bad.length === 0, bad);
    await tapEl(P, '#btnPause'); await sleep(200);
    await tapEl(P, '#btnVolDown'); await sleep(100); await tapEl(P, '#btnVolDown'); await sleep(400);
    const v = await W(P, () => ({ txt: document.getElementById('volLevel').textContent, vol: OD.debug.audio().volume, gain: OD.debug.audio().user.gain.value }));
    check('audio: − − → 80 % and the user gain follows (×1.6)', v.txt === '80%' && Math.abs(v.vol - 0.8) < 1e-6 && Math.abs(v.gain - 1.28) < 0.05, v);
    await page.reload(); await instrument(P);
    const v2 = await W(P, () => ({ vol: OD.debug.getState().settings.volume, a: OD.debug.audio().volume }));
    check('audio: volume persists across reload', Math.abs(v2.vol - 0.8) < 1e-6 && Math.abs(v2.a - 0.8) < 1e-6, v2);
    await tapEl(P, '#btnPlay'); await sleep(300); await tapEl(P, '#btnPause'); await sleep(200);
    check('audio: pause menu shows the saved volume', await W(P, () => document.getElementById('volLevel').textContent === '80%'));
    check('audio: no console errors', P.errors.length === 0, P.errors);
    await ctx.close();
  },
  async bots(check) {
    const jobs = [];
    for (const lang of ['en', 'vi']) for (const age of [3, 4, 5, 6, 7]) jobs.push({ lang, age });
    const devs = [DEV.iphoneL, DEV.iphoneP, DEV.ipadL, DEV.ipadP];
    let k = 0;
    const run = async (j, idx) => {
      const P = await open(devs[idx % 4], `mute=1&seed=${30 + j.age}&age=${j.age}&lang=${j.lang}&speed=8&bot=1&autostart=1`);
      const t0 = Date.now();
      let ok = true, inf = null;
      try { await P.page.waitForFunction(() => OD.debug.mode === 'done', null, { timeout: 300000, polling: 250 }); }
      catch (e) { ok = false; inf = await W(P, () => OD.debug.getState()); }
      await sleep(1500);
      const r = await W(P, () => {
        const sd = window.__ev.filter(e => e.type === 'sessionDone')[0];
        const lines = OD.debug.voiceLog.map(x => x.text);
        return { sd: sd && sd.stars, world: OD.debug.world.stars, hud: +document.getElementById('hudStars').textContent, done: +document.getElementById('doneStars').textContent,
          drops: window.__drops, stats: OD.debug.stats, wrongLang: OD.debug.voiceLog.filter(x => x.lang !== new URLSearchParams(location.search).get('lang')).length,
          badLines: lines.filter(t => !t.trim() || /[{}]|undefined|NaN|\bnull\b/.test(t)).slice(0, 3), vi: lines.filter(t => /[ạàáảãđươ]/i.test(t)).length, lines: lines.length,
          doneVis: !document.getElementById('scrDone').classList.contains('hidden'), doneTitle: document.getElementById('doneTitle').textContent, gallery: OD.render.gallery.length };
      });
      const tag = `bot ${j.lang} age ${j.age}`;
      check(`${tag}: reaches the done screen (${((Date.now() - t0) / 1000).toFixed(0)} s, ${r.stats.rounds} rounds, ${r.stats.talks} talks, ${r.stats.drags} drawings)`, ok && r.doneVis && !BAD_RE.test(r.doneTitle), inf || r.doneTitle);
      check(`${tag}: stars only go up`, r.drops.length === 0, r.drops.slice(0, 3));
      check(`${tag}: sessionDone stars = world = HUD = done panel (${r.sd})`, r.sd === r.world && r.hud === r.sd && r.done === r.sd, r);
      check(`${tag}: every picture joined the parade (${r.gallery} / ${r.stats.pictures})`, r.gallery === Math.min(16, r.stats.pictures) && r.gallery > 0, r);
      check(`${tag}: voice lines clean, in ${j.lang}`, r.badLines.length === 0 && r.wrongLang === 0 && (j.lang === 'vi' ? r.vi > r.lines * 0.5 : r.vi === 0), r);
      check(`${tag}: no console / page errors`, P.errors.length === 0, P.errors.slice(0, 3));
      await P.ctx.close();
    };
    const q = jobs.slice();
    await Promise.all(Array.from({ length: 3 }, async () => { while (q.length) { const j = q.shift(); await run(j, k++); } }));
  }
};
(async () => {
  srv = await serve(); browser = await chromium.launch();
  for (const n of Object.keys(G)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const log = [];
    // ok === null: informational note (not counted)
    const check = (name, ok, inf) => { if (ok === null) { log.push('NOTE ' + name + (inf == null ? '' : '  -- ' + JSON.stringify(inf).slice(0, 300))); return; } results.push({ group: n, name, ok: !!ok, info: ok ? '' : inf }); log.push((ok ? 'PASS ' : 'FAIL ') + name + (ok || inf == null ? '' : '  -- ' + JSON.stringify(inf).slice(0, 500))); };
    const t0 = Date.now();
    try { await G[n](check); } catch (e) { check(`${n}: group crashed`, false, String(e && e.stack || e).slice(0, 600)); }
    console.log(`[${n}] ${((Date.now() - t0) / 1000).toFixed(0)} s\n  ` + log.join('\n  '));
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  const fails = results.filter(r => !r.ok);
  console.log(`\n${results.length - fails.length}/${results.length} checks passed` + (fails.length ? `, ${fails.length} FAILED` : ''));
  process.exit(fails.length ? 1 : 0);
})();
