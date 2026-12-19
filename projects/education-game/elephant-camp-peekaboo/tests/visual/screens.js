// Visual QA sweep (Nunu's Camp Peekaboo): every screen x 4 device shapes (ip-p, ip-l, pad-p, pad-l) x EN/VI with emulated
// notch insets (CSS --sa-* overrides -> #safeProbe -> main.js readInsets), every pool topic per age (3..7) in its chapter mood
// (chapter i -> spring / summer / autumn / winter), the colour-critical rounds on all 4 moods, and in-page measurements
// (logical px): holes vs each other, Nunu, the triangle, the bubble, the HUD, the bunting; holes on the meadow (not sky); peekers hidden fully
// below the rim clip; the leap apex vs the bunting + screen; beanie colour vs the background beside it; frame luminance.
//   node tests/visual/screens.js            -> tests/out/visual/*.png + geometry[-DEV].json + issues[-DEV].txt
//   DEV=ip-p,pad-l  LANGS=en  PART=screens,topics,moods  AGES=3,4  DPR=1|native (default: native for screens, 1 otherwise)
// Report-only: drives the page through CP.debug and world input calls, never edits game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tests', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
// insets in CSS px [top, right, bottom, left]: notch iPhone 59/0/34/0 portrait, 0/59/21/59 landscape; iPad status bar + home bar
const DEVS = {
  'ip-p': { vp: [393, 852], ins: [59, 0, 34, 0], dpr: 3 }, 'ip-l': { vp: [852, 393], ins: [0, 59, 21, 59], dpr: 3 },
  'pad-p': { vp: [820, 1180], ins: [24, 0, 20, 0], dpr: 2 }, 'pad-l': { vp: [1180, 820], ins: [24, 0, 20, 0], dpr: 2 }
};
const POOLS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'size', 'shapes', 'count', 'animals'],
  5: ['colors', 'shapes', 'count', 'letters', 'animals'], 6: ['letters', 'lower', 'initial', 'add', 'count'],
  7: ['count', 'initial', 'add', 'sub', 'oddeven'] };
const env = (k, d) => (process.env[k] ? process.env[k].split(',') : d);
const DEV_LIST = env('DEV', Object.keys(DEVS)), LANGS = env('LANGS', ['en', 'vi']);
const PARTS = new Set(env('PART', ['screens', 'topics', 'moods'])), AGES = env('AGES', ['3', '4', '5', '7']).map(Number);
const DPR = process.env.DPR;
const until = (page, fn, arg, t = 30000) => page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const geo = {};
const OLD_THEME = /penguin|\bice\b|\bdrum|bakery|cookie|cupcake|\bpots?\b|frosting|puppy|\bbell\b|hedgehog|sparrow|lantern|cymbal|cánh cụt|\btrống\b|tiệm bánh|\bhũ\b|\bcún\b|\bnhím\b|chim sẻ/i;

async function open(browser, srv, dev, lang, age, seed = 5, part = 'screens') {
  const d = DEVS[dev], dpr = DPR === 'native' || (!DPR && part === 'screens') ? d.dpr : 1;
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page._errs = []; page.on('pageerror', e => page._errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') page._errs.push(m.text()); });
  await page.goto(srv.url + `?mute=1&novoice=1&seed=${seed}&age=${age}&lang=${lang}`);
  await until(page, () => window.CP && CP.debug && CP.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await sleep(450);
  await page.evaluate(installProbe);
  return { ctx, page };
}

// in-page measurements (logical px; DOM rects converted with CP.debug.view())
function installProbe() {
  const W = () => CP.debug.world, V = () => CP.debug.view();
  const rectL = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width || el.classList.contains('hidden') || el.closest('.hidden')) return null; const v = V(); return { x: (r.left - v.left) / v.s, y: (r.top - v.top) / v.s, w: r.width / v.s, h: r.height / v.s }; };
  const ov = (a, b) => a && b ? Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) : 0;
  const rnd = b => b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : null;
  const BAD = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  const dist = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  function sample(x, y) {
    const cv = document.getElementById('game'), v = V(), r = cv.getBoundingClientRect(), k = cv.width / r.width;
    const px = Math.round(((v.left + x * v.s) - r.left) * k), py = Math.round(((v.top + y * v.s) - r.top) * k), n = Math.max(2, Math.round(2 * k));
    if (![px, py, n].every(Number.isFinite)) return null;
    if (px < n || py < n || px >= cv.width - n || py >= cv.height - n) return null;
    const d = cv.getContext('2d').getImageData(px - n, py - n, 2 * n + 1, 2 * n + 1).data; let s = [0, 0, 0], c = 0;
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; c++; }
    return s.map(q => Math.round(q / c));
  }
  // mean luminance (0..255) of the whole canvas, sub-sampled
  function frameLum() {
    const cv = document.getElementById('game'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let s = 0, c = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; c++; }
    return Math.round(s / c);
  }
  const potBox = c => { const sw = Math.max(c.shelfW || 0, c.cushionW); return { x: c.padX - sw / 2, y: c.padY - 0.11 * c.cushionW, w: sw, h: 0.11 * c.cushionW + c.cushionH }; };
  window.QA = {
    leap: null,
    geom() {
      const w = W(), L = w.layout, v = V(), iss = [], phone = Math.min(innerWidth, innerHeight) < 500;
      const hud = rectL(document.getElementById('hud')), bubble = rectL(document.getElementById('bubble'));
      const kb = L.nunuBox, cb = L.cymbalBox, P = CP.PALETTE || {}, G = L.garland;
      const shelf = { x: G.x0, y: G.y - 34, w: G.x1 - G.x0, h: (L.lanternBottom || G.y + 44) - (G.y - 34) };
      const live = (w.drums || []).filter(c => c.state !== 'gone');
      const ch = live.map(c => {
        const pot = potBox(c), upTop = c.padY + 0.16 * c.bh - c.bh;   // peeker top at up 1
        const hiddenTop = c.padY + c.hideDepth + 0.16 * c.bh - c.bh;   // at up 0
        return { id: c.id, c, kind: c.thing.kind, color: c.thing.color || null, shape: c.thing.shape || null, animal: c.thing.animal || null, text: c.thing.text || null, n: c.thing.n,
          size: Math.round(c.size), up: +c.up.toFixed(2), pk: c.pk, pot, peek: { x: c.padX - c.bw / 2, y: upTop, w: c.bw, h: c.padY - upTop },
          hiddenGap: Math.round(hiddenTop - c.clipY), visCss: Math.round(Math.max(c.bw, c.bh) * v.s), hitCss: Math.round(2 * w._hitR(c) * v.s) };
      });
      for (const q of ch) {
        const c = q.c;
        if (q.hiddenGap < 0) iss.push(`peeker ${q.id} (${q.kind}) top ${-q.hiddenGap} px ABOVE the rim clip when hidden`);
        for (const o of ch) if (o.id > q.id && ov(q.pot, o.pot) > 0) iss.push(`pot/shelf ${q.id} overlaps pot/shelf ${o.id} (${Math.round(ov(q.pot, o.pot))} px²)`);
        for (const o of ch) if (o.id !== q.id && ov(q.peek, o.pot) > 0) iss.push(`up peeker ${q.id} overlaps pot ${o.id} (${Math.round(ov(q.peek, o.pot))} px²)`);
        for (const [nm, b] of [['Nunu', kb], ['triangle', cb], ['HUD', hud], ['bubble', bubble], ['bunting', shelf]]) {
          if (b && ov(q.pot, b) > 0) iss.push(`pot ${q.id} overlaps ${nm} (${Math.round(ov(q.pot, b))} px²)`);
          if (b && ov(q.peek, b) > 0) iss.push(`up peeker ${q.id} (${q.kind}) overlaps ${nm} (${Math.round(ov(q.peek, b))} px²)`);
        }
        if (q.pot.x < L.ins.left || q.pot.x + q.pot.w > L.W - L.ins.right) iss.push(`pot ${q.id} outside the safe width (${Math.round(q.pot.x)}..${Math.round(q.pot.x + q.pot.w)} of ${L.W})`);
        if (q.pot.y + q.pot.h > L.groundY + 4) iss.push(`pot ${q.id} front below the meadow ground (${Math.round(q.pot.y + q.pot.h)} > ${Math.round(L.groundY)})`);
        if (phone && q.hitCss < 100) iss.push(`peeker ${q.id} hit ${q.hitCss} css px < 100`);
        if (q.visCss < 60) iss.push(`peeker ${q.id} visible ${q.visCss} css px < 60`);
        // icing colour vs what is beside the peeker (pot rim/wall) when up
        if (q.color && P[q.color] && c.up > 0.8) {
          const base = hex(Array.isArray(P[q.color]) ? P[q.color][0] : (P[q.color].base || P[q.color]));
          const yy = c.cy, bgs = [sample(c.padX - c.bw / 2 - 12, yy), sample(c.padX + c.bw / 2 + 12, yy)].filter(Boolean);
          if (bgs.length) { q.colCR = +Math.min(...bgs.map(b => cr(base, b))).toFixed(2); q.colDist = Math.min(...bgs.map(b => dist(base, b))); q.bg = bgs; }
          if (q.colDist != null && q.colDist < 60) iss.push(`${q.color} peeker ${q.id} close to its background (dist ${q.colDist}, CR ${q.colCR})`);
        }
      }
      if (bubble && hud && ov(bubble, hud) > 0) iss.push('bubble overlaps HUD');
      if (bubble && ov(bubble, kb) > 0) iss.push('bubble overlaps Nunu');
      if (bubble && ov(bubble, shelf) > 0) iss.push(`bubble overlaps bunting (${Math.round(ov(bubble, shelf))} px²)`);
      if (hud && ov(hud, shelf) > 0) iss.push('HUD overlaps bunting');
      if (ov(kb, cb) > 0) iss.push(`Nunu box overlaps triangle box by ${Math.round(ov(kb, cb))} px²`);
      if (bubble && bubble.y < L.ins.top) iss.push('bubble under top inset');
      if (shelf.x < L.ins.left - 1 || shelf.x + shelf.w > L.W - L.ins.right + 1) iss.push(`bunting outside safe width ${Math.round(shelf.x)}..${Math.round(shelf.x + shelf.w)}`);
      for (const l of (w.lanterns || [])) { const lb = { x: l.x - 26, y: l.y - 30, w: 52, h: 56 }; if (hud && ov(lb, hud) > 0) iss.push(`flag at ${Math.round(l.x)} under HUD`); if (bubble && ov(lb, bubble) > 0) iss.push(`flag at ${Math.round(l.x)} under bubble`); }
      const skyish = p => p && p[2] > p[1] + 8 && p[2] > p[0] + 25;   // blue sky / blue-grey mountain
      for (const q of ch) { const c = q.c, ry = 0.13 * c.cushionW, yy = c.padY - ry - 4;
        const ss = [sample(c.padX - 0.62 * c.cushionW, yy), sample(c.padX + 0.62 * c.cushionW, yy)];
        q.besideRim = ss; if (ss.some(skyish)) iss.push(`hole ${q.id} rim beside sky/mountain (${JSON.stringify(ss)}) - floating?`);
        if (L.meadowTop && c.padY - ry < L.meadowTop) iss.push(`hole ${q.id} opening top ${Math.round(c.padY - ry)} above meadowTop ${Math.round(L.meadowTop)}`); }
      if (w.bird && w.bird.state === 'perch') { const G2 = L.garland, u = (w.bird.x - G2.x0) / (G2.x1 - G2.x0), ry2 = G2.y + 4 * G2.sag * u * (1 - u); if (Math.abs(w.bird.y - ry2) > 4) iss.push(`bluebird y ${Math.round(w.bird.y)} off the rope ${Math.round(ry2)}`); if (hud && ov({ x: w.bird.x - 42, y: w.bird.y - 72, w: 84, h: 72 }, hud) > 0) iss.push('bluebird under HUD'); if (bubble && ov({ x: w.bird.x - 42, y: w.bird.y - 72, w: 84, h: 72 }, bubble) > 0) iss.push('bluebird under bubble'); }
      if (w.lamb) { const lb = { x: w.lamb.x - 50, y: w.lamb.y - 70, w: 100, h: 70 }; if (L.meadowTop && w.lamb.y < L.meadowTop) iss.push(`chipmunk y ${Math.round(w.lamb.y)} above meadow ${Math.round(L.meadowTop)}`); for (const q of ch) if (ov(lb, q.pot) > 0) iss.push(`chipmunk overlaps hole ${q.id}`); if (ov(lb, kb) > 0) iss.push('chipmunk overlaps Nunu'); }
      const cols = ch.map(c => c.color).filter(Boolean);
      if (w.age < 5) for (const [p, q] of BAD) if (cols.includes(p) && cols.includes(q)) iss.push(`colour pair ${p}+${q} at age ${w.age}`);
      return { W: L.W, H: L.H, s: +v.s.toFixed(3), ins: L.ins, item: L.item, zig: L.zig, tight: L.tight, mood: CP.debug.weather.ambient && CP.debug.weather.ambient.mood,
        meadowTop: Math.round(L.meadowTop || 0), frameLum: frameLum(), garlandY: Math.round(G.y), lanternBottom: Math.round(L.lanternBottom), groundY: Math.round(L.groundY), nunu: rnd(kb), bell: rnd(cb), hud: rnd(hud), bubble: rnd(bubble), shelf: rnd(shelf),
        peekers: ch.map(q => ({ id: q.id, kind: q.kind, color: q.color, shape: q.shape, animal: q.animal, text: q.text, n: q.n, size: q.size, up: q.up, pk: q.pk, visCss: q.visCss, hitCss: q.hitCss,
          besideRim: q.besideRim, hiddenGap: q.hiddenGap, colCR: q.colCR, colDist: q.colDist, pot: rnd(q.pot), peek: rnd(q.peek), leapPeak: Math.round(q.c.leapPeak) })),
        issues: iss };
    },
    // track a leap frame by frame: highest spinning-body top vs the cupcake shelf bottom and the screen
    trackLeap(id) {
      const w = W(), L = w.layout, rec = { id, minTop: 1e9, minX: 1e9, maxX: -1e9, frontFrames: 0, frames: 0, maxHop: 0 }; QA.leap = rec;
      (function tick() {
        const c = w.drumById(id); if (!c || QA.leap !== rec) return;
        if (c.pk === 'leap') {
          const r = 0.72 * c.size; rec.frames++; if (c.front) rec.frontFrames++;
          rec.minTop = Math.min(rec.minTop, c.cy - r); rec.minX = Math.min(rec.minX, c.cx - r); rec.maxX = Math.max(rec.maxX, c.cx + r); rec.maxHop = Math.max(rec.maxHop, c.hop);
          rec.shelfBottom = L.lanternBottom; rec.W = L.W; rec.leapPeak = c.leapPeak;
        }
        requestAnimationFrame(tick);
      })();
    },
    dom() {
      const iss = [], vw = innerWidth, vh = innerHeight, cs = getComputedStyle(document.getElementById('safeProbe')), phone = Math.min(vw, vh) < 500;
      const S = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
      const btns = [];
      document.querySelectorAll('.screen:not(.hidden) button, .screen:not(.hidden) h2, .screen:not(.hidden) h1, .screen:not(.hidden) p, .screen:not(.hidden) label, #bubble:not(.hidden), #hud:not(.hidden) button, #hud:not(.hidden) > *').forEach(el => {
        const r = el.getBoundingClientRect(); if (!r.width || el.offsetParent === null) return;
        const name = (el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : el.tagName) + ' "' + (el.textContent || '').trim().slice(0, 24) + '"';
        if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') iss.push(`${name} text overflows x (${el.scrollWidth} > ${el.clientWidth})`);
        if (el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0 && getComputedStyle(el).overflowY !== 'visible' && !el.classList.contains('scroll')) iss.push(`${name} text overflows y (${el.scrollHeight} > ${el.clientHeight})`);
        if (r.left < S.l - 1 || r.right > vw - S.r + 1 || r.top < S.t - 1 || r.bottom > vh - S.b + 1) iss.push(`${name} outside safe area [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
        if (el.tagName === 'BUTTON') { btns.push([name, Math.round(r.width), Math.round(r.height)]); if (r.width < 44 || r.height < 44) iss.push(`${name} small target ${Math.round(r.width)}x${Math.round(r.height)}`); }
      });
      const bt = document.getElementById('bubbleText'), bub = document.getElementById('bubble');
      const choices = [...document.querySelectorAll('#scrTalk:not(.hidden) #talkChoices button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
      if (phone) choices.forEach(([cw, chh], i) => { if (Math.min(cw, chh) < 100) iss.push(`talk choice ${i} ${cw}x${chh} < 100 css px on a phone`); });
      const panel = document.querySelector('.screen:not(.hidden) .panel'), pr = panel && panel.getBoundingClientRect();
      if (panel && panel.scrollHeight > panel.clientHeight + 2) iss.push(`panel scrolls (${panel.scrollHeight} > ${panel.clientHeight})`);
      const bubVis = bt && !bub.classList.contains('hidden');
      if (bubVis && (bt.scrollHeight > bub.clientHeight + 2)) iss.push(`bubble text taller than bubble (${bt.scrollHeight} > ${bub.clientHeight})`);
      // leftover theme words in visible text
      const txt = [...document.querySelectorAll('.screen:not(.hidden), #bubble:not(.hidden)')].map(e => e.innerText).join(' | ');
      const old = txt.match(/penguin|\bice\b|\bdrum|bakery|cookie|cupcake|\bpots?\b|frosting|puppy|\bbell\b|hedgehog|sparrow|lantern|cymbal|cánh cụt|\btrống\b|tiệm bánh|\bhũ\b|\bcún\b|\bnhím\b|chim sẻ/i);
      if (old) iss.push(`old theme word "${old[0]}" in visible text`);
      return { issues: iss, buttons: btns, choices, panel: pr ? [Math.round(pr.left), Math.round(pr.top), Math.round(pr.width), Math.round(pr.height)] : null,
        bubbleFont: bubVis ? parseFloat(getComputedStyle(bt).fontSize) : null, bubbleText: bt ? bt.textContent : '',
        bubbleBox: bubVis ? (r => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)])(bub.getBoundingClientRect()) : null };
    },
    tap(id, dx = 0) { const w = W(), c = w.drumHit(id); w.pointerDown(c.x + dx, c.y); w.pointerUp(c.x + dx, c.y); },
    other() { const w = W(), a = w.answer(); const o = w.drums.find(c => c.state === 'stand' && !c.done && c.up > 0.6 && c.id !== (a && a.drum)); return o ? o.id : null; }
  };
}

async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + '.png') }); }
const G = (page, key, extra = {}) => page.evaluate(() => ({ geom: QA.geom(), dom: QA.dom() })).then(r => { geo[key] = Object.assign(r, extra); return r; });
const quiet = page => page.evaluate(() => { const w = CP.debug.world; w.hintHand = null; w._idleT = -1e6; w._lambNext = -1; w._birdNext = -1; w._firefliesNext = -1; w.lamb = null; w.bird = null; w.fireflies = []; });

/** Start chapter `level` with `topic`, bot-play `skip` rounds fast, stop at the first open ask (target up) of the next round. */
async function round(page, topic, level = 0, skip = 1) {
  await page.evaluate(([t, l]) => {
    const w = CP.debug.world;
    if (CP.debug.mode !== 'play') CP.debug.startGame();
    w.levels[l] = t; w.startLevel(l); CP.debug.setSpeed(8);
  }, [topic, level]);
  for (let k = 0; k < skip; k++) {
    await until(page, () => CP.debug.world.interactive && CP.debug.answer() && CP.debug.answer().drum != null, null, 40000);
    const r0 = await page.evaluate(() => { CP.debug.setBot(true, 1); return CP.debug.world.round; });
    await until(page, r => CP.debug.world.round > r || CP.debug.world.state === 'talk', r0, 60000);
    await page.evaluate(() => CP.debug.setBot(false));
  }
  await until(page, () => { const a = CP.debug.answer(); return CP.debug.world.interactive && a && a.drum != null && !a.wait; }, null, 40000);
  await page.evaluate(() => CP.debug.setSpeed(1)); await quiet(page);
  await sleep(2700);   // weather crossfade 2.5 s
  await quiet(page);
  // make sure the target is up for the screenshot (non-target ducks are fine)
  await until(page, () => { const a = CP.debug.answer(); return a && a.drum != null && !a.wait; }, null, 6000).catch(() => {});
}

async function step(page, k, name, fn) { try { await fn(); } catch (e) { geo[`${k}-${name}-fatal`] = e.message.split('\n')[0]; console.log('  ERR', k, name, e.message.split('\n')[0]); } }

async function screens(browser, srv, dev, lang) {
  const { ctx, page } = await open(browser, srv, dev, lang, 4);
  const k = `${dev}-${lang}`;
  await sleep(600); await shot(page, `${k}-01-title`); geo[k + '-title'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => { CP.UI.refreshSettings && CP.UI.refreshSettings(); CP.UI.only('scrSettings'); }); await sleep(450);
  await shot(page, `${k}-02-settings`); geo[k + '-settings'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => CP.UI.only('scrTitle'));
  await page.evaluate(() => { CP.debug.startGame(); const w = CP.debug.world; w.levels[0] = 'colors'; w.startLevel(0); }); await sleep(1000);
  await shot(page, `${k}-03-banner`);
  await step(page, k, 'play', async () => {
    await round(page, 'colors', 0, 1);
    await shot(page, `${k}-04-spring-play`); await G(page, k + '-play');
    // a peek moment: force a non-target hidden friend to peek (peek phase, eyes over the rim)
    const pid = await page.evaluate(() => { const w = CP.debug.world, a = w.answer(); const c = w.drums.find(q => q.state === 'stand' && !q.done && q.id !== (a && a.drum)); if (!c) return null;
      c.up = 0; c._pup = 0; c.vup = 0; c.pk = 'hidden'; c._hiddenT = 0; w._peekUp(c, false); return c.id; });
    if (pid != null) {
      await sleep(260); await shot(page, `${k}-05-peek`);
      await page.evaluate(() => { CP.debug.world.drums.forEach(c => { if (c.pk === 'hidden') c._hiddenT = 0; }); });
      await until(page, id => { const c = CP.debug.world.drumById(id); return c.pk === 'up'; }, pid, 4000).catch(() => {});
    }
    // a hidden moment: duck one non-target friend and shoot when hidden (nothing must show above the rim)
    // (the world refuses ducks in warm-up rounds, so force the hidden state and slow time to hold it for the shot)
    const hid = await page.evaluate(() => { const w = CP.debug.world, a = w.answer(); const c = w.drums.find(q => q.state === 'stand' && !q.done && q.id !== (a && a.drum)); if (!c) return null;
      CP.debug.setSpeed(0.1); c.up = 0; c._pup = 0; c.vup = 0; c.hop = 0; c.pk = 'hidden'; c._pkT = 0; c._hiddenT = 0; return c.id; });
    if (hid != null) { await sleep(80); await shot(page, `${k}-05b-hidden`); await G(page, k + '-hidden'); await page.evaluate(() => CP.debug.setSpeed(1)); }
    await until(page, () => { const a = CP.debug.answer(); return a && a.drum != null && !a.wait; }, null, 6000).catch(() => {});
    const oid = await page.evaluate(() => QA.other());
    if (oid != null) { await page.evaluate(id => QA.tap(id), oid); await sleep(250); await shot(page, `${k}-06-wrong-giggle`); await sleep(1700); }
    await until(page, () => { const a = CP.debug.answer(); return a && a.drum != null && !a.wait; }, null, 6000).catch(() => {});
    const oid2 = await page.evaluate(() => QA.other());
    if (oid2 != null) { await page.evaluate(id => QA.tap(id), oid2); await sleep(1800); await quiet(page); await shot(page, `${k}-06b-assist-glow`); }
    await until(page, () => { const a = CP.debug.answer(); return a && a.drum != null && !a.wait; }, null, 6000).catch(() => {});
    const aid = await page.evaluate(() => CP.debug.answer() && CP.debug.answer().drum);
    if (aid != null) {
      await page.evaluate(id => { QA.trackLeap(id); QA.tap(id); }, aid);
      // shoot near the apex
      await until(page, id => { const c = CP.debug.world.drumById(id); return c.pk === 'leap' && c.hop > 0.85 * c.leapPeak; }, aid, 4000).catch(() => {});
      await shot(page, `${k}-07-leap-midair`);
      await until(page, () => CP.debug.world.lanterns.some(l => l.lit >= 1), null, 5000).catch(() => {}); await sleep(300);
      await shot(page, `${k}-08-frosted`);
      geo[k + '-leap'] = await page.evaluate(() => QA.leap);
    }
    await until(page, () => CP.debug.world.interactive && CP.debug.answer(), null, 15000).catch(() => {});
    await page.evaluate(() => { const w = CP.debug.world; w._lastHintT = -1e9; w.hint(); }); await sleep(700);
    await shot(page, `${k}-09-hint`);
    await page.evaluate(() => { CP.debug.world.hintHand = null; });
  });
  await step(page, k, 'surprises', async () => {
    await page.evaluate(() => { const w = CP.debug.world; w.surprise = 'lamb'; w._lambNext = 0.02; });
    await until(page, () => { const h = CP.debug.world.lamb; return h && h.state === 'sniff'; }, null, 20000);
    await shot(page, `${k}-10-chipmunk`); await G(page, k + '-lamb');
    await page.evaluate(() => { const w = CP.debug.world, h = w.lambHit(); if (h) { w.pointerDown(h.x, h.y); w.pointerUp(h.x, h.y); } }); await sleep(400);
    await shot(page, `${k}-10b-chipmunk-cheeks`);
    await quiet(page);
    await page.evaluate(() => { const w = CP.debug.world; w.surprise = 'bird'; w._birdNext = 0.02; });
    await until(page, () => { const b = CP.debug.world.bird; return b && b.state === 'perch'; }, null, 20000);
    await sleep(300); await shot(page, `${k}-11-bluebird`); await G(page, k + '-bird');
    await quiet(page); await page.evaluate(() => { CP.debug.world.surprise = null; });
  });
  await step(page, k, 'pause', async () => {
    await page.evaluate(() => document.getElementById('btnPause').click()); await sleep(450);
    await shot(page, `${k}-12-pause`); geo[k + '-pause'] = { dom: await page.evaluate(() => QA.dom()) };
    await page.evaluate(() => document.getElementById('btnResume').click()); await sleep(300);
  });
  await step(page, k, 'party', async () => {
    await page.evaluate(() => CP.debug.setBot(true, 1));
    await until(page, () => CP.debug.world.phase === 'song', null, 30000);
    await page.evaluate(() => CP.debug.setBot(false));
    await sleep(1300); await shot(page, `${k}-13-party-ask`); await G(page, k + '-partyask');
    await page.evaluate(() => { window.__ev0 = CP.debug.world.time; const w = CP.debug.world, c = w.drums.filter(q => q.state === 'stand'); const a = w.drumHit(c[0].id); w.pointerDown(a.x, a.y); w.pointerUp(a.x, a.y); });
    await sleep(420); await shot(page, `${k}-14-party-wave`);
    await until(page, () => CP.debug.events.some(e => e.type === 'cymbal' && e.t > window.__ev0), null, 15000).catch(() => {}); await sleep(150);
    await shot(page, `${k}-15-triangle`);
  });
  await step(page, k, 'summer', async () => { await round(page, 'shapes', 1, 1); await shot(page, `${k}-16-summer-shapes`); await G(page, k + '-summer');
    await page.evaluate(() => { const w = CP.debug.world; w.surprise = 'fireflies'; w._firefliesNext = 0.02; }); await sleep(2600);
    await shot(page, `${k}-16b-summer-fireflies`); await quiet(page); });
  await step(page, k, 'autumn', async () => {
    await round(page, 'count', 2, 1); await shot(page, `${k}-17-autumn-acorns`); await G(page, k + '-autumn');
    const aid = await page.evaluate(() => CP.debug.answer() && CP.debug.answer().drum);
    if (aid != null) { await page.evaluate(id => QA.tap(id), aid); await sleep(650); await shot(page, `${k}-17b-acorn-count`); }
  });
  await step(page, k, 'winter', async () => {
    await round(page, 'animals', 3, 1);
    await shot(page, `${k}-18-winter-animals`); await G(page, k + '-winter');
    await quiet(page);
  });
  await step(page, k, 'talk', async () => {
    await page.evaluate(() => { CP.debug.world._startTalk(); }); await sleep(1100);
    await shot(page, `${k}-19-talk`); geo[k + '-talk'] = { dom: await page.evaluate(() => QA.dom()) };
    await page.evaluate(() => { const w = CP.debug.world; w.talkAnswer(w.talk.answer); }); await sleep(700);
    await shot(page, `${k}-20-talk-right`);
    await until(page, () => CP.debug.world.state === 'levelDone', null, 8000).catch(() => {}); await sleep(700);
    await shot(page, `${k}-21-chapter-done-banner`);
  });
  await step(page, k, 'done', async () => {
    await page.evaluate(() => { const w = CP.debug.world; if (w.songs.length < 6) for (let i = 0; i < 12; i++) w.songs.push({ level: i >> 2, notes: [0, 1, 2], colors: [['red', 'blue', 'yellow'], [null, null, null], ['green', 'purple', 'pink'], [null, 'pink', null]][i % 4] });
      w.level = w.levels.length - 1; w._levelDone(); CP.debug.setSpeed(4); });
    await until(page, () => CP.debug.mode === 'done', null, 30000); await page.evaluate(() => CP.debug.setSpeed(1)); await sleep(4500);
    await shot(page, `${k}-22-done`); geo[k + '-done'] = { dom: await page.evaluate(() => QA.dom()) };
  });
  if (page._errs.length) geo[k + '-errors'] = page._errs.slice(0, 10);
  await ctx.close();
}

async function topics(browser, srv, dev, lang) {
  for (const age of AGES) {
    const { ctx, page } = await open(browser, srv, dev, lang, age, 20 + age, 'topics');
    for (const [i, t] of POOLS[age].entries()) {
      const lv = i % 4, k = `${dev}-${lang}-age${age}-${i}-${t}`;
      try { await round(page, t, lv, 2); await shot(page, k); await G(page, k, { mood: lv }); }
      catch (e) { geo[k + '-fatal'] = e.message.split('\n')[0]; console.log('  ERR', k, e.message.split('\n')[0]); }
    }
    if (page._errs.length) geo[`${dev}-${lang}-age${age}-errors`] = page._errs.slice(0, 10);
    await ctx.close();
  }
}

// every mood x the colour-critical rounds: age-4 colours, age-5 colours (pink / purple), age-5 shapes, age-4 chips, age-3 animals
async function moods(browser, srv, dev) {
  for (const [age, t, seed] of [[4, 'colors', 31], [5, 'colors', 32], [5, 'shapes', 33], [4, 'count', 34], [3, 'animals', 35]]) {
    const { ctx, page } = await open(browser, srv, dev, 'en', age, seed, 'moods');
    for (const lv of [0, 1, 2, 3]) {
      const k = `${dev}-mood${lv}-age${age}-${t}`;
      try { await round(page, t, lv, 1); await shot(page, k); await G(page, k, { mood: lv }); } catch (e) { geo[k + '-fatal'] = e.message.split('\n')[0]; }
    }
    await ctx.close();
  }
}

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const t0 = Date.now();
  try {
    for (const dev of DEV_LIST) {
      if (PARTS.has('screens')) for (const lang of LANGS) { console.log('screens', dev, lang); await screens(browser, srv, dev, lang).catch(e => { console.log('  ERR', e.message.split('\n')[0]); geo[`${dev}-${lang}-fatal`] = e.message.split('\n')[0]; }); }
      if (PARTS.has('topics')) for (const lang of LANGS) { console.log('topics', dev, lang); await topics(browser, srv, dev, lang).catch(e => console.log('  ERR', e.message.split('\n')[0])); }
      if (PARTS.has('moods')) { console.log('moods', dev); await moods(browser, srv, dev).catch(e => console.log('  ERR', e.message.split('\n')[0])); }
    }
  } finally {
    const tag = process.env.DEV || process.env.PART ? '-' + DEV_LIST.join('_') + (process.env.PART ? '-' + [...PARTS].join('_') : '') : '';
    const gf = path.join(OUT, `geometry${tag}.json`);
    const prev = fs.existsSync(gf) ? JSON.parse(fs.readFileSync(gf, 'utf8')) : {};
    const all = Object.assign(prev, geo);
    fs.writeFileSync(gf, JSON.stringify(all, null, 1));
    const issues = Object.entries(all).flatMap(([k, v]) => [...((v.geom && v.geom.issues) || []), ...((v.dom && v.dom.issues) || [])].map(i => k + ': ' + i));
    Object.entries(all).filter(([k]) => /errors|fatal/.test(k)).forEach(([k, v]) => issues.push(k + ': ' + JSON.stringify(v)));
    Object.entries(all).filter(([k]) => /-leap$/.test(k) && all[k]).forEach(([k, v]) => {
      if (v.frames && v.minTop < v.shelfBottom) issues.push(`${k}: leaping body top ${Math.round(v.minTop)} reaches above the cupcake shelf bottom ${Math.round(v.shelfBottom)}`);
      if (v.frames && (v.minX < 0 || v.maxX > v.W)) issues.push(`${k}: leaping body leaves the screen x ${Math.round(v.minX)}..${Math.round(v.maxX)} of ${v.W}`);
    });
    fs.writeFileSync(path.join(OUT, `issues${tag}.txt`), issues.join('\n') + '\n');
    await browser.close(); srv.close();
    console.log('done in', Math.round((Date.now() - t0) / 1000), 's ->', OUT, '|', issues.length, 'issues');
  }
})();
