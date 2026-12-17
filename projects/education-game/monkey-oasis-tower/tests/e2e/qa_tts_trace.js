// Functional QA: timeline of fake-TTS utterances vs world events (speed 1, bot) — where are lines cancelled / blank?
//   node tests/e2e/qa_tts_trace.js [age] [lang] [levels]
const { chromium } = require('playwright');
const serve = require('./serve');
const age = +process.argv[2] || 4, lang = process.argv[3] || 'en', levels = +process.argv[4] || 1;
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__tl = []; const T = () => Math.round(performance.now());
    function U(t) { this.text = t; }
    window.SpeechSynthesisUtterance = U;
    const synth = { speaking: false, paused: false, pending: false, _cur: null,
      getVoices() { return [{ name: 'Samantha', lang: 'en-US', localService: true, default: true }, { name: 'Linh', lang: 'vi-VN', localService: true }]; },
      addEventListener() {}, removeEventListener() {},
      speak(u) { this._cur = u; this.speaking = true; window.__tl.push([T(), 'SAY', JSON.stringify(u.text)]);
        setTimeout(() => { if (this._cur === u && u.onstart) u.onstart({}); }, 30);
        u._tm = setTimeout(() => { if (this._cur !== u) return; this._cur = null; this.speaking = false; window.__tl.push([T(), 'end', u.text.slice(0, 40)]); if (u.onend) u.onend({}); }, 350 + 65 * u.text.length); },
      cancel() { const u = this._cur; if (u) { clearTimeout(u._tm); this._cur = null; this.speaking = false; window.__tl.push([T(), 'CANCEL', u.text.slice(0, 50)]); if (u.onerror) u.onerror({ error: 'interrupted' }); } },
      pause() {}, resume() {} };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(srv.url + `?seed=5&age=${age}&lang=${lang}`);
  await page.waitForFunction(() => window.OT && OT.debug && OT.debug.mode === 'title');
  await page.evaluate(() => {
    const w = OT.debug.world, o = w._emit, T = () => Math.round(performance.now());
    const KEEP = new Set(['level', 'round', 'ask', 'tapPiece', 'stack', 'wrong', 'towerDone', 'superHop', 'sprinkles', 'roundDone', 'talk', 'talkAsk', 'talkResult', 'levelDone', 'gust', 'bird', 'hint', 'idle', 'hook']);
    w._emit = function (e) { if (KEEP.has(e.type)) window.__tl.push([T(), 'ev', e.type + (e.promptKey ? ' ' + e.promptKey : '')]); return o.call(this, e); };
    const vs = OT.Voice.say; OT.Voice.say = function (t, op) { window.__tl.push([T(), 'say()', JSON.stringify(t) + (op && op.interrupt ? ' [interrupt]' : '') + (op && op.priority ? ' [prio]' : '')]); return vs.apply(this, arguments); };
  });
  const b = await page.locator('#btnPlay').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.evaluate(() => OT.debug.setBot(true, 0.7));
  await page.waitForFunction(l => OT.debug.world.level >= l || OT.debug.mode === 'done', levels, { timeout: 600000, polling: 1000 });
  await sleep(1500);
  const tl = await page.evaluate(() => window.__tl);
  const t0 = tl[0][0];
  // print every cancel / blank with 8 lines of context
  const idx = tl.map((r, i) => (r[1] === 'CANCEL' || (r[1] === 'SAY' && !JSON.parse(r[2]).trim())) ? i : -1).filter(i => i >= 0);
  const shown = new Set();
  for (const i of idx) { for (let k = Math.max(0, i - 9); k <= Math.min(tl.length - 1, i + 2); k++) if (!shown.has(k)) { shown.add(k); console.log(String(tl[k][0] - t0).padStart(7), tl[k][1].padEnd(7), tl[k][2]); } console.log('   ----'); }
  console.log('cancels', idx.length, 'of', tl.filter(r => r[1] === 'SAY').length, 'utterances; errors', errs);
  await browser.close(); srv.close();
})();
