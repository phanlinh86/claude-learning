// Visual QA sweep (Lala's Little Digger): every screen x 4 device shapes (iPhone 393x852@3 / 852x393@3, iPad 820x1180@2 /
// 1180x820@2) x EN/VI with emulated notch insets, every topic per age 3-7, all 4 moods (morning/noon/sunset/night), the
// wooden digger caught mid-animation (drive / bite / dump / lift a find), finds on the bunting, sapling grow, the round-end
// ride (Lala on the roof + wheelie), Talk time, pause, banner, done, chipmunk / robin; in-page geometry + colour numbers.
//   node tests/visual/screens.js      -> tests/out/visual/*.png + geometry.json
//   DEV=ip-p,pad-l  LANGS=en  PART=screens,topics,moods,seq,ride,surp,hero   (subsets)
// Report-only: drives the page through KD.debug / KD.UI, never edits game/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tests', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = {
  'ip-p': { vp: [393, 852], dpr: 3, ins: [47, 0, 34, 0] }, 'ip-l': { vp: [852, 393], dpr: 3, ins: [0, 47, 21, 47] },
  'pad-p': { vp: [820, 1180], dpr: 2, ins: [24, 0, 20, 0] }, 'pad-l': { vp: [1180, 820], dpr: 2, ins: [24, 0, 20, 0] }
};
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'], 5: ['shapes', 'count', 'letters', 'animals'],
  6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const env = (k, d) => (process.env[k] ? process.env[k].split(',') : d);
const DEV_LIST = env('DEV', Object.keys(DEVS)), LANGS = env('LANGS', ['en', 'vi']), PARTS = new Set(env('PART', ['screens', 'topics', 'moods', 'seq', 'ride', 'surp', 'hero']));
const until = (page, fn, arg, t = 30000) => page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const geo = {};

async function open(browser, srv, dev, lang, age, dpr, seed = 5) {
  const d = DEVS[dev];
  const ctx = await browser.newContext({ viewport: { width: d.vp[0], height: d.vp[1] }, deviceScaleFactor: dpr || d.dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page._errs = []; page.on('pageerror', e => page._errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') page._errs.push(m.text()); });
  await page.goto(srv.url + `?mute=1&novoice=1&seed=${seed}&age=${age}&lang=${lang}`);
  await until(page, () => window.KD && KD.debug && KD.debug.mode === 'title');
  await page.addStyleTag({ content: `:root{--sa-t:${d.ins[0]}px!important;--sa-r:${d.ins[1]}px!important;--sa-b:${d.ins[2]}px!important;--sa-l:${d.ins[3]}px!important}` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await sleep(450);
  await page.evaluate(installProbe);
  return { ctx, page };
}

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
  const sample = (x, y, r = 3) => {
    const cv = document.getElementById('game'), g = cv.getContext('2d'), k = cv.width / W().layout.W;
    const px = Math.round(x * k), py = Math.round(y * k), rr = Math.max(1, Math.round(r * k));
    const d = g.getImageData(Math.max(0, px - rr), Math.max(0, py - rr), 2 * rr + 1, 2 * rr + 1).data, rs = [], gs = [], bs = [];
    for (let i = 0; i < d.length; i += 4) { rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
    const med = a => a.sort((p, q) => p - q)[a.length >> 1]; return [med(rs), med(gs), med(bs)];
  };
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  const R = b => (b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : null);
  window.QA = {
    geom() {
      const w = W(), L = w.layout, v = V();
      const B = w.bunHit(), bun = { x: B.x - B.w / 2, y: B.y - B.h / 2, w: B.w, h: B.h };
      const shelf = { x: L.shelf.x, y: L.shelf.y, w: L.shelf.w, h: L.shelf.h };
      const bubble = rectL(document.getElementById('bubble')), hud = rectL(document.getElementById('hud'));
      const ms = (w.mounds || []).map(m => ({ id: m.id, kind: m.thing.kind, v: m.thing.color || m.thing.shape || m.thing.animal || m.thing.text || m.thing.size, x: Math.round(m.x), y: Math.round(m.y), row: m.row, vis: w._moundBox(m), hit: w.moundHit(m.id), state: m.state, size: Math.round(m.size) }));
      const issues = [];
      for (const m of ms) {
        if (ov(m.vis, bun) > 0) issues.push(`mound ${m.id} overlaps Lala box ${Math.round(ov(m.vis, bun))} px²`);
        if (ov(m.vis, shelf) > 0) issues.push(`mound ${m.id} overlaps bunting box`);
        if (bubble && ov(m.vis, bubble) > 0) issues.push(`mound ${m.id} overlaps bubble`);
        const hb = { x: m.hit.x - m.hit.r, y: m.hit.y - m.hit.r, w: 2 * m.hit.r, h: 2 * m.hit.r };
        if (hud && ov(hb, hud) > 0) issues.push(`mound ${m.id} hit overlaps HUD`);
        if (m.vis.x < L.ins.left || m.vis.x + m.vis.w > L.W - L.ins.right) issues.push(`mound ${m.id} outside safe x`);
      }
      for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) { const a = ms[i], b = ms[j], o = ov(a.vis, b.vis); if (o > 0.08 * a.vis.w * a.vis.h) issues.push(`mounds ${a.id}/${b.id} overlap ${Math.round(100 * o / (a.vis.w * a.vis.h))}%`); }
      if (bubble && ov(bubble, shelf) > 0) issues.push('bubble overlaps bunting');
      if (bubble && hud && ov(bubble, hud) > 0) issues.push('bubble overlaps HUD');
      if (ov(bun, shelf) > 0) issues.push('Lala overlaps bunting');
      if (bubble && ov(bun, bubble) > 0) issues.push('Lala overlaps bubble');
      // the resting digger vs buried clues
      const dbody = w._diggerBodyBox(), dbox = w.diggerBox();
      for (const m of w.mounds || []) if (m.state === 'buried') { const cb = w._clueBox(m), o = ov(dbody, cb); if (o > 0) issues.push(`digger body covers clue of mound ${m.id} ${Math.round(100 * o / (cb.w * cb.h))}%`); }
      if (bubble && ov(dbox, bubble) > 0) issues.push('digger box overlaps bubble');
      if (hud && ov(dbox, hud) > 0) issues.push('digger box overlaps HUD');
      if (ov(dbox, bun) > 0) issues.push(`digger box overlaps Lala ${Math.round(ov(dbox, bun))} px²`);
      return { W: L.W, H: L.H, s: +v.s.toFixed(3), ins: L.ins, portrait: L.portrait, item: L.item, groundY: L.groundY, bun: R(bun), shelf: R(shelf), bubble: R(bubble), hud: R(hud),
        digger: R(dbox), diggerBody: R(dbody), diggerSize: Math.round(L.diggerSize), mounds: ms.map(m => Object.assign({}, m, { vis: R(m.vis) })), issues };
    },
    colours() {
      const w = W(), out = [];
      for (const m of w.mounds || []) {
        if (m.state !== 'buried') continue;
        const vt = m.thingY - m.size;
        const sand = sample(m.x + m.w * 0.3, m.y - m.h0 * 0.35, 3);
        let t = sample(m.x, (vt + m.clipY) / 2, 2), best = -1;
        for (const fx of [0, -0.2, 0.2]) for (let fy = 0.08; fy < 0.95; fy += 0.08) { const c = sample(m.x + fx * m.size, vt + (m.clipY - vt) * fy, 1), d = dE(c, sand); if (d > best) { best = d; t = c; } }
        const sky = sample(m.x, vt - 18, 3);
        out.push({ id: m.id, kind: m.thing.kind, v: m.thing.color || m.thing.shape || m.thing.animal || m.thing.text, thing: hex(t), sand: hex(sand), behind: hex(sky),
          crSand: +cr(t, sand).toFixed(2), dESand: Math.round(dE(t, sand)), dEBehind: Math.round(dE(t, sky)), peekPx: Math.round(m.clipY - vt) });
      }
      const pair = [];
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) pair.push({ a: out[i].v, b: out[j].v, dE: Math.round(dE(hex2(out[i].thing), hex2(out[j].thing))) });
      // Lala's fur / bandana and the digger body vs answers
      const B = w.layout.bun, lala = sample(B.x, B.y - B.h * 0.6, 2);
      return { mood: KD.debug.weather.ambient.mood, things: out, pairs: pair, lala: hex(lala) };
    },
    dom() {
      const vw = innerWidth, vh = innerHeight, cs = getComputedStyle(document.getElementById('safeProbe')), iss = [];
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
      const bt = document.getElementById('bubbleText');
      return { issues: iss, safe: S, bubbleFont: bt && !document.getElementById('bubble').classList.contains('hidden') ? parseFloat(getComputedStyle(bt).fontSize) : null, bubbleText: bt ? bt.textContent : '' };
    },
    tapMound(id) { const w = W(), p = w.moundTap(id); w.pointerDown(p.x, p.y); w.pointerUp(p.x, p.y); },
    wrongId() { const w = W(), s = w.stepInfo, t = s ? s.targets : []; const m = (w.mounds || []).find(q => q.state === 'buried' && !t.includes(q.id)); return m ? m.id : null; },
    fillShelf() {
      const w = W(), L = w.layout, T = [{ kind: 'mug', color: 'red' }, { kind: 'badge', shape: 'star', color: 'blue' }, { kind: 'toy', animal: 'deer' }, { kind: 'cone' },
        { kind: 'sign', text: 'B' }, { kind: 'badge', shape: 'heart', color: 'pink' }, { kind: 'toy', animal: 'raccoon' }, { kind: 'mug', color: 'yellow' },
        { kind: 'badge', shape: 'rect', color: 'orange' }, { kind: 'toy', animal: 'owl' }, { kind: 'sign', text: '12' }, { kind: 'mug', color: 'purple' }];
      w.shelfItems = T.slice(0, L.shelf.slots.length).map((thing, k) => { const sl = L.shelf.slots[k]; return { id: 900 + k, thing, slot: k, x: sl.x, y: sl.y, _px: sl.x, _py: sl.y, s: L.shelf.size, _ps: L.shelf.size, sx: 1, sy: 1, q: 0, qv: 0, dy: 0, dyv: 0, bounce: 0, leave: 0, leaving: false, alpha: 1, _bT: -1 }; });
      w.aurora.n = w.shelfItems.length;
      return { slots: L.shelf.slots.length, size: L.shelf.size };
    },
    treasures() {
      const w = W(); const T = [{ kind: 'mug', color: 'red' }, { kind: 'badge', shape: 'star', color: 'yellow' }, { kind: 'toy', animal: 'bear' }, { kind: 'cone' }, { kind: 'mug', color: 'blue' },
        { kind: 'sign', text: 'A' }, { kind: 'toy', animal: 'owl' }, { kind: 'badge', shape: 'heart', color: 'pink' }, { kind: 'mug', color: 'green' }, { kind: 'toy', animal: 'hedgehog' }, { kind: 'cone' }, { kind: 'sign', text: '7' }];
      w.treasures = T.map(thing => ({ thing, level: 3, round: 1 }));
    },
    // digger state + geometry now: phase, arm, the dug mound's clue vs the digger body, find-in-bucket offset
    dstate(id) {
      const w = W(), d = w.digger, m = id != null ? w.moundById(id) : null, A = KD.World.diggerArm(d, w.cfg), D = w.dig;
      const body = w._diggerBodyBox(), out = { st: d.state, ph: D ? D.phase : null, sc: D ? D.scoops : null, curl: +d.curl.toFixed(2), load: +d.load.toFixed(2), wheelie: +(d.wheelie || 0).toFixed(2),
        tilt: +d.tilt.toFixed(3), sand: w.sand.length, x: Math.round(d.x), y: Math.round(d.y), face: d.face, body: R(body), box: R(w.diggerBox()) };
      if (m) {
        const cb = w._clueBox(m), o = ov(body, cb);
        out.m = { state: m.state, dig: +m.dig.toFixed(2), after: m.after || null, jet: +(m.jet || 0).toFixed(2), oasis: +(m.oasis || 0).toFixed(2), clue: R(cb), bodyOnClue: cb.w * cb.h ? Math.round(100 * o / (cb.w * cb.h)) : 0 };
        if (m.after === 'lift' && m.jet > 0) {   // where the find sits vs the bucket cup
          const cup = { x: d.x + A.cup.x, y: d.y + A.cup.y }, tip = { x: d.x + A.tip.x, y: d.y + A.tip.y };
          out.m.find = { x: Math.round(m.thingX), y: Math.round(m.thingY), size: Math.round(m.size) }; out.m.cup = { x: Math.round(cup.x), y: Math.round(cup.y) }; out.m.tip = { x: Math.round(tip.x), y: Math.round(tip.y) };
          out.m.findVsCup = { dx: Math.round(m.thingX - cup.x), dy: Math.round(m.thingY - cup.y), dxRel: +((m.thingX - cup.x) / m.size).toFixed(2), dyRel: +((m.thingY - cup.y) / m.size).toFixed(2) };
          const S = w.layout.shelf; out.m.findTopVsBunting = Math.round(m.thingY - m.size - (S.y + S.h));
        }
        // other buried clues covered by the digger body
        out.others = (w.mounds || []).filter(q => q !== m && q.state === 'buried').map(q => { const c = w._clueBox(q), oo = ov(body, c); return oo > 0 ? { id: q.id, pct: Math.round(100 * oo / (c.w * c.h)) } : null; }).filter(Boolean);
        const ans = w.answer && w.answer(); if (ans && ans.mound != null && ans.mound !== id) { const am = w.moundById(ans.mound); if (am) { const c = w._clueBox(am); out.askedCover = Math.round(100 * ov(w.diggerBox(), c) / (c.w * c.h)); } }
      }
      return out;
    },
    // Lala vs the seat during the party (world seat vs DigArt seat with the same digger)
    ride() {
      const w = W(), d = w.digger, b = w.bun, B = w.layout.bun, Pt = w._party;
      const feet = { x: B.x + b.slideX, y: B.y - b.jumpY }, sw = w._seatAbs();
      let sa = null; try { const a = KD.DigArt.diggerArm({ size: d.size, face: d.face, tilt: d.tilt, bounce: d.bounce, wheel: d.wheel, reachX: d.reachX, reachY: d.reachY, curl: d.curl, load: d.load, wheelie: d.wheelie }); sa = { x: d.x + a.seat.x, y: d.y + a.seat.y }; } catch (e) {}
      const bubble = rectL(document.getElementById('bubble')), hud = rectL(document.getElementById('hud')), pb = w.pounceBox ? w.pounceBox() : null;
      return { ph: Pt ? Pt.ph : null, mood: b.mood, feet: { x: Math.round(feet.x), y: Math.round(feet.y) }, seatW: { x: Math.round(sw.x), y: Math.round(sw.y) }, seatArt: sa && { x: Math.round(sa.x), y: Math.round(sa.y) },
        wheelie: +(d.wheelie || 0).toFixed(2), dstate: d.state, Bh: Math.round(B.h), pose: R(pb), ovBubble: Math.round(ov(pb, bubble)), ovHud: Math.round(ov(pb, hud)), poseTop: pb ? Math.round(pb.y) : null, insTop: w.layout.ins.top };
    },
    bunting() {
      const w = W(), L = w.layout, S = L.shelf, bubble = rectL(document.getElementById('bubble')), hud = rectL(document.getElementById('hud'));
      const items = w.shelfItems.map(q => ({ slot: q.slot, x: Math.round(q.x), y: Math.round(q.y), s: Math.round(q.s), box: { x: q.x - q.s / 2, y: q.y, w: q.s, h: q.s } }));
      return { shelf: R(S), slots: S.slots.map(s => [Math.round(s.x), Math.round(s.y)]), size: S.size, ins: L.ins, W: L.W,
        hud: R(hud), bubble: R(bubble), ovHud: items.filter(i => ov(i.box, hud) > 0).map(i => i.slot), ovBubble: items.filter(i => ov(i.box, bubble) > 0).map(i => i.slot),
        outR: items.filter(i => i.box.x + i.box.w > L.W - L.ins.right).map(i => i.slot), outL: items.filter(i => i.box.x < L.ins.left).map(i => i.slot) };
    }
  };
}

async function shot(page, name, opt = {}) { await page.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opt)); }
async function round(page, topic, level = 0, roundIdx = 1) {
  await page.evaluate(([t, l]) => { const w = KD.debug.world; if (KD.debug.mode !== 'play') KD.debug.startGame(); w.levels[l] = t; w.startLevel(l); KD.debug.setSpeed(8); }, [topic, level]);
  for (let k = 0; k < roundIdx; k++) {
    await until(page, () => KD.debug.world.state === 'round' && KD.debug.world.phase === 'dig' && KD.debug.answer(), null, 40000);
    await page.evaluate(() => KD.debug.setBot(true, 1));
    const r0 = await page.evaluate(() => KD.debug.world.round);
    await until(page, r => KD.debug.world.round > r || KD.debug.world.state === 'talk', r0, 60000);
    await page.evaluate(() => KD.debug.setBot(false));
  }
  await until(page, () => KD.debug.world.state === 'round' && KD.debug.world.phase === 'dig' && KD.debug.answer() && !KD.debug.world.digger._drive, null, 40000);
  await page.evaluate(() => { KD.debug.setSpeed(1); const w = KD.debug.world; w.chipmunk = null; w.robin = null; w._sealNext = -1; w._ternNext = -1; });
  await sleep(500);
}
const G = (page, key) => page.evaluate(() => ({ geom: QA.geom(), dom: QA.dom() })).then(r => { geo[key] = r; return r; });

// tap the right mound at slow speed and grab drive / bite / dump / lift frames (+ geometry) → named shots
async function digCapture(page, k, id, speed = 0.2) {
  await page.evaluate(([i, s]) => { KD.debug.setSpeed(s); QA.tapMound(i); }, [id, speed]);
  const want = { drive: st => st.st === 'drive' && st.ph === 'drive', bite: st => st.ph === 'scoop' && st.load > 0.6 && st.curl < 0.7,
    dump: st => st.ph === 'scoop' && st.sand > 2 && st.load < 0.2 && st.curl < 0.4, lift: st => st.m && st.m.after === 'lift' && st.m.jet > 0.95,
    liftmid: st => st.m && st.m.after === 'lift' && st.m.jet > 0.3 && st.m.jet < 0.8 };
  const got = {}, log = [];
  for (let i = 0; i < 400 && Object.keys(got).length < Object.keys(want).length; i++) {
    const st = await page.evaluate(i2 => QA.dstate(i2), id); log.push(st);
    for (const n in want) if (!got[n] && want[n](st)) { got[n] = st; await shot(page, `${k}-dig-${n}`); }
    if (st.m && (st.m.after === 'down' || st.m.after === 'oasis')) break;
    await sleep(25);
  }
  geo[k + '-digger'] = { got, maxBodyOnClue: Math.max(0, ...log.filter(s => s.m).map(s => s.m.bodyOnClue)), maxAskedCover: Math.max(0, ...log.map(s => s.askedCover || 0)),
    othersCovered: [...new Set(log.flatMap(s => (s.others || []).map(o => o.id + ':' + o.pct)))].slice(0, 12), lift: log.filter(s => s.m && s.m.findVsCup).map(s => ({ jet: s.m.jet, ...s.m.findVsCup, top: s.m.findTopVsBunting })) };
  await page.evaluate(() => KD.debug.setSpeed(1));
}

async function screens(browser, srv, dev, lang) {
  const { ctx, page } = await open(browser, srv, dev, lang, 4);
  const k = `${dev}-${lang}`;
  await sleep(700); await shot(page, `${k}-01-title`); geo[k + '-title'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => { KD.UI.refreshSettings && KD.UI.refreshSettings(); KD.UI.only('scrSettings'); }); await sleep(400);
  await shot(page, `${k}-02-settings`); geo[k + '-settings'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => KD.UI.only('scrTitle'));
  await page.evaluate(() => { KD.debug.startGame(); KD.debug.world.levels[0] = 'colors'; KD.debug.world.startLevel(0); }); await sleep(900);
  await shot(page, `${k}-03-banner`);
  await round(page, 'colors', 0, 1);
  await shot(page, `${k}-04-round`); await G(page, k + '-round');
  geo[k + '-round'].colours = await page.evaluate(() => QA.colours());
  await page.evaluate(() => document.getElementById('btnPause').click()); await sleep(400);
  await shot(page, `${k}-05-pause`); geo[k + '-pause'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => document.getElementById('btnResume').click()); await sleep(300);
  const wid = await page.evaluate(() => QA.wrongId());
  if (wid != null) {
    await page.evaluate(id => QA.tapMound(id), wid);
    await until(page, id => { const m = KD.debug.world.mounds.find(q => q.id === id); return m && m.dim > 0.3; }, wid, 15000).catch(() => {}); await sleep(300);
    await shot(page, `${k}-06-wrongdim`); await G(page, k + '-wrong');
  }
  await page.evaluate(() => { const w = KD.debug.world; w._hintCool = 0; w.hint(); }); await sleep(700);
  await shot(page, `${k}-07-hint`);
  await until(page, () => !KD.debug.world.dig && !KD.debug.world.digger._drive, null, 10000).catch(() => {});
  const aid = await page.evaluate(() => KD.debug.answer().mound);
  await digCapture(page, k, aid, 0.25);
  await until(page, () => KD.debug.world.flying.length > 0, null, 15000).catch(() => {}); await sleep(380);
  await shot(page, `${k}-08-float`);
  await until(page, id => { const m = KD.debug.world.moundById(id); return m && m.oasis >= 0.55; }, aid, 15000).catch(() => {});
  await shot(page, `${k}-09-growmid`);
  await until(page, id => { const m = KD.debug.world.moundById(id); return m && m.oasis >= 1; }, aid, 15000).catch(() => {});
  await sleep(200); await shot(page, `${k}-09b-grow`);
  await until(page, () => KD.debug.world.shelfItems.length > 0, null, 15000).catch(() => {});
  geo[k + '-fillinfo'] = await page.evaluate(() => QA.fillShelf()); await sleep(250);
  await shot(page, `${k}-10-fullbunting`); geo[k + '-bunting'] = await page.evaluate(() => QA.bunting()); await G(page, k + '-fullbunting');
  // round-end ride
  await page.evaluate(() => KD.debug.setBot(true, 1));
  await until(page, () => KD.debug.world.phase === 'cheer', null, 40000).catch(() => {});
  await page.evaluate(() => { KD.debug.setBot(false); KD.debug.setSpeed(0.35); });
  const rs = []; const done = {};
  for (let i = 0; i < 200; i++) {
    const g = await page.evaluate(() => (KD.debug.world.phase === 'cheer' ? QA.ride() : null)); if (!g) break; rs.push(g);
    if (!done.hop && g.ph === 'on') { done.hop = 1; await sleep(120); await shot(page, `${k}-11-hop`); }
    if (!done.sit && g.ph === 'ride' && g.wheelie < 0.2) { done.sit = 1; await shot(page, `${k}-11b-sit`); }
    if (!done.wh && g.ph === 'ride' && g.wheelie > 0.9) { done.wh = 1; await shot(page, `${k}-11c-wheelie`); }
    if (g.ph === 'done' || g.ph === 'off' && done.wh) break;
    await sleep(30);
  }
  await page.evaluate(() => KD.debug.setSpeed(1));
  geo[k + '-ride'] = rs.filter(r => r.ph === 'ride').map(r => ({ w: r.wheelie, dx: r.feet.x - (r.seatArt || r.seatW).x, dy: r.feet.y - (r.seatArt || r.seatW).y, dW: [r.seatW.x - (r.seatArt || r.seatW).x, r.seatW.y - (r.seatArt || r.seatW).y], ovB: r.ovBubble, ovH: r.ovHud, top: r.poseTop }));
  // surprises
  await round(page, 'shapes', 0, 0);
  await page.evaluate(() => { const w = KD.debug.world; w.surprise = 'chipmunk'; w._sealTimes = 0; w._sealNext = 0.05; });
  await until(page, () => KD.debug.world.chipmunk && KD.debug.world.chipmunk.up > 0.95, null, 15000).catch(() => {});
  await shot(page, `${k}-12-chipmunk`);
  await page.evaluate(() => { const w = KD.debug.world; w.chipmunk = null; w._sealNext = -1; w.surprise = 'robin'; w._ternPasses = 0; w._ternNext = 0.05; });
  await until(page, () => { const p = KD.debug.world.robin; return p && Math.abs(p.x - KD.debug.world.layout.W / 2) < 120; }, null, 20000).catch(() => {});
  await shot(page, `${k}-13-robin`);
  await page.evaluate(() => { const w = KD.debug.world; w.robin = null; w._ternNext = -1; w._startTalk(); }); await sleep(900);
  await shot(page, `${k}-14-talk`); geo[k + '-talk'] = { dom: await page.evaluate(() => QA.dom()) };
  await page.evaluate(() => { const w = KD.debug.world; QA.treasures(); w.level = w.levels.length - 1; w._levelDone(); KD.debug.setSpeed(4); });
  await until(page, () => KD.debug.mode === 'done', null, 30000).catch(() => {}); await page.evaluate(() => KD.debug.setSpeed(1)); await sleep(1500);
  await shot(page, `${k}-15-done`); geo[k + '-done'] = { dom: await page.evaluate(() => QA.dom()) };
  if (page._errs.length) geo[k + '-errors'] = page._errs.slice(0, 10);
  await ctx.close();
}

async function topics(browser, srv, dev, lang) {
  for (const age of [3, 4, 5, 6, 7]) {
    const { ctx, page } = await open(browser, srv, dev, lang, age, 1, 20 + age);
    for (const [i, t] of AGE_TOPICS[age].entries()) {
      try {
        await round(page, t, i, 1);
        const k = `${dev}-${lang}-age${age}-${t}`;
        await shot(page, k); await G(page, k);
        geo[k].colours = await page.evaluate(() => QA.colours());
      } catch (e) { geo[`${dev}-${lang}-age${age}-${t}-err`] = e.message.split('\n')[0]; }
    }
    if (page._errs.length) geo[`${dev}-${lang}-age${age}-errors`] = page._errs.slice(0, 10);
    await ctx.close();
  }
}

async function moods(browser, srv, dev) {
  for (const age of [4, 5]) {
    const { ctx, page } = await open(browser, srv, dev, 'en', age, 1, 9 + age);
    for (const lv of [0, 1, 2, 3]) {
      await round(page, 'colors', lv, 1); await sleep(2700);
      const k = `${dev}-age${age}-mood${lv}`;
      await shot(page, k); await G(page, k);
      geo[k].colours = await page.evaluate(() => QA.colours());
      await round(page, 'shapes', lv, 1); await sleep(300);
      geo[k + '-shapes'] = { colours: await page.evaluate(() => QA.colours()) };
      await shot(page, k + '-shapes');
      if (age === 4) { geo[k + '-fill'] = await page.evaluate(() => QA.fillShelf()); await sleep(200); await shot(page, k + '-bunting'); geo[k + '-bunting'] = await page.evaluate(() => QA.bunting()); }
    }
    await ctx.close();
  }
}

async function montage(browser, frames, file, cols) {
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  await p.setContent(`<body style="margin:0;background:#222;font:12px sans-serif;color:#fff"><div id=g style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:3px;width:1600px">${frames.map(f => `<figure style="margin:0"><img src="data:image/png;base64,${f.b.toString('base64')}" style="width:100%"><figcaption>${f.cap}</figcaption></figure>`).join('')}</div></body>`);
  await sleep(300); await (await p.$('#g')).screenshot({ path: file, type: 'png' }); await p.context().close();
}

// digger frames at 1/4 speed, clipped round the action, every ~0.07 s game time; plus mood variants
async function seq(browser, srv, dev) {
  const { ctx, page } = await open(browser, srv, dev, 'en', 4, 1, 5);
  for (const lv of [0, 3]) {
    await round(page, 'colors', lv, 1); if (lv) await sleep(2700);
    const id = await page.evaluate(() => KD.debug.answer().mound);
    const clip = await page.evaluate(i => { const w = KD.debug.world, m = w.moundById(i), v = KD.debug.view(), L = w.layout, d = w.digger.size;
      const x0 = Math.max(0, m.x - 2.6 * d), x1 = Math.min(L.W, m.x + 2.6 * d), y0 = Math.max(0, L.shelf.y), y1 = Math.min(L.H, m.y + 30);
      return { x: v.left + x0 * v.s, y: v.top + y0 * v.s, width: (x1 - x0) * v.s, height: (y1 - y0) * v.s }; }, id);
    await page.evaluate(i => { KD.debug.setSpeed(0.25); QA.tapMound(i); }, id);
    const fr = [];
    for (let i = 0; i < 120; i++) {
      const st = await page.evaluate(i2 => QA.dstate(i2), id);
      fr.push({ b: await page.screenshot({ clip }), cap: `${st.st}/${st.ph || '-'} sc${st.sc} curl ${st.curl} load ${st.load} ${st.m ? st.m.after || st.m.state : ''} jet ${st.m ? st.m.jet : ''} onClue ${st.m ? st.m.bodyOnClue : ''}%` });
      if (st.m && st.m.after === 'oasis' && st.m.oasis > 0.9) break;
      await sleep(70);
    }
    await page.evaluate(() => KD.debug.setSpeed(1));
    const pick = fr.length <= 24 ? fr : Array.from({ length: 24 }, (_, i) => fr[Math.round(i * (fr.length - 1) / 23)]);
    await montage(browser, pick, path.join(OUT, `${dev}-seq-digger-mood${lv}.png`), 6);
  }
  await ctx.close();
}

async function rideSeq(browser, srv, dev, lang) {
  const { ctx, page } = await open(browser, srv, dev, lang, 4, 2, 5);
  await round(page, 'colors', 0, 1);
  await page.evaluate(() => KD.debug.setBot(true, 1));
  await until(page, () => KD.debug.world.phase === 'cheer', null, 40000);
  await page.evaluate(() => { KD.debug.setBot(false); KD.debug.setSpeed(0.3); });
  const fr = [], gs = [];
  const clip = await page.evaluate(() => { const w = KD.debug.world, L = w.layout, v = KD.debug.view(), B = L.bun, H = L.digHome, s = L.diggerSize;
    const x0 = Math.max(0, B.x - B.h), x1 = Math.min(L.W, H.x + 2 * s), y0 = Math.max(0, B.y - 2.6 * B.h), y1 = Math.min(L.H, B.y + 20);
    return { x: v.left + x0 * v.s, y: v.top + y0 * v.s, width: (x1 - x0) * v.s, height: (y1 - y0) * v.s }; });
  for (let i = 0; i < 80; i++) {
    const g = await page.evaluate(() => (KD.debug.world.phase === 'cheer' ? QA.ride() : null)); if (!g) break; gs.push(g);
    const sa = g.seatArt || g.seatW;
    fr.push({ b: await page.screenshot({ clip }), cap: `${g.ph} ${g.mood} wheelie ${g.wheelie} feet-seat ${g.feet.x - sa.x},${g.feet.y - sa.y}` });
    if (g.ph === 'done') break;
    await sleep(110);
  }
  await page.evaluate(() => KD.debug.setSpeed(1));
  geo[`${dev}-${lang}-rideSeq`] = gs;
  const pk = fr.length <= 18 ? fr : Array.from({ length: 18 }, (_, i) => fr[Math.round(i * (fr.length - 1) / 17)]);
  await montage(browser, pk, path.join(OUT, `${dev}-seq-ride.png`), 6);
  await ctx.close();
}

async function surp(browser, srv, dev) {
  const { ctx, page } = await open(browser, srv, dev, 'en', 4, 1, 11);
  for (const lv of [0, 3]) {
    await round(page, 'shapes', lv, 0); if (lv) await sleep(2700);
    await page.evaluate(() => { KD.debug.setSpeed(0.5); const w = KD.debug.world; w.surprise = 'chipmunk'; w._sealTimes = 0; w._sealNext = 0.05; });
    const fr = []; let tapped = false;
    for (let i = 0; i < 26; i++) {
      const st = await page.evaluate(() => { const m = KD.debug.world.chipmunk; return m ? { up: +m.up.toFixed(2), state: m.state, tapped: !!m.tapped } : null; });
      if (!st && fr.length > 3) break;
      if (st) fr.push({ b: await page.screenshot(), cap: `chipmunk up ${st.up} ${st.state}${st.tapped ? ' tapped' : ''}` });
      if (st && st.up > 0.95 && !tapped) { tapped = true; await page.evaluate(() => { const w = KD.debug.world, c = w.chipmunkHit(); if (c) { w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); } }); }
      await sleep(160);
    }
    if (fr.length) await montage(browser, fr.filter((f, i) => i % 2 === 0).slice(0, 12), path.join(OUT, `${dev}-seq-chipmunk-mood${lv}.png`), dev.endsWith('-p') ? 6 : 4);
    await page.evaluate(() => { const w = KD.debug.world; w.chipmunk = null; w._sealNext = -1; w.surprise = 'robin'; w._ternPasses = 0; w._ternNext = 0.05; });
    const fd = []; tapped = false;
    for (let i = 0; i < 30; i++) {
      const st = await page.evaluate(() => { const w = KD.debug.world, p = w.robin; return p ? { x: Math.round(p.x), y: Math.round(p.y), W: w.layout.W } : null; });
      if (!st && fd.length > 3) break;
      if (st) fd.push({ b: await page.screenshot(), cap: `robin x ${st.x} y ${st.y}` });
      if (st && !tapped && Math.abs(st.x - st.W / 2) < 100) { tapped = true; await page.evaluate(() => { const w = KD.debug.world, c = w.robinHit(); if (c) { w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); } }); }
      await sleep(160);
    }
    if (fd.length) await montage(browser, fd.filter((f, i) => i % 2 === 0).slice(0, 12), path.join(OUT, `${dev}-seq-robin-mood${lv}.png`), dev.endsWith('-p') ? 6 : 4);
    await page.evaluate(() => { KD.debug.setSpeed(1); const w = KD.debug.world; w.robin = null; w._ternNext = -1; });
  }
  await ctx.close();
}

async function hero(browser, srv) {
  for (const [dev, lv, lang] of [['ip-p', 3, 'vi'], ['ip-l', 2, 'en'], ['pad-p', 1, 'vi'], ['pad-l', 0, 'en']]) {
    const { ctx, page } = await open(browser, srv, dev, lang, 4, null, 7);
    await round(page, lv === 3 ? 'colors' : lv === 2 ? 'animals' : 'shapes', lv, 1); await sleep(2700);
    await shot(page, `hero-${dev}-mood${lv}-${lang}`);
    await ctx.close();
  }
}

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const t0 = Date.now();
  const tryP = async (name, f) => { console.log(name); try { await f(); } catch (e) { console.log('  ERR', e.message.split('\n')[0]); geo[name + '-fatal'] = e.message.split('\n')[0]; } };
  try {
    for (const dev of DEV_LIST) {
      if (PARTS.has('screens')) for (const lang of LANGS) await tryP(`screens ${dev} ${lang}`, () => screens(browser, srv, dev, lang));
      if (PARTS.has('topics') && ['ip-p', 'ip-l', 'pad-p'].includes(dev)) for (const lang of LANGS) await tryP(`topics ${dev} ${lang}`, () => topics(browser, srv, dev, lang));
      if (PARTS.has('moods')) await tryP(`moods ${dev}`, () => moods(browser, srv, dev));
      if (PARTS.has('ride')) await tryP(`ride ${dev}`, () => rideSeq(browser, srv, dev, dev === 'ip-l' ? 'vi' : 'en'));
      if (PARTS.has('surp') && ['ip-p', 'ip-l'].includes(dev)) await tryP(`surp ${dev}`, () => surp(browser, srv, dev));
      if (PARTS.has('seq') && ['ip-p', 'ip-l', 'pad-l'].includes(dev)) await tryP(`seq ${dev}`, () => seq(browser, srv, dev));
    }
    if (PARTS.has('hero')) await tryP('hero', () => hero(browser, srv));
  } finally {
    const gf = path.join(OUT, process.env.GEO || 'geometry.json');
    const prev = fs.existsSync(gf) ? JSON.parse(fs.readFileSync(gf, 'utf8')) : {};
    fs.writeFileSync(gf, JSON.stringify(Object.assign(prev, geo), null, 1));
    await browser.close(); srv.close();
    console.log('done in', Math.round((Date.now() - t0) / 1000), 's ->', OUT);
  }
})();
