// Functional QA suite for Bon's Treasure Trails (fork of Bibi's Rain Trails; internal names plant / bloom / pond / splash /
// butterfly (= seagull) / mole (= crab) / planted / border (= lantern rope) are kept on purpose) — REAL touch input (CDP
// Input.dispatchTouchEvent) on iPhone / iPad sized mobile contexts (isMobile + hasTouch). It never edits the game: it reads
// DT.debug / world state, jumps to a chapter topic, and touches the screen (taps + finger slides along
// DT.debug.tracePoints()). The bot is only used in the `bots` group.
//   node tests/e2e/functional.js                    (all groups)
//   node tests/e2e/functional.js trace wrong        (only some groups)
// Groups: boot assets lang text gate persist volume trace fly wrong nametap offtap lift multistroke count animals talk pause
//         visibility rotate weather surprise bon hud bots
// Prints PASS/FAIL per check, writes tests/out/functional/results.json, exits 1 on any FAIL.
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
function badText(s) {
  s = String(s == null ? '' : s);
  if (!s.trim()) return 'empty';
  if (/[{}]/.test(s)) return 'brace';
  if (/\bundefined\b|\bNaN\b|\bnull\b|\[object/.test(s)) return 'undefined/NaN/null';
  if (/\b(p|p1|ui|topic|talk|say|session|weather|surprise|count|wrong|hint|idle|praise|trace|name|enter|assist|offTap|offPath|bloom|pond|plant|splash|critter|mole|butterfly)\.[a-zA-Z0-9]/.test(s)) return 'raw i18n key';
  return null;
}
let srv, browser;
const external = [];

/* ---------- page helpers ---------- */
async function open(dev, q = '', opts = {}) {
  const ctx = opts.ctx || await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.dpr, isMobile: true, hasTouch: true, locale: opts.locale || 'en-US' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  page.on('request', r => { const u = r.url(); if (!u.startsWith(srv.url) && !/^(data|blob|about):/.test(u)) external.push(u); });
  page.on('crash', () => errors.push('PAGE CRASH'));
  const cdp = await ctx.newCDPSession(page);
  const P = { ctx, page, cdp, errors, dev };
  await goto(P, q, opts.raw);
  return P;
}
async function goto(P, q = '', raw = false) {
  await P.page.goto(srv.url + (raw ? '?' : '?mute=1&novoice=1&') + q);
  await P.page.waitForFunction(() => window.DT && DT.debug && DT.debug.mode && DT.debug.mode !== 'loading', null, { timeout: 20000 });
  await P.page.evaluate(() => {   // event recorder (test instrumentation only)
    const w = DT.debug.world; window.__ev = [];
    const o = w.drainEvents.bind(w);
    w.drainEvents = function () { const e = o(); for (const x of e) window.__ev.push(Object.assign({ t: performance.now() }, x, { talk: undefined, gallery: undefined })); return e; };
    // per fixed world step sampler (a setInterval sampler misses peaks: a headless frame takes 60–150 ms)
    //   fly: Bon's flight states in order; breathRide: max breath.on while riding; off: steps with Bon's body centre off screen;
    //   wob / flash: max per path id; emitFly: fly.state at the moment each event was emitted
    window.__smp = { fly: [w.bon.fly.state], breathRide: 0, off: 0, offAt: null, wob: {}, flash: {} }; window.__emitFly = [];
    const st = w._step.bind(w);
    w._step = function (h) {
      const r = st(h), S = window.__smp, F = w.bon.fly, L = w.layout;
      if (S.fly[S.fly.length - 1] !== F.state) S.fly.push(F.state);
      if (F.state === 'ride') S.breathRide = Math.max(S.breathRide, w.bon.breath.on);
      if (F.state !== 'perch' && L && (F.x < 0 || F.x > L.W || F.y < 0 || F.y > L.H)) { S.off++; if (!S.offAt) S.offAt = { state: F.state, x: F.x, y: F.y, W: L.W, H: L.H }; }
      for (const p of w.paths || []) { S.wob[p.id] = Math.max(S.wob[p.id] || 0, Math.abs(p.wob)); S.flash[p.id] = Math.max(S.flash[p.id] || 0, p.flash); }
      return r;
    };
    const em = w._emit.bind(w);
    w._emit = function (e) { window.__emitFly.push({ type: e.type, fly: w.bon.fly.state, x: w.bon.fly.x, y: w.bon.fly.y }); return em(e); };
  });
}
async function close(P, check, label) {
  const bad = await P.page.evaluate(() => (DT.debug.voiceLog || []).map(e => e.text)).catch(() => []);
  const badLines = bad.map(t => [t, badText(t)]).filter(x => x[1]);
  check(`${label}: every voice line is real text`, badLines.length === 0, badLines.slice(0, 3));
  check(`${label}: no console errors / failed requests`, P.errors.length === 0, P.errors.slice(0, 4));
  await P.ctx.close();
}
const until = (P, fn, arg, t = 30000) => P.page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
const ev = P => P.page.evaluate(() => window.__ev);
const evs = (P, type) => P.page.evaluate(t => window.__ev.filter(e => e.type === t), type);
const clearEv = P => P.page.evaluate(() => { window.__ev.length = 0; });
const resetSmp = P => P.page.evaluate(() => { const S = window.__smp; S.fly = [DT.debug.world.bon.fly.state]; S.breathRide = 0; S.off = 0; S.offAt = null; S.wob = {}; S.flash = {}; window.__emitFly.length = 0; });
const smp = P => P.page.evaluate(() => window.__smp);
// words from the forked garden game that must not show up any more (internal field names are fine, visible text is not)
const OLD_EN = /\b(garden|gardens|flower ?box|flowers?|bloom\w*|sprouts?|duckling|duck|raindrops?|puddles?|moles?|molehill|butterfl\w+|ponds?|buds?|watering|Rain Trails|Bibi)\b/i;
const OLD_VI = /(vườn|tưới|bông hoa|hoa nở|trồng hoa|nảy mầm|vịt con|chú vịt|chuột chũi|con bướm|bươm bướm|vũng nước|giọt mưa|\bao\b|nụ hoa|Bibi)/i;
const W = (P, fn, arg) => P.page.evaluate(fn, arg);
const state = P => W(P, () => DT.debug.getState());
const center = (P, sel) => W(P, s => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, sel);
const visible = (P, id) => W(P, i => { const el = document.getElementById(i); return !!el && !el.classList.contains('hidden') && el.getBoundingClientRect().width > 0; }, id);

/* ---------- real touch (CDP) ---------- */
async function touchRaw(P, type, points) { await P.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points }); }
async function touch(P, type, x, y, id = 1) { await touchRaw(P, type, type === 'touchEnd' ? [] : [{ x, y, id }]); }
async function tap(P, p, hold = 70) { await touch(P, 'touchStart', p.x, p.y); await sleep(hold); await touch(P, 'touchEnd'); await sleep(80); }
async function tapEl(P, sel, hold = 70) { const c = await center(P, sel); if (!c || !c.w) throw new Error('no element ' + sel); await tap(P, c, hold); return c; }
async function drag(P, pts, { every = 2, gap = 8, lift = true, start = true } = {}) {
  if (!pts || !pts.length) return;
  if (start) { await touch(P, 'touchStart', pts[0][0], pts[0][1]); await sleep(40); }
  for (let i = 1; i < pts.length; i += every) { await touch(P, 'touchMove', pts[i][0], pts[i][1]); if (gap) await sleep(gap); }
  const L = pts[pts.length - 1]; await touch(P, 'touchMove', L[0], L[1]); await sleep(30);
  if (lift) await touch(P, 'touchEnd');
}
/** trace the right path's remaining strokes with real drags (one per stroke); returns the number of drags */
async function traceAll(P, max = 8, shift = 0) {
  let n = 0;
  for (; n < max; n++) {
    const st = await W(P, () => { const w = DT.debug.world, p = w.rightPath; return w.interactive && p && p.st && !p.st.complete ? DT.debug.tracePoints() : null; });
    if (!st || !st.length) break;
    await drag(P, shift ? st.map(q => [q[0], q[1] + shift]) : st);
    await sleep(120);
  }
  return n;
}
function arcIndex(pts, L) { let a = 0, k = 1; for (; k < pts.length && a < L; k++) a += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); return Math.min(pts.length - 1, k - 1); }
const total = P => W(P, () => { const p = DT.debug.world.rightPath; return p && p.st ? p.st.total : null; });
const tolCss = P => W(P, () => { const w = DT.debug.world; return w.tol * w.layout.bed.s * DT.debug.view().s; });

/* ---------- jumping to a topic (debug only: which chapter / round; the play itself is real touch) ---------- */
async function startTopic(P, topic, { lvl = 0, round = 1, surprises = [], surpriseRounds = null, minPaths = 1, viaPlay = false } = {}) {
  if (viaPlay) { await tapEl(P, '#btnPlay'); await until(P, () => DT.debug.mode === 'play', null, 8000); }
  await W(P, ({ topic, lvl, round, surprises, surpriseRounds, viaPlay }) => {
    if (!viaPlay) DT.debug.startGame();
    const w = DT.debug.world; w.cfg.surpriseTypes = surprises; if (surpriseRounds) w.cfg.surpriseRounds = surpriseRounds;
    w.levels[lvl] = topic; w.startLevel(lvl); w.round = round; DT.debug.setSpeed(5);
  }, { topic, lvl, round, surprises, surpriseRounds, viaPlay });
  await until(P, n => { const w = DT.debug.world; return w.interactive && (w.paths || []).filter(p => p.state !== 'out').length >= n; }, minPaths);
  await W(P, () => DT.debug.setSpeed(1));
  await sleep(200);
  await clearEv(P);
}
async function waitEv(P, type, t = 15000, speed = 3) {
  if (speed) await W(P, s => DT.debug.setSpeed(s), speed);
  await until(P, ty => window.__ev.some(e => e.type === ty), type, t);
  if (speed) await W(P, () => DT.debug.setSpeed(1));
}
async function waitInteractive(P, speed = 4, t = 20000) {
  await W(P, s => DT.debug.setSpeed(s), speed);
  await until(P, () => DT.debug.world.interactive, null, t);
  await W(P, () => DT.debug.setSpeed(1));
  await sleep(150);
}
/** a point on the bed (CSS px) far from every path, start and goal */
const offBedPoint = P => W(P, () => {
  const w = DT.debug.world, B = w.layout.bed, pts = [];
  w.paths.forEach(p => w.pathScreenAll(p.id).forEach(s => s.forEach(q => pts.push(q))));
  w.paths.forEach(p => { const h = w.headScreen(p.id); pts.push([h.x, h.y]); });
  (w.goals || []).forEach(g => { const s = w.picToScreen(g.x, g.y - g.size / 2); pts.push([s.x, s.y]); });
  let best = null, bd = -1;
  for (let gx = 1; gx < 20; gx++) for (let gy = 1; gy < 20; gy++) {
    const x = B.x + B.w * gx / 20, y = B.y + B.h * gy / 20;
    if (w._onBon(x, y)) continue;
    let d = 1e9; for (const q of pts) d = Math.min(d, Math.hypot(q[0] - x, q[1] - y));
    if (d > bd) { bd = d; best = { x, y }; }
  }
  const s = DT.debug.toScreen(best.x, best.y); s.dist = bd * DT.debug.view().s; return s;
});

/* ================================================================ groups ================================================================ */
const G = {
  async boot(check) {
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'seed=2&age=4');
      const s = await W(P, () => {
        const r = document.getElementById('btnPlay').getBoundingClientRect();
        return { play: [r.width, r.height], title: document.title, missing: DT.Assets.missing, logo: document.querySelector('.logo').textContent,
          loading: !document.getElementById('loading').classList.contains('hidden'), canvas: document.getElementById('game').getBoundingClientRect().width };
      });
      check(`${n}: Play button ≥ 88 px`, s.play[0] >= 88 && s.play[1] >= 88, s.play);
      check(`${n}: document title`, /Bon/.test(s.title), s.title);
      check(`${n}: logo "Bon's Treasure Trails"`, /Bon/.test(s.logo) && /Treasure Trails/.test(s.logo), s.logo);
      check(`${n}: every asset loads`, s.missing.length === 0, s.missing);
      check(`${n}: loading screen gone, canvas sized`, !s.loading && s.canvas > 100, s);
      // a real tap on Play starts the game
      await tapEl(P, '#btnPlay');
      const ok = await until(P, () => DT.debug.mode === 'play' && DT.debug.world.state !== 'menu', null, 6000).then(() => true, () => false);
      check(`${n}: a real tap on Play starts the game`, ok, await state(P).catch(() => null));
      await W(P, () => DT.debug.setSpeed(5));
      const asked = await until(P, () => DT.debug.world.interactive, null, 20000).then(() => true, () => false);
      check(`${n}: the first bed asks a question (interactive)`, asked);
      const hud = await visible(P, 'hud'), bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n}: HUD + bubble shown`, hud && !badText(bub), { hud, bub });
      await close(P, check, n);
    }
    check('no request leaves the origin', external.length === 0, external.slice(0, 3));
  },

  async assets(check) {
    // every asset the game knows about (DT.Assets.files, the manifest + its icons, <link> icons, CSS url()s, every <script>)
    // answers 200 with a body; every request the page made during boot + a short play session is < 400
    const P = await open(DEV.ipadL, 'seed=2&age=4');
    const statuses = [];
    P.page.on('response', r => statuses.push([r.status(), r.url()]));
    await startTopic(P, 'animals', { viaPlay: true, lvl: 3, minPaths: 2 });
    await traceAll(P); await waitEv(P, 'plant', 15000, 3);
    const r = await W(P, async () => {
      const urls = new Set(Object.values(DT.Assets.files).map(u => new URL(u, location.href).href));
      document.querySelectorAll('link[href], script[src]').forEach(el => urls.add(new URL(el.getAttribute('href') || el.getAttribute('src'), location.href).href));
      const man = document.querySelector('link[rel="manifest"]');
      if (man) { const m = await (await fetch(man.href)).json(); (m.icons || []).forEach(i => urls.add(new URL(i.src, man.href).href)); }
      for (const ss of document.styleSheets) { try { for (const rule of ss.cssRules) { const t = rule.cssText; for (const mm of t.matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!/^data:/.test(mm[1])) urls.add(new URL(mm[1], ss.href || location.href).href); } } catch (e) { /* cross-origin */ } }
      const bad = [];
      for (const u of urls) { const res = await fetch(u, { cache: 'no-store' }); const b = await res.arrayBuffer(); if (res.status !== 200 || b.byteLength === 0) bad.push(res.status + ' ' + u); }
      return { n: urls.size, bad, missing: DT.Assets.missing.slice(), loaded: DT.Assets.loaded, total: DT.Assets.total };
    });
    check(`all ${r.n} referenced files answer 200 with a body (assets, scripts, css, manifest icons)`, r.bad.length === 0 && r.n > 60, r.bad.slice(0, 6));
    check(`DT.Assets: ${r.loaded}/${r.total} loaded, none missing`, r.missing.length === 0 && r.loaded === r.total, r.missing);
    const err = statuses.filter(s => s[0] >= 400);
    check(`no 404 / ≥ 400 response during play (${statuses.length} responses)`, err.length === 0, err.slice(0, 5));
    // no file name from the old game is requested
    const old = statuses.filter(s => /butterfly|mole|molehill|duck|garden|flower|bibi|morning|noon|sunset|night/i.test(s[1].replace(/\?.*$/, '')));
    check('no old-game asset (butterfly / mole / garden / morning…night) is requested', old.length === 0, old.slice(0, 5).map(s => s[1]));
    await close(P, check, 'assets');
  },

  async lang(check) {
    const P = await open(DEV.iphoneL, 'seed=4&age=4');
    await tapEl(P, '#scrTitle [data-lang="vi"]');
    let s = await W(P, () => ({ l1: document.getElementById('logo1').textContent, l2: document.getElementById('logo2').textContent, title: document.title, html: document.documentElement.lang,
      tag: document.getElementById('tagline').textContent, age: document.getElementById('titleAge').textContent, on: document.querySelector('#scrTitle [data-lang="vi"]').classList.contains('on') }));
    check('VI: logo "Rồng Bon / Vẽ Đường Kho Báu"', s.l1 === 'Rồng Bon' && /Vẽ Đường Kho Báu/.test(s.l2), s);
    check('VI: document title + <html lang>', /Rồng Bon/.test(s.title) && s.html === 'vi', s);
    check('VI: tagline + age label in Vietnamese with diacritics', VI_RE.test(s.tag) && VI_RE.test(s.age), s);
    check('VI: chip marked on', s.on);
    const wl = await W(P, () => DT.debug.voiceLog.slice(-1)[0]);
    check('VI: welcome line logged in vi', wl && wl.lang === 'vi' && VI_RE.test(wl.text), wl);
    await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
    const bub = await W(P, () => document.getElementById('bubbleText').textContent);
    check('VI: the bed prompt in the bubble has diacritics', VI_RE.test(bub) && !badText(bub), bub);
    const asks = await W(P, () => DT.debug.voiceLog.filter(e => e.lang === 'vi').length);
    check('VI: voice lines are in vi', asks > 0, asks);
    // wrong-path line in Vietnamese
    const wrongPts = await W(P, () => { const w = DT.debug.world, p = w.paths.find(q => !q.right && q.state === 'idle'); return p ? DT.debug.tracePoints(p.id).slice(0, 40) : null; });
    await drag(P, wrongPts); await sleep(300);
    const wline = await W(P, () => DT.debug.voiceLog.slice(-1)[0]);
    check('VI: the wrong-path line is Vietnamese', wline && VI_RE.test(wline.text), wline);
    // back to EN: Pause → Home → English chip
    await tapEl(P, '#btnPause'); await sleep(200); await tapEl(P, '#btnHome'); await sleep(200);
    await tapEl(P, '#scrTitle [data-lang="en"]');
    s = await W(P, () => ({ l1: document.getElementById('logo1').textContent, title: document.title, html: document.documentElement.lang, play: document.getElementById('btnPlay').getAttribute('aria-label') }));
    check('EN again: logo / title / lang', /Bon’s|Bon's/.test(s.l1) && /Treasure Trails/.test(s.title) && s.html === 'en', s);
    await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
    const bub2 = await W(P, () => document.getElementById('bubbleText').textContent);
    check('EN: the prompt is English (no Vietnamese diacritics)', !VI_RE.test(bub2) && !badText(bub2), bub2);
    // ?lang=vi URL flag
    await goto(P, 'lang=vi&seed=4');
    const t3 = await W(P, () => document.getElementById('logo1').textContent);
    check('?lang=vi shows Vietnamese', t3 === 'Rồng Bon', t3);
    await close(P, check, 'lang');
  },

  async text(check) {
    // visible DOM text on every screen in both languages: no garden-game leftovers; Vietnamese renders with its diacritics
    // (no tofu: each character's rendered glyph, in the element's own font stack, differs from the .notdef box)
    const visText = P => W(P, () => document.body.innerText);
    const tofu = (P, sel) => W(P, s => {
      const el = document.querySelector(s) || document.body, font = getComputedStyle(el).fontFamily;
      const cv = document.createElement('canvas'); cv.width = cv.height = 48; const g = cv.getContext('2d');
      const sig = ch => { g.clearRect(0, 0, 48, 48); g.font = `32px ${font}`; g.fillStyle = '#000'; g.textBaseline = 'middle'; g.fillText(ch, 4, 24); const d = g.getImageData(0, 0, 48, 48).data; let h = 0; for (let i = 3; i < d.length; i += 4) h = (h * 31 + d[i]) | 0; return h + ':' + Math.round(g.measureText(ch).width); };
      const box = new Set(['͸', '', '￰', '\u{10FFFD}'].map(sig));
      const chars = [...new Set(document.body.innerText.replace(/\s/g, ''))].filter(c => c.charCodeAt(0) > 127 && !/\p{Extended_Pictographic}/u.test(c));
      return { font, chars: chars.join(''), tofu: chars.filter(c => box.has(sig(c))) };
    }, sel);
    for (const lang of ['en', 'vi']) {
      const P = await open(DEV.iphoneP, `seed=6&age=4&lang=${lang}`);
      const RE = lang === 'en' ? OLD_EN : OLD_VI;
      const seen = [];
      const grab = async where => { const t = await visText(P); seen.push([where, t]); return t; };
      await grab('title');
      // settings
      const g = await center(P, '#btnParents'); await touch(P, 'touchStart', g.x, g.y); await sleep(2300); await touch(P, 'touchEnd'); await sleep(300);
      await grab('settings');
      if (lang === 'vi') { const tf = await tofu(P, '#scrSettings'); check(`vi settings: diacritics render (no tofu) — ${tf.chars.length} non-ASCII chars`, tf.tofu.length === 0 && VI_RE.test(tf.chars), tf); }
      await tapEl(P, '#btnSettingsDone'); await sleep(200);
      if (lang === 'vi') { const tf = await tofu(P, '.logo'); check('vi title: logo / tagline diacritics render (no tofu)', tf.tofu.length === 0 && VI_RE.test(tf.chars), tf); }
      // play: each chapter's first prompt bubble
      for (const [i, topic] of ['colors', 'shapes', 'count', 'animals'].entries()) {
        await startTopic(P, topic, { viaPlay: i === 0, lvl: i, minPaths: 2 });
        await grab('play ' + topic);
        if (lang === 'vi' && i === 0) { const tf = await tofu(P, '#bubbleText'); check('vi bubble: diacritics render (no tofu)', tf.tofu.length === 0 && VI_RE.test(tf.chars), tf); }
      }
      await tapEl(P, '#btnPause'); await sleep(200); await grab('pause'); await tapEl(P, '#btnResume'); await sleep(200);
      // Talk time
      await W(P, () => { const w = DT.debug.world; w.round = w.roundsPerLevel - 1; w._nextRound(); });
      await until(P, () => DT.debug.mode === 'talk', null, 8000).catch(() => {});
      await sleep(400); await grab('talk');
      const voice = await W(P, () => DT.debug.voiceLog.map(x => x.text));
      const hits = seen.map(([w, t]) => [w, (t.match(new RegExp(RE.source, 'gi')) || [])]).filter(x => x[1].length);
      check(`${lang}: no garden-game words in the visible text (title, settings, 4 chapters, pause, Talk)`, hits.length === 0, hits);
      const vh = voice.filter(t => RE.test(t));
      check(`${lang}: no garden-game words in what Bon said (${voice.length} lines)`, vh.length === 0, vh.slice(0, 4));
      if (lang === 'vi') check('vi: every screen shows Vietnamese diacritics', seen.every(([, t]) => VI_RE.test(t)), seen.filter(([, t]) => !VI_RE.test(t)).map(x => x[0]));
      await close(P, check, 'text ' + lang);
    }
    // every i18n string (both tables), not only the ones a session happens to show
    const P = await open(DEV.iphoneP, 'seed=6');
    const all = await W(P, () => { const I = DT.I18N; if (!I || !I.keys || !I.raw) return null; const out = []; for (const l of ['en', 'vi']) for (const k of I.keys(l)) { const v = I.raw(l, k); out.push([l, k, Array.isArray(v) ? v.join(' | ') : typeof v === 'string' ? v : JSON.stringify(v)]); } return out; });
    if (all) {
      const bad = all.filter(([l, , v]) => (l === 'en' ? OLD_EN : OLD_VI).test(v.replace(/\{\w+\}/g, '')));   // {flowers} etc. are param names
      check(`i18n tables: no garden-game words in any of ${all.length} strings`, bad.length === 0, bad.slice(0, 8).map(b => b[0] + ' ' + b[1] + ': ' + b[2].slice(0, 80)));
    } else check('i18n tables reachable for the word scan (DT.I18N.keys / raw)', false);
    await close(P, check, 'text i18n');
  },

  async gate(check) {
    for (const n of ['iphoneP', 'ipadL']) {
      const P = await open(DEV[n], 'seed=1');
      await tapEl(P, '#btnParents', 80); await sleep(400);
      check(`${n}: a short tap on the gear does NOT open settings`, !(await visible(P, 'scrSettings')));
      await tapEl(P, '#btnParents', 1000); await sleep(400);
      check(`${n}: a 1 s hold does NOT open settings`, !(await visible(P, 'scrSettings')));
      const g = await center(P, '#btnParents');
      await touch(P, 'touchStart', g.x, g.y); await sleep(1200);
      const prog = await W(P, () => +getComputedStyle(document.getElementById('btnParents')).getPropertyValue('--p') || 0);
      check(`${n}: the gear shows hold progress`, prog > 0.3 && prog < 1, prog);
      await sleep(1100); await touch(P, 'touchEnd'); await sleep(300);
      check(`${n}: a 2 s hold opens settings`, await visible(P, 'scrSettings'));
      check(`${n}: title hidden behind settings`, !(await visible(P, 'scrTitle')));
      await tapEl(P, '#btnSettingsDone'); await sleep(200);
      check(`${n}: Done closes settings`, !(await visible(P, 'scrSettings')) && await visible(P, 'scrTitle'));
      // a hold that slides off the gear is cancelled
      await touch(P, 'touchStart', g.x, g.y); await sleep(500); await touch(P, 'touchMove', g.x - 200, g.y + 200); await sleep(1900); await touch(P, 'touchEnd'); await sleep(200);
      check(`${n}: a hold that slides away is cancelled`, !(await visible(P, 'scrSettings')));
      await close(P, check, 'gate ' + n);
    }
  },

  async persist(check) {
    const P = await open(DEV.iphoneP, 'seed=1');
    const holdGear = async () => { const g = await center(P, '#btnParents'); await touch(P, 'touchStart', g.x, g.y); await sleep(2300); await touch(P, 'touchEnd'); await sleep(300); };
    await holdGear();
    check('settings open', await visible(P, 'scrSettings'));
    await tapEl(P, '#ageChips [data-age="6"]');
    await tapEl(P, '#scrSettings [data-lang="vi"]');
    await tapEl(P, '#inpName'); await P.page.keyboard.type('Mai'); await sleep(100);
    // volume slider: a real tap at 40 % of the track
    const r = await W(P, () => { const b = document.getElementById('optVolume').getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; });
    await tap(P, { x: r.x + r.w * 0.4, y: r.y });
    let vol = await W(P, () => +document.getElementById('optVolume').value);
    const realSlider = vol !== 100;
    if (!realSlider) {   // headless Chromium may not move a range input on a touch tap: fall back to a scripted input event
      await W(P, () => { const v = document.getElementById('optVolume'); v.value = 40; v.dispatchEvent(new Event('input', { bubbles: true })); });
      vol = 40;
    }
    check('volume slider moved (' + (realSlider ? 'real tap' : 'scripted input') + ')', vol >= 30 && vol <= 50, vol);
    await tapEl(P, '#btnSettingsDone'); await sleep(200);
    const saved = await W(P, () => JSON.parse(localStorage.getItem('dt:settings') || '{}'));
    check('saved under dt:settings', saved.age === 6 && saved.lang === 'vi' && saved.name === 'Mai' && Math.abs(saved.volume - vol / 100) < 0.01, saved);
    const ti = await W(P, () => document.getElementById('titleAge').textContent);
    check('title shows age 6 in Vietnamese', /6/.test(ti) && VI_RE.test(ti), ti);
    await goto(P, 'seed=1');
    let st = await W(P, () => DT.debug.getState().settings);
    check('reload: age / lang / name / volume restored', st.age === 6 && st.lang === 'vi' && st.name === 'Mai' && Math.abs(st.volume - vol / 100) < 0.01, st);
    const logo = await W(P, () => document.getElementById('logo1').textContent);
    check('reload: Vietnamese title', logo === 'Rồng Bon', logo);
    await holdGear();
    const ui = await W(P, () => ({ name: document.getElementById('inpName').value, vol: +document.getElementById('optVolume').value, on: [...document.querySelectorAll('#ageChips .chip.on')].map(c => c.dataset.age) }));
    check('reload: the settings panel shows the saved values', ui.name === 'Mai' && ui.on.join() === '6' && Math.abs(ui.vol - vol) <= 5, ui);
    await tapEl(P, '#btnSettingsDone');
    // URL flags are session-only
    await goto(P, 'seed=1&lang=en&age=3');
    const f = await W(P, () => ({ logo: document.getElementById('logo1').textContent, age: document.getElementById('titleAge').textContent, saved: JSON.parse(localStorage.getItem('dt:settings') || '{}') }));
    check('?lang=en&age=3 apply for this visit', /Bon’s|Bon's/.test(f.logo) && /3/.test(f.age), f);
    check('?lang / ?age are not saved', f.saved.lang === 'vi' && f.saved.age === 6, f.saved);
    // a parent changing only the name while ?age=3 is on must not save the flag's age
    await holdGear();
    const chipOn = await W(P, () => [...document.querySelectorAll('#ageChips .chip.on')].map(c => c.dataset.age).join());
    check('settings show the age being played (3) under ?age=3', chipOn === '3', chipOn);
    await tapEl(P, '#inpName'); await P.page.keyboard.press('End'); await P.page.keyboard.type('a'); await sleep(100);
    await tapEl(P, '#btnSettingsDone');
    const s2 = await W(P, () => JSON.parse(localStorage.getItem('dt:settings') || '{}'));
    check('editing the name under ?age=3 keeps the saved age 6 / lang vi', s2.age === 6 && s2.lang === 'vi' && s2.name === 'Maia', s2);
    // the played session uses the flag
    await startTopic(P, 'colors', { viaPlay: true });
    const age = await W(P, () => DT.debug.world.age);
    check('?age=3 session plays at age 3', age === 3, age);
    await goto(P, 'seed=1');
    st = await W(P, () => DT.debug.getState().settings);
    check('reload without flags: back to the saved age 6 / vi', st.age === 6 && st.lang === 'vi', st);
    await close(P, check, 'persist');
  },

  async volume(check) {
    const P = await open(DEV.ipadP, 'seed=3');
    await startTopic(P, 'colors', { viaPlay: true });   // a real tap: unlocks the AudioContext
    let g = await W(P, () => DT.debug.audio().gains());
    check('audio chain exists after the first tap', !!g, g);
    check('default volume 100 % → user gain 1.6', g && Math.abs(g.volume - 1) < 1e-6 && Math.abs(g.user - 1.6) < 0.05, g);
    await tapEl(P, '#btnPause'); await sleep(200);
    for (let i = 0; i < 3; i++) await tapEl(P, '#btnVolDown');
    await sleep(400);
    g = await W(P, () => Object.assign(DT.debug.audio().gains(), { label: document.getElementById('volLevel').textContent, voice: DT.Voice._volume }));
    check('pause −×3 → 70 %, user gain 1.12, voice volume 0.7', g.label === '70%' && Math.abs(g.volume - 0.7) < 1e-6 && Math.abs(g.user - 1.12) < 0.05 && Math.abs(g.voice - 0.7) < 1e-6, g);
    await tapEl(P, '#btnVolUp'); await sleep(400);
    g = await W(P, () => Object.assign(DT.debug.audio().gains(), { label: document.getElementById('volLevel').textContent }));
    check('pause + → 80 %', g.label === '80%' && Math.abs(g.volume - 0.8) < 1e-6 && Math.abs(g.user - 1.28) < 0.05, g);
    for (let i = 0; i < 10; i++) await tapEl(P, '#btnVolDown');
    await sleep(400);
    g = await W(P, () => Object.assign(DT.debug.audio().gains(), { label: document.getElementById('volLevel').textContent }));
    check('volume clamps at 0 % (user gain 0)', g.label === '0%' && g.volume === 0 && g.user < 0.01, g);
    for (let i = 0; i < 13; i++) await tapEl(P, '#btnVolUp');
    await sleep(400);
    g = await W(P, () => Object.assign(DT.debug.audio().gains(), { label: document.getElementById('volLevel').textContent, saved: JSON.parse(localStorage.getItem('dt:settings')).volume }));
    check('volume clamps at 100 % and is saved', g.label === '100%' && g.volume === 1 && g.saved === 1, g);
    await tapEl(P, '#btnVolDown'); await tapEl(P, '#btnVolDown'); await sleep(100);
    const sv = await W(P, () => ({ saved: JSON.parse(localStorage.getItem('dt:settings')).volume, slider: +document.getElementById('optVolume').value }));
    check('pause −/+ saved and mirrored on the settings slider', Math.abs(sv.saved - 0.8) < 1e-6 && sv.slider === 80, sv);
    // the debug gains: every node of the loud chain exists (DESIGN: compressor −18 dB / ratio 4, makeup 1.6 × volume)
    g = await W(P, () => DT.debug.audio().gains());
    const num = x => typeof x === 'number' && isFinite(x);
    check('debug audio gains: master / user / sfx / music / amb / flow numbers + compressor −18 dB, ratio 4, makeup 1.6',
      g && ['master', 'user', 'sfx', 'music', 'amb', 'flow', 'volume', 'makeup'].every(k => num(g[k])) && g.compressor && Math.abs(g.compressor.threshold + 18) < 0.01 && Math.abs(g.compressor.ratio - 4) < 0.01 && g.makeup === 1.6, g);
    // the volume survives a reload (before any tap: the setting is applied to DT.Audio and the voice)
    await tapEl(P, '#btnResume').catch(() => {});
    await goto(P, 'seed=3');
    const rv = await W(P, () => ({ saved: JSON.parse(localStorage.getItem('dt:settings')).volume, setting: DT.debug.getState().settings.volume, audio: DT.Audio.volume, voice: DT.Voice && DT.Voice._volume }));
    check('reload: volume 80 % restored (settings + DT.Audio.volume + voice volume)', Math.abs(rv.saved - 0.8) < 1e-6 && Math.abs(rv.setting - 0.8) < 1e-6 && Math.abs(rv.audio - 0.8) < 1e-6 && (rv.voice == null || Math.abs(rv.voice - 0.8) < 1e-6), rv);
    await startTopic(P, 'colors', { viaPlay: true });
    g = await W(P, () => DT.debug.audio().gains());
    check('reload + first tap: the chain plays at 80 % (user gain 1.28)', g && Math.abs(g.volume - 0.8) < 1e-6 && Math.abs(g.user - 1.28) < 0.05, g);
    await close(P, check, 'volume');
  },

  async trace(check) {
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'seed=5&age=4');
      await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
      const before = await W(P, () => ({ flowers: DT.debug.world.flowers, planted: DT.debug.world.planted.length, stars: DT.debug.world.stars }));
      const drags = await traceAll(P);
      const s = await W(P, () => { const w = DT.debug.world; return { phase: w.phase, complete: !!(w.rightPath && w.rightPath.st.complete) || w.phase !== 'trace', water: w.water.length, waterPts: w.water.reduce((a, q) => a + q.pts.length, 0), sprouts: w.sprouts.length, magic: w.magic }; });
      const e = await ev(P);
      check(`${n}: real drag starts the trace (traceStart)`, e.some(x => x.type === 'traceStart' && !x.magic), e.map(x => x.type).slice(0, 8));
      check(`${n}: real drag completes the right path`, s.complete && drags >= 1, s);
      check(`${n}: no magic rain needed`, !s.magic);
      check(`${n}: water ran along the path`, s.water >= 1 && s.waterPts >= 5, s);
      check(`${n}: sprouts popped`, s.sprouts >= 1 || e.some(x => x.type === 'sprout'), s.sprouts);
      check(`${n}: progress marks 25/50/75 %`, e.filter(x => x.type === 'traceProgress').length === 3, e.filter(x => x.type === 'traceProgress').map(x => x.total));
      check(`${n}: traceDone`, e.some(x => x.type === 'traceDone'));
      await waitEv(P, 'plant');
      const e2 = await ev(P);
      const after = await W(P, () => ({ flowers: DT.debug.world.flowers, planted: DT.debug.world.planted.length, stars: DT.debug.world.stars }));
      check(`${n}: reward (the flag pops up: bloom event)`,e2.some(x => x.type === 'bloom'), e2.map(x => x.type));
      check(`${n}: a sparkle comet flies + lights a lantern on the rope (fly / planted)`,e2.some(x => x.type === 'fly') && after.flowers === before.flowers + 1 && after.planted === before.planted + 1, { before, after });
      check(`${n}: no mistake counted`, !e2.some(x => x.type === 'wrong'));
      // the 2nd step: a wobbly finger (0.4 tol off the line) still completes
      await waitInteractive(P);
      const tol = await tolCss(P);
      await clearEv(P);
      await traceAll(P, 8, tol * 0.4);
      const s2 = await W(P, () => { const w = DT.debug.world; return { done: w.phase !== 'trace' || !!(w.rightPath && w.rightPath.st.complete), magic: w.magic }; });
      check(`${n}: a finger 0.4 × tol (${tol.toFixed(0)} px) off the line still completes`, s2.done && !s2.magic, s2);
      // the 2nd step is the last → Bon's splash + roundDone with 3 stars
      await waitEv(P, 'roundDone', 20000, 4);
      const e3 = await ev(P);
      const rd = e3.find(x => x.type === 'roundDone');
      check(`${n}: last step → loop-the-loop (splash) + roundDone 3★`, e3.some(x => x.type === 'splash') && rd && rd.stars === 3, rd);
      await close(P, check, 'trace ' + n);
    }
  },

  async fly(check) {
    // DESIGN §0.2: Bon rides the finger — perch → takeoff → ride (breath on) → hover on a lift → home → perch; round end = loop
    for (const [n, d] of Object.entries(DEV)) {
      const P = await open(d, 'seed=24&age=4');
      await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
      await resetSmp(P);
      const f0 = await W(P, () => DT.debug.world.bon.fly.state);
      check(`${n}: Bon waits on his rock (fly.state perch)`, f0 === 'perch', f0);
      const pts = await W(P, () => DT.debug.tracePoints());
      const half = Math.floor(pts.length * 0.55);
      await drag(P, pts.slice(0, half), { lift: false });
      await sleep(250);
      const mid = await W(P, () => { const w = DT.debug.world, F = w.bon.fly, B = w.bon.breath, L = w.layout; return { state: F.state, h: F.h, x: F.x, y: F.y, W: L.W, H: L.H, breath: B.on, seq: window.__smp.fly.slice(), breathRide: window.__smp.breathRide, press: !!w._press, total: w.rightPath.st.total }; });
      const iT = mid.seq.indexOf('takeoff'), iR = mid.seq.indexOf('ride');
      check(`${n}: a real touch trace → fly goes perch → takeoff → ride`, mid.seq[0] === 'perch' && iT > 0 && iR > iT && mid.state === 'ride', mid.seq);
      check(`${n}: breath.on > 0 while riding (max ${mid.breathRide.toFixed(2)})`, mid.breathRide > 0 && mid.breath > 0, { breath: mid.breath, breathRide: mid.breathRide });
      check(`${n}: fly.h within 96..150 px and Bon on screen while riding`, mid.h >= 96 && mid.h <= 150 && mid.x >= 0 && mid.x <= mid.W && mid.y >= 0 && mid.y <= mid.H, mid);
      // lift mid-route → hover above the trail end (bobbing)
      await touch(P, 'touchEnd'); await sleep(350);
      const hv = await W(P, () => DT.debug.world.bon.fly.state);
      check(`${n}: finger lifted mid-route → hover`, hv === 'hover', hv);
      // finish the route → home ≈ 0.5 s after traceDone → perch (with a landing squash)
      await traceAll(P);
      await W(P, () => DT.debug.setSpeed(2));
      const back = await until(P, () => DT.debug.world.bon.fly.state === 'perch' && window.__smp.fly.includes('home'), null, 10000).then(() => true, () => false);
      await W(P, () => DT.debug.setSpeed(1));
      const s1 = await smp(P);
      const fe = await evs(P, 'bonFly');
      check(`${n}: after traceDone Bon flies home and lands (… → home → perch)`, back && s1.fly.lastIndexOf('home') > s1.fly.lastIndexOf('ride') && s1.fly[s1.fly.length - 1] === 'perch', s1.fly);
      check(`${n}: a bonFly event for every state change (${fe.length})`, fe.length >= 4 && ['takeoff', 'ride', 'home', 'perch'].every(st => fe.some(e => e.state === st)), fe.map(e => e.state));
      check(`${n}: Bon never left the screen`, s1.off === 0, s1.offAt);
      // the round end: the splash event happens at the top of the loop-the-loop (fly.state 'loop'), on screen
      await waitInteractive(P);
      await resetSmp(P);
      await traceAll(P);
      await waitEv(P, 'roundDone', 20000, 2);
      const sp = await W(P, () => { const e = window.__emitFly.find(x => x.type === 'splash'), ev = window.__ev.find(x => x.type === 'splash'), L = DT.debug.world.layout; return { e, ev: ev && { x: ev.x, y: ev.y }, W: L.W, H: L.H, seq: window.__smp.fly.slice() }; });
      check(`${n}: round end: splash emitted with fly.state 'loop'`, sp.e && sp.e.fly === 'loop' && sp.seq.includes('loop'), sp);
      check(`${n}: … the firework point is on screen`, sp.ev && sp.ev.x >= 0 && sp.ev.x <= sp.W && sp.ev.y >= 0 && sp.ev.y <= sp.H, sp.ev);
      await W(P, () => DT.debug.setSpeed(3));
      const landed = await until(P, () => DT.debug.world.bon.fly.state === 'perch', null, 10000).then(() => true, () => false);
      await W(P, () => DT.debug.setSpeed(1));
      const s2 = await smp(P);
      check(`${n}: … then lands back on his rock (perch), never off screen`, landed && s2.off === 0, { seq: s2.fly, offAt: s2.offAt });
      await close(P, check, 'fly ' + n);
    }
    // a tap on a FLYING Bon is ignored (pokeBon only when perched); the 2nd finger never disturbs the trace
    {
      const P = await open(DEV.ipadL, 'seed=25&age=4');
      await startTopic(P, 'colors', { minPaths: 2 });
      const pts = await W(P, () => DT.debug.tracePoints());
      await drag(P, pts.slice(0, Math.floor(pts.length * 0.4)));
      await sleep(300);
      const st = await W(P, () => DT.debug.world.bon.fly.state);
      const b = await W(P, () => { const F = DT.debug.world.bon.fly; return DT.debug.toScreen(F.x, F.y); });
      await clearEv(P);
      await tap(P, b); await sleep(200);
      const e = await ev(P);
      check(`a tap on Bon while he flies (${st}) is not a pokeBon / mistake`, st !== 'perch' && !e.some(x => x.type === 'pokeBon' || x.type === 'wrong'), { st, ev: e.map(x => x.type) });
      await close(P, check, 'fly poke');
    }
  },

  async wrong(check) {
    for (const n of ['iphoneL', 'ipadP']) {
      const P = await open(DEV[n], 'seed=7&age=4');
      await startTopic(P, 'shapes', { minPaths: 2 });
      const wid = await W(P, () => DT.debug.world.paths.find(q => !q.right && q.state === 'idle').id);
      const pts = await W(P, id => DT.debug.tracePoints(id), wid);
      const m0 = await W(P, () => ({ misses: DT.debug.world.misses, stars: DT.debug.world.stars }));
      // slide a bit along the wrong path (≈ 120 logical px: the wrong-slide threshold is ≈ 34 CSS px since the playtest fix), keep the finger down; sample flash / wobble / mood in the page
      const vs = await W(P, () => DT.debug.view().s);
      await resetSmp(P);
      await W(P, () => { window.__wr = { oops: false }; window.__wrT = setInterval(() => { if (DT.debug.world.bon.mood === 'oops') window.__wr.oops = true; }, 5); });
      const k = arcIndex(pts, 120 * vs);
      await drag(P, pts.slice(0, k + 1), { lift: false, every: 1 });
      await sleep(300);
      // wob / flash are sampled at every fixed world step (window.__smp), not by a timer
      const mid = await W(P, id => { clearInterval(window.__wrT); const w = DT.debug.world; return Object.assign({ misses: w.misses, water: w.water.reduce((a, q) => a + q.pts.length, 0), total: w.rightPath.st.total, flash: window.__smp.flash[id] || 0, wob: window.__smp.wob[id] || 0 }, window.__wr); }, wid);
      check(`${n}: a slide ≥ 36 px along a WRONG path is a mistake`, mid.misses === m0.misses + 1, mid);
      check(`${n}: the wrong path wobbles (≥ 5 px) + flashes`, mid.flash > 0.5 && mid.wob * (await W(P, () => DT.debug.world.layout.bed.s)) >= 5, mid);
      check(`${n}: no water on the right path`, mid.water === 0 && mid.total === 0, mid);
      check(`${n}: Bon says oops`, mid.oops, mid);
      // keep sliding to the end of the wrong path: the press is consumed → still one mistake
      await drag(P, pts.slice(k), { start: false, every: 2 });
      await sleep(300);
      const e = await ev(P);
      const end = await W(P, () => ({ misses: DT.debug.world.misses, stars: DT.debug.world.stars, total: DT.debug.world.rightPath.st.total }));
      check(`${n}: the rest of the same slide is not a 2nd mistake`, end.misses === m0.misses + 1 && e.filter(x => x.type === 'wrong').length === 1, end);
      const we = e.find(x => x.type === 'wrong');
      check(`${n}: wrong event names what was traced and what to find`, we && we.got && we.want && we.got.nameValue !== we.want.nameValue, we && { got: we.got, want: we.want });
      const line = await W(P, () => DT.debug.voiceLog.slice(-3).map(x => x.text));
      check(`${n}: Bon says a kind line (no "no" / "wrong")`, line.length && !line.some(t => /\b(no|wrong|bad)\b/i.test(t)), line);
      check(`${n}: stars never go down on a mistake`, end.stars >= m0.stars, end);
      // a slide on a wrong path that is short (< 36 px) is NOT a mistake
      await sleep(1600);
      const wid2 = await W(P, () => { const w = DT.debug.world; return (w.paths.find(q => !q.right && q.state === 'idle') || {}).id; });
      const p2 = await W(P, id => DT.debug.tracePoints(id), wid2);
      const k2 = arcIndex(p2, 20 * vs);
      await clearEv(P);
      await drag(P, p2.slice(0, k2 + 1), { every: 1, gap: 40 }); await sleep(200);
      const e4 = await ev(P);
      check(`${n}: a 20 logical-px slide from a wrong start is not a mistake`, !e4.some(x => x.type === 'wrong'), e4.map(x => x.type));
      // a finger that lands INSIDE the start circle a little way along a wrong path (≈ 40 px from its start dot) and rolls
      // 4 px — a sloppy tap — must stay a name tap, never a mistake (the 36 px rule is about the slide)
      await sleep(1600);
      const p3 = await W(P, id => DT.debug.tracePoints(id), wid2);
      const i40 = arcIndex(p3, 40 * vs), i44 = arcIndex(p3, 44 * vs);
      const inStart = await W(P, ({ id, x, y }) => { const w = DT.debug.world, v = DT.debug.view(), h = w.headScreen(id); const lx = (x - v.left) / v.s, ly = (y - v.top) / v.s; return Math.hypot(lx - h.x, ly - h.y) <= w.startR * w.layout.bed.s; }, { id: wid2, x: p3[i40][0], y: p3[i40][1] });
      await clearEv(P);
      await touch(P, 'touchStart', p3[i40][0], p3[i40][1]); await sleep(40);
      await touch(P, 'touchMove', p3[i44][0], p3[i44][1]); await sleep(40);
      await touch(P, 'touchEnd'); await sleep(200);
      const e5 = await ev(P);
      check(`${n}: a sloppy tap 40 px along a wrong path (inside the start circle: ${inStart}) + 4 px roll is a nameTap, not a mistake`, !e5.some(x => x.type === 'wrong'), e5.map(x => x.type));
      const mAfter = await W(P, () => DT.debug.world.misses);
      // the right path still completes afterwards and the round gets 2 stars
      await traceAll(P);
      await waitEv(P, 'stepDone', 15000, 4);
      await waitInteractive(P);
      await traceAll(P);
      await waitEv(P, 'roundDone', 20000, 4);
      const rd = (await evs(P, 'roundDone'))[0];
      check(`${n}: stars follow the misses (${mAfter} → ${mAfter <= 0 ? 3 : mAfter === 1 ? 2 : 1}★)`, rd && rd.stars === (rd.misses <= 0 ? 3 : rd.misses === 1 ? 2 : 1) && rd.misses === mAfter, rd);
      await close(P, check, 'wrong ' + n);
    }
  },

  async nametap(check) {
    const P = await open(DEV.iphoneP, 'seed=8&age=4');
    await startTopic(P, 'colors', { minPaths: 2 });
    const ids = await W(P, () => { const w = DT.debug.world; return { right: w.rightPath.id, wrong: w.paths.find(q => !q.right && q.state === 'idle').id }; });
    const m0 = await W(P, () => DT.debug.world.misses);
    await tap(P, await W(P, id => DT.debug.headScreen(id), ids.wrong)); await sleep(150);
    let e = await ev(P);
    const nt = e.find(x => x.type === 'nameTap');
    check('tap on a WRONG start → nameTap (right: false)', nt && nt.right === false && nt.id === ids.wrong, e.map(x => x.type));
    check('… is not a mistake', (await W(P, () => DT.debug.world.misses)) === m0 && !e.some(x => x.type === 'wrong'));
    const said = await W(P, () => DT.debug.voiceLog.slice(-1)[0].text);
    check('… Bon names that path', !badText(said), said);
    await sleep(1600); await clearEv(P);
    await tap(P, await W(P, id => DT.debug.headScreen(id), ids.right)); await sleep(150);
    e = await ev(P);
    const s = await W(P, () => ({ total: DT.debug.world.rightPath.st.total, water: DT.debug.world.water.reduce((a, q) => a + q.pts.length, 0), misses: DT.debug.world.misses }));
    check('tap on the RIGHT start → nameTap (right: true)', e.some(x => x.type === 'nameTap' && x.right === true), e.map(x => x.type));
    check('… no progress, no water (a tap is never water)', s.total === 0 && s.water === 0, s);
    check('… no mistake', s.misses === m0);
    // a still hold on a start also names it
    await sleep(1600); await clearEv(P);
    const h = await W(P, id => DT.debug.headScreen(id), ids.wrong);
    await tap(P, h, 900); await sleep(150);
    e = await ev(P);
    check('a still 0.9 s hold on a start names it', e.some(x => x.type === 'nameTap' && x.id === ids.wrong) && !e.some(x => x.type === 'wrong'), e.map(x => x.type));
    await close(P, check, 'nametap');
    // small phone (iPhone landscape, view scale 0.55): a tap whose finger rolls ≈ 14 pt ACROSS the path (not along it) is
    // still a tap — main.js sets world.tapMoveMin = max(24, 18 / view.s) for exactly this
    const Q = await open(DEV.iphoneL, 'seed=8&age=4');
    await startTopic(Q, 'colors', { minPaths: 2 });
    const q = await W(Q, () => { const w = DT.debug.world, p = w.paths.find(x => !x.right && x.state === 'idle'), pts = DT.debug.tracePoints(p.id);
      const a = pts[0], b = pts[Math.min(6, pts.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { id: p.id, x: a[0], y: a[1], nx: -(b[1] - a[1]) / L, ny: (b[0] - a[0]) / L, s: DT.debug.view().s, tmm: w.tapMoveMin }; });
    await touch(Q, 'touchStart', q.x, q.y); await sleep(40);
    await touch(Q, 'touchMove', q.x + q.nx * 7, q.y + q.ny * 7); await sleep(40);
    await touch(Q, 'touchMove', q.x + q.nx * 14, q.y + q.ny * 14); await sleep(40);
    await touch(Q, 'touchEnd'); await sleep(200);
    const eq = await ev(Q);
    check(`iPhone landscape: a tap rolling 14 pt (${(14 / q.s).toFixed(0)} logical px; tapMoveMin ${q.tmm && q.tmm.toFixed(0)}) on a start still names it`, eq.some(x => x.type === 'nameTap'), eq.map(x => x.type));
    await close(Q, check, 'nametap small phone');
  },

  async offtap(check) {
    for (const n of ['iphoneL', 'ipadL']) {
      const P = await open(DEV[n], 'seed=9&age=4');
      await startTopic(P, 'shapes', { minPaths: 2 });
      const m0 = await W(P, () => DT.debug.world.misses);
      const p = await offBedPoint(P);
      await tap(P, p); await sleep(200);
      const e = await ev(P);
      check(`${n}: a tap on the bed away from every start → offTap (${p.dist.toFixed(0)} px from a path)`, e.some(x => x.type === 'offTap'), e.map(x => x.type));
      check(`${n}: … not a mistake, no progress`, (await W(P, () => DT.debug.world.misses)) === m0 && (await total(P)) === 0);
      // a slide on the bed that follows nothing → offPath (not a mistake)
      await sleep(1000); await clearEv(P);
      await drag(P, [[p.x, p.y], [p.x + 20, p.y + 5], [p.x + 40, p.y + 8], [p.x + 60, p.y + 6]], { every: 1, gap: 30 }); await sleep(200);
      const e2 = await ev(P);
      check(`${n}: a slide on empty bed → offPath, never wrong`, e2.some(x => x.type === 'offPath') && !e2.some(x => x.type === 'wrong'), e2.map(x => x.type));
      // a tap off the bed (sky) → soft, never offTap
      await sleep(500); await clearEv(P);
      const sky = await W(P, () => { const w = DT.debug.world, B = w.layout.bed, L = w.layout; const x = B.x + B.w / 2, y = Math.max(L.ins.top + 5, (L.bubble.y + L.bubble.h + B.y - L.frame - 30) / 2); return Object.assign(DT.debug.toScreen(x, B.y - L.frame - 45), { on: w._onBed(x, B.y - L.frame - 45) }); });
      if (!sky.on) {
        const tgt = await W(P, s => { const el = document.elementFromPoint(s.x, s.y); return el && el.id; }, sky);
        if (tgt === 'game') {
          await tap(P, sky); await sleep(150);
          const e3 = await ev(P);
          check(`${n}: a tap above the bed is soft (no offTap, no mistake)`, !e3.some(x => x.type === 'offTap' || x.type === 'wrong'), e3.map(x => x.type));
        }
      }
      await close(P, check, 'offtap ' + n);
    }
  },

  async lift(check) {
    const P = await open(DEV.ipadL, 'seed=10&age=4');
    await startTopic(P, 'colors', { minPaths: 2 });
    const pts = await W(P, () => DT.debug.tracePoints());
    const half = pts.slice(0, Math.floor(pts.length * 0.5));
    await drag(P, half); await sleep(150);
    const t1 = await total(P);
    const e = await ev(P);
    check('half a drag then lift: progress kept', t1 > 0.3 && t1 < 0.7, t1);
    check('… tracePause event', e.some(x => x.type === 'tracePause'), e.map(x => x.type));
    await sleep(1500);
    const t2 = await W(P, () => ({ total: DT.debug.world.rightPath.st.total, drop: DT.debug.world.drop.state, water: DT.debug.world.water.reduce((a, q) => a + q.pts.length, 0) }));
    check('1.5 s later the progress is still there (water kept, drop waits at the head)', Math.abs(t2.total - t1) < 1e-9 && t2.water > 3 && t2.drop === 'head', t2);
    // pressing at the ORIGINAL start again and sliding a little never loses progress
    await clearEv(P);
    await drag(P, pts.slice(0, 8), { every: 1 }); await sleep(150);
    const t3 = await total(P);
    check('a new slide from the original start does not lose progress', t3 >= t1 - 1e-9, { t1, t3 });
    const e3 = await ev(P);
    check('… and is not a mistake', !e3.some(x => x.type === 'wrong'), e3.map(x => x.type));
    // resume from the water end (the head) with a real drag → completes
    await clearEv(P);
    const head = await W(P, () => DT.debug.headScreen());
    const rest = await W(P, () => DT.debug.tracePoints());
    check('remaining points start at the head', Math.hypot(rest[0][0] - head.x, rest[0][1] - head.y) < 30, { head, first: rest[0] });
    await drag(P, rest); await sleep(150);
    const e4 = await ev(P);
    const st = e4.find(x => x.type === 'traceStart');
    check('resuming from the water end continues (traceStart resume) and completes', st && st.resume && e4.some(x => x.type === 'traceDone'), e4.map(x => x.type));
    await close(P, check, 'lift');
  },

  async multistroke(check) {
    for (const [topic, age, n] of [['letters', 5, 'ipadP'], ['count', 5, 'iphoneL']]) {
      const P = await open(DEV[n], `seed=12&age=${age}`);
      let strokes = 1, tries = 0;
      await startTopic(P, topic, { lvl: 1, round: 1, minPaths: 2 });
      // find a step whose right glyph has ≥ 2 strokes (letters such as A / E / H, numerals such as 4 / 5 / 10)
      for (; tries < 12; tries++) {
        strokes = await W(P, () => DT.debug.world.rightPath.path.strokes.length);
        if (strokes >= 2) break;
        await W(P, r => { const w = DT.debug.world; w.startLevel(1); w.round = r; DT.debug.setSpeed(6); }, 1 + (tries % 3));
        await until(P, () => DT.debug.world.interactive && DT.debug.world.paths.length >= 2);
        await W(P, () => DT.debug.setSpeed(1)); await sleep(150); await clearEv(P);
      }
      if (strokes < 2) { check(`${topic}: found a multi-stroke glyph`, false, tries); await close(P, check, 'multistroke ' + topic); continue; }
      const val = await W(P, () => DT.debug.world.rightPath.nameValue);
      const drags = await traceAll(P, 10);
      await sleep(150);
      const e = await ev(P);
      const done = e.some(x => x.type === 'traceDone');
      check(`${topic} age ${age}: "${val}" (${strokes} strokes) traced with ${drags} real drags`, done && drags === strokes, { drags, strokes });
      check(`${topic}: strokeDone for every stroke but the last`, e.filter(x => x.type === 'strokeDone').length === strokes - 1, e.filter(x => x.type === 'strokeDone').map(x => x.i));
      check(`${topic}: a traceStart per stroke`, e.filter(x => x.type === 'traceStart').length === strokes, e.filter(x => x.type === 'traceStart').length);
      check(`${topic}: one water stroke per glyph stroke`, (await W(P, () => DT.debug.world.water.length)) === strokes);
      check(`${topic}: no magic rain / no mistake`, !(await W(P, () => DT.debug.world.magic)) && !e.some(x => x.type === 'wrong'));
      await close(P, check, 'multistroke ' + topic);
    }
  },

  async count(check) {
    for (const [lang, n] of [['en', 'iphoneP'], ['vi', 'ipadL']]) {
      const P = await open(DEV[n], `seed=13&age=4&lang=${lang}`);
      await startTopic(P, 'count', { lvl: 2, round: 2, minPaths: 2 });
      const N = await W(P, () => +DT.debug.world.stepInfo.count || +DT.debug.world.rightPath.nameValue);
      const L0 = await W(P, () => DT.debug.voiceLog.length);
      await traceAll(P);
      await waitEv(P, 'countDone', 20000, 1.5);
      await sleep(300);
      const e = await ev(P);
      const counts = e.filter(x => x.type === 'count');
      const w = await W(P, () => DT.debug.world.counts.map(c => ({ popped: c.popped })));
      check(`${lang}: count ${N}: N count events (1..N)`, counts.length === N && counts.map(c => c.i).join() === Array.from({ length: N }, (_, i) => i + 1).join(), counts.map(c => c.i));
      check(`${lang}: N gold coins on the numeral`, w.length === N && w.every(c => c.popped), w.length);
      const lines = await W(P, ({ L0, N, lang }) => { const want = []; for (let i = 1; i <= N; i++) want.push(DT.I18N.sayCount(lang, i)); const got = DT.debug.voiceLog.slice(L0).map(x => x.text); return { want, got }; }, { L0, N, lang });
      // the N count lines, in order, among the voice lines
      let j = 0; for (const t of lines.got) if (j < lines.want.length && t === lines.want[j]) j++;
      check(`${lang}: N count lines said in order (${lines.want.join(' ')})`, j === N, lines.got);
      check(`${lang}: "N coins!" after counting`, e.some(x => x.type === 'countDone' && x.n === N));
      if (lang === 'vi') check('vi: count lines have diacritics', lines.want.some(t => VI_RE.test(t)), lines.want);
      await close(P, check, 'count ' + lang);
    }
  },

  async animals(check) {
    const P = await open(DEV.iphoneL, 'seed=14&age=4');
    await startTopic(P, 'animals', { lvl: 3, round: 1, minPaths: 2 });
    const rid = await W(P, () => DT.debug.world.rightPath.id);
    await W(P, id => { window.__hop = 0; window.__hopT = setInterval(() => { const g = DT.debug.world.goals.find(q => q.pathId === id); if (g) window.__hop = Math.max(window.__hop, g.hop); }, 10); }, rid);
    const goal = await W(P, id => { const g = DT.debug.world.goals.find(q => q.pathId === id); return g && { kind: g.kind, animal: g.animal }; }, rid);
    check('the right road ends at an animal', goal && goal.kind === 'animal' && !!goal.animal, goal);
    await traceAll(P);
    await waitEv(P, 'plant', 15000, 1);
    const e = await ev(P);
    const hop = await W(P, () => { clearInterval(window.__hopT); return window.__hop; });
    const cr = e.find(x => x.type === 'critter');
    check('critter event for the right animal', cr && cr.animal === goal.animal, cr);
    check('the goal animal hops (≥ 20 picture px)', hop >= 20, hop);
    const others = await W(P, id => DT.debug.world.goals.filter(q => q.pathId !== id).map(g => g.hop), rid);
    check('the other animals do not hop', others.every(h => h === 0), others);
    await close(P, check, 'animals');
  },

  async talk(check) {
    for (const right of [true, false]) {
      const P = await open(DEV.ipadL, 'seed=15&age=4');
      await startTopic(P, 'shapes', { minPaths: 2 });
      await W(P, () => { const w = DT.debug.world; w.round = w.roundsPerLevel - 1; w._nextRound(); });
      await until(P, () => DT.debug.mode === 'talk', null, 8000);
      await sleep(400);
      const info = await W(P, () => { const t = DT.debug.world.talk; return { answer: t.answer, ids: t.choices.map(c => c.id), stars: DT.debug.world.stars, hud: +document.getElementById('hudStars').textContent }; });
      const pick = right ? info.answer : info.ids.find(i => i !== info.answer);
      check(`talk (${right ? 'right' : 'wrong'}): Talk panel visible with ${info.ids.length} choices`, await visible(P, 'scrTalk') && info.ids.length >= 2, info);
      const q = await W(P, () => document.getElementById('talkQ').textContent);
      check('talk question text', !badText(q), q);
      await tapEl(P, `#talkChoices button[data-id="${pick}"]`); await sleep(300);
      const e = await evs(P, 'talkResult');
      check(`talk: a real tap on the ${right ? 'right' : 'wrong'} picture answers (${right ? 'correct' : 'not correct'})`, e.length === 1 && e[0].correct === right && e[0].choiceId === pick, e);
      const cls = await W(P, p => [...document.querySelectorAll('#talkChoices button')].map(b => b.dataset.id + ':' + b.className).join(' '), pick);
      check('talk: the answer is marked', right ? /right/.test(cls) : /wrongpick/.test(cls) && /right/.test(cls), cls);
      await sleep(1200);
      const s = await W(P, () => ({ stars: DT.debug.world.stars, hud: +document.getElementById('hudStars').textContent }));
      check(`talk: stars ${right ? '+1' : 'unchanged'} (never down)`, right ? s.stars === info.stars + 1 : s.stars === info.stars, { before: info.stars, after: s.stars });
      // a 2nd tap is ignored
      await tapEl(P, `#talkChoices button[data-id="${info.ids.find(i => i !== pick)}"]`).catch(() => {}); await sleep(200);
      check('talk: a 2nd tap is ignored', (await evs(P, 'talkResult')).length === 1);
      await W(P, () => DT.debug.setSpeed(4));
      const nextLevel = await until(P, () => DT.debug.world.level === 1 && DT.debug.mode === 'play', null, 15000).then(() => true, () => false);
      check('talk: the next chapter starts', nextLevel, await state(P));
      await close(P, check, 'talk ' + (right ? 'right' : 'wrong'));
    }
  },

  async pause(check) {
    const P = await open(DEV.iphoneP, 'seed=16&age=4');
    await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
    await tapEl(P, '#btnPause'); await sleep(200);
    check('a real tap on ⏸ pauses', (await W(P, () => DT.debug.mode)) === 'paused' && await visible(P, 'scrPause'));
    const t0 = await W(P, () => DT.debug.world.time); await sleep(600);
    const t1 = await W(P, () => DT.debug.world.time);
    check('the world is frozen while paused', t1 === t0, { t0, t1 });
    // a tap on the dimmed pause screen does not reach the bed
    await clearEv(P);
    const hp = await W(P, () => {   // a point on the bed (behind the dim pause screen) that is not on a pause-menu button
      const w = DT.debug.world, B = w.layout.bed, pts = [DT.debug.headScreen()].concat(DT.debug.tracePoints().map(q => ({ x: q[0], y: q[1] })));
      for (let gx = 1; gx < 10; gx++) for (let gy = 1; gy < 10; gy++) pts.push(DT.debug.toScreen(B.x + B.w * gx / 10, B.y + B.h * gy / 10));
      return pts.find(p => { const el = document.elementFromPoint(p.x, p.y); return el && !el.closest('button'); });
    });
    const what = await W(P, p => document.elementFromPoint(p.x, p.y).id || document.elementFromPoint(p.x, p.y).className, hp);
    await tap(P, hp); await sleep(150);
    check(`touches on the pause screen (${what}) never reach the bed`, (await ev(P)).length === 0 && (await W(P, () => DT.debug.mode)) === 'paused');
    await tapEl(P, '#btnResume'); await sleep(300);
    check('Resume → play', (await W(P, () => DT.debug.mode)) === 'play' && !(await visible(P, 'scrPause')));
    await sleep(500);
    const rl = await W(P, () => DT.debug.voiceLog.slice(-1)[0].text);
    const bub = await W(P, () => document.getElementById('bubbleText').textContent);
    check('Resume repeats the question', rl === bub, { rl, bub });
    // pause in the middle of a trace (2nd finger on ⏸ while the 1st is down): progress kept, the press cancelled
    const pts = await W(P, () => DT.debug.tracePoints());
    await drag(P, pts.slice(0, Math.floor(pts.length * 0.4)), { lift: false });
    const tA = await total(P);
    const pb = await center(P, '#btnPause');
    const L = pts[Math.floor(pts.length * 0.4) - 1];
    await touchRaw(P, 'touchStart', [{ x: L[0], y: L[1], id: 1 }, { x: pb.x, y: pb.y, id: 2 }]); await sleep(70);
    await touchRaw(P, 'touchEnd', [{ x: L[0], y: L[1], id: 1 }]); await sleep(250);
    const m = await W(P, () => DT.debug.mode);
    check('a 2nd finger on ⏸ during a trace pauses', m === 'paused', m);
    if (m !== 'paused') await W(P, () => document.getElementById('btnPause').click());
    await touch(P, 'touchEnd'); await sleep(150);
    const tB = await W(P, () => ({ total: DT.debug.world.rightPath.st.total, press: !!DT.debug.world._press }));
    check('pause mid-trace: progress kept, press cancelled', Math.abs(tB.total - tA) < 1e-9 && tA > 0.2 && !tB.press, { tA, tB });
    await tapEl(P, '#btnResume'); await sleep(400);
    await clearEv(P);
    await traceAll(P);
    const e = await ev(P);
    check('after resume the trace continues from the water end and completes', e.some(x => x.type === 'traceStart' && x.resume) && e.some(x => x.type === 'traceDone'), e.map(x => x.type));
    // Home from pause → title
    await tapEl(P, '#btnPause'); await sleep(200); await tapEl(P, '#btnHome'); await sleep(300);
    check('Home → title', (await W(P, () => DT.debug.mode)) === 'title' && await visible(P, 'scrTitle') && !(await visible(P, 'hud')));
    await close(P, check, 'pause');
  },

  async visibility(check) {
    const P = await open(DEV.ipadP, 'seed=17&age=4');
    await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
    const pts = await W(P, () => DT.debug.tracePoints());
    await drag(P, pts.slice(0, Math.floor(pts.length * 0.4)), { lift: false });
    const tA = await total(P);
    const hide = h => W(P, h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true); await sleep(300);
    const s = await W(P, () => ({ mode: DT.debug.mode, press: !!DT.debug.world._press, total: DT.debug.world.rightPath.st.total, ctx: DT.Audio.ctx && DT.Audio.ctx.state }));
    check('app to background → paused', s.mode === 'paused', s);
    check('… the finger press is cancelled, progress kept', !s.press && Math.abs(s.total - tA) < 1e-9 && tA > 0.2, { tA, s });
    check('… audio suspended', s.ctx === 'suspended' || s.ctx == null || s.ctx === 'closed', s.ctx);
    await touch(P, 'touchMove', pts[Math.floor(pts.length * 0.6)][0], pts[Math.floor(pts.length * 0.6)][1]); await touch(P, 'touchEnd'); await sleep(100);
    check('a stale finger after backgrounding adds no progress', Math.abs((await total(P)) - tA) < 1e-9);
    await hide(false); await sleep(400);
    const s2 = await W(P, () => ({ mode: DT.debug.mode, pause: !document.getElementById('scrPause').classList.contains('hidden') }));
    check('back to foreground: still paused (child resumes)', s2.mode === 'paused' && s2.pause, s2);
    await tapEl(P, '#btnResume'); await sleep(300);
    await clearEv(P); await traceAll(P);
    check('… then the trace completes from the water end', (await ev(P)).some(x => x.type === 'traceDone'));
    await close(P, check, 'visibility');
  },

  async rotate(check) {
    for (const [a, b] of [['iphoneP', 'iphoneL'], ['ipadL', 'ipadP']]) {
      const P = await open(DEV[a], 'seed=18&age=4');
      await startTopic(P, 'shapes', { minPaths: 2 });
      const pts = await W(P, () => DT.debug.tracePoints());
      await drag(P, pts.slice(0, Math.floor(pts.length * 0.45)), { lift: false });
      const tA = await total(P);
      const flyBefore = await W(P, () => DT.debug.world.bon.fly.state);
      check(`${a}→${b}: Bon is riding the finger before the rotation`, flyBefore === 'ride' || flyBefore === 'takeoff', flyBefore);
      await clearEv(P); await resetSmp(P);
      await P.page.setViewportSize(DEV[b].viewport);
      await sleep(700);
      await W(P, () => DT.debug.setSpeed(3));
      const home = await until(P, () => DT.debug.world.bon.fly.state === 'perch', null, 8000).then(() => true, () => false);
      await W(P, () => DT.debug.setSpeed(1));
      const fs1 = await W(P, () => { const w = DT.debug.world, F = w.bon.fly, L = w.layout, Pp = w._perch ? w._perch() : null; return { seq: window.__smp.fly, off: window.__smp.off, offAt: window.__smp.offAt, x: F.x, y: F.y, W: L.W, H: L.H, perch: Pp, d: Pp ? Math.hypot(F.x - Pp.x, F.y - Pp.y) : null }; });
      check(`${a}→${b}: Bon flies home / snaps to his rock (fly → perch on the NEW perch)`, home && fs1.seq[fs1.seq.length - 1] === 'perch' && (fs1.d == null || fs1.d < 2), fs1);
      check(`${a}→${b}: Bon never leaves the screen during the rotation`, fs1.off === 0 && fs1.x >= 0 && fs1.x <= fs1.W && fs1.y >= 0 && fs1.y <= fs1.H, fs1);
      const s = await W(P, () => {
        const w = DT.debug.world, B = w.layout.bed, F = w.layout.frame, L = w.layout, v = DT.debug.view();
        let out = 0, n = 0;
        for (const p of w.paths) for (const st of w.pathScreenAll(p.id)) for (const q of st) { n++; if (q[0] < B.x - 2 || q[0] > B.x + B.w + 2 || q[1] < B.y - 2 || q[1] > B.y + B.h + 2) out++; }
        const bedIn = B.x - F >= L.ins.left - 1 && B.y - F >= 0 && B.x + B.w + F <= v.W - L.ins.right + 1 && B.y + B.h + F <= v.H + 1;
        return { W: v.W, H: v.H, press: !!w._press, total: w.rightPath.st.total, out, n, bedIn, interactive: w.interactive };
      });
      check(`${a}→${b}: the view rotated`, (a.endsWith('P') ? s.W > s.H : s.H > s.W), s);
      check(`${a}→${b}: the press is cancelled cleanly`, !s.press, s);
      check(`${a}→${b}: trace progress kept`, Math.abs(s.total - tA) < 1e-9 && tA > 0.2, { tA, total: s.total });
      check(`${a}→${b}: every path point stays inside the bed`, s.out === 0 && s.n > 20, s);
      check(`${a}→${b}: the bed fits the screen`, s.bedIn, s);
      // the old finger keeps moving / lifts: nothing happens
      await touch(P, 'touchMove', pts[pts.length - 1][0], pts[pts.length - 1][1]); await sleep(50); await touch(P, 'touchEnd'); await sleep(150);
      const e = await ev(P);
      check(`${a}→${b}: the stale finger adds nothing (no wrong / offTap / progress)`, !e.some(x => ['wrong', 'offTap', 'offPath', 'nameTap', 'traceProgress'].includes(x.type)) && Math.abs((await total(P)) - tA) < 1e-9, e.map(x => x.type));
      await clearEv(P);
      const n = await traceAll(P);
      const e2 = await ev(P);
      check(`${a}→${b}: tracing resumes at the new size and completes`, n >= 1 && e2.some(x => x.type === 'traceDone') && !e2.some(x => x.type === 'wrong'), e2.map(x => x.type));
      await P.page.screenshot({ path: path.join(OUT, `rotate-${a}-${b}.png`) });
      await close(P, check, `rotate ${a}`);
    }
  },

  async weather(check) {
    // DESIGN §0.5: chapter 0..3 → sunny, breezy, rain, rainbow (all daytime: no stars / moon); the chapter's weather line is said
    const NAMES = ['sunny', 'breezy', 'rain', 'rainbow'];
    for (const lang of ['en', 'vi']) {
      const P = await open(DEV.ipadL, `seed=26&age=4&lang=${lang}`);
      await tapEl(P, '#btnPlay'); await until(P, () => DT.debug.mode === 'play', null, 8000);
      const seen = [];
      for (let i = 0; i < 4; i++) {
        const L0 = i === 0 ? 0 : await W(P, () => DT.debug.voiceLog.length);
        if (i > 0) await W(P, k => DT.debug.world.startLevel(k), i);
        await W(P, () => DT.debug.setSpeed(4)); await sleep(1200); await W(P, () => DT.debug.setSpeed(1));
        const a = await W(P, ({ L0, i, lang }) => { const A = DT.debug.weather.ambient, lines = DT.debug.voiceLog.slice(L0).map(x => x.text); return { mood: A.mood, env: A.env, state: DT.debug.getState().weather, stars: A.stars || 0, moon: A.moon || 0, rain: A.rain || 0, rainbow: A.rainbow || 0, wind: A.wind || 0, want: [].concat(DT.I18N.raw(lang, 'weather.' + i) || []), lines }; }, { L0, i, lang });
        seen.push(a.mood);
        check(`${lang} chapter ${i + 1}: ambient.mood / env = ${NAMES[i]}`, a.mood === NAMES[i] && a.env === NAMES[i] && a.state === NAMES[i], a);
        check(`${lang} chapter ${i + 1}: daytime only (stars 0, moon 0)`, a.stars === 0 && a.moon === 0, { stars: a.stars, moon: a.moon });
        check(`${lang} chapter ${i + 1}: the weather line is said`, a.want.length > 0 && a.lines.some(t => a.want.some(w => t === w || t.includes(w.slice(0, 14)))), { want: a.want, got: a.lines });
        if (i === 1) check('breezy: ambient.wind > 0.3', a.wind > 0.3, a.wind);
        if (i === 2) check('rain: ambient.rain > 0.3 (rain loop on)', a.rain > 0.3, a.rain);
        if (i === 3) check('rainbow: ambient.rainbow > 0 and the rain eases off', a.rainbow > 0 && a.rain < 0.5, { rainbow: a.rainbow, rain: a.rain });
      }
      check(`${lang}: weather cycles sunny → breezy → rain → rainbow`, seen.join() === NAMES.join(), seen);
      await close(P, check, 'weather ' + lang);
    }
  },

  async surprise(check) {
    // seagull (internal: butterfly)
    {
      const P = await open(DEV.iphoneL, 'seed=19&age=4');
      await startTopic(P, 'colors', { round: 1, surprises: ['butterfly'], surpriseRounds: [1], minPaths: 2 });
      const sp = await W(P, () => DT.debug.world.surprise);
      check('seagull round (internal: butterfly)', sp === 'butterfly', sp);
      const ok = await until(P, () => { const b = DT.debug.butterflyScreen(); const v = DT.debug.view(); return b && b.x > 80 && b.x < v.cssW - 80; }, null, 15000).then(() => true, () => false);
      check('the seagull glides in', ok);
      const m0 = await W(P, () => DT.debug.world.misses);
      const b = await W(P, () => DT.debug.butterflyScreen());
      if (b) { await tap(P, b); await sleep(150); }
      const e = await ev(P);
      check('a real tap on the seagull → butterflyTap (loop)', e.some(x => x.type === 'butterflyTap') && (await W(P, () => DT.debug.world.butterfly && DT.debug.world.butterfly.state)) === 'loop', e.map(x => x.type).slice(-5));
      check('… not a mistake / not offTap', (await W(P, () => DT.debug.world.misses)) === m0 && !e.some(x => x.type === 'offTap'));
      await close(P, check, 'seagull');
    }
    // crab (internal: mole)
    {
      const P = await open(DEV.ipadL, 'seed=20&age=4');
      await startTopic(P, 'colors', { round: 1, surprises: ['mole'], surpriseRounds: [1], minPaths: 2 });
      const sp = await W(P, () => ({ s: DT.debug.world.surprise, hill: !!DT.debug.world.layout.molehill }));
      check('crab round with a sand hole (internal: mole / molehill, iPad landscape)', sp.s === 'mole' && sp.hill, sp);
      if (sp.s === 'mole') {
        const up = await until(P, () => DT.debug.world.mole && DT.debug.world.mole.peek > 0.6, null, 12000).then(() => true, () => false);
        check('the crab peeks out', up);
        const m = await W(P, () => DT.debug.moleScreen());
        await clearEv(P);
        await tap(P, m); await sleep(200);
        const e = await ev(P);
        const mo = await W(P, () => ({ happy: DT.debug.world.mole.happy, taps: DT.debug.world.mole.taps, misses: DT.debug.world.misses }));
        check('a real tap on the crab → moleTap, it pops up happy', e.some(x => x.type === 'moleTap') && mo.happy && mo.taps === 1, { ev: e.map(x => x.type), mo });
        check('… not a mistake / not offTap', mo.misses === 0 && !e.some(x => x.type === 'offTap'));
        // the crab hidden: a tap on the empty sand hole
        await W(P, () => DT.debug.setSpeed(3));
        const down = await until(P, () => DT.debug.world.mole && !DT.debug.world.mole.happy && DT.debug.world.mole.peek < 0.05, null, 15000).then(() => true, () => false);
        await W(P, () => DT.debug.setSpeed(1));
        if (down) {
          await clearEv(P);
          await tap(P, await W(P, () => DT.debug.moleScreen())); await sleep(200);
          const e2 = await ev(P);
          check('a tap on the sand hole while the crab is hidden (observation: does it still count as a crab tap?)', true, e2.map(x => x.type));
          results[results.length - 1].note = 'hidden-crab tap → ' + (e2.some(x => x.type === 'moleTap') ? 'moleTap' : e2.map(x => x.type).join(',') || 'nothing');
        }
      }
      await close(P, check, 'crab');
    }
  },

  async bon(check) {
    for (const n of ['iphoneP', 'ipadL']) {
      const P = await open(DEV[n], 'seed=21&age=4');
      await startTopic(P, 'colors', { minPaths: 2 });
      await sleep(3300);
      const L0 = await W(P, () => DT.debug.voiceLog.length);
      const b = await W(P, () => DT.debug.bonScreen());
      const tgt = await W(P, p => { const el = document.elementFromPoint(p.x, p.y); return el && el.id; }, b);
      await tap(P, b); await sleep(300);
      const e = await ev(P);
      const said = await W(P, L0 => DT.debug.voiceLog.slice(L0).map(x => x.text), L0);
      const bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n}: a tap on Bon → pokeBon (target ${tgt})`, e.some(x => x.type === 'pokeBon'), e.map(x => x.type));
      check(`${n}: … Bon repeats the prompt word for word`, said.includes(bub), { said, bub });
      check(`${n}: … not a mistake / offTap`, !e.some(x => x.type === 'wrong' || x.type === 'offTap'));
      await close(P, check, 'bon ' + n);
    }
  },

  async hud(check) {
    for (const n of ['iphoneL', 'iphoneP']) {
      const P = await open(DEV[n], 'seed=22&age=4');
      await startTopic(P, 'colors', { viaPlay: true, minPaths: 2 });
      const downs0 = await W(P, () => DT.debug.world.time);
      await clearEv(P);
      await tapEl(P, '#bubble'); await sleep(150);
      await tapEl(P, '.hud-stars'); await sleep(150);
      await tapEl(P, '#hudDots').catch(() => {}); await sleep(150);
      const e = await ev(P);
      check(`${n}: taps on the bubble / HUD never reach the bed`, !e.some(x => ['offTap', 'soft', 'nameTap', 'wrong', 'traceStart', 'pokeBon'].includes(x.type)), e.map(x => x.type));
      check(`${n}: … and leave no press behind`, !(await W(P, () => !!DT.debug.world._press)));
      const said = await W(P, () => DT.debug.voiceLog.slice(-1)[0].text), bub = await W(P, () => document.getElementById('bubbleText').textContent);
      check(`${n}: tapping the bubble repeats the prompt`, said === bub, { said, bub });
      // a drag that starts on the bubble and slides over the right path does not water it
      const bc = await center(P, '#bubble');
      const pts = await W(P, () => DT.debug.tracePoints());
      await clearEv(P);
      await drag(P, [[bc.x, bc.y]].concat(pts));
      await sleep(150);
      const e2 = await ev(P);
      check(`${n}: a drag starting on the bubble never traces`, (await total(P)) === 0 && !e2.some(x => x.type === 'traceStart' || x.type === 'wrong'), e2.map(x => x.type));
      // a trace that ends over the HUD still lifts cleanly (pointer capture)
      const hc = await center(P, '#btnPause');
      await clearEv(P);
      await drag(P, pts.slice(0, Math.floor(pts.length / 2)).concat([[hc.x, hc.y]]));
      await sleep(200);
      const e3 = await ev(P);
      check(`${n}: a trace released over the HUD ends cleanly (tracePause, not paused)`, e3.some(x => x.type === 'tracePause') && (await W(P, () => DT.debug.mode)) === 'play' && !(await W(P, () => !!DT.debug.world._press)), { ev: e3.map(x => x.type), mode: await W(P, () => DT.debug.mode) });
      await close(P, check, 'hud ' + n);
    }
  },

  async bots(check) {
    const ages = [3, 4, 5, 6, 7];
    const devs = ['iphoneL', 'iphoneP', 'ipadL', 'ipadP', 'iphoneL'];
    const runs = ages.map(async (age, i) => {
      const lang = age === 4 || age === 6 ? 'vi' : 'en';
      const P = await open(DEV[devs[i]], `seed=${30 + age}&age=${age}&lang=${lang}&speed=8&bot=1&autostart=1`);
      await W(P, () => {
        window.__st = { worldDown: 0, hudDown: 0, last: 0, lastHud: 0, samples: 0, moods: [] };
        setInterval(() => {
          const s = window.__st, w = DT.debug.world, h = +document.getElementById('hudStars').textContent;
          if (DT.debug.mode === 'title') return;
          const m = DT.debug.weather.ambient.mood; if (s.moods[s.moods.length - 1] !== m) s.moods.push(m);
          if (w.stars < s.last) s.worldDown++; if (h < s.lastHud) s.hudDown++;
          s.last = w.stars; s.lastHud = h; s.samples++;
        }, 100);
      });
      const t0 = Date.now();
      const ok = await P.page.waitForFunction(() => DT.debug.mode === 'done', null, { timeout: 300000, polling: 250 }).then(() => true, () => false);
      const secs = (Date.now() - t0) / 1000;
      await sleep(600);
      const r = await W(P, () => Object.assign({}, DT.debug.stats, { stars: DT.debug.world.stars, done: +document.getElementById('doneStars').textContent, title: document.getElementById('doneTitle').textContent,
        st: window.__st, levels: DT.debug.world.levels.join(','), doneVis: !document.getElementById('scrDone').classList.contains('hidden'), progress: JSON.parse(localStorage.getItem('dt:progress') || '{}') }));
      check(`bot age ${age} (${devs[i]}): reaches the done screen (${secs.toFixed(0)} s)`, ok && r.doneVis, ok ? { levels: r.levels } : await state(P));
      check(`bot age ${age}: rounds ≥ 12, lanterns (flowers) = 2 × rounds, 4 talks`, r.rounds >= 12 && r.flowers === r.rounds * 2 && r.talks === 4, { rounds: r.rounds, flowers: r.flowers, talks: r.talks, splashes: r.splashes });
      check(`bot age ${age}: done screen shows the stars (${r.stars})`, r.done === r.stars && r.stars > 0 && !badText(r.title), { done: r.done, stars: r.stars, title: r.title });
      check(`bot age ${age}: stars only go up (world + HUD, ${r.st.samples} samples)`, r.st.worldDown === 0 && r.st.hudDown === 0, r.st);
      check(`bot age ${age}: total stars saved`, r.progress.totalStars === r.stars && r.progress.sessions === 1, r.progress);
      check(`bot age ${age}: the weather cycles sunny → breezy → rain → rainbow over the chapters`, r.st.moods.join() === 'sunny,breezy,rain,rainbow', r.st.moods);
      const said = await W(P, () => DT.debug.voiceLog.map(x => x.text).concat([document.body.innerText]));
      const RE = lang === 'vi' ? OLD_VI : OLD_EN;
      check(`bot age ${age} (${lang}): no garden-game words in any line said or the done screen (${said.length - 1} lines)`, !said.some(t => RE.test(t)), said.filter(t => RE.test(t)).slice(0, 4));
      if (lang === 'vi') check(`bot age ${age}: the done screen is Vietnamese`, VI_RE.test(said[said.length - 1]), said[said.length - 1].slice(0, 200));
      await P.page.screenshot({ path: path.join(OUT, `bot-done-age${age}.png`) });
      if (age === 3 && ok) {   // Play again (real tap) starts a fresh session from 0 stars
        await W(P, () => DT.debug.setBot(false));
        await tapEl(P, '#btnAgain'); await sleep(400);
        const a = await W(P, () => ({ mode: DT.debug.mode, stars: DT.debug.world.stars, hud: +document.getElementById('hudStars').textContent, level: DT.debug.world.level, state: DT.debug.world.state }));
        check('Play again → a fresh session (0 stars, chapter 1)', a.mode === 'play' && a.stars === 0 && a.hud === 0 && a.level === 0, a);
        await tapEl(P, '#btnPause'); await sleep(200); await tapEl(P, '#btnHome'); await sleep(300);
        const t = await W(P, () => ({ mode: DT.debug.mode, stars: document.getElementById('titleStars').textContent }));
        check('Home → title shows the saved total stars', t.mode === 'title' && +t.stars === r.stars, t);
      }
      await close(P, check, 'bot age ' + age);
    });
    await Promise.all(runs);
  }
};

(async () => {
  srv = await serve();
  browser = await chromium.launch();
  let fails = 0;
  const t0 = Date.now();
  const names = Object.keys(G).filter(n => !ONLY.length || ONLY.includes(n));
  for (const name of names) {
    const tg = Date.now();
    const check = (label, ok, detail) => {
      results.push({ group: name, label, ok: !!ok, detail: ok ? undefined : detail });
      if (!ok) fails++;
      console.log(`${ok ? 'PASS' : 'FAIL'} [${name}] ${label}${ok ? '' : '  ' + JSON.stringify(detail === undefined ? '' : detail).slice(0, 400)}`);
    };
    try { await G[name](check); } catch (e) { check('group crashed: ' + (e && e.message ? e.message.split('\n')[0] : e), false, String(e && e.stack).slice(0, 600)); }
    console.log(`  — ${name}: ${((Date.now() - tg) / 1000).toFixed(1)} s`);
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  const pass = results.filter(r => r.ok).length;
  console.log(`\n${pass}/${results.length} checks passed, ${fails} failed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  await browser.close(); srv.close();
  process.exit(fails ? 1 : 0);
})();
