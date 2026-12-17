#!/usr/bin/env node
// Mimo's Oasis Tower — unit tests for i18n.js, voice.js, input.js.
// Run from projects/education-game/monkey-oasis-tower:   node tests/unit/i18n_voice.test.js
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
  return sb.OT;
}

let pass = 0, fail = 0;
const asyncTests = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; console.log('FAIL  ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(n) { console.log('-- ' + n); }
const NEG_EN = /\b(no|not|wrong|bad|fail|failed|incorrect|oh no|mistake|oops|fall|fell|crash|broke|broken)\b/i;
const NEG_VI = /(^|[\s,.!?])(sai|dở|tệ|hỏng|không đúng|chưa đúng|trật|sai rồi|đổ|ngã|rơi mất)([\s,.!?]|$)/iu;
function positive(s) { return !NEG_EN.test(s) && !NEG_VI.test(String(s).toLowerCase()); }
const r0 = () => 0, r9 = () => 0.99;
const nWords = (s) => String(s).split(/\s+/).filter(Boolean).length;
function clean(s) {
  return typeof s === 'string' && s.trim().length > 0 && s.indexOf('{') < 0 && s.indexOf('}') < 0 &&
    !/undefined|null|NaN|\[object/.test(s) && !/\s[!?.,]/.test(s) && !/^[!?.,]/.test(s) && !/_/.test(s);
}

// ------------------------------------------------------------------ load without speechSynthesis
const sb = makeSandbox();
sb.OT = { debug: { voiceLog: [] } };
let OT;
try { OT = load(sb, ['i18n.js', 'voice.js', 'input.js']); ok(true, 'scripts load'); }
catch (e) { console.log('FAIL  scripts load: ' + e.stack); process.exit(1); }
const I = OT.I18N, V = OT.Voice;
for (const f of ['i18n.js', 'voice.js', 'input.js'])
  ok(!/\(\?<[=!]/.test(fs.readFileSync(path.join(JS, f), 'utf8')), `${f} has no regex look-behind (SyntaxError on iOS < 16.4)`);

// ------------------------------------------------------------------ keys
section('keys exist in both languages');
const TOPICS = ['colors', 'size', 'shapes', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
const ANIMALS = ['camel', 'donkey', 'owl', 'goat', 'frog', 'duck', 'fox', 'tortoise'];   // oasis animals, DESIGN §5.1
const CLUE_OF = { donkey: 'heehaw', owl: 'hoot', goat: 'maa', frog: 'ribbit', duck: 'quack' };   // = OT.ANIMAL_SOUND (camel, fox, tortoise: null)
const CLUES = ['heehaw', 'hoot', 'maa', 'ribbit', 'quack'];
const SOUND_ANIMALS = ANIMALS.filter(a => CLUE_OF[a]);
// The VI owl sound is the real nursery onomatopoeia "cú cú" (DESIGN §6) and contains the name — the only allowed give-away.
const GIVEAWAY_OK = (lang, a) => lang === 'vi' && (a === 'owl' || a === 'hoot');
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const UI = ['title', 'logo1', 'logo2', 'subtitle', 'tagline', 'play', 'playAgain', 'home', 'paused', 'resume', 'settings',
  'holdForParents', 'age', 'language', 'name', 'namePlaceholder', 'sound', 'music', 'volume', 'voice', 'mic', 'done',
  'stars', 'chapter', 'allDone', 'welcome', 'micUnsupported', 'micDenied', 'voiceMissing', 'tapOrSay', 'listening',
  'tapMimo', 'tapLulu', 'tapMimo', 'dragHint', 'years', 'skip', 'langName.en', 'langName.vi'];
const PROMPT_KEYS = ['p.colors', 'p.shapes', 'p.countUp', 'p.count', 'p.animals', 'p.sound', 'p.size',
  'p.letters', 'p.lower', 'p.initial', 'p.add', 'p.sub', 'p.oddeven'];
const STACK_KEYS = ['stack.name', 'stack.tall', 'stack.animal', 'stack.sound', 'stack.math', 'stack.oddeven', 'stack.initial', 'stack.lower',
  'towerDone.count'];
const WRONG_KEYS = ['wrong', 'wrong.it', 'wrong.oddeven', 'wrong.find', 'wrong.sound', 'wrong.math', 'wrong.initial',
  'wrong.initialIt', 'wrong.lower', 'wrong.parity'];
const LINE_KEYS = ['deal', 'towerDone', 'mango', 'flowers', 'blow', 'flowersOut', 'sprinkles', 'clear', 'miss', 'stillDrag',
  'seesaw', 'party', 'surprise.breeze', 'gust', 'surprise.bird', 'bird', 'bird.tap', 'praise', 'great', 'hint', 'idle', 'session.done'];
// old main.js event keys kept as aliases with the new text
const ALIASES = { monkey: 'mango', bloom: 'sprinkles', candles: 'flowers', candlesOut: 'flowersOut', 'surprise.butterfly': 'surprise.bird',
  'butterfly.land': 'bird', 'butterfly.tap': 'bird.tap', 'ui.tapLulu': 'ui.tapMimo', hook: 'seesaw' };
const COUNT_KEYS = Array.from({ length: 12 }, (_, i) => 'count.' + (i + 1));
const REQUIRED = []
  .concat(UI.map(k => 'ui.' + k))
  .concat(TOPICS.map(k => 'topic.' + k))
  .concat([0, 1, 2, 3].map(k => 'weather.' + k))
  .concat(PROMPT_KEYS).concat(['p.any'])
  .concat(STACK_KEYS).concat(WRONG_KEYS).concat(LINE_KEYS).concat(COUNT_KEYS)
  .concat(['talk.intro', 'talk.right', 'talk.wrong', 'talk.wrong.a', 'talk.wrong.animal', 'talk.wrong.size',
    'talk.wrong.letter', 'talk.wrong.small', 'talk.wrong.number', 'talk.animalsAny', 'talk.sound'])
  .concat(TOPICS.map(k => 'talk.' + k));
for (const lang of I.langs) for (const k of REQUIRED) ok(I.has(lang, k), `key ${k} in ${lang}`);
eq(JSON.stringify(I.keys('en').slice().sort()), JSON.stringify(I.keys('vi').slice().sort()), 'en and vi have identical key sets');
for (const k of Object.keys(I.PARAMS)) for (const lang of I.langs) ok(I.has(lang, k), `PARAMS key ${k} exists in ${lang}`);
eq(Object.keys(I.PROMPTS).sort().join(','), PROMPT_KEYS.slice().sort().join(','), 'PROMPTS lists every prompt key');
for (const fn of ['t', 'name', 'words', 'has', 'setChild', 'sayStack', 'sayWrong', 'sayTap', 'sayCount', 'sayTowerDone', 'talkWrong',
  'phrase', 'sound', 'clue', 'hasSound', 'speech', 'sayFound', 'sayGrab'])
  ok(typeof I[fn] === 'function', `I18N.${fn} is a function`);
eq(I.ANIMALS.join(','), ANIMALS.join(','), 'I18N.ANIMALS = the oasis animals');
for (const lang of I.langs) for (const [k, to] of Object.entries(ALIASES))
  eq(JSON.stringify(I.raw(lang, k)), JSON.stringify(I.raw(lang, to)), `${lang} alias ${k} = ${to}`);
// keys the game code asks for at run time (files still copied from the hide-and-seek game are skipped until rewired)
(function () {
  const files = ['main.js', 'ui.js', 'render.js', 'content.js', 'world.js', '../index.html'];
  const used = new Set();
  for (const f of files) {
    let src = '';
    try { src = fs.readFileSync(path.join(JS, f), 'utf8'); } catch (e) { continue; }
    if (/Hide & Seek|Rainbow Rocket|Forest Memory/.test(src.slice(0, 800))) { console.log(`   (${f} is still the hide-and-seek copy — key check skipped)`); continue; }
    src.replace(/['"`]((?:ui|talk|session|weather|topic|p|stack|wrong|surprise|butterfly|bird|count)\.[A-Za-z0-9.]*[A-Za-z0-9]|deal|towerDone|bloom|monkey|mango|flowers|blow|flowersOut|sprinkles|bird|clear|gust|party|praise|great|hint|idle|miss)['"`]/g,
      (m, k) => { used.add(k); return m; });
  }
  for (const k of used) {
    if (/\.$/.test(k)) continue;
    for (const lang of I.langs) ok(I.has(lang, k) || /^(topic|weather|talk|count|surprise|p)\.$/.test(k + '.'), `key used by the game code exists: ${lang} ${k}`);
  }
})();
const ALL_TEXT = I.langs.map(l => I.keys(l).map(x => [].concat(I.raw(l, x)).join(' ')).join(' ')).join(' ');
const OLD_WORDS = ['hide-and-seek', 'trốn tìm', 'campfire', 'lửa trại', 'Bim', 'rocket', 'tên lửa',
  // older sister games (jungle tower, Koko's Cake Tower)
  'Lulu', 'giraffe', 'hươu', 'jungle', 'rừng', 'banana', 'chuối', 'firefly', 'đom đóm',
  'Koko', 'cake', 'cakes', 'koala', 'cherry', 'cherries', 'candle', 'candles', 'bee', 'bees', 'honey', 'bzzz', 'sprinkle',
  'sprinkles', 'candy', 'candies', 'cookie', 'cookies', 'bake', 'baker', 'baking', 'bakes', 'frosting', 'icing', 'cream',
  'wish', 'layer', 'layers', 'sugar', 'Candy Village', 'bear', 'dog', 'woof',
  'bánh', 'bánh kem', 'kem', 'nến', 'ong', 'kẹo', 'anh đào', 'quả anh đào', 'cốm', 'cốm màu', 'Làng Kẹo', 'tầng bánh',
  'bánh quy', 'thợ làm bánh', 'vo ve', 'đường', 'cún', 'chó', 'gấu',
  // Pip's Reef Tower leftovers (DESIGN §6: no sea / reef / octopus / bubble / pearl / starfish / jellyfish / puffer / shell / coral)
  'Pip', 'sea', 'seas', 'reef', 'octopus', 'bubble', 'bubbles', 'pearl', 'pearls', 'starfish', 'jellyfish', 'jelly', 'puffer',
  'bird fish', 'shell', 'shells', 'coral', 'ocean', 'underwater', 'wave', 'waves', 'current', 'fish', 'crab', 'turtle',
  'whale', 'seahorse', 'dolphin', 'shrimp', 'splash', 'bloop', 'float',
  'biển', 'đáy biển', 'san hô', 'bạch tuộc', 'bong bóng', 'ngọc', 'ngọc trai', 'sao biển', 'sứa', 'cá', 'cá nóc', 'vỏ sò',
  'sò', 'cua', 'cá voi', 'cá heo', 'tôm', 'dòng nước', 'sóng', 'tõm', 'nổi'];
for (const k of OLD_WORDS)
  ok(!new RegExp('(^|[^\\p{L}])' + k.toLowerCase() + '([^\\p{L}]|$)', 'u').test(ALL_TEXT.toLowerCase()), `no leftover old-theme wording "${k}"`);
// Momo's / Mimo's Farm Tower leftovers (DESIGN §6: no farm / barn / hoist / crate / carrot / bunny / hen / robin /
// sunflower / hay / egg words, and none of the farm animals). EN words are checked in the EN text, VI words in the VI text
// (VI "Hay lắm!" = "great!" is fine).
const FARM_EN = ['farm', 'farms', 'barn', 'hoist', 'hook', 'crate', 'crates', 'carrot', 'carrots', 'bunny', 'rabbit', 'hen', 'hens',
  'chicken', 'robin', 'sunflower', 'sunflowers', 'hay', 'egg', 'eggs', 'cow', 'cows', 'pig', 'sheep', 'lamb', 'horse', 'pony',
  'cat', 'kitty', 'moo', 'oink', 'baa', 'cluck', 'neigh', 'meow', 'windmill', 'pulley', 'rope', 'trolley', 'wooden'];
const FARM_VI = ['nông trại', 'thùng', 'thùng gỗ', 'thỏ', 'cà rốt', 'củ cà rốt', 'trứng', 'hướng dương', 'ròng rọc', 'móc câu',
  'gà', 'gà mái', 'bò', 'heo', 'lợn', 'cừu', 'ngựa', 'mèo', 'chim cổ đỏ', 'cối xay gió', 'rơm', 'gió đồng', 'ụm bò', 'meo meo',
  'cục tác', 'ụt ịt', 'hí hí'];
const EN_TEXT = I.keys('en').map(x => [].concat(I.raw('en', x)).join(' ')).join(' ').toLowerCase();
const VI_TEXT = I.keys('vi').map(x => [].concat(I.raw('vi', x)).join(' ')).join(' ').toLowerCase();
for (const k of FARM_EN)
  ok(!new RegExp('(^|[^\\p{L}])' + k + '([^\\p{L}]|$)', 'u').test(EN_TEXT), `no farm wording in EN: "${k}"`);
for (const k of FARM_VI)
  ok(!new RegExp('(^|[^\\p{L}])' + k + '([^\\p{L}]|$)', 'u').test(VI_TEXT), `no farm wording in VI: "${k}"`);
ok(!/farm|bunny|crate|hoist/i.test(fs.readFileSync(path.join(JS, 'i18n.js'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')),
  'i18n.js code has no farm words');
// the filter itself catches a cake word but not a word that merely contains one ("trong" ≠ "ong", "bông" ≠ "ong")
ok(new RegExp('(^|[^\\p{L}])ong([^\\p{L}]|$)', 'u').test('bạn ong nhỏ') && !new RegExp('(^|[^\\p{L}])ong([^\\p{L}]|$)', 'u').test('bong bóng trong biển'),
  'old-word filter uses letter boundaries');
ok(/Mimo/.test(I.t('en', 'ui.welcome', { child: '' })) && /Mimo/.test(I.t('vi', 'ui.welcome', { child: '' })), 'helper is Mimo in both languages');
ok(/little monkey/.test(I.t('en', 'ui.welcome', { child: '' })), 'en introduces "Mimo the little monkey"');
ok(/khỉ Mimo/.test(I.t('vi', 'ui.welcome', { child: '' })), 'vi introduces "khỉ Mimo"');

for (const lang of I.langs) for (const k of ['praise', 'wrong', 'hint', 'idle', 'great', 'miss', 'talk.right']) {
  const v = I.raw(lang, k);
  ok(Array.isArray(v) && v.length >= 5 && v.length <= 8, `${lang} ${k} has 5–8 variants (${v && v.length})`);
}
for (const lang of I.langs) for (const k of ['great', 'idle', 'talk.right']) {
  const v = I.raw(lang, k);
  ok(v.some(s => s.includes('{child}')) && v.some(s => !s.includes('{child}')), `${lang} ${k} has name + no-name variants`);
}
for (const lang of I.langs) for (const k of LINE_KEYS.concat(STACK_KEYS, WRONG_KEYS))
  ok(Array.isArray(I.raw(lang, k)) && I.raw(lang, k).length >= 2, `${lang} ${k} has ≥ 2 variants`);

section('Vietnamese wording sanity, titles');
const viAll = I.keys('vi').map(k => [].concat(I.raw('vi', k)).join(' ')).join(' ');
for (const bad of ['Be oi', 'nhe!', 'Dung roi', 'mau do', 'lac da', 'khoi', 'cha la', 'xoai', 'khi Mimo', 'oc dao', 'bap benh'])
  ok(viAll.indexOf(bad) < 0, `vi text has no un-accented "${bad}"`);
ok(/Bé ơi/.test(viAll) && /nhé!/.test(viAll) && /nào!/.test(viAll) && /giỏi quá!/.test(viAll), 'vi uses "Bé ơi", "nhé!", "nào!", "giỏi quá!"');
ok(/khối/.test(viAll) && /tháp/.test(viAll) && /xoài vàng/.test(viAll) && /quả chà là/.test(viAll) && /hoa sa mạc/.test(viAll) &&
  /bươm bướm/.test(viAll) && /chim sẻ/.test(viAll) && /khỉ Mimo/.test(viAll) && /ốc đảo/.test(viAll) && /gió sa mạc/.test(viAll) &&
  /bập bênh/.test(viAll) && /chạm/.test(viAll) && /lạc đà con/.test(viAll) && /dừa/.test(viAll),
  'vi uses khối / tháp / xoài vàng / quả chà là / hoa sa mạc / bươm bướm / chim sẻ / khỉ Mimo / ốc đảo / gió sa mạc / bập bênh / chạm / lạc đà con / dừa');
const enAll = I.keys('en').map(k => [].concat(I.raw('en', k)).join(' ')).join(' ');
ok(/block/.test(enAll) && /tower/.test(enAll) && /golden mango/.test(enAll) && /desert flowers/.test(enAll) && /butterflies/.test(enAll) &&
  /sparrow/.test(enAll) && /little monkey/.test(enAll) && /desert breeze/.test(enAll) && /seesaw/.test(enAll) && /[Ss]uper hop/.test(enAll) &&
  /[Mm]unch/.test(enAll) && /oasis/.test(enAll) && /[Tt]ap/.test(enAll) && /dates/.test(enAll) && /coconut/.test(enAll) && /baby camel/.test(enAll),
  'en uses block / tower / golden mango / desert flowers / butterflies / sparrow / little monkey / desert breeze / seesaw / super hop / munch / oasis / tap / dates / coconut / baby camel');
// tapping is the verb: most prompts offer a "tap" wording
for (const [lang, re] of [['en', /\bTap\b|\btap\b/], ['vi', /chạm/]])
  ok(Object.keys(I.PROMPTS).filter(k => I.raw(lang, k).some(x => re.test(x))).length >= 10, `${lang} prompts use the tap verb`);
// every vi line carries Vietnamese diacritics (a line without any is a sign of an un-accented typo)
for (const k of I.keys('vi')) {
  if (/^ui\.langName|^ui\.(done)$|^count\./.test(k)) continue;   // "Xong" has no marks
  for (const s of [].concat(I.raw('vi', k))) {
    const t = s.replace(/\{\w+\}/g, '');
    if (t.replace(/[^\p{L}]/gu, '').length < 4) continue;
    ok(I.stripMarks(t) !== t, `vi ${k} has diacritics: ${s}`);
  }
}
eq(I.t('en', 'ui.title'), 'Mimo’s Oasis Tower', 'en title');
eq(I.t('vi', 'ui.title'), 'Tháp Ốc Đảo của Mimo', 'vi title');
eq(I.t('en', 'ui.logo1') + ' / ' + I.t('en', 'ui.logo2'), 'Mimo’s / Oasis Tower', 'en logo lines (DESIGN §6)');
eq(I.t('vi', 'ui.logo1') + ' / ' + I.t('vi', 'ui.logo2'), 'Khỉ Mimo / Xếp Tháp Ốc Đảo', 'vi logo lines (DESIGN §6)');
eq(I.t('en', 'ui.voice'), 'Mimo’s voice', 'en ui.voice');
eq(I.t('vi', 'ui.voice'), 'Giọng của Mimo', 'vi ui.voice');
eq(I.t('en', 'ui.volume'), 'Volume', 'en ui.volume');
eq(I.t('vi', 'ui.volume'), 'Âm lượng', 'vi ui.volume');
eq(I.t('vi', 'ui.listening'), 'Mimo đang nghe…', 'vi listening');
eq(I.t('en', 'ui.tapMimo'), 'Tap Mimo to hear it again', 'en tapMimo');
for (const lang of I.langs) eq(I.t(lang, 'ui.tapLulu'), I.t(lang, 'ui.tapMimo'), lang + ' ui.tapLulu is an alias of ui.tapMimo');
ok(!I.has('en', 'ui.tapBim') && !I.has('vi', 'ui.tapBim'), 'ui.tapBim removed');
eq(I.t('en', 'ui.dragHint'), 'Tap a block, and the palm seesaw sends it up to the tower', 'en ui.dragHint talks about tapping + the seesaw');
eq(I.t('en', 'stillDrag', {}, r0), 'Let go, and the seesaw sends it up!', 'en stillDrag');
eq(I.t('vi', 'stillDrag', {}, r0), 'Bé thả tay ra, bập bênh sẽ tung khối lên!', 'vi stillDrag');
// functional QA P2-2: 'miss' / 'stillDrag' give ONE instruction — tap, the seesaw sends it (no "let go above the tower")
for (const lang of I.langs) for (const k of ['miss', 'stillDrag']) {
  const list = [].concat(I.raw(lang, k));
  ok(list.length >= 3, lang + ' ' + k + ' has variety');
  for (const t of list) {
    ok(lang === 'en' ? /\b(tap|seesaw)\b/i.test(t) : /(chạm|bập bênh)/i.test(t), lang + ' ' + k + ' tap / seesaw wording: ' + t);
    ok(lang === 'en' ? !/(above|over) the tower/i.test(t) : !/(trên tháp|lên tháp)/i.test(t), lang + ' ' + k + ' no "let go over the tower": ' + t);
  }
}
eq([].concat(I.raw('en', 'miss')).length, [].concat(I.raw('vi', 'miss')).length, 'miss: EN and VI the same number of lines');
eq([].concat(I.raw('en', 'talk.yes')).length, [].concat(I.raw('vi', 'talk.yes')).length, 'talk.yes in both languages');
eq(I.t('en', 'ui.chapter', { n: 2 }), 'Chapter 2', 'en chapter');
eq(I.t('vi', 'ui.chapter', { n: 3 }), 'Chương 3', 'vi chapter');
eq(I.t('en', 'weather.0'), 'Good morning, oasis!', 'weather 0 morning (DESIGN §6)');
eq(I.t('en', 'weather.1'), 'Sunny noon at the oasis!', 'weather 1 noon');
eq(I.t('en', 'weather.2'), 'The sun is going down over the dunes!', 'weather 2 sunset');
eq(I.t('en', 'weather.3'), 'Good night, stars! Let’s build one more!', 'weather 3 night');
eq(I.t('vi', 'weather.0'), 'Chào buổi sáng, ốc đảo ơi!', 'vi weather 0');
eq(I.t('vi', 'weather.1'), 'Buổi trưa nắng vàng ở ốc đảo!', 'vi weather 1');
eq(I.t('vi', 'weather.2'), 'Mặt trời lặn sau đồi cát rồi!', 'vi weather 2');
eq(I.t('vi', 'weather.3'), 'Chào các vì sao! Mình xếp thêm một tháp nhé!', 'vi weather 3');
eq(I.t('en', 'deal', {}, r0), 'Let’s build a tower up to the golden mango!', 'en deal[0] (DESIGN §6)');
eq(I.t('vi', 'deal', {}, r0), 'Mình xếp tháp lên tới quả xoài vàng nhé!', 'vi deal[0]');
eq(I.t('en', 'towerDone', {}, r0), 'We reached the golden mango!', 'en towerDone[0]');
eq(I.t('en', 'mango', {}, r0), 'Hop! The golden mango is on top!', 'en mango[0]');
eq(I.t('en', 'flowers', {}, r0), 'Little flowers! Let’s count them!', 'en flowers[0] (DESIGN §6)');
eq(I.t('vi', 'flowers', {}, r0), 'Hoa sa mạc xinh quá! Mình cùng đếm nhé!', 'vi flowers[0]');
eq(I.t('en', 'blow', {}, r0), 'Super hop! Munch munch… yummy mango!', 'en blow[0] = super hop + munch (DESIGN §6)');
eq(I.t('vi', 'blow', {}, r0), 'Nhảy thật cao nào! Măm măm… xoài ngon quá!', 'vi blow[0]');
eq(I.t('en', 'flowersOut', {}, r0), 'Look! The flowers turn into butterflies!', 'en flowersOut[0]');
eq(I.t('en', 'sprinkles', {}, r0), 'Look, the baby camel says hooray!', 'en sprinkles[0] (baby camel walks through)');
eq(I.t('en', 'surprise.breeze', {}, r0), 'Whoosh, a desert breeze!', 'en surprise.breeze (DESIGN §6)');
eq(I.t('vi', 'surprise.breeze', {}, r0), 'Vù vù, gió sa mạc thổi tới!', 'vi surprise.breeze');
eq(I.t('en', 'gust', {}, r0), 'Whoa, a breeze! I’ve got it!', 'en gust (DESIGN §6)');
eq(I.t('vi', 'gust', {}, r0), 'Ui, gió mạnh quá! Mimo giữ tháp nè!', 'vi gust');
eq(I.t('en', 'bird.tap', {}, r0), 'Cheep cheep! Bye-bye, little sparrow!', 'en bird.tap (DESIGN §6)');
eq(I.t('vi', 'bird.tap', {}, r0), 'Chíp chíp! Tạm biệt chim sẻ!', 'vi bird.tap');
eq(I.t('en', 'surprise.bird', {}, r0), 'A little sparrow came to visit!', 'en surprise.bird (DESIGN §6)');
eq(I.t('vi', 'surprise.bird', {}, r0), 'Có bạn chim sẻ nhỏ ghé chơi nè!', 'vi surprise.bird');
eq(I.t('en', 'seesaw', {}, r0), 'Boing! Up it flies!', 'en seesaw (first send only, DESIGN §6)');
eq(I.t('vi', 'seesaw', {}, r0), 'Bập bênh… bay lên nào!', 'vi seesaw');
for (const lang of I.langs) ok(I.raw(lang, 'seesaw').every(s => nWords(s) <= 5), `${lang} seesaw lines are short`);
for (const lang of I.langs) eq(JSON.stringify(I.raw(lang, 'hook')), JSON.stringify(I.raw(lang, 'seesaw')), `${lang} old key hook = seesaw (alias)`);
eq(I.t('en', 'topic.colors'), 'Colour Blocks', 'en topic.colors');
eq(I.t('en', 'topic.animals'), 'Oasis Friends', 'en topic.animals');
eq(I.t('vi', 'topic.count'), 'Đếm quả chà là', 'vi topic.count');
for (let i = 1; i <= 12; i++) {
  eq(I.t('en', 'count.' + i), I.numberName('en', i).replace(/^./, c => c.toUpperCase()) + '!', 'en count.' + i);
  eq(I.sayCount('vi', i), I.numberName('vi', i).replace(/^./, c => c.toUpperCase()) + '!', 'vi sayCount ' + i);
}
eq(I.t('en', 'count.1'), 'One!', 'count.1 = "One!"');
eq(I.t('vi', 'count.5'), 'Năm!', 'vi count.5 = "Năm!"');
eq(I.sayCount('en', 15), 'Fifteen!', 'sayCount beyond 12');

section('no negative words in any line');
for (const lang of I.langs) for (const k of I.keys(lang)) {
  if (/^ui\./.test(k)) continue;
  ok(positive([].concat(I.raw(lang, k)).join(' ')), `${lang} ${k} has no negative words`);
}
ok(!positive('That is wrong') && !positive('Sai rồi') && !positive('no!') && !positive('The tower fell'), 'the negative-word filter itself works');

section('every string renders, no "{" left, short sentences');
const FULL = { n: 3, stars: 7, child: 'Mai', answer: 'X', it: 'red', want: 'blue', animal: 'donkey', color: 'red', shape: 'star',
  size: 'big', letter: 'B', lower: 'b', text: 'B', word: 'camel', first: 'T', a: 2, b: 3, parity: 'odd', expr: '2 + 3',
  num: 'three', ans: 'five', tall: 'two', sound: 'heehaw' };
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
        if (!/^ui\./.test(k)) ok(nWords(s) <= 13, `${lang} ${k}[${i}] ≤ 13 words (${nWords(s)}): ${s}`);
      }
    }
  }
}
eq(I.t('xx', 'ui.play'), 'Play', 'unknown language falls back to English');
eq(I.t('en', 'no.such.key'), 'no.such.key', 'unknown key returns the key');
eq(I.t('en', 'p.nosuchtopic', {}, r0), 'Tap a block to stack it!', 'unknown prompt → p.any');
eq(I.t('vi', 'p.nosuchtopic', {}, r0), 'Bé chạm vào một khối nhé!', 'vi unknown prompt → p.any');
ok(clean(I.t('en', null)) || I.t('en', null) === '', 't with a null key does not throw');

section('prompts: 3 wordings about tapping / stacking blocks, every param filled for every value');
for (const lang of I.langs) for (const k of PROMPT_KEYS.concat(['p.any'])) {
  const v = I.raw(lang, k);
  ok(Array.isArray(v) && v.length === 3 && new Set(v).size === 3, `${lang} ${k} has 3 different variants`);
}
const LETTERS_EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PROMPT_VALUES = {
  'p.colors': COLORS.map(c => ({ color: c })),
  'p.shapes': SHAPES.map(s => ({ shape: s })),
  'p.countUp': Array.from({ length: 12 }, (_, i) => ({ n: i + 1 })), 'p.count': Array.from({ length: 12 }, (_, i) => ({ n: i + 1 })),
  'p.animals': ANIMALS.map(a => ({ animal: a })),
  // content.js gives {animal} and/or {sound: sound id}; both shapes (and a {sound: animal id}) render the sound
  'p.sound': SOUND_ANIMALS.map(a => ({ animal: a })).concat(SOUND_ANIMALS.map(a => ({ animal: a, sound: CLUE_OF[a] })),
    SOUND_ANIMALS.map(a => ({ sound: CLUE_OF[a] })), SOUND_ANIMALS.map(a => ({ sound: a }))),
  'p.size': [{ size: 'big' }, { size: 'small' }, { size: 'big', color: 'red' }, { size: 'small', color: 'blue' }],
  'p.letters': LETTERS_EN.map(l => ({ letter: l })), 'p.lower': LETTERS_EN.map(l => ({ letter: l })),
  'p.initial': LETTERS_EN.map(l => ({ letter: l })).concat([{ letter: 'Ê' }, { letter: 'Đ' }]),
  'p.add': [{ a: 2, b: 3 }, { expr: '4+5' }, { text: '1 + 1' }, { a: 9, b: 9 }],
  'p.sub': [{ a: 7, b: 2, op: '−' }, { expr: '5−3' }, { text: '9 - 4' }],
  'p.oddeven': [{ parity: 'odd' }, { parity: 'even' }]
};
for (const lang of I.langs) for (const k of PROMPT_KEYS) for (const params of PROMPT_VALUES[k]) for (let i = 0; i < 3; i++) {
  const s = I.t(lang, k, params, () => (i + 0.5) / 3);
  ok(clean(s) && positive(s) && nWords(s) <= 13 && !I.raw(lang, 'p.any').includes(s), `${lang} ${k}[${i}] ${JSON.stringify(params)}: ${s}`);
  if (params.color && k === 'p.colors') ok(s.toLowerCase().indexOf(I.name(lang, 'color', params.color)) >= 0, `${lang} ${k} names the colour: ${s}`);
  if (params.shape) ok(s.toLowerCase().indexOf(I.name(lang, 'shape', params.shape)) >= 0, `${lang} ${k} names the shape: ${s}`);
  if (k === 'p.animals') ok(s.toLowerCase().indexOf(I.name(lang, 'animal', params.animal)) >= 0, `${lang} ${k} names the animal: ${s}`);
  if (k === 'p.sound') {
    const an = params.animal || Object.keys(CLUE_OF).find(a => CLUE_OF[a] === params.sound) || params.sound;
    ok(s.toLowerCase().indexOf(I.sound(lang, CLUE_OF[an])) >= 0, `${lang} p.sound says the sound: ${s}`);
    const bareA = I.name(lang, 'animal', an).replace(/^con /, '');
    if (!GIVEAWAY_OK(lang, an)) ok(!new RegExp('(^|[^\\p{L}])' + bareA + '([^\\p{L}]|$)', 'u').test(s.toLowerCase()), `${lang} p.sound does not give away the animal: ${s}`);
    ok(/\?/.test(s), `${lang} p.sound is a question: ${s}`);
  }
  if (k === 'p.size') ok(s.indexOf(I.name(lang, 'size', params.size)) >= 0, `${lang} p.size says the size: ${s}`);
  if (k === 'p.countUp' || k === 'p.count') ok(s.indexOf(String(params.n)) >= 0, `${lang} ${k} shows the number: ${s}`);
  if (k === 'p.count' && lang === 'en' && i < 2) ok(params.n === 1 ? / 1 date\b/.test(s) && !/ 1 dates/.test(s) : / dates\b/.test(s), `${lang} p.count singular/plural: ${s}`);
  if (k === 'p.count' && lang === 'vi') ok(/chà là/.test(s), `vi p.count says chà là: ${s}`);
  if (k === 'p.initial' || k === 'p.letters') ok(s.indexOf(params.letter) >= 0, `${lang} ${k} shows the letter: ${s}`);
  if (k === 'p.add' || k === 'p.sub') ok(/\d [+−] \d/.test(s), `${lang} ${k} shows the sum: ${s}`);
  if (k === 'p.oddeven') ok(s.indexOf(I.name(lang, 'parity', params.parity)) >= 0, `${lang} p.oddeven says the parity: ${s}`);
}
// prompts talk about tapping / building with blocks (EN: tap / block / find / put; VI: chạm / khối / tìm / đặt)
for (const k of PROMPT_KEYS.concat(['p.any'])) {
  ok(I.raw('en', k).some(s => /tap|block|find|put|tower/i.test(s)), `en ${k} is about the blocks`);
  ok(I.raw('vi', k).some(s => /chạm|khối|tìm|đặt|tháp/i.test(s)), `vi ${k} is about the blocks`);
  ok(I.raw('vi', k).some(s => /Bé ơi|nhé!|nào!/.test(s)), `vi ${k} sounds like a kindergarten teacher`);
}
eq(I.t('en', 'p.colors', { color: 'red' }, r0), 'Find the red block!', 'en p.colors (DESIGN §6)');
eq(I.t('vi', 'p.colors', { color: 'red' }, r0), 'Bé ơi, tìm khối màu đỏ nhé!', 'vi p.colors (DESIGN §6)');
eq(I.t('vi', 'p.colors', { color: 'blue' }, () => 0.9), 'Khối màu xanh dương đâu nhỉ? Bé chạm vào nhé!', 'vi p.colors [2]');
eq(I.t('en', 'p.shapes', { shape: 'star' }, r0), 'Put the star block on top!', 'en p.shapes (DESIGN §6)');
eq(I.t('en', 'p.shapes', { shape: 'oval' }, () => 0.9), 'Which block has an oval? Tap it!', 'en p.shapes a → an');
eq(I.t('vi', 'p.shapes', { shape: 'star' }, r0), 'Bé ơi, đặt khối có hình ngôi sao lên trên nhé!', 'vi p.shapes');
eq(I.t('en', 'p.countUp', { n: 2 }, r0), 'Count up! Block number 2!', 'en p.countUp (DESIGN §6)');
eq(I.t('vi', 'p.countUp', { n: 3 }, () => 0.5), 'Đếm lên nào! Giờ bé chạm số 3 nhé!', 'vi p.countUp');
for (const lang of I.langs) ok(I.raw(lang, 'p.countUp').every(x => /count|đếm/i.test(x)), `${lang} every p.countUp wording says count`);
eq(I.t('en', 'p.count', { n: 1 }, r0), 'Find the block with 1 date!', 'en p.count singular');
eq(I.t('en', 'p.count', { n: 4 }, r0), 'Find the block with 4 dates!', 'en p.count plural (DESIGN §6)');
eq(I.t('vi', 'p.count', { n: 3 }, r0), 'Bé tìm khối có 3 quả chà là nhé!', 'vi p.count (DESIGN §6)');
eq(I.t('en', 'p.animals', { animal: 'camel' }, r0), 'Find the camel block!', 'en p.animals (DESIGN §6)');
eq(I.t('en', 'p.animals', { animal: 'fox' }, () => 0.5), 'Where is the fennec fox? Tap it!', 'en p.animals fennec fox');
eq(I.t('vi', 'p.animals', { animal: 'camel' }, r0), 'Bé ơi, tìm khối có con lạc đà nhé!', 'vi p.animals (con lạc đà)');
eq(I.t('vi', 'p.animals', { animal: 'frog' }, () => 0.5), 'Con ếch đâu rồi? Bé chạm vào nhé!', 'vi p.animals capitalised');
eq(I.t('vi', 'p.animals', { animal: 'fox' }, () => 0.9), 'Bé chạm vào khối hình con cáo sa mạc nào!', 'vi p.animals [2] (con cáo sa mạc)');
eq(I.t('en', 'p.sound', { animal: 'donkey' }, r0), 'Who says hee-haw? Find that block!', 'en p.sound hee-haw (DESIGN §6)');
eq(I.t('en', 'p.sound', { sound: 'ribbit' }, r0), 'Who says ribbit? Find that block!', 'en p.sound from a sound id');
eq(I.t('en', 'p.sound', { animal: 'duck', sound: 'quack' }, () => 0.5), 'Hmm! Who says quack? Tap that block!', 'en p.sound quack');
eq(I.t('en', 'p.sound', { sound: 'owl' }, () => 0.9), 'Which oasis friend says hoo-hoo? Find it!', 'p.sound from a {sound: animal id}');
eq(I.t('en', 'p.sound', { sound: 'maa' }, r0), 'Who says maa? Find that block!', 'en p.sound maa (goat)');
eq(I.t('vi', 'p.sound', { animal: 'donkey', sound: 'heehaw' }, r0), 'Bé ơi, bạn nào kêu hí ha nhỉ?', 'vi p.sound hí ha (DESIGN §6)');
eq(I.t('vi', 'p.sound', { sound: 'ribbit' }, () => 0.5), 'Đố bé, bạn nào kêu ộp ộp? Bé tìm nhé!', 'vi p.sound ộp ộp');
eq(I.t('vi', 'p.sound', { sound: 'maa' }, () => 0.9), 'Ai kêu be be thế nhỉ? Bé chạm vào nhé!', 'vi p.sound be be');
eq(I.t('vi', 'p.sound', { animal: 'duck' }, r0), 'Bé ơi, bạn nào kêu cạp cạp nhỉ?', 'vi p.sound cạp cạp');
eq(I.t('vi', 'p.sound', { animal: 'owl' }, r0), 'Bé ơi, bạn nào kêu cú cú nhỉ?', 'vi p.sound cú cú');
for (const a of ['camel', 'fox', 'tortoise']) {
  eq(I.t('en', 'p.sound', { animal: a }, r0), I.t('en', 'p.animals', { animal: a }, r0), `p.sound for the ${a} (no sound) → p.animals`);
  eq(I.t('vi', 'p.sound', { animal: a, sound: null }, r0), I.t('vi', 'p.animals', { animal: a }, r0), `vi p.sound with a null sound (${a}) → p.animals`);
}
eq(I.t('en', 'p.sound', { animal: 'camel' }, r0), 'Find the camel block!', 'p.sound for the camel → p.animals');
eq(I.t('en', 'p.size', { size: 'big' }, r0), 'Find the big block!', 'en p.size');
eq(I.t('en', 'p.size', { size: 'small' }, r0), 'Find the small block!', 'en p.size small');
eq(I.t('vi', 'p.size', { size: 'small' }, r0), 'Bé ơi, tìm khối nhỏ nhé!', 'vi p.size');
eq(I.t('en', 'p.letters', { letter: 'B' }, r0), 'Find the letter B!', 'en p.letters');
eq(I.t('en', 'p.lower', { letter: 'B' }, r0), 'Big letter B! Find its small letter!', 'en p.lower');
eq(I.t('en', 'p.initial', { letter: 'T' }, r0), 'Which one starts with the letter T? Tap it!', 'en p.initial');
eq(I.t('vi', 'p.initial', { letter: 'R' }, r0), 'Bạn nào bắt đầu bằng chữ R? Bé chạm nhé!', 'vi p.initial');
eq(V.spoken('vi', 'Bạn nào bắt đầu bằng chữ R?'), 'Bạn nào bắt đầu bằng chữ rờ?', 'vi p.initial spoken with phonics');
eq(I.t('en', 'p.add', { a: 2, b: 3 }, r0), 'What is 2 + 3? Tap the answer!', 'en p.add');
eq(I.t('vi', 'p.sub', { a: 7, b: 2, op: '−' }, r0), '7 − 2 bằng mấy? Bé chạm vào đáp số nhé!', 'vi p.sub');
eq(I.t('en', 'p.oddeven', { parity: 'odd' }, r0), 'Find an odd number!', 'en p.oddeven (a → an)');
eq(I.t('vi', 'p.oddeven', { parity: 'even' }, r0), 'Bé ơi, tìm số chẵn nhé!', 'vi p.oddeven');
// a missing param never shows a hole: falls back to p.any
for (const lang of I.langs) for (const k of PROMPT_KEYS) for (const params of [undefined, null, {}, { child: 'An' }, 'junk', 7]) {
  const s = I.t(lang, k, params);
  ok(clean(s) && s !== k && nWords(s) <= 13, `${lang} ${k} renders with params ${JSON.stringify(params)}: ${s}`);
}
ok(I.raw('en', 'p.any').includes(I.t('en', 'p.colors', {})), 'p.colors without a colour → p.any');

section('talk, session, child name');
eq(I.t('en', 'talk.animals', { animal: 'goat' }), 'Where is the goat?', 'en talk.animals');
eq(I.t('vi', 'talk.animals', { animal: 'goat' }), 'Con dê đâu rồi nhỉ?', 'vi talk.animals');
eq(I.t('vi', 'talk.animals', { animal: { kind: 'animal', value: 'tortoise' } }), 'Con rùa đâu rồi nhỉ?', 'vi talk.animals object param');
eq(I.t('en', 'talk.animals', { animal: 'animal_duck' }), 'Where is the duck?', 'talk.animals from a sprite id');
eq(I.t('en', 'talk.animals', {}), 'Which oasis animal is this?', 'talk.animals fallback');
eq(I.t('en', 'talk.sound', { animal: 'donkey' }), 'Who says hee-haw?', 'en talk.sound (sound from the animal)');
eq(I.t('en', 'talk.sound', { sound: 'hoot' }), 'Who says hoo-hoo?', 'en talk.sound (sound id)');
eq(I.t('vi', 'talk.sound', { animal: 'frog' }), 'Bạn nào kêu ộp ộp nhỉ?', 'vi talk.sound');
eq(I.t('en', 'talk.sound', { animal: 'camel' }), 'Which oasis animal is this?', 'talk.sound camel (no sound) → animalsAny');
eq(I.t('en', 'talk.intro'), 'Talk time! Mimo has a question.', 'en talk.intro');
eq(I.t('vi', 'talk.intro'), 'Giờ trò chuyện! Mimo hỏi bé nhé.', 'vi talk.intro');
eq(I.t('vi', 'ui.allDone', { stars: 12 }), 'Hoàn thành! 12 ngôi sao', 'vi allDone');
eq(I.t('en', 'session.done', { stars: 14 }, r0), 'What a builder! 14 stars! Hooray!', 'en session.done');
eq(I.t('vi', 'session.done', { stars: 14 }, r0), 'Bé xây tháp giỏi quá! 14 ngôi sao!', 'vi session.done');
eq(I.t('en', 'ui.welcome', { child: 'Mai' }), 'Hi Mai! I am Mimo the little monkey. Let’s build an oasis tower!', 'welcome with name');
eq(I.t('en', 'ui.welcome', { child: '' }), 'Hi! I am Mimo the little monkey. Let’s build an oasis tower!', 'welcome without name');
eq(I.t('vi', 'ui.welcome', { child: '' }), 'Chào bé! Mình là khỉ Mimo. Mình cùng xếp tháp ở ốc đảo nhé!', 'vi welcome without name');
eq(I.t('vi', 'ui.welcome', { child: 'Mai' }), 'Chào bé Mai! Mình là khỉ Mimo. Mình cùng xếp tháp ở ốc đảo nhé!', 'vi welcome with name');
for (const lang of I.langs) for (const k of ['great', 'session.done', 'talk.right', 'idle'])
  ok(I.raw(lang, k).some(s => s.includes('{child}')), `${lang} ${k} can praise the child by name`);
I.setChild('An');
ok(I.t('en', 'ui.welcome').indexOf('An') > 0, 'setChild is the default {child}');
ok(I.raw('en', 'great').map((s, i) => I.t('en', 'great', {}, () => (i + 0.5) / 7)).some(s => s.includes('An')), 'great uses the child name');
I.setChild('');
for (let i = 0; i < 7; i++) {
  const s = I.t('vi', 'great', {}, () => (i + 0.5) / 7);
  ok(clean(s) && !/bé \s|Bé !/.test(s), 'vi great without name reads well: ' + s);
}
for (const r of [() => NaN, () => 1, () => -3, { next: () => 2 }, 'x', () => { throw new Error('x'); }])
  ok(clean(I.t('en', 'praise', {}, r)), 'odd rng values still pick a variant');

section('names, sounds, words for every kind/value');
const VALUES = {
  color: COLORS,
  shape: SHAPES,
  size: ['big', 'small'],
  animal: ANIMALS,
  parity: ['odd', 'even'],
  number: Array.from({ length: 21 }, (_, i) => i),
  dots: Array.from({ length: 12 }, (_, i) => i + 1),
  stars: Array.from({ length: 12 }, (_, i) => i + 1),
  text: ['2 + 3', '7 − 2', '5', 'B', 'camel', 'odd'],
  word: ANIMALS.map(a => 'animal_' + a).concat(ANIMALS)
};
const LETTERS = new Set(('ABCDEFGHIJKLMNOPQRSTUVWXYZ' + 'ĂÂĐÊÔƠƯ').split(''));
VALUES.letter = Array.from(LETTERS).concat(Array.from(LETTERS).map(c => c.toLowerCase()));
VALUES.sum = []; VALUES.diff = [];
for (let a = 1; a <= 19; a++) for (let b = 1; a + b <= 20; b++) VALUES.sum.push(a + '+' + b);
for (let a = 1; a <= 10; a++) for (let b = 0; b <= a; b++) VALUES.diff.push(a + '−' + b);
eq(I.NAME_KINDS.join(','), 'color,shape,size,animal,number,dots,stars,letter,text,sum,diff,parity,word', 'NAME_KINDS');
for (const k of I.NAME_KINDS) ok(VALUES[k], `test covers name kind ${k}`);
function checkNameWords(lang, kind, v, where) {
  const n = I.name(lang, kind, v);
  ok(typeof n === 'string' && n.length > 0 && !/undefined|null|_/.test(n), `${lang} name ${kind} ${v}${where} (${n})`);
  if (['color', 'shape', 'animal', 'parity', 'size'].includes(kind) && lang === 'vi')
    ok(n !== v, `vi name ${kind} ${v} is translated (${n})`);
  if (kind === 'sum' || kind === 'diff' || kind === 'stars' || kind === 'dots') ok(!/\d/.test(n), `${lang} ${kind} ${v} spoken as words (${n})`);
  const w = I.words(lang, kind, v);
  ok(Array.isArray(w) && w.length > 0, `${lang} words ${kind} ${v}${where}`);
  ok(w.every(x => typeof x === 'string' && x === x.toLowerCase()), `${lang} words ${kind} ${v} are lower-case`);
  if (!['letter', 'text', 'sum', 'diff'].includes(kind) && !(lang === 'vi' && kind === 'number' && v === 0)) ok(w.includes(n.toLowerCase()), `${lang} words ${kind} ${v} include the name "${n}"`);
  if (lang === 'vi' && kind !== 'letter' && !(kind === 'text' && /^\p{L}$/u.test(v))) ok(w.every(x => w.includes(I.stripMarks(x).toLowerCase())), `vi words ${kind} ${v} include no-diacritic forms`);
  if (kind === 'number' || kind === 'stars' || kind === 'dots') ok(w.includes(String(v)), `${lang} words ${kind} ${v} include the digit`);
}
for (const lang of I.langs) for (const kind of Object.keys(VALUES)) for (const v of VALUES[kind]) checkNameWords(lang, kind, v, '');
const EN_ANIMAL = { camel: 'camel', donkey: 'donkey', owl: 'owl', goat: 'goat', frog: 'frog', duck: 'duck', fox: 'fennec fox',
  tortoise: 'tortoise' };   // DESIGN §6 (fox = fennec fox)
const VI_ANIMAL = { camel: 'con lạc đà', donkey: 'con lừa', owl: 'con cú', goat: 'con dê', frog: 'con ếch', duck: 'con vịt',
  fox: 'con cáo sa mạc', tortoise: 'con rùa' };   // DESIGN §6 (with classifier)
const CLUE_EN = { heehaw: 'says hee-haw', hoot: 'says hoo-hoo', maa: 'says maa', ribbit: 'says ribbit', quack: 'says quack' };
const CLUE_VI = { heehaw: 'kêu hí ha', hoot: 'kêu cú cú', maa: 'kêu be be', ribbit: 'kêu ộp ộp', quack: 'kêu cạp cạp' };   // DESIGN §6
const SHORT_EN = { heehaw: 'hee-haw', hoot: 'hoo-hoo', maa: 'maa maa', ribbit: 'ribbit ribbit', quack: 'quack quack' };
const SHORT_VI = { heehaw: 'hí ha', hoot: 'cú cú', maa: 'be be', ribbit: 'ộp ộp', quack: 'cạp cạp' };
// accepted spoken form of the short sound (the matcher turns "-" into a space)
const SAY = (x) => x.replace(/-/g, ' ');
eq(Object.keys(VI_ANIMAL).join(','), ANIMALS.join(','), 'test covers all 8 oasis animals');
eq(ANIMALS.filter(a => !CLUE_OF[a]).join(','), 'camel,fox,tortoise', 'camel, fox, tortoise have no sound question (DESIGN §5.1)');
eq(JSON.stringify(I.CLUE_OF), JSON.stringify(CLUE_OF), 'I18N.CLUE_OF mirrors OT.ANIMAL_SOUND');
eq(I.SOUND_IDS.join(','), CLUES.join(','), 'I18N.SOUND_IDS = heehaw, hoot, maa, ribbit, quack');
for (const a of ANIMALS) {
  eq(I.name('en', 'animal', a), EN_ANIMAL[a], 'en animal ' + a); eq(I.name('vi', 'animal', a), VI_ANIMAL[a], 'vi animal ' + a);
  const c = CLUE_OF[a];
  eq(I.sound('en', a), c ? CLUE_EN[c] : '', 'en sound ' + a); eq(I.sound('vi', a), c ? CLUE_VI[c] : '', 'vi sound ' + a);
  eq(I.sound('en', 'animal_' + a), c ? CLUE_EN[c] : '', 'sound from a sprite id ' + a);
  eq(I.hasSound(a), !!c, 'hasSound ' + a);
  if (c) for (const lang of I.langs) ok(clean(I.clue(lang, a)) && I.clue(lang, a) === I.clue(lang, c), `${lang} short sound for ${a}: ${I.clue(lang, a)}`);
  // every animal: a name and accepted spoken forms in both languages (with and without diacritics)
  for (const lang of I.langs) ok(I.words(lang, 'animal', a).length >= 4, `${lang} animal ${a} has spoken forms`);
  ok(I.words('en', 'animal', a).includes(EN_ANIMAL[a]), `en ${a} accepts "${EN_ANIMAL[a]}"`);
  ok(I.words('vi', 'animal', a).includes(VI_ANIMAL[a]) && I.words('vi', 'animal', a).includes(I.stripMarks(VI_ANIMAL[a])), `vi ${a} accepts "${VI_ANIMAL[a]}" with and without diacritics`);
  const bare = VI_ANIMAL[a].replace(/^con /, '');
  ok(I.words('vi', 'animal', a).includes(bare) && I.words('vi', 'animal', a).includes(I.stripMarks(bare)), `vi ${a} accepts bare "${bare}" with and without diacritics`);
  // the animal's own sound is an accepted answer ("hee haw!", "ộp ộp!"), with and without diacritics
  if (c) for (const lang of I.langs) {
    const sh = SAY((lang === 'en' ? SHORT_EN : SHORT_VI)[c]);
    ok(I.words(lang, 'animal', a).includes(sh) && I.words(lang, 'animal', a).includes(I.stripMarks(sh)), `${lang} ${a} accepts its sound "${sh}"`);
  }
}
// sound ids: the phrase, the short form, hasSound
for (const c of CLUES) {
  eq(I.sound('en', c), CLUE_EN[c], 'en sound id ' + c); eq(I.sound('vi', c), CLUE_VI[c], 'vi sound id ' + c);
  eq(I.clue('en', c), SHORT_EN[c], 'en short sound ' + c); eq(I.clue('vi', c), SHORT_VI[c], 'vi short sound ' + c);
  ok(I.hasSound(c), 'hasSound(sound id) ' + c);
}
ok(new Set(Object.values(CLUE_EN)).size === 5 && new Set(Object.values(CLUE_VI)).size === 5, 'every sound is different');
for (const lang of I.langs) for (const c of CLUES) {
  // a sound never names its own animal (except the VI owl's real "cú cú")
  const a = Object.keys(CLUE_OF).find(x => CLUE_OF[x] === c), bare = I.name(lang, 'animal', a).replace(/^con /, '');
  if (!GIVEAWAY_OK(lang, a)) ok(I.sound(lang, c).indexOf(bare) < 0 && I.clue(lang, c).indexOf(bare) < 0, `${lang} sound ${c} does not name the ${a}`);
}
eq(I.sound('en', 'zebra'), '', 'unknown animal has no sound');
eq(I.sound('en', null), '', 'null → no sound');
ok(!I.hasSound('camel') && !I.hasSound('fox') && !I.hasSound('tortoise') && !I.hasSound('zzz'), 'camel / fox / tortoise / unknown have no sound');
ok(['moo', 'oink', 'baa', 'cluck', 'neigh', 'meow', 'cow', 'pig', 'hen'].every(x => !I.hasSound(x)), 'no farm sounds / animals left');
ok(I.words('vi', 'animal', 'donkey').includes('hí ha') && I.words('vi', 'animal', 'donkey').includes('hi ha') &&
  I.words('vi', 'animal', 'frog').includes('op op') && I.words('vi', 'animal', 'owl').includes('cú cú') && I.words('vi', 'animal', 'goat').includes('be be'),
  'vi sound words accepted ("hí ha", "hi ha", "op op", "cú cú", "be be")');
ok(I.words('en', 'animal', 'fox').includes('fox') && I.words('en', 'animal', 'fox').includes('fennec') &&
  I.words('en', 'animal', 'tortoise').includes('turtle') && I.words('en', 'animal', 'donkey').includes('hee haw') &&
  I.words('en', 'animal', 'donkey').includes('heehaw') && I.words('en', 'animal', 'owl').includes('hoot') &&
  I.words('en', 'animal', 'frog').includes('froggy') && I.words('en', 'animal', 'camel').includes('baby camel'),
  'en fox / fennec / turtle / hee haw / heehaw / hoot / froggy / baby camel');
ok(I.words('vi', 'animal', 'fox').includes('con cáo') && I.words('vi', 'animal', 'fox').includes('cao') &&
  I.words('vi', 'animal', 'owl').includes('cú mèo') && I.words('vi', 'animal', 'camel').includes('lac da'),
  'vi fox accepts "con cáo" / "cao", owl "cú mèo", camel "lac da"');
// no spoken form is shared by two animals (per language)
for (const lang of I.langs) {
  const owner = {};
  for (const a of ANIMALS) for (const w of I.words(lang, 'animal', a)) {
    ok(!owner[w] || owner[w] === a, `${lang} form "${w}" belongs to one animal only (${owner[w]} / ${a})`);
    owner[w] = a;
  }
}
eq(I.name('en', 'animal', 'animal_owl'), 'owl', 'animal from sprite id');
eq(I.name('vi', 'animal', 'animal_tortoise'), 'con rùa', 'vi animal from sprite id');
eq(I.name('vi', 'color', 'pink'), 'màu hồng', 'vi pink');
eq(I.name('vi', 'shape', 'heart'), 'hình trái tim', 'vi heart');
eq(I.name('en', 'shape', 'rect'), 'rectangle', 'en rect');
eq(I.name('vi', 'shape', 'oval'), 'hình bầu dục', 'vi oval');
eq(I.name('en', 'size', 'small'), 'small', 'en small');
eq(I.name('vi', 'size', 'big'), 'to', 'vi big');
eq(I.name('en', 'number', 7), 'seven', 'en 7');
eq(I.name('vi', 'number', 15), 'mười lăm', 'vi 15');
eq(I.name('en', 'dots', 1), 'one date', 'en dots 1');
eq(I.name('en', 'dots', 3), 'three dates', 'en dots 3');
eq(I.name('vi', 'dots', 3), 'ba quả chà là', 'vi dots 3 (DESIGN §6)');
eq(I.name('en', 'stars', 3), 'three stars', 'en stars 3');
eq(I.name('vi', 'stars', 3), 'ba ngôi sao', 'vi stars 3');
eq(I.name('vi', 'letter', 'B'), 'bờ', 'vi letter B phonics');
eq(I.name('vi', 'letter', 'K'), 'ca', 'vi letter K');
eq(I.name('vi', 'letter', 'Y'), 'i dài', 'vi letter Y');
eq(I.name('en', 'sum', '2+3'), 'two plus three', 'en sum');
eq(I.name('vi', 'diff', '7−2'), 'bảy trừ hai', 'vi diff');
eq(I.name('vi', 'parity', 'odd'), 'lẻ', 'vi odd');
eq(I.name('vi', 'word', 'animal_duck'), 'vịt', 'vi word from sprite id');
eq(I.name('en', 'word', 'animal_goat'), 'goat', 'en word from sprite id');
eq(I.name('vi', 'word', 'camel'), 'lạc đà', 'vi word from an animal / en id');
eq(I.name('en', 'word', 'rùa'), 'tortoise', 'en word from the vi word (same id)');
eq(I.name('en', 'word', 'fox'), 'fox', 'en first-letter word for the fennec fox is plain "fox"');
eq(I.name('vi', 'word', 'fox'), 'cáo', 'vi first-letter word for the fox is plain "cáo"');
eq(I.name('en', 'word', 'mango_cloud'), 'mango cloud', 'unknown word id → readable string');
ok(I.words('en', 'color', 'blue').includes('blew'), 'blue/blew');
ok(I.words('vi', 'number', 2).includes('hài'), 'hai/hài');
ok(I.words('vi', 'color', 'red').includes('mau do'), 'words include stripped forms');
ok(I.words('en', 'dots', 3).includes('three dots') && I.words('en', 'dots', 3).includes('three dates') &&
  I.words('vi', 'dots', 3).includes('ba cham') && I.words('vi', 'dots', 3).includes('ba chà là') && I.words('vi', 'dots', 3).includes('ba qua cha la'),
  'dots words: "three dots/dates", "ba cham", "ba chà là", "ba qua cha la"');
ok(!I.words('en', 'dots', 3).some(w => /egg/.test(w)) && !I.words('vi', 'dots', 3).some(w => /trứng|trung/.test(w)), 'dots words: no eggs left');
ok(I.words('vi', 'word', 'vịt').includes('con vịt') && I.words('vi', 'word', 'vịt').includes('vit'), 'vi word vịt accepts animal forms');
ok(I.words('en', 'size', 'small').includes('little') && I.words('en', 'size', 'small').includes('small'), 'size small words');
ok(I.words('vi', 'size', 'big').includes('khối to') && !I.words('vi', 'size', 'big').some(w => /bánh|tầng|thùng/.test(w)), 'vi size words talk about khối');
// initial words: the default list and a content-style list with arbitrary ids both work
for (const lang of I.langs) for (const e of sb.OT.WORDS[lang]) {
  eq(I.name(lang, 'word', e.word), e.word, `${lang} word ${e.word}`);
  ok(I.words(lang, 'word', e.word).length > 1, `${lang} words for word ${e.word} include the animal forms`);
  const first = e.word.normalize('NFD').replace(/[̣̀́̃̉]/g, '').normalize('NFC').charAt(0).toUpperCase();
  ok(first === e.initial, `${lang} word ${e.word} starts with ${e.initial} (tone marks ignored)`);
}
ok(!sb.OT.WORDS.vi.some(w => /^(ch|kh|nh|th|ph|tr|gh|ng)/.test(w.word)), 'vi default initial words skip digraphs');
eq(sb.OT.WORDS.en.map(w => w.word).join(','), 'camel,donkey,owl,goat,frog,duck,fox,tortoise', 'en default initial words (DESIGN §5.1)');
eq(sb.OT.WORDS.vi.map(w => w.word).join(','), 'lạc đà,lừa,cú,dê,ếch,vịt,cáo,rùa', 'vi default initial words (DESIGN §5.1)');
eq(sb.OT.WORDS.vi.map(w => w.initial).join(''), 'LLCDÊVCR', 'vi default initials (ếch → Ê)');
(function () {
  const sbw = makeSandbox();
  sbw.OT = { WORDS: { en: [{ id: 'w_camel', word: 'camel', initial: 'C', sprite: 'animal_camel' }, { id: 'w_leaf', word: 'leaf', initial: 'L' }],
    vi: [{ id: 'w_camel', word: 'lạc đà', initial: 'L', sprite: 'animal_camel' }, { id: 'w_leaf', word: 'lá', initial: 'L' }] } };
  const I2 = load(sbw, ['i18n.js']).I18N;
  eq(I2.name('en', 'word', 'w_leaf'), 'leaf', 'content word id → word (en)');
  eq(I2.name('vi', 'word', 'w_leaf'), 'lá', 'content word id → word (vi)');
  eq(I2.name('vi', 'word', 'leaf'), 'lá', 'en word → vi word via the shared id');
  ok(I2.words('vi', 'word', 'w_camel').includes('con lạc đà'), 'content word with an animal sprite accepts the animal forms');
  ok(I2.words('vi', 'word', 'w_leaf').includes('la'), 'content word: stripped form');
  eq(I2.sayStack('en', { nameKind: 'word', nameValue: 'w_leaf', n: 2, topic: 'initial', promptKey: 'p.initial', params: { letter: 'L' } }, r0),
    'L is for leaf!', 'sayStack with a content word id');
  eq(I2.sayWrong('vi', { nameKind: 'word', nameValue: 'w_camel', topic: 'initial', promptKey: 'p.initial', params: { letter: 'D' } }, r0),
    'Tưng! Lạc đà, chữ L. Tìm chữ D nhé!', 'sayWrong uses the entry initial');
  sbw.OT.WORDS = [{ id: 'x1', en: 'palm', vi: { word: 'cây cọ', initial: 'C' } }];
  eq(I2.name('en', 'word', 'x1') + '/' + I2.name('vi', 'word', 'x1'), 'palm/cây cọ', 'array-of-{id, en, vi} word list');
})();
for (const lang of I.langs) for (const kind of I.NAME_KINDS) for (const v of [undefined, null, '', {}, 'zzz', -1, 999]) {
  let n, w;
  try { n = I.name(lang, kind, v); w = I.words(lang, kind, v); } catch (e) { n = null; }
  ok(typeof n === 'string' && Array.isArray(w), `${lang} name/words ${kind} ${JSON.stringify(v)} do not throw`);
}

// ------------------------------------------------------------------ tower lines
section('sayStack: SHORT exact lines (name + a tiny sound / tower height)');
const S = (lang, ev, r) => I.sayStack(lang, ev, r || r0);
eq(S('en', { nameKind: 'color', nameValue: 'red', n: 1 }), 'Red! Plonk!', 'en stack colour (first block)');
eq(S('vi', { nameKind: 'color', nameValue: 'red', n: 1 }), 'Màu đỏ! Cộp!', 'vi stack colour (first block)');
eq(S('en', { nameKind: 'color', nameValue: 'red', n: 2 }), 'Red! Two blocks tall!', 'en stack colour counts the tower (DESIGN §6)');
eq(S('vi', { nameKind: 'color', nameValue: 'red', n: 2 }), 'Màu đỏ! Tháp cao hai tầng rồi!', 'vi stack colour counts the tower (DESIGN §6)');
eq(S('en', { nameKind: 'color', nameValue: 'red', n: 3 }, r9), 'Yes, red! Three blocks tall!', 'en stack.tall [1]');
eq(S('en', { nameKind: 'color', nameValue: 'red' }), 'Red! Plonk!', 'no n → no height');
eq(S('en', { nameKind: 'shape', nameValue: 'star' }, () => 0.5), 'Star! Yes!', 'en stack shape');
eq(S('vi', { nameKind: 'shape', nameValue: 'heart', n: 3 }), 'Hình trái tim! Tháp cao ba tầng rồi!', 'vi stack shape + height');
eq(S('en', { nameKind: 'dots', nameValue: 3, n: 2 }), 'Three dates! Plonk!', 'en stack dots (no height: numbers never collide)');
eq(S('vi', { nameKind: 'dots', nameValue: 1, n: 2 }, () => 0.9), 'Đúng rồi, một quả chà là!', 'vi stack dots');
eq(S('en', { nameKind: 'number', nameValue: 3, n: 3, promptKey: 'p.countUp', params: { n: 3 } }), 'Three! Plonk!', 'en stack count-up');
eq(S('vi', { nameKind: 'number', nameValue: 3, n: 3, promptKey: 'p.countUp', params: { n: 3 } }), 'Số ba! Cộp!', 'vi stack count-up');
eq(S('en', { nameKind: 'animal', nameValue: 'camel', n: 1 }), 'Camel! Hello, friend!', 'en stack animal');
eq(S('vi', { nameKind: 'animal', nameValue: 'camel', n: 1 }), 'Con lạc đà! Chào bạn nhé!', 'vi stack animal');
eq(S('vi', { nameKind: 'animal', nameValue: 'tortoise', n: 1 }, r9), 'Đúng rồi, con rùa!', 'vi stack tortoise [1]');
eq(S('en', { nameKind: 'animal', nameValue: 'fox', n: 1 }, r9), 'Yes, the fennec fox!', 'en stack fennec fox [1]');
eq(S('en', { nameKind: 'animal', nameValue: 'goat', n: 2 }), 'Goat! Two blocks tall!', 'en stack goat + height');
eq(S('en', { nameKind: 'animal', nameValue: 'donkey', promptKey: 'p.sound', params: { animal: 'donkey', sound: 'heehaw' }, n: 3 }), 'The donkey! Hee-haw!', 'en stack by sound');
eq(S('vi', { nameKind: 'animal', nameValue: 'goat', promptKey: 'p.sound', params: { sound: 'maa' } }), 'Con dê! Be be!', 'vi stack by sound');
eq(S('vi', { nameKind: 'animal', nameValue: 'owl', promptKey: 'p.sound', params: { sound: 'hoot' } }), 'Con cú! Cú cú!', 'vi stack by sound (owl)');
eq(S('vi', { nameKind: 'animal', nameValue: 'frog', promptKey: 'p.sound', params: { sound: 'ribbit' } }), 'Con ếch! Ộp ộp!', 'vi stack by sound (frog)');
eq(S('en', { nameKind: 'animal', nameValue: 'owl', promptKey: 'p.sound', params: { animal: 'owl' } }, r9), 'Yes, the owl! Hoo-hoo!', 'en stack by sound [1]');
eq(S('en', { nameKind: 'size', nameValue: 'big' }), 'Big block! Plonk!', 'en stack size');
eq(S('vi', { nameKind: 'size', nameValue: 'small' }), 'Khối nhỏ! Cộp!', 'vi stack size');
eq(S('en', { nameKind: 'letter', nameValue: 'B' }), 'Letter B! Plonk!', 'en stack letter');
eq(V.spoken('en', S('en', { nameKind: 'letter', nameValue: 'B' })), 'Letter bee! Plonk!', 'en letter B spoken "bee"');
eq(S('vi', { nameKind: 'letter', nameValue: 'B' }), 'Chữ B! Cộp!', 'vi stack letter');
eq(V.spoken('vi', S('vi', { nameKind: 'letter', nameValue: 'B' })), 'Chữ bờ! Cộp!', 'vi stack letter spoken with phonics');
eq(S('en', { nameKind: 'letter', nameValue: 'b', topic: 'lower', promptKey: 'p.lower', params: { letter: 'B' }, n: 2 }), 'Small b! Plonk!', 'en stack lower (no height)');
eq(V.spoken('en', 'Small b! Plonk!'), 'Small bee! Plonk!', 'en small b spoken "small bee"');
eq(S('vi', { nameKind: 'letter', nameValue: 'b', topic: 'lower', promptKey: 'p.lower', params: { letter: 'B' } }), 'Chữ b thường! Cộp!', 'vi stack lower');
eq(S('en', { nameKind: 'word', nameValue: 'duck', topic: 'initial', promptKey: 'p.initial', params: { letter: 'D' } }), 'D is for duck!', 'en stack initial');
eq(V.spoken('en', 'D is for duck!'), 'dee is for duck!', 'en "D is for" spoken with the letter name');
eq(S('vi', { nameKind: 'animal', nameValue: 'tortoise', topic: 'initial', promptKey: 'p.initial', params: { letter: 'R' }, n: 2 }), 'Chữ R, rùa!', 'vi stack initial (animal block)');
eq(S('en', { nameKind: 'animal', nameValue: 'fox', topic: 'initial', promptKey: 'p.initial', params: { letter: 'F' } }), 'F is for fox!', 'en stack initial fox');
eq(S('en', { nameKind: 'number', nameValue: 5, topic: 'add', promptKey: 'p.add', params: { a: 2, b: 3 }, n: 2 }), '2 + 3 is five!', 'en stack add');
eq(S('vi', { nameKind: 'number', nameValue: 4, topic: 'sub', promptKey: 'p.sub', params: { a: 7, b: 3, op: '−' } }), '7 − 3 bằng bốn!', 'vi stack sub');
eq(S('en', { nameKind: 'number', nameValue: 7, topic: 'oddeven', promptKey: 'p.oddeven', params: { parity: 'odd' } }), 'Seven is odd!', 'en stack oddeven');
eq(S('vi', { nameKind: 'number', nameValue: 8, topic: 'oddeven', promptKey: 'p.oddeven', params: { parity: 'even' } }), 'Tám là số chẵn!', 'vi stack oddeven');
eq(S('en', { block: { kind: 'color', value: 'green', color: 'green', nameKind: 'color', nameValue: 'green' } }), 'Green! Plonk!', 'stack from ev.block');

section('sayTowerDone: count the whole tower, then the golden mango');
eq(I.sayTowerDone('en', 4, r0), 'One, two, three, four! We reached the golden mango!', 'en tower of 4 (DESIGN §6)');
eq(I.sayTowerDone('vi', 4, r0), 'Một, hai, ba, bốn! Tới quả xoài vàng rồi!', 'vi tower of 4');
eq(I.sayTowerDone('en', 1, r0), 'One! We reached the golden mango!', 'en tower of 1');
eq(I.sayTowerDone('en', { n: 2 }, r9), 'One, two! Up to the golden mango!', 'en {n} event + variant');
eq(I.sayTowerDone('en', null, r0), 'We reached the golden mango!', 'no n → towerDone');
for (const lang of I.langs) for (let n = 1; n <= 6; n++) {
  const t = I.sayTowerDone(lang, n, r0);
  ok(clean(t) && positive(t) && nWords(t) <= 12, `${lang} sayTowerDone ${n}: ${t}`);
  ok(t.split(',').length === n, `${lang} sayTowerDone ${n} counts every block`);
}

section('sayWrong: SHORT exact lines (names what bonked off, repeats the goal)');
const Wr = (lang, ev, r) => I.sayWrong(lang, ev, r || r0);
eq(Wr('en', { nameKind: 'color', nameValue: 'blue', want: { kind: 'color', value: 'red' }, promptKey: 'p.colors', params: { color: 'red' } }),
  'Clack! That’s blue. Find red!', 'en wrong colour');
eq(Wr('vi', { nameKind: 'color', nameValue: 'blue', want: { kind: 'color', value: 'red' }, promptKey: 'p.colors', params: { color: 'red' } }),
  'Tưng! Khối màu xanh dương. Tìm màu đỏ nhé!', 'vi wrong colour');
eq(Wr('en', { nameKind: 'color', nameValue: 'blue', want: { kind: 'color', value: 'red' } }, r9), 'Boing! That’s blue. Let’s find red!', 'en wrong colour [1]');
eq(Wr('en', { nameKind: 'shape', nameValue: 'oval', promptKey: 'p.shapes', params: { shape: 'star' } }), 'Clack! That’s an oval. Find the star!', 'en wrong shape (goal from params)');
eq(Wr('vi', { nameKind: 'shape', nameValue: 'circle', want: { kind: 'shape', value: 'star' } }), 'Tưng! Khối hình tròn. Tìm hình ngôi sao nhé!', 'vi wrong shape');
eq(Wr('en', { nameKind: 'dots', nameValue: 2, want: { kind: 'dots', value: 3 }, promptKey: 'p.count', params: { n: 3 } }), 'Clack! That’s two dates. Find three dates!', 'en wrong dots');
eq(Wr('vi', { nameKind: 'dots', nameValue: 2, promptKey: 'p.count', params: { n: 3 } }), 'Tưng! Hai quả chà là. Tìm ba quả chà là nhé!', 'vi wrong dots');
eq(Wr('en', { nameKind: 'number', nameValue: 3, promptKey: 'p.countUp', params: { n: 2 } }), 'Clack! That’s three. Find number two!', 'en wrong count-up');
eq(Wr('en', { nameKind: 'animal', nameValue: 'frog', want: { kind: 'animal', value: 'camel' }, promptKey: 'p.animals', params: { animal: 'camel' } }),
  'Clack! That’s the frog. Find the camel!', 'en wrong animal');
eq(Wr('vi', { nameKind: 'animal', nameValue: 'frog', want: { kind: 'animal', value: 'fox' } }), 'Tưng! Con ếch. Tìm con cáo sa mạc nhé!', 'vi wrong animal');
eq(Wr('en', { nameKind: 'animal', nameValue: 'goat', want: { kind: 'animal', value: 'donkey' }, promptKey: 'p.sound', params: { animal: 'donkey', sound: 'heehaw' } }),
  'Clack! That’s the goat. Who says hee-haw?', 'en wrong sound ask (never names the answer)');
eq(Wr('vi', { nameKind: 'animal', nameValue: 'goat', promptKey: 'p.sound', params: { sound: 'ribbit' } }), 'Tưng! Con dê. Bạn nào kêu ộp ộp nhỉ?', 'vi wrong sound ask (sound id only)');
eq(Wr('en', { nameKind: 'size', nameValue: 'small', promptKey: 'p.size', params: { size: 'big' } }), 'Clack! That’s the small one. Find the big one!', 'en wrong size');
eq(Wr('vi', { nameKind: 'size', nameValue: 'small', promptKey: 'p.size', params: { size: 'big' } }), 'Tưng! Khối nhỏ. Tìm khối to nhé!', 'vi wrong size');
eq(Wr('en', { nameKind: 'letter', nameValue: 'C', promptKey: 'p.letters', params: { letter: 'B' } }), 'Clack! That’s letter C. Find letter B!', 'en wrong letter');
eq(Wr('vi', { nameKind: 'letter', nameValue: 'C', promptKey: 'p.letters', params: { letter: 'B' } }), 'Tưng! Chữ C. Tìm chữ B nhé!', 'vi wrong letter');
eq(Wr('en', { nameKind: 'letter', nameValue: 'd', topic: 'lower', promptKey: 'p.lower', params: { letter: 'B' } }), 'Clack! That’s small d. Find small b!', 'en wrong lower');
eq(Wr('vi', { nameKind: 'letter', nameValue: 'd', topic: 'lower', promptKey: 'p.lower', params: { letter: 'B' } }), 'Tưng! Chữ d thường. Tìm chữ b thường nhé!', 'vi wrong lower');
eq(Wr('en', { nameKind: 'word', nameValue: 'owl', topic: 'initial', promptKey: 'p.initial', params: { letter: 'C' } }),
  'Clack! O is for owl. Find letter C!', 'en wrong initial');
eq(Wr('vi', { nameKind: 'word', nameValue: 'goat', topic: 'initial', promptKey: 'p.initial', params: { letter: 'T' } }),
  'Tưng! Dê, chữ D. Tìm chữ T nhé!', 'vi wrong initial');
eq(Wr('en', { nameKind: 'number', nameValue: 6, topic: 'add', promptKey: 'p.add', params: { a: 2, b: 3 } }), 'Clack! That’s six. What is 2 + 3?', 'en wrong add (answer not given away)');
eq(Wr('vi', { nameKind: 'number', nameValue: 6, topic: 'add', promptKey: 'p.add', params: { a: 2, b: 3 } }), 'Tưng! Số sáu. 2 + 3 bằng mấy?', 'vi wrong add');
eq(Wr('en', { nameKind: 'number', nameValue: 4, topic: 'oddeven', promptKey: 'p.oddeven', params: { parity: 'odd' } }), 'Clack! Four is even. Find an odd one!', 'en wrong oddeven');
eq(Wr('vi', { nameKind: 'number', nameValue: 4, topic: 'oddeven', promptKey: 'p.oddeven', params: { parity: 'odd' } }), 'Tưng! Bốn là số chẵn. Tìm số lẻ nhé!', 'vi wrong oddeven');
eq(Wr('en', { nameKind: 'number', nameValue: 1, topic: 'oddeven', promptKey: 'p.add', params: { a: 2, b: 1 } }), 'Clack! That’s one. What is 2 + 1?', 'en wrong: a sum ask inside the odd/even chapter');
eq(I.t('en', 'talk.count'), 'How many dates?', 'en talk.count');
eq(I.t('vi', 'talk.count'), 'Có mấy quả chà là nào?', 'vi talk.count');
ok(/^(Clack|Boing)! /.test(Wr('en', { nameKind: 'color', nameValue: 'blue', want: { kind: 'color', value: 'red' } }, () => 0.1)), 'wrong lines start with a bonk word');
ok(clean(Wr('en', {})) && clean(Wr('vi', null)), 'wrong without an event');

section('sayTap: just the name');
const Tp = (lang, k, v) => I.sayTap(lang, { nameKind: k, nameValue: v });
eq(Tp('en', 'color', 'blue'), 'Blue!', 'en tap colour'); eq(Tp('vi', 'color', 'blue'), 'Màu xanh dương!', 'vi tap colour');
eq(Tp('en', 'shape', 'triangle'), 'Triangle!', 'en tap shape'); eq(Tp('vi', 'shape', 'triangle'), 'Hình tam giác!', 'vi tap shape');
eq(Tp('en', 'dots', 1), 'One date!', 'en tap dots'); eq(Tp('vi', 'dots', 4), 'Bốn quả chà là!', 'vi tap dots');
eq(Tp('en', 'number', 9), 'Nine!', 'en tap number'); eq(Tp('vi', 'number', 9), 'Số chín!', 'vi tap number');
eq(Tp('en', 'animal', 'donkey'), 'Donkey!', 'en tap animal'); eq(Tp('vi', 'animal', 'donkey'), 'Con lừa!', 'vi tap animal');
eq(Tp('en', 'animal', 'fox'), 'Fennec fox!', 'en tap fox'); eq(Tp('vi', 'animal', 'fox'), 'Con cáo sa mạc!', 'vi tap fox');
eq(Tp('en', 'size', 'big'), 'Big block!', 'en tap size'); eq(Tp('vi', 'size', 'big'), 'Khối to!', 'vi tap size');
eq(Tp('en', 'letter', 'B'), 'Letter B!', 'en tap letter'); eq(Tp('vi', 'letter', 'b'), 'Chữ b thường!', 'vi tap small letter');
eq(Tp('en', 'sum', '2+3'), '2 + 3!', 'en tap sum'); eq(Tp('en', 'word', 'goat'), 'Goat!', 'en tap word');
eq(Tp('en', 'parity', 'odd'), 'Odd!', 'en tap parity'); eq(Tp('vi', 'parity', 'odd'), 'Số lẻ!', 'vi tap parity');
eq(I.sayGrab('en', { block: { kind: 'animal', value: 'camel', animal: 'camel', nameKind: 'animal', nameValue: 'camel' } }), 'Camel!', 'sayGrab = sayTap, from ev.block');
eq(I.phrase('en', 'color', 'red'), 'the red block', 'phrase en'); eq(I.phrase('vi', 'color', 'red'), 'khối màu đỏ', 'phrase vi');

section('sayStack / sayWrong / sayTap for every topic and value (both languages)');
const ASK_SETS = {
  colors: COLORS.map(c => ({ promptKey: 'p.colors', params: { color: c }, kind: 'color', value: c })),
  shapes: SHAPES.map(s => ({ promptKey: 'p.shapes', params: { shape: s }, kind: 'shape', value: s })),
  size: ['big', 'small'].map(s => ({ promptKey: 'p.size', params: { size: s, color: 'red' }, kind: 'size', value: s })),
  count: Array.from({ length: 12 }, (_, i) => ({ promptKey: 'p.count', params: { n: i + 1 }, kind: 'dots', value: i + 1 }))
    .concat(Array.from({ length: 6 }, (_, i) => ({ promptKey: 'p.countUp', params: { n: i + 1 }, kind: 'number', value: i + 1 }))),
  animals: ANIMALS.map(a => ({ promptKey: 'p.animals', params: { animal: a }, kind: 'animal', value: a }))
    .concat(SOUND_ANIMALS.map(a => ({ promptKey: 'p.sound', params: { animal: a, sound: CLUE_OF[a] }, kind: 'animal', value: a }))),
  letters: LETTERS_EN.map(l => ({ promptKey: 'p.letters', params: { letter: l }, kind: 'letter', value: l })),
  lower: LETTERS_EN.map(l => ({ promptKey: 'p.lower', params: { letter: l, lower: l.toLowerCase() }, kind: 'letter', value: l.toLowerCase() })),
  initial: ANIMALS.map(a => ({ promptKey: 'p.initial', params: { letter: 'X' }, kind: 'word', value: a })),
  add: [[2, 3], [4, 4], [9, 9], [1, 0]].map(([a, b]) => ({ promptKey: 'p.add', params: { a, b, text: a + ' + ' + b }, kind: 'number', value: a + b })),
  sub: [[7, 2], [5, 5], [10, 1]].map(([a, b]) => ({ promptKey: 'p.sub', params: { a, b, text: a + ' − ' + b }, kind: 'number', value: a - b })),
  oddeven: [1, 2, 7, 12, 19, 20].map(n => ({ promptKey: 'p.oddeven', params: { parity: n % 2 ? 'odd' : 'even' }, kind: 'number', value: n }))
};
for (const topic of TOPICS) for (const lang of I.langs) {
  const set = ASK_SETS[topic];
  for (let i = 0; i < set.length; i++) {
    const a = set[i], other = set[(i + 1) % set.length];
    for (let v = 0; v < 3; v++) {
      const rng = () => (v + 0.5) / 3;
      const st = I.sayStack(lang, { topic, nameKind: a.kind, nameValue: a.value, n: 1 + (i % 5), promptKey: a.promptKey, params: a.params }, rng);
      ok(clean(st) && positive(st) && nWords(st) <= (lang === 'en' ? 7 : 9), `${lang} ${topic} stack ${a.value} is short: ${st}`);
      ok(!I.raw(lang, 'praise').includes(st), `${lang} ${topic} stack names something: ${st}`);
      const wr = I.sayWrong(lang, { topic, nameKind: other.kind, nameValue: other.value, want: { kind: a.kind, value: a.value },
        promptKey: a.promptKey, params: a.params, streak: v }, rng);
      // vi counts syllables ('mười hai quả chà là' = 5): two more allowed for the two-syllable 'chà là'
      ok(clean(wr) && positive(wr) && nWords(wr) <= (a.promptKey === 'p.sound' ? 13 : lang === 'en' ? 10 : 15), `${lang} ${topic} wrong ${other.value} for ${a.value} is short: ${wr}`);
      ok(wr.split(/[.!?]\s/).length >= 2, `${lang} ${topic} wrong names the block AND repeats the goal: ${wr}`);
      if (topic === 'add' || topic === 'sub') ok(!new RegExp('(^|[^\\p{L}])' + I.name(lang, 'number', a.value) + '([^\\p{L}]|$)', 'u').test(wr.split(I.name(lang, 'number', other.value)).join(' ')) || a.value === other.value, `${lang} ${topic} wrong never gives the answer: ${wr}`);
      if (a.promptKey === 'p.sound') ok(nWords(wr) <= (lang === 'en' ? 12 : 13), `${lang} clue wrong is short: ${wr}`);
      if (a.promptKey === 'p.sound' && !GIVEAWAY_OK(lang, a.value)) ok(wr.toLowerCase().indexOf(I.name(lang, 'animal', a.value).replace(/^con /, '')) < 0, `${lang} sound wrong never names the answer: ${wr}`);
      const tp = I.sayTap(lang, { nameKind: a.kind, nameValue: a.value });
      ok(clean(tp) && positive(tp) && nWords(tp) <= (lang === 'vi' ? 5 : 4), `${lang} ${topic} tap ${a.value}: ${tp}`);
    }
  }
}

section('garbage events never throw, never print junk');
for (const lang of I.langs) for (const fn of ['sayStack', 'sayWrong', 'sayTap', 'sayFound', 'sayGrab', 'sayMismatch'])
  for (const ev of [undefined, null, {}, 7, 'x', { nameKind: 'zzz', nameValue: {} }, { nameKind: 'color' }, { want: 3, params: 'x' },
    { nameKind: 'animal', nameValue: 'unicorn', n: 'x' }, { nameKind: 'number', nameValue: NaN, n: -2 }, { block: 5 }, { topic: 'add', params: { a: 'x' } }]) {
    let s;
    try { s = I[fn](lang, ev, r0); } catch (e) { s = 'THROW ' + e.message; }
    ok(clean(s) && positive(s), `${lang} ${fn}(${JSON.stringify(ev)}) → ${s}`);
  }

section('lines for every round content.js makes');
(function () {
  const sbc = makeSandbox();
  sbc.OT = {};
  let C, ok1 = true;
  try { C = load(sbc, ['rng.js', 'i18n.js', 'content.js']); } catch (e) { ok1 = false; console.log('   (content.js does not load yet: ' + e.message + ')'); }
  if (!ok1 || !C.Content || !C.Content.makeRound) return;
  const I3 = C.I18N;
  let probe = null;
  try { probe = C.Content.makeRound('colors', { age: 4, lang: 'en', rng: new C.RNG(1), roundIndex: 0 }); } catch (e) { /* old content */ }
  if (JSON.stringify(C.ANIMALS) !== JSON.stringify(ANIMALS)) {
    console.log('   (content.js still has the old animals — content round checks skipped; run again after its rewrite)');
    return;
  }
  if (!probe || !Array.isArray(probe.asks) || !probe.asks[0] || !Array.isArray(probe.asks[0].choices)) {
    console.log('   (content.js still makes hide-and-seek rounds — tower round checks skipped; run again after the rewrite)');
    return;
  }
  ok(JSON.stringify(C.ANIMALS) === JSON.stringify(ANIMALS), 'content OT.ANIMALS = the oasis animals');
  if (C.ANIMAL_SOUND) for (const a of ANIMALS) {
    eq(!!C.ANIMAL_SOUND[a], I3.hasSound(a), `content ANIMAL_SOUND agrees for ${a}`);
    if (C.ANIMAL_SOUND[a]) eq(C.ANIMAL_SOUND[a], CLUE_OF[a], `content ANIMAL_SOUND sound id for ${a}`);
  }
  for (const lang of I3.langs) {
    const list = Array.isArray(C.WORDS && C.WORDS[lang]) ? C.WORDS[lang] : [];
    for (const e of list) {
      const id = e.id != null ? e.id : e.word;
      const w = I3.name(lang, 'word', id);
      ok(clean(w), `${lang} content word ${JSON.stringify(id)} has a name (${w})`);
      ok(I3.words(lang, 'word', id).length > 0, `${lang} content word ${JSON.stringify(id)} has spoken forms`);
    }
  }
  const seen = new Set();
  let rounds = 0, lines = 0;
  for (let age = 3; age <= 7; age++) for (const lang of I3.langs) {
    const topics = TOPICS.filter(t => (C.AGE_TOPICS && Object.values(C.AGE_TOPICS).some(l => l.includes(t))) || true);
    for (const topic of topics) for (let ri = 0; ri < 4; ri++) for (let seed = 1; seed <= 3; seed++) {
      let r;
      try { r = C.Content.makeRound(topic, { age, lang, rng: new C.RNG(seed * 97 + ri + age * 13), roundIndex: ri, surprise: null }); }
      catch (e) { continue; }   // a topic that does not exist for this age
      if (!r || !Array.isArray(r.asks)) continue;
      rounds++;
      r.asks.forEach((ask, k) => {
        const P = I3.t(lang, ask.promptKey, ask.params, r0);
        ok(clean(P) && positive(P) && !I3.raw(lang, 'p.any').includes(P), `${lang} age ${age} ${topic} r${ri} prompt ${ask.promptKey} ${JSON.stringify(ask.params)}: ${P}`);
        const right = ask.choices[ask.answer];
        const base = { topic, promptKey: ask.promptKey, params: ask.params };
        const st = I3.sayStack(lang, Object.assign({ nameKind: right.nameKind, nameValue: right.nameValue, block: right, n: k + 1 }, base), r0);
        ok(clean(st) && positive(st) && !I3.raw(lang, 'praise').includes(st), `${lang} ${topic} stack: ${st}`);
        ask.choices.forEach((b, j) => {
          const key = lang + b.nameKind + JSON.stringify(b.nameValue);
          if (!seen.has(key)) {
            seen.add(key);
            checkNameWords(lang, b.nameKind, b.nameValue, ` (content ${topic})`);
          }
          const tp = I3.sayTap(lang, { nameKind: b.nameKind, nameValue: b.nameValue, block: b });
          ok(clean(tp) && !I3.raw(lang, 'praise').includes(tp), `${lang} ${topic} tap: ${tp}`);
          if (j === ask.answer) return;
          const wr = I3.sayWrong(lang, Object.assign({ nameKind: b.nameKind, nameValue: b.nameValue, block: b,
            want: { kind: ask.nameKind, value: ask.nameValue }, streak: 1 }, base), r0);
          ok(clean(wr) && positive(wr) && wr.split(/[.!?]\s/).length >= 2, `${lang} ${topic} wrong: ${wr}`);
          lines += 2;
        });
      });
    }
  }
  ok(rounds > 50, `content rounds checked (${rounds}, ${lines} lines)`);
  console.log(`   (content.js: ${rounds} tower rounds, ${lines} stack/wrong lines checked)`);
  for (let age = 3; age <= 7; age++) for (const lang of I3.langs) for (const topic of TOPICS) {
    let tk;
    try { tk = C.Content.makeTalk(topic, { age, lang, rng: new C.RNG(age * 7 + topic.length) }); } catch (e) { continue; }
    if (!tk) continue;
    const q = I3.t(lang, tk.promptKey, tk.params || {});
    ok(clean(q) && q !== tk.promptKey, `${lang} talk ${topic}: ${q}`);
    const ans = (tk.choices || []).find(c => c.id === tk.answerId) || {};
    const tw = I3.talkWrong(lang, ans.kind, ans.value);
    ok(clean(tw) && positive(tw), `${lang} talkWrong ${topic}: ${tw}`);
    for (const c of tk.choices || []) ok(I3.words(lang, c.kind, c.value).length > 0, `${lang} talk ${topic} choice ${c.value} has spoken forms`);
  }
})();

section('talkWrong');
eq(I.talkWrong('en', 'animal', 'tortoise'), 'It is the tortoise! Good try!', 'en talkWrong animal');
eq(I.talkWrong('en', 'animal', 'fox'), 'It is the fennec fox! Good try!', 'en talkWrong fennec fox');
eq(I.talkWrong('vi', 'animal', 'duck'), 'Là con vịt đó! Bé cố gắng lắm!', 'vi talkWrong animal');
eq(I.talkWrong('en', 'shape', 'circle'), 'It is a circle! Good try!', 'en talkWrong shape');
eq(I.talkWrong('en', 'shape', 'oval'), 'It is an oval! Good try!', 'en talkWrong shape an');
eq(I.talkWrong('vi', { kind: 'color', value: 'blue' }), 'Là màu xanh dương đó! Bé cố gắng lắm!', 'vi talkWrong colour');
eq(I.talkWrong('en', 'number', 4), 'It is four! Good try!', 'en talkWrong number');
eq(I.talkWrong('vi', 'stars', 4), 'Là số bốn đó! Bé cố gắng lắm!', 'vi talkWrong stars');
eq(I.talkWrong('en', 'letter', 'B'), 'It is the letter B! Good try!', 'en talkWrong letter');
eq(I.talkWrong('en', 'letter', 'b'), 'It is small letter b! Good try!', 'en talkWrong small letter');
eq(I.talkWrong('vi', 'letter', 'b'), 'Là chữ b thường đó! Bé cố gắng lắm!', 'vi talkWrong small letter');
eq(I.talkWrong('vi', 'size', 'small'), 'Cái này nhỏ đó! Bé cố gắng lắm!', 'vi talkWrong size');
eq(I.talkWrong('en', 'dots', 3), 'It is three! Good try!', 'en talkWrong dots');
eq(I.talkWrong('en', 'parity', 'even'), 'It is even! Good try!', 'en talkWrong parity');
eq(I.talkWrong('vi', 'parity', 'odd'), 'Là số lẻ đó! Bé cố gắng lắm!', 'vi talkWrong parity');
for (const lang of I.langs) for (const kind of Object.keys(VALUES)) for (const v of VALUES[kind].slice(0, 12)) {
  const s = I.talkWrong(lang, kind, v);
  ok(clean(s) && positive(s), `${lang} talkWrong ${kind} ${v}: ${s}`);
}
ok(clean(I.talkWrong('en')) && clean(I.talkWrong('vi', {})), 'talkWrong without a value');

section('speech text: letters, maths, effects; "Mimo" is spoken as written');
eq(I.speech('en', 'Find the letter B!'), 'Find the letter bee!', 'en letter speech (B = "bee")');
eq(I.speech('vi', '2+3'), '2 cộng 3', 'vi math speech');
eq(I.speech('en', '7 − 2'), '7 minus 2', 'en math speech');
eq(I.speech('en', 'Find the big block!'), 'Find the big block!', 'en "big block" is not a letter');
eq(I.speech('en', 'Tap the small letter b!'), 'Tap the small letter bee!', 'en small letter b');
eq(I.speech('en', 'Super hop! Munch munch… yummy mango!'), 'Super hop! Munch munch. yummy mango!', 'en … becomes a pause');
eq(I.speech('en', 'Mimo’s Oasis Tower'), 'Mimo’s Oasis Tower', 'en title unchanged');
eq(I.speech('en', 'Who says hee-haw?'), 'Who says hee-haw?', 'en sound question unchanged');
eq(I.speech('vi', 'Bé ơi, bạn nào kêu ộp ộp nhỉ?'), 'Bé ơi, bạn nào kêu ộp ộp nhỉ?', 'vi sound question unchanged');
eq(I.speech('vi', 'Bé tìm khối có 3 quả chà là nhé!'), 'Bé tìm khối có 3 quả chà là nhé!', 'vi dates unchanged');
eq(V.spoken('vi', 'Chào bé! Mình là khỉ Mimo.'), 'Chào bé! Mình là khỉ Mimo.', 'vi spoken keeps "Mimo"');
eq(V.spoken('vi', 'Mimo gợi ý nè: chữ B!'), 'Mimo gợi ý nè: chữ bờ!', 'vi spoken: phonics only');
eq(V.spoken('en', 'Hi! I am Mimo.'), 'Hi! I am Mimo.', 'en spoken keeps Mimo');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!/Bim|Koko|Lulu|bird!|letter bird/.test(V.spoken(lang, s)), `${lang} ${k} spoken text has no older helper names`);
eq(I.speech('en', 'Letter B! Plonk!'), 'Letter bee! Plonk!', 'the code rename bee → bird did not reach the letter name');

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
eq(V.match(['tractor', 'hello'], colEn), null, 'unrelated words → null');
eq(V.match('blue', colEn), 'blue', 'accepts a single string');
const numVi = ch('vi', 'number', [3, 5, 12]);
const numEn = ch('en', 'number', [3, 5, 12]);
eq(V.match(['ba'], numVi), '3', '"ba" → 3');
eq(V.match(['three'], numEn), '3', '"three" → 3');
eq(V.match(['mười hai'], numVi), '12', '"mười hai" → 12');
eq(V.match(['muoi hai'], numVi), '12', '"muoi hai" → 12');
eq(V.match(['I think five'], numEn), '5', '"I think five"');
eq(V.match(['to'], ch('en', 'number', [2, 4])), '2', 'solo "to" → 2');
eq(V.match(['không biết'], ch('vi', 'number', [0, 1])), null, '"không biết" is not 0');
const starsEn = ch('en', 'stars', [2, 3, 4]), starsVi = ch('vi', 'stars', [2, 3, 4]);
eq(V.match(['three stars'], starsEn), '3', 'en "three stars"');
eq(V.match(['four'], starsEn), '4', 'en stars "four"');
eq(V.match(['ba ngôi sao'], starsVi), '3', 'vi "ba ngôi sao"');
eq(V.match(['hai'], starsVi), '2', 'vi stars "hai"');
for (let n = 0; n <= 20; n++) {
  const set = ch('en', 'number', [n, (n + 1) % 21, (n + 2) % 21]), setV = ch('vi', 'number', [n, (n + 1) % 21, (n + 2) % 21]);
  eq(V.match([I.name('en', 'number', n)], set), String(n), `en number word ${n}`);
  eq(V.match([String(n)], set), String(n), `en digit ${n}`);
  if (n > 0) eq(V.match([I.name('vi', 'number', n)], setV), String(n), `vi number word ${n}`);
  if (n > 0) eq(V.match([I.stripMarks(I.name('vi', 'number', n))], setV), String(n), `vi number no diacritics ${n}`);
}
// oasis animals: every one of the 8 is distinguishable by its own name (EN + VI, with/without diacritics, classifiers)
const animEn = ch('en', 'animal', ANIMALS), animVi = ch('vi', 'animal', ANIMALS);
for (const a of ANIMALS) {
  const en = I.name('en', 'animal', a), vi = I.name('vi', 'animal', a);
  eq(V.match([en], animEn), a, `en "${en}" → ${a}`);
  eq(V.match(['the ' + en + '!'], animEn), a, `en "the ${en}!" → ${a}`);
  eq(V.match(['it is a ' + en], animEn), a, `en "it is a ${en}" → ${a}`);
  eq(V.match([vi], animVi), a, `vi "${vi}" → ${a}`);
  eq(V.match([I.stripMarks(vi).toLowerCase()], animVi), a, `vi no-diacritics "${I.stripMarks(vi)}" → ${a}`);
  const bare = vi.replace(/^con /, '');
  eq(V.match([bare], animVi), a, `vi bare "${bare}" → ${a}`);
  eq(V.match([I.stripMarks(bare).toLowerCase()], animVi), a, `vi bare no-diacritics "${I.stripMarks(bare)}" → ${a}`);
  eq(V.match(['là ' + vi + ' đó'], animVi), a, `vi "là ${vi} đó" → ${a}`);
  eq(V.match(['chú ' + bare + ' nè'], animVi), a, `vi "chú ${bare} nè" → ${a}`);
  for (const w of I.words('vi', 'animal', a)) eq(V.match([w], animVi), a, `vi accepted form "${w}" → ${a}`);
  for (const w of I.words('en', 'animal', a)) eq(V.match([w], animEn), a, `en accepted form "${w}" → ${a}`);
}
for (const [said, want] of [['con lạc đà', 'camel'], ['lac da', 'camel'], ['lạc đà con', 'camel'], ['con lừa', 'donkey'], ['lua', 'donkey'],
  ['hí ha', 'donkey'], ['hi ha', 'donkey'], ['con cú', 'owl'], ['cu', 'owl'], ['cú mèo', 'owl'], ['cú cú', 'owl'], ['con dê', 'goat'], ['de', 'goat'],
  ['be be', 'goat'], ['con ếch', 'frog'], ['ech', 'frog'], ['ộp ộp', 'frog'], ['op op', 'frog'], ['con vịt', 'duck'], ['vit', 'duck'],
  ['cạp cạp', 'duck'], ['con cáo', 'fox'], ['cáo', 'fox'], ['cao sa mac', 'fox'], ['con rùa', 'tortoise'], ['rua', 'tortoise'],
  ['là con lạc đà đó', 'camel'], ['chú rùa nè', 'tortoise']])
  eq(V.match([said], animVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['a camel', 'camel'], ['baby camel', 'camel'], ['a donkey', 'donkey'], ['hee haw', 'donkey'], ['hee-haw', 'donkey'],
  ['heehaw', 'donkey'], ['an owl', 'owl'], ['hoo hoo', 'owl'], ['hoot', 'owl'], ['billy goat', 'goat'], ['maa', 'goat'], ['froggy', 'frog'],
  ['ribbit', 'frog'], ['ducky', 'duck'], ['quack', 'duck'], ['a fox', 'fox'], ['fennec', 'fox'], ['turtle', 'tortoise'], ['a tortoise', 'tortoise'],
  ['it is a donkey', 'donkey'], ['the owl', 'owl']])
  eq(V.match([said], animEn), want, `en "${said}" → ${want}`);
eq(V.match(['con'], animVi), null, 'vi "con" alone matches nothing');
eq(V.match(['chú'], animVi), null, 'vi "chú" alone matches nothing');
eq(V.match(['hello'], animEn), null, 'en unrelated → null');
// near forms stay apart
eq(V.match(['rùa'], ch('vi', 'animal', ['tortoise', 'donkey'])), 'tortoise', 'vi "rùa" → tortoise, not lừa');
eq(V.match(['lừa'], ch('vi', 'animal', ['tortoise', 'donkey'])), 'donkey', 'vi "lừa" → donkey, not rùa');
eq(V.match(['cáo'], ch('vi', 'animal', ['fox', 'owl'])), 'fox', 'vi "cáo" → fox, not cú');
eq(V.match(['cú'], ch('vi', 'animal', ['fox', 'owl'])), 'owl', 'vi "cú" → owl');
eq(V.match(['fox'], ch('en', 'animal', ['fox', 'frog'])), 'fox', 'en "fox" → fox, not frog');
eq(V.match(['frog'], ch('en', 'animal', ['fox', 'frog'])), 'frog', 'en "frog" → frog');
// sound choices (a Talk-time "who says hee-haw?" answer could be any of the animals with a sound)
const clueVi = ch('vi', 'animal', SOUND_ANIMALS), clueEn = ch('en', 'animal', SOUND_ANIMALS);
eq(V.match(['hí ha'], clueVi), 'donkey', 'vi sound "hí ha" → donkey');
eq(V.match(['ộp ộp'], clueVi), 'frog', 'vi sound "ộp ộp" → frog');
eq(V.match(['be be'], clueVi), 'goat', 'vi sound "be be" → goat');
eq(V.match(['ribbit'], clueEn), 'frog', 'en sound "ribbit" → frog');
eq(V.match(['hee haw'], clueEn), 'donkey', 'en sound "hee haw" → donkey');
eq(V.match(['ba quả chà là'], ch('vi', 'dots', [2, 3, 4])), '3', 'vi "ba quả chà là"');
eq(V.match(['ba chà là'], ch('vi', 'dots', [2, 3, 4])), '3', 'vi "ba chà là"');
eq(V.match(['ba qua cha la'], ch('vi', 'dots', [2, 3, 4])), '3', 'vi "ba qua cha la"');
eq(V.match(['ba chấm'], ch('vi', 'dots', [2, 3, 4])), '3', 'vi "ba chấm"');
eq(V.match(['three dates'], ch('en', 'dots', [2, 3, 4])), '3', 'en "three dates"');
eq(V.match(['three dots'], ch('en', 'dots', [2, 3, 4])), '3', 'en "three dots"');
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
eq(V.match(['camel'], [{ id: 'c', kind: 'animal', value: 'camel' }, { id: 's', kind: 'animal', value: 'frog' }], 'en'), 'c', '{id,kind,value} choices');
eq(V.match(['con ếch'], [{ id: 'c', kind: 'animal', value: 'camel' }, { id: 's', kind: 'animal', value: 'frog' }], 'vi'), 's', '{id,kind,value} vi');
eq(V.match(['red'], []), null, 'no choices → null');
eq(V.match([null, undefined], colEn), null, 'garbage transcripts → null');

section('input: tap / drag, (x, y, ev) in logical px, one pointer');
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
  sb4.OT = {};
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
  ok(downSync, 'down fires synchronously inside pointerdown (instant response)');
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

  // drag (a block dragged up to the tower): every move of the active finger arrives, in logical px, then up
  const dc = new El('canvas'), dcalls = [];
  const winH = {};
  const sb7 = makeSandbox({ PointerEvent: function () {}, addEventListener(t, f) { (winH[t] = winH[t] || []).push(f); },
    removeEventListener(t, f) { winH[t] = (winH[t] || []).filter(x => x !== f); } });
  sb7.OT = {};
  const IN7 = load(sb7, ['input.js']).Input;
  const winEmit = (t, e) => (winH[t] || []).slice().forEach(f => f(e));
  IN7.attach(dc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: (x, y) => dcalls.push(['down', x, y]),
    move: (x, y, ev) => dcalls.push(['move', x, y, typeof ev]), up: (x, y) => dcalls.push(['up', x, y]), cancel: () => dcalls.push(['cancel']) });
  const pd = (id, x, y, extra) => Object.assign({ pointerId: id, clientX: x, clientY: y, target: dc, pointerType: 'touch',
    isPrimary: true, button: 0, cancelable: true, preventDefault() {} }, extra || {});
  dc.emit('pointerdown', pd(1, 100, 600));
  for (let k = 1; k <= 5; k++) dc.emit('pointermove', pd(1, 100 + k * 20, 600 - k * 60));
  dc.emit('pointerup', pd(1, 200, 300));
  eq(dcalls.length, 7, 'drag: down + 5 moves + up');
  eq(JSON.stringify(dcalls[3]), JSON.stringify(['move', 160, 420, 'object']), 'drag move carries (x, y, ev)');
  eq(JSON.stringify(dcalls[6]), JSON.stringify(['up', 200, 300]), 'drag ends with up at the release point');
  dcalls.length = 0;
  // a second finger during a drag never steals it
  dc.emit('pointerdown', pd(2, 100, 600));
  dc.emit('pointerdown', pd(3, 500, 100, { isPrimary: false }));
  dc.emit('pointermove', pd(3, 520, 100, { isPrimary: false }));
  dc.emit('pointermove', pd(2, 110, 580));
  dc.emit('pointerup', pd(3, 520, 100, { isPrimary: false }));
  dc.emit('pointerup', pd(2, 110, 580));
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 100, 600], ['move', 110, 580, 'object'], ['up', 110, 580]]), 'second finger ignored during a drag');
  dcalls.length = 0;
  // no pointer capture: the finger slides over the HUD → move/up still arrive via the window, exactly once
  const hudEl = new El('div');
  dc.emit('pointerdown', pd(4, 50, 50));
  winEmit('pointermove', pd(4, 60, 40, { target: hudEl }));
  const upEv = pd(4, 70, 30, { target: hudEl });
  winEmit('pointerup', upEv);
  winEmit('pointerup', upEv);
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 50, 50], ['move', 60, 40, 'object'], ['up', 70, 30]]), 'moves/ups over other elements reach the game once');
  dcalls.length = 0;
  // events that already went through the canvas are not delivered twice when they bubble to the window
  dc.emit('pointerdown', pd(5, 10, 10));
  const mv = pd(5, 12, 12); dc.emit('pointermove', mv); winEmit('pointermove', mv);
  const up5 = pd(5, 12, 12); dc.emit('pointerup', up5); winEmit('pointerup', up5);
  eq(dcalls.length, 3, 'canvas events bubbling to window are handled once');
  dcalls.length = 0;
  // window blur / pointercancel during a drag → cancel() exactly once, then the next tap works
  dc.emit('pointerdown', pd(6, 10, 10));
  dc.emit('pointermove', pd(6, 20, 20));
  winEmit('blur', {});
  winEmit('blur', {});
  dc.emit('pointermove', pd(6, 30, 30));
  dc.emit('pointerup', pd(6, 30, 30));
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 10, 10], ['move', 20, 20, 'object'], ['cancel']]), 'blur cancels the drag once; late moves/ups ignored');
  dcalls.length = 0;
  dc.emit('pointerdown', pd(7, 10, 10));
  winEmit('pointercancel', pd(7, 10, 10));
  dc.emit('lostpointercapture', pd(7, 10, 10));
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 10, 10], ['cancel']]), 'pointercancel (window) + lostpointercapture → one cancel');
  dcalls.length = 0;
  dc.emit('pointerdown', pd(8, 10, 10)); dc.emit('pointerup', pd(8, 10, 10));
  eq(dcalls.length, 2, 'input works again after a cancel');
  // an up whose point cannot be mapped becomes a cancel
  const ec = new El('canvas'), ecalls = [];
  let bad = false;
  IN.attach(ec, { toLogical: (cx, cy) => (bad ? { x: NaN, y: NaN } : { x: cx, y: cy }), down: () => ecalls.push('down'), up: () => ecalls.push('up'), cancel: () => ecalls.push('cancel') });
  ec.emit('pointerdown', pe(1, 1, 1)); bad = true; ec.emit('pointerup', pe(1, 1, 1));
  eq(ecalls.join(','), 'down,cancel', 'unmappable up → cancel');

  // detach.cancel() (resize / rotation mid-drag): one cancel, later moves/ups of that finger are dropped
  const rc = new El('canvas'), rcalls = [];
  const hRc = IN.attach(rc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: () => rcalls.push('down'), move: () => rcalls.push('move'),
    up: () => rcalls.push('up'), cancel: () => rcalls.push('cancel') });
  ok(typeof hRc === 'function' && typeof hRc.cancel === 'function' && typeof hRc.isActive === 'function', 'attach returns detach with cancel/isActive');
  rc.emit('pointerdown', pe(1, 5, 5)); ok(hRc.isActive(), 'isActive while a finger is down');
  rc.emit('pointermove', pe(1, 6, 6)); hRc.cancel(); hRc.cancel();
  rc.emit('pointermove', pe(1, 7, 7)); rc.emit('pointerup', pe(1, 7, 7));
  eq(rcalls.join(','), 'down,move,cancel', 'detach.cancel → one cancel, the rest of that finger is ignored');
  ok(!hRc.isActive(), 'isActive false after cancel');
  rc.emit('pointerdown', pe(2, 5, 5)); rc.emit('pointerup', pe(2, 5, 5));
  eq(rcalls.slice(-2).join(','), 'down,up', 'the next finger works after detach.cancel');
  // moves are delivered synchronously, one call per pointermove (no throttling) — 120 Hz worth of moves all arrive
  const fc = new El('canvas'); let fm = 0;
  IN.attach(fc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down() {}, move() { fm++; }, up() {} });
  fc.emit('pointerdown', pe(1, 0, 0));
  for (let k = 0; k < 120; k++) fc.emit('pointermove', pe(1, k, -k));
  eq(fm, 120, 'every pointermove reaches move() synchronously');
  fc.emit('pointerup', pe(1, 0, 0));

  // a finger resting still for ≥ 1.5 s (iPad thumb) is taken over by a new touch, even a second finger
  const tk = new El('canvas'), tkc = [];
  let clock = 0; IN._now = () => clock;
  IN.attach(tk, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: (x) => tkc.push('down' + x), move: (x) => tkc.push('move' + x),
    up: (x) => tkc.push('up' + x), cancel: () => tkc.push('cancel') });
  tk.emit('pointerdown', pe(1, 100, 100));
  clock = 500; tk.emit('pointermove', pe(1, 105, 104));          // jitter < 20 px: still resting
  clock = 1000; tk.emit('pointerdown', pe(2, 300, 300, { isPrimary: false }));
  eq(tkc.join(','), 'down100,move105', 'a second finger 1 s after a still drag is still ignored');
  clock = 1600; tk.emit('pointerdown', pe(3, 400, 400, { isPrimary: false }));
  tk.emit('pointermove', pe(1, 110, 110)); tk.emit('pointerup', pe(1, 110, 110));    // the old thumb: ignored now
  tk.emit('pointermove', pe(3, 420, 380)); tk.emit('pointerup', pe(3, 420, 380));
  eq(tkc.join(','), 'down100,move105,cancel,down400,move420,up420', 'after 1.5 s still a new touch takes over (cancel, then down)');
  tkc.length = 0;
  tk.emit('pointerdown', pe(4, 100, 100));
  clock = 2000; tk.emit('pointermove', pe(4, 160, 100));         // a moving drag
  clock = 3000; tk.emit('pointermove', pe(4, 220, 100));
  clock = 3400; tk.emit('pointerdown', pe(5, 300, 300, { isPrimary: false }));
  eq(tkc.join(','), 'down100,move160,move220', 'a MOVING drag is never stolen');
  tk.emit('pointerup', pe(4, 220, 100));
  IN._now = null;
  ok(IN.STILL_MS === 1500 && IN.STILL_PX === 20, 'Input.STILL_MS / STILL_PX exported');

  // touch fallback (no PointerEvent)
  const sb5 = makeSandbox({ addEventListener() {}, removeEventListener() {} });
  sb5.OT = {};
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
  sb6.OT = {};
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
ok(sb.OT.debug.voiceLog.some(e => e.text === 'Hello there'), 'mirrored into OT.debug.voiceLog');
V.stop(); V.setEnabled(false); V.setEnabled(true); V.setLang('vi');
ok(!V.isSpeaking(), 'not speaking');
asyncTests.push(p.then(r => ok(r && r.spoken === false, 'say resolves spoken:false')));
asyncTests.push(V.listen({ lang: 'en', choices: colEn }).then(r => {
  ok(r && r.id === null && r.reason === 'unsupported', 'listen resolves unsupported');
}));
ok(typeof OT.Input.attach === 'function' && typeof OT.Input.kidProof === 'function' && typeof OT.Input.holdButton === 'function',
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
  sbx.OT = {};
  env.OT = load(sbx, ['i18n.js', 'voice.js']);
  env.V = env.OT.Voice;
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
  ok(Math.abs(cur.rate - 0.9) < 1e-9 && Math.abs(cur.pitch - 1.2) < 1e-9, 'Mimo (little monkey boy): rate 0.9, pitch 1.2');
  ok(V2.RATE === 0.9 && V2.PITCH === 1.2, 'Voice.RATE / PITCH exported');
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
  // "Mimo" is spoken as written in both languages; the bubble text (onStart, log) is the same
  let startText = null; V2.onStart = (t) => { starts++; startText = t; };
  const dv = V2.say('Mình là khỉ Mimo. Mimo giúp bé nhé!', { lang: 'vi' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Mình là khỉ Mimo. Mimo giúp bé nhé!', 'vi utterance says "Mimo"');
  eq(startText, 'Mình là khỉ Mimo. Mimo giúp bé nhé!', 'onStart gets the display text');
  E.end(); await dv;
  // volume follows setVolume
  V2.setVolume(0.4);
  const vv = V2.say('quiet please'); await wait(20);
  ok(Math.abs(E.spoken[E.spoken.length - 1].volume - 0.4) < 1e-9, 'utterance volume = setVolume');
  E.end(); await vv; V2.setVolume(1);
  // sayKey
  const sk = V2.sayKey('talk.animals', { animal: 'goat' }, { lang: 'vi' });
  eq(sk.text, 'Con dê đâu rồi nhỉ?', 'sayKey renders the vi line');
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
  E3.OT.__dummy = 0;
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
  const pr2 = V2.listen({ lang: 'en', choices: ch('en', 'animal', ['camel', 'frog', 'duck']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(false, 'the frog')] });
  eq((await pr2).id, 'frog', 'interim match resolves after a short wait');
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
