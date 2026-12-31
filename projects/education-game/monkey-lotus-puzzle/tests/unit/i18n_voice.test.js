#!/usr/bin/env node
// Tibu's Lotus Pond Puzzle — unit tests for i18n.js, voice.js, input.js.
// Run from projects/education-game/monkey-lotus-puzzle:   node tests/unit/i18n_voice.test.js
// Self-contained: the value lists come from docs/DESIGN.md (§E.2 content, §E.6 voice, §5.1, §6). When the jigsaw content.js exists
// (LP.Content making rounds with `pieces`), every prompt / Talk key + params it produces and every piece are checked too.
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
  return sb.LP;
}

let pass = 0, fail = 0;
const asyncTests = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; console.log('FAIL  ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(n) { console.log('-- ' + n); }
const NEG_EN = /\b(no|not|wrong|bad|fail|failed|incorrect|oh no|mistake|oops|fall|fell|crash|broke|broken|sorry|nope)\b/i;
const NEG_VI = /(^|[\s,.!?])(sai|dở|tệ|hỏng|không đúng|chưa đúng|trật|sai rồi|đổ|ngã|rơi mất|không phải|nhầm)([\s,.!?]|$)/iu;
function positive(s) { return !NEG_EN.test(s) && !NEG_VI.test(String(s).toLowerCase()); }
const r0 = () => 0, r9 = () => 0.99;
function clean(s) {
  return typeof s === 'string' && s.trim().length > 0 && s.indexOf('{') < 0 && s.indexOf('}') < 0 &&
    !/undefined|null|NaN|\[object/.test(s) && !/\s[!?.,]/.test(s) && !/^[!?.,—]/.test(s) && !/_/.test(s) && !/\s{2}/.test(s) &&
    !/màu màu/i.test(s) && !/\bthe the\b/i.test(s) && !/\bcon con\b/.test(s) && !/\ba the\b|\bthe a\b/i.test(s) &&
    !/mảnh mảnh|chiếc chiếc|quả quả/i.test(s) && !/\ba [aeiou]/i.test(s.replace(/letter a /ig, ''));
}
const placeholders = (v) => [...new Set([].concat(v).join(' ').match(/\{\w+\}/g) || [])].filter(x => x !== '{child}').sort().join(',');
const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

// ------------------------------------------------------------------ DESIGN value lists (§5.1, §6)
const ANIMALS = ['parrot', 'duck', 'elephant', 'owl', 'tiger', 'butterfly', 'bee', 'turtle'];   // DESIGN §E.2 (= content.js order)
const OBJECTS = ['lantern', 'ball', 'drum', 'boat', 'kite', 'top', 'bucket', 'umbrella'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// ------------------------------------------------------------------ load without speechSynthesis
const sb = makeSandbox();
sb.LP = { debug: { voiceLog: [] } };
let LP;
try { LP = load(sb, ['i18n.js', 'voice.js', 'input.js']); ok(true, 'scripts load'); }
catch (e) { console.log('FAIL  scripts load: ' + e.stack); process.exit(1); }
const I = LP.I18N, V = LP.Voice;
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  ok(!/\(\?<[=!]/.test(src), `${f} has no regex look-behind (SyntaxError on iOS < 16.4)`);
  ok(!/Bun\b|Dino Dig|DD\./.test(src), `${f}: no sister-game names left (Bun / Dino Dig / DD.)`);
}
eq(JSON.stringify(I.ANIMALS), JSON.stringify(ANIMALS), 'I18N.ANIMALS = DESIGN list');
eq(JSON.stringify(I.OBJECTS), JSON.stringify(OBJECTS), 'I18N.OBJECTS = DESIGN list');
eq(JSON.stringify(I.SHAPES), JSON.stringify(SHAPES), 'I18N.SHAPES = DESIGN list');
eq(JSON.stringify(I.TOPICS.slice().sort()), JSON.stringify(TOPICS.slice().sort()), 'I18N.TOPICS = the 11 topics');
for (const fn of ['t', 'ask', 'name', 'words', 'choiceWords', 'piecePhrase', 'phrase', 'sayPickup', 'sayTap', 'sayPlaced', 'sayWrong',
  'sayCount', 'sayCountRun', 'sayCountDone', 'talkWrong', 'speech', 'setChild', 'has', 'keys', 'raw', 'initialOf', 'kindValue'])
  ok(typeof I[fn] === 'function', `I18N.${fn} is a function`);

// the jigsaw content.js (written by the mechanics engineer, in parallel): loaded when it makes rounds with pieces
let contentSB = null;
if (fs.existsSync(path.join(JS, 'content.js'))) {
  try {
    const csrc = fs.readFileSync(path.join(JS, 'content.js'), 'utf8');
    if (/pieces/.test(csrc) && !/mounds:/.test(csrc)) {
      const sbc = makeSandbox(); sbc.LP = {};
      load(sbc, ['rng.js', 'i18n.js', 'content.js'].filter(f => fs.existsSync(path.join(JS, f))));
      if (sbc.LP.Content && sbc.LP.Content.makeRound) contentSB = sbc;
    }
  } catch (e) { ok(false, 'content.js load: ' + e.message); }
}
console.log(`   (${contentSB ? 'jigsaw content.js loaded' : 'jigsaw content.js not there yet — content checks skipped'})`);

// ------------------------------------------------------------------ keys
section('keys exist in both languages, with the same params');
const UI = ['title', 'logo1', 'logo2', 'subtitle', 'tagline', 'play', 'playAgain', 'home', 'paused', 'resume', 'settings',
  'holdForParents', 'age', 'years', 'language', 'name', 'namePlaceholder', 'sound', 'music', 'volume', 'voice', 'mic', 'done',
  'stars', 'chapter', 'allDone', 'welcome', 'micUnsupported', 'micDenied', 'voiceMissing', 'tapOrSay', 'listening',
  'tapTibu', 'tapHint', 'quieter', 'louder', 'skip', 'gallery', 'langName.en', 'langName.vi'];
// every data-i18n / T('ui.…') this game's index.html, ui.js and main.js use must exist
const usedUi = new Set();
for (const f of ['index.html', 'js/ui.js', 'js/main.js']) {
  let src = ''; try { src = fs.readFileSync(path.join(ROOT, 'game', f), 'utf8'); } catch (e) { continue; }
  for (const m of src.matchAll(/data-i18n(?:-[a-z]+)?="(ui\.[\w.]+)"/g)) usedUi.add(m[1]);
  for (const m of src.matchAll(/T1?\((?:lang, )?'(ui\.[\w.]+)'/g)) usedUi.add(m[1]);
  for (const m of src.matchAll(/'((?:ui|talk|topic|weather|surprise|session|chick|bubble)\.[\w.]+)'/g)) usedUi.add(m[1]);
}
ok(usedUi.size >= 10, 'found the ui keys index.html / ui.js / main.js use (' + usedUi.size + ')');
const usedNow = [...usedUi].filter(k => !/^(surprise\.(mole|ptero)|mole\.|ptero\.)/.test(k) && !/\.$/.test(k));
const PROMPT_KEYS = Object.keys(I.PROMPTS);
eq(PROMPT_KEYS.slice().sort().join(','), ['p.colors', 'p.shapes', 'p.shapes5', 'p.size', 'p.animals', 'p.count', 'p.letters', 'p.lower',
  'p.initial', 'p.add', 'p.sub', 'p.oddeven'].sort().join(','), 'PROMPTS = the DESIGN §6 prompt keys');
const LINE_KEYS = ['p.any', 'p.next', 'p.sizeAny', 'pickup', 'tap', 'placed', 'placed.label', 'placed.parity', 'placed.initial', 'placed.sum',
  'placed.any', 'countDone', 'nearMiss', 'wrong.thing', 'wrong.count', 'wrong.math', 'wrong.parity', 'wrong.initial', 'wrong.any',
  'stepDone', 'alive', 'ooh', 'enter', 'rollup', 'plant', 'bloom', 'hint', 'idle', 'praise', 'great', 'party', 'surprise.chick', 'chick.tap',
  'surprise.bubbles', 'bubble.pop', 'session.done', 'train.out', 'hay.back'];
const TALK_KEYS = ['talk.intro', 'talk.right', 'talk.wrong', 'talk.wrong.a', 'talk.wrong.animal', 'talk.wrong.size', 'talk.wrong.letter',
  'talk.wrong.small', 'talk.wrong.number', 'talk.wrong.any', 'talk.colorsAny', 'talk.colorsWhich', 'talk.shapesAny', 'talk.shapes5',
  'talk.sizeOne', 'talk.sizeAny', 'talk.countAny', 'talk.animalsAny', 'talk.animalsWho', 'talk.lettersAny', 'talk.lowerAny',
  'talk.initialAny', 'talk.calc', 'talk.oddevenAny'].concat(TOPICS.map(k => 'talk.' + k));
const COUNT_KEYS = Array.from({ length: 21 }, (_, i) => 'count.' + i);
const REQUIRED = []
  .concat(UI.map(k => 'ui.' + k)).concat(usedNow)
  .concat(TOPICS.map(k => 'topic.' + k))
  .concat([0, 1, 2, 3].map(k => 'weather.' + k))
  .concat(PROMPT_KEYS).concat(LINE_KEYS).concat(TALK_KEYS).concat(COUNT_KEYS);
for (const lang of I.langs) for (const k of REQUIRED) ok(I.has(lang, k), `key ${k} in ${lang}`);
const enKeys = I.keys('en').sort(), viKeys = I.keys('vi').sort();
eq(enKeys.join('|'), viKeys.join('|'), 'en and vi have identical key sets');
for (const k of enKeys) eq(placeholders(I.raw('vi', k)), placeholders(I.raw('en', k)), `same {params} in en/vi for ${k}`);
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  ok(raw.every(s => typeof s === 'string' && s.trim().length > 0), `${lang} ${k}: non-empty strings`);
  if (lang === 'vi') ok(raw.every(s => !/màu \{color\}/.test(s)), `vi ${k}: no "màu {color}" (the colour name already says "màu đỏ")`);
}
// no dig / Bun words left
for (const k of enKeys) ok(!/scoop|found\.|hatch|mole|ptero|already|busy/i.test(k), `no dig-only key: ${k}`);
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!/\bBun\b|\bdig\b|mound|dino|\bbone|đào|khủng long|xương/i.test(s), `${lang} ${k}: no dig words: ${s}`);
// no Lulu's Toy Box (teddy bear, toy room, toy chest, rug, parade, music box, buttons, wind-up mouse, toy hippo, nightcap)
// wording left — DESIGN §E.6 old-words list — in the strings, names, spoken forms, initial words AND the three sources.
// "gấu" / "bear" never: Tibu is a monkey now.
const TOY_EN = /toy ?box|toy ?room|\bchests?\b|teddy|nightcap|wind-up|hippos?|music box|\bbuttons?\b|\brugs?\b|parade|\bbears?\b|\btoys?\b|\bLulu\b/i;
const TOY_VI = /hộp đồ chơi|phòng đồ chơi|đồ chơi|rương|gấu|mũ ngủ|hà mã|hộp nhạc|cúc áo|thảm|dây cót|diễu hành/i;
const toyHit = (s) => TOY_EN.exec(String(s)) || TOY_VI.exec(String(s));
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const m = toyHit(s);
  ok(!m, `${lang} ${k}: no toy-room words${m ? ' ("' + m[0] + '")' : ''}: ${s}`);
}
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind]))
  ok(!toyHit(v), `${lang} name table ${kind}: no toy-room word: ${v}`);
for (const lang of I.langs) for (const [kind, vals] of [['obj', OBJECTS], ['animal', ANIMALS]]) for (const v of vals)
  for (const w of I.words(lang, kind, v)) ok(!toyHit(w), `${lang} spoken form ${kind} ${v}: no toy-room word: ${w}`);
for (const lang of I.langs) for (let n = 1; n <= 5; n++) for (const w of I.words(lang, 'eggs', n)) ok(!toyHit(w), `${lang} spoken form eggs ${n}: ${w}`);
for (const lang of I.langs) for (const e of I.WORD_LIST[lang]) ok(!toyHit(e.join(' ')), `${lang} initial word list: ${e[0]}`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  // sources: "button" is a DOM word in input.js (mouse button, the IGNORE selector) — every other toy-room word is banned
  const hit = /toy ?box|toy ?room|\bchests?\b|teddy|nightcap|wind-up|hippo|music box|\brugs?\b|parade|\bbears?\b|\btoys?\b|\bLulu\b|hộp đồ chơi|phòng đồ chơi|rương|gấu|mũ ngủ|hà mã|hộp nhạc|cúc áo|thảm/i.exec(src);
  ok(!hit, `${f}: no toy-room words in the source${hit ? ' (found "' + hit[0] + '")' : ''}`);
}
// no Pom's Puzzle Town (trumpet / town / snow / balloon bunches / pigeon / lion) wording left — in the strings AND the names.
// The elephant (a baby elephant) and the four seasons (spring, summer, rainy season, misty winter) are lotus-pond words now.
const OLD_THEME = /trumpet|kèn|tò te|\btown\b|phố|snow|tuyết|bóng bay|pigeon|bồ câu|\bcoo\b|gù gù|\bbus\b|xe buýt|\bPom\b|\blion\b|sư tử/i;
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!OLD_THEME.test(s), `${lang} ${k}: no old-theme words: ${s}`);
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind]))
  ok(!OLD_THEME.test(v), `${lang} name table ${kind}: no old-theme word: ${v}`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  ok(!/Puzzle Town|trumpet|Voi Tibu|pigeon/i.test(src), `${f}: no Puzzle Town / trumpet / Voi Tibu / pigeon left`);
}
// no Toto's Rainy Garden (washing line, pegs, easel, garden flowers, sunflower, snail, bananas, ladybird) wording left —
// strings, names, spoken forms, initial words. (Tibu IS a monkey "khỉ" now, his call is "Ooh-ooh-aah", and the surprise is a
// tree frog — those left the list.)
const GARDEN_THEME = /washing line|\bpegs?\b|\bropes?\b|clothes ?line|easel|\bgarden\b|sunflower|snail|ốc sên|banana|chuối|ladybird|ladybug|bọ rùa|dây phơi|cái kẹp|\bkẹp\b|giá vẽ|khu vườn|vườn hoa|vườn mưa|hướng dương|Khẹc|\bToto\b|Tô Tô|\bspade\b|xẻng|flower ?pot|chậu hoa|hedgehog|nhím|squirrel|\bsóc\b/i;
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!GARDEN_THEME.test(s), `${lang} ${k}: no rainy-garden words: ${s}`);
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind]))
  ok(!GARDEN_THEME.test(v), `${lang} name table ${kind}: no rainy-garden word: ${v}`);
for (const lang of I.langs) for (const [kind, vals] of [['obj', OBJECTS], ['animal', ANIMALS]]) for (const v of vals)
  for (const w of I.words(lang, kind, v)) ok(!GARDEN_THEME.test(w), `${lang} spoken form ${kind} ${v}: no rainy-garden word: ${w}`);
for (const lang of I.langs) for (const e of I.WORD_LIST[lang]) ok(!GARDEN_THEME.test(e.join(' ')), `${lang} initial word list: ${e[0]}`);
{
  const src = fs.readFileSync(path.join(JS, 'i18n.js'), 'utf8');
  const hit = src.match(/washing line|clothesline|easel|sunflower|snail|ốc sên|banana|chuối|ladybird|bọ rùa|Khẹc|Tô Tô|dây phơi|hướng dương/i);
  ok(!hit, `i18n.js: no rainy-garden words in the source${hit ? ' (found "' + hit[0] + '")' : ''}`);
}
// no Mit's Treasure Map (pirate puppy, sea cove, coins, chest, map) wording left — strings, names, spoken forms. (The pond
// has water, leaves float on it, and the parrot is an answer animal now — those left the list.)
const PIRATE_THEME = /pirate|cướp biển|treasure|kho báu|\bmaps?\b|bản đồ|\bsea\b|seashell|seagull|biển|\bArf\b|Gâu|\bcún\b|puppy|đồng xu|\bcoins?\b|rương|parchment|scroll|cuộn|island|\bđảo\b|ahoy|vớt|dolphin|octopus|starfish|\bcrab\b|con cua|\bcua\b|\bMít\b|\bMit\b/i;
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!PIRATE_THEME.test(s), `${lang} ${k}: no pirate / treasure-map words: ${s}`);
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind]))
  ok(!PIRATE_THEME.test(v), `${lang} name table ${kind}: no pirate word: ${v}`);
for (const lang of I.langs) for (const [kind, vals] of [['obj', OBJECTS], ['animal', ANIMALS]]) for (const v of vals)
  for (const w of I.words(lang, kind, v)) ok(!PIRATE_THEME.test(w), `${lang} spoken form ${kind} ${v}: no pirate word: ${w}`);
for (const lang of I.langs) for (const e of I.WORD_LIST[lang]) ok(!PIRATE_THEME.test(e.join(' ')), `${lang} initial word list: ${e[0]}`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const hit = src.match(/pirate|cướp biển|treasure|kho báu|bản đồ|\bArf\b|Gâu|\bcún\b|puppy|đồng xu|parchment|jackfruit|\bMít\b|\bMit\b|\bcrab\b|dolphin/i);
  ok(!hit, `${f}: no pirate / treasure-map words in the source${hit ? ' (found "' + hit[0] + '")' : ''}`);
}
// no Nana's Hay Wagon farm (giraffe, hay wagon train, tractor, pumpkins, eggs, barn, windmill, farm animals, chick, piglet,
// milk churn, wheelbarrow, giraffe hum) wording left — strings, names, spoken forms, initial words, sources.
const FARM_EN = /\b(farms?|giraffes?|hay|wagons?|tractors?|pumpkins?|eggs?|barns?|windmills?|roosters?|piglets?|pigs?|piggy|chicks?|chickens?|cows?|milk|sheep|hens?|horses?|pony|goats?|churns?|barrows?|wheelbarrows?|straw|oink|moo|putt-putt|toot-toot)\b|Hum-hum/i;
const FARM_VI = /(^|[^\p{L}])(nông trại|hươu|rơm|xe chở|máy cày|bí ngô|quả bí|trứng|kho thóc|chuồng|cối xay|gà trống|gà con|gà mái|con gà|heo|lợn|bò|sữa|cừu(?! mây)|ngựa|dê|cút kít|tút tút|bình bịch|ụt ịt|Ư-ừm)(?![\p{L}])/iu;
const farmHit = (lang, s) => (lang === 'en' ? FARM_EN : FARM_VI).exec(String(s)) || FARM_VI.exec(String(s)) ||
  (lang === 'vi' ? /\b(farms?|giraffes?|wagons?|tractors?|pumpkins?|eggs?|chicks?|piglets?|cows?|sheep)\b/i.exec(String(s)) : null);
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const m = farmHit(lang, s);
  ok(!m, `${lang} ${k}: no farm / hay-wagon words${m ? ' ("' + m[0].trim() + '")' : ''}: ${s}`);
}
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind]))
  ok(!farmHit(lang, v), `${lang} name table ${kind}: no farm word: ${v}`);
for (const lang of I.langs) for (const [kind, vals] of [['obj', OBJECTS], ['animal', ANIMALS]]) for (const v of vals)
  for (const w of I.words(lang, kind, v)) ok(!farmHit(lang, w), `${lang} spoken form ${kind} ${v}: no farm word: ${w}`);
for (const lang of I.langs) for (const e of I.WORD_LIST[lang]) ok(!farmHit(lang, e.join(' ')), `${lang} initial word list: ${e[0]}`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const hit = src.match(/farm|nông trại|giraffe|hươu|wagon|tractor|máy cày|pumpkin|bí ngô|\brơm\b|\bbarn\b|windmill|rooster|piglet|churn|barrow|cút kít|quả trứng|Hum-hum|Ư-ừm/i);
  ok(!hit, `${f}: no farm / hay-wagon words in the source${hit ? ' (found "' + hit[0] + '")' : ''}`);
}
// no Mumu's Cloud Land (clouds, bamboo, panda, sky whale, cloud lamb, raindrops, hot-air balloon, rain, rainbow) wording left —
// strings, names, spoken forms, initial words and the three sources (comments too). Word boundaries: "train" / "brain" are fine.
// (The rainy season "rainy season" / "mùa mưa" is a lotus-pond mood now — rain / mưa left the list.)
const CLOUD_EN = /\b(clouds?|cloudy|bamboos?|pandas?|whales?|lambs?|raindrops?|balloons?|rainbows?)\b|sky whale|Cloud Land/i;
const CLOUD_VI = /(^|[^\p{L}])(mây|tre|măng|gấu trúc|cá voi|cừu|giọt mưa|khinh khí cầu|cầu vồng)(?![\p{L}])/iu;
const cloudHit = (s) => CLOUD_EN.exec(String(s)) || CLOUD_VI.exec(String(s));
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  const m = cloudHit(s);
  ok(!m, `${lang} ${k}: no cloud-land words${m ? ' ("' + m[0].trim() + '")' : ''}: ${s}`);
}
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind]))
  ok(!cloudHit(v), `${lang} name table ${kind}: no cloud-land word: ${v}`);
for (const lang of I.langs) for (const [kind, vals] of [['obj', OBJECTS], ['animal', ANIMALS]]) for (const v of vals)
  for (const w of I.words(lang, kind, v)) ok(!cloudHit(w), `${lang} spoken form ${kind} ${v}: no cloud-land word: ${w}`);
for (const lang of I.langs) for (let n = 1; n <= 5; n++) for (const w of I.words(lang, 'eggs', n)) ok(!cloudHit(w), `${lang} spoken form eggs ${n}: ${w}`);
for (const lang of I.langs) for (const e of I.WORD_LIST[lang]) ok(!cloudHit(e.join(' ')), `${lang} initial word list: ${e[0]}`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  const hit = cloudHit(src);
  ok(!hit, `${f}: no cloud-land words in the source${hit ? ' (found "' + hit[0].trim() + '")' : ''}`);
  ok(!/Mumu|PC\./.test(src), `${f}: no sister-game names (Mumu / PC.)`);
}
// "mầm" is a child's name: never in any line, name, spoken form or source
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) ok(!/mầm/i.test(s), `${lang} ${k}: never "mầm": ${s}`);
for (const lang of I.langs) for (const kind of Object.keys(I.NAME_TABLE[lang])) for (const v of Object.values(I.NAME_TABLE[lang][kind])) ok(!/mầm/i.test(v), `name ${v}: never "mầm"`);
for (const f of ['i18n.js', 'voice.js', 'input.js']) ok(!/mầm/i.test(fs.readFileSync(path.join(JS, f), 'utf8')), `${f}: never "mầm"`);
// the counting pieces (kind id 'eggs') are mangoes in every line
for (const lang of I.langs) for (let n = 1; n <= 5; n++) ok(/mango|quả xoài/.test(I.name(lang, 'eggs', n)), `${lang} eggs ${n} = mangoes: ${I.name(lang, 'eggs', n)}`);
// instructions and reactions have 3 wordings
for (const lang of I.langs) for (const k of PROMPT_KEYS.concat(['p.any', 'p.next', 'p.sizeAny', 'enter', 'plant', 'tap', 'placed', 'placed.label',
  'placed.parity', 'placed.initial', 'placed.sum', 'placed.any', 'countDone', 'nearMiss', 'wrong.thing', 'wrong.count', 'wrong.math',
  'wrong.parity', 'wrong.initial', 'wrong.any', 'stepDone', 'alive', 'ooh', 'rollup', 'bloom', 'hint', 'idle', 'surprise.chick', 'chick.tap',
  'surprise.bubbles', 'bubble.pop', 'session.done', 'party', 'praise', 'great', 'train.out', 'hay.back']))
  ok([].concat(I.raw(lang, k)).length >= 3, `${lang} ${k}: 3 wordings`);
for (const lang of I.langs) for (const k of TOPICS.map(t => 'topic.' + t)) ok(!Array.isArray(I.raw(lang, k)), `${lang} ${k} is one banner string`);

section('titles, Tibu, Vietnamese warmth and diacritics');
eq(I.t('en', 'ui.title'), 'Tibu’s Lotus Pond Puzzle', 'en title (DESIGN §E.6)');
eq(I.t('en', 'ui.logo1'), 'Tibu’s', 'en logo line 1');
eq(I.t('en', 'ui.logo2'), 'Lotus Pond Puzzle', 'en logo line 2');
eq(I.t('vi', 'ui.logo1'), 'Khỉ Tibu', 'vi logo line 1');
eq(I.t('vi', 'ui.logo2'), 'Ghép Tranh Hồ Sen', 'vi logo line 2');
eq(I.t('vi', 'ui.title'), 'Khỉ Tibu Ghép Tranh Hồ Sen', 'vi title');
eq(I.t('en', 'ui.voice'), 'Tibu’s voice', 'voice setting names Tibu');
eq(I.t('vi', 'ui.voice'), 'Giọng của Tibu', 'vi voice setting names Tibu');
// the helper's name: EN "Tibu" everywhere; VI "Khỉ Tibu" ONLY in the titles (ui.title, ui.logo1), plain "Tibu" in every line;
// Tibu is a BOY: EN never "she / her"; VI never "cô bé" / "bạn gái" about him (he may be "chú khỉ nhỏ", "bạn Tibu")
const VI_TITLES = ['ui.title', 'ui.logo1'];
for (const k of VI_TITLES) ok(/^Khỉ Tibu\b/.test(I.raw('vi', k)), `vi ${k} starts with "Khỉ Tibu"`);
for (const k of I.keys('vi')) if (!VI_TITLES.includes(k)) for (const s of [].concat(I.raw('vi', k)))
  ok(!/khỉ tibu/i.test(s), `vi ${k}: a line says "Tibu", not "Khỉ Tibu": ${s}`);
for (const k of I.keys('vi')) for (const s of [].concat(I.raw('vi', k)))
  ok(!/cô bé|bạn gái|con gái|chị (Tibu|khỉ)|cô (Tibu|khỉ)/i.test(s), `vi ${k}: Tibu is a boy (no "cô bé" / "chị"): ${s}`);
for (const k of I.keys('en')) for (const s of [].concat(I.raw('en', k)))
  ok(!/\b(she|her|hers|herself|girl)\b/i.test(s), `en ${k}: Tibu is a boy (no she / her): ${s}`);
ok(/\bhis\b/.test(I.raw('en', 'weather.3')), 'en weather.3: "Tibu has his scarf on"');
ok([].concat(I.raw('vi', 'ui.welcome')).every(s => /chú khỉ nhỏ/.test(s) && /hồ sen/.test(s)), 'vi welcome: "chú khỉ nhỏ" at the lotus pond (hồ sen)');
ok([].concat(I.raw('en', 'ui.welcome')).every(s => /little monkey/.test(s) && /lotus pond/.test(s)), 'en welcome: a little monkey at the lotus pond');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!/Tô ?Tô|Tôtô|Totô|Mít|\bMit\b|Mumu|Lulu/i.test(s), `${lang} ${k}: the name is written "Tibu": ${s}`);
for (const lang of I.langs) ok([].concat(I.raw(lang, 'ui.welcome')).every(s => /\bTibu\b/.test(s)), `${lang} welcome introduces Tibu`);
ok(I.keys('vi').filter(k => [].concat(I.raw('vi', k)).some(s => /\bTibu\b/.test(s))).length >= 6, 'vi lines name Tibu');
ok([].concat(I.raw('vi', 'ooh')).every(s => /^U-u-a-a! Vui quá!/.test(s)), 'vi ooh = "U-u-a-a! Vui quá!" (DESIGN §E.6)');
ok([].concat(I.raw('en', 'ooh')).every(s => /^Ooh-ooh-aah! Yay!/.test(s)), 'en ooh = "Ooh-ooh-aah! Yay!" (DESIGN §E.6)');
eq(I.t('en', 'ui.volume'), 'Volume', 'ui.volume');
eq(I.t('vi', 'ui.volume'), 'Âm lượng', 'vi ui.volume');
for (const k of PROMPT_KEYS) ok([].concat(I.raw('vi', k)).some(s => /Bé ơi/.test(s)), `vi ${k}: a warm "Bé ơi" wording`);
for (const k of PROMPT_KEYS) ok([].concat(I.raw('vi', k)).some(s => /nhé|nào|nha/.test(s)), `vi ${k}: "nhé / nào"`);
for (const k of ['p.colors', 'p.sizeAny', 'p.any', 'hint', 'nearMiss'])
  ok([].concat(I.raw('vi', k)).some(s => /mảnh/i.test(s)), `vi ${k}: says "mảnh (ghép)"`);
for (const k of ['p.colors', 'p.any', 'hint']) ok([].concat(I.raw('en', k)).some(s => /piece/.test(s)), `en ${k}: says "piece"`);
for (const k of I.keys('vi')) if (!/^ui\.langName|^pickup$/.test(k))
  ok(JSON.stringify(I.raw('vi', k)) !== JSON.stringify(I.raw('en', k)), `vi ${k} is translated`);
for (const k of I.keys('vi')) if (!/^ui\.langName|^count\.|^ui\.(chapter|years|logo1)$|^pickup$/.test(k))
  for (const s of [].concat(I.raw('vi', k))) if (/[a-z]{3}/i.test(s.replace(/\{\w+\}/g, '')) && s.replace(/\{\w+\}/g, '').trim().split(/\s+/).length >= 2)
    ok(VI_DIACRITIC.test(s), `vi ${k} has Vietnamese diacritics: ${s}`);
for (const k of ['p.colors', 'p.count', 'placed', 'wrong.thing']) ok([].concat(I.raw('en', k)).every(s => !VI_DIACRITIC.test(s)), `en ${k} has no Vietnamese text`);

section('no negative words in any line');
for (const lang of I.langs) for (const k of I.keys(lang)) {
  if (/^ui\./.test(k)) continue;
  for (const s of [].concat(I.raw(lang, k))) ok(positive(s), `${lang} ${k} is positive: ${s}`);
}

section('every string renders, no "{" left, no "màu màu"');
const SAMPLE = { n: 3, a: 2, b: 4, stars: 7, color: 'red', shape: 'star', size: 'big', animal: 'tiger', obj: 'bucket',
  letter: 'B', lower: 'b', word: 'tiger', first: 'B', expr: '2+3', ans: 'five', num: 'seven', parity: 'odd', label: 'letter B',
  thing: { kind: 'obj', obj: 'kite', color: 'blue' }, got: { nameKind: 'shape', nameValue: 'circle' },
  want: { nameKind: 'shape', nameValue: 'triangle' }, answer: 'red' };
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  for (let v = 0; v < raw.length; v++) {
    const rng = () => (v + 0.5) / raw.length;
    for (const child of ['', 'Mai']) {
      const s = I.t(lang, k, Object.assign({ child }, SAMPLE), rng);
      ok(clean(s), `${lang} ${k} [${v}] child="${child}" renders clean: ${s}`);
    }
    ok(clean(I.t(lang, k, null, rng)), `${lang} ${k} [${v}] renders clean without params: ${I.t(lang, k, null, rng)}`);
  }
}
I.setChild('');
ok(!/friend|\bbé\b,/.test(I.t('en', 'great', null, r9)), 'great without a name picks a no-name variant');
I.setChild('Mai');
eq(I.t('en', 'ui.welcome'), 'Hi Mai! I am Tibu, a little monkey. Welcome to my lotus pond! Let’s finish my jungle puzzles!', 'welcome with the child name');
eq(I.t('vi', 'ui.welcome'), 'Chào bé Mai! Mình là Tibu, chú khỉ nhỏ. Chào mừng bé đến hồ sen của mình! Mình cùng ghép tranh nhé!', 'vi welcome with the child name');
eq(I.t('en', 'great', null, r0), 'Great puzzling, Mai!', 'great: "Great puzzling, {child}!" (REQUIREMENT)');
eq(I.t('vi', 'great', null, r0), 'Bé Mai ghép giỏi quá!', 'vi great with the name');
I.setChild('');
eq(I.t('en', 'ui.welcome'), 'Hi! I am Tibu, a little monkey. Welcome to my lotus pond! Let’s finish my jungle puzzles!', 'welcome without a name');
eq(I.t('vi', 'ui.welcome'), 'Chào bé! Mình là Tibu, chú khỉ nhỏ. Chào mừng bé đến hồ sen của mình! Mình cùng ghép tranh nhé!', 'vi welcome without a name');
ok([0, 0.5, 0.9].every(v => !/Great job/.test(I.t('en', 'ooh', null, () => v))), 'ooh without a name skips the {child} variant');
I.setChild('Mai'); eq(I.t('en', 'ooh', null, () => 0.5), 'Ooh-ooh-aah! Yay! Great job, Mai!', 'ooh with the name (REQUIREMENT)');
eq(I.t('vi', 'ooh', null, () => 0.5), 'U-u-a-a! Vui quá! Bé Mai giỏi quá!', 'vi ooh with the name'); I.setChild('');
eq(I.t('en', 'ui.chapter', { n: 2 }), 'Chapter 2', 'ui.chapter');
eq(I.t('vi', 'session.done', { stars: 12 }, r0), 'Một ngày ở hồ sen tuyệt quá! 12 ngôi sao!', 'vi session.done');
eq(I.t('en', 'session.done', { stars: 12 }, r0), 'What a lovely day at the lotus pond! 12 stars! Hooray!', 'en session.done');
// moods: 0 spring, 1 summer, 2 autumn = rainy season, 3 winter = misty (DESIGN §E.6)
eq(I.t('en', 'weather.0'), 'Spring! Flowers are blooming on the pond.', 'weather.0 spring (DESIGN §E.6)');
eq(I.t('en', 'weather.1'), 'Summer — the sun is shining on the water!', 'weather.1 summer');
eq(I.t('en', 'weather.2'), 'Rainy season — plip, plop on the pond!', 'weather.2 rainy season');
eq(I.t('en', 'weather.3'), 'Winter — misty and cool. Tibu has his scarf on.', 'weather.3 misty winter: Tibu has his scarf on');
ok(/[Mm]ùa xuân/.test(I.t('vi', 'weather.0')) && /[Mm]ùa hè/.test(I.t('vi', 'weather.1')) && /[Mm]ùa mưa/.test(I.t('vi', 'weather.2')) &&
  /[Mm]ùa đông/.test(I.t('vi', 'weather.3')) && /sương/.test(I.t('vi', 'weather.3')) && /khăn/.test(I.t('vi', 'weather.3')),
  'vi moods: mùa xuân / mùa hè / mùa mưa / mùa đông + sương + khăn');
eq(I.t('en', 'enter', null, r0), 'Here come the lotus leaves!', 'enter (DESIGN §E.6)');
eq(I.t('vi', 'enter', null, r0), 'Lá sen nhô lên rồi nè!', 'vi enter: the lotus leaves (lá sen) rise');
for (const lang of I.langs) ok([].concat(I.raw(lang, 'enter')).every(s => /lotus leaves|lá sen/i.test(s)), `${lang} enter: the lotus leaves`);
eq(I.t('en', 'train.out', null, r0), 'Bloop! The leaves sink down. Bye!', 'train.out (the leftover leaves sink)');
eq(I.t('vi', 'train.out', null, r0), 'Tõm! Lá sen lặn xuống rồi!', 'vi train.out');
eq(I.t('en', 'hay.back', null, r0), 'Plap! Back on its lotus leaf!', 'hay.back (a piece lands back on its leaf)');
ok([].concat(I.raw('vi', 'hay.back')).every(s => /lá sen/.test(s)), 'vi hay.back says lá sen');
for (const lang of I.langs) ok([].concat(I.raw(lang, 'hay.back')).every(s => /leaf|lá sen/.test(s)), `${lang} hay.back: back on the leaf`);
eq(I.t('en', 'rollup', null, r0), 'Turn the page!', 'rollup = the page turn (boardOut)');
eq(I.t('vi', 'rollup', null, r0), 'Lật trang nào!', 'vi rollup = the page turn');
eq(I.t('en', 'plant', null, r0), 'A firefly lights up a new flower!', 'plant (DESIGN §E.6)');
eq(I.t('vi', 'plant', null, r0), 'Đom đóm thắp sáng một bông hoa mới!', 'vi plant');
for (const lang of I.langs) ok([].concat(I.raw(lang, 'plant')).every(s => /flower|hoa|bông sen/i.test(s)), `${lang} plant: a new flower`);
for (const lang of I.langs) ok([].concat(I.raw(lang, 'plant')).filter(s => /firefly|đom đóm/i.test(s)).length >= 2, `${lang} plant: the firefly`);
eq(I.t('en', 'bloom', null, r0), 'Look — a giant lotus flower is opening!', 'bloom (DESIGN §E.6)');
eq(I.t('vi', 'bloom', null, r0), 'Nhìn kìa — bông sen khổng lồ đang nở!', 'vi bloom');
for (const lang of I.langs) ok([].concat(I.raw(lang, 'bloom')).every(s => /lotus|bông sen/i.test(s)), `${lang} bloom names the giant lotus`);
eq(I.t('en', 'surprise.bubbles', null, r0), 'A koi fish is blowing bubbles!', 'surprise.bubbles (DESIGN §E.6)');
ok(/cá chép/.test(I.t('vi', 'surprise.bubbles', null, r0)) && /bong bóng/.test(I.t('vi', 'surprise.bubbles', null, r0)), 'vi surprise.bubbles: the koi (cá chép), bubbles');
eq(I.t('en', 'surprise.chick', null, r0), 'A little tree frog! Hop, hop!', 'surprise.chick = the tree frog (DESIGN §E.6)');
eq(I.t('en', 'chick.tap', null, r0), 'Ribbit! What a big jump!', 'chick.tap (DESIGN §E.6)');
eq(I.t('vi', 'chick.tap', null, r0), 'Ộp ộp! Chú nhái bén nhảy xa quá!', 'vi chick.tap');
ok([].concat(I.raw('vi', 'chick.tap')).every(s => /chú nhái bén/i.test(s)), 'vi chick.tap: the tree frog is "chú nhái bén" every time');
ok([].concat(I.raw('vi', 'surprise.chick')).filter(s => /chú nhái bén/i.test(s)).length >= 2, 'vi surprise.chick: "chú nhái bén" (one wording may be a riddle)');
ok([].concat(I.raw('vi', 'chick.tap')).every(s => /^Ộp/.test(s)), 'vi chick.tap: "Ộp ộp!"');
ok([].concat(I.raw('en', 'chick.tap')).every(s => /^Ribbit/.test(s)), 'en chick.tap: "Ribbit!"');
for (const k of ['surprise.chick']) ok([].concat(I.raw('en', k)).filter(s => /tree frog/i.test(s)).length >= 2, `en ${k}: says tree frog`);
eq(I.t('en', 'nearMiss', null, r0), 'It goes here — look at the hole!', 'nearMiss: the slot is the hole');
eq(I.t('vi', 'nearMiss', null, r0), 'Mảnh này ở đây nè — bé nhìn chỗ trống nhé!', 'vi nearMiss: chỗ trống');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const v of [].concat(I.raw(lang, k)))
  ok(!/shadow|cái bóng/i.test(v), `${lang} ${k}: the slot is the hole / chỗ trống, not the shadow: ${v}`);
eq(I.t('en', 'ui.tagline'), 'Lift a wooden piece off its lotus leaf, clack it into its hole and make the pond bloom!', 'tagline');
for (const k of ['ui.title', 'ui.language', 'ui.parentsAria', 'ui.pause', 'ui.quieter', 'ui.louder', 'ui.mic']) for (const lang of I.langs)
  ok(I.has(lang, k) && clean(I.t(lang, k)), `aria key ${k} in ${lang}: ${I.t(lang, k)}`);
eq(I.t('en', 'ui.parentsAria'), 'For parents — hold to open settings', 'aria parents gate');
eq(I.t('en', 'alive', null, r0), 'The picture is done — look, it moves!', 'alive (REQUIREMENT)');
eq(I.t('vi', 'alive', null, r0), 'Bức tranh xong rồi — nhìn kìa, nó chuyển động!', 'vi alive (REQUIREMENT)');
eq(I.t('en', 'ooh', null, r0), 'Ooh-ooh-aah! Yay!', 'ooh (DESIGN §E.6)');
eq(I.t('vi', 'ooh', null, r0), 'U-u-a-a! Vui quá!', 'vi ooh (DESIGN §E.6)');
eq(I.t('en', 'placed.any', null, r0), 'Clack! It fits!', 'placed.any: a wooden "Clack!"');
eq(I.t('vi', 'placed.any', null, r0), 'Cạch! Vừa khít rồi!', 'vi placed.any (REQUIREMENT)');
eq(I.t('en', 'p.nonsense', null, r0), I.t('en', 'p.any', null, r0), 'unknown prompt key → p.any');
eq(I.t('en', 'no.such.key'), 'no.such.key', 'unknown key → the key');

section('prompts: DESIGN examples, every param filled, plurals, fallbacks');
eq(I.t('en', 'p.colors', { color: 'red' }, r0), 'Find the red piece!', 'p.colors en (DESIGN)');
eq(I.t('vi', 'p.colors', { color: 'red' }, r0), 'Bé ơi, tìm mảnh ghép màu đỏ nhé!', 'p.colors vi (DESIGN)');
eq(I.t('en', 'p.shapes', { shape: 'triangle' }, r0), 'Find the triangle!', 'p.shapes en (DESIGN)');
eq(I.t('vi', 'p.shapes', { shape: 'triangle' }, r0), 'Bé ơi, tìm hình tam giác nhé!', 'p.shapes vi');
eq(I.t('vi', 'p.shapes', { shape: 'star' }, r0), 'Bé ơi, tìm ngôi sao nhé!', 'p.shapes vi star (DESIGN §6 "ngôi sao")');
eq(I.t('en', 'p.shapes5', { shape: 'star', color: 'blue' }, r0), 'Find the blue star!', 'p.shapes5 en (DESIGN)');
eq(I.t('vi', 'p.shapes5', { shape: 'star', color: 'blue' }, r0), 'Bé ơi, tìm ngôi sao màu xanh dương nhé!', 'p.shapes5 vi');
eq(I.t('en', 'p.shapes5', { shape: 'heart' }, r0), 'Find the heart!', 'p.shapes5 without colour → p.shapes');
eq(I.t('en', 'p.size', { size: 'big', obj: 'lantern' }, r0), 'Find the big lantern!', 'p.size en (DESIGN)');
eq(I.t('vi', 'p.size', { size: 'big', obj: 'lantern' }, r0), 'Bé ơi, tìm chiếc đèn lồng to nhé!', 'p.size vi lantern');
eq(I.t('vi', 'p.size', { size: 'small', obj: 'top' }, r0), 'Bé ơi, tìm con quay nhỏ nhé!', 'p.size vi top');
eq(I.t('en', 'p.size', { size: 'small', obj: 'top' }, r0), 'Find the small spinning top!', 'p.size en top = "spinning top"');
eq(I.t('vi', 'p.size', { size: 'big', obj: 'umbrella' }, r0), 'Bé ơi, tìm cái ô to nhé!', 'p.size vi umbrella');
eq(I.t('en', 'p.size', { size: 'big', obj: 'umbrella' }, r0), 'Find the big umbrella!', 'p.size en umbrella');
eq(I.t('vi', 'p.size', { size: 'small', obj: 'drum' }, r0), 'Bé ơi, tìm cái trống nhỏ nhé!', 'p.size vi drum');
eq(I.t('vi', 'p.size', { size: 'small', obj: 'ball' }, r0), 'Bé ơi, tìm quả bóng nhỏ nhé!', 'p.size vi ball');
eq(I.t('vi', 'p.size', { size: 'big', obj: 'boat' }, r0), 'Bé ơi, tìm chiếc thuyền to nhé!', 'p.size vi boat');
eq(I.t('en', 'p.size', { size: 'small', animal: 'elephant' }, r0), 'Find the small baby elephant!', 'p.size with an animal');
eq(I.t('en', 'p.size', { size: 'big' }, r0), 'Find the big piece!', 'p.size without obj → p.sizeAny');
eq(I.t('en', 'p.animals', { animal: 'tiger' }, r0), 'Where is the tiger cub?', 'p.animals en (REQUIREMENT)');
eq(I.t('vi', 'p.animals', { animal: 'tiger' }, r0), 'Con hổ con đâu rồi nhỉ?', 'p.animals vi (REQUIREMENT)');
eq(I.t('en', 'p.animals', { animal: 'elephant' }, r0), 'Where is the baby elephant?', 'p.animals en elephant');
eq(I.t('vi', 'p.animals', { animal: 'parrot' }, () => 0.5), 'Bé ơi, tìm con vẹt nhé!', 'p.animals vi parrot');
eq(I.t('vi', 'p.animals', { animal: 'owl' }, () => 0.5), 'Bé ơi, tìm con cú nhé!', 'p.animals vi owl');
eq(I.t('en', 'p.animals', { animal: 'turtle' }, () => 0.5), 'Find the turtle!', 'p.animals en turtle');
eq(I.t('en', 'p.animals', { animal: 'owl' }, () => 0.9), 'Can you find the owl piece?', 'p.animals en owl');
eq(I.t('en', 'p.count', { n: 3 }, r0), 'Find the piece with three mangoes!', 'p.count en (kind eggs = mangoes)');
eq(I.t('en', 'p.count', { n: 1 }, r0), 'Find the piece with one mango!', 'p.count singular');
eq(I.t('vi', 'p.count', { n: 3 }, r0), 'Bé ơi, tìm mảnh có ba quả xoài nhé!', 'p.count vi (quả xoài)');
eq(I.t('vi', 'p.count', { n: 3, kind: 'eggs' }, () => 0.9), 'Bé tìm ba quả xoài nào!', 'p.count vi variant 3');
eq(I.t('en', 'p.count', { n: 4, kind: 'eggs' }, r0), 'Find the piece with four mangoes!', 'p.count kind eggs');
eq(I.t('en', 'p.count', { n: 2, kind: 'bunch' }, r0), 'Find the piece with two mangoes!', 'p.count kind bunch (old alias) → mangoes');
eq(I.t('en', 'p.count', { n: 7, kind: 'dots' }, r0), 'Find the piece with seven dots!', 'p.count dots (DESIGN "with {n} dots")');
eq(I.t('vi', 'p.count', { n: 7, kind: 'dots' }, r0), 'Bé ơi, tìm mảnh có bảy chấm nhé!', 'p.count dots vi');
eq(I.t('en', 'p.count', { n: 1, kind: 'dots' }, r0), 'Find the piece with one dot!', 'p.count one dot');
eq(I.t('en', 'p.letters', { letter: 'B' }, r0), 'Find the letter B!', 'p.letters en');
eq(I.t('vi', 'p.letters', { letter: 'B' }, r0), 'Bé ơi, tìm chữ B nhé!', 'p.letters vi');
eq(I.t('en', 'p.lower', { letter: 'B' }, () => 0.5), 'Find small b!', 'p.lower en');
eq(I.t('en', 'p.lower', { letter: 'b' }, r0), 'Big B has a little friend. Find small b!', 'p.lower given a small letter');
eq(I.t('en', 'p.initial', { letter: 'H' }, r0), 'Find the animal that starts with H!', 'p.initial en');
eq(I.t('en', 'p.add', { a: 2, b: 3 }, r0), 'What is 2\u00a0+\u00a03? Find the answer piece!', 'p.add en (no-break spaces around +)');
eq(I.t('vi', 'p.sub', { a: 7, b: 2 }, r0), 'Bé ơi, 7\u00a0−\u00a02 bằng mấy? Bé tìm mảnh đáp án nhé!', 'p.sub vi');
eq(I.t('en', 'p.oddeven', { parity: 'odd' }, r0), 'Put in all the odd numbers!', 'p.oddeven en (REQUIREMENT)');
eq(I.t('vi', 'p.oddeven', { parity: 'even' }, r0), 'Bé ơi, ghép hết các số chẵn vào nhé!', 'p.oddeven vi');
eq(I.t('en', 'p.colors', {}, r0), I.t('en', 'p.any', null, r0), 'p.colors without colour → p.any');
eq(I.t('en', 'p.add', { a: 2 }, r0), I.t('en', 'p.any', null, r0), 'p.add without b → p.any');
eq(I.ask('en', 'p.colors', { color: 'red' }, { rng: r0 }), 'Find the red piece!', 'ask = the prompt');
eq(I.ask('en', 'p.colors', { color: 'red' }, { next: true, rng: r0 }), 'Next one! Find the red piece!', 'ask next → "Next one!" prefix');
const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };   // ask: the prompt's rng first, then p.next
eq(I.ask('en', 'p.animals', { animal: 'tiger' }, { next: true, rng: seq(0, 0.7) }), 'Now, where is the tiger cub?', 'ask next "Now," runs into the prompt');
eq(I.ask('vi', 'p.colors', { color: 'red' }, { next: true, rng: seq(0.4, 0.7) }), 'Giờ thì mảnh ghép màu đỏ ở đâu nhỉ?', 'vi ask next "Giờ thì …"');
eq(I.ask('vi', 'p.colors', { color: 'red' }, { next: true, rng: seq(0, 0.7) }), 'Giờ thì bé tìm mảnh ghép màu đỏ nhé!', 'vi ask next → "Giờ thì bé tìm …" (no "bé ơi" mid-sentence)');
eq(I.ask('vi', 'p.add', { a: 2, b: 3 }, { next: true, rng: seq(0, 0.7) }), 'Giờ thì 2\u00a0+\u00a03 bằng mấy? Bé tìm mảnh đáp án nhé!', 'vi ask next: no "bé ơi" mid-sentence before a sum');
eq(I.ask('vi', 'p.colors', { color: 'green' }, { next: true, rng: seq(0, 0.4) }), 'Tiếp nào! Bé tìm mảnh ghép màu xanh lá nhé!', 'vi ask next: "Thêm một mảnh nữa nhé!" never before a "… nhé!" prompt, no "Bé ơi," mid-sentence');
eq(I.ask('vi', 'p.colors', { color: 'red' }, { next: true, rng: seq(0.7, 0) }), 'Thêm một mảnh nữa nhé! Bé tìm mảnh ghép màu đỏ nào!', 'vi ask next: "Tiếp nào!" never before a "… nào!" prompt');
for (const k of ['p.colors', 'p.shapes', 'p.animals', 'p.letters', 'p.count', 'p.add', 'p.oddeven']) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
  const q = I.ask('vi', k, { color: 'red', shape: 'star', animal: 'tiger', letter: 'B', num: 3, n: 3, kind: 'eggs', a: 2, b: 3, parity: 'odd' }, { next: true, rng: seq((a + 0.5) / 3, (b + 0.5) / 3) });
  ok(!/.+Bé ơi/.test(q) && !/nhé!.*nhé!/.test(q) && !/nào!.*nào!/.test(q), `vi ask next ${k} [${a},${b}]: ${q}`);
}
eq(I.ask('vi', 'p.animals', { animal: 'bee' }, { next: true, rng: r0 }), 'Tiếp nào! Con ong đâu rồi nhỉ?', 'vi ask next');
// sweeps
for (const lang of I.langs) for (const color of COLORS) {
  const raw = [].concat(I.raw(lang, 'p.colors'));
  for (let v = 0; v < raw.length; v++) {
    const s = I.t(lang, 'p.colors', { color }, () => (v + 0.5) / raw.length);
    ok(clean(s) && positive(s) && s.toLowerCase().includes(I.name(lang, 'color', color)), `${lang} p.colors ${color} [${v}]: ${s}`);
  }
  for (let v = 0; v < 3; v++) for (const k of PROMPT_KEYS)
    ok(clean(I.ask(lang, k, { color, shape: 'star', size: 'big', obj: 'drum', animal: 'elephant', n: 4, letter: 'M', a: 3, b: 1, parity: 'even' },
      { next: true, rng: () => (v + 0.5) / 3 })), `${lang} ask next ${k} ${color} [${v}]`);
}
for (const lang of I.langs) for (const k of ['p.shapes', 'p.shapes5']) for (const shape of SHAPES) for (const color of COLORS.concat([null])) {
  const raw = [].concat(I.raw(lang, k));
  for (let v = 0; v < raw.length; v++) {
    const s = I.t(lang, k, { shape, color }, () => (v + 0.5) / raw.length);
    ok(clean(s) && positive(s) && s.toLowerCase().includes(I.name(lang, 'shape', shape)), `${lang} ${k} ${shape} ${color} [${v}]: ${s}`);
  }
}
for (const lang of I.langs) for (const o of OBJECTS) for (const size of ['big', 'small']) {
  const raw = [].concat(I.raw(lang, 'p.size'));
  for (let v = 0; v < raw.length; v++) {
    const s = I.t(lang, 'p.size', { size, obj: o }, () => (v + 0.5) / raw.length);
    ok(clean(s) && s.includes(I.name(lang, 'size', size)) && s.toLowerCase().includes(I.name(lang, 'obj', o)), `${lang} p.size ${size} ${o} [${v}]: ${s}`);
  }
}
for (const lang of I.langs) for (const animal of ANIMALS) {
  const raw = [].concat(I.raw(lang, 'p.animals'));
  for (let v = 0; v < raw.length; v++) {
    const s = I.t(lang, 'p.animals', { animal }, () => (v + 0.5) / raw.length);
    ok(clean(s) && s.toLowerCase().includes(I.name(lang, 'animal', animal)), `${lang} p.animals ${animal} [${v}]: ${s}`);
  }
}
for (const lang of I.langs) for (const kind of ['eggs', 'bunch', 'dots', undefined]) for (let n = 1; n <= 12; n++) {
  const raw = [].concat(I.raw(lang, 'p.count'));
  for (let v = 0; v < raw.length; v++) {
    const s = I.t(lang, 'p.count', { n, kind }, () => (v + 0.5) / raw.length);
    ok(clean(s) && positive(s) && s.includes(I.name(lang, 'number', n)), `${lang} p.count ${kind} ${n} [${v}]: ${s}`);
    if (lang === 'en') {
      const item = kind === 'dots' ? 'dot' : 'mango', items = kind === 'dots' ? 'dots' : 'mangoes';
      ok(n === 1 ? new RegExp('\\bone ' + item + '\\b').test(s) : s.includes(I.name('en', 'number', n) + ' ' + items), `en p.count n=${n} plural ok: ${s}`);
    }
  }
}
for (const lang of I.langs) for (const L of LETTERS) for (const k of ['p.letters', 'p.lower', 'p.initial'])
  ok(clean(I.t(lang, k, { letter: L }, r9)), `${lang} ${k} ${L}`);
for (const lang of I.langs) for (let a = 0; a <= 10; a++) for (const k of ['p.add', 'p.sub'])
  ok(clean(I.t(lang, k, { a: a + 3, b: a }, r9)), `${lang} ${k} ${a}`);
for (const lang of I.langs) for (const parity of ['odd', 'even']) ok(clean(I.t(lang, 'p.oddeven', { parity }, r9)), `${lang} p.oddeven ${parity}`);

section('names for every kind × value (DESIGN §6)');
const NAME_CASES = { color: COLORS, hue: COLORS, shape: SHAPES, size: ['big', 'small'], obj: OBJECTS, animal: ANIMALS, word: ANIMALS,
  parity: ['odd', 'even'] };
const DESIGN_VI = {
  color: { red: 'màu đỏ', blue: 'màu xanh dương', yellow: 'màu vàng', green: 'màu xanh lá', orange: 'màu cam', purple: 'màu tím', pink: 'màu hồng' },
  hue: { red: 'đỏ', blue: 'xanh dương', yellow: 'vàng', green: 'xanh lá', orange: 'cam', purple: 'tím', pink: 'hồng' },
  obj: { lantern: 'chiếc đèn lồng', ball: 'quả bóng', drum: 'cái trống', boat: 'chiếc thuyền', kite: 'con diều', top: 'con quay',
    bucket: 'cái xô', umbrella: 'cái ô' },
  animal: { parrot: 'con vẹt', duck: 'con vịt', elephant: 'con voi con', owl: 'con cú', tiger: 'con hổ con', butterfly: 'con bướm',
    bee: 'con ong', turtle: 'con rùa' },
  word: { parrot: 'vẹt', duck: 'vịt', elephant: 'voi', owl: 'cú', tiger: 'hổ', butterfly: 'bướm', bee: 'ong', turtle: 'rùa' },
  size: { big: 'to', small: 'nhỏ' },
  shape: { circle: 'hình tròn', square: 'hình vuông', triangle: 'hình tam giác', star: 'ngôi sao', heart: 'trái tim',
    rect: 'hình chữ nhật', diamond: 'hình thoi', oval: 'hình bầu dục' } };
for (const [kind, vals] of Object.entries(NAME_CASES)) for (const v of vals) for (const lang of I.langs) {
  const n = I.name(lang, kind, v);
  ok(clean(n) && n !== 'undefined', `${lang} name ${kind} ${v}: ${n}`);
  if (lang === 'vi' && kind !== 'word') ok(n !== v, `vi name ${kind} ${v} is translated (${n})`);
  const want = lang === 'vi' ? DESIGN_VI[kind] : null;
  if (want && want[v]) eq(n, want[v], `${lang} ${kind} ${v} = DESIGN §E.6`);
}
eq(I.name('en', 'shape', 'rect'), 'rectangle', 'rect → rectangle');
eq(I.name('vi', 'color', 'red', { bare: true }), 'đỏ', 'bare colour option');
eq(I.name('en', 'animal', 'tiger', { size: 'big' }), 'big tiger cub', 'en animal with size');
eq(I.name('vi', 'animal', 'parrot', { size: 'small' }), 'con vẹt nhỏ', 'vi animal with size');
eq(I.name('vi', 'obj', 'lantern', { size: 'small' }), 'chiếc đèn lồng nhỏ', 'vi obj with size');
eq(I.name('en', 'obj', 'top', { size: 'big' }), 'big spinning top', 'en obj with size');
const DESIGN_EN_OBJ = { lantern: 'lantern', ball: 'ball', drum: 'drum', boat: 'boat', kite: 'kite', top: 'spinning top', bucket: 'bucket',
  umbrella: 'umbrella' };
for (const o of OBJECTS) eq(I.name('en', 'obj', o), DESIGN_EN_OBJ[o], `en obj ${o}`);
const DESIGN_EN_ANIMAL = { parrot: 'parrot', duck: 'duck', elephant: 'baby elephant', owl: 'owl', tiger: 'tiger cub',
  butterfly: 'butterfly', bee: 'bee', turtle: 'turtle' };   // DESIGN §E.6: a tiger cub, a baby elephant
for (const a of ANIMALS) eq(I.name('en', 'animal', a), DESIGN_EN_ANIMAL[a], `en animal ${a}`);
for (const a of ANIMALS) eq(I.name('en', 'word', a), a, `en initial word ${a}`);
for (let n = 0; n <= 20; n++) for (const lang of I.langs) ok(clean(I.name(lang, 'number', n)) && !/\d/.test(I.name(lang, 'number', n)), `${lang} number ${n} → a word`);
eq(I.name('vi', 'number', 15), 'mười lăm', 'vi 15');
eq(I.name('en', 'number', 12), 'twelve', 'en 12');
for (const L of LETTERS) { ok(clean(I.name('en', 'letter', L)), 'en letter ' + L); ok(clean(I.name('vi', 'letter', L)), 'vi letter ' + L); }
eq(I.name('vi', 'letter', 'B'), 'bờ', 'vi phonics B');
eq(I.name('vi', 'letter', 'K'), 'ca', 'vi phonics K');
eq(I.name('vi', 'letter', 'Ê'), 'ê', 'vi letter Ê');
eq(I.name('en', 'sum', '2+3'), 'two plus three', 'en sum');
eq(I.name('vi', 'diff', '7−2'), 'bảy trừ hai', 'vi diff');
eq(I.name('en', 'text', '4+1'), 'four plus one', 'text expr');
eq(I.name('vi', 'parity', 'even'), 'chẵn', 'vi even');
eq(I.name('en', 'dots', 3), 'three dots', 'dots');
eq(I.name('en', 'dots', 1), 'one dot', 'one dot');
eq(I.name('vi', 'dots', 4), 'bốn chấm', 'vi dots (DESIGN "chấm")');
eq(I.name('en', 'eggs', 3), 'three mangoes', 'eggs = mangoes (DESIGN §E.2)');
eq(I.name('en', 'eggs', 1), 'one mango', 'one mango');
eq(I.name('vi', 'eggs', 2), 'hai quả xoài', 'vi eggs "quả xoài"');
eq(I.name('vi', 'eggs', 1), 'một quả xoài', 'vi one mango "một quả xoài"');
eq(I.name('en', 'bunch', 3), 'three mangoes', 'bunch (old alias) → mangoes');
eq(I.name('vi', 'bunch', 4), 'bốn quả xoài', 'vi bunch (old alias) → quả xoài');
const EGGS_EN = ['', 'one mango', 'two mangoes', 'three mangoes', 'four mangoes', 'five mangoes'];
const EGGS_VI = ['', 'một quả xoài', 'hai quả xoài', 'ba quả xoài', 'bốn quả xoài', 'năm quả xoài'];
for (let n = 1; n <= 5; n++) { eq(I.name('en', 'eggs', n), EGGS_EN[n], `en eggs ${n}`); eq(I.name('vi', 'eggs', n), EGGS_VI[n], `vi eggs ${n}`); }
for (let n = 1; n <= 12; n++) for (const lang of I.langs) for (const k of ['dots', 'eggs', 'bunch']) ok(clean(I.name(lang, k, n)), `${lang} ${k} ${n}`);
// initial-topic default words
for (const lang of I.langs) for (const e of LP.WORDS[lang]) {
  ok(ANIMALS.includes(e.animal), `${lang} word ${e.word} is a DESIGN animal`);
  ok(!/^con /.test(e.word), `${lang} initial word ${e.word} has no classifier`);
  eq(I.initialOf(lang, e.animal).first, e.initial, `${lang} initialOf ${e.animal}`);
}
eq(I.initialOf('vi', 'duck').first, 'V', 'vi vịt → V (tone dropped)');
eq(I.initialOf('vi', 'parrot').first, 'V', 'vi vẹt → V (tone dropped, as content.js initialOf)');
eq(I.initialOf('vi', 'parrot').word, 'vẹt', 'vi parrot word "vẹt"');
eq(I.initialOf('vi', 'tiger').first, 'H', 'vi hổ → H (tone dropped, the ô keeps nothing extra)');
eq(I.initialOf('vi', 'tiger').word, 'hổ', 'vi tiger word "hổ"');
eq(I.initialOf('vi', 'elephant').first, 'V', 'vi voi → V');
eq(I.initialOf('en', 'elephant').first, 'E', 'en elephant → E');
eq(I.initialOf('en', 'parrot').first, 'P', 'en parrot → P');
eq(I.initialOf('en', 'tiger').word, 'tiger', 'en initial word "tiger" (not "tiger cub")');
eq(I.initialOf('vi', 'owl').first, 'C', 'vi cú → C (tone dropped)');
eq(I.initialOf('vi', 'butterfly').first, 'B', 'vi bướm → B');
eq(I.initialOf('vi', 'bee').first, 'O', 'vi ong → O');
eq(I.initialOf('vi', 'turtle').first, 'R', 'vi rùa → R');
eq(I.initialOf('en', 'owl').first, 'O', 'en owl → O');
const INITIALS = { en: { parrot: 'P', duck: 'D', elephant: 'E', owl: 'O', tiger: 'T', butterfly: 'B', bee: 'B', turtle: 'T' },
  vi: { parrot: 'V', duck: 'V', elephant: 'V', owl: 'C', tiger: 'H', butterfly: 'B', bee: 'O', turtle: 'R' } };
// = content.js LP.TOY_WORDS (the 'initial' topic)
const TOY_WORDS = { en: { parrot: 'parrot', duck: 'duck', elephant: 'elephant', owl: 'owl', tiger: 'tiger', butterfly: 'butterfly', bee: 'bee', turtle: 'turtle' },
  vi: { parrot: 'vẹt', duck: 'vịt', elephant: 'voi', owl: 'cú', tiger: 'hổ', butterfly: 'bướm', bee: 'ong', turtle: 'rùa' } };
// the content.js initials (its own initialOf) must be the i18n initials
if (contentSB && contentSB.LP.Content.initialOf) for (const lang of I.langs) for (const a of ANIMALS)
  eq(contentSB.LP.Content.initialOf(a, lang), INITIALS[lang][a], `content.js initialOf ${lang} ${a} = i18n initial`);
if (contentSB && contentSB.LP.TOY_WORDS && JSON.stringify(contentSB.LP.ANIMALS) === JSON.stringify(ANIMALS)) for (const lang of I.langs) for (const a of ANIMALS)
  eq(contentSB.LP.TOY_WORDS[lang] && contentSB.LP.TOY_WORDS[lang][a], TOY_WORDS[lang][a], `content.js LP.TOY_WORDS ${lang} ${a} = i18n word`);
for (const lang of I.langs) for (const a of ANIMALS) eq(I.name(lang, 'word', a), TOY_WORDS[lang][a], `${lang} word ${a} = LP.TOY_WORDS`);
for (const lang of I.langs) for (const a of ANIMALS) eq(I.initialOf(lang, a).first, INITIALS[lang][a], `${lang} initial of ${a}`);
for (const e of LP.WORDS.vi) ok(I.LETTER_VI[e.initial] != null, `vi initial ${e.initial} has a phonics name`);
eq(I.phrase('en', { nameKind: 'shape', nameValue: 'oval' }), 'the oval', 'phrase shape en');
eq(I.phrase('vi', { nameKind: 'animal', nameValue: 'butterfly' }), 'con bướm', 'phrase animal vi');
eq(I.phrase('en', { nameKind: 'size', nameValue: 'small', obj: 'lantern' }), 'the small lantern', 'phrase size of a lantern');
eq(I.phrase('vi', { nameKind: 'size', nameValue: 'small', obj: 'drum' }), 'cái trống nhỏ', 'phrase size vi');
eq(I.phrase('en', { nameKind: 'size', nameValue: 'big' }), 'the big one', 'phrase size, unknown thing');
eq(I.phrase('en', { nameKind: 'letter', nameValue: 'd' }), 'small d', 'phrase small letter');
eq(I.phrase('vi', { nameKind: 'letter', nameValue: 'D' }), 'chữ D', 'phrase letter vi');
eq(I.phrase('vi', 'number', 5), 'số năm', 'phrase number vi');
eq(I.phrase('en', { kind: 'obj', obj: 'kite', color: 'blue' }), 'the blue kite', 'phrase of a piece thing');
eq(I.phrase('vi', { kind: 'obj', obj: 'bucket', color: 'red' }), 'cái xô màu đỏ', 'vi phrase "cái xô màu đỏ" (REQUIREMENT)');
eq(I.phrase('vi', { id: 'c', thing: { kind: 'color', color: 'green' } }), 'màu xanh lá', 'phrase of a Talk choice (aria label)');

section('piecePhrase for every piece kind × value');
for (const lang of I.langs) {
  for (const o of OBJECTS) for (const c of COLORS) {
    const p = I.piecePhrase(lang, { kind: 'obj', obj: o, color: c });
    eq(p, lang === 'en' ? 'the ' + c + ' ' + I.name('en', 'obj', o) : I.name('vi', 'obj', o) + ' ' + I.name('vi', 'color', c), `${lang} obj ${o} ${c}`);
    for (const big of [true, false]) {
      const q = I.piecePhrase(lang, { kind: 'obj', obj: o, color: c, big, nameKind: 'size', nameValue: big ? 'big' : 'small' });
      ok(clean(q) && q.includes(I.name(lang, 'size', big ? 'big' : 'small')) && !q.includes(I.name(lang, 'hue', c)), `${lang} size obj ${o} ${big}: ${q}`);
    }
  }
  for (const s of SHAPES) for (const c of COLORS) {
    eq(I.piecePhrase(lang, { kind: 'shape', shape: s, color: c }), lang === 'en' ? 'the ' + I.name('en', 'shape', s) : I.name('vi', 'shape', s), `${lang} shape ${s} (one-colour round: no colour)`);
    const p = I.piecePhrase(lang, { kind: 'shape', shape: s, color: c }, { color: true });
    ok(clean(p) && p.includes(I.name(lang, 'shape', s)) && p.includes(I.name(lang, 'color', c)), `${lang} shape ${s} ${c} with colour: ${p}`);
  }
  for (const a of ANIMALS) eq(I.piecePhrase(lang, { kind: 'animal', animal: a }), (lang === 'en' ? 'the ' : '') + I.name(lang, 'animal', a), `${lang} animal ${a}`);
  for (let n = 1; n <= 12; n++) {
    eq(I.piecePhrase(lang, { kind: 'bunch', n }), I.name(lang, 'bunch', n), `${lang} bunch ${n}`);
    eq(I.piecePhrase(lang, { kind: 'eggs', n }), I.name(lang, 'eggs', n), `${lang} eggs ${n}`);
    eq(I.piecePhrase(lang, { kind: 'dots', n }), I.name(lang, 'dots', n), `${lang} dots ${n}`);
  }
  for (const L of LETTERS) ok(clean(I.piecePhrase(lang, { kind: 'glyph', text: L })) && clean(I.piecePhrase(lang, { kind: 'glyph', text: L.toLowerCase() })), `${lang} glyph ${L}`);
  for (let n = 0; n <= 20; n++) ok(clean(I.piecePhrase(lang, { kind: 'glyph', text: String(n) })), `${lang} glyph ${n}`);
}
eq(I.piecePhrase('en', { kind: 'obj', obj: 'umbrella' }, { art: 'a', color: false }), 'an umbrella', '"an umbrella"');
eq(I.piecePhrase('en', { kind: 'obj', obj: 'umbrella', color: 'red' }, { art: 'a' }), 'a red umbrella', '"a red umbrella"');
eq(I.piecePhrase('en', { kind: 'obj', obj: 'drum', color: 'orange' }, { art: 'a' }), 'an orange drum', '"an orange drum"');
eq(I.piecePhrase('en', { kind: 'obj', obj: 'top', color: 'orange' }, { art: 'a' }), 'an orange spinning top', '"an orange spinning top"');
eq(I.piecePhrase('vi', { kind: 'obj', obj: 'umbrella', color: 'orange' }), 'cái ô màu cam', 'vi umbrella with colour');
eq(I.piecePhrase('vi', { kind: 'obj', obj: 'lantern', color: 'yellow' }), 'chiếc đèn lồng màu vàng', 'vi lantern with colour');
eq(I.piecePhrase('en', { kind: 'obj', obj: 'lantern', color: 'red' }, { art: 'a' }), 'a red lantern', '"a red lantern"');
eq(I.piecePhrase('en', { kind: 'animal', animal: 'elephant' }, { art: 'a' }), 'a baby elephant', '"a baby elephant"');
eq(I.piecePhrase('vi', { kind: 'obj', obj: 'top', color: 'red' }), 'con quay màu đỏ', 'vi top with colour');
eq(I.piecePhrase('vi', { kind: 'obj', obj: 'ball', color: 'pink' }), 'quả bóng màu hồng', 'vi ball with colour');
eq(I.piecePhrase('vi', { kind: 'obj', obj: 'drum', color: 'green' }), 'cái trống màu xanh lá', 'vi drum with colour');
eq(I.piecePhrase('vi', { kind: 'obj', obj: 'boat', color: 'blue' }), 'chiếc thuyền màu xanh dương', 'vi boat with colour');
eq(I.piecePhrase('en', { kind: 'animal', animal: 'owl' }, { art: 'a' }), 'an owl', '"an owl"');
eq(I.piecePhrase('en', { kind: 'animal', animal: 'turtle' }, { art: 'a' }), 'a turtle', '"a turtle"');
eq(I.piecePhrase('en', { kind: 'eggs' }), 'the mango piece', 'mango piece without n');
eq(I.piecePhrase('vi', { kind: 'eggs' }), 'mảnh có quả xoài', 'vi mango piece without n');
eq(I.piecePhrase('en', { kind: 'glyph', text: 'B' }), 'letter B', 'glyph letter');
eq(I.piecePhrase('en', { kind: 'glyph', text: 'b' }), 'small b', 'glyph small letter');
eq(I.piecePhrase('vi', { kind: 'glyph', text: 'b' }), 'chữ b thường', 'vi glyph small letter');
eq(I.piecePhrase('vi', { kind: 'glyph', text: '7' }), 'số bảy', 'vi glyph number');
eq(I.piecePhrase('en', { kind: 'glyph', text: '7' }, { bare: true }), 'seven', 'glyph number bare');
eq(I.piecePhrase('en', {}), '', 'unknown thing → ""');
eq(I.piecePhrase('en', null), '', 'null thing → ""');

section('words() — accepted spoken forms (digits, no diacritics), matched back by the matcher');
function ch(lang, kind, values) { return values.map(v => ({ id: String(v), words: I.words(lang, kind, v) })); }
const colEn = ch('en', 'color', ['red', 'blue', 'green', 'pink']);
const MATCH_CASES = { color: COLORS, shape: SHAPES.filter(s => s !== 'rect'), size: ['big', 'small'], animal: ANIMALS, obj: OBJECTS, parity: ['odd', 'even'] };
for (const [kind, vals] of Object.entries(NAME_CASES)) for (const lang of I.langs) for (const v of vals) {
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
for (const kind of ['obj', 'animal', 'color', 'shape', 'size']) for (const v of NAME_CASES[kind]) {
  const ws = I.words('vi', kind, v);
  ok(ws.some(w => !VI_DIACRITIC.test(w)), `vi words ${kind} ${v} has a diacritic-free form (${ws.filter(w => !VI_DIACRITIC.test(w)).slice(0, 3)})`);
  for (const w of ws) ok(ws.includes(I.stripMarks(w)), `vi words ${kind} ${v}: "${w}" also without marks`);
}
for (let n = 0; n <= 20; n++) for (const lang of I.langs) {
  const ws = I.words(lang, 'number', n);
  ok(ws.includes(String(n)), `${lang} number ${n} accepts the digit`);
  if (n > 0) ok(ws.includes(I.stripMarks(I.name(lang, 'number', n))), `${lang} number ${n} accepts the no-diacritic word`);
}
const animEn = ch('en', 'animal', ANIMALS), animVi = ch('vi', 'animal', ANIMALS);
for (const a of ANIMALS) {
  eq(V.match(['the ' + I.name('en', 'animal', a) + '!'], animEn), a, `en "the ${a}!"`);
  const vi = I.name('vi', 'animal', a);
  eq(V.match([vi.replace(/^con /, '')], animVi), a, `vi bare "${vi.replace(/^con /, '')}" → ${a}`);
  eq(V.match(['là ' + vi + ' đó'], animVi), a, `vi "là ${vi} đó" → ${a}`);
  eq(V.match([I.stripMarks(vi)], animVi), a, `vi no diacritics "${I.stripMarks(vi)}" → ${a}`);
}
for (const [said, want] of [['vẹt', 'parrot'], ['con vẹt', 'parrot'], ['chú vẹt', 'parrot'], ['vet', 'parrot'], ['chim vẹt', 'parrot'],
  ['vit', 'duck'], ['vịt con', 'duck'], ['voi', 'elephant'], ['con voi', 'elephant'], ['con voi con', 'elephant'], ['voi con', 'elephant'],
  ['cú', 'owl'], ['con cu', 'owl'], ['cú mèo', 'owl'], ['con cú mèo', 'owl'], ['hổ', 'tiger'], ['ho', 'tiger'], ['con hổ', 'tiger'],
  ['hổ con', 'tiger'], ['con hổ con', 'tiger'], ['con ho con', 'tiger'], ['cọp', 'tiger'], ['con cọp', 'tiger'], ['bướm', 'butterfly'],
  ['buom', 'butterfly'], ['bươm bướm', 'butterfly'], ['ong', 'bee'], ['con ong', 'bee'], ['ong mật', 'bee'], ['rùa', 'turtle'],
  ['con rua', 'turtle'], ['là con hổ con đó', 'tiger'], ['là con voi đó', 'elephant'], ['con ong nhỏ xíu', 'bee']])
  eq(V.match([said], animVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['parrot', 'parrot'], ['a parrot', 'parrot'], ['bird', 'parrot'], ['a polly', 'parrot'], ['duck', 'duck'],
  ['duckling', 'duck'], ['elephant', 'elephant'], ['the baby elephant', 'elephant'], ['an elephant', 'elephant'], ['owl', 'owl'],
  ['an owl', 'owl'], ['tiger', 'tiger'], ['a tiger cub', 'tiger'], ['the baby tiger', 'tiger'], ['cub', 'tiger'], ['roar', 'tiger'],
  ['butterfly', 'butterfly'], ['the butterflies', 'butterfly'], ['bee', 'bee'], ['a bumblebee', 'bee'], ['honey bee', 'bee'],
  ['turtle', 'turtle'], ['a tortoise', 'turtle']])
  eq(V.match([said], animEn), want, `en "${said}" → ${want}`);
const objVi = ch('vi', 'obj', OBJECTS), objEn = ch('en', 'obj', OBJECTS);
for (const [said, want] of [['cái xô', 'bucket'], ['xô', 'bucket'], ['cai xo', 'bucket'], ['cái thùng', 'bucket'], ['thùng', 'bucket'],
  ['đèn lồng', 'lantern'], ['den long', 'lantern'], ['chiếc đèn lồng', 'lantern'], ['chiec den long', 'lantern'], ['lồng đèn', 'lantern'],
  ['đèn', 'lantern'], ['cái đèn', 'lantern'], ['đèn trung thu', 'lantern'], ['cái đèn lồng màu đỏ', 'lantern'],
  ['quả bóng', 'ball'], ['qua bong', 'ball'], ['bóng', 'ball'], ['trái banh', 'ball'], ['banh', 'ball'],
  ['cái trống', 'drum'], ['trống', 'drum'], ['cai trong', 'drum'], ['chiếc thuyền', 'boat'], ['thuyen', 'boat'], ['thuyền buồm', 'boat'],
  ['tàu', 'boat'], ['con diều', 'kite'], ['dieu', 'kite'], ['con quay', 'top'], ['quay', 'top'], ['con vụ', 'top'],
  ['cái ô', 'umbrella'], ['cai o', 'umbrella'], ['ô', 'umbrella'], ['chiếc ô', 'umbrella'], ['cây dù', 'umbrella'], ['dù', 'umbrella'],
  ['là chiếc đèn lồng đó', 'lantern'], ['là cái ô đó', 'umbrella']])
  eq(V.match([said], objVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['the red bucket', 'bucket'], ['a pail', 'bucket'], ['lantern', 'lantern'], ['a paper lantern', 'lantern'],
  ['the lamp', 'lantern'], ['ball', 'ball'], ['a bouncy ball', 'ball'], ['drum', 'drum'], ['the drums', 'drum'], ['boat', 'boat'],
  ['a sailboat', 'boat'], ['ship', 'boat'], ['top', 'top'], ['spinning top', 'top'], ['the spinning top', 'top'], ['a spinner', 'top'],
  ['kite', 'kite'], ['umbrella', 'umbrella'], ['an umbrella', 'umbrella'], ['a brolly', 'umbrella'], ['an orange umbrella', 'umbrella'],
  ['the red lantern', 'lantern'], ['a blue ball', 'ball']])
  eq(V.match([said], objEn), want, `en "${said}" → ${want}`);
eq(V.match(['con'], animVi), null, 'vi "con" alone matches nothing');
eq(V.match(['xanh'], ch('vi', 'color', COLORS)), null, '"xanh" alone is ambiguous');
eq(V.match(['màu xanh dương'], ch('vi', 'color', COLORS)), 'blue', 'vi "màu xanh dương"');
eq(V.match(['mau do'], ch('vi', 'color', COLORS)), 'red', 'vi no-diacritic "mau do"');
eq(V.match(['chiếc đèn lồng màu đỏ'], ch('vi', 'color', COLORS)), 'red', 'vi "chiếc đèn lồng màu đỏ" → red');
eq(V.match(['the red lantern'], ch('en', 'color', COLORS)), 'red', 'en "the red lantern" → red');
eq(V.match(['ba'], ch('vi', 'number', [3, 5, 12])), '3', '"ba" → 3');
eq(V.match(['muoi hai'], ch('vi', 'number', [3, 5, 12])), '12', '"muoi hai" → 12');
eq(V.match(['I think five'], ch('en', 'number', [3, 5, 12])), '5', '"I think five"');
eq(V.match(['three mangoes'], ch('en', 'number', [2, 3, 4])), '3', 'en "three mangoes" → 3');
eq(V.match(['ba quả xoài'], ch('vi', 'number', [2, 3, 4])), '3', 'vi "ba quả xoài" → 3');
eq(V.match(['ba qua xoai'], ch('vi', 'eggs', [2, 3, 4])), '3', 'vi mangoes no diacritics "ba qua xoai" → 3');
eq(V.match(['bốn xoài'], ch('vi', 'eggs', [2, 3, 4])), '4', 'vi "bốn xoài" (no classifier) → 4');
eq(V.match(['hai trái xoài'], ch('vi', 'eggs', [2, 3, 4])), '2', 'vi Southern "hai trái xoài" → 2');
eq(V.match(['four ripe mangoes'], ch('en', 'eggs', [2, 3, 4])), '4', 'en "four ripe mangoes" → 4');
ok(I.words('vi', 'eggs', 3).includes('3') && I.words('vi', 'eggs', 3).includes('ba qua xoai'), 'words eggs: digit + no-diacritic form');
for (const lang of I.langs) for (let n = 1; n <= 5; n++) {
  const set = ch(lang, 'eggs', [1, 2, 3, 4, 5]);
  for (const w of I.words(lang, 'eggs', n)) eq(V.match([w], set), String(n), `${lang} eggs accepted form "${w}" → ${n}`);
}
eq(V.match(['bốn chấm'], ch('vi', 'dots', [2, 4, 6])), '4', 'vi "bốn chấm" → 4');
eq(V.match(['7'], ch('en', 'number', [6, 7, 8])), '7', 'digit transcript "7"');
eq(V.match(['không biết'], ch('vi', 'number', [0, 1])), null, '"không biết" is not 0');
eq(V.match(['số chẵn'], ch('vi', 'parity', ['odd', 'even'])), 'even', '"số chẵn"');
eq(V.match(['bee'], ch('en', 'letter', ['A', 'B', 'C'])), 'B', '"bee" → B');
eq(V.match(['chữ tờ'], ch('vi', 'letter', ['B', 'C', 'T'])), 'T', '"chữ tờ" → T');
eq(V.match(['two plus three'], ch('en', 'sum', ['2+3', '1+1'])), '2+3', 'en sum spoken');
eq(V.match(['nhỏ xíu'], ch('vi', 'size', ['big', 'small'])), 'small', 'vi small');
eq(V.match(['ngôi sao'], ch('vi', 'shape', ['star', 'heart', 'circle'])), 'star', 'vi "ngôi sao"');
eq(V.match(['trai tim'], ch('vi', 'shape', ['star', 'heart', 'circle'])), 'heart', 'vi "trai tim"');
eq(V.match(['elephant'], [{ id: 'c', kind: 'animal', value: 'elephant' }, { id: 'p', kind: 'animal', value: 'tiger' }], 'en'), 'c', '{id,kind,value} choices');
eq(V.match(['mango'], colEn), null, 'unrelated → null');
eq(V.match([null, undefined], colEn), null, 'garbage transcripts → null');

section('game lines: sayPickup / sayTap / sayPlaced / sayWrong / sayCount / sayCountRun / sayCountDone');
const wcan = (c, extra) => Object.assign({ kind: 'obj', obj: 'ball', color: c, nameKind: 'color', nameValue: c }, extra || {});   // a ball
const bkt = (c) => ({ kind: 'obj', obj: 'bucket', color: c, nameKind: 'color', nameValue: c });
const tile = (s, c) => ({ kind: 'shape', shape: s, color: c, nameKind: 'shape', nameValue: s });
const ani = (a) => ({ kind: 'animal', animal: a, nameKind: 'animal', nameValue: a });
const bunch = (n) => ({ kind: 'bunch', n, nameKind: 'number', nameValue: n });   // the old name: must still say mangoes
const eggs = (n) => ({ kind: 'eggs', n, nameKind: 'number', nameValue: n });
const dots = (n) => ({ kind: 'dots', n, nameKind: 'number', nameValue: n });
const glyph = (t, nk) => ({ kind: 'glyph', text: String(t), nameKind: nk || (/\d/.test(t) ? 'number' : 'letter'), nameValue: /\d/.test(t) ? +t : t });
const sized = (o, big) => ({ kind: 'obj', obj: o, color: 'red', big, nameKind: 'size', nameValue: big ? 'big' : 'small' });
// pickup — DESIGN §6 examples
eq(I.sayPickup('en', { thing: wcan('red'), topic: 'colors', params: { color: 'red' } }), 'The red ball!', 'pickup "The red ball!"');
eq(I.sayPickup('vi', { thing: wcan('red'), topic: 'colors' }), 'Quả bóng màu đỏ!', 'vi pickup ball');
eq(I.sayPickup('en', { thing: bkt('red'), topic: 'colors', params: { color: 'red' } }), 'The red bucket!', 'pickup "The red bucket!" (REQUIREMENT)');
eq(I.sayPickup('vi', { thing: bkt('red'), topic: 'colors' }), 'Cái xô màu đỏ!', 'vi pickup "Cái xô màu đỏ!" (REQUIREMENT)');
eq(I.sayPickup('en', { thing: { kind: 'obj', obj: 'drum', color: 'yellow', nameKind: 'color', nameValue: 'yellow' }, topic: 'colors' }), 'The yellow drum!', 'pickup drum');
eq(I.sayPickup('vi', { thing: { kind: 'obj', obj: 'umbrella', color: 'blue', nameKind: 'color', nameValue: 'blue' }, topic: 'colors' }), 'Cái ô màu xanh dương!', 'vi pickup umbrella');
eq(I.sayPickup('en', { thing: { kind: 'obj', obj: 'top', color: 'red', nameKind: 'color', nameValue: 'red' }, topic: 'colors' }), 'The red spinning top!', 'pickup spinning top');
eq(I.sayPickup('vi', { thing: { kind: 'obj', obj: 'lantern', color: 'pink', nameKind: 'color', nameValue: 'pink' }, topic: 'colors' }), 'Chiếc đèn lồng màu hồng!', 'vi pickup car');
eq(I.sayPickup('vi', { thing: { kind: 'obj', obj: 'boat', color: 'green', nameKind: 'color', nameValue: 'green' }, topic: 'colors' }), 'Chiếc thuyền màu xanh lá!', 'vi pickup boat');
eq(I.sayPickup('en', { thing: tile('triangle', 'red'), topic: 'shapes', params: { shape: 'triangle' } }), 'The triangle!', 'pickup "The triangle!" (DESIGN)');
eq(I.sayPickup('en', { thing: tile('star', 'blue'), topic: 'shapes', params: { shape: 'star', color: 'blue' } }), 'The blue star!', 'pickup shapes5 says the colour');
eq(I.sayPickup('vi', { thing: tile('star', 'blue'), topic: 'shapes', promptKey: 'p.shapes5' }), 'Ngôi sao màu xanh dương!', 'vi pickup shapes5');
eq(I.sayPickup('en', { thing: eggs(3), topic: 'count' }), 'Three mangoes!', 'pickup "Three mangoes!" (kind eggs = mangoes)');
eq(I.sayPickup('vi', { thing: eggs(3), topic: 'count' }), 'Ba quả xoài!', 'vi pickup mangoes');
eq(I.sayPickup('en', { thing: bunch(2), topic: 'count' }), 'Two mangoes!', 'pickup of an old bunch thing → mangoes');
eq(I.sayPickup('en', { thing: eggs(1), topic: 'count' }), 'One mango!', 'pickup one mango');
// content.js gives mango pieces kind/nameKind 'eggs' (DESIGN §E.2): every line must handle that too
const eggsK = (n) => ({ kind: 'eggs', n, nameKind: 'eggs', nameValue: n });
eq(I.sayPickup('vi', { thing: eggsK(4), topic: 'count' }), 'Bốn quả xoài!', 'pickup eggs with nameKind eggs');
eq(I.sayPlaced('vi', { thing: eggsK(2), topic: 'count', count: { n: 2 } }), 'Một, hai quả xoài!', 'placed eggs nameKind eggs → count run');
eq(I.sayWrong('en', { thing: eggsK(5), got: { nameKind: 'eggs', nameValue: 5 }, want: { nameKind: 'eggs', nameValue: 2 }, topic: 'count', params: { n: 2, kind: 'eggs' } }, r0),
  'That one has five mangoes. Let’s find two mangoes!', 'wrong eggs nameKind eggs');
eq(I.phrase('en', { nameKind: 'eggs', nameValue: 3 }), 'three mangoes', 'phrase {nameKind eggs}');
eq(I.talkWrong('vi', { thing: eggsK(3) }), 'Là số ba đó! Bé cố gắng lắm!', 'talkWrong eggs nameKind eggs');
ok(I.choiceWords('vi', { id: 'x', thing: eggsK(3) }).includes('ba'), 'choiceWords eggs nameKind eggs');
eq(I.sayPickup('en', { thing: dots(1), topic: 'count' }), 'One dot!', 'pickup one dot');
eq(I.sayPickup('en', { thing: ani('tiger'), topic: 'animals' }), 'The tiger cub!', 'pickup "The tiger cub!" (DESIGN)');
eq(I.sayPickup('vi', { thing: ani('elephant'), topic: 'animals' }), 'Con voi con!', 'vi pickup baby elephant');
eq(I.sayPickup('vi', { thing: ani('tiger'), topic: 'animals' }), 'Con hổ con!', 'vi pickup tiger cub');
eq(I.sayPickup('vi', { thing: ani('owl'), topic: 'animals' }), 'Con cú!', 'vi pickup owl');
eq(I.sayPickup('vi', { thing: ani('butterfly'), topic: 'animals' }), 'Con bướm!', 'vi pickup butterfly');
eq(I.sayPickup('en', { thing: ani('bee'), topic: 'animals' }), 'The bee!', 'pickup bee');
eq(I.sayPickup('en', { thing: glyph('B'), topic: 'letters' }), 'Letter B!', 'pickup letter');
eq(I.sayPickup('vi', { thing: glyph('b'), topic: 'lower' }), 'Chữ b thường!', 'vi pickup small letter');
eq(I.sayPickup('en', { thing: glyph('5'), topic: 'add', params: { a: 2, b: 3 } }), 'Five!', 'pickup number');
eq(I.sayPickup('en', { thing: sized('lantern', true), topic: 'size', params: { size: 'big', obj: 'lantern' } }), 'The big lantern!', 'pickup size');
eq(I.sayPickup('vi', { thing: sized('umbrella', false), topic: 'size' }), 'Cái ô nhỏ!', 'vi pickup size');
eq(I.sayPickup('en', { thing: wcan('blue') }), 'The blue ball!', 'pickup without topic');
ok(clean(I.sayPickup('en', {})) && clean(I.sayPickup('vi', null)), 'pickup of garbage → a clean praise');
eq(I.sayTap('en', { thing: wcan('red') }, () => 0.5), 'Look, the red ball!', 'tap names the piece');
eq(I.sayTap('vi', { thing: wcan('red') }, () => 0.9), 'Đây là quả bóng màu đỏ nè!', 'vi tap');
// placed
eq(I.sayPlaced('en', { thing: wcan('red'), topic: 'colors' }, r0), 'Clack! The red ball fits!', 'placed "Clack! The red ball fits!"');
eq(I.sayPlaced('vi', { thing: wcan('red'), topic: 'colors' }, r0), 'Cạch! Quả bóng màu đỏ vừa khít rồi!', 'vi placed');
eq(I.sayPlaced('en', { thing: eggs(3), topic: 'count', count: { n: 3 } }), 'One, two, three mangoes!', 'placed mangoes → count run (DESIGN §E.6)');
eq(I.sayPlaced('vi', { thing: eggs(3), topic: 'count', count: { n: 3 } }), 'Một, hai, ba quả xoài!', 'vi count run (DESIGN §E.6)');
eq(I.sayPlaced('en', { thing: bunch(2), topic: 'count', count: { n: 2 } }), 'One, two mangoes!', 'placed old bunch → mangoes count run');
eq(I.sayPlaced('en', { thing: dots(4), topic: 'count' }), 'One, two, three, four dots!', 'placed dots → count run');
eq(I.sayPlaced('en', { thing: glyph('5'), topic: 'add', params: { a: 2, b: 3 } }, r0), 'Five! 2\u00a0+\u00a03 is five!', 'placed sum');
eq(I.sayPlaced('vi', { thing: glyph('4'), topic: 'sub', params: { a: 7, b: 3 } }, r0), 'Bốn! 7\u00a0−\u00a03 bằng bốn!', 'vi placed diff');
eq(I.sayPlaced('en', { thing: glyph('7'), topic: 'oddeven', params: { parity: 'odd' } }, r0), 'Seven is odd!', 'placed parity');
eq(I.sayPlaced('en', { thing: ani('tiger'), topic: 'initial', params: { letter: 'T' } }, r0), 'T is for tiger!', 'placed initial (EN word "tiger", not "tiger cub")');
eq(I.sayPlaced('vi', { thing: ani('elephant'), topic: 'initial' }, r0), 'Chữ V, voi!', 'vi placed initial');
eq(I.sayPlaced('vi', { thing: ani('tiger'), topic: 'initial' }, r0), 'Chữ H, hổ!', 'vi placed initial hổ');
eq(I.sayPlaced('en', { thing: ani('owl'), topic: 'initial' }, r0), 'O is for owl!', 'placed initial owl');
eq(I.sayPlaced('en', { thing: glyph('B'), topic: 'letters' }, r0), 'Clack! Letter B!', 'placed letter');
eq(I.sayPlaced('en', { thing: ani('duck'), topic: 'animals' }, r0), 'Clack! The duck fits!', 'placed animal');
eq(I.sayPlaced('en', { thing: sized('top', false), topic: 'size' }, r0), 'Clack! The small spinning top fits!', 'placed size');
eq(I.sayPlaced('en', {}, r0), 'Clack! It fits!', 'placed garbage → placed.any');
eq(I.sayPlaced('en', { thing: wcan('red'), topic: 'colors', named: true }, r0), 'Clack! It fits!', 'placed after the pickup named it → short line');
eq(I.sayPlaced('vi', { thing: ani('turtle'), topic: 'animals', named: true }, r0), 'Cạch! Vừa khít rồi!', 'vi placed after the name → short line');
eq(I.sayPlaced('en', { thing: eggs(3), topic: 'count', count: { n: 3 }, named: true }), 'One, two, three mangoes!', 'named count piece: the count run stays');
// wrong — never negative, names what was dropped, then the goal
const W = (lang, thing, gotK, gotV, wantK, wantV, topic, params) => I.sayWrong(lang, { thing, got: { nameKind: gotK, nameValue: gotV }, want: { nameKind: wantK, nameValue: wantV }, topic, params: params || {} }, r0);
eq(W('en', { kind: 'obj', obj: 'lantern', color: 'blue' }, 'color', 'blue', 'color', 'red', 'colors', { color: 'red' }), 'That’s the blue lantern. Let’s find the red one!', 'wrong colour (REQUIREMENT)');
eq(W('vi', { kind: 'obj', obj: 'lantern', color: 'blue' }, 'color', 'blue', 'color', 'red', 'colors', { color: 'red' }), 'Đây là chiếc đèn lồng màu xanh dương. Mình tìm mảnh màu đỏ nhé!', 'vi wrong colour (REQUIREMENT)');
eq(W('vi', { kind: 'obj', obj: 'kite', color: 'blue' }, 'color', 'blue', 'color', 'red', 'colors', { color: 'red' }), 'Đây là con diều màu xanh dương. Mình tìm mảnh màu đỏ nhé!', 'vi wrong colour kite');
eq(W('en', tile('circle', 'red'), 'shape', 'circle', 'shape', 'triangle', 'shapes', { shape: 'triangle' }), 'That’s the circle. Let’s find the triangle!', 'wrong shape');
eq(W('en', tile('star', 'red'), 'shape', 'star', 'shape', 'star', 'shapes', { shape: 'star', color: 'blue' }), 'That’s the red star. Let’s find the blue star!', 'wrong shapes5 (same shape, other colour)');
eq(W('vi', tile('heart', 'green'), 'shape', 'heart', 'shape', 'star', 'shapes', { shape: 'star', color: 'blue' }), 'Đây là trái tim màu xanh lá. Mình tìm ngôi sao màu xanh dương nhé!', 'vi wrong shapes5');
eq(W('en', sized('ball', false), 'size', 'small', 'size', 'big', 'size', { size: 'big', obj: 'ball' }), 'That’s the small ball. Let’s find the big one!', 'wrong size');
eq(W('vi', sized('ball', false), 'size', 'small', 'size', 'big', 'size', { size: 'big', obj: 'ball' }), 'Đây là quả bóng nhỏ. Mình tìm quả bóng to nhé!', 'vi wrong size');
eq(W('en', ani('parrot'), 'animal', 'parrot', 'animal', 'tiger', 'animals', { animal: 'tiger' }), 'That’s the parrot. Let’s find the tiger cub!', 'wrong animal');
eq(W('vi', ani('duck'), 'animal', 'duck', 'animal', 'turtle', 'animals', { animal: 'turtle' }), 'Đây là con vịt. Mình tìm con rùa nhé!', 'vi wrong animal');
eq(W('en', eggs(4), 'number', 4, 'number', 3, 'count', { n: 3 }), 'That one has four mangoes. Let’s find three mangoes!', 'wrong count');
eq(W('vi', eggs(4), 'number', 4, 'number', 3, 'count', { n: 3 }), 'Mảnh này có bốn quả xoài. Mình tìm mảnh có ba quả xoài nhé!', 'vi wrong count mangoes');
eq(W('vi', dots(6), 'number', 6, 'number', 2, 'count', { n: 2, kind: 'dots' }), 'Mảnh này có sáu chấm. Mình tìm mảnh có hai chấm nhé!', 'vi wrong count dots');
eq(W('en', glyph('D'), 'letter', 'D', 'letter', 'B', 'letters', { letter: 'B' }), 'That’s letter D. Let’s find letter B!', 'wrong letter');
eq(W('en', glyph('6'), 'number', 6, 'sum', '2+3', 'add', { a: 2, b: 3 }), 'That’s number six. Let’s count again!', 'wrong maths never names the answer');
ok(!/five/.test(W('en', glyph('6'), 'number', 6, 'number', 5, 'add', { a: 2, b: 3 })), 'wrong add does not say the answer');
eq(W('en', glyph('4'), 'number', 4, 'parity', 'odd', 'oddeven', { parity: 'odd' }), 'Four is even! Let’s look for another one!', 'wrong parity');
eq(W('en', ani('duck'), 'animal', 'duck', 'letter', 'B', 'initial', { letter: 'B' }), 'Duck starts with D! Let’s look again!', 'wrong initial');
eq(W('vi', ani('elephant'), 'animal', 'elephant', 'letter', 'H', 'initial', { letter: 'H' }), 'Voi bắt đầu bằng chữ V! Mình tìm lại nhé!', 'vi wrong initial');
ok(I.raw('en', 'wrong.any').includes(I.sayWrong('en', {}, r0)), 'wrong garbage → wrong.any');
// a distractor (another object in an unused colour) in a colours round
eq(W('en', { kind: 'obj', obj: 'drum', color: 'green' }, 'color', 'green', 'color', 'yellow', 'colors', { color: 'yellow' }), 'That’s the green drum. Let’s find the yellow one!', 'wrong distractor');
// sweeps: every piece × every want, every wording
const PIECES = [].concat(OBJECTS.flatMap(o => COLORS.map(c => ({ t: { kind: 'obj', obj: o, color: c, nameKind: 'color', nameValue: c }, topic: 'colors' }))),
  SHAPES.flatMap(s => COLORS.map(c => ({ t: tile(s, c), topic: 'shapes' }))),
  OBJECTS.flatMap(o => [true, false].map(b => ({ t: sized(o, b), topic: 'size' }))),
  ANIMALS.map(a => ({ t: ani(a), topic: 'animals' })), ANIMALS.map(a => ({ t: ani(a), topic: 'initial' })),
  [1, 2, 3, 4, 5].map(n => ({ t: eggs(n), topic: 'count' })), [1, 2, 3, 4, 5].map(n => ({ t: bunch(n), topic: 'count' })), Array.from({ length: 12 }, (_, i) => ({ t: dots(i + 1), topic: 'count' })),
  LETTERS.map(L => ({ t: glyph(L), topic: 'letters' })), LETTERS.map(L => ({ t: glyph(L.toLowerCase()), topic: 'lower' })),
  Array.from({ length: 21 }, (_, n) => ({ t: glyph(String(n)), topic: ['add', 'sub', 'oddeven'][n % 3] })));
const WANTS = { colors: ['color', COLORS], shapes: ['shape', SHAPES], size: ['size', ['big', 'small']], animals: ['animal', ANIMALS],
  initial: ['letter', ['D', 'C', 'V', 'B']], count: ['number', [1, 3, 5, 10]], letters: ['letter', ['B', 'M']], lower: ['letter', ['b', 'm']],
  add: ['sum', ['2+3']], sub: ['diff', ['7−2']], oddeven: ['parity', ['odd', 'even']] };
let nLines = 0;
for (const lang of I.langs) for (const p of PIECES) {
  const params = { color: 'red', shape: 'star', size: 'big', obj: p.t.obj, animal: 'tiger', n: 3, letter: 'B', a: 2, b: 3, parity: 'odd', kind: p.t.kind };
  for (let v = 0; v < 3; v++) {
    const rng = () => (v + 0.5) / 3;
    const e = { thing: p.t, topic: p.topic, params, count: p.t.n ? { n: p.t.n } : undefined };
    for (const [fn, s] of [['pickup', I.sayPickup(lang, e, rng)], ['tap', I.sayTap(lang, e, rng)], ['placed', I.sayPlaced(lang, e, rng)]]) {
      nLines++;
      ok(clean(s) && positive(s), `${lang} ${fn} ${p.topic} ${JSON.stringify(p.t)} [${v}]: ${s}`);
      if (fn === 'pickup') ok(s !== I.t(lang, 'praise', null, rng) || !p.t.kind, `${lang} pickup names the piece: ${s}`);
    }
    const [wk, wvals] = WANTS[p.topic];
    for (const wv of wvals) {
      const s = I.sayWrong(lang, Object.assign({ got: { nameKind: p.t.nameKind, nameValue: p.t.nameValue }, want: { nameKind: wk, nameValue: wv } }, e), rng);
      nLines++;
      ok(clean(s) && positive(s), `${lang} wrong ${p.topic} ${JSON.stringify(p.t)} want ${wk}/${wv} [${v}]: ${s}`);
    }
  }
}
ok(nLines > 3000, `game-line sweep size ${nLines}`);
// counting aloud
eq(I.sayCount('en', 3), 'Three!', 'sayCount en');
eq(I.sayCount('vi', 3), 'Ba!', 'sayCount vi');
eq(I.sayCount('en', 0), 'Zero!', 'sayCount 0');
eq(I.sayCount('vi', 15), 'Mười lăm!', 'sayCount 15');
eq(I.sayCount('en', 25), 'Twenty-five!'.replace('Twenty-five', '25'), 'sayCount beyond 20 → digits');
eq(I.sayCountRun('en', 3, 'eggs'), 'One, two, three mangoes!', 'count run (DESIGN §E.6)');
eq(I.sayCountRun('vi', 3, 'eggs'), 'Một, hai, ba quả xoài!', 'vi count run (DESIGN §E.6)');
eq(I.sayCountRun('en', 3, 'bunch'), 'One, two, three mangoes!', 'count run, old kind bunch → mangoes');
eq(I.sayCountRun('en', 1), 'One mango!', 'count run of one');
eq(I.sayCountRun('vi', 1), 'Một quả xoài!', 'vi count run of one');
eq(I.sayCountRun('vi', 5), 'Một, hai, ba, bốn, năm quả xoài!', 'vi count run default mangoes');
eq(I.sayCountRun('en', 2, 'dots'), 'One, two dots!', 'count run dots');
eq(I.sayCountRun('vi', 5, { kind: 'dots', n: 5 }), 'Một, hai, ba, bốn, năm chấm!', 'vi count run, thing as kind');
for (const lang of I.langs) for (let n = 1; n <= 12; n++) for (const k of ['eggs', 'bunch', 'dots', undefined]) {
  const s = I.sayCountRun(lang, n, k);
  ok(clean(s) && s.split(',').length === n, `${lang} count run ${n} ${k}: ${s}`);
}
eq(I.sayCountDone('en', 3, 'eggs', r0), 'Three mangoes! Hooray!', 'sayCountDone');
eq(I.sayCountDone('vi', 4, 'dots', r0), 'Bốn chấm! Hoan hô!', 'vi sayCountDone dots');
eq(I.sayCountDone('en', 3, r0), 'Three mangoes! Hooray!', 'sayCountDone(lang, n, rng)');

section('talk');
eq(I.t('en', 'talk.colors', { obj: 'ball', color: 'red' }), 'What colour is this ball?', 'talk.colors en (REQUIREMENT) — never says the answer');
eq(I.t('vi', 'talk.colors', { obj: 'ball' }), 'Quả bóng này màu gì nhỉ?', 'talk.colors vi');
eq(I.t('vi', 'talk.colors', { obj: 'lantern' }), 'Chiếc đèn lồng này màu gì nhỉ?', 'talk.colors vi car');
eq(I.t('en', 'talk.colors', { obj: 'top' }), 'What colour is this spinning top?', 'talk.colors en top');
eq(I.t('en', 'talk.colors', { thing: { kind: 'obj', obj: 'kite', color: 'red' } }), 'What colour is this kite?', 'talk.colors from params.thing');
eq(I.t('en', 'talk.colors', {}), 'What colour is this piece?', 'talk.colors without obj → colorsAny');
eq(I.t('en', 'talk.colorsWhich', { color: 'red' }), 'Which piece is red?', 'talk.colorsWhich en');
eq(I.t('vi', 'talk.colorsWhich', { color: 'red' }), 'Mảnh nào màu đỏ nhỉ?', 'talk.colorsWhich vi');
eq(I.t('en', 'talk.shapes', { shape: 'triangle' }), 'Which one is the triangle?', 'talk.shapes en (REQUIREMENT)');
eq(I.t('vi', 'talk.shapes', { shape: 'circle' }), 'Hình tròn là mảnh nào nhỉ?', 'talk.shapes vi');
eq(I.t('en', 'talk.shapes', {}), 'What shape is this?', 'talk.shapes without shape');
eq(I.t('en', 'talk.shapes5', { shape: 'star', color: 'blue' }), 'Which one is the blue star?', 'talk.shapes5');
eq(I.t('en', 'talk.size', { size: 'big', obj: 'drum' }), 'Which drum is big?', 'talk.size en');
eq(I.t('vi', 'talk.size', { size: 'small', obj: 'bucket' }), 'Cái xô nào nhỏ nhỉ?', 'talk.size vi');
eq(I.t('en', 'talk.size', { size: 'small' }), 'Which one is small?', 'talk.size without obj');
eq(I.t('en', 'talk.size', {}), 'Which one is big?', 'talk.size without anything');
eq(I.t('en', 'talk.count', { n: 4 }), 'How many mangoes?', 'talk.count en (REQUIREMENT) — never says the answer');
eq(I.t('vi', 'talk.count', { n: 4 }), 'Có mấy quả xoài nào?', 'talk.count vi');
eq(I.t('en', 'talk.count', { n: 1, kind: 'eggs' }), 'How many mangoes?', 'talk.count plural even for one mango');
eq(I.t('en', 'talk.count', { n: 4, kind: 'dots' }), 'How many dots?', 'talk.count dots');
eq(I.t('en', 'talk.animals', { animal: 'elephant' }), 'Where is the baby elephant?', 'talk.animals en (no picture shown, animal choices)');
eq(I.t('vi', 'talk.animals', { animal: 'elephant' }), 'Con voi con ở đâu nhỉ?', 'talk.animals vi');
eq(I.t('en', 'talk.animals', {}), 'Who is this?', 'talk.animals without animal → "Who is this?" (REQUIREMENT)');
eq(I.t('en', 'talk.animalsWho', { animal: 'elephant' }), 'Who is this?', 'talk.animalsWho (an animal shown) never says the answer');
eq(I.t('en', 'talk.letters', { letter: 'M' }), 'Where is the letter M?', 'talk.letters');
eq(I.t('en', 'talk.lower', { letter: 'G' }), 'Where is small g? It goes with big G!', 'talk.lower');
eq(I.t('vi', 'talk.initial', { animal: 'duck', letter: 'V' }), 'Vịt bắt đầu bằng chữ gì nhỉ?', 'talk.initial vi (no answer)');
eq(I.t('en', 'talk.initial', { animal: 'turtle', letter: 'T' }), 'Which letter does turtle start with?', 'talk.initial en from animal');
eq(I.t('vi', 'talk.initial', { animal: 'bee', letter: 'O' }), 'Ong bắt đầu bằng chữ gì nhỉ?', 'talk.initial vi bee');
eq(I.t('en', 'talk.add', { a: 2, b: 3 }), 'What is 2\u00a0+\u00a03?', 'talk.add');
for (const lang of I.langs) for (const k of ['p.add', 'p.sub', 'talk.add', 'talk.sub']) for (let v = 0; v < 3; v++) {
  const q = I.t(lang, k, { a: 12, b: 3 }, () => (v + 0.5) / 3);
  ok((!/[+−]/.test(q) || /12\u00a0[+−]\u00a03/.test(q)) && !/\d [+−]|[+−] \d/.test(q), `${lang} ${k} [${v}]: no-break spaces around the operator: ${q}`);
  ok(!/\u00a0/.test(I.speech(lang, q)), `${lang} ${k}: speech reads the operator as a word`);
}
eq(I.t('en', 'talk.add', {}), 'What is the answer?', 'talk.add without a/b');
eq(I.t('en', 'talk.oddeven', { parity: 'odd' }), 'Which number is odd?', 'talk.oddeven');
eq(I.t('vi', 'talk.oddeven', { parity: 'even' }), 'Số nào là số chẵn nhỉ?', 'talk.oddeven vi');
// Talk choices are {id, thing:{kind, …}} (PuzzleArt.drawIcon kinds: any piece thing, plus number / color / size)
const CHOICES = [].concat(
  COLORS.map(c => ({ id: 'c' + c, thing: { kind: 'color', color: c } })),
  OBJECTS.map(o => ({ id: 'o' + o, thing: { kind: 'obj', obj: o, color: 'red' } })),
  SHAPES.map(s => ({ id: 's' + s, thing: { kind: 'shape', shape: s, color: 'red' } })),
  ANIMALS.map(a => ({ id: 'a' + a, thing: { kind: 'animal', animal: a } })),
  Array.from({ length: 13 }, (_, n) => ({ id: 'n' + n, thing: { kind: 'number', n } })),
  Array.from({ length: 12 }, (_, n) => ({ id: 'd' + (n + 1), thing: { kind: 'dots', n: n + 1 } })),
  [1, 2, 3, 4, 5].map(n => ({ id: 'b' + n, thing: { kind: 'eggs', n } })),
  [1, 2, 3, 4, 5].map(n => ({ id: 'u' + n, thing: { kind: 'bunch', n } })),
  LETTERS.map(L => ({ id: 'l' + L, thing: { kind: 'glyph', text: L } })), LETTERS.map(L => ({ id: 'q' + L, thing: { kind: 'glyph', text: L.toLowerCase() } })),
  ['big', 'small'].map(s => ({ id: 'z' + s, thing: { kind: 'size', big: s === 'big', obj: 'lantern' } })),
  ['big', 'small'].map(s => ({ id: 'y' + s, thing: { kind: 'obj', obj: 'umbrella', color: 'red', big: s === 'big' } })));
for (const lang of I.langs) for (const k of ['train.out']) for (const s of [].concat(I.raw(lang, k)))
  ok(clean(s) && positive(s) && s.length <= 40 && !/\{/.test(s), `${lang} ${k}: short, speakable: ${s}`);
for (const lang of I.langs) for (const c of CHOICES) {
  const ws = I.choiceWords(lang, c);
  ok(ws.length > 0 && ws.every(w => typeof w === 'string' && w && w === w.toLowerCase()), `${lang} choiceWords ${c.id}: ${ws.slice(0, 4)}`);
  const tw = I.talkWrong(lang, c);
  ok(clean(tw) && positive(tw) && tw !== I.t(lang, 'talk.wrong.any'), `${lang} talkWrong ${c.id}: ${tw}`);
  ok(clean(I.phrase(lang, c)), `${lang} phrase (aria) ${c.id}: ${I.phrase(lang, c)}`);
}
// a spoken answer picks the right picture among the choices of one Talk question
const byPrefix = (p) => CHOICES.filter(c => c.id[0] === p);
for (const lang of I.langs) for (const group of [byPrefix('c').slice(0, 3), byPrefix('s').slice(0, 3), byPrefix('a').slice(5, 8), byPrefix('n').slice(2, 5),
  byPrefix('b').slice(0, 3), byPrefix('z'), byPrefix('y')]) {
  const set = group.map(c => ({ id: c.id, words: I.choiceWords(lang, c) }));
  for (const c of group) {
    const kv = I.kindValue(c), said = I.name(lang, kv[0], kv[1]);
    eq(V.match([said], set), c.id, `${lang} talk choice said "${said}" → ${c.id}`);
    eq(V.match([I.stripMarks(said)], set), c.id, `${lang} talk choice said without marks "${I.stripMarks(said)}" → ${c.id}`);
  }
}
ok(I.choiceWords('vi', { id: 'c0', thing: { kind: 'color', color: 'blue' } }).includes('xanh duong'), 'choiceWords colour → no-mark forms');
ok(I.choiceWords('vi', { id: 't', thing: { kind: 'animal', animal: 'butterfly' } }).includes('buom'), 'choiceWords animal → "buom"');
ok(I.choiceWords('vi', { id: 't', thing: { kind: 'animal', animal: 'turtle' } }).includes('con rua'), 'choiceWords turtle → "con rua"');
ok(I.choiceWords('vi', { id: 't', thing: { kind: 'animal', animal: 'duck' } }).includes('vit'), 'choiceWords animal → "vit"');
ok(I.choiceWords('vi', { id: 't', thing: { kind: 'obj', obj: 'top' } }).includes('con quay'), 'choiceWords obj → "con quay"');
ok(I.choiceWords('vi', { id: 't', thing: { kind: 'obj', obj: 'lantern' } }).includes('den long'), 'choiceWords obj → "den long"');
ok(I.choiceWords('en', { id: 't', thing: { kind: 'obj', obj: 'top' } }).includes('top'), 'choiceWords obj → "top"');
ok(I.choiceWords('vi', { id: 't', thing: { kind: 'obj', obj: 'umbrella' } }).includes('cai o'), 'choiceWords obj → "cai o"');
ok(I.choiceWords('en', { id: 'n', thing: { kind: 'dots', n: 4 } }).includes('4'), 'choiceWords dots → digit');
ok(I.choiceWords('en', { id: 'n', thing: { kind: 'eggs', n: 2 } }).includes('two'), 'choiceWords eggs → number word');
ok(I.choiceWords('vi', { id: 'n', thing: { kind: 'eggs', n: 2 } }).includes('2'), 'choiceWords eggs → digit');
eq(I.talkWrong('en', { thing: { kind: 'color', color: 'blue' } }), 'It is blue! Good try!', 'talkWrong(colour choice)');
eq(I.talkWrong('vi', { thing: { kind: 'color', color: 'blue' } }), 'Là màu xanh dương đó! Bé cố gắng lắm!', 'talkWrong colour vi');
eq(I.talkWrong('en', { thing: { kind: 'shape', shape: 'oval', color: 'red' } }), 'It is an oval! Good try!', 'talkWrong shape → an oval');
eq(I.talkWrong('en', { thing: { kind: 'animal', animal: 'owl' } }), 'It is the owl! Good try!', 'talkWrong animal');
eq(I.talkWrong('vi', { thing: { kind: 'animal', animal: 'bee' } }), 'Là con ong đó! Bé cố gắng lắm!', 'talkWrong animal vi');
eq(I.talkWrong('vi', { id: 'c1', thing: { kind: 'number', n: 7 } }), 'Là số bảy đó! Bé cố gắng lắm!', 'talkWrong number choice');
eq(I.talkWrong('en', { thing: { kind: 'eggs', n: 3 } }), 'It is three! Good try!', 'talkWrong mangoes');
eq(I.talkWrong('en', { thing: { kind: 'glyph', text: 'g' } }), 'It is small letter g! Good try!', 'talkWrong small letter choice');
eq(I.talkWrong('en', { thing: { kind: 'size', big: true, obj: 'lantern' } }), 'It is the big one! Good try!', 'talkWrong size');
eq(I.talkWrong('vi', { thing: { kind: 'size', big: true } }), 'Là mảnh to đó! Bé cố gắng lắm!', 'talkWrong size vi');
eq(I.talkWrong('en', { thing: { kind: 'obj', obj: 'kite' } }), 'It is the kite! Good try!', 'talkWrong obj (no colour)');
eq(I.talkWrong('en', 'color', 'red'), 'It is red! Good try!', 'talkWrong colour');
eq(I.talkWrong('en', { kind: 'parity', value: 'odd' }), 'It is odd! Good try!', 'talkWrong object arg');
eq(I.talkWrong('en', 'color', null), 'Good try! Let’s keep puzzling!', 'talkWrong without value');
for (const t of TOPICS) for (const lang of I.langs) ok(clean(I.t(lang, 'talk.' + t, { animal: 'elephant', obj: 'lantern', size: 'big', n: 4, a: 1, b: 2, letter: 'B', color: 'red', shape: 'star', parity: 'odd' })), `${lang} talk.${t}`);
for (const lang of I.langs) for (const k of ['talk.colors', 'talk.colorsAny', 'talk.count', 'talk.countAny', 'talk.animalsAny', 'talk.animalsWho', 'talk.initial', 'talk.add', 'talk.sub'])
  ok(!/\{(n|num|ans|answer|color|animal)\}/.test(I.raw(lang, k)), `${lang} ${k} does not speak the answer`);

// the real jigsaw content.js (when it has landed): every prompt / Talk key + params and every piece renders clean
if (contentSB) {
  section('content.js: every promptKey / Talk key / piece it produces');
  const C = contentSB.LP.Content, RNG = contentSB.LP.RNG;
  const mkRng = (seed) => { try { return new RNG(seed); } catch (e) { return RNG(seed); } };
  let n = 0;
  for (const age of [3, 4, 5, 6, 7]) for (const topic of TOPICS) for (const lang of I.langs) for (let seed = 1; seed <= 6; seed++) {
    let rd = null, tk = null;
    try { rd = C.makeRound(topic, { age, lang, rng: mkRng(seed), roundIndex: seed % 4, level: seed % 4, surprise: null }); } catch (e) { /* topic not for this age */ }
    try { tk = C.makeTalk(topic, { age, lang, rng: mkRng(seed) }); } catch (e) { /* ignore */ }
    if (rd && rd.steps && rd.pieces) for (const st of rd.steps) {
      n++;
      ok(I.has(lang, st.promptKey), `${lang} content prompt key ${st.promptKey} exists`);
      const s = I.t(lang, st.promptKey, st.params || {}, r9);
      ok(clean(s) && positive(s) && (s !== I.t(lang, 'p.any', null, r9) || !I.PROMPTS[st.promptKey]), `${lang} ${topic} age ${age} ${st.promptKey} ${JSON.stringify(st.params)}: ${s}`);
      for (const pc of rd.pieces) {
        const e = { thing: pc.thing, topic, params: st.params, promptKey: st.promptKey };
        const pu = I.sayPickup(lang, e, r9);
        ok(clean(pu) && pu !== I.t(lang, 'praise', null, r9), `${lang} ${topic} pickup ${JSON.stringify(pc.thing)}: ${pu}`);
        if ((st.targets || []).includes(pc.id)) {
          const f = I.sayPlaced(lang, Object.assign({ count: pc.thing.n ? { n: pc.thing.n } : undefined }, e), r9);
          ok(clean(f) && positive(f) && f !== I.t(lang, 'placed.any', null, r9), `${lang} ${topic} placed ${JSON.stringify(pc.thing)}: ${f}`);
        } else if (st.mode !== 'findAll' || pc.slot == null) {
          const w = I.sayWrong(lang, Object.assign({ got: { nameKind: pc.thing.nameKind, nameValue: pc.thing.nameValue },
            want: { nameKind: st.nameKind, nameValue: st.nameValue } }, e), r9);
          ok(clean(w) && positive(w), `${lang} ${topic} wrong ${JSON.stringify(pc.thing)} want ${st.nameKind}/${st.nameValue}: ${w}`);
          if (['colors', 'shapes', 'animals', 'size', 'letters', 'lower', 'count'].includes(topic))
            ok(!I.raw(lang, 'wrong.any').includes(w), `${lang} ${topic} wrong names the piece: ${w}`);
        }
      }
    }
    if (tk) {
      n++;
      ok(I.has(lang, tk.promptKey), `${lang} talk key ${tk.promptKey}`);
      const q = I.t(lang, tk.promptKey, tk.params || {}, r0);
      ok(clean(q), `${lang} talk ${topic} ${JSON.stringify(tk.params)}: ${q}`);
      const ids = (tk.choices || []).map(c => ({ id: c.id, words: I.choiceWords(lang, c) }));
      for (const c of tk.choices || []) {
        const tw = I.talkWrong(lang, c);
        ok(I.choiceWords(lang, c).length > 0 && clean(tw) && tw !== I.t(lang, 'talk.wrong.any'), `${lang} talk choice ${JSON.stringify(c)}: ${tw}`);
        const kv = I.kindValue(c), nm = I.name(lang, kv[0], kv[1]);
        if (kv[0] !== 'letter' && kv[0] !== 'text') eq(V.match([nm], ids), c.id, `${lang} ${topic} talk choice said "${nm}" → ${c.id}`);
      }
      ok(!/\{/.test(q) && (topic !== 'count' || !(tk.params && q.includes(String(tk.params.n)))), `${lang} talk ${topic} never says the answer: ${q}`);
    }
  }
  ok(n > 50, `content checked: ${n} steps / talks`);
}

section('speech text: letters, maths, "Tibu"');
eq(I.speech('en', 'That’s letter D. Let’s find letter B!'), 'That’s letter dee. Let’s find letter bee!', 'en letter names');
eq(I.speech('en', 'B is for bee!'), 'bee is for bee!', 'en "B is for"');
eq(I.speech('en', 'Duck starts with D! Let’s look again!'), 'Duck starts with dee! Let’s look again!', 'en starts with');
eq(I.speech('en', 'Big B has a little friend. Find small b!'), 'Big bee has a little friend. Find small bee!', 'en big/small letters');
eq(I.speech('en', 'Letter B!'), 'Letter bee!', 'en pickup "Letter B!"');
eq(I.speech('en', 'What is 2 + 3? Find the answer piece!'), 'What is 2 plus 3? Find the answer piece!', 'en plus');
eq(I.speech('vi', 'Bé ơi, 7 − 2 bằng mấy?'), 'Bé ơi, 7 trừ 2 bằng mấy?', 'vi minus');
eq(I.speech('vi', 'Bé ơi, tìm chữ B nhé!'), 'Bé ơi, tìm chữ bờ nhé!', 'vi phonics');
eq(I.speech('vi', 'Chữ Ê, ếch!'), 'Chữ ê, ếch!', 'vi letter Ê');
eq(I.speech('vi', 'Chữ H, hổ!'), 'Chữ hờ, hổ!', 'vi initial H');
eq(I.speech('vi', 'Chữ b thường!'), 'Chữ bờ thường!', 'vi pickup small letter');
eq(I.speech('en', 'Hi! I am Tibu.'), 'Hi! I am Tibu.', 'en "Tibu" as written');
eq(I.speech('vi', 'Mình là Tibu. Tibu giúp bé nhé!'), 'Mình là Tibu. Tibu giúp bé nhé!', 'vi "Tibu" as written (two syllables "mu mu")');
eq(I.speech('vi', 'Hihi, vui quá! Tibu thích lắm!'), 'Hi hi, vui quá! Tibu thích lắm!', 'vi run-together "Hihi" → "Hi hi" for TTS');
eq(I.speech('vi', 'U-u-a-a! Vui quá! Tibu thích lắm!'), 'U u, a a! Vui quá! Tibu thích lắm!', 'vi monkey call "U-u-a-a" spaced for TTS');
eq(I.speech('en', 'Ooh-ooh-aah! Yay! Tibu is so happy!'), 'Ooh, ooh, aah! Yay! Tibu is so happy!', 'en monkey call "Ooh-ooh-aah" spaced, "Tibu" kept');
eq(I.speech('en', 'Ribbit-ribbit! A somersault hop!'), 'Ribbit, ribbit! A somersault hop!', 'en "Ribbit-ribbit" spaced for TTS');
eq(I.speech('en', 'Blub-blub! The leaves dive down!'), 'Blub, blub! The leaves dive down!', 'en "Blub-blub" spaced');
eq(I.speech('en', 'Splash! Bye-bye, lotus leaves!'), 'Splash! Bye, bye, lotus leaves!', 'en "Bye-bye" spaced');
eq(I.speech('en', 'Look — a giant lotus flower is opening!'), 'Look, a giant lotus flower is opening!', 'en bloom dash → pause');
eq(I.speech('en', 'The picture is done — look, it moves!'), 'The picture is done, look, it moves!', 'dash → comma pause');
eq(I.speech('en', 'Find the big lantern!'), 'Find the big lantern!', '"big lantern" is not a letter');
eq(I.speech('en', 'Find the small bee!'), 'Find the small bee!', '"small bee" is not a letter');
eq(I.speech('en', 'Ooh-ooh-aah! Yay! Great job, Mai!'), 'Ooh, ooh, aah! Yay! Great job, Mai!', 'ooh line');
eq(I.speech('en', 'Bloop! The leaves sink down. Bye!'), 'Bloop! The leaves sink down. Bye!', 'sinking-leaves line as written');
eq(I.speech('en', 'Tibu is listening…'), 'Tibu is listening.', 'ellipsis → full stop');
eq(V.spoken('vi', 'Chào bé! Hihi! Mình là Tibu.'), 'Chào bé! Hi hi! Mình là Tibu.', 'Voice.spoken uses I18N.speech');
eq(V.spoken('en', 'Find the letter B!'), 'Find the letter bee!', 'Voice.spoken letter names');

section('input: drag pointer layer — (x, y, ev) in logical px, ONE finger, extra fingers ignored');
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
  sb4.LP = {};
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
  ok(calls.every(c => c.length === 1 || (typeof c[1] === 'number' && typeof c[2] === 'number')), 'callbacks get (x, y) NUMBERS — never a point object');
  const insrc = fs.readFileSync(path.join(JS, 'input.js'), 'utf8');
  ok(/CALLBACK SIGNATURE/.test(insrc) && /down\(x, y, ev\)\s+move\(x, y, ev\)\s+up\(x, y, ev\)\s+cancel\(\)/.test(insrc), 'input.js documents the callback signature at the top');
  // a long drag: every move arrives, in order, even far outside the canvas (pointer capture keeps the events on the canvas)
  calls.length = 0;
  canvas.emit('pointerdown', pe(50, 300, 600));
  for (let k = 1; k <= 60; k++) canvas.emit('pointermove', pe(50, 300 + k * 10, 600 - k * 12));
  canvas.emit('pointerup', pe(50, 900, -120));
  eq(calls.length, 62, 'a long drag delivers down + 60 moves + up');
  ok(calls.slice(1, 61).every((c, k) => c[0] === 'move' && c[1] === (300 + (k + 1) * 10) / 2), 'moves arrive in order with the right x');
  eq(JSON.stringify(calls[61]), JSON.stringify(['up', 450, -60, 'object']), 'release point outside the canvas reaches up()');
  calls.length = 0;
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
  eq(IN.IGNORE, 'button, .screen, #hud, .no-game-input', 'IGNORE selector');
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
  sb7.LP = {};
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
  for (let k = 0; k < 120; k++) fc.emit('pointermove', pe(1, k, -k));
  eq(fm, 120, 'every pointermove reaches move() synchronously');
  fc.emit('pointerup', pe(1, 0, 0));

  // touch fallback (no PointerEvent): extra finger ignored; swallowed touchend recovers
  const sb5 = makeSandbox({ addEventListener() {}, removeEventListener() {} });
  sb5.LP = {};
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
  sb6.LP = {};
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
ok(sb.LP.debug.voiceLog.some(e => e.text === 'Hello there'), 'mirrored into LP.debug.voiceLog');
V.stop(); V.setEnabled(false); V.setEnabled(true); V.setLang('vi');
ok(!V.isSpeaking(), 'not speaking');
asyncTests.push(p.then(r => ok(r && r.spoken === false, 'say resolves spoken:false')));
asyncTests.push(V.listen({ lang: 'en', choices: colEn }).then(r => {
  ok(r && r.id === null && r.reason === 'unsupported', 'listen resolves unsupported');
}));
ok(typeof LP.Input.attach === 'function' && typeof LP.Input.kidProof === 'function' && typeof LP.Input.holdButton === 'function',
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
  sbx.LP = {};
  env.LP = load(sbx, ['i18n.js', 'voice.js']);
  env.V = env.LP.Voice;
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
  ok(Math.abs(cur.rate - 0.9) < 1e-9 && Math.abs(cur.pitch - 1.2) < 1e-9, 'Tibu the little monkey: rate 0.9, pitch 1.2');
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
  // vi: "Tibu" goes to TTS as written, letter names are rewritten; the bubble text (onStart, log) is the display text
  let startText = null; V2.onStart = (t) => { starts++; startText = t; };
  const dv = V2.say('Mình là Tibu. Bé tìm chữ B nhé!', { lang: 'vi' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Mình là Tibu. Bé tìm chữ bờ nhé!', 'vi utterance: "Tibu", "chữ bờ"');
  eq(startText, 'Mình là Tibu. Bé tìm chữ B nhé!', 'onStart gets the display text');
  E.end(); await dv;
  // volume follows setVolume
  V2.setVolume(0.4);
  const vv = V2.say('quiet please'); await wait(20);
  ok(Math.abs(E.spoken[E.spoken.length - 1].volume - 0.4) < 1e-9, 'utterance volume = setVolume');
  E.end(); await vv; V2.setVolume(1);
  // sayKey
  const sk = V2.sayKey('p.animals', { animal: 'elephant' }, { lang: 'vi' });
  ok(/^(Con voi con đâu rồi nhỉ\?|Bé ơi, tìm con voi con nhé!|Bé tìm mảnh ghép con voi con nào!)$/.test(sk.text), 'sayKey renders the vi line: ' + sk.text);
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
  ok(V2.log.some(e => e.text === 'fast line'), 'speed > 1: the line is still logged (tests read LP.debug.voiceLog)');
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
  E3.LP.__dummy = 0;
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
  const pr2 = V2.listen({ lang: 'en', choices: ch('en', 'animal', ['tiger', 'elephant', 'duck']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(false, 'the baby tiger')] });
  eq((await pr2).id, 'tiger', 'interim match resolves after a short wait');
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
