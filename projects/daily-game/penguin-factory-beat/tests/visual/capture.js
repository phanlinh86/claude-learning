// Visual QA capture for Pim's Leaf Factory (tin leaves flutter down from Bolt's press onto three pads; Pim grows).
// Run: node tests/visual/capture.js [section ...]
//   sections: screens shifts trans count fall bonk grow miss over read cvd custom   (default: all)
// Output: tests/visual/out/*.png (contact sheets) + tests/visual/out/metrics.json   (gitignored)
// The game clock is frozen (G.speed = 0) and advanced by hand (Game.step + Renderer.update), so frames are exact.
// Never runs `playwright install`: uses the chromium on the machine.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const SIZES = {
  d1280: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phoneL: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  phoneP: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  ipad: { viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
};
const SHIFTS = ['dawn', 'noon', 'sunset', 'night'];
const want = process.argv.slice(2);
const on = s => !want.length || want.includes(s);
const MF = OUT + '/metrics.json';
const metrics = fs.existsSync(MF) ? JSON.parse(fs.readFileSync(MF, 'utf8')) : {};
const errors = [];

let browser, sheetPage;
async function open(size, query) {
  const ctx = await browser.newContext(Object.assign({}, SIZES[size]));
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(size + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errors.push(size + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (query ? '&' + query : ''));
  await p.waitForFunction(() => window.PB && PB.Game && PB.Game.mode === 'title', null, { timeout: 20000 });
  await p.waitForFunction(() => PB.Assets.restDone, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(600);
  return p;
}
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function adv(p, sec) {
  await p.evaluate(sec => {
    const G = PB.Game; let t = 0; const st = 1 / 120;
    while (t < sec - 1e-9) { const h = Math.min(st, sec - t); if (G.mode !== 'paused') { G.step(h); G.renderer.update(h); } t += h; }
  }, sec);
  await raf(p);
}
async function advUntil(p, pred, maxSec = 90) {
  const ok = await p.evaluate(([pred, maxSec]) => {
    const G = PB.Game, f = new Function('w', 'G', 'R', 'return (' + pred + ')'); let t = 0; const st = 1 / 120;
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
    const R = PB.Game.renderer, r = R.canvas.getBoundingClientRect(), k = r.width / R.VW;
    const x = Math.max(0, r.left + lx * k), y = Math.max(0, r.top + ly * k);
    return { x, y, width: Math.max(4, Math.min(innerWidth - x, lw * k)), height: Math.max(4, Math.min(innerHeight - y, lh * k)) };
  }, [lx, ly, lw, lh]);
}
const lay = p => p.evaluate(() => { const L = PB.Game.renderer.layout; return { VW: L.VW, VH: L.VH, top: L.top, deck: L.deck, box: L.box, pads: L.pads, padW: L.padW, zs: L.zs, gs: L.gs, bolt: L.bolt, win: L.win, launch: L.launch, hudH: L.hudH }; });

async function sheet(files, labels, out, cols, cellW) {
  const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const data = await sheetPage.evaluate(async ([imgs, labels, cols, cellW]) => {
    const els = await Promise.all(imgs.map(src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; })));
    const cw = cellW, ch = Math.round(cw * Math.max(...els.map(e => e.height / e.width))), lh = 20;
    const rows = Math.ceil(els.length / cols);
    const c = document.createElement('canvas'); c.width = cols * (cw + 6) + 6; c.height = rows * (ch + lh + 6) + 6;
    const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    els.forEach((im, i) => {
      const x = 6 + (i % cols) * (cw + 6), y = 6 + Math.floor(i / cols) * (ch + lh + 6);
      const k = Math.min(cw / im.width, ch / im.height), dw = im.width * k, dh = im.height * k;
      g.drawImage(im, x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);
      g.fillStyle = '#fff'; g.font = '12px monospace'; g.fillText(labels[i] || '', x + 4, y + ch + 15);
    });
    return c.toDataURL('image/png');
  }, [imgs, labels, cols, cellW]);
  const file = OUT + '/' + out + '.png';
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  files.forEach(f => { if (path.basename(f).startsWith('_f_')) fs.unlinkSync(f); });
  return file;
}

/* start a fresh, frozen run on shift `level` */
async function startRun(p, opts = {}) {
  await p.evaluate(o => {
    const G = PB.Game; G.speed = 0;
    G.urlDiff = o.diff || 'normal';
    G.startGame();
    if (o.level) { G.world.startLevel(o.level); G._setLevelVisuals(o.level % 4, true); G.renderer.showBanner(o.level % 4); }
    if (o.bot === false) G.bot = null; else PB.debug.setBot(true, o.skill == null ? 1 : o.skill);
  }, opts);
  await adv(p, 0.02);
  await p.waitForTimeout(350);   // let the shift background pre-render
  await raf(p);
}
const nextNote = (p, lane, after = 0.02) => p.evaluate(([lane, after]) => {
  const w = PB.Game.world, t = w.songTime + (w._acc || 0);
  const n = w.notes.find(n => n.state === 'live' && n.tLaunch > t + after && (lane == null || n.lane === lane) && n.kind !== 'gold');
  return n ? { id: n.id, lane: n.lane, tLaunch: n.tLaunch, time: n.time, kind: n.kind } : null;
}, [lane, after]);

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  sheetPage = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await sheetPage.setContent('<html><body></body></html>');

  // ---------------- every screen at every size ----------------
  if (on('screens')) {
    for (const size of Object.keys(SIZES)) {
      const p = await open(size);
      const files = [], labels = [];
      const add = async (n) => { files.push(await shot(p, '_f_' + size + n)); labels.push(size + ' ' + n); };
      await p.waitForTimeout(1200); await add('title');
      for (const [btn, n] of [['#btnHow', 'how'], ['#btnSettings', 'settings'], ['#btnCustomize', 'custom']]) {
        await p.click(btn); await p.waitForTimeout(450); await add(n);
        if (n === 'custom') {
          await p.evaluate(() => { const pn = document.querySelector('#scrCustom .panel'); pn.scrollTop = 1e5; document.getElementById('scrCustom').scrollTop = 1e5; });
          await p.waitForTimeout(150); await add('custom-end');
        }
        if (n === 'how') {
          await p.evaluate(() => { const pn = document.querySelector('#scrHow .panel'); pn.scrollTop = 1e5; document.getElementById('scrHow').scrollTop = 1e5; });
          await p.waitForTimeout(150); await add('how-end');
        }
        await p.evaluate(() => PB.UI.back()); await p.waitForTimeout(300);
      }
      metrics['panels_' + size] = await p.evaluate(() => {
        const r = {};
        for (const id of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom', 'scrPause', 'scrOver']) {
          const s = document.getElementById(id); const was = s.classList.contains('hidden'); s.classList.remove('hidden');
          const pn = s.querySelector('.panel') || s.querySelector('.title-wrap');
          const b = pn.getBoundingClientRect();
          const btns = [...s.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect());
          r[id] = { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom), scroll: pn.scrollHeight > pn.clientHeight + 2 || s.scrollHeight > s.clientHeight + 2,
            minBtnH: Math.round(Math.min(...btns.map(x => x.height).concat([999]))), minBtnW: Math.round(Math.min(...btns.map(x => x.width).concat([999]))),
            offscreenBtns: btns.filter(x => x.bottom > innerHeight + 1 || x.right > innerWidth + 1 || x.top < -1).length,
            minFont: Math.round(Math.min(...[...s.querySelectorAll('p,span,b,button,h2,h3,label,div,small')].filter(x => x.offsetParent && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(x => parseFloat(getComputedStyle(x).fontSize))) * 10) / 10 };
          if (was) s.classList.add('hidden');
        }
        return r;
      });
      await startRun(p, { bot: false });
      await adv(p, 0.5); await add('banner');
      await p.evaluate(() => PB.debug.setBot(true, 0.9));
      await advUntil(p, 'w.songTime >= 9'); await add('play');
      await p.evaluate(() => PB.Game.pause()); await p.waitForTimeout(400); await add('pause');
      await p.evaluate(() => PB.Game.resume()); await raf(p);
      await p.evaluate(() => { PB.Game.bot = null; PB.Game.world._die(); });
      await advUntil(p, 'G.mode === "over"', 5); await p.waitForTimeout(900); await add('over');
      metrics['hud_' + size] = await p.evaluate(() => {
        const R = PB.Game.renderer, k = R.cssScale, K = R._hudK, gs = R.layout.gs, TK = R._txtK();
        const pb = document.getElementById('btnPause').getBoundingClientRect();
        return { cssScale: +k.toFixed(3), hudK: +K.toFixed(2), txtK: +TK.toFixed(2), VW: R.VW, VH: R.VH, gs, touch: PB.Game.isTouch,
          scoreCss: +(Math.round(28 * K) * k).toFixed(1), comboCss: +(Math.round(15 * K) * k).toFixed(1), shiftNameCss: +(Math.round(15 * K) * k).toFixed(1),
          judgePerfectCss: +(Math.round(22 * Math.sqrt(gs) * TK) * k).toFixed(1), growCss: +(30 * k).toFixed(1), shrinkCss: +(18 * k).toFixed(1),
          bannerTitleCss: +(Math.round((R.VW < 700 ? 24 : 30) * Math.min(TK, 1.2)) * k).toFixed(1), bannerSubCss: +(Math.round(16 * TK) * k).toFixed(1), bannerHintCss: +(Math.round((R.VW < 700 ? 15 : 18) * TK) * k).toFixed(1),
          leafCss: +(44 * gs * k).toFixed(1), pimCss: +(R.layout.zs * k).toFixed(1), padCss: +(R.layout.padW * k).toFixed(1), sizePipR: +(4 * k).toFixed(1),
          pauseBtn: [Math.round(pb.width), Math.round(pb.height)] };
      });
      await sheet(files, labels, 'sheet_screens_' + size, size === 'phoneP' ? 5 : 4, size === 'phoneP' ? 240 : 400);
      await p.context().close();
    }
  }

  // ---------------- every shift mid-play (bot), all sizes ----------------
  if (on('shifts')) {
    for (const size of Object.keys(SIZES)) {
      const p = await open(size);
      const files = [], labels = [];
      for (let t = 0; t < 4; t++) {
        await startRun(p, { diff: 'normal', level: t, skill: 0.85 });
        await advUntil(p, 'w.songTime > 12.3');
        files.push(await shot(p, '_f_sh' + t)); labels.push(size + ' ' + SHIFTS[t]);
        if (size === 'd1280' || size === 'phoneP') fs.copyFileSync(files[files.length - 1], OUT + '/shift_' + size + '_' + SHIFTS[t] + '.png');
      }
      await sheet(files, labels, 'sheet_shifts_' + size, size === 'phoneP' ? 4 : 2, size === 'phoneP' ? 260 : 560);
      await p.context().close();
    }
  }

  // ---------------- shift clear → clock spins + Pim rides the lift → crossfade → next shift arrival ----------------
  if (on('trans')) {
    for (const size of ['d1280', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { diff: 'normal', skill: 1 });
      await advUntil(p, 'w.songTime > w.songLen - 1.0', 150);
      const files = [], labels = [];
      for (let i = 0; i < 20; i++) {
        const st = await p.evaluate(() => { const G = PB.Game, R = G.renderer; return G.world.state[0] + ' L' + G.world.level + ' f' + R.vis.t.toFixed(2) + ' c' + (R._clearAt != null ? (R.time - R._clearAt).toFixed(1) : '-') + ' a' + (R._arriveAt != null ? (R.time - R._arriveAt).toFixed(1) : '-'); });
        files.push(await shot(p, '_f_' + i)); labels.push(st);
        await adv(p, 0.25);
      }
      await sheet(files, labels, 'trans_' + size, size === 'phoneP' ? 5 : 4, size === 'phoneP' ? 200 : 360);
      await p.context().close();
    }
  }

  // ---------------- count-in banner on each shift ----------------
  if (on('count')) {
    for (const size of ['d1280', 'phoneL', 'phoneP']) {
      const p = await open(size);
      const files = [], labels = [];
      for (let t = 0; t < 4; t++) {
        await startRun(p, { level: t, bot: false });
        for (const [lbl, pred] of [['banner 0.6s', null], ['count 3', 'w.songTime >= -3 * w.beatLen + 0.05'], ['count 1', 'w.songTime >= -1 * w.beatLen + 0.05'], ['go+0.4', 'w.songTime >= 0.4']]) {
          if (pred) await advUntil(p, pred, 10); else await adv(p, 0.6);
          files.push(await shot(p, '_f_c' + t + lbl.replace(/\W/g, ''))); labels.push(SHIFTS[t] + ' ' + lbl);
        }
      }
      metrics['banner_' + size] = await p.evaluate(() => { const w = PB.Game.world; return { readyBeats: w.readyBeats, beatLen: +w.beatLen.toFixed(3), countInSec: +(w.readyBeats * w.beatLen).toFixed(2) }; });
      await sheet(files, labels, 'count_' + size, 4, size === 'phoneP' ? 200 : 320);
      await p.context().close();
    }
  }

  // ---------------- a leaf's fall: multi-exposure composite + frame strip + sway metrics ----------------
  if (on('fall')) {
    for (const size of ['d1280', 'phoneP']) {
      const p = await open(size);
      metrics['fall_' + size] = {};
      const comp = [], clab = [];
      for (let t = 0; t < 4; t++) {
        await startRun(p, { level: t, bot: false });
        const n = await nextNote(p, t % 2 ? 0 : 2, 0.3);
        await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n.time - 0.6 * (n.time - n.tLaunch)), 20);
        // composite: the leaf drawn every 1/15 s of its flight on top of the current frame; beat crossings ringed
        const m = await p.evaluate(id => {
          const G = PB.Game, R = G.renderer, w = G.world, g = R.ctx, L = R.layout;
          const n = w.notes.find(x => x.id === id);
          R.draw('playing'); g.setTransform(R.px, 0, 0, R.px, 0, 0);
          const T = n.time - n.tLaunch, out = { flight: +T.toFixed(3), beatLen: +w.beatLen.toFixed(3), sway: w.sway, lane: n.lane };
          let maxDev = 0, wrongCol = 0, wrongColLast3 = 0, samples = 0, maxRot = 0;
          const pts = [];
          for (let tt = n.tLaunch; tt <= n.time + 1e-6; tt += 1 / 60) {
            const q = w.notePos(Object.assign({}, n, { state: 'live' }), tt); const [x, y] = R.P(q.x, q.y); pts.push([x, y, q.rot, tt]);
            const u = (tt - n.tLaunch) / T;
            samples++; maxRot = Math.max(maxRot, Math.abs(q.rot));
            const col = R.laneAtX(x);
            if (col !== n.lane) { wrongCol++; if (u > 0.66) wrongColLast3++; }
          }
          // straight chute→pad baseline in screen px: deviation = sway amplitude in px
          const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
          R._draw0 = R.draw; R.draw = function () {};   // freeze the canvas so the next rAF keeps the composite
          for (const [x, y] of pts) { const bx = x0 + (x1 - x0) * (y - y0) / Math.max(1, y1 - y0); maxDev = Math.max(maxDev, Math.abs(x - bx)); }
          let i = 0;
          for (const [x, y, rot, tt] of pts) { if (i++ % 4 === 0) R.drawCoin(g, x, y, false, rot, 1, 0.5); }
          g.lineWidth = 2; g.strokeStyle = 'rgba(255,40,120,.9)';
          for (let b = Math.ceil(n.tLaunch / w.beatLen - 1e-6); b * w.beatLen <= n.time + 1e-6; b++) {
            const q = w.notePos(Object.assign({}, n, { state: 'live' }), b * w.beatLen); const [x, y] = R.P(q.x, q.y);
            g.beginPath(); g.arc(x, y, 26 * L.gs, 0, Math.PI * 2); g.stroke();
          }
          g.strokeStyle = 'rgba(255,255,255,.7)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
          const spacing = L.pads[1][0] - L.pads[0][0];
          Object.assign(out, { swayPx: Math.round(maxDev), padSpacingPx: Math.round(spacing), swayOverHalfSpacing: +(maxDev / (spacing / 2)).toFixed(2), fracInWrongColumn: +(wrongCol / samples).toFixed(2), fracWrongColumnLastThird: +(wrongColLast3 / samples).toFixed(2), maxRotRad: +maxRot.toFixed(2), fallPx: Math.round(y1 - y0) });
          return out;
        }, n.id);
        metrics['fall_' + size][SHIFTS[t]] = m;
        comp.push(await shot(p, '_f_fc' + t));
        await p.evaluate(() => { const R = PB.Game.renderer; R.draw = R._draw0; }); clab.push(size + ' ' + SHIFTS[t] + ' lane' + n.lane + ' sway' + m.swayPx + 'px');
        if (t === 2) fs.copyFileSync(comp[comp.length - 1], OUT + '/fall_composite_' + size + '_sunset.png');
      }
      await sheet(comp, clab, 'fall_composite_' + size, 2, size === 'phoneP' ? 260 : 560);
      // a strip of real frames (dawn), every 0.15 s, play-box crop
      await startRun(p, { level: 0, bot: false });
      const n = await nextNote(p, 2, 0.3);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + n.tLaunch, 20);
      const L = await lay(p), clip = await clipOf(p, 0, L.top - 6, L.VW, L.deck - L.top + 40);
      const files = [], labels = [];
      const steps = Math.ceil((n.time - n.tLaunch) / 0.15) + 2;
      for (let i = 0; i <= steps; i++) { files.push(await shot(p, '_f_a' + i, clip)); labels.push('dawn +' + (i * 0.15).toFixed(2) + 's'); await adv(p, 0.15); }
      await sheet(files, labels, 'fall_frames_' + size, size === 'phoneP' ? 6 : 5, size === 'phoneP' ? 160 : 300);
      await p.context().close();
    }
  }

  // ---------------- Pim's bonk (every 0.03 s) + Bolt's puff ----------------
  if (on('bonk')) {
    for (const size of ['d1280', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { level: 0, bot: false });
      await advUntil(p, 'w.state === "playing"', 20);
      const n = await nextNote(p, 1, 0.1);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n.time - 0.0), 20);
      const L = await lay(p);
      const pd = L.pads[1], clip = await clipOf(p, pd[0] - L.padW * 0.8, pd[1] - L.zs * 2.0, L.padW * 0.8 + L.zs * 1.8, L.deck - pd[1] + L.zs * 2.0 + 20);
      await p.evaluate(() => PB.Game.world.tap(1));
      const files = [], labels = [];
      for (let i = 0; i < 10; i++) { files.push(await shot(p, '_f_t' + i, clip)); labels.push('bonk +' + (i * 0.03).toFixed(2)); await adv(p, 0.03); }
      await sheet(files, labels, 'bonk_' + size, 5, 220);
      // Bolt puff
      const n2 = await nextNote(p, null, 0.1);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n2.tLaunch - 0.05), 20);
      const B = L.bolt, bc = await clipOf(p, B.x - 40, Math.max(0, B.y - 30), B.s + 80, B.h + 120);
      const f2 = [], l2 = [];
      for (let i = 0; i < 8; i++) { f2.push(await shot(p, '_f_b' + i, bc)); l2.push('puff ' + (i * 0.05 - 0.05).toFixed(2)); await adv(p, 0.05); }
      await sheet(f2, l2, 'bolt_puff_' + size, 4, 220);
      await p.context().close();
    }
  }

  // ---------------- growing ×1 → ×4 (forced size), and the grow pop ----------------
  if (on('grow')) {
    for (const size of ['d1280', 'phoneL', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { level: 0, bot: false });
      await advUntil(p, 'w.songTime > 3', 20);
      const files = [], labels = [];
      metrics['grow_' + size] = [];
      for (let s = 1; s <= 4; s++) {
        await p.evaluate(s => { const w = PB.Game.world; w.notes.forEach(n => { if (n.state === 'live') n.state = 'hit'; }); w.pim.lane = 2; w.pim.pos = 2; w.pim._ppos = 2; w.combo = (s - 1) * 10; if (s === 1) { w.pim.size = 1; w.mult = 1; } else w._setSize(s); }, s);
        await adv(p, 0.12);   // mid-pop (overshoot) frame
        const L = await lay(p);
        const clipFull = await clipOf(p, L.pads[1][0], L.top - 10, L.VW - L.pads[1][0], L.deck - L.top + 60);
        files.push(await shot(p, '_f_g' + s + 'a', clipFull)); labels.push('×' + s + ' +0.12s pop');
        await adv(p, 0.8);
        files.push(await shot(p, '_f_g' + s + 'b', clipFull)); labels.push('×' + s + ' settled');
        metrics['grow_' + size].push(await p.evaluate(() => { const R = PB.Game.renderer, w = PB.Game.world, L = R.layout, [x, y] = R.pimXY(); return { size: w.pim.size, scale: +w.pim.scale.toFixed(3), pimTopY: Math.round(y - L.zs * w.pim.scale), pimRightX: Math.round(x + L.zs * w.pim.scale * 0.5), VW: R.VW, top: Math.round(L.top), padRightEdge: Math.round(L.pads[2][0] + L.padW / 2), pimLeftX: Math.round(x - L.zs * w.pim.scale * 0.5) }; }));
      }
      await sheet(files, labels, 'grow_' + size, 4, size === 'phoneP' ? 200 : 300);
      await p.context().close();
    }
  }

  // ---------------- a miss: skid off the rim, flutter to the floor, fade (each shift) ----------------
  if (on('miss')) {
    const p = await open('d1280');
    const files = [], labels = [];
    for (let t = 0; t < 4; t++) {
      await startRun(p, { level: t, bot: false });
      const n = await nextNote(p, 1, 0.1);
      await advUntil(p, 'w.songTime + (w._acc||0) >= ' + (n.time - 0.05), 20);
      const L = await lay(p), clip = await clipOf(p, L.pads[0][0] - L.padW, L.pads[0][1] - 180, L.pads[2][0] - L.pads[0][0] + L.padW * 2, L.VH - L.pads[0][1] + 180);
      for (let i = 0; i < 8; i++) { files.push(await shot(p, '_f_m' + t + i, clip)); labels.push(SHIFTS[t] + ' +' + (i * 0.2 - 0.05).toFixed(2)); await adv(p, 0.2); }
    }
    await sheet(files, labels, 'miss_all', 8, 220);
    await p.context().close();
  }

  // ---------------- game over: sleepy Pim, z z z, then the panel ----------------
  if (on('over')) {
    for (const size of ['d1280', 'phoneL', 'phoneP']) {
      const p = await open(size);
      await startRun(p, { level: 1, skill: 0.9 });
      await advUntil(p, 'w.songTime > 8', 20);
      await p.evaluate(() => { PB.Game.bot = null; PB.Game.world._die(); });
      const files = [], labels = [];
      for (let i = 0; i < 7; i++) { files.push(await shot(p, '_f_o' + i)); labels.push('dead +' + (i * 0.3).toFixed(1) + 's'); await adv(p, 0.3); }
      await advUntil(p, 'G.mode === "over"', 5);
      await p.waitForTimeout(900); files.push(await shot(p, '_f_o9')); labels.push('over panel');
      await sheet(files, labels, 'over_' + size, 4, size === 'phoneP' ? 180 : 320);
      await p.context().close();
    }
  }

  // ---------------- readability: leaf vs wall / windows per shift (contrast along real paths) ----------------
  if (on('read')) {
    for (const size of ['d1280', 'phoneP']) {
      const p = await open(size);
      metrics['read_' + size] = {};
      for (let t = 0; t < 4; t++) {
        await startRun(p, { level: t, skill: 1 });
        await advUntil(p, 'w.songTime > 6', 20);
        metrics['read_' + size][SHIFTS[t]] = await p.evaluate(() => {
          const G = PB.Game, w = G.world, R = G.renderer, L = R.layout, bg = R.background(w.tod), px = R.px;
          const gx = bg.getContext('2d');
          const lum = (r, g, b) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const leafL = lum(0x5f, 0xd0, 0x8a);
          const out = { lanes: [] };
          for (let lane = 0; lane < 3; lane++) {
            const n = w.notes.find(n => n.lane === lane && n.kind !== 'gold'); if (!n) continue;
            let minC = 99, sumC = 0, inWin = 0, nS = 0, minDE = 1e9;
            for (let tt = n.tLaunch; tt <= n.time; tt += 0.02) {
              const q = w.notePos(Object.assign({}, n, { state: 'live' }), tt); if (!q) continue;
              const [x, y] = R.P(q.x, q.y); nS++;
              for (const W of L.win) if (x > W.x && x < W.x + W.w && y > W.y && y < W.y + W.h) inWin++;
              const d = gx.getImageData(Math.round(x * px) - 4, Math.round(y * px) - 4, 9, 9).data; let r = 0, g = 0, b = 0;
              for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const m = d.length / 4; r /= m; g /= m; b /= m;
              const bl = lum(r, g, b), cr = (Math.max(leafL, bl) + 0.05) / (Math.min(leafL, bl) + 0.05);
              minC = Math.min(minC, cr); sumC += cr;
              minDE = Math.min(minDE, Math.hypot(r - 0x5f, g - 0xd0, b - 0x8a));
            }
            out.lanes.push({ lane, fracInWindow: +(inWin / nS).toFixed(2), minLumContrast: +minC.toFixed(2), meanLumContrast: +(sumC / nS).toFixed(2), minRgbDist: Math.round(minDE) });
          }
          return out;
        });
        // close-up of the upper play area (windows + leaves) for the eye
        await advUntil(p, 'w.songTime > 10.2', 20);
        const L = await lay(p);
        await shot(p, 'read_' + size + '_' + SHIFTS[t], await clipOf(p, 0, 0, L.VW, L.deck + 20));
      }
      await p.context().close();
    }
  }

  // ---------------- greyscale / colour-blind (deuteranopia, protanopia) ----------------
  if (on('cvd')) {
    const p = await open('d1280');
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0 0.280 0.673 0.047 0 0 -0.012 0.043 0.969 0 0 0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0 0.115 0.786 0.099 0 0 -0.004 -0.048 1.052 0 0 0 0 0 1 0"/></filter></svg>`);
    });
    const files = [], labels = [];
    for (const t of [0, 1, 2, 3]) {
      await startRun(p, { level: t, skill: 0.85 });
      await advUntil(p, 'w.songTime > 9.3');
      await advUntil(p, 'w.notes.some(n => n.kind === "gold" && n.state === "live" && n.tLaunch < w.songTime && n.time - w.songTime > 0.3)', 20);
      for (const [f, n] of [['none', 'colour'], ['grayscale(1)', 'grey'], ['url(#deut)', 'deuter'], ['url(#prot)', 'protan']]) {
        await p.evaluate(f => { document.getElementById('stage').style.filter = f === 'none' ? '' : f; }, f);
        await raf(p);
        files.push(await shot(p, '_f_v' + t + n)); labels.push(SHIFTS[t] + ' ' + n);
      }
      await p.evaluate(() => { document.getElementById('stage').style.filter = ''; });
    }
    await sheet(files, labels, 'cvd', 4, 330);
    await p.context().close();
  }

  // ---------------- custom pictures via the Change Pictures screen's file input ----------------
  if (on('custom')) {
    const pics = await sheetPage.evaluate(() => {
      const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
      const out = {};
      // an opaque "photo" of a pet (hero), a transparent blue star (leaf), a red round cat cut-out (Bolt), busy walls
      out.hero = mk(400, 300, (g, w, h) => { g.fillStyle = '#6aa0d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a5a3a'; g.beginPath(); g.ellipse(200, 170, 110, 100, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(160, 150, 18, 0, 7); g.arc(240, 150, 18, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(160, 152, 8, 0, 7); g.arc(240, 152, 8, 0, 7); g.fill(); });
      out.leaf = mk(200, 200, (g) => { g.fillStyle = '#3a6cf0'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 40 : 95; g.lineTo(100 + Math.cos(a) * r, 100 + Math.sin(a) * r); } g.fill(); });
      out.helper = mk(300, 300, (g) => { g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(150, 170, 110, 0, 7); g.fill(); g.beginPath(); g.moveTo(60, 110); g.lineTo(80, 10); g.lineTo(130, 70); g.moveTo(240, 110); g.lineTo(220, 10); g.lineTo(170, 70); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(115, 160, 16, 0, 7); g.arc(185, 160, 16, 0, 7); g.fill(); });
      const busy = (cols) => mk(1200, 800, (g, w, h) => { for (let i = 0; i < 160; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect((i * 97) % w, (i * 53) % h, 60 + (i * 31) % 200, 40 + (i * 17) % 160); } });
      out.bg_dawn = busy(['#2e8b57', '#5fd08a', '#9acd32', '#a0e0b0', '#3cb371']);   // leaf-green-heavy: the worst case
      out.bg_noon = busy(['#ffd23c', '#f8ac22', '#ffe680', '#e8901a']);
      out.bg_sunset = mk(1200, 800, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#202020'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      out.bg_night = busy(['#111133', '#334', '#ffe680', '#222244']);
      return out;
    });
    const pfiles = {};
    for (const [k, v] of Object.entries(pics)) { pfiles[k] = OUT + '/in_custom_' + k + '.png'; fs.writeFileSync(pfiles[k], Buffer.from(v.split(',')[1], 'base64')); }
    for (const size of ['d1280', 'phoneP']) {
      const p = await open(size);
      await p.click('#btnCustomize'); await p.waitForTimeout(400);
      const slots = ['hero', 'leaf', 'helper', 'bg_dawn', 'bg_noon', 'bg_sunset', 'bg_night'];
      for (const id of slots) {
        const i = await p.evaluate(id => PB.Assets.SLOTS.findIndex(s => s.id === id), id);
        const btn = p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]');
        await btn.scrollIntoViewIfNeeded();
        const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), btn.click()]);
        if (fc) await fc.setFiles(pfiles[id]); else await p.setInputFiles('#filePick', pfiles[id]);
        await p.waitForFunction(id => PB.Assets.hasCustom(id), id, { timeout: 8000 }).catch(() => errors.push('custom slot not applied: ' + id));
        await p.waitForTimeout(250);
      }
      await p.evaluate(() => { const pn = document.querySelector('#scrCustom .panel'); pn.scrollTop = 0; document.getElementById('scrCustom').scrollTop = 0; });
      await p.waitForTimeout(500);
      const files = [await shot(p, '_f_cu_screen')], labels = ['Change Pictures (all custom)'];
      await p.evaluate(() => PB.UI.back()); await p.waitForTimeout(300);
      for (let t = 0; t < 4; t++) {
        await startRun(p, { level: t, skill: 0.85 });
        await advUntil(p, 'w.songTime > 9.3');
        await advUntil(p, 'R.texts.some(x => !x.big && x.life > 0.05 && x.life < 0.1)', 6);
        files.push(await shot(p, '_f_cu' + t)); labels.push('custom ' + SHIFTS[t]);
      }
      metrics['custom_' + size] = await p.evaluate(() => ({ slots: PB.Assets.SLOTS.map(s => s.id + ':' + PB.Assets.hasCustom(s.id)) }));
      await sheet(files, labels, 'custom_' + size, size === 'phoneP' ? 5 : 3, size === 'phoneP' ? 240 : 400);
      await p.evaluate(() => PB.Assets.SLOTS.forEach(s => PB.Assets.clearCustom(s.id)));
      await p.context().close();
    }
  }

  metrics.errors = errors;
  fs.writeFileSync(MF, JSON.stringify(metrics, null, 1));
  console.log('done; errors:', errors.length, errors.slice(0, 5));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
