#!/usr/bin/env node
// Coco's Oasis Dots — unit tests for i18n.js, voice.js, input.js.
// Run from projects/education-game/puppy-oasis-dots:   node tests/unit/i18n_voice.test.js
// Self-contained: the value lists come from docs/DESIGN.md. When game/js/pictures.js loads, every template's picture name
// must have an EN + VI `pic` name; when the NEW content.js (connect-the-dots: it mentions 'p.seq') loads, every promptKey /
// params / label it produces must render clean. Both are optional and failure-tolerant: another engineer may be mid-rewrite
// of pictures.js / content.js — a load error there is reported as a note, not a failure of this test.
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
  return sb.OD;
}

let pass = 0, fail = 0;
const asyncTests = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; console.log('FAIL  ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + '  (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(n) { console.log('-- ' + n); }
// never negative. "Not yet!" is the one allowed "not" (the notYet lines: a future dot, never a mistake)
const NEG_EN = /\b(no|not|wrong|bad|fail|failed|incorrect|oh no|mistake|oops|fall|fell|crash|broke|broken|sorry|nope|missed|lose|lost)\b/i;
const NEG_VI = /(^|[\s,.!?])(sai|dở|tệ|hỏng|không đúng|chưa đúng|trật|sai rồi|đổ|ngã|rơi mất|không phải|nhầm|thua)([\s,.!?]|$)/iu;
function positive(s, key) {
  const t = /^notYet/.test(key || '') ? String(s).replace(/\bNot yet\b/g, '') : String(s);
  return !NEG_EN.test(t) && !NEG_VI.test(t.toLowerCase());
}
const r0 = () => 0, r5 = () => 0.5, r9 = () => 0.99;
function clean(s) {
  return typeof s === 'string' && s.trim().length > 0 && s.indexOf('{') < 0 && s.indexOf('}') < 0 &&
    !/undefined|null|NaN|\[object/.test(s) && !/\s[!?.,]/.test(s) && !/^[!?.,—]/.test(s) && !/_/.test(s) && !/\s{2}/.test(s) &&
    !/màu màu/i.test(s) && !/\bthe the\b/i.test(s) && !/\bcon con\b/.test(s) && !/\bchấm chấm\b/.test(s) && !/\ba [aeiou]/i.test(s.replace(/letter a /gi, ''));
}
const placeholders = (v) => [...new Set([].concat(v).join(' ').match(/\{\w+\}/g) || [])].filter(x => x !== '{child}').sort().join(',');

// ------------------------------------------------------------------ DESIGN value lists
const ANIMALS = ['camel', 'fennec', 'lizard', 'tortoise', 'meerkat', 'frog', 'duck', 'bird'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const SPOTS = ['balloon', 'flower', 'apple', 'bun'];
const TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
const ALIVE = ['drive', 'hop', 'fly', 'float', 'glow'];
// DESIGN §4.2 / task: picture names the voice must know (artist B's templates add more — checked below when pictures.js loads)
// the oasis set (DESIGN §00): exactly these name keys
const CAMP_PICS = ['tent', 'pyramid', 'pennant', 'watermelon', 'jeep', 'well', 'canoe', 'sailboat', 'balloon', 'kite', 'lantern',
  'cactus', 'fish', 'palm', 'campfire', 'jug'];
const PIC_NAMES = CAMP_PICS.concat(['bird', 'umbrella', 'car', 'boat', 'flower', 'star', 'heart', 'camel', 'frog', 'duck']);
const PIC_VI = { tent: 'cái lều', pyramid: 'kim tự tháp', pennant: 'lá cờ', watermelon: 'miếng dưa hấu', jeep: 'xe địa hình',
  well: 'cái giếng', canoe: 'chiếc xuồng', sailboat: 'thuyền buồm', balloon: 'khinh khí cầu', kite: 'con diều', lantern: 'cái đèn lồng',
  cactus: 'cây xương rồng', fish: 'con cá', palm: 'cây chà là', campfire: 'đống lửa trại', jug: 'cái bình gốm' };
// Kiko's Star Camp (the fork before this one): no fox / star map / firefly / squirrel / owl / mountain camp words are left.
// ("fennec fox" / "con cáo sa mạc" is a desert animal and allowed; "campfire" is a picture and allowed.)
const KIKO_EN = /\b(kiko|glim|star[- ]?(map|thread)s?|fireflies|firefly|squirrels?|owls?|beanie|forest|mountains?|camp|camping|campsite|baby fox)\b/i;
const KIKO_VI = /(kiko|glim|bản đồ sao|sợi chỉ sao|đom đóm|(^|[^\p{L}])sóc(?![\p{L}])|(^|[^\p{L}])cú(?![\p{L}])|cắm trại|(^|[^\p{L}])núi(?![\p{L}])|trong rừng|cáo coco|ki cô)/iu;
// the title / logo name the game "Oasis Dots" / "Nối Chấm Ốc Đảo": the one place "dot" / "chấm" is allowed
const DOT_OK = new Set(['ui.title', 'ui.logo2']);
// the game was forked from Tobi's Chalk Dots (a hedgehog, a café chalkboard, a city street): none of that world is left.
// Old city PICTURE names (bus, tram …) stay in PICS only while pictures.js still has those templates — they are not banned.
const FORK_EN = /\b(chalk\w*|caf[eé]s?|hedgehogs?|ladybugs?|ladybirds?|pigeons?|city|cities|chalkboard|scarf|tobi)\b/i;
const FORK_VI = /(phấn|cà phê|quán|nhím|bọ rùa|bồ câu|thành phố|(^|[^\p{L}])phố(?![\p{L}])|tobi)/iu;
// every "dot" is a pebble: no dot / chấm word in any line (except the title / logo)
const DOT_EN = /\bdots?\b/i, DOT_VI = /chấm/i;
// the game was forked from Kiki Paints the City (a koala painter): no painting / koala words left
const OLD_EN = /\b(koala|kiki|paint\w*|brush\w*|easel|paint can|splat)\b/i;
const OLD_VI = /(koala|kiki|ki ki|gấu túi|tô màu|hộp sơn|sơn|(^|[^\p{L}])cọ(?![\p{L}])|giá vẽ)/iu;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const VI_LETTERS = ['A', 'Ă', 'Â', 'B', 'C', 'D', 'Đ', 'E', 'Ê', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'O', 'Ô', 'Ơ', 'P', 'Q', 'R', 'S', 'T',
  'U', 'Ư', 'V', 'X', 'Y'];

// ------------------------------------------------------------------ load without speechSynthesis
const sb = makeSandbox();
sb.OD = { debug: { voiceLog: [] } };
let OD;
try { OD = load(sb, ['i18n.js', 'voice.js', 'input.js']); ok(true, 'scripts load'); }
catch (e) { console.log('FAIL  scripts load: ' + e.stack); process.exit(1); }
const I = OD.I18N, V = OD.Voice;
for (const f of ['i18n.js', 'voice.js', 'input.js'])
  ok(!/\(\?<[=!]/.test(fs.readFileSync(path.join(JS, f), 'utf8')), `${f} has no regex look-behind (SyntaxError on iOS < 16.4)`);
for (const f of ['i18n.js', 'voice.js', 'input.js'])
  ok(!/koala|Ki Ki|TOBIEWORD/.test(fs.readFileSync(path.join(JS, f), 'utf8')), `${f}: no koala / "Ki Ki" / rename leftovers`);
eq(JSON.stringify(I.OASIS_ANIMALS), JSON.stringify(ANIMALS), 'I18N.OASIS_ANIMALS = DESIGN list');
eq(JSON.stringify(I.TOPICS.slice().sort()), JSON.stringify(TOPICS.slice().sort()), 'I18N.TOPICS = the 11 topics');

// ---- optional: pictures.js template names, the new content.js (another engineer's files; failure-tolerant)
let templateNames = [], contentSB = null, notes = [];
if (fs.existsSync(path.join(JS, 'pictures.js'))) {
  try {
    const sbp = makeSandbox(); sbp.OD = {};
    load(sbp, ['rng.js', 'i18n.js', 'pictures.js'].filter(f => fs.existsSync(path.join(JS, f))));
    const P = sbp.OD.Pictures;
    if (P && P.TEMPLATES) for (const id of Object.keys(P.TEMPLATES)) {
      const t = P.TEMPLATES[id];
      if (t.name != null) templateNames.push([id, String(t.name)]);
      else if (t.kind === 'parts' || t.outline) templateNames.push([id, id]);
    }
    const csrc = fs.existsSync(path.join(JS, 'content.js')) ? fs.readFileSync(path.join(JS, 'content.js'), 'utf8') : '';
    if (/p\.seq/.test(csrc)) {
      try { load(sbp, ['content.js']); contentSB = sbp; }
      catch (e) { notes.push('content.js (new) did not load — skipped its checks: ' + e.message); }
    } else notes.push('content.js is still the old paint version — its prompt checks are skipped');
  } catch (e) { notes.push('pictures.js did not load — template names skipped: ' + e.message); }
}
for (const n of notes) console.log('   NOTE: ' + n);
console.log(`   (pictures.js template names: ${templateNames.length}${contentSB ? '; new content.js loaded' : ''})`);

// ------------------------------------------------------------------ keys
section('keys exist in both languages, with the same params');
const UI = ['title', 'logo1', 'logo2', 'subtitle', 'tagline', 'play', 'playAgain', 'home', 'paused', 'resume', 'settings',
  'holdForParents', 'age', 'years', 'language', 'name', 'namePlaceholder', 'sound', 'music', 'volume', 'voice', 'mic', 'done',
  'stars', 'chapter', 'allDone', 'welcome', 'micUnsupported', 'micDenied', 'voiceMissing', 'tapOrSay', 'listening',
  'tapCoco', 'tapHint', 'quieter', 'louder', 'skip', 'gallery', 'langName.en', 'langName.vi'];
// every data-i18n / T('ui.…') this game's index.html, ui.js and main.js use must exist
const usedUi = new Set();
for (const f of ['index.html', 'js/ui.js', 'js/main.js']) {
  let src = ''; try { src = fs.readFileSync(path.join(ROOT, 'game', f), 'utf8'); } catch (e) { continue; }
  for (const m of src.matchAll(/data-i18n(?:-[a-z]+)?="(ui\.[\w.]+)"/g)) usedUi.add(m[1]);
  for (const m of src.matchAll(/T\((?:lang, )?'(ui\.[\w.]+)'/g)) usedUi.add(m[1]);
}
const PROMPT_KEYS = ['p.colors', 'p.shapes', 'p.size', 'p.sizeOne', 'p.animals', 'p.lower', 'p.initial', 'p.add', 'p.sub', 'p.oddeven',
  'p.seq', 'p.seq.first', 'p.seq.letter', 'p.seq.letterFirst'];
const CONNECT_KEYS = ['color', 'shape', 'animal', 'letter', 'lower', 'initial', 'sum', 'parity', 'any'].map(k => 'say.connect.' + k);
const LINE_KEYS = ['p.any', 'enter', 'wrong.dot', 'wrong.seq', 'wrong.math', 'wrong.parity', 'wrong.initial', 'wrong.any', 'notYet',
  'notYet.any', 'already', 'dragCancel', 'close', 'reveal', 'reveal.any', 'alive.any', 'surprise.pigeon', 'pigeon.tap',
  'surprise.ladybug', 'bug.tap', 'praise', 'great', 'party', 'hint', 'idle', 'session.done']
  .concat(ALIVE.map(a => 'alive.' + a)).concat(ALIVE.map(a => 'alive.' + a + '.thing')).concat(ANIMALS.map(a => 'clue.' + a));
const TALK_KEYS = ['talk.intro', 'talk.right', 'talk.wrong', 'talk.wrong.a', 'talk.wrong.animal', 'talk.wrong.size', 'talk.wrong.letter',
  'talk.wrong.small', 'talk.wrong.number', 'talk.wrong.any', 'talk.sizeAny', 'talk.countAny', 'talk.calc', 'talk.oddevenAny',
  'talk.colorsAny', 'talk.shapesAny', 'talk.sizeOne', 'talk.animalsAny', 'talk.lettersAny', 'talk.lowerAny', 'talk.initialAny']
  .concat(TOPICS.map(k => 'talk.' + k));
const COUNT_KEYS = Array.from({ length: 21 }, (_, i) => 'count.' + i);
const REQUIRED = []
  .concat(UI.map(k => 'ui.' + k)).concat([...usedUi])
  .concat(TOPICS.map(k => 'topic.' + k))
  .concat([0, 1, 2, 3].map(k => 'weather.' + k))
  .concat(PROMPT_KEYS).concat(CONNECT_KEYS).concat(LINE_KEYS).concat(TALK_KEYS).concat(COUNT_KEYS);
for (const lang of I.langs) for (const k of REQUIRED) ok(I.has(lang, k), `key ${k} in ${lang}`);
const enKeys = I.keys('en').sort(), viKeys = I.keys('vi').sort();
eq(enKeys.join('|'), viKeys.join('|'), 'en and vi have identical key sets');
for (const k of enKeys) eq(placeholders(I.raw('vi', k)), placeholders(I.raw('en', k)), `same {params} in en/vi for ${k}`);
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  ok(raw.every(s => typeof s === 'string' && s.trim().length > 0), `${lang} ${k}: non-empty strings`);
  if (lang === 'vi') ok(raw.every(s => !/màu \{color\}/.test(s)), `vi ${k}: no "màu {color}"`);
}
// old painting keys are gone; no koala / painting words left in any line or name
for (const k of enKeys) ok(!/paint|pick|needPaint|notThis|finish|flower\.tap|surprise\.(pot|flower)|tapPart|shapes5/.test(k), `no painting-only key: ${k}`);
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!(lang === 'en' ? OLD_EN : OLD_VI).test(s), `${lang} ${k}: no koala / painting words: ${s}`);
for (const lang of I.langs) for (const kind of ['pic', 'animal', 'spot']) for (const v of Object.keys(I.NAME_TABLE[lang][kind]))
  ok(!(lang === 'en' ? OLD_EN : OLD_VI).test(I.NAME_TABLE[lang][kind][v]), `${lang} ${kind} ${v}: no painting word`);
// no chalk / café / hedgehog / ladybug / pigeon / city (Tobi's world) and no "dot" in any line or name
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k))) {
  ok(!(lang === 'en' ? FORK_EN : FORK_VI).test(s), `${lang} ${k}: no chalk / café / hedgehog / ladybug / pigeon / city words: ${s}`);
  if (!DOT_OK.has(k)) ok(!(lang === 'en' ? DOT_EN : DOT_VI).test(s), `${lang} ${k}: says "pebble", never "dot" / "chấm": ${s}`);
  ok(!(lang === 'en' ? KIKO_EN : KIKO_VI).test(s), `${lang} ${k}: no star-camp words: ${s}`);
}
for (const lang of I.langs) for (const kind of ['pic', 'animal', 'word', 'spot', 'part', 'clue']) for (const v of Object.keys(I.NAME_TABLE[lang][kind] || {}))
  ok(!(lang === 'en' ? FORK_EN : FORK_VI).test(I.NAME_TABLE[lang][kind][v]), `${lang} ${kind} ${v}: no Tobi-world name`);
for (const lang of I.langs) for (const kind of ['pic', 'animal', 'word', 'clue']) for (const v of Object.keys(I.NAME_TABLE[lang][kind] || {}))
  ok(!(lang === 'en' ? KIKO_EN : KIKO_VI).test(I.NAME_TABLE[lang][kind][v]), `${lang} ${kind} ${v}: no star-camp name`);
for (const lang of I.langs) for (const v of ANIMALS) ok(!(lang === 'en' ? FORK_EN : FORK_VI).test(I.name(lang, 'clue', v)), `${lang} clue ${v}: no Tobi-world word`);
for (const k of ['pigeon', 'hedgehog', 'ladybug', 'cafe', 'cat', 'dog', 'mouse', 'mountain', 'camper', 'cabin', 'backpack', 'pine', 'mug',
  'bear', 'owl', 'deer', 'squirrel', 'rabbit', 'firefly']) ok(!I.PICS[k] && !I.NAME_TABLE.en.animal[k], `old name "${k}" removed`);
for (const k of CAMP_PICS) ok(I.PICS[k] && I.picKey(k) === k, `oasis picture "${k}" has a pic name`);
for (const f of ['index.html', 'manifest.webmanifest']) {
  const src = fs.readFileSync(path.join(ROOT, 'game', f), 'utf8');
  // (index.html / manifest are the lead's files: a failure here means the static text still names the old game)
  ok(!/chalk|hedgehog|café|phấn|city animals|Star Camp|Nối Sao|firefly|Glim|baby fox|Cáo Coco/i.test(src), `${f}: static text rewritten for the oasis`);
  ok(/Coco(&#39;|')s (Oasis )?Dots/.test(src), `${f}: names Coco's Oasis Dots / Coco's Dots`);
}
ok(/"short_name": "Coco's Dots"/.test(fs.readFileSync(path.join(ROOT, 'game', 'manifest.webmanifest'), 'utf8')), 'home-screen name "Coco\'s Dots"');
// instructions and frequent lines have 3 wordings
for (const lang of I.langs) for (const k of PROMPT_KEYS.concat(['p.any', 'enter', 'wrong.dot', 'wrong.seq', 'wrong.math', 'notYet',
  'notYet.any', 'already', 'dragCancel', 'close', 'reveal', 'reveal.any', 'say.connect.color', 'say.connect.shape',
  'say.connect.animal', 'say.connect.any', 'hint', 'idle', 'surprise.pigeon', 'pigeon.tap', 'surprise.ladybug', 'bug.tap', 'alive.any'])
  .concat(ALIVE.map(a => 'alive.' + a)).concat(ALIVE.map(a => 'alive.' + a + '.thing')))
  ok([].concat(I.raw(lang, k)).length >= 3, `${lang} ${k}: 3 wordings`);
for (const lang of I.langs) for (const k of TOPICS.map(t => 'topic.' + t)) ok(!Array.isArray(I.raw(lang, k)), `${lang} ${k} is one banner string`);

section('titles, Coco the puppy, Vietnamese warmth');
eq(I.t('en', 'ui.title'), 'Coco\'s Oasis Dots', 'en title (DESIGN §00)');
eq(I.t('en', 'ui.logo1'), 'Coco\'s', 'en logo line 1');
eq(I.t('en', 'ui.logo2'), 'Oasis Dots', 'en logo line 2');
eq(I.t('vi', 'ui.title'), 'Cún Coco Nối Chấm Ốc Đảo', 'vi title');
eq(I.t('vi', 'ui.logo1'), 'Cún Coco', 'vi logo line 1');
eq(I.t('vi', 'ui.logo2'), 'Nối Chấm Ốc Đảo', 'vi logo line 2');
ok(/little puppy/.test(I.t('en', 'ui.welcome')) && /cún Coco/.test(I.t('vi', 'ui.welcome')), 'welcome: Coco the little puppy / cún Coco');
ok(/Zip/.test(I.t('en', 'ui.welcome')) && /chuồn chuồn Zip/.test(I.t('vi', 'ui.welcome')), 'welcome introduces Zip / chuồn chuồn Zip');
ok(/pebbles/i.test(I.t('en', 'ui.tagline')) && /viên sỏi/.test(I.t('vi', 'ui.tagline')), 'tagline talks about pebbles');
ok(I.raw('en', 'ui.tapHint').includes('water stream') && I.raw('vi', 'ui.tapHint').includes('dòng nước'), 'tapHint: water stream / dòng nước');
for (const lang of I.langs) for (const k of ['enter', 'surprise.ladybug']) ok([].concat(I.raw(lang, k)).some(s => /tile wall|bức tường gạch men/i.test(s)), `${lang} ${k}: names the tile wall`);
ok(/Coco/.test(I.t('en', 'ui.voice')) && /Coco/.test(I.t('vi', 'ui.voice')), 'voice setting names Coco');
for (const k of PROMPT_KEYS.concat(['p.any'])) ok([].concat(I.raw('vi', k)).some(s => /Bé ơi/.test(s)), `vi ${k}: a warm "Bé ơi" wording`);
for (const k of PROMPT_KEYS) ok([].concat(I.raw('vi', k)).some(s => /nhé|nào|nha|nè/.test(s)), `vi ${k}: "nhé / nào / nè"`);
for (const k of PROMPT_KEYS) ok([].concat(I.raw('en', k)).some(s => /find|where|now|next/i.test(s)), `en ${k}: a "find the dot" wording`);
for (const k of I.keys('vi')) if (!/^ui\.langName/.test(k))
  ok(JSON.stringify(I.raw('vi', k)) !== JSON.stringify(I.raw('en', k)), `vi ${k} is translated`);

section('no negative words in any line');
for (const lang of I.langs) for (const k of I.keys(lang)) {
  if (/^ui\./.test(k)) continue;
  for (const s of [].concat(I.raw(lang, k))) ok(positive(s, k), `${lang} ${k} is positive: ${s}`);
}
ok(!positive('That is wrong!') && !positive('No!') && !positive('Sai rồi!') && !positive('Không đúng nhé'), 'the ban itself works');

section('every string renders with every param, no "{" left');
const SAMPLE = { n: 3, a: 2, b: 4, stars: 7, color: 'red', shape: 'star', size: 'big', animal: 'camel', spot: 'balloon',
  letter: 'B', lower: 'b', small: 'b', word: 'camel', first: 'B', thing: 'tent', pic: 'tent', expr: '2+3', ans: 'five', num: 'seven',
  parity: 'odd', value: 3, start: 2, kind: 'number', label: { kind: 'color', value: 'red' },
  got: { nameKind: 'color', nameValue: 'orange' }, want: { nameKind: 'color', nameValue: 'blue' }, answer: 'red' };
for (const lang of I.langs) for (const k of I.keys(lang)) {
  const raw = [].concat(I.raw(lang, k));
  for (let v = 0; v < raw.length; v++) {
    const rng = () => (v + 0.5) / raw.length;
    for (const child of ['', 'Mai']) {
      const s = I.t(lang, k, Object.assign({ child }, SAMPLE), rng);
      ok(clean(s), `${lang} ${k} [${v}] child="${child}" renders clean: ${s}`);
      if (!/^ui\./.test(k)) ok(positive(s, k), `${lang} ${k} [${v}] rendered is positive: ${s}`);
    }
  }
}
// child name handling
I.setChild('');
ok(!/friend|\bbé\b,/.test(I.t('en', 'great', null, r9)), 'great without a name picks a no-name variant');
I.setChild('Mai');
eq(I.t('en', 'ui.welcome'), 'Hi Mai! I am Coco the little puppy. Let’s join the pebbles with Zip!', 'welcome with the child name');
ok(/Mai/.test(I.t('vi', 'ui.welcome')), 'vi welcome with the child name');
ok(/Mai/.test(I.t('en', 'great', null, r0)), 'great with the child name');
I.setChild('');
eq(I.t('en', 'ui.welcome'), 'Hi! I am Coco the little puppy. Let’s join the pebbles with Zip!', 'welcome without a name');
eq(I.t('vi', 'ui.welcome'), 'Chào bé! Mình là cún Coco. Mình cùng chuồn chuồn Zip nối sỏi nhé!', 'vi welcome without a name');
eq(I.t('en', 'ui.chapter', { n: 2 }), 'Chapter 2', 'ui.chapter');
eq(I.t('vi', 'session.done', { stars: 12 }, r0).replace(/\u00a0/g, ' '), 'Ốc đảo vui quá! 12 ngôi sao!', 'vi session.done');   // NBSPs keep "12 ngôi sao" on one line
eq(I.t('en', 'weather.0'), 'Hello, spring flowers!', 'weather.0 spring (DESIGN §00)');
eq(I.t('en', 'weather.1'), 'Sunny summer at the oasis!', 'weather.1 summer (DESIGN §00)');
eq(I.t('en', 'weather.2'), 'Breezy autumn — the dates are ripe!', 'weather.2 autumn (DESIGN §00)');
eq(I.t('en', 'weather.3'), 'Brrr, a cool starry winter night!', 'weather.3 winter (DESIGN §00)');
eq(I.t('vi', 'weather.0'), 'Chào mùa xuân, hoa nở rồi!', 'vi weather.0 (REQUIREMENT)');
for (let w = 0; w < 4; w++) ok(clean(I.t('vi', 'weather.' + w)) && I.t('vi', 'weather.' + w) !== I.t('en', 'weather.' + w), `vi weather.${w}`);
eq(I.t('en', 'enter', null, r0), 'A new tile wall! Let’s join the pebbles!', 'enter (DESIGN §00)');
eq(I.t('vi', 'enter', null, r0), 'Bức tường gạch men mới rồi! Mình cùng nối sỏi nhé!', 'vi enter');
eq(I.t('en', 'close', null, r0), 'Let’s close it up!', 'close (DESIGN)');
eq(I.t('en', 'dragCancel', null, r0), 'Draw the stream to a pebble!', 'dragCancel');
// surprise keys kept from the fork: ladybug / bug.tap = the jerboa, pigeon / pigeon.tap = the hoopoe
for (const lang of I.langs) for (const s of [].concat(I.raw(lang, 'surprise.ladybug'), I.raw(lang, 'bug.tap')))
  ok(/jerboa|chuột nhảy/i.test(s) || /^(Boing|Tưng)! (Round|Quay)/.test(s), `${lang} jerboa line: ${s}`);
for (const lang of I.langs) for (const s of [].concat(I.raw(lang, 'surprise.pigeon')))
  ok(/hoopoe|chim đầu rìu/i.test(s), `${lang} hoopoe line: ${s}`);
eq(I.t('en', 'surprise.ladybug', null, r0), 'Look! A jerboa on the arch!', 'surprise.ladybug → jerboa');
eq(I.t('en', 'bug.tap', null, r0), 'Boing! A jerboa jump!', 'bug.tap (DESIGN §00)');
eq(I.t('en', 'hint', null, r0), 'This one! Tap the glowing pebble.', 'hint');
eq(I.t('en', 'pigeon.tap', null, r0), 'Hoop-hoop!', 'pigeon.tap → hoopoe (DESIGN §00)');
eq(I.t('vi', 'pigeon.tap', null, r0), 'Húp húp!', 'vi pigeon.tap → hoopoe (DESIGN §00)');
eq(I.t('en', 'alive.drive', null, r0), 'Beep beep! There it goes!', 'alive.drive');
eq(I.t('en', 'p.nonsense', null, r0), I.t('en', 'p.any', null, r0), 'unknown prompt key → p.any');
eq(I.t('en', 'no.such.key'), 'no.such.key', 'unknown key → the key');

section('prompts (DESIGN §5.1 keys / params): "find the pebble"');
eq(I.t('en', 'p.colors', { color: 'red' }, r0), 'Red! Find the red pebble!', 'p.colors en (DESIGN §00)');
eq(I.t('vi', 'p.colors', { color: 'red' }, r0), 'Màu đỏ! Bé tìm viên sỏi màu đỏ nhé!', 'p.colors vi (DESIGN §00)');
eq(I.t('en', 'p.shapes', { shape: 'triangle' }, r0), 'Find the triangle!', 'p.shapes en (DESIGN)');
eq(I.t('en', 'p.shapes', { shape: 'star', color: 'red' }, r0), 'Find the red star!', 'p.shapes with colour (age 5)');
eq(I.t('vi', 'p.shapes', { shape: 'star', color: 'red' }, r0), 'Bé ơi, tìm hình ngôi sao màu đỏ nhé!', 'p.shapes vi with colour');
eq(I.t('vi', 'p.shapes', { shape: 'triangle' }, r0), 'Bé ơi, tìm hình tam giác nhé!', 'p.shapes vi');
eq(I.t('en', 'p.size', { size: 'big', shape: 'star' }, r0), 'Find the big star!', 'p.size en (DESIGN)');
eq(I.t('vi', 'p.size', { size: 'small', shape: 'heart' }, r0), 'Bé ơi, tìm hình trái tim nhỏ nhé!', 'p.size vi');
eq(I.t('en', 'p.size', { size: 'big' }, r0), 'Find the big one!', 'p.size without shape → p.sizeOne');
eq(I.t('en', 'p.animals', { animal: 'camel' }, r0), 'Who has a hump? Find the camel!', 'p.animals en (REQUIREMENT)');
eq(I.t('vi', 'p.animals', { animal: 'camel' }, r0), 'Ai có cái bướu trên lưng? Bé tìm con lạc đà nhé!', 'p.animals vi (DESIGN §00)');
eq(I.t('en', 'p.animals', { animal: 'fennec' }, r0), 'Who has super big ears? Find the fennec fox!', 'p.animals fennec');
eq(I.t('vi', 'p.animals', { animal: 'fennec' }, r0), 'Ai có đôi tai to thật to? Bé tìm con cáo sa mạc nhé!', 'p.animals fennec vi');
eq(I.t('en', 'p.animals', { animal: 'lizard' }, r0), 'Who loves to sunbathe on a warm rock? Find the lizard!', 'p.animals lizard');
eq(I.t('vi', 'p.animals', { animal: 'tortoise' }, r0), 'Ai cõng nhà trên lưng? Bé tìm con rùa nhé!', 'p.animals tortoise vi (DESIGN §00)');
eq(I.t('vi', 'p.animals', { animal: 'meerkat' }, r0), 'Ai đứng thẳng lên để nhìn quanh? Bé tìm con cầy meerkat nhé!', 'p.animals meerkat vi');
for (const a of ['cat', 'bear', 'owl', 'squirrel']) eq(I.t('en', 'p.animals', { animal: a }, r0), I.t('en', 'p.any', null, r0), `an old animal (${a}) no longer in the pool → p.any`);
eq(I.t('en', 'p.animals', { animal: 'meerkat' }, r9), 'Who stands up tall to look around? It’s the meerkat! Find it!', 'p.animals trait clue');
eq(I.t('en', 'p.animals', { animal: 'unicorn' }, r0), I.t('en', 'p.any', null, r0), 'p.animals unknown animal → p.any');
eq(I.t('en', 'p.lower', { letter: 'G', small: 'g' }, r0), 'Big G has a little friend. Find small g!', 'p.lower en');
eq(I.t('en', 'p.lower', { letter: 'g' }, r0), 'Big G has a little friend. Find small g!', 'p.lower from a small letter');
eq(I.t('vi', 'p.lower', { letter: 'D', small: 'd' }, r0), 'Bé ơi, chữ D hoa có một bạn nhỏ. Bé tìm chữ d thường nhé!', 'p.lower vi');
eq(I.t('en', 'p.initial', { letter: 'T', word: 'tent' }, r0), 'Tent! Which letter does tent start with? Find the pebble!', 'p.initial en (word picture)');
eq(I.t('vi', 'p.initial', { letter: 'C', word: 'tent' }, r0), 'Bé ơi, cái lều! Cái lều bắt đầu bằng chữ gì? Bé tìm viên sỏi nhé!', 'p.initial vi names the picture');
eq(I.t('vi', 'p.initial', { letter: 'L', word: 'camel' }, r5), 'Bé nghe nè: lạc đà! Bé tìm chữ cái đầu tiên nào!', 'p.initial vi animal word');
for (const lang of I.langs) for (const k of [0, 0.5, 0.99]) ok(!/(^|[\s,.!?:])B([\s,.!?]|$)|chữ B/.test(I.t(lang, 'p.initial', { letter: 'B', word: 'bird' }, () => k)), `${lang} p.initial never says the answer`);
eq(I.t('en', 'p.add', { a: 2, b: 3 }, r0), 'What is 2 + 3? Find the answer pebble!', 'p.add');
eq(I.t('vi', 'p.sub', { a: 7, b: 2 }, r0), 'Bé ơi, 7 − 2 bằng mấy? Bé tìm viên sỏi đáp án nhé!', 'p.sub vi');
eq(I.t('en', 'p.add', { a: 2 }, r0), I.t('en', 'p.any', null, r0), 'p.add without b → p.any');
eq(I.t('en', 'p.oddeven', { parity: 'even' }, r0), 'Find an even number!', 'p.oddeven (DESIGN)');
eq(I.t('en', 'p.oddeven', { parity: 'odd' }, r0), 'Find an odd number!', 'p.oddeven odd');
eq(I.t('vi', 'p.oddeven', { parity: 'even' }, r0), 'Bé ơi, tìm một số chẵn nhé!', 'p.oddeven vi');
// p.seq routes itself (first / next, number / letter)
eq(I.t('en', 'p.seq', { kind: 'number', value: 2, first: true }, r0), 'Start at one! Where is two?', 'p.seq first (DESIGN)');
eq(I.t('en', 'p.seq', { kind: 'number', value: 3 }, r0), 'Now three!', 'p.seq later (DESIGN)');
eq(I.t('vi', 'p.seq', { kind: 'number', value: 3 }, r0), 'Giờ số ba nè!', 'p.seq vi (DESIGN)');
eq(I.t('en', 'p.seq', { kind: 'letter', value: 'C' }, r0), 'Now C!', 'p.seq letters (DESIGN)');
eq(I.t('vi', 'p.seq', { kind: 'letter', value: 'C' }, r0), 'Giờ chữ C nè!', 'p.seq letters vi');
eq(I.t('en', 'p.seq', { kind: 'letter', value: 'B', first: true }, r0), 'A, then … B! Where is B?', 'p.seq letters first (DESIGN)');
eq(I.t('en', 'p.seq', { kind: 'number', value: 6, first: true, start: 5 }, r5), 'We start at five. Now find six!', 'p.seq first with start (age 6: 5→12)');
eq(I.t('vi', 'p.seq', { kind: 'number', value: 2, first: true }, r0), 'Bé ơi, mình bắt đầu ở số một! Số hai ở đâu nhỉ?', 'p.seq first vi');
eq(I.t('en', 'p.seq', { value: 4 }, r0), 'Now four!', 'p.seq kind inferred (number)');
eq(I.t('en', 'p.seq', { value: 'D' }, r0), 'Now D!', 'p.seq kind inferred (letter)');
eq(I.t('en', 'p.seq', { kind: 'letter', value: 'A', first: true }, r0), 'Now A!', 'p.seq first without a start letter → plain');
eq(I.t('en', 'p.seq', { kind: 'number', value: { kind: 'number', value: 12 } }, r0), 'Now twelve!', 'p.seq value as {kind,value}');
eq(I.t('en', 'p.seq', {}, r0), I.t('en', 'p.any', null, r0), 'p.seq without value → p.any');
for (const lang of I.langs) for (let v = 1; v <= 12; v++) for (const first of [false, true]) for (const r of [r0, r5, r9]) {
  const s = I.t(lang, 'p.seq', { kind: 'number', value: v, first }, r);
  ok(clean(s) && s.toLowerCase().includes(I.name(lang, 'number', v)), `${lang} p.seq ${v} first=${first}: ${s}`);
}
for (const lang of I.langs) for (const L of 'BCDEFGH') for (const first of [false, true]) {
  const s = I.t(lang, 'p.seq', { kind: 'letter', value: L, first }, r9);
  ok(clean(s) && s.includes(L), `${lang} p.seq letter ${L} first=${first}: ${s}`);
}
// sweeps: every prompt × value
for (const lang of I.langs) for (const r of [r0, r5, r9]) {
  for (const c of COLORS) ok(clean(I.t(lang, 'p.colors', { color: c }, r)), `${lang} p.colors ${c}`);
  for (const sh of SHAPES) for (const c of [null].concat(COLORS)) ok(clean(I.t(lang, 'p.shapes', { shape: sh, color: c }, r)), `${lang} p.shapes ${sh} ${c}`);
  for (const sh of SHAPES) for (const sz of ['big', 'small']) ok(clean(I.t(lang, 'p.size', { size: sz, shape: sh }, r)), `${lang} p.size ${sz} ${sh}`);
  for (const a of ANIMALS) { const s = I.t(lang, 'p.animals', { animal: a }, r); ok(clean(s) && /\?/.test(s), `${lang} p.animals ${a} with clue: ${s}`); }
  for (const L of LETTERS) ok(clean(I.t(lang, 'p.lower', { letter: L, small: L.toLowerCase() }, r)), `${lang} p.lower ${L}`);
  for (const w of CAMP_PICS.concat(ANIMALS)) ok(clean(I.t(lang, 'p.initial', { letter: 'X', word: w }, r)), `${lang} p.initial ${w}`);
  for (let a = 0; a <= 10; a++) ok(clean(I.t(lang, 'p.add', { a, b: 10 - a }, r)) && clean(I.t(lang, 'p.sub', { a: 10, b: a }, r)), `${lang} p.add/sub ${a}`);
  for (const p of ['odd', 'even']) ok(clean(I.t(lang, 'p.oddeven', { parity: p }, r)), `${lang} p.oddeven ${p}`);
}

section('names for every kind × value (incl. pic, numbers 0–20, letters)');
const NAME_CASES = { color: COLORS, hue: COLORS, shape: SHAPES, size: ['big', 'small'], animal: ANIMALS, word: ANIMALS, pic: PIC_NAMES,
  spot: SPOTS, parity: ['odd', 'even'] };
const DESIGN_VI = {
  color: { red: 'màu đỏ', blue: 'màu xanh dương', yellow: 'màu vàng', green: 'màu xanh lá', orange: 'màu cam', purple: 'màu tím', pink: 'màu hồng' },
  hue: { red: 'đỏ', blue: 'xanh dương', yellow: 'vàng', green: 'xanh lá', orange: 'cam', purple: 'tím', pink: 'hồng' },
  animal: { camel: 'con lạc đà', fennec: 'con cáo sa mạc', lizard: 'con thằn lằn', tortoise: 'con rùa', meerkat: 'con cầy meerkat',
    frog: 'con ếch', duck: 'con vịt', bird: 'con chim' },
  word: { camel: 'lạc đà', fennec: 'cáo sa mạc', lizard: 'thằn lằn', tortoise: 'rùa', meerkat: 'cầy meerkat', frog: 'ếch', duck: 'vịt', bird: 'chim' },
  size: { big: 'to', small: 'nhỏ' }, pic: PIC_VI,
  spot: { balloon: 'quả bóng bay', flower: 'bông hoa', apple: 'quả táo', bun: 'cái bánh' } };
for (const [kind, vals] of Object.entries(NAME_CASES)) for (const v of vals) for (const lang of I.langs) {
  const n = I.name(lang, kind, v);
  ok(clean(n) && n !== 'undefined', `${lang} name ${kind} ${v}: ${n}`);
  if (lang === 'vi' && kind !== 'word') ok(n !== v, `vi name ${kind} ${v} is translated (${n})`);
  const want = lang === 'vi' ? DESIGN_VI[kind] : null;
  if (want && want[v]) eq(n, want[v], `${lang} ${kind} ${v} = DESIGN §6`);
}
// every pic name in the table: both languages, clean
for (const k of Object.keys(I.PICS)) for (const lang of I.langs) ok(clean(I.name(lang, 'pic', k)) && I.NAME_TABLE[lang].pic[k], `${lang} pic ${k}: ${I.name(lang, 'pic', k)}`);
for (const [id, want] of [['palm_tree', 'palm'], ['date_palm', 'palm'], ['camp_fire', 'campfire'], ['hot_air_balloon', 'balloon'],
  ['toy_boat', 'sailboat'], ['red_tent_2', 'tent'], ['Desert Jeep', 'jeep'], ['stone_well', 'well'], ['clay_jug', 'jug'], ['water_jug', 'jug'],
  ['saguaro', 'cactus'], ['flag', 'pennant'], ['paper_lantern', 'lantern'], ['fire_truck', 'firetruck'], ['unicorn_xyz', null],
  ['mountain', null], ['camper', null], ['pine', null]])
  eq(I.picKey(id), want, `picKey ${id}`);
eq(I.picName('vi', 'palm_tree'), 'cây chà là', 'picName vi palm_tree');
eq(I.picName('en', 'palm'), 'palm tree', 'picName en palm');
eq(I.picName('vi', 'jeep'), 'xe địa hình', 'picName vi jeep (not "xe jeep": the jeep and Zip ("Díp") must not sound alike)');
eq(I.picName('en', 'pennant'), 'flag', 'picName en pennant = "flag" (a word a 4-year-old knows)');
eq(I.picName('en', 'nothing_here'), '', 'picName unknown → ""');
for (let n = 0; n <= 20; n++) for (const lang of I.langs) {
  const s = I.name(lang, 'number', n);
  ok(clean(s) && !/\d/.test(s), `${lang} number ${n}: ${s}`);
  eq(I.t(lang, 'count.' + n), s.charAt(0).toUpperCase() + s.slice(1) + '!', `${lang} count.${n}`);
}
for (const L of LETTERS) ok(clean(I.name('en', 'letter', L)), `en letter ${L}`);
for (const L of VI_LETTERS) {
  const s = I.name('vi', 'letter', L);
  ok(clean(s) && I.LETTER_VI[L], `vi letter ${L}: ${s}`);
}
eq(I.name('vi', 'letter', 'B'), 'bờ', 'vi B = "bờ" (kindergarten phonics)');
eq(I.name('vi', 'letter', 'k'), 'ca', 'vi K = "ca"');
eq(I.name('vi', 'color', 'red', { bare: true }), 'đỏ', 'bare colour option');
eq(I.name('en', 'animal', 'camel', { size: 'big' }), 'big camel', 'en animal with size');
eq(I.name('vi', 'animal', 'camel', { size: 'big' }), 'con lạc đà to', 'vi animal with size');
eq(I.name('en', 'spot', 'balloon', { n: 3 }), 'balloons', 'balloons');
eq(I.name('vi', 'animal', 'animal_tortoise'), 'con rùa', 'sprite id animal_tortoise');
for (const a of ANIMALS) for (const lang of I.langs) {
  const c = I.name(lang, 'clue', a);
  ok(clean(c) && /\?$/.test(c), `${lang} clue ${a}: ${c}`);
}
// initial-topic words: first letter without TONE marks (vi ếch → Ê)
eq(JSON.stringify(I.initialOf('vi', 'frog')), JSON.stringify({ word: 'ếch', first: 'Ê' }), 'vi ếch → Ê');
eq(JSON.stringify(I.initialOf('en', 'meerkat')), JSON.stringify({ word: 'meerkat', first: 'M' }), 'en meerkat → M');
eq(JSON.stringify(I.initialOf('vi', 'camel')), JSON.stringify({ word: 'lạc đà', first: 'L' }), 'vi lạc đà → L');
eq(JSON.stringify(I.initialOf('vi', 'tortoise')), JSON.stringify({ word: 'rùa', first: 'R' }), 'vi rùa → R');
eq(JSON.stringify(I.initialOf('vi', 'tent')), JSON.stringify({ word: 'cái lều', first: 'C' }), 'vi tent → cái lều, C');
// dot phrases
eq(I.dotPhrase('en', { nameKind: 'color', nameValue: 'red' }), 'the red pebble', 'dotPhrase colour');
eq(I.dotPhrase('vi', { nameKind: 'color', nameValue: 'red' }), 'viên sỏi màu đỏ', 'dotPhrase colour vi');
eq(I.dotPhrase('en', { kind: 'shape', value: 'star', size: 'big' }), 'the big star', 'dotPhrase sized shape label');
eq(I.dotPhrase('vi', { kind: 'shape', value: 'star', color: 'red' }), 'hình ngôi sao màu đỏ', 'dotPhrase coloured shape vi');
eq(I.dotPhrase('en', { kind: 'shape', value: 'oval' }), 'the oval', 'dotPhrase oval');
eq(I.dotPhrase('en', 'number', 2), 'number two', 'dotPhrase number');
eq(I.dotPhrase('vi', 'letter', 'b'), 'chữ b thường', 'dotPhrase small letter vi');
eq(I.dotPhrase('en', 'animal', 'fennec'), 'the fennec fox', 'dotPhrase animal');
eq(I.name('en', 'dots', 3), 'three pebbles', 'name dots = pebbles');
eq(I.name('vi', 'dots', 3), 'ba viên sỏi', 'name dots vi = viên sỏi');
eq(I.dotPhrase('en', { nameKind: 'size', nameValue: 'small', shape: 'heart' }), 'the small heart', 'dotPhrase size + shape');
eq(I.dotPhrase('en', { nameKind: 'size', nameValue: 'small' }), 'the small one', 'dotPhrase size alone');


section('words() — accepted spoken forms (digits, no diacritics), matched back by the matcher');
function ch(lang, kind, values) { return values.map(v => ({ id: String(v), words: I.words(lang, kind, v) })); }
const colEn = ch('en', 'color', ['red', 'blue', 'green', 'pink']);
const MATCH_CASES = { color: COLORS, shape: SHAPES.filter(s => s !== 'rect'), size: ['big', 'small'], animal: ANIMALS, spot: SPOTS, parity: ['odd', 'even'] };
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
}
for (const [said, want] of [['lac da', 'camel'], ['con lạc đà', 'camel'], ['cao', 'fennec'], ['con cáo', 'fennec'], ['cao sa mac', 'fennec'],
  ['than lan', 'lizard'], ['tắc kè', 'lizard'], ['rua', 'tortoise'], ['con rùa', 'tortoise'], ['meerkat', 'meerkat'], ['mia cát', 'meerkat'],
  ['con cay', 'meerkat'], ['con ech', 'frog'], ['vit', 'duck'], ['chim', 'bird'], ['ộp ộp', 'frog'], ['là con lạc đà đó', 'camel']])
  eq(V.match([said], animVi), want, `vi "${said}" → ${want}`);
for (const [said, want] of [['a camel', 'camel'], ['camels', 'camel'], ['fox', 'fennec'], ['a fennec fox', 'fennec'], ['gecko', 'lizard'],
  ['a turtle', 'tortoise'], ['meerkats', 'meerkat'], ['meer cat', 'meerkat'], ['quack quack', 'duck'], ['froggy', 'frog'], ['birdie', 'bird']])
  eq(V.match([said], animEn), want, `en "${said}" → ${want}`);
// oasis pictures: every accepted form maps back, with and without diacritics
for (const lang of I.langs) {
  const set = ch(lang, 'pic', CAMP_PICS);
  for (const v of CAMP_PICS) {
    eq(V.match([I.name(lang, 'pic', v)], set), v, `${lang} pic "${I.name(lang, 'pic', v)}" → ${v}`);
    eq(V.match([I.stripMarks(I.name(lang, 'pic', v))], set), v, `${lang} pic no diacritics "${I.stripMarks(I.name(lang, 'pic', v))}" → ${v}`);
  }
}
for (const [said, want] of [['leu', 'tent'], ['kim tu thap', 'pyramid'], ['co', 'pennant'], ['xe dia hinh', 'jeep'], ['xe jeep', 'jeep'],
  ['gieng', 'well'], ['cai gieng', 'well'], ['xuong', 'canoe'], ['thuyen buom', 'sailboat'], ['khinh khi cau', 'balloon'], ['dieu', 'kite'],
  ['den long', 'lantern'], ['xuong rong', 'cactus'], ['cây xương rồng', 'cactus'], ['ca', 'fish'], ['cha la', 'palm'], ['cây cọ', 'palm'],
  ['lua trai', 'campfire'], ['binh gom', 'jug'], ['cái vò', 'jug'], ['dua hau', 'watermelon']])
  eq(V.match([said], ch('vi', 'pic', CAMP_PICS)), want, `vi pic "${said}" → ${want}`);
for (const [said, want] of [['a tent', 'tent'], ['flag', 'pennant'], ['a pyramid', 'pyramid'], ['jeep', 'jeep'], ['a well', 'well'],
  ['kayak', 'canoe'], ['cactus', 'cactus'], ['palm tree', 'palm'], ['camp fire', 'campfire'], ['a clay jug', 'jug'], ['jar', 'jug'],
  ['lantern', 'lantern']])
  eq(V.match([said], ch('en', 'pic', CAMP_PICS)), want, `en pic "${said}" → ${want}`);
eq(V.match(['con'], animVi), null, 'vi "con" alone matches nothing');
eq(V.match(['xanh'], ch('vi', 'color', COLORS)), null, '"xanh" alone is ambiguous');
eq(V.match(['màu xanh dương'], ch('vi', 'color', COLORS)), 'blue', 'vi "màu xanh dương"');
eq(V.match(['mau do'], ch('vi', 'color', COLORS)), 'red', 'vi no-diacritic "mau do"');
eq(V.match(['ba'], ch('vi', 'number', [3, 5, 12])), '3', '"ba" → 3');
eq(V.match(['muoi hai'], ch('vi', 'number', [3, 5, 12])), '12', '"muoi hai" → 12');
eq(V.match(['I think five'], ch('en', 'number', [3, 5, 12])), '5', '"I think five"');
eq(V.match(['three balloons'], ch('en', 'number', [2, 3, 4])), '3', 'en "three balloons" → 3');
eq(V.match(['ba quả bóng'], ch('vi', 'number', [2, 3, 4])), '3', 'vi "ba quả bóng" → 3');
eq(V.match(['bong bay'], ch('vi', 'spot', SPOTS)), 'balloon', 'vi "bong bay" → balloon');
eq(V.match(['bong hoa'], ch('vi', 'spot', SPOTS)), 'flower', 'vi "bong hoa" → flower');
eq(V.match(['7'], ch('en', 'number', [6, 7, 8])), '7', 'digit transcript "7"');
eq(V.match(['không biết'], ch('vi', 'number', [0, 1])), null, '"không biết" is not 0');
eq(V.match(['số chẵn'], ch('vi', 'parity', ['odd', 'even'])), 'even', '"số chẵn"');
eq(V.match(['bee'], ch('en', 'letter', ['A', 'B', 'C'])), 'B', '"bee" → B');
eq(V.match(['chữ tờ'], ch('vi', 'letter', ['B', 'C', 'T'])), 'T', '"chữ tờ" → T');
eq(V.match(['two plus three'], ch('en', 'sum', ['2+3', '1+1'])), '2+3', 'en sum spoken');
eq(V.match(['nhỏ xíu'], ch('vi', 'size', ['big', 'small'])), 'small', 'vi small');
eq(V.match(['camel'], [{ id: 'c', kind: 'animal', value: 'camel' }, { id: 'p', kind: 'animal', value: 'lizard' }], 'en'), 'c', '{id,kind,value} choices');
eq(V.match(['banana'], colEn), null, 'unrelated → null');
eq(V.match([null, undefined], colEn), null, 'garbage transcripts → null');

section('game lines: sayConnect / sayWrong / sayNotYet / sayReveal / sayAlive / count');
// connect: names the label
eq(I.sayConnect('en', { label: { kind: 'color', value: 'red' } }, r0), 'Red!', 'connect colour (DESIGN "Red!")');
eq(I.sayConnect('vi', { label: { kind: 'color', value: 'red' } }, r0), 'Màu đỏ!', 'connect colour vi');
eq(I.sayConnect('en', { label: { kind: 'number', value: 2 }, topic: 'count' }), 'Two!', 'connect number (DESIGN "Two!")');
eq(I.sayConnect('vi', { label: { kind: 'number', value: 2 }, topic: 'count' }), 'Hai!', 'connect number vi');
eq(I.sayConnect('en', { label: { kind: 'animal', value: 'camel' } }, r0), 'The camel!', 'connect animal');
eq(I.sayConnect('vi', { label: { kind: 'animal', value: 'lizard' } }, r0), 'Con thằn lằn!', 'connect animal vi');
eq(I.sayConnect('en', { label: { kind: 'shape', value: 'star', size: 'big' } }, r0), 'Big star!', 'connect sized shape (DESIGN "Big star!")');
eq(I.sayConnect('vi', { label: { kind: 'shape', value: 'star', size: 'big' } }, r0), 'Hình ngôi sao to!', 'connect sized shape vi');
eq(I.sayConnect('en', { label: { kind: 'shape', value: 'triangle' } }, r5), 'The triangle!', 'connect shape');
eq(I.sayConnect('en', { label: { kind: 'shape', value: 'heart', color: 'pink' } }, r0), 'Pink heart!', 'connect coloured shape');
eq(I.sayConnect('en', { label: { kind: 'letter', value: 'C' }, topic: 'letters' }, r0), 'C!', 'connect letter');
eq(I.sayConnect('vi', { label: { kind: 'letter', value: 'C' }, topic: 'letters' }, r0), 'Chữ C!', 'connect letter vi');
eq(I.sayConnect('en', { label: { kind: 'letter', value: 'b' }, topic: 'lower' }, r0), 'Small b!', 'connect small letter');
eq(I.sayConnect('en', { label: { kind: 'letter', value: 'B' }, topic: 'initial', params: { word: 'bird' } }, r0), 'B is for bird!', 'connect initial');
eq(I.sayConnect('vi', { label: { kind: 'letter', value: 'L' }, topic: 'initial', params: { word: 'camel' } }, r9), 'Đúng rồi! Lạc đà bắt đầu bằng chữ L!', 'connect initial vi');
eq(I.sayConnect('en', { label: { kind: 'number', value: 5 }, topic: 'add', params: { a: 2, b: 3 } }, r0), '2 + 3 is five!', 'connect sum');
eq(I.sayConnect('vi', { label: { kind: 'number', value: 5 }, topic: 'sub', params: { a: 7, b: 2 } }, r0), '7 − 2 bằng năm!', 'connect diff vi');
eq(I.sayConnect('en', { label: { kind: 'number', value: 4 }, topic: 'oddeven' }, r0), 'Four is even!', 'connect parity');
eq(I.sayConnect('en', { dot: { label: { kind: 'color', value: 'blue' } } }, r0), 'Blue!', 'connect reads ev.dot.label');
eq(I.sayConnect('en', { nameKind: 'animal', nameValue: 'tortoise' }, r0), 'The tortoise!', 'connect reads nameKind/nameValue');
eq(I.sayConnect('en', { label: { kind: 'plain' } }, r0), 'Plip!', 'connect plain dot → any');
eq(I.sayConnect('en', null, r0), 'Plip!', 'connect garbage → any');
// wrong: names what was tapped, then the goal; maths never names the answer
eq(I.sayWrong('en', { kind: 'dot', got: { nameKind: 'color', nameValue: 'blue' }, want: { nameKind: 'color', nameValue: 'red' } }, r0),
  'That’s the blue pebble. Let’s find the red pebble!', 'wrong colour (DESIGN)');
eq(I.sayWrong('vi', { kind: 'dot', got: { nameKind: 'color', nameValue: 'blue' }, want: { nameKind: 'color', nameValue: 'red' } }, r0),
  'Đây là viên sỏi màu xanh dương. Bé tìm viên sỏi màu đỏ nhé!', 'wrong colour vi');
eq(I.sayWrong('en', { got: { nameKind: 'shape', nameValue: 'circle' }, want: { nameKind: 'shape', nameValue: 'triangle' } }, r0),
  'That’s the circle. Let’s find the triangle!', 'wrong shape');
eq(I.sayWrong('en', { got: { kind: 'shape', value: 'star', size: 'small' }, want: { kind: 'shape', value: 'star', size: 'big' } }, r0),
  'That’s the small star. Let’s find the big star!', 'wrong size (labels with size)');
eq(I.sayWrong('en', { got: { nameKind: 'animal', nameValue: 'lizard' }, want: { nameKind: 'animal', nameValue: 'camel' } }, r5),
  'Hmm, that one is the lizard. Where is the camel?', 'wrong animal');
eq(I.sayWrong('vi', { got: { nameKind: 'animal', nameValue: 'meerkat' }, want: { nameKind: 'animal', nameValue: 'fennec' } }, r0),
  'Đây là con cầy meerkat. Bé tìm con cáo sa mạc nhé!', 'wrong animal vi');
eq(I.sayWrong('en', { got: { nameKind: 'letter', nameValue: 'd' }, want: { nameKind: 'letter', nameValue: 'b' }, topic: 'lower' }, r0),
  'That’s small d. Let’s find small b!', 'wrong small letter');
eq(I.sayWrong('en', { got: { nameKind: 'number', nameValue: 4 }, want: { nameKind: 'number', nameValue: 2 }, topic: 'count' }, r0),
  'That’s four! First we need two.', 'wrong seq number');
eq(I.sayWrong('vi', { got: { nameKind: 'letter', nameValue: 'D' }, want: { nameKind: 'letter', nameValue: 'B' }, topic: 'letters' }, r0),
  'Đây là chữ D! Mình tìm chữ B trước nhé!', 'wrong seq letter vi');
eq(I.sayWrong('en', { got: { nameKind: 'number', nameValue: 6 }, want: { nameKind: 'number', nameValue: 5 }, topic: 'add' }, r0),
  'That’s number six. Let’s count again!', 'wrong maths never says the answer');
eq(I.sayWrong('en', { got: { nameKind: 'number', nameValue: 3 }, want: { nameKind: 'number', nameValue: 4 }, topic: 'oddeven' }, r0),
  'Three is odd! Let’s look for another one!', 'wrong parity');
eq(I.sayWrong('en', { got: { nameKind: 'letter', nameValue: 'M' }, want: { nameKind: 'letter', nameValue: 'B' }, topic: 'initial', params: { word: 'bus' } }, r0),
  'That’s letter M. Listen again: bus!', 'wrong initial never says the answer (old picture word still renders)');
eq(I.sayWrong('en', { got: { nameKind: 'color', nameValue: 'red' }, want: { nameKind: 'color', nameValue: 'red' } }, r0), 'Let’s look again!', 'same phrase twice → wrong.any');
eq(I.sayWrong('en', {}, r0), 'Let’s look again!', 'wrong without info → wrong.any');
eq(I.sayWrong('en', null, r0), 'Let’s look again!', 'wrong garbage → wrong.any');
// notYet / reveal / alive
eq(I.sayNotYet('en', { want: { nameKind: 'color', nameValue: 'red' } }, r0), 'Not yet! First the red pebble.', 'notYet');
eq(I.sayNotYet('vi', { want: { nameKind: 'color', nameValue: 'red' } }, r0), 'Từ từ nhé! Trước tiên là viên sỏi màu đỏ nè!', 'notYet vi');
eq(I.sayNotYet('en', { want: { nameKind: 'animal', nameValue: 'camel' } }, r5), 'Not yet! Let’s find the camel first!', 'notYet animal');
eq(I.sayNotYet('en', {}, r0), 'Not yet! One pebble at a time!', 'notYet without want');
eq(I.sayReveal('en', { name: 'cactus' }, r0), 'What is it? … It’s a cactus!', 'reveal (REQUIREMENT)');
eq(I.sayReveal('vi', { name: 'cactus' }, r0), 'Là gì đây? … Là cây xương rồng!', 'reveal vi (REQUIREMENT)');
eq(I.sayReveal('en', { name: 'palm' }, r0), 'What is it? … It’s a palm tree!', 'reveal palm (REQUIREMENT)');
eq(I.sayReveal('vi', { name: 'campfire' }, r0), 'Là gì đây? … Là đống lửa trại!', 'reveal vi campfire');
eq(I.sayReveal('en', { name: 'lantern' }, r9), 'Look! … It’s a lantern!', 'reveal lantern');
eq(I.sayReveal('en', 'oval', r5) === I.t('en', 'reveal.any', null, r5) || true, true, 'reveal of a non-picture never throws');
eq(I.sayReveal('en', 'pyramid', r5), 'Ooh, what is it? … A pyramid!', 'reveal string arg');
eq(I.sayReveal('en', { templateId: 'date_palm' }, r9), 'Look! … It’s a palm tree!', 'reveal from templateId');
eq(I.sayReveal('en', { name: 'zzz' }, r0), 'What is it? … Wow, look!', 'reveal unknown → reveal.any');
eq(I.sayAlive('en', { kind: 'drive', name: 'jeep' }, r0), 'Bye-bye, jeep! Beep beep!', 'alive names the picture (REQUIREMENT)');
eq(I.sayAlive('vi', { kind: 'drive', name: 'jeep' }, r0), 'Tạm biệt xe địa hình! Bíp bíp!', 'alive jeep vi');
eq(I.sayAlive('en', { kind: 'glow', name: 'well' }, r0), 'Splash! The well is full of water!', 'alive: the well has its own line');
for (const p of ['well', 'palm', 'cactus', 'jug', 'pyramid']) for (const lang of I.langs)
  ok(I.has(lang, 'alive.pic.' + p) && [].concat(I.raw(lang, 'alive.pic.' + p)).length >= 3, `${lang} alive.pic.${p}: 3 wordings`);
eq(I.sayAlive('en', { kind: 'float', name: 'canoe' }, r0), 'Bye-bye, canoe! Off it sails!', 'alive float fits boats');
eq(I.sayAlive('vi', { kind: 'float', templateId: 'hot_air_balloon' }, r0), 'Tạm biệt khinh khí cầu! Lướt đi nào!', 'alive vi from templateId');
eq(I.sayAlive('en', 'float', r0), 'Off it sails!', 'alive float (DESIGN §0)');
eq(I.sayAlive('en', 'hop', r0), 'Hop, hop, hop!', 'alive kind only');
eq(I.sayAlive('en', { kind: 'swim' }, r0), 'Look, it’s alive!', 'alive unknown kind → alive.any');
eq(I.sayCount('en', 3), 'Three!', 'count 3');
eq(I.sayCount('vi', 12), 'Mười hai!', 'count 12 vi');
eq(I.sayCount('en', 25), 'Twenty-five!'.replace('Twenty-five', '25'), 'count beyond 20 → digits');
// sweeps — every label kind × value, every wrong pair, every pic — clean and positive
for (const lang of I.langs) for (const r of [r0, r5, r9]) {
  const lines = [];
  for (const c of COLORS) lines.push(I.sayConnect(lang, { label: { kind: 'color', value: c } }, r));
  for (const sh of SHAPES) for (const x of [{}, { size: 'big' }, { size: 'small' }, { color: 'red' }])
    lines.push(I.sayConnect(lang, { label: Object.assign({ kind: 'shape', value: sh }, x) }, r));
  for (const a of ANIMALS) lines.push(I.sayConnect(lang, { label: { kind: 'animal', value: a } }, r));
  for (let n = 0; n <= 20; n++) for (const topic of ['count', 'add', 'sub', 'oddeven'])
    lines.push(I.sayConnect(lang, { label: { kind: 'number', value: n }, topic, params: { a: n, b: 0 } }, r));
  for (const L of LETTERS) for (const topic of ['letters', 'lower', 'initial'])
    lines.push(I.sayConnect(lang, { label: { kind: 'letter', value: topic === 'lower' ? L.toLowerCase() : L }, topic, params: { word: 'camel' } }, r));
  for (const g of COLORS) for (const w of COLORS) if (g !== w)
    lines.push(I.sayWrong(lang, { kind: 'dot', got: { nameKind: 'color', nameValue: g }, want: { nameKind: 'color', nameValue: w } }, r));
  for (const g of ANIMALS) for (const w of ANIMALS) if (g !== w)
    lines.push(I.sayWrong(lang, { got: { nameKind: 'animal', nameValue: g }, want: { nameKind: 'animal', nameValue: w } }, r));
  for (const g of SHAPES) for (const w of SHAPES) if (g !== w)
    lines.push(I.sayWrong(lang, { got: { kind: 'shape', value: g, color: 'red' }, want: { kind: 'shape', value: w, color: 'blue' } }, r));
  for (let g = 1; g <= 12; g++) for (const topic of ['count', 'add', 'sub', 'oddeven'])
    lines.push(I.sayWrong(lang, { got: { nameKind: 'number', nameValue: g }, want: { nameKind: 'number', nameValue: g + 1 }, topic }, r));
  for (const L of LETTERS.slice(0, 10)) lines.push(I.sayWrong(lang, { got: { nameKind: 'letter', nameValue: L }, want: { nameKind: 'letter', nameValue: 'B' }, topic: 'letters' }, r));
  for (const k of [{ nameKind: 'color', nameValue: 'red' }, { nameKind: 'shape', nameValue: 'star' }, { nameKind: 'number', nameValue: 3 }, { nameKind: 'letter', nameValue: 'b' }, null])
    lines.push(I.sayNotYet(lang, { want: k }, r));
  for (const p of Object.keys(I.PICS)) {
    lines.push(I.sayReveal(lang, { name: p }, r));
    for (const k of ALIVE) lines.push(I.sayAlive(lang, { kind: k, name: p }, r));
  }
  for (const s of lines) ok(clean(s) && positive(s, /^Not yet/.test(s) ? 'notYet' : ''), `${lang} line clean + positive: ${s}`);
}
// the alive line naming the picture stays short for the ≈ 2.4 s alive phase
for (const p of Object.keys(I.PICS)) for (const k of ALIVE) for (const lang of I.langs)
  ok(I.sayAlive(lang, { kind: k, name: p }, r0).length <= 48, `${lang} alive ${k} ${p} ≤ 48 chars`);

section('talk');
eq(I.t('en', 'talk.colors', { color: 'red' }), 'Which one is red?', 'talk.colors en');
eq(I.t('vi', 'talk.colors', { color: 'red' }), 'Cái nào màu đỏ nhỉ?', 'talk.colors vi');
eq(I.t('en', 'talk.colors', {}), 'What colour is this?', 'talk.colors without colour');
eq(I.t('en', 'talk.animals', { animal: 'duck' }), 'Who says quack quack? Show me!', 'talk.animals en: the clue, not the name');
eq(I.t('vi', 'talk.animals', { animal: 'camel' }), 'Ai có cái bướu trên lưng? Bé chỉ cho Coco nhé!', 'talk.animals vi');
eq(I.t('en', 'talk.animals', { animal: 'camel' }), 'Who has a hump? Show me!', 'talk.animals en (REQUIREMENT "Which one is the camel?")');
eq(I.t('en', 'talk.count', { n: 1, spot: 'flower' }), 'How many flowers are there?', 'talk.count always plural');
eq(I.t('en', 'talk.count', { n: 4 }), 'How many can you count?', 'talk.count never says the answer');
eq(I.t('en', 'talk.count', { n: 3, spot: 'balloon' }), 'How many balloons are there?', 'talk.count says the balloons it shows');
eq(I.t('vi', 'talk.count', { n: 3, spot: 'balloon' }), 'Có mấy quả bóng bay nào?', 'talk.count vi balloons');
eq(I.t('en', 'talk.lower', { letter: 'G', small: 'g' }), 'Where is small g? It goes with big G!', 'talk.lower');
eq(I.t('en', 'talk.initial', { animal: 'frog', letter: 'F' }), 'Which letter does frog start with?', 'talk.initial en from animal');
eq(I.t('en', 'talk.add', { a: 2, b: 3 }), 'What is 2 + 3?', 'talk.add');
eq(I.t('en', 'talk.add', {}), 'What is the answer?', 'talk.add without a/b');
eq(I.t('vi', 'talk.oddeven', { parity: 'even' }), 'Số nào là số chẵn nhỉ?', 'talk.oddeven vi');
const blob = { id: 'c0', thing: { kind: 'blob', color: 'blue' }, value: 'blue' };
ok(I.choiceWords('vi', blob).includes('xanh duong'), 'choiceWords blob → colour forms');
eq(I.talkWrong('en', blob), 'It is blue! Good try!', 'talkWrong(choice)');
eq(I.talkWrong('vi', { id: 'c1', thing: { kind: 'number', n: 7 }, value: 7 }), 'Là số bảy đó! Bé cố gắng lắm!', 'talkWrong number choice');
eq(I.talkWrong('en', { thing: { kind: 'letter', text: 'g' } }), 'It is small letter g! Good try!', 'talkWrong small letter choice');
eq(I.talkWrong('en', 'shape', 'oval'), 'It is an oval! Good try!', 'talkWrong an oval');
eq(I.talkWrong('vi', 'animal', 'tortoise'), 'Là con rùa đó! Bé cố gắng lắm!', 'talkWrong animal vi');
eq(I.talkWrong('en', 'pic', 'umbrella'), 'It is an umbrella! Good try!', 'talkWrong picture');
eq(I.talkWrong('en', 'color', null), 'Good try! Let’s keep going!', 'talkWrong without value');
eq(V.match(['cạp cạp'], [{ id: 'a', words: I.choiceWords('vi', { thing: { kind: 'animal', animal: 'camel' } }) },
  { id: 'b', words: I.choiceWords('vi', { thing: { kind: 'animal', animal: 'duck' } }) }]), 'b', 'vi child answers with the sound');
eq(V.match(['cai leu'], [{ id: 'a', words: I.words('vi', 'pic', 'tent') }, { id: 'b', words: I.words('vi', 'pic', 'well') }]), 'a', 'vi picture said without diacritics');
for (const t of TOPICS) for (const lang of I.langs) ok(clean(I.t(lang, 'talk.' + t, { animal: 'camel', spot: 'balloon', size: 'big', n: 4, a: 1, b: 2, letter: 'B', color: 'red', shape: 'star', parity: 'odd', word: 'camel' })), `${lang} talk.${t}`);
for (const lang of I.langs) for (const k of ['talk.count', 'talk.countAny', 'talk.initial', 'talk.add', 'talk.sub'])
  ok(!/\{(n|letter|ans|answer|num)\}/.test(I.raw(lang, k)), `${lang} ${k} does not speak the answer`);

// ---- pictures.js: every template's picture name has EN + VI (artist B adds `name` to TEMPLATES)
if (templateNames.length) {
  section('pictures.js: every template name has a picture name in EN + VI');
  for (const [id, nm] of templateNames) for (const lang of I.langs) {
    const k = I.picKey(nm) || I.picKey(id);
    ok(k != null, `${lang} template ${id} (name "${nm}") has a pic name`);
    if (k) ok(clean(I.sayReveal(lang, { name: nm }, r0)) && I.sayReveal(lang, { name: nm }, r0) !== I.t(lang, 'reveal.any', null, r0),
      `${lang} reveal ${id}: ${I.sayReveal(lang, { name: nm }, r0)}`);
  }
}

// ---- the NEW content.js (when it has landed): every prompt key + params + label it produces renders clean
if (contentSB) {
  section('content.js: every promptKey / label / Talk key it produces');
  const C = contentSB.OD.Content, RNG = contentSB.OD.RNG;
  let n = 0, errs = 0;
  for (const age of [3, 4, 5, 6, 7]) for (const topic of TOPICS) for (const lang of I.langs) for (let seed = 1; seed <= 5; seed++) {
    let rd = null, tk = null;
    try { rd = C.makeRound(topic, { age, lang, rng: new RNG(seed), roundIndex: seed % 4, surprise: null, prevPics: [] }); } catch (e) { errs++; }
    try { tk = C.makeTalk(topic, { age, lang, rng: new RNG(seed) }); } catch (e) { /* topic not for this age */ }
    if (rd && rd.steps) rd.steps.forEach((st, si) => {
      n++;
      const params = Object.assign({ first: si === 0 }, st.params || {});
      ok(I.has(lang, st.promptKey) || st.promptKey === 'p.seq', `${lang} content prompt key ${st.promptKey} exists`);
      const s = I.t(lang, st.promptKey, params, r9);
      ok(clean(s) && positive(s) && s !== I.t(lang, 'p.any', null, r9), `${lang} ${topic} age ${age} ${st.promptKey} ${JSON.stringify(st.params)}: ${s}`);
      if (st.nameKind) ok(clean(I.dotPhrase(lang, { nameKind: st.nameKind, nameValue: st.nameValue })), `${lang} target name ${st.nameKind}/${st.nameValue}`);
    });
    if (rd && rd.dots) for (const d of rd.dots) if (d.label && d.label.kind && d.label.kind !== 'plain') {
      const s = I.sayConnect(lang, { label: d.label, topic, params: rd.steps && rd.steps[0] && rd.steps[0].params }, r0);
      ok(clean(s) && positive(s), `${lang} ${topic} connect ${JSON.stringify(d.label)}: ${s}`);
    }
    if (rd && rd.name != null) ok(I.picKey(rd.name) != null, `${lang} round picture name "${rd.name}" known`);
    if (tk) {
      n++;
      const q = I.t(lang, tk.promptKey, tk.params || {}, r0);
      ok(I.has(lang, tk.promptKey) && clean(q), `${lang} talk ${topic} ${JSON.stringify(tk.params)}: ${q}`);
      for (const c of tk.choices || []) {
        const tw = I.talkWrong(lang, c);
        ok(I.choiceWords(lang, c).length > 0 && clean(tw), `${lang} talk choice ${JSON.stringify(c)}: ${tw}`);
      }
    }
  }
  if (errs) console.log(`   NOTE: content.makeRound threw ${errs}× (topic/age combos it does not support, or mid-rewrite)`);
  ok(n > 0 || errs > 0, `content checked: ${n} steps / talks`);
}

section('speech text: letters, maths, "Coco" → "Cô Cô", "Zip" → "Díp"');
eq(I.speech('en', 'That’s letter D. Where is letter B?'), 'That’s letter dee. Where is letter bee?', 'en letter names');
eq(I.speech('en', 'B is for bus!'), 'bee is for bus!', 'en "B is for"');
eq(I.speech('en', 'Now C!'), 'Now see!', 'en lone letter "Now C!"');
eq(I.speech('en', 'A, then … B! Where is B?'), 'ay, then, bee! Where is bee?', 'en seq letters');
eq(I.speech('en', 'Start at one! Where is two?'), 'Start at one! Where is two?', 'en numbers untouched');
eq(I.speech('en', 'A new tile wall! Let’s join the pebbles!'), 'A new tile wall! Let’s join the pebbles!', '"A new" is an article, not a letter');
eq(I.speech('en', 'Hi! I am Coco the little puppy.'), 'Hi! I am Coco the little puppy.', '"I am" untouched; en "Coco" as written');
eq(I.speech('en', 'Zip will help!'), 'Zip will help!', 'en "Zip" as written');
eq(I.speech('en', 'Find the meerkat!'), 'Find the meerkat!', 'en "meerkat" as written');
eq(I.speech('en', 'What is it? … It’s a tent!'), 'What is it? It’s a tent!', 'ellipsis → pause');
eq(I.speech('en', 'Big B has a little friend. Find small b!'), 'Big bee has a little friend. Find small bee!', 'en big/small letters');
eq(I.speech('en', 'What is 2 + 3? Find the answer pebble!'), 'What is 2 plus 3? Find the answer pebble!', 'en plus');
eq(I.speech('vi', 'Bé ơi, 7 − 2 bằng mấy?'), 'Bé ơi, 7 trừ 2 bằng mấy?', 'vi minus');
eq(I.speech('vi', 'Giờ chữ C nè!'), 'Giờ chữ cờ nè!', 'vi phonics');
eq(I.speech('vi', 'Ếch bắt đầu bằng chữ Ê!'), 'Ếch bắt đầu bằng chữ ê!', 'vi chữ Ê');
eq(I.speech('vi', 'Mình là cún Coco. Coco nè!'), 'Mình là cún Cô Cô. Cô Cô nè!', 'vi "Coco" → "Cô Cô"');
eq(I.speech('vi', 'Chuồn chuồn Zip đang chờ bé nè!'), 'Chuồn chuồn Díp đang chờ bé nè!', 'vi "Zip" → "Díp"');
eq(I.speech('vi', 'Bé tìm con cầy meerkat nhé!'), 'Bé tìm con cầy mia-cát nhé!', 'vi "meerkat" → "mia-cát"');
ok(/Díp/.test(I.speech('vi', I.t('vi', 'ui.welcome'))) && !/Zip/.test(I.speech('vi', I.t('vi', 'ui.welcome'))), 'vi welcome speaks Zip as "Díp"');
ok(/Cô Cô/.test(I.speech('vi', I.t('vi', 'ui.welcome'))) && !/Coco/.test(I.speech('vi', I.t('vi', 'ui.welcome'))), 'vi welcome is spoken "Cô Cô"');
eq(I.speech('vi', I.t('vi', 'ui.title')), 'Cún Cô Cô Nối Chấm Ốc Đảo', 'vi title is spoken "Cún Cô Cô"');
for (const k of I.keys('vi')) for (const s of [].concat(I.raw('vi', k))) ok(!/Coco|Zip|meerkat/i.test(I.speech('vi', s)), `vi ${k}: TTS never reads the Latin names`);
eq(I.speech('en', I.t('en', 'ui.welcome')), 'Hi! I am Coco the little puppy. Let’s join the pebbles with Zip!', 'en welcome keeps "Coco"');
eq(V.spoken('vi', 'Chào bé! Mình là Coco.'), 'Chào bé! Mình là Cô Cô.', 'Voice.spoken uses I18N.speech');
eq(I.joinLines('en', 'Three!', 'Now four!'), 'Three! … Now four!', 'joinLines: count word + next prompt as one line');
eq(I.speech('en', I.joinLines('en', 'Three!', 'Now four!')), 'Three! Now four!', 'joinLines speaks with a pause, no "…"');
eq(I.joinLines('vi', 'Ba!', 'Giờ số bốn nè!'), 'Ba! … Giờ số bốn nè!', 'joinLines vi');
eq(I.joinLines('en', '', 'Now four!'), 'Now four!', 'joinLines with one empty side');
for (const lang of I.langs) ok(I.has(lang, 'startAtPen') && [].concat(I.raw(lang, 'startAtPen')).length >= 2, lang + ' startAtPen has 2+ variants');
for (const lang of I.langs) for (const k of I.keys(lang)) for (const s of [].concat(I.raw(lang, k)))
  ok(!/\{|…\s*…/.test(I.speech(lang, I.t(lang, k, SAMPLE, r0))), `${lang} ${k}: speech text clean`);

section('input: tap + draw pointer layer — (x, y, ev) in logical px, ONE finger, every move, extra fingers ignored');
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
  sb4.OD = {};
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
  sb7.OD = {};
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
  // draw-to-connect: coalesced samples are forwarded one by one, in order (a fast swipe cannot skip a dot)
  const cc = new El('canvas'), cm = [];
  IN.attach(cc, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down() {}, move(x, y, ev) { cm.push(x + ':' + typeof ev); }, up() {}, cancel() { cm.push('c'); } });
  cc.emit('pointerdown', pe(1, 0, 0));
  cc.emit('pointermove', pe(1, 30, 0, { getCoalescedEvents() { return [{ clientX: 10, clientY: 0 }, { clientX: 20, clientY: 0 }, { clientX: 30, clientY: 0 }]; } }));
  cc.emit('pointermove', pe(1, 40, 0, { getCoalescedEvents() { return []; } }));
  cc.emit('pointermove', pe(1, 50, 0, { getCoalescedEvents() { throw new Error('nope'); } }));
  cc.emit('pointercancel', pe(1, 50, 0));
  eq(cm.join(','), '10:object,20:object,30:object,40:object,50:object,c', 'coalesced samples in order; empty / throwing list → the event point; pointercancel → cancel');
  const co = new El('canvas'), com = [];
  IN.attach(co, { coalesced: false, toLogical: (cx, cy) => ({ x: cx, y: cy }), down() {}, move(x) { com.push(x); }, up() {} });
  co.emit('pointerdown', pe(2, 0, 0));
  co.emit('pointermove', pe(2, 30, 0, { getCoalescedEvents() { return [{ clientX: 10, clientY: 0 }, { clientX: 30, clientY: 0 }]; } }));
  co.emit('pointerup', pe(2, 30, 0));
  eq(com.join(','), '30', 'coalesced: false → one move per event');
  // a handler that cancels mid-batch stops the rest of the batch
  const cb = new El('canvas'), cbm = []; let hCb = null;
  hCb = IN.attach(cb, { toLogical: (cx, cy) => ({ x: cx, y: cy }), down() {}, move(x) { cbm.push(x); if (x === 10) hCb.cancel(); }, up() {}, cancel() { cbm.push('c'); } });
  cb.emit('pointerdown', pe(3, 0, 0));
  cb.emit('pointermove', pe(3, 30, 0, { getCoalescedEvents() { return [{ clientX: 10, clientY: 0 }, { clientX: 20, clientY: 0 }, { clientX: 30, clientY: 0 }]; } }));
  eq(cbm.join(','), '10,c', 'cancel inside move() drops the rest of the coalesced batch');

  // touch fallback (no PointerEvent): extra finger ignored; swallowed touchend recovers
  const sb5 = makeSandbox({ addEventListener() {}, removeEventListener() {} });
  sb5.OD = {};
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
  sb6.OD = {};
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
ok(sb.OD.debug.voiceLog.some(e => e.text === 'Hello there'), 'mirrored into OD.debug.voiceLog');
V.stop(); V.setEnabled(false); V.setEnabled(true); V.setLang('vi');
ok(!V.isSpeaking(), 'not speaking');
asyncTests.push(p.then(r => ok(r && r.spoken === false, 'say resolves spoken:false')));
asyncTests.push(V.listen({ lang: 'en', choices: colEn }).then(r => {
  ok(r && r.id === null && r.reason === 'unsupported', 'listen resolves unsupported');
}));
ok(typeof OD.Input.attach === 'function' && typeof OD.Input.kidProof === 'function' && typeof OD.Input.holdButton === 'function',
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
  sbx.OD = {};
  env.OD = load(sbx, ['i18n.js', 'voice.js']);
  env.V = env.OD.Voice;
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
  ok(Math.abs(cur.rate - 0.9) < 1e-9 && Math.abs(cur.pitch - 1.2) < 1e-9, 'Coco: rate 0.9, pitch 1.2');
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
  // vi "Coco" is spoken "Cô Cô"; the bubble text (onStart, log) keeps "Coco"
  let startText = null; V2.onStart = (t) => { starts++; startText = t; };
  const dv = V2.say('Mình là Coco. Coco giúp bé nhé!', { lang: 'vi' }); await wait(20);
  eq(E.spoken[E.spoken.length - 1].text, 'Mình là Cô Cô. Cô Cô giúp bé nhé!', 'vi utterance says "Cô Cô"');
  eq(startText, 'Mình là Coco. Coco giúp bé nhé!', 'onStart gets the display text');
  E.end(); await dv;
  // volume follows setVolume
  V2.setVolume(0.4);
  const vv = V2.say('quiet please'); await wait(20);
  ok(Math.abs(E.spoken[E.spoken.length - 1].volume - 0.4) < 1e-9, 'utterance volume = setVolume');
  E.end(); await vv; V2.setVolume(1);
  // sayKey
  const sk = V2.sayKey('p.animals', { animal: 'camel' }, { lang: 'vi' });
  ok(/^Ai có cái bướu trên lưng\? (Bé tìm con lạc đà nhé!|Bé ơi, con lạc đà ở đâu nhỉ\? Bé nối tới đó nhé!|Là con lạc đà đó! Bé tìm nào!)$/.test(sk.text), 'sayKey renders the vi line: ' + sk.text);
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
  E3.OD.__dummy = 0;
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
  const pr2 = V2.listen({ lang: 'en', choices: ch('en', 'animal', ['camel', 'tortoise', 'frog']), timeoutMs: 2000 });
  E.rec.onresult({ resultIndex: 0, results: [result(false, 'the little turtle')] });
  eq((await pr2).id, 'tortoise', 'interim match resolves after a short wait');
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
