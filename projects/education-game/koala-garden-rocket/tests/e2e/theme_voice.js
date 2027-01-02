// Re-theme QA (Mika's Garden Rocket): every surprise (robin / possum / winter snowflakes) tapped with a REAL CDP touch in
// EN and VI logs its city voice line; the voice log + DOM text of a short bot session per language have no words of the
// jungle game this was re-themed from (the monkey's home answer "in the jungle" / "rừng rậm" is allowed); zero 404s /
// console errors / page errors.   node tests/e2e/theme_voice.js
const { chromium } = require('playwright');
const serve = require('./serve');

// re-theme guard: old city/bunny game words + the older jungle game words (garden re-theme 2027-01-02)
const LEAK_EN = /jungle|\bbears?\b|coconut|toucan|treehouse|bamboo|firefl|gibbon|\bvine\b|\blianas?\b|\bbunn(y|ies)\b|\bcity\b|\bstreets?\b|\brooftops?\b|\blanterns?\b|\bcarrots?\b|\bkites?\b|\bdrums?\b|pigeon|squirrel|\bBibo\b/i;
const LEAK_VI = /(^|[^\p{L}])(rừng|gấu(?! túi)|dừa|tu căng|nhà trên cây|nhà cây|đom đóm|vượn|dây leo|thỏ|thành phố|mái nhà|đèn lồng|cà rốt|diều|trống|bồ câu|sóc)(?![\p{L}])/iu;
const leaks = t => { const x = String(t).replace(/\b(in |to |the |from )*the jungle\b/gi, '').replace(/(ở |trong |sống )*rừng rậm|trong rừng/giu, ''); return LEAK_EN.test(x) || LEAK_VI.test(x); };
const DEV = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const results = [];
const rec = (name, ok, detail) => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  — ' + detail}`); };

const INIT = () => {
  window.__said = [];
  const KG = window.KG = window.KG || {};
  let voice;
  Object.defineProperty(KG, 'Voice', { configurable: true, get: () => voice, set: v => {
    voice = v;
    if (v && v.say && !v.say.__w) { const o = v.say; v.say = function (text, opts) { window.__said.push({ text: String(text), tag: opts && opts.tag }); return o.apply(this, arguments); }; v.say.__w = true; }
  } });
};

async function newPage(browser, errors) {
  const ctx = await browser.newContext(DEV);
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e).split('\n').slice(0, 4).join(' <')));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  page.on('requestfailed', r => errors.push('requestfailed ' + r.url()));
  return { ctx, page, cdp: await ctx.newCDPSession(page) };
}
async function tap(cdp, p, hold = 70) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
  await new Promise(r => setTimeout(r, hold));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function surprise(browser, url, lang, kind, level, off) {
  const errors = [], { ctx, page, cdp } = await newPage(browser, errors);
  const name = `surprise ${kind} ${lang} (?level=${level})`;
  try {
    // ?level=N reaches the chapter; the surprise round is forced to round 0 so it shows quickly
    await page.goto(`${url}?seed=${17 + level}&age=3&lang=${lang}&level=${level}&novoice=1`);
    await page.waitForFunction(() => window.KG && KG.debug && KG.debug.mode === 'title' && KG.debug.world, null, { timeout: 20000 });
    await page.evaluate(([off]) => { KG.debug.startGame(); const w = KG.debug.world; w._surpriseRound = w.round; w._surpriseOff = off; }, [off]);
    const lv = await page.evaluate(() => KG.debug.world.level);
    await page.evaluate(() => KG.debug.setSpeed(3));
    // the surprise round is round 1 at the earliest: let the bot finish round 0, then stop it
    await page.evaluate(() => { const w = KG.debug.world; w._surpriseRound = w.round + 1; KG.debug.setBot(true, 1); });
    await page.waitForFunction(r => KG.debug.world.round >= r, await page.evaluate(() => KG.debug.world.round + 1), { timeout: 60000, polling: 200 });
    await page.evaluate(() => KG.debug.setBot(false));
    await page.waitForFunction(f => !!KG.debug[f]() && KG.debug.world.interactive, kind + 'Screen', { timeout: 30000, polling: 'raf' }).catch(() => {});
    const sp = await page.evaluate(() => KG.debug.world.surprise);
    const s = await page.evaluate(f => KG.debug[f](), kind + 'Screen');
    if (!s) { rec(name, kind !== 'robin' && sp !== kind, `no ${kind} on screen (world.surprise=${sp}, level ${lv})`); await ctx.close(); return; }
    await page.evaluate(() => KG.debug.setSpeed(1));
    const n0 = await page.evaluate(() => window.__said.length);
    await page.waitForTimeout(2200);   // the tap line needs a quiet moment (main.js: lastTapSay / quiet()) — droppable by design
    await page.waitForFunction(f => !(KG.Voice.isSpeaking && KG.Voice.isSpeaking()) && !!KG.debug[f](), kind + 'Screen', { timeout: 15000, polling: 'raf' }).catch(() => {});
    const s2 = await page.evaluate(f => KG.debug[f](), kind + 'Screen');
    const tapsBefore = await page.evaluate(k => KG.debug.stats[k + 'Taps'], kind);
    if (s2) await tap(cdp, s2);
    await page.waitForTimeout(1500);
    // the tap line is droppable while a prompt is still protected (VOICE §3): tap again a little later (up to 3 more times)
    for (let k = 0; k < 3; k++) {
      const got = await page.evaluate(([k2, lang]) => { const L = [].concat(KG.I18N.raw(lang, k2 + '.tap') || []); return window.__said.some(x => L.includes(x.text)); }, [kind, lang]);
      const s3 = await page.evaluate(f => KG.debug[f](), kind + 'Screen');
      if (got || !s3) break;
      await page.waitForTimeout(2500); await tap(cdp, s3); await page.waitForTimeout(1500);
    }
    const r = await page.evaluate(([k, lang, n0]) => ({
      taps: KG.debug.stats[k + 'Taps'], said: window.__said.map(x => x.text),
      tapLines: [].concat(KG.I18N.raw(lang, k + '.tap') || []), supLines: [].concat(KG.I18N.raw(lang, 'surprise.' + k) || []),
      log: (KG.debug.voiceLog || []).map(x => x.text) }), [kind, lang, n0]);
    const heard = r.said.concat(r.log);
    const sup = heard.find(t => r.supLines.includes(t)), tl = heard.find(t => r.tapLines.includes(t));
    const leak = heard.filter(leaks);
    const ok = r.taps > tapsBefore && !!tl && leak.length === 0 && errors.length === 0;
    rec(name, ok, JSON.stringify({ last: r.said.slice(-4), level: lv, tapped: r.taps - tapsBefore, surpriseLine: sup || null, tapLine: tl || null, leak, errors: errors.slice(0, 3) }));
    if (ok) console.log(`      "${sup || '(surprise line dropped — droppable)'}" / "${tl}"`);
  } catch (e) { rec(name, false, 'exception: ' + e.message.split('\n')[0] + ' ' + errors.slice(0, 2).join(' | ')); }
  await ctx.close();
}

async function botLeak(browser, url, lang) {
  const errors = [], { ctx, page } = await newPage(browser, errors);
  const name = `bot session voice + DOM leak scan ${lang}`;
  try {
    await page.goto(`${url}?bot=1&speed=10&autostart=1&mute=1&age=4&lang=${lang}&seed=31`);
    await page.waitForFunction(() => window.KG && KG.debug && KG.debug.mode === 'done', null, { timeout: 600000, polling: 500 });
    const r = await page.evaluate(() => {
      const dom = []; document.querySelectorAll('body *').forEach(el => { for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) dom.push(n.textContent.trim()); ['aria-label', 'title', 'placeholder', 'alt'].forEach(a => { const v = el.getAttribute(a); if (v) dom.push(v); }); });
      return { said: window.__said.map(x => x.text), log: KG.debug.voiceLog.map(x => x.text), dom: dom.concat(document.title) };
    });
    const bad = [...new Set(r.said.concat(r.log, r.dom).filter(leaks))];
    rec(name, bad.length === 0 && errors.length === 0, JSON.stringify({ leaks: bad.slice(0, 8), errors: errors.slice(0, 3) }));
    console.log(`      ${r.log.length} voice-log lines, ${r.said.length} said, ${r.dom.length} DOM strings scanned`);
  } catch (e) { rec(name, false, 'exception: ' + e.message.split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const lang of (process.env.LANGS || 'en,vi').split(',')) {
      await surprise(browser, srv.url, lang, 'robin', 0, 0);
      if (!process.env.ROBIN_ONLY) await surprise(browser, srv.url, lang, 'possum', 0, 1);
      if (!process.env.ROBIN_ONLY) await surprise(browser, srv.url, lang, 'snowflakes', 3, 0);
    }
    if (!process.env.SKIP_BOT) await Promise.all(['en', 'vi'].map(l => botLeak(browser, srv.url, l)));
  } finally { await browser.close(); srv.close(); }
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})();
