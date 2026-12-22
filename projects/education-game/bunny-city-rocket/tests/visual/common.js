// Shared helpers for the visual QA scripts (tests/visual/*). Report-only: never changes game files.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = process.env.OUT || path.join(__dirname, '..', '..', 'docs', 'reports', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = {
  ip: { name: 'ip', viewport: { width: 393, height: 852 }, notch: { t: 59, r: 0, b: 34, l: 0 } },
  il: { name: 'il', viewport: { width: 852, height: 393 }, notch: { t: 0, r: 59, b: 21, l: 59 } },
  ap: { name: 'ap', viewport: { width: 820, height: 1180 }, notch: { t: 24, r: 0, b: 20, l: 0 } },
  al: { name: 'al', viewport: { width: 1180, height: 820 }, notch: { t: 24, r: 0, b: 20, l: 0 } }
};

async function open(browser, dev, { notch = true } = {}) {
  const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  if (notch) await ctx.addInitScript(n => {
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
const freeze = page => page.evaluate(() => BC.debug.setSpeed(0.1));
const speed = (page, n) => page.evaluate(n => BC.debug.setSpeed(n), n);

/** In-page: geometry + overlap audit of the current frame (logical px). */
async function audit(page) {
  return page.evaluate(() => {
    const w = BC.debug.world, L = w.layout, v = BC.debug.view();
    const rectOf = el => { const r = el.getBoundingClientRect(); if (!r.width) return null; return { x0: (r.left - v.left) / v.s, y0: (r.top - v.top) / v.s, x1: (r.right - v.left) / v.s, y1: (r.bottom - v.top) / v.s }; };
    const hud = rectOf(document.getElementById('hud')), bub = document.getElementById('bubble');
    const bubble = bub && !bub.classList.contains('hidden') ? rectOf(bub) : null;
    const isles = (w.isles || []).filter(m => m.state !== 'hidden' && m.state !== 'gone').map(m => {
      const sc = m.scale || 1;
      return { id: m.id, state: m.state, x: m.x, y: m.y, x0: m.x - 0.5 * L.S * sc, x1: m.x + 0.5 * L.S * sc, y0: m.y - (m.state === 'stone' ? 0.17 * L.S : L.itemH) * sc, y1: m.y + 0.45 * L.S * sc };
    });
    const ov = (a, b) => a && b ? Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0 ? { w: Math.round(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)), h: Math.round(Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) } : null : null;
    const issues = [];
    const vb = L.vineBox ? { x0: L.vineBox.x0 != null ? L.vineBox.x0 : L.vineBox.x, y0: L.vineBox.y0 != null ? L.vineBox.y0 : L.vineBox.y, x1: L.vineBox.x1 != null ? L.vineBox.x1 : L.vineBox.x + L.vineBox.w, y1: L.vineBox.y1 != null ? L.vineBox.y1 : L.vineBox.y + L.vineBox.h } : null;
    const safe = { x0: L.ins.left, y0: L.ins.top, x1: L.W - L.ins.right, y1: L.H - L.ins.bottom };
    let rb = null; try { const b = w.rocketBox(); rb = { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }; } catch (e) {}
    for (const m of isles) {
      if (m.state !== 'rest' && m.state !== 'stone' && m.state !== 'docked') continue;
      const o1 = ov(m, hud); if (o1) issues.push(`isle ${m.id} × HUD ${o1.w}×${o1.h}`);
      const o2 = ov(m, bubble); if (o2) issues.push(`isle ${m.id} × bubble ${o2.w}×${o2.h}`);
      const o3 = ov(m, vb); if (o3) issues.push(`isle ${m.id} × vineBox ${o3.w}×${o3.h}`);
      if (m.y1 > L.canopyY - 0) issues.push(`isle ${m.id} roots ${Math.round(m.y1 - L.canopyY)} px below canopyY`);
      if (m.x0 < safe.x0 || m.x1 > safe.x1 || m.y0 < safe.y0) issues.push(`isle ${m.id} outside safe area (x0 ${Math.round(m.x0)} x1 ${Math.round(m.x1)} y0 ${Math.round(m.y0)})`);
      if (m.state === 'rest' && rb && w.rocket.on !== m.id) { const o = ov(m, rb); if (o) issues.push(`isle ${m.id} × rocket ${o.w}×${o.h}`); }
      for (const n of isles) if (n.id > m.id && (n.state === 'rest' || n.state === 'stone' || n.state === 'docked')) { const o = ov(m, n); if (o && !(m.state === 'stone' && n.state === 'stone')) issues.push(`isle ${m.id}(${m.state}) × isle ${n.id}(${n.state}) ${o.w}×${o.h}`); }
    }
    if (hud && (hud.y0 < safe.y0 - 0.5 || hud.x1 > safe.x1 + 0.5)) issues.push(`HUD outside safe area ${JSON.stringify(hud)}`);
    if (bubble && (bubble.y0 < safe.y0 - 0.5 || bubble.x0 < safe.x0 - 0.5 || bubble.x1 > safe.x1 + 0.5)) issues.push(`bubble outside safe area`);
    // bubble text clipping
    let clip = null; if (bub && bubble) { const t = document.getElementById('bubbleText'); if (bub.scrollHeight > bub.clientHeight + 1 || bub.scrollWidth > bub.clientWidth + 1) clip = { sh: bub.scrollHeight, ch: bub.clientHeight, sw: bub.scrollWidth, cw: bub.clientWidth }; }
    if (clip) issues.push('bubble text overflow ' + JSON.stringify(clip));
    // isle hit size in CSS px and logical
    return { W: L.W, H: L.H, ins: L.ins, S: L.S, itemH: L.itemH, hitR: L.hitR, canopyY: L.canopyY, scale: v.s, hud, bubble, vineBox: vb, isles, rocket: rb, rot: w.rocket && w.rocket.rot, rstate: w.rocket && w.rocket.state, issues, text: bub ? bub.textContent : '' };
  });
}

/** In-page: sample the canvas pixels of each resting isle's pad and thing (logical coords → canvas px). */
async function samplePads(page) {
  return page.evaluate(() => {
    const w = BC.debug.world, L = w.layout, c = document.getElementById('game'), g = c.getContext('2d');
    const rs = c.width / L.W, P = BC.PALETTE || {};
    const px = (x, y) => { const d = g.getImageData(Math.round(x * rs), Math.round(y * rs), 1, 1).data; return [d[0], d[1], d[2]]; };
    const out = [];
    for (const m of w.isles || []) {
      if (m.state !== 'rest') continue;
      const pads = [];
      for (const dx of [-0.30, -0.26, 0.26, 0.30]) for (const dy of [-0.01, 0.02]) pads.push(px(m.x + dx * L.S, m.y + dy * L.S));
      pads.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
      const pad = pads[Math.floor(pads.length / 2)];
      const th = m.thing || {}; let col = null, best = null;
      const hex = th.color && P[th.color] ? (Array.isArray(P[th.color]) ? P[th.color][0] : (P[th.color].base || P[th.color])) : null;
      if (hex && typeof hex === 'string') {
        const t = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
        const ih = L.itemH, x0 = Math.round((m.x - 0.45 * ih) * rs), y0 = Math.round((m.y - ih) * rs), ww = Math.round(0.9 * ih * rs), hh = Math.round(ih * rs);
        const d = g.getImageData(x0, y0, ww, hh).data; const hits = [];
        for (let i = 0; i < d.length; i += 4) { const e = Math.hypot(d[i] - t[0], d[i + 1] - t[1], d[i + 2] - t[2]); if (e < 70) hits.push([d[i], d[i + 1], d[i + 2], e]); }
        hits.sort((a, b) => a[3] - b[3]); best = hits.length ? hits[Math.floor(hits.length / 2)].slice(0, 3) : null; col = { hex, n: hits.length };
      }
      out.push({ id: m.id, kind: th.kind, color: th.color, obj: th.obj || th.shape, pad, thingPx: best, col });
    }
    return { mood: BC.debug.weather.ambient.mood, out };
  });
}
function lum(c) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const hex2 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

module.exports = { chromium, path, fs, serve, OUT, DEVICES, open, until, freeze, speed, audit, samplePads, contrast, lum, hex2 };
