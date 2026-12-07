/* Tobi's Chalk Dots · Nhím Tobi Nối Chấm Phấn — TC.I18N (English + Vietnamese).
 * Tobi (EN "Tobi"; VI titles "Nhím Tobi", lines "Tobi"; Vietnamese TTS says "Tô Bi") is a cheerful little hedgehog with
 * a striped scarf and a fat stick of white chalk. On a café chalkboard the child connects the dots (tap the next dot or
 * draw a line to it); the closing line makes the hidden picture bloom in colour and come alive.
 *
 *   TC.I18N.t(lang, key, params, rng?)          → string (variants picked with rng.next()/rng()/Math.random)
 *   TC.I18N.name(lang, kind, value, opts?)      → display + spoken name. kinds: color (vi "màu đỏ"), hue (bare colour,
 *                                                 vi "đỏ"), shape, size, animal (opts {size}), word (animal / picture
 *                                                 without classifier), pic (picture: "bus" / "xe buýt"), part, spot,
 *                                                 clue ("Who says meow?"), number, dots, letter, text, sum, diff, parity
 *   TC.I18N.words(lang, kind, value)            → accepted spoken forms (lower-case, + no-diacritic forms, digits)
 *   TC.I18N.phrase(lang, thing)                 → a thing for a sentence: "the circle", "letter D", "small b", "number five"
 *   TC.I18N.dotPhrase(lang, thing)              → a DOT named for a sentence: "the red dot", "the big star", "the cat",
 *                                                 "number two", "letter C" / "chấm màu đỏ", "hình ngôi sao to", "con mèo",
 *                                                 "số hai", "chữ C".  thing = {nameKind, nameValue, size?, color?, shape?}
 *                                                 | a dot label {kind, value, size?, color?}
 *   Game lines (one helper per world event, DESIGN §5.2 — docs/VOICE.md has the table):
 *   TC.I18N.sayConnect(lang, ev, rng?)          → `connect {label}` names the label: "Red!", "Two!", "The cat!", "Big star!"
 *   TC.I18N.sayWrong(lang, ev, rng?)            → `wrong {got, want}`: "That’s the blue dot. Let’s find the red dot!"
 *   TC.I18N.sayNotYet(lang, ev, rng?)           → `notYet` (+ main passes want): "Not yet! First the red dot."
 *   TC.I18N.sayReveal(lang, ev|name, rng?)      → `reveal {name}`: "What is it? … It’s a bus!"
 *   TC.I18N.sayAlive(lang, {kind, name}, rng?)  → `alive {kind}`: "Bye-bye, bus! Beep beep!"
 *   TC.I18N.sayCount(lang, i)                   → "One!" … "Twenty!"
 *   TC.I18N.talkWrong(lang, choice)             → gentle "It is X! Good try!" for a missed Talk-time answer
 *   TC.I18N.speech(lang, text)                  → text tuned for TTS (letter names, + − =, vi "Tobi" → "Tô Bi")
 *   TC.I18N.picName(lang, nameOrTemplateId)     → "bus" / "xe buýt" ('' when unknown)
 *   TC.I18N.setChild(name)  has(lang, key)  keys(lang)  raw(lang, key)  langs  PARAMS  PROMPTS  TOPICS  CITY_ANIMALS  PICS
 *
 * Params: values may be RAW ({color:'red'}, {animal:'cat'}, {pic:'bus'}) — keys named like a name kind are named
 * automatically; an object {kind, value} or {nameKind, nameValue} is replaced by its name / dot phrase.
 * Derived params: {hue} from color, {word} and {clue} from animal, {lower} from letter (or {small}), {expr} from a,b,
 * {num} (number word) from n, p.seq {value}/{start} as number words or letters.
 * Keys with required params (PARAMS) fall back to a generic key when a param is missing (never "the !" on screen).
 * Optional params ({color} in p.shapes …) simply vanish when missing. {child}: if the child's name is empty, variants
 * containing {child} are skipped.
 * p.seq routes itself: params {kind 'number'|'letter', value, first?, start?} → p.seq / p.seq.first / p.seq.letter /
 * p.seq.letterFirst ("Start at one! Where is two?", "Now three!", "Now C!"). start defaults to value − 1 / the letter before.
 */
(function (TC) {
  'use strict';

  var LANGS = ['en', 'vi'];
  var CITY_ANIMALS = ['cat', 'dog', 'bird', 'duck', 'mouse', 'rabbit', 'squirrel', 'frog'];
  var SPOTS = ['balloon', 'flower', 'apple', 'bun'];

  // ---------------------------------------------------------------- picture names (reveal / alive lines)
  // [en, vi] — EN without article (lines add "a"/"an"), VI with its classifier. Every pictures.js template `name` needs an
  // entry (tested). PIC_ALIAS maps template ids / spellings to these keys.
  var PICS = {
    bus: ['bus', 'xe buýt'], taxi: ['taxi', 'xe taxi'], car: ['car', 'xe ô tô'], firetruck: ['fire truck', 'xe cứu hỏa'],
    icecream: ['ice-cream cart', 'xe kem'], house: ['house', 'ngôi nhà'], shop: ['shop', 'cửa hàng'],
    balloon: ['hot-air balloon', 'khinh khí cầu'], kite: ['kite', 'con diều'], scooter: ['scooter', 'xe máy'],
    tram: ['tram', 'xe điện'], tree: ['tree', 'cái cây'], truck: ['truck', 'xe tải'], van: ['van', 'xe tải nhỏ'],
    bike: ['bike', 'xe đạp'], train: ['train', 'tàu hỏa'], plane: ['airplane', 'máy bay'], helicopter: ['helicopter', 'máy bay trực thăng'],
    rocket: ['rocket', 'tên lửa'], partyhat: ['party hat', 'mũ sinh nhật'], cone: ['traffic cone', 'cọc tiêu giao thông'],
    pizza: ['pizza slice', 'miếng pizza'], boat: ['boat', 'con thuyền'], sailboat: ['sailboat', 'thuyền buồm'], ship: ['ship', 'con tàu'],
    ambulance: ['ambulance', 'xe cứu thương'], police: ['police car', 'xe cảnh sát'],
    cat: ['cat', 'con mèo'], dog: ['dog', 'con chó'], bird: ['bird', 'con chim'], duck: ['duck', 'con vịt'], mouse: ['mouse', 'con chuột'],
    rabbit: ['bunny', 'con thỏ'], squirrel: ['squirrel', 'con sóc'], frog: ['frog', 'con ếch'], pigeon: ['pigeon', 'chim bồ câu'],
    snail: ['snail', 'con ốc sên'], butterfly: ['butterfly', 'con bướm'], hedgehog: ['hedgehog', 'con nhím'], owl: ['owl', 'con cú'],
    ladybug: ['ladybug', 'con bọ rùa'], fish: ['fish', 'con cá'], turtle: ['turtle', 'con rùa'],
    umbrella: ['umbrella', 'cái ô'], flower: ['flower', 'bông hoa'], star: ['star', 'ngôi sao'], heart: ['heart', 'trái tim'],
    cake: ['cake', 'bánh kem'], cupcake: ['cupcake', 'bánh bông lan'], croissant: ['croissant', 'bánh sừng bò'],
    cup: ['cup', 'cái cốc'], mug: ['mug', 'cái ca'], teapot: ['teapot', 'ấm trà'], apple: ['apple', 'quả táo'],
    pear: ['pear', 'quả lê'], moon: ['moon', 'mặt trăng'], sun: ['sun', 'ông mặt trời'], cloud: ['cloud', 'đám mây'],
    mushroom: ['mushroom', 'cây nấm'], leaf: ['leaf', 'chiếc lá'], bell: ['bell', 'cái chuông'], lamp: ['street lamp', 'cột đèn'],
    bench: ['bench', 'ghế đá'], mailbox: ['mailbox', 'hộp thư'], hat: ['hat', 'cái mũ'], crown: ['crown', 'vương miện'],
    clock: ['clock', 'đồng hồ'], tower: ['tower', 'tòa tháp'], clocktower: ['clock tower', 'tháp đồng hồ'],
    building: ['building', 'tòa nhà'], bakery: ['bakery', 'tiệm bánh'], cafe: ['café', 'quán cà phê'], kiosk: ['kiosk', 'quầy hàng'],
    tent: ['tent', 'cái lều'], castle: ['castle', 'lâu đài'], gift: ['present', 'hộp quà'], key: ['key', 'chìa khóa']
  };
  var PIC_ALIAS = {
    fire_truck: 'firetruck', fireengine: 'firetruck', fire_engine: 'firetruck', ice_cream: 'icecream', icecream_cart: 'icecream',
    ice_cream_cart: 'icecream', hot_air_balloon: 'balloon', hotair: 'balloon', hotair_balloon: 'balloon', air_balloon: 'balloon',
    toy_boat: 'sailboat', sail_boat: 'sailboat', moto: 'scooter', motorbike: 'scooter', bicycle: 'bike', store: 'shop',
    park_tree: 'tree', airplane: 'plane', aeroplane: 'plane', police_car: 'police', bunny: 'rabbit', kitty: 'cat',
    lamppost: 'lamp', lamp_post: 'lamp', street_lamp: 'lamp', clock_tower: 'clocktower', present: 'gift', coffee: 'mug',
    apartment: 'building', apartments: 'building', ladybird: 'ladybug', tea_pot: 'teapot', post_box: 'mailbox'
  };

  // ---------------------------------------------------------------- part names (kept for Talk / robustness)
  var PARTS = {
    body: ['body', 'thân xe'], roof: ['roof', 'mái nhà'], wheels: ['wheels', 'bánh xe'], wheel: ['wheel', 'bánh xe'],
    door: ['door', 'cánh cửa'], doors: ['doors', 'mấy cánh cửa'], window: ['window', 'ô cửa sổ'], windows: ['windows', 'cửa sổ'],
    wall: ['wall', 'bức tường'], awning: ['awning', 'mái che'], ladder: ['ladder', 'cái thang'], cab: ['cab', 'buồng lái'],
    umbrella: ['umbrella', 'cái ô'], cart: ['cart', 'thùng xe'], balloon: ['balloon', 'quả bóng bay'], basket: ['basket', 'cái giỏ'],
    kite: ['kite', 'con diều'], tail: ['tail', 'cái đuôi'], bows: ['bows', 'mấy cái nơ'], trunk: ['trunk', 'thân cây'],
    leaves: ['leaves', 'tán lá'], seat: ['seat', 'yên xe'], chimney: ['chimney', 'ống khói'], sign: ['sign', 'tấm bảng'],
    lamp: ['lamp', 'cái đèn'], flag: ['flag', 'lá cờ'], boat: ['boat', 'con thuyền'], sail: ['sail', 'cánh buồm'],
    stripes: ['stripes', 'mấy cái sọc'], head: ['head', 'cái đầu'], ears: ['ears', 'đôi tai'], paws: ['paws', 'bàn chân'],
    feet: ['feet', 'bàn chân'], legs: ['legs', 'cái chân'], neck: ['neck', 'cái cổ'], tuft: ['tuft', 'chỏm lông'],
    bumps: ['bumps', 'mấy cái bướu'], box: ['box', 'cái hộp'], case: ['case', 'cái tủ'],
    pompom: ['pompom', 'quả bông'], base: ['base', 'cái đế'], crust: ['crust', 'vỏ bánh'], pepperoni: ['pepperoni', 'lát xúc xích']
  };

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
  NAMES.en.pic = {}; NAMES.vi.pic = {};
  Object.keys(PICS).forEach(function (k) { NAMES.en.pic[k] = PICS[k][0]; NAMES.vi.pic[k] = PICS[k][1]; });
  NAMES.en.part = {}; NAMES.vi.part = {};
  Object.keys(PARTS).forEach(function (k) { NAMES.en.part[k] = PARTS[k][0]; NAMES.vi.part[k] = PARTS[k][1]; });
  NAMES.en.spot = { balloon: 'balloon', flower: 'flower', apple: 'apple', bun: 'bun' };
  NAMES.vi.spot = { balloon: 'quả bóng bay', flower: 'bông hoa', apple: 'quả táo', bun: 'cái bánh' };
  NAMES.en.parity = { odd: 'odd', even: 'even' };
  NAMES.vi.parity = { odd: 'lẻ', even: 'chẵn' };
  var SPOT_PLURAL = { balloon: 'balloons', flower: 'flowers', apple: 'apples', bun: 'buns' };
  var GENERIC_SPOT = { en: ['dot', 'dots'], vi: ['chấm', 'chấm'] };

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
  // recognizer homophones ("sea" is how a recognizer writes the letter C)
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
      pic: { bus: ['bus', 'buses'], firetruck: ['fire truck', 'fire engine'], icecream: ['ice cream', 'ice cream cart', 'ice-cream'],
        balloon: ['balloon', 'hot air balloon'], scooter: ['scooter', 'motorbike'], tram: ['tram', 'streetcar', 'trolley'],
        car: ['car', 'auto'], sailboat: ['sailboat', 'boat'], rabbit: ['bunny', 'rabbit'] },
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
      pic: { bus: ['xe buýt', 'xe bus'], car: ['xe ô tô', 'ô tô', 'xe hơi'], firetruck: ['xe cứu hỏa', 'xe chữa cháy'],
        icecream: ['xe kem', 'kem'], scooter: ['xe máy', 'xe tay ga', 'xe scooter'], tram: ['xe điện', 'tàu điện'],
        umbrella: ['cái ô', 'cái dù', 'ô', 'dù'], tree: ['cái cây', 'cây'] },
      parity: { odd: ['lẻ', 'số lẻ', 'lẽ', 'lẹ'], even: ['chẵn', 'số chẵn', 'chặn', 'chắn'] }
    }
  };

  // Default TC.WORDS for the 'initial' topic. content.js may replace it ({en:[{word, initial, animal|pic}], vi:[…]}).
  // vi words are the names WITHOUT the classifier "con"; the vi initial is the Vietnamese letter (ếch → Ê), tone marks dropped.
  var WORD_LIST = {
    en: [['cat', 'cat', 'C'], ['dog', 'dog', 'D'], ['bird', 'bird', 'B'], ['duck', 'duck', 'D'], ['mouse', 'mouse', 'M'],
      ['rabbit', 'rabbit', 'R'], ['squirrel', 'squirrel', 'S'], ['frog', 'frog', 'F']],
    vi: [['mèo', 'cat', 'M'], ['chó', 'dog', 'C'], ['chim', 'bird', 'C'], ['vịt', 'duck', 'V'], ['chuột', 'mouse', 'C'],
      ['thỏ', 'rabbit', 'T'], ['sóc', 'squirrel', 'S'], ['ếch', 'frog', 'Ê']]
  };
  function defaultEntries(lang) {
    return WORD_LIST[lang].map(function (w) { return { id: w[1], word: w[0], animal: w[1], initial: w[2] }; });
  }
  if (!TC.WORDS) {
    TC.WORDS = {};
    LANGS.forEach(function (l) { TC.WORDS[l] = defaultEntries(l); });
  }

  // ---------------------------------------------------------------- strings
  var TOPICS = ['colors', 'shapes', 'size', 'count', 'animals', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
  var NAME_KINDS = ['color', 'hue', 'shape', 'size', 'animal', 'word', 'pic', 'part', 'spot', 'clue', 'number', 'dots', 'letter',
    'text', 'sum', 'diff', 'parity'];
  // prompt keys content.js asks with (DESIGN §5.1) and their REQUIRED params (others are optional)
  var PROMPTS = {
    'p.colors': ['color'], 'p.shapes': ['shape'], 'p.size': ['size', 'shape'], 'p.animals': ['animal', 'clue'],
    'p.lower': ['letter'], 'p.initial': ['word'], 'p.add': ['a', 'b'], 'p.sub': ['a', 'b'], 'p.oddeven': ['parity'],
    'p.seq': ['value']
  };
  var MAX_COUNT = 20;
  var ALIVE_KINDS = ['drive', 'hop', 'fly', 'float', 'glow'];

  var STR = {
    en: {
      'ui.title': 'Tobi\'s Chalk Dots',
      'ui.logo1': 'Tobi\'s',
      'ui.logo2': 'Chalk Dots',
      'ui.subtitle': 'Connect the chalk dots and watch the picture come alive!',
      'ui.tagline': 'Connect the chalk dots and watch the picture come alive!',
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
      'ui.voice': 'Tobi’s voice',
      'ui.mic': 'Answer by voice',
      'ui.done': 'Done',
      'ui.stars': 'Stars',
      'ui.chapter': 'Chapter {n}',
      'ui.allDone': 'All done! {stars} stars',
      'ui.welcome': ['Hi {child}! I am Tobi the hedgehog. Let’s draw with chalk!',
        'Hi! I am Tobi the hedgehog. Let’s draw with chalk!'],
      'ui.micUnsupported': 'Voice answers are not available here. Tap the pictures!',
      'ui.micDenied': 'The microphone is off. Tap the pictures instead!',
      'ui.voiceMissing': 'Tip for parents: add a voice in Settings › Accessibility › Spoken Content › Voices.',
      'ui.tapOrSay': 'Tap or say the answer!',
      'ui.listening': 'Tobi is listening…',
      'ui.tapTobi': 'Tap Tobi to hear it again',
      'ui.tapHint': 'Tap the next dot, or draw a line to it',
      'ui.skip': 'Skip',
      'ui.gallery': 'Our pictures',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Colour Dots',
      'topic.shapes': 'Shape Dots',
      'topic.size': 'Big and Small',
      'topic.count': 'Count the Dots',
      'topic.animals': 'City Animals',
      'topic.letters': 'ABC Dots',
      'topic.lower': 'Big and Small Letters',
      'topic.initial': 'First Letters',
      'topic.add': 'Adding Up',
      'topic.sub': 'Take Away',
      'topic.oddeven': 'Odd and Even',

      'weather.0': 'Good morning, city!',
      'weather.1': 'Sunny noon at the café!',
      'weather.2': 'Pretty pink sunset!',
      'weather.3': 'Good night, city lights!',

      'enter': ['A new board! Let’s draw!', 'Swish, swish! A clean board. Let’s draw!', 'New dots! What will it be?'],

      // ---- prompts (ask) — every one is "find the dot"
      'p.any': ['Let’s connect the dots!', 'Find the next dot!', 'Tap the next dot!'],
      'p.colors': ['{color}! Find the {color} dot!', 'Where is the {color} dot? Let’s draw to it!', 'Let’s find the {color} dot!'],
      'p.shapes': ['Find the {color} {shape}!', 'Where is the {color} {shape}? Draw a line to it!', 'Let’s find the {color} {shape} dot!'],
      'p.size': ['Find the {size} {shape}!', 'Which {shape} is {size}? Find it!', 'Let’s find the {size} {shape} dot!'],
      'p.sizeOne': ['Find the {size} one!', 'Which dot is {size}? Find it!', 'Let’s find the {size} one!'],
      'p.animals': ['{clue} Find the {animal}!', '{clue} Where is the {animal} dot?', '{clue} It’s the {animal}! Find it!'],
      'p.lower': ['Big {letter} has a little friend. Find small {lower}!', 'Find small {lower}! It goes with big {letter}.',
        'Where is small {lower}? Let’s draw to it!'],
      'p.initial': ['{word}! Which letter does {word} start with? Find the dot!', 'Listen: {word}! Find its first letter!',
        'What does {word} start with? Find the letter dot!'],
      'p.add': ['What is {a} + {b}? Find the answer dot!', 'Let’s add! {a} + {b}. Find the answer!',
        'Count it up: {a} + {b}! Which dot is the answer?'],
      'p.sub': ['What is {a} − {b}? Find the answer dot!', 'Take away! {a} − {b}. Find the answer!',
        'Start with {a}, take away {b}! Which dot is the answer?'],
      'p.oddeven': ['Find an {parity} number!', 'Which dot has an {parity} number? Find it!', 'Let’s find an {parity} number!'],
      'p.seq': ['Now {value}!', 'Next is {value}! Where is it?', 'And now {value}!'],
      'p.seq.first': ['Start at {start}! Where is {value}?', 'We start at {start}. Now find {value}!', 'Here is {start}! Where is {value}?'],
      'p.seq.letter': ['Now {value}!', 'Next is {value}! Where is it?', 'And now {value}!'],
      'p.seq.letterFirst': ['{start}, then … {value}! Where is {value}?', 'We start at {start}. Now find {value}!',
        'Here is {start}! Where is {value}?'],

      // the animal clue spoken with p.animals / talk.animals (sound or trait)
      'clue.cat': 'Who says meow?',
      'clue.dog': 'Who says woof woof?',
      'clue.bird': 'Who says tweet tweet?',
      'clue.duck': 'Who says quack quack?',
      'clue.mouse': 'Who says squeak squeak?',
      'clue.frog': 'Who says ribbit?',
      'clue.rabbit': 'Who has long ears?',
      'clue.squirrel': 'Who has a big fluffy tail?',

      // ---- connect: name the label
      'say.connect.color': ['{color}!', '{color}! Zip!', 'Yes, {color}!'],
      'say.connect.shape': ['{size} {color} {shape}!', 'The {size} {color} {shape}!', 'Yes! The {size} {color} {shape}!'],
      'say.connect.animal': ['The {animal}!', 'The {animal}! Hooray!', 'Yes! The {animal}!'],
      'say.connect.letter': ['{letter}!', 'Yes, {letter}!'],
      'say.connect.lower': ['Small {letter}!', 'Yes! Small {letter}!'],
      'say.connect.initial': ['{letter} is for {word}!', 'Yes! {word} starts with {letter}!'],
      'say.connect.sum': ['{expr} is {ans}!', 'Yes! {expr} is {ans}!'],
      'say.connect.parity': ['{num} is {parity}!', 'Yes! {num} is {parity}!'],
      'say.connect.any': ['Zip!', 'Yes!', 'Super!'],

      // ---- kind words: name what was tapped, then the goal (never "wrong")
      'wrong.dot': ['That’s {got}. Let’s find {want}!', 'Hmm, that one is {got}. Where is {want}?',
        'Ooh, {got}! Now let’s look for {want}!'],
      'wrong.seq': ['That’s {got}! First we need {want}.', 'Ooh, {got}! Let’s find {want} first!', 'Hmm, {got} comes later. Where is {want}?'],
      'wrong.math': ['That’s {got}. Let’s count again!', 'Hmm, {got}. Let’s count one more time!', 'That one says {got}. Let’s think again!'],
      'wrong.parity': ['{num} is {parity}! Let’s look for another one!', '{num} is {parity}. Let’s find a different one!'],
      'wrong.initial': ['That’s letter {letter}. Listen again: {word}!', 'Hmm, letter {letter}. Let’s say it slowly: {word}!'],
      'wrong.any': ['Let’s look again!', 'Let’s try another one!', 'Hmm, let’s think again!', 'Keep going, you can do it!'],
      'notYet': ['Not yet! First {want}.', 'Not yet! Let’s find {want} first!', 'Wait a moment! First {want}.'],
      'notYet.any': ['Not yet! One dot at a time!', 'Not yet! Let’s find the next dot first!', 'Wait a moment! One dot at a time!'],
      'already': ['We drew that one already! Find the next dot!', 'That dot is done! Let’s find the next one!',
        'Already done! Where is the next dot?'],
      'dragCancel': ['Draw the line to a dot!', 'Slide your finger all the way to a dot!', 'Draw right to the dot!'],
      'startAtPen': ['Start at the glowing dot!', 'Put your finger on the glowing dot first!', 'Begin at the shiny chalk dot!'],
      'close': ['Let’s close it up!', 'Back to the start! Zip!', 'One more line to close it!'],
      'reveal': ['What is it? … It’s a {pic}!', 'Ooh, what is it? … A {pic}!', 'Look! … It’s a {pic}!'],
      'reveal.any': ['What is it? … Wow, look!', 'Ta-da! Look what we drew!', 'Wow! Look at our picture!'],
      'alive.drive': ['Beep beep! There it goes!', 'Vroom! Off it drives!', 'Bye-bye! Beep beep!'],
      'alive.hop': ['Hop, hop, hop!', 'Boing, boing! Bye-bye!', 'Look! Hop, hop, away!'],
      'alive.fly': ['Flap, flap! Up, up and away!', 'Whoosh! Off to the sky!', 'Bye-bye! Fly high!'],
      'alive.float': ['Up it floats!', 'Up, up, up into the sky!', 'Bye-bye! Float away!'],
      'alive.glow': ['Look, the lights are on!', 'Twinkle, twinkle! So bright!', 'Wow, it’s glowing!'],
      'alive.any': ['Look, it’s alive!', 'Wow! Look at it go!', 'Bye-bye, picture!'],
      // naming the picture: no verb right after {thing}
      'alive.drive.thing': ['Bye-bye, {thing}! Beep beep!', 'Look at your {thing} go, {child}!', 'Vroom! Bye-bye, {thing}!'],
      'alive.hop.thing': ['Bye-bye, {thing}! Hop, hop!', 'Look at your {thing} go, {child}!', 'Boing! Bye-bye, {thing}!'],
      'alive.fly.thing': ['Bye-bye, {thing}! Fly high!', 'Look at your {thing} fly, {child}!', 'Flap, flap! Bye-bye, {thing}!'],
      'alive.float.thing': ['Bye-bye, {thing}! Up, up, up!', 'Look at your {thing} float, {child}!', 'Whoosh! Bye-bye, {thing}!'],
      'alive.glow.thing': ['Bye-bye, {thing}! So bright!', 'Look at your {thing} glow, {child}!', 'Twinkle! Bye-bye, {thing}!'],
      'surprise.pigeon': ['Look! A little pigeon is flying by!', 'Coo! A pigeon! Can you tap it?', 'Look up! A friendly pigeon!'],
      'pigeon.tap': ['Coo coo!', 'Coo coo! Wheee, a loop!', 'Hee hee! A little feather!'],
      'surprise.ladybug': ['Look! A ladybug!', 'A little ladybug on the board! Can you tap it?', 'Psst! Look up! A ladybug!'],
      'bug.tap': ['Wheee! Fly, ladybug!', 'Wheee! A little loop!', 'Hee hee! Fly and come back, ladybug!'],

      'praise': ['Yes!', 'Great job!', 'You got it!', 'Super!', 'Wonderful!', 'Nice one!', 'Hooray!', 'Well done!'],
      'great': ['Great drawing, {child}!', 'You did it, {child}!', 'What a picture!', 'Wow, {child}, super chalk artist!',
        'Hooray! The picture is done!', 'You are so clever!', 'Super dot connector!'],
      'party': ['Look at all our pictures!', 'Hooray! What a busy city!', 'So many pictures!'],
      'hint': ['This one! Tap the glowing dot.', 'Watch the little hand!', 'Tobi will help! This dot!',
        'Look, this dot is glowing!', 'The shiny dot! Tap it!'],
      'idle': ['Let’s draw!', 'Tobi is waiting! Your turn!', 'Tap a dot!', 'I am here, {child}! Let’s draw!',
        'The board wants more lines!', 'Which dot is next?'],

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
      'talk.wrong.any': 'Good try! Let’s keep drawing!',

      'session.done': ['What a busy city! {stars} stars! Hooray!', 'Amazing, {child}! {stars} stars!',
        'So many pictures drawn! {stars} stars!']
    },
    vi: {
      'ui.title': 'Nhím Tobi Nối Chấm Phấn',
      'ui.logo1': 'Nhím Tobi',
      'ui.logo2': 'Nối Chấm Phấn',
      'ui.subtitle': 'Bé nối các chấm phấn, rồi xem bức tranh hiện ra và nhảy múa nhé!',
      'ui.tagline': 'Bé nối các chấm phấn, rồi xem bức tranh hiện ra và nhảy múa nhé!',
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
      'ui.voice': 'Giọng của Tobi',
      'ui.mic': 'Nói để trả lời',
      'ui.done': 'Xong',
      'ui.stars': 'Ngôi sao',
      'ui.chapter': 'Chương {n}',
      'ui.allDone': 'Hoàn thành! {stars} ngôi sao',
      'ui.welcome': ['Chào bé {child}! Mình là nhím Tobi. Mình cùng nối chấm phấn nhé!',
        'Chào bé! Mình là nhím Tobi. Mình cùng nối chấm phấn nhé!'],
      'ui.micUnsupported': 'Máy này chưa nghe được giọng nói. Bé chạm vào hình nhé!',
      'ui.micDenied': 'Micrô đang tắt. Bé chạm vào hình nhé!',
      'ui.voiceMissing': 'Mẹo cho bố mẹ: thêm giọng tiếng Việt trong Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói.',
      'ui.tapOrSay': 'Bé chạm hoặc nói đáp án nhé!',
      'ui.listening': 'Tobi đang nghe…',
      'ui.tapTobi': 'Chạm vào Tobi để nghe lại nhé',
      'ui.tapHint': 'Bé chạm vào chấm tiếp theo, hoặc kéo đường phấn tới đó nhé',
      'ui.skip': 'Bỏ qua',
      'ui.gallery': 'Tranh của bé',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Chấm màu sắc',
      'topic.shapes': 'Chấm hình khối',
      'topic.size': 'To và nhỏ',
      'topic.count': 'Đếm và nối chấm',
      'topic.animals': 'Các con vật trong phố',
      'topic.letters': 'Nối chữ cái',
      'topic.lower': 'Chữ hoa, chữ thường',
      'topic.initial': 'Chữ cái đầu tiên',
      'topic.add': 'Phép cộng',
      'topic.sub': 'Phép trừ',
      'topic.oddeven': 'Số chẵn, số lẻ',

      'weather.0': 'Chào buổi sáng, thành phố ơi!',
      'weather.1': 'Buổi trưa nắng ấm bên quán cà phê!',
      'weather.2': 'Hoàng hôn hồng hồng, đẹp quá!',
      'weather.3': 'Chúc ngủ ngon, phố đêm lung linh!',

      'enter': ['Bảng mới rồi! Mình cùng vẽ nhé!', 'Xoẹt xoẹt! Bảng sạch rồi. Mình vẽ nào!', 'Chấm mới nè! Sẽ là hình gì nhỉ?'],

      'p.any': ['Bé ơi, mình nối chấm nhé!', 'Bé tìm chấm tiếp theo nào!', 'Bé chạm vào chấm tiếp theo nha!'],
      'p.colors': ['{color}! Bé tìm chấm {color} nhé!', 'Bé ơi, chấm {color} ở đâu nhỉ? Mình vẽ tới đó nào!', 'Mình tìm chấm {color} nào!'],
      'p.shapes': ['Bé ơi, tìm {shape} {color} nhé!', '{shape} {color} ở đâu nhỉ? Bé nối tới đó nào!', 'Mình tìm chấm có {shape} {color} nào!'],
      'p.size': ['Bé ơi, tìm {shape} {size} nhé!', '{shape} nào {size} nhỉ? Bé tìm nào!', 'Mình tìm chấm có {shape} {size} nào!'],
      'p.sizeOne': ['Bé ơi, tìm cái {size} nhé!', 'Chấm nào {size} nhỉ? Bé tìm nào!', 'Mình tìm cái {size} nào!'],
      'p.animals': ['{clue} Bé tìm {animal} nhé!', '{clue} Bé ơi, {animal} ở đâu nhỉ? Bé nối tới đó nhé!', '{clue} Là {animal} đó! Bé tìm nào!'],
      'p.lower': ['Bé ơi, chữ {letter} hoa có một bạn nhỏ. Bé tìm chữ {lower} thường nhé!',
        'Bé tìm chữ {lower} thường nào! Bạn ấy đi cùng chữ {letter} hoa đó.', 'Chữ {lower} thường ở đâu nhỉ? Mình vẽ tới đó nào!'],
      'p.initial': ['Bé ơi, {word}! {word} bắt đầu bằng chữ gì? Bé tìm chấm nhé!', 'Bé nghe nè: {word}! Bé tìm chữ cái đầu tiên nào!',
        '{word} bắt đầu bằng chữ gì nhỉ? Bé tìm chấm chữ cái nhé!'],
      'p.add': ['Bé ơi, {a} + {b} bằng mấy? Bé tìm chấm đáp án nhé!', 'Mình cộng nào! {a} + {b}. Bé tìm đáp án nhé!',
        'Bé tính nhé: {a} + {b}! Chấm nào là đáp án?'],
      'p.sub': ['Bé ơi, {a} − {b} bằng mấy? Bé tìm chấm đáp án nhé!', 'Mình trừ nào! {a} − {b}. Bé tìm đáp án nhé!',
        'Có {a}, bớt đi {b}! Chấm nào là đáp án nhỉ?'],
      'p.oddeven': ['Bé ơi, tìm một số {parity} nhé!', 'Chấm nào có số {parity} nhỉ? Bé tìm nào!', 'Mình tìm số {parity} nào!'],
      'p.seq': ['Giờ số {value} nè!', 'Tiếp theo là số {value}! Ở đâu nhỉ?', 'Bé ơi, giờ tới số {value} nhé!'],
      'p.seq.first': ['Bé ơi, mình bắt đầu ở số {start}! Số {value} ở đâu nhỉ?', 'Bắt đầu từ số {start} nè! Bé tìm số {value} nhé!',
        'Đây là số {start}! Số {value} ở đâu nào?'],
      'p.seq.letter': ['Giờ chữ {value} nè!', 'Tiếp theo là chữ {value}! Ở đâu nhỉ?', 'Bé ơi, giờ tới chữ {value} nhé!'],
      'p.seq.letterFirst': ['Bé ơi, chữ {start}, rồi tới … chữ {value}! Chữ {value} ở đâu nhỉ?',
        'Bắt đầu từ chữ {start} nè! Bé tìm chữ {value} nhé!', 'Đây là chữ {start}! Chữ {value} ở đâu nào?'],

      'clue.cat': 'Ai kêu meo meo?',
      'clue.dog': 'Ai kêu gâu gâu?',
      'clue.bird': 'Ai hót chíp chíp?',
      'clue.duck': 'Ai kêu cạp cạp?',
      'clue.mouse': 'Ai kêu chít chít?',
      'clue.frog': 'Ai kêu ộp ộp?',
      'clue.rabbit': 'Bạn nào có đôi tai dài?',
      'clue.squirrel': 'Bạn nào có cái đuôi xù to?',

      'say.connect.color': ['{color}!', '{color} nè!', 'Đúng rồi, {color}!'],
      'say.connect.shape': ['{shape} {color} {size}!', 'Đúng rồi! {shape} {color} {size}!', '{shape} {color} {size} nè!'],
      'say.connect.animal': ['{animal}!', '{animal} nè! Hoan hô!', 'Đúng rồi! {animal}!'],
      'say.connect.letter': ['Chữ {letter}!', 'Đúng rồi, chữ {letter}!'],
      'say.connect.lower': ['Chữ {letter} thường!', 'Đúng rồi! Chữ {letter} thường!'],
      'say.connect.initial': ['Chữ {letter}, {word}!', 'Đúng rồi! {word} bắt đầu bằng chữ {letter}!'],
      'say.connect.sum': ['{expr} bằng {ans}!', 'Đúng rồi! {expr} bằng {ans}!'],
      'say.connect.parity': ['{num} là số {parity}!', 'Đúng rồi! {num} là số {parity}!'],
      'say.connect.any': ['Xoẹt!', 'Đúng rồi!', 'Giỏi quá!'],

      'wrong.dot': ['Đây là {got}. Bé tìm {want} nhé!', 'Ồ, đây là {got}. {want} ở đâu nhỉ?', 'À, {got} đó! Mình tìm {want} nào!'],
      'wrong.seq': ['Đây là {got}! Mình tìm {want} trước nhé!', 'Ồ, {got} nè! Bé tìm {want} trước nào!', '{got} để sau nhé! {want} ở đâu nhỉ?'],
      'wrong.math': ['Đây là {got}. Mình đếm lại nhé!', 'Ồ, {got}. Bé đếm thêm lần nữa nào!', 'Chấm này là {got}. Bé nghĩ thêm chút nhé!'],
      'wrong.parity': ['{num} là số {parity}! Mình tìm số khác nhé!', '{num} là số {parity}. Bé tìm số khác nào!'],
      'wrong.initial': ['Đây là chữ {letter}. Bé nghe lại nè: {word}!', 'Ồ, chữ {letter}. Mình đọc chậm nhé: {word}!'],
      'wrong.any': ['Mình tìm lại nhé!', 'Bé thử chấm khác nào!', 'Bé nghĩ thêm chút nữa nhé!', 'Cố lên, bé làm được mà!'],
      'notYet': ['Từ từ nhé! Trước tiên là {want} nè!', 'Chấm này để sau nha! Mình tìm {want} trước nhé!',
        'Đợi chút nhé! Trước tiên là {want}.'],
      'notYet.any': ['Từ từ nhé! Mình nối từng chấm một nào!', 'Chấm này để sau nha! Bé tìm chấm tiếp theo trước nhé!',
        'Đợi chút nhé! Mình nối từng chấm một!'],
      'already': ['Chấm này nối rồi nè! Bé tìm chấm tiếp theo nhé!', 'Chấm này xong rồi! Mình tìm chấm khác nào!',
        'Nối rồi nè! Chấm tiếp theo ở đâu nhỉ?'],
      'dragCancel': ['Bé kéo đường phấn tới một chấm nhé!', 'Bé trượt ngón tay tới tận chấm nào!', 'Kéo tới chấm luôn nha!'],
      'startAtPen': ['Bắt đầu từ chấm phấn sáng nhé!', 'Bé đặt ngón tay lên chấm phấn sáng trước nha!', 'Mình bắt đầu ở chấm đang sáng nào!'],
      'close': ['Mình nối lại cho kín nhé!', 'Quay về chấm đầu tiên nào! Xoẹt!', 'Thêm một nét nữa là xong nè!'],
      'reveal': ['Là gì đây? … Là {pic}!', 'Ồ, hình gì nhỉ? … Là {pic} nè!', 'Nhìn kìa! … Là {pic}!'],
      'reveal.any': ['Là gì đây? … Oa, nhìn kìa!', 'Ta-da! Nhìn bức tranh mình vẽ nè!', 'Oa! Bức tranh đẹp quá!'],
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
      'surprise.ladybug': ['Nhìn kìa! Một bạn bọ rùa!', 'Có bạn bọ rùa nhỏ trên bảng nè! Bé chạm vào nhé!', 'Bé nhìn lên kìa! Bạn bọ rùa!'],
      'bug.tap': ['Vù vù! Bay đi, bọ rùa ơi!', 'Vù! Bọ rùa nhào một vòng nè!', 'Hi hi! Bọ rùa bay rồi lại về!'],

      'praise': ['Đúng rồi!', 'Giỏi quá!', 'Tuyệt vời!', 'Hoan hô!', 'Bé giỏi lắm!', 'Chính xác!', 'Siêu quá!', 'Hay lắm!'],
      'great': ['Bé {child} vẽ giỏi quá!', 'Hoan hô bé {child}!', 'Bức tranh đẹp quá!', 'Oa, bé {child} là họa sĩ phấn tí hon!',
        'Hoan hô, tranh xong rồi!', 'Bé thông minh quá!', 'Bé nối chấm siêu giỏi!'],
      'party': ['Nhìn tranh của mình nè!', 'Hoan hô! Phố vui quá!', 'Bao nhiêu là tranh đẹp!'],
      'hint': ['Chấm này nè! Bé chạm vào chấm đang sáng nhé.', 'Bé xem bàn tay nhỏ chỉ nè!', 'Tobi giúp bé nhé! Chấm này nè!',
        'Nhìn kìa, chấm này đang sáng lên!', 'Chấm lấp lánh đó! Bé chạm vào nhé!'],
      'idle': ['Mình vẽ tiếp nào!', 'Tobi đang chờ bé nè!', 'Bé chạm vào một chấm nhé!', 'Bé {child} ơi, mình nối tiếp nhé!',
        'Bảng đang chờ thêm nét phấn nè!', 'Chấm nào tiếp theo nhỉ?'],

      'talk.intro': 'Giờ trò chuyện!',
      'talk.colors': 'Cái nào {color} nhỉ?',
      'talk.colorsAny': 'Cái này màu gì nhỉ?',
      'talk.shapes': '{shape} ở đâu nhỉ?',
      'talk.shapesAny': 'Cái này hình gì nhỉ?',
      'talk.size': '{animal} nào {size} nhỉ?',
      'talk.sizeOne': 'Bé chỉ cái nào {size} nhé?',
      'talk.sizeAny': 'Bé chỉ cái nào to nhé?',
      'talk.count': 'Có mấy {spot} nào?',
      'talk.countAny': 'Có mấy chấm nào?',
      'talk.animals': '{clue} Bé chỉ cho Tobi nhé!',
      'talk.animalsAny': 'Đây là con gì nhỉ?',
      'talk.letters': 'Chữ {letter} ở đâu nhỉ?',
      'talk.lettersAny': 'Đây là chữ gì nào?',
      'talk.lower': 'Chữ {lower} thường ở đâu nhỉ? Bạn của chữ {letter} hoa đó!',
      'talk.lowerAny': 'Đây là chữ thường nào nhỉ?',
      'talk.initial': '{word} bắt đầu bằng chữ gì nhỉ?',
      'talk.initialAny': 'Cái này bắt đầu bằng chữ gì nhỉ?',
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
      'talk.wrong.any': 'Bé cố gắng lắm! Mình vẽ tiếp nhé!',

      'session.done': ['Phố vui quá! {stars} ngôi sao!', 'Bé {child} giỏi quá! {stars} ngôi sao!',
        'Bé vẽ bao nhiêu là tranh! {stars} ngôi sao!']
    }
  };
  // count.0 … count.20: "One!" / "Một!" (each dot connected in a counting round)
  LANGS.forEach(function (l) {
    for (var i = 0; i <= MAX_COUNT; i++) {
      var w = NUM[l][i];
      STR[l]['count.' + i] = w.charAt(0).toUpperCase() + w.slice(1) + '!';
    }
  });

  // required params → fallback key when one is missing (checked AFTER derived params are filled in)
  var NEEDS = {
    'p.sizeOne': ['size'], 'p.seq.first': ['start', 'value'], 'p.seq.letter': ['value'], 'p.seq.letterFirst': ['start', 'value'],
    'say.connect.color': ['color'], 'say.connect.shape': ['shape'], 'say.connect.animal': ['animal'],
    'say.connect.letter': ['letter'], 'say.connect.lower': ['letter'], 'say.connect.initial': ['letter', 'word'],
    'say.connect.sum': ['expr', 'ans'], 'say.connect.parity': ['num', 'parity'],
    'wrong.dot': ['got', 'want'], 'wrong.seq': ['got', 'want'], 'wrong.math': ['got'], 'wrong.parity': ['num', 'parity'],
    'wrong.initial': ['letter', 'word'], 'notYet': ['want'], 'reveal': ['pic'],
    'talk.colors': ['color'], 'talk.shapes': ['shape'], 'talk.size': ['size', 'animal'], 'talk.sizeOne': ['size'],
    'talk.count': ['spot'], 'talk.animals': ['animal'], 'talk.letters': ['letter'], 'talk.lower': ['letter'],
    'talk.initial': ['word'], 'talk.add': ['a', 'b'], 'talk.sub': ['a', 'b'], 'talk.oddeven': ['parity'],
    'talk.wrong': ['answer'], 'talk.wrong.a': ['answer'], 'talk.wrong.animal': ['answer'], 'talk.wrong.size': ['answer'],
    'talk.wrong.letter': ['letter'], 'talk.wrong.small': ['letter'], 'talk.wrong.number': ['answer']
  };
  ALIVE_KINDS.forEach(function (k) { NEEDS['alive.' + k + '.thing'] = ['thing']; });
  Object.keys(PROMPTS).forEach(function (k) { NEEDS[k] = PROMPTS[k]; });
  var FALLBACK = { 'p.size': 'p.sizeOne', 'p.seq.first': 'p.seq', 'p.seq.letterFirst': 'p.seq.letter', 'notYet': 'notYet.any',
    'reveal': 'reveal.any',
    'talk.colors': 'talk.colorsAny', 'talk.shapes': 'talk.shapesAny', 'talk.size': 'talk.sizeOne', 'talk.sizeOne': 'talk.sizeAny',
    'talk.count': 'talk.countAny', 'talk.animals': 'talk.animalsAny', 'talk.letters': 'talk.lettersAny',
    'talk.lower': 'talk.lowerAny', 'talk.initial': 'talk.initialAny', 'talk.add': 'talk.calc', 'talk.sub': 'talk.calc',
    'talk.oddeven': 'talk.oddevenAny' };
  ALIVE_KINDS.forEach(function (k) { FALLBACK['alive.' + k + '.thing'] = 'alive.' + k; });
  Object.keys(NEEDS).forEach(function (k) {
    if (FALLBACK[k]) return;
    if (/^p\./.test(k)) FALLBACK[k] = 'p.any';
    else if (/^say\.connect\./.test(k)) FALLBACK[k] = 'say.connect.any';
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
    return String(s).replace(/^(\s*[“"'(¡¿…. ]*)(\p{Ll})/u, function (m, pre, ch) { return pre + ch.toUpperCase(); });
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
  // picture name key from a template id / name ("fire_truck" → firetruck, "red_bus_2" → bus); null when unknown
  function picKey(v) {
    if (v && typeof v === 'object') v = v.name != null ? v.name : v.templateId != null ? v.templateId : rawVal(v);
    if (v == null || v === '') return null;
    var k = keyOfVal(v);
    if (PICS[k]) return k;
    if (PIC_ALIAS[k]) return PIC_ALIAS[k];
    var j = k.replace(/_/g, '');
    if (PICS[j]) return j;
    if (PIC_ALIAS[j]) return PIC_ALIAS[j];
    var parts = k.split('_').filter(function (w) { return w && !/^\d+$/.test(w); });
    for (var n = parts.length; n >= 1; n--) for (var i = 0; i + n <= parts.length; i++) {
      var s = parts.slice(i, i + n).join('_');
      if (PICS[s]) return s;
      if (PIC_ALIAS[s]) return PIC_ALIAS[s];
    }
    return null;
  }
  function partOf(v) {
    var s = keyOfVal(v);
    if (NAMES.en.part[s] != null) return s;
    var t = s.replace(/_/g, '');
    return NAMES.en.part[t] != null ? t : null;
  }
  function spotOf(v) {
    var s = keyOfVal(v);
    if (NAMES.en.spot[s] != null) return s;
    s = s.replace(/s$/, '');
    return NAMES.en.spot[s] != null ? s : null;
  }
  // the animal's clue question ("Who says meow?" / "Ai kêu meo meo?") — null for an unknown animal
  function clueOf(lang, v) { var a = animalOf(v); return a ? STR[lang]['clue.' + a] : null; }
  function spotName(lang, s, n) {
    if (!s) return GENERIC_SPOT[lang][n === 1 ? 0 : 1];
    if (lang === 'vi') return NAMES.vi.spot[s];
    return n != null && n !== 1 ? SPOT_PLURAL[s] : NAMES.en.spot[s];
  }

  // ---- words for the 'initial' topic: tolerant of whatever shape content.js gives TC.WORDS
  function normEntry(e, lang) {
    if (e == null) return null;
    if (typeof e === 'string') return { word: e, id: e };
    if (typeof e !== 'object') return null;
    var w = e[lang], out = { id: e.id, animal: e.animal, pic: e.pic, initial: e.initial, word: e.word };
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
    var src = TC.WORDS, list = [];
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
      if (e.word === s || String(e.id) === s || e.animal === s || (e.pic && e.pic === s)) return e;
    }
    return null;
  }
  // a word as said in a sentence: an entry's word, an animal without "con", a picture ("bus" / "xe buýt"), or the raw text
  function wordName(lang, v) {
    var e = findEntry(lang, v);
    if (e) return e.word;
    var a = animalOf(v);
    if (a) return NAMES[lang].word[a];
    var r = rawVal(v);
    var pk = picKey(r);
    if (pk && keyOfVal(r) === pk || pk && PIC_ALIAS[keyOfVal(r)]) return NAMES[lang].pic[pk];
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
      case 'pic': case 'thing': {
        var pk = picKey(value);
        return pk ? NAMES[lang].pic[pk] : String(value == null ? '' : value).replace(/_/g, ' ');
      }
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
        return p ? NAMES[lang].part[p] : String(value == null ? '' : value).replace(/_/g, ' ');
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

  // a Talk-time choice / picture thing → [kind, value]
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
      case 'pic': return ['pic', t.name != null ? t.name : t.value];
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
      case 'pic': {
        var pk = picKey(value);
        if (!pk) return addForms(out, [String(value).replace(/_/g, ' ')]);
        var pn = NAMES[lang].pic[pk], pf = [pn];
        if (lang === 'vi') pf.push(pn.replace(/^(con|cái|chiếc|quả|bông|ngôi|cây) /, ''));
        return addForms(out, pf.concat(WORDS[lang].pic[pk] || []));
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
        return addForms(out, [NAMES[lang].part[pt]]);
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
  // thing = {nameKind, nameValue, size?, color?, shape?, animal?} | a dot label {kind, value, size?, color?}
  function thingOf(a, b) {
    if (typeof a === 'string') return { k: a, v: b };
    var t = obj(a);
    if (t.label && typeof t.label === 'object' && t.nameKind == null && t.kind == null) t = t.label;
    return { k: t.nameKind != null ? t.nameKind : t.kind, v: t.nameValue != null ? t.nameValue : t.value,
      size: t.size, color: t.color, shape: t.shape, animal: t.animal, text: t.text };
  }
  function shapeWords(lang, th) {   // "big red star" / "hình ngôi sao màu đỏ to"
    var sh = th.k === 'shape' ? th.v : th.shape, sz = th.k === 'size' ? th.v : th.size;
    var szN = sizeOf(sz) ? name(lang, 'size', sz) : '', colN = th.color ? name(lang, 'color', th.color) : '';
    if (!sh) return null;
    var shN = name(lang, 'shape', sh);
    return (lang === 'vi' ? [shN, colN, szN] : [szN, colN, shN]).filter(Boolean).join(' ');
  }
  function phraseOf(lang, th) {
    var vi = lang === 'vi', k = th.k, v = th.v, out = '';
    switch (k) {
      case 'color': case 'hue': out = name(lang, 'color', v); break;
      case 'shape': out = vi ? shapeWords(lang, th) : 'the ' + shapeWords(lang, th); break;
      case 'animal': case 'word':
        out = vi ? name(lang, 'animal', v, { size: th.size }) : 'the ' + name(lang, 'animal', v, { size: th.size }); break;
      case 'pic': out = vi ? name(lang, 'pic', v) : 'the ' + name(lang, 'pic', v); break;
      case 'size': {
        var a = animalOf(th.animal);
        if (th.shape) out = vi ? shapeWords(lang, th) : 'the ' + shapeWords(lang, th);
        else if (a) out = vi ? name(lang, 'animal', a, { size: v }) : 'the ' + name(lang, 'animal', a, { size: v });
        else out = vi ? 'cái ' + name(lang, 'size', v) : 'the ' + name(lang, 'size', v) + ' one';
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
  // a DOT named for a sentence: colours say "dot" ("the red dot" / "chấm màu đỏ"), the rest as phraseOf
  function dotPhrase(lang, th) {
    if ((th.k === 'color' || th.k === 'hue') && th.v != null && th.v !== '')
      return lang === 'vi' ? 'chấm ' + name(lang, 'color', th.v) : 'the ' + name(lang, 'color', th.v) + ' dot';
    return phraseOf(lang, th);
  }
  // a seq label for a sentence: EN "four" / "C", VI "số bốn" / "chữ C"
  function seqWord(lang, th) {
    var v = th.v != null ? th.v : th.text, n = num(v);
    if (n != null) return lang === 'vi' ? 'số ' + numberName(lang, n) : numberName(lang, n);
    if (v == null || v === '') return '';
    return lang === 'vi' ? 'chữ ' + v : String(v);
  }

  // ---------------------------------------------------------------- t()
  var I18N = { langs: LANGS.slice(), child: '' };

  function prevLetter(s) {
    var c = String(s).toUpperCase().charCodeAt(0);
    if (!(c > 65 && c <= 90)) return null;
    var p = String.fromCharCode(c - 1);
    return String(s) === String(s).toUpperCase() ? p : p.toLowerCase();
  }
  // p.seq {kind, value, first?, start?} → the right sub-key with {value}/{start} as words / letters
  function routeSeq(lang, params) {
    var p = obj(params), v = rawVal(p.value), kind = p.kind;
    if (v == null || v === '') return { key: 'p.seq', params: p };
    if (kind !== 'letter' && kind !== 'number') kind = num(v) != null ? 'number' : 'letter';
    var first = p.first === true || p.first === 1 || p.first === 'true';
    var st = p.start != null ? rawVal(p.start) : null, out = {}, k;
    for (k in p) if (Object.prototype.hasOwnProperty.call(p, k)) out[k] = p[k];
    if (kind === 'number') {
      var n = num(v);
      if (n == null) return { key: 'p.seq', params: {} };
      if (st == null || num(st) == null) st = n - 1;
      out.value = numberName(lang, n);
      out.start = num(st) != null && num(st) >= 0 ? numberName(lang, num(st)) : '';
      return { key: first ? 'p.seq.first' : 'p.seq', params: out };
    }
    out.value = String(v);
    if (st == null || !isLetter(String(st))) st = prevLetter(v);
    out.start = st == null ? '' : String(st);
    return { key: first ? 'p.seq.letterFirst' : 'p.seq.letter', params: out };
  }

  function derive(lang, params, key) {
    var p = {}, k;
    if (params && typeof params === 'object') for (k in params) if (Object.prototype.hasOwnProperty.call(params, k)) p[k] = params[k];
    key = key || '';
    if (!present(p.hue) && present(p.color)) p.hue = name(lang, 'hue', rawVal(p.color));
    if (present(p.animal) && animalOf(p.animal) && !present(p.word)) p.word = wordName(lang, animalOf(p.animal));
    if (present(p.word)) p.word = wordName(lang, p.word);
    if (!present(p.clue) && present(p.animal) && animalOf(p.animal)) p.clue = clueOf(lang, p.animal);
    if (!present(p.letter) && present(p.text) && isLetter(String(rawVal(p.text)))) p.letter = String(rawVal(p.text));
    if (present(p.letter)) {
      p.letter = String(rawVal(p.letter));
      if (/^(p|talk)\.lower$/.test(key)) {
        if (present(p.small)) p.lower = String(rawVal(p.small));
        p.lower = (present(p.lower) ? String(rawVal(p.lower)) : p.letter).toLowerCase();
        p.letter = p.letter.toUpperCase();
      }
      if (!present(p.lower)) p.lower = p.letter.toLowerCase();
    }
    if (present(p.lower)) p.lower = String(rawVal(p.lower));
    if (!present(p.expr)) {
      var ex = present(p.text) && splitOp(rawVal(p.text)) ? rawVal(p.text) : present(p.sum) ? rawVal(p.sum) :
        present(p.diff) ? rawVal(p.diff) : null;
      if (ex == null && present(p.a) && present(p.b) && present(p.op)) ex = rawVal(p.a) + rawVal(p.op) + rawVal(p.b);
      if (ex != null) p.expr = exprText(ex);
    } else p.expr = exprText(rawVal(p.expr));
    if (present(p.a)) p.a = String(rawVal(p.a));
    if (present(p.b)) p.b = String(rawVal(p.b));
    var c = present(p.n) ? num(p.n) : null;
    if (!present(p.num) && c != null) p.num = numberName(lang, c);
    if (present(p.n) && typeof p.n === 'object') p.n = c != null ? c : '';
    // {spot}: plural-aware with n (talk questions always plural)
    var sn = /^talk\./.test(key) ? 2 : (c != null ? c : 2);
    if (present(p.spot)) {
      var sid = spotOf(rawVal(p.spot));
      p.spot = sid ? spotName(lang, sid, sn) : String(rawVal(p.spot)).replace(/_/g, ' ');
    }
    // {got}/{want}/{label} objects → dot phrases
    ['got', 'want', 'label'].forEach(function (q) {
      if (p[q] && typeof p[q] === 'object') p[q] = present(p[q]) ? dotPhrase(lang, thingOf(p[q])) : '';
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
      case 'color': case 'shape': case 'size': case 'animal': case 'parity': case 'part': case 'pic': case 'thing':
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
    out = out.replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').replace(/,\s*([!?.])/g, '$1')
      .replace(/(^|[.!?]\s*)—\s*/g, '$1').replace(/\s—\s*([!?.])/g, '$1').trim();
    if (lang === 'en') out = anFix(out);
    out = out.replace(/([.!?]\s+)(\p{Ll})/gu, function (m, pre, ch) { return pre + ch.toUpperCase(); });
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
    if (key === 'p.seq') { var rt = routeSeq(lang, params); key = rt.key; params = rt.params; }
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
  I18N.dotPhrase = function (lang, a, b) { return dotPhrase(L(lang), thingOf(a, b)); };
  I18N.choiceWords = function (lang, choice) { return words(lang, choice); };   // Talk choice {id, thing} → spoken forms
  I18N.kindValue = kvOf;
  I18N.picKey = picKey;
  I18N.picName = function (lang, v) { var k = picKey(v); return k ? NAMES[L(lang)].pic[k] : ''; };
  I18N.thingName = I18N.picName;
  I18N.TOPICS = TOPICS.slice();
  I18N.CITY_ANIMALS = CITY_ANIMALS.slice();
  I18N.SPOTS = SPOTS.slice();
  I18N.PICS = PICS;
  I18N.THINGS = PICS;
  I18N.PIC_ALIAS = PIC_ALIAS;
  I18N.PART_NAMES = Object.keys(PARTS);
  I18N.NAME_KINDS = NAME_KINDS.slice();
  I18N.PROMPTS = PROMPTS;
  I18N.PARAMS = NEEDS;
  I18N.NAME_TABLE = NAMES;
  I18N.LETTER_VI = LETTER_VI;
  I18N.WORD_LIST = WORD_LIST;
  I18N.MAX_COUNT = MAX_COUNT;
  I18N.ALIVE_KINDS = ALIVE_KINDS.slice();

  // ---------------------------------------------------------------- game lines (one helper per world event)
  // the label of a world event: ev.label {kind, value, color?, size?} | ev.dot.label | ev.nameKind/nameValue
  function labelOf(ev) {
    ev = obj(ev);
    var lb = ev.label && typeof ev.label === 'object' ? ev.label : (ev.dot && ev.dot.label) || null;
    if (lb) return { k: lb.kind != null ? lb.kind : lb.nameKind, v: lb.value != null ? lb.value : lb.nameValue,
      color: lb.color, size: lb.size, shape: lb.shape };
    return { k: ev.nameKind, v: ev.nameValue, color: ev.color, size: ev.size };
  }

  // `connect {label, n, total, last}` + main adds topic / params → names the label: "Red!", "Two!", "The cat!", "Big star!"
  I18N.sayConnect = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var lb = labelOf(ev), topic = ev.topic, pr = obj(ev.params), n = num(lb.v);
    switch (lb.k) {
      case 'color': case 'hue': return I18N.t(lang, 'say.connect.color', { color: lb.v }, rng);
      case 'shape': return I18N.t(lang, 'say.connect.shape', { shape: lb.v, color: lb.color, size: sizeOf(lb.size) ? lb.size : null }, rng);
      case 'size': return I18N.t(lang, 'say.connect.shape', { shape: lb.shape, size: lb.v, color: lb.color }, rng);
      case 'animal': return I18N.t(lang, 'say.connect.animal', { animal: lb.v }, rng);
      case 'letter': case 'text': {
        var s = lb.v == null ? '' : String(lb.v);
        if (n != null) break;
        if (topic === 'initial') {
          var w = present(pr.word) ? pr.word : null;
          if (w) return I18N.t(lang, 'say.connect.initial', { letter: s.toUpperCase(), word: w }, rng);
        }
        if (s && s !== s.toUpperCase()) return I18N.t(lang, 'say.connect.lower', { letter: s }, rng);
        return I18N.t(lang, 'say.connect.letter', { letter: s }, rng);
      }
    }
    if (n != null) {
      if (topic === 'oddeven') return I18N.t(lang, 'say.connect.parity', { n: n, parity: n % 2 ? 'odd' : 'even' }, rng);
      if (topic === 'add' || topic === 'sub') {
        var a = num(pr.a), b = num(pr.b);
        if (a != null && b != null) return I18N.t(lang, 'say.connect.sum', { expr: a + (topic === 'add' ? '+' : '−') + b, ans: numberName(lang, n) }, rng);
      }
      return I18N.sayCount(lang, n);
    }
    return I18N.t(lang, 'say.connect.any', null, rng);
  };

  // `wrong {kind:'dot', got:{nameKind,nameValue,…}, want:{…}}` (+ topic) → names what was tapped, then the goal.
  // Maths never names the right answer; seq: "That’s four! First we need two."; initial never says the letter.
  I18N.sayWrong = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var got = thingOf(ev.got), want = thingOf(ev.want), topic = ev.topic, pr = obj(ev.params);
    var gv = got.v != null ? got.v : got.text, gn = num(gv);
    if (topic === 'add' || topic === 'sub' || want.k === 'sum' || want.k === 'diff')
      return I18N.t(lang, 'wrong.math', { got: gv != null ? (gn != null ? phraseOf(lang, { k: 'number', v: gn }) : phraseOf(lang, got)) : null }, rng);
    if ((topic === 'oddeven' || want.k === 'parity') && gn != null)
      return I18N.t(lang, 'wrong.parity', { n: gn, parity: gn % 2 ? 'odd' : 'even' }, rng);
    if (topic === 'initial') {
      var w = present(pr.word) ? pr.word : null;
      if (w && gv != null) return I18N.t(lang, 'wrong.initial', { letter: String(gv).toUpperCase(), word: w }, rng);
      return I18N.t(lang, 'wrong.any', null, rng);
    }
    if (ev.mode === 'seq' || topic === 'count' || topic === 'letters') {
      if (gv != null && want.v != null) return I18N.t(lang, 'wrong.seq', { got: seqWord(lang, got), want: seqWord(lang, want) }, rng);
    }
    if (got.k && gv != null && want.k && want.v != null) {
      var gp = dotPhrase(lang, got), wp = dotPhrase(lang, want);
      if (gp === wp) return I18N.t(lang, 'wrong.any', null, rng);
      return I18N.t(lang, 'wrong.dot', { got: gp, want: wp }, rng);
    }
    return I18N.t(lang, 'wrong.any', null, rng);
  };

  // `notYet` — main passes the current target as `want` ({nameKind, nameValue} of the step) → "Not yet! First the red dot."
  I18N.sayNotYet = function (lang, ev, rng) {
    lang = L(lang);
    ev = obj(ev);
    var w = ev.want || ev.target || null;
    if (w && typeof w === 'object') {
      var th = thingOf(w);
      if (th.k && th.v != null && th.v !== '') return I18N.t(lang, 'notYet', { want: dotPhrase(lang, th) }, rng);
    }
    return I18N.t(lang, 'notYet.any', null, rng);
  };

  // `reveal {name}` → "What is it? … It’s a bus!" (unknown picture → a nameless "Ta-da!")
  I18N.sayReveal = function (lang, ev, rng) {
    var v = ev && typeof ev === 'object' ? (ev.name != null ? ev.name : ev.pic != null ? ev.pic : ev.templateId) : ev;
    var k = picKey(v);
    return k ? I18N.t(lang, 'reveal', { pic: k }, rng) : I18N.t(lang, 'reveal.any', null, rng);
  };

  // sayAlive(lang, kind) or sayAlive(lang, {kind, name?|templateId?|thing?}): names the picture when it is known
  I18N.sayAlive = function (lang, kind, rng) {
    var thing = '';
    if (kind && typeof kind === 'object') {
      thing = kind.thing || I18N.picName(lang, kind.name != null ? kind.name : kind.templateId);
      kind = kind.kind;
    }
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
    if (kind === 'shape' || kind === 'spot' || kind === 'pic') return I18N.t(lang, lang === 'en' ? 'talk.wrong.a' : 'talk.wrong', ans);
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
  // Two lines said as ONE ("Three! … Now four!"): counting rounds join the count word and the next prompt, so the voice
  // queue never drops a count word (the speech helper turns "! … " into a short pause)
  I18N.joinLines = function (lang, a, b) {
    a = String(a == null ? '' : a).trim(); b = String(b == null ? '' : b).trim();
    if (!a || !b) return a || b;
    return a + (/[!?.…]$/.test(a) ? ' … ' : '! … ') + b;
  };

  I18N.speech = function (lang, text) {
    lang = L(lang);
    var s = String(text == null ? '' : text);
    // "What is it? … It’s a bus!" → a pause; "A, then … B!" → "A, then, B!"
    s = s.replace(/([!?.,])\s*…\s*/g, '$1 ').replace(/\s*…\s*/g, ', ').replace(/[›»«]/g, ',').replace(/\s+—\s+/g, ', ');
    if (lang === 'en') {
      s = s.replace(/\b(letter|Letter|big|Big|small|Small) ([A-Za-z])(?![A-Za-z’'])/g, function (m, w, ch) {
        return w + ' ' + (LETTER_SPEECH_EN[ch.toUpperCase()] || ch);
      });
      s = s.replace(/(^|[\s!?.,])([A-Z]) is for\b/g, function (m, pre, ch) { return pre + LETTER_SPEECH_EN[ch] + ' is for'; });
      s = s.replace(/\bstarts with ([A-Z])\b/g, function (m, ch) { return 'starts with ' + LETTER_SPEECH_EN[ch]; });
      // a lone capital letter before punctuation ("Now C!", "Start at A!", "A, then … B!") is a letter name
      s = s.replace(/(^|[\s“"(])([A-Z])(?=[!?.,;:]|$)/g, function (m, pre, ch) { return pre + LETTER_SPEECH_EN[ch]; });
      s = s.replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2').replace(/(\d)\s*[−\-]\s*(\d)/g, '$1 minus $2')
        .replace(/\s=\s/g, ' equals ');
    } else {
      s = s.replace(RE_VI_LETTER, function (m, w, ch) { return w + ' ' + (LETTER_VI[ch.toUpperCase()] || ch.toLowerCase()); });
      s = s.replace(/(\d)\s*\+\s*(\d)/g, '$1 cộng $2').replace(/(\d)\s*[−\-]\s*(\d)/g, '$1 trừ $2')
        .replace(/\s=\s/g, ' bằng ');
      // Vietnamese voices read the Latin "Tobi" as one clipped syllable; "Tô Bi" sounds like the name
      s = s.replace(/\bTobi\b/g, 'Tô Bi');
    }
    return s.replace(/\.\s*\./g, '.').replace(/\s{2,}/g, ' ').trim();
  };

  TC.I18N = I18N;
})(window.TC = window.TC || {});
