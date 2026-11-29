// Functional QA suite for Kiki Paints the City — REAL touch input (CDP Input.dispatchTouchEvent) on isMobile / hasTouch
// contexts: iPhone 393×852 @3 (portrait + landscape), iPad 820×1180 @2 (portrait + landscape). Report-only: never edits game/.
// KC.debug is used only to READ state, to jump to a chapter topic, or to force a surprise; every child action is a touch.
//   node tests/e2e/functional.js                 (all groups)
//   node tests/e2e/functional.js colors talk     (some groups)
// Groups: boot layout lang gate persist colors blob parts pickTap count help talk pause rotate surprise pigeonsteal audio bots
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
  await P.page.waitForFunction(() => window.KC && KC.debug && (KC.debug.mode === 'title' || KC.debug.mode === 'play'), null, { timeout: 20000 });
  await P.page.evaluate(() => {
    const w = KC.debug.world; window.__ev = [];
    const o = w.drainEvents.bind(w);
    w.drainEvents = function () { const e = o(); for (const x of e) window.__ev.push(Object.assign({ t: performance.now() }, x, { talk: undefined, gallery: undefined, cb: undefined })); return e; };
    window.__drops = []; let prevH = 0, prevW = 0, sess = KC.debug.stats.sessions;
    setInterval(() => {
      const m = KC.debug.mode, s = KC.debug.stats.sessions;
      if (s !== sess || m === 'title') { sess = s; prevH = 0; prevW = 0; return; }
      const h = +document.getElementById('hudStars').textContent || 0, ws = KC.debug.world.stars || 0;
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
const vlog = (P, from = 0) => P.page.evaluate(f => KC.debug.voiceLog.slice(f).map(x => ({ lang: x.lang, text: x.text })), from);
const vlen = P => P.page.evaluate(() => KC.debug.voiceLog.length);
const W = (P, fn, arg) => P.page.evaluate(fn, arg);
async function startTopic(P, topic, lvl = 0, setup) {
  await P.page.evaluate(({ topic, lvl, setup }) => {
    KC.debug.startGame(); const w = KC.debug.world;
    if (setup) (new Function('w', setup))(w);
    w.levels[lvl] = topic; w.startLevel(lvl);
    if (setup) (new Function('w', setup))(w);
    KC.debug.setSpeed(5);
  }, { topic, lvl, setup: setup || null });
  await until(P, () => KC.debug.world.interactive);
  await P.page.evaluate(() => KC.debug.setSpeed(1));
  await sleep(200);
}
const waitInteractive = (P, t = 15000) => until(P, () => KC.debug.world.interactive, null, t).then(() => true, () => false);
const answerPt = P => W(P, () => { const a = KC.debug.answer(); if (!a) return null; return a.shell ? { kind: 'shell', id: a.shell, p: KC.debug.shellScreen(a.shell) } : { kind: 'part', id: a.part, p: KC.debug.partScreen(a.part) }; });
const partPt = (P, id) => W(P, x => KC.debug.partScreen(x), id);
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
    const probe = eval(src), w = KC.debug.world, bad = [];
    for (const s of w.shells) { const p = KC.debug.shellScreen(s.color), r = probe(p); if (!r.ok) bad.push({ shell: s.color, p, r }); }
    for (const pt of w.parts) { const p = KC.debug.partScreen(pt.id), r = probe(p); if (!r.ok) bad.push({ part: pt.id, p, r }); }
    const n = KC.debug.kikiScreen(), rn = probe(n);
    // the board (canvas frame) itself must be inside the logical screen
    const L = w.layout, C = L.canvas, cin = C.x >= 0 && C.y >= 0 && C.x + C.w <= L.W + 0.5 && C.y + C.h <= L.H + 0.5;
    return { bad, n: w.shells.length + w.parts.length, kiki: rn, canvasIn: cin, C };
  }, PROBE);
}
async function playRoundByTouch(P, maxTaps = 40) {
  for (let i = 0; i < maxTaps; i++) {
    const st = await W(P, () => ({ s: KC.debug.world.state, ph: KC.debug.world.phase }));
    if (st.s !== 'round' || st.ph === 'alive' || st.ph === 'finish') return true;
    const a = await answerPt(P);
    if (a && a.p) await tap(P, a.p);
    await sleep(a ? 450 : 200);
  }
  return false;
}
// a colours round with ≥ 2 dotted parts and (wanted) an undotted part: tries rounds / seeds until one fits
async function colorsRound(P, needUndotted) {
  for (let k = 0; k < 8; k++) {
    await startTopic(P, 'colors', 0, `w.round = ${k % 3}; w.cfg.surpriseTypes = [];`);
    const ok = await W(P, () => { const w = KC.debug.world, s = w.stepInfo; return { dotted: w.parts.filter(p => p.dot).length, undotted: w.parts.filter(p => !p.dot).length, mode: s.mode }; });
    if (ok.mode === 'matchDot' && ok.dotted >= 2 && (!needUndotted || ok.undotted >= 1)) return ok;
  }
  return null;
}
// start sampling a part's |wob| / |dotJig| BEFORE the tap (the spring peaks ≈ 50 ms after the kick); read it with readWob
const sampleWob = (P, id, ms = 3000) => W(P, ({ id, ms }) => {   // sampled on every world sub-step (frame timing independent)
  const w = KC.debug.world, p = w.st[id], o = { wob: 0, jig: 0, done: false }, t0 = w.time; window.__wob = o;
  const orig = w._stepParts;
  w._stepParts = function (h) { const r = orig.call(this, h); o.wob = Math.max(o.wob, Math.abs(p.wob || 0)); o.jig = Math.max(o.jig, Math.abs(p.dotJig || 0)); if (this.time - t0 > ms / 1000) { o.done = true; this._stepParts = orig; } return r; };
}, { id, ms });
const readWob = async P => { await until(P, () => window.__wob.done, null, 5000).catch(() => {}); return W(P, () => window.__wob); };

const G = {
  async boot(check) {
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'seed=2&age=4');   // not muted: the real boot
      const s = await W(P, () => { const r = document.getElementById('btnPlay').getBoundingClientRect(); return { play: [r.width, r.height], title: document.title, missing: (KC.Assets && KC.Assets.missing) || [], mode: KC.debug.mode, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, titleVis: !document.getElementById('scrTitle').classList.contains('hidden'), loading: !document.getElementById('loading').classList.contains('hidden') }; });
      check(`${n} boot: title screen shown, loader gone`, s.mode === 'title' && s.titleVis && !s.loading, s);
      check(`${n} boot: document title / logo name Kiki`, /Kiki/.test(s.title) && /Kiki/.test(s.logo), s);
      check(`${n} boot: Play button ≥ 100 px`, s.play[0] >= 100 && s.play[1] >= 100, s.play);
      check(`${n} boot: every asset loads`, s.missing.length === 0, s.missing);
      await tapEl(P, '#btnPlay');
      const ok = await until(P, () => KC.debug.mode === 'play', null, 8000).then(() => true, () => false);
      check(`${n} boot: real tap on Play starts the game`, ok);
      await waitInteractive(P);
      check(`${n} boot: zero console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async layout(check) {
    const sets = [['4', ['colors', 'shapes', 'size', 'animals', 'count']], ['7', ['letters', 'lower', 'initial', 'add', 'sub', 'oddeven']], ['5', ['shapes']]];
    for (const [n, d] of Object.entries(DEV)) {
      for (const [age, topics] of sets) {
        const P = await open(d, `mute=1&seed=21&age=${age}`);
        for (const t of topics) {
          for (const lvl of [0, 1]) {
            await startTopic(P, t, 0, lvl ? 'w.round = 2;' : null);
            await sleep(250);
            const r = await probeAll(P);
            check(`${n} age ${age} ${t} r${lvl}: every can + part tap point on screen, clear of HUD/bubble, hits canvas (${r.n})`, r.bad.length === 0 && r.canvasIn, { bad: r.bad.slice(0, 3), C: r.C });
            check(`${n} age ${age} ${t} r${lvl}: Kiki tap point hits canvas`, r.kiki.ok, r.kiki);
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
    check('lang: VI logo says "Koala Kiki"', /Koala Kiki/.test(vi.logo), vi.logo);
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
    const sv = await W(P, () => ({ mode: KC.debug.mode, vis: [...document.querySelectorAll('.screen')].filter(e => !e.classList.contains('hidden')).map(e => e.id) }));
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
      check(`${n} gate: a short tap on ⚙ does not open settings`, await closed());
      const held = await hold(P, '#btnParents', 1000);
      check(`${n} gate: a 1 s hold (page saw ${Math.round(held)} ms) does not open settings`, held >= 1900 || await closed(), held);
      await hold(P, '#btnParents', 2300);
      check(`${n} gate: a 2 s hold opens settings`, !(await closed()));
      check(`${n} gate: still on the title (game not started)`, await W(P, () => KC.debug.mode === 'title'));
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
    let vol = await W(P, () => KC.debug.getState().settings.volume);
    check('persist: a tap on the volume slider changes the volume', vol < 0.9, vol);
    if (!(vol < 0.9)) { await page.fill('#optVolume', '30'); await W(P, () => document.getElementById('optVolume').dispatchEvent(new Event('input'))); }
    for (const id of ['optSfx', 'optMusic', 'optVoice', 'optMic']) { await tap(P, await center(P, `label:has(#${id})`)); await sleep(80); }
    const before = await W(P, () => KC.debug.getState().settings);
    check('persist: toggles flipped by touch', !before.sfx && !before.music && !before.voice && !before.mic, before);
    await tapEl(P, '#btnSettingsDone');
    await page.reload(); await instrument(P);
    const after = await W(P, () => KC.debug.getState().settings);
    check('persist: age / lang / name / volume / sfx / music / voice / mic survive reload',
      after.age === 6 && after.lang === 'vi' && after.name === 'Mai' && Math.abs(after.volume - before.volume) < 1e-9 && !after.sfx && !after.music && !after.voice && !after.mic, { before, after });
    check('persist: UI shows the saved language after reload', await W(P, () => document.documentElement.lang === 'vi'));
    await page.goto(srv.url + '?mute=1&age=3&lang=en&speed=2&seed=5'); await instrument(P);
    check('flags: ?lang=en applied for the session', await W(P, () => document.documentElement.lang === 'en'));
    await hold(P, '#btnParents', 2300);
    check('flags: settings shows age 3 from ?age=', await W(P, () => { const c = document.querySelector('#ageChips .chip.on'); return !!c && c.dataset.age === '3'; }));
    await tap(P, await center(P, 'label:has(#optSfx)')); await sleep(100);   // forces saveSettings
    await tapEl(P, '#btnSettingsDone');
    const raw = await W(P, () => JSON.parse(localStorage.getItem('kc:settings')));
    check('flags: ?age= / ?lang= are not written to storage', raw && raw.age === 6 && raw.lang === 'vi' && raw.speed == null, raw);
    await page.goto(srv.url + '?mute=1'); await instrument(P);
    const s2 = await W(P, () => KC.debug.getState().settings);
    check('flags: after reload without flags the saved age 6 / vi come back', s2.age === 6 && s2.lang === 'vi' && s2.sfx === true, s2);
    const keys = await W(P, () => { const k = []; for (let i = 0; i < localStorage.length; i++) k.push(localStorage.key(i)); return k; });
    check('persist: storage keys all use the kc: prefix', keys.length > 0 && keys.every(x => x.startsWith('kc:')), keys);
    check('persist: no console errors', P.errors.length === 0, P.errors);
    await ctx.close();
  },
  async colors(check) {   // matchDot: correct / wrong dot / undotted / painted, by touch
    for (const [n0_, d, L] of [['iphoneL', DEV.iphoneL, 'en'], ['ipadP', DEV.ipadP, 'en'], ['iphoneP', DEV.iphoneP, 'vi'], ['ipadL', DEV.ipadL, 'vi']]) {
      const n = n0_ + ' ' + L;
      const P = await open(d, `mute=1&seed=5&age=4&lang=${L}`);
      const rr = await colorsRound(P, true);
      if (!rr) { check(`${n} colors: found a matchDot round with an undotted part`, false); await P.ctx.close(); continue; }
      const info = await W(P, () => { const w = KC.debug.world, s = w.stepInfo; return { want: s.color, target: s.targets[0], shells: w.shells.length, brush: w.brush.color,
        wrongDot: (w.parts.find(p => p.dot && !s.targets.includes(p.id) && !p.painted) || {}).id, undotted: (w.parts.find(p => !p.dot && !p.painted) || {}).id, steps: w.cur.steps.length, tid: w.cur.templateId }; });
      check(`${n} colors: no paint cans, brush preloaded with ${info.want}`, info.shells === 0 && info.brush === info.want, info);
      const wantName = await W(P, ({ c, L }) => KC.I18N.name(L, 'color', c), { c: info.want, L });
      const bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n} colors: prompt names the colour (${wantName})`, bub.toLowerCase().includes(wantName.toLowerCase()), bub);
      // wrong dotted part → wrong {kind:'dot'}, a mistake, wobble + dot jiggle, wrong.dot line
      let v0 = await vlen(P); await clearEv(P);
      const gotC = await W(P, id => KC.debug.world.st[id].dotName, info.wrongDot);
      const wp = await partPt(P, info.wrongDot);
      await sampleWob(P, info.wrongDot);
      await tap(P, wp);
      const wob = await readWob(P);
      let we = await evs(P, 'wrong');
      check(`${n} colors: wrong dot → wrong {kind:dot} once, misses 1`, we.length === 1 && we[0].kind === 'dot' && we[0].partId === info.wrongDot && await W(P, () => KC.debug.world.misses === 1), we);
      check(`${n} colors: wrong part wobbles and its dot jiggles`, wob.wob > 1 && wob.jig > 0.01, wob);
      const gotName = await W(P, ({ c, L }) => KC.I18N.name(L, 'color', c), { c: gotC, L });
      let lg = await vlog(P, v0);
      check(`${n} colors: wrong.dot line names both colours (${gotName} → ${wantName})`, lg.some(l => { const t = l.text.toLowerCase(); return t.includes(gotName.toLowerCase()) && t.includes(wantName.toLowerCase()) && (L === 'en' ? /dot/.test(t) : /chấm/.test(t)); }), lg);
      check(`${n} colors: wrong dot part not painted`, await W(P, id => !KC.debug.world.st[id].painted, info.wrongDot));
      // undotted part → notThis, not a mistake
      await sleep(300); await clearEv(P);
      await tap(P, await partPt(P, info.undotted)); await sleep(350);
      const nt = await evs(P, 'notThis');
      check(`${n} colors: undotted part → notThis, misses still 1, not painted`, nt.length === 1 && nt[0].partId === info.undotted && await W(P, id => KC.debug.world.misses === 1 && !KC.debug.world.st[id].painted, info.undotted), nt);
      // the right part
      await clearEv(P);
      await tap(P, await partPt(P, info.target)); await sleep(200);
      await until(P, id => window.__ev.some(e => e.type === 'filled' && e.partId === id), info.target, 6000).catch(() => {});
      await sleep(100);
      const st = await W(P, id => { const s = KC.debug.world.st[id]; return { painted: s.painted, t: s.t, color: s.colorName, dot: s.dot }; }, info.target);
      check(`${n} colors: right dotted part → paint, filled with ${info.want}, dot cleared`, st.painted && st.t > 0.99 && st.color === info.want && !st.dot && (await evs(P, 'paint')).some(e => e.partId === info.target), st);
      // painted part → already (not a mistake): when the round has another step, else during the next interactive time
      const more = await waitInteractive(P, 8000);
      if (more && await W(P, id => KC.debug.world.st[id] && KC.debug.world.st[id].painted, info.target)) {
        await sleep(2600); await clearEv(P);   // the soft-line cooldown
        const m0 = await W(P, () => KC.debug.world.misses);
        await tap(P, await partPt(P, info.target)); await sleep(350);
        check(`${n} colors: painted part → already, not a mistake`, (await evs(P, 'already')).length === 1 && await W(P, m => KC.debug.world.misses === m, m0), await W(P, () => window.__ev.map(e => e.type)));
      } else check(`${n} colors: (single-step round, painted re-tap skipped)`, true);
      check(`${n} colors: round finishes by touch`, await playRoundByTouch(P));
      check(`${n} colors: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async blob(check) {   // the blob lands exactly at the tap point and the fill grows from there
    for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadL', DEV.ipadL], ['iphoneL', DEV.iphoneL]]) {
      const P = await open(d, 'mute=1&seed=17&age=4');
      await colorsRound(P, false);
      const id = await W(P, () => KC.debug.answer().part);
      // an off-centre point inside the part: 30 % of the way from the safe point to its dot centre is still inside; use the safe point + 6 css px
      const sp = await partPt(P, id), tp = { x: sp.x + 6, y: sp.y + 4 };
      await W(P, () => { window.__bl = []; const w = KC.debug.world; (function f() { for (const b of w.blobs) window.__bl.push({ x: b.x, y: b.y, t: b.t, T: b.T, x0: b.x0, y0: b.y0, tx: b.tx, ty: b.ty }); if (window.__bl.length < 4000) requestAnimationFrame(f); })(); });
      await clearEv(P);
      await tap(P, tp, 40);
      await sleep(900);
      const r = await W(P, ({ tp, id }) => {
        const v = KC.debug.view(), lx = (tp.x - v.left) / v.s, ly = (tp.y - v.top) / v.s;
        const fl = window.__ev.find(e => e.type === 'flick'), sp = window.__ev.find(e => e.type === 'splat'), pe = window.__ev.find(e => e.type === 'paint');
        const w = KC.debug.world, q = w.screenToPic(lx, ly), s = w.st[id];
        const bl = window.__bl, minY = bl.length ? Math.min(...bl.map(b => b.y)) : null;
        return { lx, ly, fl, sp, pe: pe && { x: pe.x, y: pe.y, partId: pe.partId }, origin: { ox: s.ox, oy: s.oy, qx: q.x, qy: q.y }, samples: bl.length, minY, y0: bl[0] && bl[0].y0, T: bl[0] && bl[0].T, brush: w.brush.state, t: s.t };
      }, { tp, id });
      const d2 = (a, b, c, e) => Math.hypot(a - c, b - e);
      check(`${n} blob: flick target = tap point (logical)`, r.fl && d2(r.fl.tx, r.fl.ty, r.lx, r.ly) < 0.5, r);
      check(`${n} blob: splat lands exactly at the tap point`, r.sp && r.sp.partId === id && d2(r.sp.x, r.sp.y, r.lx, r.ly) < 0.5, r.sp);
      check(`${n} blob: flight ≈ 0.32 s and arcs ≥ 60 px above the higher end`, r.T >= 0.3 && r.T <= 0.6 && r.minY != null && r.minY <= Math.min(r.y0, r.ly) - 40, { T: r.T, minY: r.minY, y0: r.y0, ly: r.ly, samples: r.samples });
      check(`${n} blob: fill origin = landing point (picture px), part filling`, Math.abs(r.origin.ox - r.origin.qx) < 0.5 && Math.abs(r.origin.oy - r.origin.qy) < 0.5 && r.t > 0.3, r.origin);
      await until(P, x => KC.debug.world.st[x].t > 0.99, id, 5000).catch(() => {});
      check(`${n} blob: the part fills completely`, await W(P, x => KC.debug.world.st[x].t > 0.99, id));
      check(`${n} blob: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async parts(check) {   // shapes / animals / size by touch: wrong + right
    for (const [n, d, topic, age, L] of [['iphoneP', DEV.iphoneP, 'shapes', 4, 'en'], ['ipadL', DEV.ipadL, 'animals', 4, 'en'], ['iphoneL', DEV.iphoneL, 'animals', 4, 'vi'], ['ipadP', DEV.ipadP, 'size', 3, 'en']]) {
      const P = await open(d, `mute=1&seed=6&age=${age}&lang=${L}`);
      await startTopic(P, topic, 0, 'w.round = 2; w.cfg.surpriseTypes = [];');
      await sleep(300);
      const info = await W(P, () => { const w = KC.debug.world, s = w.stepInfo; const wr = w.parts.find(p => !s.targets.includes(p.id) && p.role === s.role && !p.painted); return { mode: s.mode, target: s.targets[0], wrong: wr && wr.id, wrongName: wr && [wr.nameKind, wr.nameValue], want: [s.nameKind, s.nameValue], params: s.params }; });
      if (topic === 'animals') {
        const bub = await W(P, () => document.getElementById('bubbleText').textContent);
        const clue = await W(P, ({ L, a }) => KC.I18N.t(L, 'clue.' + a), { L, a: info.params.animal });
        check(`${n} ${L} animals: prompt contains the clue ("${clue}")`, clue && !/^clue\./.test(clue) && bub.includes(clue), { bub, clue, params: info.params });
      }
      if (info.wrong) {
        const n0 = await vlen(P); await clearEv(P);
        await tap(P, await partPt(P, info.wrong)); await sleep(400);
        const we = await evs(P, 'wrong');
        check(`${n} ${topic}: wrong part → wrong {kind:part}`, we.length === 1 && we[0].kind === 'part' && we[0].partId === info.wrong, we);
        const names = await W(P, ({ a, b, L }) => [KC.I18N.name(L, a[0], a[1]), KC.I18N.name(L, b[0], b[1])], { a: info.wrongName, b: info.want, L });
        const lg = await vlog(P, n0);
        check(`${n} ${topic}: wrong line names what was tapped and the goal (${names.join(' → ')})`, lg.some(l => { const t = l.text.toLowerCase(); return names.every(x => t.includes(String(x).toLowerCase())); }), lg);
        check(`${n} ${topic}: wrong part not painted`, await W(P, id => !KC.debug.world.st[id].painted, info.wrong));
      } else check(`${n} ${topic}: a wrong part of the same role exists`, false, info);
      await clearEv(P);
      await tap(P, await partPt(P, info.target)); await sleep(900);
      check(`${n} ${topic}: right part → paint`, (await evs(P, 'paint')).some(e => e.partId === info.target));
      check(`${n} ${topic}: round finishes by touch`, await playRoundByTouch(P));
      check(`${n} ${topic}: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async pickTap(check) {   // age-5 shapes: paint cans
    for (const [n, d] of [['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP]]) {
      const P = await open(d, 'mute=1&seed=8&age=5');
      await startTopic(P, 'shapes', 0, 'w.round = 1; w.cfg.surpriseTypes = [];');
      const info = await W(P, () => { const w = KC.debug.world, s = w.stepInfo; return { mode: s.mode, want: s.color, cans: w.shells.map(x => x.color), target: s.targets[0], brush: w.brush.color }; });
      check(`${n} pickTap: age-5 shapes uses pickTap with paint cans (${info.cans.length}), brush empty`, info.mode === 'pickTap' && info.cans.length >= 3 && !info.brush, info);
      if (info.mode !== 'pickTap') { await P.ctx.close(); continue; }
      check(`${n} pickTap: level-0 round 1 shows 3 paint cans (MECHANICS easiest-first; got ${info.cans.length})`, info.cans.length === 3, info.cans);
      await clearEv(P);
      await tap(P, await partPt(P, info.target)); await sleep(350);
      check(`${n} pickTap: part before a can → needPaint, not a mistake`, (await evs(P, 'needPaint')).length === 1 && await W(P, () => KC.debug.world.misses === 0));
      const wrongC = info.cans.find(c => c !== info.want);
      await clearEv(P);
      await tap(P, await W(P, c => KC.debug.shellScreen(c), wrongC)); await sleep(350);
      const we = await evs(P, 'wrong');
      check(`${n} pickTap: wrong can → wrong {kind:color}, a mistake`, we.length === 1 && we[0].kind === 'color' && await W(P, () => KC.debug.world.misses === 1), we);
      await clearEv(P);
      await tap(P, await W(P, c => KC.debug.shellScreen(c), info.want)); await sleep(450);
      check(`${n} pickTap: right can → pick, brush loaded`, (await evs(P, 'pick')).length === 1 && await W(P, c => KC.debug.world.brush.color === c, info.want));
      await clearEv(P);
      await tap(P, await partPt(P, info.target)); await sleep(1000);
      check(`${n} pickTap: target shape → paint with the can colour`, (await evs(P, 'paint')).some(e => e.partId === info.target && e.color === info.want));
      check(`${n} pickTap: round finishes by touch`, await playRoundByTouch(P));
      await startTopic(P, 'shapes', 1, 'w.round = 2; w.cfg.surpriseTypes = [];');
      const c2 = await W(P, () => ({ mode: KC.debug.world.stepInfo.mode, cans: KC.debug.world.shells.length }));
      check(`${n} pickTap: a later round shows 4 paint cans (got ${c2.cans})`, c2.mode === 'pickTap' && c2.cans === 4, c2);
      const pr = await probeAll(P);
      check(`${n} pickTap: all 4 cans + parts tappable on screen`, pr.bad.length === 0, pr.bad.slice(0, 3));
      check(`${n} pickTap: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async count(check) {
    for (const [n, d, age, L] of [['ipadP', DEV.ipadP, 4, 'en'], ['iphoneL', DEV.iphoneL, 5, 'vi']]) {
      const P = await open(d, `mute=1&seed=7&age=${age}&lang=${L}`);
      await startTopic(P, 'count', 0, 'w.round = 2; w.cfg.surpriseTypes = [];');
      const info = await W(P, () => { const s = KC.debug.world.stepInfo; return { need: s.need, targets: s.targets.slice(), mode: s.mode, params: s.params }; });
      check(`${n} count: N + spares (targets ${info.targets.length} > need ${info.need})`, info.mode === 'count' && info.targets.length > info.need, info);
      const bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n} count: prompt clean and names the number`, !BAD_RE.test(bub) && bub.length > 3, bub);
      const n0 = await vlen(P); await clearEv(P);
      for (let i = 0; i < info.need; i++) {
        const id = info.targets[i];
        await tap(P, await partPt(P, id)); await sleep(450);
        if (i === 0) {
          await tap(P, await partPt(P, id)); await sleep(350);
          check(`${n} count: a painted spot → already, not a miss`, (await evs(P, 'already')).length === 1 && await W(P, () => KC.debug.world.misses === 0));
        }
      }
      await sleep(400);
      const spare = info.targets[info.need];
      await tap(P, await partPt(P, spare)); await sleep(400);
      const pe = (await evs(P, 'paint')).filter(e => e.count);
      check(`${n} count: N paints counted 1..N`, pe.length === info.need && pe.every((e, i) => e.count.i === i + 1 && e.count.n === info.need), pe.map(e => e.count));
      check(`${n} count: no paint on the spare spot`, !(await evs(P, 'paint')).some(e => e.partId === spare));
      const lg = await vlog(P, n0), words = await W(P, ({ N, L }) => { const a = []; for (let i = 1; i <= N; i++) a.push(KC.I18N.sayCount(L, i)); return a; }, { N: info.need, L });
      check(`${n} count: counted aloud in voiceLog (${words.join(' ')})`, words.every(w => lg.some(l => l.text === w)), { words, lg: lg.map(l => l.text) });
      check(`${n} count: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async help(check) {
    const P = await open(DEV.iphoneP, 'mute=1&seed=9&age=4');
    await colorsRound(P, false);
    const want = await W(P, () => KC.debug.answer().part);
    const wrongs = await W(P, () => { const w = KC.debug.world, s = w.stepInfo; return w.parts.filter(p => p.dot && !s.targets.includes(p.id)).map(p => p.id); });
    await clearEv(P); let n0 = await vlen(P);
    await tap(P, await partPt(P, wrongs[0])); await sleep(300);
    check('hint: none after 1 miss', (await evs(P, 'hint')).length === 0);
    await tap(P, await partPt(P, wrongs[1] || wrongs[0])); await sleep(400);
    const h = await evs(P, 'hint');
    check('hint: after 2 misses → hint on the right part', h.length === 1 && h[0].target === 'part' && h[0].id === want, h);
    const g = await W(P, id => ({ glow: KC.debug.world.st[id].glow, hand: !!KC.debug.world.hintHand }), want);
    check('hint: the right part glows + ghost hand shown', g.glow > 0.2 && g.hand, g);
    const hintTxt = await W(P, () => KC.I18N.t('en', 'hint'));
    check('hint: hint voice line spoken', (await vlog(P, n0)).length >= 2);
    await sleep(3200);
    await clearEv(P); n0 = await vlen(P);
    await W(P, () => KC.debug.setSpeed(6));
    await until(P, () => window.__ev.some(e => e.type === 'idle'), null, 15000).catch(() => {});
    await W(P, () => KC.debug.setSpeed(1));
    check('idle: nudge event after ~12 s without a touch', (await evs(P, 'idle')).length >= 1);
    const bub = await W(P, () => document.getElementById('bubbleText').textContent);
    check('idle: nudge says the prompt again', (await vlog(P, n0)).some(l => l.text.includes(bub)), { bub, lg: await vlog(P, n0) });
    await sleep(3300);
    await clearEv(P); n0 = await vlen(P);
    const nb = await W(P, () => KC.debug.kikiScreen());
    await tap(P, { x: nb.x, y: nb.y }); await sleep(300);
    check('Kiki tap → pokeKiki', (await evs(P, 'pokeKiki')).length === 1);
    check('Kiki tap → the prompt is spoken again', (await vlog(P, n0)).some(l => l.text === bub));
    check('help: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  },
  async talk(check) {
    for (const [n, d, L] of [['iphoneL', DEV.iphoneL, 'en'], ['ipadP', DEV.ipadP, 'vi'], ['iphoneP', DEV.iphoneP, 'en']]) {
      const P = await open(d, `mute=1&seed=8&age=4&lang=${L}`);
      await startTopic(P, 'colors');
      for (const right of [true, false]) {
        const s0 = await W(P, () => KC.debug.world.stars);
        await W(P, () => KC.debug.world._startTalk());
        await until(P, () => KC.debug.mode === 'talk');
        await sleep(400);
        const b = await W(P, r => {
          const w = KC.debug.world, btn = [...document.querySelectorAll('#talkChoices button')];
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
        const s1 = await W(P, () => KC.debug.world.stars);
        check(`${n} talk: stars ${right ? '+1' : 'unchanged'} (${s0} → ${s1})`, s1 === s0 + (right ? 1 : 0));
        check(`${n} talk: leaves Talk time`, await W(P, () => KC.debug.mode === 'play' && KC.debug.world.state !== 'talk'));
      }
      check(`${n} talk: no console errors`, P.errors.length === 0, P.errors);
      await P.ctx.close();
    }
  },
  async pause(check) {
    const P = await open(DEV.iphoneL, 'mute=1&seed=9&age=4');
    await colorsRound(P, false);
    await tapEl(P, '#btnPause'); await sleep(300);
    check('pause: ⏸ tap pauses', await W(P, () => KC.debug.mode === 'paused'));
    const t0 = await W(P, () => KC.debug.world.time); await sleep(500);
    check('pause: world frozen', await W(P, t => KC.debug.world.time === t, t0));
    await clearEv(P);
    // a part point that is not under a pause-menu button (a tap on a button would press it)
    // (Chromium's touch adjustment snaps a tap within a few px of a button onto it, so stay ≥ 40 px away from every button)
    const ap = await W(P, () => {
      const btns = [...document.querySelectorAll('#scrPause button')].map(b => b.getBoundingClientRect());
      const far = s => btns.every(r => s.x < r.left - 40 || s.x > r.right + 40 || s.y < r.top - 40 || s.y > r.bottom + 40);
      const cands = KC.debug.world.parts.map(p => KC.debug.partScreen(p.id)).concat([{ x: 24, y: innerHeight / 2 }, { x: innerWidth - 24, y: innerHeight * 0.6 }]);
      for (const s of cands) { const e = document.elementFromPoint(s.x, s.y); if (e && !e.closest('button') && far(s)) return { p: s, el: e.id || e.className }; }
      return null;
    });
    if (ap) { await tap(P, ap.p); await sleep(200); }
    check('pause: a tap on the pause screen (off the buttons) does not paint / unpause', !!ap && (await evs(P, 'paint')).length === 0 && (await evs(P, 'flick')).length === 0 && await W(P, () => KC.debug.mode === 'paused'), ap);
    await tapEl(P, '#btnResume'); await sleep(300);
    check('pause: resume → play', await W(P, () => KC.debug.mode === 'play'));
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(200);
    check('visibility: hidden → paused', await W(P, () => KC.debug.mode === 'paused'));
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(200);
    check('visibility: back → stays paused until Resume', await W(P, () => KC.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(300);
    const a = await answerPt(P); await clearEv(P); if (a) await tap(P, a.p); await sleep(500);
    check('visibility: play continues after resume (real tap paints)', (await evs(P, 'flick')).length === 1);
    await waitInteractive(P, 8000).catch(() => {});
    await W(P, () => KC.debug.world._startTalk()); await until(P, () => KC.debug.mode === 'talk');
    check('pause: the ⏸ button is reachable during Talk time', await W(P, () => { const b = document.getElementById('btnPause'), r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && !!e && !!e.closest('#btnPause'); }));
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(150);
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    check('pause: Talk time pauses on hide', await W(P, () => KC.debug.mode === 'paused'));
    await tapEl(P, '#btnResume'); await sleep(300);
    check('pause: resume returns to Talk time with the choices', await W(P, () => KC.debug.mode === 'talk' && !document.getElementById('scrTalk').classList.contains('hidden')));
    check('pause: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  },
  async rotate(check) {
    const pairs = [['iphone', DEV.iphoneP, DEV.iphoneL], ['ipad', DEV.ipadL, DEV.ipadP]];
    for (const [n, d1, d2] of pairs) {
      const P = await open(d1, 'mute=1&seed=11&age=4');
      await colorsRound(P, false);
      // rotate mid blob flight
      const a = await answerPt(P);
      await tap(P, a.p, 30);
      await P.page.setViewportSize(d2.viewport); await sleep(900);
      let st = await W(P, id => ({ W: KC.debug.world.layout.W, H: KC.debug.world.layout.H, painted: KC.debug.world.st[id].painted, t: KC.debug.world.st[id].t, blobs: KC.debug.world.blobs.length, brush: KC.debug.world.brush.state }), a.id);
      check(`${n} rotate mid-flight: layout re-flows, blob landed, part painted, brush at rest`, (st.W > st.H) === (d2.viewport.width > d2.viewport.height) && st.painted && st.blobs === 0 && st.t > 0.3 && st.brush === 'rest', st);
      await waitInteractive(P, 8000);
      let r = await probeAll(P);
      check(`${n} rotate: every part still tappable, board inside the screen`, r.bad.length === 0 && r.canvasIn, { bad: r.bad.slice(0, 3), C: r.C });
      const dom = await W(P, () => { const bad = []; for (const id of ['hud', 'bubble', 'btnPause']) { const e = document.getElementById(id); if (e.classList.contains('hidden')) continue; const g = e.getBoundingClientRect(); if (g.width && (g.left < -1 || g.top < -1 || g.right > innerWidth + 1 || g.bottom > innerHeight + 1)) bad.push({ id, g: [g.left, g.top, g.right, g.bottom] }); } const c = document.getElementById('game').getBoundingClientRect(); return { bad, canvas: [c.left, c.top, c.right, c.bottom], vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }; });
      check(`${n} rotate: HUD / bubble / canvas inside the screen, no page scroll`, dom.bad.length === 0 && dom.canvas[0] >= -1 && dom.canvas[2] <= dom.vw + 1 && dom.sw <= dom.vw && dom.sh <= dom.vh, dom);
      // rotate back mid fill
      const b = await answerPt(P);
      if (b) {
        await tap(P, b.p, 40); await sleep(450);
        await P.page.setViewportSize(d1.viewport); await sleep(1200);
        st = await W(P, id => ({ painted: KC.debug.world.st[id].painted, t: KC.debug.world.st[id].t }), b.id);
        check(`${n} rotate mid-fill: the fill completes`, st.painted && st.t > 0.99, st);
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
      for (const kind of ['pigeon', 'pot']) {
        const P = await open(d, 'mute=1&seed=14&age=4');
        await startTopic(P, 'animals', 0, `w.cfg.surpriseTypes = ['${kind}']; w._surpriseOff = 0; w._surpriseRound = 1; w.round = 1;`);
        const got = await W(P, () => KC.debug.world.surprise);
        if (got === 'pigeon') { await until(P, () => !!KC.debug.pigeonScreen(), null, 20000).catch(() => {}); await sleep(300); }
        const p = await W(P, k => k === 'pigeon' ? KC.debug.pigeonScreen() : KC.debug.potScreen(), got);
        if (got !== kind) check(`${n} ${kind}: surprise is ${kind} (got ${got}${kind === 'pot' ? ' — no room on the sidewalk?' : ''})`, kind === 'pot' && got === 'pigeon' ? null : false, got);
        if (!p) { check(`${n} ${kind}: surprise appears and is tappable (got ${got})`, false, got); await P.ctx.close(); continue; }
        const pr = await W(P, ({ src, p }) => eval(src)(p), { src: PROBE, p });
        check(`${n} ${got}: tap point on screen and hits the canvas`, pr.ok, pr);
        const s0 = await W(P, () => ({ stars: KC.debug.world.stars, misses: KC.debug.world.misses, hud: document.getElementById('hudStars').textContent }));
        await clearEv(P);
        const live = await W(P, k => k === 'pigeon' ? KC.debug.pigeonScreen() : KC.debug.potScreen(), got);
        await tap(P, live || p); await sleep(400);
        const tapEv = got === 'pigeon' ? 'pigeonTap' : 'flowerTap';
        check(`${n} ${got}: real tap → ${tapEv}`, (await evs(P, tapEv)).length === 1, await W(P, () => window.__ev.map(e => e.type)));
        const s1 = await W(P, () => ({ stars: KC.debug.world.stars, misses: KC.debug.world.misses, hud: document.getElementById('hudStars').textContent }));
        check(`${n} ${got}: no score / miss change`, JSON.stringify(s0) === JSON.stringify(s1) && (await evs(P, 'wrong')).length === 0, { s0, s1 });
        check(`${n} ${got}: no console errors`, P.errors.length === 0, P.errors);
        await P.ctx.close();
      }
    }
  },
  async pigeonsteal(check) {   // the pigeon lane crosses the board: a tap on an unpainted target under the pigeon still paints
    for (const [n, d] of [['ipadL', DEV.ipadL], ['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP]]) {
      const P = await open(d, 'mute=1&seed=14&age=4');
      await startTopic(P, 'count', 0, "w.cfg.surpriseTypes = ['pigeon']; w._surpriseOff = 0; w._surpriseRound = 1; w.round = 1;");
      let id = null;
      try {
        await P.page.waitForFunction(() => { const w = KC.debug.world, f = w.pigeonHit(); if (!f || !w.interactive) return false; for (const id of w.stepInfo.targets) { const t = w.partTap(id); if (!w.st[id].painted && Math.hypot(t.x - f.x, t.y - f.y) < f.r - 8) { window.__h = id; return true; } } return false; }, null, { timeout: 20000, polling: 16 });
        id = await W(P, () => window.__h);
      } catch (e) { /* never crossed */ }
      if (!id) { check(`${n} pigeon over the picture: (pigeon never over a target spot)`, null); await P.ctx.close(); continue; }
      await clearEv(P);
      await tap(P, await partPt(P, id)); await sleep(500);
      const ev = await W(P, () => window.__ev.map(e => e.type));
      check(`${n} pigeon over the picture: a tap on an unpainted count spot under the pigeon still paints it`, ev.includes('paint'), { spot: id, events: ev });
      await P.ctx.close();
    }
  },
  async audio(check) {
    const ctx = await newCtx(DEV.iphoneP); const page = await ctx.newPage(); const P = await attach(ctx, page);
    await page.goto(srv.url + '?seed=12&age=4'); await instrument(P);
    await tapEl(P, '#btnPlay'); await sleep(500);
    const ch = await W(P, () => { const A = KC.debug.audio(); return { ctx: !!A.ctx, state: A.ctx && A.ctx.state, master: !!A.master, user: !!A.user, sfx: !!A.sfx, music: !!A.music, gain: A.user && A.user.gain.value, vol: A.volume }; });
    check('audio: chain sfx/music → master → compressor → user volume', ch.ctx && ch.master && ch.user && ch.sfx && ch.music, ch);
    await tapEl(P, '#btnPause'); await sleep(200);
    await tapEl(P, '#btnVolDown'); await sleep(100); await tapEl(P, '#btnVolDown'); await sleep(400);
    const v = await W(P, () => ({ txt: document.getElementById('volLevel').textContent, vol: KC.debug.audio().volume, gain: KC.debug.audio().user.gain.value }));
    check('audio: − − → 80 % and the user gain follows (×1.6)', v.txt === '80%' && Math.abs(v.vol - 0.8) < 1e-6 && Math.abs(v.gain - 1.28) < 0.05, v);
    await page.reload(); await instrument(P);
    const v2 = await W(P, () => ({ vol: KC.debug.getState().settings.volume, a: KC.debug.audio().volume }));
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
      let ok = true, info = null;
      try { await P.page.waitForFunction(() => KC.debug.mode === 'done', null, { timeout: 300000, polling: 250 }); }
      catch (e) { ok = false; info = await W(P, () => KC.debug.getState()); }
      await sleep(1500);
      const r = await W(P, () => {
        const sd = window.__ev.filter(e => e.type === 'sessionDone')[0];
        const lines = KC.debug.voiceLog.map(x => x.text);
        return { sd: sd && sd.stars, world: KC.debug.world.stars, hud: +document.getElementById('hudStars').textContent, done: +document.getElementById('doneStars').textContent,
          drops: window.__drops, stats: KC.debug.stats, wrongLang: KC.debug.voiceLog.filter(x => x.lang !== new URLSearchParams(location.search).get('lang')).length,
          badLines: lines.filter(t => !t.trim() || /[{}]|undefined|NaN|\bnull\b/.test(t)).slice(0, 3), vi: lines.filter(t => /[ạàáảãđươ]/i.test(t)).length, lines: lines.length,
          doneVis: !document.getElementById('scrDone').classList.contains('hidden'), doneTitle: document.getElementById('doneTitle').textContent };
      });
      const tag = `bot ${j.lang} age ${j.age}`;
      check(`${tag}: reaches the done screen (${((Date.now() - t0) / 1000).toFixed(0)} s, ${r.stats.rounds} rounds, ${r.stats.talks} talks)`, ok && r.doneVis && !BAD_RE.test(r.doneTitle), info || r.doneTitle);
      check(`${tag}: stars only go up`, r.drops.length === 0, r.drops.slice(0, 3));
      check(`${tag}: sessionDone stars = world = HUD = done panel (${r.sd})`, r.sd === r.world && r.hud === r.sd && r.done === r.sd, r);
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
    const check = (name, ok, info) => { if (ok === null) { log.push('NOTE ' + name + (info == null ? '' : '  -- ' + JSON.stringify(info).slice(0, 300))); return; } results.push({ group: n, name, ok: !!ok, info: ok ? '' : info }); log.push((ok ? 'PASS ' : 'FAIL ') + name + (ok || info == null ? '' : '  -- ' + JSON.stringify(info).slice(0, 500))); };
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
