// Shared helpers for the visual QA scripts (tests/visual/qa_*.js). Report-only: never changes game files.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', '..', 'docs', 'reports', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = {
  ip: { viewport: { width: 393, height: 852 }, notch: { t: 59, r: 0, b: 34, l: 0 } },
  il: { viewport: { width: 852, height: 393 }, notch: { t: 0, r: 59, b: 21, l: 59 } },
  ap: { viewport: { width: 820, height: 1180 }, notch: { t: 24, r: 0, b: 20, l: 0 } },
  al: { viewport: { width: 1180, height: 820 }, notch: { t: 24, r: 0, b: 20, l: 0 } },
  se: { viewport: { width: 375, height: 667 }, notch: { t: 20, r: 0, b: 0, l: 0 } },
  wd: { viewport: { width: 1600, height: 720 }, notch: { t: 0, r: 0, b: 0, l: 0 } }
};

async function open(browser, dev) {
  const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(n => {
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = `:root { --sa-t: ${n.t}px !important; --sa-r: ${n.r}px !important; --sa-b: ${n.b}px !important; --sa-l: ${n.l}px !important; }`;
      document.head.appendChild(st);
    });
  }, dev.notch);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return { ctx, page, errors };
}
const until = (page, fn, arg, t = 60000) => page.waitForFunction(fn, arg, { timeout: t, polling: 'raf' });
const freeze = async page => { await page.evaluate(() => CR.debug.setSpeed(0.1)); await page.waitForTimeout(120); };
const speed = (page, n) => page.evaluate(n => CR.debug.setSpeed(n), n);

/** In-page geometry audit (logical px): islands vs HUD / bubble / map / slingshot / shoreline / safe area; bubble overflow. */
async function audit(page) {
  return page.evaluate(() => {
    const w = CR.debug.world, L = w.layout, v = CR.debug.view();
    const rectOf = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).display === 'none' || el.classList.contains('hidden')) return null; return { x0: (r.left - v.left) / v.s, y0: (r.top - v.top) / v.s, x1: (r.right - v.left) / v.s, y1: (r.bottom - v.top) / v.s }; };
    const bx = b => b && { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
    const hud = rectOf(document.getElementById('hud')), bubble = rectOf(document.getElementById('bubble'));
    const map = L.map ? { x0: L.map.x0, y0: L.map.y0, x1: L.map.x1, y1: L.map.y1 } : null, sling = bx(L.slingBox);
    const isles = (w.isles || []).filter(m => ['rest', 'stone', 'docked'].includes(m.state)).map(m => {
      const sc = m.scale || 1;
      return { id: m.id, state: m.state, x: Math.round(m.x), y: Math.round(m.y), x0: m.x - 0.5 * L.S * sc, x1: m.x + 0.5 * L.S * sc, y0: m.y - (m.state === 'stone' ? 0.17 * L.S : L.itemH) * sc, y1: m.y + 0.30 * L.S * sc };
    });
    const ov = (a, b) => { if (!a || !b) return null; const ww = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), hh = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return ww > 0 && hh > 0 ? `${Math.round(ww)}×${Math.round(hh)}` : null; };
    const issues = [];
    const safe = { x0: L.ins.left, y0: L.ins.top, x1: L.W - L.ins.right, y1: L.H - L.ins.bottom };
    for (const m of isles) {
      let o;
      if ((o = ov(m, hud))) issues.push(`isle ${m.id} × HUD ${o}`);
      if ((o = ov(m, bubble))) issues.push(`isle ${m.id} × bubble ${o}`);
      if ((o = ov(m, map))) issues.push(`isle ${m.id} × map ${o}`);
      if ((o = ov(m, sling))) issues.push(`isle ${m.id} × slingBox ${o}`);
      if (m.y + 0.2 * L.S > L.canopyY) issues.push(`isle ${m.id} foot ${Math.round(m.y + 0.2 * L.S - L.canopyY)} px under shoreline`);
      if (m.y0 < L.horizonY - L.itemH) issues.push(`isle ${m.id} thing top ${Math.round(L.horizonY - m.y0)} px above horizon`);
      if (m.x0 < safe.x0 || m.x1 > safe.x1 || m.y0 < safe.y0) issues.push(`isle ${m.id} outside safe (x0 ${Math.round(m.x0)} x1 ${Math.round(m.x1)} y0 ${Math.round(m.y0)})`);
      for (const n of isles) if (n.id > m.id && (o = ov(m, n)) && !(m.state === 'stone' && n.state === 'stone')) issues.push(`isle ${m.id}(${m.state}) × ${n.id}(${n.state}) ${o}`);
    }
    let o2; if ((o2 = ov(hud, bubble))) issues.push(`HUD × bubble ${o2}`);
    if (hud && (hud.y0 < safe.y0 - 0.5 || hud.x1 > safe.x1 + 0.5)) issues.push('HUD outside safe');
    if (bubble && (bubble.y0 < safe.y0 - 0.5 || bubble.x0 < safe.x0 - 0.5 || bubble.x1 > safe.x1 + 0.5)) issues.push('bubble outside safe');
    const bub = document.getElementById('bubble'), bt = document.getElementById('bubbleText');
    let clip = null;
    if (bubble && bt) { if (bub.scrollHeight > bub.clientHeight + 1 || bub.scrollWidth > bub.clientWidth + 1 || bt.scrollWidth > bt.clientWidth + 1) clip = { sh: bub.scrollHeight, ch: bub.clientHeight, sw: bub.scrollWidth, cw: bub.clientWidth }; }
    if (clip) issues.push('bubble text overflow ' + JSON.stringify(clip));
    const fs = bt ? parseFloat(getComputedStyle(bt).fontSize) : 0;
    let rb = null; try { const r = w.rocket, c = w._com(); rb = { x: Math.round(c.x), y: Math.round(c.y), rot: +r.rot.toFixed(2), state: r.state }; } catch (e) {}
    if (rb && (rb.x < 0 || rb.x > L.W || rb.y < 0 || rb.y > L.H)) issues.push(`rocket off-screen ${rb.x},${rb.y}`);
    return { W: L.W, H: L.H, s: +v.s.toFixed(3), ins: L.ins, S: L.S, itemH: L.itemH, itemCss: +(L.itemH * v.s).toFixed(1), hitRcss: +(L.hitR * v.s).toFixed(1), horizonY: L.horizonY, canopyY: L.canopyY,
      hud, bubble, map, sling, isles, rocket: rb, issues, text: bt ? bt.textContent : '', bubbleFont: fs };
  });
}

/** DOM overflow / clipping / size audit of a screen (CSS px). */
async function domAudit(page, id) {
  return page.evaluate(id => {
    const s = document.getElementById(id); if (!s) return null;
    const W = innerWidth, H = innerHeight, over = [], out = [], small = [];
    s.querySelectorAll('*').forEach(e => {
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') return;
      const t = (e.textContent || '').trim().slice(0, 28);
      if (e.children.length === 0 && t && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && e.clientWidth > 0) over.push(`${e.id || e.className}: "${t}" ${e.scrollWidth}/${e.clientWidth}×${e.scrollHeight}/${e.clientHeight}`);
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${e.id || e.className}: [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
      if ((e.tagName === 'BUTTON' || e.getAttribute('role') === 'button') && (r.width < 44 || r.height < 44)) small.push(`${e.id || e.className}: ${Math.round(r.width)}×${Math.round(r.height)}`);
    });
    const btns = [...s.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width).map(b => { const r = b.getBoundingClientRect(); return `${b.id || b.className}:${Math.round(r.width)}×${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)}`; });
    // pairwise overlap of visible buttons
    const bl = [...s.querySelectorAll('button')].map(b => [b, b.getBoundingClientRect()]).filter(x => x[1].width);
    const ovl = [];
    for (let i = 0; i < bl.length; i++) for (let j = i + 1; j < bl.length; j++) { const a = bl[i][1], b = bl[j][1]; if (bl[i][0].contains(bl[j][0]) || bl[j][0].contains(bl[i][0])) continue; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) ovl.push(`${bl[i][0].id || bl[i][0].className} × ${bl[j][0].id || bl[j][0].className}`); }
    return { over, out: out.slice(0, 10), small, ovl, btns };
  }, id);
}

/** In-page: sample canvas pixels of each resting island's landing circle and its thing; contrast thing colour vs circle. */
async function samplePads(page) {
  return page.evaluate(() => {
    const w = CR.debug.world, L = w.layout, c = document.getElementById('game'), g = c.getContext('2d');
    const rs = c.width / L.W, P = CR.PALETTE || {};
    const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
    const out = [];
    for (const m of w.isles || []) {
      if (m.state !== 'rest') continue;
      const th = m.thing || {};
      // the landing circle: a ring of samples just beside the thing's foot (y ≈ m.y), median by brightness
      const pads = [];
      for (const dx of [-0.34, -0.30, 0.30, 0.34]) for (const dy of [-0.02, 0.02]) { const d = g.getImageData(Math.round((m.x + dx * L.S) * rs), Math.round((m.y + dy * L.S) * rs), 1, 1).data; pads.push([d[0], d[1], d[2]]); }
      pads.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
      const pad = pads[Math.floor(pads.length / 2)];
      let thing = null, n = 0, hex = null;
      if (th.color && P[th.color]) {
        hex = P[th.color].base; const t = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
        const ih = L.itemH, x0 = Math.round((m.x - 0.5 * ih) * rs), y0 = Math.round((m.y - 1.1 * ih) * rs), ww = Math.round(ih * rs), hh = Math.round(1.1 * ih * rs);
        const d = g.getImageData(x0, y0, ww, hh).data, hits = [];
        for (let i = 0; i < d.length; i += 4) { const e = Math.hypot(d[i] - t[0], d[i + 1] - t[1], d[i + 2] - t[2]); if (e < 60) hits.push([d[i], d[i + 1], d[i + 2], e]); }
        hits.sort((a, b) => a[3] - b[3]); n = hits.length; thing = n ? hits[Math.floor(n / 2)].slice(0, 3) : null;
      }
      out.push({ id: m.id, kind: th.kind, color: th.color, hex, obj: th.obj || th.shape || th.animal, pad, thing, n, cr: thing ? cr(thing, pad) : null, crBase: hex ? cr([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)], pad) : null });
    }
    return { mood: CR.debug.weather.ambient && CR.debug.weather.ambient.mood, out };
  });
}

/** Slingshot / rocket / Coco geometry during a pull (logical px). */
async function slingInfo(page) {
  return page.evaluate(() => {
    const w = CR.debug.world, L = w.layout, r = w.rocket, s = w.sling, c = w._com();
    const h = L.rocketH * (r.sy || 1), noseX = c.x + (h - L.rocketLc) * Math.sin(r.rot), noseY = c.y - (h - L.rocketLc) * Math.cos(r.rot);
    const tailX = c.x - L.rocketLc * Math.sin(r.rot), tailY = c.y + L.rocketLc * Math.cos(r.rot);
    const pts = [[noseX, noseY], [tailX, tailY]];
    const off = pts.some(([x, y]) => x < L.ins.left || x > L.W - L.ins.right || y < L.ins.top || y > L.H - L.ins.bottom);
    const pull = Math.hypot(s.px || 0, s.py || 0);
    return { com: [Math.round(c.x), Math.round(c.y)], rot: +r.rot.toFixed(2), rotDeg: Math.round(r.rot * 180 / Math.PI), nose: [Math.round(noseX), Math.round(noseY)], tail: [Math.round(tailX), Math.round(tailY)],
      pull: Math.round(pull), px: Math.round(s.px || 0), py: Math.round(s.py || 0), pouch: s.pouch ? [Math.round(s.pouch.x || 0), Math.round(s.pouch.y || 0)] : null, aimId: s.aimId, snapped: s.snapped,
      posts: [L.sling.lx, L.sling.ly, L.sling.rx, L.sling.ry], W: L.W, H: L.H, offScreen: off, state: r.state };
  });
}

module.exports = { chromium, path, fs, serve, OUT, DEVICES, open, until, freeze, speed, audit, domAudit, samplePads, slingInfo };
