// QA probe 6: pause / page hidden stop speech (fake engine, voice ON) and nothing is spoken while paused; resume re-asks.
//   node tests/qa/probe_pause_voice.js
const L = require('./lib');
(async () => {
  const srv = await L.serve(); const b = await L.launch();
  const S = await L.open(b, 'iphone-portrait', { fake: { base: 250, perChar: 70, lat: 40 } }); const { page, cdp } = S;
  await L.boot(page, `${srv.url}?seed=81&age=4&lang=en`);
  await L.tapEl(cdp, page, '#btnPlay');
  await page.waitForFunction(() => BJ.debug.world.phase === 'play' && BJ.Voice.currentTag() === 'prompt', null, { timeout: 30000, polling: 50 });
  await page.waitForTimeout(300);
  const s0 = await page.evaluate(() => window.__synth.started.length);
  await L.tapEl(cdp, page, '#btnPause');
  await page.waitForTimeout(2500);
  const p = await page.evaluate(s0 => ({ startedWhilePaused: window.__synth.started.slice(s0 + 0).map(x => x.text), cut: window.__synth.cut.map(x => x.text), speaking: BJ.Voice.isSpeaking(), mode: BJ.debug.mode }), s0);
  console.log('button pause:', JSON.stringify(p));
  await L.tapEl(cdp, page, '#btnResume');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(s0 => window.__synth.started.slice(s0).map(x => x.text), s0);
  console.log('after resume started:', JSON.stringify(r));
  // hidden mid-speech
  await page.waitForFunction(() => BJ.Voice.isSpeaking(), null, { timeout: 10000, polling: 50 }).catch(() => {});
  const s1 = await page.evaluate(() => window.__synth.started.length);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(2500);
  const h = await page.evaluate(s1 => ({ started: window.__synth.started.slice(s1).map(x => x.text), speaking: BJ.Voice.isSpeaking(), mode: BJ.debug.mode, ctx: BJ.debug.audio().ctx.state, synthSpeaking: speechSynthesis.speaking }), s1);
  console.log('hidden:', JSON.stringify(h));
  console.log('errors', S.errors);
  await b.close(); srv.close();
})();
