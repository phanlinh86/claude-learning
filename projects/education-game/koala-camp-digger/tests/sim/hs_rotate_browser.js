#!/usr/bin/env node
// Lala's Little Digger — REAL page: rotate iPhone landscape → portrait while a find floats to bunting slot ≥ 8 (report-only).
//   NODE_PATH=$(npm root -g) node tests/sim/hs_rotate_browser.js
'use strict';
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
(async () => {
  const srv = await serve(), browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${srv.url}?speed=4&bot=1&mute=1&age=4&seed=7&lang=en`);
  await page.waitForFunction(() => window.KD && KD.debug && KD.debug.mode === 'title', null, { timeout: 20000 });
  await page.evaluate(() => KD.debug.startGame());
  let hit = false;
  try { await page.waitForFunction(() => KD.debug.world.flying.some(f => f.slot >= 8), null, { timeout: 200000, polling: 16 }); hit = true; await page.evaluate(() => KD.debug.setSpeed(0.2)); } catch (e) {}
  const before = await page.evaluate(() => ({ slots: KD.debug.world.flying.map(f => f.slot), on: KD.debug.world.shelfItems.length }));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => { const w = KD.debug.world; return { W: w.layout.W, shelfX: w.shelfItems.map(q => Math.round(q.x)), digger: [Math.round(w.digger.x), Math.round(w.digger.y)] }; });
  console.log(JSON.stringify({ hit, before, after, errors }));
  await browser.close(); srv.close();
})();
