// Functional QA suite for Bonbon's Candy Chime Tower (window.BCC, storage prefix bcc:).
// Run: node tests/e2e/functional.js [sectionFilter]      (LONG_RUN_S=60 by default: ≈16 simulated minutes at ×16)
// Opens game/index.html over file:// (chromium --allow-file-access-from-files). Prints PASS/FAIL per check,
// screenshots in tests/out/func_*.png, exits 1 on any FAIL.
// Sections: static (Go wrapper, iOS meta, assets, leftovers) · boot · menus · extras (volume, full screen, Score Card) ·
// input · pointer · touch · rules (ledger, goal) · rules2 (combo cap, notes, Encore cap) · melody (land.note) ·
// gold (golden note: spawn, figure-8, catch, Encore, lifetime, natural cadence) · zones (4 seasons + loop) · hearts ·
// pause · settings · storage keys · best · pictures (7 slots) · seasons look · layout (phones / iPads, DPR 2–3) ·
// safe area + rotation · long bot run at ?speed=16.
// Game words → code names (DESIGN §3): block = crate, note = apple, Encore = pie, Trill = ghost, jingle bell = lantern,
// golden note = goldList, seasons = zones.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const GAME = 'file://' + path.join(ROOT, 'game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
const LONG_RUN_S = +(process.env.LONG_RUN_S || 60);
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

let nPass = 0, nFail = 0;
const fails = [];
function fmt(v) { return typeof v === 'string' ? v : JSON.stringify(v); }
function check(name, ok, info) {
  ok = !!ok;
  if (ok) nPass++; else { nFail++; fails.push(name); }
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (info !== undefined ? '  (' + fmt(info) + ')' : ''));
  return ok;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
async function open(opts, query, ctxIn) {
  const ctx = ctxIn || await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts || {}));
  const page = await ctx.newPage();
  const errs = [], warns = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(GAME + (query || '?mute=1'));
  await instrument(page);
  return { ctx, page, errs, warns };
}
// counters + event log + an "arm" that makes the player drop at a chosen moment (inside the game loop, exact)
async function instrument(page) {
  await page.waitForFunction(() => window.BCC && BCC.debug && BCC.Game && BCC.Game.mode !== 'boot', null, { timeout: 20000 });
  await page.evaluate(() => {
    const G = BCC.Game; G._starts = 0; const o = G.startGame;
    G.startGame = function () { this._starts++; window._ev = []; return o.apply(this, arguments); };
    window._ev = [];
    const h = G.handleEvents;
    G.handleEvents = function (evts) {
      for (const e of evts) {
        const r = { score: this.world.score, placed: this.world.placed, wlevel: this.world.level };
        for (const k in e) if (e[k] === null || typeof e[k] !== 'object') r[k] = e[k];
        window._ev.push(r);
      }
      if (window._ev.length > 6000) window._ev.splice(0, 3000);
      return h.apply(this, arguments);
    };
    // the sounds the game asks for (even when muted) — melody index check
    window._snd = [];
    const ap = BCC.Audio.play.bind(BCC.Audio);
    BCC.Audio.play = function (name, o) { window._snd.push({ name, note: o && o.note, stay: o && o.stay, zone: o && o.zone }); if (window._snd.length > 3000) window._snd.splice(0, 1500); return ap(name, o); };
    // window._arm: 'miss' | 'perfect' | 'edge' | 'apple' | 'gold' | 'safe' → the player drops when the predicted landing matches
    // window._pinGold: while a block falls, the floating golden note's anchor is moved so it sits on the block's path
    const st = G.step;
    G.step = function (dt) {
      const w0 = this.world;
      if (window._pinGold && w0 && w0.falling) {
        const g = w0.goldList.find(q => q.state === 'float');
        if (g) g.ax += w0.falling.x - g.x;
      }
      const r = st.apply(this, arguments);
      const w = this.world, a = window._arm;
      if (a && this.mode === 'playing' && w.phase === 'swing' && w.held && !this.bot) {
        const pl = w.predictLanding();
        let go = false;
        if (pl) {
          if (a === 'miss') go = !pl.ok && Math.abs(pl.dx) > pl.topW * 0.9 && !pl.gold;
          else if (a === 'perfect') go = pl.perfect && Math.abs(pl.dx) < pl.tol * 0.5;
          else if (a === 'edge') go = pl.ok && !pl.perfect && Math.abs(pl.dx) < pl.topW * 0.3 && !pl.gold;
          else if (a === 'safe') go = pl.ok && !pl.gold && Math.abs(pl.dx) < pl.topW * 0.3;
          else if (a === 'nogold') go = !pl.gold && (pl.ok || Math.abs(pl.dx) > pl.topW);
          else if (a === 'gold') go = pl.ok && pl.gold && Math.abs(pl.dx) < pl.topW * 0.35;
          else if (a === 'apple') {
            const c = w.appleList.find(c => c.state === 'float');
            if (c && pl.perfect && Math.abs(pl.dx) < pl.tol * 0.5 && !pl.gold) { c.x = (w.held.x + pl.x) / 2; go = true; }
          }
        }
        if (go) { window._arm = null; window._armed = (window._armed || 0) + 1; window._armPl = pl; this.drop(); }
      }
      return r;
    };
  });
}
const mode = p => p.evaluate(() => BCC.Game.mode);
const ui = p => p.evaluate(() => BCC.UI.current);
const starts = p => p.evaluate(() => BCC.Game._starts);
const drops = p => p.evaluate(() => BCC.debug.world.stats.drops);
const waitMode = (p, m, t) => p.waitForFunction(m => BCC.Game.mode === m, m, { timeout: t || 8000 }).then(() => true, () => false);
const waitUi = (p, u, t) => p.waitForFunction(u => BCC.UI.current === u, u, { timeout: t || 4000 }).then(() => true, () => false);
const holding = (p, t) => p.waitForFunction(() => { const w = BCC.debug.world; return BCC.Game.mode === 'playing' && w.phase === 'swing' && !!w.held; }, null, { timeout: t || 8000 }).then(() => true, () => false);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }, sel);
async function stageXY(p) { return p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.82]; }); }
async function startPlaying(p, keepHearts) {
  await p.evaluate(() => BCC.Game.startGame());
  await waitMode(p, 'playing');
  await holding(p);
  if (!keepHearts) await p.evaluate(() => { BCC.debug.world.hearts = 99; });
}
// arm a drop and wait until it has happened and the world is holding again (or over)
async function armDrop(p, kind, t) {
  const before = await p.evaluate(() => window._armed || 0);
  await p.evaluate(k => { window._arm = k; }, kind);
  const ok = await p.waitForFunction(b => (window._armed || 0) > b, before, { timeout: t || 15000 }).then(() => true, () => false);
  await p.waitForFunction(() => { const w = BCC.debug.world; return (w.phase === 'swing' && w.held) || w.phase === 'over' || w.phase === 'goal' || BCC.Game.mode !== 'playing'; }, null, { timeout: 15000 }).catch(() => {});
  if (!ok) await p.evaluate(() => { window._arm = null; });
  return ok;
}
// game over now: one heart, then a sure miss
async function killNow(p, score) {
  await holding(p);
  await p.evaluate(s => { const w = BCC.debug.world; w.hearts = 1; if (s != null) w.score = s; BCC.debug.setSpeed(3); }, score);
  await armDrop(p, 'miss');
  const ok = await waitMode(p, 'over', 15000);
  await p.evaluate(() => BCC.debug.setSpeed(1));
  return ok;
}
// score ledger of an event slice: +10 per block that stays, +10×min(combo,5) per perfect, note points, golden note, goal bonus
const LEDGER_JS = ev => ev.reduce((a, e) => a + (e.type === 'land' && e.stay ? 10 : 0) + (e.type === 'perfect' ? 10 * Math.min(e.combo, 5) : 0) + (e.type === 'apple' || e.type === 'gold' ? e.points : 0) + (e.type === 'goal' ? e.bonus : 0), 0);

// ======================================================================= static review
async function sStatic() {
  const go = fs.readFileSync(path.join(ROOT, 'app/main.go'), 'utf8');
  check('static/app: fixed loopback port 127.0.0.1:47701 with free-port fallback', /127\.0\.0\.1:47701/.test(go) && /127\.0\.0\.1:0"/.test(go));
  check('static/app: storage in %APPDATA%\\BonbonsCandyChime\\data', /filepath\.Join\(appData, "BonbonsCandyChime"\)/.test(go) && /filepath\.Join\(base, "data"\)/.test(go));
  check('static/app: window title, message boxes and mutex use the game\'s name (no scaffold names)', /Title:\s+"Bonbon's Candy Chime Tower"/.test(go) && /Local\\\\BonbonsCandyChime\.SingleInstance/.test(go) && !/Tofu|Cupcake|Rooftop|Panda|Arctic|Bao/i.test(go));
  check('static/app: binds ffStoreAll/Set/Del, ffFullscreen, ffQuit', ['ffStoreAll', 'ffStoreSet', 'ffStoreDel', 'ffFullscreen', 'ffQuit'].every(n => go.includes('"' + n + '"')));
  check('static/app: atomic write (tmp + rename) and key filter', /\.tmp"/.test(go) && /os\.Rename/.test(go) && /\^\[a-zA-Z0-9_\\-\]\{1,64\}\$/.test(go));
  const keys = ['settings', 'best_easy', 'best_normal', 'best_hard', 'volume', 'img_hero', 'shape_hero', 'img_crate', 'shape_crate', 'img_apple', 'shape_apple'].concat(SEASONS.map(s => 'img_bg_' + s));
  check('static/app: every storage key the game writes passes the Go key filter', keys.every(k => /^[a-zA-Z0-9_\-]{1,64}$/.test(k)));
  check('static/app: single-instance mutex + WebView2-missing browser fallback', go.includes('singleInstance') && go.includes('FileProtocolHandler'));
  check('static/app: browser fallback does not pass ?app=1 (Quit button would not work in a tab)', /TrimSuffix\(url, "\?app=1"\)/.test(go));
  check('static/app: the http server listens on loopback only', !/Listen\("tcp", "(0\.0\.0\.0)?:/.test(go) && /net\.Listen\("tcp", "127\.0\.0\.1:/.test(go));
  check('static/app: store caps a value (12 MB) and rejects bad keys on Set / Del / All', /len\(v\) > 12<<20/.test(go) && (go.match(/keyRe\.MatchString\(k\)/g) || []).length >= 3);
  check('static/app: WebView2 profile in %LOCALAPPDATA%\\BonbonsCandyChime\\WebView2, Debug off', /filepath\.Join\(localAppData, "BonbonsCandyChime", "WebView2"\)/.test(go) && /Debug:\s+false/.test(go));
  check('static/app: full screen and quit run on the UI thread (w.Dispatch)', /ffFullscreen[\s\S]{0,120}w\.Dispatch/.test(go) && /ffQuit[\s\S]{0,80}w\.Dispatch/.test(go));
  check('static/app: explicit MIME types for .js/.css/.svg (Windows registry quirks)', /"\.js":\s+"text\/javascript/.test(go) && /"\.css":/.test(go) && /"\.svg":/.test(go));
  const gomod = fs.readFileSync(path.join(ROOT, 'app/go.mod'), 'utf8');
  check('static/app: go.mod module is bonbonscandychime', /^module bonbonscandychime/m.test(gomod), gomod.split('\n')[0]);
  const build = fs.readFileSync(path.join(ROOT, 'tools/build.sh'), 'utf8');
  check('static/app: tools/build.sh outputs dist/BonbonsCandyChime.exe', /dist\/BonbonsCandyChime\.exe/.test(build));
  const man = fs.readFileSync(path.join(ROOT, 'app/app.manifest'), 'utf8');
  const manName = (man.match(/assemblyIdentity[^>]*name="([^"]+)"/) || [])[1], manDesc = (man.match(/<description>([^<]*)</) || [])[1];
  check('static/app: app.manifest identity / description name this game (not a scaffold leftover)', manName === 'BonbonsCandyChime' && /Bonbon/.test(manDesc || ''), { name: manName, description: manDesc });
  // other daily games' wrappers that also try 47701 (informational: a collision only matters for the browser fallback)
  const others = fs.readdirSync(path.join(ROOT, '..')).filter(d => d !== path.basename(ROOT) && fs.existsSync(path.join(ROOT, '..', d, 'app/main.go')) && /\b47701\b/.test(fs.readFileSync(path.join(ROOT, '..', d, 'app/main.go'), 'utf8')));
  console.log('      info: other daily games whose wrapper mentions port 47701:', JSON.stringify(others));

  const html = fs.readFileSync(path.join(ROOT, 'game/index.html'), 'utf8');
  check('static/iOS: viewport no zoom + viewport-fit=cover', /user-scalable=no/.test(html) && /maximum-scale=1/.test(html) && /viewport-fit=cover/.test(html));
  check('static/iOS: apple-mobile-web-app-capable, touch icon and manifest', /apple-mobile-web-app-capable/.test(html) && /apple-touch-icon/.test(html) && /manifest\.webmanifest/.test(html));
  check('static/iOS: home-screen PNG icons exist', ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'].every(f => fs.existsSync(path.join(ROOT, 'game/assets/icons', f))));
  check('static: extras.js is loaded with data-ns="BCC" data-prefix="bcc:"', /extras\.js" data-ns="BCC" data-prefix="bcc:"/.test(html));
  const D = path.join(ROOT, 'game/assets/default'), missing = [];
  for (const k of ['idle', 'drop', 'happy', 'oops']) if (!fs.existsSync(path.join(D, 'bonbon_' + k + '.svg'))) missing.push('bonbon_' + k);
  for (const z of SEASONS) for (const l of ['sky', 'far', 'ground']) if (!fs.existsSync(path.join(D, `levels/${z}/${l}.svg`))) missing.push(z + '/' + l);
  for (const pn of ['star', 'sparkle', 'puff', 'heart', 'spark', 'crumb', 'petal', 'bubble', 'leaf', 'snow', 'goldspark', 'notep']) if (!fs.existsSync(path.join(D, 'particles/' + pn + '.svg'))) missing.push('p_' + pn);
  for (const f of ['rail', 'block_0', 'block_1', 'block_2', 'block_3', 'bell', 'note_0', 'note_1', 'note_glow', 'gold_note', 'base', 'flag', 'trill', 'trill_wave', 'heart', 'heart_empty', 'encore', 'icon']) if (!fs.existsSync(path.join(D, f + '.svg'))) missing.push(f);
  check('static: every default asset file exists (DESIGN §5)', missing.length === 0, missing.length ? missing : undefined);
  const art = fs.readdirSync(D).filter(f => /^(tofu|box_|cupcake|magnet|cake|zib|lantern|beam)/.test(f));
  const oldLv = fs.readdirSync(path.join(D, 'levels')).filter(z => !SEASONS.includes(z));
  check('static: no leftover panda-rooftop-stack art (tofu/box/cupcake/magnet/cake/zib, moon/mars/…)', art.length === 0 && oldLv.length === 0, (art.length || oldLv.length) ? art.concat(oldLv) : undefined);
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  const code = ['js/render.js', 'js/main.js', 'js/ui.js', 'js/assets.js', 'js/audio.js', 'js/world.js', 'js/weather.js', 'js/bot.js', 'js/storage.js', 'index.html'].map(f => strip(fs.readFileSync(path.join(ROOT, 'game', f), 'utf8'))).join('\n');
  const old = (code.match(/\b(Tofu|tofu_|Zib|zib_|[Cc]upcake|[Mm]agnet\w*|Moon|Mars|Saturn|Neptune|moon|mars|saturn|neptune|prs:|kac:|giveMagnet)\b/g) || []);
  check('static: no leftover Tofu / Zib / cupcake / magnet / planet names or other games\' storage prefixes in the game code', old.length === 0, old.length ? [...new Set(old)] : undefined);
  const css = fs.readFileSync(path.join(ROOT, 'game/css/style.css'), 'utf8');
  const cssOld = css.match(/\b(Tofu|magnet|Zib|cupcake)\b/gi) || [];
  console.log('      info: stale scaffold words in style.css comments:', JSON.stringify([...new Set(cssOld)]));
  const assets = fs.readFileSync(path.join(ROOT, 'game/js/assets.js'), 'utf8');
  const later = (assets.match(/const later = k => \/(.+?)\/\.test/) || [])[1] || '';
  let laterRe = null; try { laterRe = new RegExp(later); } catch (e) { /* bad */ }
  check('static: Assets.loadAll defers the later seasons\' art (its "later" pattern matches summer/autumn/winter keys)', laterRe && ['summer_sky', 'autumn_far', 'winter_ground'].every(k => laterRe.test(k)) && !laterRe.test('spring_sky'), { pattern: later });
}

// ======================================================================= boot
async function sBoot() {
  const { page: p, errs, warns, ctx } = await open({}, '?mute=1&seed=7');
  check('boot: reaches the title screen', await mode(p) === 'title' && await ui(p) === 'scrTitle');
  await sleep(3000);
  const st = await p.evaluate(() => ({ drops: BCC.debug.world.stats.drops, hud: !document.getElementById('hud').classList.contains('hidden'), focus: document.activeElement && document.activeElement.id, title: document.title }));
  check('boot: title demo bot plays behind the menu (drops > 0), HUD hidden', st.drops > 0 && !st.hud, st);
  check('boot: Play is focused for keyboard users', st.focus === 'btnPlay', st.focus);
  check('boot: document title is "Bonbon\'s Candy Chime Tower"', st.title === "Bonbon's Candy Chime Tower", st.title);
  const imgs = await p.evaluate(async () => { await (BCC.Assets.restLoaded || Promise.resolve()); return Object.keys(BCC.Assets.files).filter(k => !BCC.Assets.img[k]); });
  check('boot: every default image in Assets.files loaded', imgs.length === 0, imgs.length ? imgs : undefined);
  const api = await p.evaluate(() => ['world', 'weather', 'mode', 'stats', 'getState', 'setSpeed', 'startGame', 'setBot', 'setAutoRestart', 'gotoLevel', 'drop', 'spawnGold'].filter(k => !(k in BCC.debug)));
  check('boot: window.BCC.debug exposes the DESIGN §6.4 hooks', api.length === 0, api.length ? api : undefined);
  const gs = await p.evaluate(() => { const s = BCC.debug.getState(); return ['goldList', 'golds', 'songIdx', 'particles', 'mode'].filter(k => !(k in s)); });
  check('boot: getState() has goldList / golds / songIdx (+ mode, particles)', gs.length === 0, gs.length ? gs : undefined);
  check('boot: zero console errors', errs.length === 0, errs.slice(0, 3));
  check('boot: no "missing image" warnings', !warns.some(w => /missing image/.test(w)), warns.filter(w => /missing image/.test(w)).slice(0, 3));
  await p.screenshot({ path: OUT + '/func_title.png' });
  await ctx.close();
}

// ======================================================================= menus
async function sMenus() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=7');
  for (const [btn, scr, label] of [['#btnHow', 'scrHow', 'How to Play'], ['#btnSettings', 'scrSettings', 'Settings'], ['#btnCustomize', 'scrCustom', 'Change Pictures']]) {
    await p.click(btn);
    check(`menus: ${label} opens`, await waitUi(p, scr));
    await p.click(`#${scr} .btn-back`);
    check(`menus: ${label} → back button returns to the title`, await waitUi(p, 'scrTitle'));
    await p.click(btn); await waitUi(p, scr);
    await p.keyboard.press('Escape');
    check(`menus: ${label} → Esc returns to the title`, await waitUi(p, 'scrTitle'));
  }
  const how = await p.evaluate(() => ({ n: document.querySelectorAll('#scrHow .how').length, txt: document.getElementById('scrHow').textContent }));
  check('menus: How to Play has 5 cards and explains notes, Encore every 10, golden note ×5, Trill, four seasons', how.n === 5 && /10 notes/.test(how.txt) && /golden note/.test(how.txt) && /5 notes/.test(how.txt) && /Trill/.test(how.txt) && /Spring → Summer → Autumn → Winter/.test(how.txt), { n: how.n });
  await p.click('#btnPlay');
  check('menus: Play starts a game, HUD shown', await waitMode(p, 'playing') && await visible(p, '#hud'));
  await holding(p);
  await p.click('#btnPause');
  check('menus: HUD pause button opens Pause', await waitUi(p, 'scrPause') && await mode(p) === 'paused');
  await p.click('#btnPauseSettings');
  check('menus: Pause → Settings', await waitUi(p, 'scrSettings'));
  await p.keyboard.press('Escape');
  check('menus: Esc in Settings (from Pause) goes back to Pause, still paused', await waitUi(p, 'scrPause') && await mode(p) === 'paused');
  await p.click('#btnPauseSettings'); await waitUi(p, 'scrSettings');
  await p.click('#scrSettings .btn-back');
  check('menus: Done in Settings (from Pause) goes back to Pause', await waitUi(p, 'scrPause'));
  await p.click('#btnResume');
  check('menus: Resume', await waitMode(p, 'playing') && await ui(p) === null);
  await p.keyboard.press('Escape'); await waitUi(p, 'scrPause');
  const s0 = await starts(p);
  await p.click('#btnRestart');
  check('menus: Pause → Restart starts a fresh game', await waitMode(p, 'playing') && await starts(p) === s0 + 1 && await p.evaluate(() => BCC.debug.world.stats.drops === 0));
  await holding(p);
  await p.keyboard.press('Escape'); await waitUi(p, 'scrPause');
  await p.click('#btnPauseMenu');
  check('menus: Pause → Main Menu returns to the title (demo)', await waitMode(p, 'title') && await ui(p) === 'scrTitle');
  await startPlaying(p, true);
  check('menus: game over reached (forced miss with 1 heart)', await killNow(p, 0));
  const ov = await p.evaluate(() => ({ ui: BCC.UI.current, stats: document.getElementById('overStats').textContent }));
  check('menus: game over screen shows score/best and the Golden notes / Encores stats', ov.ui === 'scrOver' && await visible(p, '#overScore') && /Golden notes/.test(ov.stats) && /Encores/.test(ov.stats) && /Spring/.test(ov.stats), ov);
  await p.screenshot({ path: OUT + '/func_over.png' });
  await sleep(800);
  await p.click('#btnOverMenu');
  check('menus: Game over → Menu returns to the title', await waitMode(p, 'title'));
  await startPlaying(p, true); await killNow(p, 0); await sleep(800);
  const s1 = await starts(p);
  await p.click('#btnAgain');
  check('menus: Game over → Play Again starts once', await waitMode(p, 'playing') && await starts(p) === s1 + 1);
  await holding(p);
  check('menus: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= input (mouse / keyboard)
async function sInput() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=7&diff=normal');
  // focus bug: Play clicked with the mouse keeps focus on the button → Space in game must drop, not click Play again
  await p.click('#btnPlay'); await waitMode(p, 'playing'); await holding(p);
  await p.evaluate(() => { BCC.debug.world.hearts = 99; });
  const sA = await starts(p);
  await p.keyboard.press('Space'); await sleep(200);
  check('input: after clicking Play with the mouse, Space drops (focus left the button, no second start)', await drops(p) === 1 && await starts(p) === sA, { drops: await drops(p), starts: (await starts(p)) - sA, focus: await p.evaluate(() => document.activeElement && document.activeElement.tagName) });
  await startPlaying(p);
  const [sx, sy] = await stageXY(p);
  await p.mouse.click(sx, sy);
  await sleep(150);
  check('input: a click on the stage drops exactly one block', await drops(p) === 1);
  for (const key of ['Space', 'Enter', 'ArrowDown']) {
    await holding(p);
    const d0 = await drops(p);
    await p.keyboard.press(key);
    await sleep(120);
    check(`input: ${key} drops one block`, await drops(p) === d0 + 1);
  }
  await holding(p);
  let d0 = await drops(p);
  await p.keyboard.down('Space');
  for (let i = 0; i < 12; i++) { await sleep(120); await p.keyboard.down('Space'); }
  await p.keyboard.up('Space');
  await sleep(600);
  check('input: holding Space (key repeat for 1.4 s) drops only one block', await drops(p) === d0 + 1, { drops: (await drops(p)) - d0 });
  await holding(p);
  d0 = await drops(p);
  await p.keyboard.press('Space'); await sleep(40); await p.keyboard.press('Space');
  await sleep(2500);
  check('input: two quick presses never drop more than two blocks', (await drops(p)) - d0 <= 2, (await drops(p)) - d0);
  // M mutes (keyboard), not saved under ?mute=1 until the player really mutes
  await holding(p);
  d0 = await drops(p);
  const m0 = await p.evaluate(() => BCC.Game.settings.muted || BCC.Game.urlMute);
  await p.keyboard.press('KeyM'); await sleep(100);
  const m1 = await p.evaluate(() => BCC.Game.settings.muted || BCC.Game.urlMute);
  check('input: M toggles sound and does not drop', m1 !== m0 && await drops(p) === d0, { m0, m1 });
  await p.keyboard.press('KeyM');
  const muted0 = await p.evaluate(() => BCC.Game.settings.muted || BCC.Game.urlMute);
  await p.click('#btnMuteHud');
  await sleep(200);
  check('input: clicking the mute button toggles sound and does not drop', await drops(p) === d0 && (await p.evaluate(() => BCC.Game.settings.muted || BCC.Game.urlMute)) !== muted0);
  await p.click('#btnMuteHud');
  await p.click('#btnPause');
  check('input: clicking the pause button pauses and does not drop', await mode(p) === 'paused' && await drops(p) === d0);
  await p.mouse.click(sx, sy);
  await p.keyboard.press('Space');
  check('input: clicks / Space on the pause screen never drop', await drops(p) === d0);
  await p.click('#btnResume'); await waitMode(p, 'playing'); await sleep(200);
  check('input: the click on Resume does not drop', await drops(p) === d0);
  await p.keyboard.press('Space'); await sleep(200);
  check('input: after Resume (clicked), Space drops one block (Resume does not keep focus)', await drops(p) === d0 + 1 && await mode(p) === 'playing');
  await p.evaluate(() => BCC.Game.toTitle());
  await sleep(200);
  let s0 = await starts(p);
  await p.keyboard.press('Space');
  await sleep(300);
  check('input: Space on the title (Play focused) starts exactly once, no drop', await starts(p) === s0 + 1 && await drops(p) === 0, { starts: (await starts(p)) - s0 });
  await p.evaluate(() => BCC.Game.toTitle()); await sleep(200);
  s0 = await starts(p);
  await p.keyboard.press('Enter');
  await sleep(300);
  check('input: Enter on the title (Play focused) starts exactly once, no drop', await starts(p) === s0 + 1 && await drops(p) === 0, { starts: (await starts(p)) - s0 });
  await p.evaluate(() => BCC.Game.toTitle()); await sleep(200);
  await p.focus('#btnHow'); s0 = await starts(p);
  await p.keyboard.press('Space'); await sleep(300);
  check('input: Space on a focused "How to Play" opens it (does not start)', await starts(p) === s0 && await ui(p) === 'scrHow');
  await p.keyboard.press('Escape'); await waitUi(p, 'scrTitle');
  // game over: 0.7 s restart lock, then Enter / Space start once
  await startPlaying(p, true); await killNow(p, 0);
  s0 = await starts(p);
  await p.keyboard.press('Enter'); await p.keyboard.press('Space'); await p.evaluate(() => document.getElementById('btnAgain').click()); await p.evaluate(() => document.getElementById('btnOverMenu').click());
  check('input: Enter / Space / Play Again / Menu within 0.7 s of game over are ignored', await starts(p) === s0 && await mode(p) === 'over');
  await sleep(800);
  await p.keyboard.press('Enter'); await sleep(300);
  check('input: Enter after the lock restarts exactly once (focused Play Again does not fire twice)', await starts(p) === s0 + 1 && await mode(p) === 'playing', { starts: (await starts(p)) - s0 });
  await holding(p);
  check('input: the Enter that restarted did not also drop a block', await drops(p) === 0);
  await killNow(p, 0); await sleep(800);
  s0 = await starts(p);
  await p.keyboard.press('Space'); await sleep(300);
  check('input: Space after the lock restarts exactly once', await starts(p) === s0 + 1);
  await holding(p);
  await killNow(p, 0); await sleep(800);
  await p.focus('#btnOverMenu'); s0 = await starts(p);
  await p.keyboard.press('Enter'); await sleep(300);
  const r = { starts: (await starts(p)) - s0, mode: await mode(p) };
  check('input: Enter on a focused "Menu" button (game over) goes to the menu, not a new game', r.mode === 'title' && r.starts === 0, r);
  await startPlaying(p);
  d0 = await drops(p);
  await p.mouse.click(sx, sy, { button: 'right' }); await sleep(150);
  check('input: right-click does not drop', await drops(p) === d0);
  await p.keyboard.press('KeyS'); await sleep(150);
  check('input: S (documented as a drop key in code) drops too', await drops(p) === d0 + 1);
  check('input: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= touch
async function sTouch() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '?mute=1&seed=5&diff=normal');
  check('touch: body gets the .touch class (touch wording)', await p.evaluate(() => document.body.classList.contains('touch')));
  check('touch: How to Play shows "Tap the screen" (touch-only text visible, kb-only hidden)', await p.evaluate(() => { const t = document.querySelector('#scrHow .touch-only'), k = document.querySelector('#scrHow .kb-only'); BCC.UI.show('scrHow'); const ok = getComputedStyle(t).display !== 'none' && getComputedStyle(k).display === 'none'; BCC.UI.show('scrTitle'); return ok; }));
  await sleep(300);
  await p.tap('#btnHow');
  check('touch: tap How to Play opens it', await waitUi(p, 'scrHow'));
  await sleep(400);
  check('touch: the ghost click does not close How to Play immediately', await ui(p) === 'scrHow');
  await p.tap('#scrHow .btn-back'); await waitUi(p, 'scrTitle'); await sleep(400);
  await p.tap('#btnPlay');
  check('touch: tap Play starts once', await waitMode(p, 'playing') && await starts(p) === 1);
  await holding(p); await p.evaluate(() => { BCC.debug.world.hearts = 99; });
  await sleep(300);
  check('touch: the tap on Play did not also drop a block', await drops(p) === 0);
  const [sx, sy] = await stageXY(p);
  await p.touchscreen.tap(sx, sy); await sleep(150);
  check('touch: a tap on the stage drops exactly one block', await drops(p) === 1);
  await holding(p);
  const d0 = await drops(p), m0 = await p.evaluate(() => BCC.Game.settings.muted || BCC.Game.urlMute);
  await p.tap('#btnMuteHud'); await sleep(700);
  check('touch: tap the mute button toggles once and does not drop', await drops(p) === d0 && (await p.evaluate(() => BCC.Game.settings.muted || BCC.Game.urlMute)) !== m0);
  await p.tap('#btnPause'); await sleep(700);
  check('touch: tap Pause pauses (ghost click does not hit Resume) and does not drop', await mode(p) === 'paused' && await ui(p) === 'scrPause' && await drops(p) === d0);
  await p.tap('#btnResume'); await sleep(700);
  check('touch: tap Resume resumes without a drop', await mode(p) === 'playing' && await drops(p) === d0);
  check('touch: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= pointer events
async function sPointer() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=8&diff=normal');
  await startPlaying(p);
  const pd = (sel, type) => p.evaluate(([s, t]) => {
    const el = document.querySelector(s), r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: t || 'mouse', pointerId: 7, isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.8 }));
  }, [sel, type]);
  let d0 = await drops(p);
  await pd('#game'); await sleep(120);
  check('pointer: pointerdown (mouse) on the canvas drops one block', await drops(p) === d0 + 1);
  await holding(p); d0 = await drops(p);
  await pd('#game', 'touch'); await sleep(120);
  check('pointer: pointerdown (touch) on the canvas drops one block', await drops(p) === d0 + 1);
  await holding(p); d0 = await drops(p);
  await pd('#game', 'pen'); await sleep(120);
  check('pointer: pointerdown (pen / Apple Pencil) on the canvas drops one block', await drops(p) === d0 + 1);
  await holding(p); d0 = await drops(p);
  for (const sel of ['#btnPause', '#btnMuteHud', '#hud', '#btnPause svg']) await pd(sel, 'touch');
  await sleep(200);
  check('pointer: pointerdown on the HUD (buttons, icons, the bar) never drops', await drops(p) === d0 && await mode(p) === 'playing');
  await p.evaluate(() => BCC.UI.toast('Hello', 3000));
  await pd('#game', 'touch'); await sleep(150);
  check('pointer: a tap on the stage while a toast is showing still drops', await drops(p) === d0 + 1);
  await holding(p); d0 = await drops(p);
  await p.evaluate(() => BCC.Game.pause());
  for (const sel of ['#scrPause', '#scrPause .panel', '#game']) await pd(sel, 'touch');
  await sleep(150);
  check('pointer: pointerdown on the Pause screen / canvas while paused never drops', await drops(p) === d0 && await mode(p) === 'paused');
  await p.evaluate(() => BCC.Game.resume());
  await p.evaluate(() => BCC.Game.toTitle()); await sleep(200);
  const t0 = await starts(p);
  for (const sel of ['#scrTitle', '#game']) await pd(sel, 'touch');
  await sleep(200);
  check('pointer: pointerdown on the title (outside the buttons) neither starts nor drops', await starts(p) === t0 && await mode(p) === 'title');
  check('pointer: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= scoring / goal
async function sRules() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=11&diff=normal');
  await startPlaying(p);
  const snap = () => p.evaluate(() => ({ s: BCC.debug.world.score, n: window._ev.length }));
  const led = n => p.evaluate(([n, L]) => { const ev = window._ev.slice(n); return { exp: (new Function('return ' + L))()(ev), s: BCC.debug.world.score, combo: BCC.debug.world.combo, ev: ev.filter(e => ['land', 'perfect', 'apple', 'gold', 'edge', 'comboBreak', 'lantern'].includes(e.type)).map(e => e.type + (e.combo != null ? e.combo : '') + (e.points != null ? '+' + e.points : '')) }; }, [n, LEDGER_JS.toString()]);
  let b = await snap();
  check('rules: perfect drop armed', await armDrop(p, 'perfect'));
  let a = await led(b.n);
  check('rules: first perfect = +10 stay + 10×1 bonus (+ note points)', a.s - b.s === a.exp && a.combo === 1 && a.ev.includes('perfect1'), Object.assign({ delta: a.s - b.s }, a));
  b = await snap();
  await armDrop(p, 'perfect');
  a = await led(b.n);
  const lan = await p.evaluate(() => ({ lanterns: BCC.debug.world.lanterns, ev: window._ev.filter(e => e.type === 'lantern').length }));
  check('rules: second perfect in a row = +10 + 10×2', a.s - b.s === a.exp && a.combo === 2 && a.ev.includes('perfect2'), Object.assign({ delta: a.s - b.s }, a));
  check('rules: every perfect hangs a jingle bell (lantern event + crate.lantern)', lan.ev === 2 && lan.lanterns === 2, lan);
  b = await snap();
  await armDrop(p, 'edge');
  a = await led(b.n);
  const e1 = await p.evaluate(n => ({ edge: window._ev.slice(n).filter(e => e.type === 'edge').length, br: window._ev.slice(n).filter(e => e.type === 'comboBreak').length, lanterns: BCC.debug.world.lanterns }), b.n);
  const noteP = a.exp - 10;
  check('rules: off-centre stay = +10 only (+ notes), combo resets, no new bell', e1.edge === 1 && a.s - b.s === 10 + noteP && a.combo === 0 && e1.br >= 1 && e1.lanterns === 2, Object.assign({ delta: a.s - b.s }, e1));
  // note: steer a floating note into the fall path
  let got = false;
  for (let tries = 0; tries < 8 && !got; tries++) {
    await p.waitForFunction(() => BCC.debug.world.appleList.some(c => c.state === 'float'), null, { timeout: 2000 }).catch(() => {});
    const has = await p.evaluate(() => BCC.debug.world.appleList.some(c => c.state === 'float'));
    const b2 = await p.evaluate(() => ({ s: BCC.debug.world.score, c: BCC.debug.world.apples, n: window._ev.length }));
    await armDrop(p, has ? 'apple' : 'perfect');
    const a2 = await p.evaluate(n => ({ s: BCC.debug.world.score, c: BCC.debug.world.apples, ev: window._ev.slice(n).filter(e => e.type === 'apple').map(e => ({ pts: e.points, total: e.total })) }), b2.n);
    if (a2.c > b2.c) {
      got = true;
      const l2 = await led(b2.n);
      check('rules: a note caught by a falling block = +5 each, counted in world.apples and the event total', a2.s - b2.s === l2.exp && a2.ev.every(v => v.pts === 5) && a2.c - b2.c === a2.ev.length && a2.ev[a2.ev.length - 1].total === a2.c, { delta: a2.s - b2.s, exp: l2.exp, ev: a2.ev });
    }
  }
  if (!got) check('rules: a note caught by a falling block = +5 each, counted in world.apples and the event total', false, 'no note collected in 8 drops');
  // run to the goal with a perfect bot and check the whole ledger
  await p.evaluate(() => { BCC.debug.setBot(true, 1); BCC.debug.setSpeed(4); });
  const goal = await p.waitForFunction(() => window._ev.some(e => e.type === 'levelUp'), null, { timeout: 60000 }).then(() => true, () => false);
  await p.evaluate(() => BCC.debug.setSpeed(1));
  check('rules: reaching the block goal (10 in spring) → levelUp', goal);
  const L = await p.evaluate(L => {
    const ev = window._ev, w = BCC.debug.world, exp = (new Function('return ' + L))()(ev);
    const g = ev.find(e => e.type === 'goal'), lu = ev.find(e => e.type === 'levelUp'), maxCombo = Math.max(0, ...ev.filter(e => e.type === 'perfect').map(e => e.combo));
    const order = ['goal', 'ghost', 'levelUp'].map(t => ev.findIndex(e => e.type === t));
    return { exp, score: w.score, goalBonus: g && g.bonus, goalPlaced: g && g.placed, lu: lu && { level: lu.level, zone: lu.zone }, level: w.level, zone: w.zone, vis: BCC.Game.renderer.vis.cur, order, maxCombo, placed: w.placed, goal: w.goal };
  }, LEDGER_JS.toString());
  check('rules: score ledger matches (10/stay + 10×min(combo,5)/perfect + notes + golden notes + goal bonus)', L.exp === L.score, { exp: L.exp, score: L.score });
  check('rules: goal reached at 10 blocks in spring; bonus = 100 × (zone+1) × (loop+1) = 100', L.goalBonus === 100 && L.goalPlaced === 10, { bonus: L.goalBonus, placed: L.goalPlaced });
  check('rules: goal show in order: goal → Trill arrives (ghost event) → levelUp', L.order.every(i => i >= 0) && L.order[0] < L.order[1] && L.order[1] < L.order[2], L.order);
  check('rules: level 2 is summer (zone 1, goal 12), fresh tower, renderer switches scene', L.lu && L.lu.level === 1 && L.lu.zone === 1 && L.level === 1 && L.vis === 1 && L.placed <= 1 && L.goal === 12, L);
  check('rules: combo grows past 2 with perfect drops', L.maxCombo >= 3, L.maxCombo);
  await p.evaluate(() => { BCC.debug.gotoLevel(6); window._ev = []; BCC.debug.setSpeed(6); });
  const g2 = await p.waitForFunction(() => window._ev.some(e => e.type === 'goal'), null, { timeout: 90000 }).then(() => true, () => false);
  await p.evaluate(() => BCC.debug.setSpeed(1));
  const gb = await p.evaluate(() => (window._ev.find(e => e.type === 'goal') || {}).bonus);
  check('rules: goal bonus on level 7 (autumn, round 2) = 100×3×2 = 600', g2 && gb === 600, gb);
  await p.evaluate(() => { BCC.debug.setBot(false); });
  await holding(p, 20000);
  await p.evaluate(() => { BCC.debug.gotoLevel(2); });
  await holding(p);
  await p.evaluate(() => { const w = BCC.debug.world; w.hearts = 1; w.goal = w.tower.list.length + 1; BCC.debug.setBot(true, 1); BCC.debug.setSpeed(4); window._ev = []; });
  await p.waitForFunction(() => window._ev.some(e => e.type === 'levelUp'), null, { timeout: 30000 }).catch(() => {});
  await p.evaluate(() => BCC.debug.setSpeed(1));
  const hr = await p.evaluate(() => BCC.debug.world.hearts);
  check('rules: +1 heart back on reaching a new season', hr === 2, hr);
  check('rules: no console errors', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= scoring 2: combo cap, notes in other seasons, Encore cap
async function sRules2() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=13&diff=normal');
  await startPlaying(p);
  const snap = () => p.evaluate(() => ({ s: BCC.debug.world.score, n: window._ev.length }));
  const after = n => p.evaluate(n => { const ev = window._ev.slice(n), w = BCC.debug.world; return { s: w.score, combo: w.combo, ap: ev.filter(e => e.type === 'apple' || e.type === 'gold').reduce((a, e) => a + e.points, 0), perf: ev.filter(e => e.type === 'perfect').map(e => e.combo), apples: ev.filter(e => e.type === 'apple'), pie: ev.filter(e => e.type === 'pie') }; }, n);
  for (const c0 of [4, 5, 9]) {
    await holding(p);
    await p.evaluate(c => { BCC.debug.world.combo = c; }, c0);
    const b = await snap();
    await armDrop(p, 'perfect');
    const a = await after(b.n);
    const exp = 10 + 10 * Math.min(c0 + 1, 5) + a.ap;
    check(`rules2: perfect with combo ${c0} → combo ${c0 + 1}, +10 + ${10 * Math.min(c0 + 1, 5)} (cap ×5)`, a.perf.length === 1 && a.perf[0] === c0 + 1 && a.s - b.s === exp, { delta: a.s - b.s, exp, perf: a.perf });
  }
  async function catchApple(level) {
    await p.evaluate(l => { BCC.debug.gotoLevel(l); BCC.debug.world.hearts = 99; }, level);
    await holding(p);
    for (let i = 0; i < 12; i++) {
      await p.waitForFunction(() => BCC.debug.world.appleList.some(c => c.state === 'float'), null, { timeout: 2500 }).catch(() => {});
      await holding(p);
      const has = await p.evaluate(() => BCC.debug.world.appleList.some(c => c.state === 'float'));
      const b = await snap();
      await armDrop(p, has ? 'apple' : 'perfect');
      const a = await after(b.n);
      if (a.apples.length) return { b, a };
    }
    return null;
  }
  for (const lv of [1, 3]) {
    const r = await catchApple(lv);
    check(`rules2: ${SEASONS[lv]}: a note = +5 (same in every season)`, r && r.a.apples.every(e => e.points === 5), r && { pts: r.a.apples.map(e => e.points) });
  }
  // Encore at full hearts: no extra heart above the max, remainder kept
  await holding(p);
  await p.evaluate(() => { const w = BCC.debug.world; w.hearts = w.maxHearts = 3; w.pieApples = 9; });
  let pie = null;
  for (let i = 0; i < 12 && !pie; i++) {
    await p.waitForFunction(() => BCC.debug.world.appleList.some(c => c.state === 'float'), null, { timeout: 2500 }).catch(() => {});
    const has = await p.evaluate(() => BCC.debug.world.appleList.some(c => c.state === 'float'));
    const b = await snap();
    await p.evaluate(() => { const w = BCC.debug.world; if (w.hearts < w.maxHearts) w.hearts = w.maxHearts; if (w.pieApples < 9) w.pieApples = 9; });
    await armDrop(p, has ? 'apple' : 'perfect');
    const a = await after(b.n);
    if (a.pie.length) pie = Object.assign({}, a.pie[0], { notes: a.apples.length }, await p.evaluate(() => ({ h: BCC.debug.world.hearts, max: BCC.debug.world.maxHearts, pa: BCC.debug.world.pieApples })));
  }
  check('rules2: an Encore at full hearts → gained:false, hearts stay at the max, counter keeps the remainder', pie && pie.gained === false && pie.h === pie.max && pie.pa === pie.notes - 1, pie);
  check('rules2: no console errors', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= the melody index (land.note)
async function sMelody() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=19&diff=normal');
  await startPlaying(p);
  for (const k of ['perfect', 'perfect', 'edge', 'miss', 'perfect', 'miss', 'edge']) await armDrop(p, k);
  await sleep(300);
  const m = await p.evaluate(() => {
    const ev = window._ev, w = BCC.debug.world, st = w.getState();
    return { stays: ev.filter(e => e.type === 'land' && e.stay).map(e => e.note), noStay: ev.filter(e => e.type === 'land' && !e.stay).map(e => e.note), misses: ev.filter(e => e.type === 'miss').length,
      songIdx: w.songIdx, placed: w.placed, tower: w.tower.list.map(c => c.note), stNotes: st.crates.filter(c => c.state === 'placed').map(c => c.note), snd: window._snd.filter(s => s.name === 'land' && s.stay).map(s => [s.note, s.zone]) };
  });
  check('melody: 5 stays and 2 misses happened', m.stays.length === 5 && m.misses === 2, { stays: m.stays.length, misses: m.misses });
  check('melody: land.note on stays = 0, 1, 2, 3, 4 (perfect and off-centre alike; misses do not advance it)', m.stays.join() === '0,1,2,3,4', m.stays);
  check('melody: land events that do not stay carry note −1', m.noStay.every(n => n === -1), m.noStay);
  check('melody: world.songIdx = placed blocks (5); every tower block keeps its note', m.songIdx === 5 && m.placed === 5 && m.tower.join() === '0,1,2,3,4' && m.stNotes.join() === '0,1,2,3,4', m);
  check('melody: the land sound gets the same note and the season (zone 0)', m.snd.map(s => s[0]).join() === '0,1,2,3,4' && m.snd.every(s => s[1] === 0), m.snd);
  const sn = await p.evaluate(() => { const A = BCC.Audio; return [0, 1, 2, 3].map(z => ({ a: A.songNote(z, 0), b: A.songNote(z, 16), d: new Set([...Array(16).keys()].map(k => A.songNote(z, k))).size })); });
  check('melody: every season has a 16-note song (note 16 wraps to note 0, ≥ 4 different pitches)', sn.every(s => s.a === s.b && s.d >= 4), sn);
  check('melody: the four seasons\' songs differ', new Set(await p.evaluate(() => [0, 1, 2, 3].map(z => [...Array(16).keys()].map(k => BCC.Audio.songNote(z, k)).join()))).size === 4);
  // jump to a new level: index resets
  await p.evaluate(() => { BCC.debug.gotoLevel(1); window._ev = []; });
  await holding(p);
  check('melody: gotoLevel resets songIdx to 0', await p.evaluate(() => BCC.debug.world.songIdx === 0));
  await armDrop(p, 'perfect'); await armDrop(p, 'edge');
  const n1 = await p.evaluate(() => window._ev.filter(e => e.type === 'land' && e.stay).map(e => e.note));
  check('melody: in summer the song starts again at note 0, 1', n1.join() === '0,1', n1);
  // natural goal → levelUp: next level's first stay is note 0 (and the goal stays carried 0..goal−1)
  await p.evaluate(() => { const w = BCC.debug.world; w.goal = w.placed + 2; window._ev = []; BCC.debug.setBot(true, 1); BCC.debug.setSpeed(4); });
  await p.waitForFunction(() => { const ev = window._ev, i = ev.findIndex(e => e.type === 'levelUp'); return i >= 0 && ev.slice(i).some(e => e.type === 'land' && e.stay); }, null, { timeout: 40000 }).catch(() => {});
  await p.evaluate(() => BCC.debug.setSpeed(1));
  const n2 = await p.evaluate(() => { const ev = window._ev, i = ev.findIndex(e => e.type === 'levelUp'); return { before: ev.slice(0, i).filter(e => e.type === 'land' && e.stay).map(e => e.note), after: i < 0 ? null : ev.slice(i).filter(e => e.type === 'land' && e.stay).map(e => e.note)[0], zone: BCC.debug.world.zone }; });
  check('melody: after the goal show the new season\'s first stay is note 0', n2.before.join() === '2,3' && n2.after === 0 && n2.zone === 2, n2);
  check('melody: no console errors', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= the golden note (twist)
async function sGold() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 1280, height: 720 } }, '?mute=1&seed=31&diff=normal');
  await startPlaying(p, true);
  await p.evaluate(() => { BCC.debug.world.hearts = 2; });
  let G = await p.evaluate(() => { const w = BCC.debug.world; return { n: w.goldList.length, golds: w.golds, st: w.getState().golds }; });
  check('gold: a new game starts with no golden note, golds 0', G.n === 0 && G.golds === 0 && G.st === 0, G);
  const sp = await p.evaluate(() => { const g = BCC.debug.spawnGold(), w = BCC.debug.world, again = BCC.debug.spawnGold(); return { ok: !!g, state: g && g.state, life: g && g.life, onPath: g && g.onPath, dx: g && Math.abs(g.ax - w.tower.topX) / w.held.w, again: again, n: w.goldList.length, st: w.getState().goldList }; });
  await sleep(150);
  const sev = await p.evaluate(() => window._ev.filter(e => e.type === 'goldSpawn').length);
  check('gold: debug.spawnGold() → one floating golden note over the drop path (life 0), goldSpawn event', sp.ok && sp.state === 'float' && sp.life === 0 && sp.onPath && sp.dx <= 0.5 + 1e-6 && sev === 1, Object.assign({ sev }, sp));
  check('gold: a second spawnGold() while one floats returns null (at most 1 alive)', sp.again === null && sp.n === 1 && sp.st.length === 1 && sp.st[0].state === 'float', sp);
  // motion: figure-8 around the anchor (x amplitude 0.45 unit, y 0.18 unit, period 3.4 s / goldSpeed)
  await p.evaluate(() => {
    const G = BCC.Game, st = G.step; window._gt = [];
    G.step = function () { const r = st.apply(this, arguments), w = this.world, g = w && w.goldList.find(q => q.state === 'float'); if (g && window._gt.length < 4000) window._gt.push([g.x - g.ax, g.y - g.ay, g.rot, w.time]); return r; };
  });
  await sleep(3700);
  const mo = await p.evaluate(() => {
    const T = window._gt, u = BCC.debug.world.layout.unit, C = BCC.CONFIG.gold;
    const xs = T.map(t => t[0]), ys = T.map(t => t[1]), rs = T.map(t => t[2]);
    let jump = 0; for (let i = 1; i < T.length; i++) jump = Math.max(jump, Math.hypot(T[i][0] - T[i - 1][0], T[i][1] - T[i - 1][1]) / Math.max(1e-6, T[i][3] - T[i - 1][3]));
    return { n: T.length, ax: (Math.max(...xs) - Math.min(...xs)) / 2 / u, ay: (Math.max(...ys) - Math.min(...ys)) / 2 / u, rot: Math.max(...rs.map(Math.abs)), maxSpeed: jump / u, Ax: C.Ax, Ay: C.Ay, bank: C.bank, period: C.period };
  });
  check('gold: figure-8 amplitude ≈ Ax 0.45 / Ay 0.18 unit around its anchor', mo.n > 50 && Math.abs(mo.ax - 0.45) < 0.05 && Math.abs(mo.ay - 0.18) < 0.03, mo);
  check('gold: banks gently (|rot| ≤ 0.18 rad) and moves smoothly (speed ≤ 1.2 unit/s, no jumps)', mo.rot <= 0.18 + 1e-6 && mo.rot > 0.1 && mo.maxSpeed < 1.2, mo);
  await p.evaluate(() => { const w = BCC.debug.world; w.pieApples = 7; w.hearts = 2; });
  await p.screenshot({ path: OUT + '/func_gold_float.png' });
  // catch it: drop when the game's own predictor says this block will catch it (pinned fallback)
  const b = await p.evaluate(() => { const w = BCC.debug.world; return { s: w.score, apples: w.apples, pa: w.pieApples, hearts: w.hearts, n: window._ev.length, golds: w.golds, stat: w.stats.golds }; });
  let natural = await armDrop(p, 'gold', 20000);
  if (!natural) { await p.evaluate(() => { window._pinGold = true; }); await armDrop(p, 'safe'); await p.evaluate(() => { window._pinGold = false; }); }
  const a = await p.evaluate(([n, L]) => { const w = BCC.debug.world, ev = window._ev.slice(n); return { s: w.score, apples: w.apples, pa: w.pieApples, hearts: w.hearts, golds: w.golds, stat: w.stats.golds, st: w.getState().golds, exp: (new Function('return ' + L))()(ev),
    gold: ev.filter(e => e.type === 'gold').map(e => ({ points: e.points, notes: e.notes, total: e.total })), notes: ev.filter(e => e.type === 'apple').length,
    order: ev.filter(e => e.type === 'gold' || e.type === 'pie').map(e => e.type), pie: ev.filter(e => e.type === 'pie').map(e => e.gained), gl: w.goldList.map(g => g.state) }; }, [b.n, LEDGER_JS.toString()]);
  check('gold: the falling block catches it (predictLanding().gold was right' + (natural ? '' : ' — pinned fallback used') + ')', a.gold.length === 1, { natural, a });
  check('gold: golden note = +25 points and +5 notes (gold event points 25, notes 5, total = world.apples)', a.gold.length === 1 && a.gold[0].points === 25 && a.gold[0].notes === 5 && a.apples - b.apples === 5 + a.notes && a.gold[0].total >= b.apples + 5 && a.gold[0].total <= a.apples, a);
  check('gold: score delta matches the ledger (stay + perfect + 25 + notes)', a.s - b.s === a.exp && a.exp >= 35, { delta: a.s - b.s, exp: a.exp });
  check('gold: golds / stats.golds / getState().golds count the catch', a.golds === 1 && a.stat === 1 && a.st === 1, a);
  check('gold: 7 + 5 notes → one Encore (+1 heart), the gold event comes BEFORE the pie event, remainder kept', a.order[0] === 'gold' && a.order.filter(t => t === 'pie').length === 1 && a.pie[0] === true && a.hearts === 3 && a.pa === (7 + 5 + a.notes) % 10, a);
  await sleep(600);
  check('gold: a caught golden note is gone from goldList after its zip-up (≤ 0.6 s)', await p.evaluate(() => BCC.debug.world.goldList.length === 0));
  // lifetime: spawn, then 2 blocks that do not catch it → it floats away (goldGone), no penalty
  await holding(p);
  await p.evaluate(() => { BCC.debug.world.hearts = 99; window._ev = []; BCC.debug.spawnGold(); });
  const b2 = await p.evaluate(() => ({ s: BCC.debug.world.score, h: BCC.debug.world.hearts }));
  const ok1 = await armDrop(p, 'nogold', 25000);
  const l1 = await p.evaluate(() => ({ gl: BCC.debug.world.goldList.map(g => ({ state: g.state, life: g.life })), gone: window._ev.filter(e => e.type === 'goldGone').length, caught: window._ev.filter(e => e.type === 'gold').length }));
  check('gold: after 1 more block it still floats (life 1)', ok1 && l1.caught === 0 && l1.gone === 0 && l1.gl.length === 1 && l1.gl[0].state === 'float' && l1.gl[0].life === 1, l1);
  const ok2 = await armDrop(p, 'nogold', 25000);
  const l2 = await p.evaluate(() => ({ gl: BCC.debug.world.goldList.map(g => ({ state: g.state, life: g.life, fade: g.fade })), gone: window._ev.filter(e => e.type === 'goldGone').length, caught: window._ev.filter(e => e.type === 'gold').length }));
  check('gold: after the 2nd block it leaves: goldGone event, state "leaving"', ok2 && l2.caught === 0 && l2.gone === 1 && (l2.gl.length === 0 || l2.gl[0].state === 'leaving'), l2);
  await sleep(1000);
  const l3 = await p.evaluate(b => { const w = BCC.debug.world, ev = window._ev; return { n: w.goldList.length, lost: b.h - w.hearts, misses: ev.filter(e => e.type === 'heartLost').length, ds: w.score - b.s, stays: ev.filter(e => e.type === 'land' && e.stay).length }; }, b2);
  check('gold: it fades out within 0.8 s and is removed; no heart or score penalty for letting it go', l3.n === 0 && l3.lost === l3.misses && l3.ds >= 10 * l3.stays, l3);
  // the goal show sends a floating golden note away
  await holding(p);
  await p.evaluate(() => { const w = BCC.debug.world; BCC.debug.spawnGold(); w.goal = w.placed + 1; window._ev = []; });
  await armDrop(p, 'perfect');
  await p.waitForFunction(() => window._ev.some(e => e.type === 'goal'), null, { timeout: 8000 }).catch(() => {});
  const gs = await p.evaluate(() => ({ goal: window._ev.findIndex(e => e.type === 'goal'), gone: window._ev.findIndex(e => e.type === 'goldGone'), caught: window._ev.some(e => e.type === 'gold') }));
  check('gold: reaching the goal makes a floating golden note float away (goldGone after goal)', gs.caught || (gs.goal >= 0 && gs.gone > gs.goal), gs);
  check('gold: no console errors (debug golden notes)', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();

  // natural cadence with the bot (Easy: every round([6..8] × 0.7) = 4–6 blocks; never in the first 2 blocks of a level)
  let goldCaught = 0;
  for (const diff of ['easy', 'normal']) {
    const o = await open({ viewport: { width: 1280, height: 720 } }, `?mute=1&seed=5&diff=${diff}&autostart=1&bot=1&skill=0.9&speed=8`);
    const q = o.page;
    await waitMode(q, 'playing');
    await q.evaluate(() => {
      const G = BCC.Game, st = G.step; window._gx = { maxFloat: 0 };
      G.step = function () { const r = st.apply(this, arguments), w = this.world; if (w) window._gx.maxFloat = Math.max(window._gx.maxFloat, w.goldList.filter(m => m.state === 'float').length); return r; };
      BCC.debug.world.hearts = 99;
    });
    await q.waitForFunction(() => BCC.debug.world.stats.goldSpawns >= 4 || BCC.Game.mode !== 'playing', null, { timeout: 120000 }).catch(() => {});
    const N = await q.evaluate(() => {
      const ev = window._ev, s = BCC.debug.world.stats, w = BCC.debug.world;
      const spawns = ev.filter(e => e.type === 'goldSpawn').map(e => ({ placed: e.placed, level: e.wlevel }));
      // blocks placed between golden notes (same level only)
      const lands = ev.filter(e => e.type === 'land' && e.stay || e.type === 'goldSpawn' || e.type === 'levelUp');
      const gaps = []; let n = null;
      for (const e of lands) { if (e.type === 'levelUp') n = null; else if (e.type === 'goldSpawn') { if (n !== null) gaps.push(n); n = 0; } else if (n !== null) n++; }
      return { spawns, gaps, spawnStat: s.goldSpawns, caught: s.golds, gone: s.goldGone, alive: w.goldList.filter(g => g.state === 'float').length, mx: window._gx.maxFloat, mode: BCC.Game.mode, every: w.diff.goldEvery };
    });
    const lo = Math.max(3, Math.round(6 * N.every)), hi = Math.round(8 * N.every);
    check(`gold/${diff}: golden notes appear naturally (≥ 2 spawns)`, N.spawnStat >= 2, N);
    check(`gold/${diff}: never while the first 2 blocks of a level are placed`, N.spawns.every(s => s.placed >= 2), N.spawns);
    check(`gold/${diff}: never more than one floating at a time`, N.mx <= 1, N.mx);
    check(`gold/${diff}: blocks between golden notes ≥ ${lo} (cadence ${lo}–${hi} counted while none is alive)`, N.gaps.every(g => g >= lo), { gaps: N.gaps, lo, hi });
    check(`gold/${diff}: every spawn is caught or floats away (spawns = caught + gone + alive)`, N.spawnStat === N.caught + N.gone + N.alive, N);
    // the bot's catch rate is ~80 % (sims), but browser frame timing makes one short run vary: judge easy + normal together
    goldCaught += N.caught;
    if (diff === 'normal') check('gold: the bot catches at least one natural golden note (easy + normal runs)', goldCaught >= 1, { goldCaught });
    check(`gold/${diff}: no console errors`, o.errs.length === 0 && await q.evaluate(() => BCC.debug.stats.errors.length === 0), o.errs.slice(0, 3));
    await o.ctx.close();
  }
}

// ======================================================================= all 4 seasons + loop
async function sZones() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 960, height: 540 } }, '?mute=1&seed=17&diff=easy');
  await startPlaying(p);
  await p.evaluate(() => {
    const G = BCC.Game, st = G.step; window._lt = [];
    G.step = function () {
      const r = st.apply(this, arguments), w = this.world;
      if (this.mode === 'playing' && w) {
        const A = window._lt; let L = A[A.length - 1];
        if (!L || L.level !== w.level) { L = { level: w.level, zone: w.zone, key: w.planet.key, loop: w.loop, goal: w.goal, swingW: w.planet.swingW, g: w.planet.g, n: 0, vis: null, wz: null, music: null }; A.push(L); }
        else {
          L.n++;
          if (L.n === 240) { L.vis = this.renderer.vis.cur; L.wz = this.weather.zone; L.music = BCC.Audio.zone; L.wkinds = [...new Set(this.weather.particles.map(q => q.sprite))].sort(); }
        }
      }
      return r;
    };
    BCC.debug.setBot(true, 1); BCC.debug.setSpeed(8);
  });
  const ok = await p.waitForFunction(() => BCC.debug.world.level >= 4 && BCC.debug.world.placed >= 3, null, { timeout: 240000 }).then(() => true, () => false);
  await p.evaluate(() => BCC.debug.setSpeed(1));
  const R = await p.evaluate(() => ({ lt: window._lt, ups: window._ev.filter(e => e.type === 'levelUp').map(e => [e.level, e.zone]), goals: window._ev.filter(e => e.type === 'goal').map(e => e.bonus), ghosts: window._ev.filter(e => e.type === 'ghost').length, perf: window._ev.filter(e => e.type === 'perfect').length, lant: window._ev.filter(e => e.type === 'lantern').length, w: { level: BCC.debug.world.level, zone: BCC.debug.world.zone, loop: BCC.debug.world.loop, goal: BCC.debug.world.goal }, mode: BCC.Game.mode }));
  check('zones: a perfect bot plays spring → summer → autumn → winter → spring (round 2)', ok && JSON.stringify(R.ups) === JSON.stringify([[1, 1], [2, 2], [3, 3], [4, 0]]), { ok, ups: R.ups, w: R.w, mode: R.mode });
  const keys = R.lt.slice(0, 5).map(l => l.key), goals = R.lt.slice(0, 5).map(l => l.goal);
  check('zones: season keys spring / summer / autumn / winter / spring, goals 10 / 12 / 13 / 15 / 11', keys.join() === 'spring,summer,autumn,winter,spring' && goals.join() === '10,12,13,15,11', { keys, goals });
  check('zones: 4 goal shows with bonuses 100 / 200 / 300 / 400 and Trill each time', JSON.stringify(R.goals) === '[100,200,300,400]' && R.ghosts === 4, { goals: R.goals, ghosts: R.ghosts });
  check('zones: round 2 spring: loop 1, goal 11, gondola swings faster than round 1', R.w.loop === 1 && R.w.goal === 11 && R.lt.length >= 5 && R.lt[4].swingW > R.lt[0].swingW, { loop: R.w.loop, goal: R.w.goal, sw: R.lt.map(l => +l.swingW.toFixed(2)) });
  check('zones: gravity ramps up across the seasons', R.lt.length >= 4 && R.lt[0].g < R.lt[1].g && R.lt[1].g < R.lt[2].g && R.lt[2].g < R.lt[3].g, R.lt.map(l => l.g));
  const vis = R.lt.slice(0, 5).map(l => [l.zone, l.vis, l.wz, l.music]);
  check('zones: renderer scene, weather and music zone switch to each season', vis.every(([z, v, wz, m]) => v === z && wz === z && m === z), vis);
  const wk = R.lt.slice(0, 4).map(l => l.wkinds || []);
  const expK = [['petal'], ['bubble'], ['leaf'], ['snow']];
  check('zones: each season\'s weather (spring petals, summer bubbles, autumn leaves, winter snow)', expK.every((k, i) => k.every(x => wk[i].includes(x))), wk);
  check('zones: every perfect hung a jingle bell over the whole trip', R.perf > 0 && R.perf === R.lant, { perf: R.perf, lant: R.lant });
  check('zones: no console errors', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= hearts / game over
async function sHearts() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=3&diff=normal');
  await startPlaying(p, true);
  check('hearts: Normal starts with 3 hearts', await p.evaluate(() => BCC.debug.world.hearts === 3 && BCC.debug.world.maxHearts === 3));
  await armDrop(p, 'miss');
  await sleep(300);
  const s = await p.evaluate(() => ({ hearts: BCC.debug.world.hearts, miss: window._ev.filter(e => e.type === 'miss').length, hl: window._ev.filter(e => e.type === 'heartLost').length }));
  check('hearts: a miss costs exactly one heart', s.hearts === 2 && s.miss === 1 && s.hl === 1, s);
  await holding(p);
  await p.evaluate(() => { BCC.debug.world.pieApples = 9; });
  let pie = null;
  for (let i = 0; i < 10 && !pie; i++) {
    const has = await p.evaluate(() => BCC.debug.world.appleList.some(c => c.state === 'float'));
    const n = await p.evaluate(() => window._ev.length);
    await armDrop(p, has ? 'apple' : 'perfect');
    pie = await p.evaluate(n => { const ev = window._ev.slice(n), e = ev.find(e => e.type === 'pie'); return e ? { gained: e.gained, hearts: BCC.debug.world.hearts, pieApples: BCC.debug.world.pieApples, pies: BCC.debug.world.stats.pies, notes: ev.filter(e => e.type === 'apple').length } : null; }, n);
  }
  check('hearts: the 10th note → Encore, +1 heart (pie event, counter keeps the remainder)', pie && pie.gained && pie.hearts === 3 && pie.pieApples === pie.notes - 1 && pie.pies === 1, pie);
  await p.evaluate(() => { BCC.debug.world.hearts = 2; });
  await holding(p);
  await armDrop(p, 'miss');
  await sleep(200);
  check('hearts: second miss → 1 heart left', await p.evaluate(() => BCC.debug.world.hearts === 1));
  await armDrop(p, 'miss');
  check('hearts: last heart lost → game over screen', await waitMode(p, 'over', 8000) && await ui(p) === 'scrOver');
  const ov = await p.evaluate(() => ({ phase: BCC.debug.world.phase, hud: document.getElementById('hud').classList.contains('hidden'), games: BCC.debug.stats.games }));
  check('hearts: world phase over, HUD hidden, game counted', ov.phase === 'over' && ov.hud && ov.games === 1, ov);
  await p.evaluate(() => { BCC.Game.urlDiff = null; BCC.Game.setSetting('difficulty', 'easy'); });
  await startPlaying(p, true);
  check('hearts: Easy starts with 6 hearts', await p.evaluate(() => BCC.debug.world.hearts === 6 && BCC.debug.world.maxHearts === 6));
  await p.evaluate(() => { BCC.debug.world.hearts = 1; });
  await armDrop(p, 'miss');
  await p.waitForFunction(() => BCC.Game.deadT >= 0, null, { timeout: 8000 }).catch(() => {});
  await p.keyboard.press('Escape');
  const dm = await mode(p);
  check('hearts: Esc during the game-over delay does not open Pause', dm !== 'paused', dm);
  await waitMode(p, 'over');
  check('hearts: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= pause / resume
async function sPause() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=3&diff=normal');
  await startPlaying(p);
  await p.keyboard.press('Escape');
  check('pause: Esc pauses', await mode(p) === 'paused' && await ui(p) === 'scrPause');
  const t0 = await p.evaluate(() => BCC.debug.world.time);
  await sleep(700);
  check('pause: the world is frozen while paused', await p.evaluate(() => BCC.debug.world.time) === t0);
  await p.keyboard.press('Escape');
  check('pause: Esc again resumes', await mode(p) === 'playing');
  await sleep(300);
  const t1 = await p.evaluate(() => BCC.debug.world.time);
  check('pause: time runs again after resume, with no big jump', t1 > t0 && t1 - t0 < 0.6, { dt: +(t1 - t0).toFixed(3) });
  await p.keyboard.press('KeyP');
  check('pause: P pauses', await mode(p) === 'paused');
  await p.keyboard.press('KeyP');
  check('pause: P resumes', await mode(p) === 'playing');
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  check('pause: window blur auto-pauses', await mode(p) === 'paused');
  await p.click('#btnResume'); await waitMode(p, 'playing');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('pause: visibilitychange (hidden) auto-pauses', await mode(p) === 'paused');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(200);
  check('pause: coming back stays paused until the player resumes', await mode(p) === 'paused' && await ui(p) === 'scrPause');
  await p.click('#btnResume');
  // pause during a falling block: resume continues the same fall
  await holding(p);
  await p.evaluate(() => { BCC.debug.drop(); BCC.Game.pause(); });
  const f0 = await p.evaluate(() => ({ phase: BCC.debug.world.phase, y: BCC.debug.world.falling && BCC.debug.world.falling.y }));
  await sleep(400);
  const f1 = await p.evaluate(() => ({ phase: BCC.debug.world.phase, y: BCC.debug.world.falling && BCC.debug.world.falling.y }));
  check('pause: a falling block freezes mid-air while paused', f0.phase === 'fall' && f1.phase === 'fall' && f0.y === f1.y, { f0, f1 });
  await p.evaluate(() => BCC.Game.resume());
  await p.evaluate(() => BCC.Game.toTitle());
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  check('pause: blur on the title does nothing', await mode(p) === 'title' && await ui(p) === 'scrTitle');
  check('pause: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= settings
async function sSettings() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let { page: p, errs } = await open(null, '?seed=2', ctx);
  const ls = () => p.evaluate(() => JSON.parse(localStorage.getItem('bcc:settings') || 'null'));
  check('settings: first run defaults (sfx on, music on, Easy, not muted)', await p.evaluate(() => { const s = BCC.Game.settings; return s.sfx && s.music && !s.muted && s.difficulty === 'easy'; }));
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('label.set:has(#setSfx)');
  await p.click('label.set:has(#setMusic)');
  await p.click('#setDifficulty button[data-v=hard]');
  await p.click('#scrSettings .btn-back'); await waitUi(p, 'scrTitle');
  await p.keyboard.press('KeyM');
  let s = await ls();
  check('settings: sfx/music off, Hard and mute saved to localStorage (bcc:settings)', s && s.sfx === false && s.music === false && s.difficulty === 'hard' && s.muted === true, s);
  await p.reload(); await instrument(p);
  const r = await p.evaluate(() => ({ s: BCC.Game.settings, sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, on: document.querySelector('#setDifficulty .on') && document.querySelector('#setDifficulty .on').dataset.v, diff: BCC.Game.difficulty(), a: { sfx: BCC.Audio.sfxOn, music: BCC.Audio.musicOn, muted: BCC.Audio.muted } }));
  check('settings: survive a reload (state + controls + audio options)', !r.s.sfx && !r.s.music && r.s.muted && r.s.difficulty === 'hard' && !r.sfx && !r.music && r.on === 'hard' && r.diff === 'hard' && r.a.muted === true, r);
  await p.evaluate(() => BCC.Game.startGame()); await waitMode(p, 'playing');
  check('settings: a new game uses the saved difficulty (Hard)', await p.evaluate(() => BCC.debug.world.difficulty === 'hard' && BCC.debug.world.maxHearts === 3));
  await p.evaluate(() => BCC.Game.toTitle());
  await p.evaluate(() => { localStorage.clear(); });
  await p.goto(GAME + '?mute=1&diff=normal&seed=2'); await instrument(p);
  check('settings: ?mute=1 mutes audio without touching saved settings', await p.evaluate(() => BCC.Game.urlMute && !BCC.Game.settings.muted && BCC.Audio.muted));
  check('settings: ?diff=normal is used for play', await p.evaluate(() => BCC.Game.difficulty() === 'normal'));
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('label.set:has(#setSfx)');
  await p.click('#scrSettings .btn-back'); await waitUi(p, 'scrTitle');
  s = await ls();
  check('settings: saving another setting under ?mute=1&diff=normal stores muted:false, difficulty:easy', s && s.muted === false && s.difficulty === 'easy' && s.sfx === false, s);
  const segOn = await p.evaluate(() => { BCC.UI.show('scrSettings'); const b = document.querySelector('#setDifficulty .on'); return b && b.dataset.v; });
  check('settings: with ?diff=normal the Settings screen shows the difficulty actually played', segOn === 'normal', segOn);
  await p.evaluate(() => BCC.UI.show('scrTitle'));
  await p.keyboard.press('KeyM');
  s = await ls();
  check('settings: M under ?mute=1 unmutes for this session without saving "muted"', await p.evaluate(() => !BCC.Game.urlMute) && s.muted === false, s);
  await p.goto(GAME + '?seed=2'); await instrument(p);
  check('settings: after leaving the test URL the saved difficulty is still Easy, not muted', await p.evaluate(() => BCC.Game.difficulty() === 'easy' && !BCC.Game.settings.muted));
  check('settings: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= storage keys
async function sStorage() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: p, errs } = await open(null, '?seed=2', ctx);
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await instrument(p);
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('label.set:has(#setMusic)'); await p.click('#setDifficulty button[data-v=normal]');
  await p.fill('#setVolume', '55'); await p.dispatchEvent('#setVolume', 'input');
  await p.click('#scrSettings .btn-back'); await waitUi(p, 'scrTitle');
  await startPlaying(p, true); await killNow(p, 77); await sleep(800);
  await p.keyboard.press('KeyM');
  const keys = await p.evaluate(() => Object.keys(localStorage));
  const bad = keys.filter(k => !k.startsWith('bcc:'));
  check('storage: every key the game writes uses the bcc: prefix (shared GitHub Pages origin)', bad.length === 0 && keys.length >= 3, { keys, bad });
  check('storage: expected keys present (settings, best_normal, volume)', ['bcc:settings', 'bcc:best_normal', 'bcc:volume'].every(k => keys.includes(k)), keys);
  const s = await p.evaluate(() => JSON.parse(localStorage.getItem('bcc:settings')));
  check('storage: settings JSON holds only sfx / music / muted / difficulty', s && Object.keys(s).sort().join() === 'difficulty,music,muted,sfx', s);
  await p.goto(GAME + '?mute=1&diff=hard&speed=4&bot=1&autostart=1&autorestart=1&seed=3&level=2&debug=1&skill=0.3'); await instrument(p);
  await sleep(2500);
  const lv = await p.evaluate(() => ({ level: BCC.debug.world.level, zone: BCC.debug.world.zone, diff: BCC.debug.world.difficulty, speed: BCC.Game.speed, bot: !!BCC.Game.bot }));
  check('storage: ?level=2&diff=hard&speed=4&bot=1&autostart=1 start a Hard autumn game, bot, ×4', lv.level === 2 && lv.zone === 2 && lv.diff === 'hard' && lv.speed === 4 && lv.bot, lv);
  await p.evaluate(() => { BCC.Game.setSetting('sfx', true); });
  const after = await p.evaluate(() => JSON.parse(localStorage.getItem('bcc:settings')));
  check('storage: with test flags on, a settings save keeps muted/difficulty as the player chose', after.muted === s.muted && after.difficulty === 'normal', { before: s, after });
  const flagKeys = await p.evaluate(() => Object.keys(localStorage).filter(k => /speed|bot|autostart|autorestart|seed|level|debug|urlMute|urlDiff|skill/i.test(k)));
  check('storage: no test-flag keys stored', flagKeys.length === 0, flagKeys);
  await p.evaluate(() => { localStorage.setItem('bcc:settings', '{not json'); localStorage.setItem('bcc:best_easy', 'abc'); });
  await p.goto(GAME + '?mute=1&seed=2'); await instrument(p);
  const d = await p.evaluate(() => ({ s: BCC.Game.settings, best: BCC.Game.best('easy'), title: document.getElementById('bestTitle').textContent }));
  check('storage: a corrupt settings value / best score boots with defaults (no NaN)', d.s.difficulty === 'easy' && d.best === 0 && d.title === '0', d);
  await p.evaluate(() => { localStorage.setItem('bcc:settings', JSON.stringify({ difficulty: 'insane', sfx: true, music: true, muted: false })); });
  await p.reload(); await instrument(p);
  check('storage: an unknown saved difficulty falls back to Easy', await p.evaluate(() => BCC.Game.difficulty() === 'easy'));
  check('storage: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= best score per difficulty
async function sBest() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: p, errs } = await open(null, '?mute=1&seed=4', ctx);
  await p.evaluate(() => { localStorage.clear(); BCC.Storage.cache = {}; });
  for (const [d, sc] of [['easy', 120], ['normal', 340], ['hard', 560]]) {
    await p.evaluate(d => BCC.Game.setSetting('difficulty', d), d);
    await startPlaying(p, true);
    await killNow(p, sc);
  }
  const b = await p.evaluate(() => ['easy', 'normal', 'hard'].map(d => localStorage.getItem('bcc:best_' + d)));
  check('best: saved separately per difficulty (bcc:best_easy / _normal / _hard)', b[0] === '120' && b[1] === '340' && b[2] === '560', b);
  check('best: game over shows NEW! for a new best', await p.evaluate(() => !document.getElementById('newBest').classList.contains('hidden')));
  await p.evaluate(() => BCC.Game.setSetting('difficulty', 'normal'));
  await startPlaying(p, true); await killNow(p, 100);
  check('best: a lower score keeps the old best and shows no NEW!', await p.evaluate(() => localStorage.getItem('bcc:best_normal') === '340' && document.getElementById('overBest').textContent === '340' && document.getElementById('newBest').classList.contains('hidden')));
  await sleep(800);
  await p.click('#btnOverMenu'); await waitUi(p, 'scrTitle');
  const titles = [];
  for (const d of ['easy', 'normal', 'hard']) { await p.evaluate(d => { BCC.Game.setSetting('difficulty', d); BCC.UI.show('scrTitle'); }, d); titles.push(await p.textContent('#bestTitle')); }
  check('best: the title shows the best of the chosen difficulty', titles.join() === '120,340,560', titles);
  await p.evaluate(() => BCC.Game.setSetting('difficulty', 'easy'));
  await startPlaying(p, true);
  await p.evaluate(() => { BCC.Game.setSetting('difficulty', 'hard'); BCC.debug.world.score = 200; });
  await sleep(200);
  const hudBest = await p.evaluate(() => BCC.Game.best(BCC.Game.runDifficulty));
  await killNow(p, 200);
  check('best: a run started on Easy saves to best_easy even if Settings changed mid-run', await p.evaluate(() => localStorage.getItem('bcc:best_easy') === '200' && localStorage.getItem('bcc:best_hard') === '560'));
  check('best: the in-game HUD "Best" belongs to the run\'s difficulty', hudBest === 120, { hudBest, expected: 120 });
  await p.goto(GAME + '?mute=1&seed=4&diff=hard'); await instrument(p);
  await startPlaying(p, true); await killNow(p, 999);
  check('best: a ?diff=hard run saves to best_hard (the difficulty actually played)', await p.evaluate(() => localStorage.getItem('bcc:best_hard') === '999' && JSON.parse(localStorage.getItem('bcc:settings')).difficulty === 'hard'));
  await sleep(800);
  await p.click('#btnOverMenu'); await waitUi(p, 'scrTitle');
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('#btnResetBest');
  check('best: one tap on Reset only arms it ("Sure?")', await p.evaluate(() => localStorage.getItem('bcc:best_hard') === '999' && document.getElementById('btnResetBest').textContent === 'Sure?'));
  await p.click('#btnResetBest');
  check('best: a second tap clears every best', await p.evaluate(() => ['easy', 'normal', 'hard'].every(d => localStorage.getItem('bcc:best_' + d) === null)));
  check('best: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= pictures
async function sPictures() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 1280, height: 720 } }, '?mute=1&seed=4');
  const mk = await p.evaluate(async () => {
    const out = {};
    const enc = (c, type, q) => new Promise(r => c.toBlob(b => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(b); }, type, q));
    let c = document.createElement('canvas'); c.width = 300; c.height = 240; let g = c.getContext('2d');
    g.fillStyle = '#e33'; g.beginPath(); g.arc(150, 120, 90, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(120, 90, 60, 60);
    out.png = await enc(c, 'image/png');
    c = document.createElement('canvas'); c.width = 640; c.height = 480; g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 640, 480); gr.addColorStop(0, '#3a7'); gr.addColorStop(1, '#fd5'); g.fillStyle = gr; g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#933'; g.beginPath(); g.arc(320, 240, 140, 0, 7); g.fill();
    out.opaque = await enc(c, 'image/jpeg', 0.9);
    c = document.createElement('canvas'); c.width = 4000; c.height = 3000; g = c.getContext('2d');
    const g2 = g.createLinearGradient(0, 0, 4000, 3000); g2.addColorStop(0, '#147'); g2.addColorStop(0.5, '#6cf'); g2.addColorStop(1, '#fe9'); g.fillStyle = g2; g.fillRect(0, 0, 4000, 3000);
    for (let i = 0; i < 300; i++) { g.fillStyle = `hsl(${i * 37 % 360},70%,60%)`; g.beginPath(); g.arc((i * 911) % 4000, (i * 577) % 3000, 40 + i % 90, 0, 7); g.fill(); }
    out.huge = await enc(c, 'image/png');
    return out;
  });
  const files = {
    png: { name: 'sticker.png', mimeType: 'image/png', buffer: Buffer.from(mk.png, 'base64') },
    opaque: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(mk.opaque, 'base64') },
    huge: { name: 'huge.png', mimeType: 'image/png', buffer: Buffer.from(mk.huge, 'base64') },
    txt: { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') },
    broken: { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not really a png') }
  };
  const slotIndex = { hero: 0, crate: 1, apple: 2, bg_spring: 3, bg_summer: 4, bg_autumn: 5, bg_winter: 6 };
  await p.click('#btnCustomize'); await waitUi(p, 'scrCustom');
  const names = await p.evaluate(() => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent));
  check('pictures: 7 slots (Bonbon, Block, Note, Spring, Summer, Autumn, Winter)', names.length === 7 && /Bonbon/.test(names[0]) && /Block/.test(names[1]) && /Note/.test(names[2]) && ['Spring', 'Summer', 'Autumn', 'Winter'].every((n, i) => names[i + 3].includes(n)), names);
  const prevOk = await p.evaluate(() => [...document.querySelectorAll('#slotGrid .slot .prev')].map(pv => { const im = pv.querySelector('img'), cv = pv.querySelector('canvas'); return !!(im && im.getAttribute('src')) || !!cv; }));
  check('pictures: every card shows a default preview (sprite or season thumbnail)', prevOk.every(Boolean), prevOk);
  async function pick(slot, file, viaPreview) {
    await p.evaluate(() => { const t = document.getElementById('toast'); t.classList.add('hidden'); t.textContent = ''; });
    const sel = `#slotGrid .slot:nth-child(${slotIndex[slot] + 1}) ${viaPreview ? '.prev' : '[data-act=pick]'}`;
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click(sel)]);
    await fc.setFiles(file);
    await p.waitForFunction(() => { const t = document.getElementById('toast'); return !t.classList.contains('hidden') && t.textContent && !/Saving/.test(t.textContent); }, null, { timeout: 20000 }).catch(() => {});
    return p.evaluate(() => document.getElementById('toast').textContent);
  }
  // setInputFiles on the hidden input (the documented path) for one slot as well
  async function setInput(slot, file) {
    await p.evaluate(s => { BCC.UI._pickSlot = s; const t = document.getElementById('toast'); t.classList.add('hidden'); t.textContent = ''; }, slot);
    await p.setInputFiles('#filePick', file);
    await p.waitForFunction(() => { const t = document.getElementById('toast'); return !t.classList.contains('hidden') && t.textContent && !/Saving/.test(t.textContent); }, null, { timeout: 20000 }).catch(() => {});
    return p.evaluate(() => document.getElementById('toast').textContent);
  }
  const stored = slot => p.evaluate(async slot => {
    const d = localStorage.getItem('bcc:img_' + slot); if (!d) return null;
    const im = new Image(); im.src = d; await im.decode();
    return { w: im.naturalWidth, h: im.naturalHeight, kb: Math.round(d.length / 1024), type: d.slice(5, d.indexOf(';')), shape: localStorage.getItem('bcc:shape_' + slot) };
  }, slot);
  let toast = await pick('hero', files.png), s = await stored('hero');
  check('pictures: PNG with transparency → Bonbon (hero), kept whole ("fit")', /saved/i.test(toast) && s && (s.shape === 'fit' || s.shape === null) && await p.evaluate(() => BCC.Assets.hasCustom('hero')), { toast, s });
  toast = await setInput('crate', files.opaque); s = await stored('crate');
  check('pictures: setInputFiles(#filePick) with a JPEG photo → Block saved (not round by default)', /saved/i.test(toast) && s && s.shape !== 'circle', { toast, s });
  toast = await pick('apple', files.png, true); s = await stored('apple');
  check('pictures: tapping the preview also opens the picker → Note picture saved', /saved/i.test(toast) && s, { toast, s });
  const tag = await p.textContent('#slotGrid .slot:nth-child(1) .tag');
  check('pictures: the card shows "Your picture"', /Your picture/.test(tag), tag);
  toast = await pick('bg_summer', files.txt); s = await stored('bg_summer');
  check('pictures: a text file → friendly error toast, nothing stored', /picture file/i.test(toast) && s === null, toast);
  toast = await pick('bg_summer', files.broken); s = await stored('bg_summer');
  check('pictures: a broken "PNG" → friendly error toast, nothing stored', /could not be opened/i.test(toast) && s === null, toast);
  toast = await pick('bg_spring', files.huge); s = await stored('bg_spring');
  check('pictures: 4000×3000 picture → spring background downscaled to 1600×1200 JPEG', /saved/i.test(toast) && s && s.w === 1600 && s.h === 1200 && s.type === 'image/jpeg', { toast, s });
  toast = await pick('crate', files.huge); s = await stored('crate');
  check('pictures: 4000×3000 picture → block downscaled to ≤ 512 px', /saved/i.test(toast) && s && Math.max(s.w, s.h) <= 512, { toast, s });
  await p.click('#slotGrid .slot:nth-child(1) .shape button[data-shape=circle]');
  check('pictures: shape button switches Bonbon to Round', await p.evaluate(() => localStorage.getItem('bcc:shape_hero') === 'circle' && BCC.Assets.custom.hero.width === 512));
  await p.screenshot({ path: OUT + '/func_pictures.png' });
  await p.click('#scrCustom .btn-back'); await waitUi(p, 'scrTitle');
  await p.evaluate(() => { BCC.Game.startGame(); BCC.debug.setBot(true, 0.9); BCC.debug.setSpeed(3); });
  await p.waitForFunction(() => BCC.debug.world.placed >= 4, null, { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => { BCC.debug.spawnGold(); BCC.debug.setSpeed(1); }); await sleep(500);
  const play = await p.evaluate(() => { const R = BCC.Game.renderer, w = BCC.debug.world; return { custom: !!R.background(0).custom, zone: R.vis.cur, placed: w.placed, errors: BCC.debug.stats.errors.length }; });
  await p.screenshot({ path: OUT + '/func_custom_play.png' });
  const px = await p.evaluate(() => { const c = BCC.Game.renderer.canvas, g = c.getContext('2d'); const d = g.getImageData(0, Math.round(c.height * 0.3), c.width, 1).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); });
  check('pictures: the game plays with custom Bonbon / block / note / spring background (no errors)', play.custom && play.placed >= 4 && play.errors === 0, play);
  check('pictures: the frame is actually drawn (not blank)', px > 30, Math.round(px));
  await p.evaluate(() => BCC.debug.gotoLevel(1)); await sleep(1500);
  check('pictures: seasons without a custom picture still use the default scene', await p.evaluate(() => !BCC.Game.renderer.background(1).custom));
  await p.evaluate(() => BCC.Game.toTitle()); await p.click('#btnCustomize'); await waitUi(p, 'scrCustom');
  for (const sl of ['bg_summer', 'bg_autumn', 'bg_winter']) {
    const t = await pick(sl, files.opaque), s2 = await stored(sl);
    check(`pictures: ${sl} background saved (JPEG, ≤ 1600 px)`, /saved/i.test(t) && s2 && Math.max(s2.w, s2.h) <= 1600, { t, s2 });
  }
  const tags = await p.evaluate(() => [...document.querySelectorAll('#slotGrid .slot .tag')].map(t => /Your picture/.test(t.textContent)));
  check('pictures: all 7 cards show "Your picture"', tags.length === 7 && tags.every(Boolean), tags);
  await p.click('#scrCustom .btn-back'); await waitUi(p, 'scrTitle');
  await p.evaluate(() => { BCC.Game.startGame(); BCC.debug.gotoLevel(3); }); await sleep(2000);
  const nb = await p.evaluate(() => { const R = BCC.Game.renderer; return { custom: [0, 1, 2, 3].map(z => !!R.background(z).custom), vis: R.vis.cur, errors: BCC.debug.stats.errors.length }; });
  await p.screenshot({ path: OUT + '/func_custom_winter.png' });
  check('pictures: every season uses its own picture (winter shown, no errors)', nb.custom.every(Boolean) && nb.vis === 3 && nb.errors === 0, nb);
  await p.reload(); await instrument(p);
  check('pictures: custom pictures survive a reload (all 7 slots)', await p.evaluate(() => BCC.Assets.SLOTS.every(s => BCC.Assets.hasCustom(s.id)) && BCC.Assets.SLOTS.length === 7));
  await p.click('#btnCustomize'); await waitUi(p, 'scrCustom');
  await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]');
  const r1 = await p.evaluate(() => ({ hero: BCC.Assets.hasCustom('hero'), k: localStorage.getItem('bcc:img_hero'), shape: localStorage.getItem('bcc:shape_hero'), crate: BCC.Assets.hasCustom('crate') }));
  check('pictures: Reset on one card clears only that picture', !r1.hero && r1.k === null && r1.shape === null && r1.crate, r1);
  await p.click('#btnResetAll');
  const r2 = await p.evaluate(() => ({ any: BCC.Assets.SLOTS.some(s => BCC.Assets.hasCustom(s.id)), keys: Object.keys(localStorage).filter(k => /^bcc:(img|shape)_/.test(k)) }));
  check('pictures: Reset all clears every picture and its stored data', !r2.any && r2.keys.length === 0, r2);
  await p.click('#scrCustom .btn-back'); await waitUi(p, 'scrTitle');
  await p.evaluate(() => BCC.Game.startGame()); await sleep(800);
  check('pictures: after Reset all the default scene is drawn again', await p.evaluate(() => !BCC.Game.renderer.background(0).custom));
  check('pictures: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= seasons look (daytime, never dark)
async function sSeasonsLook() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 960, height: 540 } }, '?mute=1&seed=5&diff=normal');
  await startPlaying(p);
  const lum = () => p.evaluate(() => { const c = BCC.Game.renderer.canvas, g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; } return s / n; });
  const L = [];
  for (const z of [0, 1, 2, 3]) {
    await p.evaluate(z => BCC.debug.gotoLevel(z), z); await sleep(2500);
    const st = await p.evaluate(() => ({ light: BCC.debug.world.light, tint: BCC.debug.world.lightTint, n: BCC.debug.weather.particles.length }));
    st.lum = Math.round(await lum());
    L.push(st);
    await p.screenshot({ path: OUT + `/func_season_${SEASONS[z]}.png` });
  }
  check('seasons: world.light ≡ 1 and lightTint = season key on all 4 seasons', L.every((l, i) => l.light === 1 && l.tint === SEASONS[i]), L.map(l => [l.light, l.tint]));
  check('seasons: every season frame is daytime-bright (mean luminance > 90; winter dusk > 60)', L.slice(0, 3).every(l => l.lum > 90) && L[3].lum > 60, L.map(l => l.lum));
  check('seasons: weather particles on every season (bounded < 140)', L.every(l => l.n > 0 && l.n < 140), L.map(l => l.n));
  await p.evaluate(() => { BCC.debug.world.setTower([0, 0, 0, 0, 0, 0], { lanterns: true }); }); await holding(p); await sleep(300);
  const r = await p.evaluate(() => ({ lanterns: BCC.debug.world.getState().lanterns, kinds: [...new Set(BCC.debug.world.lights().map(l => l.kind))].sort() }));
  check('seasons: bells hung by setTower(…, {lanterns}) appear in lights() (kind "lantern"), bonbon halo present', r.lanterns >= 6 && r.kinds.includes('lantern') && r.kinds.includes('bonbon'), r);
  check('seasons: no console errors', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= layout
const HUD_JS = `(() => {
  const R = BCC.Game.renderer, w = BCC.debug.world, L = w.layout, c = R.canvas.getBoundingClientRect(), k = c.width / R.VW, camY = w.cam.y;
  const css = (x, y, ww, hh) => ({ l: c.left + x * k, t: c.top + y * k, r: c.left + (x + ww) * k, b: c.top + (y + hh) * k });
  const K = Math.min(R._hudK, 1.25), I = R.ins, x0 = I.left + 12, ptop = I.top + 12, pw = 190 * Math.min(K, 1.1), hb = R._hudBtn;
  const right = hb ? hb.l - 10 : R.VW - 110; let cx, cy, cw;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (!L.portrait) { cw = clamp(right - (x0 + pw) - 24, 200, 320); cx = Math.max(x0 + pw + 12 + cw / 2, R.VW / 2); if (cx + cw / 2 > right) cx = right - cw / 2; cy = ptop; }
  else { cw = Math.min(R.VW - I.left - I.right - 24, 420); cx = R.VW / 2; cy = ptop + 108; }
  return { css, panels: [['score', css(x0, ptop, pw, 98)], ['season', css(cx - cw / 2, cy, cw, 78)]], P: { score: [x0, ptop, pw, 98], season: [cx - cw / 2, cy, cw, 78] } };
})()`;
async function sLayout() {
  const sizes = [
    ['1280x720', { width: 1280, height: 720 }, 1, false],
    ['phone_land_844x390', { width: 844, height: 390 }, 3, true],
    ['phone_port_390x844', { width: 390, height: 844 }, 3, true],
    ['ipad_1024x768', { width: 1024, height: 768 }, 2, true],
    ['ipad_pro_1366x1024', { width: 1366, height: 1024 }, 2, true],
    ['ipad_port_820x1180', { width: 820, height: 1180 }, 2, true],
    ['ipad_pro_port_1024x1366', { width: 1024, height: 1366 }, 2, true]
  ];
  for (const [name, vp, dpr, mobile] of sizes) {
    const tag = `${name}@${dpr}x`;
    const { page: p, errs, ctx } = await open({ viewport: vp, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile }, '?mute=1&seed=9&autostart=1&bot=1&skill=0.95&diff=normal&speed=3');
    await waitMode(p, 'playing');
    await p.waitForFunction(() => BCC.debug.world.placed >= 9 || BCC.debug.world.level > 0, null, { timeout: 40000 }).catch(() => {});
    await p.evaluate(() => { BCC.debug.setSpeed(1); if (BCC.debug.world.phase === 'swing') BCC.debug.spawnGold(); }); await sleep(600);
    await p.screenshot({ path: OUT + `/func_${name}_play.png` });
    const geo = await p.evaluate(HUD => {
      const H = eval(HUD), R = BCC.Game.renderer, w = BCC.debug.world, L = w.layout, c = R.canvas.getBoundingClientRect(), camY = w.cam.y, css = H.css;
      const hud = document.getElementById('hud').getBoundingClientRect();
      const im = BCC.Assets.img.bonbon_idle, sc = document.createElement('canvas'); sc.width = sc.height = 160;
      const sg = sc.getContext('2d'); sg.drawImage(im, 0, 0, 160, 160); const d = sg.getImageData(0, 0, 160, 160).data;
      let x0a = 160, x1a = 0, y0a = 160, y1a = 0;
      for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) if (d[(y * 160 + x) * 4 + 3] > 40) { x0a = Math.min(x0a, x); x1a = Math.max(x1a, x); y0a = Math.min(y0a, y); y1a = Math.max(y1a, y); }
      const S = 1.55 * L.unit * (w.saucer.scale || 1), f = S / 160;
      const saucerAt = sx => css(sx + (x0a - 80) * f, w.saucer.y - camY + (y0a - 78) * f, (x1a - x0a) * f, (y1a - y0a) * f);
      const saucer = saucerAt(w.saucer.x);
      const swing = [saucerAt(L.cx - L.swingA), saucerAt(L.cx), saucerAt(L.cx + L.swingA)];
      const top = w.tower.list.length ? w.tower.list[w.tower.list.length - 1] : null;
      const tower = top ? css(top.x - top.w / 2 + w.swayOffset(top.y), top.y - top.h / 2 - camY, top.w, top.h) : null;
      const held = w.held ? css(w.held.x - w.held.w / 2, w.held.y - w.held.h / 2 - camY, w.held.w, w.held.h) : null;
      const g = w.goldList.find(q => q.state === 'float'), GA = BCC.CONFIG.gold;
      const gold = g ? css(g.ax - GA.Ax * L.unit - g.r, g.ay - GA.Ay * L.unit - g.r - camY, 2 * (GA.Ax * L.unit + g.r), 2 * (GA.Ay * L.unit + g.r)) : null;
      const btns = ['btnPause', 'btnMuteHud'].map(id => { const q = document.getElementById(id).getBoundingClientRect(); return { id, l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; });
      return { vw: innerWidth, vh: innerHeight, VW: R.VW, VH: R.VH, portrait: L.portrait, canvas: { l: c.left, t: c.top, r: c.right, b: c.bottom }, saucer, swing, tower, held, gold, panels: H.panels, placed: w.placed,
        hud: { l: hud.left, t: hud.top, r: hud.right, b: hud.bottom, w: hud.width }, btns, px: R.px, canvasPx: R.canvas.width, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, errors: BCC.debug.stats.errors.length };
    }, HUD_JS);
    const inVp = (r, slack = 1) => r && r.l >= -slack && r.t >= -slack && r.r <= geo.vw + slack && r.b <= geo.vh + slack;
    const inside = (a, b, slack = 1) => a && b && a.l >= b.l - slack && a.t >= b.t - slack && a.r <= b.r + slack && a.b <= b.b + slack;
    const ov = (a, b) => a && b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
    const R0 = r => r && ({ l: Math.round(r.l), t: Math.round(r.t), r: Math.round(r.r), b: Math.round(r.b) });
    check(`layout ${tag}: canvas inside the viewport, page does not scroll`, inVp(geo.canvas) && geo.docW <= geo.vw && geo.docH <= geo.vh, { canvas: R0(geo.canvas), VW: geo.VW, VH: geo.VH, doc: [geo.docW, geo.docH] });
    check(`layout ${tag}: HUD buttons visible, inside the viewport${mobile ? ', ≥ 44 css px' : ''}`, geo.hud.w > 0 && inVp(geo.hud) && geo.btns.every(b => inVp(b) && (!mobile || (b.w >= 43.5 && b.h >= 43.5))), geo.btns.map(b => Math.round(b.w) + 'x' + Math.round(b.h)));
    check(`layout ${tag}: Bonbon's gondola on screen and inside the canvas`, inside(geo.saucer, geo.canvas, 2), R0(geo.saucer));
    check(`layout ${tag}: tower top block (after ${geo.placed} placed) on screen`, geo.tower && inside(geo.tower, geo.canvas, 2), R0(geo.tower));
    const bad = geo.panels.filter(([n, r]) => !inside(r, geo.canvas) || ov(r, geo.hud)).map(([n, r]) => n + ':' + JSON.stringify(R0(r)));
    check(`layout ${tag}: HUD panels inside the canvas and clear of pause/mute`, bad.length === 0, bad.length ? bad : undefined);
    check(`layout ${tag}: the gondola stays on screen across its whole swing`, geo.swing.every(r => inside(r, geo.canvas, 2)), geo.swing.map(R0));
    if (geo.gold) check(`layout ${tag}: the golden note's whole figure-8 is on screen and clear of the HUD panels`, inside(geo.gold, geo.canvas, 2) && geo.panels.every(([, r]) => !ov(r, geo.gold)), R0(geo.gold));
    const hit = [];
    geo.panels.forEach(([n, r]) => geo.swing.forEach((sw, i) => { if (ov(r, sw)) hit.push([n, i]); }));
    const fades = hit.length ? await p.evaluate(([hits, HUD]) => {
      const H = eval(HUD), R = BCC.Game.renderer, w = BCC.debug.world, L = w.layout;
      return hits.map(([n, i]) => { const sx = L.cx + [-1, 0, 1][i] * L.swingA, s = Object.assign({}, w.saucer, { x: sx, prevX: sx, prevY: w.saucer.y });
        return R._fadeFor({ phase: 'swing', saucer: s, layout: L, alpha: 0 }, ...H.P[n]); });
    }, [hit, HUD_JS]) : [];
    check(`layout ${tag}: HUD panels fade (≤ 0.55) whenever the gondola slides under them`, fades.every(a => a <= 0.55 + 1e-9), hit.length ? { hit, fades } : undefined);
    const hh = geo.panels.filter(([n, r]) => ov(r, geo.held)).map(([n]) => n);
    check(`layout ${tag}: HUD panels do not cover the held block`, hh.length === 0, hh.length ? hh : undefined);
    check(`layout ${tag}: canvas backing store sharp for the DPR (within the pixel cap)`, geo.canvasPx >= Math.min(geo.vw * dpr, Math.sqrt((mobile ? 3.2e6 : 1920 * 1080) * geo.VW / geo.VH)) * 0.6, { px: +geo.px.toFixed(2), canvasPx: geo.canvasPx });
    for (const scr of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom', 'scrPause', 'scrOver']) {
      await p.evaluate(s => {
        if (s === 'scrPause') { BCC.Game.mode = 'playing'; BCC.Game.deadT = -1; BCC.Game.pause(); }
        else if (s === 'scrOver') BCC.UI.showGameOver({ score: 12345, best: 67890, newBest: true, cleared: 4, placed: 140, perfect: 90, combo: 12, apples: 66, pies: 13, lanterns: 90, golds: 9, tallest: '18 blocks', reached: 'Winter · Peppermint Peaks (round 2)' });
        else BCC.UI.show(s);
      }, scr);
      await sleep(750);
      const pr = await p.evaluate(s => {
        const el = document.querySelector('#' + s + ' .panel') || document.querySelector('#' + s + ' .title-wrap');
        const r = el.getBoundingClientRect();
        const btns = [...document.querySelectorAll('#' + s + ' button')].filter(b => b.offsetParent && b.getBoundingClientRect().width > 0)
          .map(b => { const q = b.getBoundingClientRect(); return { id: b.id || b.dataset.v || b.dataset.act || b.textContent.trim().slice(0, 10), l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; });
        // scrolling panels: can the last button be scrolled into view?
        let reach = true;
        if (el.scrollHeight > el.clientHeight + 2) { const last = [...el.querySelectorAll('button')].pop(); if (last) { last.scrollIntoView({ block: 'nearest' }); const q = last.getBoundingClientRect(); reach = q.bottom <= innerHeight + 1 && q.top >= -1; el.scrollTop = 0; } }
        const wide = [...document.querySelectorAll('#' + s + ' *')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > innerWidth + 1 || q.left < -1) && !e.closest('.hidden'); }).map(e => e.tagName + '.' + e.className).slice(0, 4);
        // a sticky menu (How to Play) must not sit on top of other content in the resting view
        const menu = el.querySelector(':scope > .menu'), mr = menu && menu.getBoundingClientRect();
        const covered = mr && getComputedStyle(menu).position === 'sticky' ? [...el.querySelectorAll('p, .set label, .slot h3')].filter(e => !menu.contains(e) && e.offsetParent && getComputedStyle(e).display !== 'none').filter(e => { const q = e.getBoundingClientRect(); return q.height > 0 && q.bottom > mr.top + 2 && q.top < mr.bottom - 2; }).map(e => e.tagName + '.' + e.className) : [];
        return { l: r.left, t: r.top, r: r.right, b: r.bottom, scroll: el.scrollHeight > el.clientHeight + 2, reach, btns, wide, covered };
      }, scr);
      if (mobile || name === '1280x720') await p.screenshot({ path: OUT + `/func_${name}_${scr}.png` });
      const offBtns = pr.btns.filter(b => !inVp(b, 1)).map(b => b.id);
      const scrollOk = scr === 'scrCustom' || scr === 'scrHow';   // these two may scroll (How to Play keeps its OK button sticky)
      const okFit = inVp(pr) && pr.wide.length === 0 && ((!pr.scroll && offBtns.length === 0) || (pr.scroll && pr.reach && scrollOk && (scr !== 'scrHow' || offBtns.length === 0)));
      check(`layout ${tag}: ${scr} fits the screen (${scrollOk ? 'or scrolls to every button' : 'all buttons visible, no scrolling'}), nothing overflows sideways`, okFit, okFit ? undefined : { panel: R0(pr), scroll: pr.scroll, reach: pr.reach, offBtns, wide: pr.wide });
      if (scr === 'scrHow') check(`layout ${tag}: scrHow: the sticky "OK, let's play!" bar does not cover any text when the panel opens`, pr.covered.length === 0, pr.covered.length ? pr.covered : undefined);
      if (mobile) {
        const small = pr.btns.filter(b => b.h < 31.5).map(b => b.id + ':' + Math.round(b.h));
        check(`layout ${tag}: ${scr} buttons finger-sized (≥ 32 px tall)`, small.length === 0, small.length ? small : undefined);
      }
      if (scr === 'scrPause') await p.evaluate(() => BCC.Game.resume());
    }
    await p.evaluate(() => { BCC.UI.hideAll(); BCC.Game.mode = 'playing'; BCC.UI.setHud(true); });
    check(`layout ${tag}: no console errors`, errs.length === 0 && geo.errors === 0, errs.slice(0, 3));
    await ctx.close();
  }
}

// ======================================================================= safe area (notch / home indicator) + rotation
async function sSafeArea() {
  const cases = [
    ['iphone_port_390x844@3', { width: 390, height: 844 }, 3, { top: 47, right: 0, bottom: 34, left: 0 }],
    ['iphone_land_844x390@3', { width: 844, height: 390 }, 3, { top: 0, right: 47, bottom: 21, left: 47 }],
    ['ipad_1024x768@2', { width: 1024, height: 768 }, 2, { top: 24, right: 0, bottom: 20, left: 0 }],
    ['ipad_pro_1366x1024@2', { width: 1366, height: 1024 }, 2, { top: 24, right: 0, bottom: 20, left: 0 }]
  ];
  for (const [tag, vp, dpr, sa] of cases) {
    const { page: p, errs, ctx } = await open({ viewport: vp, deviceScaleFactor: dpr, hasTouch: true, isMobile: true }, '?mute=1&seed=9&autostart=1&bot=1&skill=0.95&diff=normal&speed=2');
    await waitMode(p, 'playing');
    await p.addStyleTag({ content: `#safeProbe{padding:${sa.top}px ${sa.right}px ${sa.bottom}px ${sa.left}px !important}` });
    await p.evaluate(() => BCC.Game.relayout()); await sleep(500);
    const g = await p.evaluate(HUD => {
      const H = eval(HUD), R = BCC.Game.renderer, w = BCC.debug.world, L = w.layout, c = R.canvas.getBoundingClientRect(), css = H.css;
      const S = 1.55 * L.unit, sw = [L.cx - L.swingA, L.cx + L.swingA].map(x => css(x - S * 0.45, w.saucer.y - w.cam.y - S * 0.5, S * 0.9, S));
      const btns = ['btnPause', 'btnMuteHud'].map(id => { const q = document.getElementById(id).getBoundingClientRect(); return { id, l: q.left, t: q.top, r: q.right, b: q.bottom }; });
      return { VW: R.VW, panels: Object.fromEntries(H.panels), swing: sw, btns, vw: innerWidth, vh: innerHeight, ins: R.ins, canvas: { l: c.left, t: c.top, r: c.right, b: c.bottom } };
    }, HUD_JS);
    const expIns = ['top', 'right', 'bottom', 'left'].every(k => Math.abs(g.ins[k] * (g.canvas.r - g.canvas.l) / g.VW - Math.max(0, sa[k] - (k === 'top' || k === 'bottom' ? g.canvas.t : g.canvas.l))) < 2);
    check(`safe area ${tag}: the probe's insets reach the renderer (R.ins)`, expIns, { ins: Object.fromEntries(Object.entries(g.ins).map(([k, v]) => [k, +v.toFixed(1)])), sa });
    const inSafe = r => r.l >= sa.left - 1 && r.t >= sa.top - 1 && r.r <= g.vw - sa.right + 1 && r.b <= g.vh - sa.bottom + 1;
    const badP = Object.entries(g.panels).filter(([, r]) => !inSafe(r)).map(([n, r]) => n + ':' + [r.l, r.t, r.r, r.b].map(Math.round));
    check(`safe area ${tag}: HUD panels (score, season) inside the safe area`, badP.length === 0, badP.length ? { badP, sa } : undefined);
    const badB = g.btns.filter(b => !inSafe(b)).map(b => b.id + ':' + [b.l, b.t, b.r, b.b].map(Math.round));
    check(`safe area ${tag}: pause / sound buttons inside the safe area`, badB.length === 0, badB.length ? { badB, sa } : undefined);
    const badS = g.swing.filter(r => r.l < sa.left - 1 || r.r > g.vw - sa.right + 1).map(r => [r.l, r.r].map(Math.round));
    check(`safe area ${tag}: Bonbon's whole swing stays clear of the notch sides`, badS.length === 0, badS.length ? { badS, sa } : undefined);
    const rot = await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 40 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && /rotate|turn your|landscape|portrait/i.test(e.textContent || '') && !e.closest('.hidden'); }).map(e => e.id || e.className));
    check(`safe area ${tag}: no rotate prompt blocks play (both orientations are supported)`, rot.length === 0 && await mode(p) === 'playing', rot);
    await p.screenshot({ path: OUT + `/func_safe_${tag.replace('@', '_')}.png` });
    check(`safe area ${tag}: no console errors`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }
  const { page: p, errs, ctx } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, '?mute=1&seed=9&diff=normal');
  await startPlaying(p);
  for (let i = 0; i < 4; i++) await armDrop(p, 'perfect');
  await p.evaluate(() => BCC.debug.spawnGold());
  const before = await p.evaluate(() => ({ placed: BCC.debug.world.placed, score: BCC.debug.world.score, n: BCC.debug.world.tower.list.length }));
  await p.evaluate(() => BCC.debug.drop()); await sleep(60);
  await p.setViewportSize({ width: 844, height: 390 }); await sleep(900);
  await holding(p);
  const g1 = await p.evaluate(() => { const w = BCC.debug.world, L = w.layout, R = BCC.Game.renderer; const gl = w.goldList.find(q => q.state === 'float'); return { portrait: L.portrait, VW: R.VW, VH: R.VH, lw: L.width, n: w.tower.list.length, off: w.tower.list.filter(c => c.x - c.w / 2 < 0 || c.x + c.w / 2 > L.width).length, sx: w.saucer.x, sy: w.saucer.y - w.cam.y, topS: w.tower.topY - w.cam.y, score: w.score, gold: gl ? { x: gl.x, y: gl.y - w.cam.y } : null }; });
  check('rotation: portrait → landscape with a block in the air: landscape layout, tower intact, gondola + top on screen', !g1.portrait && g1.lw === g1.VW && g1.n >= before.n && g1.off === 0 && g1.sx > 0 && g1.sx < g1.VW && g1.sy > 0 && g1.topS > 0 && g1.topS < g1.VH && g1.score >= before.score, Object.assign({ before }, g1));
  check('rotation: a floating golden note stays on screen after the rotation', !g1.gold || (g1.gold.x > 0 && g1.gold.x < g1.VW && g1.gold.y > 0 && g1.gold.y < g1.VH), g1.gold);
  await p.evaluate(() => BCC.Game.pause());
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(900);
  const g2 = await p.evaluate(() => ({ mode: BCC.Game.mode, ui: BCC.UI.current, portrait: BCC.debug.world.layout.portrait }));
  check('rotation: rotating while paused keeps the Pause screen and re-lays out', g2.mode === 'paused' && g2.ui === 'scrPause' && g2.portrait, g2);
  await p.evaluate(() => BCC.Game.resume()); await sleep(400);
  check('rotation: no console errors', errs.length === 0 && await p.evaluate(() => BCC.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= extras: volume, full screen, Score Card
async function sExtras() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: p, errs } = await open(null, '?seed=2&diff=normal', ctx);
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  check('extras: Settings has a Volume slider and − / + buttons', await visible(p, '#setVolume') && await p.evaluate(() => document.querySelectorAll('#scrSettings .vol-step').length === 2));
  await p.fill('#setVolume', '30'); await p.dispatchEvent('#setVolume', 'input');
  let v = await p.evaluate(() => ({ ls: localStorage.getItem('bcc:volume'), a: BCC.Audio.volume, label: document.getElementById('setVolumeVal').textContent }));
  check('extras: volume 30 % → bcc:volume = 0.30, applied to BCC.Audio, label 30%', v.ls === '0.30' && Math.abs(v.a - 0.3) < 0.01 && v.label === '30%', v);
  await p.click('.vol-step[data-d="-1"]');
  v = await p.evaluate(() => ({ ls: localStorage.getItem('bcc:volume'), a: BCC.Audio.volume }));
  check('extras: "−" lowers the volume by 10 % (→ 0.20)', v.ls === '0.20' && Math.abs(v.a - 0.2) < 0.01, v);
  await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]');
  check('extras: volume clamps at 0 %', await p.evaluate(() => localStorage.getItem('bcc:volume') === '0.00' && BCC.Audio.volume === 0));
  await p.fill('#setVolume', '70'); await p.dispatchEvent('#setVolume', 'input');
  const fsRow = await visible(p, '#rowFull');
  check('extras: Full screen row shown on desktop (fullscreenEnabled)', fsRow);
  if (fsRow) {
    await p.click('label.set:has(#setFull)'); await sleep(500);
    const f1 = await p.evaluate(() => ({ game: BCC.Game.fullscreen, el: !!document.fullscreenElement, box: document.getElementById('setFull').checked }));
    check('extras: Full screen toggle → document full screen, checkbox on', f1.game && f1.el && f1.box, f1);
    await p.keyboard.press('F11'); await sleep(500);
    const f2 = await p.evaluate(() => ({ game: BCC.Game.fullscreen, el: !!document.fullscreenElement, box: document.getElementById('setFull').checked }));
    check('extras: F11 leaves full screen again, checkbox off', !f2.game && !f2.el && !f2.box, f2);
    check('extras: full screen is not stored in settings', await p.evaluate(() => !('fullscreen' in JSON.parse(localStorage.getItem('bcc:settings') || '{}'))));
  }
  await p.click('#scrSettings .btn-back'); await waitUi(p, 'scrTitle');
  await p.reload(); await instrument(p);
  check('extras: volume survives a reload (70 %)', await p.evaluate(() => Math.abs(BCC.Audio.volume - 0.7) < 0.01 && document.getElementById('setVolume').value === '70'));
  await startPlaying(p, true);
  await killNow(p, 432);
  await sleep(800);
  check('extras: game over shows the Score Card button', await visible(p, '#btnScoreCard'));
  const s0 = await starts(p);
  await p.click('#btnScoreCard');
  const opened = await p.waitForSelector('#scScreen:not(.hidden)', { timeout: 10000 }).then(() => true, () => false);
  await sleep(300);
  const sc = await p.evaluate(() => window.__scoreCard);
  check('extras: Score Card opens a 1080×1350 picture with the score and game name in the share text, no restart', opened && sc && sc.w === 1080 && sc.h === 1350 && /I scored 432 /.test(sc.text) && /Bonbon's Candy Chime Tower/.test(sc.text) && await mode(p) === 'over' && await starts(p) === s0, sc && sc.text);
  console.log('      info: Score Card link on file:// =', sc && sc.text.split(' ').pop());
  await p.keyboard.press('Escape'); await sleep(200);
  check('extras: Esc closes the card, game over screen still up', await p.evaluate(() => document.getElementById('scScreen').classList.contains('hidden')) && await ui(p) === 'scrOver' && await mode(p) === 'over');
  for (const key of ['Enter', 'Space']) {
    await p.click('#btnScoreCard'); await p.waitForSelector('#scScreen:not(.hidden)', { timeout: 10000 }).catch(() => {});
    await sleep(200);
    const s1 = await starts(p);
    await p.keyboard.press(key); await sleep(300);
    const r = await p.evaluate(() => ({ mode: BCC.Game.mode, card: !document.getElementById('scScreen').classList.contains('hidden') }));
    check(`extras: ${key} with the Score Card open does not start a game behind the card`, (await starts(p)) === s1 && r.mode === 'over', Object.assign({ starts: (await starts(p)) - s1 }, r));
    if (r.mode !== 'over') { await p.evaluate(() => document.getElementById('scScreen').classList.add('hidden')); await killNow(p, 432); await sleep(800); }
    else await p.evaluate(() => { const m = document.getElementById('scScreen'); if (m && !m.classList.contains('hidden')) document.getElementById('scClose').click(); });
    await sleep(150);
  }
  const s2 = await starts(p);
  await p.click('#btnAgain');
  check('extras: after closing the card, Play Again starts once', await waitMode(p, 'playing') && await starts(p) === s2 + 1);
  check('extras: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= long bot run
async function sLongRun() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 1280, height: 720 } }, '?mute=1&seed=21&autostart=1&bot=1&skill=0.5&speed=16&autorestart=1&diff=normal');
  await waitMode(p, 'playing');
  let overRun = 0, maxP = 0, maxFx = 0, maxLevel = 0, maxCrates = 0, maxGold = 0, maxApples = 0, stuck = 0, lastDrops = -1, stuckFor = 0, notOver = 0, simT = 0, lastT = -1;
  const t0 = Date.now();
  while (Date.now() - t0 < LONG_RUN_S * 1000) {
    await sleep(500);
    const s = await p.evaluate(() => { const st = BCC.debug.getState(); return { p: st.particles, fx: st.fx, level: st.level, crates: st.crates.length, gold: st.goldList.length, apples: st.appleList.length, time: st.time, drops: st.stats.drops, mode: st.mode, phase: st.phase, fl: BCC.Game.renderer.flyers.length + BCC.Game.renderer.texts.length }; });
    maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx + s.fl); maxLevel = Math.max(maxLevel, s.level); maxCrates = Math.max(maxCrates, s.crates); maxGold = Math.max(maxGold, s.gold); maxApples = Math.max(maxApples, s.apples);
    if (s.drops === lastDrops && s.mode === 'playing' && s.phase === 'swing') { stuckFor += 0.5; stuck = Math.max(stuck, stuckFor); } else stuckFor = 0;
    if (s.mode === 'over') { overRun++; notOver = Math.max(notOver, overRun); } else overRun = 0;
    if (lastT >= 0 && s.time < lastT) simT += lastT;
    lastDrops = s.drops; lastT = s.time;
  }
  simT += Math.max(0, lastT);
  const stats = await p.evaluate(() => ({ games: BCC.debug.stats.games, levels: BCC.debug.stats.levels, scores: BCC.debug.stats.scores, times: BCC.debug.stats.times, errors: BCC.debug.stats.errors, golds: window._ev.filter(e => e.type === 'gold').length }));
  await p.screenshot({ path: OUT + '/func_longrun.png' });
  console.log('      long run:', JSON.stringify({ realS: LONG_RUN_S, simMin: +(simT / 60).toFixed(1), maxParticles: maxP, maxFx, maxCrates, maxGold, maxApples, maxLevel, stuckS: stuck, stats }));
  check('long run: several simulated minutes played (≥ 5 min)', simT / 60 >= 5, +(simT / 60).toFixed(1));
  check('long run: ≥ 3 games completed and auto-restarted', stats.games >= 3, stats.games);
  check('long run: every finished game has a score and a sane length (> 15 s)', stats.scores.every(s => s > 0) && stats.times.every(t => t > 15), { scores: stats.scores, times: stats.times });
  check('long run: never stuck in swing (a drop at least every 3 s real time at ×16)', stuck < 3, stuck);
  check('long run: autorestart never leaves the game-over screen up', notOver <= 1, notOver);
  check('long run: weather particles bounded (< 140)', maxP < 140, maxP);
  check('long run: renderer fx / texts / flyers bounded (< 120)', maxFx < 120, maxFx);
  check('long run: block objects bounded (< 60), golden notes ≤ 2 (one floating + one fading), notes ≤ 8', maxCrates < 60 && maxGold <= 2 && maxApples <= 8, { maxCrates, maxGold, maxApples });
  check('long run: BCC.debug.stats.errors empty', stats.errors.length === 0, stats.errors.slice(0, 2));
  check('long run: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  console.log('game: ' + GAME);
  const only = process.argv[2];
  const sections = { sStatic, sBoot, sMenus, sExtras, sInput, sPointer, sTouch, sRules, sRules2, sMelody, sGold, sZones, sHearts, sPause, sSettings, sStorage, sBest, sPictures, sSeasonsLook, sLayout, sSafeArea, sLongRun };
  for (const [name, fn] of Object.entries(sections)) {
    if (only && !name.toLowerCase().includes(only.toLowerCase())) continue;
    console.log('\n== ' + name);
    const t = Date.now();
    try { await fn(); } catch (e) { check(name + ': section ran to the end', false, String(e && e.message || e).split('\n')[0]); }
    console.log(`   (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
  await browser.close();
  console.log(`\nRESULT: ${nPass} passed, ${nFail} failed`);
  if (nFail) console.log('FAILED:\n  ' + fails.join('\n  '));
  process.exit(nFail ? 1 : 0);
})();
