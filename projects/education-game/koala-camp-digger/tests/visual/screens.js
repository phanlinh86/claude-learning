// Visual QA sweep (Lala's Oasis Dig): every screen x 6 device shapes x EN/VI with emulated notch insets, every topic per
// age, all 4 moods (spring/summer/autumn/winter-night), surprises, frame sequences (whirlwind dig / water-spring fountain /
// float to the flying carpet / oasis pool growth, fennec pounce jump-dive-pop, chipmunk, robin) and in-page geometry + colour
// measurements (incl. fountain jet height per row, pounce box vs bubble/HUD/insets, leftover snow/aurora wording).
//   node tests/visual/screens.js            -> tests/out/visual/*.png (all) + geometry.json; curated copies -> docs/reports/visual/
//   DEV=ip-p,pad-l  LANGS=en  PART=screens,topics,moods,seq,slide,surp,hero   (subsets)
// Report-only: drives the page through KD.debug / KD.UI, never edits game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tests', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const REP = path.join(ROOT, 'docs', 'reports', 'visual');
// insets in CSS px (task: 47/0/34/0 portrait, 0/47/21/47 landscape notch phones; iPad: status bar + home indicator; SE: status bar)
const DEVS = {
  'ip-p': { vp: [393, 852], ins: [47, 0, 34, 0] }, 'ip-l': { vp: [852, 393], ins: [0, 47, 21, 47] },
  'se-p': { vp: [375, 667], ins: [20, 0, 0, 0] },
  'pad-p': { vp: [820, 1180], ins: [24, 0, 20, 0] }, 'pad-l': { vp: [1180, 820], ins: [24, 0, 20, 0] },
  'pro-l': { vp: [1366, 1024], ins: [24, 0, 20, 0] }
};
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'], 5: ['shapes', 'count', 'letters', 'animals'],
  6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const env = (k, d) => (process.env[k] ? process.env[k].split(',') : d);
const DEV_LIST = env('DEV', Object.keys(DEVS)), LANGS = env('LANGS', ['en', 'vi']), PARTS = new Set(env('PART', ['screens', 'topics', 'moods', 'seq', 'slide', 'surp', 'hero']));
const until = (page, fn, arg, t = 30000) => page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const geo = {};

async function open(browser, srv, dev, lang, age, dpr = 1, seed = 5) {
  const d = DEVS[dev];
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page._errs = []; page.on('pageerror', e => page._errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') page._errs.push(m.text()); });
  await page.goto(srv.url + `?mute=1&novoice=1&seed=${seed}&age=${age}&lang=${lang}`);
  await until(page, () => window.KD && KD.debug && KD.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await sleep(450);
  await page.evaluate(installProbe);
  return { ctx, page };
}

// in-page measuring helpers (logical px; DOM rects converted with KD.debug.view())
function installProbe() {
  const W = () => KD.debug.world, V = () => KD.debug.view();
  const rectL = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden' || el.closest('.hidden')) return null; const v = V(); return { x: (r.left - v.left) / v.s, y: (r.top - v.top) / v.s, w: r.width / v.s, h: r.height / v.s }; };
  const ov = (a, b) => a && b ? Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) : 0;
  const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  const lab = c => { let [r, g, b] = c.map(v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; });
    let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; x = f(x); y = f(y); z = f(z); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
  // median colour of a 7x7 logical-px patch on the game canvas
  const sample = (x, y, r = 3) => {
    const cv = document.getElementById('game'), g = cv.getContext('2d'), k = cv.width / W().layout.W;
    const px = Math.round(x * k), py = Math.round(y * k), rr = Math.max(1, Math.round(r * k));
    const d = g.getImageData(Math.max(0, px - rr), Math.max(0, py - rr), 2 * rr + 1, 2 * rr + 1).data, rs = [], gs = [], bs = [];
    for (let i = 0; i < d.length; i += 4) { rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
    const med = a => a.sort((p, q) => p - q)[a.length >> 1]; return [med(rs), med(gs), med(bs)];
  };
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  window.QA = {
    geom() {
      const w = W(), L = w.layout, cfg = KD.CONFIG, v = V();
      const B = w.bunHit(), bun = { x: B.x - B.w / 2, y: B.y - B.h / 2, w: B.w, h: B.h };
      const shelf = { x: L.shelf.x, y: L.shelf.y, w: L.shelf.w, h: L.shelf.h };
      const bubble = rectL(document.getElementById('bubble')), hud = rectL(document.getElementById('hud'));
      const ms = (w.mounds || []).map(m => {
        const tw = (cfg.thingW && cfg.thingW[m.thing.kind]) || 0.8, top = Math.min(m.y - m.h0, m.state === 'empty' ? 1e9 : m.thingY - m.size);
        const vis = { x: m.x - m.w / 2, y: top, w: m.w, h: m.y - top }, c = w.moundHit(m.id);
        return { id: m.id, kind: m.thing.kind, v: m.thing.color || m.thing.shape || m.thing.animal || m.thing.text || m.thing.size, x: Math.round(m.x), y: Math.round(m.y), row: m.row,
          vis, hit: { x: Math.round(c.x), y: Math.round(c.y), r: Math.round(c.r) }, peekPx: Math.round(Math.max(0, m.clipY - (m.thingY - m.size))), size: Math.round(m.size), state: m.state };
      });
      const issues = [];
      for (const m of ms) {
        if (ov(m.vis, bun) > 0) issues.push(`mound ${m.id} vis overlaps Lala box by ${Math.round(ov(m.vis, bun))} px²`);
        const hb = { x: m.hit.x - m.hit.r, y: m.hit.y - m.hit.r, w: 2 * m.hit.r, h: 2 * m.hit.r };
        if (ov(m.vis, shelf) > 0) issues.push(`mound ${m.id} vis overlaps shelf (${Math.round(m.vis.y)} < shelf bottom ${Math.round(shelf.y + shelf.h)})`);
        if (bubble && ov(m.vis, bubble) > 0) issues.push(`mound ${m.id} vis overlaps bubble`);
        if (hud && ov(hb, hud) > 0) issues.push(`mound ${m.id} hit overlaps HUD`);
        if (m.vis.x < L.ins.left || m.vis.x + m.vis.w > L.W - L.ins.right) issues.push(`mound ${m.id} outside safe x`);
      }
      for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
        const a = ms[i], b = ms[j], o = ov(a.vis, b.vis);
        if (o > 0.08 * a.vis.w * a.vis.h) issues.push(`mounds ${a.id}/${b.id} visual boxes overlap ${Math.round(100 * o / (a.vis.w * a.vis.h))}%`);
      }
      if (bubble && ov(bubble, shelf) > 0) issues.push('bubble overlaps shelf');
      if (bubble && hud && ov(bubble, hud) > 0) issues.push('bubble overlaps HUD');
      if (ov(bun, shelf) > 0) issues.push(`Lala box overlaps carpet by ${Math.round(ov(bun, shelf))} px²`);
      if (bubble && ov(bun, bubble) > 0) issues.push('Lala overlaps bubble');
      // vertical use of the screen (portrait emptiness): field top of the highest mound vs the shelf bottom
      const topMost = ms.length ? Math.min(...ms.map(m => m.vis.y)) : null;
      const gapAbove = topMost != null ? Math.round(topMost - (shelf.y + shelf.h)) : null;
      return { W: L.W, H: L.H, s: +v.s.toFixed(3), ins: L.ins, portrait: L.portrait, item: L.item, hitR: L.hitR, hitCss: Math.round(2 * L.hitR * v.s), groundY: L.groundY,
        bun: rnd(bun), shelf: rnd(shelf), bubble: rnd(bubble), hud: rnd(hud), rows: (L.rows || []).length, mounds: ms, gapAboveField: gapAbove,
        gapPct: gapAbove != null ? Math.round(100 * gapAbove / L.H) : null, issues };
      function rnd(b) { return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : null; }
    },
    // the colour of each buried thing's visible part vs the sand around it
    colours() {
      const w = W(), out = [];
      for (const m of w.mounds || []) {
        if (m.state !== 'buried') continue;
        const vt = m.thingY - m.size, cy = (vt + m.clipY) / 2;
        const sand = sample(m.x + m.w * 0.3, m.y - m.h0 * 0.35, 3);
        // the clue colour = the patch on the peeking part (centre column + ±0.2 size) that differs most from the sand
        let t = sample(m.x, cy, 2), best = -1;
        for (const fx of [0, -0.2, 0.2]) for (let fy = 0.08; fy < 0.95; fy += 0.08) {
          const yy = vt + (m.clipY - vt) * fy, c = sample(m.x + fx * m.size, yy, 1), d = dE(c, sand);
          if (d > best) { best = d; t = c; }
        }
        const sky = sample(m.x, vt - 18, 3);
        out.push({ id: m.id, kind: m.thing.kind, v: m.thing.color || m.thing.shape || m.thing.animal || m.thing.text, thing: hex(t), sand: hex(sand), behind: hex(sky),
          crSand: +cr(t, sand).toFixed(2), dESand: Math.round(dE(t, sand)), dEBehind: Math.round(dE(t, sky)), peekPx: Math.round(m.clipY - vt) });
      }
      const pair = [];
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) pair.push({ a: out[i].v, b: out[j].v, dE: Math.round(dE(hex2(out[i].thing), hex2(out[j].thing))) });
      return { mood: KD.debug.weather.ambient.mood, things: out, pairs: pair };
    },
    // DOM text fit: overflowing elements, things outside the safe area, small targets
    dom() {
      const v = V(), sa = KD.debug.getState().ins, iss = [];
      const vw = innerWidth, vh = innerHeight, cs = getComputedStyle(document.getElementById('safeProbe'));
      const S = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
      document.querySelectorAll('.screen:not(.hidden) button, .screen:not(.hidden) h2, .screen:not(.hidden) .talk-q, #bubble:not(.hidden), #hud:not(.hidden) button, .screen:not(.hidden) .logo, .screen:not(.hidden) .set-row label, .screen:not(.hidden) .toggle').forEach(el => {
        const r = el.getBoundingClientRect(); if (!r.width || el.offsetParent === null) return;
        const name = (el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : el.tagName) + ' "' + (el.textContent || '').trim().slice(0, 24) + '"';
        if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') iss.push(`${name} text overflows x (${el.scrollWidth} > ${el.clientWidth})`);
        if (el.tagName !== 'H2' && el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0 && getComputedStyle(el).overflowY !== 'visible' && !el.classList.contains('scroll')) iss.push(`${name} text overflows y`);
        if (r.left < S.l - 1 || r.right > vw - S.r + 1 || r.top < S.t - 1 || r.bottom > vh - S.b + 1) iss.push(`${name} outside safe area [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
        if (el.tagName === 'BUTTON' && (r.width < 44 || r.height < 44)) iss.push(`${name} small target ${Math.round(r.width)}x${Math.round(r.height)}`);
      });
      const sc = document.querySelector('.screen:not(.hidden) .scroll');
      if (sc && sc.scrollHeight > sc.clientHeight + 2) iss.push(`panel needs scrolling: ${sc.scrollHeight} > ${sc.clientHeight}`);
      const panel = document.querySelector('.screen:not(.hidden) .panel');
      const pr = panel && panel.getBoundingClientRect();
      const bt = document.getElementById('bubbleText');
      return { issues: iss, panel: pr ? { x: Math.round(pr.left), y: Math.round(pr.top), w: Math.round(pr.width), h: Math.round(pr.height) } : null,
        bubbleFont: bt && !document.getElementById('bubble').classList.contains('hidden') ? parseFloat(getComputedStyle(bt).fontSize) : null,
        bubbleText: bt ? bt.textContent : '', choices: [...document.querySelectorAll('.talk-choices button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }) };
    },
    tapMound(id) { const w = W(), p = w.moundTap(id); w.pointerDown(p.x, p.y); w.pointerUp(p.x, p.y); },
    wrongId() { const w = W(), a = w.answer(); const s = w.stepInfo; const t = s ? s.targets : []; const m = (w.mounds || []).find(q => q.state === 'buried' && !t.includes(q.id)); return m ? m.id : null; },
    fillShelf() {
      const w = W(), L = w.layout, T = [{ kind: 'bucket', color: 'red' }, { kind: 'tile', shape: 'star', color: 'blue' }, { kind: 'toy', animal: 'camel' }, { kind: 'shell' },
        { kind: 'tablet', text: 'B' }, { kind: 'tile', shape: 'heart', color: 'pink' }, { kind: 'toy', animal: 'tortoise' }, { kind: 'bucket', color: 'yellow' },
        { kind: 'tile', shape: 'rect', color: 'orange' }, { kind: 'toy', animal: 'owl' }, { kind: 'tablet', text: '12' }, { kind: 'bucket', color: 'purple' }];
      w.shelfItems = T.slice(0, L.shelf.slots.length).map((thing, k) => { const sl = L.shelf.slots[k]; return { id: 900 + k, thing, slot: k, x: sl.x, y: sl.y, _px: sl.x, _py: sl.y, s: L.shelf.size, _ps: L.shelf.size, sx: 1, sy: 1, q: 0, qv: 0, dy: 0, dyv: 0, bounce: 0, leave: 0, leaving: false, alpha: 1, _bT: -1 }; });
      w.aurora.n = w.shelfItems.length;
    },
    treasures() {
      const w = W(); const T = [{ kind: 'bucket', color: 'red' }, { kind: 'tile', shape: 'star', color: 'yellow' }, { kind: 'toy', animal: 'camel' }, { kind: 'shell' }, { kind: 'bucket', color: 'blue' },
        { kind: 'tablet', text: 'A' }, { kind: 'toy', animal: 'owl' }, { kind: 'tile', shape: 'heart', color: 'pink' }, { kind: 'bucket', color: 'green' }, { kind: 'toy', animal: 'hedgehog' }, { kind: 'shell' }, { kind: 'tablet', text: '7' }];
      w.treasures = T.map(thing => ({ thing, level: 3, round: 1 }));
    },
    // rub a drift for real: pointerDown → zig-zag pointerMoves one per animation frame → pointerUp (world.rubPath)
    rub(id, reps = 1) {
      return new Promise(res => {
        const w = W(); let pts = w.rubPath(id); if (!pts) return res(false);
        for (let r = 1; r < reps; r++) pts = pts.concat(w.rubPath(id).slice(1));
        w.pointerDown(pts[0].x, pts[0].y); let i = 1;
        const f = () => { if (i < pts.length) { w.pointerMove(pts[i].x, pts[i].y); i += 1; requestAnimationFrame(f); } else { const r2 = w.pointerUp(pts[i - 1].x, pts[i - 1].y); res(r2); } };
        requestAnimationFrame(f);
      });
    },
    slideGeom() {
      const w = W(), L = w.layout, b = w.slideBox(), p = w.pounceBox(), bubble = rectL(document.getElementById('bubble')), hud = rectL(document.getElementById('hud'));
      const S = L.shelf, sh = { x: S.x, y: S.y, w: S.w, h: S.h };
      return { slideX: Math.round(w.bun.slideX), jumpY: Math.round(w.bun.jumpY), slide: +w.bun.slide.toFixed(2), mood: w.bun.mood, apex: Math.round(w.bun._apex || 0), D: Math.round(w.bun._slideD || 0),
        box: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) }, pose: { x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), h: Math.round(p.h) },
        W: L.W, H: L.H, ins: L.ins, safeR: L.W - L.ins.right, bubble: bubble && { x: Math.round(bubble.x), y: Math.round(bubble.y), w: Math.round(bubble.w), h: Math.round(bubble.h) },
        ovBubble: Math.round(ov(b, bubble)), ovHud: Math.round(ov(b, hud)), ovPoseBubble: Math.round(ov(p, bubble)), ovPoseCarpet: Math.round(ov(p, sh)),
        outR: Math.round(b.x + b.w - (L.W - L.ins.right)), outL: Math.round(L.ins.left - b.x), outT: Math.round(L.ins.top - p.y), poseOutR: Math.round(p.x + p.w - (L.W - L.ins.right)) };
    },
    // the water-spring jet of a mound: base / top / visible height, the riding thing's top vs the carpet bottom, row
    jet(id) {
      const w = W(), L = w.layout, m = w.moundById(id); if (!m) return null;
      const base = w._jetBase(m), max = w._jetMax(m), S = L.shelf, bubble = rectL(document.getElementById('bubble'));
      return { id, row: m.row, rows: (L.rows || []).length, y: Math.round(m.y), size: Math.round(m.size), base: Math.round(base), jetMax: Math.round(max), jetPx: Math.round(max),
        jet: +(m.jet || 0).toFixed(2), jetY: Math.round(m.jetY || base), thingTop: Math.round(m.thingY - m.size), carpetBottom: Math.round(S.y + S.h), after: m.after, oasis: +(m.oasis || 0).toFixed(2),
        ovBubble: bubble ? Math.round(ov({ x: m.x - m.size / 2, y: m.thingY - m.size, w: m.size, h: m.size }, bubble)) : 0 };
    },
    // all mounds' jet heights (the fountain each would get), by row
    jets() { const w = W(); return (w.mounds || []).map(m => ({ id: m.id, row: m.row, jetMax: Math.round(w._jetMax(m)), size: Math.round(m.size), y: Math.round(m.y) })); },
    // leftover snow / aurora / polar-bear words in every visible or hidden text of the page + the i18n tables
    leftovers() {
      const re = /snow|aurora|polar|\bbear\b|nuka|igloo|penguin|walrus|reindeer|tuyết|gấu|bắc cực|cực quang|chim cánh cụt|hải mã|tuần lộc|băng/i, out = [];
      document.querySelectorAll('body *').forEach(el => { if (el.children.length === 0 && re.test(el.textContent || '')) out.push('DOM ' + (el.id || el.className) + ': ' + el.textContent.trim().slice(0, 60)); });
      const walk = (o, p, d) => { if (d > 6 || !o) return; if (typeof o === 'string') { if (re.test(o)) out.push(p + ': ' + o.slice(0, 80)); return; } if (typeof o === 'object') for (const k in o) walk(o[k], p + '.' + k, d + 1); };
      walk(KD.I18N && (KD.I18N.STR || KD.I18N.strings || KD.I18N.T || KD.I18N), 'I18N', 0);
      if (re.test(document.title)) out.push('title: ' + document.title);
      return [...new Set(out)];
    },
    // per-frame motion trace at the current speed (for smoothness: the largest per-frame step and any reversals)
    trace(ms) {
      return new Promise(res => {
        const w = W(), rows = [], t0 = performance.now();
        const f = () => {
          const d = w.dig && w.moundById ? w.moundById(w.dig.id) : null, fl = w.flying[0], sh = w.shovel;
          const fm = w._qaId != null ? w.moundById(w._qaId) : d;
          rows.push({ t: Math.round(performance.now() - t0), dig: d ? +d.dig.toFixed(3) : null, thingY: fm ? Math.round(fm.thingY) : null, rise: fm ? +fm.rise.toFixed(2) : null,
            jet: fm ? +(fm.jet || 0).toFixed(2) : null, oasis: fm ? +(fm.oasis || 0).toFixed(2) : null, after: fm ? fm.after : null,
            shx: sh ? Math.round(sh.x) : null, shy: sh ? Math.round(sh.y) : null, sha: sh && sh.angle != null ? +sh.angle.toFixed(2) : null, shs: sh ? sh.state : null,
            fx: fl ? Math.round(fl.x) : null, fy: fl ? Math.round(fl.y) : null, fs: fl ? Math.round(fl.s) : null, sand: w.sand.length, phase: w.phase, shelf: w.shelfItems.length, slideX: Math.round(w.bun.slideX), jumpY: Math.round(w.bun.jumpY) });
          if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(rows);
        };
        requestAnimationFrame(f);
      });
    }
  };
}

async function shot(page, name, opt = {}) { await page.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opt)); }
async function round(page, topic, level = 0, roundIdx = 1) {
  await page.evaluate(([t, l, r]) => {
    const w = KD.debug.world;
    if (KD.debug.mode !== 'play') KD.debug.startGame();
    w.levels[l] = t; w.startLevel(l); KD.debug.setSpeed(8);
    if (r > 0) { w._skipToRound = r; }
  }, [topic, level, roundIdx]);
  // play the warm-up round with the bot so the round under test is a full one (more mounds)
  for (let k = 0; k < roundIdx; k++) {
    await until(page, () => KD.debug.world.state === 'round' && KD.debug.world.phase === 'dig' && KD.debug.answer(), null, 40000);
    await page.evaluate(() => { KD.debug.setBot(true, 1); });
    const r0 = await page.evaluate(() => KD.debug.world.round);
    await until(page, r => KD.debug.world.round > r || KD.debug.world.state === 'talk', r0, 60000);
    await page.evaluate(() => KD.debug.setBot(false));
  }
  await until(page, () => KD.debug.world.state === 'round' && KD.debug.world.phase === 'dig' && KD.debug.answer(), null, 40000);
  await page.evaluate(() => { KD.debug.setSpeed(1); KD.debug.world.chipmunk = null; KD.debug.world.robin = null; KD.debug.world._sealNext = -1; KD.debug.world._ternNext = -1; });
  await sleep(500);
}
const G = (page, key) => page.evaluate(() => ({ geom: QA.geom(), dom: QA.dom() })).then(r => { geo[key] = r; return r; });

async function screens(browser, srv, dev, lang) {
  const { ctx, page } = await open(browser, srv, dev, lang, 4);
  const k = `${dev}-${lang}`;
  await sleep(600); await shot(page, `${k}-01-title`); geo[k + '-title'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => { KD.UI.refreshSettings && KD.UI.refreshSettings(); KD.UI.only('scrSettings'); }); await sleep(400);
  await shot(page, `${k}-02-settings`); geo[k + '-settings'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => KD.UI.only('scrTitle'));
  // chapter banner
  await page.evaluate(() => { KD.debug.startGame(); KD.debug.world.levels[0] = 'colors'; KD.debug.world.startLevel(0); }); await sleep(900);
  await shot(page, `${k}-03-banner`);
  await round(page, 'colors', 0, 1);
  await shot(page, `${k}-04-round`); await G(page, k + '-round');
  geo[k + '-round'].colours = await page.evaluate(() => QA.colours());
  // pause
  await page.evaluate(() => document.getElementById('btnPause').click()); await sleep(400);
  await shot(page, `${k}-05-pause`); geo[k + '-pause'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => document.getElementById('btnResume').click()); await sleep(300);
  // wrong dig → dimmed thing
  const wid = await page.evaluate(() => QA.wrongId());
  if (wid != null) {
    await page.evaluate(id => QA.tapMound(id), wid);
    await sleep(500); await shot(page, `${k}-06-digging`);
    await until(page, id => { const m = KD.debug.world.mounds.find(q => q.id === id); return m && m.dim > 0.3; }, wid, 15000); await sleep(300);
    await shot(page, `${k}-07-wrongdim`); await G(page, k + '-wrong');
  }
  // hint hand
  await page.evaluate(() => { const w = KD.debug.world; w._hintCool = 0; w.hint(); }); await sleep(700);
  await shot(page, `${k}-08-hint`);
  // right dig by ONE TAP: the whirlwind drops in and gusts the dune open → reveal → water-spring fountain → float to the carpet → oasis
  const aid = await page.evaluate(() => KD.debug.answer().mound);
  await page.evaluate(id => { KD.debug.world._qaId = id; QA.tapMound(id); }, aid);
  await sleep(520); await shot(page, `${k}-08b-whirl`);
  await until(page, id => { const m = KD.debug.world.moundById(id); return m && m.jet > 0.9; }, aid, 15000).catch(() => {});
  await shot(page, `${k}-09-fountain`); geo[k + '-fountain'] = await page.evaluate(id => QA.jet(id), aid);
  await until(page, () => KD.debug.world.flying.length > 0, null, 15000).catch(() => {}); await sleep(380);
  await shot(page, `${k}-10-float`);
  await until(page, id => { const m = KD.debug.world.moundById(id); return m && m.oasis >= 1; }, aid, 15000).catch(() => {});
  await shot(page, `${k}-10b-oasis`);
  await until(page, () => KD.debug.world.shelfItems.length > 0, null, 15000);
  // full shelf
  await page.evaluate(() => QA.fillShelf()); await sleep(250);
  await shot(page, `${k}-11-fullshelf`); await G(page, k + '-fullshelf');
  // fennec pounce: finish the round (bot), shoot at the apex of the leap and in the dive (far point)
  await page.evaluate(() => KD.debug.setBot(true, 1));
  await until(page, () => KD.debug.world.phase === 'cheer', null, 40000).catch(() => {});
  await page.evaluate(() => KD.debug.setBot(false));
  const sg = []; let shotA = false, shotD = false;
  for (let i = 0; i < 40; i++) {
    const g = await page.evaluate(() => (KD.debug.world.phase === 'cheer' ? QA.slideGeom() : null)); if (!g) break; sg.push(g);
    if (!shotA && g.mood === 'jump' && g.jumpY > 0.7 * g.apex && g.slideX < g.D * 0.8) { shotA = true; await shot(page, `${k}-11b-leap`); }
    if (!shotD && g.mood === 'dive') { shotD = true; await shot(page, `${k}-11c-dive`); }
    await sleep(45);
  }
  geo[k + '-slide'] = sg;
  // surprises
  await round(page, 'shapes', 0, 0);
  await page.evaluate(() => { const w = KD.debug.world; w.surprise = 'chipmunk'; w._sealTimes = 0; w._sealNext = 0.05; });
  await until(page, () => KD.debug.world.chipmunk && KD.debug.world.chipmunk.up > 0.95, null, 15000).catch(() => {});
  await shot(page, `${k}-12-chipmunk`);
  geo[k + '-chipmunk'] = { chipmunk: await page.evaluate(() => { const m = KD.debug.world.chipmunk; return m ? { x: Math.round(m.x), y: Math.round(m.y), h: Math.round(m.h), hit: KD.debug.world.chipmunkHit() } : null; }) };
  await page.evaluate(() => { const w = KD.debug.world; w.chipmunk = null; w._sealNext = -1; w.surprise = 'robin'; w._ternPasses = 0; w._ternNext = 0.05; });
  await until(page, () => { const p = KD.debug.world.robin; return p && Math.abs(p.x - KD.debug.world.layout.W / 2) < 120; }, null, 20000).catch(() => {});
  await shot(page, `${k}-13-robin`);
  geo[k + '-robin'] = { robin: await page.evaluate(() => { const w = KD.debug.world, p = w.robin; return p ? { x: Math.round(p.x), y: Math.round(p.y), robinY: w.layout.robinY, shelfBottom: w.layout.shelf.y + w.layout.shelf.h, hit: w.robinHit() } : null; }) };
  // Talk time
  await page.evaluate(() => { const w = KD.debug.world; w.robin = null; w._ternNext = -1; w._startTalk(); }); await sleep(900);
  await shot(page, `${k}-14-talk`); geo[k + '-talk'] = { dom: await page.evaluate(() => QA.dom()) };
  // session done (gallery of treasures)
  await page.evaluate(() => { const w = KD.debug.world; QA.treasures(); w.level = w.levels.length - 1; w._levelDone(); KD.debug.setSpeed(4); });
  await until(page, () => KD.debug.mode === 'done', null, 30000); await page.evaluate(() => KD.debug.setSpeed(1)); await sleep(1500);
  await shot(page, `${k}-15-done`); geo[k + '-done'] = { dom: await page.evaluate(() => QA.dom()) };
  if (page._errs.length) geo[k + '-errors'] = page._errs.slice(0, 10);
  await ctx.close();
}

async function topics(browser, srv, dev, lang) {
  for (const age of [3, 4, 5, 6, 7]) {
    const { ctx, page } = await open(browser, srv, dev, lang, age, 1, 20 + age);
    for (const [i, t] of AGE_TOPICS[age].entries()) {
      await round(page, t, i, 1);
      const k = `${dev}-${lang}-age${age}-${t}`;
      await shot(page, `${k}`); await G(page, k);
      geo[k].colours = await page.evaluate(() => QA.colours());
      geo[k].bubbleText = geo[k].dom.bubbleText;
    }
    if (page._errs.length) geo[`${dev}-${lang}-age${age}-errors`] = page._errs.slice(0, 10);
    await ctx.close();
  }
}

async function moods(browser, srv, dev) {
  const { ctx, page } = await open(browser, srv, dev, 'en', 4, 1, 9);
  for (const lv of [0, 1, 2, 3]) {
    await round(page, 'colors', lv, 1);
    await sleep(2600);   // weather crossfade 2.5 s
    const k = `${dev}-mood${lv}`;
    await shot(page, k); await G(page, k);
    geo[k].colours = await page.evaluate(() => QA.colours());
    // shapes too (the peeking clue of every gem on this mood)
    await round(page, 'shapes', lv, 1); await sleep(300);
    geo[k + '-shapes'] = { colours: await page.evaluate(() => QA.colours()) };
    await shot(page, k + '-shapes');
  }
  await ctx.close();
}

// frame sequences: tap → whirlwind gusts → reveal → fountain → float to the carpet → oasis growth of a right bucket at 1/4
// speed, clipped around the action (+ a 1x trace for the motion numbers)
async function seq(browser, srv, dev) {
  const { ctx, page } = await open(browser, srv, dev, 'en', 4, 1, 5);
  await round(page, 'colors', 0, 1);
  const aid = await page.evaluate(() => KD.debug.answer().mound);
  const trP = page.evaluate(() => QA.trace(5200));
  await page.evaluate(id => { KD.debug.world._qaId = id; QA.tapMound(id); }, aid);
  geo[`${dev}-trace`] = await trP;
  geo[`${dev}-jets`] = await page.evaluate(() => QA.jets());
  await round(page, 'colors', 0, 1);
  // pick the BACK-row right mound if there is one (shortest jet) → the hard case
  const bid = await page.evaluate(() => KD.debug.answer().mound);
  const box2 = await page.evaluate(id => { const w = KD.debug.world, m = w.moundById(id), v = KD.debug.view(), L = w.layout;
    const x0 = Math.max(0, Math.min(m.x - 200, L.shelf.x)), y0 = Math.max(0, Math.min(L.shelf.y - 20, m.y - 380)), x1 = Math.min(L.W, Math.max(m.x + 200, L.shelf.x + L.shelf.w)), y1 = Math.min(L.H, m.y + 40);
    return { x: v.left + x0 * v.s, y: v.top + y0 * v.s, width: (x1 - x0) * v.s, height: (y1 - y0) * v.s }; }, bid);
  await page.evaluate(id => { KD.debug.setSpeed(0.25); KD.debug.world._qaId = id; QA.tapMound(id); }, bid);
  const frames = [];
  for (let i = 0; i < 60; i++) {
    const b = await page.screenshot({ clip: box2 });
    const st = await page.evaluate(id => { const w = KD.debug.world, m = w.moundById(id); return { t: +w.time.toFixed(2), dig: m ? +m.dig.toFixed(2) : 0, rise: m ? +m.rise.toFixed(2) : 0, fly: w.flying.length, shelf: w.shelfItems.length, jet: m ? +(m.jet || 0).toFixed(2) : 0, oasis: m ? +(m.oasis || 0).toFixed(2) : 0, after: m && m.after }; }, bid);
    frames.push({ b, st, cap: `t ${st.t} dig ${st.dig} rise ${st.rise} jet ${st.jet} fly ${st.fly} oasis ${st.oasis}` });
    if (st.oasis >= 1) break;
    await sleep(200);
  }
  await page.evaluate(() => KD.debug.setSpeed(1));
  // keep ≤ 18 frames, spread over the run
  const pick = frames.length <= 18 ? frames : Array.from({ length: 18 }, (_, i) => frames[Math.round(i * (frames.length - 1) / 17)]);
  await montage(browser, pick, path.join(OUT, `${dev}-seq-whirl-fountain-oasis.png`), 6);
  geo[`${dev}-seqStates`] = frames.map(f => f.st);
  await ctx.close();
}
async function montage(browser, frames, file, cols) {
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const imgs = frames.map(f => ({ src: 'data:image/png;base64,' + f.b.toString('base64'), cap: f.cap || JSON.stringify(f.st) }));
  await p.setContent(`<body style="margin:0;background:#222;font:11px sans-serif;color:#fff"><div id=g style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:3px;width:1600px">${imgs.map(i => `<figure style="margin:0"><img src="${i.src}" style="width:100%"><figcaption>${i.cap}</figcaption></figure>`).join('')}</div></body>`);
  await sleep(300);
  await (await p.$('#g')).screenshot({ path: file, type: 'png' });
  await p.context().close();
}

// fennec pounce frames (crouch → jump → dive → pop out → hop home): finish a round with the bot at 1/3 speed, grab the cheer phase
async function slideSeq(browser, srv, dev, lang = 'en') {
  const { ctx, page } = await open(browser, srv, dev, lang, 4, 1, 5);
  await round(page, 'colors', 0, 1);
  await page.evaluate(() => KD.debug.setBot(true, 1));
  await until(page, () => KD.debug.world.phase === 'cheer', null, 40000);
  await page.evaluate(() => { KD.debug.setBot(false); KD.debug.setSpeed(0.33); });
  const frames = [], gs = [];
  for (let i = 0; i < 40; i++) {
    const g = await page.evaluate(() => (KD.debug.world.phase === 'cheer' ? Object.assign(QA.slideGeom(), { t: +KD.debug.world.phaseTime.toFixed(2) }) : null));
    if (!g) break; gs.push(g);
    frames.push({ b: await page.screenshot(), st: {}, cap: `t ${g.t} ${g.mood} x ${g.slideX} y ${g.jumpY} ovBub ${g.ovPoseBubble} outT ${g.outT} outR ${g.poseOutR}` });
    await sleep(200);
  }
  await page.evaluate(() => KD.debug.setSpeed(1));
  geo[`${dev}-${lang}-slideSeq`] = gs;
  const pk = frames.length <= 12 ? frames : Array.from({ length: 12 }, (_, i) => frames[Math.round(i * (frames.length - 1) / 11)]);
  await montage(browser, pk, path.join(OUT, `${dev}-seq-pounce.png`), dev.endsWith('-p') ? 6 : 4);
  await ctx.close();
}

// chipmunk pop-up + tap, and the robin pass + tap: frame strips at 1/2 speed
async function surp(browser, srv, dev) {
  const { ctx, page } = await open(browser, srv, dev, 'en', 4, 1, 11);
  await round(page, 'shapes', 0, 0);
  await page.evaluate(() => { KD.debug.setSpeed(0.5); const w = KD.debug.world; w.surprise = 'chipmunk'; w._sealTimes = 0; w._sealNext = 0.05; });
  const fr = []; let tapped = false;
  for (let i = 0; i < 26; i++) {
    const st = await page.evaluate(() => { const m = KD.debug.world.chipmunk; return m ? { up: +m.up.toFixed(2), state: m.state, tapped: !!m.tapped } : null; });
    if (!st && fr.length > 3) break;
    if (st) fr.push({ b: await page.screenshot(), st, cap: `chipmunk up ${st.up} ${st.state}${st.tapped ? ' tapped' : ''}` });
    if (st && st.up > 0.95 && !tapped) { tapped = true; await page.evaluate(() => { const w = KD.debug.world, c = w.chipmunkHit(); if (c) { w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); } }); }
    await sleep(160);
  }
  if (fr.length) await montage(browser, fr.filter((f, i) => i % 2 === 0).slice(0, 12), path.join(OUT, `${dev}-seq-chipmunk.png`), dev.endsWith('-p') ? 6 : 4);
  await page.evaluate(() => { const w = KD.debug.world; w.chipmunk = null; w._sealNext = -1; w.surprise = 'robin'; w._ternPasses = 0; w._ternNext = 0.05; });
  const fd = []; tapped = false;
  for (let i = 0; i < 30; i++) {
    const st = await page.evaluate(() => { const w = KD.debug.world, p = w.robin; return p ? { x: Math.round(p.x), y: Math.round(p.y), W: w.layout.W, carpetBottom: Math.round(w.layout.shelf.y + w.layout.shelf.h), carpetTop: Math.round(w.layout.shelf.y) } : null; });
    if (!st && fd.length > 3) break;
    if (st) fd.push({ b: await page.screenshot(), st, cap: `robin x ${st.x} y ${st.y} carpet ${st.carpetTop}-${st.carpetBottom}` });
    if (st && !tapped && Math.abs(st.x - st.W / 2) < 100) { tapped = true; await page.evaluate(() => { const w = KD.debug.world, c = w.robinHit(); if (c) { w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); } }); }
    await sleep(160);
  }
  geo[`${dev}-robinSeq`] = fd.map(f => f.st);
  if (fd.length) await montage(browser, fd.filter((f, i) => i % 2 === 0).slice(0, 12), path.join(OUT, `${dev}-seq-robin.png`), dev.endsWith('-p') ? 6 : 4);
  await page.evaluate(() => KD.debug.setSpeed(1));
  geo[`leftovers-${dev}`] = await page.evaluate(() => QA.leftovers());
  await ctx.close();
}

async function hero(browser, srv) {
  for (const [dev, dpr, lv, lang] of [['ip-p', 3, 3, 'vi'], ['ip-l', 3, 2, 'en'], ['pad-p', 2, 1, 'vi']]) {
    const { ctx, page } = await open(browser, srv, dev, lang, 4, dpr, 7);
    await round(page, lv === 3 ? 'colors' : lv === 2 ? 'animals' : 'shapes', lv, 1); await sleep(2600);
    await shot(page, `hero-${dev}@${dpr}-mood${lv}-${lang}`);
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
      if (PARTS.has('topics') && ['ip-p', 'ip-l', 'pad-p'].includes(dev)) for (const lang of LANGS) { console.log('topics', dev, lang); await topics(browser, srv, dev, lang).catch(e => { console.log('  ERR', e.message.split('\n')[0]); }); }
      if (PARTS.has('moods')) { console.log('moods', dev); await moods(browser, srv, dev).catch(e => console.log('  ERR', e.message.split('\n')[0])); }
      if (PARTS.has('slide')) { console.log('slide', dev); await slideSeq(browser, srv, dev, dev === 'ip-l' || dev === 'se-p' ? 'vi' : 'en').catch(e => console.log('  ERR', e.message.split('\n')[0])); }
      if (PARTS.has('surp') && ['ip-p', 'ip-l'].includes(dev)) { console.log('surp', dev); await surp(browser, srv, dev).catch(e => console.log('  ERR', e.message.split('\n')[0])); }
      if (PARTS.has('seq') && ['ip-p', 'ip-l', 'pad-l'].includes(dev)) { console.log('seq', dev); await seq(browser, srv, dev).catch(e => console.log('  ERR', e.message.split('\n')[0])); }
    }
    if (PARTS.has('hero')) await hero(browser, srv);
  } finally {
    const gf = path.join(OUT, 'geometry.json');
    const prev = fs.existsSync(gf) ? JSON.parse(fs.readFileSync(gf, 'utf8')) : {};
    fs.writeFileSync(gf, JSON.stringify(Object.assign(prev, geo), null, 1));
    await browser.close(); srv.close();
    console.log('done in', Math.round((Date.now() - t0) / 1000), 's ->', OUT);
  }
  // curated copies for the report (KEEP list in tests/visual/keep.txt, one PNG name per line)
  const keepF = path.join(__dirname, 'keep.txt');
  if (fs.existsSync(keepF)) {
    fs.mkdirSync(REP, { recursive: true });
    for (const n of fs.readFileSync(keepF, 'utf8').split('\n').map(s => s.trim()).filter(Boolean)) {
      const f = path.join(OUT, n.endsWith('.png') ? n : n + '.png'); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(REP, path.basename(f)));
    }
  }
})();
