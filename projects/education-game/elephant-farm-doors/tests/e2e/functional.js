// Functional QA suite for Toto's Barn Doors (farm re-skin of Yuki's Snow Globes) — REAL touch input on iPhone/iPad-sized mobile contexts.
//   node tests/e2e/functional.js                    (all groups)
//   node tests/e2e/functional.js pair mismatch      (only some groups)
// Groups: boot lang gate settings flags volume phases bloom sprout dealrotate pair visual tapdrop mismatch third hint tapopen ground bao count critter talk talkhomes pause rotate assets theme shake rainbow bot
//   (old names 'hinge' = bloom, 'sink' = sprout, 'sand' = ground are still accepted)
// Prints PASS/FAIL per check + a summary table, writes tests/out/functional/results.json (+ screenshots on failure),
// exits 1 on any FAIL. Env: GW_GAME_ROOT=<dir> tests another build of game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');

const OUT = path.join(__dirname, '..', 'out', 'functional'); fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  iphoneP: { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 },
  iphoneL: { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 },
  ipadL: { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
};
const ALL = [DEV.iphoneP, DEV.iphoneL, DEV.ipadP, DEV.ipadL];
const ONLY = process.argv.slice(2);
const ALIAS = { hinge: 'bloom', sink: 'sprout', sand: 'ground' };
const ONLYN = ONLY.map(g => ALIAS[g] || g);
const want = g => !ONLYN.length || ONLYN.includes(g);
const T_START = Date.now();

const results = [];
let curGroup = '';
function check(name, ok, info) {
  results.push({ group: curGroup, name, ok: !!ok, info: info == null ? '' : info });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info == null ? '' : '  -- ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 700)));
  return !!ok;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VI_RE = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũ]/i;
function badText(s) {
  if (s == null) return null;
  s = String(s);
  if (!s.trim()) return 'empty';
  if (/[{}]/.test(s)) return 'brace';
  if (/\bundefined\b|\bNaN\b|\bnull\b|\[object/.test(s)) return 'undefined/NaN/null';
  if (/\b(p|ui|topic|talk|say|session|chapter|weather|name|match|mismatch|flip|critter|walk|peek|hide|cheer)\.[a-zA-Z]/.test(s)) return 'raw i18n key';
  if (/\bGigi\b|giraffe|\bHươu\b|\bDee\b/i.test(s)) return 'leftover from Gigi';   // "window (sill)" is fine for the barn (DESIGN §1)
  if (/\bLolo\b|Lô Lô|toucan/i.test(s)) return 'leftover from Lolo';   // the jungle words are banned via THEME_RE (DESIGN header)
  const tw = themeWord(s); if (tw) return 'forbidden word (DESIGN header): ' + tw;
  return null;
}
// Toto's Barn Doors QA (DESIGN.md header): user-visible / spoken text must never say Yuki, kitten, globe, snow globe, snow, frost, ice,
// icy, icicle, iceberg, igloo, arctic, polar, penguin, whale, seal, hare, puffin, goose, scarf, beanie, mitten, sled, Bin, turtle, jungle,
// bud, bloom, petal, pollen, hornbill, liana, monkey, parrot, tiger, gecko, hummingbird, fern, hedgehog, clam, reef, coral, manta, pearl,
// card, candy, dino, valley, spring, summer, autumn, winter, season — EN whole words (+ plurals) and the Vietnamese forms of VOICE.md
// (tuyết, băng, quả cầu, găng tay, ngỗng, mèo con, hải cẩu, cánh cụt, cá voi, gấu trắng, bắc cực, khăn quàng, mũ len, xe trượt, …,
// rùa (but "bọ rùa" = ladybird is fine), rừng, nụ, nở, cánh hoa, phấn hoa, …, mùa), plus older fork leftovers (Suri, Kiki, Popo, vine,
// frog, dragonfly, pterosaur, …). ALLOWED now: flower / hoa, sunflower, butterfly / bướm, tree, farm, elephant, "chữ hoa", a bare "mèo".
// Whole words, Unicode-aware.
const THEME_RE = /(?<!\p{L})(Yuki|kittens?|globes?|snow(?:y|flakes?)?|frost(?:y)?|ice|icy|icicles?|icebergs?|igloos?|arctic|polar|penguins?|whales?|seals?|hares?|puffins?|goose|geese|scarf|scarves|beanies?|mittens?|sleds?|sledges?|Bin|turtles?|jungles?|buds?|blooms?|blooming|bloomed|petals?|pollen|hornbills?|lianas?|vines?|monkeys?|parrots?|tigers?|frogs?|geckos?|hummingbirds?|ferns?|hedgehogs?|clams?|reefs?|corals?|mantas?|pearls?|diving|divers?|helmets?|cards?|cand(?:y|ies)|dinos?(?:aurs?)?|valleys?|spring|summer|autumn|winter|seasons?|Suri|Su Ri|Kiki|Ki Ki|Popo|Pô Pô|lollipops?|cookies?|rockets?|planets?|octopus(?:es)?|crabs?|seahorses?|starfish|dragonfl(?:y|ies)|pterosaurs?|astronauts?|tuyết|băng|quả cầu|găng tay|ngỗng|mèo con|mèo Toto|hải cẩu|cánh cụt|cá voi|gấu trắng|bắc cực|xứ lạnh|khăn quàng|mũ len|xe trượt|chim cổ rụt|(?<!bọ )rùa|rừng|rừng rậm|nụ|nở|nụ hoa|cánh hoa|phấn hoa|chim mỏ sừng|dây leo|dây rừng|khỉ|vẹt|hổ|ếch|tắc kè|chim ruồi|dương xỉ|nhím|vỏ sò|sò|rạn san hô|san hô|cá đuối|ngọc trai|lặn|mũ lặn|thẻ|kẹo|khủng long|thung lũng|mùa xuân|mùa hè|mùa hạ|mùa thu|mùa đông|mùa)(?!\p{L})/iu;
function themeWord(s) { const m = THEME_RE.exec(String(s == null ? '' : s)); return m ? m[1] : null;
}

let srv, browser;
const ctxOpt = d => ({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true, locale: 'en-US' });
async function open(dev, q = '', opt = {}) {
  const ctx = opt.ctx || await browser.newContext(ctxOpt(dev));
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'warning' && /missing image|failed|error/i.test(m.text())) errors.push('WARN ' + m.text()); });
  page.on('requestfailed', r => errors.push('REQUEST FAILED ' + r.url() + ' ' + ((r.failure() || {}).errorText || '')));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.goto(srv.url + (q ? '?' + q : ''));
  await waitTitle(page);
  await installEv(page);
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, errors, cdp, dev, close: () => (opt.ctx ? page.close() : ctx.close()) };
}
async function waitTitle(page) { await page.waitForFunction(() => window.FD && FD.debug && FD.debug.mode === 'title', null, { timeout: 15000 }); }
/* Record every world event (timestamp, world time, phase) and count world.pointerDown calls (proves menu taps never reach it). */
async function installEv(page) {
  await page.evaluate(() => {
    window.__ev = []; window.__downs = 0;
    const w = FD.debug.world;
    if (w.__hooked) return;
    w.__hooked = true;
    const o = w._emit;
    w._emit = function (e) {
      const r = Object.assign({ at: performance.now(), wt: this.time, phase: this.phase, st: this.state }, e);
      delete r.talk; delete r.face; delete r.faceA; delete r.faceB; delete r.building;
      window.__ev.push(r);
      if (e.type === 'talk' && window.__stopBotOnTalk) FD.debug.setBot(false);
      if (e.type === 'play' && window.__playSpeed != null) { FD.debug.setSpeed(window.__playSpeed); window.__playSpeed = null; }   // fast intro, real-time play
      if (e.type === 'play' && window.__stopBotAtRound != null && this.round === window.__stopBotAtRound) FD.debug.setBot(false);
      return o.call(this, e);
    };
    window.__hopMax = {};
    (function loop() { const W = FD.debug.world; for (const c of (W && W.cards) || []) if ((c.hop || 0) > (window.__hopMax[c.id] || 0)) window.__hopMax[c.id] = c.hop; requestAnimationFrame(loop); })();
    const pd = w.pointerDown;
    w.pointerDown = function (x, y) { window.__downs++; const r = pd.call(this, x, y); window.__lastHit = r; return r; };
  });
}
const evOf = (page, t) => page.evaluate(t => window.__ev.filter(e => e.type === t), t);
const evTypes = page => page.evaluate(() => window.__ev.map(e => e.type));
const clearEv = page => page.evaluate(() => { window.__ev = []; window.__hopMax = {}; });
const mode = page => page.evaluate(() => FD.debug.mode);
const downs = page => page.evaluate(() => window.__downs);
const voiceN = page => page.evaluate(() => FD.debug.voiceLog.length);
const voiceSince = (page, n) => page.evaluate(n => FD.debug.voiceLog.slice(n).map(l => ({ lang: l.lang, text: l.text })), n);
const lastVoice = page => page.evaluate(() => FD.debug.voiceLog.slice(-1)[0]);
const visible = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return !!e && !e.classList.contains('hidden') && e.getBoundingClientRect().width > 0; }, id);
async function shot(c, name) { try { await c.page.screenshot({ path: path.join(OUT, `${c.dev.name}-${name}.png`) }); } catch (e) { /* ignore */ } }

/* Windows with state and screen rect (CSS px). */
const wins = page => page.evaluate(() => (FD.debug.world.cards || []).map(c => {
  const s = FD.debug.cardScreen(c.id);
  return { id: c.id, key: c.key, state: c.state, open: c.open, light: c.light, bloom: c.bloom, glow: c.glow, sx: s.x, sy: s.y, sw: s.w, sh: s.h };
}));
const wstate = page => page.evaluate(() => { const w = FD.debug.world; return { state: w.state, phase: w.phase, open: w.open.slice(), mismatches: w.mismatches, streak: w.streak, found: w.found, pairs: w.pairs, round: w.round, level: w.level, stars: w.stars, solved: w.solved, surprise: w.surprise }; });
async function waitPlay(page, timeout = 20000) {
  await page.waitForFunction(() => { const w = FD.debug.world; return FD.debug.mode === 'play' && w.state === 'round' && w.phase === 'play' && w.open.length === 0 && !w.solved && w.cards.some(c => c.state === 'down') && w.cards.every(c => c.state !== 'down' || c.open < 0.5); }, null, { timeout });
  await sleep(60);
}
async function waitState(page, st, timeout = 20000) { await page.waitForFunction(st => FD.debug.world.state === st, st, { timeout }); }
async function tapWin(c, id) {
  const p = await c.page.evaluate(id => FD.debug.cardScreen(id), id);
  if (!p) throw new Error('no window ' + id);
  await c.page.touchscreen.tap(p.x, p.y);
  return p;
}
async function pairDown(page) {
  const cs = (await wins(page)).filter(x => x.state === 'down');
  for (const a of cs) { const b = cs.find(x => x.id !== a.id && x.key === a.key); if (b) return [a, b]; }
  return null;
}
async function mismatchDown(page, avoid = []) {
  const cs = (await wins(page)).filter(x => x.state === 'down' && !avoid.includes(x.id));
  for (const a of cs) { const b = cs.find(x => x.key !== a.key); if (b) return [a, b]; }
  return null;
}
/* If one door is left open (e.g. after a third-tap reset), match it with its partner by touch, then wait for play. */
async function solveOpen(c) {
  await c.page.waitForFunction(() => FD.debug.world.phase === 'play', null, { timeout: 6000 }).catch(() => {});
  const s = await wstate(c.page);
  if (s.open.length === 1) {
    const ws = await wins(c.page), o = ws.find(x => x.id === s.open[0]), q = o && ws.find(x => x.key === o.key && x.id !== o.id && x.state === 'down');
    if (q) { await tapWin(c, q.id); await sleep(900); }
  }
  await waitPlay(c.page, 6000).catch(() => {});
}
/* Finish the current round by touch: match every remaining pair. */
async function solveRound(c, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await wstate(c.page);
    if (s.state !== 'round' || s.solved) return true;
    if (s.phase === 'play' && s.open.length === 1) {   // one window left open (e.g. a tap that landed just after the hide): open its partner
      const ws = await wins(c.page), o = ws.find(x => x.id === s.open[0]), q = o && ws.find(x => x.key === o.key && x.id !== o.id && x.state === 'down');
      if (q) { await tapWin(c, q.id); await sleep(250); continue; }
    }
    if (s.phase !== 'play' || s.open.length) { await sleep(80); continue; }
    const p = await pairDown(c.page);
    if (!p) { await sleep(80); continue; }
    await tapWin(c, p[0].id); await sleep(60); await tapWin(c, p[1].id); await sleep(250);
  }
  return false;
}
const nanCheck = page => page.evaluate(() => {
  const w = FD.debug.world, bad = [];
  const fin = (o, ks, tag) => o && ks.forEach(k => { if (o[k] != null && typeof o[k] === 'number' && !isFinite(o[k])) bad.push(tag + '.' + k + '=' + o[k]); });
  for (const c of w.cards || []) fin(c, ['x', 'y', 'w', 'h', 'open', 'light', 'bloom', 'bounce', 'wiggle', 'glow', '_px', '_py', '_popen', 'hop', 'squash', '_phop', '_psquash', 'hopMax'], 'c' + c.id);
  fin(w.bao, ['hop', 'lean', 'armA', 'armExt', 'armLen', 'shX', 'shY', 'lookX', 'lookY', 'moodT', 'flipRot', 'squash', 'dx'], 'bao');
  if (w.bao && w.bao.vine) fin(w.bao.vine, ['px', 'py', 'hx', 'hy', 'ang', 'ex', 'ey', 'fly', 'flyX', 'flyY', 'alpha'], 'rope');
  for (const c of w.cards || []) fin(c, ['swing', 'px', 'py', 'stem', 'deal', 'dealX', 'dealY', 'dealRot', '_pdealX', '_pdealY', '_pdealRot', 'grow', '_pgrow', 'droop', '_pdroop'], 'c' + c.id);
  if (w.critter) fin(w.critter, ['x', 'y', 'rot', 'sx', 'sy', 'swing', 'hy', 'flap', 'loop', 'nod'], 'critter');
  // MECHANICS §2/§5: squash −0.12..1 (< 0 = the swell stretch), |swing| ≤ 0.08, grow 0..1.12, droop 0..1, open ≤ openMax 1.10 (doors hit the wall, D1)
  for (const c of w.cards || []) if (c.hop < -0.01 || c.squash < -0.1201 || c.squash > 1.01 || Math.abs(c.swing || 0) > 0.0801 || (c.grow != null && (c.grow < -0.001 || c.grow > 1.1201)) || (c.droop != null && (c.droop < -0.001 || c.droop > 1.001)) || c.open > 1.1001 || c.open < -0.001) bad.push('c' + c.id + ' hop/squash/swing/grow/droop/open out of range ' + [c.hop, c.squash, c.swing, c.grow, c.droop, c.open].map(v => +(+v).toFixed(3)));
  for (const t of w.traffic || []) fin(t, ['x', 'y', 'vx'], 'car' + t.id);
  fin(w, ['stars', 'wind', 'alpha', 'time', 'scroll', 'scrollT', 'buildingDx', 'cheer'], 'w');
  const hs = document.getElementById('hudStars').textContent;
  if (/NaN|undefined/.test(hs)) bad.push('hudStars=' + hs);
  return bad;
});
/* Layout problems right now (outside the scroll): stones (rest rect AND the hopping / rocking bounds) off screen / under the DOM HUD or bubble / overlapping each other,
 * Bao box overlapping (or < 0 px from) a leaf rect, head off screen. */
const layoutViolations = page => page.evaluate(() => {
  const w = FD.debug.world, v = FD.debug.view(), L = w.layout, out = [];
  if (w.state !== 'round' || w.phase === 'scroll' || !L.grid) return out;
  const dx = w.buildingDx || 0;
  const R = r => ({ l: r.x, t: r.y, r: r.x + r.w, b: r.y + r.h });
  const ov = (a, b, m = 1) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > m && Math.min(a.b, b.b) - Math.max(a.t, b.t) > m;
  const css = r => ({ l: v.left + r.l * v.s, t: v.top + r.t * v.s, r: v.left + r.r * v.s, b: v.top + r.b * v.s });
  const dom = id => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden')) return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
  const hud = dom('hud'), bub = dom('bubble');
  const head = R(w.baoBox ? w.baoBox() : L.baoRect);
  const SB = FD.World.stoneBounds || FD.World.leafBounds;
  const ws = w.cards.map(c => { const f = SB(c); return { id: c.id, r: R({ x: c.x - c.w / 2 + dx, y: c.y - c.h / 2, w: c.w, h: c.h }), f: R({ x: f.x + dx, y: f.y, w: f.w, h: f.h }) }; });
  for (const k of ws) {
    const C = css(k.f);
    if (C.l < -1 || C.t < -1 || C.r > innerWidth + 1 || C.b > innerHeight + 1) out.push('bud ' + k.id + ' off screen');
    if (hud && ov(C, hud)) out.push('bud ' + k.id + ' under HUD');
    if (bub && ov(C, bub)) out.push('bud ' + k.id + ' under bubble');
    if (ov(k.r, head, 0)) out.push('Toto on bud ' + k.id + ' (' + w.phase + ')');
  }
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) if (ov(ws[i].r, ws[j].r, 0.5)) out.push('buds ' + ws[i].id + '/' + ws[j].id + ' overlap');
  const H = css(head);
  if (H.l < -2 || H.t < -2 || H.r > innerWidth + 2 || H.b > innerHeight + 2) out.push('Toto off screen');
  return out;
});
/* Sample layoutViolations for ms milliseconds (head moves through its spring). */
async function sampleLayout(page, ms, every = 60) {
  const set = new Set(); const t0 = Date.now();
  while (Date.now() - t0 < ms) { (await layoutViolations(page)).forEach(x => set.add(x)); await sleep(every); }
  return [...set];
}

/* ---------- CDP touch helpers ---------- */
async function touch(cdp, type, pts) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id || 0, radiusX: 4, radiusY: 4, force: 1 })) });
}
async function elCenter(page, sel) {
  const bb = await page.locator(sel).first().boundingBox();
  if (!bb) throw new Error('no box for ' + sel);
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
}
async function tapEl(c, sel) { const p = await elCenter(c.page, sel); await c.page.touchscreen.tap(p.x, p.y); await sleep(80); }
/* Starts a session; the intro / scroll / peek run at speed 4 unless fast = false, play runs at `speed`. */
async function startGame(c, speed = 1, fast = true) {
  await c.page.evaluate(([s, f]) => { window.__playSpeed = f && s < 4 ? s : null; FD.debug.setSpeed(f ? Math.max(4, s) : s); FD.debug.startGame(); }, [speed, fast]);
}
async function openSettingsByHold(c) {
  const g = await elCenter(c.page, '#btnParents');
  await touch(c.cdp, 'touchStart', [g]); await sleep(2300); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  return visible(c.page, 'scrSettings');
}
const newCtx = (d = DEV.iphoneP) => browser.newContext(ctxOpt(d));
/* Run the bot fast until the given round of the current chapter starts play, then hand back to the finger at speed 1. */
async function botToRound(c, round, timeout = 60000) {
  await c.page.evaluate(r => { window.__stopBotAtRound = r; FD.debug.setBot(true, 1); FD.debug.setSpeed(12); }, round);
  await c.page.waitForFunction(r => { const w = FD.debug.world; return !FD.debug.bot && w.round === r && w.state === 'round' && w.phase === 'play'; }, round, { timeout });
  await c.page.evaluate(() => { window.__stopBotAtRound = null; FD.debug.setSpeed(1); });
  await waitPlay(c.page);
}
async function toTalk(c) {
  await c.page.evaluate(() => { window.__stopBotOnTalk = true; FD.debug.setBot(true, 1); FD.debug.setSpeed(16); });
  await c.page.waitForFunction(() => FD.debug.mode === 'talk' && FD.debug.world.state === 'talk', null, { timeout: 90000 });
  await c.page.evaluate(() => { window.__stopBotOnTalk = false; FD.debug.setBot(false); FD.debug.setSpeed(1); });
  await sleep(300);
}

/* ======================================================================= groups */
async function gBoot() {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=3&age=4');
    await sleep(500);
    const st = await c.page.evaluate(() => ({ mode: FD.debug.mode, title: !document.getElementById('scrTitle').classList.contains('hidden'),
      loading: !document.getElementById('loading').classList.contains('hidden'), logo: document.querySelector('.logo').textContent.trim(),
      play: document.getElementById('btnPlay').getBoundingClientRect().toJSON(), W: FD.debug.getState().W, H: FD.debug.getState().H, sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
    check(`boot/${d.name}: title shown, loader gone, logo "Toto's Barn Doors"`, st.mode === 'title' && st.title && !st.loading && /Toto/.test(st.logo) && /Barn Doors/.test(st.logo) && !themeWord(st.logo), st);
    check(`boot/${d.name}: play button on screen & ≥ 60 px`, st.play.width >= 60 && st.play.left >= 0 && st.play.right <= d.viewport.width && st.play.bottom <= d.viewport.height, st.play);
    check(`boot/${d.name}: logical short side 720`, Math.min(st.W, st.H) === 720, { W: st.W, H: st.H });
    check(`boot/${d.name}: no page scroll`, st.sw <= st.iw + 1 && st.sh <= st.ih + 1, st);
    await c.page.evaluate(() => { window.__playSpeed = 1; FD.debug.setSpeed(4); });
    await tapEl(c, '#btnPlay'); await sleep(400);
    check(`boot/${d.name}: Play (touch) starts the game, HUD shown`, (await mode(c.page)) === 'play' && await visible(c.page, 'hud'), await mode(c.page));
    await waitPlay(c.page).catch(() => {});
    const L = await c.page.evaluate(() => { const g = FD.debug.world.layout.grid; return g && { cw: g.cw, cols: g.cols, rows: g.rows, n: FD.debug.world.cards.length }; });
    check(`boot/${d.name}: first round reaches play with buds ≥ 120 px (age 4)`, L && L.cw >= 120 && L.n >= 4, L);
    const lv = await layoutViolations(c.page);
    check(`boot/${d.name}: buds on screen, clear of HUD/bubble/Toto`, lv.length === 0, lv);
    check(`boot/${d.name}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(`boot/${d.name}`))) await shot(c, 'boot-fail');
    await c.close();
  }
}

async function gLang() {
  const ctx = await newCtx();
  const c = await open(DEV.iphoneP, 'mute=1', { ctx });
  const read = () => c.page.evaluate(() => ({ l1: document.getElementById('logo1').textContent, l2: document.getElementById('logo2').textContent,
    title: document.title, lang: document.documentElement.lang, on: [...document.querySelectorAll('#scrTitle [data-lang]')].filter(b => b.classList.contains('on')).map(b => b.dataset.lang),
    tag: document.getElementById('tagline').textContent, age: document.getElementById('titleAge').textContent, gear: (document.querySelector('.gear-tip') || {}).textContent }));
  const a = await read();
  check('lang: default EN title / logo / document.title', a.lang === 'en' && /^Toto['’]s$/.test(a.l1.trim()) && /Barn Doors/.test(a.l2) && /Toto/.test(a.title) && a.on.join() === 'en', a);
  check('lang: EN tagline clean', !badText(a.tag), a.tag);
  const n0 = await voiceN(c.page);
  await tapEl(c, '#scrTitle [data-lang="vi"]');
  const b = await read();
  check('lang: VI chip → "Voi Toto" / "Tìm Đôi Cửa Nhà Kho", document.title, html lang', b.lang === 'vi' && b.l1 === 'Voi Toto' && /Tìm Đôi Cửa Nhà Kho/.test(b.l2) && /Voi Toto/.test(b.title) && !themeWord(b.l1 + ' ' + b.l2 + ' ' + b.title) && b.lang === 'vi' && b.on.join() === 'vi', b);
  check('lang: VI tagline / age / gear tip translated', !badText(b.tag) && VI_RE.test(b.tag) && /Tuổi|tuổi/.test(b.age) && b.gear !== a.gear, b);
  const vl = (await voiceSince(c.page, n0)).slice(-1)[0];
  check('lang: switching says a welcome line in VI', vl && vl.lang === 'vi' && !badText(vl.text) && VI_RE.test(vl.text), vl);
  await c.page.reload(); await waitTitle(c.page);
  const r = await read();
  check('lang: VI choice persists across reload (fd:settings)', r.lang === 'vi' && r.l1 === 'Voi Toto', r);
  await tapEl(c, '#scrTitle [data-lang="en"]');
  const e = await read();
  check('lang: back to EN', e.lang === 'en' && /Toto/.test(e.title) && !themeWord(e.title), e);
  // session-only ?lang=vi
  await c.page.goto(srv.url + '?mute=1&seed=5&lang=vi'); await waitTitle(c.page); await installEv(c.page);
  await startGame(c, 2); await waitPlay(c.page);
  const bub = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
  check('lang: ?lang=vi → Vietnamese prompt in the bubble', VI_RE.test(bub) && !badText(bub), bub);
  await c.page.evaluate(() => FD.debug.setSpeed(1));
  const p = await pairDown(c.page);
  const n1 = await voiceN(c.page);
  await tapWin(c, p[0].id); await sleep(250); await tapWin(c, p[1].id); await sleep(600);
  const fl = await voiceSince(c.page, n1);
  check('lang: VI bud name + match lines are Vietnamese and clean', fl.length >= 2 && fl.every(l => l.lang === 'vi' && !badText(l.text)), fl);
  const saved = await c.page.evaluate(() => JSON.parse(localStorage.getItem('fd:settings') || '{}').lang);
  check('lang: ?lang=vi never saved (stored lang still en)', saved === 'en', saved);
  // VOICE.md §0: "Toto" is spoken as is in BOTH languages (the tree game's "Su Ri" respelling is gone); "Bao nhiêu" stays.
  const gg = await c.page.evaluate(() => {
    const lines = FD.debug.voiceLog.filter(l => l.lang === 'vi').map(l => l.text);
    const sample = FD.I18N.t('vi', 'ui.welcome');
    return { suriInViLog: lines.some(t => /Toto/.test(t)), kiKiInLog: lines.filter(t => /Ki Ki|Su Ri|Kiki|\bBin\b/.test(t)), sample, spokenSample: FD.Voice.spoken('vi', sample), spokenLog: FD.debug.voiceLog.filter(l => l.lang === 'vi').map(l => FD.Voice.spoken('vi', l.text)), spokenNhieu: FD.Voice.spoken('vi', 'Bao nhiêu chấm tròn?'), spokenEn: FD.Voice.spoken('en', "I'm Toto") };
  });
  check('lang: VI voice log writes "Toto" (never "Bin" / "Su Ri" / "Ki Ki" in display text)', gg.kiKiInLog.length === 0 && /Toto/.test(gg.sample) && !themeWord(gg.spokenSample), gg);
  check('lang: VI spoken text keeps "Toto" unchanged (never "Su Ri" / "Ki Ki"; keeps "Bao nhiêu"); EN keeps "Toto"', /\bToto\b/.test(gg.spokenSample) && !/\bBin\b/.test(gg.spokenSample) && !/Su ?Ri|Ki ?Ki|Suri/i.test(gg.spokenSample) && gg.spokenLog.every(t => !/Su ?Ri|Ki ?Ki|Suri/i.test(t)) && /^Bao nhiêu/.test(gg.spokenNhieu) && /Toto/.test(gg.spokenEn), gg);
  check('lang: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

async function gGate() {
  const c = await open(DEV.iphoneP, 'mute=1');
  const g = await elCenter(c.page, '#btnParents');
  await c.page.touchscreen.tap(g.x, g.y); await sleep(400);
  check('gate: short tap on ⚙ does NOT open settings', !(await visible(c.page, 'scrSettings')));
  await touch(c.cdp, 'touchStart', [g]); await sleep(1000); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  check('gate: 1 s hold does NOT open settings', !(await visible(c.page, 'scrSettings')));
  await touch(c.cdp, 'touchStart', [g]); await sleep(400);
  await touch(c.cdp, 'touchMove', [{ x: g.x - 150, y: g.y + 200 }]); await sleep(1900); await touch(c.cdp, 'touchEnd', []); await sleep(200);
  check('gate: hold that slides off the gear is cancelled', !(await visible(c.page, 'scrSettings')));
  await touch(c.cdp, 'touchStart', [g]); await sleep(1000);
  const mid = await c.page.evaluate(() => +document.getElementById('btnParents').style.getPropertyValue('--p'));
  await sleep(1300); await touch(c.cdp, 'touchEnd', []); await sleep(300);
  check('gate: hold shows progress', mid > 0.3 && mid < 0.8, mid);
  check('gate: 2 s hold with real touch opens settings', await visible(c.page, 'scrSettings'));
  check('gate: title hidden behind settings', !(await visible(c.page, 'scrTitle')));
  check('gate: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

async function gSettings() {
  const ctx = await newCtx();
  const c = await open(DEV.iphoneP, 'mute=1', { ctx });
  check('settings: opened by hold', await openSettingsByHold(c));
  await tapEl(c, '#ageChips [data-age="6"]');
  await c.page.locator('#inpName').fill('Mầm');
  await tapEl(c, '#scrSettings label.toggle:has(#optMusic)');
  await tapEl(c, '#scrSettings [data-lang="vi"]');
  const s1 = await c.page.evaluate(() => ({ gw: JSON.parse(localStorage.getItem('fd:settings') || '{}'), keys: Object.keys(localStorage) }));
  check('settings: saved to localStorage fd:settings', s1.gw.age === 6 && s1.gw.name === 'Mầm' && s1.gw.music === false && s1.gw.lang === 'vi', s1);
  check('settings: every storage key uses the fd: prefix', s1.keys.every(k => k.startsWith('fd:')), s1.keys);
  await tapEl(c, '#btnSettingsDone');
  check('settings: Done returns to title', await visible(c.page, 'scrTitle') && !(await visible(c.page, 'scrSettings')));
  const ageTxt = await c.page.evaluate(() => document.getElementById('titleAge').textContent);
  check('settings: title shows the new age', /6/.test(ageTxt), ageTxt);
  await c.page.reload(); await waitTitle(c.page);
  const st = await c.page.evaluate(() => FD.debug.getState().settings);
  check('settings: persist across reload (age, name, music, lang)', st.age === 6 && st.name === 'Mầm' && st.music === false && st.lang === 'vi', st);
  const chips = await c.page.evaluate(() => { FD.UI.refreshSettings(); return [...document.querySelectorAll('#ageChips .chip.on')].map(b => b.dataset.age); });
  check('settings: age chip 6 highlighted after reload', chips.join() === '6', chips);
  await installEv(c.page); await startGame(c, 2); await waitPlay(c.page);
  const ws = await c.page.evaluate(() => ({ age: FD.debug.world.age, topics: FD.debug.world.levels, pool6: (FD.AGE_POOLS || {})[6] || [] }));
  check('settings: saved age 6 is played (age-6 topic pool)', ws.age === 6 && ws.topics.length === 4 && ws.topics.every(t => ws.pool6.includes(t)), ws);
  const praise = await c.page.evaluate(() => { const o = []; for (let i = 0; i < 40; i++) o.push(FD.I18N.t('vi', 'great', { child: FD.debug.getState().settings.name })); return o; });
  check('settings: the child\'s name is used in praise', praise.some(l => /Mầm/.test(l)) && praise.every(l => !badText(l)), [...new Set(praise)]);
  check('settings: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

async function gFlags() {
  const ctx = await newCtx();
  const c = await open(DEV.iphoneP, 'mute=1&lang=vi&age=6&speed=2&seed=9&level=1', { ctx });
  const t1 = await c.page.evaluate(() => ({ l1: document.getElementById('logo1').textContent, age: document.getElementById('titleAge').textContent, ls: localStorage.getItem('fd:settings') }));
  check('flags: ?lang=vi&age=6 applied for the session', t1.l1 === 'Voi Toto' && /6/.test(t1.age), t1);
  check('flags: nothing saved just by loading with flags', t1.ls == null, t1.ls);
  await openSettingsByHold(c);
  await tapEl(c, '#scrSettings label.toggle:has(#optSfx)');
  const s2 = await c.page.evaluate(() => JSON.parse(localStorage.getItem('fd:settings') || '{}'));
  check('flags: saving another setting does not store the flag values', s2.lang !== 'vi' && s2.age === 4 && s2.sfx === false && !('speed' in s2) && !('seed' in s2) && !('mute' in s2) && !('level' in s2), s2);
  const chips2 = await c.page.evaluate(() => [...document.querySelectorAll('#ageChips .chip.on')].map(b => b.dataset.age).join());
  check('flags: settings panel shows the age actually being played (6)', chips2 === '6', chips2);
  await tapEl(c, '#ageChips [data-age="5"]');
  const t5 = await c.page.evaluate(() => ({ title: document.getElementById('titleAge').textContent, saved: JSON.parse(localStorage.getItem('fd:settings')).age }));
  check('flags: a parent picking age 5 wins over ?age=6', /5/.test(t5.title) && t5.saved === 5, t5);
  await tapEl(c, '#ageChips [data-age="4"]');
  await tapEl(c, '#btnSettingsDone');
  await installEv(c.page);
  await c.page.evaluate(() => FD.debug.startGame());
  await sleep(200);
  check('flags: ?level=1 starts at chapter 2', (await c.page.evaluate(() => FD.debug.world.level)) === 1);
  await c.page.goto(srv.url + '?mute=1'); await waitTitle(c.page);
  const t2 = await c.page.evaluate(() => ({ l1: document.getElementById('logo1').textContent, age: document.getElementById('titleAge').textContent, s: FD.debug.getState().settings, speed: FD.debug.getState().speed }));
  check('flags: without flags → saved lang, age 4, normal speed again', /^Toto/.test(t2.l1) && /4/.test(t2.age) && t2.s.sfx === false && t2.speed === 1, t2);
  check('flags: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

async function gVolume() {
  const ctx = await newCtx();
  const c = await open(DEV.iphoneP, 'mute=1', { ctx });
  await openSettingsByHold(c);
  const sl = await c.page.evaluate(() => { const e = document.getElementById('optVolume'); const r = e.getBoundingClientRect(); return { v: e.value, w: r.width, h: r.height, l: r.left, t: r.top }; });
  check('volume: settings slider present, default 100 %', sl.v === '100' && sl.w >= 120, sl);
  const y = sl.t + sl.h / 2;
  await touch(c.cdp, 'touchStart', [{ x: sl.l + sl.w - 4, y }]); await sleep(50);
  for (let k = 1; k <= 8; k++) { await touch(c.cdp, 'touchMove', [{ x: sl.l + sl.w - 4 - k * (sl.w * 0.7 / 8), y }]); await sleep(25); }
  await touch(c.cdp, 'touchEnd', []); await sleep(200);
  const rd = () => c.page.evaluate(() => ({ el: +document.getElementById('optVolume').value, S: FD.debug.getState().settings.volume, A: FD.Audio.volume, saved: JSON.parse(localStorage.getItem('fd:settings') || '{}').volume }));
  let v = await rd();
  if (v.el === 100) {   // headless chromium may not move a range input with touch: set it as a finger would
    console.log('      (touch drag did not move the range input in headless chromium; falling back to input events)');
    await c.page.evaluate(() => { const e = document.getElementById('optVolume'); e.value = 30; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    v = await rd();
  }
  const wantV = v.el / 100;
  check('volume: slider → settings.volume, saved, FD.Audio.volume follows', v.el < 100 && Math.abs(v.S - wantV) < 1e-6 && Math.abs(v.saved - wantV) < 1e-6 && Math.abs(v.A - wantV) < 1e-6, v);
  check('volume: speech volume follows', Math.abs((await c.page.evaluate(() => FD.Voice._volume)) - wantV) < 1e-6);
  const g = await c.page.evaluate(async () => { const A = FD.debug.audio(); A.unlock(); await new Promise(r => setTimeout(r, 400)); return A.user ? { gain: A.user.gain.value, vol: A.volume, chain: !!A.ctx && !!A.master && !!A.user && !!A.sfx && !!A.music } : null; });
  check('volume: FD.Audio chain sfx/music → master → compressor → user gain exists', g && g.chain, g);
  check('volume: user gain = volume × 1.6 makeup', g && Math.abs(g.gain - g.vol * 1.6) < 0.05, g);
  await tapEl(c, '#btnSettingsDone');
  await c.page.reload(); await waitTitle(c.page);
  const r = await c.page.evaluate(() => ({ S: FD.debug.getState().settings.volume, A: FD.Audio.volume, el: +document.getElementById('optVolume').value }));
  check('volume: persists across reload (setting, audio, slider)', Math.abs(r.S - wantV) < 1e-6 && Math.abs(r.A - wantV) < 1e-6 && r.el === Math.round(wantV * 100), r);
  await installEv(c.page); await startGame(c, 1); await waitPlay(c.page);
  await tapEl(c, '#btnPause'); await sleep(200);
  const lv0 = await c.page.evaluate(() => document.getElementById('volLevel').textContent);
  check('volume: pause menu shows the level', lv0 === Math.round(wantV * 100) + '%', lv0);
  const vb = await c.page.evaluate(() => ['btnVolDown', 'btnVolUp'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { w: r.width, h: r.height }; }));
  check('volume: − / + buttons ≥ 44 px', vb.every(b => b.w >= 44 && b.h >= 44), vb);
  await tapEl(c, '#btnVolUp'); await tapEl(c, '#btnVolUp'); await sleep(100);
  const up = await c.page.evaluate(() => ({ S: FD.debug.getState().settings.volume, A: FD.Audio.volume, saved: JSON.parse(localStorage.getItem('fd:settings')).volume, lv: document.getElementById('volLevel').textContent }));
  const exp = Math.min(1, Math.round((wantV + 0.2) * 10) / 10);
  check('volume: + + raises the volume by 20 %, saved, audio follows', Math.abs(up.S - exp) < 1e-6 && Math.abs(up.A - exp) < 1e-6 && Math.abs(up.saved - exp) < 1e-6 && up.lv === Math.round(exp * 100) + '%', up);
  for (let k = 0; k < 8; k++) await tapEl(c, '#btnVolDown');
  const dn = await c.page.evaluate(() => ({ S: FD.debug.getState().settings.volume, A: FD.Audio.volume, lv: document.getElementById('volLevel').textContent }));
  check('volume: − clamps at 0 %', dn.S === 0 && dn.A === 0 && dn.lv === '0%', dn);
  for (let k = 0; k < 11; k++) await tapEl(c, '#btnVolUp');
  await tapEl(c, '#btnVolDown'); await sleep(150);
  const gg = await c.page.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); return { gain: FD.Audio.user && FD.Audio.user.gain.value, vol: FD.Audio.volume, slider: +document.getElementById('optVolume').value }; });
  check('volume: + clamps at 100 %, then − → 90 %, user gain 1.44, slider follows', gg.vol === 0.9 && Math.abs(gg.gain - 1.44) < 0.05 && gg.slider === 90, gg);
  check('volume: pause −/+ taps never reach the canvas', (await downs(c.page)) === 0, await downs(c.page));
  check('volume: still paused after −/+', (await mode(c.page)) === 'paused');
  await c.page.reload(); await waitTitle(c.page);
  check('volume: pause-menu volume persists across reload', (await c.page.evaluate(() => FD.debug.getState().settings.volume)) === 0.9);
  check('volume: zero console errors', c.errors.length === 0, c.errors);
  await ctx.close();
}

/* Phase order scroll → peek → hide → play; taps during scroll / peek / hide are ignored. */
async function gPhases() {
  const c = await open(DEV.iphoneL, 'mute=1&seed=12&age=4');
  await startGame(c, 1, false);
  const seen = {};
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    const s = await wstate(c.page);
    if (s.state === 'round' && ['scroll', 'deal', 'peek', 'hide'].includes(s.phase) && !seen[s.phase]) {
      seen[s.phase] = true;
      const cs = await wins(c.page);
      const n = (await c.page.evaluate(() => window.__ev.length));
      for (const k of cs.slice(0, 3)) await c.page.touchscreen.tap(k.sx, k.sy);
      await sleep(20);
      const ev = await c.page.evaluate(n => window.__ev.slice(n).filter(e => ['flip', 'tap', 'match', 'mismatch'].includes(e.type) && !['play', 'resolve'].includes(e.phase)).map(e => e.type + '@' + e.phase), n);
      check(`phases: taps during ${s.phase} are ignored`, ev.length === 0, ev);
    }
    if (s.phase === 'play') break;
    await sleep(30);
  }
  check('phases: saw scroll, deal, peek and hide before play', seen.scroll && seen.deal && seen.peek && seen.hide, seen);
  const order = (await evTypes(c.page)).filter(t => ['scroll', 'round', 'dealStart', 'peek', 'hide', 'play'].includes(t));
  check('phases: event order scroll → round → dealStart → peek → hide → play', order.slice(0, 6).join() === 'scroll,round,dealStart,peek,hide,play', order);
  const sc = (await evOf(c.page, 'scroll'))[0];
  check('phases: first scroll of the session is first:true', sc && sc.first === true, sc);
  await c.page.waitForFunction(() => FD.debug.world.phase === 'play', null, { timeout: 8000 }).catch(() => {});
  await sleep(300);
  const all = await wins(c.page);
  check('phases: every bud closed at play start (unless tapped late)', all.filter(k => k.state === 'down').every(k => k.open < 0.5), all.map(k => [k.id, k.state, +k.open.toFixed(2)]));
  check('phases: Toto swings during the scroll (leap → grab → release → land)', (await evOf(c.page, 'swing')).map(e => e.phase).join() === 'leap,grab,release,land', (await evOf(c.page, 'swing')).map(e => e.phase));
  await clearEv(c.page);
  // cheer probe (MECHANICS D4): per matched hatch during phase 'cheer' — the min open and how many door claps (open < 0.75 after ≥ 0.9)
  await c.page.evaluate(() => { window.__clap = {}; (function lp() { const W = FD.debug.world; if (W.phase === 'cheer') for (const k of W.cards) { const o = window.__clap[k.id] = window.__clap[k.id] || { min: 9, n: 0, hi: true }; o.min = Math.min(o.min, k.open); if (o.hi && k.open < 0.75) { o.n++; o.hi = false; } else if (!o.hi && k.open > 0.9) o.hi = true; } requestAnimationFrame(lp); })(); });
  await solveRound(c);
  await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'cheer'), null, { timeout: 5000 }).catch(() => {});
  const cs = await wins(c.page);
  const nb = await c.page.evaluate(() => window.__ev.length);
  if (cs.length) await c.page.touchscreen.tap(cs[0].sx, cs[0].sy);
  await sleep(50);
  const after = await c.page.evaluate(n => window.__ev.slice(n).filter(e => e.type === 'flip' || e.type === 'mismatch').length, nb);
  check('phases: cheer after the last pair, a tap in the cheer opens nothing', (await evOf(c.page, 'cheer')).length === 1 && after === 0, after);
  await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'scroll'), null, { timeout: 8000 }).catch(() => {});
  const clap = await c.page.evaluate(() => window.__clap), nCards = cs.length;
  const cb = await c.page.evaluate(() => { const ch = window.__ev.find(e => e.type === 'cheer'); return ch ? window.__ev.filter(e => e.type === 'bubbles' && e.wt >= ch.wt).map(e => ({ id: e.id, kind: e.kind })) : null; });
  check('phases: cheer — every hatch claps its doors twice (open ≈ 1 → 0.6 → 1, min 0.5–0.7; MECHANICS D4)', Object.keys(clap).length === nCards && Object.values(clap).every(o => o.n === 2 && o.min >= 0.5 && o.min <= 0.7), clap);
  check('phases: cheer — one straw spray (bubbles {kind:straw}) per hatch at the first clap', cb && cb.length === nCards && new Set(cb.map(e => e.id)).size === nCards && cb.every(e => e.kind === 'straw'), cb);
  const order2 = (await evTypes(c.page)).filter(t => ['match', 'cheer', 'roundDone', 'scroll', 'round'].includes(t));
  check('phases: last match → cheer → roundDone → scroll (next tree)', /match,cheer,roundDone,scroll/.test(order2.join()), order2);
  const sc2 = (await evOf(c.page, 'scroll'))[0];
  check('phases: 2nd scroll has first:false (old tree buds)', sc2 && sc2.first === false, sc2);
  check('phases: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

/* Matching pair by real touch: opens on touch-down, match, both stay matched (lit, flowers), never gone. */
async function gPair() {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=13&age=4');
    await startGame(c, 1); await waitPlay(c.page);
    const tag = `pair/${d.name}`;
    const [a, b] = await pairDown(c.page);
    await clearEv(c.page);
    const n0 = await voiceN(c.page);
    // touch-DOWN only: the leaf opens before the finger lifts
    await touch(c.cdp, 'touchStart', [{ x: a.sx, y: a.sy }]); await sleep(40);
    const f = await evOf(c.page, 'flip');
    check(`${tag}: bud opens on touch-down (flip before touchEnd)`, f.length === 1 && f[0].id === a.id && f[0].open === 1, f);
    await touch(c.cdp, 'touchEnd', []);
    await sleep(250);
    const a1 = (await wins(c.page)).find(x => x.id === a.id);
    check(`${tag}: bud open (open ≥ 0.9 at 0.25 s, state up)`, a1.state === 'up' && a1.open >= 0.9, a1);
    const lines = await voiceSince(c.page, n0);
    check(`${tag}: Toto names the picture (voice line)`, lines.length >= 1 && lines.every(l => !badText(l.text)), lines);
    await tapWin(c, b.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
    const m = await evOf(c.page, 'match');
    check(`${tag}: match event for the pair`, m.length === 1 && [m[0].a, m[0].b].sort().join() === [a.id, b.id].sort().join() && m[0].found === 1, m);
    check(`${tag}: no mismatch`, (await evOf(c.page, 'mismatch')).length === 0);
    await sleep(1200);
    const hp = await c.page.evaluate(id => { const k = FD.debug.world.cardById(id); return { max: window.__hopMax[id] || 0, h: k.h, hopMax: k.hopMax, now: k.hop }; }, a.id);
    const yawn = Math.min(0.03 * hp.h, hp.hopMax == null ? 1e9 : hp.hopMax);
    // the hop lasts ≈ 0.1 s, so a slow rAF frame can sample ≈ 25 ms off its apex: accept ≥ 0.6 of it (still proves the hop)
    check(`${tag}: the bud does its little bloom hop (apex ≈ min(0.03·h, hopMax), MECHANICS §5) and sits on its branch again`, hp.max >= 0.6 * yawn && hp.max <= yawn + 1 && hp.now < 0.5, Object.assign({ yawn }, hp));
    const ld = (await evOf(c.page, 'land')).filter(e => e.id === a.id && e.kind !== 'back');
    const pxy = await c.page.evaluate(id => { const k = FD.debug.world.cardById(id); return { px: k.px, py: k.py, h: k.h }; }, a.id);
    check(`${tag}: one land {kind:'over', hard:false} (soft leaf-bit puff) at the bud's pivot on the branch`, ld.length === 1 && ld[0].id === a.id && ld[0].kind === 'over' && ld[0].hard === false && Math.abs(ld[0].x - pxy.px) < 1 && Math.abs(ld[0].y - pxy.py) < 1, { ld, pxy });
    const bu = (await evOf(c.page, 'bubbles')).filter(e => e.id === a.id || e.id === b.id);
    check(`${tag}: one straw spray (bubbles {kind:'straw', pollen:true}) per opened hatch at the nook centre (px, py − 0.40·h) (MECHANICS §1 events)`, bu.length === 2 && bu.every(e => e.kind === 'straw' && e.pollen === true) && bu.some(e => e.id === a.id) && bu.some(e => e.id === b.id) && bu.filter(e => e.id === a.id).every(e => Math.abs(e.x - pxy.px) < 1 && Math.abs(e.y - (pxy.py - 0.40 * pxy.h)) < 1), { bu, pxy });
    const ab = (await wins(c.page)).filter(x => x.id === a.id || x.id === b.id);
    check(`${tag}: both buds stay "matched" and open, glowing, ferns unfurled`, ab.length === 2 && ab.every(x => x.state === 'matched' && x.light > 0.9 && x.bloom > 0.5 && x.open > 0.9), ab);
    const bl = await evOf(c.page, 'bloom');
    check(`${tag}: two bloom events (pop-pop)`, bl.length === 2, bl.length);
    const et = await evTypes(c.page);
    check(`${tag}: no removed / out-of-phase event types during play (walk/deal/reward/shuffle/golden/gone)`, !et.some(t => ['walk', 'deal', 'dealStart', 'reward', 'shuffle', 'golden', 'gone'].includes(t)), [...new Set(et)]);
    const ld2 = (await evOf(c.page, 'land')).filter(e => e.id === b.id && e.kind === 'over');
    check(`${tag}: the 2nd bud yawns too (land over, soft)`, ld2.length === 1 && ld2[0].hard === false, ld2);
    const st = await wstate(c.page);
    check(`${tag}: open list empty, phase back to play`, st.open.length === 0 && st.phase === 'play' && st.found === 1, st);
    check(`${tag}: layout clean (buds / Toto)`, (await sampleLayout(c.page, 400)).length === 0, await layoutViolations(c.page));
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, 'pair-fail');
    await c.close();
  }
}

/* Mismatching pair → mismatch, both stay turned for CONFIG mismatchShow (1.6 s; age 3: 1.8 s) then turn back. */
async function gMismatch() {
  for (const [d, age] of [[DEV.iphoneP, 3], [DEV.ipadL, 4]]) {
    const c = await open(d, `mute=1&seed=17&age=${age}`);
    await startGame(c, 1); await waitPlay(c.page);
    const tag = `mismatch/${d.name} age${age}`;
    const [a, b] = await mismatchDown(c.page);
    await clearEv(c.page);
    const n0 = await voiceN(c.page);
    await c.page.evaluate(() => { window.__shiver = {}; window.__droop = {}; (function lp() { const W = FD.debug.world; for (const k of W.cards) { if (Math.abs(k.wiggle || 0) > 0.003) { const o = window.__shiver[k.id] = window.__shiver[k.id] || { max: 0, firstWt: W.time }; o.max = Math.max(o.max, Math.abs(k.wiggle)); } if ((k.droop || 0) > 0.01) { const o = window.__droop[k.id] = window.__droop[k.id] || { max: 0, firstWt: W.time }; o.max = Math.max(o.max, k.droop); } } requestAnimationFrame(lp); })(); });
    await tapWin(c, a.id); await sleep(150); await tapWin(c, b.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'mismatch'), null, { timeout: 3000 }).catch(() => {});
    const mm = await evOf(c.page, 'mismatch');
    check(`${tag}: mismatch event`, mm.length === 1 && mm[0].mismatches === 1 && mm[0].streak === 1, mm);
    await sleep(400);
    const mid = (await wins(c.page)).filter(x => x.id === a.id || x.id === b.id).map(x => x.state + ':' + x.open.toFixed(2));
    check(`${tag}: both buds stay open while the mismatch shows`, mid.every(s => s.startsWith('up')), mid);
    const lines = await voiceSince(c.page, n0);
    check(`${tag}: kind voice lines (no negative words)`, lines.length >= 2 && lines.every(l => !badText(l.text) && !/\b(no|wrong|bad|sai|không đúng)\b/i.test(l.text)), lines);
    const show = await c.page.evaluate(() => FD.debug.world._mismatchShow()), t0 = mm[0].wt;   // CONFIG mismatchShow (1.6 s; age 3: 1.8 s)
    await c.page.waitForFunction(([a, b]) => FD.debug.world.cardById(a).state === 'down' && FD.debug.world.cardById(b).state === 'down', [a.id, b.id], { timeout: 5000 }).catch(() => {});
    const tDown = await c.page.evaluate(() => FD.debug.world.time);
    check(`${tag}: close after ≈ ${show} s`, tDown - t0 >= show - 0.05 && tDown - t0 < show + 0.3, tDown - t0);
    await sleep(600);
    const end = (await wins(c.page)).filter(x => x.id === a.id || x.id === b.id).map(x => x.state + ':' + x.open.toFixed(2));
    const st = await wstate(c.page);
    check(`${tag}: both shut again, open empty, phase play`, end.every(s => s.startsWith('down') && Math.abs(parseFloat(s.split(':')[1])) < 0.1) && st.open.length === 0 && st.phase === 'play', { end, st });
    const cl = (await evOf(c.page, 'clack')).filter(e => (e.id === a.id || e.id === b.id) && e.wt >= t0);
    check(`${tag}: two soft folds — one clack each ("fwup", v soft ≈ 0.3–0.6 open/s; MECHANICS §1)`, cl.length === 2 && new Set(cl.map(e => e.id)).size === 2 && cl.every(e => e.v > 0.05 && e.v < 2), cl);
    const lb = (await evOf(c.page, 'land')).filter(e => (e.id === a.id || e.id === b.id) && e.wt >= t0 && e.kind !== 'over');
    check(`${tag}: no land {back} any more (MECHANICS D5: a leafy fold has no touchdown)`, lb.length === 0, lb);
    const sv = await c.page.evaluate(() => window.__shiver);
    check(`${tag}: both flowers shiver (wiggle ≈ ±0.05 rad) only in the last 0.45 s of the show`, [a.id, b.id].every(id => sv[id] && sv[id].max > 0.03 && sv[id].max <= 0.0505 && sv[id].firstWt > t0 + show - 0.6), { sv, t0, show });
    const dr = await c.page.evaluate(() => window.__droop);
    check(`${tag}: both flowers droop (droop → ≥ 0.9) before folding, never above 1, back to 0 after`, [a.id, b.id].every(id => dr[id] && dr[id].max >= 0.9 && dr[id].max <= 1.0001 && dr[id].firstWt > t0 + show - 0.6) && (await c.page.evaluate(ids => ids.every(i => FD.debug.world.cardById(i).droop < 0.05), [a.id, b.id])), { dr, t0, show });
    await clearEv(c.page);
    await tapWin(c, a.id); await sleep(50);
    check(`${tag}: next tap opens normally`, (await evOf(c.page, 'flip')).length === 1);
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Third-tap reset rule + a pending match is never broken. */
async function gThird() {
  const c = await open(DEV.iphoneL, 'mute=1&seed=23&age=5');
  await startGame(c, 1); await waitPlay(c.page);
  {
    const [a, b] = await mismatchDown(c.page);
    const k = (await wins(c.page)).find(x => x.state === 'down' && x.id !== a.id && x.id !== b.id);
    await clearEv(c.page);
    await tapWin(c, a.id); await sleep(40); await tapWin(c, b.id); await sleep(150); await tapWin(c, k.id); await sleep(60);
    const cs = await wins(c.page), S = id => cs.find(x => x.id === id).state;
    check('third: an early 3rd tap (< thirdTapAfter 1.25 s of mismatch) is ignored', S(a.id) === 'up' && S(b.id) === 'up' && S(k.id) === 'down', { a: S(a.id), b: S(b.id), k: S(k.id) });
    await waitPlay(c.page, 5000).catch(() => {});
  }
  {
    const [a, b] = await mismatchDown(c.page);
    const k = (await wins(c.page)).find(x => x.state === 'down' && x.id !== a.id && x.id !== b.id);
    await clearEv(c.page);
    const m0 = (await wstate(c.page)).mismatches;
    await tapWin(c, a.id); await sleep(60); await tapWin(c, b.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'mismatch'), null, { timeout: 3000 }).catch(() => {});
    await sleep(1550);   // > CONFIG.thirdTapAfter (1.25 s after the check ≈ 0.2 s after the 2nd tap), < the 1.6 s mismatch show at age 5
    const ph = (await wstate(c.page)).phase;
    await tapWin(c, k.id); await sleep(60);
    const st = await wstate(c.page), cs = await wins(c.page), S = id => cs.find(x => x.id === id).state;
    check('third: 3rd tap after thirdTapAfter (1.25 s) of mismatch → A, B close at once, C opens, phase play', ph === 'resolve' && S(a.id) === 'down' && S(b.id) === 'down' && S(k.id) === 'up' && st.open.join() === String(k.id) && st.phase === 'play', { ph, st });
    check('third: the mismatch is counted once', st.mismatches === m0 + 1 && (await evOf(c.page, 'mismatch')).length === 1, st.mismatches - m0);
  }
  check('third: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
  const c2 = await open(DEV.ipadP, 'mute=1&seed=19&age=5');
  await startGame(c2, 1); await waitPlay(c2.page);
  const [p, q] = await pairDown(c2.page);
  const r = (await wins(c2.page)).find(x => x.state === 'down' && x.key !== p.key);
  await clearEv(c2.page);
  await tapWin(c2, p.id); await sleep(40); await tapWin(c2, q.id); await sleep(30); await tapWin(c2, r.id); await sleep(100);
  const fl = (await evOf(c2.page, 'flip')).map(e => e.id);
  check('third: a 3rd tap during a pending match is ignored', fl.length === 2 && !fl.includes(r.id), fl);
  await sleep(500);
  check('third: the pending match is confirmed', (await evOf(c2.page, 'match')).length === 1);
  await clearEv(c2.page);
  await tapWin(c2, r.id); await sleep(80);
  check('third: the bud ignored during the match opens on the next tap', (await evOf(c2.page, 'flip')).length === 1);
  check('third: zero console errors (2)', c2.errors.length === 0, c2.errors);
  await c2.close();
}

/* Tapping an open leaf / a matched leaf says its name again; it never changes anything. */
async function gTapOpen() {
  const c = await open(DEV.iphoneP, 'mute=1&seed=20&age=4');
  await startGame(c, 1); await waitPlay(c.page);
  const k = (await wins(c.page)).find(x => x.state === 'down');
  await clearEv(c.page);
  await tapWin(c, k.id); await sleep(40); await tapWin(c, k.id); await sleep(100);
  let st = await wstate(c.page);
  check('tapopen: double-tap on one bud → exactly one flip, no mismatch', (await evOf(c.page, 'flip')).length === 1 && st.open.length === 1 && st.mismatches === 0, st);
  await sleep(1200);
  await clearEv(c.page);
  const n0 = await voiceN(c.page);
  await tapWin(c, k.id); await sleep(150);
  const tp = await evOf(c.page, 'tap');
  st = await wstate(c.page);
  const kk = (await wins(c.page)).find(x => x.id === k.id);
  check('tapopen: tap on an open bud → tap event (name again)', tp.length === 1 && tp[0].id === k.id && tp[0].nameKind != null, tp);
  check('tapopen: state unchanged (still up, still the only open one)', kk.state === 'up' && st.open.join() === String(k.id) && (await evOf(c.page, 'flip')).length === 0, { kk: kk.state, open: st.open });
  const lines = await voiceSince(c.page, n0);
  check('tapopen: Toto says its name again', lines.length >= 1 && lines.every(l => !badText(l.text)), lines);
  const partner = (await wins(c.page)).find(x => x.key === k.key && x.id !== k.id);
  await tapWin(c, partner.id);
  await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
  await sleep(1000);
  await clearEv(c.page);
  const n1 = await voiceN(c.page);
  await tapWin(c, k.id); await sleep(150);
  const ev = await evTypes(c.page);
  check('tapopen: tap on a matched bud → tap only (no flip / mismatch)', ev.includes('tap') && !ev.includes('flip') && !ev.includes('mismatch'), ev);
  check('tapopen: matched bud still matched', (await wins(c.page)).find(x => x.id === k.id).state === 'matched');
  check('tapopen: matched bud name is said again', (await voiceSince(c.page, n1)).length >= 1, await voiceSince(c.page, n1));
  // 3 taps on the one open leaf → auto hint
  const k2 = (await wins(c.page)).find(x => x.state === 'down');
  await clearEv(c.page);
  await tapWin(c, k2.id); await sleep(1000);
  for (let i = 0; i < 3; i++) { await tapWin(c, k2.id); await sleep(1000); }
  check('tapopen: 3 extra taps on the same open bud → a hint', (await evOf(c.page, 'hint')).length >= 1, await evTypes(c.page));
  check('tapopen: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

/* Tapping Bao (body / head) or the bubble repeats the prompt word for word. */
async function gBao() {
  for (const d of [DEV.iphoneL, DEV.ipadP]) {
    const c = await open(d, 'mute=1&seed=61&age=4');
    await startGame(c, 1); await waitPlay(c.page);
    const tag = `bao/${d.name}`;
    const prompt = await c.page.evaluate(() => document.getElementById('bubbleText').textContent);
    const G = await c.page.evaluate(() => FD.debug.baoScreen());
    const body = { x: G.body.x + G.body.w * 0.5, y: G.body.y + G.body.h * 0.7 };
    await sleep(3500);   // let the queued peek / hide lines go by
    const n0 = await voiceN(c.page);
    await clearEv(c.page);
    await c.page.touchscreen.tap(body.x, body.y); await sleep(250);
    const lines = await voiceSince(c.page, n0);
    const hit = await c.page.evaluate(() => window.__lastHit);
    check(`${tag}: tap on Toto's body → pointerDown returns 'bao'`, hit === 'bao', hit);
    check(`${tag}: tap on Toto repeats the prompt (voice line = bubble)`, lines.length >= 1 && lines[lines.length - 1].text === prompt, { lines, prompt });
    check(`${tag}: tap on Toto opens no bud`, (await evOf(c.page, 'flip')).length === 0);
    check(`${tag}: Toto looks thoughtful`, (await c.page.evaluate(() => FD.debug.world.bao.mood)) === 'think');
    const H = await c.page.evaluate(() => FD.debug.baoScreen().head);
    const n1 = await voiceN(c.page);
    await c.page.touchscreen.tap(H.x + H.w / 2, H.y + H.h / 2); await sleep(250);
    const hl = await voiceSince(c.page, n1);
    check(`${tag}: tap on Toto repeats the prompt`, (await c.page.evaluate(() => window.__lastHit)) === 'bao' && hl.length >= 1 && hl[hl.length - 1].text === prompt, { hl, hit: await c.page.evaluate(() => window.__lastHit) });
    const n2 = await voiceN(c.page), d0 = await downs(c.page);
    await tapEl(c, '#bubble'); await sleep(250);
    const l2 = await voiceSince(c.page, n2);
    check(`${tag}: tap on the bubble repeats the prompt`, l2.length >= 1 && l2[l2.length - 1].text === prompt, l2);
    check(`${tag}: bubble tap never reaches the world`, (await downs(c.page)) === d0);
    for (let i = 0; i < 8; i++) { await c.page.touchscreen.tap(body.x, body.y); await sleep(40); }
    check(`${tag}: zero console errors (incl. rapid Toto taps)`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* The count topic (ages 4–7): number doors ↔ dot doors, matched by real touch; Toto counts aloud and names the number. */
async function findTopic(d, q, topic) {   // first chapter index with this topic for the seed (fresh storage = deterministic)
  const c = await open(d, q);
  await c.page.evaluate(() => { FD.debug.setSpeed(4); FD.debug.startGame(); });
  await c.page.waitForFunction(() => FD.debug.world.levels && FD.debug.world.levels.length === 4, null, { timeout: 8000 });
  const lv = await c.page.evaluate(() => FD.debug.world.levels.slice());
  await c.close();
  return { i: lv.indexOf(topic), levels: lv };
}
async function gCount() {
  const NUMW = { en: /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i, vi: /(^|[^\p{L}])(một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)(?![\p{L}])/iu };
  const DOTW = { en: /\bdots?\b/i, vi: /chấm tròn/i };
  for (const [d, lang, age] of [[DEV.iphoneP, 'en', 4], [DEV.ipadL, 'vi', 5]]) {
    const tag = `count/${d.name} ${lang} age${age}`;
    let seed = 0, f = null;
    for (const sd of [401, 402, 403, 404, 405, 406]) { f = await findTopic(d, `mute=1&seed=${sd}&age=${age}&lang=${lang}`, 'count'); if (f.i >= 0) { seed = sd; break; } }
    if (!seed) { check(`${tag}: a session with the count topic`, false, f); continue; }
    const c = await open(d, `mute=1&seed=${seed}&age=${age}&lang=${lang}&level=${f.i}`);
    await startGame(c, 1); await waitPlay(c.page);
    const info = await c.page.evaluate(() => { const w = FD.debug.world; return { topic: w.topic, faces: w.cards.map(k => ({ id: k.id, key: k.key, kind: k.face && k.face.kind, n: k.face && k.face.n })), prompt: document.getElementById('bubbleText').textContent }; });
    check(`${tag}: chapter ${f.i + 1} is the count topic`, info.topic === 'count', { topic: info.topic, levels: f.levels });
    const byKey = {}; info.faces.forEach(x => (byKey[x.key] = byKey[x.key] || []).push(x));
    const maxN = { 4: 5, 5: 10 }[age];
    check(`${tag}: every pair = one number door + one dot door with the same n (1..${maxN})`, Object.values(byKey).every(p => p.length === 2 && p.map(x => x.kind).sort().join() === 'dots,number' && p[0].n === p[1].n && p[0].n >= 1 && p[0].n <= maxN), byKey);
    check(`${tag}: prompt clean and about dots / numbers`, !badText(info.prompt) && (lang === 'en' ? /dot|number/i.test(info.prompt) : /chấm tròn|số/i.test(info.prompt)), info.prompt);
    // a mismatch (two different numbers) by touch, then a pair (dots door first)
    const mm = await mismatchDown(c.page);
    await clearEv(c.page);
    await tapWin(c, mm[0].id); await sleep(150); await tapWin(c, mm[1].id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'mismatch'), null, { timeout: 3000 }).catch(() => {});
    check(`${tag}: two different numbers by touch → mismatch`, (await evOf(c.page, 'mismatch')).length === 1);
    await waitPlay(c.page, 6000).catch(() => {});
    const ws = await wins(c.page), faces = await c.page.evaluate(() => Object.fromEntries(FD.debug.world.cards.map(k => [k.id, k.face && k.face.kind])));
    const dot = ws.find(x => x.state === 'down' && faces[x.id] === 'dots'), num = dot && ws.find(x => x.state === 'down' && x.key === dot.key && x.id !== dot.id);
    const n = info.faces.find(x => x.id === dot.id).n;
    await clearEv(c.page);
    const n0 = await voiceN(c.page);
    await tapWin(c, dot.id); await sleep(900);
    const l1 = await voiceSince(c.page, n0);
    check(`${tag}: opening a dot door → Toto counts the dots (number word + ${lang === 'en' ? '"dots"' : '"chấm tròn"'})`, l1.length >= 1 && l1.some(l => l.lang === lang && NUMW[lang].test(l.text) && (n === 1 || DOTW[lang].test(l.text))) && l1.every(l => !badText(l.text)), { n, l1 });
    const n1 = await voiceN(c.page);
    await tapWin(c, num.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
    await sleep(900);
    const m = await evOf(c.page, 'match'), l2 = await voiceSince(c.page, n1);
    check(`${tag}: dots door + its number door by touch → match`, m.length === 1 && [m[0].a, m[0].b].sort().join() === [dot.id, num.id].sort().join(), m);
    check(`${tag}: the match line names the number (${n}) in ${lang}, clean`, l2.length >= 1 && l2.some(l => l.lang === lang && NUMW[lang].test(l.text)) && l2.every(l => !badText(l.text)), l2);
    await c.page.evaluate(() => FD.debug.setSpeed(3));
    check(`${tag}: the count round finishes by touch`, await solveRound(c));
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Surprise round (round index 2): find each critter type, tap it with a real finger. */
async function gCritter() {
  const found = {};
  for (let seed = 301; seed < 315 && Object.keys(found).length < 3; seed++) {
    const c = await open(DEV.iphoneL, `mute=1&seed=${seed}&age=4`);
    await startGame(c, 4);
    await botToRound(c, 2);
    const s = await wstate(c.page);
    const type = s.surprise;
    if (!type || found[type]) { if (!type) check(`critter/seed${seed}: round index 2 is a surprise round`, false, s); await c.close(); continue; }
    found[type] = true;
    const tag = `critter/${type}`;
    const rounds = await c.page.evaluate(() => window.__ev.filter(e => e.type === 'round').map(e => e.surprise));
    check(`${tag}: only round index 2 of the chapter has a surprise`, rounds.length === 3 && rounds[0] == null && rounds[1] == null && rounds[2] === type, rounds);
    // main protects the round prompt for 300 + 72·len ms of wall time (speakPrompt): a critter line inside it is skipped by design
    await c.page.evaluate(() => FD.debug.setSpeed(0.25));
    await c.page.waitForFunction(() => { const r = window.__ev.filter(e => e.type === 'round').pop(); const t = document.getElementById('bubbleText').textContent;
      return r && performance.now() - r.at > 450 + 72 * t.length; }, null, { timeout: 15000 }).catch(() => {});
    await c.page.evaluate(() => FD.debug.setSpeed(3));
    const ok = await c.page.waitForFunction(() => { const k = FD.debug.world.critter; if (!k) return false;
      return (k.type === 'ptero_baby' && k.state === 'sit') || (k.type === 'trike' && k.state === 'stop') || (k.type === 'dragonfly' && k.state === 'rise' && k.t > 0.8); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
    check(`${tag}: appears and settles (enter event)`, ok && (await evOf(c.page, 'critter')).some(e => e.action === 'enter' && e.critter === type), await evOf(c.page, 'critter'));
    await c.page.evaluate(() => FD.debug.setSpeed(1));
    if (!ok) { await shot(c, `critter-${type}-fail`); await c.close(); continue; }
    const R = await c.page.evaluate(() => FD.debug.critterScreen());
    await clearEv(c.page);
    const n0 = await voiceN(c.page), st0 = await wstate(c.page);
    const idle0 = await c.page.evaluate(() => FD.debug.world._idleT);
    await c.page.evaluate(() => { window.__hyMax = 0; (function lp() { const k = FD.debug.world.critter; if (k && k.hy > window.__hyMax) window.__hyMax = k.hy; if (performance.now() < 1e12) requestAnimationFrame(lp); })(); });
    await c.page.touchscreen.tap(R.x + R.w / 2, R.y + R.h / 2); await sleep(200);
    const hit = await c.page.evaluate(() => window.__lastHit);
    const ce = await evOf(c.page, 'critter');
    check(`${tag}: real tap on critterScreen() → 'critter' + critter tap event`, hit === 'critter' && ce.some(e => e.action === 'tap' && e.critter === type), { hit, ce, R });
    const ev = await evTypes(c.page), st1 = await wstate(c.page);
    check(`${tag}: a critter tap is never a mistake (no flip / mismatch, counts unchanged)`, !ev.includes('flip') && !ev.includes('mismatch') && st1.mismatches === st0.mismatches && st1.open.length === st0.open.length, { ev, st0, st1 });
    const idle1 = await c.page.evaluate(() => FD.debug.world._idleT);
    check(`${tag}: critter tap does not reset the idle timer`, idle1 >= idle0, { idle0, idle1 });
    const lines = await voiceSince(c.page, n0);
    check(`${tag}: a tap reaction line`, lines.length >= 1 && lines.every(l => !badText(l.text)), lines);
    if (type === 'ptero_baby') {
      await sleep(300);
      check(`${tag}: tapped piglet (ptero_baby) ducks back into the hay / leaves (away / gone)`, await c.page.evaluate(() => { const k = FD.debug.world.critter; return !k || k.state === 'away' || k.state === 'gone'; }), await c.page.evaluate(() => FD.debug.world.critter && FD.debug.world.critter.state));
    } else if (type === 'dragonfly') {
      await sleep(300);
      check(`${tag}: tapped ladybird (dragonfly) does its loop-the-loop (loop / away / gone)`, await c.page.evaluate(() => { const k = FD.debug.world.critter; return !k || ['loop', 'away', 'gone'].includes(k.state); }), await c.page.evaluate(() => FD.debug.world.critter && FD.debug.world.critter.state));
    } else {
      await sleep(900);
      const hy = await c.page.evaluate(() => window.__hyMax);
      const hb = (await evOf(c.page, 'critter')).filter(e => e.action === 'hop' && e.big);
      check(`${tag}: tapped lamb (trike) does a big happy hop (hop {big:true}, hy > 40 px)`, hb.length === 1 && hy > 40, { hy, hb });
    }
    // play continues: open a pair with touch
    await waitPlay(c.page, 5000).catch(() => {});
    const p = await pairDown(c.page);
    await clearEv(c.page);
    await tapWin(c, p[0].id); await sleep(150); await tapWin(c, p[1].id); await sleep(400);
    check(`${tag}: buds still play normally after the critter`, (await evOf(c.page, 'match')).length === 1, await evTypes(c.page));
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
  check('critter: all three surprise types exercised (ptero_baby, trike, dragonfly)', found.ptero_baby && found.trike && found.dragonfly, found);
}

async function gTalk() {
  const c = await open(DEV.iphoneL, 'mute=1&seed=71&age=4');
  await startGame(c, 2);
  await toTalk(c);
  check('talk: Talk time screen opens after the chapter', await visible(c.page, 'scrTalk'));
  const tk = await c.page.evaluate(() => { const t = FD.debug.world.talk; return { answerId: t.answerId, ids: t.choices.map(c => c.id), q: document.getElementById('talkQ').textContent, btns: [...document.querySelectorAll('#talkChoices button')].map(b => ({ id: b.dataset.id, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })) }; });
  check('talk: 2–4 choice buttons, ≥ 64 px', tk.btns.length >= 2 && tk.btns.length <= 4 && tk.btns.every(b => b.w >= 64 && b.h >= 64), tk.btns);
  check('talk: question text clean', !badText(tk.q), tk.q);
  const s0 = await c.page.evaluate(() => FD.debug.world.stars);
  await clearEv(c.page);
  const d0 = await downs(c.page);
  await tapEl(c, `#talkChoices button[data-id="${tk.answerId}"]`); await sleep(300);
  const tr = await evOf(c.page, 'talkResult');
  check('talk: right answer by tap → talkResult correct', tr.length === 1 && tr[0].correct === true, tr);
  check('talk: +1 star', (await c.page.evaluate(() => FD.debug.world.stars)) === s0 + 1);
  check('talk: right button marked', await c.page.evaluate(id => document.querySelector(`#talkChoices button[data-id="${id}"]`).classList.contains('right'), String(tk.answerId)));
  check('talk: choice taps never reach the canvas', (await downs(c.page)) === d0);
  const other = tk.ids.find(i => i !== tk.answerId);
  await tapEl(c, `#talkChoices button[data-id="${other}"]`); await sleep(200);
  check('talk: a second answer is ignored', (await evOf(c.page, 'talkResult')).length === 1);
  await c.page.evaluate(() => FD.debug.setSpeed(4));
  await c.page.waitForFunction(() => FD.debug.world.level === 1 && FD.debug.mode === 'play', null, { timeout: 10000 }).catch(() => {});
  check('talk: next chapter starts, talk screen closed', (await c.page.evaluate(() => FD.debug.world.level)) === 1 && !(await visible(c.page, 'scrTalk')) && (await mode(c.page)) === 'play');
  await toTalk(c);
  const tk2 = await c.page.evaluate(() => { const t = FD.debug.world.talk; return { answerId: t.answerId, ids: t.choices.map(c => c.id) }; });
  await clearEv(c.page);
  const wrongId = tk2.ids.find(i => i !== tk2.answerId), s1 = await c.page.evaluate(() => FD.debug.world.stars);
  await tapEl(c, `#talkChoices button[data-id="${wrongId}"]`); await sleep(300);
  const tr2 = await evOf(c.page, 'talkResult');
  check('talk: wrong answer → correct:false, no star lost, right answer shown', tr2.length === 1 && tr2[0].correct === false && (await c.page.evaluate(() => FD.debug.world.stars)) === s1 && await c.page.evaluate(id => document.querySelector(`#talkChoices button[data-id="${id}"]`).classList.contains('right'), String(tk2.answerId)), tr2);
  const wl = await lastVoice(c.page);
  check('talk: wrong-answer line is kind and clean', wl && !badText(wl.text), wl);
  await c.page.evaluate(() => FD.debug.setSpeed(4));
  await c.page.waitForFunction(() => FD.debug.world.level === 2, null, { timeout: 10000 }).catch(() => {});
  check('talk: game goes on after a wrong answer', (await c.page.evaluate(() => FD.debug.world.level)) === 2);
  check('talk: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

async function gPause() {
  const c = await open(DEV.iphoneP, 'mute=1&seed=81&age=4');
  await startGame(c, 1); await waitPlay(c.page);
  const d0 = await downs(c.page);
  await tapEl(c, '#btnPause'); await sleep(300);
  check('pause: HUD pause button → paused screen', (await mode(c.page)) === 'paused' && await visible(c.page, 'scrPause'));
  check('pause: the HUD tap did not reach the canvas', (await downs(c.page)) === d0);
  const t0 = await c.page.evaluate(() => FD.debug.world.time);
  await sleep(700);
  const t1 = await c.page.evaluate(() => FD.debug.world.time);
  check('pause: world frozen while paused', t1 === t0, { t0, t1 });
  const pr = await c.page.evaluate(() => { const r = document.querySelector('#scrPause .panel').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const k = (await wins(c.page)).find(x => x.state === 'down' && !(x.sx > pr.l - 10 && x.sx < pr.r + 10 && x.sy > pr.t - 10 && x.sy < pr.b + 10)) || { sx: 8, sy: 300 };
  await clearEv(c.page);
  await c.page.touchscreen.tap(k.sx, k.sy); await sleep(150);
  check('pause: tapping a bud behind the pause screen opens nothing', (await evOf(c.page, 'flip')).length === 0 && (await mode(c.page)) === 'paused');
  await tapEl(c, '#btnResume'); await sleep(300);
  check('pause: Resume → play', (await mode(c.page)) === 'play' && !(await visible(c.page, 'scrPause')));
  check('pause: Resume tap did not reach the canvas', (await downs(c.page)) === d0);
  await sleep(300);
  check('pause: world runs again', (await c.page.evaluate(() => FD.debug.world.time)) > t1);
  const kd = (await wins(c.page)).find(x => x.state === 'down');
  await clearEv(c.page); await tapWin(c, kd.id); await sleep(150);
  check('pause: taps work after resume', (await evOf(c.page, 'flip')).length === 1);
  const hide = h => c.page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); await sleep(200);
  check('visibility: hidden → paused', (await mode(c.page)) === 'paused');
  const open0 = (await wstate(c.page)).open;
  await hide(false); await sleep(300);
  check('visibility: back → stays on the pause screen (child resumes)', (await mode(c.page)) === 'paused' && await visible(c.page, 'scrPause'));
  await tapEl(c, '#btnResume'); await sleep(200);
  check('visibility: resume works, the open bud is still open', (await mode(c.page)) === 'play' && (await wstate(c.page)).open.join() === open0.join(), { open0 });
  await tapEl(c, '#btnPause'); await tapEl(c, '#btnHome'); await sleep(300);
  check('pause: Home → title', (await mode(c.page)) === 'title' && await visible(c.page, 'scrTitle'));
  await tapEl(c, '#btnPlay'); await sleep(300);
  check('pause: Play from title after Home → fresh session', (await mode(c.page)) === 'play' && (await c.page.evaluate(() => FD.debug.world.level)) === 0 && (await c.page.evaluate(() => FD.debug.world.stars)) === 0);
  await toTalk(c);
  await hide(true); await sleep(200); await hide(false);
  check('pause: visibility pause during Talk time', (await mode(c.page)) === 'paused');
  await tapEl(c, '#btnResume'); await sleep(200);
  check('pause: resume returns to Talk time', (await mode(c.page)) === 'talk' && await visible(c.page, 'scrTalk'));
  check('pause: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

/* Rotate mid-round: leaves re-laid out on screen, no overlaps, Bao never on a stone, taps still work. */
async function gRotate() {
  const pairsV = [[DEV.iphoneP, DEV.iphoneL], [DEV.iphoneL, DEV.iphoneP], [DEV.ipadL, DEV.ipadP], [DEV.ipadP, DEV.ipadL]];
  for (const [a, b] of pairsV) {
    const c = await open(a, `mute=1&seed=91&age=5`);
    await startGame(c, 1); await waitPlay(c.page);
    const tag = `rotate/${a.name}→${b.name}`;
    const p = await pairDown(c.page);
    await tapWin(c, p[0].id); await sleep(100); await tapWin(c, p[1].id); await sleep(700);
    await waitPlay(c.page);
    const op = (await wins(c.page)).find(x => x.state === 'down');
    await tapWin(c, op.id); await sleep(300);
    const before = await wstate(c.page);
    await c.page.setViewportSize(b.viewport);
    // wait for the new layout (main debounces resize 120 ms) instead of a fixed sleep
    const land = b.viewport.width > b.viewport.height;
    await c.page.waitForFunction(l => { const L = FD.debug.world.layout; return (l ? L.W > L.H : L.H > L.W) && L.grid && FD.debug.view().W === L.W; }, land, { timeout: 3000 }).catch(() => {});
    await sleep(60);
    const st = await c.page.evaluate(() => { const w = FD.debug.world, L = w.layout; return { W: L.W, H: L.H, cw: L.grid && L.grid.cw, state: w.state, round: w.round, found: w.found, open: w.open.slice(), cards: w.cards.map(c => ({ id: c.id, state: c.state, open: c.open })) }; });
    const landscape = b.viewport.width > b.viewport.height;
    check(`${tag}: world re-laid out to the new shape`, landscape ? st.W > st.H : st.H > st.W, { W: st.W, H: st.H });
    check(`${tag}: same round, found pairs kept`, st.round === before.round && st.found === before.found && st.state === 'round', { before, st });
    check(`${tag}: open bud keeps its state, matched stay matched`, st.open.join() === String(op.id) && st.cards.find(x => x.id === op.id).state === 'up' && st.cards.filter(x => x.state === 'matched').length === 2, st.cards);
    check(`${tag}: buds ≥ 104 px`, st.cw >= 104, st.cw);
    const lv = await sampleLayout(c.page, 400);
    check(`${tag}: buds on screen, no overlaps, clear of HUD/bubble, Toto never on a bud`, lv.length === 0, lv);
    await clearEv(c.page);
    const partner = (await wins(c.page)).find(x => x.key === op.key && x.id !== op.id);
    await tapWin(c, partner.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
    check(`${tag}: real tap after rotation matches the open bud's partner`, (await evOf(c.page, 'match')).length === 1);
    const lv2 = await sampleLayout(c.page, 350);
    check(`${tag}: head stays off the buds while it stretches after the rotation`, lv2.length === 0, lv2);
    // rotate back while the head is stretched toward a leaf
    await waitPlay(c.page, 5000).catch(() => {});
    const k3 = (await wins(c.page)).find(x => x.state === 'down');
    if (k3) { await tapWin(c, k3.id); await sleep(150); }
    await c.page.setViewportSize(a.viewport); await sleep(400);
    const lv3 = await sampleLayout(c.page, 350);
    check(`${tag}: rotate back with the head stretched → still clean`, lv3.length === 0, lv3);
    await c.page.evaluate(() => FD.debug.setSpeed(3));
    const done = await solveRound(c);
    await waitState(c.page, 'roundDone', 8000).catch(() => {});
    check(`${tag}: round finishes after rotation`, done && (await c.page.evaluate(() => FD.debug.world.state)) !== 'round');
    const ui = await c.page.evaluate(() => ['hud', 'bubble'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, l: r.left | 0, r: r.right | 0, t: r.top | 0, b: r.bottom | 0 }; }));
    check(`${tag}: HUD and bubble on screen`, ui.every(u => u.l >= 0 && u.r <= a.viewport.width + 1 && u.t >= 0 && u.b <= a.viewport.height), ui);
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, 'rotate-fail');
    await c.close();
  }
  // rotation during the scroll and during the peek
  const c = await open(DEV.iphoneL, 'mute=1&seed=97&age=4');
  await startGame(c, 1, false);
  await c.page.waitForFunction(() => FD.debug.world.phase === 'scroll' && FD.debug.world.scrollT > 0.2, null, { timeout: 10000 });
  await c.page.setViewportSize(DEV.iphoneP.viewport); await sleep(300);
  await c.page.waitForFunction(() => FD.debug.world.phase === 'peek', null, { timeout: 8000 }).catch(() => {});
  await c.page.setViewportSize(DEV.iphoneL.viewport); await sleep(300);
  const lv = await sampleLayout(c.page, 400);
  check('rotate/during scroll + peek: layout clean afterwards', lv.length === 0, lv);
  await waitPlay(c.page).catch(() => {});
  const dx = await c.page.evaluate(() => ({ dx: FD.debug.world.buildingDx, phase: FD.debug.world.phase }));
  check('rotate/during scroll: tree settles at dx 0 and play starts', dx.dx === 0 && dx.phase === 'play', dx);
  check('rotate/during scroll: zero console errors', c.errors.length === 0, c.errors);
  await c.close();
}

/* A tap on empty ground / sky / the gap between stones: nothing happens (no flip, no tap event, open stone stays open). */
async function gGround() {
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const c = await open(d, 'mute=1&seed=27&age=4');
    await startGame(c, 1); await waitPlay(c.page);
    const tag = `ground/${d.name}`;
    const pts = await c.page.evaluate(() => {
      const w = FD.debug.world, L = w.layout, v = FD.debug.view(), css = (x, y) => ({ x: v.left + x * v.s, y: v.top + y * v.s });
      const B = w.baoBox(), R = L.grid.building, out = {};
      // ground: on the valley floor, on the far side from Bao
      const fx = B.x + B.w / 2 < L.W / 2 ? L.W - L.ins.right - 50 : L.ins.left + 50;
      out.ground = css(fx, Math.min(L.H - L.ins.bottom - 20, L.groundY + 40));
      // the sky above the dig site (below the HUD / bubble)
      const hud = document.getElementById('hud').getBoundingClientRect(), bub = document.getElementById('bubble').getBoundingClientRect();
      const skyY = v.top + (R.y - R.roofH) * v.s - 14;
      out.sky = skyY > Math.max(hud.bottom, bub.bottom) + 10 ? { x: v.left + (R.x + R.w / 2) * v.s, y: skyY } : null;
      // the gap between two neighbouring stones of a row (only when it is wider than both 10 px hit margins)
      const cs = w.cards.slice().sort((a, b) => a.y - b.y || a.x - b.x);
      for (let i = 0; i + 1 < cs.length; i++) { const a = cs[i], b = cs[i + 1]; if (Math.abs(a.y - b.y) < 1) { const gap = (b.x - b.w / 2) - (a.x + a.w / 2); if (gap > 24) { out.gap = css((a.x + a.w / 2 + b.x - b.w / 2) / 2, a.y); out.gapPx = gap; break; } } }
      return out;
    });
    const k = (await wins(c.page)).find(x => x.state === 'down');
    await tapWin(c, k.id); await sleep(600);
    for (const nm of ['ground', 'sky', 'gap']) {
      const p = pts[nm];
      if (!p) { console.log(`      (${tag}: no ${nm} point on this layout)`); continue; }
      await clearEv(c.page);
      const s0 = await wstate(c.page);
      await c.page.touchscreen.tap(p.x, p.y); await sleep(250);
      const hit = await c.page.evaluate(() => window.__lastHit), ev = (await evTypes(c.page)).filter(t => ['flip', 'tap', 'mismatch', 'match', 'critter', 'hint'].includes(t)), s1 = await wstate(c.page);
      check(`${tag}: tap on empty ${nm} → pointerDown null, nothing turns, the open bud stays open`, hit === null && ev.length === 0 && s1.open.join() === s0.open.join() && s1.mismatches === s0.mismatches, { hit, ev, p, s0: s0.open, s1: s1.open });
    }
    for (let i = 0; i < 6; i++) { await c.page.touchscreen.tap(pts.ground.x, pts.ground.y); await sleep(30); }
    check(`${tag}: rapid ground taps: no state change`, (await wstate(c.page)).open.join() === String(k.id));
    const partner = (await wins(c.page)).find(x => x.key === k.key && x.id !== k.id);
    await clearEv(c.page); await tapWin(c, partner.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
    check(`${tag}: after ground taps the open bud still matches its partner`, (await evOf(c.page, 'match')).length === 1);
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Talk time on the homes chapter (age 4, chapter 4 = homes): picture buttons, answered by touch. */
async function gTalkHomes() {
  for (const lang of ['en', 'vi']) {
    const c = await open(DEV.ipadP, `mute=1&seed=73&age=4&level=3&lang=${lang}`);
    await startGame(c, 2); await waitPlay(c.page);
    const topic = await c.page.evaluate(() => FD.debug.world.topic);
    check(`talkhomes/${lang}: age 4 chapter 4 is the homes topic`, topic === 'homes', topic);
    const faces = await c.page.evaluate(() => FD.debug.world.cards.map(k => k.face && k.face.sprite));
    const seaSprites = await c.page.evaluate(() => (FD.FARM || []).map(a => 'animal_' + a).concat((FD.FARM_HOME_LIST || []).map(h => 'home_' + h)));
    check(`talkhomes/${lang}: hatches show farm friends ↔ farm homes (animal_<FD.FARM> / home_<FD.FARM_HOME_LIST>)`, faces.length >= 4 && faces.every(f => seaSprites.includes(f)) && faces.some(f => /^home_/.test(f)), faces);
    await toTalk(c);
    const tk = await c.page.evaluate(() => {
      const t = FD.debug.world.talk;
      const ink = cv => { if (!cv || !cv.width) return 0; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; return n / (d.length / 16); };
      return { promptKey: t.promptKey, answerId: t.answerId, choices: t.choices.map(x => ({ id: x.id, kind: x.kind, value: x.value, sprite: x.sprite })), q: document.getElementById('talkQ').textContent,
        btns: [...document.querySelectorAll('#talkChoices button')].map(b => ({ id: b.dataset.id, ink: ink(b.querySelector('canvas')), label: (b.querySelector('small') || {}).textContent, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })),
        show: ink(document.getElementById('talkShow')), showHidden: document.getElementById('talkShow').classList.contains('hidden') };
    });
    check(`talkhomes/${lang}: question "Where does the {animal} live?" clean`, /homes/.test(tk.promptKey) && !badText(tk.q) && (lang === 'en' ? /live/.test(tk.q) : /sống ở đâu|nhà của ai/.test(tk.q)), tk.q);
    check(`talkhomes/${lang}: 3 farm-home choices with home_* sprites, buttons ≥ 64 px`, tk.choices.length === 3 && tk.choices.every(x => x.kind === 'home' && seaSprites.includes(x.sprite || 'home_' + x.value)) && tk.btns.every(b => b.w >= 64 && b.h >= 64), tk);
    check(`talkhomes/${lang}: every choice button draws its home picture + a clean label`, tk.btns.every(b => b.ink > 0.02 && !badText(b.label)), tk.btns);
    check(`talkhomes/${lang}: the animal picture is shown`, !tk.showHidden && tk.show > 0.02, { show: tk.show, hidden: tk.showHidden });
    await clearEv(c.page);
    const s0 = await c.page.evaluate(() => FD.debug.world.stars);
    await tapEl(c, `#talkChoices button[data-id="${tk.answerId}"]`); await sleep(300);
    const tr = await evOf(c.page, 'talkResult');
    check(`talkhomes/${lang}: right home by touch → correct, +1 star`, tr.length === 1 && tr[0].correct === true && (await c.page.evaluate(() => FD.debug.world.stars)) === s0 + 1, tr);
    const vl = await lastVoice(c.page);
    check(`talkhomes/${lang}: praise line in ${lang}, clean`, vl && vl.lang === lang && !badText(vl.text), vl);
    await c.page.evaluate(() => FD.debug.setSpeed(6));
    await c.page.waitForFunction(() => FD.debug.mode === 'done', null, { timeout: 15000 }).catch(() => {});
    check(`talkhomes/${lang}: last chapter's talk → done screen`, (await mode(c.page)) === 'done' && await visible(c.page, 'scrDone'), await mode(c.page));
    check(`talkhomes/${lang}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Every asset the game references loads (no 404, no 'missing image'), incl. the manifest / icons in index.html. */
async function gAssets() {
  const c = await open(DEV.ipadL, 'mute=1');
  await sleep(500);
  const r = await c.page.evaluate(async () => {
    const A = FD.Assets, missing = Object.keys(A.files).filter(n => !A.images[n] || !(A.images[n].naturalWidth > 0));
    const links = [...document.querySelectorAll('link[href], img[src], script[src]')].map(e => e.href || e.src).filter(u => u.startsWith(location.origin));
    const bad = [];
    for (const u of links) { try { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) bad.push(r.status + ' ' + u); } catch (e) { bad.push('ERR ' + u); } }
    let man = null; const ml = document.querySelector('link[rel="manifest"]');
    if (ml) { try { man = await (await fetch(ml.href)).json(); for (const ic of man.icons || []) { const u = new URL(ic.src, ml.href).href; const r = await fetch(u); if (!r.ok) bad.push(r.status + ' manifest icon ' + u); } } catch (e) { bad.push('manifest ' + e); } }
    return { n: Object.keys(A.files).length, missing, links: links.length, bad, sprites: Object.keys(A.files).filter(n => /^(animal|home)_/.test(n)) };
  });
  check('assets: every FD.Assets image loaded (naturalWidth > 0)', r.missing.length === 0 && r.n > 40, r);
  check('assets: every <link>/<img>/<script> + manifest icon is HTTP 200', r.bad.length === 0, r.bad);
  const need = await c.page.evaluate(() => ({ sea: (FD.FARM || []).map(a => 'animal_' + a).concat((FD.FARM_HOME_LIST || []).map(h => 'home_' + h)),
    land: (FD.ANIMALS || []).map(a => 'animal_' + a),
    alias: !!FD.FARM && ['ARCTIC', 'JUNGLE', 'SEA'].every(p => FD[p] === FD.FARM && FD[p + '_HOMES'] === FD.FARM_HOMES && FD[p + '_HOME_LIST'] === FD.FARM_HOME_LIST),
    farmOk: (FD.FARM || []).join() === 'cow,pig,hen,duck,dog,rabbit' && (FD.FARM_HOME_LIST || []).join() === 'barn,mud,coop,pond,kennel,hutch' && JSON.stringify(FD.FARM_HOMES) === JSON.stringify({ cow: 'barn', pig: 'mud', hen: 'coop', duck: 'pond', dog: 'kennel', rabbit: 'hutch' }),
    things: (FD.THINGS || []).join() }));
  check('assets: FD.FARM / FD.FARM_HOMES / FD.FARM_HOME_LIST are the 6 farm friends and their 6 homes, FD.ARCTIC* / FD.JUNGLE* / FD.SEA* are the same objects (DESIGN §5, MECHANICS §3)', need.farmOk && need.alias, need);
  check('assets: FD.THINGS = tractor, bucket, boot, ball, kite, can (DESIGN §5)', need.things === 'tractor,bucket,boot,ball,kite,can', need.things);
  check('assets: a sprite for every farm friend and farm home (animal_cow … home_hutch)', need.sea.length === 12 && need.sea.every(n => r.sprites.includes(n)), need.sea.filter(n => !r.sprites.includes(n)));
  check('assets: a sprite for every land animal still used by the letter topics', need.land.length >= 6 && need.land.every(n => r.sprites.includes(n)), need.land.filter(n => !r.sprites.includes(n)));
  const env = await c.page.evaluate(() => { const ks = Object.keys(FD.Assets.files); const want = []; for (const m of ['sunny', 'breezy', 'rain', 'rainbow']) for (const l of ['far', 'mid', 'ground']) want.push(l + '_' + m); return { miss: want.filter(n => !ks.some(k => k.endsWith(n) || k.endsWith(n + '.svg'))).concat(['rainbow', 'log'].filter(n => !ks.some(k => k.endsWith(n)))), old: ks.filter(k => /morning|noon|sunset|night|spring|summer|autumn|winter/.test(k)), parts: ['straw', 'leaf', 'petal', 'glint', 'rain', 'drip', 'sparkle', 'star', 'puff', 'confetti_a', 'confetti_b'].filter(n => !ks.some(k => k.endsWith(n))), wsp: (FD.Weather.SPRITES || []).filter(n => !['dot', 'ring'].includes(n) && !ks.some(k => k.endsWith(n))) }; });
  check('assets: env layers far/mid/ground × sunny/breezy/rain/rainbow + rainbow.svg + log.svg, no old season / time-of-day files', env.miss.length === 0 && env.old.length === 0, env);
  check('assets: particles straw, leaf, petal, glint, rain, drip, sparkle, star, puff, confetti + every Weather.SPRITES sprite loaded (MECHANICS §8)', env.parts.length === 0 && env.wsp.length === 0, env);
  const wsp = await c.page.evaluate(() => (FD.Weather.SPRITES || []).join());
  check('assets: Weather.SPRITES = glint straw leaf petal rain drip sparkle star puff confetti_a confetti_b dot ring (snow / drift / flake dropped)', wsp === 'glint,straw,leaf,petal,rain,drip,sparkle,star,puff,confetti_a,confetti_b,dot,ring', wsp);
  check('assets: zero console errors / failed requests / missing-image warnings', c.errors.length === 0, c.errors);
  await c.close();
}

/* Full bot sessions: ages 3–7 × en / vi at high speed, a few in parallel. */
/* Popo QA: no Bao-theme word in any user-visible text — every raw i18n string, every DOM screen (text + aria-label/title/alt/
 * placeholder, document.title, manifest name) in en and vi, and the voice log of a short real-touch round. */
async function gTheme() {
  for (const lang of ['en', 'vi']) {
    const c = await open(DEV.iphoneP, 'mute=1&seed=11&lang=' + lang);
    const raw = await c.page.evaluate(l => FD.I18N.keys(l).map(k => [k, [].concat(FD.I18N.raw(l, k)).join(' || ')]), lang);
    const rawBad = raw.filter(([k, v]) => themeWord(v)).map(([k, v]) => k + ': ' + themeWord(v) + ' — ' + v.slice(0, 80));
    check(`theme/${lang}: no forbidden word (Bin, jungle, flower, bud, spring, card, … / rừng, hoa, mùa, thẻ, …) in any raw i18n string (${raw.length} keys)`, rawBad.length === 0, rawBad.slice(0, 8));
    const domText = () => c.page.evaluate(() => {
      const out = [document.title];
      document.querySelectorAll('body *').forEach(el => {
        if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
        for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) out.push(n.textContent.trim());
        for (const a of ['aria-label', 'title', 'alt', 'placeholder']) if (el.getAttribute(a)) out.push(el.getAttribute(a));
      });
      return out;
    });
    const seen = new Set();
    const scan = async where => { for (const t of await domText()) if (themeWord(t)) seen.add(where + ': "' + t.slice(0, 80) + '"'); };
    await scan('title');
    await openSettingsByHold(c); await scan('settings');
    await tapEl(c, '#btnSettingsDone');
    await installEv(c.page); await startGame(c, 2); await waitPlay(c.page);
    await c.page.evaluate(() => FD.debug.setSpeed(1));
    const p = await pairDown(c.page);
    await tapWin(c, p[0].id); await sleep(250); await tapWin(c, p[1].id); await sleep(900);
    await scan('play');
    await tapEl(c, '#btnPause'); await sleep(300); await scan('pause');
    check(`theme/${lang}: no old-theme word in any DOM text (title, settings, play, pause)`, seen.size === 0, [...seen].slice(0, 8));
    const vl = await c.page.evaluate(() => FD.debug.voiceLog.map(l => l.text));
    const vb = vl.filter(t => themeWord(t));
    check(`theme/${lang}: voice log clean (${vl.length} lines)`, vl.length >= 2 && vb.length === 0, vb.slice(0, 5));
    // what the TTS engine actually receives ("Toto" unchanged in both languages): never a forbidden word, never "Su Ri" / "Ki Ki"
    const sp = await c.page.evaluate(l => FD.I18N.keys(l).flatMap(k => [].concat(FD.I18N.raw(l, k))).map(t => FD.Voice.spoken(l, String(t).replace(/\{child\}/g, 'Mầm'))), lang);
    const spBad = sp.filter(t => themeWord(t));
    check(`theme/${lang}: every line as sent to TTS (Voice.spoken) is clean (${sp.length} lines)`, sp.length > 50 && spBad.length === 0, spBad.slice(0, 5));
    // times of day: weather names + one line per mood naming it
    const wx = await c.page.evaluate(l => ({ names: (FD.Weather && FD.Weather.NAMES || []).join(), lines: [0, 1, 2, 3].map(i => [].concat(FD.I18N.raw(l, 'weather.' + i) || []).join(' || ')) }), lang);
    const moodRe = lang === 'en' ? [/sun/i, /wind|breez/i, /rain/i, /rainbow/i] : [/nắng|mặt trời/i, /gió/i, /mưa/i, /cầu vồng/i];
    const oldRe = lang === 'en' ? /morning|\bnoon|sunset|night|starry/i : /buổi sáng|buổi trưa|hoàng hôn|ban đêm|đêm/i;
    check(`theme/${lang}: moods sunny → breezy → rain → rainbow, each weather line names its weather (no old season / time-of-day words)`, wx.names === 'sunny,breezy,rain,rainbow' && wx.lines.every((t, i) => t && moodRe[i].test(t) && !oldRe.test(t)), wx);
    if (lang === 'en') {
      const man = await c.page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); return l ? (await fetch(l.href)).text() : ''; });
      check('theme: web manifest name clean', !themeWord(man), man.slice(0, 200));
    }
    check(`theme/${lang}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* ---------- Toto: the bloom (DESIGN §1.1, MECHANICS §5) ---------- */
const cardAx = (page, id) => page.evaluate(id => { const c = FD.debug.world.cardById(id); return { axis: c.axis, fdir: c.fdir, state: c.state, open: +c.open.toFixed(3) }; }, id);
async function tapAt(c, k, fx, fy) { const x = k.sx + fx * k.sw, y = k.sy + fy * k.sh; await c.page.touchscreen.tap(x, y); return { x, y }; }
/* Per-frame petal probe: peak open per bud, world time when open first reaches 0.95 after a flip, min squash (the swell stretch < 0). */
async function installLidProbe(page) {
  await page.evaluate(() => {
    window.__lid = { max: {}, t95: {}, sqMin: {} };
    // the peak open is sampled after EVERY 1/120 s world sub-step (the stop at openMax lasts one step — rAF frames miss it)
    const W0 = FD.debug.world, st = W0._step;
    W0._step = function (h) { const r = st.call(this, h); const L = window.__lid; for (const k of this.cards || []) if (k.state !== 'down') L.max[k.id] = Math.max(L.max[k.id] || 0, k.open); return r; };
    (function lp() { const W = FD.debug.world; for (const k of W.cards || []) { const L = window.__lid; if (k.state !== 'down') { L.sqMin[k.id] = Math.min(L.sqMin[k.id] == null ? 0 : L.sqMin[k.id], k.squash || 0); if (k.open >= 0.95 && L.t95[k.id] == null) L.t95[k.id] = W.time; } } requestAnimationFrame(lp); })();
  });
}
const resetLid = page => page.evaluate(() => { window.__lid = { max: {}, t95: {}, sqMin: {} }; });
async function gBloom() {
  for (const d of ALL) {
    const c = await open(d, 'mute=1&seed=33&age=4');
    await installLidProbe(c.page);
    await startGame(c, 1); await waitPlay(c.page);
    const tag = `bloom/${d.name}`;
    await sleep(700);   // let the hide wave's folds finish first
    // 1. a mismatch: A tapped on its LEFT edge, X on its BOTTOM edge — the touch point no longer matters
    const [A, X] = await mismatchDown(c.page);
    await clearEv(c.page); await resetLid(c.page);
    const t0 = await c.page.evaluate(() => FD.debug.world.time);
    await tapAt(c, A, -0.40, -0.10); await sleep(60);
    const a1 = await cardAx(c.page, A.id);
    check(`${tag}: tap on the LEFT part opens the bud (axis 'y', fdir −1)`, a1.axis === 'y' && a1.fdir === -1 && a1.state === 'up', a1);
    await tapAt(c, X, 0.03, 0.42); await sleep(60);
    const x1 = await cardAx(c.page, X.id);
    check(`${tag}: tap on the BOTTOM part opens the bud (axis 'y', fdir −1)`, x1.axis === 'y' && x1.fdir === -1 && x1.state === 'up', x1);
    await sleep(200);
    const a2 = await cardAx(c.page, A.id);
    check(`${tag}: the doors are open (> 0.9, ≤ openMax 1.10) shortly after the tap`, a2.open > 0.9 && a2.open <= 1.1001, a2);
    const fl = await evOf(c.page, 'flip'), L = await c.page.evaluate(() => window.__lid);
    const tt = [A.id, X.id].map(id => { const f = fl.find(e => e.id === id); return f && L.t95[id] != null ? +(L.t95[id] - f.wt).toFixed(3) : null; });
    check(`${tag}: door spring: open ≥ 0.95 ≈ 0.19 s after the flip (MECHANICS D2; frame-sampled, 0.12–0.28 s)`, tt.every(t => t != null && t >= 0.12 && t <= 0.28), tt);
    check(`${tag}: the doors bang open past flat (per-sub-step peak > 1.04) and stop at openMax 1.10 (MECHANICS D1)`, [A.id, X.id].every(id => L.max[id] > 1.04 && L.max[id] <= 1.1001), [A.id, X.id].map(id => L.max[id]));
    check(`${tag}: the bud swells first (squash < −0.03 = stretched tall, ≥ −0.12)`, [A.id, X.id].every(id => L.sqMin[id] < -0.03 && L.sqMin[id] >= -0.1201), [A.id, X.id].map(id => L.sqMin[id]));
    await c.page.waitForFunction(([a, b]) => window.__ev.filter(e => e.type === 'clack' && (e.id === a || e.id === b)).length >= 2, [A.id, X.id], { timeout: 6000 }).catch(() => {});
    await sleep(100);
    const lo = (await evOf(c.page, 'land')).filter(e => e.kind === 'over' && e.wt >= t0 && (e.id === A.id || e.id === X.id));
    check(`${tag}: one soft bloom-hop landing per bud (land {over, hard:false, axis 'y', fdir −1})`, lo.length === 2 && lo.every(e => e.hard === false && e.axis === 'y' && e.fdir === -1) && new Set(lo.map(e => e.id)).size === 2, lo.map(e => [e.id, e.hard, e.axis, e.fdir]));
    const bu = (await evOf(c.page, 'bubbles')).filter(e => e.wt >= t0 && (e.id === A.id || e.id === X.id));
    const fw = id => (fl.find(e => e.id === id) || {}).wt;
    check(`${tag}: one straw spray (bubbles {kind:'straw'}) per hatch when open passes 0.5 (0.05–0.22 s after its flip)`, bu.length === 2 && bu.every(e => e.kind === 'straw' && e.pollen === true && e.wt - fw(e.id) > 0.05 && e.wt - fw(e.id) < 0.22), bu.map(e => [e.id, e.kind, +(e.wt - fw(e.id)).toFixed(3)]));
    const cl = (await evOf(c.page, 'clack')).filter(e => e.wt >= t0 && (e.id === A.id || e.id === X.id));
    const lb = (await evOf(c.page, 'land')).filter(e => e.kind === 'back' && e.wt >= t0 && (e.id === A.id || e.id === X.id));
    check(`${tag}: mismatch → both flowers fold shut softly (one clack each, v soft < 2 open/s), no land {back}`, cl.length === 2 && new Set(cl.map(e => e.id)).size === 2 && lb.length === 0 && cl.every(e => e.v > 0.05 && e.v < 2), { cl, lb });
    const shut = await Promise.all([A.id, X.id].map(id => cardAx(c.page, id)));
    check(`${tag}: after the fold both are closed buds (state down, open ≈ 0)`, shut.every(k => k.state === 'down' && Math.abs(k.open) < 0.02), shut);
    await waitPlay(c.page, 5000).catch(() => {});
    // 2. a pair: RIGHT part and TOP part (above the closed bud, where the open petals will be)
    let [P, Q] = await pairDown(c.page);
    await clearEv(c.page);
    await tapAt(c, P, 0.42, 0.10); await sleep(60);
    const p1 = await cardAx(c.page, P.id);
    check(`${tag}: tap on the RIGHT part opens the bud`, p1.state === 'up' && p1.axis === 'y' && p1.fdir === -1, p1);
    await tapAt(c, Q, -0.04, -0.42); await sleep(60);
    const q1 = await cardAx(c.page, Q.id);
    check(`${tag}: tap on the TOP part (above the closed bud, where the open petals will be, inside the box) opens the bud`, q1.state === 'up' && q1.axis === 'y' && q1.fdir === -1, q1);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
    check(`${tag}: the pair opened by edge taps matches (no fold)`, (await evOf(c.page, 'match')).length === 1 && (await evOf(c.page, 'clack')).length === 0);
    await sleep(900); await waitPlay(c.page, 5000).catch(() => {});
    // 3. dead centre and the 10 px hit margin just outside the left edge
    const R = (await wins(c.page)).find(x => x.state === 'down' && x.open < 0.05);
    if (R) {
      await clearEv(c.page);
      await tapAt(c, R, 0, 0); await sleep(60);
      const r1 = await cardAx(c.page, R.id), hit = await c.page.evaluate(() => window.__lastHit);
      check(`${tag}: dead-centre tap opens the bud`, r1.state === 'up' && (await evOf(c.page, 'flip')).some(e => e.id === R.id), { r1, hit });
    }
    const M = (await wins(c.page)).find(x => x.state === 'down' && x.open < 0.05 && (!R || x.id !== R.id));
    if (M) {
      const sc = await c.page.evaluate(() => FD.debug.view().s);
      await clearEv(c.page);
      await c.page.touchscreen.tap(M.sx - M.sw / 2 - 5 * sc, M.sy); await sleep(60);
      const m1 = await cardAx(c.page, M.id), f2 = await evOf(c.page, 'flip');
      check(`${tag}: tap 5 px outside the left edge (hit margin) opens it`, f2.some(e => e.id === M.id) && m1.axis === 'y' && m1.fdir === -1, { m1, fl: f2.map(e => e.id) });
    }
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, 'bloom-fail');
    await c.close();
  }
}

/* ---------- Toto: the sprout (DESIGN §1.2, MECHANICS §5) ---------- */
/* Samples every frame during phase 'deal' (raw, not interpolated values): per bud its rest box (must never move: buds grow in place),
 * dealX / dealY (always 0), grow (0..1.12, a springy pop past 1), the sprout sway dealRot (≤ 0.18 rad, decaying), open (closed), and
 * whether the grown flower box stays inside the screen sideways. */
async function installDealProbe(page) {
  await page.evaluate(() => {
    window.__dp = { side: [], moved: [], offs: [], rot: [], grow: [], inFlight: 0, frames: 0, open: [], rest: {}, gmax: {}, gmid: {}, rot0: {} };
    (function lp() {
      const w = FD.debug.world, v = FD.debug.view(), D = window.__dp;
      if (w && w.state === 'round' && w.phase === 'deal') {
        D.frames++;
        for (const c of w.cards) {
          const r = D.rest[c.id];
          if (!r) D.rest[c.id] = { x: c.x, y: c.y };
          else if (Math.abs(r.x - c.x) > 0.01 || Math.abs(r.y - c.y) > 0.01) D.moved.push('c' + c.id + ' moved to ' + [c.x, c.y].map(n => n.toFixed(1)));
          if (c.dealX || c.dealY) D.offs.push('c' + c.id + ' dealX/Y ' + [c.dealX, c.dealY].map(n => +(+n).toFixed(2)));
          const g = c.grow == null ? c.deal : c.grow;
          if (!(g >= -0.001 && g <= 1.1201)) D.grow.push('c' + c.id + ' grow ' + g);
          if (Math.abs(c.dealRot || 0) > 0.1801) D.rot.push('c' + c.id + ' dealRot ' + (+c.dealRot).toFixed(3));
          if (c.dealRot0 && D.rot0[c.id] == null) D.rot0[c.id] = c.dealRot0;
          D.gmax[c.id] = Math.max(D.gmax[c.id] || 0, g);
          if (g > 0.05 && g < 0.95) { D.inFlight++; D.gmid[c.id] = true; }
          if (c.open > 0.001) D.open.push('c' + c.id + ' open ' + c.open.toFixed(2));
          const cx = v.left + c.x * v.s, hw = 0.5 * c.w * Math.max(1, g) * v.s;
          if (g > 0.001 && (cx - hw < -2 || cx + hw > innerWidth + 2)) D.side.push('c' + c.id + ' x=' + (cx | 0) + ' hw=' + (hw | 0) + ' g=' + g.toFixed(2));
        }
      }
      requestAnimationFrame(lp);
    })();
  });
}
async function gSprout() {
  for (const [d, age] of [[DEV.iphoneP, 7], [DEV.iphoneL, 7], [DEV.ipadP, 3], [DEV.ipadL, 5], [DEV.iphoneL, 4]]) {
    const c = await open(d, `mute=1&seed=41&age=${age}`);
    const tag = `sprout/${d.name} age${age}`;
    await installDealProbe(c.page);
    await startGame(c, 1, false);
    // real taps during the sprout: at every bud's rest slot
    await c.page.waitForFunction(() => FD.debug.world.phase === 'deal', null, { timeout: 15000 });
    const n0 = await c.page.evaluate(() => window.__ev.length);
    const ws = await wins(c.page);
    for (const k of ws) { await c.page.touchscreen.tap(k.sx + 0.2 * k.sw, k.sy + 0.2 * k.sh); if ((await c.page.evaluate(() => FD.debug.world.phase)) !== 'deal') break; }
    const tapPhase = await c.page.evaluate(() => FD.debug.world.phase);
    const tev = await c.page.evaluate(n => window.__ev.slice(n).filter(e => ['flip', 'tap', 'match', 'mismatch', 'hint'].includes(e.type)).map(e => e.type + '@' + e.phase), n0);
    check(`${tag}: real taps on the buds during the sprout do nothing`, tev.length === 0, { tev, tapPhase });
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'peek'), null, { timeout: 10000 }).catch(() => {});
    const rest = await c.page.evaluate(() => FD.debug.world.cards.map(k => ({ id: k.id, x: k.x, y: k.y, deal: k.deal, grow: k.grow, dx: k.dealX, dy: k.dealY, rot: k.dealRot, h: k.h })));
    check(`${tag}: at the peek every bud has grown (deal 1, grow ≈ 1 ±0.12, dealX/dealY 0, sway ≤ 0.18)`, rest.length >= 4 && rest.every(k => k.deal === 1 && Math.abs(k.grow - 1) <= 0.1201 && Math.abs(k.dx) < 0.01 && Math.abs(k.dy) < 0.01 && Math.abs(k.rot) <= 0.18), rest.filter(k => !(k.deal === 1 && Math.abs(k.grow - 1) <= 0.12 && !k.dx && !k.dy)));
    const ev = await c.page.evaluate(() => window.__ev.filter(e => ['dealStart', 'deal', 'land', 'peek'].includes(e.type)).map(e => ({ t: e.type, id: e.id, kind: e.kind, wt: e.wt, i: e.i, n: e.n, hard: e.hard, x: e.x, y: e.y, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, T: e.T, order: e.order })));
    const n = rest.length, ds = ev.filter(e => e.t === 'deal'), ls = ev.filter(e => e.t === 'land' && e.kind === 'deal'), st = ev.find(e => e.t === 'dealStart'), pk = ev.find(e => e.t === 'peek');
    check(`${tag}: one dealStart {n}, one deal + one soft land {kind:'deal', hard:false} per bud`, st && st.n === n && ds.length === n && ls.length === n && new Set(ds.map(e => e.id)).size === n && new Set(ls.map(e => e.id)).size === n && ls.every(e => e.hard === false), { n, st, deals: ds.length, lands: ls.length, hard: ls.map(e => e.hard) });
    const R = id => rest.find(k => k.id === id) || {};
    check(`${tag}: buds grow in place (deal x0 = x1 = c.x, y0 = y1 = c.y)`, ds.every(e => e.x0 === e.x1 && e.y0 === e.y1 && Math.abs(e.x1 - R(e.id).x) < 0.01 && Math.abs(e.y1 - R(e.id).y) < 0.01), ds.map(e => [e.id, e.x0, e.x1, e.y0, e.y1]));
    check(`${tag}: each bud pops up in ≈ 0.24 s (deal.T 0.18–0.32)`, ds.every(e => e.T >= 0.18 && e.T <= 0.32), ds.map(e => e.T));
    const lAt = ds.map(e => { const l = ls.find(q => q.id === e.id); return l ? +(l.wt - e.wt - e.T).toFixed(3) : null; });
    check(`${tag}: its land {deal} comes T s after its deal event (±0.03 s), at its pivot`, lAt.every(x => x != null && Math.abs(x) <= 0.03) && ls.every(l => { const c0 = R(l.id); return Math.abs(l.x - c0.x) < 1 && Math.abs(l.y - (c0.y + c0.h / 2)) < 1; }), { lAt, ls: ls.map(l => [l.id, l.x, l.y]) });
    const sortedSlots = st && st.order ? st.order.slice().sort((p, q) => p - q).join() : '';
    check(`${tag}: seeded sprout order (not plain slot order)`, st && st.order && st.order.length === n && st.order.join() !== sortedSlots, st && st.order);
    const gaps = ds.slice(1).map((e, i) => +(e.wt - ds[i].wt).toFixed(3));
    check(`${tag}: buds sprout every ≈ 0.09 s (dealStagger)`, gaps.every(g => g > 0.075 && g < 0.105), gaps);
    const dur = pk && st ? pk.wt - st.wt : null, lim = 0.09 * (n - 1) + 0.32 + 0.25 + 0.05;
    check(`${tag}: whole sprout ≤ 0.09·(n−1) + T + 0.25 s (${lim.toFixed(2)} s; DESIGN: ≤ ≈ 1.6 s for 8)`, dur != null && dur <= lim && dur > 0.4, { dur, lim, n });
    const lastLand = Math.max(...ls.map(e => e.wt));
    check(`${tag}: peek starts ≈ 0.25 s after the last bud has grown`, pk && Math.abs(pk.wt - lastLand - 0.25) < 0.03, pk && pk.wt - lastLand);
    const dp = await c.page.evaluate(() => window.__dp);
    check(`${tag}: buds were seen growing (${dp.inFlight} samples, every bud mid-grow at least once)`, dp.inFlight > n && rest.every(k => dp.gmid[k.id]), { frames: dp.frames, mid: Object.keys(dp.gmid).length });
    check(`${tag}: springy pop: grow overshoots past 1 (≈ 1.09) but never beyond 1.12`, rest.every(k => dp.gmax[k.id] > 1.02 && dp.gmax[k.id] <= 1.1201) && dp.grow.length === 0, { gmax: dp.gmax, bad: dp.grow.slice(0, 4) });
    check(`${tag}: buds never move while sprouting (rest box fixed, dealX = dealY = 0)`, dp.moved.length === 0 && dp.offs.length === 0, dp.moved.concat(dp.offs).slice(0, 6));
    const r0 = Object.values(dp.rot0);
    check(`${tag}: the sprout sway starts at ±0.18 rad (seeded sign) and never exceeds it`, dp.rot.length === 0 && r0.length >= n - 1 && r0.every(r => Math.abs(Math.abs(r) - 0.18) < 0.03) && r0.some(r => r > 0) && r0.some(r => r < 0), { rot0: dp.rot0, bad: dp.rot.slice(0, 4) });
    check(`${tag}: buds are closed during the sprout`, dp.open.length === 0, dp.open.slice(0, 4));
    check(`${tag}: growing buds stay inside the screen sideways`, dp.side.length === 0, dp.side.slice(0, 6));
    await waitPlay(c.page).catch(() => {});
    const settled = await c.page.evaluate(() => FD.debug.world.cards.map(k => ({ id: k.id, grow: +k.grow.toFixed(4), rot: +(k.dealRot || 0).toFixed(4) })));
    check(`${tag}: by play the sprout has settled (grow 1 ±1 %, sway < 0.05 rad)`, settled.every(k => Math.abs(k.grow - 1) <= 0.0101 && Math.abs(k.rot) < 0.05), settled);
    check(`${tag}: play follows, layout clean`, (await wstate(c.page)).phase === 'play' && (await layoutViolations(c.page)).length === 0, await layoutViolations(c.page));
    // 2nd round: sprout again after the scroll
    await clearEv(c.page);
    await c.page.evaluate(() => FD.debug.setSpeed(3));
    await solveRound(c);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'peek'), null, { timeout: 15000 }).catch(() => {});
    const ord = (await evTypes(c.page)).filter(t => ['scroll', 'dealStart', 'peek'].includes(t));
    check(`${tag}: next round also sprouts (scroll → dealStart → peek)`, ord.join() === 'scroll,dealStart,peek', ord);
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, `sprout-age${age}-fail`);
    await c.close();
  }
}

/* Rotate mid-sprout: every bud snaps to rest (no more deal / land events), cards inside the screen, peek follows, no stuck phase. */
async function gDealRotate() {
  const pairsV = [[DEV.iphoneP, DEV.iphoneL], [DEV.iphoneL, DEV.iphoneP], [DEV.ipadL, DEV.ipadP], [DEV.ipadP, DEV.ipadL]];
  for (const [a, b] of pairsV) {
    const c = await open(a, 'mute=1&seed=52&age=6');
    const tag = `dealrotate/${a.name}→${b.name}`;
    await c.page.evaluate(() => { const w = FD.debug.world, o = w.setViewport; w.setViewport = function (...args) { window.__ev.push({ type: '__resize', phase: this.phase, wt: this.time, inFlight: (this.cards || []).filter(k => k.deal > 0 && k.deal < 1).length }); return o.apply(this, args); }; });
    await startGame(c, 1, false);
    await c.page.waitForFunction(() => FD.debug.world.phase === 'deal' && FD.debug.world.cards.some(k => k.deal > 0.2 && k.deal < 0.8), null, { timeout: 15000 });
    await c.page.evaluate(() => { FD.debug.setSpeed(0.15); window.__ev = window.__ev.filter(e => e.type !== '__resize'); });   // keep the deal going through main's 120 ms resize debounce
    await c.page.setViewportSize(b.viewport);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === '__resize'), null, { timeout: 3000 }).catch(() => {});
    await sleep(100);
    const rz = await c.page.evaluate(() => window.__ev.filter(e => e.type === '__resize').map(e => ({ phase: e.phase, inFlight: e.inFlight, wt: e.wt })));
    const midDeal = rz.some(e => e.phase === 'deal');
    check(`${tag}: the resize reached the world mid-deal`, midDeal, rz);
    const snap = await c.page.evaluate(() => { const w = FD.debug.world; return { phase: w.phase, cards: w.cards.map(k => ({ id: k.id, deal: k.deal, grow: k.grow, rot: k.dealRot, dx: k.dealX, dy: k.dealY })) }; });
    check(`${tag}: after the resize every bud is at rest at once (deal 1, grow 1, no sway, no offset)`, snap.cards.every(k => k.deal === 1 && k.grow === 1 && !k.rot && !k.dx && !k.dy), snap);
    await c.page.evaluate(() => FD.debug.setSpeed(1));
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'peek'), null, { timeout: 8000 }).catch(() => {});
    const r0 = rz.find(e => e.phase === 'deal');
    const late = await c.page.evaluate(t => window.__ev.filter(e => (e.type === 'deal' || (e.type === 'land' && e.kind === 'deal')) && e.wt > t).length, r0 ? r0.wt : 1e9);
    check(`${tag}: no deal / land {deal} events after the snap`, late === 0, late);
    const pk = await c.page.evaluate(t => { const p = window.__ev.find(e => e.type === 'peek'); return p ? +(p.wt - t).toFixed(3) : null; }, r0 ? r0.wt : 0);
    check(`${tag}: peek follows ≈ 0.25 s after the snap`, pk != null && pk >= 0.2 && pk < 0.45, pk);
    await waitPlay(c.page, 15000).catch(() => {});
    check(`${tag}: no stuck phase — play starts`, (await wstate(c.page)).phase === 'play', await wstate(c.page));
    const lv = await sampleLayout(c.page, 400);
    check(`${tag}: buds inside the screen, no overlaps, clear of HUD/bubble/Toto`, lv.length === 0, lv);
    const k = (await wins(c.page)).find(x => x.state === 'down');
    await clearEv(c.page); await tapAt(c, k, -0.35, 0); await sleep(80);
    const ax = await cardAx(c.page, k.id);
    check(`${tag}: taps work after the snap (the bud blooms)`, (await evOf(c.page, 'flip')).length === 1 && ax.state === 'up' && ax.axis === 'y' && ax.fdir === -1, ax);
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, 'dealrotate-fail');
    await c.close();
  }
}

/* Mismatch streak → automatic hint (CONFIG hintAfterStreak 2): the two glowing buds are a pair, a closed one swells and peeks to
 * open ≈ 0.20 (MECHANICS D9: no hop, no pollen, no land, no clack) and folds back, and a 3rd mismatch inside the cooldown gives no second hint. */
async function gHint() {
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const c = await open(d, 'mute=1&seed=44&age=5');
    await startGame(c, 1); await waitPlay(c.page); await sleep(700);
    const tag = `hint/${d.name}`;
    await clearEv(c.page);
    await c.page.evaluate(() => { window.__hintMax = {}; (function lp() { for (const k of FD.debug.world.cards) if (k.state === 'down' && k.glowT > 0) window.__hintMax[k.id] = Math.max(window.__hintMax[k.id] || 0, k.open); requestAnimationFrame(lp); })(); });
    const n0 = await voiceN(c.page);
    const hintsAt = [];
    for (let i = 0; i < 3; i++) {
      const mm = await mismatchDown(c.page);
      if (!mm) break;
      await tapWin(c, mm[0].id); await sleep(120); await tapWin(c, mm[1].id);
      await c.page.waitForFunction(n => window.__ev.filter(e => e.type === 'mismatch').length >= n, i + 1, { timeout: 3000 }).catch(() => {});
      await sleep(150);
      hintsAt.push((await evOf(c.page, 'hint')).length);
      if (i === 1) {   // just after the 2nd mismatch: who glows, the lift
        await sleep(400);
        const g = await c.page.evaluate(() => FD.debug.world.cards.filter(k => k.glow > 0.05 || k.glowT > 0).map(k => ({ id: k.id, key: k.key, state: k.state, axis: k.axis, fdir: k.fdir, open: +k.open.toFixed(2) })));
        const hev = (await evOf(c.page, 'hint'))[0] || {};
        check(`${tag}: after 2 mismatches in a row → hint event`, (await evOf(c.page, 'hint')).length === 1, await evTypes(c.page));
        check(`${tag}: two glowing buds, a real pair`, g.length === 2 && g[0].key === g[1].key, g);
        await sleep(900);
        const downIds = g.filter(x => x.state === 'down').map(x => x.id);
        const hm = await c.page.evaluate(() => window.__hintMax);
        const now = await c.page.evaluate(ids => ids.map(id => { const k = FD.debug.world.cardById(id); return { id, state: k.state, open: +k.open.toFixed(3) }; }), downIds);
        const extra = (await c.page.evaluate(() => window.__ev)).filter(e => downIds.includes(e.id) && e.wt > hev.wt && ['land', 'bubbles', 'flip', 'clack'].includes(e.type)).map(e => e.type + ':' + e.kind);
        check(`${tag}: the closed glowing bud peeks open to ≈ 0.20 and folds back (no hop / pollen / land / clack)`, downIds.length >= 1 && downIds.every(id => hm[id] > 0.14 && hm[id] < 0.28) && now.every(k => k.state === 'down' && k.open < 0.05) && extra.length === 0, { hm, now, extra });
      }
      await waitPlay(c.page, 6000).catch(() => {});
    }
    check(`${tag}: 3rd mismatch inside the 6 s cooldown → no second hint`, hintsAt.length === 3 && hintsAt[0] === 0 && hintsAt[2] === 1, hintsAt);
    const lines = await voiceSince(c.page, n0);
    check(`${tag}: hint / mismatch lines clean and kind`, lines.length >= 3 && lines.every(l => !badText(l.text) && !/\b(wrong|bad|sai)\b/i.test(l.text)), lines.slice(-4));
    // the hinted pair matches by touch
    const g = await c.page.evaluate(() => FD.debug.world.cards.filter(k => k.glowT > 0 && k.state === 'down').map(k => k.id));
    if (g.length === 2) {
      await clearEv(c.page);
      for (const id of g) { await tapWin(c, id); await sleep(150); }
      await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
      check(`${tag}: the hinted pair matches by touch`, (await evOf(c.page, 'match')).length === 1);
    }
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* Bloom / fold are VISIBLE on the canvas (not just world numbers): the pixels of a bud's box change a lot when it blooms and come back
 * close to the closed look after it folds; a matched flower stays open. Pixels read from the 2D game canvas (device px). */
const boxPixels = (page, id) => page.evaluate(id => {
  const cv = document.getElementById('game'), g = cv.getContext('2d'), s = FD.debug.cardScreen(id), r = cv.getBoundingClientRect();
  const kx = cv.width / r.width, ky = cv.height / r.height;
  const x = Math.round((s.x - r.left - 0.42 * s.w) * kx), y = Math.round((s.y - r.top - 0.42 * s.h) * ky), w = Math.round(0.84 * s.w * kx), h = Math.round(0.84 * s.h * ky);
  const d = g.getImageData(x, y, w, h).data, out = [];
  for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { const o = ((Math.floor((j + 0.5) * h / 24) * w) + Math.floor((i + 0.5) * w / 24)) * 4; out.push(d[o], d[o + 1], d[o + 2]); }
  return out;
}, id);
const pxDiff = (a, b) => { let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]); return t / a.length; };
async function gVisual() {
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const c = await open(d, 'mute=1&seed=29&age=4');
    await startGame(c, 1); await waitPlay(c.page); await sleep(800);
    const tag = `visual/${d.name}`;
    // identical outsides: two closed buds in the same row look alike (no memory cue) — compare the bud's own pixels, centred
    const ds = (await wins(c.page)).filter(x => x.state === 'down' && x.open < 0.01);
    let duo = null;
    for (const x of ds) { const y = ds.find(q => q.id !== x.id && q.key !== x.key && Math.abs(q.sy - x.sy) < 1); if (y) { duo = [x, y]; break; } }
    if (!duo) console.log(`      (${tag}: no two closed buds with different pictures in one row)`);
    else {
      // a memory cue would be there in EVERY frame; drifting motes / petals / sub-pixel brace lines are transient → min over 5 samples
      const dd = [];
      for (let t = 0; t < 5; t++) { const pa = await boxPixels(c.page, duo[0].id), pb = await boxPixels(c.page, duo[1].id); dd.push(+pxDiff(pa, pb).toFixed(1)); await sleep(150); }
      const dmin = Math.min(...dd);
      check(`${tag}: two closed hatches with different pictures look the same (min mean |Δ| ${dmin} over 5 frames — no memory cue)`, dmin < 12, dd);
    }
    const [a, b] = await mismatchDown(c.page);
    const closed0 = await boxPixels(c.page, a.id); await sleep(200);
    const closed0b = await boxPixels(c.page, a.id);
    await tapWin(c, a.id); await sleep(450);
    const opened = await boxPixels(c.page, a.id);
    const d1 = pxDiff(closed0, opened), noise = pxDiff(closed0, closed0b);
    check(`${tag}: a tapped bud visibly blooms on the canvas (mean |Δ| ${d1.toFixed(1)} vs idle noise ${noise.toFixed(1)})`, d1 > 12 && d1 > 4 * noise + 4, { d1, noise });
    await tapWin(c, b.id);
    await c.page.waitForFunction(id => FD.debug.world.cardById(id).state === 'down', a.id, { timeout: 6000 }).catch(() => {});
    await sleep(900);
    const closed1 = await boxPixels(c.page, a.id);
    const d2 = pxDiff(closed0, closed1), d3 = pxDiff(opened, closed1);
    check(`${tag}: after the mismatch it visibly folds back to a closed bud (Δ to closed ${d2.toFixed(1)} ≪ Δ to open ${d3.toFixed(1)})`, d3 > 12 && d2 < d3 / 2, { d2, d3 });
    await waitPlay(c.page, 5000).catch(() => {});
    const [p, q] = await pairDown(c.page);
    const pc = await boxPixels(c.page, p.id);
    await tapWin(c, p.id); await sleep(200); await tapWin(c, q.id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'match'), null, { timeout: 3000 }).catch(() => {});
    await sleep(2500);
    const pm = await boxPixels(c.page, p.id);
    check(`${tag}: a matched flower stays visibly open (Δ to its closed look ${pxDiff(pc, pm).toFixed(1)})`, pxDiff(pc, pm) > 12, pxDiff(pc, pm));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, 'visual-fail');
    await c.close();
  }
}

/* A tap is the whole gesture (no drag & drop): touch-down on a bud blooms it; sliding the finger onto another bud and lifting there
 * opens nothing else; a touch that starts on empty ground and slides onto a bud opens nothing; a 2nd finger is ignored. */
async function gTapDrop() {
  for (const d of [DEV.iphoneL, DEV.ipadP]) {
    const c = await open(d, 'mute=1&seed=37&age=5');
    await startGame(c, 1); await waitPlay(c.page); await sleep(600);
    const tag = `tapdrop/${d.name}`;
    const [a, b] = await mismatchDown(c.page);
    await clearEv(c.page);
    await touch(c.cdp, 'touchStart', [{ x: a.sx, y: a.sy }]); await sleep(60);
    for (let k = 1; k <= 8; k++) { await touch(c.cdp, 'touchMove', [{ x: a.sx + (b.sx - a.sx) * k / 8, y: a.sy + (b.sy - a.sy) * k / 8 }]); await sleep(25); }
    await touch(c.cdp, 'touchEnd', []); await sleep(250);
    let fl = (await evOf(c.page, 'flip')).map(e => e.id), st = await wstate(c.page);
    check(`${tag}: touch-down on A, slide onto B, lift on B → only A blooms (no drop on B)`, fl.join() === String(a.id) && st.open.join() === String(a.id) && st.mismatches === 0, { fl, open: st.open });
    // finish: tap A's partner so the board is clean
    const pa = (await wins(c.page)).find(x => x.key === a.key && x.id !== a.id);
    await tapWin(c, pa.id); await sleep(300); await waitPlay(c.page, 5000).catch(() => {});
    // a swipe that starts on empty ground and ends on a bud
    const k = (await wins(c.page)).find(x => x.state === 'down');
    const g0 = await c.page.evaluate(() => { const w = FD.debug.world, L = w.layout, v = FD.debug.view(), B = w.baoBox(); const fx = B.x + B.w / 2 < L.W / 2 ? L.W - L.ins.right - 50 : L.ins.left + 50; return { x: v.left + fx * v.s, y: v.top + Math.min(L.H - L.ins.bottom - 20, L.groundY + 40) * v.s }; });
    await clearEv(c.page);
    await touch(c.cdp, 'touchStart', [g0]); await sleep(40);
    for (let i = 1; i <= 8; i++) { await touch(c.cdp, 'touchMove', [{ x: g0.x + (k.sx - g0.x) * i / 8, y: g0.y + (k.sy - g0.y) * i / 8 }]); await sleep(25); }
    await touch(c.cdp, 'touchEnd', []); await sleep(250);
    fl = (await evOf(c.page, 'flip')).map(e => e.id);
    check(`${tag}: a swipe from empty ground onto a bud opens nothing`, fl.length === 0, fl);
    // two fingers at once: only the first finger counts
    const ws2 = (await wins(c.page)).filter(x => x.state === 'down');
    if (ws2.length >= 2) {
      await clearEv(c.page);
      await touch(c.cdp, 'touchStart', [{ x: ws2[0].sx, y: ws2[0].sy, id: 1 }]); await sleep(30);
      await touch(c.cdp, 'touchStart', [{ x: ws2[0].sx, y: ws2[0].sy, id: 1 }, { x: ws2[1].sx, y: ws2[1].sy, id: 2 }]); await sleep(30);
      await touch(c.cdp, 'touchEnd', []); await sleep(250);
      fl = (await evOf(c.page, 'flip')).map(e => e.id);
      check(`${tag}: a second finger is ignored (only the first bud blooms)`, fl.join() === String(ws2[0].id), fl);
    }
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors`, c.errors.length === 0, c.errors);
    await c.close();
  }
}

/* ---------- Toto: the wobble on shut (internal event 'shake'; DESIGN §1.1, MECHANICS D3 + §1 events) ----------
 * Every slam of an open hatch (mismatch, third-tap reset, hide wave) emits shake {id, x, y = pivot, amp, dir} once, AT its clack (same
 * sub-step: same world time, right after the clack event — shakeAtClack); a re-tap before the clack gives no wobble; the hint peek
 * closes silently. Sound: an UNMUTED session (audio unlocked by the real Play tap) sends 'shake' to FD.Audio with no errors. */
async function gShake() {
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const tag = `shake/${d.name}`;
    const c = await open(d, 'seed=17&age=4');   // NOT muted: the shake must really be synthesized
    await c.page.evaluate(() => {
      window.__plays = []; window.__playErr = [];
      const A = FD.Audio, o = A.play;
      A.play = function (n, opt) { const ok = !!(this.ctx && !this.muted && this.sfxOn); window.__plays.push({ n, ok, st: this.ctx && this.ctx.state }); try { return o.call(this, n, opt); } catch (e) { window.__playErr.push(n + ': ' + e); throw e; } };
      window.__swMax = {}; (function lp() { for (const k of FD.debug.world.cards || []) window.__swMax[k.id] = Math.max(window.__swMax[k.id] || 0, Math.abs(k.swing || 0)); requestAnimationFrame(lp); })();
    });
    await c.page.evaluate(() => { window.__playSpeed = 1; FD.debug.setSpeed(2); });
    await tapEl(c, '#btnPlay');   // the real tap unlocks WebAudio (iOS rule)
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'hide'), null, { timeout: 20000 }).catch(() => {});
    await waitPlay(c.page);
    await sleep(900);
    const n = await c.page.evaluate(() => FD.debug.world.cards.length);
    const hw = await c.page.evaluate(() => { const h = window.__ev.find(e => e.type === 'hide'); return window.__ev.filter(e => e.type === 'shake' && h && e.at >= h.at); });
    check(`${tag}: the hide wave wobbles every hatch once (amp 0.04)`, hw.length === n && new Set(hw.map(e => e.id)).size === n && hw.every(e => Math.abs(e.amp - 0.04) < 1e-9 && Math.abs(e.dir) === 1), { n, hw: hw.map(e => [e.id, e.amp, e.dir]) });
    const hc = await c.page.evaluate(() => { const h = window.__ev.find(e => e.type === 'hide'); return window.__ev.filter(e => e.type === 'clack' && h && e.at >= h.at).map(e => ({ id: e.id, wt: e.wt })); });
    check(`${tag}: every hide-wave wobble fires at its own clack (same world time)`, hw.length > 0 && hw.every(e => hc.some(k => k.id === e.id && Math.abs(k.wt - e.wt) < 1e-9)) && hc.every(k => hw.some(e => e.id === k.id)), { hc, hw: hw.map(e => ({ id: e.id, wt: e.wt })) });
    // a mismatch: both wobble once, at their pivot, amp 0.07, at the clack; the hatch really rocks (|swing| ≥ 0.05, ≤ 0.08)
    const [a, b] = await mismatchDown(c.page);
    await clearEv(c.page);
    await c.page.evaluate(() => { window.__plays = []; window.__swMax = {}; });
    await tapWin(c, a.id); await sleep(150); await tapWin(c, b.id);
    await c.page.waitForFunction(([a, b]) => window.__ev.filter(e => e.type === 'clack' && (e.id === a || e.id === b)).length >= 2, [a.id, b.id], { timeout: 8000 }).catch(() => {});
    await sleep(500);
    const ev = await c.page.evaluate(() => window.__ev.filter(e => ['shake', 'clack', 'mismatch'].includes(e.type)));
    const piv = await c.page.evaluate(ids => ids.map(i => { const k = FD.debug.world.cardById(i); return { id: i, px: k.px, py: k.py }; }), [a.id, b.id]);
    const sh = ev.filter(e => e.type === 'shake');
    check(`${tag}: mismatch slam → exactly one wobble (shake) per hatch (amp 0.07, ±1 dir) at its pivot`, sh.length === 2 && new Set(sh.map(e => e.id)).size === 2 && sh.every(e => Math.abs(e.amp - 0.07) < 1e-9 && Math.abs(e.dir) === 1 && piv.some(p => p.id === e.id && Math.abs(p.px - e.x) < 1 && Math.abs(p.py - e.y) < 1)), { sh, piv });
    const order = ev.map(e => e.type + (e.id != null ? ':' + e.id : ''));
    check(`${tag}: each wobble fires at its own clack (same world time, right after the clack — MECHANICS D3)`, [a.id, b.id].every(id => { const i = order.indexOf('clack:' + id), j = order.indexOf('shake:' + id); return i >= 0 && j > i && Math.abs(ev[i].wt - ev[j].wt) < 1e-9; }), ev.map(e => e.type + ':' + e.id + '@' + (+e.wt).toFixed(4)));
    const sw = await c.page.evaluate(() => window.__swMax);
    check(`${tag}: the slammed hatches visibly wobble (max |swing| 0.05..0.0801)`, [a.id, b.id].every(id => sw[id] >= 0.05 && sw[id] <= 0.0801), sw);
    const pl = await c.page.evaluate(() => ({ plays: window.__plays, err: window.__playErr, st: FD.Audio.ctx && FD.Audio.ctx.state }));
    const shp = pl.plays.filter(p => p.n === 'shake');
    check(`${tag}: each wobble reaches FD.Audio.play('shake') with a live, unmuted context`, shp.length >= 1 && shp.every(p => p.ok) && pl.err.length === 0, pl);
    // third-tap reset: the reset fold shakes too
    await waitPlay(c.page, 6000).catch(() => {});
    const mm = await mismatchDown(c.page);
    const k3 = mm && (await wins(c.page)).find(x => x.state === 'down' && x.id !== mm[0].id && x.id !== mm[1].id);
    if (mm && k3) {
      await tapWin(c, mm[0].id); await sleep(60); await tapWin(c, mm[1].id);
      await c.page.waitForFunction(() => window.__ev.filter(e => e.type === 'mismatch').length >= 2, null, { timeout: 3000 }).catch(() => {});
      await clearEv(c.page);
      await sleep(1550); await tapWin(c, k3.id);
      await c.page.waitForFunction(ids => ids.every(i => window.__ev.some(e => e.type === 'clack' && e.id === i)), [mm[0].id, mm[1].id], { timeout: 3000 }).catch(() => {});
      await sleep(50);
      const s3 = (await evOf(c.page, 'shake')).map(e => e.id).sort();
      check(`${tag}: third-tap reset → the two reset hatches slam and wobble`, s3.join() === [mm[0].id, mm[1].id].sort().join(), s3);
    }
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors (unmuted)`, c.errors.length === 0, c.errors);
    await c.close();
  }
  // a re-tap while the doors are still swinging shut (before the clack) → the doors open again, no clack, no wobble (MECHANICS D3)
  for (const d of [DEV.iphoneP, DEV.ipadL]) {
    const tag = `shake/${d.name}`;
    const c = await open(d, 'mute=1&seed=18&age=4');
    await startGame(c, 1); await waitPlay(c.page); await sleep(700);
    const mr = await mismatchDown(c.page);
    if (!check(`${tag}: a mismatch is available for the re-tap test`, !!mr)) { await c.close(); continue; }
    await tapWin(c, mr[0].id); await sleep(60); await tapWin(c, mr[1].id);
    await c.page.waitForFunction(() => window.__ev.some(e => e.type === 'mismatch'), null, { timeout: 3000 }).catch(() => {});
    await clearEv(c.page);
    await sleep(1100); await c.page.evaluate(() => FD.debug.setSpeed(0.1));   // the mismatch shows 1.6 s (age 4), then the doors swing shut
    await c.page.waitForFunction(id => { const k = FD.debug.world.cardById(id); return k.state === 'down' && k.open < 0.8 && k.open > 0.15; }, mr[0].id, { timeout: 8000 }).catch(() => {});
    const o0 = await c.page.evaluate(id => { const k = FD.debug.world.cardById(id); return { state: k.state, open: +k.open.toFixed(3) }; }, mr[0].id);
    await tapWin(c, mr[0].id);
    await c.page.evaluate(() => FD.debug.setSpeed(1)); await sleep(700);
    const rt = await c.page.evaluate(id => window.__ev.filter(e => e.id === id && ['flip', 'clack', 'shake'].includes(e.type)).map(e => e.type), mr[0].id);
    check(`${tag}: re-tap while the doors swing shut (open ${o0.open}) → the doors open again, no clack, no wobble`, o0.state === 'down' && o0.open > 0.15 && rt.includes('flip') && !rt.includes('clack') && !rt.includes('shake'), { o0, rt });
    check(`${tag}: zero console errors (re-tap)`, c.errors.length === 0, c.errors);
    await c.close();
  }
  // the hint peek folds silently (no shake)
  const c = await open(DEV.iphoneP, 'mute=1&seed=44&age=5');
  await startGame(c, 1); await waitPlay(c.page); await sleep(700);
  for (let i = 0; i < 2; i++) {
    const mm = await mismatchDown(c.page); if (!mm) break;
    await tapWin(c, mm[0].id); await sleep(120); await tapWin(c, mm[1].id);
    await c.page.waitForFunction(n => window.__ev.filter(e => e.type === 'mismatch').length >= n, i + 1, { timeout: 3000 }).catch(() => {});
    if (i === 0) await waitPlay(c.page, 6000).catch(() => {});
  }
  await sleep(1500);
  const hev = (await evOf(c.page, 'hint'))[0];
  const hs = hev ? await c.page.evaluate(h => { const ids = FD.debug.world.cards.filter(k => k.glowT > 0 && k.state === 'down').map(k => k.id); return window.__ev.filter(e => e.type === 'shake' && ids.includes(e.id) && e.wt > h.wt); }, hev) : null;
  check('shake: the hint peek (doors crack open ≈ 0.2) closes without a wobble', hev && hs.length === 0, { hev, hs });
  check('shake: zero console errors (hint)', c.errors.length === 0, c.errors);
  await c.close();
}

/* ---------- the rainbow weather (mood 3, DESIGN §6) ---------- */
async function gRainbow() {
  for (const d of ALL) {
    const tag = `rainbow/${d.name}`;
    const c = await open(d, 'mute=1&seed=5&age=4&level=3');
    await c.page.evaluate(() => {
      window.__rbDraw = 0; const A = FD.Assets, o = A.sprite;
      A.sprite = function (n, px) { if (n === 'rainbow') window.__rbDraw++; return o.apply(this, arguments); };
    });
    await startGame(c, 2); await waitPlay(c.page);
    await c.page.waitForFunction(() => { const w = FD.debug.weather; const a = w && (w.ambient); return a && a.rainbow > 0.95; }, null, { timeout: 15000 }).catch(() => {});
    const st = await c.page.evaluate(() => { const w = FD.debug.weather, a = w.ambient || {}; return { level: FD.debug.world.level, mood: a.mood, name: a.name, rainbow: a.rainbow, has: FD.Assets.has('rainbow'), draws: window.__rbDraw, t: FD.debug.world.time }; });
    check(`${tag}: ?level=3 → chapter 4 plays mood 3 "rainbow" (amb.rainbow ≈ 1)`, st.level === 3 && st.mood === 3 && st.name === 'rainbow' && st.rainbow > 0.95, st);
    const d0 = await c.page.evaluate(() => window.__rbDraw);
    await sleep(600);
    const st2 = await c.page.evaluate(() => ({ draws: window.__rbDraw, t: FD.debug.world.time }));
    check(`${tag}: the rainbow sprite is drawn every frame (asset loaded) and the game keeps running`, st.has && st2.draws - d0 >= 10 && st2.t > st.t, { has: st.has, d0, d1: st2.draws, t0: st.t, t1: st2.t });
    const p = await pairDown(c.page);
    await clearEv(c.page);
    if (p) { await tapWin(c, p[0].id); await sleep(150); await tapWin(c, p[1].id); await sleep(500); }
    check(`${tag}: a pair still matches by touch under the rainbow`, (await evOf(c.page, 'match')).length === 1);
    check(`${tag}: no NaN`, (await nanCheck(c.page)).length === 0, await nanCheck(c.page));
    check(`${tag}: zero console errors / 404s`, c.errors.length === 0, c.errors);
    if (results.some(r => !r.ok && r.name.startsWith(tag))) await shot(c, 'rainbow-fail');
    await c.close();
  }
}

async function gBot() {
  const jobs = [];
  let k = 0;
  for (const age of [3, 4, 5, 6, 7]) for (const lang of ['en', 'vi']) jobs.push({ age, lang, d: ALL[k % ALL.length], seed: 200 + k++ });
  const SPEED = 20;
  const table = [];
  async function run(j) {
    const c = await open(j.d, `mute=1&seed=${j.seed}&age=${j.age}&lang=${j.lang}`);
    await c.page.evaluate(s => { FD.debug.setBot(true, 0.75); FD.debug.setSpeed(s); FD.debug.startGame(); }, SPEED);
    const t0 = Date.now();
    let nan = [], texts = new Set(), bad = [], lv = new Set(), small = new Set(), done = false;
    while (Date.now() - t0 < 150000) {
      await sleep(400);
      const s = await c.page.evaluate(() => ({ m: FD.debug.mode, b: document.getElementById('bubbleText').textContent, q: document.getElementById('talkQ').textContent, g: FD.debug.world.layout.grid && FD.debug.world.layout.grid.minOk, cw: FD.debug.world.layout.grid && FD.debug.world.layout.grid.cw | 0 }));
      [s.b, s.q].forEach(t => { if (t && !texts.has(t)) { texts.add(t); if (badText(t)) bad.push(t); } });
      const nn = await nanCheck(c.page); if (nn.length) nan = nan.concat(nn).slice(0, 10);
      (await layoutViolations(c.page)).forEach(v => lv.add(v.replace(/\d+/g, '#')));
      if (s.g === false) small.add(s.cw);
      if (s.m === 'done') { done = true; break; }
    }
    const tag = `bot/age${j.age}-${j.lang} (${j.d.name})`;
    const res = await c.page.evaluate(() => ({ st: FD.debug.getState(), stats: FD.debug.bot && FD.debug.bot.stats, done: document.getElementById('doneTitle').textContent, ds: document.getElementById('doneStars').textContent, lines: FD.debug.voiceLog.map(l => l.lang + '|' + l.text) }));
    const evs = await c.page.evaluate(() => ({ sd: window.__ev.filter(e => e.type === 'sessionDone'), levels: window.__ev.filter(e => e.type === 'level').map(e => e.topic), surprises: window.__ev.filter(e => e.type === 'round' && e.surprise).map(e => e.round + ':' + e.surprise), rounds: window.__ev.filter(e => e.type === 'round').length }));
    check(`${tag}: finishes — sessionDone event + done screen`, done && evs.sd.length === 1 && await visible(c.page, 'scrDone'), { st: res.st, sd: evs.sd });
    check(`${tag}: 4 chapters played`, evs.levels.length === 4, evs.levels);
    check(`${tag}: a surprise in round index 2 of every chapter`, evs.surprises.length === 4 && evs.surprises.every(x => x.startsWith('2:')), evs.surprises);
    check(`${tag}: no NaN`, nan.length === 0, nan);
    const sk = await c.page.evaluate(() => { const ev = window.__ev, miss = []; let n = 0;
      const same = (a, b) => a.id === b.id && Math.abs(a.wt - b.wt) < 1e-9;
      ev.forEach(e => { if (e.type !== 'clack') return; n++; if (!ev.some(q => q.type === 'shake' && same(q, e))) miss.push('clack w/o wobble ' + e.id + '@' + e.wt.toFixed(2)); });
      ev.forEach(e => { if (e.type === 'shake' && !ev.some(q => q.type === 'clack' && same(q, e))) miss.push('wobble w/o clack ' + e.id + '@' + e.wt.toFixed(2)); });
      return { clacks: n, shakes: ev.filter(e => e.type === 'shake').length, miss: miss.slice(0, 8), nMiss: miss.length }; });
    check(`${tag}: every slam (clack) has its wobble (shake) in the same sub-step and vice versa`, sk.clacks > 0 && sk.nMiss === 0, sk);
    const badLines = res.lines.filter(l => badText(l.split('|')[1]));
    check(`${tag}: all bubble / voice text clean`, bad.length === 0 && badLines.length === 0, bad.concat(badLines).slice(0, 5));
    check(`${tag}: every voice line in ${j.lang}`, res.lines.every(l => l.startsWith(j.lang + '|')), res.lines.filter(l => !l.startsWith(j.lang + '|')).slice(0, 4));
    if (j.lang === 'vi') check(`${tag}: done title in Vietnamese`, VI_RE.test(res.done), res.done);
    check(`${tag}: buds never below the age minimum`, small.size === 0, [...small]);
    check(`${tag}: buds on screen, clear of HUD/bubble, Toto never on a bud`, lv.size === 0, [...lv]);
    const stars = res.st.stars;
    check(`${tag}: stars 1..52 and shown on the done screen`, stars > 0 && stars <= 52 && +res.ds === stars, { stars, ds: res.ds });
    table.push({ age: j.age, lang: j.lang, dev: j.d.name, wall: ((Date.now() - t0) / 1000).toFixed(0) + 's', rounds: evs.rounds, stars, topics: evs.levels.join('/') });
    if (j.age === 4) {
      await clearEv(c.page);
      await c.page.evaluate(() => { FD.debug.setBot(false); FD.debug.setSpeed(1); });
      await tapEl(c, '#btnAgain'); await sleep(400);
      const pa = await c.page.evaluate(() => ({ m: FD.debug.mode, lvl: FD.debug.world.level, stars: FD.debug.world.stars, hud: !document.getElementById('hud').classList.contains('hidden'), hs: document.getElementById('hudStars').textContent, done: !document.getElementById('scrDone').classList.contains('hidden') }));
      check(`${tag}: Play again → fresh session`, pa.m === 'play' && pa.lvl === 0 && pa.stars === 0 && pa.hud && pa.hs === '0' && !pa.done, pa);
      await waitPlay(c.page).catch(() => {});
      const kk = (await wins(c.page)).find(x => x.state === 'down');
      if (kk) { await tapWin(c, kk.id); await sleep(150); }
      check(`${tag}: real taps work in the replayed session`, (await evOf(c.page, 'flip')).length === 1);
    }
    check(`${tag}: zero console / page errors`, c.errors.length === 0, c.errors);
    if (!done) await shot(c, `bot-age${j.age}-${j.lang}-stuck`);
    await c.close();
  }
  const PAR = Math.max(1, +process.env.BOT_PAR || 2);   // 2-core box: BOT_PAR=1 if Chromium struggles
  for (let i = 0; i < jobs.length; i += PAR) await Promise.all(jobs.slice(i, i + PAR).map(run));
  console.table(table);
}

(async () => {
  srv = await serve(process.env.GW_GAME_ROOT || undefined);
  browser = await chromium.launch();
  const groups = [['boot', gBoot], ['lang', gLang], ['gate', gGate], ['settings', gSettings], ['flags', gFlags], ['volume', gVolume],
    ['phases', gPhases], ['bloom', gBloom], ['sprout', gSprout], ['dealrotate', gDealRotate], ['pair', gPair], ['visual', gVisual], ['tapdrop', gTapDrop], ['mismatch', gMismatch], ['third', gThird], ['hint', gHint], ['tapopen', gTapOpen], ['ground', gGround], ['bao', gBao], ['count', gCount],
    ['critter', gCritter], ['talk', gTalk], ['talkhomes', gTalkHomes], ['pause', gPause], ['rotate', gRotate], ['assets', gAssets], ['theme', gTheme], ['shake', gShake], ['rainbow', gRainbow], ['bot', gBot]];
  const unknown = ONLYN.filter(g => !groups.some(x => x[0] === g));
  if (unknown.length) { console.log('unknown group(s): ' + unknown.join(', ') + '\ngroups: ' + groups.map(g => g[0]).join(' ')); process.exit(2); }
  const times = {};
  for (const [g, fn] of groups) {
    if (!want(g)) continue;
    curGroup = g;
    console.log(`\n== ${g}`);
    const t0 = Date.now();
    try { await fn(); } catch (e) { check(`${g}: group crashed`, false, String(e && e.stack || e).slice(0, 800)); }
    times[g] = ((Date.now() - t0) / 1000).toFixed(1);
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  const byGroup = {};
  for (const r of results) { const g = byGroup[r.group] = byGroup[r.group] || { group: r.group, pass: 0, fail: 0 }; r.ok ? g.pass++ : g.fail++; }
  console.log('\n== summary');
  console.table(Object.values(byGroup).map(g => ({ group: g.group, pass: g.pass, fail: g.fail, secs: times[g.group], result: g.fail ? 'FAIL' : 'PASS' })));
  const fails = results.filter(r => !r.ok);
  console.log(`${results.length - fails.length}/${results.length} checks passed in ${((Date.now() - T_START) / 1000).toFixed(0)} s`);
  fails.forEach(f => console.log('FAIL ' + f.name));
  process.exit(fails.length ? 1 : 0);
})();
