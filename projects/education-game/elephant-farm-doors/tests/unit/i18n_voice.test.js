#!/usr/bin/env node
// Toto's Barn Doors — unit tests for i18n.js, voice.js, input.js.
// Run from projects/education-game/elephant-farm-doors:   node tests/unit/i18n_voice.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');

function makeSandbox(extra) {
  const sb = Object.assign({ console, Math, Date, JSON, Promise, setTimeout, clearTimeout, setInterval, clearInterval,
    navigator: { userAgent: 'node-test', platform: 'Linux', maxTouchPoints: 0 } }, extra || {});
  sb.window = sb;
  vm.createContext(sb);
  return sb;
}
function load(sb, files) {
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), sb, { filename: f });
  return sb.FD;
}

let pass = 0, fail = 0;
const asyncTests = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; console.log('FAIL  ' + msg); }
}
// non-breaking spaces (kept so "lấp lánh" never splits across lines on screen) compare as plain spaces
const nb = v => typeof v === 'string' ? v.replace(/\u00A0/g, ' ') : v;
function eq(a, b, msg) { ok(nb(a) === nb(b), msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(n) { console.log('-- ' + n); }
const NEG_EN = /\b(no|not|wrong|bad|fail|failed|incorrect|oh no|mistake|oops)\b/i;
const NEG_VI = /(^|[\s,.!?])(sai|dở|tệ|hỏng|không đúng|chưa đúng|trật|sai rồi)([\s,.!?]|$)/iu;
function positive(s) { return !NEG_EN.test(s) && !NEG_VI.test(String(s).toLowerCase()); }
const r0 = () => 0, r9 = () => 0.99;
const nWords = (s) => String(s).split(/\s+/).filter(w => w && w !== '—').length;
function clean(s) {
  return typeof s === 'string' && s.trim().length > 0 && s.indexOf('{') < 0 && s.indexOf('}') < 0 &&
    !/undefined|null|NaN|\[object/.test(s) && !/\s[!?.,]/.test(s) && !/^[!?.,]/.test(s);
}

// ------------------------------------------------------------------ load without speechSynthesis
const sb = makeSandbox();
sb.FD = { debug: { voiceLog: [] } };
let FD;
try { FD = load(sb, ['i18n.js', 'voice.js', 'input.js']); ok(true, 'scripts load'); }
catch (e) { console.log('FAIL  scripts load: ' + e.stack); process.exit(1); }
const I = FD.I18N, V = FD.Voice;
for (const f of ['i18n.js', 'voice.js', 'input.js'])
  ok(!/\(\?<[=!]/.test(fs.readFileSync(path.join(JS, f), 'utf8')), `${f} has no regex look-behind (SyntaxError on iOS < 16.4)`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  ok(!/\bDM\.|Forest Memory|Đi'|\/\\bDee/.test(src), `${f} has no Dee / DM leftovers (namespace, title, spoken-name rule)`);
}

// ------------------------------------------------------------------ keys
section('keys exist in both languages');
const TOPICS = ['colors', 'size', 'shapes', 'count', 'animals', 'homes', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
// land animals + homes: still used by the letter topics (FD.WORDS) and kept nameable
const ANIMALS = ['dog', 'cat', 'bird', 'fish', 'bee', 'rabbit', 'duck', 'hen', 'spider'];
const HOME_OF = { dog: 'kennel', cat: 'basket', bird: 'nest', fish: 'bowl', bee: 'hive', rabbit: 'hutch', duck: 'pond', hen: 'coop', spider: 'web' };
const HOMES = ANIMALS.map(a => HOME_OF[a]);
const THINGS = ['cup', 'umbrella', 'boat'];     // older colour things (kept nameable)
// this game's content (DESIGN §5)
const FARM = ['cow', 'pig', 'hen', 'duck', 'dog', 'rabbit'];
const FARM_HOMES = { cow: 'barn', pig: 'mud', hen: 'coop', duck: 'pond', dog: 'kennel', rabbit: 'hutch' };
const FARM_HOME_LIST = FARM.map(a => FARM_HOMES[a]);
const FARM_THINGS = ['tractor', 'bucket', 'boot', 'ball', 'kite', 'can'];
const ALL_ANIMALS = ANIMALS.concat(FARM.filter(a => !ANIMALS.includes(a)));
const ALL_HOMES = Array.from(new Set(HOMES.concat(FARM_HOME_LIST)));     // coop / pond / kennel / hutch are in both lists: once
const ALL_THINGS = FARM_THINGS.concat(THINGS);
const FARM_PARAMS = { n: 3, stars: 5, child: 'Mai', animal: 'pig', home: 'mud', color: 'red', thing: 'tractor' };
// what a home line says the animal does there (DESIGN §5: lives / loves / swims / sleeps · sống / thích / bơi / ngủ)
const HOMEVERB = /lives|loves|swims|sleeps|sống|thích|bơi|ngủ/;
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const CRITTERS = ['ptero_baby', 'trike', 'dragonfly'];
const UI = ['title', 'logo1', 'logo2', 'subtitle', 'tagline', 'play', 'playAgain', 'home', 'paused', 'resume', 'settings',
  'holdForParents', 'age', 'language', 'name', 'namePlaceholder', 'sound', 'music', 'volume', 'voice', 'mic', 'done',
  'stars', 'chapter', 'allDone', 'welcome', 'micUnsupported', 'micDenied', 'voiceMissing', 'tapOrSay', 'listening',
  'tapBao', 'years', 'skip', 'langName.en', 'langName.vi', 'board', 'card', 'helper'];
const REQUIRED = []
  .concat(UI.map(k => 'ui.' + k))
  .concat(TOPICS.map(k => 'topic.' + k))
  .concat([0, 1, 2, 3].map(k => 'weather.' + k))
  .concat(TOPICS.map(k => 'p.' + k)).concat(['p.any'])
  .concat(CRITTERS.map(k => 'critter.' + k)).concat(CRITTERS.map(k => 'critter.' + k + '.tap'))
  .concat(['deal', 'peek', 'hide', 'praise', 'great', 'cheer', 'swing', 'backflip', 'walk', 'wrong', 'miss', 'hint', 'idle', 'talk.intro',
    'talk.right', 'talk.wrong', 'talk.animalsAny', 'talk.homesAny', 'talk.colorsAny', 'session.done', 'say.countDone',
    'mismatch.two', 'mismatch.home', 'match.any', 'talk.wrong.home'])
  .concat(['color', 'thing', 'shape', 'shapeColor', 'animal', 'home', 'number', 'letter', 'capital', 'small', 'expr', 'word'].map(k => 'flip.' + k))
  .concat(['color', 'thing', 'colorMix', 'shape', 'animal', 'home', 'size', 'count', 'number', 'oddeven', 'letter', 'lower',
    'initial', 'math'].map(k => 'match.' + k))
  .concat(['star', 'light', 'bloom'].map(k => 'reward.' + k))
  .concat(TOPICS.map(k => 'talk.' + k));
for (const lang of I.langs) for (const k of REQUIRED) ok(I.has(lang, k), `key ${k} in ${lang}`);
eq(JSON.stringify(I.keys('en').slice().sort()), JSON.stringify(I.keys('vi').slice().sort()), 'en and vi have identical key sets');
for (const k of Object.keys(I.PARAMS)) for (const lang of I.langs) ok(I.has(lang, k), `PARAMS key ${k} exists in ${lang}`);
// every key: the same {params} in both languages (in every variant together)
for (const k of I.keys('en')) {
  // English-only plural params ({plural}, {things}) are the same value as vi {name} / {thing} (Vietnamese has no plural)
  const PL = { '{plural}': '{name}', '{things}': '{thing}' };
  const ps = (l) => Array.from(new Set(([].concat(I.raw(l, k)).join(' ').match(/\{\w+\}/g) || []).filter(x => x !== '{child}')
    .map(x => PL[x] || x))).sort().join(',');
  eq(ps('vi'), ps('en'), `key ${k}: identical {params} in en and vi`);
}
// keys the game code asks for at run time
(function () {
  const files = ['main.js', 'ui.js', 'render.js', '../index.html'];
  const used = new Set();
  for (const f of files) {
    let src = '';
    try { src = fs.readFileSync(path.join(JS, f), 'utf8'); } catch (e) { continue; }
    src.replace(/['"`]((?:ui|talk|session|weather|topic|p|peek|hide|flip|match|mismatch|reward|critter|cheer|walk|swing|backflip|surprise)(?:\.[A-Za-z0-9.]*[A-Za-z0-9])?)['"`]/g,
      (m, k) => { if (/\./.test(k) || ['peek', 'hide', 'cheer', 'walk', 'swing', 'backflip'].includes(k)) used.add(k); return m; });
  }
  for (const k of used) for (const lang of I.langs) ok(I.has(lang, k), `key used by the game code exists: ${lang} ${k}`);
})();
// every I18N function Dee's main.js calls is still there
for (const fn of ['t', 'name', 'words', 'sayFlip', 'sayMatch', 'sayMismatch', 'setChild', 'talkWrong', 'sayCritter', 'cardPhrase',
  'sayCount', 'sayReward', 'speech', 'has', 'keys', 'raw']) ok(typeof I[fn] === 'function', `FD.I18N.${fn} exists`);

section('no leftovers from the reef game (Suri’s Clam Pairs) in user-visible text');
const ALL_TEXT = I.langs.map(l => I.keys(l).map(x => [].concat(I.raw(l, x)).join(' ')).join(' ')).join(' ');
// whole words only (older forks' reef words stay banned); "sao biển" (starfish) is still caught.
const SEA_EN = /\b(suri|suri’s|hedgehogs?|clams?|reefs?|corals?|mantas?|manta ray|pearls?|pearly|ocean|oceans|diving|dive|helmets?|octopus|octopuses|crabs?|seahorses?|starfish|puffer|anemones?|scallops?|underwater|seagrass|rock pool|sandy beach|bubbles?)\b/iu;
const SEA_VI = /(^|[^\p{L}])(su ri|nhím|vỏ sò|sò|rạn san hô|san hô|cá đuối|ngọc trai|lặn|bạch tuộc|cá ngựa|sao biển|cá nóc|ốc mượn hồn|hải quỳ|bong bóng|vũng đá|bãi cát)(?![\p{L}])/iu;
const seaWord = (s) => { const t = String(s); return t.match(SEA_EN) || t.match(SEA_VI); };
ok(seaWord('Find two clams!') && seaWord('Hello, Suri!') && seaWord('the coral reef') && seaWord('Nhím Toto') &&
  seaWord('Hai vỏ sò') && seaWord('cá đuối tới rồi') && seaWord('ngọc trai') && seaWord('a sao biển') && seaWord('Hello, ocean!') &&
  !seaWord('The duck swims in the pond!') && !seaWord('Vịt bơi dưới ao!') && !seaWord('What a busy research!') &&
  !seaWord('Oink oink! A little piglet!') && !seaWord('Một ngôi sao nhỏ') && !seaWord('Find two doors that match!'),
  'the reef-word check itself works (whole words)');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const m = seaWord(s);
  ok(!m, `${lang} ${k} has no reef / sea word (${m && m[0].trim()}): ${s}`);
}
for (const lang of I.langs) for (const k of I.keys(lang)) for (const pr of [{ n: 3, stars: 5, child: 'Mai', animal: 'dog', home: 'nest', color: 'red', thing: 'kite' }, FARM_PARAMS]) {
  const s = I.t(lang, k, pr, r0), m = seaWord(s);
  ok(!m, `${lang} ${k} renders without a reef / sea word (${m && m[0].trim()}): ${s}`);
}
// the source too (comments, tables, keys) — "sea" itself stays allowed in code (the FD.SEA alias, letter C "sea")
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const m = src.match(/Suri|Su Ri|hedgehog|\bclams?\b|\breefs?\b|\bcoral|manta|\bpearl|helmet|octopus|seahorse|nhím|vỏ sò|rạn san hô|cá đuối|ngọc trai|bạch tuộc/iu);
  ok(!m, `${f} source has no reef-game leftover (${m && m[0]})`);
}
// "farm" / "nông trại" / "elephant" / "voi" are this game's own words now (Toto the baby elephant on a farm)
for (const k of ['Dee', 'vịt Dee', 'duckling', 'lantern', 'fox', 'đèn lồng', 'con cáo',
  'Miu', 'Gigi', 'window', 'cửa sổ', 'giraffe', 'hươu', 'Khỉ Bao', 'Bao’s Jungle', 'Lô Lô', 'Yuki', 'Diu-ki'])
  ok(ALL_TEXT.toLowerCase().indexOf(k.toLowerCase()) < 0, `no leftover wording "${k}"`);

for (const lang of I.langs) for (const k of ['praise', 'wrong', 'hint', 'idle', 'great', 'cheer', 'swing', 'backflip', 'walk', 'miss', 'talk.right', 'deal', 'peek', 'hide', 'match.any']) {
  const v = I.raw(lang, k);
  ok(Array.isArray(v) && v.length >= 5 && v.length <= 8, `${lang} ${k} has 5–8 variants (${v && v.length})`);
}
for (const lang of I.langs) for (const k of ['great', 'cheer', 'swing', 'backflip', 'walk', 'idle', 'talk.right', 'deal', 'peek']) {
  const v = I.raw(lang, k);
  ok(v.some(s => s.includes('{child}')) && v.some(s => !s.includes('{child}')), `${lang} ${k} has name + no-name variants`);
}
eq(JSON.stringify(I.raw('en', 'walk')), JSON.stringify(I.raw('en', 'swing')), 'walk is an alias of swing (old main.js)');

section('no leftovers from the dino-stone game (Bao\u2019s Dino Stones)');
// whole words only: "đào" not "Ta-đa", "Bao nhiêu" (how many) is fine Vietnamese. "rock" / "đá" are allowed again:
// "stone" / "hòn đá" stay banned, and so does "tảng" (boulder).
const DINO_EN = /\b(bao|bao’s|stones?|dinos?|dinosaurs?|dig|digs|digging|valley|pandas?|dragonfl(y|ies)|pterosaurs?|triceratops|fossils?|geodes?|ledges?|boulders?)\b/iu;
const DINO_VI = /(^|[^\p{L}])(bảo|hòn|khủng long|đào|thung lũng|gấu trúc|chuồn chuồn|ba sừng|tảng)(?![\p{L}])/iu;
const dinoStrip = (s) => String(s).replace(/\bBao nhiêu\b/gi, '');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const t = dinoStrip(s);
  const m = t.match(DINO_EN) || t.match(DINO_VI);
  ok(!m, `${lang} ${k} has no old-theme word (${m && m[0].trim()}): ${s}`);
}
for (const lang of I.langs) {
  // also every rendered line (names, derived params) for a few common params
  for (const k of I.keys(lang)) {
    for (const pr of [{ n: 3, stars: 5, child: 'Mai', animal: 'dog', home: 'nest', color: 'red', thing: 'kite' }, FARM_PARAMS]) {
      const s = I.t(lang, k, pr, r0);
      const t = dinoStrip(s);
      ok(!DINO_EN.test(t) && !DINO_VI.test(t), `${lang} ${k} renders without old-theme words: ${s}`);
    }
  }
}
ok(DINO_EN.test('Find two stones!') && DINO_VI.test('Hai hòn đá') && !DINO_VI.test('Bé tìm đáp số nhé!') &&
  !DINO_VI.test('Lộn nhào nè! Ta-đa!') && DINO_VI.test(dinoStrip('Một tảng đá to')) && !DINO_VI.test(dinoStrip('Heo thích lăn trong vũng bùn!')),
  'the old-theme word check itself works (whole words only)');
for (const f of ['voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const m = src.match(/\b(Bao|stones?|dino|panda|pterosaur)\b|Bảo/i);
  ok(!m, `${f} source has no Bao / stone / dino leftovers (${m && m[0]})`);
}

section('Vietnamese wording sanity, titles');
const viAll = I.keys('vi').map(k => [].concat(I.raw('vi', k)).join(' ')).join(' ');
for (const bad of ['Be oi', 'nhe!', 'Dung roi', 'mau do', 'hon da', 'Bao dang', 'canh cua', 'nha kho', 'nong trai',
  'may cay', 'chuong bo', 'vung bun', 'cuu non', 'bo rua', 'cau vong', 'binh tuoi', 'Cua dong'])
  ok(viAll.indexOf(bad) < 0, `vi text has no un-accented "${bad}"`);
ok(/Bé ơi/.test(viAll) && /nhé!/.test(viAll) && /nào!/.test(viAll) && /giỏi quá!/.test(viAll), 'vi uses "Bé ơi", "nhé!", "nào!", "giỏi quá!"');
ok(/cánh cửa/.test(viAll) && /chấm tròn/.test(viAll) && /một đôi/i.test(viAll) && /nhà kho/i.test(viAll) && /nông trại/.test(viAll) &&
  /heo con/i.test(viAll) && /cừu non/i.test(viAll) && /bọ rùa/i.test(viAll) && /Cò đưa mình/.test(viAll) && /bạn cò/i.test(viAll),
  'vi uses cánh cửa / chấm tròn / một đôi / nhà kho / nông trại / heo con / cừu non / bọ rùa / cò');
ok(/voi Toto/.test(viAll) && /Toto/.test(I.raw('vi', 'ui.listening')), 'vi says "voi Toto" and the bubble name "Toto"');
eq(I.t('en', 'ui.title'), 'Toto’s Barn Doors', 'en title');
eq(I.t('vi', 'ui.title'), 'Voi Toto Tìm Đôi Cửa Nhà Kho', 'vi title');
eq(I.t('en', 'ui.logo1') + ' / ' + I.t('en', 'ui.logo2'), 'Toto’s / Barn Doors', 'en logo lines (DESIGN §7)');
eq(I.t('vi', 'ui.logo1') + ' / ' + I.t('vi', 'ui.logo2'), 'Voi Toto / Tìm Đôi Cửa Nhà Kho', 'vi logo lines (DESIGN §7)');
eq(I.t('en', 'ui.board') + ' / ' + I.t('vi', 'ui.board'), 'Barn / Nhà kho', 'board name (DESIGN §7)');
eq(I.t('en', 'ui.card') + ' / ' + I.t('vi', 'ui.card'), 'Little door / Cánh cửa', 'card name (DESIGN §7)');
eq(I.t('en', 'ui.helper') + ' / ' + I.t('vi', 'ui.helper'), 'Toto / Toto', 'helper name in the bubble (DESIGN §7)');
eq(I.t('en', 'ui.voice'), 'Toto’s voice', 'en ui.voice');
eq(I.t('vi', 'ui.voice'), 'Giọng của Toto', 'vi ui.voice');
eq(I.t('en', 'ui.volume'), 'Volume', 'en ui.volume');
eq(I.t('vi', 'ui.volume'), 'Âm lượng', 'vi ui.volume');
eq(I.t('vi', 'ui.listening'), 'Toto đang nghe…', 'vi listening');
eq(I.t('vi', 'ui.tapBao'), 'Chạm vào Toto để nghe lại nhé', 'vi tapBao');
eq(I.t('en', 'ui.tapBao'), 'Tap Toto to hear it again', 'en tapBao');
// one barn per chapter in four weathers (REQUIREMENT voice lines)
eq(I.t('en', 'weather.0', {}, r0), 'A sunny day on the farm!', 'weather 0 sunny (REQUIREMENT)');
eq(I.t('en', 'weather.1', {}, r0), 'Whoosh! The wind is blowing the straw!', 'weather 1 breezy (REQUIREMENT)');
eq(I.t('en', 'weather.2', {}, r0), 'Pitter-patter, here comes the rain!', 'weather 2 rain (REQUIREMENT)');
eq(I.t('en', 'weather.3', {}, r0), 'Look, a rainbow over the farm!', 'weather 3 rainbow (REQUIREMENT)');
eq(I.t('vi', 'weather.0', {}, r0), 'Trời nắng đẹp ở nông trại!', 'vi weather 0 (REQUIREMENT)');
eq(I.t('vi', 'weather.1', {}, r0), 'Vù vù! Gió thổi rơm bay!', 'vi weather 1 (REQUIREMENT)');
eq(I.t('vi', 'weather.2', {}, r0), 'Tí tách, tí tách, mưa rồi!', 'vi weather 2 (REQUIREMENT)');
eq(I.t('vi', 'weather.3', {}, r0), 'Nhìn kìa, cầu vồng trên nông trại!', 'vi weather 3 (REQUIREMENT)');
for (const [i, en, vi] of [[0, /sunny|sunshine/i, /nắng|mặt trời/i], [1, /wind/i, /gió/i], [2, /rain/i, /mưa/i], [3, /rainbow/i, /cầu vồng/i]])
  ok(I.raw('en', 'weather.' + i).every(s => en.test(s)) && I.raw('vi', 'weather.' + i).every(s => vi.test(s)),
    `weather.${i} always names its weather in both languages`);
ok(I.raw('en', 'weather.2').concat(I.raw('vi', 'weather.2')).every(s => /rain|drip|mưa/i.test(s)), 'weather 2 is the rain shower');
ok(I.raw('en', 'weather.1').concat(I.raw('vi', 'weather.1')).every(s => /straw|rơm/i.test(s)), 'breezy: the wind blows the straw');
for (let i = 0; i < 4; i++) ok(I.raw('en', 'weather.' + i).concat(I.raw('vi', 'weather.' + i)).every(s => !/morning|noon|sunset|night|buổi sáng|buổi trưa|hoàng hôn|ban đêm/i.test(s)),
  `weather.${i} has no time of day left`);
for (let i = 0; i < 4; i++) ok(I.raw('en', 'weather.' + i).concat(I.raw('vi', 'weather.' + i)).every(s => !/spring|summer|autumn|winter|season|mùa|mist|sương/i.test(s)),
  `weather.${i} has no season / mist left (weathers, not seasons)`);

section('no leftovers from Popo’s Star Pods (space / elephant) in user-visible text');
// whole words only: "ngôi sao" (star) is fine, "sao chổi" (comet) is not; "tàu" (ship / pod) and "trạm" (station) are banned
// "elephant" / "voi" are allowed again: Toto is a baby elephant (DESIGN §3)
const SPACE_EN = /\b(popo|popo’s|pods?|planets?|space|spaceship|rockets?|stations?|astronauts?|satellites?|comets?|moon bunny|zero-g|orbit|thrusters?|porthole|docking|beep-boop)\b/iu;
const SPACE_VI = /(^|[^\p{L}])(popo|pô pô|tàu|tàu sao|hành tinh|vũ trụ|tên lửa|phi hành gia|vệ tinh|sao chổi|thỏ mặt trăng|trạm|bíp-bíp|quỹ đạo)(?![\p{L}])/iu;
const spaceStrip = (s) => String(s);
ok(!SPACE_VI.test(spaceStrip('Mình là voi Toto')) && !SPACE_EN.test('I am Toto the little elephant.'), 'the space check allows "voi" / "elephant"');
ok(SPACE_EN.test('Find two pods!') && SPACE_EN.test('the next planet') && SPACE_VI.test('Hai tàu sao') && SPACE_VI.test('Chào Hành tinh Hoa') &&
  SPACE_VI.test('Cả trạm vũ trụ') && SPACE_VI.test('Mình là voi Pô Pô') && !SPACE_VI.test('Một ngôi sao nhỏ') && !SPACE_VI.test('Bé tìm đôi nhé') &&
  !SPACE_EN.test('Look, a little star!'), 'the space-word check itself works (whole words only)');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const m = s.match(SPACE_EN) || spaceStrip(s).match(SPACE_VI);
  ok(!m, `${lang} ${k} has no space / Popo word (${m && m[0].trim()}): ${s}`);
}
for (const lang of I.langs) for (const k of I.keys(lang)) {
  for (const pr of [{ n: 3, stars: 5, child: 'Mai', animal: 'dog', home: 'nest', color: 'red', thing: 'kite' }, FARM_PARAMS]) {
    const s = I.t(lang, k, pr, r0);
    ok(!SPACE_EN.test(s) && !SPACE_VI.test(spaceStrip(s)), `${lang} ${k} renders without space / Popo words: ${s}`);
  }
}
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const m = src.match(/\b(Popo|pods?|Pods?|planets?|astronaut|rocket|satellite|comet)\b|Pô Pô|voi Popo/);
  ok(!m, `${f} source has no Popo / pod / space leftovers (${m && m[0]})`);
}
// the new wording is really there
const enAll = I.keys('en').map(k => [].concat(I.raw('en', k)).join(' ')).join(' ');
ok(/\bdoors?\b/.test(enAll) && /\blittle doors\b/.test(enAll) && /\bbarn\b/.test(enAll) && /\bstork\b/.test(enAll) && /piglet/.test(enAll) &&
  /\blamb\b/.test(enAll) && /ladybird/.test(enAll) && /\bfarm\b/.test(enAll) && /little elephant/.test(enAll) && /\bhis\b/.test(enAll) && /Pa-oo!/.test(enAll),
  'en uses door / little doors / barn / stork / piglet / lamb / ladybird / farm / little elephant / his (Toto is a boy) / Pa-oo!');
ok(!/\b(she|her|hers|herself|girl)\b/i.test(enAll), 'en never calls Toto "she" / "her" / "girl" (Toto is a boy now)');
ok(I.raw('vi', 'cheer').concat(I.raw('en', 'cheer')).some(x => /Pa-oo!/.test(x)), 'Toto trumpets "Pa-oo!" on a finished barn in both languages (cheer)');
ok(I.raw('vi', 'cheer').some(x => /Pa-oo!/.test(x)) && I.raw('en', 'cheer').some(x => /Pa-oo!/.test(x)), '"Pa-oo!" in en and vi cheer');

section('forbidden words (DESIGN header): no Yuki / kitten / globe / snow / ice / arctic / card / season … in any user-visible line');
// DESIGN header (EN): Yuki, kitten, globe, snow globe, snow, frost, ice, icy, icicle, iceberg, igloo, arctic, polar, penguin,
// whale, seal, hare, puffin, goose, scarf, beanie, mitten, sled, Bin, turtle, jungle, bud, bloom, petal, pollen, hornbill,
// liana, monkey, parrot, tiger, gecko, hummingbird, fern, hedgehog, clam, reef, coral, manta, pearl, card, candy, dino, valley,
// spring, summer, autumn, winter, season. VI: the same words in Vietnamese (tuyết, băng, quả cầu, găng tay, ngỗng, mèo con,
// hải cẩu, cánh cụt, cá voi, gấu trắng, bắc cực, khăn quàng, mũ len, xe trượt, rùa, rừng, nụ, nở, cánh hoa, phấn hoa, chim mỏ
// sừng, dây leo, khỉ, vẹt, hổ, tắc kè, chim ruồi, dương xỉ, nhím, vỏ sò, san hô, cá đuối, ngọc trai, thẻ, kẹo, khủng long,
// thung lũng, mùa …). Allowed now: flower / hoa, sunflower / hoa hướng dương, butterfly / bướm, tree; "bọ rùa" (ladybird) is
// fine, a bare "rùa" (turtle) is not; "chữ hoa" / "in hoa" (capital letter) are fine. A bare "mèo" (cat, letter topic M) is a
// letter-topic word; only the kitten forms ("mèo con", "mèo Toto") are banned.
// + the older games: Kiki, sweets, cookie, shop, balloon, Popo, pod, planet, space, rocket, station, stone, frog …
const BAN_EN = /\b(yuki|yuki’s|kittens?|globes?|snow|snowy|snowflakes?|frost|frosty|ice|icy|icicles?|icebergs?|igloos?|arctic|polar|penguins?|whales?|seals?|hares?|puffins?|goose|geese|scarf|scarves|beanies?|mittens?|sleds?|sledges?|bin|bin’s|turtles?|jungles?|buds?|blooms?|blooming|bloomed|petals?|pollen|hornbills?|lianas?|vines?|monkeys?|parrots?|tigers?|frogs?|froggy|geckos?|hummingbirds?|ferns?|hedgehogs?|clams?|reefs?|corals?|mantas?|pearls?|diving|helmets?|cards?|cand(y|ies)|dinos?|dinosaurs?|valleys?|spring|summer|autumn|winter|seasons?)\b/iu;
const BAN_VI = /(^|[^\p{L}])(yuki|tuyết|băng|quả cầu|găng tay|ngỗng|mèo con|mèo toto|hải cẩu|cánh cụt|cá voi|gấu trắng|bắc cực|xứ lạnh|khăn quàng|mũ len|xe trượt|chim cổ rụt|bin|rùa|rừng|nụ|nở|cánh hoa|phấn hoa|chim mỏ sừng|mỏ sừng|dây leo|khỉ|vẹt|hổ|ếch|tắc kè|chim ruồi|dương xỉ|nhím|vỏ sò|san hô|cá đuối|ngọc trai|lặn|mũ lặn|mũ bảo hiểm|thẻ|kẹo|khủng long|thung lũng|mùa xuân|mùa hè|mùa thu|mùa đông|mùa)(?![\p{L}])/iu;
const banStrip = (s) => String(s).replace(/(chữ|in) hoa/gi, '').replace(/bọ rùa/gi, '');   // capital letter · ladybird
const designWord = (s) => { const t = String(s); return t.match(BAN_EN) || banStrip(t).match(BAN_VI); };
const FORBID_EN = /\b(kiki|kiki’s|sweets?|lollipops?|cookies?|shops?|balloons?|popo|pods?|planets?|space|rockets?|stations?|stones?|yummy)\b/iu;
const FORBID_VI = /(^|[^\p{L}])(kiki|ki ki|ngọt|cửa hàng|bóng bay|pô pô|tàu|hành tinh|vũ trụ|tên lửa|trạm|hòn đá|làng kẹo)(?![\p{L}])/iu;
const forbidden = (s) => { const t = String(s); return designWord(t) || t.match(FORBID_EN) || t.match(FORBID_VI) || seaWord(t); };
ok(forbidden('Flip the candy cards!') && forbidden('Lật thẻ kẹo') && forbidden('Find two snow globes that match!') && forbidden('Mình là mèo con Toto') &&
  forbidden('Hello, Yuki!') && forbidden('Hai quả cầu tuyết') && forbidden('Arf arf! A baby seal!') && forbidden('Ngỗng tuyết tới rồi') &&
  forbidden('Một chú hải cẩu con!') && forbidden('A red mitten!') && forbidden('Chiếc găng tay màu đỏ!') && forbidden('the ice wall') &&
  forbidden('Honk! Here comes the snow goose!') && forbidden('A little puffin!') && forbidden('Chim cánh cụt sống trên tảng băng!') &&
  forbidden('Find two clams that match!') && forbidden('Mình là nhím Toto') && forbidden('Hello, ocean!') && forbidden('a diving helmet') &&
  forbidden('Hello, Bin!') && forbidden('Hổ sống trong hang!') && forbidden('Mùa xuân — hoa rừng thức dậy rồi!') && forbidden('Hello, rainy season!') &&
  forbidden('Spring in the jungle') && forbidden('Nụ hoa nhú lên') && forbidden('Ếch cây kêu ộp ộp') && forbidden('Mình là rùa') &&
  forbidden('the hornbill and the liana') && forbidden('a red balloon') && forbidden('A petal falls') &&
  !forbidden('Find two doors that match!') && !forbidden('The duck swims in the pond!') && !forbidden('The cow lives in the barn!') &&
  !forbidden('Look, a sunflower is growing!') && !forbidden('A butterfly flies up!') && !forbidden('Nhìn kìa, hoa hướng dương mọc lên!') &&
  !forbidden('Phấp phới! Bướm bay lên rồi!') && !forbidden('Bọ rùa nhỏ kìa!') && !forbidden('Heo thích lăn trong vũng bùn!') &&
  !forbidden('Một ngôi sao nhỏ') && !forbidden('Chữ G in hoa và chữ g thường!') && !forbidden('Bé ghép chữ hoa với chữ thường nhé!') &&
  !forbidden('Hoan hô!') && !forbidden('Hoàn thành!') && !forbidden('A springy hop!') && !forbidden('Chiếc máy cày màu đỏ!') &&
  !forbidden('Hai cộng ba bằng năm!') && !forbidden('Mèo bắt đầu bằng chữ M!') && !forbidden('A nice apple tree'),
  'the forbidden-word check itself works (whole words only; flower / sunflower / butterfly / bọ rùa / chữ hoa / bằng allowed)');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const m = forbidden(s);
  ok(!m, `${lang} ${k} has no forbidden word (${m && m[0].trim()}): ${s}`);
}
for (const lang of I.langs) for (const k of I.keys(lang)) for (let i = 0; i < [].concat(I.raw(lang, k)).length; i++) {
  const s = I.t(lang, k, FARM_PARAMS, () => (i + 0.5) / [].concat(I.raw(lang, k)).length);
  const m = forbidden(s);
  ok(!m, `${lang} ${k}[${i}] renders without a forbidden word (${m && m[0].trim()}): ${s}`);
}
// the names of this game's content are clean too (and every line rendered for every farm friend / home / thing)
for (const lang of I.langs) {
  for (const a of FARM) ok(!forbidden(I.name(lang, 'animal', a)), `${lang} farm friend ${a} name is clean`);
  for (const h of FARM_HOME_LIST) ok(!forbidden(I.name(lang, 'home', h)), `${lang} farm home ${h} name is clean`);
  for (const t of FARM_THINGS) ok(!forbidden(I.name(lang, 'thing', t)), `${lang} thing ${t} name is clean`);
  for (const k of ['talk.homes', 'talk.animals', 'talk.colors', 'mismatch.home', 'talk.wrong.home', 'match.home']) for (let i = 0; i < FARM.length; i++) {
    const s = I.t(lang, k, { animal: FARM[i], home: FARM_HOMES[FARM[i]], thing: FARM_THINGS[i], A: 'x', B: 'y' }, r0);
    ok(!forbidden(s), `${lang} ${k} for ${FARM[i]} is clean: ${s}`);
  }
}
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const m = src.match(/Kiki|Ki Ki|candy|cookie|lollipop|kẹo/i);
  ok(!m, `${f} source never says Kiki / candy (${m && m[0]})`);
  const m2 = src.replace(/bọ rùa/gi, '').match(/turtle|hornbill|liana|monkey|parrot|tiger|gecko|hummingbird|\bfrogs?\b|explorer hat|rùa|khỉ|chim mỏ sừng|hoa rừng/i);
  ok(!m2, `${f} source has no jungle-game leftover (${m2 && m2[0]})`);
  // the snow-globe game (Yuki's Snow Globes) this one was forked from; the old UPPER-CASE alias names (ARCTIC …) may stay
  const m3 = src.replace(/\b(ARCTIC|JUNGLE|SEA)\w*/g, '').match(/Yuki|kitten|snow|globe|arctic|polar|penguin|whale|goose|puffin|mitten|\bsled|beanie|\bicy\b|tuyết|quả cầu|băng|ngỗng|hải cẩu|cánh cụt|găng tay/i);
  ok(!m3, `${f} source has no snow-globe-game leftover (${m3 && m3[0]})`);
}

section('no negative words in any line');
for (const lang of I.langs) for (const k of I.keys(lang)) {
  if (/^ui\./.test(k)) continue;
  ok(positive([].concat(I.raw(lang, k)).join(' ')), `${lang} ${k} has no negative words`);
}

section('every string renders, no "{" left, short sentences');
const FULL = { n: 3, stars: 7, child: 'Mai', answer: 'X', name: 'red', animal: 'dog', home: 'kennel', color: 'red',
  thing: 'tractor', things: 'tractors', shape: 'star', size: 'big', letter: 'B', lower: 'b', text: 'B', word: 'dog', a: 2,
  b: 3, parity: 'odd', expr: '2 + 3', num: 'three', dots: 'dots', counted: 'one, two, three', plural: 'dogs', beast: 'dog',
  A: 'a dog', B: 'a nest' };
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  for (let i = 0; i < raw.length; i++) {
    for (const child of ['Mai', '']) {
      const rng = { next: () => (i + 0.5) / raw.length };
      for (const params of [Object.assign({}, FULL, { child }), { child }, undefined]) {
        if (!params && child) continue;
        const s = I.t(lang, k, params || { child: '' }, rng);
        ok(clean(s), `${lang} ${k}[${i}] child=${JSON.stringify(child)} renders cleanly: ${s}`);
        if (!child && k !== 'ui.namePlaceholder') ok(s.indexOf('Mai') < 0, `${lang} ${k} without a name does not use one`);
        if (!/^ui\./.test(k)) ok(nWords(s) <= 12, `${lang} ${k}[${i}] ≤ 12 words (${nWords(s)}): ${s}`);
      }
    }
  }
}
eq(I.t('xx', 'ui.play'), 'Play', 'unknown language falls back to English');
eq(I.t('en', 'no.such.key'), 'no.such.key', 'unknown key returns the key');
eq(I.t('en', 'p.nosuchtopic', {}, r0), 'Find two doors that match!', 'unknown prompt → p.any');
eq(I.t('vi', 'p.nosuchtopic', {}, r0), 'Bé ơi, tìm hai cánh cửa giống nhau nhé!', 'vi unknown prompt → p.any');
eq(I.t('en', 'p.food', {}, r0), 'Find two doors that match!', 'old topic food → p.any');
ok(clean(I.t('en', null)) || I.t('en', null) === '', 't with a null key does not throw');

section('prompts, deal/peek/hide, cheer/swing/backflip, critters, talk');
for (const lang of I.langs) for (const k of TOPICS.map(x => 'p.' + x).concat(['p.any'])) {
  const v = I.raw(lang, k);
  ok(Array.isArray(v) && v.length === 3 && new Set(v).size === 3, `${lang} ${k} has 3 different variants`);
  for (let i = 0; i < 3; i++) eq(I.t(lang, k, {}, () => (i + 0.5) / 3), I.t(lang, k, {}, () => (i + 0.5) / 3), `${lang} ${k}[${i}] is deterministic with an rng`);
}
for (const lang of I.langs) for (const k of CRITTERS.map(c => 'critter.' + c).concat(CRITTERS.map(c => 'critter.' + c + '.tap'),
  [0, 1, 2, 3].map(x => 'weather.' + x))) {
  const v = I.raw(lang, k);
  ok(Array.isArray(v) && v.length === 2, `${lang} ${k} has 2 variants`);
}
eq(I.t('en', 'p.colors', {}, r0), 'Find the colour pairs!', 'en p.colors');
eq(I.t('en', 'p.count', { n: 3 }, r0), 'Match the number with the dots!', 'en p.count ignores params');
eq(I.t('en', 'p.homes', {}, r0), 'Who lives where? Find each farm friend’s home!', 'en p.homes');
eq(I.t('vi', 'p.homes', {}, r0), 'Ai sống ở đâu? Bé tìm nhà cho các bạn nhé!', 'vi p.homes');
eq(I.t('vi', 'p.any', {}, r0), 'Bé ơi, tìm hai cánh cửa giống nhau nhé!', 'vi p.any (REQUIREMENT line)');
eq(I.t('en', 'p.any', {}, r0), 'Find two doors that match!', 'en p.any (REQUIREMENT line)');
eq(I.t('vi', 'p.animals', { animal: 'cow' }, r0), 'Bé ơi, tìm hai bạn nông trại giống nhau nhé!', 'vi p.animals');
eq(I.t('en', 'topic.animals'), 'Farm Friends', 'en topic.animals');
eq(I.t('vi', 'topic.homes'), 'Nhà của các bạn nông trại', 'vi topic.homes');
for (const lang of I.langs) for (const t of TOPICS) for (const params of [undefined, null, {}, { n: 4 }, { color: 'red', shape: 'x' }, 'junk', 7]) {
  const s = I.t(lang, 'p.' + t, params);
  ok(clean(s) && s !== 'p.' + t && nWords(s) <= 12, `${lang} p.${t} renders with params ${JSON.stringify(params)}: ${s}`);
}
eq(I.t('en', 'peek', {}, r0), 'Look carefully!', 'en peek[0] (REQUIREMENT)');
eq(I.t('vi', 'peek', {}, r0), 'Bé nhìn kỹ nhé!', 'vi peek[0] (REQUIREMENT)');
eq(I.t('en', 'hide', {}, r0), 'Now the doors close!', 'en hide[0] (REQUIREMENT)');
eq(I.t('vi', 'hide', {}, r0), 'Cửa đóng lại rồi!', 'vi hide[0] (REQUIREMENT)');
eq(I.t('en', 'deal', {}, r0), 'Look, the little doors are popping up!', 'en deal[0] (DESIGN §7)');
eq(I.t('vi', 'deal', {}, r0), 'Nhìn kìa, những cánh cửa nhỏ hiện ra rồi!', 'vi deal[0] (DESIGN §7)');
eq(I.t('vi', 'deal', { child: 'Mai' }, () => 0.7), 'Cánh cửa mới cho bé Mai nè!', 'vi deal with the name');
eq(I.t('vi', 'deal', { child: '' }, () => 0.99), 'Từng cánh cửa một, nhô lên nào!', 'vi deal without a name skips the {child} variant');
eq(I.speech('vi', 'Nhìn kìa, những cánh cửa nhỏ hiện ra rồi!'), 'Nhìn kìa, những cánh cửa nhỏ hiện ra rồi!', 'deal speech text unchanged by I18N.speech');
ok(I.raw('en', 'deal').every(s => /little doors/.test(s)) && I.raw('vi', 'deal').every(s => /cánh cửa/i.test(s)), 'every deal line is about the little doors popping up');
ok(I.raw('en', 'hide').every(s => /door|shut|close|pairs/i.test(s)) && I.raw('vi', 'hide').every(s => /cửa|đôi/i.test(s)), 'hide lines are about the doors swinging shut');
ok(I.raw('en', 'hide').concat(I.raw('vi', 'hide')).every(s => !/snow|swirl|tuyết/i.test(s)), 'hide lines have no snow swirling left');
eq(I.t('en', 'cheer', {}, r0), 'You found every pair!', 'en cheer[0] (DESIGN §7)');
eq(I.t('vi', 'cheer', {}, r0), 'Bé tìm được hết rồi!', 'vi cheer[0]');
eq(I.t('en', 'swing', {}, r0), 'Whee! The stork is taking us to the next barn!', 'en swing[0] (REQUIREMENT)');
eq(I.t('vi', 'swing', {}, r0), 'Vút! Cò đưa mình sang nhà kho mới nào!', 'vi swing[0] (REQUIREMENT)');
ok(I.raw('en', 'swing').every(s => /stork|barn|swing/i.test(s)) && I.raw('vi', 'swing').every(s => /cò|nhà kho|đu/i.test(s)), 'every swing line is the stork / rope swing / next barn');
eq(I.t('en', 'backflip', {}, r0), 'Toto spins round on his toes! Ta-da!', 'en backflip[0] (Toto is a boy: his)');
eq(I.speech('vi', I.t('vi', 'backflip', {}, r0)), 'Toto xoay một vòng thật vui! Ta đa!', 'vi backflip speech: "Ta đa"');
eq(I.speech('en', I.t('en', 'backflip', {}, r0)), 'Toto spins round on his toes! Ta da!', 'en backflip speech: "Ta da"');
eq(I.speech('en', 'Pa-oo! You found them all!'), 'Pa oo! You found them all!', 'en speech: Toto’s trumpet "Pa-oo" without the hyphen');
eq(I.speech('vi', 'Pa-oo! Bé tìm hết rồi!'), 'Pa ù! Bé tìm hết rồi!', 'vi speech: Toto’s trumpet read as "Pa ù"');
eq(I.t('en', 'cheer', {}, () => 0.7), 'Pa-oo! You found them all!', 'en cheer: the trumpet on screen stays "Pa-oo!"');
ok(I.raw('en', 'cheer').includes('Hooray, {child}! You found every pair!'), 'en "Hooray, {child}! You found every pair!" (REQUIREMENT)');
ok(I.raw('vi', 'cheer').map(nb).includes('Giỏi quá, {child}! Bé tìm được hết rồi!'), 'vi "Giỏi quá, {child}! Bé tìm được hết rồi!" (REQUIREMENT)');
eq(I.t('vi', 'cheer', { child: 'Mai' }, () => 0.5), 'Giỏi quá, Mai! Bé tìm được hết rồi!', 'vi cheer with the name');
eq(I.t('en', 'cheer', { child: 'Mai' }, () => 0.5), 'Hooray, Mai! You found every pair!', 'en cheer with the name');
for (const lang of I.langs) for (const c of CRITTERS) {
  const s1 = I.sayCritter(lang, c), s2 = I.sayCritter(lang, c, 'tap'), s3 = I.sayCritter(lang, { type: c, action: 'tap' });
  ok(clean(s1) && clean(s2) && clean(s3) && positive(s1 + ' ' + s2), `${lang} sayCritter ${c}: ${s1} / ${s2}`);
  ok(I.raw(lang, 'critter.' + c + '.tap').includes(s2) && I.raw(lang, 'critter.' + c).includes(s1), `${lang} sayCritter ${c} uses its keys`);
}
eq(I.sayCritter('en', 'ptero_baby', null, r0), 'Oink oink! A little piglet!', 'en piglet (DESIGN §7)');
eq(I.sayCritter('en', 'ptero_baby', 'tap', r0), 'Oink oink! Up it hops!', 'en piglet tap: it hops up');
eq(I.sayCritter('en', 'trike', null, r0), 'Baa! A little lamb!', 'en lamb (DESIGN §7)');
eq(I.sayCritter('en', 'trike', 'tap', r0), 'Boing! Baa! What a big hop!', 'en lamb tap: a big boing hop');
eq(I.sayCritter('en', 'dragonfly', null, r0), 'A little ladybird!', 'en ladybird (DESIGN §7)');
eq(I.sayCritter('en', 'dragonfly', 'tap', r0), 'Whee! Look at it loop!', 'en ladybird tap: loop');
eq(I.sayCritter('vi', 'ptero_baby', null, r0), 'Ụt ịt! Chú heo con!', 'vi piglet (DESIGN §7)');
eq(I.sayCritter('vi', 'trike', null, r0), 'Be be! Chú cừu non!', 'vi lamb (DESIGN §7)');
eq(I.sayCritter('vi', 'dragonfly', null, r0), 'Bọ rùa nhỏ kìa!', 'vi ladybird (DESIGN §7)');
eq(I.sayCritter('vi', { type: 'dragonfly', action: 'tap' }, r0), 'Ui! Bọ rùa lộn vòng nè!', 'vi ladybird tap');
for (const lang of I.langs) {
  ok(I.raw(lang, 'critter.ptero_baby').every(s => /piglet|heo con/i.test(s)), `${lang} ptero_baby lines are the piglet`);
  ok(I.raw(lang, 'critter.ptero_baby.tap').every(s => /oink|hop|ụt ịt|nhảy|vui/i.test(s)), `${lang} piglet tap says oink / hops`);
  ok(I.raw(lang, 'critter.trike').every(s => /lamb|cừu non/i.test(s)), `${lang} trike lines are the lamb`);
  ok(I.raw(lang, 'critter.trike.tap').every(s => /hop|jump|nhảy/i.test(s)), `${lang} lamb tap: a hop`);
  ok(I.raw(lang, 'critter.dragonfly').every(s => /ladybird|bọ rùa/i.test(s)), `${lang} dragonfly lines are the ladybird`);
  ok(I.raw(lang, 'critter.dragonfly.tap').every(s => /loop|vòng/i.test(s)), `${lang} ladybird tap: a loop`);
}
eq(I.speech('en', 'Pitter-patter, here comes the rain!'), 'Pitter patter, here comes the rain!', 'en speech: "Pitter patter" as two words');
eq(I.speech('en', 'Loop-de-loop! What a speedy ladybird!'), 'Loop de loop! What a speedy ladybird!', 'en speech: "Loop de loop"');
eq(I.speech('en', 'Tweet-tweet!'), 'Tweet tweet!', 'en speech: "Tweet-tweet" still two words');
eq(I.speech('vi', 'Ụt ịt! Chú heo con!'), 'Ụt ịt! Chú heo con!', 'vi piglet speech unchanged');
ok(I.raw('en', 'praise').includes(I.sayCritter('en', 'ufo')), 'unknown critter → praise');
for (const old of ['toucan', 'frog', 'butterfly', 'pigeon', 'seal', 'hare', 'puffin', 'piglet', 'lamb', 'ladybird']) ok(I.raw('en', 'praise').includes(I.sayCritter('en', old)), `old / non-id critter ${old} → praise`);
for (const lang of I.langs) for (const old of ['toucan', 'frog', 'butterfly', 'seal', 'piglet', 'lamb']) ok(!I.has(lang, 'critter.' + old), `${lang} critter.${old} is not a key (ids stay ptero_baby / trike / dragonfly)`);
eq(I.t('en', 'talk.animals', { animal: 'dog' }), 'Where is the dog?', 'en talk.animals');
eq(I.t('vi', 'talk.animals', { animal: 'dog' }), 'Con chó đâu rồi nhỉ?', 'vi talk.animals');
eq(I.t('vi', 'talk.animals', { animal: { kind: 'animal', value: 'spider' } }), 'Con nhện đâu rồi nhỉ?', 'vi talk.animals object param');
eq(I.t('en', 'talk.animals', { sound: 'bee' }), 'Where is the bee?', 'talk.animals from {sound: id}');
eq(I.t('en', 'talk.animals', { animal: 'animal_rabbit' }), 'Where is the rabbit?', 'talk.animals from a sprite id');
eq(I.t('en', 'talk.animals', { animal: 'bunny' }), 'Where is the rabbit?', 'talk.animals: "bunny" is an alias of rabbit');
eq(I.t('en', 'talk.animals', {}), 'Which farm friend is this?', 'talk.animals fallback');
eq(I.t('vi', 'talk.animals'), 'Đây là con gì nhỉ?', 'vi talk.animals fallback');
eq(I.t('en', 'talk.homes', { animal: 'bird' }), 'Where does the bird live?', 'en talk.homes');
eq(I.t('vi', 'talk.homes', { animal: 'bird', home: 'nest' }), 'Con chim sống ở đâu nhỉ?', 'vi talk.homes');
eq(I.t('en', 'talk.homes', {}), 'Which home is this?', 'en talk.homes fallback');
eq(I.t('en', 'talk.colors', { obj: 'tractor' }), 'What colour is this tractor?', 'en talk.colors with the thing (REQUIREMENT)');
eq(I.t('vi', 'talk.colors', { thing: 'tractor' }), 'Chiếc máy cày này màu gì nhỉ?', 'vi talk.colors with the thing');
eq(I.t('vi', 'talk.colors', { thing: 'balloon' }), 'Cái này màu gì nhỉ?', 'vi talk.colors: an old thing (balloon) is no longer named');
eq(I.t('vi', 'talk.colors', { thing: 'mitten' }), 'Cái này màu gì nhỉ?', 'vi talk.colors: mitten (snow game) is no longer named');
eq(I.t('en', 'talk.colors', { thing: 'sled' }), 'What colour is this?', 'en talk.colors: sled (snow game) is no longer named');
eq(I.t('en', 'talk.colors', {}), 'What colour is this?', 'en talk.colors without a thing');
eq(I.t('vi', 'talk.colors', { obj: 'zzz' }), 'Cái này màu gì nhỉ?', 'vi talk.colors with junk obj');
eq(I.t('en', 'talk.homes', { animal: 'cow' }), 'Where does the cow live?', 'en talk.homes cow (REQUIREMENT)');
eq(I.t('vi', 'talk.homes', { animal: 'cow', home: 'barn' }), 'Con bò sống ở đâu nhỉ?', 'vi talk.homes con bò');
eq(I.t('en', 'talk.homes', { animal: 'pig' }), 'Where does the pig live?', 'en talk.homes pig');
eq(I.t('vi', 'talk.homes', { animal: 'hen' }), 'Con gà mái sống ở đâu nhỉ?', 'vi talk.homes con gà mái');
eq(I.t('en', 'talk.colors', { obj: 'can' }), 'What colour is this watering can?', 'en talk.colors watering can');
eq(I.t('vi', 'talk.colors', { thing: 'bucket' }), 'Cái xô này màu gì nhỉ?', 'vi talk.colors cái xô');
eq(I.t('vi', 'talk.colors', { thing: 'can' }), 'Bình tưới này màu gì nhỉ?', 'vi talk.colors bình tưới');
eq(I.t('vi', 'talk.colors', { thing: 'boot' }), 'Chiếc ủng này màu gì nhỉ?', 'vi talk.colors chiếc ủng');
eq(I.t('vi', 'talk.colors', { thing: 'kite' }), 'Con diều này màu gì nhỉ?', 'vi talk.colors con diều');
eq(I.t('en', 'talk.animals', { animal: 'pig' }), 'Where is the pig?', 'en talk.animals pig');
eq(I.t('vi', 'talk.animals', { animal: 'pig' }), 'Con heo đâu rồi nhỉ?', 'vi talk.animals con heo');
for (const lang of I.langs) for (const a of ALL_ANIMALS) {
  for (const k of ['talk.animals', 'talk.homes']) {
    const s = I.t(lang, k, { animal: a });
    ok(s.toLowerCase().indexOf(I.name(lang, 'animal', a)) >= 0, `${lang} ${k} names ${a}: ${s}`);
  }
}
eq(I.t('en', 'talk.count'), 'How many dots?', 'en talk count');
eq(I.t('vi', 'talk.count'), 'Có mấy chấm tròn nào?', 'vi talk count');
eq(I.t('en', 'ui.chapter', { n: 2 }), 'Chapter 2', 'en chapter');
eq(I.t('vi', 'ui.allDone', { stars: 12 }), 'Hoàn thành! 12\u00a0ngôi sao', 'vi allDone (no-break space keeps the number with its word)');
eq(I.t('en', 'ui.welcome', { child: 'Mai' }), 'Hi Mai! I am Toto the little elephant. Let’s find the door pairs!', 'welcome with name');
eq(I.t('en', 'ui.welcome', { child: '' }), 'Hi! I am Toto the little elephant. Let’s find the door pairs!', 'welcome without name');
eq(I.t('vi', 'ui.welcome', { child: '' }), 'Chào bé! Mình là voi Toto. Mình cùng tìm đôi cánh cửa nhé!', 'vi welcome without name');
eq(I.t('vi', 'ui.welcome', { child: 'Mai' }), 'Chào bé Mai! Mình là voi Toto. Mình cùng tìm đôi cánh cửa nhé!', 'vi welcome with name');
I.setChild('An');
ok(I.t('en', 'ui.welcome').indexOf('An') > 0, 'setChild is the default {child}');
ok(I.raw('en', 'great').map((s, i) => I.t('en', 'great', {}, () => (i + 0.5) / 7)).some(s => s.includes('An')), 'great uses the child name');
I.setChild('');
for (let i = 0; i < 7; i++) {
  const s = I.t('vi', 'great', {}, () => (i + 0.5) / 7);
  ok(clean(s) && !/bé \s|Bé !/.test(s), 'vi great without name reads well: ' + s);
}
for (const r of [() => NaN, () => 1, () => -3, { next: () => 2 }, 'x'])
  ok(clean(I.t('en', 'praise', {}, r)), 'odd rng values still pick a variant');

section('names for every kind/value');
const VALUES = {
  color: COLORS.concat(COLORS.map(c => ({ value: c, obj: 'tractor' })), COLORS.map(c => ({ value: c, obj: 'can' })),
    FARM_THINGS.map(t => ({ value: 'orange', obj: t })), ['red:kite', 'boot_blue', 'tractor_pink', 'red:bucket', 'umbrella_blue', 'can_pink']),
  shape: ['circle', 'square', 'triangle', 'star', 'heart', 'rect'],
  size: ['big', 'small', 'big:cow', 'small:pig', 'duck_small', 'hen_big'],
  animal: ALL_ANIMALS.concat(FARM.map(a => 'animal_' + a)),
  home: ALL_HOMES.concat(FARM_HOME_LIST.map(h => 'home_' + h)),
  thing: ALL_THINGS,
  parity: ['odd', 'even'],
  number: Array.from({ length: 21 }, (_, i) => i),
  dots: Array.from({ length: 12 }, (_, i) => i + 1),
  text: ['2 + 3', '7 − 2', '5', 'B', 'dog', 'nest', 'cow', 'pig', 'barn', 'mud', 'coop'],
  word: [].concat(ANIMALS.map(a => 'animal_' + a))
};
const LETTERS = new Set(('ABCDEFGHIJKLMNOPQRSTUVWXYZ' + 'ĂÂĐÊÔƠƯ').split(''));
VALUES.letter = Array.from(LETTERS).concat(Array.from(LETTERS).map(c => c.toLowerCase()));
VALUES.sum = []; VALUES.diff = [];
for (let a = 1; a <= 19; a++) for (let b = 1; a + b <= 20; b++) VALUES.sum.push(a + '+' + b);
for (let a = 1; a <= 10; a++) for (let b = 0; b <= a; b++) VALUES.diff.push(a + '−' + b);
eq(I.NAME_KINDS.join(','), 'color,shape,size,animal,home,thing,number,dots,letter,text,sum,diff,parity,word', 'NAME_KINDS');
eq(JSON.stringify(I.FARM), JSON.stringify(FARM), 'I18N.FARM = DESIGN §5');
eq(JSON.stringify(I.FARM_HOMES), JSON.stringify(FARM_HOMES), 'I18N.FARM_HOMES = DESIGN §5');
eq(JSON.stringify(I.FARM_THINGS), JSON.stringify(FARM_THINGS), 'I18N.FARM_THINGS = DESIGN §5');
eq(JSON.stringify(I.FARM_HOME_LIST), JSON.stringify(FARM_HOME_LIST), 'I18N.FARM_HOME_LIST');
ok(JSON.stringify(I.ARCTIC) === JSON.stringify(FARM) && I.ARCTIC_HOMES === I.FARM_HOMES && JSON.stringify(I.ARCTIC_THINGS) === JSON.stringify(FARM_THINGS) &&
  JSON.stringify(I.ARCTIC_HOME_LIST) === JSON.stringify(FARM_HOME_LIST), 'I18N.ARCTIC / ARCTIC_HOMES / ARCTIC_THINGS / ARCTIC_HOME_LIST are aliases of the farm lists (DESIGN §5)');
ok(JSON.stringify(I.SEA) === JSON.stringify(FARM) && I.SEA_HOMES === I.FARM_HOMES && JSON.stringify(I.SEA_THINGS) === JSON.stringify(FARM_THINGS),
  'I18N.SEA / SEA_HOMES / SEA_THINGS are aliases of the farm lists (old callers)');
ok(JSON.stringify(I.JUNGLE) === JSON.stringify(FARM) && I.JUNGLE_HOMES === I.FARM_HOMES && JSON.stringify(I.JUNGLE_THINGS) === JSON.stringify(FARM_THINGS),
  'I18N.JUNGLE / JUNGLE_HOMES / JUNGLE_THINGS are aliases of the farm lists (Bin-era callers)');
eq(JSON.stringify(I.LAND_ANIMALS), JSON.stringify(ANIMALS), 'I18N.LAND_ANIMALS (letter topics)');
eq(JSON.stringify(I.LAND_HOME_OF), JSON.stringify(HOME_OF), 'I18N.LAND_HOME_OF');
eq(JSON.stringify(I.ANIMALS.slice().sort()), JSON.stringify(ALL_ANIMALS.slice().sort()), 'I18N.ANIMALS = land + farm');
eq(JSON.stringify(I.HOMES.slice().sort()), JSON.stringify(ALL_HOMES.slice().sort()), 'I18N.HOMES = land + farm, each once');
eq(JSON.stringify(I.THINGS.slice().sort()), JSON.stringify(ALL_THINGS.slice().sort()), 'I18N.THINGS = farm + older');
for (const a of FARM) eq(I.HOME_OF[a], FARM_HOMES[a], `I18N.HOME_OF ${a} = its farm home`);
for (const a of ANIMALS.filter(x => !FARM.includes(x))) eq(I.HOME_OF[a], HOME_OF[a], `I18N.HOME_OF ${a} = its land home`);
for (const a of ANIMALS.filter(x => FARM.includes(x))) eq(FARM_HOMES[a], HOME_OF[a], `land and farm lists agree on ${a}'s home`);
ok(I.ANIMAL_OF_HOME && I.ANIMAL_OF_HOME.kennel === 'dog' && I.ANIMAL_OF_HOME.web === 'spider' && I.ANIMAL_OF_HOME.bowl === 'fish', 'I18N.ANIMAL_OF_HOME (land)');
for (const a of FARM) eq(I.ANIMAL_OF_HOME[FARM_HOMES[a]], a, `I18N.ANIMAL_OF_HOME ${FARM_HOMES[a]} → ${a}`);
eq(new Set(FARM_HOME_LIST).size, FARM.length, 'every farm home is unique');
for (const old of ['bear', 'penguin', 'whale', 'owl']) ok(!I.ANIMALS.includes(old), `snow-game animal ${old} is gone`);
for (const old of ['cave', 'iceberg', 'sea', 'tree', 'lake']) ok(!I.HOMES.includes(old), `snow-game home ${old} is gone`);
for (const old of ['mitten', 'hat', 'sled']) ok(!I.THINGS.includes(old), `snow-game thing ${old} is gone`);
eq(JSON.stringify(I.CRITTERS), JSON.stringify(CRITTERS), 'I18N.CRITTERS');
ok(I.TOPICS.includes('homes') && !I.TOPICS.includes('food'), 'topic homes replaces food');
ok(I.FOOD_OF === undefined && I.FOODS === undefined, 'no food tables left');
for (const k of I.NAME_KINDS) ok(VALUES[k], `test covers name kind ${k}`);
for (const lang of I.langs) {
  for (const kind of Object.keys(VALUES)) {
    for (const v of VALUES[kind]) {
      const n = I.name(lang, kind, v);
      ok(typeof n === 'string' && n.length > 0 && !/undefined|null|object/.test(n), `${lang} name ${kind} ${JSON.stringify(v)}: ${n}`);
      if (['color', 'shape', 'animal', 'home', 'thing', 'parity', 'size'].includes(kind) && lang === 'vi')
        ok(n !== v, `vi name ${kind} ${JSON.stringify(v)} is translated (${n})`);
      if (kind === 'sum' || kind === 'diff' || kind === 'dots') ok(!/\d/.test(n), `${lang} ${kind} ${v} spoken as words (${n})`);
      const w = I.words(lang, kind, v);
      ok(Array.isArray(w) && w.length > 0, `${lang} words ${kind} ${JSON.stringify(v)}`);
      ok(w.every(x => typeof x === 'string' && x === x.toLowerCase()), `${lang} words ${kind} ${JSON.stringify(v)} are lower-case`);
      if (lang === 'vi' && kind !== 'letter' && !(kind === 'text' && /^\p{L}$/u.test(v))) ok(w.every(x => w.includes(I.stripMarks(x).toLowerCase())), `vi words ${kind} ${JSON.stringify(v)} include no-diacritic forms`);
      if (kind === 'number' || kind === 'dots') ok(w.includes(String(v)), `${lang} words ${kind} ${v} include the digit`);
      if (['animal', 'home', 'thing'].includes(kind)) ok(w.length >= 3, `${lang} words ${kind} ${v} has synonyms (${w.length})`);
    }
  }
  for (const e of sb.FD.WORDS[lang]) {
    ok(I.name(lang, 'word', e.word).length > 0, `${lang} word ${e.word}`);
    ok(I.words(lang, 'word', e.word).length > 1, `${lang} words for word ${e.word} include the animal forms`);
    const first = e.word.normalize('NFD').replace(/[̣̀́̃̉]/g, '').normalize('NFC').charAt(0).toUpperCase();
    ok(first === e.initial, `${lang} word ${e.word} starts with ${e.initial} (tone marks ignored)`);
  }
}
eq(sb.FD.WORDS.vi.map(w => w.word + w.initial).join(','), 'mèoM,cáC,ongO,vịtV,gàG', 'vi initial words (no ch/th/nh digraphs)');
eq(sb.FD.WORDS.en.map(w => w.word + w.initial).join(','), 'dogD,catC,birdB,fishF,beeB,rabbitR,duckD,henH,spiderS', 'en initial words');
const EN_ANIMAL = { dog: 'dog', cat: 'cat', bird: 'bird', fish: 'fish', bee: 'bee', rabbit: 'rabbit', duck: 'duck', hen: 'hen', spider: 'spider' };
const VI_ANIMAL = { dog: 'con chó', cat: 'con mèo', bird: 'con chim', fish: 'con cá', bee: 'con ong', rabbit: 'con thỏ', duck: 'con vịt', hen: 'con gà mái', spider: 'con nhện' };
const EN_HOME = { kennel: 'kennel', basket: 'basket', nest: 'nest', bowl: 'fish bowl', hive: 'beehive', hutch: 'hutch', pond: 'pond', coop: 'hen house', web: 'web' };
const VI_HOME = { kennel: 'nhà của cún', basket: 'cái giỏ', nest: 'tổ chim', bowl: 'bể cá', hive: 'tổ ong', hutch: 'chuồng thỏ', pond: 'cái ao', coop: 'chuồng gà', web: 'mạng nhện' };
const EN_THING = { cup: 'cup', umbrella: 'umbrella', boat: 'boat' };
const VI_THING = { cup: 'cái cốc', umbrella: 'cái ô', boat: 'con thuyền' };
for (const a of ANIMALS) { eq(I.name('en', 'animal', a), EN_ANIMAL[a], 'en animal ' + a); eq(I.name('vi', 'animal', a), VI_ANIMAL[a], 'vi animal ' + a); }
for (const h of HOMES) { eq(I.name('en', 'home', h), EN_HOME[h], 'en home ' + h); eq(I.name('vi', 'home', h), VI_HOME[h], 'vi home ' + h);
  eq(I.name('en', 'home', 'home_' + h), EN_HOME[h], 'home from sprite id ' + h); }
for (const t of THINGS) { eq(I.name('en', 'thing', t), EN_THING[t], 'en thing ' + t); eq(I.name('vi', 'thing', t), VI_THING[t], 'vi thing ' + t); }
// this game's content (DESIGN §5): names with classifiers, and accepted spoken forms with and without diacritics
const EN_J = { cow: 'cow', pig: 'pig', hen: 'hen', duck: 'duck', dog: 'dog', rabbit: 'rabbit' };
const VI_J = { cow: 'con bò', pig: 'con heo', hen: 'con gà mái', duck: 'con vịt', dog: 'con chó', rabbit: 'con thỏ' };
const EN_J_HOME = { barn: 'barn', mud: 'mud puddle', coop: 'hen house', pond: 'pond', kennel: 'kennel', hutch: 'hutch' };
const VI_J_HOME = { barn: 'chuồng bò', mud: 'vũng bùn', coop: 'chuồng gà', pond: 'cái ao', kennel: 'nhà của cún', hutch: 'chuồng thỏ' };
const EN_J_THING = { tractor: 'tractor', bucket: 'bucket', boot: 'boot', ball: 'ball', kite: 'kite', can: 'watering can' };
const VI_J_THING = { tractor: 'chiếc máy cày', bucket: 'cái xô', boot: 'chiếc ủng', ball: 'quả bóng', kite: 'con diều', can: 'bình tưới' };
const EN_J_PLURAL = { tractor: 'tractors', bucket: 'buckets', boot: 'boots', ball: 'balls', kite: 'kites', can: 'watering cans' };
for (const a of FARM) {
  eq(I.name('en', 'animal', a), EN_J[a], 'en farm friend ' + a); eq(I.name('vi', 'animal', a), VI_J[a], 'vi farm friend ' + a);
  eq(I.name('vi', 'animal', 'animal_' + a), VI_J[a], 'vi farm friend from sprite id ' + a);
}
for (const h of FARM_HOME_LIST) {
  eq(I.name('en', 'home', h), EN_J_HOME[h], 'en farm home ' + h); eq(I.name('vi', 'home', h), VI_J_HOME[h], 'vi farm home ' + h);
  eq(I.name('en', 'home', 'home_' + h), EN_J_HOME[h], 'farm home from sprite id ' + h);
}
for (const t of FARM_THINGS) { eq(I.name('en', 'thing', t), EN_J_THING[t], 'en farm thing ' + t); eq(I.name('vi', 'thing', t), VI_J_THING[t], 'vi farm thing ' + t); }
for (const lang of I.langs) for (const [kind, list] of [['animal', FARM], ['home', FARM_HOME_LIST], ['thing', FARM_THINGS]]) for (const v of list) {
  const w = I.words(lang, kind, v), nm = I.name(lang, kind, v);
  ok(w.includes(nm.toLowerCase()) && w.includes(I.stripMarks(nm).toLowerCase()), `${lang} ${kind} ${v}: name accepted with and without diacritics (${nm})`);
  ok(w.length >= 4, `${lang} ${kind} ${v}: several accepted forms (${w.length})`);
  ok(!w.some(x => designWord(x)), `${lang} ${kind} ${v}: no banned word among the accepted forms`);
}
eq(I.name('en', 'color', { value: 'red', obj: 'tractor' }), 'a red tractor', 'en red tractor (REQUIREMENT)');
eq(I.name('vi', 'color', { value: 'red', obj: 'tractor' }), 'chiếc máy cày màu đỏ', 'vi chiếc máy cày màu đỏ (REQUIREMENT)');
eq(I.name('en', 'color', { value: 'orange', obj: 'can' }), 'an orange watering can', 'en an orange watering can');
eq(I.name('en', 'color', 'bucket'), 'a bucket', 'en a bucket (no colour)');
eq(I.name('vi', 'color', 'blue:tractor'), 'chiếc máy cày màu xanh dương', 'vi chiếc máy cày');
eq(I.name('vi', 'color', 'ball_yellow'), 'quả bóng màu vàng', 'vi quả bóng');
eq(I.name('vi', 'color', { value: 'pink', obj: 'bucket' }), 'cái xô màu hồng', 'vi cái xô');
eq(I.name('vi', 'color', { value: 'green', obj: 'can' }), 'bình tưới màu xanh lá', 'vi bình tưới');
eq(I.name('en', 'size', 'small:pig'), 'little pig', 'en little pig');
eq(I.name('en', 'size', 'big:cow'), 'big cow', 'en big cow');
eq(I.name('vi', 'size', 'big:cow'), 'con bò to', 'vi con bò to');
eq(I.name('vi', 'size', 'small:hen'), 'con gà mái nhỏ', 'vi con gà mái nhỏ');
// DESIGN §5 synonyms: lợn / heo, chó / cún, gà / gà mái, watering can / can, shed / barn, mud / mud puddle, hen house / coop
ok(I.words('vi', 'animal', 'pig').includes('lợn') && I.words('vi', 'animal', 'pig').includes('lon') && I.words('vi', 'animal', 'pig').includes('con lợn') &&
  I.words('vi', 'animal', 'pig').includes('heo') && I.words('vi', 'animal', 'dog').includes('cún') && I.words('vi', 'animal', 'dog').includes('chó') &&
  I.words('vi', 'animal', 'hen').includes('gà') && I.words('vi', 'animal', 'hen').includes('gà mái') && I.words('vi', 'animal', 'hen').includes('ga mai') &&
  I.words('vi', 'animal', 'cow').includes('bò') && I.words('vi', 'animal', 'cow').includes('bo'), 'vi farm friend words (lợn / heo, chó / cún, gà / gà mái)');
ok(I.words('en', 'animal', 'cow').includes('cow') && I.words('en', 'animal', 'cow').includes('moo cow') && I.words('en', 'animal', 'pig').includes('piggy') &&
  I.words('en', 'animal', 'hen').includes('chicken') && I.words('en', 'animal', 'rabbit').includes('bunny') && I.words('en', 'animal', 'dog').includes('puppy'), 'en farm friend words');
ok(I.words('en', 'home', 'barn').includes('shed') && I.words('en', 'home', 'barn').includes('cow shed') && I.words('en', 'home', 'mud').includes('mud') &&
  I.words('en', 'home', 'mud').includes('mud puddle') && I.words('en', 'home', 'coop').includes('hen house') && I.words('en', 'home', 'coop').includes('coop') &&
  I.words('en', 'home', 'kennel').includes('dog house') && !I.words('en', 'home', 'pond').includes('puddle'), 'en farm home words (shed / barn, mud / mud puddle, hen house / coop)');
ok(I.words('vi', 'home', 'barn').includes('chuồng bò') && I.words('vi', 'home', 'barn').includes('chuong bo') && I.words('vi', 'home', 'mud').includes('bùn') &&
  I.words('vi', 'home', 'mud').includes('vung bun') && I.words('vi', 'home', 'pond').includes('ao') && I.words('vi', 'home', 'kennel').includes('nhà cún') &&
  I.words('vi', 'home', 'kennel').includes('nha cua cun') && !FARM_HOME_LIST.some(h => I.words('vi', 'home', h).includes('chuồng')),
  'vi farm home words (bare "chuồng" fits several homes: not accepted)');
ok(I.words('en', 'thing', 'can').includes('watering can') && I.words('en', 'thing', 'can').includes('can') && I.words('en', 'thing', 'bucket').includes('pail') &&
  I.words('en', 'thing', 'boot').includes('wellies') && I.words('en', 'thing', 'tractor').includes('tractors'), 'en farm thing words (watering can / can)');
ok(I.words('vi', 'thing', 'tractor').includes('máy cày') && I.words('vi', 'thing', 'tractor').includes('may cay') && I.words('vi', 'thing', 'bucket').includes('xô') &&
  I.words('vi', 'thing', 'can').includes('bình tưới') && I.words('vi', 'thing', 'can').includes('binh tuoi') && I.words('vi', 'thing', 'ball').includes('banh') &&
  I.words('vi', 'thing', 'boot').includes('ủng') && I.words('vi', 'thing', 'kite').includes('diều'), 'vi farm thing words');
eq(I.name('en', 'color', { value: 'red', obj: 'boot' }), 'a red boot', 'en colour with obj');
eq(I.name('vi', 'color', { value: 'red', obj: 'kite' }), 'con diều màu đỏ', 'vi colour with obj');
eq(I.name('en', 'color', { value: 'orange', obj: 'kite' }), 'an orange kite', 'en colour with obj: a → an');
eq(I.name('vi', 'color', { value: 'green', obj: 'umbrella' }), 'cái ô màu xanh lá', 'vi green umbrella (older thing)');
eq(I.name('vi', 'color', 'yellow:boot'), 'chiếc ủng màu vàng', 'vi colour "yellow:boot"');
eq(I.name('en', 'color', 'cup_purple'), 'a purple cup', 'en colour "cup_purple"');
eq(I.name('en', 'color', 'red'), 'red', 'en plain colour');
eq(I.name('vi', 'color', 'pink'), 'màu hồng', 'vi pink');
eq(I.name('en', 'animal', 'animal_hen'), 'hen', 'animal from sprite id');
eq(I.name('en', 'animal', 'bunny'), 'rabbit', 'animal "bunny" alias → rabbit (DESIGN §5)');
eq(I.name('vi', 'shape', 'heart'), 'hình trái tim', 'vi heart');
eq(I.name('en', 'shape', 'rect'), 'rectangle', 'en rect');
eq(I.name('en', 'size', 'small'), 'little', 'en small = little');
eq(I.name('en', 'size', 'rabbit_small'), 'little rabbit', 'en size with animal');
eq(I.name('vi', 'size', 'big:duck'), 'con vịt to', 'vi size with animal');
eq(I.name('en', 'number', 7), 'seven', 'en 7');
eq(I.name('vi', 'number', 15), 'mười lăm', 'vi 15');
eq(I.name('en', 'dots', 1), 'one dot', 'en dots 1');
eq(I.name('en', 'dots', 4), 'four dots', 'en dots 4');
eq(I.name('vi', 'dots', 3), 'ba chấm tròn', 'vi dots 3');
eq(I.name('vi', 'letter', 'B'), 'bờ', 'vi letter B phonics');
eq(I.name('vi', 'letter', 'K'), 'ca', 'vi letter K');
eq(I.name('vi', 'letter', 'Y'), 'i dài', 'vi letter Y');
eq(I.name('en', 'sum', '2+3'), 'two plus three', 'en sum');
eq(I.name('vi', 'diff', '7−2'), 'bảy trừ hai', 'vi diff');
eq(I.name('en', 'text', '2 + 3'), 'two plus three', 'text expression');
eq(I.name('vi', 'text', '5'), 'năm', 'text number');
eq(I.name('vi', 'text', 'nest'), 'tổ chim', 'text home');
eq(I.name('vi', 'text', 'barn'), 'chuồng bò', 'text home barn');
eq(I.name('en', 'text', 'mud'), 'mud puddle', 'text home mud');
eq(I.name('vi', 'text', 'pig'), 'con heo', 'text animal pig');
eq(I.name('vi', 'parity', 'odd'), 'lẻ', 'vi odd');
eq(I.name('en', 'parity', 7), 'seven', 'parity with a number value');
eq(I.name('vi', 'word', 'animal_duck'), 'vịt', 'vi word from sprite id');
eq(I.name('en', 'word', 'animal_rabbit'), 'rabbit', 'en word from sprite id (R for rabbit)');
ok(I.words('en', 'color', 'blue').includes('blew'), 'blue/blew');
ok(I.words('vi', 'number', 2).includes('hài'), 'hai/hài');
ok(I.words('vi', 'color', 'red').includes('mau do'), 'words include stripped forms');
ok(I.words('en', 'dots', 3).includes('three dots') && I.words('vi', 'dots', 3).includes('ba cham tron') && I.words('vi', 'dots', 3).includes('ba chấm'), 'dots words');
ok(I.words('en', 'dots', 3).includes('three spots') && I.words('vi', 'dots', 3).includes('ba viên'), 'dots words: "three spots" / "ba viên"');
// DESIGN §7 accepted forms
ok(I.words('vi', 'animal', 'dog').includes('cún') && I.words('vi', 'animal', 'dog').includes('cun'), 'vi dog: cún / cun');
ok(I.words('vi', 'animal', 'spider').includes('con nhện') && I.words('vi', 'animal', 'spider').includes('nhen'), 'vi spider: con nhện / nhen');
ok(I.words('en', 'animal', 'rabbit').includes('rabbit') && I.words('en', 'animal', 'rabbit').includes('bunny'), 'en rabbit/bunny');
ok(I.words('en', 'animal', 'hen').includes('chicken') && I.words('en', 'animal', 'dog').includes('puppy'), 'en hen/chicken, dog/puppy');
ok(I.words('en', 'home', 'coop').includes('hen house') && I.words('en', 'home', 'bowl').includes('fish bowl'), 'en home words');
ok(I.words('vi', 'home', 'pond').includes('ao') && I.words('vi', 'home', 'kennel').includes('nha cho'), 'vi home words (with and without diacritics)');
ok(I.words('vi', 'home', 'nest').includes('tổ chim') && !I.words('vi', 'home', 'nest').includes('tổ'), 'vi bare "tổ" not accepted (nest / hive)');
ok(I.words('vi', 'thing', 'cup').includes('ly') && I.words('vi', 'thing', 'ball').includes('banh'), 'vi thing words: ly (southern), banh (southern)');
ok(I.words('vi', 'color', { value: 'red', obj: 'tractor' }).includes('đỏ'), 'colour words with obj still accept the colour');
ok(I.words('vi', 'word', 'vịt').includes('con vịt') && I.words('vi', 'word', 'mèo').includes('meo'), 'vi word accepts animal forms');
ok(I.words('en', 'size', 'small').includes('little') && I.words('en', 'size', 'small').includes('small'), 'size small words');
for (const lang of I.langs) for (const kind of I.NAME_KINDS) for (const v of [undefined, null, '', {}, 'zzz', -1, 999, { value: 'zz', obj: 'q' }]) {
  let n, w;
  try { n = I.name(lang, kind, v); w = I.words(lang, kind, v); } catch (e) { n = null; }
  ok(typeof n === 'string' && Array.isArray(w), `${lang} name/words ${kind} ${JSON.stringify(v)} do not throw`);
}

// ------------------------------------------------------------------ door lines
section('sayFlip: exact lines');
const card = (nameKind, nameValue, face) => ({ nameKind, nameValue, face: face || { kind: nameKind, value: nameValue } });
const thing = (c, o) => card('color', c, { kind: 'color', value: c, color: c, obj: o });
const homeCard = (h) => card('home', h, { kind: 'home', value: h, sprite: 'home_' + h, animal: I.ANIMAL_OF_HOME[h] });
const animalCard = (a) => card('animal', a, { kind: 'animal', value: a, sprite: 'animal_' + a });
eq(I.sayFlip('en', card('color', 'red'), r0), 'Red!', 'en plain colour');
eq(I.sayFlip('vi', card('color', 'red'), r0), 'Màu đỏ!', 'vi plain colour');
eq(I.sayFlip('en', thing('red', 'tractor'), r0), 'A red tractor!', 'en colour thing (REQUIREMENT)');
eq(I.sayFlip('en', thing('orange', 'can'), r0), 'An orange watering can!', 'en colour thing a → an');
eq(I.sayFlip('en', thing('blue', 'kite'), r9), 'Look, a blue kite!', 'en colour thing variant');
eq(I.sayFlip('vi', thing('red', 'tractor'), r0), 'Chiếc máy cày màu đỏ!', 'vi chiếc máy cày (REQUIREMENT)');
eq(I.sayFlip('vi', thing('yellow', 'umbrella'), r0), 'Cái ô màu vàng!', 'vi cái ô (older thing)');
eq(I.sayFlip('vi', thing('green', 'bucket'), r0), 'Cái xô màu xanh lá!', 'vi cái xô');
eq(I.sayFlip('vi', thing('purple', 'kite'), r0), 'Con diều màu tím!', 'vi con diều');
eq(I.sayFlip('vi', thing('blue', 'cup'), r0), 'Cái cốc màu xanh dương!', 'vi cái cốc');
eq(I.sayFlip('vi', thing('red', 'boot'), r9), 'Chiếc ủng màu đỏ nè!', 'vi chiếc ủng variant');
eq(I.sayFlip('en', card('shape', 'heart'), r0), 'A heart!', 'en shape');
eq(I.sayFlip('en', card('shape', 'heart', { kind: 'shape', shape: 'heart', color: 'red' }), r0), 'A red heart!', 'en shape with colour');
eq(I.sayFlip('vi', card('shape', 'star', { kind: 'shape', shape: 'star', color: 'blue' }), r0), 'Hình ngôi sao màu xanh dương!', 'vi shape with colour');
eq(I.sayFlip('en', card('dots', 1), r0), 'One dot!', 'en dots 1');
eq(I.sayFlip('en', card('dots', 3), r0), 'One, two, three dots!', 'en dots 3 counted');
eq(I.sayFlip('en', card('dots', 7), r0), 'Seven dots!', 'en dots 7 not counted');
eq(I.sayFlip('vi', card('dots', 3), r0), 'Một, hai, ba chấm tròn!', 'vi dots 3');
eq(I.sayFlip('en', { nameKind: 'dots', face: { kind: 'dots', n: 4 } }, r0), 'One, two, three, four dots!', 'dots n from face');
eq(I.sayFlip('en', card('number', 3), r0), 'Three!', 'en number');
eq(I.sayFlip('vi', card('number', 3), r0), 'Số ba!', 'vi number');
eq(I.sayFlip('en', animalCard('dog'), r0), 'A dog!', 'en animal');
eq(I.sayFlip('en', thing('orange', 'cup'), r0), 'An orange cup!', 'en a → an');
eq(I.sayFlip('en', animalCard('rabbit'), r0), 'A rabbit!', 'en rabbit (DESIGN §5)');
eq(I.sayFlip('vi', animalCard('dog'), r0), 'Con chó!', 'vi animal');
eq(I.sayFlip('vi', animalCard('spider'), r9), 'Con nhện nè!', 'vi animal variant');
eq(I.sayFlip('en', homeCard('nest'), r0), 'A nest!', 'en home');
eq(I.sayFlip('en', homeCard('coop'), r0), 'The hen house!', 'en home coop (the hen house)');
eq(I.sayFlip('en', homeCard('hive'), r9), 'Look, a beehive!', 'en home variant');
eq(I.sayFlip('vi', homeCard('kennel'), r0), 'Nhà của cún!', 'vi home kennel (nhà của cún)');
eq(I.sayFlip('vi', homeCard('nest'), r9), 'Tổ chim nè!', 'vi home variant');
eq(I.sayFlip('en', Object.assign(homeCard('hive'), { topic: 'homes' }), r0), 'A beehive!', 'home door never names its animal');
eq(I.sayFlip('en', card('size', 'big', { kind: 'animal', sprite: 'animal_dog', scale: 1 }), r0), 'A big dog!', 'en size big');
eq(I.sayFlip('en', card('size', 'small', { kind: 'animal', sprite: 'animal_cat', scale: 0.6 }), r0), 'A little cat!', 'en size little');
eq(I.sayFlip('vi', card('size', 'small', { kind: 'animal', sprite: 'animal_duck', scale: 0.6 }), r0), 'Con vịt nhỏ!', 'vi size little');
eq(I.sayFlip('en', { nameKind: 'animal', nameValue: 'hen', face: { kind: 'animal', scale: 1 }, topic: 'size' }, r0), 'A big hen!', 'size topic, scale 1 → big');
eq(I.sayFlip('en', card('letter', 'B'), r0), 'The letter B!', 'en letter');
eq(I.speech('en', I.sayFlip('en', card('letter', 'B'), r0)), 'The letter bee!', 'en letter speech');
eq(I.sayFlip('vi', card('letter', 'B'), r0), 'Chữ B!', 'vi letter');
eq(I.speech('vi', I.sayFlip('vi', card('letter', 'B'), r0)), 'Chữ bờ!', 'vi letter phonics in speech');
eq(I.sayFlip('en', card('letter', 'b'), r0), 'Small letter b!', 'en small letter');
eq(I.sayFlip('vi', card('letter', 'b'), r0), 'Chữ b viết thường!', 'vi small letter');
eq(I.sayFlip('en', Object.assign(card('letter', 'B'), { topic: 'lower' }), r0), 'Big letter B!', 'en capital in lower topic');
eq(I.sayFlip('en', card('sum', '2+3'), r0), 'Two plus three!', 'en sum');
eq(I.sayFlip('vi', card('diff', '7−2'), r0), 'Bảy trừ hai!', 'vi diff');
eq(I.sayFlip('en', card('word', 'animal_rabbit'), r0), 'A rabbit!', 'en word door (initial R)');
eq(I.sayFlip('vi', card('word', 'vịt', { kind: 'animal', sprite: 'animal_duck' }), r0), 'Vịt!', 'vi word door says the word (initial V)');
eq(I.sayFlip('vi', Object.assign(animalCard('cat'), { topic: 'initial' }), r0), 'Mèo!', 'vi initial topic animal door says the word');
eq(I.sayFlip('en', card('parity', 7, { kind: 'parity', n: 7 }), r0), 'Seven!', 'parity door names the number');
eq(I.sayFlip('en', card('parity', 7, { kind: 'parity', n: 7, dots: true }), r0), 'Seven dots!', 'parity dots door counts');
eq(I.sayFlip('en', { face: { kind: 'animal', sprite: 'animal_bee' } }, r0), 'A bee!', 'face only (no nameKind)');
eq(I.sayFlip('en', { nameValue: 'spider' }, r0), 'A spider!', 'value only: guessed');
eq(I.sayFlip('en', { nameValue: 'web' }, r0), 'A web!', 'home value only: guessed');
eq(I.sayFlip('en', { face: { kind: 'home', sprite: 'home_pond' } }, r0), 'The pond!', 'home face sprite only (the pond)');
// this game's pictures
eq(I.sayFlip('en', thing('red', 'boot'), r0), 'A red boot!', 'en red boot');
eq(I.sayFlip('vi', thing('red', 'kite'), r0), 'Con diều màu đỏ!', 'vi con diều màu đỏ');
eq(I.sayFlip('en', thing('red', 'bird'), r0), 'Red!', 'bird is not a colour thing: only the colour is named');
eq(I.sayFlip('en', thing('red', 'mitten'), r0), 'Red!', 'mitten (snow game) is no longer a colour thing: only the colour is named');
eq(I.sayFlip('en', thing('yellow', 'bucket'), r0), 'A yellow bucket!', 'en a yellow bucket');
eq(I.sayFlip('vi', thing('blue', 'can'), r0), 'Bình tưới màu xanh dương!', 'vi bình tưới');
eq(I.sayFlip('vi', thing('pink', 'boot'), r0), 'Chiếc ủng màu hồng!', 'vi chiếc ủng');
eq(I.sayFlip('vi', thing('orange', 'ball'), r0), 'Quả bóng màu cam!', 'vi quả bóng');
eq(I.sayFlip('en', animalCard('cow'), r0), 'A cow!', 'en a cow');
eq(I.sayFlip('vi', animalCard('cow'), r0), 'Con bò!', 'vi con bò');
eq(I.sayFlip('vi', animalCard('pig'), r9), 'Con heo nè!', 'vi con heo variant');
eq(I.sayFlip('en', animalCard('pig'), r9), 'Hello, pig!', 'en hello pig');
eq(I.sayFlip('vi', animalCard('hen'), r0), 'Con gà mái!', 'vi con gà mái');
eq(I.sayFlip('en', homeCard('barn'), r0), 'The barn!', 'en the barn');
eq(I.sayFlip('en', homeCard('mud'), r0), 'The mud puddle!', 'en the mud puddle');
eq(I.sayFlip('en', homeCard('pond'), r9), 'Look, the pond!', 'en the pond variant');
eq(I.sayFlip('en', homeCard('kennel'), r0), 'A kennel!', 'en a kennel');
eq(I.sayFlip('en', homeCard('hutch'), r0), 'A hutch!', 'en a hutch');
eq(I.sayFlip('vi', homeCard('barn'), r0), 'Chuồng bò!', 'vi chuồng bò');
eq(I.sayFlip('vi', homeCard('mud'), r9), 'Vũng bùn nè!', 'vi vũng bùn variant');
eq(I.sayFlip('vi', homeCard('coop'), r0), 'Chuồng gà!', 'vi chuồng gà');
eq(I.sayFlip('vi', homeCard('pond'), r0), 'Cái ao!', 'vi cái ao');
eq(I.sayFlip('en', Object.assign(homeCard('barn'), { topic: 'homes' }), r0), 'The barn!', 'home door never names its animal');
eq(I.sayFlip('en', card('size', 'small', { kind: 'animal', sprite: 'animal_pig', scale: 0.6 }), r0), 'A little pig!', 'en little pig');
eq(I.sayFlip('en', card('size', 'big', { kind: 'animal', sprite: 'animal_cow', scale: 1 }), r0), 'A big cow!', 'en big cow');
eq(I.sayFlip('vi', card('size', 'big', { kind: 'animal', sprite: 'animal_cow', scale: 1 }), r0), 'Con bò to!', 'vi con bò to');
eq(I.sayFlip('en', { nameValue: 'pig' }, r0), 'A pig!', 'farm value only: guessed');
eq(I.sayFlip('en', { face: { kind: 'home', sprite: 'home_mud' } }, r0), 'The mud puddle!', 'farm home face sprite only');
ok(I.raw('en', 'praise').includes(I.sayFlip('en', {}, r0)), 'empty event → praise');
eq(I.sayTap, I.sayFlip, 'sayTap alias');

section('sayMatch: exact lines');
const pair = (topic, a, b, extra) => Object.assign({ topic, cardA: a, cardB: b, nameKind: a.nameKind, nameValue: a.nameValue }, extra || {});
eq(I.sayMatch('en', pair('colors', thing('red', 'tractor'), thing('red', 'tractor')), r0), 'Two red tractors — a pair!', 'en colour things (REQUIREMENT)');
eq(I.sayMatch('vi', pair('colors', thing('red', 'tractor'), thing('red', 'tractor')), r0), 'Hai chiếc máy cày màu đỏ — một đôi!', 'vi colour things (REQUIREMENT)');
eq(I.sayMatch('vi', pair('colors', thing('yellow', 'bucket'), thing('yellow', 'bucket')), r9), 'Hai cái xô màu vàng! Giỏi quá!', 'vi colour things variant');
eq(I.sayMatch('en', pair('colors', thing('orange', 'boot'), thing('orange', 'boot')), r0), 'Two orange boots — a pair!', 'en orange boots');
eq(I.sayMatch('en', pair('colors', thing('red', 'can'), thing('red', 'tractor')), r0), 'A watering can and a tractor — both red!', 'en age 5+: two things, one colour');
eq(I.sayMatch('vi', pair('colors', thing('red', 'can'), thing('red', 'tractor')), r0), 'Bình tưới và chiếc máy cày — cùng màu đỏ!', 'vi two things, one colour');
eq(I.sayMatch('en', pair('colors', thing('blue', 'bucket'), thing('blue', 'kite')), r9), 'Both blue! A bucket and a kite!', 'en colorMix variant');
eq(I.sayMatch('en', { nameKind: 'color', nameValue: 'red' }, r0), 'Red and red! A pair!', 'en plain colours');
eq(I.sayMatch('vi', { nameKind: 'color', nameValue: 'red' }, r9), 'Cùng màu đỏ! Một đôi rồi!', 'vi plain colours variant');
eq(I.sayMatch('en', { nameKind: 'color', nameValue: 'red', nameKindA: 'color', nameValueA: 'red', faceA: { kind: 'color', color: 'red', obj: 'cup' },
  nameKindB: 'color', nameValueB: 'red', faceB: { kind: 'color', color: 'red', obj: 'cup' } }, r0), 'Two red cups — a pair!', 'colour things via the World fields');
eq(I.sayMatch('en', pair('homes', animalCard('bird'), homeCard('nest')), r0), 'The bird lives in a nest!', 'en homes (REQUIREMENT)');
eq(I.sayMatch('vi', pair('homes', animalCard('bird'), homeCard('nest')), r0), 'Chim sống trong tổ!', 'vi land homes');
eq(I.sayMatch('vi', pair('homes', homeCard('hive'), animalCard('bee')), r0), 'Ong sống trong tổ ong!', 'vi homes (home door first)');
eq(I.sayMatch('vi', pair('homes', animalCard('duck'), homeCard('pond')), r9), 'Đúng rồi! Vịt bơi dưới ao!', 'vi homes variant (bơi dưới ao)');
// this game's homes: the DESIGN §5 lines, word for word
const HOME_LINES = {
  cow: ['The cow lives in the barn!', 'Bò sống trong chuồng bò!'],
  pig: ['The pig loves the mud puddle!', 'Heo thích lăn trong vũng bùn!'],
  hen: ['The hen lives in the hen house!', 'Gà mái sống trong chuồng gà!'],
  duck: ['The duck swims in the pond!', 'Vịt bơi dưới ao!'],
  dog: ['The dog sleeps in the kennel!', 'Cún ngủ trong nhà của cún!'],
  rabbit: ['The rabbit lives in the hutch!', 'Thỏ sống trong chuồng thỏ!'] };
for (const a of FARM) {
  eq(I.sayMatch('en', pair('homes', animalCard(a), homeCard(FARM_HOMES[a])), r0), HOME_LINES[a][0], `en ${a} home line (DESIGN §5)`);
  eq(I.sayMatch('vi', pair('homes', homeCard(FARM_HOMES[a]), animalCard(a)), r0), HOME_LINES[a][1], `vi ${a} home line, home door first (DESIGN §5)`);
  eq(I.sayMatch('vi', Object.assign(pair('homes', animalCard(a), homeCard(FARM_HOMES[a])), { animal: a, home: FARM_HOMES[a] }), r9), 'Đúng rồi! ' + HOME_LINES[a][1], `vi ${a} home line variant`);
  eq(I.sayMatch('en', { home: FARM_HOMES[a] }, r0), HOME_LINES[a][0], `en ${a} home line from ev.home only`);
  eq(I.talkWrong('en', 'home', FARM_HOMES[a]), HOME_LINES[a][0] + ' Good try!', `en talkWrong ${FARM_HOMES[a]} uses the DESIGN line`);
  eq(I.talkWrong('vi', 'home', FARM_HOMES[a]), HOME_LINES[a][1].replace(/!$/, ' đó! Bé cố gắng lắm!'), `vi talkWrong ${FARM_HOMES[a]} uses the DESIGN line`);
}
eq(I.sayMatch('en', pair('homes', animalCard('cow'), homeCard('barn')), r9), 'Yes! The cow lives in the barn!', 'en homes variant');
eq(I.sayMatch('en', { topic: 'homes', nameKind: 'animal', nameValue: 'pig' }, r0), 'The pig loves the mud puddle!', 'homes from topic + pig only → the mud puddle');
eq(I.sayMatch('en', { topic: 'homes', nameKind: 'animal', nameValue: 'fish' }, r0), 'The fish lives in a fish bowl!', 'homes from topic + fish only → fish bowl (land)');
eq(I.sayMatch('en', { home: 'nest' }, r0), 'The bird lives in a nest!', 'homes from ev.home nest only → the bird');
eq(I.sayMatch('en', pair('colors', thing('red', 'boot'), thing('red', 'boot')), r0), 'Two red boots — a pair!', 'en two red boots');
eq(I.sayMatch('vi', pair('colors', thing('red', 'can'), thing('red', 'can')), r0), 'Hai bình tưới màu đỏ — một đôi!', 'vi hai bình tưới màu đỏ');
for (const t of FARM_THINGS) eq(I.sayMatch('en', pair('colors', thing('red', t), thing('red', t)), r0), `Two red ${EN_J_PLURAL[t]} — a pair!`, `en plural ${EN_J_PLURAL[t]}`);
eq(I.sayMatch('en', pair('colors', thing('blue', 'bucket'), thing('blue', 'bucket')), r9), 'Two blue buckets! Hooray!', 'en buckets');
eq(I.sayMatch('en', pair('colors', thing('green', 'tractor'), thing('green', 'ball')), r0), 'A tractor and a ball — both green!', 'en colorMix farm things');
eq(I.sayMatch('en', pair('animals', animalCard('cow'), animalCard('cow')), r0), 'Two cows! A pair!', 'en cows');
eq(I.sayMatch('en', pair('animals', animalCard('pig'), animalCard('pig')), r0), 'Two pigs! A pair!', 'en pigs');
eq(I.sayMatch('en', pair('animals', animalCard('hen'), animalCard('hen')), r9), 'Two hens! Hooray!', 'en hens');
eq(I.sayMatch('vi', pair('animals', animalCard('cow'), animalCard('cow')), r0), 'Hai con bò! Một đôi rồi!', 'vi con bò');
eq(I.sayMatch('en', pair('size', card('size', 'big', { kind: 'animal', sprite: 'animal_cow', scale: 1 }), card('size', 'small', { kind: 'animal', sprite: 'animal_cow', scale: 0.6 })), r0),
  'A big cow and a little cow! A pair!', 'en size cow');
eq(I.sayMatch('vi', pair('size', card('size', 'big', { kind: 'animal', sprite: 'animal_pig', scale: 1 }), card('size', 'small', { kind: 'animal', sprite: 'animal_pig', scale: 0.6 })), r0),
  'Con heo to và con heo nhỏ! Một đôi rồi!', 'vi size pig');
eq(I.sayMatch('en', pair('homes', animalCard('spider'), homeCard('web')), r0), 'The spider lives on a web!', 'en spider on a web');
eq(I.sayMatch('en', { topic: 'homes', animal: 'rabbit', home: 'hutch' }, r0), 'The rabbit lives in the hutch!', 'homes from ev.animal + ev.home');
eq(I.sayMatch('en', { topic: 'homes', nameKind: 'animal', nameValue: 'hen' }, r0), 'The hen lives in the hen house!', 'homes from topic + animal only');
eq(I.sayMatch('en', { home: 'bowl' }, r0), 'The fish lives in a fish bowl!', 'homes from ev.home only');
eq(I.sayMatch('en', { home: 'kennel' }, r9), 'Yes! The dog sleeps in the kennel!', 'homes variant');
for (const a of ANIMALS) for (const lang of I.langs) {
  const s = I.sayMatch(lang, Object.assign(pair('homes', animalCard(a), homeCard(HOME_OF[a])), { animal: a, home: HOME_OF[a] }), r0);
  const bare = I.name(lang, 'animal', a).replace(/^con /, '');
  ok((s.toLowerCase().indexOf(bare) >= 0 || s.toLowerCase().indexOf(I.name(lang, 'animal', a).replace(/^con (chó)$/, 'cún')) >= 0 || (a === 'dog' && /cún/i.test(s))) && HOMEVERB.test(s), `${lang} homes match ${a}: ${s}`);
}
eq(I.sayMatch('en', pair('animals', animalCard('dog'), animalCard('dog')), r0), 'Two dogs! A pair!', 'en animals');
eq(I.sayMatch('en', { nameKind: 'animal', nameValue: 'rabbit' }, r0), 'Two rabbits! A pair!', 'en animals (event fields only)');
eq(I.sayMatch('en', { nameKind: 'animal', nameValue: 'fish' }, r0), 'Two fish! A pair!', 'en fish plural');
eq(I.sayMatch('vi', { nameKind: 'animal', nameValue: 'cat' }, r0), 'Hai con mèo! Một đôi rồi!', 'vi animals');
eq(I.sayMatch('en', { nameKind: 'shape', nameValue: 'heart' }, r0), 'Two hearts! A pair!', 'en shapes');
eq(I.sayMatch('vi', { nameKind: 'shape', nameValue: 'star' }, r0), 'Hai hình ngôi sao! Một đôi rồi!', 'vi shapes');
eq(I.sayMatch('en', pair('count', card('number', 3), card('dots', 3)), r0), 'Three and three dots! A match!', 'en count');
eq(I.sayMatch('en', pair('count', card('number', 3), card('dots', 3)), r9), 'Three — one, two, three! A pair!', 'en count counted (REQUIREMENT line)');
eq(I.sayMatch('en', pair('count', card('number', 1), card('dots', 1)), r0), 'One and one dot! A match!', 'en count 1 (singular)');
eq(I.sayMatch('vi', pair('count', card('number', 3), card('dots', 3)), r0), 'Số ba và ba chấm tròn! Đúng một đôi!', 'vi count');
eq(I.sayMatch('vi', pair('count', card('number', 4), card('dots', 4)), r9), 'Bốn — một, hai, ba, bốn! Một đôi rồi!', 'vi count counted');
eq(I.sayMatch('en', { topic: 'count', nameKind: 'number', nameValue: 4 }, r0), 'Four and four dots! A match!', 'count from topic + nameValue');
eq(I.sayMatch('en', pair('oddeven', card('number', 7), card('dots', 7)), r0), 'Seven and seven dots! Seven is odd!', 'en oddeven');
eq(I.sayMatch('vi', pair('oddeven', card('number', 8), card('dots', 8)), r0), 'Số tám và tám chấm tròn! Tám là số chẵn!', 'vi oddeven');
eq(I.sayMatch('en', { nameKind: 'number', nameValue: 6, parity: 'even' }, r9), 'Six is even! A pair!', 'oddeven from ev.parity');
eq(I.sayMatch('en', pair('size', card('size', 'big', { kind: 'animal', sprite: 'animal_dog', scale: 1 }), card('size', 'small', { kind: 'animal', sprite: 'animal_dog', scale: 0.6 })), r0),
  'A big dog and a little dog! A pair!', 'en size');
eq(I.sayMatch('vi', { topic: 'size', nameKind: 'animal', nameValue: 'hen' }, r0), 'Con gà mái to và con gà mái nhỏ! Một đôi rồi!', 'vi size');
eq(I.sayMatch('en', pair('letters', card('letter', 'B'), card('letter', 'B')), r0), 'Letter B and letter B! A pair!', 'en letters (old same-letter data still reads well)');
// age 5 letters = capital letter ↔ picture (content.js builds it like initial, keys I:<letter>)
eq(I.t('en', 'p.letters', {}, r0), 'Find the letter and the picture that starts with it!', 'en p.letters: letter ↔ picture');
eq(I.t('vi', 'p.letters', {}, r0), 'Bé ơi, tìm chữ và hình bắt đầu bằng chữ đó nhé!', 'vi p.letters: letter ↔ picture');
for (const lang of I.langs) ok(I.raw(lang, 'p.letters').every(s => /picture|hình/i.test(s) && !/same|giống/i.test(s)), `${lang} p.letters never asks for two same letters`);
eq(I.sayMatch('en', pair('letters', card('letter', 'D'), card('animal', 'dog', { kind: 'animal', value: 'dog', sprite: 'animal_dog' })), r0),
  'Dog starts with the letter D! A pair!', 'en letters match: letter ↔ picture');
eq(I.sayMatch('vi', { topic: 'letters', nameKind: 'letter', nameValue: 'M', nameKindA: 'letter', nameValueA: 'M', faceA: { kind: 'letter', value: 'M', text: 'M' },
  nameKindB: 'animal', nameValueB: 'cat', faceB: { kind: 'animal', value: 'cat', sprite: 'animal_cat' }, animal: 'cat', word: 'mèo' }, r0),
  'Mèo bắt đầu bằng chữ M! Một đôi rồi!', 'vi letters match via World fields');
eq(I.sayFlip('vi', { topic: 'letters', nameKind: 'animal', nameValue: 'cat', face: { kind: 'animal', value: 'cat', sprite: 'animal_cat' } }, r0), 'Mèo!',
  'vi letters picture door says the word with the letter (Mèo, not con mèo)');
eq(I.sayFlip('en', { topic: 'letters', nameKind: 'animal', nameValue: 'rabbit', face: { kind: 'animal', value: 'rabbit', sprite: 'animal_rabbit' } }, r0), 'A rabbit!',
  'en letters picture door: rabbit (R)');
eq(I.sayMatch('vi', { nameKind: 'letter', nameValue: 'Ê' }, r0), 'Chữ Ê và chữ Ê! Một cặp rồi!', 'vi letters');
eq(I.sayMatch('en', pair('lower', card('letter', 'A'), card('letter', 'a')), r0), 'Big letter A and small letter a! A pair!', 'letter A is never "An"');
eq(I.sayMatch('vi', pair('lower', card('letter', 'G'), card('letter', 'g')), r0), 'Chữ G in hoa và chữ g thường! Một cặp rồi!', 'vi lower');
eq(I.speech('vi', 'Chữ G in hoa và chữ g thường! Một cặp rồi!'), 'Chữ gờ in hoa và chữ gờ thường! Một cặp rồi!', 'vi lower speech');
eq(I.sayMatch('en', pair('initial', card('letter', 'D'), card('animal', 'dog', { kind: 'animal', sprite: 'animal_dog' })), r0),
  'Dog starts with the letter D! A pair!', 'en initial');
eq(I.sayMatch('en', pair('initial', card('letter', 'R'), card('word', 'rabbit', { kind: 'animal', sprite: 'animal_rabbit' })), r0),
  'Rabbit starts with the letter R! A pair!', 'en initial rabbit (not "bunny")');
eq(I.sayMatch('vi', pair('initial', card('letter', 'V'), card('word', 'vịt', { kind: 'animal', sprite: 'animal_duck' })), r0),
  'Vịt bắt đầu bằng chữ V! Một đôi rồi!', 'vi initial');
eq(I.sayMatch('vi', pair('initial', card('letter', 'G'), card('word', 'gà', { kind: 'animal', sprite: 'animal_hen' })), r0),
  'Gà bắt đầu bằng chữ G! Một đôi rồi!', 'vi initial gà');
eq(I.sayMatch('en', pair('add', card('sum', '2+3'), card('number', 5)), r0), 'Two plus three is five! A match!', 'en add');
eq(I.sayMatch('vi', pair('sub', card('number', 5), card('diff', '7−2')), r0), 'Bảy trừ hai bằng năm! Đúng rồi!', 'vi sub (answer door first)');
ok(I.raw('en', 'match.any').includes(I.sayMatch('en', {}, r0)), 'empty match → match.any');
ok(I.raw('en', 'match.any').includes(I.sayMatch('en', { topic: 'add', nameKind: 'number', nameValue: 5 }, r0)), 'add without the sum door → match.any');
const viaFields = [
  { cards: [animalCard('bee'), animalCard('bee')] },
  { nameKindA: 'animal', nameValueA: 'bee', nameKindB: 'animal', nameValueB: 'bee' },
  { nameA: { kind: 'animal', value: 'bee' }, nameB: { kind: 'animal', value: 'bee' } },
  { faceA: { kind: 'animal', sprite: 'animal_bee' }, faceB: { kind: 'animal', sprite: 'animal_bee' } },
  { nameA: 'bee', nameB: 'bee' }
];
for (const f of viaFields) eq(I.sayMatch('en', f, r0), 'Two bees! A pair!', 'match door fields ' + Object.keys(f).join(','));

section('sayMismatch: exact lines');
eq(I.sayMismatch('en', { cardA: animalCard('dog'), cardB: animalCard('cat') }, r0), 'A dog and a cat. Let’s look again!', 'en animals');
eq(I.sayMismatch('vi', { cardA: animalCard('dog'), cardB: animalCard('cat') }, r0), 'Con chó và con mèo. Mình xem lại nhé!', 'vi animals');
eq(I.sayMismatch('en', { cardA: thing('red', 'tractor'), cardB: thing('blue', 'kite') }, r0), 'A red tractor and a blue kite. Let’s look again!', 'en colour things');
eq(I.sayMismatch('vi', { cardA: thing('red', 'tractor'), cardB: thing('blue', 'kite') }, r0), 'Chiếc máy cày màu đỏ và con diều màu xanh dương. Mình xem lại nhé!', 'vi colour things');
eq(I.sayMismatch('en', { cardA: thing('orange', 'can'), cardB: thing('yellow', 'can') }, r0), 'An orange watering can and a yellow watering can. Let’s look again!', 'en an orange watering can');
eq(I.sayMismatch('en', { nameKindA: 'color', nameValueA: 'red', nameKindB: 'color', nameValueB: 'blue' }, r0), 'Red and blue. Let’s look again!', 'en plain colours');
eq(I.sayMismatch('en', { cardA: thing('red', 'bucket'), cardB: thing('red', 'kite') }, r0), 'A bucket and a kite. Let’s look again!', 'en same colour: only the things');
eq(I.sayMismatch('vi', { cardA: thing('red', 'bucket'), cardB: thing('red', 'kite') }, r0), 'Cái xô và con diều. Mình xem lại nhé!', 'vi same colour');
eq(I.sayMismatch('en', { cardA: card('number', 3), cardB: card('dots', 5) }, r0), 'Three and five dots. Let’s look again!', 'en count');
eq(I.sayMismatch('vi', { cardA: card('number', 3), cardB: card('dots', 1) }, r0), 'Số ba và một chấm tròn. Mình xem lại nhé!', 'vi count');
eq(I.sayMismatch('en', { topic: 'homes', cardA: animalCard('dog'), cardB: homeCard('nest') }, r0), 'A dog and a nest. Where does the dog live?', 'en homes: animal + other home');
eq(I.sayMismatch('vi', { topic: 'homes', cardA: homeCard('pond'), cardB: animalCard('hen') }, r0), 'Cái ao và con gà mái. Con gà mái sống ở đâu nhỉ?', 'vi homes: home + animal');
eq(I.sayMismatch('en', { topic: 'homes', cardA: animalCard('dog'), cardB: homeCard('nest') }, r9), 'A dog and a nest! Try two more doors!', 'en homes mismatch variant');
eq(I.sayMismatch('en', { topic: 'homes', cardA: homeCard('hive'), cardB: homeCard('web') }, r0), 'A beehive and a web. Let’s look again!', 'en two homes');
eq(I.sayMismatch('en', { cardA: card('shape', 'heart'), cardB: card('shape', 'circle') }, r9), 'A heart and a circle! Try two more doors!', 'en shapes variant');
eq(I.sayMismatch('en', { topic: 'size', cardA: card('animal', 'dog', { kind: 'animal', scale: 1 }), cardB: card('animal', 'cat', { kind: 'animal', scale: 0.6 }) }, r0),
  'A big dog and a little cat. Let’s look again!', 'en size');
eq(I.sayMismatch('en', { cardA: card('letter', 'A'), cardB: card('letter', 'E') }, r0), 'Letter A and letter E. Let’s look again!', 'mismatch letter A');
eq(I.sayMismatch('en', { cardA: thing('red', 'ball'), cardB: thing('red', 'kite') }, r0), 'A ball and a kite. Let’s look again!', 'en ball and kite (REQUIREMENT line)');
eq(I.sayMismatch('vi', { cardA: thing('red', 'boot'), cardB: thing('blue', 'can') }, r0), 'Chiếc ủng màu đỏ và bình tưới màu xanh dương. Mình xem lại nhé!', 'vi farm things');
eq(I.sayMismatch('en', { topic: 'homes', cardA: animalCard('pig'), cardB: homeCard('barn') }, r0), 'A pig and the barn. Where does the pig live?', 'en farm homes mismatch');
eq(I.sayMismatch('vi', { topic: 'homes', cardA: homeCard('mud'), cardB: animalCard('cow') }, r0), 'Vũng bùn và con bò. Con bò sống ở đâu nhỉ?', 'vi farm homes mismatch');
eq(I.sayMismatch('en', { topic: 'homes', cardA: animalCard('hen'), cardB: homeCard('pond') }, r0), 'A hen and the pond. Where does the hen live?', 'en farm homes mismatch (hen)');
eq(I.sayMismatch('en', { topic: 'homes', cardA: homeCard('mud'), cardB: homeCard('kennel') }, r0), 'The mud puddle and a kennel. Let’s look again!', 'en two farm homes (articles)');
eq(I.sayMismatch('en', { cardA: thing('red', 'tractor'), cardB: thing('blue', 'kite') }, r9), 'A red tractor and a blue kite! Try two more doors!', 'en mismatch variant says doors');
eq(I.sayMismatch('vi', { cardA: card('sum', '2+3'), cardB: card('number', 4) }, r0), 'Hai cộng ba và số bốn. Mình xem lại nhé!', 'vi add');
ok(I.raw('en', 'wrong').includes(I.sayMismatch('en', { a: 'c1', b: 'c2', streak: 2 }, r0)), 'mismatch without names → wrong[]');
ok(I.raw('vi', 'wrong').includes(I.sayMismatch('vi', { cardA: animalCard('dog') }, r0)), 'mismatch with one door → wrong[]');
eq(I.cardPhrase('en', thing('orange', 'cup')), 'an orange cup', 'cardPhrase en');
eq(I.cardPhrase('vi', card('dots', 4)), 'bốn chấm tròn', 'cardPhrase vi');
eq(I.cardPhrase('en', homeCard('bowl')), 'a fish bowl', 'cardPhrase home');
eq(I.cardPhrase('vi', homeCard('hutch')), 'chuồng thỏ', 'cardPhrase vi home');
eq(I.cardPhrase('en', homeCard('barn')), 'the barn', 'cardPhrase en the barn');
eq(I.cardPhrase('en', homeCard('mud')), 'the mud puddle', 'cardPhrase en the mud puddle');
eq(I.cardPhrase('vi', homeCard('pond')), 'cái ao', 'cardPhrase vi cái ao');
eq(I.cardPhrase('vi', homeCard('kennel')), 'nhà của cún', 'cardPhrase vi nhà của cún');
eq(I.cardPhrase('en', thing('blue', 'can')), 'a blue watering can', 'cardPhrase en a blue watering can');
eq(I.cardPhrase('en', thing('orange', 'ball')), 'an orange ball', 'cardPhrase en an orange ball');
eq(I.sayCorrect('en', animalCard('dog'), r0), 'A dog!', 'sayCorrect alias → sayFlip');
eq(I.sayWrong('en', { cardA: animalCard('dog'), cardB: animalCard('cat') }, r0), 'A dog and a cat. Let’s look again!', 'sayWrong alias → sayMismatch');

section('sayReward / sayCount');
for (const lang of I.langs) for (const k of ['star', 'light', 'bloom', 'butterfly', 'snowflake', 'zzz', undefined]) {
  const s = I.sayReward(lang, { kind: k });
  ok(clean(s) && positive(s), `${lang} sayReward ${k}: ${s}`);
}
eq(I.sayCount('en', 2, 3), 'Two!', 'en count < need');
eq(I.sayCount('en', 3, 3), 'Three! Three dots!', 'en count done');
eq(I.sayCount('en', 1, 1), 'One! One dot!', 'en count done singular');
eq(I.sayCount('vi', 3, 3), 'Ba! Ba chấm tròn!', 'vi count done');
for (const lang of I.langs) for (let need = 1; need <= 12; need++) for (let n = 1; n <= need; n++) {
  const s = I.sayCount(lang, n, need);
  ok(clean(s) && positive(s), `${lang} sayCount ${n}/${need}: ${s}`);
}

// ------------------------------------------------------------------ synthetic rounds: every topic × values × field shapes
section('say* on many synthetic pair events (both languages)');
function synthPairs() {
  const P = [];   // [topic, cardA, cardB]
  const SH = ['circle', 'square', 'triangle', 'star', 'heart', 'rect'];
  for (const c of COLORS) P.push(['colors', card('color', c, { kind: 'color', value: c, color: c }), card('color', c, { kind: 'color', color: c })]);
  for (const TL of [FARM_THINGS, THINGS]) for (const c of COLORS) for (const o of TL) {
    P.push(['colors', thing(c, o), thing(c, o)]);
    P.push(['colors', thing(c, o), thing(c, TL[(TL.indexOf(o) + 1) % TL.length])]);
  }
  for (const s of SH) for (const c of COLORS.slice(0, 3)) P.push(['shapes', card('shape', s, { kind: 'shape', shape: s, color: c }), card('shape', s, { kind: 'shape', shape: s, color: COLORS[(COLORS.indexOf(c) + 2) % 7] })]);
  for (const [AL, HO] of [[FARM, FARM_HOMES], [ANIMALS, HOME_OF]]) for (const a of AL) {
    P.push(['animals', animalCard(a), animalCard(a)]);
    P.push(['size', card('size', 'big', { kind: 'animal', sprite: 'animal_' + a, scale: 1 }), card('size', 'small', { kind: 'animal', sprite: 'animal_' + a, scale: 0.6 })]);
    P.push(['homes', animalCard(a), homeCard(HO[a])]);
  }
  for (let n = 1; n <= 12; n++) {
    P.push(['count', card('number', n, { kind: 'number', value: n, n }), card('dots', n, { kind: 'dots', n })]);
    P.push(['oddeven', card('parity', n, { kind: 'parity', n, parity: n % 2 ? 'odd' : 'even' }), card('parity', n, { kind: 'parity', n, dots: true, parity: n % 2 ? 'odd' : 'even' })]);
  }
  for (const L of 'ABCDEGHIKLMNOPQRSTUVXYĂÂĐÊÔƠƯ') {
    P.push(['letters', card('letter', L), card('letter', L)]);
    if (L !== 'I') P.push(['lower', card('letter', L), card('letter', L.toLowerCase())]);
  }
  for (const lang of ['en', 'vi']) for (const w of sb.FD.WORDS[lang])
    P.push(['initial', card('letter', w.initial), card('word', w.word, { kind: 'animal', sprite: w.sprite }), lang]);
  for (let a = 0; a <= 10; a++) for (let b = 0; a + b <= 20; b++) P.push(['add', card('sum', a + '+' + b, { kind: 'text', text: a + ' + ' + b }), card('number', a + b, { kind: 'number', n: a + b })]);
  for (let a = 1; a <= 10; a++) for (let b = 0; b <= a; b++) P.push(['sub', card('number', a - b), card('diff', a + '−' + b, { kind: 'text', text: a + ' − ' + b })]);
  return P;
}
const PAIRS = synthPairs();
let synthN = 0;
function shapes(topic, A, B) {     // the same pair as the world may send it
  return [
    { topic, cardA: A, cardB: B, nameKind: A.nameKind, nameValue: A.nameValue, a: 'c1', b: 'c2' },
    { cardA: A, cardB: B },
    { topic, nameKindA: A.nameKind, nameValueA: A.nameValue, faceA: A.face, nameKindB: B.nameKind, nameValueB: B.nameValue, faceB: B.face },
    { topic, nameKind: A.nameKind, nameValue: A.nameValue },
    { topic, nameKind: B.nameKind, nameValue: B.nameValue, face: B.face }
  ];
}
for (const [topic, A, B, onlyLang] of PAIRS) for (const lang of I.langs) {
  if (onlyLang && onlyLang !== lang) continue;
  for (const c of [A, B]) for (let i = 0; i < 2; i++) {
    const s = I.sayFlip(lang, Object.assign({ topic }, c), () => i * 0.7);
    ok(clean(s) && positive(s) && nWords(s) <= 12, `${lang} sayFlip ${topic} ${c.nameKind}:${c.nameValue}: ${s}`);
    ok(!I.raw(lang, 'praise').includes(s), `${lang} sayFlip ${topic} ${c.nameKind}:${c.nameValue} names the door (${s})`);
    synthN++;
  }
  for (const ev of shapes(topic, A, B)) for (let i = 0; i < 2; i++) {
    const s = I.sayMatch(lang, ev, () => i * 0.7);
    ok(clean(s) && positive(s) && nWords(s) <= 14, `${lang} sayMatch ${topic} ${Object.keys(ev).join('+')}: ${s}`);
    synthN++;
  }
  const full = I.sayMatch(lang, shapes(topic, A, B)[0], r0);
  ok(!I.raw(lang, 'match.any').includes(full), `${lang} sayMatch ${topic} ${A.nameValue}/${B.nameValue} is specific: ${full}`);
  if (topic === 'oddeven') ok(full.indexOf(I.name(lang, 'parity', A.face.n % 2 ? 'odd' : 'even')) >= 0, `${lang} oddeven match names the parity: ${full}`);
  if (topic === 'count' || topic === 'oddeven') ok(full.toLowerCase().indexOf(I.name(lang, 'number', A.face.n)) >= 0, `${lang} ${topic} match says the number: ${full}`);
  if (topic === 'homes') ok(HOMEVERB.test(full) && full.toLowerCase().indexOf(I.name(lang, 'animal', A.nameValue).replace(/^con /, '').replace(/^chó$/, 'cún')) >= 0, `${lang} homes match says where it lives: ${full}`);
  const oldThing = A.face && THINGS.includes(A.face.obj) && !FARM_THINGS.includes(A.face.obj);   // older data may say "balloon"
  if (!oldThing) for (const ev of shapes(topic, A, B).slice(0, 1)) { const m = forbidden(I.sayMatch(lang, ev, r0)); ok(!m, `${lang} ${topic} match line has no forbidden word (${m && m[0]})`); }
  if (topic === 'colors' && A.face.obj) ok(full.toLowerCase().indexOf(I.name(lang, 'color', A.face.color)) >= 0, `${lang} colour match names the colour: ${full}`);
}
for (let i = 0; i + 1 < PAIRS.length; i++) {
  const [t1, A] = PAIRS[i], [t2, , B2] = PAIRS[i + 1];
  if (t1 !== t2) continue;
  for (const lang of I.langs) for (let k = 0; k < 3; k++) {
    for (const ev of [{ topic: t1, cardA: A, cardB: B2, streak: k }, { nameKindA: A.nameKind, nameValueA: A.nameValue, faceA: A.face, nameKindB: B2.nameKind, nameValueB: B2.nameValue, faceB: B2.face }]) {
      const s = I.sayMismatch(lang, ev, () => k * 0.4);
      // a Vietnamese "word" here is one syllable (quả bóng bay = 3), so vi gets a few more
      ok(clean(s) && positive(s) && nWords(s) <= (lang === 'vi' ? 18 : 15), `${lang} sayMismatch ${t1} ${A.nameValue}/${B2.nameValue}: ${s}`);
      ok(!I.raw(lang, 'wrong').includes(s), `${lang} sayMismatch ${t1} names both doors: ${s}`);
      synthN++;
    }
  }
}
ok(synthN > 3000, `checked ${synthN} synthetic lines`);

section('garbage events never throw, never print junk');
const JUNK = [undefined, null, 0, 1, '', 'dog', [], {}, { nameKind: 'xyz', nameValue: 'q' }, { nameKind: 'animal' },
  { nameKind: 'number', nameValue: 'abc' }, { nameKind: 'dots', nameValue: -2 }, { nameKind: 'dots', nameValue: 30 },
  { nameValue: {} }, { face: null }, { face: 5 }, { cardA: 5, cardB: 'x' }, { cards: [null, {}] }, { nameA: {}, nameB: [] },
  { nameKind: 'letter', nameValue: 'AB' }, { nameKind: 'sum', nameValue: '2+' }, { nameKind: 'color', nameValue: 'teal' },
  { nameKind: 'color', nameValue: 'red', face: { obj: 'spaceship' } }, { nameKind: 'home', nameValue: 'castle' },
  { topic: 'homes' }, { topic: 'homes', animal: 'unicorn' }, { home: 'nope' }, { nameKind: 'food', nameValue: 'bamboo' }, { topic: 'food' },
  { nameKind: 'shape', nameValue: 'blob', face: { kind: 'shape', color: 'zz' } }, { topic: 'oddeven' }, { topic: 'size', nameKind: 'size', nameValue: 'big' }];
for (const lang of I.langs) for (const ev of JUNK) for (const fn of ['sayFlip', 'sayMatch', 'sayMismatch', 'sayReward', 'sayCorrect', 'sayWrong', 'sayCritter']) {
  let s;
  try { s = I[fn](lang, ev); } catch (e) { s = 'THROW ' + e.message; }
  ok(clean(s) && positive(s), `${lang} ${fn}(${JSON.stringify(ev)}) → ${s}`);
}

// ------------------------------------------------------------------ real rounds from content.js (pair rounds), if available
section('lines for every door and pair content.js makes');
(function () {
  const sc = makeSandbox(); sc.FD = {};
  let C;
  try { C = load(sc, ['rng.js', 'i18n.js', 'content.js']); } catch (e) { console.log('   (content.js not loadable yet: ' + e.message + ')'); return; }
  if (!C.Content || !C.Content.makeRound) { console.log('   (FD.Content.makeRound missing — skipped)'); return; }
  const I2 = C.I18N;
  if (!Array.isArray(C.FARM)) {
    console.log('   (content.js has no FD.FARM yet — content checks skipped until the mechanics engineer lands it)'); return;
  }
  // every word content.js may put on a door must be nameable (farm friends / homes / things + the letter-topic words)
  eq(JSON.stringify(C.FARM), JSON.stringify(FARM), 'content FD.FARM = DESIGN §5');
  if (C.FARM_HOMES) eq(JSON.stringify(C.FARM_HOMES), JSON.stringify(FARM_HOMES), 'content FD.FARM_HOMES = DESIGN §5');
  for (const a of (C.ANIMALS || [])) ok(I2.ANIMALS.includes(a), `content FD.ANIMALS ${a} is nameable`);
  for (const lang of ['en', 'vi']) for (const w of ((C.WORDS || {})[lang] || [])) {
    ok(I2.name(lang, 'word', w.word).length > 0 && I2.words(lang, 'word', w.word).length > 0, `${lang} content word ${w.word} is nameable`);
    ok(!w.animal || I2.ANIMALS.includes(w.animal) || !/^animal_/.test(w.sprite || ''), `${lang} content word ${w.word} (${w.sprite}) has a known animal`);
    ok(!forbidden(w.word), `${lang} content word ${w.word} is not a banned word`);
  }
  const ages = Object.keys(C.AGE_TOPICS || { 3: 1, 4: 1, 5: 1, 6: 1, 7: 1 }).map(Number);
  let rounds = 0, talks = 0, lines = 0;
  for (const lang of ['en', 'vi']) for (const age of ages) for (const topic of (C.AGE_TOPICS[age] || [])) for (let s = 1; s <= 10; s++) {
    let r;
    try { r = C.Content.makeRound(topic, { age, lang, rng: new C.RNG(s * 31 + age), roundIndex: s % 4 }); }
    catch (e) { ok(false, `makeRound ${topic} age ${age} ${lang}: ${e.message}`); continue; }
    if (!r || !Array.isArray(r.cards)) { ok(false, `makeRound ${topic} returns cards[]`); continue; }
    rounds++;
    const txt = I2.t(lang, r.promptKey, r.params || {});
    ok(clean(txt) && txt !== r.promptKey && ![].concat(I2.raw(lang, 'p.any')).includes(txt), `${lang} ${r.promptKey} renders: ${txt}`);
    for (const c of r.cards) {
      ok(I2.NAME_KINDS.includes(c.nameKind), `${lang} door nameKind ${c.nameKind} is a known kind`);
      const s1 = I2.sayFlip(lang, { id: c.id, topic, nameKind: c.nameKind, nameValue: c.nameValue, face: c.face, size: c.size });
      ok(clean(s1) && positive(s1) && !I2.raw(lang, 'praise').includes(s1), `${lang} ${topic} flip ${c.nameKind}:${JSON.stringify(c.nameValue)}: ${s1}`);
      lines++;
    }
    const byKey = {};
    for (const c of r.cards) (byKey[c.key] = byKey[c.key] || []).push(c);
    const keys = Object.keys(byKey);
    for (const k of keys) {
      const [A, B] = byKey[k];
      ok(byKey[k].length === 2, `${topic} key ${k} has exactly two doors`);
      if (!B) continue;
      const info = (r.pairInfo || {})[k] || { nameKind: A.nameKind, nameValue: A.nameValue };
      const ev = { a: A.id, b: B.id, key: k, topic, nameKind: info.nameKind, nameValue: info.nameValue, found: 1, pairs: r.pairs,
        nameKindA: A.nameKind, nameValueA: A.nameValue, faceA: A.face, sizeA: A.size,
        nameKindB: B.nameKind, nameValueB: B.nameValue, faceB: B.face, sizeB: B.size };
      ['parity', 'animal', 'home', 'word', 'text', 'lower'].forEach(x => { if (info[x] !== undefined) ev[x] = info[x]; });
      for (const e2 of [ev, { a: A.id, b: B.id, topic, cardA: A, cardB: B }]) {
        const m = I2.sayMatch(lang, e2);
        ok(clean(m) && positive(m) && !I2.raw(lang, 'match.any').includes(m), `${lang} ${topic} match ${k}: ${m}`);
        if (topic === 'homes') ok(HOMEVERB.test(m), `${lang} homes match says where it lives: ${m}`);
        ok(!forbidden(m), `${lang} ${topic} match line from content.js has no forbidden word: ${m}`);
        lines++;
      }
    }
    for (let i = 0; i + 1 < keys.length; i++) {
      const A = byKey[keys[i]][0], B = byKey[keys[i + 1]][byKey[keys[i + 1]].length - 1];
      const mm = I2.sayMismatch(lang, { a: A.id, b: B.id, streak: 1, topic, nameKindA: A.nameKind, nameValueA: A.nameValue, faceA: A.face, sizeA: A.size,
        nameKindB: B.nameKind, nameValueB: B.nameValue, faceB: B.face, sizeB: B.size });
      ok(clean(mm) && positive(mm) && !I2.raw(lang, 'wrong').includes(mm), `${lang} ${topic} mismatch: ${mm}`);
      lines++;
    }
  }
  if (C.Content.makeTalk) for (const lang of ['en', 'vi']) for (const age of ages) for (const topic of (C.AGE_TOPICS[age] || [])) for (let s = 1; s <= 8; s++) {
    let tk;
    try { tk = C.Content.makeTalk(topic, { age, lang, rng: new C.RNG(s * 17 + age) }); }
    catch (e) { ok(false, `makeTalk ${topic}: ${e.message}`); continue; }
    if (!tk) continue;
    talks++;
    const q = I2.t(lang, tk.promptKey, tk.params || {});
    ok(clean(q) && q !== tk.promptKey, `${lang} ${tk.promptKey} renders: ${q}`);
    for (const c of (tk.choices || [])) {
      ok(I2.words(lang, c.kind, c.value).length > 0, `${lang} words for talk choice ${c.kind}:${c.value}`);
      const tw = I2.talkWrong(lang, c.kind, c.value);
      ok(clean(tw) && positive(tw), `${lang} talkWrong ${c.kind}:${c.value}: ${tw}`);
    }
    const ans = (tk.choices || []).find(c => c.id === tk.answerId);
    if (ans) {
      const said = I2.name(lang, ans.kind, ans.value);
      eq(V.match([said], tk.choices.map(c => ({ id: c.id, words: I2.words(lang, c.kind, c.value) }))), tk.answerId, `${lang} ${topic} talk: saying "${said}" picks the answer`);
    }
  }
  ok(rounds > 50, `enumerated ${rounds} pair rounds (${lines} lines), ${talks} talks from content.js`);
  // the farm content lists (mechanics engineer, DESIGN §5; FD.SEA / FD.ARCTIC = aliases of FD.FARM) — checked when content.js has them
  if (Array.isArray(C.SEA)) {
    eq(JSON.stringify(C.SEA), JSON.stringify(FARM), 'content FD.SEA (= FD.FARM) = DESIGN §5');
    for (const a of C.SEA) for (const lang of ['en', 'vi']) {
      ok(I2.name(lang, 'animal', a) !== a || lang === 'en', `${lang} name for content farm friend ${a}`);
      ok(I2.words(lang, 'animal', a).length >= 4, `${lang} words for content farm friend ${a}`);
    }
  }
  const CH = C.FARM_HOMES || C.SEA_HOMES;
  if (CH && typeof CH === 'object') {
    for (const a of Object.keys(CH)) {
      eq(CH[a], FARM_HOMES[a], `content FD.FARM_HOMES ${a}`);
      for (const lang of ['en', 'vi']) {
        ok(I2.name(lang, 'home', CH[a]) !== CH[a] || lang === 'en', `${lang} name for content farm home ${CH[a]}`);
        const m = I2.sayMatch(lang, { topic: 'homes', animal: a, home: CH[a] });
        ok(HOMEVERB.test(m), `${lang} content farm home line: ${m}`);
      }
    }
  }
  if (Array.isArray(C.THINGS)) for (const t of C.THINGS) for (const lang of ['en', 'vi'])
    ok(I2.THINGS.includes(t) && I2.words(lang, 'thing', t).length >= 4, `${lang} name + words for content colour thing ${t}`);
})();

section('talkWrong');
eq(I.talkWrong('en', 'animal', 'dog'), 'It is the dog! Good try!', 'en talkWrong animal');
eq(I.talkWrong('vi', 'animal', 'cat'), 'Là con mèo đó! Bé cố gắng lắm!', 'vi talkWrong animal');
eq(I.talkWrong('en', 'home', 'kennel'), 'The dog sleeps in the kennel! Good try!', 'en talkWrong home');
eq(I.talkWrong('vi', 'home', 'nest'), 'Chim sống trong tổ đó! Bé cố gắng lắm!', 'vi talkWrong nest (the bird)');
eq(I.talkWrong('vi', 'home', 'web'), 'Nhện sống trên mạng nhện đó! Bé cố gắng lắm!', 'vi talkWrong web');
eq(I.talkWrong('en', 'home', 'barn'), 'The cow lives in the barn! Good try!', 'en talkWrong barn');
eq(I.talkWrong('vi', 'home', 'barn'), 'Bò sống trong chuồng bò đó! Bé cố gắng lắm!', 'vi talkWrong chuồng bò');
eq(I.talkWrong('en', 'home', 'mud'), 'The pig loves the mud puddle! Good try!', 'en talkWrong mud');
eq(I.talkWrong('vi', 'home', 'coop'), 'Gà mái sống trong chuồng gà đó! Bé cố gắng lắm!', 'vi talkWrong chuồng gà');
eq(I.talkWrong('vi', 'home', 'pond'), 'Vịt bơi dưới ao đó! Bé cố gắng lắm!', 'vi talkWrong ao (the duck)');
eq(I.talkWrong('en', 'animal', 'cow'), 'It is the cow! Good try!', 'en talkWrong cow');
eq(I.talkWrong('vi', 'animal', 'pig'), 'Là con heo đó! Bé cố gắng lắm!', 'vi talkWrong con heo');
for (const lang of I.langs) for (const [kind, list] of [['animal', FARM], ['home', FARM_HOME_LIST], ['thing', FARM_THINGS]]) for (const v of list) {
  const s = I.talkWrong(lang, kind, v);
  ok(clean(s) && positive(s) && !forbidden(s), `${lang} talkWrong ${kind} ${v}: ${s}`);
}
eq(I.talkWrong('en', 'shape', 'circle'), 'It is a circle! Good try!', 'en talkWrong shape');
eq(I.talkWrong('vi', { kind: 'color', value: 'blue' }), 'Là màu xanh dương đó! Bé cố gắng lắm!', 'vi talkWrong colour');
eq(I.talkWrong('en', 'number', 4), 'It is four! Good try!', 'en talkWrong number');
eq(I.talkWrong('vi', 'dots', 4), 'Là số bốn đó! Bé cố gắng lắm!', 'vi talkWrong dots');
eq(I.talkWrong('en', 'letter', 'B'), 'It is the letter B! Good try!', 'en talkWrong letter');
eq(I.talkWrong('vi', 'size', 'small'), 'Bạn này nhỏ đó! Bé cố gắng lắm!', 'vi talkWrong size');
eq(I.talkWrong('en', 'parity', 'even'), 'It is even! Good try!', 'en talkWrong parity');
eq(I.talkWrong('vi', 'parity', 'odd'), 'Là số lẻ đó! Bé cố gắng lắm!', 'vi talkWrong parity');
for (const lang of I.langs) for (const kind of Object.keys(VALUES)) for (const v of VALUES[kind].slice(0, 12)) {
  const s = I.talkWrong(lang, kind, v);
  ok(clean(s) && positive(s), `${lang} talkWrong ${kind} ${JSON.stringify(v)}: ${s}`);
}
ok(clean(I.talkWrong('en')) && clean(I.talkWrong('vi', {})) && clean(I.talkWrong('en', 'home', 'castle')), 'talkWrong without a (known) value');

section('speech text: letters, maths, dashes; the helper "Toto" is spoken as is in both languages');
eq(I.speech('en', 'Find the letter B!'), 'Find the letter bee!', 'en letter speech');
eq(I.speech('vi', '2+3'), '2 cộng 3', 'vi math speech');
eq(I.speech('en', '7 − 2'), '7 minus 2', 'en math speech');
eq(I.speech('en', 'Two red tractors — a pair!'), 'Two red tractors, a pair!', 'dash → comma pause');
eq(I.speech('vi', 'Hai chiếc máy cày màu đỏ — một đôi!'), 'Hai chiếc máy cày màu đỏ, một đôi!', 'vi dash → comma pause');
eq(V.spoken('vi', 'Chào bé! Mình là voi Toto.'), 'Chào bé! Mình là voi Toto.', 'vi spoken: "Toto" is sent as is (no respelling)');
eq(V.spoken('vi', 'Toto gợi ý nè: chữ B!'), 'Toto gợi ý nè: chữ bờ!', 'vi spoken: name kept + phonics');
eq(V.spoken('vi', 'Bao nhiêu chấm tròn?'), 'Bao nhiêu chấm tròn?', 'vi "Bao nhiêu" (how many) is left alone');
eq(V.spoken('en', 'Hi! I am Toto.'), 'Hi! I am Toto.', 'en spoken keeps Toto');
eq(V.spoken('en', 'Toto’s voice'), 'Toto’s voice', 'en possessive untouched');
eq(V.spoken('vi', I.t('vi', 'ui.welcome', { child: 'Mai' })), 'Chào bé Mai! Mình là voi Toto. Mình cùng tìm đôi cánh cửa nhé!', 'vi welcome as spoken');
eq(V.spoken('en', 'Clack clack! Here comes the stork!'), 'Clack clack! Here comes the stork!', 'en stork line spoken as is');
eq(V.spoken('vi', 'Ụt ịt! Chú heo con!'), 'Ụt ịt! Chú heo con!', 'vi piglet line spoken as is');
eq(V.spoken('en', 'Pa-oo! Spin, spin, spin!'), 'Pa oo! Spin, spin, spin!', 'en Pa-oo spoken without the hyphen');
let binLines = 0;
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  if (s.indexOf('Toto') < 0) continue;
  binLines++;
  const sp = V.spoken(lang, s);
  ok(sp.indexOf('Toto') >= 0 && !/Su Ri|Ki Ki|Pô|Suri/.test(sp), `${lang} ${k} spoken keeps "Toto": ${sp}`);
}
ok(binLines >= 16, 'many lines name Toto (' + binLines + ')');
ok(!/Su Ri|Lô Lô|Pô Pô|Ki Ki/.test(fs.readFileSync(path.join(JS, 'voice.js'), 'utf8')), 'voice.js has no "Su Ri" / "Lô Lô" / "Pô Pô" / "Ki Ki" respelling left');

// ------------------------------------------------------------------ matcher
section('matcher');
function ch(lang, kind, values) { return values.map(v => ({ id: String(v), words: I.words(lang, kind, v) })); }
const colEn = ch('en', 'color', ['red', 'blue', 'green', 'pink']);
const colVi = ch('vi', 'color', ['red', 'blue', 'green', 'pink']);
eq(V.match(['red'], colEn), 'red', '"red"');
eq(V.match(["it's blue"], colEn), 'blue', '"it\'s blue"');
eq(V.match(['greene'], colEn), 'green', 'fuzzy "greene"');
eq(V.match(['màu đỏ'], colVi), 'red', '"màu đỏ"');
eq(V.match(['mau do'], colVi), 'red', '"mau do"');
eq(V.match(['mau hong'], colVi), 'pink', '"mau hong"');
eq(V.match(['xanh'], colVi), null, '"xanh" alone is ambiguous');
eq(V.match(['banana', 'hello'], colEn), null, 'unrelated words → null');
eq(V.match('blue', colEn), 'blue', 'accepts a single string');
eq(V.match(['chiếc máy cày màu đỏ'], colVi), 'red', 'vi "chiếc máy cày màu đỏ" → red');
eq(V.match(['a red tractor'], colEn), 'red', 'en "a red tractor" → red');
const numVi = ch('vi', 'number', [3, 5, 12]);
const numEn = ch('en', 'number', [3, 5, 12]);
eq(V.match(['ba'], numVi), '3', '"ba" → 3');
eq(V.match(['three'], numEn), '3', '"three" → 3');
eq(V.match(['mười hai'], numVi), '12', '"mười hai" → 12');
eq(V.match(['muoi hai'], numVi), '12', '"muoi hai" → 12');
eq(V.match(['I think five'], numEn), '5', '"I think five"');
eq(V.match(['to'], ch('en', 'number', [2, 4])), '2', 'solo "to" → 2');
eq(V.match(['không biết'], ch('vi', 'number', [0, 1])), null, '"không biết" is not 0');
const dotsEn = ch('en', 'dots', [2, 3, 4]), dotsVi = ch('vi', 'dots', [2, 3, 4]);
eq(V.match(['three dots'], dotsEn), '3', 'en "three dots"');
eq(V.match(['four'], dotsEn), '4', 'en dots "four"');
eq(V.match(['ba chấm tròn'], dotsVi), '3', 'vi "ba chấm tròn"');
eq(V.match(['hai'], dotsVi), '2', 'vi dots "hai"');
for (let n = 0; n <= 20; n++) {
  const set = ch('en', 'number', [n, (n + 1) % 21, (n + 2) % 21]), setV = ch('vi', 'number', [n, (n + 1) % 21, (n + 2) % 21]);
  eq(V.match([I.name('en', 'number', n)], set), String(n), `en number word ${n}`);
  eq(V.match([String(n)], set), String(n), `en digit ${n}`);
  if (n > 0) eq(V.match([I.name('vi', 'number', n)], setV), String(n), `vi number word ${n}`);
  if (n > 0) eq(V.match([I.stripMarks(I.name('vi', 'number', n))], setV), String(n), `vi number no diacritics ${n}`);
}
// animals, homes, things: every one distinguishable by its own name (EN + VI, with/without diacritics, classifiers)
// (each content set separately: a round only ever offers farm friends OR the older land set, never both)
for (const [kind, list] of [['animal', FARM], ['home', FARM_HOME_LIST], ['thing', FARM_THINGS], ['animal', ANIMALS], ['home', HOMES], ['thing', THINGS]]) {
  const en = ch('en', kind, list), vi = ch('vi', kind, list);
  for (const a of list) {
    const ne = I.name('en', kind, a), nv = I.name('vi', kind, a);
    eq(V.match([ne], en), a, `en ${kind} "${ne}" → ${a}`);
    eq(V.match(['the ' + ne + '!'], en), a, `en ${kind} "the ${ne}!" → ${a}`);
    eq(V.match([nv], vi), a, `vi ${kind} "${nv}" → ${a}`);
    eq(V.match([I.stripMarks(nv).toLowerCase()], vi), a, `vi ${kind} no-diacritics "${I.stripMarks(nv)}" → ${a}`);
    eq(V.match(['là ' + nv + ' đó'], vi), a, `vi ${kind} "là ${nv} đó" → ${a}`);
    if (kind === 'animal' || kind === 'thing' || kind === 'home') { const bare = nv.replace(/^(con|quả|bông|cái|chiếc|bình) /, ''); if (bare !== 'tưới') eq(V.match([bare], vi), a, `vi bare "${bare}" → ${a}`); }
    for (const w of I.words('vi', kind, a)) eq(V.match([w], vi), a, `vi ${kind} accepted form "${w}" → ${a}`);
    for (const w of I.words('en', kind, a)) eq(V.match([w], en), a, `en ${kind} accepted form "${w}" → ${a}`);
  }
}
const animEn = ch('en', 'animal', ANIMALS), animVi = ch('vi', 'animal', ANIMALS);
const homeEn = ch('en', 'home', HOMES), homeVi = ch('vi', 'home', HOMES);
const thingVi = ch('vi', 'thing', THINGS);
for (const [said, want] of [['cún', 'dog'], ['con cun', 'dog'], ['mèo con', 'cat'], ['chim sẻ', 'bird'], ['cá vàng', 'fish'],
  ['ong mật', 'bee'], ['thỏ', 'rabbit'], ['vit', 'duck'], ['gà mái', 'hen'], ['nhen', 'spider']])
  eq(V.match([said], animVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['puppy', 'dog'], ['kitty', 'cat'], ['bunny rabbit', 'rabbit'], ['chicken', 'hen'], ['duckling', 'duck'], ['a goldfish', 'fish']])
  eq(V.match([said], animEn), want, `en "${said}" → ${want}`);
for (const [said, want] of [['dog house', 'kennel'], ['spider web', 'web'], ['chicken coop', 'coop'], ['beehive', 'hive'], ['fish tank', 'bowl'], ['bird nest', 'nest']])
  eq(V.match([said], homeEn), want, `en "${said}" → ${want}`);
for (const [said, want] of [['tổ ong', 'hive'], ['to chim', 'nest'], ['hồ cá', 'bowl'], ['ao', 'pond'], ['chuong ga', 'coop'], ['chuồng thỏ', 'hutch'], ['nhà cún', 'kennel']])
  eq(V.match([said], homeVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['ô dù', 'umbrella'], ['cái ly', 'cup'], ['thuyền buồm', 'boat'], ['coc', 'cup'], ['cái dù', 'umbrella']])
  eq(V.match([said], thingVi), want, `vi "${said}" → ${want}`);
const jAnimEn = ch('en', 'animal', FARM), jAnimVi = ch('vi', 'animal', FARM), jHomeEn = ch('en', 'home', FARM_HOME_LIST),
  jHomeVi = ch('vi', 'home', FARM_HOME_LIST), jThingEn = ch('en', 'thing', FARM_THINGS), jThingVi = ch('vi', 'thing', FARM_THINGS);
for (const [said, want] of [['bò', 'cow'], ['con bò', 'cow'], ['bo', 'cow'], ['heo', 'pig'], ['con heo', 'pig'], ['lợn', 'pig'], ['con lợn', 'pig'],
  ['lon', 'pig'], ['gà', 'hen'], ['gà mái', 'hen'], ['con ga mai', 'hen'], ['vịt', 'duck'], ['chó', 'dog'], ['cún', 'dog'], ['con cún', 'dog'], ['thỏ', 'rabbit']])
  eq(V.match([said], jAnimVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['a cow', 'cow'], ['moo cow', 'cow'], ['a pig', 'pig'], ['piggy', 'pig'], ['chicken', 'hen'], ['the duck', 'duck'],
  ['puppy', 'dog'], ['bunny', 'rabbit'], ['a rabbit', 'rabbit']])
  eq(V.match([said], jAnimEn), want, `en "${said}" → ${want}`);
for (const [said, want] of [['the barn', 'barn'], ['barn', 'barn'], ['shed', 'barn'], ['cow shed', 'barn'], ['mud', 'mud'], ['the mud puddle', 'mud'],
  ['puddle', 'mud'], ['hen house', 'coop'], ['coop', 'coop'], ['chicken coop', 'coop'], ['pond', 'pond'], ['duck pond', 'pond'], ['dog house', 'kennel'],
  ['kennel', 'kennel'], ['hutch', 'hutch'], ['bunny house', 'hutch']])
  eq(V.match([said], jHomeEn), want, `en "${said}" → ${want}`);
for (const [said, want] of [['chuồng bò', 'barn'], ['chuong bo', 'barn'], ['vũng bùn', 'mud'], ['bùn', 'mud'], ['vung bun', 'mud'], ['chuồng gà', 'coop'],
  ['chuong ga', 'coop'], ['ao', 'pond'], ['cái ao', 'pond'], ['nhà của cún', 'kennel'], ['nhà cún', 'kennel'], ['nha cho', 'kennel'], ['chuồng thỏ', 'hutch'],
  ['chuong tho', 'hutch']])
  eq(V.match([said], jHomeVi), want, `vi "${said}" → ${want}`);
eq(V.match(['chuồng'], jHomeVi), null, 'vi "chuồng" alone is ambiguous among the farm homes (chuồng bò / chuồng gà / chuồng thỏ)');
for (const [said, want] of [['tractors', 'tractor'], ['a tractor', 'tractor'], ['pail', 'bucket'], ['bucket', 'bucket'], ['watering can', 'can'], ['can', 'can'],
  ['wellies', 'boot'], ['rain boots', 'boot'], ['beach ball', 'ball'], ['a kite', 'kite']])
  eq(V.match([said], jThingEn), want, `en "${said}" → ${want}`);
for (const [said, want] of [['máy cày', 'tractor'], ['may cay', 'tractor'], ['xô', 'bucket'], ['cái xô', 'bucket'], ['bình tưới', 'can'], ['binh tuoi', 'can'],
  ['quả banh', 'ball'], ['bóng', 'ball'], ['ủng', 'boot'], ['đôi ủng', 'boot'], ['diều', 'kite']])
  eq(V.match([said], jThingVi), want, `vi "${said}" → ${want}`);
eq(V.match(['bò sống trong chuồng bò'], jHomeVi), 'barn', 'vi full sentence → the home said in it');
eq(V.match(['heo thích lăn trong vũng bùn'], jHomeVi), 'mud', 'vi full sentence (mud)');
eq(V.match(['the cow lives in the barn'], jHomeEn), 'barn', 'en full sentence (barn)');
eq(V.match(['the pig loves the mud puddle'], jHomeEn), 'mud', 'en full sentence (mud)');
eq(V.match(['tổ'], homeVi), null, 'vi "tổ" alone is ambiguous (tổ chim / tổ ong)');
eq(V.match(['chuồng'], homeVi), null, 'vi "chuồng" alone is ambiguous');
eq(V.match(['xanhla'], ch('vi', 'color', ['red', 'green', 'blue'])), 'green', 'vi joined "xanhla" → green');
eq(V.match(['con'], animVi), null, 'vi "con" alone matches nothing');
eq(V.match(['hello'], animEn), null, 'en unrelated → null');
const parVi = ch('vi', 'parity', ['odd', 'even']);
eq(V.match(['số chẵn'], parVi), 'even', '"số chẵn" → even');
eq(V.match(['chan'], parVi), 'even', '"chan" → even');
const letEn = ch('en', 'letter', ['A', 'B', 'C']);
eq(V.match(["it's a B"], letEn), 'B', '"it\'s a B" → B');
eq(V.match(['bee'], letEn), 'B', '"bee" → B');
const letVi = ch('vi', 'letter', ['B', 'C', 'T']);
eq(V.match(['bờ'], letVi), 'B', '"bờ" → B');
eq(V.match(['chữ tờ'], letVi), 'T', '"chữ tờ" → T');
eq(V.match(['ê'], ch('vi', 'letter', ['E', 'Ê'])), 'Ê', '"ê" → Ê (diacritics first)');
eq(V.match(['nhỏ xíu'], ch('vi', 'size', ['big', 'small'])), 'small', 'vi small');
eq(V.match(['little'], ch('en', 'size', ['big', 'small'])), 'small', 'en little → small');
eq(V.match(['hình tam giác'], ch('vi', 'shape', ['circle', 'triangle', 'star'])), 'triangle', 'vi triangle');
eq(V.match(['hinh ngoi sao'], ch('vi', 'shape', ['circle', 'heart', 'star'])), 'star', 'vi star no diacritics');
eq(V.match(['two plus three'], ch('en', 'sum', ['2+3', '1+1'])), '2+3', 'en sum spoken');
eq(V.match(['dog'], [{ id: 'd', kind: 'animal', value: 'dog' }, { id: 'c', kind: 'animal', value: 'cat' }], 'en'), 'd', '{id,kind,value} choices');
eq(V.match(['con mèo'], [{ id: 'd', kind: 'animal', value: 'dog' }, { id: 'c', kind: 'animal', value: 'cat' }], 'vi'), 'c', '{id,kind,value} vi');
eq(V.match(['tổ chim'], [{ id: 'n', kind: 'home', value: 'nest' }, { id: 'h', kind: 'home', value: 'hive' }], 'vi'), 'n', '{id,kind,value} homes vi');
eq(V.match(['red'], []), null, 'no choices → null');
eq(V.match([null, undefined], colEn), null, 'garbage transcripts → null');

section('input: tap-to-open, (x, y, ev) in logical px, one pointer');
ok(/tap-to-open/.test(fs.readFileSync(path.join(JS, 'input.js'), 'utf8')), 'input.js describes tap-to-open (the doors start swinging on touch-down)');
(function () {
  function El(tag, cls) { this.nodeType = 1; this.tag = tag; this.cls = cls || ''; this.parentElement = null; this.style = {}; this.h = {}; }
  El.prototype.matches = function (sel) {
    return sel.split(',').map(x => x.trim()).some(x => x === this.tag || (x[0] === '.' && this.cls.split(' ').includes(x.slice(1))) ||
      (x[0] === '#' && this.id === x.slice(1)));
  };
  El.prototype.addEventListener = function (t, fn) { (this.h[t] = this.h[t] || []).push(fn); };
  El.prototype.removeEventListener = function (t, fn) { this.h[t] = (this.h[t] || []).filter(f => f !== fn); };
  El.prototype.setPointerCapture = function () {}; El.prototype.releasePointerCapture = function () {};
  El.prototype.emit = function (t, e) { (this.h[t] || []).slice().forEach(f => f(e)); };
  const canvas = new El('canvas');
  const btn = new El('button');
  const sb4 = makeSandbox({ PointerEvent: function () {}, addEventListener() {}, removeEventListener() {} });
  sb4.FD = {};
  const IN = load(sb4, ['input.js']).Input;
  const calls = [];
  let downSync = false;
  const detach = IN.attach(canvas, {
    toLogical: (cx, cy) => ({ x: cx / 2, y: cy / 2 }),
    down: function (x, y, ev) { calls.push(['down', x, y, typeof ev]); },
    move: function (x, y) { calls.push(['move', x, y]); },
    up: function (x, y) { calls.push(['up', x, y]); },
    cancel: function () { calls.push(['cancel']); }
  });
  ok(canvas.style.touchAction === 'none', 'canvas touch-action none (no browser gestures, no delay)');
  const pe = (id, x, y, extra) => Object.assign({ pointerId: id, clientX: x, clientY: y, target: canvas, pointerType: 'touch',
    isPrimary: true, button: 0, cancelable: true, preventDefault() { this.prevented = true; } }, extra || {});
  const e1 = pe(1, 100, 60);
  canvas.emit('pointerdown', e1);
  downSync = calls.length === 1 && calls[0][0] === 'down';
  ok(downSync, 'down fires synchronously inside pointerdown (the doors start opening at once)');
  ok(e1.prevented, 'pointerdown preventDefault (no emulated mouse / click delay)');
  canvas.emit('pointerdown', pe(2, 300, 300, { isPrimary: false }));   // a second finger is ignored
  canvas.emit('pointermove', pe(2, 310, 300));
  canvas.emit('pointerup', pe(2, 310, 300));
  canvas.emit('pointermove', pe(1, 140, 60));
  canvas.emit('pointerup', pe(1, 150, 64));
  eq(JSON.stringify(calls), JSON.stringify([['down', 50, 30, 'object'], ['move', 70, 30], ['up', 75, 32]]),
    'one pointer, numbers in logical px, extra finger ignored');
  calls.length = 0;
  // two fingers, the first lifts, then the (still held) second one taps again → only new primary pointers count
  canvas.emit('pointerdown', pe(10, 20, 20));
  canvas.emit('pointerdown', pe(11, 40, 40, { isPrimary: false }));
  canvas.emit('pointerup', pe(10, 20, 20));
  canvas.emit('pointermove', pe(11, 44, 40, { isPrimary: false }));
  eq(JSON.stringify(calls), JSON.stringify([['down', 10, 10, 'object'], ['up', 10, 10]]), 'second finger never becomes active');
  calls.length = 0;
  // quick taps in a row each fire down at once
  for (let i = 0; i < 3; i++) { canvas.emit('pointerdown', pe(20 + i, 10 * i, 10)); canvas.emit('pointerup', pe(20 + i, 10 * i, 10)); }
  eq(calls.filter(c => c[0] === 'down').length, 3, 'three quick taps → three downs');
  calls.length = 0;
  // a lost pointerup (iOS system gesture) must not block the next tap forever
  canvas.emit('pointerdown', pe(30, 10, 10));
  canvas.emit('pointerdown', pe(31, 30, 30));          // new PRIMARY touch: the old one is gone
  eq(JSON.stringify(calls), JSON.stringify([['down', 5, 5, 'object'], ['cancel'], ['down', 15, 15, 'object']]), 'stuck pointer recovers');
  canvas.emit('pointerup', pe(31, 30, 30));
  calls.length = 0;
  canvas.emit('pointerdown', pe(3, 10, 10));
  canvas.emit('pointercancel', pe(3, 10, 10));
  eq(JSON.stringify(calls), JSON.stringify([['down', 5, 5, 'object'], ['cancel']]), 'pointercancel → cancel()');
  calls.length = 0;
  canvas.emit('pointerdown', pe(4, 10, 10, { target: btn }));
  eq(calls.length, 0, 'button targets are ignored');
  const hud = new El('div'); hud.id = 'hud'; const inner = new El('span'); inner.parentElement = hud;
  canvas.emit('pointerdown', pe(5, 10, 10, { target: inner }));
  eq(calls.length, 0, 'children of #hud are ignored');
  canvas.emit('pointerdown', pe(6, 10, 10, { pointerType: 'mouse', button: 2 }));
  eq(calls.length, 0, 'right mouse button ignored');
  canvas.emit('pointerdown', pe(9, 10, 10, { pointerType: 'mouse' }));
  canvas.emit('pointerup', pe(9, 10, 10, { pointerType: 'mouse' }));
  eq(calls.length, 2, 'left mouse click works');
  calls.length = 0;
  detach();
  canvas.emit('pointerdown', pe(7, 10, 10));
  eq(calls.length, 0, 'detach removes listeners');
  const calls2 = [];
  IN.attach(canvas, { toLogical: () => ({ x: NaN, y: 1 }), down: (x, y) => calls2.push([x, y]), cancel: () => calls2.push('c') });
  canvas.emit('pointerdown', pe(8, 10, 10));
  eq(calls2.length, 0, 'non-finite points are dropped');
  // a handler that throws must not break input
  const c3 = new El('canvas'); let n3 = 0;
  IN.attach(c3, { down: () => { n3++; throw new Error('boom'); } });
  const oldErr = sb4.console; sb4.console = { error() {} };
  c3.emit('pointerdown', pe(1, 1, 1)); c3.emit('pointerup', pe(1, 1, 1)); c3.emit('pointerdown', pe(2, 1, 1));
  sb4.console = oldErr;
  eq(n3, 2, 'a throwing handler does not stop later taps');

  // the world hit-tests with the exact touch point, not a snapped / rounded one
  const fc = new El('canvas'), fcalls = [];
  IN.attach(fc, { toLogical: (cx, cy) => ({ x: cx * 0.5 + 0.125, y: cy * 0.5 - 0.25 }), down: (x, y) => fcalls.push([x, y]) });
  for (const [cx, cy] of [[246.74, 91.3], [0.5, 1999.9], [801, 3]]) {
    fc.emit('pointerdown', pe(40, cx, cy)); fc.emit('pointerup', pe(40, cx, cy));
  }
  eq(JSON.stringify(fcalls), JSON.stringify([[246.74 * 0.5 + 0.125, 91.3 * 0.5 - 0.25], [0.5 * 0.5 + 0.125, 1999.9 * 0.5 - 0.25],
    [801 * 0.5 + 0.125, 3 * 0.5 - 0.25]]), 'down(x, y) gets the touch point exactly as toLogical returned it (no rounding / snapping)');

  // touch fallback (no PointerEvent)
  const sb5 = makeSandbox({ addEventListener() {}, removeEventListener() {} });
  sb5.FD = {};
  const IN5 = load(sb5, ['input.js']).Input;
  const tc = new El('canvas'), tcalls = [];
  IN5.attach(tc, { down: (x, y) => tcalls.push(['down', x, y]), up: (x, y) => tcalls.push(['up', x, y]), cancel: () => tcalls.push(['cancel']) });
  const te = (ids, changed) => ({ target: tc, cancelable: true, preventDefault() {},
    touches: ids.map(i => ({ identifier: i, clientX: i * 10, clientY: i * 10 })),
    changedTouches: changed.map(i => ({ identifier: i, clientX: i * 10, clientY: i * 10 })) });
  tc.emit('touchstart', te([1], [1]));
  tc.emit('touchstart', te([1, 2], [2]));
  tc.emit('touchend', te([1], [2]));
  tc.emit('touchend', te([], [1]));
  eq(JSON.stringify(tcalls), JSON.stringify([['down', 10, 10], ['up', 10, 10]]), 'touch fallback: one finger only');
})();

(function () {
  section('holdButton (parent gate)');
  function El() { this.h = {}; this.style = {}; }
  El.prototype.addEventListener = function (t, fn) { (this.h[t] = this.h[t] || []).push(fn); };
  El.prototype.removeEventListener = function (t, fn) { this.h[t] = (this.h[t] || []).filter(f => f !== fn); };
  El.prototype.setPointerCapture = function () {};
  El.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: 50, bottom: 50 }; };
  El.prototype.emit = function (t, e) { (this.h[t] || []).slice().forEach(f => f(e)); };
  const sb6 = makeSandbox({ PointerEvent: function () {}, addEventListener() {}, removeEventListener() {} });
  sb6.FD = {};
  const IN = load(sb6, ['input.js']).Input;
  const el = new El(); let done = 0;
  IN.holdButton(el, 60, () => done++);
  const pe = (id) => ({ pointerId: id, pointerType: 'touch', button: 0, clientX: 10, clientY: 10, cancelable: true, preventDefault() {} });
  el.emit('pointerdown', pe(1));
  el.emit('pointerup', pe(1));
  asyncTests.push(new Promise(r => setTimeout(r, 120)).then(() => {
    eq(done, 0, 'a quick tap on the gear does nothing');
    el.emit('pointerdown', pe(2));
    return new Promise(r => setTimeout(r, 160)).then(() => eq(done, 1, 'holding the gear opens settings'));
  }));
})();

// ------------------------------------------------------------------ voice no-op
section('voice without speechSynthesis');
V.init({ lang: 'en' });
V.unlock();
ok(!V.isSupported(), 'not supported in node');
ok(!V.canListen(), 'canListen false without SpeechRecognition');
ok(!V.hasVoice('vi'), 'hasVoice false');
eq(V.voiceName(), '', 'voiceName empty');
const p = V.say('Hello there');
ok(p && typeof p.then === 'function', 'say returns a promise');
const pk = V.sayKey('ui.play');
eq(pk.text, 'Play', 'sayKey exposes text');
ok(V.log.some(e => e.text === 'Hello there' && e.lang === 'en' && typeof e.t === 'number'), 'logged even when unavailable');
ok(sb.FD.debug.voiceLog.some(e => e.text === 'Hello there'), 'mirrored into FD.debug.voiceLog');
V.stop(); V.setEnabled(false); V.setEnabled(true); V.setLang('vi');
ok(!V.isSpeaking(), 'not speaking');
asyncTests.push(p.then(r => ok(r && r.spoken === false, 'say resolves spoken:false')));
asyncTests.push(V.listen({ lang: 'en', choices: colEn }).then(r => {
  ok(r && r.id === null && r.reason === 'unsupported', 'listen resolves unsupported');
}));
ok(typeof FD.Input.attach === 'function' && typeof FD.Input.kidProof === 'function' && typeof FD.Input.holdButton === 'function',
  'input.js exports');

// ------------------------------------------------------------------ voice with a fake synth + recognizer
section('voice with fake speechSynthesis / SpeechRecognition');
function fakeSynthEnv(opts) {
  opts = opts || {};
  const spoken = [];
  const fakeVoices = [
    { name: 'Fred', lang: 'en-US', localService: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Samantha', lang: 'en-US', localService: true, default: true },
    { name: 'Linh', lang: 'vi-VN', localService: true },
    { name: 'Thomas', lang: 'fr-FR', localService: true }
  ];
  const synth = {
    speaking: false, paused: false, onvoiceschanged: null, refuse: 0,
    getVoices() { return fakeVoices; },
    speak(u) {
      spoken.push(u);
      if (this.refuse > 0 && u.text !== ' ') { this.refuse--; setTimeout(() => { u._ended = true; u.onerror && u.onerror({ error: 'not-allowed' }); }, 1); return; }
      this.speaking = true; setTimeout(() => { u.onstart && u.onstart(); }, 1);
    },
    cancel() { const c = spoken.filter(u => !u._ended); c.forEach(u => { u._ended = true; u.onerror && u.onerror({ error: 'interrupted' }); }); this.speaking = false; },
    pause() {}, resume() {}
  };
  function Utt(text) { this.text = text; }
  const env = { spoken, synth };
  function Rec() { env.rec = this; this.started = false; }
  Rec.prototype.start = function () { this.started = true; };
  Rec.prototype.abort = function () { this.aborted = true; };
  Rec.prototype.stop = function () {};
  env.Rec = Rec;
  const sbx = makeSandbox(Object.assign({ speechSynthesis: synth, SpeechSynthesisUtterance: Utt, webkitSpeechRecognition: Rec }, opts.extra || {}));
  sbx.FD = {};
  env.FD = load(sbx, ['i18n.js', 'voice.js']);
  env.V = env.FD.Voice;
  env.end = (u) => { u = u || spoken[spoken.length - 1]; if (u._ended) return; u._ended = true; synth.speaking = false; u.onend && u.onend(); };
  env.texts = () => spoken.map(u => u.text).filter(t => t !== ' ');
  return env;
}
const wait = (ms) => new Promise(res => setTimeout(res, ms));
asyncTests.push((async function () {
  const E = fakeSynthEnv();
  const V2 = E.V;
  V2.init({ lang: 'en' });
  eq(V2.voiceName('en'), 'Samantha', 'en picks Samantha over Fred/Google');
  eq(V2.voiceName('vi'), 'Linh', 'vi picks Linh');
  ok(V2.hasVoice('vi'), 'hasVoice vi');
  ok(V2.canListen(), 'canListen with webkitSpeechRecognition');
  let starts = 0, ends = 0;
  V2.onStart = () => starts++; V2.onEnd = () => ends++;
  // before the first gesture only the newest line is kept
  const a0 = V2.say('dropped before unlock'), a = V2.say('before unlock');
  eq((await a0).reason, 'dropped', 'before unlock only the newest line is kept');
  await wait(20);
  eq(E.texts().length, 0, 'nothing spoken before unlock');
  V2.unlock();
  await wait(150);
  ok(E.spoken[0].text === ' ', 'unlock speaks a silent utterance first');
  eq(E.texts()[0], 'before unlock', 'queued line spoken after unlock');
  const cur = E.spoken[E.spoken.length - 1];
  eq(cur.lang, 'en-US', 'utterance lang en-US');
  ok(cur.voice && cur.voice.name === 'Samantha', 'utterance voice set');
  ok(Math.abs(cur.rate - 0.9) < 1e-9 && Math.abs(cur.pitch - 1.25) < 1e-9, 'Toto: rate 0.9, pitch 1.25 (a little elephant boy, bright child voice)');
  ok(V2.isSpeaking(), 'isSpeaking true while talking');
  ok(starts >= 1, 'onStart fired');
  // queue: one speaking + at most 2 waiting; the oldest non-priority line is dropped
  const b = V2.say('one'), c = V2.say('two', { priority: true }), d = V2.say('three');
  eq((await b).reason, 'dropped', 'queue ≤ 2: oldest non-priority line dropped');
  E.end(cur);
  eq((await a).spoken, true, 'first line resolves spoken:true on end');
  await wait(20);
  ok(ends >= 1, 'onEnd fired');
  eq(E.texts().slice(-1)[0], 'two', 'priority line kept and spoken next');
  E.end(); await wait(20);
  eq(E.texts().slice(-1)[0], 'three', 'then the newest line');
  E.end(); await Promise.all([c, d]);
  // interrupt: cancels current + waiting, speaks the new line after a short gap
  V2.say('long line'); await wait(20);
  const q1 = V2.say('waiting line');
  const before = E.spoken.length;
  const xin = V2.say('Xin chào', { lang: 'vi', interrupt: true });
  eq((await q1).reason, 'interrupted', 'interrupt flushes waiting lines');
  await wait(150);
  const last = E.spoken[E.spoken.length - 1];
  ok(E.spoken.length > before && last.text === 'Xin chào' && last.lang === 'vi-VN', 'interrupt speaks now in vi-VN');
  ok(last.voice && last.voice.name === 'Linh', 'vi voice Linh used');
  // dropQueued: the speaking line finishes, waiting ones go
  const w1 = V2.say('stale instruction');
  V2.dropQueued();
  eq((await w1).reason, 'dropped', 'dropQueued drops waiting lines');
  E.end(last); await xin;
  // stale non-priority lines are skipped
  V2.stop();
  ok(!V2.isSpeaking(), 'stop() clears speaking');
  // speech text goes through I18N.speech, display text is logged as is
  V2.say('Find the letter B!'); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Find the letter bee!', 'speech() applied to the utterance');
  ok(V2.log.some(e => e.text === 'Find the letter B!'), 'log keeps the display text');
  E.end(); await wait(10);
  // the Vietnamese voice is sent "Toto" as is; the bubble / log / onStart get the same display text
  let startText = null; V2.onStart = (t) => { starts++; startText = t; };
  const dv = V2.say('Mình là voi Toto. Toto giúp bé nhé!', { lang: 'vi' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Mình là voi Toto. Toto giúp bé nhé!', 'vi utterance says "Toto" (no respelling)');
  ok(V2.log.some(e => e.text === 'Mình là voi Toto. Toto giúp bé nhé!'), 'vi log keeps the display text');
  eq(startText, 'Mình là voi Toto. Toto giúp bé nhé!', 'onStart gets the display text');
  E.end(); await dv;
  const de = V2.say('I am Toto!', { lang: 'en' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'I am Toto!', 'en utterance keeps "Toto"');
  E.end(); await de;
  // volume follows setVolume
  V2.setVolume(0.4);
  const vv = V2.say('quiet please'); await wait(20);
  ok(Math.abs(E.spoken[E.spoken.length - 1].volume - 0.4) < 1e-9, 'utterance volume = setVolume');
  E.end(); await vv; V2.setVolume(1);
  // sayKey
  const sk = V2.sayKey('talk.homes', { animal: 'bird' }, { lang: 'vi' });
  eq(sk.text, 'Con chim sống ở đâu nhỉ?', 'sayKey renders the vi line');
  await wait(20); E.end(); await sk;
  // disabled → nothing spoken but logged
  V2.setEnabled(false);
  const off = await V2.say('muted');
  eq(off.reason, 'off', 'disabled voice resolves off');
  ok(V2.log.some(e => e.text === 'muted'), 'muted lines are still logged');
  V2.setEnabled(true);

  // Safari "not-allowed" (no gesture) → the line waits for the next unlock instead of being lost
  const E2 = fakeSynthEnv();
  E2.V.init({ lang: 'en' }); E2.V.unlock(); await wait(100);
  E2.synth.refuse = 1;
  const na = E2.V.say('retry me');
  await wait(40);
  ok(!E2.V.isSpeaking(), 'not-allowed: nothing speaking');
  E2.V.unlock(); await wait(150);
  eq(E2.texts().filter(t => t === 'retry me').length, 2, 'not-allowed line is spoken again after the next unlock');
  E2.end(); eq((await na).spoken, true, 'not-allowed line finally resolves spoken');

  // a line queued before unlock is not "stale" even when the first tap comes late
  const E3 = fakeSynthEnv();
  E3.V.init({ lang: 'en' });
  const realNow = Date.now;
  const welcome = E3.V.say('Welcome!');
  const t0 = realNow();
  E3.FD.__dummy = 0;
  Date.now = () => t0 + 8000;      // 8 s later the child taps
  E3.V.unlock();
  Date.now = realNow;
  await wait(150);
  ok(E3.texts().includes('Welcome!'), 'welcome line survives a slow first tap');
  E3.end(); await welcome;

  // listening: final match
  const pr = V2.listen({ lang: 'vi', choices: [{ id: 'r', kind: 'color', value: 'red' }, { id: 'b', kind: 'color', value: 'blue' }], timeoutMs: 2000 });
  const R = E.rec;
  ok(R && R.started && R.lang === 'vi-VN' && R.maxAlternatives === 5 && R.interimResults === true, 'recognizer configured');
  const alt = (t) => ({ transcript: t, confidence: 0.9 });
  const result = (isFinal, ...ts) => { const r = ts.map(alt); r.isFinal = isFinal; return r; };
  R.onresult({ resultIndex: 0, results: [result(true, 'mầu đổ', 'màu đỏ')] });
  const r1 = await pr;
  eq(r1.id, 'r', 'listen resolves on a final match');
  ok(R.aborted, 'recognizer aborted after match');
  // interim match waits, then resolves
  const pr2 = V2.listen({ lang: 'en', choices: ch('en', 'home', ['kennel', 'nest', 'pond']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(false, 'the nest')] });
  eq((await pr2).id, 'nest', 'interim match resolves after a short wait');
  // a fresh recognizer per listen() (iOS hangs when one is reused)
  const r2a = E.rec;
  const pr3 = V2.listen({ lang: 'en', choices: colEn, timeoutMs: 2000 });
  ok(E.rec !== r2a, 'new recognizer instance per listen()');
  E.rec.onend();
  eq((await pr3).reason, 'no-speech', 'end without speech → no-speech');
  const pr4 = V2.listen({ lang: 'en', choices: colEn, timeoutMs: 2000 });
  E.rec.onerror({ error: 'not-allowed' });
  eq((await pr4).reason, 'not-allowed', 'permission denied reason');
  ok(!V2.canListen(), 'canListen false for the session after denial');
  // timeout path on a fresh instance
  const E4 = fakeSynthEnv();
  const pr5 = E4.V.listen({ lang: 'en', choices: colEn, timeoutMs: 40 });
  eq((await pr5).reason, 'timeout', 'listen times out');
  // iOS home-screen app: no listening
  const E5 = fakeSynthEnv({ extra: { navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', standalone: true, platform: 'iPhone', maxTouchPoints: 5 } } });
  ok(!E5.V.canListen(), 'iOS standalone web app: canListen false');
  ok(E5.V._env.IS_IOS, 'iPhone detected as iOS');
  const E6 = fakeSynthEnv({ extra: { navigator: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', platform: 'MacIntel', maxTouchPoints: 5 } } });
  ok(E6.V._env.IS_IOS, 'iPadOS (desktop UA, touch) detected as iOS');
})().catch(e => ok(false, 'voice async: ' + (e && e.stack))));

Promise.all(asyncTests).then(() => {
  console.log(`\n${fail ? 'FAIL' : 'PASS'}  ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, (e) => { console.log('FAIL  async error: ' + (e && e.stack)); process.exit(1); });
