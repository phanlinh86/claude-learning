#!/usr/bin/env node
// Coco's Coconut Rocket — unit tests for i18n.js, voice.js, input.js.
// Run from projects/education-game/turtle-pirate-rocket:   node tests/unit/i18n_voice.test.js
// Self-contained: the value lists come from docs/DESIGN.md (§5.1 content, §6 voice). When the lagoon content.js exists
// (CR.Content making rounds with `flights` and CR.OBJS = ball pail shell kite umbrella), every prompt / Talk key + params it
// produces and the right / next / stamp line of every target and the wrong line of every other island are rendered too
// (the copied jungle content.js with flower / mushroom / drum is skipped with a note: it is being rewritten in parallel).
// Exits non-zero on any failure.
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
  return sb.CR;
}

let pass = 0, fail = 0;
const asyncTests = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; console.log('FAIL  ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(n) { console.log('-- ' + n); }
// never negative (skill rule)
const NEG_EN = /\b(no|nope|wrong|incorrect|bad|fail|failed|mistake|oops|sorry|uh-oh|oh no|don’t|doesn’t)\b/i;
const NEG_VI = /(^|[\s,.!?])(sai|sai rồi|dở|tệ|hỏng|không đúng|chưa đúng|không phải|trật|nhầm|hư)([\s,.!?]|$)/iu;
function positive(s) { return !NEG_EN.test(s) && !/no!/i.test(s) && !NEG_VI.test(String(s).toLowerCase()); }
// the base game's world must not leak into this one (a copy of Bobo's Jungle Rocket: Bobo the sun bear, bamboo rocket,
// jungle treehouse, leaf lanterns on a vine, coconuts on a sign, toucan / gibbon / fireflies, morning → night) — nor the older
// Mimi / Tobi games. "coconut" / "dừa" are allowed only as the game's name ("coconut rocket", "Tên Lửa Dừa"); the monkey's home
// "in the jungle" / "rừng rậm" is a learning fact and is stripped before the check (HOME_FACT).
const HOME_FACT = /(in )?the jungle|(ở )?rừng rậm/g;
const BANNED = /Bobo|\bbears?\b|sun bear|bamboo|jungle|treehouse|tree house|lanterns?|\bvine\b|coconuts?(?! rocket)|toucan|gibbon|firefl|Rawr|morning|\bnoon\b|sunset|moonlight|Mimi|duckling|\bpump|parachute|pennant|pinecone|\bcamp\b|marmot|hedgehog|Tobi|\bchalk/i;
// Vietnamese bans need letter-aware boundaries
const VI_BANNED = /(^|[^\p{L}])(gấu|rừng|đèn lồng|dây leo|nhà trên cây|tre|vượn|mỏ to|đom đóm|quả dừa|Grừ|buổi sáng|buổi trưa|hoàng hôn|buổi tối|ánh trăng|nhím|bơm|quả thông|cắm trại)(?![\p{L}])/iu;
function stripGameName(s) { return String(s).replace(/Tên Lửa Dừa|tên lửa dừa/g, 'TÊN_LỬA').replace(HOME_FACT, 'HOME'); }
function clean(s) { s = stripGameName(s); return !BANNED.test(s) && !VI_BANNED.test(s); }
function cleanTemplate(s) { return clean(s); }
const r0 = () => 0, r5 = () => 0.5, r9 = () => 0.99;
const RNGS = [r0, r5, r9];
function tidy(s) {
  if (typeof s !== 'string' || !s.trim()) return false;
  if (/[{}]/.test(s) || /undefined|null|NaN|\[object/.test(s)) return false;
  if (/\s[!?.,]/.test(s) || /^[!?.,—]/.test(s) || /_/.test(s) || /\s{2}/.test(s)) return false;
  if (/màu màu|\bthe the\b|\bcon con\b|\ba the\b|\bthe a\b|hình hình|cái cái|chữ chữ|số số|nhỏ nhỏ|\bto to\b|hòn đảo hòn đảo|ở ở|sống sống|con sao biển con sao biển|con dấu con dấu|con con|bạn bạn|\bthe one one\b|bay bay/i.test(s)) return false;
  if (/\ba [aeiou]/i.test(s.replace(/(letter|big|small|with|not|and|or) a /ig, ''))) return false;   // "a oval"
  if (/\ban [^aeiou\s]/i.test(s.replace(/(letter|big|small|with|not|and|or) an /ig, ''))) return false;
  if (!/^[\p{Lu}\d“"]/u.test(s.trim())) return false;                                              // capital first
  if (/[.!?] \p{Ll}/u.test(s)) return false;                                                        // capital after a stop
  return true;
}
const placeholders = (v) => [...new Set([].concat(v).join(' ').match(/\{\w+\}/g) || [])].filter(x => x !== '{child}').sort().join(',');
const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

// ------------------------------------------------------------------ DESIGN value lists (§5.1, §6)
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'oval', 'rect', 'diamond'];
const OBJS = ['ball', 'pail', 'shell', 'kite', 'umbrella'];
const SURPRISES = ['toucan', 'gibbon', 'fireflies'];
const ANIMALS = ['cow', 'pig', 'sheep', 'duck', 'hen', 'horse', 'goat', 'crab', 'penguin', 'lion', 'monkey', 'fishbowl'];
const HOME = { cow: 'farm', pig: 'farm', sheep: 'farm', duck: 'farm', hen: 'farm', horse: 'farm', goat: 'farm',
  crab: 'sea', fishbowl: 'sea', penguin: 'ice', lion: 'savanna', monkey: 'jungle' };
const HOMES = ['farm', 'sea', 'ice', 'savanna', 'jungle'];
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PROMPT_KEYS = ['p.colors', 'p.shapes', 'p.shapes5', 'p.size', 'p.countSeq', 'p.countSel', 'p.animal', 'p.home',
  'p.letters', 'p.lower', 'p.initial', 'p.add', 'p.sub', 'p.oddeven'];
const VI_NAMES = {
  obj: { ball: 'quả bóng', pail: 'cái xô', shell: 'vỏ sò', kite: 'con diều', umbrella: 'cái ô' },
  surprise: { toucan: 'bạn vẹt', gibbon: 'bạn cá heo', fireflies: 'các bạn cá nhỏ' },
  animal: { cow: 'con bò', pig: 'con heo', sheep: 'con cừu', duck: 'con vịt', hen: 'con gà mái', horse: 'con ngựa',
    goat: 'con dê', crab: 'con cua', fishbowl: 'bể cá vàng', penguin: 'chim cánh cụt', lion: 'sư tử', monkey: 'con khỉ' },
  home: { farm: 'nông trại', sea: 'biển', ice: 'xứ băng', savanna: 'đồng cỏ châu Phi', jungle: 'rừng rậm' },
  shape: { circle: 'hình tròn', square: 'hình vuông', triangle: 'hình tam giác', star: 'ngôi sao', heart: 'trái tim',
    rect: 'hình chữ nhật', diamond: 'hình thoi', oval: 'hình bầu dục' },
  color: { red: 'màu đỏ', blue: 'màu xanh dương', yellow: 'màu vàng', green: 'màu xanh lá', orange: 'màu cam',
    purple: 'màu tím', pink: 'màu hồng' },
  mood: { sunny: 'trời nắng', breezy: 'trời gió', rain: 'trời mưa', rainbow: 'cầu vồng' }
};
const EN_NAMES = { obj: { ball: 'beach ball', pail: 'pail', shell: 'shell', kite: 'kite', umbrella: 'umbrella' },
  surprise: { toucan: 'parrot', gibbon: 'dolphin', fireflies: 'little fish' }, mood: { sunny: 'sunny day', breezy: 'windy day', rain: 'rain', rainbow: 'rainbow' } };
const EN_HOME_AT = { farm: 'on the farm', sea: 'in the sea', ice: 'on the ice', savanna: 'on the savanna', jungle: 'in the jungle' };
// the initial-letter topic: bare noun first letter, diacritics → base letter
const INITIAL = {
  en: { cow: 'C', pig: 'P', sheep: 'S', duck: 'D', hen: 'H', horse: 'H', goat: 'G', crab: 'C', penguin: 'P', lion: 'L',
    monkey: 'M', fishbowl: 'G' },
  vi: { cow: 'B', pig: 'H', sheep: 'C', duck: 'V', hen: 'G', horse: 'N', goat: 'D', crab: 'C', penguin: 'C', lion: 'S',
    monkey: 'K', fishbowl: 'C' }
};
// DESIGN §5.1: EN ball B, pail P, shell S, kite K, umbrella U; VI bóng B, xô X, vỏ sò V, diều D, ô Ô (Ô kept, as content.js)
const OBJ_INITIAL = { en: { ball: 'B', pail: 'P', shell: 'S', kite: 'K', umbrella: 'U' }, vi: { ball: 'B', pail: 'X', shell: 'V', kite: 'D', umbrella: 'Ô' } };

// ------------------------------------------------------------------ load without speechSynthesis
const sb = makeSandbox();
sb.CR = { debug: { voiceLog: [] } };
let CR;
try { CR = load(sb, ['i18n.js', 'voice.js', 'input.js']); ok(true, 'scripts load'); }
catch (e) { console.log('FAIL  scripts load: ' + e.stack); process.exit(1); }
const I = CR.I18N, V = CR.Voice;
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  ok(!/\(\?<[=!]/.test(src), `${f} has no regex look-behind (SyntaxError on iOS < 16.4)`);
  // the jungle game's words are gone from the source (the animal-home table keeps 'jungle' / 'rừng' for the monkey; the
  // game name keeps "coconut rocket" / "Tên Lửa Dừa"; the world's internal ids toucan / gibbon / fireflies / garland stay)
  const body = src.replace(/(jungle|rừng[^'\]]*?)'/g, "'").replace(/coconut rocket|Coconut Rocket|Tên Lửa Dừa|tên lửa dừa/g, '')
    .replace(/sayLantern/g, '');   // the alias kept for the copied main.js
  ok(!/Bobo|sun bear|bamboo|treehouse|lantern|đèn lồng|đom đóm|vượn|quả dừa|Rawr|Grừ|gấu/i.test(body), `${f}: no Bobo / jungle words left`);
  ok(!/coconuts?\b/i.test(body) && !/dừa/.test(body), `${f}: "coconut" / "dừa" only in the game name`);
}
eq(JSON.stringify(I.COLORS), JSON.stringify(COLORS), 'I18N.COLORS = DESIGN list');
eq(JSON.stringify(I.SHAPES.slice().sort()), JSON.stringify(SHAPES.slice().sort()), 'I18N.SHAPES = DESIGN list');
eq(JSON.stringify(I.OBJS), JSON.stringify(OBJS), 'I18N.OBJS = DESIGN list');
ok(I.FRUITS === undefined && I.PUMP_COUNT === undefined, 'no FRUITS / PUMP_COUNT');
eq(JSON.stringify(I.MOODS), JSON.stringify(MOODS), 'I18N.MOODS = sunny, breezy, rain, rainbow');
eq(JSON.stringify(I.SURPRISES), JSON.stringify(SURPRISES), 'I18N.SURPRISES = toucan, gibbon, fireflies');
eq(JSON.stringify(I.ANIMALS), JSON.stringify(ANIMALS), 'I18N.ANIMALS = DESIGN list');
eq(JSON.stringify(I.HOMES), JSON.stringify(HOMES), 'I18N.HOMES = DESIGN list');
eq(JSON.stringify(I.ANIMAL_HOME), JSON.stringify(HOME), 'I18N.ANIMAL_HOME = CR.ANIMALS of DESIGN §5.1');
eq(JSON.stringify(I.TOPICS.slice().sort()), JSON.stringify(TOPICS.slice().sort()), 'I18N.TOPICS = the 11 topics');
eq(JSON.stringify(I.THING_KINDS), JSON.stringify(['obj', 'shape', 'dots', 'tile', 'animal']), 'I18N.THING_KINDS = DESIGN thing kinds');
eq(JSON.stringify(Object.keys(I.PROMPTS).sort()), JSON.stringify(PROMPT_KEYS.slice().sort()), 'I18N.PROMPTS = the DESIGN prompt keys');
// the functions main.js calls (task contract) + helpers
for (const fn of ['t', 'ask', 'sayRight', 'sayWrong', 'sayWrongHint', 'sayName', 'sayCount', 'sayCountRun', 'talkWrong',
  'choiceWords', 'name', 'words', 'setChild', 'sayNext', 'sayLiftoff', 'sayTwang', 'sayStamp', 'sayLantern', 'sayCountUp', 'sayFinale', 'seqThen',
  'initial', 'bareWord', 'initialOf', 'phrase', 'countList', 'seqList',
  'speech', 'has', 'keys', 'raw', 'kindValue', 'homeOf', 'numberName', 'stripMarks'])
  ok(typeof I[fn] === 'function', `I18N.${fn} is a function`);
for (const fn of ['sayPump', 'sayPennant', 'sayCamp']) ok(I[fn] === undefined, `I18N.${fn} is gone (no pump / pennant / camp)`);

// ------------------------------------------------------------------ keys
section('keys exist in both languages, with the same params');
const enKeys = I.keys('en').sort(), viKeys = I.keys('vi').sort();
eq(JSON.stringify(enKeys), JSON.stringify(viKeys), 'en and vi have the same key set');
for (const k of enKeys) {
  eq(placeholders(I.raw('vi', k)), placeholders(I.raw('en', k)), `"${k}" has the same {params} in en and vi`);
  eq(Array.isArray(I.raw('vi', k)), Array.isArray(I.raw('en', k)), `"${k}" variant list in both or neither`);
  if (Array.isArray(I.raw('en', k))) eq(I.raw('vi', k).length, I.raw('en', k).length, `"${k}" same number of wordings in en and vi`);
}
const REQUIRED = ['hint', 'idle', 'praise', 'great', 'poke', 'party', 'session.done', 'rise', 'wipe',
  'weather.0', 'weather.1', 'weather.2', 'weather.3', 'surprise.toucan', 'toucan.tap', 'surprise.gibbon', 'gibbon.tap',
  'surprise.fireflies', 'fireflies.tap', 'p.any', 'right.any', 'wrong.any', 'goal.any', 'right.thing', 'right.home', 'right.seq',
  'next', 'next.home', 'next.seq', 'next.any', 'liftoff', 'twang', 'dock', 'stamp', 'stamp.any', 'finale', 'loop',
  'sling.hint', 'sling.plop', 'bounce', 'home', 'flag', 'treasure', 'wrong.is', 'wrong.dots', 'wrong.seq', 'goal.seq', 'goal.seqAny', 'wrong.hint',
  'talk.intro', 'talk.right', 'talk.color', 'talk.colors', 'talk.shape', 'talk.shapes', 'talk.count', 'talk.home',
  'talk.animals', 'talk.who', 'talk.letters', 'talk.lower', 'talk.initial', 'talk.add', 'talk.sub', 'talk.oddeven',
  'talk.wrong', 'talk.wrong.any', 'talk.wrong.home', 'talk.wrong.dots', 'talk.wrong.dot1']
  .concat(TOPICS.map(t => 'topic.' + t));
for (let i = 0; i <= 20; i++) REQUIRED.push('count.' + i);
for (const k of REQUIRED) ok(I.has('en', k) && I.has('vi', k), `key ${k} exists in both languages`);
for (const k of ['unfold', 'pumpAsk', 'pumpAuto', 'pump.blast', 'chute', 'land', 'pennant', 'pennant.any', 'camp', 'right.pump',
  'surprise.marmot', 'marmot.tap', 'surprise.goat', 'goat.tap', 'surprise.bird', 'bird.tap', 'ui.tapMimi', 'ui.pumpHint',
  'fruit', 'ui.tapNim', 'p.countPop', 'lantern', 'lantern.any', 'ui.tapBobo'])
  ok(!I.has('en', k) && !I.has('vi', k), `base-game key ${k} is gone`);
for (const k of ['rise', 'wipe', 'liftoff', 'twang', 'dock', 'stamp', 'stamp.any', 'finale', 'loop', 'sling.hint', 'sling.plop',
  'bounce', 'home', 'flag', 'treasure', 'next', 'next.seq', 'next.home', 'next.any',
  'right.seq', 'right.thing', 'right.any', 'praise', 'great', 'hint', 'idle', 'poke', 'party', 'wrong.any', 'wrong.hint', 'goal.any',
  'surprise.toucan', 'toucan.tap', 'surprise.gibbon', 'gibbon.tap', 'surprise.fireflies', 'fireflies.tap', 'talk.right', 'session.done'])
  ok([].concat(I.raw('en', k)).length >= 3, `${k}: 3 wordings or more`);
// every prompt: 3 wordings + the first-time form; no plural forms (one target per row)
for (const k of PROMPT_KEYS) {
  for (const s of ['', '.first']) ok(I.has('en', k + s) && I.has('vi', k + s), `${k}${s} exists`);
  ok([].concat(I.raw('en', k)).length === 3 && [].concat(I.raw('vi', k)).length === 3, `${k} has 3 wordings`);
  ok(!I.has('en', k + '.many'), `${k} has no .many form (one target per flight)`);
  // the chapter's first ask teaches the slingshot gesture (DESIGN §6)
  ok([].concat(I.raw('en', k + '.first')).every(s => /^Pull me back and let go! /.test(s)), `en ${k}.first starts "Pull me back and let go!"`);
  ok([].concat(I.raw('vi', k + '.first')).every(s => /^Bé ơi, kéo Coco ra sau rồi thả tay nhé! /.test(s)), `vi ${k}.first teaches the pull`);
}
// ui keys used by index.html / ui.js / main.js / render.js
const UI_USED = new Set();
for (const f of ['index.html', 'js/ui.js', 'js/main.js', 'js/render.js']) {
  const p = path.join(ROOT, 'game', f);
  if (!fs.existsSync(p)) continue;
  const src = fs.readFileSync(p, 'utf8');
  for (const m of src.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)) UI_USED.add(m[1]);
  for (const m of src.matchAll(/['"`](ui\.[A-Za-z.]+[A-Za-z])['"`]/g)) UI_USED.add(m[1]);
}
// legacy keys the integrator is replacing in main.js / index.html right now (base game): not required any more
const UI_LEGACY = /^ui\.(tapBobo)$/;   // renamed: ui.tapBobo → ui.tapCoco (the integrator updates main.js / index.html)
for (const k of UI_USED) if (!UI_LEGACY.test(k)) ok(I.has('en', k) && I.has('vi', k), `UI key ${k} (used by the page) exists`);
for (const k of ['ui.title', 'ui.logo1', 'ui.logo2', 'ui.subtitle', 'ui.tagline', 'ui.play', 'ui.playAgain', 'ui.home', 'ui.paused',
  'ui.resume', 'ui.settings', 'ui.holdForParents', 'ui.age', 'ui.years', 'ui.language', 'ui.name', 'ui.namePlaceholder', 'ui.sound',
  'ui.music', 'ui.volume', 'ui.quieter', 'ui.louder', 'ui.voice', 'ui.mic', 'ui.done', 'ui.stars', 'ui.chapter', 'ui.allDone',
  'ui.welcome', 'ui.micUnsupported', 'ui.micDenied', 'ui.voiceMissing', 'ui.tapOrSay', 'ui.listening', 'ui.tapCoco',
  'ui.tapHint', 'ui.doorHint', 'ui.skip', 'ui.gallery', 'ui.langName.en', 'ui.langName.vi'])
  ok(I.has('en', k) && I.has('vi', k), `ui key ${k} kept`);

section('titles, Coco, Vietnamese warmth and diacritics');
eq(I.t('en', 'ui.logo1'), 'Coco’s', 'en logo1');
eq(I.t('en', 'ui.logo2'), 'Coconut Rocket', 'en logo2');
eq(I.t('vi', 'ui.logo1'), 'Rùa Coco', 'vi logo1');
eq(I.t('vi', 'ui.logo2'), 'Tên Lửa Dừa', 'vi logo2');
eq(I.t('en', 'ui.voice'), 'Coco’s voice', 'en ui.voice');
eq(I.t('vi', 'ui.voice'), 'Giọng của Coco', 'vi ui.voice');
eq(I.t('en', 'ui.title'), 'Coco’s Coconut Rocket', 'en title');
eq(I.t('vi', 'ui.title'), 'Tên Lửa Dừa Của Rùa Coco', 'vi title');
ok(/Coco/.test(I.t('vi', 'ui.listening')) && /Coco/.test(I.t('en', 'ui.listening')), 'listening names Coco');
ok(/Coco/.test(I.t('en', 'ui.tapCoco')) && /Coco/.test(I.t('vi', 'ui.tapCoco')), 'ui.tapCoco names Coco');
ok(/sea turtle/.test(I.t('en', 'ui.welcome')) && /rùa Coco/.test(I.t('vi', 'ui.welcome')), 'welcome: Coco the little sea turtle');
for (const k of viKeys) {
  if (/^(ui\.langName|count\.[0-9]+$|ui\.logo|ui\.stars)/.test(k)) continue;
  const v = [].concat(I.raw('vi', k)).join(' ');
  if (/^[\d\s{}a-z+−?!.,]*$/i.test(v)) continue;
  ok(VI_DIACRITIC.test(v) || /^[A-Za-z]+[!.]?$/.test(v), `vi "${k}" has Vietnamese diacritics: ${v}`);
}
for (const k of viKeys) for (const s of [].concat(I.raw('vi', k))) {
  // the helper is "Coco" in lines ("Mình là rùa Coco"); "Rùa Coco" (capital) only in titles
  ok(!/Rùa Coco/.test(s) || /^ui\.(title|logo1)$/.test(k), `vi "${k}": "Rùa Coco" only in titles: ${s}`);
}
for (const k of PROMPT_KEYS) {
  const all = [].concat(I.raw('vi', k), I.raw('vi', k + '.first')).join(' | ');
  ok(/(Bé|bé)/.test(all) && /(nhé|nhỉ|nào)/.test(all), `vi ${k} is warm (bé … nhé / nhỉ / nào): ${all}`);
  for (const w of [].concat(I.raw('vi', k))) ok(/(bay|đáp)/i.test(w), `vi ${k} wording talks about flying (bay / đáp): ${w}`);
  ok(/Bé ơi/.test(all), `vi ${k} calls the child warmly ("Bé ơi"): ${all}`);
  for (const w of [].concat(I.raw('en', k))) ok(/\b[Ff]ly\b/.test(w), `en ${k} wording talks about flying: ${w}`);
}
// classifiers (DESIGN §6)
for (const [o, cl] of Object.entries(VI_NAMES.obj)) eq(I.name('vi', 'obj', o), cl, `vi classifier ${o}`);
eq(I.name('vi', 'starfish', 4), '4 con sao biển', 'vi starfish "con sao biển"');
eq(I.name('vi', 'stamps', 3), '3 con dấu', 'vi stamps "con dấu"');
eq(I.name('vi', 'isles', 2), '2 hòn đảo', 'vi isles "hòn đảo"');
eq(I.sayCountRun('vi', 3), 'Ba con sao biển!', 'vi "ba con sao biển" (classifier-correct)');
eq(I.sayCountRun('vi', 1), 'Một con sao biển!', 'vi one starfish');
eq(I.sayCountRun('en', 1), 'One starfish!', 'en one starfish'); eq(I.sayCountRun('en', 3), 'Three starfish!', 'en starfish plural = starfish');
ok(/hòn đảo/.test([].concat(I.raw('vi', 'p.any')).join(' ')) && /hòn đảo/.test([].concat(I.raw('vi', 'hint')).join(' ')), 'vi says "hòn đảo" (island)');
ok(/bản đồ/.test([].concat(I.raw('vi', 'stamp')).join(' ')) && /map/.test([].concat(I.raw('en', 'stamp')).join(' ')), 'the stamp line says "map" / "bản đồ"');
ok(/bản đồ/.test([].concat(I.raw('vi', 'finale')).join(' ')), 'vi finale says "bản đồ" (map)');
ok(/ná cao su/.test([].concat(I.raw('vi', 'surprise.toucan')).join(' ')) && /slingshot/.test([].concat(I.raw('en', 'surprise.toucan')).join(' ')), 'the parrot lands on the slingshot');
ok(/tên lửa/.test([].concat(I.raw('vi', 'ui.welcome'), I.raw('vi', 'idle')).join(' ')), 'vi says "tên lửa" (rocket)');
ok(/tấm biển/.test([].concat(I.raw('vi', 'p.countSel')).join(' ')), 'vi countSel says "tấm biển" (sign)');
ok(/sao biển/.test([].concat(I.raw('vi', 'p.countSel')).join(' ')) && /starfish/.test([].concat(I.raw('en', 'p.countSel')).join(' ')), 'countSel counts starfish');
for (const k of ['poke', 'party', 'idle']) ok(/Ahoy|A hoi/.test([].concat(I.raw('en', k), I.raw('vi', k)).join(' ')), `${k}: Coco says "Ahoy" / "A hoi"`);
eq(I.t('en', 'poke', null, r0), 'Hehe! That tickles!', 'poke');
for (const k of ['sling.hint']) {
  eq(I.t('en', k, null, r0), 'Pull me back… and let go!', 'en sling.hint (DESIGN §6)');
  eq(I.t('vi', k, null, r0), 'Kéo Coco ra sau… rồi thả tay nhé!', 'vi sling.hint (DESIGN §6)');
}
ok([].concat(I.raw('en', 'sling.plop')).every(s => /island/.test(s)) && [].concat(I.raw('vi', 'sling.plop')).every(s => /hòn đảo/.test(s)), 'sling.plop: aim at an island');
for (const l of I.langs) for (const k of ['sling.hint', 'sling.plop']) for (const s of [].concat(I.raw(l, k))) ok(/let go|aim|Point|thả tay|ngắm|chỉ/i.test(s), `${l} ${k} teaches the gesture: ${s}`);

section('no negative words, no base-game words in any line');
for (const l of I.langs) for (const k of I.keys(l)) for (const s of [].concat(I.raw(l, k))) {
  ok(positive(s), `${l} ${k} positive: ${s}`);
  ok(cleanTemplate(s), `${l} ${k} has no Bobo / jungle / lantern / toucan / gibbon / firefly words: ${s}`);
  if (!/^ui\./.test(k)) ok(!/\bnot\b/i.test(s), `${l} ${k}: the game never asks with "not": ${s}`);
}

section('every string renders: no "{" left, tidy punctuation, the child name');
const SAMPLE = { n: 3, k: 2, stars: 9, color: 'red', shape: 'star', size: 'big', animal: 'penguin', home: 'ice', letter: 'B',
  lower: 'b', parity: 'even', a: 2, b: 3, word: 'cow', answer: 'red', thing: { kind: 'obj', obj: 'kite', color: 'red' },
  who: 'penguin', what: '4 starfish', expr: '2+3', ans: '5', num: 'three', first: 'B', mood: 'rain',
  got: 4, want: 2 };
for (const l of I.langs) for (const k of I.keys(l)) for (const rng of RNGS) for (const child of ['', 'Mai']) {
  const s = I.t(l, k, Object.assign({ child }, SAMPLE), rng);
  ok(tidy(s) || /^(ui\.(langName|years|namePlaceholder|stars)|ui\.logo)/.test(k) || /^Ví dụ|^e\.g\./.test(s), `${l} ${k} renders tidy (child "${child}"): ${s}`);
  ok(!/\{|\}|undefined|NaN/.test(s), `${l} ${k} has no raw params: ${s}`);
  ok(clean(s), `${l} ${k} rendered line is clean: ${s}`);
  if (!child) ok(!/friend|Mai/.test(s) || k === 'ui.namePlaceholder', `${l} ${k} without a name reads naturally: ${s}`);
}
const LANTERN_THING = { kind: 'obj', obj: 'umbrella', color: 'orange' };
for (const k of ['great', 'idle', 'session.done', 'talk.right', 'ui.welcome', 'stamp']) {
  const pool = [].concat(I.raw('en', k));
  for (let i = 0; i < 20; i++) {
    for (const l of I.langs) {
      const s = I.t(l, k, { child: '', stars: 5, thing: LANTERN_THING }, () => i / 20);
      ok(!/\bfriend\b|bé bé|,\s*!/.test(s) && tidy(s), `${l} ${k} with an empty name: ${s}`);
    }
  }
  ok(pool.some(s => /\{child\}/.test(s)), `${k} has a {child} variant`);
}
I.setChild('Mai');
ok(/Mai/.test(I.t('en', 'ui.welcome')), 'setChild → the welcome greets the child');
ok(/bé Mai/.test(I.t('vi', 'ui.welcome')), 'vi welcome "bé Mai"');
ok(/Mai/.test(I.sayStamp('en', { thing: LANTERN_THING }, r9)), 'setChild → sayStamp can praise the child');
I.setChild('');
ok(!/Mai|friend/.test(I.t('en', 'ui.welcome')), 'empty child → welcome without a name');
ok(!/Mai|friend/.test(I.sayStamp('en', { thing: LANTERN_THING }, r9)), 'empty child → sayStamp without a name');
ok(I.sayLantern === I.sayStamp, 'sayLantern = sayStamp (the copied main.js name)');

section('prompts: DESIGN examples, every prompt key × value × first × wording');
eq(I.ask('en', 'p.colors', { color: 'red' }, { first: true }), 'Pull me back and let go! Fly to the RED one!', 'en first colours teaches the gesture (DESIGN §6)');
eq(I.ask('vi', 'p.colors', { color: 'red' }, { first: true }), 'Bé ơi, kéo Coco ra sau rồi thả tay nhé! Bay đến thứ màu ĐỎ nào!', 'vi first colours');
eq(I.ask('en', 'p.colors', { color: 'red' }, { rng: r0 }), 'Fly to the red one!', 'en colours (DESIGN §6)');
eq(I.ask('vi', 'p.colors', { color: 'red' }, { rng: r0 }), 'Bé ơi, bay đến thứ màu đỏ nhé!', 'vi colours (DESIGN §6)');
eq(I.ask('en', 'p.colors', { color: 'red', k: 3 }, { rng: r0 }), 'Fly to the red one!', 'k is ignored');
eq(I.ask('en', 'p.countSeq', { n: 3 }, { rng: r0 }), 'Fly to 1, then 2, then 3!', 'en countSeq (DESIGN §6)');
eq(I.ask('vi', 'p.countSeq', { n: 3 }, { rng: r0 }), 'Bé ơi, bay đến 1, rồi 2, rồi 3 nhé!', 'vi countSeq');
eq(I.ask('en', 'p.countSeq', { n: 4 }, { rng: r0 }), 'Fly to 1, then 2, then 3, then 4!', 'en countSeq lists 1..n');
eq(I.ask('en', 'p.countSel', { n: 4 }, { rng: r0 }), 'Fly to the sign with 4 starfish!', 'en countSel (DESIGN §6)');
eq(I.ask('vi', 'p.countSel', { n: 4 }, { rng: r0 }), 'Bé ơi, bay đến tấm biển có 4 con sao biển nhé!', 'vi countSel');
eq(I.ask('en', 'p.countSel', { n: 1 }, { rng: r0 }), 'Fly to the sign with 1 starfish!', 'en countSel singular starfish');
eq(I.ask('en', 'p.animal', { animal: 'cow' }, { rng: r0 }), 'Fly to the cow!', 'en animal (DESIGN §6)');
eq(I.ask('en', 'p.home', { home: 'farm' }, { rng: r0 }), 'Who lives on the farm? Fly there!', 'en home (DESIGN §6)');
eq(I.ask('vi', 'p.home', { home: 'farm' }, { rng: r0 }), 'Ai sống ở nông trại? Bé ơi, bay đến đó nhé!', 'vi home');
eq(I.ask('en', 'p.shapes', { shape: 'star' }, { rng: r0 }), 'Fly to the star!', 'en shapes (one per flight)');
eq(I.ask('en', 'p.size', { big: false }, { rng: r0 }), 'Fly to the little one!', 'en size little');
eq(I.ask('vi', 'p.size', { big: true }, { rng: r0 }), 'Bé ơi, bay đến cái to nhé!', 'vi size');
eq(I.ask('en', 'p.oddeven', { parity: 'even' }, { rng: r0 }), 'Fly to an even number!', 'en odd/even');
eq(I.ask('en', 'p.colors', {}, { rng: r0 }), 'Fly to an island!', 'missing param → p.any');
eq(I.ask('en', 'p.nothing', { color: 'red' }, { rng: r0 }), 'Fly to an island!', 'unknown prompt → p.any');
eq(I.ask('en', 'p.countSeq', { n: 0 }, { rng: r0 }), 'Fly to an island!', 'countSeq n 0 → p.any');
const PROMPT_VALUES = {
  'p.colors': COLORS.map(c => ({ color: c })), 'p.shapes': SHAPES.map(s => ({ shape: s })), 'p.shapes5': SHAPES.map(s => ({ shape: s })),
  'p.size': [{ big: true }, { big: false }], 'p.countSeq': [1, 2, 3, 4, 5].map(n => ({ n })),
  'p.countSel': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ n })), 'p.animal': ANIMALS.map(a => ({ animal: a })),
  'p.home': HOMES.map(h => ({ home: h })), 'p.letters': LETTERS.map(x => ({ letter: x })), 'p.lower': LETTERS.map(x => ({ letter: x })),
  'p.initial': LETTERS.map(x => ({ letter: x })), 'p.add': [2, 5, 10, 14, 20].map(n => ({ n })), 'p.sub': [0, 1, 3, 7].map(n => ({ n })),
  'p.oddeven': [{ parity: 'odd' }, { parity: 'even' }]
};
const P_ANY = /^(Fly to an island!|Which island shall we fly to\?|Pick an island and fly!|Bé ơi, bay đến một hòn đảo nhé!|Mình bay đến hòn đảo nào nhỉ\?|Bé chọn một hòn đảo)/;
let nPrompts = 0;
for (const pk of PROMPT_KEYS) for (const l of I.langs) for (const base of PROMPT_VALUES[pk]) for (const first of [false, true]) for (const rng of RNGS) for (const child of ['', 'Mai']) {
  const params = Object.assign({ k: 3, child }, base);
  const s = I.ask(l, pk, params, { first, rng }); nPrompts++;
  ok(tidy(s) && positive(s) && clean(s), `${l} ${pk} ${JSON.stringify(base)} first ${first}: ${s}`);
  ok(!/\{|undefined|NaN|null/.test(s), `${l} ${pk} no leftovers: ${s}`);
  ok(!P_ANY.test(s), `${l} ${pk} uses its own wording: ${s}`);
  if (first) ok(/^(Pull me back and let go!|Bé ơi, kéo Coco ra sau rồi thả tay nhé!)/.test(s), `${l} ${pk} first form teaches the pull: ${s}`);
  if (pk === 'p.colors' && l === 'vi') ok(s.includes(first ? 'màu ' + I.name('vi', 'hue', base.color).toUpperCase() : I.name('vi', 'color', base.color)), `vi colours names the colour: ${s}`);
  if (pk === 'p.colors' && l === 'en') ok(s.toLowerCase().includes(base.color), `en colours names the colour: ${s}`);
  if (pk === 'p.home') ok(s.includes(l === 'en' ? EN_HOME_AT[base.home] : 'sống ở ' + VI_NAMES.home[base.home]), `${l} home preposition: ${s}`);
  if (pk === 'p.countSel') ok(/starfish|con sao biển/.test(s) && s.includes(String(base.n)), `${l} countSel names n starfish: ${s}`);
  if (pk === 'p.countSeq') { const list = I.seqThen(l, base.n); ok(s.includes(list) && !s.includes(String(base.n + 1)), `${l} countSeq lists 1..${base.n}: ${s}`); }
  if (pk === 'p.letters' || pk === 'p.initial') ok(s.includes(base.letter), `${l} ${pk} names the letter: ${s}`);
  if (pk === 'p.lower') ok(s.includes(base.letter.toUpperCase()) && s.includes(base.letter.toLowerCase()), `${l} lower names both forms: ${s}`);
  if (pk === 'p.animal') ok(s.toLowerCase().includes(I.name(l, 'animal', base.animal).toLowerCase()), `${l} animal named: ${s}`);
  if (pk === 'p.shapes' || pk === 'p.shapes5') ok(s.toLowerCase().includes(I.name(l, 'shape', base.shape).toLowerCase()), `${l} shape named (singular): ${s}`);
}
console.log(`   (${nPrompts} prompts rendered)`);
eq(I.seqThen('en', 3), '1, then 2, then 3', 'seqThen en'); eq(I.seqThen('vi', 2), '1, rồi 2', 'seqThen vi'); eq(I.seqThen('en', 1), '1', 'seqThen 1');
// the three wordings differ
for (const pk of PROMPT_KEYS) for (const l of I.langs) {
  const p = Object.assign({}, PROMPT_VALUES[pk][1] || PROMPT_VALUES[pk][0]);
  const set = new Set(RNGS.map(r => I.ask(l, pk, p, { rng: r })));
  ok(set.size === 3, `${l} ${pk}: 3 different wordings (${[...set].join(' / ')})`);
}

section('names for every kind × value (DESIGN §6)');
for (const l of I.langs) {
  for (const c of COLORS) ok(I.name(l, 'color', c).length > 0 && I.name(l, 'color', c) !== c || l === 'en', `${l} color ${c}`);
  for (const s of SHAPES) ok(I.name(l, 'shape', s).length > 0, `${l} shape ${s}`);
  for (const a of ANIMALS) ok(I.name(l, 'animal', a).length > 0, `${l} animal ${a}`);
  for (const o of OBJS) ok(I.name(l, 'obj', o).length > 0 && I.name(l, 'obj', o) === I.name(l, 'toy', o) && I.name(l, 'objWord', o).length > 0, `${l} obj ${o}`);
  for (const h of HOMES) ok(I.name(l, 'home', h).length > 0 && I.name(l, 'homeAt', h).length > 0 && I.name(l, 'lives', h).length > 0, `${l} home ${h}`);
  for (let n = 0; n <= 20; n++) ok(I.name(l, 'number', n).length > 0 && !/\d/.test(I.name(l, 'number', n)), `${l} number ${n}: ${I.name(l, 'number', n)}`);
  for (const x of LETTERS) eq(I.name(l, 'letter', x), x, `${l} letter ${x}`);
  for (const p of ['odd', 'even']) ok(I.name(l, 'parity', p).length > 0, `${l} parity ${p}`);
  for (let i = 0; i < 4; i++) ok(I.name(l, 'mood', i) === I.name(l, 'mood', MOODS[i]) && I.name(l, 'weather', i) === I.name(l, 'mood', i) && I.name(l, 'mood', i).length > 0, `${l} mood ${i}: ${I.name(l, 'mood', i)}`);
  for (const sp of SURPRISES) eq(I.name(l, 'surprise', sp), (l === 'vi' ? VI_NAMES : EN_NAMES).surprise[sp], `${l} surprise ${sp}`);
  for (const m of MOODS) eq(I.name(l, 'mood', m), (l === 'vi' ? VI_NAMES : EN_NAMES).mood[m], `${l} mood ${m}`);
  for (const o of OBJS) eq(I.name(l, 'obj', o), (l === 'vi' ? VI_NAMES : EN_NAMES).obj[o], `${l} obj ${o}`);
  ok(/plus|cộng/.test(I.name(l, 'sum', '2+3')) && /minus|trừ/.test(I.name(l, 'diff', '7−4')), `${l} sum / diff`);
  for (const a of ANIMALS) ok(I.name(l, 'word', a).length > 0, `${l} word ${a}`);
  for (let n = 1; n <= 12; n++) {
    eq(I.name(l, 'starfish', n), I.name(l, 'dots', n), `${l} starfish = dots ${n}`);
    ok(new RegExp('^' + n + ' (starfish|con sao biển)$').test(I.name(l, 'starfish', n)), `${l} starfish ${n}: ${I.name(l, 'starfish', n)}`);
    ok(new RegExp('^' + n + ' (stamps?|con dấu)$').test(I.name(l, 'stamps', n)), `${l} stamps ${n}`);
    ok(new RegExp('^' + n + ' (islands?|hòn đảo)$').test(I.name(l, 'isles', n)), `${l} isles ${n}`);
  }
}
for (const k of Object.keys(VI_NAMES)) for (const v of Object.keys(VI_NAMES[k])) eq(I.name('vi', k, v), VI_NAMES[k][v], `vi ${k} ${v}`);
for (const h of HOMES) { eq(I.name('en', 'homeAt', h), EN_HOME_AT[h], `en homeAt ${h}`); eq(I.name('vi', 'lives', h), 'sống ở ' + VI_NAMES.home[h], `vi lives ${h}`); }
eq(I.name('en', 'lives', 'ice'), 'lives on the ice', 'en lives on the ice');
eq(I.name('en', 'dots', 4), '4 starfish', 'en dots = starfish'); eq(I.name('vi', 'dots', 4), '4 con sao biển', 'vi con sao biển'); eq(I.name('en', 'dots', 1), '1 starfish', 'en 1 starfish');
eq(I.name('en', 'mood', 'windy'), 'windy day', 'en mood windy → breezy'); eq(I.name('vi', 'mood', 3), 'cầu vồng', 'vi mood 3 cầu vồng');
eq(I.name('vi', 'mood', 0), 'trời nắng', 'vi mood 0'); eq(I.name('vi', 'mood', 1), 'trời gió', 'vi mood 1'); eq(I.name('vi', 'mood', 2), 'trời mưa', 'vi mood 2');
eq(I.name('en', 'surprise', 'parrot'), 'parrot', 'surprise alias parrot → toucan id'); eq(I.name('vi', 'surprise', 'dolphin'), 'bạn cá heo', 'surprise alias dolphin');
// thing names
eq(I.name('en', 'thing', { kind: 'obj', obj: 'kite', color: 'red' }), 'red kite', 'en thing red kite');
eq(I.name('vi', 'thing', { kind: 'obj', obj: 'kite', color: 'red' }), 'con diều màu đỏ', 'vi thing con diều màu đỏ');
eq(I.phrase('en', { kind: 'obj', obj: 'kite', color: 'red' }, { art: 'a' }), 'a red kite', 'en "a red kite" (DESIGN §6)');
eq(I.name('vi', 'thing', { kind: 'obj', obj: 'umbrella', color: 'orange' }), 'cái ô màu cam', 'vi cái ô');
eq(I.phrase('en', { kind: 'obj', obj: 'umbrella', color: 'orange' }, { art: 'a' }), 'an orange umbrella', 'en an orange umbrella');
eq(I.phrase('en', { kind: 'obj', obj: 'umbrella', color: 'red' }, { art: 'a' }), 'a red umbrella', 'en a red umbrella');
eq(I.phrase('en', { kind: 'obj', obj: 'ball', color: 'yellow' }, { art: 'a' }), 'a yellow beach ball', 'en a yellow beach ball');
eq(I.name('vi', 'thing', { kind: 'obj', obj: 'pail', color: 'blue' }), 'cái xô màu xanh dương', 'vi cái xô');
eq(I.name('vi', 'thing', { kind: 'obj', obj: 'shell', color: 'pink' }), 'vỏ sò màu hồng', 'vi vỏ sò');
eq(I.name('vi', 'thing', { kind: 'obj', ocr: 'shell', color: 'pink' }), 'vỏ sò màu hồng', 'legacy `ocr` field (renamed copy) still named');
eq(I.name('en', 'thing', { kind: 'dots', n: 4 }), '4 starfish', 'en thing 4 starfish');
eq(I.name('vi', 'thing', { kind: 'dots', n: 4 }), '4 con sao biển', 'vi thing 4 con sao biển');
eq(I.name('en', 'thing', { kind: 'dots', n: 1 }), '1 starfish', 'en thing 1 starfish');
eq(I.name('en', 'thing', { kind: 'shape', shape: 'star', color: 'blue' }), 'blue star', 'en thing blue star');
eq(I.name('vi', 'thing', { kind: 'shape', shape: 'star', color: 'blue' }), 'ngôi sao màu xanh dương', 'vi thing ngôi sao màu xanh dương');
eq(I.name('en', 'thing', { kind: 'obj', obj: 'pail', color: 'green', big: false }), 'little green pail', 'en little pail');
eq(I.name('vi', 'thing', { kind: 'obj', obj: 'pail', color: 'green', big: false }), 'cái xô nhỏ màu xanh lá', 'vi xô nhỏ');
eq(I.name('en', 'thing', { kind: 'tile', text: 'a' }), 'small a', 'en tile small a');
eq(I.name('vi', 'thing', { kind: 'tile', text: 'B' }), 'chữ B', 'vi tile chữ B');
eq(I.name('en', 'thing', { kind: 'tile', text: '3+2' }), '3 + 2', 'en tile 3 + 2');
eq(I.name('vi', 'thing', { kind: 'animal', animal: 'penguin' }), 'chim cánh cụt', 'vi animal thing');
eq(I.sayName('en', { kind: 'animal', animal: 'cow' }), 'the cow', 'sayName the cow');
eq(I.sayName('vi', { kind: 'obj', obj: 'ball', color: 'red' }), 'quả bóng màu đỏ', 'sayName vi');
eq(I.sayName('en', { kind: 'toy', obj: 'ball', color: 'red' }), 'the red beach ball', 'legacy kind toy still named');
eq(I.sayName('en', { kind: 'obj', obj: 'kites', color: 'red' }), 'the red kite', 'obj alias kites → kite');
for (const l of I.langs) {
  for (const o of OBJS) for (const c of COLORS) for (const big of [true, false, undefined]) {
    const s = I.name(l, 'thing', { kind: 'obj', obj: o, color: c, big });
    ok(s.includes(I.name(l, 'obj', o)) && s.includes(I.name(l, 'color', c)), `${l} obj thing ${o} ${c}: ${s}`);
    if (l === 'vi') ok(s.indexOf(VI_NAMES.obj[o]) === 0, `vi colour after the noun: ${s}`);
  }
  for (const sh of SHAPES) for (const c of COLORS) ok(I.name(l, 'thing', { kind: 'shape', shape: sh, color: c }).length > 3, `${l} shape thing ${sh} ${c}`);
}

section('initial(): first letter of the bare noun, both languages');
for (const l of I.langs) {
  for (const a of ANIMALS) eq(I.initial(l, 'animal', a), INITIAL[l][a], `${l} initial ${a}`);
  for (const a of ANIMALS) eq(I.initial(l, { kind: 'animal', animal: a }), INITIAL[l][a], `${l} initial(thing) ${a}`);
  for (const o of OBJS) eq(I.initial(l, { kind: 'obj', obj: o, color: 'red' }), OBJ_INITIAL[l][o], `${l} initial obj ${o}`);
  for (const o of OBJS) eq(I.initial(l, 'obj', o), OBJ_INITIAL[l][o], `${l} initial('obj') ${o}`);
}
eq(I.bareWord('vi', { kind: 'obj', obj: 'kite' }), 'diều', 'vi bare word without classifier');
eq(I.bareWord('vi', { kind: 'obj', obj: 'umbrella' }), 'ô', 'vi bare word ô');
eq(I.bareWord('vi', { kind: 'obj', obj: 'shell' }), 'vỏ sò', 'vi bare word vỏ sò');
eq(I.bareWord('en', { kind: 'obj', obj: 'ball' }), 'ball', 'en bare word ball (not "beach ball")');
eq(I.initial('vi', 'animal', 'pig'), 'H', 'vi heo → H'); eq(I.initialOf('vi', 'umbrella').first, 'Ô', 'initialOf vi umbrella Ô');
eq(I.bareWord('vi', 'animal', 'cow'), 'bò', 'vi bare animal');

section('words() — accepted spoken forms (digits, no diacritics), matched back by the matcher');
function ch(lang, kind, values) { return values.map(v => ({ id: String(v), words: I.words(lang, kind, v) })); }
const colEn = ch('en', 'color', ['red', 'blue', 'green', 'pink']);
for (const l of I.langs) {
  for (const [kind, vals] of [['color', COLORS], ['shape', SHAPES], ['obj', OBJS], ['animal', ANIMALS], ['home', HOMES],
    ['parity', ['odd', 'even']], ['size', ['big', 'small']], ['mood', MOODS], ['surprise', SURPRISES], ['letter', LETTERS.slice(0, 10)]]) {
    const seen = {};
    for (const v of vals) {
      const ws = I.words(l, kind, v);
      ok(ws.length > 1 && ws.every(w => w === w.toLowerCase()), `${l} words ${kind} ${v} lower-case`);
      if (l === 'vi' && kind !== 'letter') ok(ws.some(w => VI_DIACRITIC.test(w)) && ws.some(w => w === I.stripMarks(w)) || ws.every(w => !VI_DIACRITIC.test(w)), `vi words ${kind} ${v}: with AND without diacritics`);
      for (const w of ws) { ok(!seen[w] || seen[w] === v, `${l} ${kind}: "${w}" belongs to ${seen[w]} and ${v}`); seen[w] = v; }
    }
    const C = ch(l, kind, vals);
    for (const v of vals) {
      const nm = I.name(l, kind, v);
      eq(V.match([nm], C, l), String(v), `${l} matcher: "${nm}" → ${kind} ${v}`);
      eq(V.match([I.stripMarks(nm)], C, l), String(v), `${l} matcher: no diacritics "${I.stripMarks(nm)}" → ${v}`);
    }
  }
  const NC = ch(l, 'number', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (let n = 1; n <= 12; n++) {
    eq(V.match([String(n)], NC, l), String(n), `${l} digit ${n}`);
    eq(V.match([I.name(l, 'number', n)], NC, l), String(n), `${l} number word ${n}`);
    eq(V.match([I.stripMarks(I.name(l, 'number', n))], NC, l), String(n), `${l} number word without diacritics ${n}`);
    eq(V.match([I.name(l, 'starfish', n)], NC, l), String(n), `${l} "${I.name(l, 'starfish', n)}" → ${n}`);
  }
  ok(I.words(l, 'number', 3).includes('3'), `${l} digits accepted`);
  ok(I.words(l, 'starfish', 4).includes(l === 'en' ? '4 starfish' : '4 con sao biển'), `${l} "4 starfish" accepted`);
  ok(I.words(l, 'dots', 4).includes(l === 'en' ? 'four starfish' : 'bốn con sao biển'), `${l} "four starfish" accepted`);
  if (l === 'vi') ok(I.words(l, 'dots', 4).includes('bon con sao bien'), 'vi "bon con sao bien" (no diacritics) accepted');
}
// fuzzy recognition: noisy kid answers, both languages (numbers, colours, homes, objs)
const FUZZY = [
  ['en', 'number', [2, 3, 4], 'um four', '4'], ['en', 'number', [2, 3, 4], 'it is 3 starfish', '3'], ['en', 'number', [2, 3, 4], 'to', '2'],
  ['en', 'number', [3, 5, 8], 'ate', '8'], ['en', 'color', ['red', 'blue', 'green'], 'the red one', 'red'],
  ['en', 'color', ['red', 'blue', 'green'], 'blew', 'blue'], ['en', 'color', ['yellow', 'purple', 'pink'], 'purpl', 'purple'],
  ['en', 'home', ['farm', 'ice', 'jungle'], 'jungles', 'jungle'], ['en', 'home', ['farm', 'sea', 'ice'], 'the ocean', 'sea'],
  ['en', 'home', ['farm', 'ice', 'savanna'], 'africa', 'savanna'], ['en', 'obj', ['kite', 'pail', 'ball'], 'a kite', 'kite'],
  ['en', 'obj', ['kite', 'pail', 'ball'], 'a bucket', 'pail'], ['en', 'obj', ['shell', 'umbrella', 'ball'], 'seashells', 'shell'],
  ['en', 'obj', ['shell', 'umbrella', 'ball'], 'the beach ball', 'ball'], ['en', 'obj', ['kite', 'umbrella', 'pail'], 'umbrela', 'umbrella'],
  ['en', 'mood', MOODS, 'it is windy', 'breezy'], ['en', 'mood', MOODS, 'a rainbow', 'rainbow'], ['en', 'mood', MOODS, 'raining', 'rain'],
  ['en', 'surprise', SURPRISES, 'a parrot', 'toucan'], ['en', 'surprise', SURPRISES, 'dolphins', 'gibbon'], ['en', 'surprise', SURPRISES, 'little fish', 'fireflies'],
  ['vi', 'number', [2, 3, 4], 'bon', '4'], ['vi', 'number', [2, 3, 4], 'số ba', '3'], ['vi', 'number', [10, 11, 12], 'muoi hai', '12'],
  ['vi', 'number', [4, 5, 6], 'có năm con sao biển', '5'], ['vi', 'color', ['red', 'blue', 'green'], 'mau do', 'red'],
  ['vi', 'color', ['red', 'blue', 'green'], 'xanh duong', 'blue'], ['vi', 'color', ['red', 'blue', 'green'], 'xanh lá cây', 'green'],
  ['vi', 'home', ['farm', 'ice', 'jungle'], 'o nong trai', 'farm'], ['vi', 'home', ['farm', 'ice', 'jungle'], 'xu bang', 'ice'],
  ['vi', 'home', ['sea', 'savanna', 'jungle'], 'trong rung', 'jungle'], ['vi', 'obj', ['kite', 'pail', 'ball'], 'con dieu', 'kite'],
  ['vi', 'obj', ['kite', 'pail', 'ball'], 'cai xo', 'pail'], ['vi', 'obj', ['kite', 'pail', 'ball'], 'trái banh', 'ball'],
  ['vi', 'obj', ['shell', 'umbrella', 'kite'], 'vo so', 'shell'], ['vi', 'obj', ['shell', 'umbrella', 'kite'], 'cây dù', 'umbrella'],
  ['vi', 'obj', ['shell', 'umbrella', 'kite'], 'cai o', 'umbrella'], ['vi', 'obj', ['kite', 'pail', 'shell'], 'diều giấy', 'kite'],
  ['vi', 'mood', MOODS, 'troi mua', 'rain'], ['vi', 'mood', MOODS, 'cầu vồng kìa', 'rainbow'], ['vi', 'mood', MOODS, 'gió thổi', 'breezy'],
  ['vi', 'surprise', SURPRISES, 'con vet', 'toucan'], ['vi', 'surprise', SURPRISES, 'cá heo', 'gibbon'], ['vi', 'surprise', SURPRISES, 'đàn cá', 'fireflies']
];
for (const [l, kind, vals, said, want] of FUZZY) eq(V.match([said], ch(l, kind, vals), l), want, `${l} fuzzy "${said}" → ${kind} ${want}`);
eq(V.match(['banana'], ch('en', 'color', ['red', 'blue']), 'en'), null, 'unrelated word → no match');
ok(I.words('vi', 'home', 'jungle').includes('rung ram'), 'vi no-diacritic home');
ok(I.words('vi', 'obj', 'ball').includes('qua bong'), 'vi "qua bong" accepted');
ok(I.words('vi', 'obj', 'kite').includes('con dieu') && I.words('vi', 'obj', 'umbrella').includes('cai o') && I.words('vi', 'obj', 'shell').includes('vo so'), 'vi kite / umbrella / shell without diacritics');
ok(I.choiceWords('en', { id: 'a', thing: { kind: 'color', color: 'red' } }).includes('red'), 'choiceWords colour blob');
ok(I.choiceWords('vi', { id: 'a', thing: { kind: 'home', home: 'ice' } }).includes('xứ băng'), 'choiceWords home badge');
ok(I.choiceWords('vi', { id: 'a', thing: { kind: 'home', home: 'ice' } }).includes('xu bang'), 'choiceWords home badge without diacritics');
ok(I.choiceWords('en', { id: 'a', thing: { kind: 'number', n: 4 } }).includes('four'), 'choiceWords number');
ok(I.choiceWords('en', { id: 'a', thing: { kind: 'dots', n: 4 } }).includes('4'), 'choiceWords starfish sign');
ok(I.choiceWords('vi', { id: 'a', thing: { kind: 'dots', n: 4 } }).includes('bon'), 'choiceWords vi starfish without diacritics');
ok(I.choiceWords('en', { id: 'a', thing: { kind: 'animal', animal: 'pig' } }).includes('piggy'), 'choiceWords animal');
ok(I.choiceWords('en', { id: 'a', thing: { kind: 'shape', shape: 'triangle', color: 'red' } }).includes('triangle'), 'choiceWords shape');
ok(I.choiceWords('en', { id: 'a', thing: { kind: 'obj', obj: 'pail', color: 'red' } }).includes('bucket'), 'choiceWords obj');

section('game lines: sayRight / sayNext / sayTwang / sayLiftoff / sayStamp / sayWrong / finale (DESIGN §6 examples)');
const R = (o) => Object.assign({ mode: 'match' }, o);
const KITE = { kind: 'obj', obj: 'kite', color: 'red' };
eq(I.sayRight('en', R({ thing: KITE, flight: 0, k: 2, left: 1, rule: { kind: 'color', value: 'red' } }), r0), 'A red kite!', 'en right names the thing (DESIGN §6)');
eq(I.sayRight('vi', R({ thing: KITE, flight: 0, k: 2, left: 1, rule: { kind: 'color', value: 'red' } }), r0), 'Con diều màu đỏ!', 'vi right');
eq(I.sayRight('en', R({ thing: KITE, pump: false, rule: { kind: 'color', value: 'red' } }), r0), 'A red kite!', 'a legacy pump:false flag changes nothing');
eq(I.sayRight('vi', R({ thing: { kind: 'obj', obj: 'pail', color: 'blue' }, rule: { kind: 'color', value: 'blue' } }), r0), 'Cái xô màu xanh dương!', 'vi right pail');
eq(I.sayRight('vi', R({ thing: { kind: 'obj', obj: 'umbrella', color: 'red' }, rule: { kind: 'initial', value: 'Ô' } }), r0), 'Cái ô màu đỏ! Ô bắt đầu bằng chữ Ô!', 'vi right initial ô → Ô');
eq(I.sayRight('en', R({ thing: { kind: 'obj', obj: 'ball', color: 'red' }, rule: { kind: 'initial', value: 'B' } }), r0), 'A red beach ball! Ball starts with B!', 'en right initial ball → B');
eq(I.sayRight('en', R({ thing: { kind: 'animal', animal: 'penguin' }, home: 'ice', rule: { kind: 'home', value: 'ice' } }), r0), 'The penguin lives on the ice!', 'en home line');
eq(I.sayRight('vi', R({ thing: { kind: 'animal', animal: 'penguin' }, home: 'ice', rule: { kind: 'home', value: 'ice' } }), r0), 'Chim cánh cụt sống ở xứ băng!', 'vi home line');
eq(I.sayRight('en', { thing: { kind: 'dots', n: 4 }, mode: 'countSel', rule: { kind: 'n', value: 4 } }, r0), '4 starfish!', 'en countSel right names the count');
eq(I.sayRight('vi', { thing: { kind: 'dots', n: 3 }, mode: 'countSel', rule: { kind: 'n', value: 3 } }, r0), '3 con sao biển!', 'vi countSel right');
eq(I.sayRight('en', { thing: { kind: 'dots', n: 2, numeral: true }, mode: 'countSeq', flight: 1, rule: { kind: 'seq', value: 3 } }, r0), 'Number 2!', 'en countSeq right (from flight)');
eq(I.sayRight('en', { thing: { kind: 'dots', n: 2, numeral: true }, mode: 'countSeq', launch: 1, rule: { kind: 'seq', value: 3 } }, r0), 'Number 2!', 'en countSeq right (alias launch)');
eq(I.sayRight('vi', { thing: { kind: 'dots', n: 3, numeral: true }, mode: 'countSeq', row: 2 }, r0), 'Số 3!', 'vi countSeq (legacy row)');
eq(I.sayRight('en', { thing: { kind: 'dots', n: 1 }, promptKey: 'p.countSeq', params: { n: 3 } }, r0), 'Number 1!', 'countSeq from promptKey + thing.n (never params.n)');
// next (flight j ≥ 1)
eq(I.sayNext('en', { flight: 1, left: 1, rule: { kind: 'color', value: 'red' } }, r0), 'Next: red!', 'en next (DESIGN §6)');
eq(I.sayNext('vi', { flight: 1, rule: { kind: 'color', value: 'red' } }, r0), 'Tiếp nè: màu đỏ nhé!', 'vi next');
eq(I.sayNext('en', { flight: 1, mode: 'countSeq', params: { n: 3 } }, r0), 'Now 2!', 'en next countSeq "Now 2!" (DESIGN §6)');
eq(I.sayNext('vi', { flight: 2, mode: 'countSeq' }, r0), 'Giờ tới số 3 nào!', 'vi next countSeq');
eq(I.sayNext('vi', { launch: 2, mode: 'countSeq' }, r0), 'Giờ tới số 3 nào!', 'vi next countSeq (alias launch)');
eq(I.sayNext('en', { flight: 1, rule: { kind: 'home', value: 'farm' } }, r0), 'Next: who lives on the farm?', 'en next home');
eq(I.sayNext('en', { flight: 1, rule: { kind: 'n', value: 4 }, mode: 'countSel' }, r0), 'Next: 4 starfish!', 'en next countSel');
eq(I.sayNext('vi', { flight: 1, rule: { kind: 'n', value: 2 }, mode: 'countSel' }, r0), 'Tiếp nè: 2 con sao biển nhé!', 'vi next countSel');
eq(I.sayNext('en', { flight: 1, rule: { kind: 'parity', value: 'odd' } }, r0), 'Next: an odd number!', 'en next parity');
eq(I.sayNext('en', { flight: 1 }, r0), 'Next one!', 'next without a rule → next.any');
// twang, lift-off, dock, flag, home, bounce, stamp, finale, treasure, loop
eq(I.sayTwang('en'), 'Whee!', 'twang en (DESIGN §6)'); eq(I.sayTwang('vi'), 'Vút!', 'twang vi');
for (const l of I.langs) for (const rng of RNGS) { const s = I.sayTwang(l, rng); ok(tidy(s) && s.length <= 12 && clean(s) && positive(s), `${l} twang is very short: ${s}`); }
eq(I.sayLiftoff('en'), 'Three, two, one, go!', 'liftoff en (tap path, long aim only)'); eq(I.sayLiftoff('vi'), 'Ba, hai, một, bay!', 'liftoff vi');
for (const l of I.langs) for (const rng of RNGS) { const s = I.sayLiftoff(l, rng); ok(tidy(s) && s.length <= 26 && clean(s) && positive(s), `${l} liftoff is short: ${s}`); }
eq(I.t('en', 'dock', null, r0), 'Landed!', 'dock'); eq(I.t('vi', 'dock', null, r0), 'Đáp rồi!', 'vi dock');
eq(I.t('en', 'finale', null, r0), 'Look at our map!', 'finale (DESIGN §6)'); eq(I.t('vi', 'finale', null, r0), 'Nhìn bản đồ của mình kìa!', 'vi finale');
eq(I.t('en', 'treasure', null, r0), 'X marks the spot!', 'treasure (DESIGN §6)'); eq(I.t('vi', 'treasure', null, r0), 'Kho báu đây rồi!', 'vi treasure (DESIGN §6)');
eq(I.t('en', 'bounce', null, r0), 'Boing!', 'bounce (DESIGN §6)'); eq(I.t('en', 'home', null, r0), 'Back home!', 'home (DESIGN §6)');
eq(I.t('en', 'flag', null, r0), 'Coco was here!', 'flag (DESIGN §6)');
eq(I.t('en', 'sling.plop', null, r0), 'Boing! Aim at an island!', 'sling.plop');
eq(I.t('en', 'loop', null, r0), 'Loop-the-loop!', 'loop'); eq(I.t('vi', 'loop', null, r0), 'Nhào lộn nào!', 'vi loop');
eq(I.sayStamp('en', { thing: KITE }, r0), 'The red kite on our map!', 'en stamp');
eq(I.sayStamp('vi', { thing: KITE }, r0), 'Con diều màu đỏ lên bản đồ rồi!', 'vi stamp');
eq(I.sayStamp('en', {}, r0), 'A new stamp!', 'stamp without a thing');
eq(I.sayCountUp('en', 4), 'One, two, three, four! Four starfish!', 'en count up (countSel collect)');
eq(I.sayCountUp('vi', 4), 'Một, hai, ba, bốn! Bốn con sao biển!', 'vi count up');
eq(I.sayCountUp('vi', 3, 'starfish'), 'Một, hai, ba! Ba con sao biển!', 'vi count up "ba con sao biển"');
eq(I.sayCountUp('en', 3, 'stamps'), 'One, two, three! Three stamps!', 'en count up stamps (DESIGN §6)');
eq(I.sayCountUp('vi', 3, 'stamps'), 'Một, hai, ba! Ba con dấu!', 'vi count up stamps');
eq(I.sayCountUp('en', 1, 'stamps'), 'One! One stamp!', 'one stamp');
eq(I.sayFinale('en', 3, r0), 'Look at our map! One, two, three! Three stamps!', 'en finale with count');
eq(I.sayFinale('vi', 2, r0), 'Nhìn bản đồ của mình kìa! Một, hai! Hai con dấu!', 'vi finale with count');
eq(I.sayFinale('en', null, r0), 'Look at our map!', 'finale without n');
// wrong
eq(I.sayWrong('en', { thing: { kind: 'obj', obj: 'pail', color: 'blue' }, got: { nameKind: 'color', nameValue: 'blue' }, want: { rule: { kind: 'color', value: 'red' } }, streak: 1 }, r0), 'That’s a blue pail. Find a red one!', 'en wrong names it, then the goal');
eq(I.sayWrong('vi', { thing: { kind: 'obj', obj: 'pail', color: 'blue' }, got: { nameKind: 'color', nameValue: 'blue' }, want: { rule: { kind: 'color', value: 'red' } }, streak: 1 }, r0), 'Đây là cái xô màu xanh dương. Mình tìm cái màu đỏ nhé!', 'vi wrong');
eq(I.sayWrong('en', { got: { nameKind: 'color', nameValue: 'blue' }, want: { kind: 'color', value: 'red' } }, r0), 'That’s a blue one. Find a red one!', 'en wrong rebuilt from got');
eq(I.sayWrong('en', { thing: { kind: 'animal', animal: 'lion' }, rule: { kind: 'home', value: 'farm' } }, r0), 'That’s a lion. It lives on the savanna. Who lives on the farm?', 'en wrong home teaches the home');
eq(I.sayWrong('en', { thing: { kind: 'dots', n: 4 }, mode: 'countSeq', need: 2, rule: { kind: 'seq' } }, r0), 'That’s 4. Which one is 2?', 'en countSeq wrong — e.need');
eq(I.sayWrong('en', { thing: { kind: 'dots', n: 4 }, want: { rule: { kind: 'seq', value: 3 }, n: 2 } }, r0), 'That’s 4. Which one is 2?', 'countSeq wrong — want.n');
eq(I.sayWrong('en', { thing: { kind: 'dots', n: 4 }, mode: 'countSeq', flight: 1, want: { rule: { kind: 'seq', value: 3 } } }, r0), 'That’s 4. Which one is 2?', 'countSeq wrong — flight + 1 (not rule.value = k)');
eq(I.sayWrong('vi', { thing: { kind: 'dots', n: 4 }, mode: 'countSeq', count: 2 }, r0), 'Đây là số 4. Số 2 đâu nhỉ?', 'vi countSeq wrong — e.count');
eq(I.sayWrong('en', { got: { nameKind: 'number', nameValue: 5 }, mode: 'countSeq' }, r0), 'That’s 5. Let’s count in order!', 'countSeq wrong without the needed number');
eq(I.sayWrong('en', { mode: 'countSeq' }, r0), 'Let’s count in order!', 'countSeq wrong with nothing');
eq(I.sayWrong('en', { thing: { kind: 'dots', n: 3 }, mode: 'countSel', rule: { kind: 'n', value: 4 } }, r0), 'That’s 3 starfish. Find the sign with 4 starfish!', 'en countSel wrong');
eq(I.sayWrong('vi', { thing: { kind: 'dots', n: 3 }, mode: 'countSel', rule: { kind: 'n', value: 4 } }, r0), 'Đây là 3 con sao biển. Mình tìm tấm biển có 4 con sao biển nhé!', 'vi countSel wrong');
eq(I.sayWrongHint('en', { thing: { kind: 'obj', obj: 'ball', color: 'green' }, rule: { kind: 'color', value: 'red' } }, r0), 'That’s a green beach ball. Look at the shiny island!', 'en wrong hint');
eq(I.sayWrongHint('en', { thing: { kind: 'dots', n: 4 }, mode: 'countSeq', need: 2 }, r0), 'That’s 4. Look at the shiny island!', 'countSeq wrong hint');
eq(I.sayCount('en', 1), 'One!', 'sayCount en'); eq(I.sayCount('vi', 1), 'Một!', 'sayCount vi');
eq(I.sayCountRun('en', 4), 'Four starfish!', 'sayCountRun default starfish'); eq(I.sayCountRun('en', 1, 'dots'), 'One starfish!', 'one starfish (legacy kind dots)');
eq(I.sayCountRun('vi', 4, 'starfish'), 'Bốn con sao biển!', 'sayCountRun vi'); eq(I.sayCountRun('en', 3, 'stamps'), 'Three stamps!', 'sayCountRun stamps');
eq(I.sayCountRun('vi', 3, 'garland'), 'Ba con dấu!', 'sayCountRun vi stamps (alias garland)'); eq(I.sayCountRun('en', 2, 'isles'), 'Two islands!', 'sayCountRun isles');
eq(I.seqList(3), '1, 2, 3', 'seqList');
for (let i = 0; i <= 20; i++) for (const l of I.langs) ok(tidy(I.sayCount(l, i)), `${l} sayCount ${i}`);

// every topic thing kind × rule × launch × language × wording
const SETS = [];
for (const c of COLORS) for (const o of OBJS) SETS.push({ topic: 'colors', pk: 'p.colors', params: { color: 'red' }, rule: { kind: 'color', value: 'red' }, thing: { kind: 'obj', obj: o, color: c, nameKind: 'color', nameValue: c } });
for (const s of SHAPES) for (const c of ['red', 'blue', 'pink']) SETS.push({ topic: 'shapes', pk: 'p.shapes', params: { shape: 'star' }, rule: { kind: 'shape', value: 'star' }, thing: { kind: 'shape', shape: s, color: c, nameKind: 'shape', nameValue: s } });
for (const s of SHAPES) for (const c of COLORS) SETS.push({ topic: 'shapes', pk: 'p.shapes5', params: { shape: 'heart' }, rule: { kind: 'shape', value: 'heart' }, thing: { kind: 'shape', shape: s, color: c, nameKind: 'shape', nameValue: s } });
for (const o of OBJS) for (const big of [true, false]) for (const want of ['big', 'small']) SETS.push({ topic: 'size', pk: 'p.size', params: { big: want === 'big' }, rule: { kind: 'size', value: want }, thing: { kind: 'obj', obj: o, color: 'green', big, nameKind: 'size', nameValue: big ? 'big' : 'small' } });
for (let n = 1; n <= 12; n++) SETS.push({ topic: 'count', pk: 'p.countSel', params: { n: 4 }, rule: { kind: 'n', value: 4 }, mode: 'countSel', thing: { kind: 'dots', n, nameKind: 'number', nameValue: n } });
for (let n = 1; n <= 7; n++) for (let launch = 0; launch < 4; launch++) SETS.push({ topic: 'count', pk: 'p.countSeq', params: { n: 4 }, rule: { kind: 'seq', value: 4 }, mode: 'countSeq', launch, thing: { kind: 'dots', n, numeral: true, nameKind: 'number', nameValue: n } });
for (const a of ANIMALS) SETS.push({ topic: 'animals', pk: 'p.animal', params: { animal: 'cow' }, rule: { kind: 'animal', value: 'cow' }, thing: { kind: 'animal', animal: a, nameKind: 'animal', nameValue: a } });
for (const a of ANIMALS) for (const h of HOMES) SETS.push({ topic: 'animals', pk: 'p.home', params: { home: h }, rule: { kind: 'home', value: h }, thing: { kind: 'animal', animal: a, home: HOME[a], nameKind: 'home', nameValue: HOME[a] } });
for (const x of LETTERS) SETS.push({ topic: 'letters', pk: 'p.letters', params: { letter: 'B' }, rule: { kind: 'letter', value: 'B' }, thing: { kind: 'tile', text: x, nameKind: 'letter', nameValue: x } });
for (const x of ['A', 'a', 'M', 'n']) SETS.push({ topic: 'lower', pk: 'p.lower', params: { letter: 'A' }, rule: { kind: 'letter', value: 'A' }, thing: { kind: 'tile', text: x, nameKind: 'letter', nameValue: x.toUpperCase() } });
for (const a of ANIMALS) SETS.push({ topic: 'initial', pk: 'p.initial', params: { letter: 'C' }, rule: { kind: 'initial', value: 'C' }, thing: { kind: 'animal', animal: a, nameKind: 'letter', nameValue: INITIAL.en[a] } });
for (const o of OBJS) SETS.push({ topic: 'initial', pk: 'p.initial', params: { letter: 'B' }, rule: { kind: 'initial', value: 'B' }, thing: { kind: 'obj', obj: o, color: 'yellow', nameKind: 'letter', nameValue: OBJ_INITIAL.en[o] } });
for (const [a, b] of [[2, 3], [1, 4], [6, 4], [9, 9]]) SETS.push({ topic: 'add', pk: 'p.add', params: { n: 5 }, rule: { kind: 'sum', value: 5 }, thing: { kind: 'tile', text: a + '+' + b, nameKind: 'sum', nameValue: a + b } });
for (const [a, b] of [[7, 4], [5, 2], [9, 0]]) SETS.push({ topic: 'sub', pk: 'p.sub', params: { n: 3 }, rule: { kind: 'diff', value: 3 }, thing: { kind: 'tile', text: a + '−' + b, nameKind: 'diff', nameValue: a - b } });
for (const n of [1, 2, 7, 8, 13, 20]) SETS.push({ topic: 'oddeven', pk: 'p.oddeven', params: { parity: 'even' }, rule: { kind: 'parity', value: 'even' }, thing: { kind: 'tile', text: String(n), n, nameKind: 'parity', nameValue: n % 2 ? 'odd' : 'even' } });
let sweep = 0;
const RIGHT_ANY = /^(Yes! You got it!|That’s the one!|Yes! Let’s fly!|Đúng rồi! Bé giỏi quá!|Đúng cái đó rồi!|Đúng rồi! Mình bay nào!)/;
const NEXT_ANY = /^(Next one!|One more flight!|Let’s fly on!|Bay tiếp nào!|Thêm một chuyến bay nữa nào!|Mình bay tiếp nhé!)$/;
for (const S of SETS) for (const l of I.langs) for (const rng of RNGS) {
  for (const left of [0, 1, 2]) {
    const launch = S.launch != null ? S.launch : 2 - left;
    const e = { id: 'm1', thing: S.thing, x: 1, y: 1, flight: launch, k: launch + left + 1, left, home: S.thing.home, count: S.mode === 'countSeq' ? launch + 1 : undefined,
      topic: S.topic, promptKey: S.pk, params: S.params, rule: S.rule, mode: S.mode || 'match' };
    const s = I.sayRight(l, e, rng); sweep++;
    ok(tidy(s) && positive(s) && clean(s), `${l} right ${S.topic} ${JSON.stringify(S.thing)} launch ${launch}: ${s}`);
    ok(!RIGHT_ANY.test(s), `${l} right names the thing: ${s}`);
    ok(s.length <= 70 && !/pump|bơm/i.test(s), `${l} right is a short name line: ${s}`);
    if (S.mode === 'countSeq') ok(s.includes(String(launch + 1)), `${l} countSeq right names the launch's number: ${s}`);
    if (S.mode === 'countSel') ok(s.includes(String(S.thing.n)) && /starfish|con sao biển/.test(s), `${l} countSel right names the starfish: ${s}`);
    if (S.rule.kind === 'home') ok(s.includes(I.name(l, 'homeAt', S.thing.home)), `${l} home line names the home: ${s}`);
    // next (before this flight, when it is not the first) and the stamp line of this thing
    if (launch > 0) {
      const nx = I.sayNext(l, { flight: launch, left, topic: S.topic, promptKey: S.pk, params: S.params, rule: S.rule, mode: S.mode || 'match' }, rng); sweep++;
      ok(tidy(nx) && positive(nx) && clean(nx) && !NEXT_ANY.test(nx), `${l} next ${S.topic} launch ${launch}: ${nx}`);
      if (S.mode === 'countSeq') ok(nx.includes(String(launch + 1)), `${l} next countSeq says ${launch + 1}: ${nx}`);
      ok(nx.length <= 60, `${l} next is short: ${nx}`);
    }
    const pn = I.sayStamp(l, Object.assign({ slot: launch }, e), rng); sweep++;
    ok(tidy(pn) && positive(pn) && clean(pn) && !/^(A new stamp!|Stamp! On the map!|Look, a stamp!|Thêm một con dấu!|Đóng dấu lên bản đồ!|Nhìn kìa, một con dấu!)$/.test(pn), `${l} stamp ${S.topic}: ${pn}`);
  }
  for (const streak of [1, 2, 4]) {
    const e = { id: 'm2', thing: S.thing, got: { nameKind: S.thing.nameKind, nameValue: S.thing.nameValue }, want: { rule: S.rule }, streak, x: 1, y: 1,
      flight: S.launch, topic: S.topic, promptKey: S.pk, params: S.params, mode: S.mode || 'match' };
    const s = I.sayWrong(l, e, rng); sweep++;
    ok(tidy(s) && positive(s) && clean(s), `${l} wrong ${S.topic} ${JSON.stringify(S.thing)}: ${s}`);
    ok(/[.!?] \p{Lu}/u.test(s), `${l} wrong names it, then the goal: ${s}`);
    if (S.mode === 'countSeq') ok(s.includes(String(S.thing.n)) && s.includes(String(S.launch + 1)), `${l} countSeq wrong names both numbers: ${s}`);
    const h = I.sayWrongHint(l, e, rng);
    ok(tidy(h) && positive(h) && clean(h), `${l} wrongHint ${S.topic}: ${h}`);
    const s2 = I.sayWrong(l, { got: e.got, want: S.rule, streak, mode: S.mode, launch: S.launch }, rng);
    ok(tidy(s2) && positive(s2) && clean(s2), `${l} wrong from got only ${S.topic}: ${s2}`);
  }
}
eq(I.sayWrong('en', { thing: { kind: 'obj', obj: 'shell', color: 'green' }, promptKey: 'p.colors', params: { color: 'yellow' } }, r0), 'That’s a green shell. Find a yellow one!', 'rule from promptKey');
ok(tidy(I.sayRight('en', {})) && tidy(I.sayWrong('vi', {})) && tidy(I.sayWrongHint('en', {})) && tidy(I.sayNext('vi', {})) && tidy(I.sayStamp('vi', {})), 'empty events still say something kind');
ok(tidy(I.sayRight('en', null)) && tidy(I.sayWrong('en', undefined)) && tidy(I.sayNext('en', null)) && tidy(I.sayStamp('en', null)), 'null events never throw');
for (const l of I.langs) for (let n = 1; n <= 12; n++) {
  ok(tidy(I.sayCountUp(l, n, 'starfish')) && tidy(I.sayCountUp(l, Math.min(n, 4), 'stamps')) && tidy(I.sayFinale(l, Math.min(n, 4), r5)), `${l} count up / finale ${n}`);
}
console.log(`   (${sweep} right / next / stamp / wrong lines rendered)`);

section('the other game lines');
for (const l of I.langs) for (const rng of RNGS) {
  for (const k of ['rise', 'wipe', 'poke', 'surprise.toucan', 'toucan.tap', 'surprise.gibbon', 'gibbon.tap', 'surprise.fireflies',
    'fireflies.tap', 'weather.0', 'weather.1', 'weather.2', 'weather.3', 'hint', 'idle', 'praise', 'great', 'party', 'liftoff', 'twang',
    'dock', 'stamp.any', 'finale', 'treasure', 'loop', 'sling.hint', 'sling.plop', 'bounce', 'home', 'flag'])
    ok(tidy(I.t(l, k, null, rng)) && clean(I.t(l, k, null, rng)) && positive(I.t(l, k, null, rng)), `${l} ${k}: ${I.t(l, k, null, rng)}`);
}
eq(I.t('en', 'weather.0', null, r0), 'What a sunny day!', 'weather.0 (DESIGN §6)'); eq(I.t('en', 'weather.1', null, r0), 'Whoosh, it’s windy!', 'weather.1');
eq(I.t('en', 'weather.2', null, r0), 'Pitter-patter, rain!', 'weather.2'); eq(I.t('en', 'weather.3', null, r0), 'Look, a rainbow!', 'weather.3');
for (const rng of RNGS) ok(/nắng/.test(I.t('vi', 'weather.0', null, rng)) && /gió/.test(I.t('vi', 'weather.1', null, rng)) && /mưa/.test(I.t('vi', 'weather.2', null, rng)) && /cầu vồng/.test(I.t('vi', 'weather.3', null, rng)), 'vi weather lines name the weather');
for (const rng of RNGS) ok(/parrot/.test(I.t('en', 'surprise.toucan', null, rng)) && /vẹt/.test(I.t('vi', 'surprise.toucan', null, rng)), 'parrot surprise named in every wording');
for (const rng of RNGS) ok(/dolphin/.test(I.t('en', 'surprise.gibbon', null, rng)) && /cá heo/.test(I.t('vi', 'surprise.gibbon', null, rng)), 'dolphin surprise named in every wording');
for (const rng of RNGS) ok(/fish/.test(I.t('en', 'surprise.fireflies', null, rng)) && /cá nhỏ/.test(I.t('vi', 'surprise.fireflies', null, rng)), 'fish named in every wording');
for (const rng of RNGS) ok(/heart|trái tim/.test(I.t('en', 'fireflies.tap', null, rng) + I.t('vi', 'fireflies.tap', null, rng)), 'fish tap → a heart');
eq(I.t('en', 'toucan.tap', null, r0), 'Hello! Squawk!', 'parrot tap (DESIGN §6)');
eq(I.t('en', 'gibbon.tap', null, r0), 'Eee-eee! A flip!', 'dolphin tap (DESIGN §6)');
eq(I.t('en', 'talk.count'), 'How many starfish?', 'talk count'); eq(I.t('vi', 'talk.count'), 'Có mấy con sao biển nào?', 'vi talk count');

section('talk');
const TALKS = [['talk.color', {}], ['talk.colors', {}], ['talk.colorsWhich', { color: 'red' }], ['talk.shape', { shape: 'triangle' }],
  ['talk.shapes', { shape: 'triangle' }], ['talk.count', {}], ['talk.home', { animal: 'penguin' }], ['talk.animals', { animal: 'fishbowl' }],
  ['talk.who', {}], ['talk.size', { size: 'big' }], ['talk.letters', { letter: 'B' }], ['talk.lower', { letter: 'B' }],
  ['talk.lower', { letter: 'B', small: 'b' }], ['talk.initial', { letter: 'C', nameKind: 'animal', nameValue: 'cow' }],
  ['talk.initial', { letter: 'K', nameKind: 'obj', nameValue: 'kite' }], ['talk.initial', { letter: 'Ô', nameKind: 'obj', nameValue: 'umbrella' }], ['talk.add', { a: 2, b: 3 }], ['talk.sub', { a: 7, b: 2 }],
  ['talk.oddeven', { parity: 'odd' }]];
for (const [k, p] of TALKS) for (const l of I.langs) { const s = I.t(l, k, p); ok(tidy(s) && s !== k && clean(s), `${l} ${k}: ${s}`); }
eq(I.t('en', 'talk.home', { animal: 'penguin' }), 'Where does the penguin live?', 'talk home');
eq(I.t('vi', 'talk.home', { animal: 'penguin' }), 'Chim cánh cụt sống ở đâu nhỉ?', 'vi talk home');
eq(I.t('en', 'talk.who'), 'Who is this?', 'talk who');
eq(I.t('en', 'talk.initial', { letter: 'C', nameKind: 'animal', nameValue: 'cow' }), 'Which letter does cow start with?', 'talk initial never says the letter');
eq(I.t('vi', 'talk.initial', { letter: 'X', nameKind: 'obj', nameValue: 'pail' }), 'Xô bắt đầu bằng chữ gì nhỉ?', 'vi talk initial with an obj');
eq(I.t('en', 'talk.initial', { letter: 'K', nameKind: 'obj', nameValue: 'kite' }), 'Which letter does kite start with?', 'en talk initial kite');
eq(I.talkWrong('en', { id: 'h', thing: { kind: 'home', home: 'ice' } }, { show: { kind: 'animal', animal: 'penguin' } }), 'The penguin lives on the ice! Good try!', 'talkWrong home');
eq(I.talkWrong('vi', { id: 'h', thing: { kind: 'home', home: 'ice' } }, { show: { kind: 'animal', animal: 'penguin' } }), 'Chim cánh cụt sống ở xứ băng đó! Bé cố gắng lắm!', 'vi talkWrong home');
eq(I.talkWrong('en', { id: 'n', thing: { kind: 'number', n: 4 } }, { topic: 'count' }), 'There are 4 starfish! Good try!', 'talkWrong starfish');
eq(I.talkWrong('vi', { id: 'n', thing: { kind: 'number', n: 4 } }, { topic: 'count' }), 'Có 4 con sao biển đó! Bé cố gắng lắm!', 'vi talkWrong starfish');
eq(I.talkWrong('en', { id: 'n', thing: { kind: 'number', n: 1 } }, { topic: 'count' }), 'There is 1 starfish! Good try!', 'talkWrong one starfish');
eq(I.talkWrong('vi', 'obj', 'kite'), 'Là con diều đó! Bé cố gắng lắm!', 'vi talkWrong kite');
eq(I.talkWrong('en', 'obj', 'umbrella'), 'It is an umbrella! Good try!', 'en talkWrong an umbrella');
eq(I.talkWrong('en', 'color', 'blue'), 'It is blue! Good try!', 'talkWrong colour');
for (const l of I.langs) {
  for (const c of COLORS) ok(tidy(I.talkWrong(l, 'color', c)), `${l} talkWrong ${c}`);
  for (const s of SHAPES) ok(tidy(I.talkWrong(l, 'shape', s)), `${l} talkWrong ${s}`);
  for (const a of ANIMALS) ok(tidy(I.talkWrong(l, 'animal', a)), `${l} talkWrong ${a}`);
  for (const o of OBJS) ok(tidy(I.talkWrong(l, 'obj', o)), `${l} talkWrong obj ${o}: ${I.talkWrong(l, 'obj', o)}`);
  for (const h of HOMES) for (const a of ANIMALS) ok(tidy(I.talkWrong(l, { id: 'x', thing: { kind: 'home', home: h } }, { show: { kind: 'animal', animal: a } })), `${l} talkWrong home ${h} ${a}`);
  for (let n = 0; n <= 12; n++) ok(tidy(I.talkWrong(l, 'number', n, { topic: 'count' })), `${l} talkWrong n ${n}`);
  for (const x of ['B', 'b']) ok(tidy(I.talkWrong(l, 'letter', x)), `${l} talkWrong letter ${x}`);
  for (const sz of [{ kind: 'size', big: true }, { kind: 'size', big: false }]) ok(tidy(I.talkWrong(l, { id: 's', thing: sz })), `${l} talkWrong size`);
}

// ------------------------------------------------------------------ content.js (rocket launches) when it exists
// content.js is rewritten in parallel by the mechanics engineer: only the lagoon version (rounds with `flights` AND
// CR.OBJS = ball pail shell kite umbrella) is checked; the copied jungle version (flower / mushroom / drum) or a content.js that
// does not load is skipped with a note — never edited from here.
let contentSB = null, contentNote = 'content.js not there';
if (fs.existsSync(path.join(JS, 'content.js'))) {
  try {
    const csrc = fs.readFileSync(path.join(JS, 'content.js'), 'utf8');
    if (/launches|flights/.test(csrc)) {
      const sbc = makeSandbox(); sbc.CR = {};
      load(sbc, ['rng.js', 'i18n.js', 'content.js'].filter(f => fs.existsSync(path.join(JS, f))));
      if (!(sbc.CR.Content && sbc.CR.Content.makeRound)) contentNote = 'content.js has no Content.makeRound yet — skipped';
      else if (JSON.stringify(sbc.CR.OBJS) !== JSON.stringify(OBJS)) contentNote = 'content.js is still the jungle version (OBJS ' + JSON.stringify(sbc.CR.OBJS) + ') — content checks skipped (being rewritten in parallel)';
      else { contentSB = sbc; contentNote = 'lagoon content.js loaded'; }
    } else contentNote = 'content.js has no launches / flights yet — content checks skipped';
  } catch (e) { contentNote = 'content.js does not load yet (' + e.message + ') — content checks skipped'; }
}
console.log(`   (${contentNote})`);
if (contentSB) {
  section('content.js: every promptKey / Talk key / island it produces');
  const CF = contentSB.CR, C = CF.Content;
  for (const a of Object.keys(CF.ANIMALS || {})) ok(I.ANIMALS.includes(a), `content animal ${a} has names`);
  for (const o of CF.OBJS || []) ok(I.OBJS.includes(o), `content obj ${o} has names`);
  for (const c of CF.COLORS || []) ok(I.COLORS.includes(c), `content colour ${c} has names`);
  const AGE_TOPICS = CF.AGE_TOPICS || {};
  let rounds = 0;
  for (const age of [3, 4, 5, 6, 7]) for (const topic of (AGE_TOPICS[age] || [])) for (const lang of I.langs) for (let ri = 0; ri < 4; ri++) {
    let round;
    try {
      const rng = CF.RNG ? new CF.RNG(age * 1000 + ri * 7 + topic.length) : { next: Math.random };
      round = C.makeRound(topic, { age, lang, rng, roundIndex: ri, level: TOPICS.indexOf(topic) % 4 });
    } catch (e) { console.log(`WARN  makeRound ${topic} age ${age} ${lang} round ${ri} threw (content.js, not i18n): ${e.message}`); continue; }
    const flights = round && (Array.isArray(round.flights) ? round.flights : round.launches);
    if (!Array.isArray(flights)) continue;
    rounds++;
    const ask = I.ask(lang, round.promptKey, round.params, { first: ri === 0 });
    ok(tidy(ask) && clean(ask) && !P_ANY.test(ask), `${lang} age ${age} ${topic}: ask ${round.promptKey} ${JSON.stringify(round.params)} → ${ask}`);
    if (round.surprise) ok(I.has(lang, 'surprise.' + round.surprise) && I.has(lang, round.surprise + '.tap'), `${lang} surprise ${round.surprise} has lines`);
    const ctx = { topic, promptKey: round.promptKey, params: round.params, rule: round.rule, mode: round.mode };
    flights.forEach((isles, j) => {
      if (j > 0) { const nx = I.sayNext(lang, Object.assign({ flight: j, left: round.k - j - 1 }, ctx)); ok(tidy(nx) && clean(nx) && !NEXT_ANY.test(nx), `${lang} age ${age} ${topic} next ${j}: ${nx}`); }
      for (const mt of isles) {
        const base = Object.assign({ id: mt.id, thing: mt.thing, flight: j, k: round.k }, ctx);
        if (mt.target) {
          const s = I.sayRight(lang, Object.assign({ left: round.k - j - 1, home: mt.thing.home, count: round.mode === 'countSeq' ? j + 1 : undefined }, base));
          ok(tidy(s) && positive(s) && clean(s) && !RIGHT_ANY.test(s), `${lang} age ${age} ${topic} right: ${s}`);
          const pn = I.sayStamp(lang, base);
          ok(tidy(pn) && clean(pn), `${lang} age ${age} ${topic} stamp: ${pn}`);
        } else {
          const s = I.sayWrong(lang, Object.assign({ want: { rule: round.rule }, got: { nameKind: mt.thing.nameKind, nameValue: mt.thing.nameValue }, streak: 1 }, base));
          ok(tidy(s) && positive(s) && clean(s) && !/^(Let’s look again!|Mình tìm lại nhé!)$/.test(s), `${lang} age ${age} ${topic} wrong: ${s}`);
        }
        ok(I.sayName(lang, mt.thing).length > 0, `${lang} island thing named: ${JSON.stringify(mt.thing)}`);
        if (mt.thing && mt.thing.kind === 'obj') ok(I.OBJS.includes(mt.thing.obj), `${lang} obj thing uses the field "obj" with a known id: ${JSON.stringify(mt.thing)}`);
      }
    });
    if (C.makeTalk && ri === 0) {
      try {
        const talk = C.makeTalk(topic, { age, lang, rng: CF.RNG ? new CF.RNG(age * 31 + topic.length) : { next: () => 0.3 } });
        if (talk) {
          const q = I.t(lang, talk.promptKey, talk.params);
          ok(tidy(q) && q !== talk.promptKey && clean(q), `${lang} talk ${talk.promptKey} ${JSON.stringify(talk.params)} → ${q}`);
          for (const c of talk.choices || []) {
            ok(I.choiceWords(lang, c).length > 0, `${lang} talk choice words ${JSON.stringify(c.thing)}`);
            ok(tidy(I.talkWrong(lang, c, talk)), `${lang} talkWrong ${JSON.stringify(c.thing)}: ${I.talkWrong(lang, c, talk)}`);
          }
        }
      } catch (e) { console.log(`WARN  makeTalk ${topic}: ${e.message} (content.js, not i18n)`); }
    }
  }
  console.log(`   (${rounds} content rounds rendered)`);
}

section('speech text: letters, maths, pauses, caps, "Coco" → "Cô Cô" in Vietnamese');
eq(I.speech('en', 'That’s letter D.'), 'That’s letter dee.', 'en letter names');
eq(I.speech('en', 'A duck! D is for duck!'), 'A duck! dee is for duck!', 'en "D is for"');
eq(I.speech('en', 'Fly to the one that starts with C!'), 'Fly to the one that starts with see!', 'en starts with');
eq(I.speech('en', 'Fly to big A or small a!'), 'Fly to big ay or small ay!', 'en big/small letters');
eq(I.speech('en', 'Let’s fly! Lots of colours… but look at the shape! Fly to the RED one!'), 'Let’s fly! Lots of colours, but look at the shape! Fly to the red one!', '… → comma pause, caps → lower');
eq(I.speech('en', 'Next: letter B!'), 'Next: letter bee!', 'en next letter');
eq(I.speech('en', 'The sun is high — it’s noon!'), 'The sun is high, it’s noon!', 'dash → comma pause');
eq(I.speech('en', '2 + 4 makes 6!'), '2 plus 4 makes 6!', 'en plus');
eq(I.speech('vi', '7 − 2 bằng 5!'), '7 trừ 2 bằng 5!', 'vi minus');
eq(I.speech('vi', 'Bé ơi, bay đến chữ B nhé!'), 'Bé ơi, bay đến chữ bờ nhé!', 'vi phonics');
eq(I.speech('vi', 'Bé ơi, bay đến chữ D nhé!'), 'Bé ơi, bay đến chữ dờ nhé!', 'vi phonics D (diều)'); eq(I.speech('vi', 'Chữ X, xô.'), 'Chữ xờ, xô.', 'vi phonics X (xô)');
eq(I.speech('vi', 'Ô bắt đầu bằng chữ Ô!'), 'Ô bắt đầu bằng chữ ô!', 'vi phonics Ô (ô)'); eq(I.speech('vi', 'Chữ V, vỏ sò.'), 'Chữ vờ, vỏ sò.', 'vi phonics V (vỏ sò)');
eq(I.speech('vi', 'Chữ m thường!'), 'Chữ mờ thường!', 'vi small letter');
eq(I.speech('vi', 'Bé ơi, kéo Coco ra sau rồi thả tay nhé! Bay đến thứ màu ĐỎ nào!'), 'Bé ơi, kéo Cô Cô ra sau rồi thả tay nhé! Bay đến thứ màu đỏ nào!', 'vi caps → lower, Coco → Cô Cô');
eq(I.speech('en', 'Fly to 1, then 2, then 3!'), 'Fly to 1, then 2, then 3!', 'countSeq digits read as is');
eq(I.speech('en', 'Hi! I am Coco.'), 'Hi! I am Coco.', 'en "Coco" as written');
eq(I.speech('en', 'Coco’s voice'), 'Coco’s voice', 'en "Coco’s" as written');
eq(I.speech('vi', 'Mình là rùa Coco. Coco giúp bé nhé!'), 'Mình là rùa Cô Cô. Cô Cô giúp bé nhé!', 'vi "Coco" → "Cô Cô" (TTS)');
eq(I.speech('vi', 'Tên Lửa Dừa Của Rùa Coco'), 'Tên Lửa Dừa Của Rùa Cô Cô', 'vi title spoken "Rùa Cô Cô"');
eq(I.speech('vi', 'Cocoa Coconut'), 'Cocoa Coconut', 'vi: only the whole word Coco is rewritten');
eq(I.speech('en', 'Coco is listening…'), 'Coco is listening.', 'final ellipsis → full stop');
eq(I.speech('en', 'Pull me back… and let go!'), 'Pull me back, and let go!', 'sling hint pause');
eq(I.speech('vi', 'Kéo Coco ra sau… rồi thả tay nhé!'), 'Kéo Cô Cô ra sau, rồi thả tay nhé!', 'vi sling hint spoken');
eq(I.speech('en', 'Three, two, one, go!'), 'Three, two, one, go!', 'lift-off line read as is');
eq(I.speech('vi', 'Sẵn sàng… bay nào!'), 'Sẵn sàng, bay nào!', 'vi lift-off pause');
eq(V.spoken('vi', 'Chào bé! Mình là rùa Coco.'), 'Chào bé! Mình là rùa Cô Cô.', 'Voice.spoken uses I18N.speech (Cô Cô)');
eq(V.spoken('en', 'Hi! I am Coco.'), 'Hi! I am Coco.', 'Voice.spoken en keeps Coco');
eq(V.spoken('en', 'Fly to letter B!'), 'Fly to letter bee!', 'Voice.spoken letter names');
for (const l of I.langs) for (const k of I.keys(l)) {
  const s = I.speech(l, I.t(l, k, SAMPLE, r0));
  ok(!/…|[+−]/.test(s) && !/,\s*[!?.]/.test(s), `${l} ${k} speech text clean: ${s}`);
}

section('input: press + drag pointer layer — (x, y, ev) in logical px, ONE finger, extra fingers ignored');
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
  sb4.CR = {};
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
    'a swipe: down, moves, up — numbers in logical px + the raw event');
  ok(calls.every(c => c.length === 1 || (typeof c[1] === 'number' && typeof c[2] === 'number')), 'callbacks get (x, y) NUMBERS — never a point object');
  const insrc = fs.readFileSync(path.join(JS, 'input.js'), 'utf8');
  ok(/CALLBACK SIGNATURE/.test(insrc) && /down\(x, y, ev\)\s+move\(x, y, ev\)\s+up\(x, y, ev\)\s+cancel\(\)/.test(insrc), 'input.js documents the callback signature at the top');
  ok(/default off/.test(insrc), 'input.js documents rapidTaps as default off (a second finger must not end a pull)');
  ok(/slingshot/.test(insrc) && !/Bobo|isle\b/.test(insrc), 'input.js header describes the slingshot drag (no Bobo / isle wording)');
  // the default (no rapidTaps option): a second finger never taps a second island
  { const nc = new El('canvas'), ncalls = [];
    IN.attach(nc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down: (x) => ncalls.push('down' + x), up: (x) => ncalls.push('up' + x), cancel: () => ncalls.push('cancel') });
    nc.emit('pointerdown', pe(1, 10, 10, { target: nc })); nc.emit('pointerdown', pe(2, 90, 90, { target: nc, isPrimary: false }));
    nc.emit('pointerup', pe(2, 90, 90, { target: nc, isPrimary: false })); nc.emit('pointerup', pe(1, 10, 10, { target: nc }));
    eq(ncalls.join(','), 'down10,up10', 'default: a resting second finger is ignored'); }
  // a long swipe across the screen: every move arrives, in order, even far outside the canvas (pointer capture keeps the events on the canvas)
  calls.length = 0;
  canvas.emit('pointerdown', pe(50, 300, 600));
  for (let k = 1; k <= 60; k++) canvas.emit('pointermove', pe(50, 300 + k * 10, 600 - k * 12));
  canvas.emit('pointerup', pe(50, 900, -120));
  eq(calls.length, 62, 'a long swipe delivers down + 60 moves + up');
  ok(calls.slice(1, 61).every((c, k) => c[0] === 'move' && c[1] === (300 + (k + 1) * 10) / 2), 'moves arrive in order with the right x');
  eq(JSON.stringify(calls[61]), JSON.stringify(['up', 450, -60, 'object']), 'release point outside the canvas reaches up()');
  calls.length = 0;
  calls.length = 0;
  // a second finger during a swipe is ignored; the swipe continues and ends normally
  canvas.emit('pointerdown', pe(10, 20, 20));
  const extra = pe(11, 400, 400, { isPrimary: false });
  canvas.emit('pointerdown', extra);
  ok(extra.prevented, 'the extra finger is swallowed (no browser gesture)');
  canvas.emit('pointermove', pe(11, 420, 400, { isPrimary: false }));
  canvas.emit('pointermove', pe(10, 40, 30));
  canvas.emit('pointerup', pe(11, 420, 400, { isPrimary: false }));
  canvas.emit('pointerup', pe(10, 44, 30));
  eq(JSON.stringify(calls), JSON.stringify([['down', 10, 10, 'object'], ['move', 20, 15, 'object'], ['up', 22, 15, 'object']]),
    'extra finger ignored: no down/move/up for it, the first swipe is untouched');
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
  // eager tapping: 12 quick taps on the same spot (a double-tap pattern) → 12 separate down/up pairs, nothing merged or swallowed
  for (let i = 0; i < 12; i++) { const d = pe(100 + i, 300, 300); canvas.emit('pointerdown', d); ok(d.prevented, 'every quick tap is preventDefault-ed (no double-tap zoom)'); canvas.emit('pointerup', pe(100 + i, 300, 300)); }
  eq(calls.filter(c => c[0] === 'down').length + '/' + calls.filter(c => c[0] === 'up').length, '12/12', 'eager tapping: 12 taps → 12 downs + 12 ups');
  calls.length = 0;
  // rapidTaps (kept harmless for sister games; this game never passes it): a second finger while the first is down = up of the first + a new tap
  const rt = new El('canvas'), rtc = []; let rapidOn = true;
  IN.attach(rt, { toLogical: (cx, cy) => ({ x: cx, y: cy }), rapidTaps: () => rapidOn, down: (x) => rtc.push('down' + x),
    move: (x) => rtc.push('move' + x), up: (x) => rtc.push('up' + x), cancel: () => rtc.push('cancel') });
  rt.emit('pointerdown', pe(1, 10, 10, { target: rt }));
  rt.emit('pointermove', pe(1, 12, 10, { target: rt }));
  rt.emit('pointerdown', pe(2, 50, 50, { target: rt, isPrimary: false }));
  rt.emit('pointerup', pe(1, 12, 10, { target: rt }));
  rt.emit('pointerup', pe(2, 50, 50, { target: rt, isPrimary: false }));
  eq(rtc.join(','), 'down10,move12,up12,down50,up50', 'rapidTaps: two-finger drumming → every finger is a tap (the first ends with up)');
  rtc.length = 0; rapidOn = false;
  rt.emit('pointerdown', pe(3, 10, 10, { target: rt })); rt.emit('pointerdown', pe(4, 60, 60, { target: rt, isPrimary: false }));
  rt.emit('pointerup', pe(4, 60, 60, { target: rt, isPrimary: false })); rt.emit('pointerup', pe(3, 10, 10, { target: rt }));
  eq(rtc.join(','), 'down10,up10', 'rapidTaps off (this game): the extra finger is ignored');
  rtc.length = 0; rapidOn = true;
  rt.emit('pointerdown', pe(5, 10, 10, { target: rt })); rt.emit('pointerdown', pe(6, 10, 10, { target: rt, pointerType: 'mouse' }));
  ok(rtc[0] === 'down10' && rtc.indexOf('cancel') > 0, 'rapidTaps: a mouse press still replaces a stuck touch with cancel');
  rt.emit('pointerup', pe(6, 10, 10, { target: rt, pointerType: 'mouse' }));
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
  eq(IN.IGNORE, 'button, .screen, #hud, .no-game-input', 'IGNORE selector');
  canvas.emit('pointerdown', pe(6, 10, 10, { pointerType: 'mouse', button: 2 }));
  eq(calls.length, 0, 'right mouse button ignored');
  canvas.emit('pointerdown', pe(9, 10, 10, { pointerType: 'mouse' }));
  canvas.emit('pointermove', pe(9, 20, 10, { pointerType: 'mouse' }));
  canvas.emit('pointerup', pe(9, 20, 10, { pointerType: 'mouse' }));
  eq(calls.map(c => c[0]).join(','), 'down,move,up', 'mouse swipe works');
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
  sb7.CR = {};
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
  eq(fm, 120, 'every pointermove reaches move() synchronously');
  fc.emit('pointerup', pe(1, 0, 0));

  // ---- the slingshot pull (DESIGN §5.2): grab, drag back over the HUD / off the canvas, let go — every point in order
  { const sc = new El('canvas'), sl = [];
    const hs = IN.attach(sc, { toLogical: (cx, cy) => ({ x: cx * 2, y: cy * 2 }), down: (x, y, ev) => sl.push(['down', x, y, typeof ev]),
      move: (x, y, ev) => sl.push(['move', x, y, typeof ev]), up: (x, y, ev) => sl.push(['up', x, y, typeof ev]), cancel: () => sl.push(['cancel']) });
    const ps = (id, x, y, extra) => pe(id, x, y, Object.assign({ target: sc }, extra || {}));
    sc.emit('pointerdown', ps(70, 100, 300));                                    // grab the rocket
    for (let k = 1; k <= 30; k++) sc.emit('pointermove', ps(70, 100 - k * 2, 300 + k * 2));   // pull back-down-left
    sc.emit('pointermove', ps(70, 40, 360));                                     // same point again (iOS repeats): skipped
    sc.emit('pointermove', ps(70, 40, 360, { target: hud }));                    // over the HUD: still the pull (capture)
    sc.emit('pointerup', ps(70, 38, 362, { target: hud }));                      // let go over the HUD
    eq(sl.length, 32, 'a pull: down + 30 moves + up (repeated points skipped, HUD under the finger never matters)');
    eq(JSON.stringify(sl[0]), JSON.stringify(['down', 200, 600, 'object']), 'pull: down in logical px');
    ok(sl.slice(1, 31).every((c, k) => c[0] === 'move' && c[1] === (100 - (k + 1) * 2) * 2 && c[2] === (300 + (k + 1) * 2) * 2), 'pull: every move in order, logical px');
    eq(JSON.stringify(sl[31]), JSON.stringify(['up', 76, 724, 'object']), 'pull: the release point reaches up()');
    sl.length = 0;
    // a system gesture mid-pull (Control Centre swipe): cancel, never up → the world springs the rocket back (no launch)
    sc.emit('pointerdown', ps(71, 100, 300)); sc.emit('pointermove', ps(71, 80, 320)); sc.emit('pointercancel', ps(71, 80, 320));
    sc.emit('pointermove', ps(71, 60, 340)); sc.emit('pointerup', ps(71, 60, 340));
    eq(sl.map(c => c[0]).join(','), 'down,move,cancel', 'pointercancel mid-pull → cancel(), no up, later moves dropped');
    sl.length = 0;
    // lost capture mid-pull (the canvas was re-parented / hidden): cancel
    sc.emit('pointerdown', ps(72, 100, 300)); sc.emit('pointermove', ps(72, 90, 310)); sc.emit('lostpointercapture', ps(72, 90, 310));
    eq(sl.map(c => c[0]).join(','), 'down,move,cancel', 'lost pointer capture mid-pull → cancel()');
    sl.length = 0;
    // rotation / resize mid-pull: main calls detach.cancel()
    sc.emit('pointerdown', ps(73, 100, 300)); sc.emit('pointermove', ps(73, 90, 310)); hs.cancel(); sc.emit('pointerup', ps(73, 90, 310));
    eq(sl.map(c => c[0]).join(','), 'down,move,cancel', 'detach.cancel() mid-pull (rotation) → cancel(), the late up is dropped');
    sl.length = 0;
    // a second hand lands mid-pull: ignored, the pull goes on and releases normally
    sc.emit('pointerdown', ps(74, 100, 300)); sc.emit('pointerdown', ps(75, 300, 100, { isPrimary: false }));
    sc.emit('pointermove', ps(75, 310, 100, { isPrimary: false })); sc.emit('pointermove', ps(74, 80, 320));
    sc.emit('pointerup', ps(75, 310, 100, { isPrimary: false })); sc.emit('pointerup', ps(74, 70, 330));
    eq(sl.map(c => c[0] + (c[1] != null ? c[1] : '')).join(','), 'down200,move160,up140', 'a second finger mid-pull is ignored (no extra down/up, no early release)');
    sl.length = 0;
    // a tap on the rocket (no move): down + up at the same point (the world turns it into slingHint)
    sc.emit('pointerdown', ps(76, 100, 300)); sc.emit('pointerup', ps(76, 100, 300));
    eq(sl.map(c => c[0]).join(','), 'down,up', 'a tap: down + up, no move');
    sl.length = 0;
    // mouse: the button was released outside the window (mouseup lost) → the next move without buttons ends the pull with up()
    sc.emit('pointerdown', ps(77, 100, 300, { pointerType: 'mouse', buttons: 1 })); sc.emit('pointermove', ps(77, 90, 310, { pointerType: 'mouse', buttons: 1 }));
    sc.emit('pointermove', ps(77, 80, 320, { pointerType: 'mouse', buttons: 0 }));
    sc.emit('pointerup', ps(77, 80, 320, { pointerType: 'mouse' }));
    eq(sl.map(c => c[0]).join(','), 'down,move,up', 'mouse: a move with no button pressed ends the pull with up() (once)');
    ok(!hs.isActive(), 'nothing active after the lost mouseup');
  }

  // touch fallback (no PointerEvent): extra finger ignored; swallowed touchend recovers
  const sb5 = makeSandbox({ addEventListener() {}, removeEventListener() {} });
  sb5.CR = {};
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
  { const tm = (id, x, y) => ({ target: tc, cancelable: true, preventDefault() {}, touches: [{ identifier: id, clientX: x, clientY: y }], changedTouches: [{ identifier: id, clientX: x, clientY: y }] });
    tc.emit('touchstart', tm(9, 50, 50)); tc.emit('touchmove', tm(9, 40, 60)); tc.emit('touchmove', tm(9, 40, 60)); tc.emit('touchmove', tm(9, 30, 70));
    tc.emit('touchcancel', tm(9, 30, 70)); tc.emit('touchend', tm(9, 30, 70));
    eq(JSON.stringify(tcalls), JSON.stringify([['down', 50, 50], ['move', 40, 60], ['move', 30, 70], ['cancel']]), 'touch fallback: pull moves (repeat skipped), touchcancel → cancel'); }
  tcalls.length = 0;
  tcalls.length = 0;
  tc.emit('touchstart', te([3], [3]));
  tc.emit('touchstart', te([4], [4]));           // touch 3 is not in e.touches any more: its touchend was swallowed
  eq(JSON.stringify(tcalls), JSON.stringify([['down', 30, 30], ['cancel'], ['down', 40, 40]]), 'touch fallback: swallowed touchend recovers');
  const tEnd = te([], [4]); tc.emit('touchend', tEnd);
  ok(tEnd.prevented, 'touch fallback: touchend preventDefault (no ghost click)');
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
  sb6.CR = {};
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
ok(sb.CR.debug.voiceLog.some(e => e.text === 'Hello there'), 'mirrored into CR.debug.voiceLog');
V.stop(); V.setEnabled(false); V.setEnabled(true); V.setLang('vi');
ok(!V.isSpeaking(), 'not speaking');
asyncTests.push(p.then(r => ok(r && r.spoken === false, 'say resolves spoken:false')));
asyncTests.push(V.listen({ lang: 'en', choices: colEn }).then(r => {
  ok(r && r.id === null && r.reason === 'unsupported', 'listen resolves unsupported');
}));
ok(typeof CR.Input.attach === 'function' && typeof CR.Input.kidProof === 'function' && typeof CR.Input.holdButton === 'function',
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
  sbx.CR = {};
  env.CR = load(sbx, ['i18n.js', 'voice.js']);
  env.V = env.CR.Voice;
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
  eq(V2.voiceName('vi'), 'Linh', 'vi picks Linh (iOS built-in Vietnamese voice)');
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
  ok(Math.abs(cur.rate - 0.9) < 1e-9 && Math.abs(cur.pitch - 1.2) < 1e-9, 'Coco: rate 0.9, pitch 1.2');
  ok(V2.RATE === 0.9 && V2.PITCH === 1.2, 'Voice.RATE / PITCH exported');
  ok(V2.sayPump === undefined && V2.resetPump === undefined && V2.PUMP_RATE === undefined, 'no pump API any more');
  ok(V2.isSpeaking(), 'isSpeaking true while talking');
  ok(starts >= 1, 'onStart fired');
  // queue: one speaking + at most 2 waiting NORMAL lines (priority lines are kept, fix round 1); the oldest normal one is dropped
  const b = V2.say('one'), c = V2.say('two', { priority: true }), d = V2.say('three'), d2 = V2.say('four');
  eq((await b).reason, 'dropped', 'queue ≤ 2 normal lines: oldest non-priority line dropped');
  E.end(cur);
  eq((await a).spoken, true, 'first line resolves spoken:true on end');
  await wait(20);
  ok(ends >= 1, 'onEnd fired');
  eq(E.texts().slice(-1)[0], 'two', 'priority line kept and spoken next');
  E.end(); await wait(20);
  eq(E.texts().slice(-1)[0], 'three', 'then the next waiting line');
  E.end(); await wait(20);
  eq(E.texts().slice(-1)[0], 'four', 'then the newest line');
  E.end(); await Promise.all([c, d, d2]);
  // a flood of priority lines never drops the prompt (opts.prompt) and keeps ≤ 6 waiting
  { const cur2 = V2.say('speaking now'); await wait(20);
    const pr = V2.say('the question', { prompt: true, tag: 'prompt' }), cs = [];
    for (let i = 0; i < 8; i++) cs.push(V2.say('count ' + i, { priority: true, tag: 'count' }));
    ok(V2.queuedTags().length <= 6 && V2.queuedTags()[0] === 'prompt', 'priority flood: prompt kept, ≤ 6 waiting: ' + V2.queuedTags().join(','));
    eq(V2.dropTagged('count'), 5, 'dropTagged drops the 5 waiting count lines');
    ok(V2.queuedTags().every(t => t === 'prompt'), 'only the prompt left');
    E.end(); await wait(20); E.end(); await pr; await cur2; await Promise.all(cs); }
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
  // vi: "Coco" goes to TTS as "Cô Cô", letter names are rewritten; the speech-bubble text (onStart, log) is the display text
  let startText = null; V2.onStart = (t) => { starts++; startText = t; };
  const dv = V2.say('Mình là rùa Coco. Bé ơi, bay đến chữ B nhé!', { lang: 'vi' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Mình là rùa Cô Cô. Bé ơi, bay đến chữ bờ nhé!', 'vi utterance: "Cô Cô", "chữ bờ"');
  eq(startText, 'Mình là rùa Coco. Bé ơi, bay đến chữ B nhé!', 'onStart gets the display text (bubble shows "Coco")');
  ok(V2.log.some(e => e.text === 'Mình là rùa Coco. Bé ơi, bay đến chữ B nhé!'), 'the log keeps "Coco" (display text)');
  E.end(); await dv;
  // volume follows setVolume
  V2.setVolume(0.4);
  const vv = V2.say('quiet please'); await wait(20);
  ok(Math.abs(E.spoken[E.spoken.length - 1].volume - 0.4) < 1e-9, 'utterance volume = setVolume');
  E.end(); await vv; V2.setVolume(1);
  // sayKey
  const sk = V2.sayKey('p.animal', { animal: 'monkey' }, { lang: 'vi' });
  ok(/^(Bé ơi, bay đến con khỉ nhé!|Con khỉ ở đâu nhỉ\? Mình bay tới đó nào!|Bé tìm con khỉ rồi mình cùng bay nhé!)$/.test(sk.text), 'sayKey renders the vi line: ' + sk.text);
  await wait(20); E.end(); await sk;
  // disabled → nothing spoken but logged
  V2.setEnabled(false);
  const off = await V2.say('muted');
  eq(off.reason, 'off', 'disabled voice resolves off');
  ok(V2.log.some(e => e.text === 'muted'), 'muted lines are still logged');
  V2.setEnabled(true);
  // test speed (?speed=N > 1): log only, nothing reaches the synthesizer
  const nBefore = E.texts().length;
  V2.setSpeed(8);
  eq(V2.getSpeed(), 8, 'setSpeed / getSpeed');
  const fast = await V2.say('fast line', { interrupt: true });
  eq(fast.reason, 'speed', 'speed > 1 → say resolves "speed"');
  ok(V2.log.some(e => e.text === 'fast line'), 'speed > 1: the line is still logged (tests read CR.debug.voiceLog)');
  await wait(120);
  eq(E.texts().length, nBefore, 'speed > 1: nothing spoken');
  V2.setSpeed(1);
  const Esp = fakeSynthEnv({ extra: { location: { search: '?bot=1&speed=4&mute=1' } } });
  Esp.V.init({ lang: 'en' });
  eq(Esp.V.getSpeed(), 4, 'init() reads ?speed= from the URL');
  eq((await Esp.V.say('url speed')).reason, 'speed', '?speed=4 → log only');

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
  E3.CR.__dummy = 0;
  Date.now = () => t0 + 8000;      // 8 s later the child taps
  E3.V.unlock();
  Date.now = realNow;
  await wait(150);
  ok(E3.texts().includes('Welcome!'), 'welcome line survives a slow first tap');
  E3.end(); await welcome;

  // ---- the lift-off policy (VOICE §2.1): one short line, never cut, waits behind the name line, cuts flavour lines
  { const P = fakeSynthEnv(); const VP = P.V; VP.init({ lang: 'en' }); VP.unlock(); await wait(100);
    eq(VP.LIFTOFF_RATE, 1.05, 'LIFTOFF_RATE 1.05'); eq(VP.LIFTOFF_STALE_MS, 1000, 'LIFTOFF_STALE_MS 1.0 s (playtest R3)');
    // the short name line is never cut by the lift-off — the countdown waits for it
    VP.say('A red kite!', { tag: 'right' }); await wait(20);
    const l0 = VP.sayLiftoff();
    eq(l0.text, 'Three, two, one, go!', 'sayLiftoff text (canonical)');
    await wait(150);
    eq(P.texts().slice(-1)[0], 'A red kite!', 'lift-off never cuts the right (name) line');
    eq(VP.queuedTags()[0], 'liftoff', 'it waits at the front behind the name line');
    P.end(); await wait(30);
    eq(P.texts().slice(-1)[0], 'Three, two, one, go!', 'then the countdown');
    const lu = P.spoken[P.spoken.length - 1];
    ok(Math.abs(lu.rate - 1.05) < 1e-9 && Math.abs(lu.pitch - 1.2) < 1e-9, 'lift-off at rate 1.05, Coco pitch 1.2');
    // never cut: an interrupting feedback line waits right behind it
    const fb = VP.say('Hehe! That tickles!', { tag: 'poke', interrupt: true }); await wait(120);
    eq(P.texts().slice(-1)[0], 'Three, two, one, go!', 'an interrupt never cuts the lift-off line');
    eq(VP.currentTag(), 'liftoff', 'lift-off still speaking');
    eq(VP.queuedTags().join(','), 'poke', 'the interrupting line waits behind it');
    P.end(); eq((await l0).spoken, true, 'lift-off finished'); await wait(30);
    eq(P.texts().slice(-1)[0], 'Hehe! That tickles!', 'then the interrupting line');
    P.end(); await fb;
    // it cuts an idle / hint / flavour line (moot once the rocket goes) and speaks now
    VP.say('Coco is waiting! Your turn!', { tag: 'idle' }); await wait(20);
    const l1 = VP.sayLiftoff({ lang: 'vi' }); await wait(150);
    eq(P.texts().slice(-1)[0], 'Ba, hai, một, bay!', 'lift-off cuts an idle line and speaks now (vi)');
    P.end(); await l1;
    // never cuts a wrong / count / prompt line
    for (const tag of ['wrong', 'count', 'prompt']) {
      VP.say('protected ' + tag, { tag, priority: true, prompt: tag === 'prompt' }); await wait(20);
      const lx = VP.sayLiftoff(); await wait(120);
      eq(P.texts().slice(-1)[0], 'protected ' + tag, `lift-off never cuts a ${tag} line`);
      P.end(); await wait(30); eq(P.texts().slice(-1)[0], 'Three, two, one, go!', `then the countdown after ${tag}`); P.end(); await lx;
    }
    // fix round 2 (playtest R2): at `aim` the child has answered — main passes cut ['prompt', 'wrong', 'hint']: the answered
    // question (or a moot wrong line) is cut and the countdown speaks now; a count line is still never cut
    for (const tag of ['prompt', 'wrong', 'hint']) {
      const q = VP.say('answered ' + tag, { tag, priority: true, prompt: tag === 'prompt' }); await wait(20);
      const lx = VP.sayLiftoff({ cut: ['prompt', 'wrong', 'hint'] }); await wait(150);
      eq(P.texts().slice(-1)[0], 'Three, two, one, go!', `sayLiftoff({cut}) cuts the ${tag} line and speaks now`);
      eq((await q).reason, 'interrupted', `the ${tag} line was cut`);
      P.end(); await lx; await wait(30);
    }
    { VP.say('one, two, three! three starfish!', { tag: 'count', priority: true }); await wait(20);
      const lx = VP.sayLiftoff({ cut: ['prompt', 'wrong', 'hint'] }); await wait(120);
      eq(P.texts().slice(-1)[0], 'one, two, three! three starfish!', 'sayLiftoff({cut}) never cuts a count line');
      P.end(); await wait(30); P.end(); await lx; await wait(30); }
    // a waiting prompt stays first; lift-off goes before normal lines
    VP.say('busy', { tag: 'wrong', priority: true }); await wait(20);
    const pq = VP.say('Next: red!', { prompt: true, tag: 'prompt' }), nq = VP.say('later', { tag: 'surprise' });
    const lq = VP.sayLiftoff();
    eq(VP.queuedTags().join(','), 'prompt,liftoff,surprise', 'queue order: waiting prompt, lift-off, normal lines');
    // only one lift-off waits
    const lq2 = VP.sayLiftoff({ rng: () => 0.99 });
    eq((await lq).reason, 'replaced', 'a newer lift-off replaces a waiting one');
    eq(VP.queuedTags().filter(t => t === 'liftoff').length, 1, 'one lift-off line waiting');
    VP.stop(); await pq; await nq; await lq2;
    // stale: could not start within 1.0 s → dropped
    VP.say('long protected line', { tag: 'wrong', priority: true }); await wait(20);
    const st = VP.sayLiftoff();
    const realNow2 = Date.now, t1 = realNow2(); Date.now = () => t1 + 1200;
    P.end(); await wait(30); Date.now = realNow2;
    eq((await st).reason, 'stale', 'a lift-off that could not start within 1.0 s is dropped (the rocket is about to go)');
    // stop() still ends it (pause / mute)
    const ls = VP.sayLiftoff(); await wait(20); VP.stop();
    ok(['stopped', 'interrupted'].includes((await ls).reason), 'stop() ends a lift-off line');
    // speed > 1 / voice off: logged only
    VP.setSpeed(4); const sp = await VP.sayLiftoff({ lang: 'vi' }); eq(sp.reason, 'speed', 'speed > 1: the lift-off line is logged only');
    ok(VP.log.some(e => e.text === 'Ba, hai, một, bay!'), 'lift-off line logged (vi)'); VP.setSpeed(1);
    VP.setEnabled(false); eq((await VP.sayLiftoff()).reason, 'off', 'voice off: lift-off logged only'); VP.setEnabled(true);
    // ---- the twang (the slingshot release line, VOICE §2.1): same policy, very short, stale after 0.6 s
    eq(VP.TWANG_RATE, 1.05, 'TWANG_RATE 1.05'); eq(VP.TWANG_STALE_MS, 600, 'TWANG_STALE_MS 0.6 s (shortest flight 0.9 s)');
    ok(VP.LIFTOFF_CUTS.includes('sling') && VP.LIFTOFF_CUTS.includes('home') && VP.LIFTOFF_CUTS.includes('bounce'), 'flight lines cut sling / home / bounce lines');
    { VP.say('Pull me back… and let go!', { tag: 'sling' }); await wait(20);
      const tw = VP.sayTwang(); eq(tw.text, 'Whee!', 'sayTwang text (canonical)'); await wait(150);
      eq(P.texts().slice(-1)[0], 'Whee!', 'the twang cuts the sling hint (the child let go) and speaks now');
      const tu = P.spoken[P.spoken.length - 1];
      ok(Math.abs(tu.rate - 1.05) < 1e-9 && Math.abs(tu.pitch - 1.2) < 1e-9, 'twang at rate 1.05, Coco pitch 1.2');
      eq(VP.currentTag(), 'twang', 'tag twang');
      const fb2 = VP.say('interrupt me not', { tag: 'poke', interrupt: true }); await wait(120);
      eq(P.texts().slice(-1)[0], 'Whee!', 'an interrupt never cuts the twang (noCut)');
      P.end(); eq((await tw).spoken, true, 'twang finished'); await wait(30); P.end(); await fb2; }
    { VP.say('Vút', { tag: 'right' }); await wait(20);
      const tw = VP.sayTwang({ lang: 'vi' }); await wait(120);
      eq(P.texts().slice(-1)[0], 'Vút', 'the twang never cuts the name line'); eq(VP.queuedTags()[0], 'twang', 'it waits at the front');
      P.end(); await wait(30); eq(P.texts().slice(-1)[0], 'Vút!', 'then the vi twang'); P.end(); await tw; }
    { const q = VP.say('Next: red!', { tag: 'prompt', prompt: true }); await wait(20);
      const tw = VP.sayTwang({ cut: ['prompt', 'wrong', 'hint'] }); await wait(150);
      eq(P.texts().slice(-1)[0], 'Whee!', 'sayTwang({cut}) cuts the answered prompt'); eq((await q).reason, 'interrupted', 'prompt cut');
      P.end(); await tw; await wait(30); }
    { VP.say('protected wrong', { tag: 'wrong', priority: true }); await wait(20);
      const lw = VP.sayLiftoff(); const tw = VP.sayTwang();
      eq((await lw).reason, 'replaced', 'one flight line waits: a twang replaces a waiting countdown');
      const realNow3 = Date.now, t3 = realNow3(); Date.now = () => t3 + 700;
      P.end(); await wait(30); Date.now = realNow3;
      eq((await tw).reason, 'stale', 'a twang that could not start within 0.6 s is dropped (a late "Whee!" would land on the landing)'); }
    { VP.say('long protected line', { tag: 'count', priority: true }); await wait(20);
      const tw = VP.sayTwang(); const realNow4 = Date.now, t4 = realNow4(); Date.now = () => t4 + 500;
      P.end(); await wait(30); Date.now = realNow4;
      eq(P.texts().slice(-1)[0], 'Whee!', 'a twang 0.5 s late still speaks'); P.end(); eq((await tw).spoken, true, 'twang spoken'); await wait(20); }
    VP.setSpeed(4); eq((await VP.sayTwang({ lang: 'vi' })).reason, 'speed', 'speed > 1: twang logged only');
    ok(VP.log.some(e => e.text === 'Vút!'), 'twang logged (vi)'); VP.setSpeed(1);
    // a generic noCut line behaves the same
    const nc = VP.say('never cut me', { noCut: true }); await wait(20);
    const ic = VP.say('interrupter', { interrupt: true }); await wait(120);
    eq(P.texts().slice(-1)[0], 'never cut me', 'say({noCut}) survives an interrupt');
    P.end(); await nc; await wait(30); P.end(); await ic;
  }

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
  const pr2 = V2.listen({ lang: 'en', choices: ch('en', 'animal', ['duck', 'pig', 'penguin']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(false, 'a piggy')] });
  eq((await pr2).id, 'pig', 'interim match resolves after a short wait');
  // Talk "where does it live": vi home words without diacritics
  const prH = V2.listen({ lang: 'vi', choices: ch('vi', 'home', ['farm', 'ice', 'jungle']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(true, 'o xu bang')] });
  eq((await prH).id, 'ice', 'vi "o xu bang" → ice');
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
