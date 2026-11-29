/* Kiki Paints the City — KC.I18N (English + Vietnamese). Kiki (vi lines "Kiki", titles "Koala Kiki"; Vietnamese TTS says
 * "Ki Ki") is a cheerful little grey koala painter on a busy city sidewalk: her brush is already loaded with a colour, the
 * child finds the part with the matching paint dot (matchDot) and taps it; a paint blob flies, splats, the colour fills
 * the part, and the finished picture comes alive (drive / hop / fly / float / glow).
 *
 *   KC.I18N.t(lang, key, params, rng?)          → string (variants picked with rng.next()/rng()/Math.random)
 *   KC.I18N.name(lang, kind, value, opts?)      → display + spoken name. kinds: color (vi "màu đỏ"), hue (bare colour,
 *                                                 vi "đỏ"; or name(lang,'color',v,{bare:true})), shape, size, animal
 *                                                 (opts {size}: "big cat" / "con mèo to"), word (animal without classifier),
 *                                                 part (opts {template}: vi "nóc xe" on vehicles), spot (opts {n}: EN plural),
 *                                                 clue ("Who says meow?"), number, dots, letter, text, sum, diff, parity
 *   KC.I18N.words(lang, kind, value)            → accepted spoken forms (lower-case, + no-diacritic forms, digits)
 *   KC.I18N.phrase(lang, thing)                 → a thing named for a sentence: "the circle", "the big cat", "letter D",
 *                                                 "small b", "number five", "2 + 3", "yellow" / "hình tròn", "con mèo to",
 *                                                 "chữ D", "chữ b thường", "số năm", "màu vàng".  thing = {nameKind, nameValue,
 *                                                 size?} | {kind, value} (also phrase(lang, kind, value))
 *   KC.I18N.sayPick(lang, ev, rng?)             → `pick {color}`: "Blue!" / "Màu xanh dương!"
 *   KC.I18N.sayPaint(lang, ev, rng?)            → `paint`: "Red roof — beautiful!", "The cat! Hooray!", count → "Three!"
 *   KC.I18N.sayWrong(lang, ev, rng?)            → `wrong`: dot "That’s a yellow dot. Let’s find the blue dot!", colour,
 *                                                 part "That’s the circle. Where is the triangle?" (maths never gives the
 *                                                 answer away)
 *   KC.I18N.sayNeedPaint(lang, ev) / sayNotThis(lang, ev) / sayAlive(lang, kind)
 *   KC.I18N.sayCount(lang, i)                   → "One!" … "Twenty!"
 *   KC.I18N.talkWrong(lang, kind, value)        → gentle "It is X! Good try!" for a missed Talk-time answer
 *   KC.I18N.speech(lang, text)                  → text tuned for TTS (letter names, + − =, vi "Kiki" → "Ki Ki")
 *   KC.I18N.setChild(name)  has(lang, key)  keys(lang)  raw(lang, key)  langs  PARAMS  TOPICS  CITY_ANIMALS  PART_NAMES
 *
 * Params: values may be RAW ({color:'red'}, {animal:'cat'}, {part:'roof'}, {spot:'balloon', n:3}) — keys named like a
 * name kind are named automatically; an object {kind, value} or {nameKind, nameValue} is replaced by its name / phrase.
 * Derived params: {hue} (bare colour) from color, {word} and {clue} from animal, {lower} from letter, {expr} from a,b /
 * text, {num} (number word) from n, {spot} plural-aware with n.
 * Keys with required params (PARAMS) fall back to a generic key when a param is missing (never "the !" on screen).
 * Optional params ({color} in p.shapes / p.animals / p.count …) simply vanish when missing.
 * {child}: if the child's name is empty, variants containing {child} are skipped.
 */
(function (KC) {
  'use strict';

  var LANGS = ['en', 'vi'];
  var CITY_ANIMALS = ['cat', 'dog', 'bird', 'duck', 'mouse', 'rabbit', 'squirrel', 'frog'];
  var SPOTS = ['balloon', 'flower', 'apple', 'bun'];

  // ---------------------------------------------------------------- part names (every KC.PART_NAMES value)
  // [en, vi] — EN without "the" (lines add it), VI the natural kid word with its classifier where it helps
  // ("cái thang", "mấy cái nơ", "bánh xe"); VI lines never add "màu" in front of {color}.
  var PARTS = {
    lamp_post: ['lamp post', 'cột đèn'], sign_rail: ['signs', 'bảng hiệu'], bus_stop: ['bus stop', 'trạm xe buýt'],
    apple_tree: ['apple tree', 'cây táo'], bakery_case: ['bakery case', 'tủ bánh'], balloon_cart: ['balloon cart', 'xe bóng bay'],
    flower_boxes: ['flower boxes', 'chậu hoa'], facade: ['building', 'tòa nhà'],
    // the city templates (DESIGN §4.2)
    body: ['body', 'thân xe'], roof: ['roof', 'mái nhà'], wheels: ['wheels', 'bánh xe'], wheel: ['wheel', 'bánh xe'],
    door: ['door', 'cánh cửa'], doors: ['doors', 'mấy cánh cửa'], window: ['window', 'ô cửa sổ'], windows: ['windows', 'cửa sổ'],
    wall: ['wall', 'bức tường'], walls: ['walls', 'mấy bức tường'], awning: ['awning', 'mái che'], ladder: ['ladder', 'cái thang'],
    cab: ['cab', 'buồng lái'], cabin: ['cabin', 'khoang xe'], umbrella: ['umbrella', 'cái ô'], cart: ['cart', 'thùng xe'],
    balloon: ['balloon', 'quả bóng bay'], balloons: ['balloons', 'mấy quả bóng bay'], basket: ['basket', 'cái giỏ'],
    kite: ['kite', 'con diều'], tail: ['tail', 'cái đuôi'], bows: ['bows', 'mấy cái nơ'], bow: ['bow', 'cái nơ'],
    trunk: ['trunk', 'thân cây'], leaves: ['leaves', 'tán lá'], leaf: ['leaf', 'chiếc lá'], seat: ['seat', 'yên xe'],
    chimney: ['chimney', 'ống khói'], sign: ['sign', 'tấm bảng'], signs: ['signs', 'mấy tấm bảng'], lamp: ['lamp', 'cái đèn'],
    lamps: ['lamps', 'mấy cái đèn'], light: ['light', 'ngọn đèn'], lights: ['lights', 'mấy ngọn đèn'],
    headlights: ['headlights', 'đèn xe'], flag: ['flag', 'lá cờ'], flags: ['flags', 'mấy lá cờ'], boat: ['boat', 'con thuyền'],
    sail: ['sail', 'cánh buồm'],
    // similar city things an artist may use
    bumper: ['bumper', 'cái cản xe'], stripe: ['stripe', 'cái sọc'], stripes: ['stripes', 'mấy cái sọc'],
    handle: ['handle', 'tay cầm'], handlebars: ['handlebars', 'tay lái'], pole: ['pole', 'cái cột'],
    lamppost: ['lamp post', 'cột đèn'], post: ['post', 'cái cột'], bell: ['bell', 'cái chuông'], clock: ['clock', 'cái đồng hồ'],
    tower: ['tower', 'cái tháp'], steps: ['steps', 'bậc thềm'], fence: ['fence', 'hàng rào'], bench: ['bench', 'cái ghế dài'],
    gate: ['gate', 'cái cổng'], pot: ['pot', 'chậu hoa'], flower: ['flower', 'bông hoa'], flowers: ['flowers', 'mấy bông hoa'],
    petals: ['petals', 'cánh hoa'], string: ['string', 'sợi dây'], ribbon: ['ribbon', 'dải ruy băng'], top: ['top', 'phần trên'],
    bottom: ['bottom', 'phần dưới'], base: ['base', 'chân đế'], frame: ['frame', 'cái khung'], hat: ['hat', 'cái mũ'],
    cap: ['cap', 'cái mũ'], helmet: ['helmet', 'mũ bảo hiểm'], boots: ['boots', 'đôi ủng'], box: ['box', 'cái hộp'],
    crate: ['crate', 'cái thùng'], cone: ['cone', 'ốc quế'], scoop: ['ice cream', 'viên kem'], icecream: ['ice cream', 'cây kem'],
    canopy: ['canopy', 'mái che'], lantern: ['lantern', 'cái đèn lồng'], lanterns: ['lanterns', 'mấy cái đèn lồng'],
    banner: ['banner', 'băng rôn'], arch: ['arch', 'mái vòm'], dome: ['dome', 'mái vòm'], bridge: ['bridge', 'cây cầu'],
    mirror: ['mirror', 'gương xe'], engine: ['engine', 'đầu xe'], front: ['front', 'đầu xe'], hose: ['hose', 'vòi nước'],
    siren: ['siren', 'đèn báo'], tank: ['tank', 'bồn nước'], cup: ['cup', 'cái cốc'], cake: ['cake', 'cái bánh kem'],
    bun: ['bun', 'cái bánh'], bread: ['bread', 'ổ bánh mì'], apple: ['apple', 'quả táo'], apples: ['apples', 'mấy quả táo'],
    sun: ['sun', 'ông mặt trời'], cloud: ['cloud', 'đám mây'], clouds: ['clouds', 'mấy đám mây'], moon: ['moon', 'ông trăng'],
    star: ['star', 'ngôi sao'], heart: ['heart', 'trái tim'], bush: ['bush', 'bụi cây'], grass: ['grass', 'bãi cỏ'],
    tree: ['tree', 'cái cây'], path: ['path', 'con đường'], road: ['road', 'con đường'], house: ['house', 'ngôi nhà'],
    shop: ['shop', 'cửa hàng'], building: ['building', 'tòa nhà'], balcony: ['balcony', 'ban công'],
    shutters: ['shutters', 'cánh cửa chớp'], mailbox: ['mailbox', 'hộp thư'], hydrant: ['hydrant', 'trụ nước'],
    bin: ['bin', 'thùng rác'], ears: ['ears', 'đôi tai'], head: ['head', 'cái đầu'], belly: ['belly', 'cái bụng'],
    wings: ['wings', 'đôi cánh'], scarf: ['scarf', 'cái khăn'], bag: ['bag', 'cái túi'], kiosk: ['kiosk', 'quầy hàng'],
    stall: ['stall', 'quầy hàng'], counter: ['counter', 'quầy'], chair: ['chair', 'cái ghế'], table: ['table', 'cái bàn'],
    rails: ['rails', 'đường ray'], spots: ['spots', 'mấy cái chấm'], hood: ['hood', 'nắp xe'], gondola: ['basket', 'cái giỏ']
  };
  // Vietnamese words that depend on the picture: a bus has a "nóc xe", a house a "mái nhà" (name(…, {template}))
  var VEHICLE_RE = /bus|taxi|car|truck|tram|van|scooter|moto|bike|cart|ambulance|police/;
  var VI_VEHICLE = { roof: 'nóc xe', door: 'cửa xe', doors: 'mấy cửa xe', windows: 'cửa sổ xe', window: 'ô cửa sổ xe',
    lights: 'đèn xe', light: 'đèn xe', lamp: 'đèn xe' };
  var BUILDING_RE = /house|shop|building|apartment|tower|bakery|cafe|store|school|station|home/;
  var VI_BUILDING = { body: 'tòa nhà', front: 'mặt tiền' };

  // ---------------------------------------------------------------- names
  var NAMES = { en: {}, vi: {} };
  NAMES.en.color = { red: 'red', blue: 'blue', yellow: 'yellow', green: 'green', orange: 'orange', purple: 'purple', pink: 'pink' };
  NAMES.vi.color = { red: 'màu đỏ', blue: 'màu xanh dương', yellow: 'màu vàng', green: 'màu xanh lá', orange: 'màu cam',
    purple: 'màu tím', pink: 'màu hồng' };
  NAMES.en.hue = NAMES.en.color;
  NAMES.vi.hue = { red: 'đỏ', blue: 'xanh dương', yellow: 'vàng', green: 'xanh lá', orange: 'cam', purple: 'tím', pink: 'hồng' };
  NAMES.en.shape = { circle: 'circle', square: 'square', triangle: 'triangle', star: 'star', heart: 'heart', rect: 'rectangle',
    rectangle: 'rectangle', diamond: 'diamond', oval: 'oval' };
  NAMES.vi.shape = { circle: 'hình tròn', square: 'hình vuông', triangle: 'hình tam giác', star: 'hình ngôi sao',
    heart: 'hình trái tim', rect: 'hình chữ nhật', rectangle: 'hình chữ nhật', diamond: 'hình thoi', oval: 'hình bầu dục' };
  NAMES.en.size = { big: 'big', small: 'small' };
  NAMES.vi.size = { big: 'to', small: 'nhỏ' };
  NAMES.en.animal = { cat: 'cat', dog: 'dog', bird: 'bird', duck: 'duck', mouse: 'mouse', rabbit: 'rabbit',
    squirrel: 'squirrel', frog: 'frog' };
  NAMES.vi.animal = { cat: 'con mèo', dog: 'con chó', bird: 'con chim', duck: 'con vịt', mouse: 'con chuột', rabbit: 'con thỏ',
    squirrel: 'con sóc', frog: 'con ếch' };
  NAMES.en.word = NAMES.en.animal;
  NAMES.vi.word = { cat: 'mèo', dog: 'chó', bird: 'chim', duck: 'vịt', mouse: 'chuột', rabbit: 'thỏ', squirrel: 'sóc', frog: 'ếch' };
  NAMES.en.part = {}; NAMES.vi.part = {};
  Object.keys(PARTS).forEach(function (k) { NAMES.en.part[k] = PARTS[k][0]; NAMES.vi.part[k] = PARTS[k][1]; });
  NAMES.en.spot = { balloon: 'balloon', flower: 'flower', apple: 'apple', bun: 'bun' };
  NAMES.vi.spot = { balloon: 'quả bóng bay', flower: 'bông hoa', apple: 'quả táo', bun: 'cái bánh' };
  NAMES.en.parity = { odd: 'odd', even: 'even' };
  NAMES.vi.parity = { odd: 'lẻ', even: 'chẵn' };
  var SPOT_PLURAL = { balloon: 'balloons', flower: 'flowers', apple: 'apples', bun: 'buns' };
  var GENERIC_SPOT = { en: ['spot', 'spots'], vi: ['chấm tròn', 'chấm tròn'] };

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
  // recognizer homophones ("sea" is how a recognizer writes the letter C — not a word Kiki says)
  var LETTER_WORDS_EN = { A: ['ay', 'eh', 'hey'], B: ['bee', 'be'], C: ['see', 'sea', 'si'], D: ['dee'], E: ['ee'],
    F: ['ef', 'eff'], G: ['gee', 'jee'], H: ['aitch', 'age', 'h'], I: ['eye', 'aye'], J: ['jay'], K: ['kay'],
    L: ['el', 'ell', 'elle'], M: ['em'], N: ['en'], O: ['oh', 'owe'], P: ['pee', 'pea'], Q: ['cue', 'queue'],
    R: ['are', 'ar'], S: ['ess'], T: ['tee', 'tea'], U: ['you'], V: ['vee'], W: ['double you', 'double u'],
    X: ['ex'], Y: ['why'], Z: ['zee', 'zed'] };
  // Vietnamese letters, phonics names as taught in kindergarten / grade 1 ("âm"), used for speech.
  var LETTER_VI = { 'A': 'a', 'Ă': 'á', 'Â': 'ớ', 'B': 'bờ', 'C': 'cờ', 'D': 'dờ', 'Đ': 'đờ', 'E': 'e', 'Ê': 'ê',
    'G': 'gờ', 'H': 'hờ', 'I': 'i', 'K': 'ca', 'L': 'lờ', 'M': 'mờ', 'N': 'nờ', 'O': 'o', 'Ô': 'ô', 'Ơ': 'ơ', 'P': 'pờ',
    'Q': 'quờ', 'R': 'rờ', 'S': 'sờ', 'T': 'tờ', 'U': 'u', 'Ư': 'ư', 'V': 'vờ', 'X': 'xờ', 'Y': 'i dài',
    'F': 'ép', 'J': 'gi', 'W': 'vê kép', 'Z': 'dét' };
  var LETTER_WORDS_VI = { 'A': ['a'], 'Ă': ['á', 'ắ'], 'Â': ['ớ', 'â'], 'B': ['bê', 'bơ', 'bở'], 'C': ['xê', 'cơ', 'cở'],
    'D': ['dê', 'dơ'], 'Đ': ['đê', 'đơ'], 'E': ['e', 'é'], 'Ê': ['ê'], 'G': ['giê', 'gơ', 'gở'], 'H': ['hát', 'hắt', 'hơ'],
    'I': ['i', 'i ngắn'], 'K': ['ca', 'ka'], 'L': ['e lờ', 'lơ'], 'M': ['em mờ', 'mơ'], 'N': ['en nờ', 'nơ'], 'O': ['o'],
    'Ô': ['ô'], 'Ơ': ['ơ'], 'P': ['pê', 'pơ'], 'Q': ['quy', 'cu', 'quơ'], 'R': ['e rờ', 'rơ'], 'S': ['ét xì', 'sơ'],
    'T': ['tê', 'tơ'], 'U': ['u'], 'Ư': ['ư'], 'V': ['vê', 'vơ'], 'X': ['ích xì', 'xơ'], 'Y': ['i dài', 'i cờ rét'],
    'F': ['ép'], 'J': ['gi'], 'W': ['vê kép'], 'Z': ['dét'] };

  // extra accepted spoken forms per kind/value (names are always accepted automatically).
  // No form is shared by two values of the same kind. A child may answer an animal Talk question with its sound
  // ("Who says meow?" → "meow!"), so the sounds are accepted too.
  var WORDS = {
    en: {
      color: { red: ['red', 'read', 'reds'], blue: ['blue', 'blew', 'blues'], yellow: ['yellow', 'yello'],
        green: ['green', 'greens'], orange: ['orange', 'oranges'], purple: ['purple', 'violet', 'pupple'],
        pink: ['pink', 'pinks', 'pinky'] },
      shape: { circle: ['circle', 'round', 'ring', 'circles'], square: ['square', 'squares'],
        triangle: ['triangle', 'try angle', 'triangles'], star: ['star', 'stars'], heart: ['heart', 'hearts', 'hart', 'love'],
        rect: ['rectangle', 'rectangles', 'long box'], rectangle: ['rectangle', 'rectangles'], oval: ['oval', 'egg', 'ovals'],
        diamond: ['diamond', 'kite', 'diamonds'] },
      size: { big: ['big', 'large', 'huge', 'bigger', 'giant'], small: ['small', 'little', 'tiny', 'smaller', 'baby'] },
      animal: { cat: ['cat', 'cats', 'kitty', 'kitten', 'pussycat', 'meow'], dog: ['dog', 'dogs', 'doggy', 'doggie', 'puppy', 'woof'],
        bird: ['bird', 'birds', 'birdie', 'sparrow', 'tweet'], duck: ['duck', 'ducks', 'ducky', 'duckling', 'quack'],
        mouse: ['mouse', 'mice', 'mousey', 'squeak'], rabbit: ['rabbit', 'rabbits', 'bunny', 'bunnies', 'hare'],
        squirrel: ['squirrel', 'squirrels', 'squirl', 'squirrely'], frog: ['frog', 'frogs', 'froggy', 'toad', 'ribbit'] },
      spot: { balloon: ['balloon', 'balloons'], flower: ['flower', 'flowers'], apple: ['apple', 'apples'],
        bun: ['bun', 'buns', 'bread roll', 'roll'] },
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
      size: { big: ['to', 'lớn', 'bự', 'to lắm', 'to hơn'], small: ['nhỏ', 'bé', 'nhỏ xíu', 'nhỏ hơn', 'tí hon'] },
      animal: { cat: ['con mèo', 'mèo', 'mèo con', 'meo meo', 'con miu'], dog: ['con chó', 'chó', 'con cún', 'cún', 'chó con', 'gâu gâu'],
        bird: ['con chim', 'chim', 'chim sẻ', 'chíp chíp'], duck: ['con vịt', 'vịt', 'vịt con', 'cạp cạp'],
        mouse: ['con chuột', 'chuột', 'chít chít'], rabbit: ['con thỏ', 'thỏ', 'thỏ con', 'thỏ trắng'],
        squirrel: ['con sóc', 'sóc', 'sóc con'], frog: ['con ếch', 'ếch', 'ộp ộp', 'con nhái'] },
      // no bare "bóng" / "bông": both become "bong" without diacritics
      spot: { balloon: ['quả bóng', 'bóng bay', 'quả bóng bay', 'trái bóng'], flower: ['bông hoa', 'hoa', 'đóa hoa'],
        apple: ['quả táo', 'táo', 'trái táo'], bun: ['cái bánh', 'bánh', 'bánh mì', 'bánh bao'] },
      parity: { odd: ['lẻ', 'số lẻ', 'lẽ', 'lẹ'], even: ['chẵn', 'số chẵn', 'chặn', 'chắn'] }
    }
  };

  // Default KC.WORDS for the 'initial' topic (the city animals are the pictures). content.js may replace it
  // ({en:[{word, initial, animal}], vi:[…]}). vi words are the animal names WITHOUT the classifier "con"; the vi initial is
  // the Vietnamese letter (ếch → Ê), tone marks dropped.
  var WORD_LIST = {
    en: [['cat', 'cat', 'C'], ['dog', 'dog', 'D'], ['bird', 'bird', 'B'], ['duck', 'duck', 'D'], ['mouse', 'mouse', 'M'],
      ['rabbit', 'rabbit', 'R'], ['squirrel', 'squirrel', 'S'], ['frog', 'frog', 'F']],
    vi: [['mèo', 'cat', 'M'], ['chó', 'dog', 'C'], ['chim', 'bird', 'C'], ['vịt', 'duck', 'V'], ['chuột', 'mouse', 'C'],
      ['thỏ', 'rabbit', 'T'], ['sóc', 'squirrel', 'S'], ['ếch', 'frog', 'Ê']]
  };
  function defaultEntries(lang) {
    return WORD_LIST[lang].map(function (w) { return { id: w[1], word: w[0], animal: w[1], initial: w[2] }; });
  }
  if (!KC.WORDS) {
    KC.WORDS = {};
    LANGS.forEach(function (l) { KC.WORDS[l] = defaultEntries(l); });
  }

  // ---------------------------------------------------------------- strings
  var TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
  var NAME_KINDS = ['color', 'hue', 'shape', 'size', 'animal', 'word', 'part', 'spot', 'clue', 'number', 'dots', 'letter',
    'text', 'sum', 'diff', 'parity'];
  // prompt keys content.js asks with (DESIGN §5.1) and their REQUIRED params (others are optional)
  var PROMPTS = {
    'p.colors': ['color'], 'p.tapPart': ['part'], 'p.shapes': ['shape'], 'p.shapes5': ['shape', 'color'],
    'p.size': ['size', 'animal'], 'p.animals': ['animal', 'clue'], 'p.count': ['n'], 'p.letters': ['letter'], 'p.lower': ['letter'],
    'p.initial': ['letter'], 'p.add': ['a', 'b'], 'p.sub': ['a', 'b'], 'p.oddeven': ['parity']
  };
  var MAX_COUNT = 20;
  var ALIVE_KINDS = ['drive', 'hop', 'fly', 'float', 'glow'];

  var STR = {
    en: {
      'ui.title': 'Kiki Paints the City',
      'ui.logo1': 'Kiki',
      'ui.logo2': 'Paints the City',
      'ui.subtitle': 'Find the dot, tap to paint, watch it come alive!',
      'ui.tagline': 'Find the dot, tap to paint, watch it come alive!',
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
      'ui.voice': 'Kiki’s voice',
      'ui.mic': 'Answer by voice',
      'ui.done': 'Done',
      'ui.stars': 'Stars',
      'ui.chapter': 'Chapter {n}',
      'ui.allDone': 'All done! {stars} stars',
      'ui.welcome': ['Hi {child}! I am Kiki. Let’s paint the city!', 'Hi! I am Kiki. Let’s paint the city!'],
      'ui.micUnsupported': 'Voice answers are not available here. Tap the pictures!',
      'ui.micDenied': 'The microphone is off. Tap the pictures instead!',
      'ui.voiceMissing': 'Tip for parents: add a voice in Settings › Accessibility › Spoken Content › Voices.',
      'ui.tapOrSay': 'Tap or say the answer!',
      'ui.listening': 'Kiki is listening…',
      'ui.tapKiki': 'Tap Kiki to hear it again',
      'ui.tapHint': 'Tap the dot that matches the brush',
      'ui.skip': 'Skip',
      'ui.gallery': 'Our pictures',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Colour Dots',
      'topic.shapes': 'Shape Painting',
      'topic.size': 'Big and Small',
      'topic.count': 'Counting Fun',
      'topic.animals': 'City Animals',
      'topic.letters': 'ABC Balloons',
      'topic.lower': 'Big and Small Letters',
      'topic.initial': 'First Letters',
      'topic.add': 'Adding Up',
      'topic.sub': 'Take Away',
      'topic.oddeven': 'Odd and Even',

      'weather.0': 'Good morning, city!',
      'weather.1': 'Sunny noon!',
      'weather.2': 'Pretty pink sunset!',
      'weather.3': 'Good night, stars!',

      'enter': ['Here comes a new picture!', 'Look, a new picture is here!', 'A new picture to paint!'],

      'p.any': ['Let’s paint the picture!', 'Find a dot and tap it!', 'Time to paint!'],
      'p.colors': ['{color} paint! Find the {color} dot!', 'My brush has {color} paint! Where is the {color} dot?',
        'Let’s paint with {color}! Tap the {color} dot!'],
      'p.tapPart': ['Now tap the shining {part}!', 'Now paint the sparkly {part}!', 'Look! Tap the shining {part}!'],
      'p.shapes': ['Paint the {shape} {color}!', 'Find the {shape} and make it {color}!', 'Where is the {shape}? Paint it {color}!'],
      'p.shapes5': ['Paint the {shape} {color}! Pick the {color} paint can first!', 'Find the {color} paint can, then paint the {shape}!',
        'Let’s make the {shape} {color}!'],
      'p.size': ['Paint the {size} {animal} {color}!', 'Which {animal} is {size}? Paint it {color}!',
        'Find the {size} {animal} and paint it {color}!'],
      'p.animals': ['{clue} Paint the {animal} {color}!', '{clue} Let’s paint the {animal}!',
        '{clue} It’s the {animal}! Paint it {color}!'],
      'p.count': ['Paint {n} {spot} {color}!', 'Let’s count! Paint {n} {spot}!', 'Can you paint {n} {spot}? Let’s count!'],
      'p.letters': ['Paint the letter {letter}!', 'Where is the letter {letter}? Paint it!', 'Find letter {letter} and paint it!'],
      'p.lower': ['Big {letter} has a little friend. Paint small {lower}!', 'Find small {lower} and paint it!',
        'Where is small {lower}? It goes with big {letter}!'],
      'p.initial': ['Paint the animal that starts with {letter}!', 'Who starts with {letter}? Paint it!',
        'Listen: {letter}! Which animal starts with {letter}?'],
      'p.add': ['What is {a} + {b}? Paint the answer!', 'Let’s add! {a} + {b}. Find the answer and paint it!',
        'Count it up: {a} + {b}! Paint the answer!'],
      'p.sub': ['What is {a} − {b}? Paint the answer!', 'Take away! {a} − {b}. Find the answer and paint it!',
        'Start with {a}, take away {b}! Paint the answer!'],
      'p.oddeven': ['Paint all the {parity} numbers!', 'Find every {parity} number and paint it!', 'Let’s paint the {parity} numbers!'],

      // the animal clue spoken with p.animals / talk.animals (sound or trait, DESIGN §6)
      'clue.cat': 'Who says meow?',
      'clue.dog': 'Who says woof woof?',
      'clue.bird': 'Who says tweet tweet?',
      'clue.duck': 'Who says quack quack?',
      'clue.mouse': 'Who says squeak squeak?',
      'clue.frog': 'Who says ribbit?',
      'clue.rabbit': 'Who has long ears?',
      'clue.squirrel': 'Who has a big fluffy tail?',

      'say.pick': ['{color}!', '{color} paint!', 'Yummy {color} paint!'],
      'say.pick.any': ['Swish!', 'Paint on the brush!'],
      'say.paint.part': ['{color} {part} — beautiful!', 'Lovely {color} {part}!', 'Look at the {color} {part}!'],
      'say.paint.shape': ['The {shape}! Beautiful!', 'A {color} {shape}! Lovely!', 'You found the {shape}!'],
      'say.paint.spot': ['Splat! A {color} {spot}!', 'Pretty {spot}!'],
      'say.paint.animal': ['The {animal}! Hooray!', 'What a {color} {animal}!', 'You painted the {animal}!'],
      'say.paint.label': ['{label}! Super!', 'You found {label}!', '{label}! Lovely!'],
      'say.paint.parity': ['{num} is {parity}!', 'Yes! {num} is {parity}!'],
      'say.paint.initial': ['{letter} is for {word}!', 'Yes! {letter} is for {word}!'],
      'say.paint.sum': ['{expr} is {ans}!', 'Yes! {expr} is {ans}!'],
      'say.paint.any': ['Beautiful!', 'Lovely colour!', 'So pretty!'],

      'wrong.dot': ['That’s a {got} dot. Let’s find the {want} dot!', 'Hmm, that dot is {got}. Where is the {want} dot?',
        'That one has a {got} dot! Let’s look for the {want} dot!'],
      'wrong.color': ['That’s {got}. Let’s find {want}!', 'Hmm, that’s {got}. Where is {want}?', 'That one is {got}! Let’s look for {want}!'],
      'wrong.part': ['That’s {got}. Where is {want}?', 'That’s {got}! Let’s find {want}!', 'Hmm, that’s {got}. Can you find {want}?'],
      'wrong.math': ['That’s {got}. Let’s count again!', 'Hmm, {got}. Let’s count one more time!'],
      'wrong.parity': ['{num} is {parity}! Let’s look for another one!', '{num} is {parity}. Let’s find a different one!'],
      'wrong.initial': ['{word} starts with {first}! Let’s look again!', '{word} starts with {first}. Let’s find another one!'],
      'wrong.any': ['Let’s look again!', 'Let’s try another one!', 'Hmm, let’s think again!', 'Keep going, you can do it!'],
      'needPaint': ['First pick the {color} paint can!', 'Let’s get {color} paint on the brush first!',
        'Tap the {color} paint can first!'],
      'needPaint.any': ['First pick a paint can!', 'Tap a paint can first!', 'The brush needs paint first!'],
      'notThis': ['Paint the shining {part}!', 'Look for the sparkly {part}!', 'Tap the shining {part}!'],
      'notThis.dot': ['Look for the {color} dot!', 'Find the {color} dot!', 'Where is the {color} dot?'],
      'notThis.any': ['Paint the shining part!', 'Look for the sparkly part!', 'Tap the part that shines!'],
      'already': ['That one is painted! Try another one!', 'Already painted! Let’s find another!',
        'This one is done! Try another one!'],
      'already.dot': ['That one is painted! Find another dot!', 'Already painted! Let’s find a dot!',
        'This one is done! Find a dot!'],
      'stepDone': ['Beautiful!', 'Lovely colour!', 'So pretty!', 'Wonderful painting!'],
      'finish': ['Kiki finishes the rest!', 'Swish, swish! Kiki paints the rest!', 'Let me finish the picture!'],
      'alive.drive': ['Beep beep! There it goes!', 'Vroom! Off it drives!', 'Bye-bye! Beep beep!'],
      'alive.hop': ['Hop, hop, hop!', 'Boing, boing! Bye-bye!', 'Look! Hop, hop, away!'],
      'alive.fly': ['Flap, flap! Up, up and away!', 'Whoosh! Off to the sky!', 'Bye-bye! Fly high!'],
      'alive.float': ['Up it floats!', 'Up, up, up into the sky!', 'Bye-bye! Float away!'],
      'alive.glow': ['Look, the lights are on!', 'Twinkle, twinkle! So bright!', 'Wow, it’s glowing!'],
      'alive.any': ['Look, it’s alive!', 'Wow! Look at it go!', 'Bye-bye, picture!'],
      // the same, naming the picture (and the child): a reward, said while it moves. No verb right after {thing}
      // ("Look at your {thing} go") so "friends" (a scene) reads as well as "bus".
      'alive.drive.thing': ['Bye-bye, {thing}! Beep beep!', 'Look at your {thing} go, {child}!', 'Vroom! Bye-bye, {thing}!'],
      'alive.hop.thing': ['Bye-bye, {thing}! Hop, hop!', 'Look at your {thing} go, {child}!', 'Boing! Bye-bye, {thing}!'],
      'alive.fly.thing': ['Bye-bye, {thing}! Fly high!', 'Look at your {thing} fly, {child}!', 'Flap, flap! Bye-bye, {thing}!'],
      'alive.float.thing': ['Bye-bye, {thing}! Up, up, up!', 'Look at your {thing} float, {child}!', 'Whoosh! Bye-bye, {thing}!'],
      'alive.glow.thing': ['Bye-bye, {thing}! So bright!', 'Look at your {thing} glow, {child}!', 'Twinkle! Bye-bye, {thing}!'],
      'surprise.pigeon': ['Look! A little pigeon is flying by!', 'Coo! A pigeon! Can you tap it?', 'Look up! A friendly pigeon!'],
      'pigeon.tap': ['Coo coo!', 'Coo coo! Wheee, a loop!', 'Hee hee! A little feather!'],
      'surprise.pot': ['Look! A little flower pot!', 'A flower pot! What will grow?', 'Psst! Tap the flower pot!'],
      'surprise.flower': ['Look! A little flower pot!', 'A flower pot! What will grow?', 'Psst! Tap the flower pot!'],
      'flower.tap': ['Pop! A flower!', 'Ooh! A pretty flower opens!', 'Ta-da! A flower for you!'],

      'praise': ['Yes!', 'Great job!', 'You got it!', 'Super!', 'Wonderful!', 'Nice one!', 'Hooray!', 'Well done!'],
      'great': ['Great painting, {child}!', 'You did it, {child}!', 'What a picture!', 'Wow, {child}, super painter!',
        'Hooray! The picture is done!', 'You are so clever!', 'Super painter!'],
      'party': ['Look at all our pictures!', 'Hooray! What a colourful city!', 'So many pictures!'],
      'hint': ['Psst! Look at the shining one!', 'Watch the little hand!', 'Kiki will help! This one!',
        'Look, this one is sparkling!', 'The shiny one! Tap it!'],
      'idle': ['Let’s paint!', 'Kiki is waiting! Your turn!', 'Tap the picture!', 'I am here, {child}! Let’s paint!',
        'The picture wants some colour!', 'What shall we paint next?'],

      'talk.intro': 'Talk time!',
      'talk.colors': 'Which one is {color}?',
      'talk.colorsAny': 'What colour is this?',
      'talk.shapes': 'Where is the {shape}?',
      'talk.shapesAny': 'What shape is this?',
      'talk.size': 'Which {animal} is {size}?',
      'talk.sizeOne': 'Which one is {size}?',
      'talk.sizeAny': 'Which one is big?',
      'talk.count': 'How many {spot} are there?',
      'talk.countAny': 'How many dots are there?',
      'talk.animals': '{clue} Show me!',
      'talk.animalsAny': 'Which animal is this?',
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
      'talk.wrong.any': 'Good try! Let’s keep painting!',

      'session.done': ['What a colourful city! {stars} stars! Hooray!', 'Amazing, {child}! {stars} stars!',
        'So many pictures painted! {stars} stars!']
    },
    vi: {
      'ui.title': 'Koala Kiki — Tô Màu Thành Phố',
      'ui.logo1': 'Koala Kiki',
      'ui.logo2': 'Tô Màu Thành Phố',
      'ui.subtitle': 'Bé tìm chấm màu, chạm để tô, rồi xem tranh nhảy múa nhé!',
      'ui.tagline': 'Bé tìm chấm màu, chạm để tô, rồi xem tranh nhảy múa nhé!',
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
      'ui.voice': 'Giọng của Kiki',
      'ui.mic': 'Nói để trả lời',
      'ui.done': 'Xong',
      'ui.stars': 'Ngôi sao',
      'ui.chapter': 'Chương {n}',
      'ui.allDone': 'Hoàn thành! {stars} ngôi sao',
      'ui.welcome': ['Chào bé {child}! Mình là gấu koala Kiki. Mình cùng tô màu thành phố nhé!',
        'Chào bé! Mình là gấu koala Kiki. Mình cùng tô màu thành phố nhé!'],
      'ui.micUnsupported': 'Máy này chưa nghe được giọng nói. Bé chạm vào hình nhé!',
      'ui.micDenied': 'Micrô đang tắt. Bé chạm vào hình nhé!',
      'ui.voiceMissing': 'Mẹo cho bố mẹ: thêm giọng tiếng Việt trong Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói.',
      'ui.tapOrSay': 'Bé chạm hoặc nói đáp án nhé!',
      'ui.listening': 'Kiki đang nghe…',
      'ui.tapKiki': 'Chạm vào Kiki để nghe lại nhé',
      'ui.tapHint': 'Bé chạm vào chấm cùng màu với cọ nhé',
      'ui.skip': 'Bỏ qua',
      'ui.gallery': 'Tranh của bé',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Tìm chấm màu',
      'topic.shapes': 'Tô hình khối',
      'topic.size': 'To và nhỏ',
      'topic.count': 'Đếm và tô',
      'topic.animals': 'Các con vật trong phố',
      'topic.letters': 'Bóng bay chữ cái',
      'topic.lower': 'Chữ hoa, chữ thường',
      'topic.initial': 'Chữ cái đầu tiên',
      'topic.add': 'Phép cộng',
      'topic.sub': 'Phép trừ',
      'topic.oddeven': 'Số chẵn, số lẻ',

      'weather.0': 'Chào buổi sáng, thành phố ơi!',
      'weather.1': 'Buổi trưa nắng đẹp quá!',
      'weather.2': 'Hoàng hôn hồng hồng, đẹp quá!',
      'weather.3': 'Trời tối rồi! Chào các ngôi sao!',

      'enter': ['Tranh mới tới rồi nè!', 'Nhìn kìa, có bức tranh mới!', 'Một bức tranh mới để tô nè!'],

      'p.any': ['Bé ơi, mình tô tranh nhé!', 'Bé tìm một chấm màu rồi chạm vào nào!', 'Tới giờ tô màu rồi!'],
      'p.colors': ['{color} nè! Bé tìm chấm {color} nhé!', 'Bé ơi, cọ có {color} rồi! Chấm {color} ở đâu nhỉ?',
        'Mình tô {color} nào! Bé chạm vào chấm {color} nhé!'],
      'p.tapPart': ['Giờ bé chạm vào {part} đang lấp lánh nhé!', 'Bé tô {part} lấp lánh nào!', 'Bé chạm vào {part} đang sáng nhé!'],
      'p.shapes': ['Bé ơi, tô {shape} {color} nhé!', '{shape} ở đâu nhỉ? Bé tô {color} nào!', 'Mình tìm {shape} rồi tô {color} nhé!'],
      'p.shapes5': ['Bé ơi, tô {shape} {color} nhé! Bé chọn hộp sơn {color} trước nha!', 'Bé tìm hộp sơn {color}, rồi tô {shape} nhé!',
        'Mình tô {shape} {color} nào!'],
      'p.size': ['Bé ơi, tô {animal} {size} {color} nhé!', '{animal} nào {size} nhỉ? Bé tô {color} nào!',
        'Bé tìm {animal} {size} rồi tô {color} nhé!'],
      'p.animals': ['{clue} Bé ơi, tô {animal} {color} nhé!', '{clue} Là {animal} đó! Bé tô {color} nào!',
        '{clue} Mình tô {animal} {color} nhé!'],
      'p.count': ['Bé ơi, tô {n} {spot} {color} nhé!', 'Mình đếm nhé! Bé tô {n} {spot} nào!', 'Bé tô {n} {spot} nhé! Mình cùng đếm!'],
      'p.letters': ['Bé ơi, tô chữ {letter} nhé!', 'Chữ {letter} ở đâu nhỉ? Bé tô nào!', 'Bé tìm chữ {letter} rồi tô nhé!'],
      'p.lower': ['Bé ơi, chữ {letter} hoa có một bạn nhỏ. Bé tô chữ {lower} thường nhé!', 'Bé tìm chữ {lower} thường rồi tô nào!',
        'Chữ {lower} thường ở đâu nhỉ? Bạn ấy đi cùng chữ {letter} hoa đó!'],
      'p.initial': ['Bé ơi, tô con vật bắt đầu bằng chữ {letter} nhé!', 'Bạn nào bắt đầu bằng chữ {letter}? Bé tô nào!',
        'Bé nghe nè, chữ {letter}! Con vật nào bắt đầu bằng chữ {letter}?'],
      'p.add': ['Bé ơi, {a} + {b} bằng mấy? Bé tô đáp án nhé!', 'Mình cộng nào! {a} + {b}. Bé tìm đáp án rồi tô nhé!',
        'Bé tính nhé: {a} + {b}! Tô đáp án nào!'],
      'p.sub': ['Bé ơi, {a} − {b} bằng mấy? Bé tô đáp án nhé!', 'Mình trừ nào! {a} − {b}. Bé tìm đáp án rồi tô nhé!',
        'Có {a}, bớt đi {b}! Bé tô đáp án nào!'],
      'p.oddeven': ['Bé ơi, tô tất cả các số {parity} nhé!', 'Bé tìm hết các số {parity} rồi tô nào!', 'Mình tô các số {parity} nhé!'],

      'clue.cat': 'Ai kêu meo meo?',
      'clue.dog': 'Ai kêu gâu gâu?',
      'clue.bird': 'Ai hót chíp chíp?',
      'clue.duck': 'Ai kêu cạp cạp?',
      'clue.mouse': 'Ai kêu chít chít?',
      'clue.frog': 'Ai kêu ộp ộp?',
      'clue.rabbit': 'Bạn nào có đôi tai dài?',
      'clue.squirrel': 'Bạn nào có cái đuôi xù to?',

      'say.pick': ['{color}!', '{color} nè!', 'Cọ có {color} rồi!'],
      'say.pick.any': ['Chấm màu nào!', 'Cọ có màu rồi!'],
      'say.paint.part': ['{part} {color}, đẹp quá!', '{part} {color} xinh quá!', '{part} có {color} rồi nè!'],
      'say.paint.shape': ['{shape}! Đẹp quá!', '{shape} {color} xinh quá!', 'Bé tìm ra {shape} rồi!'],
      'say.paint.spot': ['Bẹp! {spot} {color}!', '{spot} xinh quá!'],
      'say.paint.animal': ['{animal}! Hoan hô!', '{animal} {color} đẹp quá!', 'Bé tô {animal} rồi nè!'],
      'say.paint.label': ['{label}! Giỏi quá!', 'Bé tìm ra {label} rồi!', '{label}! Đẹp quá!'],
      'say.paint.parity': ['{num} là số {parity}!', 'Đúng rồi! {num} là số {parity}!'],
      'say.paint.initial': ['Chữ {letter}, {word}!', 'Đúng rồi! Chữ {letter}, {word}!'],
      'say.paint.sum': ['{expr} bằng {ans}!', 'Đúng rồi! {expr} bằng {ans}!'],
      'say.paint.any': ['Đẹp quá!', 'Màu xinh quá!', 'Tuyệt vời!'],

      'wrong.dot': ['Đây là chấm {got}. Bé tìm chấm {want} nhé!', 'Ồ, chấm này {got}. Chấm {want} ở đâu nhỉ?',
        'Chỗ này có chấm {got}! Mình tìm chấm {want} nào!'],
      'wrong.color': ['Đây là {got}. Mình tìm {want} nhé!', 'Ồ, đây là {got}. {want} ở đâu nhỉ?', 'Cái này là {got}! Bé tìm {want} nào!'],
      'wrong.part': ['Đây là {got}. {want} ở đâu nhỉ?', 'Đây là {got}! Mình tìm {want} nhé!', 'Ồ, đây là {got}. Bé tìm {want} nào!'],
      'wrong.math': ['Đây là {got}. Mình đếm lại nhé!', 'Ồ, {got}. Bé đếm thêm lần nữa nào!'],
      'wrong.parity': ['{num} là số {parity}! Mình tìm số khác nhé!', '{num} là số {parity}. Bé tìm số khác nào!'],
      'wrong.initial': ['{word} bắt đầu bằng chữ {first}! Mình tìm lại nhé!', '{word} bắt đầu bằng chữ {first}. Bé tìm bạn khác nào!'],
      'wrong.any': ['Mình tìm lại nhé!', 'Bé thử cái khác nào!', 'Bé nghĩ thêm chút nữa nhé!', 'Cố lên, bé làm được mà!'],
      'needPaint': ['Bé chọn hộp sơn {color} trước nhé!', 'Mình chấm {color} lên cọ trước nào!', 'Bé chạm vào hộp sơn {color} trước nhé!'],
      'needPaint.any': ['Bé chọn một hộp sơn trước nhé!', 'Bé chạm vào hộp sơn trước nào!', 'Cọ cần có màu trước nhé!'],
      'notThis': ['Bé tô {part} đang lấp lánh nhé!', 'Bé tìm {part} lấp lánh nào!', '{part} đang sáng kìa! Bé chạm vào nhé!'],
      'notThis.dot': ['Bé tìm chấm {color} nhé!', 'Chấm {color} ở đâu nhỉ? Bé tìm nào!', 'Bé ơi, tìm chấm {color} nha!'],
      'notThis.any': ['Bé tô chỗ đang lấp lánh nhé!', 'Bé tìm chỗ lấp lánh nào!', 'Bé chạm vào chỗ đang sáng nhé!'],
      'already': ['Chỗ này tô rồi! Bé thử chỗ khác nhé!', 'Tô rồi nè! Mình tìm chỗ khác nhé!',
        'Cái này xong rồi! Bé thử cái khác nào!'],
      'already.dot': ['Chỗ này tô rồi! Bé tìm chấm khác nhé!', 'Tô rồi nè! Mình tìm một chấm màu nhé!',
        'Cái này xong rồi! Bé tìm chấm khác nào!'],
      'stepDone': ['Đẹp quá!', 'Màu xinh quá!', 'Tuyệt vời!', 'Bé tô đẹp lắm!'],
      'finish': ['Kiki tô nốt phần còn lại nhé!', 'Quẹt, quẹt! Kiki tô nốt nè!', 'Để Kiki tô cho xong bức tranh nhé!'],
      'alive.drive': ['Bíp bíp! Xe chạy rồi!', 'Brừm brừm! Chạy đi nào!', 'Tạm biệt! Bíp bíp!'],
      'alive.hop': ['Nhảy, nhảy, nhảy!', 'Tưng tưng! Tạm biệt nhé!', 'Nhìn kìa! Nhảy tưng tưng!'],
      'alive.fly': ['Vỗ cánh, vỗ cánh! Bay lên cao!', 'Vù! Bay lên trời rồi!', 'Tạm biệt! Bay cao nhé!'],
      'alive.float': ['Bay lên, bay lên rồi!', 'Lên, lên, lên trời cao!', 'Tạm biệt! Bồng bềnh bay đi!'],
      'alive.glow': ['Nhìn kìa, đèn sáng rồi!', 'Lấp la lấp lánh! Sáng quá!', 'Oa, sáng rực lên rồi!'],
      'alive.any': ['Nhìn kìa, tranh sống động quá!', 'Oa! Nhìn kìa!', 'Tạm biệt bức tranh nhé!'],
      'alive.drive.thing': ['Tạm biệt {thing}! Bíp bíp!', 'Nhìn kìa bé {child}, {thing} chạy rồi!', 'Brừm brừm! Tạm biệt {thing}!'],
      'alive.hop.thing': ['Tạm biệt {thing}! Nhảy, nhảy!', 'Nhìn kìa bé {child}, {thing} nhảy đi rồi!', 'Tưng tưng! Tạm biệt {thing}!'],
      'alive.fly.thing': ['Tạm biệt {thing}! Bay cao nhé!', 'Nhìn kìa bé {child}, {thing} bay rồi!', 'Vỗ cánh! Tạm biệt {thing}!'],
      'alive.float.thing': ['Tạm biệt {thing}! Bay lên nào!', 'Nhìn kìa bé {child}, {thing} bay lên rồi!', 'Lên, lên! Tạm biệt {thing}!'],
      'alive.glow.thing': ['Tạm biệt {thing}! Sáng quá!', 'Nhìn kìa bé {child}, {thing} sáng rực!', 'Lấp lánh! Tạm biệt {thing}!'],
      'surprise.pigeon': ['Nhìn kìa! Có bạn bồ câu bay qua!', 'Gù gù! Bạn bồ câu nè! Bé chạm vào nhé!', 'Bé nhìn lên kìa! Bạn bồ câu dễ thương!'],
      'pigeon.tap': ['Gù gù!', 'Gù gù! Bạn bồ câu nhào lộn nè!', 'Hi hi! Một chiếc lông nhỏ xinh!'],
      'surprise.pot': ['Nhìn kìa! Một chậu hoa nhỏ!', 'Chậu hoa nè! Cái gì sẽ mọc lên nhỉ?', 'Bé ơi, chạm vào chậu hoa thử xem!'],
      'surprise.flower': ['Nhìn kìa! Một chậu hoa nhỏ!', 'Chậu hoa nè! Cái gì sẽ mọc lên nhỉ?', 'Bé ơi, chạm vào chậu hoa thử xem!'],
      'flower.tap': ['Bụp! Một bông hoa!', 'Ồ! Bông hoa nở rồi, xinh quá!', 'Ta-da! Tặng bé một bông hoa!'],

      'praise': ['Đúng rồi!', 'Giỏi quá!', 'Tuyệt vời!', 'Hoan hô!', 'Bé giỏi lắm!', 'Chính xác!', 'Siêu quá!', 'Hay lắm!'],
      'great': ['Bé {child} tô màu giỏi quá!', 'Hoan hô bé {child}!', 'Bức tranh đẹp quá!', 'Oa, bé {child} là họa sĩ tí hon!',
        'Hoan hô, tranh xong rồi!', 'Bé thông minh quá!', 'Bé là họa sĩ siêu giỏi!'],
      'party': ['Nhìn tranh của mình nè!', 'Hoan hô! Thành phố đầy màu sắc!', 'Bao nhiêu là tranh đẹp!'],
      'hint': ['Nhìn nè! Cái này đang lấp lánh.', 'Bé xem bàn tay nhỏ chỉ nè!', 'Kiki giúp bé nhé! Cái này nè!',
        'Nhìn kìa, cái này sáng lên!', 'Cái lấp lánh đó! Bé chạm vào nhé!'],
      'idle': ['Mình tô màu nào!', 'Kiki đang chờ bé nè!', 'Bé chạm vào tranh nhé!', 'Bé {child} ơi, mình tô tiếp nhé!',
        'Bức tranh đang chờ màu nè!', 'Mình tô gì tiếp đây nhỉ?'],

      'talk.intro': 'Giờ trò chuyện!',
      'talk.colors': 'Cái nào {color} nhỉ?',
      'talk.colorsAny': 'Cái này màu gì nhỉ?',
      'talk.shapes': '{shape} ở đâu nhỉ?',
      'talk.shapesAny': 'Cái này hình gì nhỉ?',
      'talk.size': '{animal} nào {size} nhỉ?',
      'talk.sizeOne': 'Bé chỉ con nào {size} nhé?',
      'talk.sizeAny': 'Bé chỉ con nào to nhé?',
      'talk.count': 'Có mấy {spot} nào?',
      'talk.countAny': 'Có mấy chấm tròn nào?',
      'talk.animals': '{clue} Bé chỉ cho Kiki nhé!',
      'talk.animalsAny': 'Đây là con gì nhỉ?',
      'talk.letters': 'Chữ {letter} ở đâu nhỉ?',
      'talk.lettersAny': 'Đây là chữ gì nào?',
      'talk.lower': 'Chữ {lower} thường ở đâu nhỉ? Bạn của chữ {letter} hoa đó!',
      'talk.lowerAny': 'Đây là chữ thường nào nhỉ?',
      'talk.initial': '{word} bắt đầu bằng chữ gì nhỉ?',
      'talk.initialAny': 'Con này bắt đầu bằng chữ gì nhỉ?',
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
      'talk.wrong.size': 'Là con {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.letter': 'Là chữ {letter} đó! Bé cố gắng lắm!',
      'talk.wrong.small': 'Là chữ {letter} thường đó! Bé cố gắng lắm!',
      'talk.wrong.number': 'Là số {answer} đó! Bé cố gắng lắm!',
      'talk.wrong.any': 'Bé cố gắng lắm! Mình tô tiếp nhé!',

      'session.done': ['Thành phố đẹp quá! {stars} ngôi sao!', 'Bé {child} giỏi quá! {stars} ngôi sao!',
        'Bé tô bao nhiêu là tranh! {stars} ngôi sao!']
    }
  };
  // count.0 … count.20: "One!" / "Một!" (each painted spot in a count step)
  LANGS.forEach(function (l) {
    for (var i = 0; i <= MAX_COUNT; i++) {
      var w = NUM[l][i];
      STR[l]['count.' + i] = w.charAt(0).toUpperCase() + w.slice(1) + '!';
    }
  });

  // required params → fallback key when one is missing (checked AFTER derived params are filled in)
  var NEEDS = {
    'say.pick': ['color'], 'say.paint.part': ['part', 'color'], 'say.paint.shape': ['shape'], 'say.paint.spot': ['spot'],
    'say.paint.animal': ['animal'], 'say.paint.label': ['label'], 'say.paint.parity': ['num', 'parity'],
    'say.paint.initial': ['letter', 'word'], 'say.paint.sum': ['expr', 'ans'],
    'wrong.dot': ['got', 'want'], 'wrong.color': ['got', 'want'], 'wrong.part': ['got', 'want'], 'wrong.math': ['got'], 'wrong.parity': ['num', 'parity'],
    'wrong.initial': ['word', 'first'], 'needPaint': ['color'], 'notThis': ['part'], 'notThis.dot': ['color'],
    'talk.colors': ['color'], 'talk.shapes': ['shape'], 'talk.size': ['size', 'animal'], 'talk.sizeOne': ['size'],
    'talk.count': ['spot'], 'talk.animals': ['animal'], 'talk.letters': ['letter'], 'talk.lower': ['letter'],
    'talk.initial': ['word'], 'talk.add': ['a', 'b'], 'talk.sub': ['a', 'b'], 'talk.oddeven': ['parity'],
    'talk.wrong': ['answer'], 'talk.wrong.a': ['answer'], 'talk.wrong.animal': ['answer'], 'talk.wrong.size': ['answer'],
    'talk.wrong.letter': ['letter'], 'talk.wrong.small': ['letter'], 'talk.wrong.number': ['answer']
  };
  ALIVE_KINDS.forEach(function (k) { NEEDS['alive.' + k + '.thing'] = ['thing']; });
  Object.keys(PROMPTS).forEach(function (k) { NEEDS[k] = PROMPTS[k]; });
  var FALLBACK = { 'say.pick': 'say.pick.any', 'needPaint': 'needPaint.any', 'notThis': 'notThis.any', 'notThis.dot': 'notThis.any',
    'talk.colors': 'talk.colorsAny', 'talk.shapes': 'talk.shapesAny', 'talk.size': 'talk.sizeOne', 'talk.sizeOne': 'talk.sizeAny',
    'talk.count': 'talk.countAny', 'talk.animals': 'talk.animalsAny', 'talk.letters': 'talk.lettersAny',
    'talk.lower': 'talk.lowerAny', 'talk.initial': 'talk.initialAny', 'talk.add': 'talk.calc', 'talk.sub': 'talk.calc',
    'talk.oddeven': 'talk.oddevenAny', 'p.shapes5': 'p.shapes', 'p.tapPart': 'notThis.any' };
  Object.keys(NEEDS).forEach(function (k) {
    if (FALLBACK[k]) return;
    if (/^p\./.test(k)) FALLBACK[k] = 'p.any';
    else if (/^say\.paint\./.test(k)) FALLBACK[k] = 'say.paint.any';
    else if (/^talk\.wrong/.test(k)) FALLBACK[k] = 'talk.wrong.any';
    else if (/^wrong/.test(k)) FALLBACK[k] = 'wrong.any';
  });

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
  function exprAnswer(value) {
    var p = splitOp(value);
    if (!p) return null;
    return p[1] === '+' ? +p[0] + +p[2] : +p[0] - +p[2];
  }
  function isLetter(s) { return typeof s === 'string' && /^\p{L}$/u.test(s); }
  function low(v) { var r = rawVal(v); return String(r == null ? '' : r).toLowerCase(); }
  function keyOfVal(v) { return low(v).replace(/\.svg$/, '').replace(/[\s\-]+/g, '_'); }

  function animalOf(v) {
    if (v && typeof v === 'object') v = v.animal != null ? v.animal : rawVal(v);
    if (v == null) return null;
    var s = String(v).toLowerCase().replace(/\.svg$/, '').replace(/^animal_/, '');
    return CITY_ANIMALS.indexOf(s) >= 0 ? s : null;
  }
  function sizeOf(v) {
    var s = low(v);
    if (/(^|[_:\-\s])(big|large)($|[_:\-\s])/.test(s)) return 'big';
    if (/(^|[_:\-\s])(small|little)($|[_:\-\s])/.test(s)) return 'small';
    return null;
  }
  function partOf(v) {
    var s = keyOfVal(v);
    if (NAMES.en.part[s] != null) return s;
    var t = s.replace(/_/g, '');
    if (NAMES.en.part[t] != null) return t;
    return null;
  }
  function spotOf(v) {
    var s = keyOfVal(v);
    if (NAMES.en.spot[s] != null) return s;
    s = s.replace(/s$/, '');
    return NAMES.en.spot[s] != null ? s : null;
  }
  // the animal's clue question ("Who says meow?" / "Ai kêu meo meo?") — null for an unknown animal
  function clueOf(lang, v) { var a = animalOf(v); return a ? STR[lang]['clue.' + a] : null; }
  // a part name, aware of the picture in Vietnamese (a bus has a "nóc xe", a house a "mái nhà")
  function partName(lang, p, template) {
    var t = template == null ? '' : String(template).toLowerCase();
    if (lang === 'vi' && t) {
      if (VEHICLE_RE.test(t) && VI_VEHICLE[p]) return VI_VEHICLE[p];
      if (BUILDING_RE.test(t) && VI_BUILDING[p]) return VI_BUILDING[p];
    }
    return NAMES[lang].part[p];
  }
  function spotName(lang, s, n) {
    if (!s) return GENERIC_SPOT[lang][n === 1 ? 0 : 1];
    if (lang === 'vi') return NAMES.vi.spot[s];
    return n != null && n !== 1 ? SPOT_PLURAL[s] : NAMES.en.spot[s];
  }

  // ---- words for the 'initial' topic: tolerant of whatever shape content.js gives KC.WORDS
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
    var src = KC.WORDS, list = [];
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
    var e = findEntry(lang, v);
    if (e) return e.word;
    var a = animalOf(v);
    if (a) return NAMES[lang].word[a];
    var r = rawVal(v);
    return String(r == null ? '' : r).replace(/_/g, ' ');
  }
  function initialOf(lang, animalOrWord) {
    var w = wordName(lang, animalOrWord);
    if (!w) return null;
    var e = findEntry(lang, animalOrWord) || findEntry(lang, w);
    var f = e && e.initial ? e.initial : stripMarks(w).charAt(0).toUpperCase();
    return { word: w, first: String(f) };
  }

  function name(lang, kind, value, opts) {
    lang = L(lang);
    opts = opts || {};
    value = rawVal(value);
    var tbl;
    switch (kind) {
      case 'number': return numberName(lang, value);
      case 'dots': {
        var n = num(value);
        return n == null ? String(value) : numberName(lang, n) + ' ' + DOT[lang][n === 1 ? 0 : 1];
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
      case 'animal': {
        var a = animalOf(value);
        if (!a) return String(value == null ? '' : value).replace(/_/g, ' ');
        var sz = opts.size ? sizeOf(opts.size) : null;
        if (!sz) return NAMES[lang].animal[a];
        return lang === 'vi' ? NAMES.vi.animal[a] + ' ' + NAMES.vi.size[sz] : NAMES.en.size[sz] + ' ' + NAMES.en.animal[a];
      }
      case 'size': { var sz2 = sizeOf(value); return sz2 ? NAMES[lang].size[sz2] : String(value); }
      case 'part': {
        var p = partOf(value);
        return p ? partName(lang, p, opts.template) : String(value == null ? '' : value).replace(/_/g, ' ');
      }
      case 'thing': {
        var th = PARTS[low(value)] || thingOfTemplate(value);
        return th ? th[lang === 'vi' ? 1 : 0] : String(value == null ? '' : value).replace(/_/g, ' ');
      }
      case 'clue': {
        var cq = clueOf(lang, value);
        return cq || String(value == null ? '' : value).replace(/_/g, ' ');
      }
      case 'spot': {
        var sp = spotOf(value), cn = opts.n != null ? num(opts.n) : null;
        if (!sp) return String(value == null ? '' : value).replace(/_/g, ' ');
        return spotName(lang, sp, cn);
      }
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

  // a Talk-time choice / picture thing → [kind, value]: {kind:'blob', color} → color; {kind:'shape', shape}; {kind:'size',
  // size}; {kind:'animal', animal}; {kind:'number'|'dots', n}; {kind:'letter', text}; {nameKind, nameValue}; {id, thing, value}
  function kvOf(t) {
    t = obj(t);
    if (t.thing && typeof t.thing === 'object') return kvOf(t.thing);
    if (t.nameKind != null) return [t.nameKind, t.nameValue];
    switch (t.kind) {
      case 'blob': case 'color': return ['color', t.color != null ? t.color : t.value];
      case 'shape': return ['shape', t.shape != null ? t.shape : t.value];
      case 'size': return ['size', t.size != null ? t.size : t.value];
      case 'animal': return ['animal', t.animal != null ? t.animal : t.value];
      case 'number': case 'dots': return ['number', t.n != null ? t.n : t.value];
      case 'letter': return ['letter', t.text != null ? t.text : t.value];
      case 'parity': return ['parity', t.value];
      case 'text': return ['text', t.text != null ? t.text : t.value];
    }
    return [t.kind, t.value];
  }
  function words(lang, kind, value) {
    lang = L(lang);
    if (kind && typeof kind === 'object') { var kv = kvOf(kind); kind = kv[0]; value = kv[1]; }
    if (kind === 'blob') kind = 'color';
    value = rawVal(value);
    var out = [];
    switch (kind) {
      case 'number': return numberWords(lang, value);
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
      case 'animal': {
        var an = animalOf(value);
        if (!an) return addForms(out, [String(value)]);
        return addForms(out, [NAMES[lang].animal[an], NAMES[lang].word[an]].concat(WORDS[lang].animal[an] || []));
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
      case 'part': {
        var pt = partOf(value);
        if (!pt) return addForms(out, [String(value).replace(/_/g, ' ')]);
        var pn = NAMES[lang].part[pt], forms = [pn];
        if (lang === 'vi') forms.push(pn.replace(/^(mấy cái|mấy quả|mấy|cái|đôi|con|phần|chiếc|lá|ô|viên|bông|cây|ngọn|ông|đám|bãi|quả|tấm|sợi|dải|ổ) /, ''));
        return addForms(out, forms);
      }
      case 'spot': {
        var sp = spotOf(value);
        if (!sp) return addForms(out, [String(value)]);
        var sl = [NAMES[lang].spot[sp]];
        if (lang === 'en') sl.push(SPOT_PLURAL[sp]);
        return addForms(out, sl.concat(WORDS[lang].spot[sp] || []));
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
  // thing = {nameKind, nameValue, size?, animal?} | {kind, value}. EN gets "the" where natural; VI the plain name.
  function thingOf(a, b) {
    if (typeof a === 'string') return { k: a, v: b };
    var t = obj(a);
    return { k: t.nameKind != null ? t.nameKind : t.kind, v: t.nameValue != null ? t.nameValue : t.value,
      size: t.size, animal: t.animal, text: t.text };
  }
  function phraseOf(lang, th) {
    var vi = lang === 'vi', k = th.k, v = th.v, out = '';
    switch (k) {
      case 'color': case 'hue': out = name(lang, 'color', v); break;
      case 'shape': out = vi ? name(lang, 'shape', v) : 'the ' + name(lang, 'shape', v); break;
      case 'animal': case 'word':
        out = vi ? name(lang, 'animal', v, { size: th.size }) : 'the ' + name(lang, 'animal', v, { size: th.size }); break;
      case 'size': {
        var a = animalOf(th.animal);
        if (a) out = vi ? name(lang, 'animal', a, { size: v }) : 'the ' + name(lang, 'animal', a, { size: v });
        else out = vi ? 'con ' + name(lang, 'size', v) : 'the ' + name(lang, 'size', v) + ' one';
        break;
      }
      case 'part': out = vi ? name(lang, 'part', v) : 'the ' + name(lang, 'part', v); break;
      case 'spot': out = vi ? name(lang, 'spot', v) : 'the ' + name(lang, 'spot', v); break;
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
      case 'text': {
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
    // {hue} = bare colour (vi "đỏ")
    if (!present(p.hue) && present(p.color)) p.hue = name(lang, 'hue', rawVal(p.color));
    // {word} from animal
    if (present(p.animal) && animalOf(p.animal) && !present(p.word)) p.word = wordName(lang, animalOf(p.animal));
    if (present(p.word)) p.word = wordName(lang, p.word);
    // {clue} from animal: "Who says meow?"
    if (!present(p.clue) && present(p.animal) && animalOf(p.animal)) p.clue = clueOf(lang, p.animal);
    // {letter} / {lower}
    if (!present(p.letter) && present(p.text) && isLetter(String(rawVal(p.text)))) p.letter = String(rawVal(p.text));
    if (present(p.letter)) {
      p.letter = String(rawVal(p.letter));
      if (/^(p|talk)\.lower$/.test(key)) { p.lower = p.letter.toLowerCase(); p.letter = p.letter.toUpperCase(); }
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
    // {num} from n
    var c = present(p.n) ? num(p.n) : null;
    if (!present(p.num) && c != null) p.num = numberName(lang, c);
    if (present(p.n) && typeof p.n === 'object') p.n = c != null ? c : '';
    // {spot}: plural-aware with n (talk questions always plural); a generic "spots" when only a count is known
    var sn = /^talk\./.test(key) ? 2 : (c != null ? c : 2);
    if (present(p.spot)) {
      var sid = spotOf(rawVal(p.spot));
      p.spot = sid ? spotName(lang, sid, sn) : String(rawVal(p.spot)).replace(/_/g, ' ');
    } else if (c != null && /^p\.count/.test(key)) p.spot = spotName(lang, null, sn);
    // {size} + {animal} stay separate (lines order them); {got}/{want}/{label}/{answer} objects → phrases
    ['got', 'want', 'label'].forEach(function (q) {
      if (p[q] && typeof p[q] === 'object') p[q] = present(p[q]) ? phraseOf(lang, thingOf(p[q])) : '';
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
      case 'color': case 'shape': case 'size': case 'animal': case 'parity': case 'part':
        return name(lang, key, val);
      default: return String(val);
    }
  }

  // English "a oval" → "an oval", but never the LETTER A. No regex look-behind (iOS < 16.4).
  function anFix(s) {
    return String(s).replace(/(^|[\s"“(])([Aa]) (?=[aeiou]|8\b|11\b|18\b)/g, function (m, pre, a, off, str) {
      if (/letter\s*$/i.test(str.slice(0, off + pre.length))) return m;
      return pre + a + 'n ';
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

  I18N.t = function (lang, key, params, rng) {
    lang = L(lang);
    key = String(key == null ? '' : key);
    if (STR[lang][key] == null && STR.en[key] == null && /^p\./.test(key)) key = 'p.any';
    var p = derive(lang, params, key);
    for (var hop = 0; hop < 4 && !needsMet(key, p) && FALLBACK[key]; hop++) {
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
  I18N.CITY_ANIMALS = CITY_ANIMALS.slice();
  I18N.SPOTS = SPOTS.slice();
  I18N.PART_NAMES = Object.keys(PARTS);
  I18N.NAME_KINDS = NAME_KINDS.slice();
  I18N.PROMPTS = PROMPTS;
  I18N.PARAMS = NEEDS;
  I18N.NAME_TABLE = NAMES;
  I18N.LETTER_VI = LETTER_VI;
  I18N.WORD_LIST = WORD_LIST;
  I18N.MAX_COUNT = MAX_COUNT;

  // ---------------------------------------------------------------- game lines
  // what a world event says about the part it touched: ev.part (a pic part {role, nameKind, nameValue, size, text}) or
  // the event's own fields
  function partInfo(ev) {
    ev = obj(ev);
    var p = obj(ev.part && typeof ev.part === 'object' ? ev.part : ev);
    return { role: p.role || ev.role || null, k: p.nameKind != null ? p.nameKind : ev.nameKind,
      v: p.nameValue != null ? p.nameValue : ev.nameValue, size: p.size != null ? p.size : ev.size, text: p.text };
  }

  // `pick {color}` → "Blue!" / "Màu xanh dương!"
  I18N.sayPick = function (lang, ev, rng) {
    ev = obj(ev);
    return I18N.t(lang, 'say.pick', { color: ev.color != null ? ev.color : (ev.nameKind === 'color' ? ev.nameValue : null) }, rng);
  };

  // `paint {partId, color, count?}` (+ part info) → names what was painted. Count steps → just the count word so a fast
  // child hears "One! Two! Three!". ev.topic (main adds it) picks the initial / oddeven / add lines.
  I18N.sayPaint = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var cnt = obj(ev.count);
    if (num(cnt.i) != null && num(cnt.i) >= 0) return I18N.sayCount(lang, num(cnt.i));
    var pi = partInfo(ev), color = ev.color, topic = ev.topic;
    var role = pi.role || ({ part: 'part', shape: 'shape', spot: 'spot', animal: 'animal' }[pi.k]) ||
      (pi.k === 'letter' || pi.k === 'number' || pi.k === 'text' || pi.k === 'sum' || pi.k === 'diff' || pi.k === 'parity' ? 'label' : null);
    switch (role) {
      case 'part': {
        var pp = partOf(pi.v);
        return I18N.t(lang, 'say.paint.part', { part: pp ? partName(lang, pp, ev.templateId) : pi.v, color: color }, rng);
      }
      case 'shape': return I18N.t(lang, 'say.paint.shape', { shape: pi.v, color: color }, rng);
      case 'spot': return I18N.t(lang, 'say.paint.spot', { spot: pi.v, n: 1, color: color }, rng);
      case 'animal': {
        if (topic === 'initial' && animalOf(pi.v)) {
          var ini = initialOf(lang, animalOf(pi.v));
          return I18N.t(lang, 'say.paint.initial', { letter: ini.first, word: ini.word }, rng);
        }
        return I18N.t(lang, 'say.paint.animal', { animal: name(lang, 'animal', pi.v, { size: pi.size }), color: color }, rng);
      }
      case 'label': {
        var n = num(pi.v != null ? pi.v : pi.text);
        if (topic === 'oddeven' && n != null) return I18N.t(lang, 'say.paint.parity', { n: n, parity: n % 2 ? 'odd' : 'even' }, rng);
        if ((topic === 'add' || topic === 'sub') && n != null) {
          var pr = obj(ev.params), a = num(pr.a), b = num(pr.b);
          if (a != null && b != null) return I18N.t(lang, 'say.paint.sum', { expr: a + (topic === 'add' ? '+' : '−') + b, ans: numberName(lang, n) }, rng);
          return I18N.t(lang, 'say.paint.label', { label: numberName(lang, n) }, rng);
        }
        if (n != null) return I18N.t(lang, 'say.paint.label', { label: numberName(lang, n) }, rng);
        return I18N.t(lang, 'say.paint.label', { label: phraseOf(lang, { k: pi.k || 'text', v: pi.v != null ? pi.v : pi.text }) }, rng);
      }
    }
    return I18N.t(lang, 'say.paint.any', null, rng);
  };

  // `wrong {kind:'color'|'part', got:{nameKind,nameValue,size?}, want:{…}}` → names what was tapped, then the goal.
  // Maths never names the right answer; parity says what the tapped number is; initial says the word's first letter.
  I18N.sayWrong = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var got = thingOf(ev.got), want = thingOf(ev.want), topic = ev.topic;
    // matchDot: tapped a part with another colour's dot → "That’s a yellow dot. Let’s find the blue dot!"
    if (ev.kind === 'dot') {
      return I18N.t(lang, 'wrong.dot', { got: got.v != null ? { kind: 'color', value: got.v } : null,
        want: want.v != null ? { kind: 'color', value: want.v } : null }, rng);
    }
    if (ev.kind === 'color' || got.k === 'color' || want.k === 'color') {
      return I18N.t(lang, 'wrong.color', { got: got.v != null ? { kind: 'color', value: got.v } : null,
        want: want.v != null ? { kind: 'color', value: want.v } : null }, rng);
    }
    var gotTx = got.v != null ? got.v : got.text, gn = num(gotTx);
    if (topic === 'add' || topic === 'sub' || want.k === 'sum' || want.k === 'diff' || (want.k === 'text' && splitOp(want.v))) {
      return I18N.t(lang, 'wrong.math', { got: gotTx != null ? (gn != null ? phraseOf(lang, { k: 'number', v: gn }) : phraseOf(lang, got)) : null }, rng);
    }
    if ((topic === 'oddeven' || want.k === 'parity') && gn != null)
      return I18N.t(lang, 'wrong.parity', { n: gn, parity: gn % 2 ? 'odd' : 'even' }, rng);
    if (topic === 'initial' && animalOf(got.v)) {
      var ini = initialOf(lang, animalOf(got.v));
      return I18N.t(lang, 'wrong.initial', { word: capFirst(ini.word), first: ini.first }, rng);
    }
    if (got.k && got.v != null && want.k && want.v != null) {
      // size rounds: the same animal twice — name it by size
      if (got.k === 'animal' && want.k === 'animal' && got.v === want.v && !(got.size && want.size)) return I18N.t(lang, 'wrong.any', null, rng);
      return I18N.t(lang, 'wrong.part', { got: phraseOf(lang, got), want: phraseOf(lang, want) }, rng);
    }
    return I18N.t(lang, 'wrong.any', null, rng);
  };

  // `needPaint` (main passes the step colour) / `notThis {partId}` (main passes the glowing target part)
  I18N.sayNeedPaint = function (lang, ev, rng) { ev = obj(ev); return I18N.t(lang, 'needPaint', { color: ev.color != null ? ev.color : ev.want }, rng); };
  I18N.sayNotThis = function (lang, ev, rng) {
    ev = obj(ev);
    // matchDot: main passes the step colour → "Look for the red dot!"
    if (present(ev.color)) return I18N.t(lang, 'notThis.dot', { color: rawVal(ev.color) }, rng);
    var tp = ev.target && typeof ev.target === 'object' ? partInfo({ part: ev.target }) : partInfo(ev);
    var v = tp.k === 'part' || !tp.k ? tp.v : null;
    return I18N.t(lang, 'notThis', { part: v }, rng);
  };
  // the finished picture, as a child would call it ("the bus", "xe buýt"): template id → [en, vi]. Scene backdrops (the
  // animals hop / fly away) are "friends" / "các bạn". Unknown ids are matched by their words ("red_bus_2" → bus).
  var THINGS = {
    bus: ['bus', 'xe buýt'], taxi: ['taxi', 'xe taxi'], car: ['car', 'xe ô tô'], firetruck: ['fire truck', 'xe cứu hỏa'],
    fire_truck: ['fire truck', 'xe cứu hỏa'], icecream: ['ice-cream cart', 'xe kem'], ice_cream: ['ice-cream cart', 'xe kem'],
    icecream_cart: ['ice-cream cart', 'xe kem'], ice_cream_cart: ['ice-cream cart', 'xe kem'], cart: ['cart', 'xe đẩy'],
    house: ['house', 'ngôi nhà'], shop: ['shop', 'cửa hàng'], store: ['shop', 'cửa hàng'], balloon: ['balloon', 'khinh khí cầu'],
    hot_air_balloon: ['balloon', 'khinh khí cầu'], hotair: ['balloon', 'khinh khí cầu'], hotair_balloon: ['balloon', 'khinh khí cầu'],
    kite: ['kite', 'con diều'], scooter: ['scooter', 'xe máy'], moto: ['scooter', 'xe máy'], tram: ['tram', 'xe điện'],
    tree: ['tree', 'cái cây'], park_tree: ['tree', 'cái cây'], umbrella: ['umbrella', 'cái ô'], boots: ['boots', 'đôi ủng'],
    truck: ['truck', 'xe tải'], van: ['van', 'xe tải nhỏ'], bike: ['bike', 'xe đạp'], bicycle: ['bike', 'xe đạp'],
    boat: ['boat', 'con thuyền'], ambulance: ['ambulance', 'xe cứu thương'], police: ['police car', 'xe cảnh sát'],
    apartment: ['building', 'tòa nhà'], apartments: ['building', 'tòa nhà'], building: ['building', 'tòa nhà'],
    clock_tower: ['clock tower', 'tháp đồng hồ'], clocktower: ['clock tower', 'tháp đồng hồ'], tower: ['tower', 'tòa tháp'],
    bakery: ['bakery', 'tiệm bánh'], cafe: ['café', 'quán cà phê'], school: ['school', 'trường học'], station: ['station', 'nhà ga'],
    kiosk: ['kiosk', 'quầy hàng'], stall: ['stall', 'quầy hàng'], lamp: ['lamp post', 'cột đèn'], lamppost: ['lamp post', 'cột đèn'],
    balloon_seller: ['balloons', 'chùm bóng bay'], balloons: ['balloons', 'chùm bóng bay'], flower_box: ['flowers', 'chậu hoa'],
    flower_boxes: ['flowers', 'chậu hoa'], window_boxes: ['flowers', 'chậu hoa'], flowers: ['flowers', 'chậu hoa'],
    apple_tree: ['apple tree', 'cây táo'], signs: ['signs', 'bảng hiệu'], shop_signs: ['signs', 'bảng hiệu'],
    lanterns: ['lanterns', 'đèn lồng'], bus_stop: ['bus stop', 'trạm xe buýt'], bench: ['friends', 'các bạn'],
    park: ['friends', 'các bạn'], park_bench: ['friends', 'các bạn'], corner: ['friends', 'các bạn'],
    street_corner: ['friends', 'các bạn'], hydrant: ['friends', 'các bạn'], pond: ['friends', 'các bạn'],
    fence: ['friends', 'các bạn'], garden: ['friends', 'các bạn'], garden_fence: ['friends', 'các bạn'], scene: ['friends', 'các bạn']
  };
  function thingOfTemplate(id) {
    if (id == null || id === '') return null;
    var k = String(id).toLowerCase().replace(/[\s\-]+/g, '_');
    if (THINGS[k]) return THINGS[k];
    var parts = k.split('_').filter(function (w) { return w && !/^\d+$/.test(w); });
    for (var n = parts.length; n >= 1; n--) for (var i = 0; i + n <= parts.length; i++) {
      var j = parts.slice(i, i + n).join('_');
      if (THINGS[j]) return THINGS[j];
    }
    return null;
  }
  I18N.THINGS = THINGS;
  I18N.thingName = function (lang, templateId) { var t = thingOfTemplate(templateId); return t ? t[L(lang) === 'vi' ? 1 : 0] : ''; };
  I18N.ALIVE_KINDS = ALIVE_KINDS.slice();
  // sayAlive(lang, kind) or sayAlive(lang, {kind, templateId?, thing?}): names the picture when it is known
  I18N.sayAlive = function (lang, kind, rng) {
    var thing = '';
    if (kind && typeof kind === 'object') { thing = kind.thing || I18N.thingName(lang, kind.templateId); kind = kind.kind; }
    var k = 'alive.' + kind;
    if (ALIVE_KINDS.indexOf(String(kind)) < 0) k = 'alive.any';
    if (thing && STR.en[k + '.thing']) return I18N.t(lang, k + '.thing', { thing: thing }, rng);
    return I18N.t(lang, k, null, rng);
  };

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
    if (kind === 'blob') kind = 'color';
    if (value == null || value === '') return I18N.t(lang, 'talk.wrong.any');
    var ans = { answer: { kind: kind, value: value } };
    if (kind === 'animal') return animalOf(value) ? I18N.t(lang, 'talk.wrong.animal', ans) : I18N.t(lang, 'talk.wrong', { answer: String(value) });
    if (kind === 'shape' || kind === 'spot') return I18N.t(lang, lang === 'en' ? 'talk.wrong.a' : 'talk.wrong', ans);
    if (kind === 'size') return I18N.t(lang, 'talk.wrong.size', ans);
    if (kind === 'letter') {
      var lv = String(value);
      return I18N.t(lang, lv !== lv.toUpperCase() ? 'talk.wrong.small' : 'talk.wrong.letter', { letter: lv });
    }
    if (kind === 'number' || kind === 'dots' || (kind === 'parity' && num(value) != null))
      return I18N.t(lang, 'talk.wrong.number', { answer: { kind: 'number', value: value } });
    if (kind === 'parity' && lang === 'vi') return I18N.t(lang, 'talk.wrong.number', ans);
    return I18N.t(lang, 'talk.wrong', ans);
  };

  // Text → TTS-friendly text (Voice.say calls this). Display text stays untouched.
  var VI_UP = 'A-ZĂÂĐÊÔƠƯ', VI_LO = 'a-zăâđêôơư';
  var RE_VI_LETTER = new RegExp('(chữ|Chữ) ([' + VI_UP + VI_LO + '])(?![\\p{L}\\p{N}])', 'gu');
  I18N.speech = function (lang, text) {
    lang = L(lang);
    var s = String(text == null ? '' : text);
    s = s.replace(/[…]/g, '.').replace(/[›»«]/g, ',').replace(/\s+—\s+/g, ', ');
    if (lang === 'en') {
      s = s.replace(/\b(letter|Letter|big|Big|small|Small) ([A-Za-z])(?![A-Za-z’'])/g, function (m, w, ch) {
        return w + ' ' + (LETTER_SPEECH_EN[ch.toUpperCase()] || ch);
      });
      s = s.replace(/(^|[\s!?.,])([A-Z]) is for\b/g, function (m, pre, ch) { return pre + LETTER_SPEECH_EN[ch] + ' is for'; });
      s = s.replace(/\bstarts with ([A-Z])\b/g, function (m, ch) { return 'starts with ' + LETTER_SPEECH_EN[ch]; });
      s = s.replace(/\bListen: ([A-Z])!/g, function (m, ch) { return 'Listen: ' + LETTER_SPEECH_EN[ch] + '!'; });
      s = s.replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2').replace(/(\d)\s*[−\-]\s*(\d)/g, '$1 minus $2')
        .replace(/\s=\s/g, ' equals ');
    } else {
      s = s.replace(RE_VI_LETTER, function (m, w, ch) { return w + ' ' + (LETTER_VI[ch.toUpperCase()] || ch.toLowerCase()); });
      s = s.replace(/(\d)\s*\+\s*(\d)/g, '$1 cộng $2').replace(/(\d)\s*[−\-]\s*(\d)/g, '$1 trừ $2')
        .replace(/\s=\s/g, ' bằng ');
      // Vietnamese voices read the Latin "Kiki" as one clipped syllable; "Ki Ki" sounds like the name
      s = s.replace(/\bKiki\b/g, 'Ki Ki');
    }
    return s.replace(/\s{2,}/g, ' ').trim();
  };

  KC.I18N = I18N;
})(window.KC = window.KC || {});
