// QA probe 4: full bot sessions (ages 3–7 × EN/VI) to sessionDone: console errors, stuck phases, star rules, session length,
// voice-log coverage (every ask / next, a countdown per aim, one lantern count line per finale, never negative words).
//   node tests/qa/probe_bot.js [ages] [langs] [speed] [skill]
const L = require('./lib');
const NEG_EN = /\b(no|nope|wrong|bad|fail(ed)?|incorrect|mistake|try again|not right|oops|uh-oh|lose|lost)\b/i;
const NEG_VI = /(\bsai\b|không đúng|chưa đúng|tệ|hỏng|thua|\bdở\b)/i;
const WORDS = { en: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], vi: ['một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'] };

async function session(browser, url, { age, lang, speed, skill, dev }) {
  const S = await L.open(browser, dev);
  const { page } = S;
  await page.addInitScript(() => {
    window.__said = [];
    let v; Object.defineProperty(window.BJ = window.BJ || {}, 'Voice', { configurable: true, get: () => v, set: x => {
      v = x;
      const o = x.say; x.say = function (t, opts) { window.__said.push({ text: String(t), tag: (opts && opts.tag) || null, wall: performance.now() }); return o.apply(this, arguments); };
      const o2 = x.sayLiftoff; x.sayLiftoff = function (opts) { window.__said.push({ text: String(opts && opts.text), tag: 'liftoff', wall: performance.now() }); return o2.apply(this, arguments); };
    } });
  });
  const t0 = Date.now();
  await page.goto(`${url}?bot=1&skill=${skill}&speed=${speed}&mute=1&age=${age}&lang=${lang}&seed=${100 + age * 7 + (lang === 'vi' ? 1 : 0)}`);
  await page.waitForFunction(() => window.BJ && BJ.debug && BJ.debug.world && BJ.debug.mode === 'title', null, { timeout: 20000 });
  await page.evaluate(() => { window.__hook(); window.__stuck = []; window.__maxPhase = {};
    setInterval(() => { const w = BJ.debug.world; const k = w.state + '/' + (w.phase || '-'); const pt = w.phase ? w.phaseTime : w.stateTime; if (pt != null) window.__maxPhase[k] = Math.max(window.__maxPhase[k] || 0, pt); }, 200);
    BJ.debug.startGame(); });
  const done = await page.waitForFunction(() => BJ.debug.mode === 'done', null, { timeout: 900000, polling: 500 }).then(() => true, () => false);
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ ev: window.__ev, said: window.__said, log: BJ.debug.voiceLog.map(x => x.lang + '|' + x.text), maxPhase: window.__maxPhase, time: BJ.debug.world.time, stats: BJ.debug.stats, levels: BJ.debug.world.levels, doneTitle: document.getElementById('doneTitle').textContent, mode: BJ.debug.mode, st: BJ.debug.getState() }));
  await S.ctx.close();
  r.wall = (Date.now() - t0) / 1000; r.done = done; r.errors = S.errors;
  return r;
}
function analyse(r, { lang }) {
  const P = [];
  const ev = r.ev, said = r.said;
  const asks = ev.filter(e => e.type === 'ask' || e.type === 'next');
  const promptLines = said.filter(s => s.tag === 'prompt');
  const missingAsk = asks.filter(a => !promptLines.some(s => s.wall >= a._wall - 5 && s.wall <= a._wall + 200));
  if (missingAsk.length) P.push(`${missingAsk.length}/${asks.length} ask/next events without a prompt line`);
  const aims = ev.filter(e => e.type === 'aim'), lifts = said.filter(s => s.tag === 'liftoff');
  if (lifts.length !== aims.length) P.push(`countdown lines ${lifts.length} vs aim events ${aims.length}`);
  // finale count lines: one per finale, the number = lanterns of that round
  const fins = ev.filter(e => e.type === 'finale');
  const countLines = said.filter(s => s.tag === 'count');
  const badFin = [];
  for (const f of fins) {
    const line = countLines.find(s => s.wall >= f._wall - 5 && s.wall <= f._wall + 200);
    const n = f.n || f.lanterns;
    if (!line) { badFin.push('no line for finale n=' + n); continue; }
    const w = WORDS[lang][n - 1];
    const re = new RegExp('(^|[^\\p{L}])' + w + '([^\\p{L}]|$)', 'iu');
    if (!re.test(line.text) || !(lang === 'en' ? /lantern/i : /đèn/i).test(line.text)) badFin.push(`finale n=${n}: "${line.text}"`);
  }
  if (badFin.length) P.push('finale lines: ' + badFin.slice(0, 3).join(' | '));
  // collect counts (countSel): one line per collect run
  // negative words
  const neg = said.filter(s => (lang === 'en' ? NEG_EN : NEG_VI).test(s.text)).map(s => s.text);
  if (neg.length) P.push('negative words: ' + [...new Set(neg)].slice(0, 4).join(' | '));
  // raw keys / holes
  const raw = r.log.filter(x => /\{|\}|undefined|NaN|\bnull\b|\[object/.test(x) || !x.startsWith(lang + '|'));
  if (raw.length) P.push('bad log lines: ' + raw.slice(0, 3).join(' | '));
  // stars rules
  const rds = ev.filter(e => e.type === 'roundDone');
  const badStars = rds.filter(e => e.stars !== (e.misses <= 0 ? 3 : e.misses === 1 ? 2 : 1) - (e.assisted && e.misses <= 0 ? 1 : 0));
  if (badStars.length) P.push('star rule: ' + JSON.stringify(badStars.slice(0, 2)));
  // stuck
  const stuck = Object.entries(r.maxPhase).filter(([k, v]) => v > (k === 'round/play' ? 60 : k === 'talk/-' ? 40 : 15));
  if (stuck.length) P.push('long phases: ' + JSON.stringify(stuck));
  const docks = ev.filter(e => e.type === 'dock'), badDock = docks.filter(e => e.err > 2 || e.time < 1.19 || e.time > 2.45);
  if (badDock.length) P.push('docks off: ' + JSON.stringify(badDock.slice(0, 2)));
  if (!r.done) P.push('no sessionDone; state ' + JSON.stringify({ mode: r.mode, state: r.st.state, phase: r.st.phase, level: r.st.level, round: r.st.round }));
  if (r.errors.length) P.push('console: ' + r.errors.slice(0, 3).join(' | '));
  const levelTimes = []; const lv = ev.filter(e => e.type === 'level' || e.type === 'sessionDone');
  for (let i = 1; i < lv.length; i++) levelTimes.push(+(lv[i]._t - lv[i - 1]._t).toFixed(0));
  const sd = ev.find(e => e.type === 'sessionDone');
  const lim = []; let lt = 0;
  for (const e of ev) { if (e.type === 'level') lt = e._t; if (e.type === 'round' && e.round >= 3) lim.push(+(e._t - lt).toFixed(0)); }
  return { problems: P, rounds: rds.length, stars: rds.map(e => e.stars).join(''), sessionWorldS: +(sd ? sd._t : r.time).toFixed(0), chapterS: levelTimes.join('/'), round4StartS: lim.join('/'), wallS: +r.wall.toFixed(0), asks: asks.length, aims: aims.length, finales: fins.length, misses: rds.reduce((a, e) => a + e.misses, 0), hints: ev.filter(e => e.type === 'hint').length, talk: ev.filter(e => e.type === 'talkResult').map(e => e.correct ? 'y' : 'n').join('') };
}
(async () => {
  const ages = (process.argv[2] || '3,4,5,6,7').split(',').map(Number);
  const langs = (process.argv[3] || 'en,vi').split(',');
  const speed = +(process.argv[4] || 10), skill = +(process.argv[5] || 0.8);
  const srv = await L.serve(); const browser = await L.launch();
  const jobs = []; let i = 0;
  for (const age of ages) for (const lang of langs) jobs.push({ age, lang, speed, skill, dev: Object.keys(L.DEVICES)[(i++) % 4] });
  const results = []; let next = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      const r = await session(browser, srv.url, j);
      const a = analyse(r, j);
      results.push(Object.assign({ age: j.age, lang: j.lang, dev: j.dev }, a));
      console.log(`age ${j.age} ${j.lang} ${j.dev}: ${a.problems.length ? 'PROBLEMS ' + a.problems.join(' ;; ') : 'clean'}  | ${JSON.stringify(Object.assign({}, a, { problems: undefined }))}`);
      require('fs').writeFileSync(`${__dirname}/../out/qa/out_bot_${j.age}_${j.lang}_s${skill}.json`, JSON.stringify({ said: r.said.map(s => s.tag + '|' + s.text), maxPhase: r.maxPhase, stats: r.stats, levels: r.levels }, null, 1));
    }
  }));
  require('fs').writeFileSync(`${__dirname}/../out/qa/out_bot_summary_s${skill}.json`, JSON.stringify(results, null, 1));
  await browser.close(); srv.close();
})();
