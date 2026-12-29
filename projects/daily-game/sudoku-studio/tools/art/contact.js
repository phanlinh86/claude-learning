#!/usr/bin/env node
// Art QA: renders contact sheets of the generated art to docs/art/*.png.  node tools/art/contact.js
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(ROOT, 'docs', 'art');
const pal = JSON.parse(fs.readFileSync(path.join(OUT, 'palette.json'), 'utf8'));
const uri = (rel) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64');

function board(p, size) {                                    // mock 9×9 board with a few digits-as-dots
  let lines = '';
  for (let k = 1; k < 9; k++) {
    const w = k % 3 ? 1 : 2.5, c = k % 3 ? p.grid : p.box, x = (k / 9 * 100).toFixed(3);
    lines += `<div style="position:absolute;left:${x}%;top:0;bottom:0;width:${w}px;margin-left:-${w / 2}px;background:${c}"></div>`;
    lines += `<div style="position:absolute;top:${x}%;left:0;right:0;height:${w}px;margin-top:-${w / 2}px;background:${c}"></div>`;
  }
  const cell = (r, c, bg) => `<div style="position:absolute;left:${c / 9 * 100}%;top:${r / 9 * 100}%;width:${100 / 9}%;height:${100 / 9}%;background:${bg}"></div>`;
  let tints = '';
  for (let i = 0; i < 9; i++) { tints += cell(4, i, p.peer) + cell(i, 4, p.peer); }
  tints += cell(4, 4, p.select) + cell(1, 7, p.same) + cell(7, 1, p.same);
  const dig = (r, c, col, t) => `<div style="position:absolute;left:${c / 9 * 100}%;top:${r / 9 * 100}%;width:${100 / 9}%;height:${100 / 9}%;display:flex;align-items:center;justify-content:center;font:${t === 'b' ? 700 : 500} ${size / 16}px system-ui,sans-serif;color:${col}">${'123456789'[(r * 4 + c * 7) % 9]}</div>`;
  let d = '';
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if ((r * 5 + c * 3) % 7 < 3) d += dig(r, c, p.given, 'b');
  d += dig(4, 4, p.ink) + dig(2, 2, p.ink) + dig(6, 5, p.conflict);
  return `<div style="position:relative;width:${size}px;height:${size}px;background:${p.board};border-radius:${size * .03}px;border:2.5px solid ${p.box};box-shadow:0 8px 30px rgba(0,0,0,.18);overflow:hidden">${tints}${lines}${d}</div>`;
}
function frame(theme, w, h, sc) {
  const p = pal[theme], portrait = h > w;
  const bs = portrait ? w * .94 : Math.min(h * .82, w * .55);
  const pad = Array.from({ length: 9 }, (_, i) => `<div style="flex:1;aspect-ratio:1;max-width:${bs / 9}px;background:${p.padBg};border:1px solid ${p.padBorder};border-radius:8px;color:${p.padText};font:600 ${bs / 18}px system-ui;display:flex;align-items:center;justify-content:center">${i + 1}</div>`).join('');
  const body = portrait
    ? `<div style="position:absolute;left:0;right:0;top:${h * .1}px;display:flex;flex-direction:column;align-items:center;gap:${h * .03}px">${board(p, bs)}<div style="display:flex;gap:6px;width:${bs}px">${pad}</div></div>`
    : `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${board(p, bs)}</div>`;
  return `<div style="width:${w * sc}px;height:${h * sc}px;overflow:hidden;border-radius:6px;box-shadow:0 0 0 1px #0003">
    <div style="position:relative;width:${w}px;height:${h}px;transform:scale(${sc});transform-origin:0 0;background:url(${uri(`themes/${theme}.svg`)}) center/cover">${body}</div></div>
    <div style="font:12px system-ui;color:#555;margin:2px 0 10px">${theme} ${w}×${h}</div>`;
}
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const shot = async (name, html, width) => {
    await page.setViewportSize({ width, height: 400 });
    await page.setContent(`<html><body style="margin:0;padding:12px;background:#f2f2f2">${html}</body></html>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, name), fullPage: true });
    console.log('wrote docs/art/' + name);
  };
  const only = process.argv[2];
  for (const t of ['paper', 'sea', 'forest', 'night']) {
    if (only && only !== t) continue;
    await shot(`theme-${t}.png`, `<div style="display:flex;gap:14px;align-items:flex-start">
      <div>${frame(t, 390, 844, .55)}</div><div>${frame(t, 1024, 768, .5)}</div><div>${frame(t, 1280, 720, .45)}</div></div>
      <div>${frame(t, 2560, 1080, .5)}</div>`, 1400);
  }
  if (!only || only === 'misc') {
    const icon = uri('icon.svg');
    const parts = fs.readdirSync(path.join(A, 'particles')).map(f => f.replace('.svg', ''));
    const uis = fs.readdirSync(path.join(A, 'ui')).map(f => f.replace('.svg', ''));
    const raw = (rel) => fs.readFileSync(path.join(A, rel), 'utf8');
    const strip = (bg) => `<div style="display:flex;flex-wrap:wrap;gap:10px;background:${bg};padding:12px;border-radius:8px">` +
      parts.map(n => `<div style="text-align:center;font:11px system-ui;color:#888"><img src="${uri(`particles/${n}.svg`)}" width="128" height="128" style="display:block;background:${bg === '#fff' ? '#d7c7ad' : 'transparent'}"><span>${n}</span></div>`).join('') + `</div>`;
    const icons = (sz, color, bg) => `<div style="display:flex;flex-wrap:wrap;gap:${sz / 2}px;color:${color};background:${bg};padding:12px;border-radius:8px;align-items:center">` +
      uis.map(n => `<div style="text-align:center;font:10px system-ui;color:#888"><div style="width:${sz}px;height:${sz}px;color:${color}">${raw(`ui/${n}.svg`).replace('width="24" height="24"', `width="${sz}" height="${sz}"`)}</div>${sz > 30 ? n : ''}</div>`).join('') + `</div>`;
    await shot('icon-logo-ui.png', `
      <div style="display:flex;gap:24px;align-items:flex-end;margin-bottom:14px">
        ${[32, 64, 180].map(s => `<img src="${icon}" width="${s}" height="${s}">`).join('')}
        <div style="background:#F3EBDD;padding:10px;border-radius:8px"><img src="${uri('logo.svg')}" width="640" height="160"></div>
        <div style="background:#1B1C3E;padding:10px;border-radius:8px"><img src="${uri('logo.svg')}" width="320" height="80"></div></div>
      ${icons(24, '#2B2A33', '#fff')}<div style="height:8px"></div>${icons(48, '#2B2A33', '#fff')}<div style="height:8px"></div>${icons(48, '#EEF0FF', '#23264D')}`, 1400);
    await shot('particles.png', `<div style="font:12px system-ui">particles 4× on light (with a tan backing so white shapes show) and on dark</div>${strip('#fff')}<div style="height:10px"></div>${strip('#1B1C3E')}`, 1400);
  }
  await browser.close();
})();
