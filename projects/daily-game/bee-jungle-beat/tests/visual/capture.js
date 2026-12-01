// Visual QA capture for Zuzu's Treehouse Beat (coins tossed in gravity arcs onto three leaf drums).
// Run: node tests/visual/capture.js [section ...]
//   sections: screens floors trans count arcs hit miss zuzu bongo over read cvd custom   (default: all)
// Output: tests/out/visual/*.png (contact sheets) + tests/out/visual/metrics.json.
// The game clock is frozen (G.speed = 0) and advanced by hand (Game.step + Renderer.update), so frames are exact.
// deviceScaleFactor 1 everywhere (review size). Never runs `playwright install`: uses the chromium on the machine.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const SIZES = {
  d960: { viewport: { width: 960, height: 540 } },
  d1280: { viewport: { width: 1280, height: 720 } },
  phoneL: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  phoneP: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
};
const FLOORS = ['roots', 'vines', 'rain', 'moon'];
const want = process.argv.slice(2);
const on = s => !want.length || want.includes(s);
const MF = OUT + '/metrics.json';
const metrics = fs.existsSync(MF) ? JSON.parse(fs.readFileSync(MF, 'utf8')) : {};
const errors = [];

let browser, sheetPage;
async function open(size, query) {
  const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, SIZES[size]));
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(size + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errors.push(size + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (query ? '&' + query : ''));
  await p.waitForFunction(() => window.JB && JB.Game && JB.Game.mode === 'title', null, { timeout: 20000 });
  await p.waitForTimeout(700);
  return p;
}
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function adv(p, sec) {
  await p.evaluate(sec => {
    const G = JB.Game; let t = 0; const st = 1 / 120;
    while (t < sec - 1e-9) { const h = Math.min(st, sec - t); if (G.mode !== 'paused') { G.step(h); G.renderer.update(h); } t += h; }
  }, sec);
  await raf(p);
}
async function advUntil(p, pred, maxSec = 90) {
  const ok = await p.evaluate(([pred, maxSec]) => {
    const G = JB.Game, f = new Function('w', 'G', 'R', 'return (' + pred + ')'); let t = 0; const st = 1 / 120;
    while (t < maxSec) { if (f(G.world, G, G.renderer)) return true; G.step(st); G.renderer.update(st); t += st; }
    return false;
  }, [pred, maxSec]);
  await raf(p);
  if (!ok) console.warn('advUntil timed out:', pred);
  return ok;
}
async function shot(p, name, clip) { const file = OUT + '/' + name + '.png'; await p.screenshot({ path: file, clip: clip || undefined }); return file; }
/* logical canvas rect → CSS clip */
async function clipOf(p, lx, ly, lw, lh) {
  return p.evaluate(([lx, ly, lw, lh]) => {
    const R = JB.Game.renderer, r = R.canvas.getBoundingClientRect(), k = r.width / R.VW;
    const x = Math.max(0, r.left + lx * k), y = Math.max(0, r.top + ly * k);
    return { x, y, width: Math.max(4, Math.min(innerWidth - x, lw * k)), height: Math.max(4, Math.min(innerHeight - y, lh * k)) };
  }, [lx, ly, lw, lh]);
}
const lay = p => p.evaluate(() => { const L = JB.Game.renderer.layout; return { VW: L.VW, VH: L.VH, top: L.top, deck: L.deck, box: L.box, pads: L.pads, padW: L.padW, zs: L.zs, gs: L.gs, bongo: L.bongo, win: L.win, launch: L.launch }; });

async function sheet(files, labels, out, cols, cellW) {
  const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const data = await sheetPage.evaluate(async ([imgs, labels, cols, cellW]) => {
    const els = await Promise.all(imgs.map(src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; })));
    const cw = cellW, ch = Math.round(cw * els[0].height / els[0].width), lh = 20;
    const rows = Math.ceil(els.length / cols);
    const c = document.createElement('canvas'); c.width = cols * (cw + 6) + 6; c.height = rows * (ch + lh + 6) + 6;
    const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    els.forEach((im, i) => {
      const x = 6 + (i % cols) * (cw + 6), y = 6 + Math.floor(i / cols) * (ch + lh + 6);
      const k = Math.min(cw / im.width, ch / im.height), dw = im.width * k, dh = im.height * k;
      g.drawImage(im, x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);   // contain-fit: never distort a frame
      g.fillStyle = '#fff'; g.font = '12px monospace'; g.fillText(labels[i] || '', x + 4, y + ch + 15);
    });
    return c.toDataURL('image/png');
  }, [imgs, labels, cols, cellW]);
  const file = OUT + '/' + out + '.png';
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  files.forEach(f => { if (path.basename(f).startsWith('_f_')) fs.unlinkSync(f); });
  return file;
}

/* start a fresh, frozen run on floor `level` */
async function startRun(p, opts = {}) {
  await p.evaluate(o => {
    const G = JB.Game; G.speed = 0;
    G.urlDiff = o.diff || 'normal';
    G.startGame();
    if (o.level) { G.world.startLevel(o.level); }
    JB.debug.setBot(o.bot !== false, o.skill == null ? 1 : o.skill);
    if (o.bot === false) G.bot = null;
  }, opts);
  await adv(p, 0.02);
  await p.waitForTimeout(250);   // let the floor background pre-render
  await raf(p);
}
/* first live note launched after now (optionally on a lane) */
const nextNote = (p, lane) => p.evaluate(lane => {
  const w = JB.Game.world, t = w.songTime + (w._acc || 0);
  const n = w.notes.find(n => n.state === 'live' && n.tLaunch > t + 0.02 && (lane == null || n.lane === lane));
  return n ? { id: n.id, lane: n.lane, tLaunch: n.tLaunch, time: n.time, kind: n.kind } : null;
}, lane);

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  sheetPage = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await sheetPage.setContent('<html><body></body></html>');

  // ---------------- every screen at every size ----------------
  if (on('screens')) {
    for (const size of Object.keys(SIZES)) {
      const p = await open(size);
      const files = [], labels = [];
      const add = async (n) => { files.push(await shot(p, '_f_' + size + n)); labels.push(n); };
      await p.waitForTimeout(1500); await add('title');
      for (const [btn, n] of [['#btnHow', 'how'], ['#btnSettings', 'settings'], ['#btnCustomize', 'custom']]) {
        await p.click(btn); await p.waitForTimeout(450); await add(n);
        if (n === 'custom') {   // scroll to the bottom of the slot grid too
          await p.evaluate(() => { const pn = document.querySelector('#scrCustom .panel'); pn.scrollTop = 1e5; document.getElementById('scrCustom').scrollTop = 1e5; });
          await p.waitForTimeout(150); await add('custom-end');
        }
        await p.evaluate(() => JB.UI.back()); await p.waitForTimeout(300);
      }
      metrics['panels_' + size] = await p.evaluate(() => {
        const r = {};
        for (const id of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom', 'scrPause', 'scrOver']) {
          const s = document.getElementById(id); const was = s.classList.contains('hidden'); s.classList.remove('hidden');
          const pn = s.querySelector('.panel') || s.querySelector('.title-wrap');
          const b = pn.getBoundingClientRect();
          const btns = [...s.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect());
          r[id] = { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom), scroll: pn.scrollHeight > pn.clientHeight + 2 || s.scrollHeight > s.clientHeight + 2, vw: innerWidth, vh: innerHeight,
            minBtnH: Math.round(Math.min(...btns.map(x => x.height).concat([999]))), minBtnW: Math.round(Math.min(...btns.map(x => x.width).concat([999]))),
            offscreenBtns: btns.filter(x => x.bottom > innerHeight + 1 || x.right > innerWidth + 1 || x.top < -1).length,
            minFont: Math.round(Math.min(...[...s.querySelectorAll('p,span,b,button,h2,h3,label,div,small')].filter(x => x.offsetParent && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(x => parseFloat(getComputedStyle(x).fontSize))) * 10) / 10 };
          if (was) s.classList.add('hidden');
        }
        return r;
      });
      await startRun(p, { bot: false });
      await adv(p, 0.5); await add('banner');
      await advUntil(p, 'w.songTime >= -2 * w.beatLen + 0.08'); await add('count2');
      await advUntil(p, 'w.songTime >= 0.08'); await add('go');
      await p.evaluate(() => JB.debug.setBot(true, 0.9));
      await adv(p, 9); await add('play');
      await p.evaluate(() => JB.Game.pause()); await p.waitForTimeout(400); await add('pause');
      await p.evaluate(() => JB.Game.resume()); await raf(p);
      await p.evaluate(() => { JB.Game.bot = null; JB.Game.world._die(); });
      await advUntil(p, 'G.mode === "over"', 5); await p.waitForTimeout(900); await add('over');
      metrics['hud_' + size] = await p.evaluate(() => {
        const R = JB.Game.renderer, k = R.cssScale, K = R._hudK, gs = R.layout.gs;
        const pb = document.getElementById('btnPause').getBoundingClientRect();
        return { cssScale: +k.toFixed(3), hudK: +K.toFixed(2), VW: R.VW, VH: R.VH, gs, touch: JB.Game.isTouch,
          scoreCss: +(Math.round(28 * K) * k).toFixed(1), comboCss: +(Math.round(15 * K) * k).toFixed(1), floorNameCss: +(Math.round(15 * K) * k).toFixed(1),
          judgeCss: +(Math.round(26 * Math.sqrt(gs)) * k).toFixed(1), pointsCss: +(Math.round(18 * Math.sqrt(gs)) * k).toFixed(1),
          bannerTitleCss: +((R.VW < 700 ? 26 : 32) * k).toFixed(1), bannerGravCss: +(16 * k).toFixed(1), bannerHintCss: +((R.VW < 700 ? 15 : 18) * k).toFixed(1),
          gravBadgeHudCss: +(Math.round(22 * K) * k).toFixed(1), coinCss: +(34 * gs * k).toFixed(1), zuzuCss: +(R.layout.zs * k).toFixed(1),
          pauseBtn: [Math.round(pb.width), Math.round(pb.height)] };
      });
      await sheet(files, labels, 'sheet_screens_' + size, size === 'phoneP' ? 5 : 4, size === 'phoneP' ? 240 : 400);
      await p.context().close();
    }
  }

  // ---------------- every floor in play (bot), all sizes ----------------
  if (on('floors')) {
    for (const size of Object.keys(SIZES)) {
      const p = await open(size);
      const files = [], labels = [];
      for (let t = 0; t < 4; t++) {
        await startRun(p, { diff: 'normal', level: t, skill: 0.85 });
        await advUntil(p, 'w.songTime > 7.3');
        files.push(await shot(p, '_f_fl' + t)); labels.push(size + ' ' + FLOORS[t]);
        if (size === 'd960') fs.copyFileSync(files[files.length - 1], OUT + '/floor_d960_' + FLOORS[t] + '.png');
      }
      await sheet(files, labels, 'sheet_floors_' + size, size === 'phoneP' ? 4 : 2, size === 'phoneP' ? 260 : 560);
      await p.context().close();
    }
  }

  // ---------------- floor clear → vine lift → crossfade → next floor arrival ----------------
  if (on('trans')) {
    for (const size of ['d960', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { diff: 'normal', skill: 1 });
      await advUntil(p, 'w.state === "cleared"', 120);
      const files = [], labels = [];
      for (let i = 0; i < 16; i++) {
        const st = await p.evaluate(() => { const G = JB.Game, R = G.renderer; return G.world.state + ' L' + G.world.level + ' fade' + R.vis.t.toFixed(2) + ' t' + (R.time - (R._clearAt != null ? R._clearAt : R._arriveAt || 0)).toFixed(1); });
        files.push(await shot(p, '_f_' + i)); labels.push(st);
        await adv(p, 0.25);
      }
      await sheet(files, labels, 'trans_' + size, 4, size === 'phoneP' ? 200 : 360);
      await p.context().close();
    }
  }

  // ---------------- count-in banner (with the gravity badge) on each floor ----------------
  if (on('count')) {
    for (const size of ['d960', 'phoneP']) {
      const p = await open(size);
      const files = [], labels = [];
      for (let t = 0; t < 4; t++) {
        await startRun(p, { level: t, bot: false });
        for (const [lbl, pred] of [['banner 0.6s', null], ['count 3', 'w.songTime >= -3 * w.beatLen + 0.05'], ['count 1', 'w.songTime >= -1 * w.beatLen + 0.05'], ['go', 'w.songTime >= 0.05']]) {
          if (pred) await advUntil(p, pred, 10); else await adv(p, 0.6);
          const L = await lay(p);
          files.push(await shot(p, '_f_c' + t + lbl.replace(/\W/g, ''), await clipOf(p, 0, 0, L.VW, L.pads[0][1] + 40))); labels.push(FLOORS[t] + ' ' + lbl);
        }
      }
      metrics['banner_' + size] = await p.evaluate(() => { const w = JB.Game.world; return { readyBeats: w.readyBeats, beatLen: +w.beatLen.toFixed(3), countInSec: +(w.readyBeats * w.beatLen).toFixed(2) }; });
      await sheet(files, labels, 'count_' + size, 4, size === 'phoneP' ? 200 : 300);
      await p.context().close();
    }
  }

  // ---------------- a coin's full arc on each floor, every 0.1 s (play box crop) + arc metrics ----------------
  if (on('arcs')) {
    const p = await open('d960');
    metrics.arcs = {};
    for (let t = 0; t < 4; t++) {
      await startRun(p, { level: t, skill: 1 });
      await advUntil(p, 'w.songTime > 4 * w.beatLen', 20);
      const n = await nextNote(p, 2);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + n.tLaunch, 20);
      const L = await lay(p), clip = await clipOf(p, 0, L.top - 6, L.VW, L.deck - L.top + 40);
      const files = [], labels = [];
      const dur = n.time - n.tLaunch, steps = Math.ceil(dur / 0.1) + 3;
      for (let i = 0; i <= steps; i++) { files.push(await shot(p, '_f_a' + i, clip)); labels.push(FLOORS[t] + ' +' + (i * 0.1).toFixed(1) + 's'); await adv(p, 0.1); }
      await sheet(files, labels, 'arc_' + FLOORS[t], 5, 300);
      // geometry + contrast along the arc of each lane (background canvas sampled under the coin)
      metrics.arcs[FLOORS[t]] = await p.evaluate(() => {
        const G = JB.Game, w = G.world, R = G.renderer, L = R.layout, bg = R.background(w.tod), px = R.px;
        const gx = bg.getContext('2d');
        const lum = (r, g, b) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const coinL = lum(0xf8, 0xac, 0x22), rimL = lum(0x7a, 0x3a, 0x06);
        const out = { flight: +w.flight.toFixed(3), grav: +w.grav.toFixed(3), flightBeats: w.flightBeats, lanes: [] };
        for (let lane = 0; lane < 3; lane++) {
          const n = w.notes.find(n => n.lane === lane && n.x0 != null); if (!n) continue;
          let apex = 1e9, minC = 99, inWin = 0, nS = 0, minDE = 1e9, overHudPts = 0;
          for (let tt = n.tLaunch; tt <= n.time; tt += 0.02) {
            const q = w.notePos(Object.assign({}, n, { state: 'live' }), tt); if (!q || !q.vis) continue;
            const [x, y] = R.P(q.x, q.y); apex = Math.min(apex, y); nS++;
            if (y - 17 * L.gs < L.top) overHudPts++;
            const W = L.win; if (x > W.x && x < W.x + W.w && y > W.y && y < W.y + W.h) inWin++;
            const d = gx.getImageData(Math.round(x * px) - 3, Math.round(y * px) - 3, 7, 7).data; let r = 0, g = 0, b = 0;
            for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const m = d.length / 4; r /= m; g /= m; b /= m;
            const bl = lum(r, g, b), cr = (Math.max(coinL, bl) + 0.05) / (Math.min(coinL, bl) + 0.05);
            minC = Math.min(minC, cr);
            minDE = Math.min(minDE, Math.hypot(r - 0xf8, g - 0xac, b - 0x22));
          }
          out.lanes.push({ lane, apexY: Math.round(apex), hudBottom: Math.round(L.top), apexBelowHudPx: Math.round(apex - L.top), overHudPts, fracInWindow: +(inWin / nS).toFixed(2), minLumContrastFaceVsBg: +minC.toFixed(2), minRgbDistFaceVsBg: Math.round(minDE) });
        }
        return out;
      });
    }
    await p.context().close();
  }

  // ---------------- a hit: drum squash + coin bounce into the honey jar (full frame, every 0.05 s) ----------------
  if (on('hit')) {
    for (const size of ['d960', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { level: 0, skill: 1 });
      await advUntil(p, 'w.songTime > 3 * w.beatLen', 20);
      const n = await nextNote(p);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n.time - 0.1), 20);
      await p.evaluate(() => { JB.Game.bot = null; });   // only this one note: tap it ourselves, exactly on time
      const files = [], labels = [];
      for (let i = 0; i < 16; i++) {
        if (i === 2) await p.evaluate(l => JB.Game.world.tap(l), n.lane);
        files.push(await shot(p, '_f_h' + i)); labels.push('hit ' + ((i - 2) * 0.05).toFixed(2) + 's');
        await adv(p, 0.05);
      }
      await sheet(files, labels, 'hit_' + size, 4, size === 'phoneP' ? 180 : 330);
      // drum squash close-up
      const L = await lay(p), pd = L.pads[n.lane];
      await startRun(p, { level: 0, skill: 1 });
      await advUntil(p, 'w.songTime > 3 * w.beatLen', 20);
      const n2 = await nextNote(p);
      const pd2 = L.pads[n2.lane];
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n2.time - 0.04), 20);
      const clip = await clipOf(p, pd2[0] - L.padW, pd2[1] - L.padW * 1.1, L.padW * 2, L.padW * 1.6);
      const f2 = [], l2 = [];
      for (let i = 0; i < 10; i++) { f2.push(await shot(p, '_f_s' + i, clip)); l2.push((i * 0.03 - 0.04).toFixed(2)); await adv(p, 0.03); }
      await sheet(f2, l2, 'squash_' + size, 5, 200);
      await p.context().close();
    }
  }

  // ---------------- a miss: bonk off the rim, bounce, roll, fade (each floor) ----------------
  if (on('miss')) {
    const p = await open('d960');
    const files = [], labels = [];
    for (let t = 0; t < 4; t++) {
      await startRun(p, { level: t, bot: false });
      await advUntil(p, 'w.songTime > 2 * w.beatLen', 20);
      const n = await nextNote(p, 1);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n.time - 0.05), 20);
      const L = await lay(p), clip = await clipOf(p, L.pads[0][0] - L.padW, L.pads[0][1] - 180, L.VW - L.pads[0][0] + L.padW, L.VH - L.pads[0][1] + 180);
      for (let i = 0; i < 8; i++) { files.push(await shot(p, '_f_m' + t + i, clip)); labels.push(FLOORS[t] + ' +' + (i * 0.17 - 0.05).toFixed(2)); await adv(p, 0.17); }
    }
    await sheet(files, labels, 'miss_all', 8, 220);
    await p.context().close();
  }

  // ---------------- Zuzu: wing flap (every 1/60 s) + tap dive (every 0.03 s), Bongo toss ----------------
  if (on('zuzu') || on('bongo')) {
    const p = await open('d960');
    await startRun(p, { level: 0, bot: false });
    await advUntil(p, 'w.state === "playing"', 20);
    const zc = async () => { const [x, y] = await p.evaluate(() => JB.Game.renderer.zuzuXY()); const L = await lay(p); return clipOf(p, x - L.zs * 1.1, y - L.zs * 1.1, L.zs * 2.2, L.zs * 2.4); };
    let files = [], labels = [];
    let clip = await zc();
    for (let i = 0; i < 8; i++) { files.push(await shot(p, '_f_w' + i, clip)); labels.push('flap ' + (i / 60).toFixed(3)); await adv(p, 1 / 60); }
    await p.evaluate(() => JB.Game.world.tap(1)); clip = await zc();
    // widen clip so the dive fits
    clip = { x: clip.x - 20, y: clip.y, width: clip.width + 20, height: clip.height + 30 };
    for (let i = 0; i < 8; i++) { files.push(await shot(p, '_f_t' + i, clip)); labels.push('tap ' + (i * 0.03).toFixed(2)); await adv(p, 0.03); }
    // a lane change (eased spring with overshoot)
    const L = await lay(p);
    const lc = await clipOf(p, L.pads[0][0] - 40, L.pads[0][1] - L.zs * 2, L.pads[2][0] - L.pads[0][0] + L.padW + 60, L.zs * 2.4);
    await adv(p, 0.3); await p.evaluate(() => JB.Game.world.tap(0));
    for (let i = 0; i < 8; i++) { files.push(await shot(p, '_f_l' + i, lc)); labels.push('2→0 ' + (i * 0.04).toFixed(2)); await adv(p, 0.04); }
    await sheet(files.slice(0, 16), labels.slice(0, 16), 'zuzu_flap_tap', 8, 170);
    await sheet(files.slice(16), labels.slice(16), 'zuzu_lane', 4, 330);
    // Bongo toss
    files = []; labels = [];
    const n = await nextNote(p);
    await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n.tLaunch - 0.05), 20);
    const B = L.bongo, bc = await clipOf(p, 0, B.y - 30, B.x + B.s + 120, B.s + 50);
    for (let i = 0; i < 10; i++) { files.push(await shot(p, '_f_b' + i, bc)); labels.push('toss ' + (i * 0.05 - 0.05).toFixed(2)); await adv(p, 0.05); }
    await sheet(files, labels, 'bongo_toss', 5, 220);
    await p.context().close();
  }

  // ---------------- game over: sleepy Zuzu drifts down, z z z, then the panel ----------------
  if (on('over')) {
    for (const size of ['d960', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { level: 1, skill: 0.9 });
      await advUntil(p, 'w.songTime > 6', 20);
      await p.evaluate(() => { JB.Game.bot = null; JB.Game.world._die(); });
      const files = [], labels = [];
      for (let i = 0; i < 9; i++) { files.push(await shot(p, '_f_o' + i)); labels.push(JB_mode(i)); await adv(p, 0.3); }
      function JB_mode(i) { return 'dead +' + (i * 0.3).toFixed(1) + 's'; }
      await p.waitForTimeout(800); files.push(await shot(p, '_f_o9')); labels.push('over panel');
      await sheet(files, labels, 'over_' + size, 5, size === 'phoneP' ? 180 : 300);
      await p.context().close();
    }
  }

  // ---------------- readability: judgement text vs Zuzu / incoming coins, ring, HUD (simulated over 4 floors) ----------------
  if (on('read')) {
    for (const size of ['d960', 'phoneL', 'phoneP']) {
      const p = await open(size);
      metrics['overlap_' + size] = {};
      for (let t = 0; t < 4; t++) {
        await startRun(p, { level: t, skill: 0.8 });
        metrics['overlap_' + size][FLOORS[t]] = await p.evaluate(() => {
          const G = JB.Game, R = G.renderer, L = R.layout, w = G.world, g = R.ctx;
          const FONT = '"Segoe UI Black","Segoe UI","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
          let frames = 0, zuzuHit = 0, coinHit = 0, ringHit = 0, hudHit = 0;
          const st = 1 / 120;
          for (let i = 0; i < 120 * 30; i++) {
            G.step(st); R.update(st);
            if (i % 2) continue;
            const words = R.texts.filter(x => !x.big && x.life >= 0 && x.text !== 'z');
            if (!words.length) continue;
            frames++;
            const zx = R.zuzuXY(), zs = L.zs, zr = { x0: zx[0] - zs * 0.5, x1: zx[0] + zs * 0.5, y0: zx[1] - zs * 0.6, y1: zx[1] + zs * 0.55 };
            const tt = w.songTime + (w._acc || 0);
            const coins = w.notes.filter(n => n.state === 'live' && n.tLaunch <= tt && n.time - tt < 0.6 && n.time - tt > 0).map(n => { const q = w.notePos(n, tt); return R.P(q.x, q.y); });
            let zh = false, ch = false, hh = false;
            for (const x of words) {
              g.font = '900 ' + x.size + 'px ' + FONT; const tw = g.measureText(x.text).width;
              const cx = Math.min(Math.max(x.x, 70), R.VW - 70), cy = Math.max(x.y, L.ins.top + L.hudH + x.size * 0.6);
              const r = { x0: cx - tw / 2, x1: cx + tw / 2, y0: cy - x.size * 0.55, y1: cy + x.size * 0.55 };
              if (r.x0 < zr.x1 && r.x1 > zr.x0 && r.y0 < zr.y1 && r.y1 > zr.y0) zh = true;
              for (const [qx, qy] of coins) if (qx > r.x0 - 14 && qx < r.x1 + 14 && qy > r.y0 - 14 && qy < r.y1 + 14) ch = true;
              if (r.y0 < L.top) hh = true;
            }
            zuzuHit += zh; coinHit += ch; hudHit += hh;
          }
          return { framesWithText: frames, overZuzuPct: Math.round(100 * zuzuHit / Math.max(1, frames)), overIncomingCoinPct: Math.round(100 * coinHit / Math.max(1, frames)), pushedIntoHudPct: Math.round(100 * hudHit / Math.max(1, frames)) };
        });
        if (t === 2 || (t === 0 && size !== 'd960')) {   // a frame right after a hit, for the eye
          await advUntil(p, 'R.texts.some(x => !x.big && x.life > 0.08 && x.life < 0.12)', 10);
          await shot(p, 'read_' + size + '_' + FLOORS[t]);
        }
      }
      await p.context().close();
    }
  }

  // ---------------- greyscale / colour-blind (deuteranopia, protanopia, tritanopia) ----------------
  if (on('cvd')) {
    const p = await open('d960');
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0 0.280 0.673 0.047 0 0 -0.012 0.043 0.969 0 0 0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0 0.115 0.786 0.099 0 0 -0.004 -0.048 1.052 0 0 0 0 0 1 0"/></filter><filter id="trit"><feColorMatrix type="matrix" values="1.256 -0.077 -0.179 0 0 -0.078 0.931 0.148 0 0 0.005 0.691 0.304 0 0 0 0 0 1 0"/></filter></svg>`);
    });
    const files = [], labels = [];
    for (const t of [0, 2, 3]) {
      await startRun(p, { level: t, skill: 0.85 });
      await advUntil(p, 'w.songTime > 7.3');
      // wait for a sun coin in flight if one comes soon (sun ring colour check)
      await advUntil(p, 'w.notes.some(n => n.kind === "sun" && n.state === "live" && n.tLaunch < w.songTime && n.time - w.songTime > 0.3)', 25);
      for (const [f, n] of [['none', 'colour'], ['grayscale(1)', 'grey'], ['url(#deut)', 'deuter'], ['url(#trit)', 'tritan']]) {
        await p.evaluate(f => { document.getElementById('stage').style.filter = f === 'none' ? '' : f; }, f);
        await raf(p);
        files.push(await shot(p, '_f_v' + t + n)); labels.push(FLOORS[t] + ' ' + n);
      }
      await p.evaluate(() => { document.getElementById('stage').style.filter = ''; });
    }
    await sheet(files, labels, 'cvd', 4, 330);
    await p.context().close();
  }

  // ---------------- custom pictures via the Change Pictures screen's file input ----------------
  if (on('custom')) {
    // generate simple PNGs in a page: a photo-ish opaque pet (hero), a transparent star coin, a red cat cut-out (Bongo),
    // and busy wall photos (one deliberately yellow/gold-heavy: the worst case for coin readability)
    const pics = await sheetPage.evaluate(() => {
      const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
      const out = {};
      out.hero = mk(400, 300, (g, w, h) => { g.fillStyle = '#6aa0d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a5a3a'; g.beginPath(); g.ellipse(200, 170, 110, 100, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(160, 150, 18, 0, 7); g.arc(240, 150, 18, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(160, 152, 8, 0, 7); g.arc(240, 152, 8, 0, 7); g.fill(); });
      out.coin = mk(200, 200, (g) => { g.fillStyle = '#3a6cf0'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 40 : 95; g.lineTo(100 + Math.cos(a) * r, 100 + Math.sin(a) * r); } g.fill(); });
      out.helper = mk(300, 300, (g) => { g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(150, 170, 110, 0, 7); g.fill(); g.beginPath(); g.moveTo(60, 110); g.lineTo(80, 10); g.lineTo(130, 70); g.moveTo(240, 110); g.lineTo(220, 10); g.lineTo(170, 70); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(115, 160, 16, 0, 7); g.arc(185, 160, 16, 0, 7); g.fill(); });
      const busy = (cols) => mk(1200, 800, (g, w, h) => { for (let i = 0; i < 160; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect((i * 97) % w, (i * 53) % h, 60 + (i * 31) % 200, 40 + (i * 17) % 160); } });
      out.bg_roots = busy(['#ffd23c', '#f8ac22', '#ffe680', '#e8901a', '#fff4b0']);   // gold-heavy worst case
      out.bg_vines = busy(['#2e8b57', '#9acd32', '#556b2f', '#a0d080']);
      out.bg_rain = mk(1200, 800, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#202020'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      out.bg_moon = busy(['#111133', '#334', '#ffe680', '#222244']);
      return out;
    });
    const pfiles = {};
    for (const [k, v] of Object.entries(pics)) { pfiles[k] = OUT + '/in_custom_' + k + '.png'; fs.writeFileSync(pfiles[k], Buffer.from(v.split(',')[1], 'base64')); }
    const p = await open('d960');
    await p.click('#btnCustomize'); await p.waitForTimeout(400);
    const slots = ['hero', 'coin', 'helper', 'bg_roots', 'bg_vines', 'bg_rain', 'bg_moon'];
    for (let i = 0; i < slots.length; i++) {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
      await fc.setFiles(pfiles[slots[i]]);
      await p.waitForFunction(id => JB.Assets.hasCustom(id), slots[i], { timeout: 8000 }).catch(() => errors.push('custom slot not applied: ' + slots[i]));
      await p.waitForTimeout(250);
    }
    await p.waitForTimeout(500);
    const files = [await shot(p, '_f_cu_screen')], labels = ['Change Pictures (all custom)'];
    await p.evaluate(() => JB.UI.back()); await p.waitForTimeout(300);
    for (let t = 0; t < 4; t++) {
      await startRun(p, { level: t, skill: 0.85 });
      await advUntil(p, 'w.songTime > 7.3');
      await advUntil(p, 'R.texts.some(x => !x.big && x.life > 0.05 && x.life < 0.1)', 6);
      files.push(await shot(p, '_f_cu' + t)); labels.push('custom ' + FLOORS[t]);
    }
    metrics.custom = await p.evaluate(() => ({ slots: JB.Assets.SLOTS.map(s => s.id + ':' + JB.Assets.hasCustom(s.id)) }));
    await sheet(files, labels, 'custom', 3, 400);
    // clean up the stored pictures so later runs start from the defaults
    await p.evaluate(() => JB.Assets.SLOTS.forEach(s => JB.Assets.clearCustom(s.id)));
    await p.context().close();
  }

  metrics.errors = errors;
  fs.writeFileSync(MF, JSON.stringify(metrics, null, 1));
  console.log('done; errors:', errors.length, errors.slice(0, 5));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
