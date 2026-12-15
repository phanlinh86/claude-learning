/* Bon's Treasure Trails — DT.I18N (English + Vietnamese). Bon is a tiny sea-foam pirate dragon in a navy polka-dot
 * bandana who lives on Dragon Rock cove (EN "Bon"; VI titles "Rồng Bon", lines "Bon"; Vietnamese TTS says "Bon"). A
 * treasure map lies on the beach: the child TRACES a glowing dashed route with a finger, Bon flies above the finger and
 * breathes golden SPARKLES along it (never fire). A coloured pirate flag pops up at the end (colours), a traced shape fills
 * with lagoon water into a little island with a tiny palm (shapes), N gold coins pop along a numeral and are counted aloud
 * (count), an island animal jumps for joy (animals); every route lights a lantern on the pier rope, and a finished map
 * ends with Bon's loop-the-loop and a sparkle firework. Surprises: a seagull and a crab in a sand hole.
 * The trace IS the choice: 2–4 routes at once, the child picks by tracing the right one (a tap on a start only names it).
 *
 *   DT.I18N.t(lang, key, params, rng?)          → string (variants picked with rng.next()/rng()/Math.random)
 *   DT.I18N.name(lang, kind, value, opts?)      → display + spoken name. kinds: color (vi "màu đỏ"), hue (bare colour, vi
 *                                                 "đỏ"; or {bare:true}), shape (vi "ngôi sao"), form (vi always "hình …"),
 *                                                 stroke, size, animal (vi "con vẹt"; opts {size}), word (animal without
 *                                                 classifier), call ("hello" / "nói xin chào"), trait, number, dots,
 *                                                 flowers|coins ("three gold coins" / "ba đồng vàng"), letter, text, sum,
 *                                                 diff, parity
 *   DT.I18N.words(lang, kind, value)            → accepted spoken forms (lower-case, + no-diacritic forms, digits)
 *   DT.I18N.phrase(lang, thing)                 → "the circle", "the parrot", "the big circle", "letter D", "small b",
 *                                                 "number five", "2 + 3", "red" / "hình tròn", "con vẹt", "hình tròn to",
 *                                                 "chữ D", "chữ b thường", "số năm", "màu đỏ"
 *   DT.I18N.sayNameTap(lang, ev, rng?)          → `nameTap`: "That's the blue route!" (+ "Slide along the dashes!" when
 *                                                 it is the right one, + "Let's find the red route!" when it is not)
 *   DT.I18N.sayTraceDone(lang, ev, rng?)        → `traceDone`: "A red route! The flag is up!", "A triangle! Beautiful!",
 *                                                 "A beautiful three!", animals: "Hello! Hello! The parrot jumps for joy!"
 *   DT.I18N.sayWrong(lang, ev, rng?)            → `wrong {got, want}`: "That's the circle. Let's trace the triangle!"
 *                                                 (maths never gives the answer away)
 *   DT.I18N.sayCount(lang, i) / sayCountDone(lang, {n}) / sayCritter(lang, {animal}) / sound(lang, animal) / call(lang, a)
 *   DT.I18N.talkWrong(lang, kind, value)        → gentle "It is X! Good try!" for a missed Talk-time answer
 *   DT.I18N.speech(lang, text)                  → text tuned for TTS (letter names, + − =, shouts, vi hyphens)
 *   DT.I18N.setChild(name)  has(lang, key)  keys(lang)  raw(lang, key)  langs  PARAMS  PROMPTS  TOPICS  ANIMALS
 *
 * Params: values may be RAW ({color:'red'}, {animal:'parrot'}, {shape:'star'}) — keys named like a name kind are named
 * automatically; an object {kind, value} or {nameKind, nameValue} is replaced by its name / phrase.
 * Derived params: {hue} from color, {form} from shape, {word} {sound} {call} {trait} from animal, {lower} from letter,
 * {expr} from a,b / text, {num} (number word) and {flowers} (kept name: "gold coin(s)" / "đồng vàng") from n.
 * Keys with required params (PARAMS) fall back to a generic key when a param is missing (never "the !" on screen).
 * `p.animals` / `p1.animals` / `talk.animals` route to `.sound` ("Who says hello?") or `.trait` ("Who has eight arms?")
 * by `params.clue` ('sound' | 'trait'); only parrot, monkey, seal and dolphin have a call — the others always use the trait.
 * `p1.<x>` (only ONE route on the map) falls back to `p.<x>` when missing.
 * Internal key names are kept from the fork (DESIGN §0.1): bloom = the flag pops up, pond = shape island, plant = a lantern
 * lights, splash = Bon's loop-the-loop firework, butterfly = seagull, mole = crab.
 * {child}: if the child's name is empty, variants containing {child} are skipped.
 */
(function (DT) {
  'use strict';

  var LANGS = ['en', 'vi'];
  var ANIMALS = ['parrot', 'monkey', 'seal', 'dolphin', 'turtle', 'octopus', 'whale', 'pelican'];
  var STROKES = ['line', 'wave', 'zigzag', 'arc', 'loop', 'swirl', 'circle'];

  // ---------------------------------------------------------------- names
  var NAMES = { en: {}, vi: {} };
  NAMES.en.color = { red: 'red', blue: 'blue', yellow: 'yellow', green: 'green', orange: 'orange', purple: 'purple', pink: 'pink' };
  NAMES.vi.color = { red: 'màu đỏ', blue: 'màu xanh dương', yellow: 'màu vàng', green: 'màu xanh lá', orange: 'màu cam',
    purple: 'màu tím', pink: 'màu hồng' };
  NAMES.en.hue = NAMES.en.color;
  NAMES.vi.hue = { red: 'đỏ', blue: 'xanh dương', yellow: 'vàng', green: 'xanh lá', orange: 'cam', purple: 'tím', pink: 'hồng' };
  NAMES.en.shape = { circle: 'circle', square: 'square', triangle: 'triangle', star: 'star', heart: 'heart', rect: 'rectangle',
    rectangle: 'rectangle', diamond: 'diamond', oval: 'oval' };
  NAMES.vi.shape = { circle: 'hình tròn', square: 'hình vuông', triangle: 'hình tam giác', star: 'ngôi sao',
    heart: 'trái tim', rect: 'hình chữ nhật', rectangle: 'hình chữ nhật', diamond: 'hình thoi', oval: 'hình bầu dục' };
  // "form": the shape as an outline ("a star island" / "hòn đảo hình ngôi sao") — vi always with "hình"
  NAMES.en.form = NAMES.en.shape;
  NAMES.vi.form = { circle: 'hình tròn', square: 'hình vuông', triangle: 'hình tam giác', star: 'hình ngôi sao',
    heart: 'hình trái tim', rect: 'hình chữ nhật', rectangle: 'hình chữ nhật', diamond: 'hình thoi', oval: 'hình bầu dục' };
  NAMES.en.stroke = { line: 'straight line', wave: 'wave', zigzag: 'zigzag', arc: 'rainbow arch', loop: 'loop', swirl: 'swirl',
    circle: 'circle' };
  NAMES.vi.stroke = { line: 'đường thẳng', wave: 'đường lượn sóng', zigzag: 'đường zíc zắc', arc: 'cầu vồng', loop: 'vòng xoắn',
    swirl: 'hình xoáy ốc', circle: 'vòng tròn' };
  NAMES.en.size = { big: 'big', small: 'small' };
  NAMES.vi.size = { big: 'to', small: 'nhỏ' };
  NAMES.en.animal = { parrot: 'parrot', monkey: 'monkey', seal: 'seal', dolphin: 'dolphin', turtle: 'turtle',
    octopus: 'octopus', whale: 'whale', pelican: 'pelican' };
  NAMES.vi.animal = { parrot: 'con vẹt', monkey: 'chú khỉ', seal: 'hải cẩu', dolphin: 'cá heo', turtle: 'chú rùa',
    octopus: 'bạch tuộc', whale: 'cá voi', pelican: 'bồ nông' };
  NAMES.en.word = NAMES.en.animal;
  NAMES.vi.word = { parrot: 'vẹt', monkey: 'khỉ', seal: 'hải cẩu', dolphin: 'cá heo', turtle: 'rùa', octopus: 'bạch tuộc',
    whale: 'cá voi', pelican: 'bồ nông' };
  NAMES.en.parity = { odd: 'odd', even: 'even' };
  NAMES.vi.parity = { odd: 'lẻ', even: 'chẵn' };
  // what the animal says ("Who says hello?" / "Ai nói xin chào nhỉ?" — VI carries its own verb: "nói …" / "kêu …").
  // Only these four are asked by sound (DT.ANIMAL_CLUE); turtle, octopus, whale and pelican are asked by a trait.
  NAMES.en.call = { parrot: 'hello', monkey: 'ooh-ooh aah-aah', seal: 'ar-ar-ar', dolphin: 'eee-eee' };
  NAMES.vi.call = { parrot: 'nói xin chào', monkey: 'kêu khẹt khẹt', seal: 'kêu áp áp áp', dolphin: 'kêu ét ét' };
  // a trait as a verb phrase: "Who {trait}?" / "Ai {trait} nhỉ?" / "The {animal} {trait}!" — never contains the animal's name
  NAMES.en.trait = { parrot: 'can talk', monkey: 'swings from tree to tree', seal: 'claps its flippers',
    dolphin: 'jumps out of the water', turtle: 'carries its shell on its back', octopus: 'has eight arms',
    whale: 'spouts water high up', pelican: 'has a big beak pouch to scoop fish' };
  NAMES.vi.trait = { parrot: 'biết nói như người', monkey: 'chuyền cành thoăn thoắt', seal: 'biết vỗ tay bốp bốp',
    dolphin: 'nhảy vọt lên khỏi mặt nước', turtle: 'cõng chiếc mai trên lưng', octopus: 'có tám cái chân',
    whale: 'phun nước lên thật cao', pelican: 'có cái túi to dưới mỏ để xúc cá' };
  // the animal's happy sound line (critter lines, name taps, wrong lines)
  var SOUNDS = {
    en: { parrot: 'Hello! Hello!', monkey: 'Ooh-ooh aah-aah!', seal: 'Ar-ar-ar!', dolphin: 'Eee-eee!', turtle: 'Peekaboo!',
      octopus: 'Bloop bloop!', whale: 'Whoosh!', pelican: 'Clack clack!' },
    vi: { parrot: 'Xin chào! Xin chào!', monkey: 'Khẹt khẹt!', seal: 'Áp áp áp!', dolphin: 'Ét ét!', turtle: 'Ú òa!',
      octopus: 'Lụp bụp!', whale: 'Phun phì phì!', pelican: 'Lạch cạch!' }
  };
  // the count reward: N gold coins pop along the numeral (the param keeps its fork name {flowers})
  var COINS = { en: ['gold coin', 'gold coins'], vi: ['đồng vàng', 'đồng vàng'] };

  var NUM = {
    en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
      'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'],
    vi: ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'mười một', 'mười hai',
      'mười ba', 'mười bốn', 'mười lăm', 'mười sáu', 'mười bảy', 'mười tám', 'mười chín', 'hai mươi']
  };
  // extra spoken forms / common mishearings. Entries starting with '=' only match the WHOLE utterance.
  var NUM_ALT = {
    en: { 0: ['oh', 'nothing'], 1: ['won'], 2: ['too', '=to', '=tu'], 3: ['tree', 'free'], 4: ['=for', 'fore'],
      6: ['sicks'], 8: ['ate'], 10: ['tin'] },
    vi: { 0: ['số không', '=không'], 1: ['mốt'], 2: ['hài'], 3: ['bà'], 4: ['tư'], 5: ['lăm'], 7: ['bẩy'], 10: ['chục'],
      11: ['mười mốt'], 14: ['mười tư'], 15: ['mười năm'], 17: ['mười bẩy'], 20: ['hai chục'] }
  };
  var DOT = { en: ['dot', 'dots'], vi: ['chấm', 'chấm'] };

  var LETTER_SPEECH_EN = { A: 'ay', B: 'bee', C: 'see', D: 'dee', E: 'ee', F: 'eff', G: 'jee', H: 'aitch', I: 'eye',
    J: 'jay', K: 'kay', L: 'ell', M: 'em', N: 'en', O: 'oh', P: 'pee', Q: 'cue', R: 'ar', S: 'ess', T: 'tee', U: 'you',
    V: 'vee', W: 'double you', X: 'ex', Y: 'why', Z: 'zee' };
  var LETTER_WORDS_EN = { A: ['ay', 'eh', 'hey'], B: ['bee', 'be'], C: ['see', 'sea', 'si'], D: ['dee'], E: ['ee'],
    F: ['ef', 'eff'], G: ['gee', 'jee'], H: ['aitch', 'age', 'h'], I: ['eye', 'aye'], J: ['jay'], K: ['kay'],
    L: ['el', 'ell', 'elle'], M: ['em'], N: ['en'], O: ['oh', 'owe'], P: ['pee', 'pea'], Q: ['cue', 'queue'],
    R: ['are', 'ar'], S: ['ess'], T: ['tee', 'tea'], U: ['you'], V: ['vee'], W: ['double you', 'double u'],
    X: ['ex'], Y: ['why'], Z: ['zee', 'zed'] };
  // Vietnamese letters: the sound names ("âm") taught in kindergarten / grade 1 — "bờ, cờ, dờ…", used for speech.
  var LETTER_VI = { 'A': 'a', 'Ă': 'á', 'Â': 'ớ', 'B': 'bờ', 'C': 'cờ', 'D': 'dờ', 'Đ': 'đờ', 'E': 'e', 'Ê': 'ê',
    'G': 'gờ', 'H': 'hờ', 'I': 'i', 'K': 'ca', 'L': 'lờ', 'M': 'mờ', 'N': 'nờ', 'O': 'o', 'Ô': 'ô', 'Ơ': 'ơ', 'P': 'pờ',
    'Q': 'quờ', 'R': 'rờ', 'S': 'sờ', 'T': 'tờ', 'U': 'u', 'Ư': 'ư', 'V': 'vờ', 'X': 'xờ', 'Y': 'i dài',
    'F': 'ép', 'J': 'gi', 'W': 'vê kép', 'Z': 'dét' };
  // the alphabet names parents also use ("bê, xê, dê…") — accepted when the child answers
  var LETTER_WORDS_VI = { 'A': ['a'], 'Ă': ['á', 'ắ'], 'Â': ['ớ', 'â'], 'B': ['bê', 'bơ', 'bở'], 'C': ['xê', 'cơ', 'cở'],
    'D': ['dê', 'dơ'], 'Đ': ['đê', 'đơ'], 'E': ['e', 'é'], 'Ê': ['ê'], 'G': ['giê', 'gơ', 'gở'], 'H': ['hát', 'hắt', 'hơ'],
    'I': ['i', 'i ngắn'], 'K': ['ca', 'ka'], 'L': ['e lờ', 'lơ'], 'M': ['em mờ', 'mơ'], 'N': ['en nờ', 'nơ'], 'O': ['o'],
    'Ô': ['ô'], 'Ơ': ['ơ'], 'P': ['pê', 'pơ'], 'Q': ['quy', 'cu', 'quơ'], 'R': ['e rờ', 'rơ'], 'S': ['ét xì', 'sơ'],
    'T': ['tê', 'tơ'], 'U': ['u'], 'Ư': ['ư'], 'V': ['vê', 'vơ'], 'X': ['ích xì', 'xơ'], 'Y': ['i dài', 'i cờ rét'],
    'F': ['ép'], 'J': ['gi'], 'W': ['vê kép'], 'Z': ['dét'] };

  // extra accepted spoken forms per kind/value (names are always accepted automatically).
  // No form is shared by two values of the same kind (a longer form beats its shorter prefix).
  var WORDS = {
    en: {
      color: { red: ['red', 'read', 'reds'], blue: ['blue', 'blew', 'blues'], yellow: ['yellow', 'yello'],
        green: ['green', 'greens'], orange: ['orange', 'oranges'], purple: ['purple', 'violet', 'pupple'],
        pink: ['pink', 'pinks', 'pinky'] },
      shape: { circle: ['circle', 'round', 'ring', 'circles'], square: ['square', 'squares'],
        triangle: ['triangle', 'try angle', 'triangles'], star: ['star', 'stars'], heart: ['heart', 'hearts', 'hart', 'love'],
        rect: ['rectangle', 'rectangles', 'long box'], rectangle: ['rectangle', 'rectangles'], oval: ['oval', 'egg', 'ovals'],
        diamond: ['diamond', 'kite', 'diamonds'] },
      stroke: { line: ['line', 'straight', 'straight line'], wave: ['wave', 'wavy', 'waves'], zigzag: ['zigzag', 'zig zag'],
        arc: ['arch', 'rainbow', 'arc'], loop: ['loop', 'loops', 'loopy'], swirl: ['swirl', 'spiral', 'swirly'],
        circle: ['circle', 'round'] },
      size: { big: ['big', 'large', 'huge', 'bigger', 'giant'], small: ['small', 'little', 'tiny', 'smaller', 'baby'] },
      animal: { parrot: ['parrot', 'parrots', 'polly', 'macaw', 'hello', 'hello hello'],
        monkey: ['monkey', 'monkeys', 'monkey monkey', 'ooh ooh aah aah', 'ooh-ooh aah-aah', 'ooh ooh', 'ooh aah'],
        seal: ['seal', 'seals', 'sea lion', 'ar ar ar', 'ar-ar-ar', 'arf arf'],
        dolphin: ['dolphin', 'dolphins', 'eee eee', 'eee-eee'],
        turtle: ['turtle', 'turtles', 'tortoise', 'sea turtle'],
        octopus: ['octopus', 'octopuses', 'octopi', 'octo'],
        whale: ['whale', 'whales', 'wail', 'blue whale'],
        pelican: ['pelican', 'pelicans', 'pelikan'] },
      parity: { odd: ['odd', 'odds'], even: ['even', 'evens'] }
    },
    vi: {
      color: { red: ['đỏ', 'màu đỏ'], blue: ['xanh dương', 'xanh da trời', 'xanh nước biển', 'xanh lam', 'da trời', 'dương'],
        yellow: ['vàng', 'màu vàng'], green: ['xanh lá', 'xanh lá cây', 'xanh lục', 'lá cây'], orange: ['cam', 'màu cam'],
        purple: ['tím', 'màu tím'], pink: ['hồng', 'màu hồng'] },
      shape: { circle: ['hình tròn', 'tròn'], square: ['hình vuông', 'vuông'], triangle: ['tam giác', 'hình tam giác'],
        star: ['ngôi sao', 'sao', 'hình ngôi sao', 'hình sao'], heart: ['trái tim', 'tim', 'hình trái tim', 'hình tim'],
        rect: ['chữ nhật', 'hình chữ nhật'], rectangle: ['chữ nhật', 'hình chữ nhật'], oval: ['bầu dục', 'hình bầu dục'],
        diamond: ['hình thoi', 'thoi'] },
      stroke: { line: ['đường thẳng', 'thẳng'], wave: ['lượn sóng', 'sóng', 'đường sóng'], zigzag: ['zíc zắc', 'zic zac', 'zigzag'],
        arc: ['cầu vồng', 'vòng cung'], loop: ['vòng xoắn', 'xoắn'], swirl: ['xoáy ốc', 'xoáy', 'hình xoáy'],
        circle: ['vòng tròn', 'tròn'] },
      size: { big: ['to', 'lớn', 'bự', 'to lắm', 'to hơn'], small: ['nhỏ', 'bé', 'nhỏ xíu', 'nhỏ hơn', 'tí hon'] },
      animal: { parrot: ['con vẹt', 'vẹt', 'chim vẹt', 'xin chào', 'nói xin chào'],
        monkey: ['chú khỉ', 'con khỉ', 'khỉ', 'khỉ con', 'khẹt khẹt', 'kêu khẹt khẹt'],
        seal: ['hải cẩu', 'con hải cẩu', 'chú hải cẩu', 'áp áp áp', 'áp áp', 'kêu áp áp áp'],
        dolphin: ['cá heo', 'con cá heo', 'chú cá heo', 'ét ét', 'kêu ét ét'],
        turtle: ['chú rùa', 'con rùa', 'rùa', 'rùa biển', 'rùa con'],
        octopus: ['bạch tuộc', 'con bạch tuộc', 'bạch tuột'],
        whale: ['cá voi', 'con cá voi', 'cá voi xanh'],
        pelican: ['bồ nông', 'con bồ nông', 'chim bồ nông'] },
      parity: { odd: ['lẻ', 'số lẻ', 'lẽ', 'lẹ'], even: ['chẵn', 'số chẵn', 'chặn', 'chắn'] }
    }
  };

  // Vietnamese first letter: keep the letter's own marks (Ê, Ô, Ơ, Ư, Ă, Â, Đ) but drop the tone ("ếch" → Ê, "ốc sên" → Ô).
  function viInitial(w) {
    var c = String(w).normalize('NFD').replace(/[̣̀́̃̉]/g, '').normalize('NFC').charAt(0);
    return c.toUpperCase();
  }
  // Default DT.WORDS for the 'initial' topic (the island animals are the pictures). content.js may replace it
  // ({en:[{word, initial, animal}], vi:[…]}). vi words are the animal names WITHOUT the classifier.
  var WORD_LIST = { en: [], vi: [] };
  ANIMALS.forEach(function (a) {
    WORD_LIST.en.push([NAMES.en.word[a], a, NAMES.en.word[a].charAt(0).toUpperCase()]);
    WORD_LIST.vi.push([NAMES.vi.word[a], a, viInitial(NAMES.vi.word[a])]);
  });
  function defaultEntries(lang) {
    return WORD_LIST[lang].map(function (w) { return { id: w[1], word: w[0], animal: w[1], initial: w[2] }; });
  }
  if (!DT.WORDS) {
    DT.WORDS = {};
    LANGS.forEach(function (l) { DT.WORDS[l] = defaultEntries(l); });
  }

  // ---------------------------------------------------------------- strings
  var TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
  var NAME_KINDS = ['color', 'hue', 'shape', 'form', 'stroke', 'size', 'animal', 'word', 'call', 'trait', 'number', 'dots',
    'letter', 'text', 'sum', 'diff', 'parity'];
  // prompt keys content.js asks with (DESIGN §5.2) and their REQUIRED params (others are optional)
  var PROMPTS = {
    'p.colors': ['color'], 'p.shapes': ['shape'], 'p.size': ['size', 'shape'], 'p.size.any': ['size'], 'p.count': ['n'],
    'p.animals': ['animal'], 'p.animals.sound': ['animal', 'call'], 'p.animals.trait': ['animal', 'trait'],
    'p.letters': ['letter'], 'p.lower': ['letter'], 'p.initial': ['word'], 'p.add': ['a', 'b'], 'p.sub': ['a', 'b'],
    'p.oddeven': ['parity'], 'p.trace': ['what']
  };
  Object.keys(PROMPTS).forEach(function (k) { if (k !== 'p.trace') PROMPTS['p1.' + k.slice(2)] = PROMPTS[k]; });
  var MAX_COUNT = 20;

  var STR = {
    en: {
      'ui.title': 'Bon’s Treasure Trails',
      'ui.logo1': 'Bon’s',
      'ui.logo2': 'Treasure Trails',
      'ui.subtitle': 'Trace the treasure routes, Bon breathes the sparkles, up pop the flags!',
      'ui.tagline': 'Trace the treasure routes, Bon breathes the sparkles, up pop the flags!',
      'ui.play': 'Play',
      'ui.playAgain': 'Play again',
      'ui.home': 'Home',
      'ui.paused': 'Paused',
      'ui.resume': 'Keep playing',
      'ui.settings': 'Settings',
      'ui.holdForParents': 'Hold for parents',
      'ui.age': 'Age',
      'ui.years': '{n} years',
      'ui.language': 'Language',
      'ui.name': 'Child’s name',
      'ui.namePlaceholder': 'e.g. Mai',
      'ui.sound': 'Sound effects',
      'ui.music': 'Music',
      'ui.volume': 'Volume',
      'ui.quieter': 'Quieter',
      'ui.louder': 'Louder',
      'ui.voice': 'Bon’s voice',
      'ui.mic': 'Answer by voice',
      'ui.done': 'Done',
      'ui.stars': 'Stars',
      'ui.flowers': 'Lanterns',
      'ui.lanterns': 'Lanterns',
      'ui.chapter': 'Chapter {n}',
      'ui.allDone': 'All done! {stars} stars',
      'ui.welcome': ['Hi {child}! I am Bon, a little pirate dragon. Let’s follow the treasure map!',
        'Hi! I am Bon, a little pirate dragon. Let’s follow the treasure map!'],
      'ui.micUnsupported': 'Voice answers are not available here. Tap the pictures!',
      'ui.micDenied': 'The microphone is off. Tap the pictures instead!',
      'ui.voiceMissing': 'Tip for parents: add a voice in Settings › Accessibility › Spoken Content › Voices.',
      'ui.tapOrSay': 'Tap or say the answer!',
      'ui.listening': 'Bon is listening…',
      'ui.tapBon': 'Tap Bon to hear it again',
      'ui.tapHint': 'Put your finger on the big gold star and slide along the dashes',
      'ui.skip': 'Skip',
      'ui.pause': 'Pause',
      'ui.parentsHold': 'Parents: hold to open settings',
      'ui.gallery': 'Our lanterns',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Colour Routes',
      'topic.shapes': 'Shape Islands',
      'topic.size': 'Big and Small',
      'topic.count': 'Counting Coins',
      'topic.animals': 'Island Friends',
      'topic.letters': 'ABC Routes',
      'topic.lower': 'Big and Small Letters',
      'topic.initial': 'First Letters',
      'topic.add': 'Adding Up',
      'topic.sub': 'Take Away',
      'topic.oddeven': 'Odd and Even',

      'weather.0': 'Sunny day on Dragon Rock!',
      'weather.1': 'Whoosh! A breezy day — the sails are flapping!',
      'weather.2': 'A warm rain shower! Pitter-patter on the map!',
      'weather.3': 'The rain stopped. Look, a rainbow over the sea!',

      'enter': ['The treasure routes are shining!', 'Look, new routes on the map!', 'Ta-da! A new treasure map!'],

      'p.any': ['Let’s follow the treasure map! Trace a route!', 'Follow the dashes!', 'Which route shall we trace?'],
      'p.colors': ['{color}! Trace the {color} route to the {hue} flag!', 'Let’s find the {hue} flag! Trace the {color} route!',
        'Where is the {color} route? Slide along it to the {hue} flag!'],
      'p.shapes': ['Trace the {shape}!', 'Where is the {shape}? Trace it with your finger!',
        'Let’s make a {form} island! Trace the {shape}!'],
      'p.size': ['Trace the {size} {shape}!', 'Which {shape} is {size}? Trace the {size} one!', 'Find the {size} {shape} and trace it!'],
      'p.size.any': ['Trace the {size} one!', 'Which one is {size}? Trace it!', 'Find the {size} one and trace it!'],
      'p.count': ['Trace the number {num}!', 'Where is number {num}? Trace it!', 'Let’s trace {num}! Then we count the gold coins!'],
      'p.animals': ['Trace the route to the {animal}!', 'Where is the {animal}? Follow the dashes to it!',
        'Let’s visit the {animal}! Trace the route!'],
      'p.animals.sound': ['Who says {call}? Trace the route to the {animal}!', '{sound} Who says {call}? Follow the dashes to the {animal}!',
        'Listen: {sound} That’s the {animal}! Trace the route to the {animal}!'],
      'p.animals.trait': ['Who {trait}? Trace the route to the {animal}!', 'Who {trait}? The {animal}! Follow the dashes to it!',
        'The {animal} {trait}! Trace the route to the {animal}!'],
      'p.letters': ['Trace the letter {letter}!', 'Where is letter {letter}? Trace it!', 'Find letter {letter} and slide along the dashes!'],
      'p.lower': ['Big {letter} has a little friend. Trace small {lower}!', 'Trace small {lower}! It goes with big {letter}!',
        'Where is small {lower}? Trace it!'],
      'p.initial': ['What letter does {word} start with? Trace that letter!', 'Listen: {word}! Which letter does it start with? Trace it!',
        'Trace the first letter of {word}!'],
      'p.add': ['What is {a} + {b}? Trace the answer!', 'Let’s add! {a} + {b}. Trace the answer!',
        'Count it up: {a} + {b}! Which number is the answer? Trace it!'],
      'p.sub': ['What is {a} − {b}? Trace the answer!', 'Take away! {a} − {b}. Trace the answer!',
        'Start with {a}, take away {b}! Which number is the answer? Trace it!'],
      'p.oddeven': ['Trace an {parity} number!', 'Which number is {parity}? Trace it!', 'Find an {parity} number and trace it!'],
      'p.trace': ['Now trace {what}! Follow the dashes!', 'Let’s trace {what}! Press on the big gold star!',
        'Follow the dashes to trace {what}!'],
      'p.trace.any': ['Now follow the dashes!', 'Press on the big gold star and slide!', 'Let’s follow the treasure map! Slide along the dashes!'],
      // ONE route on the map (warm-up): no choosing, just "trace it"
      'p1.colors': ['Trace the {color} route to the {hue} flag!', 'Slide along the {color} dashes to the {hue} flag!',
        'Let’s find the {hue} flag! Follow the {color} route!'],
      'p1.shapes': ['Trace the {shape} with your finger!', 'Slide all around the {shape}!', 'Let’s make a {form} island! Trace it!'],
      'p1.size': ['Trace the {size} {shape} with your finger!', 'Slide all around the {size} {shape}!',
        'Let’s turn the {size} {shape} into an island!'],
      'p1.size.any': ['Trace the {size} one with your finger!', 'Slide all around the {size} one!', 'Let’s turn the {size} one into an island!'],
      'p1.count': ['Trace the number {num} with your finger!', 'Let’s trace {num}! Slide along the dashes!',
        'Here is number {num}! Trace it, then we count the gold coins!'],
      'p1.animals': ['Trace the route to the {animal}!', 'Follow the dashes to the {animal}!', 'The {animal} is waving at you! Trace the route!'],
      'p1.animals.sound': ['Who says {call}? The {animal}! Trace the route to it!', '{sound} The {animal} is waiting! Trace the route!',
        'Listen: {sound} Let’s visit the {animal}!'],
      'p1.animals.trait': ['The {animal} {trait}! Trace the route to it!', 'Who {trait}? The {animal}! Follow the dashes!',
        'Let’s visit the {animal}! The {animal} {trait}!'],
      'p1.letters': ['Trace the letter {letter} with your finger!', 'Here is letter {letter}! Slide along the dashes!',
        'Let’s trace letter {letter}!'],
      'p1.lower': ['Trace small {lower}! It goes with big {letter}!', 'Here is small {lower}! Slide along the dashes!',
        'Let’s trace small {lower}!'],
      'p1.initial': ['{word} starts with this letter! Trace it!', 'Listen: {word}! Trace its first letter!',
        'Let’s trace the first letter of {word}!'],
      'p1.add': ['{a} + {b}! Trace the answer!', 'Let’s add! {a} + {b}. Here is the answer! Trace it!', 'Count it up: {a} + {b}! Trace the answer!'],
      'p1.sub': ['{a} − {b}! Trace the answer!', 'Take away! {a} − {b}. Here is the answer! Trace it!',
        'Start with {a}, take away {b}! Trace the answer!'],
      'p1.oddeven': ['Here is an {parity} number! Trace it!', 'Let’s trace an {parity} number!', 'This number is {parity}! Trace it!'],

      'name.tap': ['That’s {label}!', 'This one is {label}!', 'Look, {label}!'],
      'name.tap.color': ['That’s the {color} route!', 'This route is {color}!', 'Look, the {color} route!'],
      'name.tap.animal': ['That’s the {animal}! {sound}', '{sound} That’s the {animal}!', 'Look, the {animal}! {sound}'],
      'name.look': ['Let’s find {want}!', 'Where is {want}?', 'Can you find {want}?'],
      'name.look.color': ['Let’s find the {color} route!', 'Where is the {color} route?', 'Can you find the {color} route?'],
      'trace.go': ['Yes! Now slide your finger along the dashes!', 'That’s it! Keep your finger down and slide!',
        'Good! Slide along the dashes!'],

      'trace.start': ['Press on the big gold star and slide!', 'Put your finger on the big gold star and slide along the dashes!',
        'Start at the big gold star and slide!'],
      'trace.progress': ['Sparkle!', 'Here come the sparkles!', 'Keep going!', 'Twinkle twinkle!'],
      'trace.stroke': ['Now the next line!', 'Next one! Start at the big gold star!', 'Great! One more line!'],
      'trace.pause': ['Keep going! Put your finger on the sparkles!', 'Bon is waiting! Slide on!', 'More sparkles! Slide on!'],
      'trace.done.color': ['A {color} route! The flag is up!', 'The {color} route is done! Whoosh!', 'You found the {hue} flag!'],
      'trace.done.shape': ['A {shape}! Beautiful!', 'You traced the {shape}! It turns into an island!', 'What a lovely {shape}!'],
      'trace.done.size': ['You traced {label}! Beautiful!', '{label} is an island now!', 'Look at {label}! Lovely!'],
      'trace.done.number': ['A beautiful {num}!', 'You traced number {num}!', '{num}! Lovely!'],
      'trace.done.letter': ['{label}! Beautiful!', 'You traced {label}!', 'What a lovely {label}!'],
      'trace.done.initial': ['{letter} for {word}! Beautiful!', 'You traced {letter}! {letter} is for {word}!',
        '{letter} is for {word}! Lovely!'],
      'trace.done.sum': ['{expr} is {ans}! Beautiful!', 'You traced {ans}! {expr} is {ans}!', 'Yes! {expr} is {ans}!'],
      'trace.done.parity': ['{num} is {parity}! Beautiful!', 'You traced {num}! {num} is {parity}!', 'Yes! {num} is {parity}!'],
      'trace.done.any': ['Beautiful!', 'The sparkles made it!', 'Twinkle twinkle! All done!'],
      'offPath': ['Follow the dashes!', 'Stay on the dashes!', 'Slide along the dashes!'],
      'offTap': ['Start at the big gold star!', 'Put your finger on the big shining star!', 'The big gold star is the start!'],
      'traceTap': ['Keep your finger down and slide!', 'Press and slide along the dashes!', 'Hold your finger on it and slide!'],
      'assist': ['Magic breath! Slide anywhere!', 'Bon’s magic sparkles! Slide your finger on the map!', 'Magic breath time! Just slide!'],

      'bloom': ['Look, the flag pops up!', 'Up goes the flag! Hooray!', 'Whoosh! The flag is waving!'],
      'pond': ['A {form} island!', 'Look, a little {form} island!', 'Splash! A {form} island with a palm tree!'],
      'pond.any': ['A little island!', 'Look, a lagoon island!', 'Splash! A tiny palm tree!'],
      'countDone': ['{num} {flowers}!', '{num} {flowers}! Shiny!', 'We counted {num} {flowers}!'],
      'countDone.any': ['Shiny gold coins!', 'So many gold coins!', 'Look at the gold coins!'],
      'plant': ['A lantern lights up!', 'A new lantern on the rope!', 'Glow! Another lantern!'],
      'splash': ['WHEE! Loop-the-loop!', 'Sparkle fireworks!', 'Up and around! Whee!'],

      'wrong.color': ['That’s the {got} route. Let’s trace the {want} route!', 'Hmm, that’s {got}. Where is the {want} route?',
        'That route is {got}! Let’s find {want}!'],
      'wrong.path': ['That’s {got}. Let’s trace {want}!', 'Hmm, that’s {got}. Where is {want}?', 'That one is {got}! Let’s find {want}!'],
      'wrong.animal': ['{sound} That’s {got}. Let’s find {want}!', '{sound} That’s {got}! Where is {want}?',
        '{sound} Hmm, that’s {got}. Can you find {want}?'],
      'wrong.math': ['That’s {got}. Let’s count again!', 'Hmm, {got}. Let’s count one more time!', 'That’s {got}. Let’s think again!'],
      'wrong.parity': ['{num} is {parity}! Let’s look for another one!', '{num} is {parity}. Let’s find a different one!',
        'Hmm, {num} is {parity}. Let’s look again!'],
      'wrong.initial': ['That’s {got}. Listen: {word}! Let’s look again!', 'Hmm, that’s {got}. Say it slowly: {word}!',
        'That one is {got}. Listen again: {word}!'],
      'wrong.any': ['Let’s look again!', 'Let’s try another route!', 'Hmm, let’s think again!', 'Keep going, you can do it!'],

      'surprise.butterfly': ['Look! A seagull! Tap it!', 'A seagull is gliding by! Tap it!', 'Flap, flap! A seagull! Tap it!'],
      'butterfly.tap': ['Whee! A big loop in the sky!', 'Squawk! The seagull says hello!', 'Feathers and sparkles!'],
      'surprise.mole': ['Who is peeking out of the sand hole?', 'Look! A little crab! Tap it!', 'Peekaboo! A crab! Tap it!'],
      'mole.tap': ['Click click! Hee hee!', 'The crab waves its claws!', 'Poof! A puff of sand!'],
      'pokeBon': ['Hee hee! That tickles!', 'Hi! I am Bon, the little pirate dragon!', 'Ahoy! Let’s find the treasure!'],

      'praise': ['Yes!', 'Great job!', 'You got it!', 'Super!', 'Wonderful!', 'Nice one!', 'Hooray!', 'Well done!'],
      'great': ['Great job, {child}!', 'You did it, {child}!', 'What a sparkly map!', 'Wow, {child}, super treasure hunter!',
        'Hooray! Bon is so happy!', 'You are so clever!', 'Super treasure hunter!'],
      'party': ['Look at all our lanterns!', 'Hooray! What a bright rope of lanterns!', 'So many lanterns!'],
      'hint': ['Psst! Look at the shining route!', 'Watch the little hand!', 'Bon will help! This one!',
        'Look, this route is sparkling!', 'The shiny one! Trace it!'],
      'hint.path': ['Watch the little hand! Slide like this!', 'Follow the little hand along the dashes!',
        'Look, the dashes are glowing! Slide along them!'],
      'idle': ['Let’s follow the treasure map!', 'Bon is waiting! Your turn!', 'The treasure is waiting!', 'I am here, {child}! Let’s trace!',
        'The dashes are waiting!', 'Which route shall we trace?'],

      'talk.intro': 'Talk time!',
      'talk.colors': 'Which flag is {color}?',
      'talk.colorsAny': 'What colour is this?',
      'talk.shapes': 'Where is the {shape}?',
      'talk.shapesAny': 'What shape is this?',
      'talk.size': 'Which one is {size}?',
      'talk.sizeAny': 'Which one is big?',
      'talk.count': 'How many gold coins are there?',
      'talk.countAny': 'How many are there?',
      'talk.animals': 'Where is the {animal}?',
      'talk.animals.sound': 'Who says {call}?',
      'talk.animals.trait': 'Who {trait}?',
      'talk.animalsFind': 'Where is the {animal}?',
      'talk.animalsAny': 'Who is this?',
      'talk.letters': 'Where is the letter {letter}?',
      'talk.lettersAny': 'Which letter is this?',
      'talk.lower': 'Where is small {lower}? It goes with big {letter}!',
      'talk.lowerAny': 'Which small letter is this?',
      'talk.initial': 'Which letter does {word} start with?',
      'talk.initialAny': 'Which letter does it start with?',
      'talk.add': 'What is {a} + {b}?',
      'talk.sub': 'What is {a} − {b}?',
      'talk.calc': 'What is the answer?',
      'talk.oddeven': 'Which number is {parity}?',
      'talk.oddevenAny': 'Is it odd or even?',
      'talk.right': ['Yes! You are right!', 'Correct! Hooray!', 'Wow, you know it!', 'That is it! Super!',
        'Clever you!', 'Yes, {child}! Great answer!'],
      'talk.wrong': 'It is {answer}! Good try!',
      'talk.wrong.a': 'It is a {answer}! Good try!',
      'talk.wrong.animal': 'It is the {answer}! Good try!',
      'talk.wrong.size': 'It is the {answer} one! Good try!',
      'talk.wrong.letter': 'It is the letter {letter}! Good try!',
      'talk.wrong.small': 'It is small letter {letter}! Good try!',
      'talk.wrong.number': 'It is {answer}! Good try!',
      'talk.wrong.any': 'Good try! Let’s keep exploring!',

      'session.done': ['A whole rope of lanterns! {stars} stars! Hooray!', 'Amazing, {child}! {stars} stars!',
        'We found the treasure! {stars} stars!']
    },
    vi: {
      'ui.title': 'Rồng Bon Vẽ Đường Kho Báu',
      'ui.logo1': 'Rồng Bon',
      'ui.logo2': 'Vẽ Đường Kho Báu',
      'ui.subtitle': 'Bé vẽ theo đường kho báu, Bon phun lấp lánh, cờ bật lên phấp phới nhé!',
      'ui.tagline': 'Bé vẽ theo đường kho báu, Bon phun lấp lánh, cờ bật lên phấp phới nhé!',
      'ui.play': 'Chơi',
      'ui.playAgain': 'Chơi lại',
      'ui.home': 'Trang chủ',
      'ui.paused': 'Tạm dừng',
      'ui.resume': 'Chơi tiếp',
      'ui.settings': 'Cài đặt',
      'ui.holdForParents': 'Nhấn giữ (dành cho bố mẹ)',
      'ui.age': 'Tuổi',
      'ui.years': '{n} tuổi',
      'ui.language': 'Ngôn ngữ',
      'ui.name': 'Tên của bé',
      'ui.namePlaceholder': 'Ví dụ: Mai',
      'ui.sound': 'Âm thanh',
      'ui.music': 'Nhạc nền',
      'ui.volume': 'Âm lượng',
      'ui.quieter': 'Nhỏ hơn',
      'ui.louder': 'To hơn',
      'ui.voice': 'Giọng của Bon',
      'ui.mic': 'Nói để trả lời',
      'ui.done': 'Xong',
      'ui.stars': 'Ngôi sao',
      'ui.flowers': 'Đèn lồng',
      'ui.lanterns': 'Đèn lồng',
      'ui.chapter': 'Chương {n}',
      'ui.allDone': 'Hoàn thành! {stars} ngôi sao',
      'ui.welcome': ['Chào bé {child}! Mình là rồng con Bon. Mình cùng đi theo bản đồ kho báu nhé!',
        'Chào bé! Mình là rồng con Bon. Mình cùng đi theo bản đồ kho báu nhé!'],
      'ui.micUnsupported': 'Máy này chưa nghe được giọng nói. Bé chạm vào hình nhé!',
      'ui.micDenied': 'Micrô đang tắt. Bé chạm vào hình nhé!',
      'ui.voiceMissing': 'Mẹo cho bố mẹ: thêm giọng tiếng Việt trong Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói.',
      'ui.tapOrSay': 'Chạm hoặc nói nhé!',
      'ui.listening': 'Bon đang nghe…',
      'ui.tapBon': 'Chạm vào Bon để nghe lại nhé',
      'ui.tapHint': 'Bé đặt ngón tay lên ngôi sao vàng to rồi miết theo các vạch nhé',
      'ui.skip': 'Bỏ qua',
      'ui.pause': 'Tạm dừng',
      'ui.parentsHold': 'Bố mẹ: nhấn giữ để mở cài đặt',
      'ui.gallery': 'Dây đèn lồng của bé',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Đường cờ nhiều màu',
      'topic.shapes': 'Hòn đảo hình khối',
      'topic.size': 'To và nhỏ',
      'topic.count': 'Đếm đồng vàng',
      'topic.animals': 'Bạn bè trên đảo',
      'topic.letters': 'Chữ cái trên bản đồ',
      'topic.lower': 'Chữ hoa, chữ thường',
      'topic.initial': 'Chữ cái đầu tiên',
      'topic.add': 'Phép cộng',
      'topic.sub': 'Phép trừ',
      'topic.oddeven': 'Số chẵn, số lẻ',

      'weather.0': 'Trời nắng đẹp trên Hòn Đá Rồng nè!',
      'weather.1': 'Vù vù! Gió thổi mát rượi — cánh buồm bay phần phật!',
      'weather.2': 'Mưa rào ấm áp! Tí tách tí tách trên tấm bản đồ!',
      'weather.3': 'Tạnh mưa rồi. Nhìn kìa, cầu vồng trên biển!',

      'enter': ['Các đường kho báu sáng lấp lánh nè!', 'Nhìn kìa, có đường mới trên bản đồ!', 'Ta-đa! Một tấm bản đồ kho báu mới!'],

      'p.any': ['Bé ơi, mình đi theo bản đồ kho báu nhé! Bé vẽ theo một con đường nào!', 'Bé miết theo các vạch nhé!',
        'Mình vẽ đường nào đây nhỉ?'],
      'p.colors': ['{color}! Bé vẽ theo đường {color} đến lá cờ {hue} nhé!', 'Bé ơi, mình tìm lá cờ {hue} nào! Bé vẽ theo đường {color} nhé!',
        'Đường {color} ở đâu nhỉ? Bé miết theo đường đó đến lá cờ {hue} nhé!'],
      'p.shapes': ['Bé vẽ theo {shape} nhé!', 'Bé ơi, {shape} ở đâu nhỉ? Bé vẽ theo nó nhé!',
        'Mình làm hòn đảo {form} nào! Bé vẽ theo {shape} nhé!'],
      'p.size': ['Bé vẽ theo {shape} {size} nhé!', 'Bé ơi, {shape} nào {size} nhỉ? Bé vẽ theo nó nhé!', 'Bé tìm {shape} {size} rồi vẽ theo nhé!'],
      'p.size.any': ['Bé vẽ theo cái {size} nhé!', 'Bé ơi, cái nào {size} nhỉ? Bé vẽ theo nó nhé!', 'Bé tìm cái {size} rồi vẽ theo nhé!'],
      'p.count': ['Bé vẽ số {num} nhé!', 'Bé ơi, số {num} ở đâu nhỉ? Bé vẽ theo nhé!', 'Mình vẽ số {num} rồi đếm đồng vàng nào!'],
      'p.animals': ['Bé vẽ đường đến {animal} nhé!', 'Bé ơi, {animal} ở đâu nhỉ? Bé đi theo các vạch đến đó nhé!',
        'Mình đi thăm {animal} nào! Bé vẽ theo đường nhé!'],
      'p.animals.sound': ['Ai {call} nhỉ? Bé vẽ đường đến {animal} nhé!', '{sound} Ai {call} thế? Bé đi theo các vạch đến {animal} nào!',
        'Bé ơi, nghe nè: {sound} Là {animal} {call} đó! Bé vẽ đường đến {animal} nhé!'],
      'p.animals.trait': ['Ai {trait} nhỉ? Bé vẽ đường đến {animal} nhé!', 'Bé ơi, ai {trait} thế? Là {animal} đó! Bé đi theo các vạch nào!',
        '{animal} {trait} đó! Bé vẽ đường đến {animal} nhé!'],
      'p.letters': ['Bé vẽ chữ {letter} nhé!', 'Bé ơi, chữ {letter} ở đâu nhỉ? Bé vẽ theo nhé!', 'Bé tìm chữ {letter} rồi miết theo các vạch nào!'],
      'p.lower': ['Bé ơi, chữ {letter} hoa có một bạn nhỏ. Bé vẽ chữ {lower} thường nhé!', 'Bé vẽ chữ {lower} thường nào! Bạn ấy đi cùng chữ {letter} hoa đó!',
        'Chữ {lower} thường ở đâu nhỉ? Bé vẽ theo nhé!'],
      'p.initial': ['Bé ơi, {word} bắt đầu bằng chữ gì nhỉ? Bé vẽ chữ đó nhé!', 'Bé nghe nè: {word}! Bắt đầu bằng chữ gì nào? Bé vẽ theo nhé!',
        'Bé vẽ chữ cái đầu tiên của {word} nhé!'],
      'p.add': ['Bé ơi, {a} + {b} bằng mấy? Bé vẽ số đáp án nhé!', 'Mình cộng nào! {a} + {b}. Bé vẽ đáp án nhé!',
        'Bé tính nhé: {a} + {b}! Số nào là đáp án? Bé vẽ theo nào!'],
      'p.sub': ['Bé ơi, {a} − {b} bằng mấy? Bé vẽ số đáp án nhé!', 'Mình trừ nào! {a} − {b}. Bé vẽ đáp án nhé!',
        'Có {a}, bớt đi {b}! Số nào là đáp án? Bé vẽ theo nào!'],
      'p.oddeven': ['Bé ơi, vẽ một số {parity} nhé!', 'Số nào là số {parity} nhỉ? Bé vẽ theo nào!', 'Bé tìm một số {parity} rồi vẽ theo nhé!'],
      'p.trace': ['Giờ bé vẽ {what} nhé! Theo các vạch nào!', 'Bé ơi, mình vẽ {what} nào! Bé ấn vào ngôi sao vàng to nhé!',
        'Bé miết theo các vạch để vẽ {what} nhé!'],
      'p.trace.any': ['Giờ bé vẽ theo các vạch nhé!', 'Bé ấn vào ngôi sao vàng to rồi miết theo nào!',
        'Mình đi theo bản đồ kho báu nào! Bé miết theo các vạch nhé!'],
      'p1.colors': ['Bé ơi, vẽ theo đường {color} đến lá cờ {hue} nhé!', 'Bé miết theo các vạch {color} đến lá cờ {hue} nào!',
        'Mình tìm lá cờ {hue} nhé! Bé đi theo đường {color} nào!'],
      'p1.shapes': ['Bé ơi, vẽ theo {shape} nhé!', 'Bé miết một vòng quanh {shape} nào!', 'Mình làm hòn đảo {form} nhé! Bé vẽ theo nào!'],
      'p1.size': ['Bé ơi, vẽ theo {shape} {size} nhé!', 'Bé miết một vòng quanh {shape} {size} nào!',
        'Mình biến {shape} {size} thành hòn đảo nhé!'],
      'p1.size.any': ['Bé ơi, vẽ theo cái {size} nhé!', 'Bé miết một vòng quanh cái {size} nào!', 'Mình biến cái {size} thành hòn đảo nhé!'],
      'p1.count': ['Bé ơi, vẽ số {num} nhé!', 'Mình vẽ số {num} nào! Bé miết theo các vạch nhé!',
        'Đây là số {num}! Bé vẽ theo rồi mình đếm đồng vàng nhé!'],
      'p1.animals': ['Bé ơi, vẽ đường đến {animal} nhé!', 'Bé đi theo các vạch đến {animal} nào!', '{animal} đang vẫy chào bé kìa! Bé vẽ đường nhé!'],
      'p1.animals.sound': ['Ai {call} nhỉ? Là {animal} đó! Bé vẽ đường đến nhé!', '{sound} {animal} đang chờ! Bé vẽ đường nhé!',
        'Bé ơi, nghe nè: {sound} Mình đi thăm {animal} nào!'],
      'p1.animals.trait': ['{animal} {trait} đó! Bé vẽ đường đến nhé!', 'Ai {trait} nhỉ? Là {animal} đó! Bé đi theo các vạch nào!',
        'Bé ơi, mình đi thăm {animal} nhé! {animal} {trait} đó!'],
      'p1.letters': ['Bé ơi, vẽ chữ {letter} nhé!', 'Đây là chữ {letter}! Bé miết theo các vạch nào!', 'Mình vẽ chữ {letter} nhé!'],
      'p1.lower': ['Bé ơi, vẽ chữ {lower} thường nhé! Bạn ấy đi cùng chữ {letter} hoa đó!', 'Đây là chữ {lower} thường! Bé miết theo các vạch nào!',
        'Mình vẽ chữ {lower} thường nhé!'],
      'p1.initial': ['{word} bắt đầu bằng chữ này! Bé vẽ theo nhé!', 'Bé ơi, nghe nè: {word}! Bé vẽ chữ cái đầu tiên nhé!',
        'Mình vẽ chữ cái đầu tiên của {word} nào!'],
      'p1.add': ['{a} + {b}! Bé vẽ đáp án nhé!', 'Mình cộng nào! {a} + {b}. Đáp án đây! Bé vẽ theo nhé!', 'Bé ơi, {a} + {b}! Bé vẽ đáp án nào!'],
      'p1.sub': ['{a} − {b}! Bé vẽ đáp án nhé!', 'Mình trừ nào! {a} − {b}. Đáp án đây! Bé vẽ theo nhé!',
        'Bé ơi, có {a}, bớt đi {b}! Bé vẽ đáp án nào!'],
      'p1.oddeven': ['Đây là một số {parity}! Bé vẽ theo nhé!', 'Bé ơi, mình vẽ một số {parity} nào!', 'Số này là số {parity} đó! Bé vẽ theo nhé!'],

      'name.tap': ['Đây là {label}!', 'Cái này là {label} nè!', 'Nhìn nè, {label}!'],
      'name.tap.color': ['Đây là đường {color}!', 'Đường này {color} nè!', 'Nhìn nè, đường {color}!'],
      'name.tap.animal': ['Đây là {animal}! {sound}', '{sound} Đây là {animal} nè!', 'Nhìn nè, {animal}! {sound}'],
      'name.look': ['Mình tìm {want} nhé!', '{want} ở đâu nhỉ?', 'Bé tìm {want} nào!'],
      'name.look.color': ['Mình tìm đường {color} nhé!', 'Đường {color} ở đâu nhỉ?', 'Bé tìm đường {color} nào!'],
      'trace.go': ['Đúng rồi! Giờ bé miết ngón tay theo các vạch nhé!', 'Đúng đó! Bé giữ ngón tay rồi miết theo nào!',
        'Giỏi quá! Bé miết theo các vạch nhé!'],

      'trace.start': ['Bé ấn vào ngôi sao vàng to rồi miết theo nhé!', 'Bé đặt ngón tay lên ngôi sao vàng to rồi kéo theo các vạch nào!',
        'Bắt đầu từ ngôi sao vàng to, rồi miết theo nhé!'],
      'trace.progress': ['Lấp lánh!', 'Bon phun lấp lánh nè!', 'Tiếp đi bé!', 'Lấp la lấp lánh!'],
      'trace.stroke': ['Giờ tới nét tiếp theo nhé!', 'Nét nữa nè! Bắt đầu ở ngôi sao vàng to nhé!', 'Giỏi quá! Thêm một nét nữa nào!'],
      'trace.pause': ['Tiếp đi bé! Bé đặt ngón tay lên chỗ lấp lánh nhé!', 'Bon đang chờ nè! Bé miết tiếp nào!', 'Thêm lấp lánh nữa nè! Miết tiếp nhé!'],
      'trace.done.color': ['Đường {color}! Lá cờ dựng lên rồi!', 'Xong đường {color} rồi! Vút!', 'Bé tìm được lá cờ {hue} rồi nè!'],
      'trace.done.shape': ['{shape}! Đẹp quá!', 'Bé vẽ xong {shape} rồi! Thành hòn đảo nhỏ nè!', '{shape} xinh quá!'],
      'trace.done.size': ['Bé vẽ xong {label} rồi! Đẹp quá!', '{label} thành hòn đảo rồi!', 'Nhìn {label} của bé nè! Xinh quá!'],
      'trace.done.number': ['Số {num} đẹp quá!', 'Bé vẽ được số {num} rồi!', 'Số {num}! Xinh quá!'],
      'trace.done.letter': ['{label}! Đẹp quá!', 'Bé vẽ được {label} rồi!', '{label} xinh quá!'],
      'trace.done.initial': ['Chữ {letter}, {word}! Đẹp quá!', 'Bé vẽ chữ {letter} rồi! Chữ {letter}, {word}!',
        '{word} bắt đầu bằng chữ {letter}! Giỏi quá!'],
      'trace.done.sum': ['{expr} bằng {ans}! Đẹp quá!', 'Bé vẽ số {ans} rồi! {expr} bằng {ans}!', 'Đúng rồi! {expr} bằng {ans}!'],
      'trace.done.parity': ['{num} là số {parity}! Đẹp quá!', 'Bé vẽ số {num} rồi! {num} là số {parity}!', 'Đúng rồi! {num} là số {parity}!'],
      'trace.done.any': ['Đẹp quá!', 'Lấp lánh tới nơi rồi!', 'Lấp lánh! Xong rồi!'],
      'offPath': ['Bé vẽ theo các vạch nhé!', 'Bé miết trên các vạch nhé!', 'Theo các vạch nào bé ơi!'],
      'offTap': ['Bé bắt đầu từ ngôi sao vàng to nhé!', 'Bé đặt ngón tay lên ngôi sao vàng lấp lánh nào!',
        'Ngôi sao vàng to là chỗ bắt đầu đó bé!'],
      'traceTap': ['Bé giữ ngón tay rồi miết nhé!', 'Bé ấn và kéo theo các vạch nào!', 'Giữ ngón tay trên đường rồi miết nhé!'],
      'assist': ['Hơi thở phép thuật! Bé miết chỗ nào cũng được!', 'Bon phun lấp lánh phép thuật! Bé miết ngón tay trên bản đồ nhé!',
        'Phép thuật của Bon nè! Bé cứ miết nhé!'],

      'bloom': ['Nhìn kìa, lá cờ bật lên rồi!', 'Lá cờ dựng lên rồi! Hoan hô!', 'Vút! Lá cờ bay phấp phới!'],
      'pond': ['Hòn đảo {form}!', 'Nhìn kìa, một hòn đảo {form} nhỏ xinh!', 'Tõm! Đảo {form} có cây dừa nè!'],
      'pond.any': ['Một hòn đảo nhỏ!', 'Nhìn kìa, đảo nhỏ giữa nước xanh!', 'Tõm! Một cây dừa nhỏ xíu!'],
      'countDone': ['{num} {flowers}!', '{num} {flowers}! Sáng lấp lánh!', 'Mình đếm được {num} {flowers}!'],
      'countDone.any': ['Đồng vàng sáng quá!', 'Bao nhiêu là đồng vàng!', 'Nhìn đồng vàng nè!'],
      'plant': ['Một chiếc đèn lồng sáng lên!', 'Thêm một đèn lồng trên dây nè!', 'Sáng rồi! Thêm một đèn lồng nữa!'],
      'splash': ['VÚT! Bon nhào lộn!', 'Pháo bông lấp lánh!', 'Bay một vòng nè!'],

      'wrong.color': ['Đây là đường {got}. Mình vẽ đường {want} nhé!', 'Ồ, đây là đường {got}. Đường {want} ở đâu nhỉ?',
        'Đường này {got} nè! Bé tìm đường {want} nào!'],
      'wrong.path': ['Đây là {got}. Mình vẽ {want} nhé!', 'Ồ, đây là {got}. {want} ở đâu nhỉ?', 'Cái này là {got} nè! Bé tìm {want} nào!'],
      'wrong.animal': ['{sound} Đây là {got}. Mình tìm {want} nhé!', '{sound} Đây là {got}! {want} ở đâu nhỉ?',
        '{sound} Ồ, đây là {got}. Bé tìm {want} nào!'],
      'wrong.math': ['Đây là {got}. Mình đếm lại nhé!', 'Ồ, {got}. Bé đếm thêm lần nữa nào!', 'Đây là {got}. Bé nghĩ thêm chút nhé!'],
      'wrong.parity': ['{num} là số {parity}! Mình tìm số khác nhé!', '{num} là số {parity}. Bé tìm số khác nào!',
        'Ồ, {num} là số {parity}. Mình tìm lại nhé!'],
      'wrong.initial': ['Đây là {got}. Bé nghe nè: {word}! Mình tìm lại nhé!', 'Ồ, đây là {got}. Bé đọc chậm nhé: {word}!',
        'Cái này là {got}. Bé nghe lại nè: {word}!'],
      'wrong.any': ['Mình tìm lại nhé!', 'Bé thử đường khác nào!', 'Bé nghĩ thêm chút nữa nhé!', 'Cố lên, bé làm được mà!'],

      'surprise.butterfly': ['Nhìn kìa! Một bạn hải âu! Bé chạm vào nhé!', 'Bạn hải âu bay lượn qua kìa! Bé chạm vào nhé!',
        'Vỗ cánh phành phạch! Bạn hải âu nè! Bé chạm thử nhé!'],
      'butterfly.tap': ['Ui! Hải âu bay một vòng thật to!', 'Quác quác! Bạn hải âu chào bé nè!', 'Lông vũ bay lấp lánh!'],
      'surprise.mole': ['Ai đang ló ra từ lỗ cát nhỉ?', 'Nhìn kìa! Một bạn cua nhỏ! Bé chạm vào nhé!', 'Ú òa! Bạn cua nè! Bé chạm vào nhé!'],
      'mole.tap': ['Lách cách! Hi hi!', 'Bạn cua vẫy càng chào bé!', 'Phụt! Cát bay tung tóe!'],
      'pokeBon': ['Hi hi! Nhột quá!', 'Chào bé! Mình là rồng con Bon nè!', 'Ô hô! Mình đi tìm kho báu nào!'],

      'praise': ['Đúng rồi!', 'Giỏi quá!', 'Tuyệt vời!', 'Hoan hô!', 'Bé giỏi lắm!', 'Chính xác!', 'Siêu quá!', 'Hay lắm!'],
      'great': ['Bé {child} giỏi quá!', 'Hoan hô bé {child}!', 'Bản đồ lấp lánh quá!', 'Oa, bé {child} là thợ săn kho báu tí hon!',
        'Hoan hô, Bon vui quá!', 'Bé thông minh quá!', 'Bé tìm kho báu siêu giỏi!'],
      'party': ['Nhìn đèn lồng của mình nè!', 'Hoan hô! Dây đèn lồng sáng quá!', 'Bao nhiêu là đèn lồng!'],
      'hint': ['Nhìn nè! Đường này đang lấp lánh.', 'Bé xem bàn tay nhỏ chỉ nè!', 'Bon giúp bé nhé! Đường này nè!',
        'Nhìn kìa, đường này sáng lên!', 'Đường lấp lánh đó! Bé vẽ theo nhé!'],
      'hint.path': ['Bé xem bàn tay nhỏ nè! Miết như vậy nhé!', 'Bé miết theo bàn tay nhỏ trên các vạch nhé!',
        'Nhìn kìa, các vạch đang sáng! Bé miết theo nhé!'],
      'idle': ['Mình đi theo bản đồ kho báu nào!', 'Bon đang chờ bé nè!', 'Kho báu đang chờ bé nè!', 'Bé {child} ơi, mình vẽ tiếp nhé!',
        'Các vạch đang chờ bé nè!', 'Mình vẽ đường nào đây nhỉ?'],

      'talk.intro': 'Giờ trò chuyện!',
      'talk.colors': 'Lá cờ nào {color} nhỉ?',
      'talk.colorsAny': 'Cái này màu gì nhỉ?',
      'talk.shapes': '{shape} ở đâu nhỉ?',
      'talk.shapesAny': 'Đây là hình gì nhỉ?',
      'talk.size': 'Cái nào {size} nhỉ?',
      'talk.sizeAny': 'Cái nào to nhỉ?',
      'talk.count': 'Có mấy đồng vàng nào?',
      'talk.countAny': 'Có bao nhiêu cái nào?',
      'talk.animals': '{animal} ở đâu nhỉ?',
      'talk.animals.sound': 'Ai {call} nhỉ?',
      'talk.animals.trait': 'Ai {trait} nhỉ?',
      'talk.animalsFind': '{animal} ở đâu nhỉ?',
      'talk.animalsAny': 'Đây là con gì nhỉ?',
      'talk.letters': 'Chữ {letter} ở đâu nhỉ?',
      'talk.lettersAny': 'Đây là chữ gì nào?',
      'talk.lower': 'Chữ {lower} thường ở đâu nhỉ? Bạn của chữ {letter} hoa đó!',
      'talk.lowerAny': 'Đây là chữ thường nào nhỉ?',
      'talk.initial': '{word} bắt đầu bằng chữ gì nhỉ?',
      'talk.initialAny': 'Bạn này bắt đầu bằng chữ gì nhỉ?',
      'talk.add': '{a} + {b} bằng mấy nhỉ?',
      'talk.sub': '{a} − {b} bằng mấy nhỉ?',
      'talk.calc': 'Kết quả là bao nhiêu nào?',
      'talk.oddeven': 'Số nào là số {parity} nhỉ?',
      'talk.oddevenAny': 'Số này chẵn hay lẻ nhỉ?',
      'talk.right': ['Đúng rồi! Bé giỏi quá!', 'Chính xác! Hoan hô!', 'Oa, bé biết rồi!', 'Đúng luôn! Siêu quá!',
        'Bé thông minh quá!', 'Đúng rồi, bé {child} ơi!'],
      'talk.wrong': 'Là {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.a': 'Là {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.animal': 'Là {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.size': 'Là cái {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.letter': 'Là chữ {letter} đó! Bé cố gắng lắm!',
      'talk.wrong.small': 'Là chữ {letter} thường đó! Bé cố gắng lắm!',
      'talk.wrong.number': 'Là số {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.any': 'Bé cố gắng lắm! Mình đi tìm kho báu tiếp nhé!',

      'session.done': ['Cả một dây đèn lồng sáng rực! {stars} ngôi sao!', 'Bé {child} giỏi quá! {stars} ngôi sao!',
        'Mình tìm được kho báu rồi! {stars} ngôi sao!']
    }
  };
  // count.0 … count.20: "One!" / "Một!" (each gold coin popping up along the numeral)
  LANGS.forEach(function (l) {
    for (var i = 0; i <= MAX_COUNT; i++) {
      var w = NUM[l][i];
      STR[l]['count.' + i] = w.charAt(0).toUpperCase() + w.slice(1) + '!';
    }
  });
  // sound.<animal> ("Hello! Hello!" / "Xin chào! Xin chào!") and critter.<animal> (the route reaches the island animal:
  // it jumps for joy). Each line starts with the sound and stays ≤ 48 characters (bubble width).
  var CRITTER_LINES = {
    en: { parrot: ['{s} The parrot jumps for joy!', '{s} Thank you, says the parrot!', '{s} The parrot flaps its wings!'],
      monkey: ['{s} The monkey jumps for joy!', '{s} Thank you, says the monkey!', '{s} The monkey does a flip!'],
      seal: ['{s} The seal claps for joy!', '{s} Thank you, says the seal!', '{s} The seal does a happy spin!'],
      dolphin: ['{s} The dolphin jumps for joy!', '{s} Thank you, says the dolphin!', '{s} The dolphin does a flip!'],
      turtle: ['{s} The turtle jumps for joy!', '{s} Thank you, says the turtle!', '{s} The turtle waves its flippers!'],
      octopus: ['{s} The octopus jumps for joy!', '{s} Thank you, says the octopus!', '{s} The octopus waves eight arms!'],
      whale: ['{s} The whale jumps for joy!', '{s} Thank you, says the whale!', '{s} The whale spouts a fountain!'],
      pelican: ['{s} The pelican jumps for joy!', '{s} Thank you, says the pelican!', '{s} The pelican flaps its wings!'] },
    vi: { parrot: ['{s} Con vẹt nhảy cẫng lên!', '{s} Con vẹt cảm ơn bé nhé!', '{s} Con vẹt vỗ cánh vui quá!'],
      monkey: ['{s} Chú khỉ nhảy cẫng lên vui quá!', '{s} Chú khỉ cảm ơn bé nhé!', '{s} Chú khỉ lộn một vòng!'],
      seal: ['{s} Hải cẩu nhảy cẫng lên vui quá!', '{s} Hải cẩu cảm ơn bé nhé!', '{s} Hải cẩu vỗ tay bốp bốp!'],
      dolphin: ['{s} Cá heo nhảy cẫng lên vui quá!', '{s} Cá heo cảm ơn bé nhé!', '{s} Cá heo lộn một vòng!'],
      turtle: ['{s} Chú rùa nhảy cẫng lên vui quá!', '{s} Chú rùa cảm ơn bé nhé!', '{s} Chú rùa vẫy vây chào bé!'],
      octopus: ['{s} Bạch tuộc nhảy cẫng lên vui quá!', '{s} Bạch tuộc cảm ơn bé nhé!', '{s} Bạch tuộc vẫy tám cái chân!'],
      whale: ['{s} Cá voi nhảy cẫng lên vui quá!', '{s} Cá voi cảm ơn bé nhé!', '{s} Cá voi phun nước thật cao!'],
      pelican: ['{s} Bồ nông nhảy cẫng lên vui quá!', '{s} Bồ nông cảm ơn bé nhé!', '{s} Bồ nông vỗ đôi cánh to!'] }
  };
  LANGS.forEach(function (l) {
    ANIMALS.forEach(function (a) {
      STR[l]['sound.' + a] = SOUNDS[l][a];
      STR[l]['critter.' + a] = CRITTER_LINES[l][a].map(function (s) { return s.replace('{s}', SOUNDS[l][a]); });
    });
  });
  STR.en['critter.any'] = ['Thank you, says the {animal}!', 'The {animal} is so happy!', 'Hooray! A new island friend!'];
  STR.vi['critter.any'] = ['{animal} cảm ơn bé nhé!', '{animal} vui quá!', 'Hoan hô! Thêm một bạn trên đảo!'];
  STR.en['critter.any.0'] = ['Thank you!', 'Hooray! A new island friend!', 'So happy!'];
  STR.vi['critter.any.0'] = ['Cảm ơn bé nhé!', 'Hoan hô! Thêm một bạn trên đảo!', 'Vui quá!'];
  // required params → fallback key when one is missing (checked AFTER derived params are filled in)
  var NEEDS = {
    'name.tap': ['label'], 'name.tap.color': ['color'], 'name.tap.animal': ['animal', 'sound'], 'name.look': ['want'],
    'name.look.color': ['color'],
    'trace.done.color': ['color'], 'trace.done.shape': ['shape'], 'trace.done.size': ['label'],
    'trace.done.number': ['num'], 'trace.done.letter': ['label'], 'trace.done.initial': ['letter', 'word'],
    'trace.done.sum': ['expr', 'ans'], 'trace.done.parity': ['num', 'parity'],
    'pond': ['form'], 'countDone': ['num', 'flowers'], 'critter.any': ['animal'],
    'wrong.color': ['got', 'want'], 'wrong.path': ['got', 'want'], 'wrong.animal': ['got', 'want', 'sound'], 'wrong.math': ['got'],
    'wrong.parity': ['num', 'parity'], 'wrong.initial': ['got', 'word'],
    'talk.colors': ['color'], 'talk.shapes': ['shape'], 'talk.size': ['size'], 'talk.animals': ['animal'],
    'talk.animals.sound': ['call'], 'talk.animals.trait': ['trait'],
    'talk.animalsFind': ['animal'], 'talk.letters': ['letter'], 'talk.lower': ['letter'],
    'talk.initial': ['word'], 'talk.add': ['a', 'b'], 'talk.sub': ['a', 'b'], 'talk.oddeven': ['parity'],
    'talk.wrong': ['answer'], 'talk.wrong.a': ['answer'], 'talk.wrong.animal': ['answer'],
    'talk.wrong.size': ['answer'], 'talk.wrong.letter': ['letter'], 'talk.wrong.small': ['letter'], 'talk.wrong.number': ['answer']
  };
  Object.keys(PROMPTS).forEach(function (k) { NEEDS[k] = PROMPTS[k]; });
  var FALLBACK = { 'name.tap.color': 'name.tap', 'name.tap.animal': 'name.tap', 'name.look.color': 'name.look',
    'countDone': 'countDone.any', 'pond': 'pond.any', 'critter.any': 'critter.any.0',
    'wrong.animal': 'wrong.path', 'wrong.color': 'wrong.any',
    'p.size': 'p.size.any', 'p1.size': 'p1.size.any', 'p.animals.sound': 'p.animals.trait', 'p.animals.trait': 'p.animals',
    'p1.animals.sound': 'p1.animals.trait', 'p1.animals.trait': 'p1.animals', 'p.trace': 'p.trace.any',
    'talk.colors': 'talk.colorsAny', 'talk.shapes': 'talk.shapesAny', 'talk.size': 'talk.sizeAny',
    'talk.animals.sound': 'talk.animals.trait', 'talk.animals.trait': 'talk.animalsFind',
    'talk.animals': 'talk.animalsAny', 'talk.animalsFind': 'talk.animalsAny',
    'talk.letters': 'talk.lettersAny', 'talk.lower': 'talk.lowerAny', 'talk.initial': 'talk.initialAny',
    'talk.add': 'talk.calc', 'talk.sub': 'talk.calc', 'talk.oddeven': 'talk.oddevenAny' };
  Object.keys(NEEDS).forEach(function (k) {
    if (FALLBACK[k]) return;
    if (/^p1\./.test(k)) FALLBACK[k] = 'p.' + k.slice(3);
    else if (/^p\./.test(k)) FALLBACK[k] = 'p.any';
    else if (/^name\.tap/.test(k)) FALLBACK[k] = 'offTap';
    else if (/^name\.look/.test(k)) FALLBACK[k] = 'wrong.any';
    else if (/^trace\.done\./.test(k)) FALLBACK[k] = 'trace.done.any';
    else if (/^talk\.wrong/.test(k)) FALLBACK[k] = 'talk.wrong.any';
    else if (/^wrong/.test(k)) FALLBACK[k] = 'wrong.any';
  });

  // p.trace {what:<kind word>} → the name kind and the params that may hold the value
  var WHAT_KIND = { stroke: { kind: 'stroke', from: ['stroke'] }, shape: { kind: 'shape', from: ['shape'] },
    number: { kind: 'number', from: ['n', 'num'] }, letter: { kind: 'letter', from: ['letter', 'text'] },
    road: { kind: 'animal', from: ['animal'] }, animal: { kind: 'animal', from: ['animal'] },
    size: { kind: 'size', from: ['size'] }, glyph: { kind: 'text', from: ['text', 'letter', 'n'] } };
  var CHILD_FALLBACK = { en: 'friend', vi: 'bé' };
  var CHILD_PREFERRED = { 'ui.welcome': 1 };

  // ---------------------------------------------------------------- helpers
  function L(lang) { return lang === 'vi' ? 'vi' : 'en'; }
  function rnd(rng) {
    var v;
    try {
      if (rng && typeof rng.next === 'function') v = rng.next();
      else if (typeof rng === 'function') v = rng();
      else v = Math.random();
    } catch (e) { v = 0; }
    v = +v;
    return isFinite(v) ? Math.max(0, Math.min(0.999999, v)) : 0;
  }
  function stripMarks(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');
  }
  function capFirst(s) {
    return String(s).replace(/^(\s*[“"'(¡¿]*)(\p{Ll})/u, function (m, pre, ch) { return pre + ch.toUpperCase(); });
  }
  function upper(v) { return String(v).toUpperCase(); }
  function rawVal(v) {
    if (v && typeof v === 'object') { if ('value' in v) return v.value; if ('nameValue' in v) return v.nameValue; }
    return v;
  }
  function present(v) {
    if (v == null || v === '') return false;
    if (typeof v === 'object') { var r = rawVal(v); return r != null && r !== '' && r !== v; }
    return true;
  }
  function obj(o) { return (o && typeof o === 'object') ? o : {}; }
  function num(v) {
    v = rawVal(v);
    if (typeof v === 'number') return isFinite(v) ? Math.round(v) : null;
    if (typeof v !== 'string' || !/^\s*-?\d+\s*$/.test(v)) return null;
    return parseInt(v, 10);
  }
  function numberName(lang, n) {
    var v = parseInt(n, 10);
    if (isNaN(v)) return String(n);
    if (v >= 0 && v <= 20) return NUM[L(lang)][v];
    return String(v);
  }
  function splitOp(value) { // '2+3' / '2 + 3' → ['2','+','3'];  '7−2' / '7-2' → ['7','−','2']
    var m = String(value == null ? '' : value).replace(/\s+/g, '').match(/^(\d+)([+−\-–])(\d+)(=.*)?$/);
    return m ? [m[1], m[2] === '+' ? '+' : '−', m[3]] : null;
  }
  function exprText(value) { var p = splitOp(value); return p ? p[0] + ' ' + p[1] + ' ' + p[2] : String(value); }
  function exprWords(lang, value) {
    var p = splitOp(value);
    if (!p) return String(value);
    var op = p[1] === '+' ? (lang === 'vi' ? 'cộng' : 'plus') : (lang === 'vi' ? 'trừ' : 'minus');
    return numberName(lang, p[0]) + ' ' + op + ' ' + numberName(lang, p[2]);
  }
  function isLetter(s) { return typeof s === 'string' && /^\p{L}$/u.test(s); }
  function low(v) { var r = rawVal(v); return String(r == null ? '' : r).toLowerCase(); }
  function keyOf(v) { return low(v).replace(/\.svg$/, '').replace(/[\s\-]+/g, '_'); }

  function animalOf(v) {
    if (v && typeof v === 'object') v = v.animal != null ? v.animal : rawVal(v);
    if (v == null) return null;
    var s = keyOf(v).replace(/^animal_/, '').replace(/^critter_/, '');
    return ANIMALS.indexOf(s) >= 0 ? s : null;
  }
  function shapeOf(v) { var s = keyOf(v); return NAMES.en.shape[s] != null ? s : null; }
  function strokeOf(v) { var s = keyOf(v); return STROKES.indexOf(s) >= 0 ? s : null; }
  function sizeOf(v) {
    var s = low(v);
    if (/(^|[_:\-\s])(big|large)($|[_:\-\s])/.test(s)) return 'big';
    if (/(^|[_:\-\s])(small|little)($|[_:\-\s])/.test(s)) return 'small';
    return null;
  }
  function flowersName(lang, n) { return COINS[lang][n === 1 ? 0 : 1]; }

  // ---- words for the 'initial' topic: tolerant of whatever shape content.js gives DT.WORDS
  function normEntry(e, lang) {
    if (e == null) return null;
    if (typeof e === 'string') return { word: e, id: e };
    if (typeof e !== 'object') return null;
    var w = e[lang], out = { id: e.id, animal: e.animal, initial: e.initial, word: e.word };
    if (typeof w === 'string') out.word = w;
    else if (w && typeof w === 'object') { out.word = w.word || w.text; if (w.initial) out.initial = w.initial; }
    if (out.initial && typeof out.initial === 'object') out.initial = out.initial[lang];
    if (out.word == null && e.text != null) out.word = e.text;
    if (out.word == null) return null;
    out.word = String(out.word);
    if (!out.animal) out.animal = animalOf(e.sprite) || animalOf(out.id) || null;
    return out;
  }
  function entries(lang) {
    var src = DT.WORDS, list = [];
    if (src && Array.isArray(src[lang])) list = src[lang];
    else if (Array.isArray(src)) list = src;
    var out = [];
    for (var i = 0; i < list.length; i++) { var e = normEntry(list[i], lang); if (e) out.push(e); }
    return out;
  }
  function findEntry(lang, v) {
    if (v && typeof v === 'object') v = v.word != null ? v.word : rawVal(v) != null ? rawVal(v) : v.id;
    if (v == null || v === '') return null;
    var s = String(v), i, k;
    var pools = [entries(lang), defaultEntries(lang)];
    for (k = 0; k < pools.length; k++) for (i = 0; i < pools[k].length; i++) {
      var e = pools[k][i];
      if (e.word === s || String(e.id) === s || e.animal === s) return e;
    }
    return null;
  }
  function wordName(lang, v) {
    var a = animalOf(v);
    if (a) return NAMES[lang].word[a];
    var e = findEntry(lang, v);
    if (e) return e.word;
    var r = rawVal(v);
    return String(r == null ? '' : r).replace(/_/g, ' ');
  }
  function initialOf(lang, animalOrWord) {
    var w = wordName(lang, animalOrWord);
    if (!w) return null;
    var e = findEntry(lang, animalOrWord) || findEntry(lang, w);
    var f = e && e.initial ? e.initial : (lang === 'vi' ? viInitial(w) : stripMarks(w).charAt(0).toUpperCase());
    return { word: w, first: String(f) };
  }

  function name(lang, kind, value, opts) {
    lang = L(lang);
    opts = opts || {};
    value = rawVal(value);
    var tbl;
    switch (kind) {
      case 'number': return numberName(lang, value);
      case 'dots': case 'flowers': case 'coins': {
        var n = num(value);
        if (n == null) return String(value);
        return numberName(lang, n) + ' ' + (kind === 'dots' ? DOT[lang][n === 1 ? 0 : 1] : flowersName(lang, n));
      }
      case 'letter': {
        var s = String(value);
        if (lang === 'vi') return LETTER_VI[upper(s)] || s.toLowerCase();
        return s;
      }
      case 'sum': case 'diff': return exprWords(lang, value);
      case 'text': {
        var tx = String(value);
        if (splitOp(tx)) return exprWords(lang, tx);
        if (num(tx) != null) return numberName(lang, num(tx));
        if (isLetter(tx)) return name(lang, 'letter', tx);
        if (animalOf(tx)) return NAMES[lang].animal[animalOf(tx)];
        if (tx === 'odd' || tx === 'even') return NAMES[lang].parity[tx];
        return tx;
      }
      case 'word': return wordName(lang, value);
      case 'color': case 'hue': {
        var c = low(value);
        tbl = (kind === 'hue' || opts.bare) ? NAMES[lang].hue : NAMES[lang].color;
        return tbl[c] != null ? tbl[c] : String(value);
      }
      case 'shape': case 'form': { var sh = shapeOf(value); return sh ? NAMES[lang][kind][sh] : String(value == null ? '' : value).replace(/_/g, ' '); }
      case 'animal': {
        var a = animalOf(value);
        if (!a) return String(value == null ? '' : value).replace(/_/g, ' ');
        var sz = opts.size ? sizeOf(opts.size) : null;
        if (!sz) return NAMES[lang].animal[a];
        return lang === 'vi' ? NAMES.vi.animal[a] + ' ' + NAMES.vi.size[sz] : NAMES.en.size[sz] + ' ' + NAMES.en.animal[a];
      }
      case 'call': case 'trait': { var ca = animalOf(value); return ca && NAMES[lang][kind][ca] ? NAMES[lang][kind][ca] : ''; }
      case 'stroke': { var st = strokeOf(value); return st ? NAMES[lang].stroke[st] : String(value == null ? '' : value).replace(/_/g, ' '); }
      case 'size': { var sz2 = sizeOf(value); return sz2 ? NAMES[lang].size[sz2] : String(value); }
      case 'parity': {
        if (num(value) != null) return numberName(lang, num(value));
        tbl = NAMES[lang].parity;
        return tbl[value] != null ? tbl[value] : String(value);
      }
      default:
        tbl = NAMES[lang][kind];
        if (tbl && tbl[value] != null) return tbl[value];
        return String(value == null ? '' : value);
    }
  }

  function addForms(out, list) {
    for (var i = 0; i < list.length; i++) {
      var w = String(list[i]).toLowerCase();
      if (!w) continue;
      if (out.indexOf(w) < 0) out.push(w);
      var s = stripMarks(w);
      if (out.indexOf(s) < 0) out.push(s);
    }
    return out;
  }
  function numberWords(lang, n) {
    var v = parseInt(n, 10), out = [];
    if (isNaN(v)) return addForms(out, [String(n)]);
    out.push(String(v));
    if (v >= 0 && v <= 20 && !(lang === 'vi' && v === 0)) addForms(out, [NUM[lang][v]]);
    if (lang === 'vi') addForms(out, ['số ' + NUM.vi[v]]);
    var alt = NUM_ALT[lang][v];
    if (alt) addForms(out, alt);
    return out;
  }

  // a Talk-time choice / picture thing → [kind, value]: {kind:'blob'|'color'|'flag'|'flower', color} → color;
  // {kind:'shape'|'island', shape}; {kind:'size', size}; {kind:'animal', animal}; {kind:'number'|'dots'|'flowers'|'coins', n}; {kind:'letter', text};
  // {kind:'glyph', text}; {nameKind, nameValue}; {id, thing, value}
  function kvOf(t) {
    t = obj(t);
    if (t.thing && typeof t.thing === 'object') return kvOf(t.thing);
    if (t.nameKind != null) return [t.nameKind, t.nameValue];
    switch (t.kind) {
      case 'blob': case 'color': case 'flag': case 'lantern': case 'flower': case 'bud': return ['color', t.color != null ? t.color : t.value];
      case 'shape': case 'island': return ['shape', t.shape != null ? t.shape : t.value];
      case 'stroke': return ['stroke', t.stroke != null ? t.stroke : (t.id != null ? t.id : t.value)];
      case 'size': return ['size', t.size != null ? t.size : t.value];
      case 'animal': case 'critter': return ['animal', t.animal != null ? t.animal : t.value];
      case 'number': case 'dots': case 'flowers': case 'coins': case 'coin': return ['number', t.n != null ? t.n : t.value];
      case 'letter': return ['letter', t.text != null ? t.text : (t.letter != null ? t.letter : t.value)];
      case 'parity': return ['parity', t.value];
      case 'text': return ['text', t.text != null ? t.text : t.value];
      case 'word': return ['word', t.word != null ? t.word : (t.animal != null ? t.animal : t.value)];
      case 'glyph': {
        var g = t.text != null ? t.text : t.value;
        return num(g) != null ? ['number', num(g)] : ['letter', g];
      }
    }
    return [t.kind, t.value];
  }
  function words(lang, kind, value) {
    lang = L(lang);
    if (kind && typeof kind === 'object') { var kv = kvOf(kind); kind = kv[0]; value = kv[1]; }
    if (kind === 'blob' || kind === 'flag') kind = 'color';
    if (kind === 'island') kind = 'shape';
    value = rawVal(value);
    var out = [];
    switch (kind) {
      case 'number': case 'flowers': case 'coins': return numberWords(lang, value);
      case 'dots': {
        var dn = num(value);
        out = numberWords(lang, value);
        if (dn != null) addForms(out, [name(lang, 'dots', dn), dn + ' ' + DOT[lang][dn === 1 ? 0 : 1]]);
        return out;
      }
      case 'parity': if (num(value) != null) return numberWords(lang, num(value)); break;
      case 'text': {
        var tx = String(value);
        if (splitOp(tx)) return words(lang, 'sum', tx);
        if (num(tx) != null) return numberWords(lang, num(tx));
        if (isLetter(tx)) return words(lang, 'letter', tx);
        if (animalOf(tx)) return words(lang, 'animal', tx);
        if (tx === 'odd' || tx === 'even') return words(lang, 'parity', tx);
        return addForms(out, [tx]);
      }
      case 'letter': {
        var U = upper(value);
        var base = [U.toLowerCase(), 'letter ' + U.toLowerCase(), 'chữ ' + U.toLowerCase()];
        if (lang === 'vi') {
          base.push(LETTER_VI[U] || U.toLowerCase());
          if (LETTER_VI[U]) base.push('chữ ' + LETTER_VI[U]);
          base = base.concat(LETTER_WORDS_VI[U] || []);
          // no stripped forms: Ă/Â≠A, Đ≠D, Ê≠E, Ô/Ơ≠O, Ư≠U
          base.forEach(function (w) { w = w.toLowerCase(); if (out.indexOf(w) < 0) out.push(w); });
          return out;
        }
        base = base.concat(LETTER_WORDS_EN[U] || []);
        if (LETTER_SPEECH_EN[U]) base.push(LETTER_SPEECH_EN[U]);
        return addForms(out, base);
      }
      case 'sum': case 'diff': {
        var p = splitOp(value);
        if (!p) return addForms(out, [String(value)]);
        return addForms(out, [exprWords(lang, value), p[0] + ' ' + (p[1] === '+' ? (lang === 'vi' ? 'cộng' : 'plus') :
          (lang === 'vi' ? 'trừ' : 'minus')) + ' ' + p[2]]);
      }
      case 'word': {
        var a = animalOf(value) || (findEntry(lang, value) || {}).animal;
        var list = [wordName(lang, value)];
        if (a) list = list.concat([NAMES[lang].animal[a]], WORDS[lang].animal[a] || []);
        return addForms(out, list);
      }
      case 'animal': case 'critter': {
        var an = animalOf(value);
        if (!an) return addForms(out, [String(value)]);
        return addForms(out, [NAMES[lang].animal[an], NAMES[lang].word[an]].concat(WORDS[lang].animal[an] || []));
      }
      case 'shape': case 'form': {
        var sh = shapeOf(value);
        if (!sh) return addForms(out, [String(value)]);
        return addForms(out, [NAMES[lang].shape[sh], NAMES[lang].form[sh]].concat(WORDS[lang].shape[sh] || []));
      }
      case 'stroke': {
        var sk = strokeOf(value);
        if (!sk) return addForms(out, [String(value)]);
        return addForms(out, [NAMES[lang].stroke[sk]].concat(WORDS[lang].stroke[sk] || []));
      }
      case 'color': case 'hue': {
        var c = low(value);
        if (NAMES.en.color[c] == null) return addForms(out, [String(value)]);
        return addForms(out, [NAMES[lang].color[c], NAMES[lang].hue[c]].concat(WORDS[lang].color[c] || []));
      }
      case 'size': {
        var sz = sizeOf(value);
        if (!sz) return addForms(out, [String(value)]);
        return addForms(out, [NAMES[lang].size[sz]].concat(WORDS[lang].size[sz] || []));
      }
    }
    var nm = NAMES[lang][kind] && NAMES[lang][kind][value];
    var extra = WORDS[lang][kind] && WORDS[lang][kind][value];
    var l2 = [];
    if (nm) l2.push(nm);
    if (extra) l2 = l2.concat(extra);
    if (!l2.length) l2.push(String(value));
    return addForms(out, l2);
  }

  // ---------------------------------------------------------------- phrase: a thing named for a sentence
  // thing = {nameKind, nameValue, size?, shape?, animal?} | {kind, value}. EN gets "the" where natural; VI the plain name.
  function thingOf(a, b) {
    if (typeof a === 'string') return { k: a, v: b };
    var t = obj(a);
    if (t.nameKind == null && t.kind != null && !('value' in t)) {
      var kv = kvOf(t);
      return { k: kv[0], v: kv[1], size: t.size, shape: t.shape, animal: t.animal };
    }
    return { k: t.nameKind != null ? t.nameKind : t.kind, v: t.nameValue != null ? t.nameValue : t.value,
      size: t.size, shape: t.shape, animal: t.animal, text: t.text };
  }
  function phraseOf(lang, th) {
    var vi = lang === 'vi', k = th.k, v = th.v, out = '';
    switch (k) {
      case 'color': case 'hue': out = name(lang, 'color', v); break;
      case 'shape': case 'form': {
        var ssz = sizeOf(th.size);
        if (ssz) out = vi ? name(lang, 'shape', v) + ' ' + NAMES.vi.size[ssz] : 'the ' + ssz + ' ' + name(lang, 'shape', v);
        else out = vi ? name(lang, 'shape', v) : 'the ' + name(lang, 'shape', v);
        break;
      }
      case 'stroke': out = vi ? name(lang, 'stroke', v) : 'the ' + name(lang, 'stroke', v); break;
      case 'animal': case 'word': case 'critter':
        out = vi ? name(lang, 'animal', v, { size: th.size }) : 'the ' + name(lang, 'animal', v, { size: th.size }); break;
      case 'size': {
        var a = animalOf(th.animal), sh = shapeOf(th.shape), sz = sizeOf(v);
        if (a) out = vi ? name(lang, 'animal', a, { size: v }) : 'the ' + name(lang, 'animal', a, { size: v });
        else if (sh && sz) out = vi ? NAMES.vi.shape[sh] + ' ' + NAMES.vi.size[sz] : 'the ' + sz + ' ' + NAMES.en.shape[sh];
        else out = vi ? 'cái ' + name(lang, 'size', v) : 'the ' + name(lang, 'size', v) + ' one';
        break;
      }
      case 'letter': {
        var s = String(v == null ? th.text : v);
        var small = s !== s.toUpperCase();
        out = vi ? 'chữ ' + s + (small ? ' thường' : '') : (small ? 'small ' : 'letter ') + s;
        break;
      }
      case 'number': case 'parity':
        if (num(v) != null) out = vi ? 'số ' + numberName(lang, num(v)) : 'number ' + numberName(lang, num(v));
        else out = vi ? 'số ' + name(lang, 'parity', v) : name(lang, 'parity', v);
        break;
      case 'sum': case 'diff': out = exprText(v); break;
      case 'text': case 'glyph': {
        var tx = String(v == null ? th.text : v);
        if (splitOp(tx)) out = exprText(tx);
        else if (num(tx) != null) return phraseOf(lang, { k: 'number', v: num(tx) });
        else if (isLetter(tx)) return phraseOf(lang, { k: 'letter', v: tx });
        else out = tx;
        break;
      }
      default: out = v == null ? '' : String(v).replace(/_/g, ' ');
    }
    return lang === 'en' ? anFix(out) : out;
  }

  // ---------------------------------------------------------------- t()
  var I18N = { langs: LANGS.slice(), child: '' };

  function derive(lang, params, key) {
    var p = {}, k;
    if (params && typeof params === 'object') for (k in params) if (Object.prototype.hasOwnProperty.call(params, k)) p[k] = params[k];
    key = key || '';
    // {hue} = bare colour (vi "đỏ"); {form} = shape as an outline (vi "hình ngôi sao")
    if (!present(p.hue) && present(p.color)) p.hue = name(lang, 'hue', rawVal(p.color));
    if (!present(p.form) && present(p.shape) && shapeOf(rawVal(p.shape))) p.form = name(lang, 'form', rawVal(p.shape));
    // {word} {sound} {call} {trait} from animal
    var an = present(p.animal) ? animalOf(p.animal) : null;
    if (present(p.animal) && !an && typeof p.animal !== 'object') delete p.animal;   // never "the zebra"
    if (an && !present(p.word)) p.word = wordName(lang, an);
    if (present(p.word)) p.word = wordName(lang, p.word);
    if (an && !present(p.sound)) p.sound = SOUNDS[lang][an];
    if (an && !present(p.call) && NAMES[lang].call[an]) p.call = NAMES[lang].call[an];
    if (an && !present(p.trait)) p.trait = NAMES[lang].trait[an];
    // {letter} / {lower}
    if (!present(p.letter) && present(p.text) && isLetter(String(rawVal(p.text)))) p.letter = String(rawVal(p.text));
    if (present(p.letter)) {
      p.letter = String(rawVal(p.letter));
      if (/^(p|p1|talk)\.lower$/.test(key)) { p.lower = p.letter.toLowerCase(); p.letter = p.letter.toUpperCase(); }
      if (!present(p.lower)) p.lower = p.letter.toLowerCase();
    }
    if (present(p.lower)) p.lower = String(rawVal(p.lower));
    // {expr}
    if (!present(p.expr)) {
      var ex = present(p.text) && splitOp(rawVal(p.text)) ? rawVal(p.text) : present(p.sum) ? rawVal(p.sum) :
        present(p.diff) ? rawVal(p.diff) : null;
      if (ex == null && present(p.a) && present(p.b) && present(p.op)) ex = rawVal(p.a) + rawVal(p.op) + rawVal(p.b);
      if (ex != null) p.expr = exprText(ex);
    } else p.expr = exprText(rawVal(p.expr));
    if (present(p.a)) p.a = String(rawVal(p.a));
    if (present(p.b)) p.b = String(rawVal(p.b));
    // {num} from n; {flowers} plural-aware with n ("gold coins" / "đồng vàng")
    var c = present(p.n) ? num(p.n) : null;
    if (!present(p.num) && c != null) p.num = numberName(lang, c);
    if (present(p.n) && typeof p.n === 'object') p.n = c != null ? c : '';
    if (!present(p.flowers) && c != null) p.flowers = flowersName(lang, c);
    // {what} as a bare kind word (content.js: {what:'shape', value:'star', shape:'star'}): name the thing from
    // `value` or from the param named like the kind; colour routes become "the red route", animal routes "the route to the parrot"
    if (typeof p.what === 'string' && WHAT_KIND[p.what]) {
      var wk = WHAT_KIND[p.what], wv = present(p.value) ? rawVal(p.value) : null;
      if (wv == null) for (var wi = 0; wi < wk.from.length && wv == null; wi++) if (present(p[wk.from[wi]])) wv = rawVal(p[wk.from[wi]]);
      if (p.what === 'stroke' && present(p.color) && NAMES.en.color[low(p.color)] != null)
        p.what = lang === 'vi' ? 'đường ' + name(lang, 'color', rawVal(p.color)) : 'the ' + name(lang, 'color', rawVal(p.color)) + ' route';
      else if ((p.what === 'road' || p.what === 'animal') && animalOf(wv))
        p.what = lang === 'vi' ? 'đường đến ' + name(lang, 'animal', wv) : 'the route to the ' + name(lang, 'animal', wv);
      else p.what = wv != null ? { nameKind: wk.kind, nameValue: wv } : null;
    }
    // {got}/{want}/{label}/{what} objects → phrases
    ['got', 'want', 'label', 'what'].forEach(function (q) {
      if (p[q] && typeof p[q] === 'object') p[q] = present(p[q]) || p[q].kind ? phraseOf(lang, thingOf(p[q])) : '';
    });
    return p;
  }

  function resolveParam(lang, key, val) {
    if (!present(val)) return '';
    if (typeof val === 'object') {
      var kd = val.kind != null ? val.kind : val.nameKind;
      return kd ? name(lang, kd, rawVal(val)) : '';
    }
    switch (key) {
      case 'color': case 'shape': case 'form': case 'size': case 'animal': case 'parity': case 'stroke':
        return name(lang, key, val);
      default: return String(val);
    }
  }

  // English "a oval" → "an oval", but never the LETTER A. No regex look-behind (iOS < 16.4).
  function anFix(s) {
    return String(s).replace(/(^|[\s"“(])([Aa]) (?=[aeiou]|8\b|11\b|18\b)/g, function (m, pre, a, off, str) {
      if (/letter\s*$/i.test(str.slice(0, off + pre.length))) return m;
      return pre + a + 'n ';
    }).replace(/(^|[\s"“(])([Aa])n (?=[bcdfghjklmnpqrstvwxyz]|even\b)/g, function (m, pre, a, off, str) {
      // "an even" stays "an even"; only "an" before a consonant word → "a"
      if (/^even\b/.test(str.slice(off + m.length))) return m;
      return pre + a + ' ';
    });
  }

  function fill(lang, str, params, child) {
    if (!child) str = str.replace(/(bé|Bé) \{child\}/g, '$1').replace(/, \{child\}([!?.])/g, '$1');
    var out = str.replace(/\{(\w+)\}/g, function (m, k) {
      if (k === 'child') return child || CHILD_FALLBACK[lang];
      return resolveParam(lang, k, params ? params[k] : null);
    });
    out = out.replace(/\s+([,.!?…])/g, '$1').replace(/\s{2,}/g, ' ').replace(/,\s*([!?.])/g, '$1')
      .replace(/(^|[.!?]\s*)—\s*/g, '$1').replace(/\s—\s*([!?.])/g, '$1').trim();
    if (lang === 'en') out = anFix(out);
    out = out.replace(/([.!?:]\s+)(\p{Ll})/gu, function (m, pre, ch) { return pre + ch.toUpperCase(); });
    return capFirst(out);
  }

  function needsMet(key, params) {
    var need = NEEDS[key];
    if (!need) return true;
    for (var i = 0; i < need.length; i++) if (!present(params ? params[need[i]] : null)) return false;
    return true;
  }
  // p.animals / p1.animals / talk.animals → .sound ("Who says hello?") or .trait ("Who has eight arms?")
  function route(key, params) {
    if (!/^(p|p1|talk)\.animals$/.test(key) || !params || typeof params !== 'object') return key;
    var a = animalOf(params.animal);
    if (!a) return key;
    var clue = low(params.clue);
    return key + ((clue === 'trait' || !NAMES.en.call[a]) ? '.trait' : '.sound');
  }

  I18N.t = function (lang, key, params, rng) {
    lang = L(lang);
    key = String(key == null ? '' : key);
    if (STR[lang][key] == null && /^p1\./.test(key)) key = 'p.' + key.slice(3);
    if (STR[lang][key] == null && STR.en[key] == null && /^p\./.test(key)) key = 'p.any';
    key = route(key, params);
    var p = derive(lang, params, key);
    for (var hop = 0; hop < 6 && !needsMet(key, p) && FALLBACK[key]; hop++) {
      key = FALLBACK[key];
      p = derive(lang, params, key);
    }
    var v = STR[lang][key];
    if (v == null) v = STR.en[key];
    if (v == null) return key;
    var child = p.child != null ? String(p.child).trim() : String(I18N.child || '').trim();
    if (Array.isArray(v)) {
      var withChild = v.filter(function (s) { return s.indexOf('{child}') >= 0; });
      var noChild = v.filter(function (s) { return s.indexOf('{child}') < 0; });
      var pool = v;
      if (!child) { if (noChild.length) pool = noChild; }
      else if (CHILD_PREFERRED[key] && withChild.length) pool = withChild;
      v = pool[Math.min(pool.length - 1, Math.floor(rnd(rng) * pool.length))];
    }
    return fill(lang, v, p, child);
  };

  I18N.name = name;
  I18N.words = words;
  I18N.numberName = numberName;
  I18N.stripMarks = stripMarks;
  I18N.has = function (lang, key) { return STR[L(lang)][key] != null; };
  I18N.keys = function (lang) { return Object.keys(STR[L(lang)]); };
  I18N.raw = function (lang, key) { return STR[L(lang)][key]; };
  I18N.setChild = function (nm) { I18N.child = nm ? String(nm).trim().slice(0, 24) : ''; };
  I18N.wordEntry = function (lang, v) { return findEntry(L(lang), v); };
  I18N.initialOf = function (lang, v) { return initialOf(L(lang), v); };
  I18N.phrase = function (lang, a, b) { return phraseOf(L(lang), thingOf(a, b)); };
  I18N.choiceWords = function (lang, choice) { return words(lang, choice); };   // Talk choice {id, thing} → spoken forms
  I18N.kindValue = kvOf;
  I18N.TOPICS = TOPICS.slice();
  I18N.ANIMALS = ANIMALS.slice();
  I18N.STROKES = STROKES.slice();
  I18N.NAME_KINDS = NAME_KINDS.slice();
  I18N.PROMPTS = PROMPTS;
  I18N.PARAMS = NEEDS;
  I18N.NAME_TABLE = NAMES;
  I18N.SOUNDS = SOUNDS;
  I18N.LETTER_VI = LETTER_VI;
  I18N.WORD_LIST = WORD_LIST;
  I18N.MAX_COUNT = MAX_COUNT;

  // ---------------------------------------------------------------- game lines
  // the thing an event / path is about: {k, v, size, shape, animal}
  function infoOf(ev) {
    ev = obj(ev);
    var lb = obj(ev.label), goal = obj(ev.goal), pr = obj(ev.params);
    var extra = { size: ev.size != null ? ev.size : lb.size, shape: ev.shape != null ? ev.shape : (lb.shape != null ? lb.shape : pr.shape),
      animal: ev.animal != null ? ev.animal : lb.animal };
    function mk(k, v) {
      v = rawVal(v);
      if (v != null && typeof v === 'object') v = null;
      return { k: k, v: v, size: extra.size, shape: extra.shape, animal: extra.animal };
    }
    if (ev.nameKind != null) return mk(ev.nameKind, ev.nameValue);
    if (lb.nameKind != null) return mk(lb.nameKind, lb.nameValue);
    if (lb.kind != null) { var kv = kvOf(lb); if (kv[1] != null) return mk(kv[0], kv[1]); }
    if (goal.kind === 'animal' && goal.animal) return mk('animal', goal.animal);
    var what = ev.what, val = ev.value;
    if (what === 'road' || what === 'animal') return mk('animal', val != null ? val : (goal.animal || pr.animal));
    if (what === 'shape' && val != null) return mk('shape', val);
    if (what === 'number' && val != null) return mk('number', val);
    if (what === 'letter' && val != null) return mk('letter', val);
    if (what === 'stroke' && (ev.color != null || pr.color != null)) return mk('color', ev.color != null ? ev.color : pr.color);
    // the bakery's path spec {kind:'stroke'|'shape'|'glyph'|'road', id|shape|text}
    var path = obj(ev.path || ev.spec);
    if (path.kind === 'shape' && path.shape) return mk('shape', path.shape);
    if (path.kind === 'glyph' && path.text != null) return num(path.text) != null ? mk('number', num(path.text)) : mk('letter', String(path.text));
    if (path.kind === 'road' && (pr.animal || goal.animal)) return mk('animal', pr.animal || goal.animal);
    if (path.kind === 'stroke' && (ev.color != null || pr.color != null)) return mk('color', ev.color != null ? ev.color : pr.color);
    if (ev.color != null) return mk('color', ev.color);
    return mk(null, null);
  }
  function topicLine(lang, prefix, info, ev, rng) {
    // the lines that depend on the chapter topic (initial / oddeven / add / sub)
    var topic = ev.topic, n = num(info.v), pr = obj(ev.params);
    if (topic === 'oddeven' && n != null) return I18N.t(lang, prefix + '.parity', { n: n, parity: n % 2 ? 'odd' : 'even' }, rng);
    if ((topic === 'add' || topic === 'sub') && n != null) {
      var a = num(pr.a), b = num(pr.b);
      if (a != null && b != null) return I18N.t(lang, prefix + '.sum', { expr: a + (topic === 'add' ? '+' : '−') + b, ans: numberName(lang, n) }, rng);
    }
    if (topic === 'initial' && info.k === 'letter' && info.v != null) {
      var w = pr.word != null ? pr.word : pr.animal;
      if (w != null && wordName(lang, w)) return I18N.t(lang, prefix + '.initial', { letter: String(info.v), word: wordName(lang, w) }, rng);
    }
    return null;
  }
  // the goal of the current step, named (for "Let's find …"), never for maths / initial / odd-even (no answer giving)
  function wantLine(lang, ev, rng) {
    var topic = ev.topic, pr = obj(ev.params), w = ev.want ? thingOf(ev.want) : null;
    if (/^(add|sub|initial|oddeven)$/.test(topic || '')) return '';
    if (w && w.k === 'color' && w.v != null) return I18N.t(lang, 'name.look.color', { color: w.v }, rng);
    if (w && w.k && w.v != null) { if (w.k === 'size' && !w.shape) w.shape = pr.shape; return I18N.t(lang, 'name.look', { want: phraseOf(lang, w) }, rng); }
    if (topic === 'colors' && pr.color != null) return I18N.t(lang, 'name.look.color', { color: pr.color }, rng);
    var th = null;
    if (topic === 'shapes' && pr.shape != null) th = { k: 'shape', v: pr.shape };
    else if (topic === 'size' && pr.size != null) th = { k: 'size', v: pr.size, shape: pr.shape };
    else if (topic === 'count' && pr.n != null) th = { k: 'number', v: pr.n };
    else if ((topic === 'letters' || topic === 'lower') && pr.letter != null) th = { k: 'letter', v: topic === 'lower' ? String(pr.letter).toLowerCase() : pr.letter };
    else if (topic === 'animals' && animalOf(pr.animal)) th = { k: 'animal', v: animalOf(pr.animal) };
    return th ? I18N.t(lang, 'name.look', { want: phraseOf(lang, th) }, rng) : '';
  }

  // `nameTap {id, right, nameKind, nameValue, what, color}` (+ topic, params from main) → "That's the blue path!"
  // + right: "Slide along the dashes!" · not right: "Let's find the red route!" (maths / initial / parity: just the name)
  I18N.sayNameTap = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var info = infoOf(ev), line;
    if (info.k === 'color' && info.v != null) line = I18N.t(lang, 'name.tap.color', { color: info.v }, rng);
    else if ((info.k === 'animal' || info.k === 'critter') && animalOf(info.v)) line = I18N.t(lang, 'name.tap.animal', { animal: animalOf(info.v) }, rng);
    else if (info.k && info.v != null) {
      var th = { k: info.k, v: info.v, size: info.size, shape: info.shape, animal: info.animal };
      if (info.k === 'size' && !th.shape) th.shape = obj(ev.params).shape;
      line = I18N.t(lang, 'name.tap', { label: phraseOf(lang, th) }, rng);
    } else line = '';
    var tail = ev.right ? I18N.t(lang, 'trace.go', null, rng) : (line ? wantLine(lang, ev, rng) : I18N.t(lang, 'offTap', null, rng));
    return (line + ' ' + tail).trim();
  };
  I18N.sayPick = I18N.sayNameTap;   // bakery name, same line

  // `traceDone` — ev = the path / event (+ topic, params): {what, value, color, nameKind?, nameValue?, label?, goal?}
  // "A red path! The water is there!", "A triangle! Beautiful!", "A beautiful three!", animals: the critter line
  I18N.sayTraceDone = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var pr = obj(ev.params), info = infoOf(ev);
    var sz = sizeOf(info.k === 'size' ? info.v : (info.size || (ev.topic === 'size' ? pr.size : null)));
    if (sz) {
      var sh = shapeOf(info.k === 'shape' ? info.v : (info.shape || pr.shape));
      return I18N.t(lang, 'trace.done.size', { size: sz, label: phraseOf(lang, { k: 'size', v: sz, shape: sh }) }, rng);
    }
    switch (info.k) {
      case 'color': return I18N.t(lang, 'trace.done.color', { color: info.v }, rng);
      case 'shape': case 'form': return I18N.t(lang, 'trace.done.shape', { shape: info.v }, rng);
      case 'animal': case 'critter': case 'word':
        if (animalOf(info.v)) return I18N.sayCritter(lang, { animal: info.v }, rng);
        break;
      case 'number': case 'letter': case 'text': case 'glyph': case 'parity': {
        if (info.v == null) break;
        var g = num(info.v) != null ? { k: 'number', v: num(info.v) } : { k: 'letter', v: String(info.v) };
        var tl = topicLine(lang, 'trace.done', g, ev, rng);
        if (tl) return tl;
        if (g.k === 'number') return I18N.t(lang, 'trace.done.number', { n: g.v }, rng);
        return I18N.t(lang, 'trace.done.letter', { label: phraseOf(lang, g) }, rng);
      }
    }
    return I18N.t(lang, 'trace.done.any', null, rng);
  };

  // `wrong {got:{nameKind,nameValue}, want:{…}}` (+ topic, params) → names the path traced, then the goal.
  // Maths never names the right answer; parity says what the traced number is; initial says the word again.
  I18N.sayWrong = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var got = thingOf(ev.got), want = thingOf(ev.want), topic = ev.topic, pr = obj(ev.params);
    if (got.k === 'color' || want.k === 'color' || ev.kind === 'color') {
      return I18N.t(lang, 'wrong.color', { got: got.v != null ? { kind: 'color', value: got.v } : null,
        want: want.v != null ? { kind: 'color', value: want.v } : null }, rng);
    }
    var gotTx = got.v != null ? got.v : got.text, gn = num(gotTx);
    if (topic === 'add' || topic === 'sub' || want.k === 'sum' || want.k === 'diff' || (want.k === 'text' && splitOp(want.v))) {
      return I18N.t(lang, 'wrong.math', { got: gotTx != null ? (gn != null ? phraseOf(lang, { k: 'number', v: gn }) : phraseOf(lang, got)) : null }, rng);
    }
    if ((topic === 'oddeven' || want.k === 'parity') && gn != null)
      return I18N.t(lang, 'wrong.parity', { n: gn, parity: gn % 2 ? 'odd' : 'even' }, rng);
    if (topic === 'initial' && got.k && got.v != null) {
      var w = pr.word != null ? pr.word : pr.animal != null ? pr.animal : (want.k === 'animal' || want.k === 'word' ? want.v : null);
      if (w != null && wordName(lang, w)) return I18N.t(lang, 'wrong.initial', { got: phraseOf(lang, got), word: wordName(lang, w) }, rng);
    }
    if (got.k && got.v != null && want.k && want.v != null) {
      if (got.k === want.k && String(got.v) === String(want.v) && !(got.size || want.size)) return I18N.t(lang, 'wrong.any', null, rng);
      if (got.k === 'size' && !got.shape) got.shape = pr.shape;
      if (want.k === 'size' && !want.shape) want.shape = pr.shape;
      if (got.k === 'animal' && animalOf(got.v) && !got.size)
        return I18N.t(lang, 'wrong.animal', { got: phraseOf(lang, got), want: phraseOf(lang, want), sound: SOUNDS[lang][animalOf(got.v)] }, rng);
      return I18N.t(lang, 'wrong.path', { got: phraseOf(lang, got), want: phraseOf(lang, want) }, rng);
    }
    return I18N.t(lang, 'wrong.any', null, rng);
  };

  // `critter {animal}` → "Hello! Hello! The parrot jumps for joy!" (also what sayTraceDone says for an animal route)
  I18N.sayCritter = function (lang, ev, rng) {
    lang = L(lang);
    var a = animalOf(ev && typeof ev === 'object' ? (ev.animal != null ? ev.animal : ev) : ev);
    if (a) return I18N.t(lang, 'critter.' + a, null, rng);
    return I18N.t(lang, 'critter.any.0', null, rng);
  };
  I18N.sayHome = I18N.sayCritter;   // bakery name
  // `countDone {n}` → "Three gold coins!"
  I18N.sayCountDone = function (lang, ev, rng) {
    ev = obj(ev);
    var n = num(ev.n != null ? ev.n : ev.count);
    return I18N.t(lang, 'countDone', n != null ? { n: n } : null, rng);
  };
  I18N.sound = function (lang, animal) { var a = animalOf(animal); return a ? SOUNDS[L(lang)][a] : ''; };
  I18N.call = function (lang, animal) { var a = animalOf(animal); return a && NAMES[L(lang)].call[a] ? NAMES[L(lang)].call[a] : ''; };
  I18N.trait = function (lang, animal) { var a = animalOf(animal); return a ? NAMES[L(lang)].trait[a] : ''; };

  // Counting aloud: i → "One!" … "Twenty!" (beyond: the digits)
  I18N.sayCount = function (lang, i) {
    lang = L(lang);
    var c = num(i);
    if (c == null) return I18N.t(lang, 'praise');
    if (STR[lang]['count.' + c]) return STR[lang]['count.' + c];
    return capFirst(numberName(lang, c)) + '!';
  };

  I18N.talkWrong = function (lang, kind, value) {
    lang = L(lang);
    if (kind && typeof kind === 'object') { var kv = kvOf(kind); kind = kv[0]; value = kv[1]; }
    if (kind === 'blob' || kind === 'flag') kind = 'color';
    if (kind === 'island') kind = 'shape';
    if (value == null || value === '') return I18N.t(lang, 'talk.wrong.any');
    var ans = { answer: { kind: kind, value: value } };
    if (kind === 'animal' || kind === 'critter') return animalOf(value) ? I18N.t(lang, 'talk.wrong.animal', { answer: { kind: 'animal', value: value } }) : I18N.t(lang, 'talk.wrong', { answer: String(value) });
    if (kind === 'shape' || kind === 'stroke') return I18N.t(lang, lang === 'en' ? 'talk.wrong.a' : 'talk.wrong', ans);
    if (kind === 'size') return I18N.t(lang, 'talk.wrong.size', ans);
    if (kind === 'letter') {
      var lv = String(value);
      return I18N.t(lang, lv !== lv.toUpperCase() ? 'talk.wrong.small' : 'talk.wrong.letter', { letter: lv });
    }
    if (kind === 'number' || kind === 'dots' || kind === 'flowers' || kind === 'coins' || (kind === 'parity' && num(value) != null))
      return I18N.t(lang, 'talk.wrong.number', { answer: { kind: 'number', value: value } });
    if (kind === 'parity' && lang === 'vi') return I18N.t(lang, 'talk.wrong.number', ans);
    return I18N.t(lang, 'talk.wrong', ans);
  };

  // Text → TTS-friendly text (Voice.say calls this). Display text stays untouched.
  var VI_UP = 'A-ZĂÂĐÊÔƠƯ', VI_LO = 'a-zăâđêôơư';
  var RE_VI_LETTER = new RegExp('(chữ|Chữ) ([' + VI_UP + VI_LO + '])(?![\\p{L}\\p{N}])', 'gu');
  // shouted words in the bubble ("SPLASH!", "TÕM!") are read as words, not spelled out
  var RE_SHOUT = /(^|[^\p{L}])(\p{Lu})(\p{Lu}{2,})(?!\p{L})/gu;
  I18N.speech = function (lang, text) {
    lang = L(lang);
    var s = String(text == null ? '' : text);
    s = s.replace(/[…]/g, '.').replace(/[›»«]/g, ',').replace(/\s+—\s+/g, ', ');
    s = s.replace(RE_SHOUT, function (m, pre, a, rest) { return a + rest === 'ABC' ? m : pre + a + rest.toLowerCase(); });
    if (lang === 'en') {
      s = s.replace(/\b(letter|Letter|big|Big|small|Small) ([A-Za-z])(?![A-Za-z’'])/g, function (m, w, ch) {
        return w + ' ' + (LETTER_SPEECH_EN[ch.toUpperCase()] || ch);
      });
      s = s.replace(/(^|[\s!?.,])([A-Z]) (is for|for)\b/g, function (m, pre, ch, f) { return pre + LETTER_SPEECH_EN[ch] + ' ' + f; });
      s = s.replace(/\bstarts with ([A-Z])\b/g, function (m, ch) { return 'starts with ' + LETTER_SPEECH_EN[ch]; });
      s = s.replace(/\bYou traced ([A-Z])!/g, function (m, ch) { return 'You traced ' + LETTER_SPEECH_EN[ch] + '!'; });
      s = s.replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2').replace(/(\d)\s*[−\-]\s*(\d)/g, '$1 minus $2')
        .replace(/\s=\s/g, ' equals ');
    } else {
      s = s.replace(RE_VI_LETTER, function (m, w, ch) { return w + ' ' + (LETTER_VI[ch.toUpperCase()] || ch.toLowerCase()); });
      s = s.replace(/(\d)\s*\+\s*(\d)/g, '$1 cộng $2').replace(/(\d)\s*[−\-]\s*(\d)/g, '$1 trừ $2')
        .replace(/\s=\s/g, ' bằng ');
      // "Bon" (the little dragon) reads fine in a Vietnamese voice ("bon"); kept as one hook in case a voice clips it
      s = s.replace(/\bBon\b/g, 'Bon');
      // hyphens make some voices pause or say "gạch ngang"
      s = s.replace(/(\p{L})-(?=\p{L})/gu, '$1 ');
    }
    return s.replace(/\s{2,}/g, ' ').trim();
  };

  DT.I18N = I18N;
})(window.DT = window.DT || {});
