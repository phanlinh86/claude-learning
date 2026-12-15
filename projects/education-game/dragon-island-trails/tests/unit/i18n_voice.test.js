#!/usr/bin/env node
// Bon's Treasure Trails — unit tests for i18n.js, voice.js, input.js.
// Run from projects/education-game/dragon-island-trails:   node tests/unit/i18n_voice.test.js
// Self-contained: the value lists come from docs/DESIGN.md §0. When the island content.js exists (DT.Content and the 8 island
// animals), every prompt / Talk key + params it produces is rendered and checked too.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
const ROOT = path.join(__dirname, '..', '..');

function makeSandbox(extra) {
  const sb = Object.assign({ console, Math, Date, JSON, Promise, setTimeout, clearTimeout, setInterval, clearInterval,
    navigator: { userAgent: 'node-test', platform: 'Linux', maxTouchPoints: 0 } }, extra || {});
  sb.window = sb;
  vm.createContext(sb);
  return sb;
}
function load(sb, files) {
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), sb, { filename: f });
  return sb.DT;
}

let pass = 0, fail = 0;
const asyncTests = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; console.log('FAIL  ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(n) { console.log('-- ' + n); }
const NEG_EN = /\b(no|not|wrong|bad|fail|failed|incorrect|oh no|mistake|oops|fall|fell|crash|broke|broken|sorry|nope|dead|died|drown)\b/i;
const NEG_VI = /(^|[\s,.!?])(sai|dở|tệ|hỏng|không đúng|chưa đúng|trật|sai rồi|đổ|ngã|rơi mất|không phải|nhầm|chết|héo)([\s,.!?]|$)/iu;
function positive(s) { return !NEG_EN.test(s) && !NEG_VI.test(String(s).toLowerCase()); }
const r0 = () => 0, r5 = () => 0.5, r9 = () => 0.99;
function clean(s) {
  return typeof s === 'string' && s.trim().length > 0 && s.indexOf('{') < 0 && s.indexOf('}') < 0 &&
    !/undefined|null|NaN|\[object/.test(s) && !/\s[!?.,]/.test(s) && !/^[!?.,—]/.test(s) && !/_/.test(s) && !/\s{2}/.test(s) &&
    !/màu màu/i.test(s) && !/\bthe the\b/i.test(s) && !/\b(con|chú|bạn) (con|chú|bạn)\b/i.test(s) &&
    !/đường đường|hình hình|cái cái|hoa hoa|số số|chữ chữ/i.test(s) &&
    !/(^|\s)a [aeiou]/i.test(s.replace(/letter A/g, ''));
}
const placeholders = (v) => [...new Set([].concat(v).join(' ').match(/\{\w+\}/g) || [])].filter(x => x !== '{child}').sort().join(',');

// ------------------------------------------------------------------ DESIGN value lists
const ANIMALS = ['parrot', 'monkey', 'seal', 'dolphin', 'turtle', 'octopus', 'whale', 'pelican'];
const CALLERS = ['parrot', 'monkey', 'seal', 'dolphin'];   // clue 'sound' possible ("Who says …?"); every animal has clue 'trait'
const TRAIT_ONLY = ['turtle', 'octopus', 'whale', 'pelican'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const STROKES = ['line', 'wave', 'zigzag', 'arc', 'loop', 'swirl'];
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// ------------------------------------------------------------------ load without speechSynthesis
const sb = makeSandbox();
sb.DT = { debug: { voiceLog: [] } };
let DT;
try { DT = load(sb, ['i18n.js', 'voice.js', 'input.js']); ok(true, 'scripts load'); }
catch (e) { console.log('FAIL  scripts load: ' + e.stack); process.exit(1); }
const I = DT.I18N, V = DT.Voice;
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  ok(!/\(\?<[=!]/.test(src), `${f} has no regex look-behind (SyntaxError on iOS < 16.4)`);
  ok(!/Icing Bakery|panda|Mochi|Mô Chi|cookie/i.test(src), `${f}: no bakery / panda / Mochi words left`);
}
eq(JSON.stringify(I.ANIMALS), JSON.stringify(ANIMALS), 'I18N.ANIMALS = DESIGN DT.ANIMALS (8 island animals)');
eq(JSON.stringify(I.TOPICS.slice().sort()), JSON.stringify(TOPICS.slice().sort()), 'I18N.TOPICS = the 11 topics');

// the island content.js (the mechanics engineer writes it): loaded only once it is the island version
let contentSB = null;
try {
  const csrc = fs.existsSync(path.join(JS, 'content.js')) ? fs.readFileSync(path.join(JS, 'content.js'), 'utf8') : '';
  if (/octopus/.test(csrc) && !/Icing Bakery/.test(csrc.slice(0, 300))) {
    const sbc = makeSandbox(); sbc.DT = {};
    load(sbc, ['rng.js', 'i18n.js'].concat(fs.existsSync(path.join(JS, 'trace.js')) ? ['trace.js'] : []).concat(['content.js']));
    if (sbc.DT.Content && sbc.DT.Content.makeRound) contentSB = sbc;
  }
} catch (e) { ok(false, 'island content.js load: ' + e.message); }
console.log(`   (${contentSB ? 'island content.js loaded' : 'island content.js not there yet'})`);

// ------------------------------------------------------------------ keys
section('keys exist in both languages, with the same params');
const UI = ['title', 'logo1', 'logo2', 'subtitle', 'tagline', 'play', 'playAgain', 'home', 'paused', 'resume', 'settings',
  'holdForParents', 'age', 'years', 'language', 'name', 'namePlaceholder', 'sound', 'music', 'volume', 'voice', 'mic', 'done',
  'stars', 'flowers', 'chapter', 'allDone', 'welcome', 'micUnsupported', 'micDenied', 'voiceMissing', 'tapOrSay', 'listening',
  'tapBon', 'tapHint', 'quieter', 'louder', 'skip', 'gallery', 'pause', 'parentsHold', 'langName.en', 'langName.vi'];
// every data-i18n / T('ui.…') this game's index.html, ui.js and main.js use must exist
const usedUi = new Set();
for (const f of ['index.html', 'js/ui.js', 'js/main.js']) {
  let src = ''; try { src = fs.readFileSync(path.join(ROOT, 'game', f), 'utf8'); } catch (e) { continue; }
  for (const m of src.matchAll(/data-i18n(?:-[a-z]+)?="(ui\.[\w.]+)"/g)) usedUi.add(m[1]);
  for (const m of src.matchAll(/T\((?:lang, )?'(ui\.[\w.]+)'/g)) usedUi.add(m[1]);
  for (const m of src.matchAll(/'(ui\.[\w.]+)'/g)) usedUi.add(m[1]);
}
ok(usedUi.size >= 10, 'found the ui keys index.html / ui.js / main.js use (' + usedUi.size + ')');
const P_TOPIC = ['colors', 'shapes', 'size', 'size.any', 'count', 'animals', 'animals.sound', 'animals.trait', 'letters', 'lower',
  'initial', 'add', 'sub', 'oddeven'];
const PROMPT_KEYS = P_TOPIC.map(k => 'p.' + k).concat(P_TOPIC.map(k => 'p1.' + k), ['p.trace']);
const DONE_KEYS = ['color', 'shape', 'size', 'number', 'letter', 'initial', 'sum', 'parity', 'any'].map(k => 'trace.done.' + k);
const LINE_KEYS = ['p.any', 'p.trace.any', 'enter', 'name.tap', 'name.tap.color', 'name.tap.animal', 'name.look', 'name.look.color',
  'trace.go', 'trace.start', 'trace.progress', 'trace.stroke', 'trace.pause', 'offPath', 'offTap', 'traceTap', 'assist',
  'bloom', 'pond', 'pond.any', 'countDone', 'countDone.any', 'plant', 'splash',
  'wrong.color', 'wrong.path', 'wrong.animal', 'wrong.math', 'wrong.parity', 'wrong.initial', 'wrong.any',
  'surprise.butterfly', 'butterfly.tap', 'surprise.mole', 'mole.tap', 'pokeBon', 'praise', 'great', 'party', 'hint', 'hint.path',
  'idle', 'session.done', 'critter.any', 'critter.any.0'].concat(ANIMALS.map(a => 'critter.' + a), ANIMALS.map(a => 'sound.' + a));
const TALK_KEYS = ['talk.intro', 'talk.right', 'talk.wrong', 'talk.wrong.a', 'talk.wrong.animal', 'talk.wrong.size',
  'talk.wrong.letter', 'talk.wrong.small', 'talk.wrong.number', 'talk.wrong.any', 'talk.sizeAny', 'talk.countAny', 'talk.calc',
  'talk.oddevenAny', 'talk.colorsAny', 'talk.shapesAny', 'talk.animalsAny', 'talk.animalsFind', 'talk.animals.sound',
  'talk.animals.trait', 'talk.lettersAny', 'talk.lowerAny', 'talk.initialAny'].concat(TOPICS.map(k => 'talk.' + k));
const COUNT_KEYS = Array.from({ length: 21 }, (_, i) => 'count.' + i);
const REQUIRED = []
  .concat(UI.map(k => 'ui.' + k)).concat([...usedUi])
  .concat(TOPICS.map(k => 'topic.' + k))
  .concat([0, 1, 2, 3].map(k => 'weather.' + k))
  .concat(PROMPT_KEYS).concat(DONE_KEYS).concat(LINE_KEYS).concat(TALK_KEYS).concat(COUNT_KEYS);
for (const lang of I.langs) for (const k of REQUIRED) ok(I.has(lang, k), `key ${k} in ${lang}`);
const enKeys = I.keys('en').sort(), viKeys = I.keys('vi').sort();
eq(enKeys.join('|'), viKeys.join('|'), 'en and vi have identical key sets');
for (const k of enKeys) eq(placeholders(I.raw('vi', k)), placeholders(I.raw('en', k)), `same {params} in en/vi for ${k}`);
for (const k of enKeys) eq(Array.isArray(I.raw('vi', k)) + ':' + [].concat(I.raw('vi', k)).length,
  Array.isArray(I.raw('en', k)) + ':' + [].concat(I.raw('en', k)).length, `same variant structure in en/vi for ${k}`);
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  ok(raw.every(s => typeof s === 'string' && s.trim().length > 0), `${lang} ${k}: non-empty strings`);
  if (lang === 'vi') ok(raw.every(s => !/màu \{(color|hue)\}/.test(s)), `vi ${k}: no "màu {color}"`);
  if (lang === 'vi') ok(raw.every(s => !/hình \{(shape|form)\}/.test(s)), `vi ${k}: no "hình {shape}"`);
}
// every placeholder a line uses is a known param (so no line can render "{xyz}")
const KNOWN_PARAMS = ['n', 'a', 'b', 'stars', 'color', 'hue', 'shape', 'form', 'stroke', 'size', 'animal', 'call', 'trait', 'sound',
  'letter', 'lower', 'word', 'expr', 'ans', 'num', 'parity', 'label', 'got', 'want', 'answer', 'what', 'flowers'];
for (const lang of I.langs) for (const k of I.keys(lang)) for (const ph of placeholders(I.raw(lang, k)).split(',').filter(Boolean))
  ok(KNOWN_PARAMS.includes(ph.slice(1, -1)), `${lang} ${k}: known param ${ph}`);
// every required param of a prompt is one a content step can supply or i18n derives
for (const [k, need] of Object.entries(I.PROMPTS)) for (const q of need)
  ok(['color', 'shape', 'size', 'n', 'animal', 'call', 'trait', 'letter', 'word', 'a', 'b', 'parity', 'what'].includes(q), `${k} needs ${q}: suppliable`);
// no bakery / sea words left
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!/Mochi|cookie|icing|bakery|sprinkle|chocolate|panda|\bbag\b|bánh|kem|sô-cô-la|gấu trúc|cốm|Nini/i.test(s), `${lang} ${k}: no bakery words: ${s}`);
// no garden / duckling words left from the fork (Bibi's Rain Trails). "rain" / "mưa" only in the rain + rainbow weather lines;
// VI "hoa" only as "chữ hoa" (capital letter) — never "bông hoa"; "Hoan hô" is fine.
const GARDEN_EN = /\b(duck\w*|garden\w*|flower\w*|puddle\w*|butterfl\w*|moles?|molehill\w*|raindrop\w*|ribbit|frogs?|bloom\w*|sprout\w*|watered|watering|quack)\b/i;
const GARDEN_VI = /(vịt|vườn|bướm|chuột chũi|giọt mưa|bông hoa|chậu hoa|ao nước|vũng nước|ụ đất|cạp cạp|tưới)/i;
const VI_HOA = /(^|[^\p{L}])hoa([^\p{L}]|$)/iu;
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const bare = s.replace(/\{\w+\}/g, '');   // param names (e.g. {flowers}) are kept from the fork; the words they fill are tested below
  ok(!GARDEN_EN.test(bare) && !GARDEN_VI.test(bare), `${lang} ${k}: no garden / duckling words: ${s}`);
  if (lang === 'vi') ok(!VI_HOA.test(s.replace(/chữ (\{\w+\} )?hoa/gi, '')), `vi ${k}: "hoa" only as "chữ hoa": ${s}`);
  if (!/^weather\.[23]$/.test(k)) ok(!/\brain\b|(^|[^\p{L}])mưa([^\p{L}]|$)/iu.test(s), `${lang} ${k}: rain only in the weather lines: ${s}`);
  ok(!/\b(fire|burn\w*|flames?)\b|lửa|cháy|bỏng/i.test(s), `${lang} ${k}: Bon breathes sparkles, never fire: ${s}`);
}
for (const lang of I.langs) for (let n = 0; n <= 20; n++) for (const rv of [0, 0.5, 0.9]) {
  const s = I.t(lang, 'countDone', { n }, () => rv);
  ok(!GARDEN_EN.test(s) && !GARDEN_VI.test(s) && /gold coin|đồng vàng/.test(s), `${lang} countDone ${n}: gold coins: ${s}`);
}
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  ok(!/duckling|garden|raindrop|Rain Trails|molehill|frog|snail|rabbit/i.test(src), `${f}: no garden / duckling words in the source`);
}
for (const k of enKeys) ok(!/needPick|chips|say\.pick|^home\.|^hop$|^finish$|^already$|bird\.tap|mouse\.tap|surprise\.(bird|mouse)|tapMochi|talk\.home/.test(k), `no bakery-only key: ${k}`);
// instructions and feedback have 3 wordings
const THREE = PROMPT_KEYS.concat(['p.any', 'p.trace.any', 'enter', 'name.tap', 'name.tap.color', 'name.tap.animal', 'name.look',
  'name.look.color', 'trace.go', 'trace.start', 'trace.progress', 'trace.stroke', 'trace.pause', 'offPath', 'offTap', 'traceTap',
  'assist', 'bloom', 'pond', 'pond.any', 'countDone', 'countDone.any', 'plant', 'splash', 'wrong.color', 'wrong.path', 'wrong.animal',
  'wrong.math', 'wrong.parity', 'wrong.initial', 'wrong.any', 'surprise.butterfly', 'butterfly.tap', 'surprise.mole', 'mole.tap',
  'pokeBon', 'hint', 'hint.path', 'idle', 'praise', 'great', 'party', 'session.done', 'critter.any', 'critter.any.0'], DONE_KEYS,
  ANIMALS.map(a => 'critter.' + a));
for (const lang of I.langs) for (const k of THREE) ok([].concat(I.raw(lang, k)).length >= 3, `${lang} ${k}: 3 wordings`);
for (const lang of I.langs) for (const k of TOPICS.map(t => 'topic.' + t)) ok(!Array.isArray(I.raw(lang, k)), `${lang} ${k} is one banner string`);

section('titles, Bon, Vietnamese warmth');
eq(I.t('en', 'ui.title'), 'Bon’s Treasure Trails', 'en title (DESIGN §0.6)');
eq(I.t('en', 'ui.logo1') + ' ' + I.t('en', 'ui.logo2'), 'Bon’s Treasure Trails', 'en logo lines');
eq(I.t('vi', 'ui.logo1'), 'Rồng Bon', 'vi logo line 1');
eq(I.t('vi', 'ui.logo2'), 'Vẽ Đường Kho Báu', 'vi logo line 2');
eq(I.t('vi', 'ui.title'), 'Rồng Bon Vẽ Đường Kho Báu', 'vi title (DESIGN §0.6)');
eq(I.t('en', 'ui.voice'), 'Bon’s voice', 'voice toggle en');
ok(/Bon/.test(I.t('vi', 'ui.voice')), 'voice toggle vi names Bon');
ok(/Bon/.test(I.t('en', 'ui.listening')) && /Bon/.test(I.t('vi', 'ui.tapBon')), 'listening / tapBon name Bon');
for (const k of I.keys('vi')) if (!/^ui\./.test(k)) for (const s of [].concat(I.raw('vi', k)))
  ok(!/Rồng Bon/.test(s), `vi ${k}: lines say "Bon", titles "Rồng Bon": ${s}`);
for (const k of PROMPT_KEYS) ok([].concat(I.raw('vi', k)).some(s => /Bé ơi|bé ơi/.test(s)), `vi ${k}: a warm "Bé ơi" wording`);
for (const k of PROMPT_KEYS) ok([].concat(I.raw('vi', k)).some(s => /nhé|nào|nha/.test(s)), `vi ${k}: "nhé / nào"`);
for (const k of I.keys('vi')) if (!/^ui\.langName/.test(k))
  ok(JSON.stringify(I.raw('vi', k)) !== JSON.stringify(I.raw('en', k)), `vi ${k} is translated`);
// Vietnamese diacritics present (a line typed without marks would be unreadable for parents and mis-spoken by TTS)
const VI_MARK = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
for (const k of I.keys('vi')) if (!/^ui\.langName\.en$|^count\.|^sound\.|^ui\.namePlaceholder$|^ui\.done$/.test(k)) {
  const raw = [].concat(I.raw('vi', k));
  ok(raw.some(s => VI_MARK.test(s)), `vi ${k}: has Vietnamese diacritics: ${raw[0]}`);
  for (const s of raw) if (s.replace(/\{\w+\}/g, '').replace(/[^\p{L}]/gu, '').length >= 12) ok(VI_MARK.test(s), `vi ${k}: diacritics in "${s}"`);
}
ok(Object.values(I.SOUNDS.vi).filter(s => VI_MARK.test(s)).length >= 6, 'vi animal sounds use Vietnamese spelling');

section('no negative words in any line');
for (const lang of I.langs) for (const k of I.keys(lang)) {
  if (/^ui\./.test(k)) continue;
  for (const s of [].concat(I.raw(lang, k))) ok(positive(s), `${lang} ${k} is positive: ${s}`);
}

section('every string renders, no "{" left, no doubled words');
const SAMPLE = { n: 3, a: 2, b: 4, stars: 7, color: 'red', shape: 'star', stroke: 'wave', size: 'big', animal: 'parrot',
  letter: 'B', lower: 'b', word: 'parrot', expr: '2+3', ans: 'five', num: 'seven', parity: 'odd', label: 'letter B',
  got: { nameKind: 'shape', nameValue: 'circle' }, want: { nameKind: 'shape', nameValue: 'triangle' }, answer: 'red',
  what: { nameKind: 'shape', nameValue: 'heart' } };
const SAMPLE_FOR = { 'wrong.color': { got: { nameKind: 'color', nameValue: 'blue' }, want: { nameKind: 'color', nameValue: 'red' } } };
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  for (let v = 0; v < raw.length; v++) {
    const rng = () => (v + 0.5) / raw.length;
    for (const child of ['', 'Mai']) {
      const s = I.t(lang, k, Object.assign({ child }, SAMPLE, SAMPLE_FOR[k] || {}), rng);
      ok(clean(s), `${lang} ${k} [${v}] child="${child}" renders clean: ${s}`);
    }
  }
}
I.setChild('');
ok(!/friend|\bbé\b,/.test(I.t('en', 'great', null, r9)), 'great without a name picks a no-name variant');
I.setChild('Mai');
eq(I.t('en', 'ui.welcome'), 'Hi Mai! I am Bon, a little pirate dragon. Let’s follow the treasure map!', 'welcome with the child name');
ok(/Mai/.test(I.t('vi', 'ui.welcome')), 'vi welcome with the child name');
ok(/Mai/.test(I.t('en', 'great', null, r0)), 'great with the child name');
I.setChild('');
eq(I.t('en', 'ui.welcome'), 'Hi! I am Bon, a little pirate dragon. Let’s follow the treasure map!', 'welcome without a name');
eq(I.t('vi', 'ui.welcome'), 'Chào bé! Mình là rồng con Bon. Mình cùng đi theo bản đồ kho báu nhé!', 'vi welcome without a name');
eq(I.t('en', 'ui.chapter', { n: 2 }), 'Chapter 2', 'ui.chapter');
eq(I.t('en', 'session.done', { stars: 12 }, r0), 'A whole rope of lanterns! 12 stars! Hooray!', 'en session.done');
eq(I.t('vi', 'session.done', { stars: 12 }, r0), 'Cả một dây đèn lồng sáng rực! 12 ngôi sao!', 'vi session.done');
eq(I.t('en', 'weather.0'), 'Sunny day on Dragon Rock!', 'weather.0 sunny (DESIGN §0.6)');
eq(I.t('en', 'weather.1'), 'Whoosh! A breezy day — the sails are flapping!', 'weather.1 breezy (DESIGN §0.6)');
eq(I.t('en', 'weather.2'), 'A warm rain shower! Pitter-patter on the map!', 'weather.2 rain (DESIGN §0.6)');
eq(I.t('en', 'weather.3'), 'The rain stopped. Look, a rainbow over the sea!', 'weather.3 rainbow (DESIGN §0.6)');
eq(I.t('vi', 'weather.0'), 'Trời nắng đẹp trên Hòn Đá Rồng nè!', 'weather.0 vi');
eq(I.speech('en', I.t('en', 'weather.1')), 'Whoosh! A breezy day, the sails are flapping!', 'weather.1 dash → pause');
eq(I.t('en', 'trace.progress', null, r0), 'Sparkle!', 'trace.progress');
eq(I.t('en', 'trace.stroke', null, r0), 'Now the next line!', 'trace.stroke (DESIGN)');
eq(I.t('en', 'offPath', null, r0), 'Follow the dashes!', 'offPath');
eq(I.t('en', 'offTap', null, r0), 'Start at the big gold star!', 'offTap');
eq(I.t('en', 'trace.go', null, r0), 'Yes! Now slide your finger along the dashes!', 'trace.go');
eq(I.t('en', 'assist', null, r0), 'Magic breath! Slide anywhere!', 'assist = magic breath');
eq(I.t('vi', 'assist', null, r0), 'Hơi thở phép thuật! Bé miết chỗ nào cũng được!', 'assist vi');
eq(I.t('en', 'bloom', null, r0), 'Look, the flag pops up!', 'bloom = the flag pops up');
eq(I.t('en', 'pond', { shape: 'triangle' }, r0), 'A triangle island!', 'pond = shape island');
eq(I.t('vi', 'pond', { shape: 'star' }, r0), 'Hòn đảo hình ngôi sao!', 'pond vi uses the "hình …" form');
eq(I.t('en', 'pond', { shape: 'oval' }, r0), 'An oval island!', 'pond "An oval"');
eq(I.t('en', 'pond', {}, r0), 'A little island!', 'pond without shape → pond.any');
eq(I.t('en', 'plant', null, r0), 'A lantern lights up!', 'plant = a lantern lights');
eq(I.t('vi', 'plant', null, r0), 'Một chiếc đèn lồng sáng lên!', 'plant vi');
eq(I.t('en', 'splash', null, r0), 'WHEE! Loop-the-loop!', 'splash = loop-the-loop');
eq(I.t('en', 'surprise.butterfly', null, r0), 'Look! A seagull! Tap it!', 'butterfly surprise = seagull');
eq(I.t('vi', 'surprise.mole', null, r9), 'Ú òa! Bạn cua nè! Bé chạm vào nhé!', 'mole surprise = crab');
eq(I.t('en', 'p.nonsense', null, r0), I.t('en', 'p.any', null, r0), 'unknown prompt key → p.any');
eq(I.t('en', 'p1.nonsense', null, r0), I.t('en', 'p.any', null, r0), 'unknown p1 key → p.any');
eq(I.t('en', 'no.such.key'), 'no.such.key', 'unknown key → the key');

section('prompts: DESIGN examples, every param filled, routing, fallbacks');
eq(I.t('en', 'p.colors', { color: 'red' }, r0), 'Red! Trace the red route to the red flag!', 'p.colors en (REQUIREMENT)');
eq(I.t('vi', 'p.colors', { color: 'red' }, r0), 'Màu đỏ! Bé vẽ theo đường màu đỏ đến lá cờ đỏ nhé!', 'p.colors vi');
eq(I.t('en', 'p1.colors', { color: 'blue' }, r0), 'Trace the blue route to the blue flag!', 'p1.colors (one route)');
eq(I.t('vi', 'p1.colors', { color: 'green' }, r0), 'Bé ơi, vẽ theo đường màu xanh lá đến lá cờ xanh lá nhé!', 'p1.colors vi');
eq(I.t('en', 'p.colors', {}, r0), I.t('en', 'p.any', null, r0), 'p.colors without params → p.any');
eq(I.t('en', 'p.shapes', { shape: 'triangle' }, r0), 'Trace the triangle!', 'p.shapes en (DESIGN)');
eq(I.t('vi', 'p.shapes', { shape: 'triangle' }, r0), 'Bé vẽ theo hình tam giác nhé!', 'p.shapes vi (DESIGN)');
eq(I.t('vi', 'p.shapes', { shape: 'star' }, r9), 'Mình làm hòn đảo hình ngôi sao nào! Bé vẽ theo ngôi sao nhé!', 'p.shapes vi star');
eq(I.t('en', 'p.size', { size: 'big', shape: 'circle' }, r0), 'Trace the big circle!', 'p.size en (DESIGN)');
eq(I.t('vi', 'p.size', { size: 'small', shape: 'heart' }, r0), 'Bé vẽ theo trái tim nhỏ nhé!', 'p.size vi');
eq(I.t('en', 'p.size', { size: 'big' }, r0), 'Trace the big one!', 'p.size without shape → p.size.any');
eq(I.t('en', 'p.count', { n: 3 }, r0), 'Trace the number three!', 'p.count en (DESIGN)');
eq(I.t('vi', 'p.count', { n: 3 }, r0), 'Bé vẽ số ba nhé!', 'p.count vi (DESIGN)');
eq(I.t('en', 'p.animals', { animal: 'parrot', clue: 'sound' }, r0), 'Who says hello? Trace the route to the parrot!', 'p.animals sound');
eq(I.t('vi', 'p.animals', { animal: 'parrot', clue: 'sound' }, r0), 'Ai nói xin chào nhỉ? Bé vẽ đường đến con vẹt nhé!', 'p.animals sound vi (call carries its verb)');
eq(I.t('vi', 'p.animals', { animal: 'monkey', clue: 'sound' }, r0), 'Ai kêu khẹt khẹt nhỉ? Bé vẽ đường đến chú khỉ nhé!', 'p.animals monkey sound vi');
eq(I.t('en', 'p.animals', { animal: 'octopus', clue: 'trait' }, r0), 'Who has eight arms? Trace the route to the octopus!', 'p.animals trait (REQUIREMENT)');
eq(I.t('vi', 'p.animals', { animal: 'turtle', clue: 'trait' }, r0), 'Ai cõng chiếc mai trên lưng nhỉ? Bé vẽ đường đến chú rùa nhé!', 'p.animals trait vi');
eq(I.t('en', 'p.animals', { animal: 'pelican', clue: 'sound' }, r0), 'Who has a big beak pouch to scoop fish? Trace the route to the pelican!', 'pelican has no call → trait');
eq(I.t('en', 'p.animals', { animal: 'seal' }, r0), 'Who says ar-ar-ar? Trace the route to the seal!', 'no clue → sound when the animal has one');
eq(I.t('en', 'p.animals', { animal: 'monkey', clue: 'trait' }, r0), 'Who swings from tree to tree? Trace the route to the monkey!', 'monkey by trait');
eq(I.t('en', 'p.animals', { animal: 'dolphin', clue: 'trait' }, r0), 'Who jumps out of the water? Trace the route to the dolphin!', 'dolphin by trait');
eq(I.t('en', 'p.animals.sound', { animal: 'whale' }, r0), 'Who spouts water high up? Trace the route to the whale!', 'explicit .sound for whale falls back to .trait');
eq(I.t('en', 'p.animals', { animal: 'zebra' }, r0), I.t('en', 'p.any', null, r0), 'unknown animal → p.any (never "the zebra")');
eq(I.t('en', 'p1.animals', { animal: 'dolphin', clue: 'sound' }, r0), 'Who says eee-eee? The dolphin! Trace the route to it!', 'p1.animals sound');
eq(I.t('en', 'p.letters', { letter: 'B' }, r0), 'Trace the letter B!', 'p.letters (DESIGN)');
eq(I.t('en', 'p.lower', { letter: 'g' }, r0), 'Big G has a little friend. Trace small g!', 'p.lower capital/small');
eq(I.t('en', 'p.initial', { animal: 'dolphin' }, r0), 'What letter does dolphin start with? Trace that letter!', 'p.initial from animal');
eq(I.t('vi', 'p.initial', { word: 'rùa' }, r5), 'Bé nghe nè: Rùa! Bắt đầu bằng chữ gì nào? Bé vẽ theo nhé!', 'p.initial vi');
eq(I.t('en', 'p.add', { a: 2, b: 3 }, r0), 'What is 2 + 3? Trace the answer!', 'p.add');
eq(I.t('vi', 'p.sub', { a: 7, b: 2 }, r0), 'Bé ơi, 7 − 2 bằng mấy? Bé vẽ số đáp án nhé!', 'p.sub vi');
eq(I.t('en', 'p.oddeven', { parity: 'odd' }, r0), 'Trace an odd number!', 'p.oddeven odd');
eq(I.t('en', 'p.oddeven', { parity: 'even' }, r0), 'Trace an even number!', 'p.oddeven even');
eq(I.t('vi', 'p.oddeven', { parity: 'even' }, r0), 'Bé ơi, vẽ một số chẵn nhé!', 'p.oddeven vi');
eq(I.t('en', 'p1.count', {}, r0), I.t('en', 'p.any', null, r0), 'p1.count without n → p.count → p.any');
eq(I.t('en', 'p.trace', {}, r0), 'Now follow the dashes!', 'p.trace without what');
eq(I.t('en', 'p.trace', { what: { nameKind: 'shape', nameValue: 'triangle' } }, r0), 'Now trace the triangle! Follow the dashes!', 'p.trace shape');
eq(I.t('en', 'p.trace', { what: 'number', n: 4 }, r0), 'Now trace number four! Follow the dashes!', 'p.trace what number from n');
eq(I.t('en', 'p.trace', { what: 'stroke', color: 'red', stroke: 'wave' }, r0), 'Now trace the red route! Follow the dashes!', 'p.trace colour route');
eq(I.t('en', 'p.trace', { what: 'road', animal: 'whale' }, r0), 'Now trace the route to the whale! Follow the dashes!', 'p.trace animal route en');
eq(I.t('vi', 'p.trace', { what: 'road', animal: 'dolphin' }, r0), 'Giờ bé vẽ đường đến cá heo nhé! Theo các vạch nào!', 'p.trace animal route vi');
eq(I.t('en', 'p.trace', { what: 'letter', letter: 'b' }, r0), 'Now trace small b! Follow the dashes!', 'p.trace letter');
eq(I.t('en', 'p.trace', { what: 'stroke' }, r0), 'Now follow the dashes!', 'kind word without a value → p.trace.any');
for (const k of Object.keys(I.PROMPTS)) for (const lang of I.langs) ok(clean(I.t(lang, k, {}, r0)), `${lang} ${k} without params renders`);
// every prompt (p. and p1.) × every value × every wording
let psweep = 0;
for (const lang of I.langs) for (let v = 0; v < 3; v++) for (const pre of ['p.', 'p1.']) {
  const rng = () => (v + 0.5) / 3;
  const chk = (k, p) => { psweep++; const s = I.t(lang, pre + k, p, rng); if (!clean(s) || !positive(s) || s === I.t(lang, 'p.any', null, rng)) ok(false, `${lang} ${pre}${k} ${JSON.stringify(p)}: ${s}`); };
  for (const c of COLORS) chk('colors', { color: c });
  for (const sh of SHAPES) { chk('shapes', { shape: sh }); for (const sz of ['big', 'small']) chk('size', { size: sz, shape: sh }); }
  for (let n = 1; n <= 20; n++) chk('count', { n });
  for (const a of ANIMALS) for (const clue of ['sound', 'trait', undefined]) chk('animals', { animal: a, clue });
  for (const a of ANIMALS) chk('initial', { animal: a });
  for (const L of LETTERS) { chk('letters', { letter: L }); chk('lower', { letter: L }); }
  for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) { chk('add', { a, b }); if (a >= b) chk('sub', { a, b }); }
  for (const par of ['odd', 'even']) chk('oddeven', { parity: par });
}
ok(psweep > 3500, `swept ${psweep} prompts`);
for (const lang of I.langs) for (const a of CALLERS) for (const rv of [0, 0.5, 0.9])
  ok(I.t(lang, 'p.animals', { animal: a, clue: 'sound' }, () => rv).toLowerCase().includes(I.call(lang, a)), `${lang} p.animals ${a} says its call`);
for (const lang of I.langs) for (const a of ANIMALS) for (const pre of ['p.', 'p1.']) for (const rv of [0, 0.5, 0.9])
  ok(I.t(lang, pre + 'animals', { animal: a, clue: 'trait' }, () => rv).includes(I.trait(lang, a)), `${lang} ${pre}animals ${a} trait`);
// content.js clue rules (DT.ANIMAL_CLUE): 'sound' for parrot / monkey / seal / dolphin, 'trait' for all 8 — every pair has
// its own prompt, Talk question and wording; a trait-only animal asked with clue 'sound' still gets its trait
for (const lang of I.langs) for (const a of CALLERS) {
  ok(I.call(lang, a).length > 0, `${lang} ${a} has a call`);
  for (const pre of ['p.', 'p1.']) ok(I.has(lang, pre + 'animals.sound') && I.has(lang, pre + 'animals.trait'), `${lang} ${pre}animals.sound/.trait exist`);
  ok(I.t(lang, 'talk.animals', { animal: a, clue: 'sound' }).toLowerCase().includes(I.call(lang, a)), `${lang} talk.animals ${a} sound`);
}
for (const lang of I.langs) for (const a of ANIMALS) ok(I.t(lang, 'talk.animals', { animal: a, clue: 'trait' }).includes(I.trait(lang, a)), `${lang} talk.animals ${a} trait`);
for (const lang of I.langs) for (const a of TRAIT_ONLY) for (const pre of ['p.', 'p1.', 'talk.']) for (const rv of [0, 0.5, 0.9])
  ok(I.t(lang, pre + 'animals', { animal: a, clue: 'sound' }, () => rv).includes(I.trait(lang, a)), `${lang} ${pre}animals ${a} clue sound → trait`);
for (const lang of I.langs) for (const a of ANIMALS) for (const pre of ['p.', 'p1.']) for (const rv of [0, 0.5, 0.9])
  ok(I.t(lang, pre + 'animals', { animal: a }, () => rv).toLowerCase().includes(I.name(lang, 'animal', a).toLowerCase()), `${lang} ${pre}animals ${a} names the animal`);

section('names for every kind × value');
const NAME_CASES = { color: COLORS, hue: COLORS, shape: SHAPES, form: SHAPES, stroke: STROKES, size: ['big', 'small'], animal: ANIMALS,
  word: ANIMALS, trait: ANIMALS, call: CALLERS, parity: ['odd', 'even'] };
const DESIGN_VI = {
  color: { red: 'màu đỏ', blue: 'màu xanh dương', yellow: 'màu vàng', green: 'màu xanh lá', orange: 'màu cam', purple: 'màu tím', pink: 'màu hồng' },
  hue: { red: 'đỏ', blue: 'xanh dương', yellow: 'vàng', green: 'xanh lá', orange: 'cam', purple: 'tím', pink: 'hồng' },
  shape: { circle: 'hình tròn', square: 'hình vuông', triangle: 'hình tam giác', star: 'ngôi sao', heart: 'trái tim',
    rect: 'hình chữ nhật', diamond: 'hình thoi' },
  form: { star: 'hình ngôi sao', heart: 'hình trái tim', circle: 'hình tròn' },
  animal: { parrot: 'con vẹt', monkey: 'chú khỉ', seal: 'hải cẩu', dolphin: 'cá heo', turtle: 'chú rùa', octopus: 'bạch tuộc',
    whale: 'cá voi', pelican: 'bồ nông' },
  word: { parrot: 'vẹt', monkey: 'khỉ', seal: 'hải cẩu', dolphin: 'cá heo', turtle: 'rùa', octopus: 'bạch tuộc', whale: 'cá voi',
    pelican: 'bồ nông' },
  call: { parrot: 'nói xin chào', monkey: 'kêu khẹt khẹt', seal: 'kêu áp áp áp', dolphin: 'kêu ét ét' },
  trait: { octopus: 'có tám cái chân', turtle: 'cõng chiếc mai trên lưng' },
  size: { big: 'to', small: 'nhỏ' } };
const DESIGN_EN = { call: { parrot: 'hello', monkey: 'ooh-ooh aah-aah', seal: 'ar-ar-ar', dolphin: 'eee-eee' },
  trait: { parrot: 'can talk', seal: 'claps its flippers', dolphin: 'jumps out of the water', turtle: 'carries its shell on its back',
    octopus: 'has eight arms', whale: 'spouts water high up', pelican: 'has a big beak pouch to scoop fish' },
  shape: { rect: 'rectangle' } };
for (const [kind, vals] of Object.entries(NAME_CASES)) for (const v of vals) for (const lang of I.langs) {
  const n = I.name(lang, kind, v);
  ok(clean(n) && n !== 'undefined', `${lang} name ${kind} ${v}: ${n}`);
  if (lang === 'vi') ok(n !== v, `vi name ${kind} ${v} is translated (${n})`);
  if (kind !== 'hue' && kind !== 'word') ok(I.NAME_TABLE[lang][kind][v] != null, `${lang} ${kind} "${v}" has its own entry (not a fallback)`);
  const want = (lang === 'vi' ? DESIGN_VI : DESIGN_EN)[kind];
  if (want && want[v]) eq(n, want[v], `${lang} ${kind} ${v} = DESIGN §6`);
}
for (const a of TRAIT_ONLY) for (const lang of I.langs) eq(I.call(lang, a), '', `${lang} ${a} has no call (asked by a trait)`);
eq(I.name('vi', 'color', 'red', { bare: true }), 'đỏ', 'bare colour option');
eq(I.name('en', 'animal', 'whale', { size: 'big' }), 'big whale', 'en animal with size');
eq(I.name('vi', 'animal', 'whale', { size: 'big' }), 'cá voi to', 'vi animal with size');
eq(I.name('vi', 'animal', 'animal_seal'), 'hải cẩu', 'sprite id animal_seal');
for (let n = 0; n <= 20; n++) for (const lang of I.langs) ok(clean(I.name(lang, 'number', n)) && !/\d/.test(I.name(lang, 'number', n)), `${lang} number ${n} → a word`);
eq(I.name('vi', 'number', 15), 'mười lăm', 'vi 15');
eq(I.name('vi', 'number', 20), 'hai mươi', 'vi 20');
eq(I.name('en', 'number', 13), 'thirteen', 'en 13');
eq(I.name('en', 'flowers', 1), 'one gold coin', 'en one gold coin (kind name kept)');
eq(I.name('en', 'coins', 4), 'four gold coins', 'en coins kind');
eq(I.name('vi', 'flowers', 3), 'ba đồng vàng', 'vi ba đồng vàng');
for (const L of LETTERS) { ok(clean(I.name('en', 'letter', L)), 'en letter ' + L); ok(clean(I.name('vi', 'letter', L)), 'vi letter ' + L); }
for (const L of 'ĂÂĐÊÔƠƯ'.split('')) ok(clean(I.name('vi', 'letter', L)) && I.LETTER_VI[L], 'vi letter ' + L);
eq(I.name('vi', 'letter', 'B'), 'bờ', 'vi phonics B');
eq(I.name('vi', 'letter', 'K'), 'ca', 'vi phonics K');
eq(I.name('vi', 'letter', 'Ê'), 'ê', 'vi phonics Ê');
eq(I.name('en', 'sum', '2+3'), 'two plus three', 'en sum');
eq(I.name('vi', 'diff', '7−2'), 'bảy trừ hai', 'vi diff');
eq(I.name('en', 'text', '4+1'), 'four plus one', 'text expr');
eq(I.name('vi', 'parity', 'even'), 'chẵn', 'vi even');
for (const lang of I.langs) for (const a of ANIMALS) ok(clean(I.sound(lang, a)) && /!$/.test(I.sound(lang, a)) && I.t(lang, 'sound.' + a) === I.sound(lang, a), `${lang} sound ${a}: ${I.sound(lang, a)}`);
const DESIGN_SOUND = { en: { parrot: 'Hello! Hello!', monkey: 'Ooh-ooh aah-aah!', seal: 'Ar-ar-ar!', dolphin: 'Eee-eee!' },
  vi: { parrot: 'Xin chào! Xin chào!', monkey: 'Khẹt khẹt!', seal: 'Áp áp áp!', dolphin: 'Ét ét!' } };
for (const lang of I.langs) for (const a of CALLERS) eq(I.sound(lang, a), DESIGN_SOUND[lang][a], `${lang} ${a} sound (DESIGN §0.6)`);
for (const lang of I.langs) for (const a of ANIMALS) ok(clean(I.trait(lang, a)) && !I.trait(lang, a).toLowerCase().includes(I.name(lang, 'word', a)), `${lang} ${a} trait without its own name: ${I.trait(lang, a)}`);
eq(I.sound('en', 'zebra'), '', 'unknown animal → no sound');
// initial-topic default words: distinct first letters exist, VI keeps the letter's own marks
for (const lang of I.langs) for (const e of DT.WORDS[lang]) {
  ok(ANIMALS.includes(e.animal) && e.initial === e.initial.toUpperCase() && e.initial.length === 1, `${lang} word ${e.word} initial ${e.initial}`);
  ok(!/^(con|chú|bạn) /.test(e.word), `${lang} initial word ${e.word} has no classifier`);
}
eq(I.initialOf('vi', 'turtle').first, 'R', 'vi rùa → R');
eq(I.initialOf('vi', 'parrot').first, 'V', 'vi vẹt → V');
eq(I.initialOf('vi', 'octopus').first, 'B', 'vi bạch tuộc → B');
eq(I.initialOf('vi', 'monkey').first, 'K', 'vi khỉ → K');
eq(I.initialOf('en', 'octopus').first, 'O', 'en octopus → O');
for (const lang of I.langs) ok(new Set(DT.WORDS[lang].map(e => e.initial)).size >= 6, `${lang}: ≥ 6 distinct first letters for the initial topic`);
// phrases
eq(I.phrase('en', { nameKind: 'shape', nameValue: 'oval' }), 'the oval', 'phrase shape en');
eq(I.phrase('vi', { nameKind: 'animal', nameValue: 'parrot' }), 'con vẹt', 'phrase animal vi');
eq(I.phrase('en', { nameKind: 'animal', nameValue: 'octopus' }), 'the octopus', 'phrase animal en');
eq(I.phrase('en', { nameKind: 'size', nameValue: 'small' }), 'the small one', 'phrase size en');
eq(I.phrase('en', { nameKind: 'size', nameValue: 'big', shape: 'circle' }), 'the big circle', 'phrase size + shape en');
eq(I.phrase('vi', { nameKind: 'size', nameValue: 'big', shape: 'star' }), 'ngôi sao to', 'phrase size + shape vi');
eq(I.phrase('vi', { nameKind: 'size', nameValue: 'big' }), 'cái to', 'phrase size vi');
eq(I.phrase('en', { nameKind: 'shape', nameValue: 'circle', size: 'small' }), 'the small circle', 'phrase shape with size');
eq(I.phrase('en', { nameKind: 'letter', nameValue: 'd' }), 'small d', 'phrase small letter');
eq(I.phrase('vi', { nameKind: 'letter', nameValue: 'D' }), 'chữ D', 'phrase letter vi');
eq(I.phrase('vi', 'number', 5), 'số năm', 'phrase number vi');
eq(I.phrase('en', { kind: 'glyph', text: '7' }), 'number seven', 'phrase glyph');

section('words() — accepted spoken forms (digits, no diacritics), matched back by the matcher');
function ch(lang, kind, values) { return values.map(v => ({ id: String(v), words: I.words(lang, kind, v) })); }
const colEn = ch('en', 'color', ['red', 'blue', 'green', 'pink']);
const WORD_CASES = { color: COLORS, shape: SHAPES, size: ['big', 'small'], animal: ANIMALS, word: ANIMALS, parity: ['odd', 'even'] };
const MATCH_CASES = { color: COLORS, shape: SHAPES.filter(s => s !== 'rect'), stroke: STROKES, size: ['big', 'small'], animal: ANIMALS,
  parity: ['odd', 'even'] };
for (const [kind, vals] of Object.entries(WORD_CASES)) for (const lang of I.langs) for (const v of vals) {
  const ws = I.words(lang, kind, v);
  ok(ws.length >= 1 && ws.every(w => w === w.toLowerCase()), `${lang} words ${kind} ${v}: lower-case forms (${ws.length})`);
  ok(ws.includes(I.name(lang, kind, v).toLowerCase()), `${lang} words ${kind} ${v} include the name`);
  ok(ws.includes(I.stripMarks(I.name(lang, kind, v)).toLowerCase()), `${lang} words ${kind} ${v} include the no-diacritic name`);
}
for (const [kind, vals] of Object.entries(MATCH_CASES)) for (const lang of I.langs) {
  const set = ch(lang, kind, vals);
  for (const v of vals) {
    eq(V.match([I.name(lang, kind, v)], set), String(v), `${lang} "${I.name(lang, kind, v)}" → ${kind} ${v}`);
    eq(V.match([I.stripMarks(I.name(lang, kind, v))], set), String(v), `${lang} no diacritics "${I.stripMarks(I.name(lang, kind, v))}" → ${v}`);
    for (const w of I.words(lang, kind, v)) if (!w.startsWith('=')) eq(V.match([w], set), String(v), `${lang} ${kind} accepted form "${w}" → ${v}`);
  }
}
for (let n = 0; n <= 20; n++) for (const lang of I.langs) {
  const ws = I.words(lang, 'number', n);
  ok(ws.includes(String(n)), `${lang} number ${n} accepts the digit`);
  if (n > 0) ok(ws.includes(I.stripMarks(I.name(lang, 'number', n))), `${lang} number ${n} accepts the no-diacritic word`);
  if (n > 0) eq(V.match([I.name(lang, 'number', n)], ch(lang, 'number', [n, n + 1, n - 1 === 0 ? n + 2 : n - 1])), String(n), `${lang} spoken ${n}`);
}
const animEn = ch('en', 'animal', ANIMALS), animVi = ch('vi', 'animal', ANIMALS);
for (const a of ANIMALS) {
  eq(V.match(['the ' + I.name('en', 'animal', a) + '!'], animEn), a, `en "the ${a}!"`);
  const vi = I.name('vi', 'animal', a), bare = I.name('vi', 'word', a);
  eq(V.match([bare], animVi), a, `vi bare "${bare}" → ${a}`);
  eq(V.match(['là ' + vi + ' đó'], animVi), a, `vi "là ${vi} đó" → ${a}`);
  eq(V.match(['con ' + bare], animVi), a, `vi "con ${bare}" → ${a}`);
}
for (const a of CALLERS) for (const lang of I.langs) eq(V.match([I.call(lang, a)], ch(lang, 'animal', ANIMALS)), a, `${lang} answering with the call "${I.call(lang, a)}" → ${a}`);
for (const [said, want] of [['khi', 'monkey'], ['vet', 'parrot'], ['ca heo', 'dolphin'], ['rua', 'turtle'], ['bach tuoc', 'octopus'],
  ['con rùa', 'turtle'], ['chim bồ nông', 'pelican'], ['ca voi', 'whale'], ['hai cau', 'seal'], ['con khỉ', 'monkey'], ['xin chào', 'parrot'],
  ['khẹt khẹt', 'monkey'], ['rùa biển', 'turtle'], ['là bạch tuộc đó', 'octopus']])
  eq(V.match([said], animVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['polly', 'parrot'], ['a monkey', 'monkey'], ['sea lion', 'seal'], ['tortoise', 'turtle'], ['a big whale', 'whale'],
  ['octopuses', 'octopus'], ['pelicans', 'pelican'], ['dolphins', 'dolphin'], ['hello', 'parrot'], ['the turtle', 'turtle']])
  eq(V.match([said], animEn), want, `en "${said}" → ${want}`);
eq(V.match(['cá'], animVi), null, 'vi "cá" alone (cá heo / cá voi) matches nothing');
eq(V.match(['con'], animVi), null, 'vi "con" alone matches nothing');
eq(V.match(['chú'], animVi), null, 'vi "chú" alone matches nothing');
eq(V.match(['xanh'], ch('vi', 'color', COLORS)), null, '"xanh" alone is ambiguous');
eq(V.match(['màu xanh dương'], ch('vi', 'color', COLORS)), 'blue', 'vi "màu xanh dương"');
eq(V.match(['mau do'], ch('vi', 'color', COLORS)), 'red', 'vi no-diacritic "mau do"');
eq(V.match(['ngôi sao'], ch('vi', 'shape', ['circle', 'star', 'heart'])), 'star', 'vi "ngôi sao"');
eq(V.match(['hình trái tim'], ch('vi', 'shape', ['circle', 'star', 'heart'])), 'heart', 'vi "hình trái tim"');
eq(V.match(['ba'], ch('vi', 'number', [3, 5, 12])), '3', '"ba" → 3');
eq(V.match(['muoi hai'], ch('vi', 'number', [3, 5, 12])), '12', '"muoi hai" → 12');
eq(V.match(['I think five'], ch('en', 'number', [3, 5, 12])), '5', '"I think five"');
eq(V.match(['three gold coins'], ch('en', 'number', [2, 3, 4])), '3', 'en "three gold coins" → 3');
eq(V.match(['ba đồng vàng'], ch('vi', 'number', [2, 3, 4])), '3', 'vi "ba đồng vàng" → 3');
eq(V.match(['7'], ch('en', 'number', [6, 7, 8])), '7', 'digit transcript "7"');
eq(V.match(['không biết'], ch('vi', 'number', [0, 1])), null, '"không biết" is not 0');
eq(V.match(['số chẵn'], ch('vi', 'parity', ['odd', 'even'])), 'even', '"số chẵn"');
eq(V.match(['bee'], ch('en', 'letter', ['A', 'B', 'C'])), 'B', '"bee" → B');
eq(V.match(['chữ tờ'], ch('vi', 'letter', ['B', 'C', 'T'])), 'T', '"chữ tờ" → T');
eq(V.match(['ê'], ch('vi', 'letter', ['E', 'Ê', 'O'])), 'Ê', 'vi "ê" → Ê (not E)');
eq(V.match(['ô'], ch('vi', 'letter', ['O', 'Ô', 'Ơ'])), 'Ô', 'vi "ô" → Ô');
eq(V.match(['two plus three'], ch('en', 'sum', ['2+3', '1+1'])), '2+3', 'en sum spoken');
eq(V.match(['nhỏ xíu'], ch('vi', 'size', ['big', 'small'])), 'small', 'vi small');
eq(V.match(['seal'], [{ id: 'c', kind: 'animal', value: 'seal' }, { id: 'p', kind: 'animal', value: 'whale' }], 'en'), 'c', '{id,kind,value} choices');
eq(V.match(['banana'], colEn), null, 'unrelated → null');
eq(V.match([null, undefined], colEn), null, 'garbage transcripts → null');

section('game lines: sayNameTap / sayTraceDone / sayWrong / count / critter');
eq(I.sayNameTap('en', { right: false, nameKind: 'color', nameValue: 'blue' }, r0), 'That’s the blue route!', 'nameTap colour');
eq(I.sayNameTap('en', { right: true, nameKind: 'color', nameValue: 'blue' }, r0), 'That’s the blue route! Yes! Now slide your finger along the dashes!', 'nameTap right route → go');
eq(I.sayNameTap('en', { right: false, nameKind: 'color', nameValue: 'blue', topic: 'colors', params: { color: 'red' } }, r0),
  'That’s the blue route! Let’s find the red route!', 'nameTap wrong colour en → the goal');
eq(I.sayNameTap('vi', { right: false, nameKind: 'color', nameValue: 'blue', topic: 'colors', params: { color: 'red' } }, r0),
  'Đây là đường màu xanh dương! Mình tìm đường màu đỏ nhé!', 'nameTap wrong colour vi → the goal');
eq(I.sayNameTap('en', { right: false, nameKind: 'shape', nameValue: 'circle', topic: 'shapes', params: { shape: 'triangle' } }, r0),
  'That’s the circle! Let’s find the triangle!', 'nameTap shape (DESIGN)');
eq(I.sayNameTap('en', { right: false, nameKind: 'number', nameValue: 4 }, r0), 'That’s number four!', 'nameTap number (DESIGN)');
eq(I.sayNameTap('en', { right: false, nameKind: 'animal', nameValue: 'octopus' }, r0), 'That’s the octopus! Bloop bloop!', 'nameTap animal');
eq(I.sayNameTap('vi', { right: false, nameKind: 'animal', nameValue: 'octopus' }, r0), 'Đây là bạch tuộc! Lụp bụp!', 'nameTap animal vi');
eq(I.sayNameTap('en', { right: false, nameKind: 'number', nameValue: 6, topic: 'add', params: { a: 2, b: 3 } }, r0), 'That’s number six!', 'nameTap maths: never the answer');
eq(I.sayNameTap('en', { right: false, nameKind: 'size', nameValue: 'small', topic: 'size', params: { size: 'big', shape: 'heart' } }, r0),
  'That’s the small heart! Let’s find the big heart!', 'nameTap size');
eq(I.sayNameTap('en', { right: false, label: { kind: 'letter', value: 'b' } }, r0), 'That’s small b!', 'nameTap from label');
eq(I.sayNameTap('en', {}, r0), 'Start at the big gold star!', 'nameTap unknown → offTap');
ok(I.sayPick === I.sayNameTap, 'sayPick = sayNameTap (bakery name kept)');
// trace done
eq(I.sayTraceDone('en', { what: 'stroke', color: 'red', nameKind: 'color', nameValue: 'red' }, r0), 'A red route! The flag is up!', 'traceDone colour');
eq(I.sayTraceDone('vi', { what: 'stroke', color: 'red' }, r0), 'Đường màu đỏ! Lá cờ dựng lên rồi!', 'traceDone colour vi from what+color');
eq(I.sayTraceDone('en', { what: 'stroke', color: 'orange' }, r9), 'You found the orange flag!', 'traceDone colour [2]');
eq(I.sayTraceDone('vi', { what: 'stroke', color: 'orange' }, r9), 'Bé tìm được lá cờ cam rồi nè!', 'traceDone colour vi [2] uses {hue}');
eq(I.sayTraceDone('en', { what: 'shape', value: 'triangle' }, r0), 'A triangle! Beautiful!', 'traceDone shape');
eq(I.sayTraceDone('en', { nameKind: 'shape', nameValue: 'oval' }, r0), 'An oval! Beautiful!', 'traceDone an oval');
eq(I.sayTraceDone('en', { topic: 'size', params: { size: 'big', shape: 'circle' }, nameKind: 'size', nameValue: 'big' }, r0), 'You traced the big circle! Beautiful!', 'traceDone size');
eq(I.sayTraceDone('vi', { label: { kind: 'shape', value: 'star', size: 'small' } }, r0), 'Bé vẽ xong ngôi sao nhỏ rồi! Đẹp quá!', 'traceDone size from label vi');
eq(I.sayTraceDone('en', { what: 'number', value: 3 }, r0), 'A beautiful three!', 'traceDone number');
eq(I.sayTraceDone('vi', { nameKind: 'number', nameValue: 3 }, r0), 'Số ba đẹp quá!', 'traceDone number vi');
eq(I.sayTraceDone('en', { what: 'letter', value: 'B' }, r0), 'Letter B! Beautiful!', 'traceDone letter');
eq(I.sayTraceDone('en', { nameKind: 'letter', nameValue: 'b' }, r0), 'Small b! Beautiful!', 'traceDone small letter');
eq(I.sayTraceDone('en', { topic: 'initial', params: { animal: 'dolphin' }, nameKind: 'letter', nameValue: 'D' }, r0), 'D for dolphin! Beautiful!', 'traceDone initial');
eq(I.sayTraceDone('vi', { topic: 'initial', params: { animal: 'turtle' }, nameKind: 'letter', nameValue: 'R' }, r0), 'Chữ R, rùa! Đẹp quá!', 'traceDone initial vi');
eq(I.sayTraceDone('en', { topic: 'add', params: { a: 2, b: 3 }, nameKind: 'number', nameValue: 5 }, r0), '2 + 3 is five! Beautiful!', 'traceDone sum');
eq(I.sayTraceDone('en', { topic: 'oddeven', nameKind: 'number', nameValue: 4 }, r0), 'Four is even! Beautiful!', 'traceDone parity');
eq(I.sayTraceDone('en', { what: 'road', goal: { kind: 'animal', animal: 'parrot' } }, r0), 'Hello! Hello! The parrot jumps for joy!', 'traceDone animal = the critter line');
eq(I.sayTraceDone('vi', { nameKind: 'animal', nameValue: 'turtle' }, r0), 'Ú òa! Chú rùa nhảy cẫng lên vui quá!', 'traceDone animal vi');
eq(I.sayTraceDone('en', { path: { kind: 'glyph', text: '7' } }, r0), 'A beautiful seven!', 'traceDone from a bakery-style path spec');
eq(I.sayTraceDone('en', {}, r0), 'Beautiful!', 'traceDone unknown → neutral');
// wrong
const wr = (got, want, extra) => Object.assign({ got, want, streak: 1 }, extra || {});
eq(I.sayWrong('en', wr({ nameKind: 'color', nameValue: 'yellow' }, { nameKind: 'color', nameValue: 'blue' }), r0),
  'That’s the yellow route. Let’s trace the blue route!', 'wrong colour en');
eq(I.sayWrong('vi', wr({ nameKind: 'color', nameValue: 'yellow' }, { nameKind: 'color', nameValue: 'blue' }), r0),
  'Đây là đường màu vàng. Mình vẽ đường màu xanh dương nhé!', 'wrong colour vi');
eq(I.sayWrong('en', wr({ nameKind: 'shape', nameValue: 'circle' }, { nameKind: 'shape', nameValue: 'triangle' }), r0),
  'That’s the circle. Let’s trace the triangle!', 'wrong shape en (DESIGN)');
eq(I.sayWrong('vi', wr({ nameKind: 'shape', nameValue: 'circle' }, { nameKind: 'shape', nameValue: 'triangle' }), r0),
  'Đây là hình tròn. Mình vẽ hình tam giác nhé!', 'wrong shape vi');
eq(I.sayWrong('en', wr({ nameKind: 'animal', nameValue: 'seal' }, { nameKind: 'animal', nameValue: 'dolphin' }), r0),
  'Ar-ar-ar! That’s the seal. Let’s find the dolphin!', 'wrong animal en with the traced animal’s sound');
eq(I.sayWrong('vi', wr({ nameKind: 'animal', nameValue: 'monkey' }, { nameKind: 'animal', nameValue: 'parrot' }), r0),
  'Khẹt khẹt! Đây là chú khỉ. Mình tìm con vẹt nhé!', 'wrong animal vi');
eq(I.sayWrong('en', wr({ nameKind: 'size', nameValue: 'small' }, { nameKind: 'size', nameValue: 'big' }, { params: { shape: 'circle' } }), r0),
  'That’s the small circle. Let’s trace the big circle!', 'wrong size en');
eq(I.sayWrong('vi', wr({ nameKind: 'size', nameValue: 'small' }, { nameKind: 'size', nameValue: 'big' }), r0),
  'Đây là cái nhỏ. Mình vẽ cái to nhé!', 'wrong size vi (no shape)');
eq(I.sayWrong('en', wr({ nameKind: 'letter', nameValue: 'D' }, { nameKind: 'letter', nameValue: 'B' }), r0),
  'That’s letter D. Let’s trace letter B!', 'wrong letter en');
eq(I.sayWrong('en', wr({ nameKind: 'number', nameValue: 5 }, { nameKind: 'number', nameValue: 3 }, { topic: 'count' }), r0),
  'That’s number five. Let’s trace number three!', 'wrong count numeral');
const mathEn = I.sayWrong('en', wr({ nameKind: 'number', nameValue: 6 }, { nameKind: 'number', nameValue: 5 }, { topic: 'add' }), r0);
eq(mathEn, 'That’s number six. Let’s count again!', 'wrong add: no answer given');
for (let v = 0; v < 3; v++) for (const lang of I.langs) {
  const s = I.sayWrong(lang, wr({ nameKind: 'number', nameValue: 6 }, { nameKind: 'number', nameValue: 5 }, { topic: 'sub' }), () => v / 3 + 0.1);
  ok(!/năm|five|\b5\b/.test(s) && /sáu|six/.test(s), `${lang} maths wrong line [${v}]: ${s}`);
}
eq(I.sayWrong('en', wr({ nameKind: 'number', nameValue: 4 }, { nameKind: 'parity', nameValue: 'odd' }, { topic: 'oddeven' }), r0),
  'Four is even! Let’s look for another one!', 'wrong parity en');
eq(I.sayWrong('en', wr({ nameKind: 'letter', nameValue: 'M' }, { nameKind: 'letter', nameValue: 'W' }, { topic: 'initial', params: { animal: 'whale' } }), r0),
  'That’s letter M. Listen: Whale! Let’s look again!', 'wrong initial en (says the word, not the answer)');
eq(I.sayWrong('vi', wr({ nameKind: 'letter', nameValue: 'M' }, { nameKind: 'letter', nameValue: 'K' }, { topic: 'initial', params: { word: 'khỉ' } }), r0),
  'Đây là chữ M. Bé nghe nè: Khỉ! Mình tìm lại nhé!', 'wrong initial vi');
eq(I.sayWrong('en', wr({ nameKind: 'shape', nameValue: 'star' }, { nameKind: 'shape', nameValue: 'star' }), r0), 'Let’s look again!', 'same thing → generic');
eq(I.sayWrong('en', {}, r0), 'Let’s look again!', 'empty event → generic');
// counting, critters
for (let i = 0; i <= 20; i++) { eq(I.sayCount('en', i), I.t('en', 'count.' + i), 'sayCount ' + i); ok(clean(I.sayCount('vi', i)), 'vi count ' + i); }
eq(I.sayCount('en', 3), 'Three!', 'Three!');
eq(I.sayCount('vi', 15), 'Mười lăm!', 'Mười lăm!');
eq(I.sayCount('en', 25), '25!', 'beyond 20 → digits');
eq(I.sayCountDone('en', { n: 3 }, r0), 'Three gold coins!', 'countDone en');
eq(I.sayCountDone('en', { n: 1 }, r0), 'One gold coin!', 'countDone singular');
eq(I.sayCountDone('vi', { n: 5 }, r0), 'Năm đồng vàng!', 'countDone vi');
eq(I.sayCountDone('en', {}, r0), 'Shiny gold coins!', 'countDone without n');
for (const lang of I.langs) for (const a of ANIMALS) for (const rv of [0, 0.4, 0.8]) {
  const s = I.sayCritter(lang, { animal: a }, () => rv);
  ok(clean(s) && positive(s) && s.startsWith(I.sound(lang, a)) && s.length <= 48, `${lang} critter ${a}: ${s}`);
}
eq(I.sayCritter('en', { animal: 'parrot' }, r0), 'Hello! Hello! The parrot jumps for joy!', 'critter parrot en: jumps for joy');
eq(I.sayCritter('vi', 'parrot', r0), 'Xin chào! Xin chào! Con vẹt nhảy cẫng lên!', 'critter parrot vi, string arg');
eq(I.sayCritter('en', { animal: 'octopus' }, r9), 'Bloop bloop! The octopus waves eight arms!', 'critter octopus [2]');
ok(clean(I.sayCritter('en', { animal: 'zebra' }, r0)), 'critter unknown animal → generic');
ok(I.sayHome === I.sayCritter, 'sayHome = sayCritter (bakery name kept)');
// sweep: every thing × topic, every wrong pair — clean and positive
let sweep = 0;
const THINGS = [].concat(COLORS.map(v => ({ nameKind: 'color', nameValue: v })), SHAPES.map(v => ({ nameKind: 'shape', nameValue: v })),
  ANIMALS.map(v => ({ nameKind: 'animal', nameValue: v })), ['big', 'small'].map(v => ({ nameKind: 'size', nameValue: v })),
  LETTERS.map(v => ({ nameKind: 'letter', nameValue: v })), LETTERS.map(v => ({ nameKind: 'letter', nameValue: v.toLowerCase() })),
  Array.from({ length: 21 }, (_, n) => ({ nameKind: 'number', nameValue: n })));
const PARAMS = { a: 1, b: 2, animal: 'dolphin', color: 'red', shape: 'heart', size: 'big', n: 4, letter: 'B' };
for (const lang of I.langs) for (const th of THINGS) {
  for (const topic of [null, 'colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'oddeven', 'add']) for (const right of [true, false]) {
    const s = I.sayNameTap(lang, Object.assign({ right, topic, params: PARAMS }, th), r9);
    sweep++; if (!clean(s) || !positive(s)) ok(false, `${lang} nameTap ${JSON.stringify(th)} ${topic} ${right}: ${s}`);
    const d = I.sayTraceDone(lang, Object.assign({ topic, params: PARAMS }, th), r9);
    sweep++; if (!clean(d) || !positive(d) || d === I.t(lang, 'trace.done.any', null, r9)) ok(false, `${lang} traceDone ${JSON.stringify(th)} ${topic}: ${d}`);
  }
  for (const w of THINGS.filter((x, i) => i % 5 === 0)) for (const topic of [null, 'add', 'oddeven', 'initial', 'size']) {
    const s = I.sayWrong(lang, { got: th, want: w, topic, params: { animal: 'seal', shape: 'star' } }, r9);
    sweep++; if (!clean(s) || !positive(s)) ok(false, `${lang} wrong ${JSON.stringify(th)} want ${JSON.stringify(w)} ${topic}: ${s}`);
  }
  ok(clean(I.phrase(lang, th)), `${lang} phrase ${JSON.stringify(th)}: ${I.phrase(lang, th)}`);
}
ok(sweep > 8000, `swept ${sweep} lines`);
for (const lang of I.langs) for (const ev of [null, undefined, 5, 'x', [], { label: 7 }, { nameKind: 'zzz', nameValue: {} }, { want: 'x' },
  { path: 'x' }, { what: 'glyph' }, { n: 'x' }, { goal: 'x' }]) {
  let out;
  try { out = [I.sayNameTap(lang, ev), I.sayTraceDone(lang, ev), I.sayWrong(lang, ev), I.sayCountDone(lang, ev), I.sayCritter(lang, ev)]; } catch (e) { out = null; }
  ok(out && out.every(clean), `${lang} garbage ${JSON.stringify(ev)} → ${JSON.stringify(out)}`);
}

section('talk');
eq(I.t('en', 'talk.colors', { color: 'red' }), 'Which flag is red?', 'talk.colors en');
eq(I.t('vi', 'talk.colors', { color: 'red' }), 'Lá cờ nào màu đỏ nhỉ?', 'talk.colors vi');
eq(I.t('en', 'talk.colors', {}), 'What colour is this?', 'talk.colors without colour');
eq(I.t('vi', 'talk.shapes', { shape: 'circle' }), 'Hình tròn ở đâu nhỉ?', 'talk.shapes vi');
eq(I.t('vi', 'talk.shapes', { shape: 'heart' }), 'Trái tim ở đâu nhỉ?', 'talk.shapes vi heart');
eq(I.t('en', 'talk.size', { size: 'big' }), 'Which one is big?', 'talk.size en');
eq(I.t('vi', 'talk.size', { size: 'small' }), 'Cái nào nhỏ nhỉ?', 'talk.size vi');
eq(I.t('en', 'talk.count', { n: 4 }), 'How many gold coins are there?', 'talk.count never says the answer');
eq(I.t('vi', 'talk.count', { n: 4 }), 'Có mấy đồng vàng nào?', 'talk.count vi');
eq(I.t('en', 'talk.animals', { animal: 'parrot' }), 'Who says hello?', 'talk.animals = who says …? (never names the answer)');
eq(I.t('vi', 'talk.animals', { animal: 'monkey' }), 'Ai kêu khẹt khẹt nhỉ?', 'talk.animals vi');
eq(I.t('en', 'talk.animals', { animal: 'octopus' }), 'Who has eight arms?', 'talk.animals octopus by trait');
eq(I.t('vi', 'talk.animals', { animal: 'pelican' }), 'Ai có cái túi to dưới mỏ để xúc cá nhỉ?', 'talk.animals pelican vi');
eq(I.t('en', 'talk.animals', { animal: 'seal', clue: 'trait' }), 'Who claps its flippers?', 'talk.animals clue trait');
for (const lang of I.langs) for (const a of ANIMALS) for (const clue of ['sound', 'trait'])
  ok(!I.t(lang, 'talk.animals', { animal: a, clue }).toLowerCase().includes(I.name(lang, 'word', a)), `${lang} talk.animals ${a} ${clue} does not name the answer`);
eq(I.t('en', 'talk.animals', {}), 'Who is this?', 'talk.animals without animal');
eq(I.t('en', 'talk.animalsFind', { animal: 'whale' }), 'Where is the whale?', 'talk.animalsFind');
eq(I.t('en', 'talk.letters', { letter: 'M' }), 'Where is the letter M?', 'talk.letters');
eq(I.t('en', 'talk.lower', { letter: 'G', small: 'g' }), 'Where is small g? It goes with big G!', 'talk.lower');
eq(I.t('vi', 'talk.initial', { animal: 'turtle', letter: 'R' }), 'Rùa bắt đầu bằng chữ gì nhỉ?', 'talk.initial vi (no answer)');
eq(I.t('en', 'talk.initial', { animal: 'pelican', letter: 'P' }), 'Which letter does pelican start with?', 'talk.initial en from animal');
eq(I.t('en', 'talk.add', { a: 2, b: 3 }), 'What is 2 + 3?', 'talk.add');
eq(I.t('en', 'talk.add', {}), 'What is the answer?', 'talk.add without a/b');
eq(I.t('en', 'talk.oddeven', { parity: 'odd' }), 'Which number is odd?', 'talk.oddeven');
eq(I.t('vi', 'talk.oddeven', { parity: 'even' }), 'Số nào là số chẵn nhỉ?', 'talk.oddeven vi');
// content's Talk choices are {id, thing:{kind, …}, value}
const blob = { id: 'c0', thing: { kind: 'flag', color: 'blue' }, value: 'blue' };
ok(I.choiceWords('vi', blob).includes('xanh duong'), 'choiceWords flag → colour forms');
ok(I.choiceWords('en', { thing: { kind: 'flower', color: 'red' } }).includes('red'), 'choiceWords fork kind flower still → colour');
eq(I.talkWrong('en', { thing: { kind: 'island', shape: 'oval' } }), 'It is an oval! Good try!', 'talkWrong island → shape');
eq(I.talkWrong('en', blob), 'It is blue! Good try!', 'talkWrong(choice)');
eq(I.talkWrong('vi', { id: 'c1', thing: { kind: 'number', n: 7 }, value: 7 }), 'Là số bảy đó! Bé cố gắng lắm!', 'talkWrong number choice');
eq(I.talkWrong('en', { thing: { kind: 'flowers', n: 4 } }), 'It is four! Good try!', 'talkWrong flowers count (fork kind)');
eq(I.talkWrong('vi', { thing: { kind: 'coins', n: 4 } }), 'Là số bốn đó! Bé cố gắng lắm!', 'talkWrong coins count');
eq(I.talkWrong('en', { thing: { kind: 'letter', text: 'g' } }), 'It is small letter g! Good try!', 'talkWrong small letter choice');
eq(I.talkWrong('en', { thing: { kind: 'animal', animal: 'turtle' } }), 'It is the turtle! Good try!', 'talkWrong animal');
eq(I.talkWrong('vi', { thing: { kind: 'animal', animal: 'turtle' } }), 'Là chú rùa đó! Bé cố gắng lắm!', 'talkWrong animal vi');
eq(I.talkWrong('en', { thing: { kind: 'glyph', text: '9' } }), 'It is nine! Good try!', 'talkWrong glyph');
eq(V.match(['con khỉ'], [{ id: 'a', words: I.choiceWords('vi', { thing: { kind: 'animal', animal: 'monkey' } }) },
  { id: 'b', words: I.choiceWords('vi', { thing: { kind: 'animal', animal: 'seal' } }) }]), 'a', 'choiceWords animal matched');
eq(V.match(['four gold coins'], [{ id: 'a', words: I.choiceWords('en', { thing: { kind: 'coins', n: 4 } }) },
  { id: 'b', words: I.choiceWords('en', { thing: { kind: 'coins', n: 5 } }) }]), 'a', 'choiceWords coins matched');
eq(I.talkWrong('en', 'color', 'red'), 'It is red! Good try!', 'talkWrong colour');
eq(I.talkWrong('vi', 'color', 'red'), 'Là màu đỏ đó! Bé cố gắng lắm!', 'talkWrong colour vi');
eq(I.talkWrong('en', 'shape', 'oval'), 'It is an oval! Good try!', 'talkWrong an oval');
eq(I.talkWrong('en', 'size', 'big'), 'It is the big one! Good try!', 'talkWrong size');
eq(I.talkWrong('vi', 'size', 'big'), 'Là cái to đó! Bé cố gắng lắm!', 'talkWrong size vi');
eq(I.talkWrong('en', 'letter', 'b'), 'It is small letter b! Good try!', 'talkWrong small letter');
eq(I.talkWrong('en', { kind: 'parity', value: 'odd' }), 'It is odd! Good try!', 'talkWrong object arg');
eq(I.talkWrong('en', 'color', null), 'Good try! Let’s keep exploring!', 'talkWrong without value');
for (const t of TOPICS) for (const lang of I.langs) ok(clean(I.t(lang, 'talk.' + t, { animal: 'dolphin', size: 'big', n: 4, a: 1, b: 2, letter: 'B', color: 'red', shape: 'star', parity: 'odd' })), `${lang} talk.${t}`);
for (const lang of I.langs) for (const k of ['talk.count', 'talk.countAny', 'talk.initial', 'talk.add', 'talk.sub', 'talk.animals.sound', 'talk.animals.trait'])
  ok(!/\{(n|letter|ans|answer|num|animal)\}/.test(I.raw(lang, k)), `${lang} ${k} does not speak the answer`);
// every Talk topic's answers are recognised by voice (words() covers name + no-diacritics + digits)
const TALK_ANSWERS = { colors: ['color', COLORS], shapes: ['shape', SHAPES.filter(s => s !== 'rect')], size: ['size', ['big', 'small']],
  count: ['number', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]], animals: ['animal', ANIMALS], letters: ['letter', LETTERS],
  lower: ['letter', LETTERS.map(x => x.toLowerCase())], initial: ['letter', ['B', 'C', 'D', 'F', 'M', 'R', 'S', 'Ê', 'O', 'Ô', 'T']],
  add: ['number', [2, 3, 5, 8, 10, 13, 20]], sub: ['number', [0, 1, 4, 6, 9]], oddeven: ['number', [1, 2, 3, 4, 7, 8]] };
for (const [topic, [kind, vals]] of Object.entries(TALK_ANSWERS)) for (const lang of I.langs) {
  for (const v of vals) {
    const ws = I.words(lang, kind, v);
    ok(ws.length > 0 && ws.every(w => typeof w === 'string' && w.length > 0), `${lang} talk ${topic} words(${kind}, ${v})`);
    if (kind === 'number') ok(ws.includes(String(v)) && (v === 0 || ws.includes(I.stripMarks(I.name(lang, 'number', v)))), `${lang} talk ${topic} ${v}: digit + no-diacritic word`);
  }
  // three answers on screen: saying each one's name picks it
  const picks = vals.slice(0, 3), set = picks.map(v => ({ id: String(v), words: I.words(lang, kind, v) }));
  for (const v of picks) if (kind !== 'letter' || lang === 'en') eq(V.match([kind === 'letter' ? 'letter ' + String(v).toLowerCase() : I.name(lang, kind, v)], set), String(v), `${lang} talk ${topic}: "${v}" recognised`);
}

// the real island content.js: every prompt / Talk key + params it produces renders clean
if (contentSB) {
  section('content.js: every promptKey / Talk key it produces');
  const C = contentSB.DT.Content, RNG = contentSB.DT.RNG, CI = contentSB.DT.I18N;
  let n = 0;
  for (const age of [3, 4, 5, 6, 7]) for (const topic of TOPICS) for (const lang of I.langs) for (let seed = 1; seed <= 6; seed++) {
    let rd = null, tk = null;
    try { rd = C.makeRound(topic, { age, lang, rng: new RNG(seed), roundIndex: seed % 4, level: 0, surprise: null }); } catch (e) { /* topic not for this age */ }
    try { tk = C.makeTalk(topic, { age, lang, rng: new RNG(seed) }); } catch (e) { /* ignore */ }
    if (rd && rd.steps) for (const st of rd.steps) {
      n++;
      const key = st.promptKey;
      ok(CI.has(lang, key) || CI.has(lang, key + '.sound') || CI.has(lang, 'p.' + String(key).replace(/^p1?\./, '')), `${lang} content prompt key ${key} exists`);
      const s = CI.t(lang, key, st.params || {}, r9);
      ok(clean(s) && positive(s) && s !== CI.t(lang, 'p.any', null, r9), `${lang} ${topic} age ${age} ${key} ${JSON.stringify(st.params)}: ${s}`);
      for (const p of st.paths || []) {
        const ev = Object.assign({ topic, params: st.params }, p, { right: p.id === st.answer });
        const nt = CI.sayNameTap(lang, ev, r0);
        ok(clean(nt) && positive(nt) && nt !== CI.t(lang, 'offTap', null, r0), `${lang} ${topic} nameTap for ${JSON.stringify({ what: p.what, nameKind: p.nameKind, nameValue: p.nameValue, label: p.label })}: ${nt}`);
        const d = CI.sayTraceDone(lang, ev, r0);
        ok(clean(d) && positive(d) && d !== CI.t(lang, 'trace.done.any', null, r0), `${lang} ${topic} traceDone for ${JSON.stringify({ what: p.what, nameKind: p.nameKind, nameValue: p.nameValue })}: ${d}`);
        const right = (st.paths || []).find(q => q.id === st.answer);
        if (right && p.id !== st.answer) {
          const w = CI.sayWrong(lang, { topic, params: st.params, got: { nameKind: p.nameKind, nameValue: p.nameValue }, want: { nameKind: right.nameKind, nameValue: right.nameValue } }, r0);
          ok(clean(w) && positive(w), `${lang} ${topic} wrong line: ${w}`);
        }
      }
    }
    if (tk) {
      n++;
      ok(CI.has(lang, tk.promptKey), `${lang} talk key ${tk.promptKey}`);
      const q = CI.t(lang, tk.promptKey, tk.params || {}, r0);
      ok(clean(q), `${lang} talk ${topic} ${JSON.stringify(tk.params)}: ${q}`);
      const ids = (tk.choices || []).map(c => ({ id: c.id, words: CI.choiceWords(lang, c) }));
      for (const c of tk.choices || []) {
        const tw = CI.talkWrong(lang, c);
        ok(CI.choiceWords(lang, c).length > 0 && clean(tw) && tw !== CI.t(lang, 'talk.wrong.any'), `${lang} talk choice ${JSON.stringify(c)}: ${tw}`);
        const kv = CI.kindValue(c), nm = CI.name(lang, kv[0], kv[1]);
        if (kv[0] !== 'letter') eq(V.match([nm], ids), c.id, `${lang} ${topic} talk choice said "${nm}" → ${c.id}`);
      }
      ok(!/\{/.test(q) && (topic !== 'count' || !q.includes(String(tk.params && tk.params.n))), `${lang} talk ${topic} never says the answer: ${q}`);
    }
  }
  ok(n > 50, `content checked: ${n} steps / talks`);
}

section('speech text: letters, maths, shouts, "Bon"');
eq(I.speech('en', 'That’s letter D. Let’s trace letter B!'), 'That’s letter dee. Let’s trace letter bee!', 'en letter names');
eq(I.speech('en', 'D for dolphin! Beautiful!'), 'dee for dolphin! Beautiful!', 'en "D for"');
eq(I.speech('en', 'Big G has a little friend. Trace small g!'), 'Big jee has a little friend. Trace small jee!', 'en big/small letters');
eq(I.speech('en', 'Trace the big circle!'), 'Trace the big circle!', '"big circle" is not a letter');
eq(I.speech('en', 'What is 2 + 3? Trace the answer!'), 'What is 2 plus 3? Trace the answer!', 'en plus');
eq(I.speech('en', 'WHEE! Loop-the-loop!'), 'Whee! Loop-the-loop!', 'shouted word read as a word');
eq(I.speech('en', 'ABC Trails'), 'ABC Trails', 'ABC stays spelled');
eq(I.speech('vi', 'VÚT! Bon bay nhào lộn!'), 'Vút! Bon bay nhào lộn!', 'vi shouted word');
eq(I.speech('vi', 'Bé ơi, 7 − 2 bằng mấy?'), 'Bé ơi, 7 trừ 2 bằng mấy?', 'vi minus');
eq(I.speech('vi', 'Bé vẽ chữ B nhé!'), 'Bé vẽ chữ bờ nhé!', 'vi phonics');
eq(I.speech('vi', 'Chữ Ô, ô tô!'), 'Chữ ô, ô tô!', 'vi phonics Ô');
eq(I.speech('en', 'Hi! I am Bon.'), 'Hi! I am Bon.', 'en "Bon" as written');
eq(I.speech('vi', 'Mình là rồng con Bon. Bon giúp bé nhé!'), 'Mình là rồng con Bon. Bon giúp bé nhé!', 'vi "Bon" stays "Bon"');
eq(I.speech('en', 'Ooh-ooh aah-aah!'), 'Ooh-ooh aah-aah!', 'en monkey call kept');
eq(I.speech('vi', 'Ta-đa! Một tấm bản đồ kho báu mới!'), 'Ta đa! Một tấm bản đồ kho báu mới!', 'vi hyphen in Ta-đa');
eq(I.speech('vi', 'Đường zíc-zắc!'), 'Đường zíc zắc!', 'vi hyphens → spaces');
eq(I.speech('en', 'Lovely — splash!'), 'Lovely, splash!', 'dash → comma pause');
eq(V.spoken('vi', 'Chào bé! Mình là Bon.'), 'Chào bé! Mình là Bon.', 'Voice.spoken uses I18N.speech');
for (const lang of I.langs) for (const k of I.keys(lang)) if (!/^ui\./.test(k)) for (const rv of [0, 0.5, 0.9]) {
  const sp = I.speech(lang, I.t(lang, k, Object.assign({}, SAMPLE, SAMPLE_FOR[k] || {}), () => rv));
  ok(clean(sp) && !/\p{Lu}{3,}/u.test(sp.replace(/ABC/g, '')), `${lang} ${k}: speech text clean: ${sp}`);
}

section('input: tap + trace pointer layer — (x, y, ev) in logical px, ONE finger, extra fingers ignored');
(function () {
  function El(tag, cls) { this.nodeType = 1; this.tag = tag; this.cls = cls || ''; this.parentElement = null; this.style = {}; this.h = {}; this.cap = {}; }
  El.prototype.matches = function (sel) {
    return sel.split(',').map(x => x.trim()).some(x => x === this.tag || (x[0] === '.' && this.cls.split(' ').includes(x.slice(1))) ||
      (x[0] === '#' && this.id === x.slice(1)));
  };
  El.prototype.addEventListener = function (t, fn) { (this.h[t] = this.h[t] || []).push(fn); };
  El.prototype.removeEventListener = function (t, fn) { this.h[t] = (this.h[t] || []).filter(f => f !== fn); };
  El.prototype.setPointerCapture = function (id) { this.cap[id] = true; };
  El.prototype.releasePointerCapture = function (id) { delete this.cap[id]; };
  El.prototype.emit = function (t, e) { (this.h[t] || []).slice().forEach(f => f(e)); };
  const canvas = new El('canvas');
  const btn = new El('button');
  const sb4 = makeSandbox({ PointerEvent: function () {}, addEventListener() {}, removeEventListener() {} });
  sb4.DT = {};
  const IN = load(sb4, ['input.js']).Input;
  const calls = [];
  const detach = IN.attach(canvas, {
    toLogical: (cx, cy) => ({ x: cx / 2, y: cy / 2 }),
    down: function (x, y, ev) { calls.push(['down', x, y, typeof ev]); },
    move: function (x, y, ev) { calls.push(['move', x, y, typeof ev]); },
    up: function (x, y, ev) { calls.push(['up', x, y, typeof ev]); },
    cancel: function () { calls.push(['cancel']); }
  });
  ok(canvas.style.touchAction === 'none', 'canvas touch-action none');
  ok(canvas.style.webkitTouchCallout === 'none', 'canvas: no long-press callout');
  const pe = (id, x, y, extra) => Object.assign({ pointerId: id, clientX: x, clientY: y, target: canvas, pointerType: 'touch',
    isPrimary: true, button: 0, cancelable: true, preventDefault() { this.prevented = true; } }, extra || {});
  const e1 = pe(1, 100, 60);
  canvas.emit('pointerdown', e1);
  ok(calls.length === 1 && calls[0][0] === 'down', 'down fires synchronously inside pointerdown');
  ok(e1.prevented, 'pointerdown preventDefault');
  ok(canvas.cap[1], 'pointer capture taken on down');
  canvas.emit('pointermove', pe(1, 140, 60));
  canvas.emit('pointermove', pe(1, 200, 90));
  canvas.emit('pointerup', pe(1, 210, 94));
  ok(!canvas.cap[1], 'pointer capture released on up');
  eq(JSON.stringify(calls), JSON.stringify([['down', 50, 30, 'object'], ['move', 70, 30, 'object'], ['move', 100, 45, 'object'], ['up', 105, 47, 'object']]),
    'a drag: down, moves, up — numbers in logical px + the raw event');
  calls.length = 0;
  // a second finger during a drag is ignored; the drag continues and ends normally
  canvas.emit('pointerdown', pe(10, 20, 20));
  const extra = pe(11, 400, 400, { isPrimary: false });
  canvas.emit('pointerdown', extra);
  ok(extra.prevented, 'the extra finger is swallowed (no browser gesture)');
  canvas.emit('pointermove', pe(11, 420, 400, { isPrimary: false }));
  canvas.emit('pointermove', pe(10, 40, 30));
  canvas.emit('pointerup', pe(11, 420, 400, { isPrimary: false }));
  canvas.emit('pointerup', pe(10, 44, 30));
  eq(JSON.stringify(calls), JSON.stringify([['down', 10, 10, 'object'], ['move', 20, 15, 'object'], ['up', 22, 15, 'object']]),
    'extra finger ignored: no down/move/up for it, the first drag is untouched');
  calls.length = 0;
  // a lost pointerup (iOS system gesture): the next PRIMARY touch proves the old finger is gone → cancel, then down
  canvas.emit('pointerdown', pe(30, 10, 10));
  canvas.emit('pointerdown', pe(31, 30, 30, { isPrimary: true }));
  eq(JSON.stringify(calls), JSON.stringify([['down', 5, 5, 'object'], ['cancel'], ['down', 15, 15, 'object']]), 'stuck pointer: cancel, then the new primary touch');
  canvas.emit('pointerup', pe(30, 10, 10));
  eq(calls.length, 3, 'the old finger\'s late up is ignored');
  canvas.emit('pointerup', pe(31, 30, 30));
  calls.length = 0;
  // fast taps in a row each fire down + up
  for (let i = 0; i < 5; i++) { canvas.emit('pointerdown', pe(20 + i, 10 * i, 10)); canvas.emit('pointerup', pe(20 + i, 10 * i, 10)); }
  eq(calls.map(c => c[0]).join(','), 'down,up,down,up,down,up,down,up,down,up', 'quick taps alternate down/up');
  calls.length = 0;
  canvas.emit('pointerdown', pe(40, 10, 10)); canvas.emit('pointerdown', pe(40, 10, 10)); canvas.emit('pointerup', pe(40, 10, 10));
  eq(calls.map(c => c[0]).join(','), 'down,up', 'duplicate down of the same finger ignored');
  calls.length = 0;
  canvas.emit('pointerdown', pe(3, 10, 10));
  canvas.emit('pointermove', pe(3, 30, 10));
  canvas.emit('pointercancel', pe(3, 30, 10));
  canvas.emit('pointermove', pe(3, 50, 10));
  canvas.emit('pointerup', pe(3, 50, 10));
  eq(JSON.stringify(calls.map(c => c[0])), JSON.stringify(['down', 'move', 'cancel']), 'pointercancel → cancel(); later move/up ignored');
  ok(!canvas.cap[3], 'capture released on cancel');
  calls.length = 0;
  canvas.emit('pointerdown', pe(12, 10, 10)); canvas.emit('pointerup', pe(12, 10, 10)); canvas.emit('lostpointercapture', pe(12, 10, 10));
  eq(calls.map(c => c[0]).join(','), 'down,up', 'lostpointercapture after up is harmless');
  calls.length = 0;
  canvas.emit('pointerdown', pe(13, 10, 10)); canvas.emit('lostpointercapture', pe(13, 10, 10));
  eq(calls.map(c => c[0]).join(','), 'down,cancel', 'capture lost while down → cancel');
  calls.length = 0;
  canvas.emit('pointerdown', pe(4, 10, 10, { target: btn }));
  eq(calls.length, 0, 'button targets are ignored');
  const hud = new El('div'); hud.id = 'hud'; const inner = new El('span'); inner.parentElement = hud;
  canvas.emit('pointerdown', pe(5, 10, 10, { target: inner }));
  eq(calls.length, 0, 'children of #hud are ignored');
  canvas.emit('pointerdown', pe(5, 10, 10, { target: new El('div', 'screen') }));
  canvas.emit('pointerdown', pe(5, 10, 10, { target: new El('div', 'no-game-input') }));
  eq(calls.length, 0, '.screen / .no-game-input are ignored');
  const bub = new El('div', 'bubble'); bub.id = 'bubble'; const bubTxt = new El('span'); bubTxt.parentElement = bub;
  canvas.emit('pointerdown', pe(5, 10, 10, { target: bubTxt }));
  eq(calls.length, 0, 'the speech bubble (#bubble) is ignored');
  eq(IN.IGNORE, 'button, .screen, #hud, #bubble, .no-game-input', 'IGNORE selector');
  canvas.emit('pointerdown', pe(6, 10, 10, { pointerType: 'mouse', button: 2 }));
  eq(calls.length, 0, 'right mouse button ignored');
  canvas.emit('pointerdown', pe(9, 10, 10, { pointerType: 'mouse' }));
  canvas.emit('pointermove', pe(9, 20, 10, { pointerType: 'mouse' }));
  canvas.emit('pointerup', pe(9, 20, 10, { pointerType: 'mouse' }));
  eq(calls.map(c => c[0]).join(','), 'down,move,up', 'mouse drag works');
  calls.length = 0;
  detach();
  canvas.emit('pointerdown', pe(7, 10, 10));
  eq(calls.length, 0, 'detach removes listeners');
  const calls2 = [];
  IN.attach(canvas, { toLogical: () => ({ x: NaN, y: 1 }), down: (x, y) => calls2.push([x, y]), cancel: () => calls2.push('c') });
  canvas.emit('pointerdown', pe(8, 10, 10));
  eq(calls2.length, 0, 'non-finite points are dropped');
  const c3 = new El('canvas'); let n3 = 0;
  IN.attach(c3, { down: () => { n3++; throw new Error('boom'); } });
  const oldErr = sb4.console; sb4.console = { error() {} };
  c3.emit('pointerdown', pe(1, 1, 1)); c3.emit('pointerup', pe(1, 1, 1)); c3.emit('pointerdown', pe(2, 1, 1));
  sb4.console = oldErr;
  eq(n3, 2, 'a throwing handler does not stop later touches');

  // stale active pointer (silent ≥ STALE_MS) is replaced by a new non-primary touch; a fresh one is not
  eq(IN.STALE_MS, 6000, 'Input.STALE_MS = 6000');
  const tk = new El('canvas'), tkc = [];
  let clock = 0; IN._now = () => clock;
  IN.attach(tk, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: (x) => tkc.push('down' + x), move: (x) => tkc.push('move' + x),
    up: (x) => tkc.push('up' + x), cancel: () => tkc.push('cancel') });
  tk.emit('pointerdown', pe(1, 100, 100));
  clock = 3000; tk.emit('pointermove', pe(1, 110, 100));
  clock = 8000; tk.emit('pointerdown', pe(2, 300, 300, { isPrimary: false }));       // 5 s silent: still ignored
  clock = 9100; tk.emit('pointerdown', pe(3, 300, 300, { isPrimary: false }));       // 6.1 s silent: presumed lost
  tk.emit('pointerup', pe(3, 300, 300, { isPrimary: false }));
  eq(tkc.join(','), 'down100,move110,cancel,down300,up300', 'silent ≥ 6 s → cancel + new finger; < 6 s → ignored');
  IN._now = null;

  // the finger is lifted OUTSIDE the canvas / over the HUD: the up still arrives (window listeners), exactly once
  const dc = new El('canvas'), dcalls = [];
  const winH = {};
  const sb7 = makeSandbox({ PointerEvent: function () {}, addEventListener(t, f) { (winH[t] = winH[t] || []).push(f); },
    removeEventListener(t, f) { winH[t] = (winH[t] || []).filter(x => x !== f); } });
  sb7.DT = {};
  const IN7 = load(sb7, ['input.js']).Input;
  const winEmit = (t, e) => (winH[t] || []).slice().forEach(f => f(e));
  IN7.attach(dc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: (x, y) => dcalls.push(['down', x, y]),
    move: (x, y, ev) => dcalls.push(['move', x, y, typeof ev]), up: (x, y) => dcalls.push(['up', x, y]), cancel: () => dcalls.push(['cancel']) });
  const pd = (id, x, y, extra) => Object.assign({ pointerId: id, clientX: x, clientY: y, target: dc, pointerType: 'touch',
    isPrimary: true, button: 0, cancelable: true, preventDefault() {} }, extra || {});
  const hudEl = new El('div');
  dc.emit('pointerdown', pd(4, 50, 50));
  winEmit('pointermove', pd(4, 60, 40, { target: hudEl }));
  const upEv = pd(4, 70, 30, { target: hudEl });
  winEmit('pointerup', upEv);
  winEmit('pointerup', upEv);
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 50, 50], ['move', 60, 40, 'object'], ['up', 70, 30]]), 'up lifted over another element reaches the game once');
  dcalls.length = 0;
  dc.emit('pointerdown', pd(5, 10, 10));
  const mv = pd(5, 12, 12); dc.emit('pointermove', mv); winEmit('pointermove', mv);
  const up5 = pd(5, 12, 12); dc.emit('pointerup', up5); winEmit('pointerup', up5);
  eq(dcalls.length, 3, 'canvas events bubbling to window are handled once');
  dcalls.length = 0;
  dc.emit('pointerdown', pd(6, 10, 10));
  winEmit('blur', {}); winEmit('blur', {});
  dc.emit('pointerup', pd(6, 30, 30));
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 10, 10], ['cancel']]), 'blur cancels once; the late up is ignored');
  dcalls.length = 0;
  dc.emit('pointerdown', pd(7, 10, 10));
  winEmit('pointercancel', pd(7, 10, 10));
  dc.emit('lostpointercapture', pd(7, 10, 10));
  eq(JSON.stringify(dcalls), JSON.stringify([['down', 10, 10], ['cancel']]), 'pointercancel (window) + lostpointercapture → one cancel');
  dcalls.length = 0;
  dc.emit('pointerdown', pd(8, 10, 10)); dc.emit('pointerup', pd(8, 10, 10));
  eq(dcalls.length, 2, 'input works again after a cancel');
  const ec = new El('canvas'), ecalls = [];
  let bad = false;
  IN.attach(ec, { toLogical: (cx, cy) => (bad ? { x: NaN, y: NaN } : { x: cx, y: cy }), down: () => ecalls.push('down'), up: () => ecalls.push('up'), cancel: () => ecalls.push('cancel') });
  ec.emit('pointerdown', pe(1, 1, 1)); bad = true; ec.emit('pointerup', pe(1, 1, 1));
  eq(ecalls.join(','), 'down,cancel', 'unmappable up → cancel');
  const rc = new El('canvas'), rcalls = [];
  const hRc = IN.attach(rc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: () => rcalls.push('down'), move: () => rcalls.push('move'),
    up: () => rcalls.push('up'), cancel: () => rcalls.push('cancel') });
  ok(typeof hRc === 'function' && typeof hRc.cancel === 'function' && typeof hRc.isActive === 'function', 'attach returns detach with cancel/isActive');
  rc.emit('pointerdown', pe(1, 5, 5)); ok(hRc.isActive(), 'isActive while a finger is down');
  rc.emit('pointermove', pe(1, 6, 6)); hRc.cancel(); hRc.cancel();
  rc.emit('pointermove', pe(1, 7, 7)); rc.emit('pointerup', pe(1, 7, 7));
  eq(rcalls.join(','), 'down,move,cancel', 'detach.cancel (rotation) → one cancel, the rest of that finger is ignored');
  ok(!hRc.isActive(), 'isActive false after cancel');
  rc.emit('pointerdown', pe(2, 5, 5)); rc.emit('pointerup', pe(2, 5, 5));
  eq(rcalls.slice(-2).join(','), 'down,up', 'the next finger works after detach.cancel');
  const fc = new El('canvas'); let fm = 0;
  IN.attach(fc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down() {}, move() { fm++; }, up() {} });
  fc.emit('pointerdown', pe(1, 0, 0));
  for (let k = 1; k <= 120; k++) fc.emit('pointermove', pe(1, k, -k));
  eq(fm, 120, 'every pointermove reaches move() synchronously (no throttling)');
  fc.emit('pointerup', pe(1, 0, 0));


  // coalesced samples: every sample of one pointermove reaches move() in order; repeats dropped; the parent's id is trusted
  const cc = new El('canvas'), cm = [];
  const hCc = IN.attach(cc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down() {}, move: (x, y) => cm.push(x + ':' + y), up() {}, cancel() {} });
  cc.emit('pointerdown', pe(1, 0, 0));
  const co1 = pe(1, 30, 3, { getCoalescedEvents() { return [{ clientX: 10, clientY: 1, pointerId: 99 }, { clientX: 20, clientY: 2, pointerId: 99 }, { clientX: 30, clientY: 3, pointerId: 99 }]; } });
  cc.emit('pointermove', co1);
  ok(co1.prevented, 'coalesced pointermove preventDefault (no scroll while tracing)');
  eq(cm.join(','), '10:1,20:2,30:3', 'coalesced samples delivered in order (Safari 18.2 wrong coalesced pointerId ignored)');
  cc.emit('pointermove', pe(1, 30, 3, { getCoalescedEvents() { return []; } }));
  eq(cm.length, 3, 'a repeat of the last point is dropped (empty coalesced list → the event itself)');
  cc.emit('pointermove', pe(1, 40, 4, { getCoalescedEvents() { throw new Error('nope'); } }));
  eq(cm.slice(-1)[0], '40:4', 'getCoalescedEvents throwing → the event point');
  cc.emit('pointermove', pe(2, 99, 99, { isPrimary: false, getCoalescedEvents() { return [{ clientX: 98, clientY: 98 }]; } }));
  eq(cm.length, 4, 'another finger\'s coalesced moves are ignored');
  IN.COALESCE = false;
  cc.emit('pointermove', pe(1, 60, 6, { getCoalescedEvents() { return [{ clientX: 50, clientY: 5 }, { clientX: 60, clientY: 6 }]; } }));
  eq(cm.slice(-1)[0] + '|' + cm.length, '60:6|5', 'Input.COALESCE = false → one move per event');
  IN.COALESCE = true;
  cc.emit('pointerup', pe(1, 60, 6));
  const stt = hCc.stats();
  ok(stt.downs === 1 && stt.ups === 1 && stt.moves === 5 && stt.coalesced === 2, 'detach.stats counts downs / moves / coalesced / ups: ' + JSON.stringify(stt));
  // a long continuous trace: 600 moves of one finger, each delivered (no throttling), then one up
  const lc = new El('canvas'); const lseq = [];
  IN.attach(lc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: () => lseq.push('d'), move: () => lseq.push('m'), up: () => lseq.push('u'), cancel: () => lseq.push('c') });
  lc.emit('pointerdown', pe(5, 0, 0));
  for (let k = 1; k <= 600; k++) lc.emit('pointermove', pe(5, k % 97, Math.floor(k / 97) + k * 0.25));
  lc.emit('pointerup', pe(5, 1, 1));
  eq(lseq.length, 602, 'a 600-sample trace: down + 600 moves + up');
  ok(lseq[0] === 'd' && lseq[601] === 'u' && lseq.slice(1, 601).every(x => x === 'm'), 'trace order: down, moves…, up');
  // a mid-trace rotation (detach.cancel) → cancel once; the next stroke continues normally
  const rr = new El('canvas'); const rseq = [];
  const hRr = IN.attach(rr, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: () => rseq.push('d'), move: () => rseq.push('m'), up: () => rseq.push('u'), cancel: () => rseq.push('c') });
  rr.emit('pointerdown', pe(6, 0, 0)); rr.emit('pointermove', pe(6, 5, 5)); hRr.cancel(); rr.emit('pointermove', pe(6, 9, 9)); rr.emit('pointerup', pe(6, 9, 9));
  rr.emit('pointerdown', pe(7, 0, 0)); rr.emit('pointermove', pe(7, 3, 3)); rr.emit('pointerup', pe(7, 3, 3));
  eq(rseq.join(''), 'dmcdmu', 'rotation mid-trace: d m c, then a fresh stroke d m u');

  // touch fallback (no PointerEvent): extra finger ignored; swallowed touchend recovers
  const sb5 = makeSandbox({ addEventListener() {}, removeEventListener() {} });
  sb5.DT = {};
  const IN5 = load(sb5, ['input.js']).Input;
  const tc = new El('canvas'), tcalls = [];
  IN5.attach(tc, { down: (x, y) => tcalls.push(['down', x, y]), move: (x, y) => tcalls.push(['move', x, y]), up: (x, y) => tcalls.push(['up', x, y]), cancel: () => tcalls.push(['cancel']) });
  const te = (ids, changed) => ({ target: tc, cancelable: true, preventDefault() { this.prevented = true; },
    touches: ids.map(i => ({ identifier: i, clientX: i * 10, clientY: i * 10 })),
    changedTouches: changed.map(i => ({ identifier: i, clientX: i * 10, clientY: i * 10 })) });
  tc.emit('touchstart', te([1], [1]));
  tc.emit('touchstart', te([1, 2], [2]));
  tc.emit('touchmove', te([1, 2], [2]));
  tc.emit('touchend', te([1], [2]));
  tc.emit('touchend', te([], [1]));
  eq(JSON.stringify(tcalls), JSON.stringify([['down', 10, 10], ['up', 10, 10]]), 'touch fallback: extra finger ignored');
  tcalls.length = 0;
  tc.emit('touchstart', te([3], [3]));
  tc.emit('touchstart', te([4], [4]));           // touch 3 is not in e.touches any more: its touchend was swallowed
  eq(JSON.stringify(tcalls), JSON.stringify([['down', 30, 30], ['cancel'], ['down', 40, 40]]), 'touch fallback: swallowed touchend recovers');
  const tEnd = te([], [4]); tc.emit('touchend', tEnd);
  ok(tEnd.prevented, 'touch fallback: touchend preventDefault (no ghost click)');
  tcalls.length = 0;
  tc.emit('touchstart', te([5], [5]));
  const tm = (x) => ({ target: tc, cancelable: true, preventDefault() {}, touches: [{ identifier: 5, clientX: x, clientY: 1 }], changedTouches: [{ identifier: 5, clientX: x, clientY: 1 }] });
  for (let k = 1; k <= 10; k++) tc.emit('touchmove', tm(k));
  tc.emit('touchmove', tm(10));
  tc.emit('touchend', te([], [5]));
  eq(tcalls.map(c => c[0]).join(','), 'down,' + Array(10).fill('move').join(',') + ',up', 'touch fallback: continuous moves, repeats dropped');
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
  sb6.DT = {};
  const IN = load(sb6, ['input.js']).Input;
  eq(IN.HOLD_MS, 2000, 'parent gate default 2 s');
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
ok(sb.DT.debug.voiceLog.some(e => e.text === 'Hello there'), 'mirrored into DT.debug.voiceLog');
V.stop(); V.setEnabled(false); V.setEnabled(true); V.setLang('vi');
ok(!V.isSpeaking(), 'not speaking');
asyncTests.push(p.then(r => ok(r && r.spoken === false, 'say resolves spoken:false')));
asyncTests.push(V.listen({ lang: 'en', choices: colEn }).then(r => {
  ok(r && r.id === null && r.reason === 'unsupported', 'listen resolves unsupported');
}));
ok(typeof DT.Input.attach === 'function' && typeof DT.Input.kidProof === 'function' && typeof DT.Input.holdButton === 'function',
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
  sbx.DT = {};
  env.DT = load(sbx, ['i18n.js', 'voice.js']);
  env.V = env.DT.Voice;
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
  ok(Math.abs(cur.rate - 0.9) < 1e-9 && Math.abs(cur.pitch - 1.2) < 1e-9, 'Bon the tiny dragon: rate 0.9, pitch 1.2');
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
  V2.say('Trace the letter B!'); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Trace the letter bee!', 'speech() applied to the utterance');
  ok(V2.log.some(e => e.text === 'Trace the letter B!'), 'log keeps the display text');
  E.end(); await wait(10);
  // vi "Bon" is spoken "Bon"; the bubble text (onStart, log) keeps "Bon"
  let startText = null; V2.onStart = (t) => { starts++; startText = t; };
  const dv = V2.say('Mình là Bon. Bon giúp bé nhé!', { lang: 'vi' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Mình là Bon. Bon giúp bé nhé!', 'vi utterance says "Bon"');
  eq(startText, 'Mình là Bon. Bon giúp bé nhé!', 'onStart gets the display text');
  E.end(); await dv;
  // volume follows setVolume
  V2.setVolume(0.4);
  const vv = V2.say('quiet please'); await wait(20);
  ok(Math.abs(E.spoken[E.spoken.length - 1].volume - 0.4) < 1e-9, 'utterance volume = setVolume');
  E.end(); await vv; V2.setVolume(1);
  // sayKey
  const sk = V2.sayKey('p.animals', { animal: 'monkey' }, { lang: 'vi' });
  ok(/chú khỉ/i.test(sk.text) && /khẹt khẹt/i.test(sk.text), 'sayKey renders the vi line: ' + sk.text);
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
  E3.DT.__dummy = 0;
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
  const pr2 = V2.listen({ lang: 'en', choices: ch('en', 'animal', ['parrot', 'turtle', 'whale']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(false, 'the turtle')] });
  eq((await pr2).id, 'turtle', 'interim match resolves after a short wait');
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


// ------------------------------------------------------------------ kidProof: extra finger blocked only on the game
(function () {
  section('kidProof: a second finger on a button keeps its click; on the game it is blocked');
  function El(tag, id, cls) { this.nodeType = 1; this.tag = tag; this.id = id || ''; this.cls = cls || ''; this.parentElement = null; }
  El.prototype.matches = function (sel) {
    return sel.split(',').map(x => x.trim()).some(x => x === this.tag || (x[0] === '.' && this.cls.split(' ').includes(x.slice(1))) ||
      (x[0] === '#' && this.id === x.slice(1)) || (x === '[role="button"]' && this.role === 'button'));
  };
  const H = {};
  const doc = { addEventListener(t, f) { (H[t] = H[t] || []).push(f); }, createElement() { return {}; }, head: { appendChild() {} } };
  const sbk = makeSandbox({ document: doc, addEventListener() {} });
  sbk.DT = {};
  const INk = load(sbk, ['input.js']).Input;
  INk.kidProof(); INk.kidProof();
  eq((H.touchstart || []).length, 1, 'kidProof is idempotent');
  const ts = (target, n) => { const e = { target, touches: Array(n).fill({}), cancelable: true, preventDefault() { this.prevented = true; } }; H.touchstart.forEach(f => f(e)); return !!e.prevented; };
  const canvas = new El('canvas', 'game'), btn = new El('button', 'btnPause'), svg = new El('svg'); svg.parentElement = btn;
  const scr = new El('div', 'scrTalk', 'screen'), choice = new El('div', '', 'talk-choice'); choice.parentElement = scr;
  const hudSpan = new El('span'); hudSpan.parentElement = new El('div', 'hud');
  ok(ts(canvas, 2), 'second finger on the canvas: blocked (no zoom, no stray gesture)');
  ok(!ts(canvas, 1), 'one finger on the canvas: not blocked by kidProof (Input handles it)');
  ok(!ts(btn, 2), 'second finger on ⏸ (a button): click kept');
  ok(!ts(svg, 2), 'second finger on the icon inside a button: click kept');
  ok(!ts(choice, 2), 'second finger on a Talk-time answer inside .screen: kept');
  ok(!ts(hudSpan, 2), 'second finger on the HUD: kept');
  const bubSpan = new El('span'); bubSpan.parentElement = new El('div', 'bubble');
  ok(!ts(bubSpan, 2), 'second finger on the speech bubble: kept');
  ok(!ts(new El('label'), 2) && !ts(new El('input'), 2), 'labels / inputs: kept');
  eq(INk.UI_TARGETS, 'button, input, label, select, textarea, a, [role="button"], .screen, #hud, #bubble, .no-game-input', 'UI_TARGETS selector');
})();

Promise.all(asyncTests).then(() => {
  console.log(`\n${fail ? 'FAIL' : 'PASS'}  ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, (e) => { console.log('FAIL  async error: ' + (e && e.stack)); process.exit(1); });
