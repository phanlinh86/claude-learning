/* Coco's Oasis Dots · Cún Coco Nối Chấm Ốc Đảo — OD.I18N (English + Vietnamese).
 * Coco (EN "Coco"; VI titles "Cún Coco", lines "cún Coco" / "Coco"; Vietnamese TTS says "Cô Cô") is a cheerful little
 * puppy (she/her) in a wide straw sun hat. At a palm-shaded desert oasis, on a teal tile wall in a sandstone arch, the
 * child joins the pebbles (tap the next pebble or draw a water stream to it, with Zip the dragonfly — VI "chuồn chuồn
 * Zip", TTS "Díp"); the closing stream makes the hidden picture bloom in colour and come alive.
 *
 *   OD.I18N.t(lang, key, params, rng?)          → string (variants picked with rng.next()/rng()/Math.random)
 *   OD.I18N.name(lang, kind, value, opts?)      → display + spoken name. kinds: color (vi "màu đỏ"), hue (bare colour,
 *                                                 vi "đỏ"), shape, size, animal (opts {size}), word (animal / picture
 *                                                 without classifier), pic (picture: "palm tree" / "cây chà là"), part,
 *                                                 spot, clue ("Who has a hump?"), number, dots, letter, text, sum, diff, parity
 *   OD.I18N.words(lang, kind, value)            → accepted spoken forms (lower-case, + no-diacritic forms, digits)
 *   OD.I18N.phrase(lang, thing)                 → a thing for a sentence: "the circle", "letter D", "small b", "number five"
 *   OD.I18N.dotPhrase(lang, thing)              → a PEBBLE DOT named for a sentence: "the red pebble", "the big star", "the
 *                                                 camel", "number two", "letter C" / "viên sỏi màu đỏ", "hình ngôi sao to",
 *                                                 "con lạc đà", "số hai", "chữ C".  thing = {nameKind, nameValue, size?,
 *                                                 color?, shape?} | a dot label {kind, value, size?, color?}
 *   Game lines (one helper per world event, DESIGN §5.2 — docs/VOICE.md has the table):
 *   OD.I18N.sayConnect(lang, ev, rng?)          → `connect {label}` names the label: "Red!", "Two!", "The camel!", "Big star!"
 *   OD.I18N.sayWrong(lang, ev, rng?)            → `wrong {got, want}`: "That’s the blue pebble. Let’s find the red pebble!"
 *   OD.I18N.sayNotYet(lang, ev, rng?)           → `notYet` (+ main passes want): "Not yet! First the red pebble."
 *   OD.I18N.sayReveal(lang, ev|name, rng?)      → `reveal {name}`: "What is it? … It’s a palm tree!"
 *   OD.I18N.sayAlive(lang, {kind, name}, rng?)  → `alive {kind}`: "Bye-bye, jeep! Beep beep!" (well / palm / cactus / jug /
 *                                                 pyramid have their own glow lines: "Splash! The well is full of water!")
 *   OD.I18N.sayCount(lang, i)                   → "One!" … "Twenty!"
 *   OD.I18N.talkWrong(lang, choice)             → gentle "It is X! Good try!" for a missed Talk-time answer
 *   OD.I18N.speech(lang, text)                  → text tuned for TTS (letter names, + − =, vi "Coco" → "Cô Cô",
 *                                                 vi "Zip" → "Díp", vi "meerkat" → "mia-cát")
 *   OD.I18N.picName(lang, nameOrTemplateId)     → "palm tree" / "cây chà là" ('' when unknown)
 *   OD.I18N.setChild(name)  has(lang, key)  keys(lang)  raw(lang, key)  langs  PARAMS  PROMPTS  TOPICS  OASIS_ANIMALS  PICS
 *
 * Params: values may be RAW ({color:'red'}, {animal:'camel'}, {pic:'tent'}) — keys named like a name kind are named
 * automatically; an object {kind, value} or {nameKind, nameValue} is replaced by its name / dot phrase.
 * Derived params: {hue} from color, {word} and {clue} from animal, {lower} from letter (or {small}), {expr} from a,b,
 * {num} (number word) from n, p.seq {value}/{start} as number words or letters.
 * Keys with required params (PARAMS) fall back to a generic key when a param is missing (never "the !" on screen).
 * Optional params ({color} in p.shapes …) simply vanish when missing. {child}: if the child's name is empty, variants
 * containing {child} are skipped.
 * p.seq routes itself: params {kind 'number'|'letter', value, first?, start?} → p.seq / p.seq.first / p.seq.letter /
 * p.seq.letterFirst ("Start at one! Where is two?", "Now three!", "Now C!"). start defaults to value − 1 / the letter before.
 */
(function (OD) {
  'use strict';

  var LANGS = ['en', 'vi'];
  var OASIS_ANIMALS = ['camel', 'fennec', 'lizard', 'tortoise', 'meerkat', 'frog', 'duck', 'bird'];
  var SPOTS = ['balloon', 'flower', 'apple', 'bun'];

  // ---------------------------------------------------------------- picture names (reveal / alive lines)
  // [en, vi] — EN without article (lines add "a"/"an"), VI with its classifier. Every pictures.js template `name` needs an
  // entry (tested). PIC_ALIAS maps template ids / spellings to these keys.
  var PICS = {
    // the oasis set (DESIGN §00) — warm-ups first
    tent: ['tent', 'cái lều'], pyramid: ['pyramid', 'kim tự tháp'], pennant: ['flag', 'lá cờ'],
    watermelon: ['watermelon', 'miếng dưa hấu'],
    jeep: ['jeep', 'xe địa hình'], well: ['well', 'cái giếng'], canoe: ['canoe', 'chiếc xuồng'],
    sailboat: ['sailboat', 'thuyền buồm'], balloon: ['hot-air balloon', 'khinh khí cầu'], kite: ['kite', 'con diều'],
    lantern: ['lantern', 'cái đèn lồng'], cactus: ['cactus', 'cây xương rồng'], fish: ['fish', 'con cá'],
    palm: ['palm tree', 'cây chà là'], campfire: ['campfire', 'đống lửa trại'], jug: ['clay jug', 'cái bình gốm'],
    hat: ['sun hat', 'cái mũ rơm'], carpet: ['flying carpet', 'tấm thảm bay'],
    // desert animals + harmless extras (Talk / future templates)
    camel: ['camel', 'con lạc đà'], fennec: ['fennec fox', 'con cáo sa mạc'], lizard: ['lizard', 'con thằn lằn'],
    tortoise: ['tortoise', 'con rùa'], meerkat: ['meerkat', 'con cầy meerkat'], frog: ['frog', 'con ếch'],
    duck: ['duck', 'con vịt'], bird: ['bird', 'con chim'], dragonfly: ['dragonfly', 'con chuồn chuồn'],
    puppy: ['puppy', 'chú cún'], jerboa: ['jerboa', 'con chuột nhảy'], hoopoe: ['hoopoe', 'con chim đầu rìu'],
    butterfly: ['butterfly', 'con bướm'], snail: ['snail', 'con ốc sên'],
    flower: ['flower', 'bông hoa'], star: ['star', 'ngôi sao'], heart: ['heart', 'trái tim'], moon: ['moon', 'mặt trăng'],
    sun: ['sun', 'ông mặt trời'], cloud: ['cloud', 'đám mây'], leaf: ['leaf', 'chiếc lá'], dates: ['dates', 'chùm chà là'],
    apple: ['apple', 'quả táo'], pear: ['pear', 'quả lê'], shell: ['shell', 'vỏ ốc'], pebble: ['pebble', 'viên sỏi'],
    cup: ['cup', 'cái cốc'], teapot: ['teapot', 'ấm trà'], kettle: ['kettle', 'cái ấm'], lamp: ['lamp', 'cái đèn'],
    torch: ['flashlight', 'đèn pin'], boot: ['boot', 'chiếc ủng'], bell: ['bell', 'cái chuông'],
    umbrella: ['umbrella', 'cái ô'], boat: ['boat', 'con thuyền'], ship: ['ship', 'con tàu'], bike: ['bike', 'xe đạp'],
    train: ['train', 'tàu hỏa'], plane: ['airplane', 'máy bay'], rocket: ['rocket', 'tên lửa'], car: ['car', 'xe ô tô'],
    truck: ['truck', 'xe tải'], van: ['van', 'xe tải nhỏ'], house: ['house', 'ngôi nhà'], tree: ['tree', 'cái cây'],
    cake: ['cake', 'bánh kem'], gift: ['present', 'hộp quà'], key: ['key', 'chìa khóa'], castle: ['castle', 'lâu đài'],
    // forked template names that may still be in pictures.js (harmless picture names)
    bus: ['bus', 'xe buýt'], taxi: ['taxi', 'xe taxi'], firetruck: ['fire truck', 'xe cứu hỏa'],
    icecream: ['ice-cream cart', 'xe kem'], shop: ['shop', 'cửa hàng'], scooter: ['scooter', 'xe máy'],
    tram: ['tram', 'xe điện'], partyhat: ['party hat', 'mũ sinh nhật'], cone: ['traffic cone', 'cọc tiêu giao thông'],
    pizza: ['pizza slice', 'miếng pizza']
  };
  var PIC_ALIAS = {
    flag: 'pennant', bunting: 'pennant', desert_tent: 'tent', striped_tent: 'tent', pyramids: 'pyramid',
    desert_jeep: 'jeep', safari_jeep: 'jeep', jeep_car: 'jeep', off_road: 'jeep', offroad: 'jeep', stone_well: 'well',
    water_well: 'well', wishing_well: 'well', kayak: 'canoe', sail_boat: 'sailboat', toy_boat: 'sailboat',
    hot_air_balloon: 'balloon', hotair: 'balloon', hotair_balloon: 'balloon', air_balloon: 'balloon', paper_lantern: 'lantern',
    moroccan_lantern: 'lantern', saguaro: 'cactus', cacti: 'cactus', potted_cactus: 'cactus', palm_tree: 'palm',
    date_palm: 'palm', palmtree: 'palm', camp_fire: 'campfire', bonfire: 'campfire', fire: 'campfire', clay_jug: 'jug',
    water_jug: 'jug', jar: 'jug', pitcher: 'jug', sun_hat: 'hat', straw_hat: 'hat', sunhat: 'hat', rug: 'carpet',
    flying_carpet: 'carpet', magic_carpet: 'carpet', fennec_fox: 'fennec', desert_fox: 'fennec', turtle: 'tortoise',
    flashlight: 'torch', airplane: 'plane', aeroplane: 'plane', bicycle: 'bike', tea_pot: 'teapot', present: 'gift',
    fire_truck: 'firetruck', fireengine: 'firetruck', fire_engine: 'firetruck', ice_cream: 'icecream', icecream_cart: 'icecream',
    ice_cream_cart: 'icecream', moto: 'scooter', motorbike: 'scooter', store: 'shop', park_tree: 'tree', party_hat: 'partyhat'
  };

  // ---------------------------------------------------------------- part names (Talk / robustness; covers OD.PART_NAMES)
  var PARTS = {
    body: ['body', 'thân'], roof: ['roof', 'mái nhà'], wheels: ['wheels', 'bánh xe'], wheel: ['wheel', 'bánh xe'],
    door: ['door', 'cánh cửa'], doors: ['doors', 'mấy cánh cửa'], window: ['window', 'ô cửa sổ'], windows: ['windows', 'cửa sổ'],
    wall: ['wall', 'bức tường'], awning: ['awning', 'mái che'], ladder: ['ladder', 'cái thang'], cab: ['cab', 'buồng lái'],
    umbrella: ['umbrella', 'cái ô'], cart: ['cart', 'thùng xe'], balloon: ['balloon', 'quả bóng bay'], basket: ['basket', 'cái giỏ'],
    kite: ['kite', 'con diều'], tail: ['tail', 'cái đuôi'], bows: ['bows', 'mấy cái nơ'], trunk: ['trunk', 'thân cây'],
    leaves: ['leaves', 'tán lá'], seat: ['seat', 'ghế ngồi'], chimney: ['chimney', 'ống khói'], sign: ['sign', 'tấm bảng'],
    lamp: ['lamp', 'cái đèn'], flag: ['flag', 'lá cờ'], boat: ['boat', 'con thuyền'], sail: ['sail', 'cánh buồm'],
    stripes: ['stripes', 'mấy cái sọc'], stripe: ['stripe', 'cái sọc'], head: ['head', 'cái đầu'], ears: ['ears', 'đôi tai'],
    paws: ['paws', 'bàn chân'], feet: ['feet', 'bàn chân'], legs: ['legs', 'cái chân'], neck: ['neck', 'cái cổ'],
    tuft: ['tuft', 'chỏm lông'], tufts: ['tufts', 'chỏm lông'], wings: ['wings', 'đôi cánh'], bumps: ['bumps', 'mấy cái bướu'],
    hump: ['hump', 'cái bướu'], shell: ['shell', 'cái mai'], box: ['box', 'cái hộp'], case: ['case', 'cái tủ'],
    pompom: ['pompom', 'quả bông'], base: ['base', 'cái đế'], crust: ['crust', 'vỏ bánh'], pepperoni: ['pepperoni', 'lát xúc xích'],
    canvas: ['tent cloth', 'tấm vải lều'], flap: ['door flap', 'cửa lều'], pole: ['pole', 'cái cột'], poles: ['poles', 'mấy cái cột'],
    peak: ['tip', 'cái đỉnh'], tip: ['tip', 'cái đỉnh'], tips: ['tips', 'mấy cái đầu'], snow: ['snow', 'tuyết'],
    cap: ['cap', 'cái chóp'], hull: ['hull', 'thân thuyền'], paddle: ['paddle', 'mái chèo'], mast: ['mast', 'cột buồm'],
    flame: ['flame', 'ngọn lửa'], flames: ['flames', 'ngọn lửa'], logs: ['logs', 'mấy khúc gỗ'], stones: ['stones', 'mấy hòn đá'],
    stone: ['stone', 'hòn đá'], rock: ['rock', 'tảng đá'], handle: ['handle', 'cái quai'], steam: ['steam', 'làn hơi'],
    pocket: ['pocket', 'cái túi'], bag: ['bag', 'cái túi'], straps: ['straps', 'quai đeo'], strap: ['strap', 'quai đeo'],
    fin: ['fin', 'cái vây'], fins: ['fins', 'mấy cái vây'], glass: ['glass', 'tấm kính'], frame: ['frame', 'cái khung'],
    light: ['light', 'ánh đèn'], rope: ['rope', 'sợi dây'], stick: ['stick', 'cây gậy'], porch: ['porch', 'hiên nhà'],
    eyes: ['eyes', 'đôi mắt'], lid: ['lid', 'cái nắp'], top: ['top', 'phần trên'], middle: ['middle', 'phần giữa'],
    bottom: ['bottom', 'phần dưới'], core: ['middle', 'phần giữa'], lake: ['pool', 'hồ nước'], water: ['water', 'mặt nước'],
    pool: ['pool', 'hồ nước'], meadow: ['grass', 'bãi cỏ'], badge: ['badge', 'cái huy hiệu'], rind: ['rind', 'vỏ dưa'],
    flesh: ['red part', 'ruột dưa'], seeds: ['seeds', 'hạt dưa'], cup: ['cup', 'cái cốc'],
    // the oasis pictures (DESIGN §00)
    blocks: ['blocks', 'mấy khối đá'], block: ['block', 'khối đá'], side: ['side', 'mặt bên'], shade: ['shady side', 'mặt râm'],
    face: ['front', 'mặt trước'], sun: ['sun', 'ông mặt trời'], sand: ['sand', 'bãi cát'], dune: ['dune', 'đồi cát'],
    bumper: ['bumper', 'cái cản xe'], spare: ['spare wheel', 'bánh xe dự phòng'], rollbar: ['roll bar', 'khung xe'],
    lights: ['lights', 'đèn xe'], hood: ['hood', 'nắp xe'], bucket: ['bucket', 'cái xô'], rim: ['rim', 'miệng giếng'],
    post: ['post', 'cái cột'], posts: ['posts', 'mấy cái cột'], crank: ['handle', 'tay quay'], arms: ['arms', 'mấy cành'],
    arm: ['arm', 'cái cành'], flower: ['flower', 'bông hoa'], pot: ['pot', 'cái chậu'], spines: ['spines', 'mấy cái gai'],
    fronds: ['fronds', 'tàu lá'], frond: ['frond', 'tàu lá'], dates: ['dates', 'chùm chà là'], mouth: ['mouth', 'miệng bình'],
    band: ['band', 'đường viền'], belly: ['belly', 'thân bình'], spout: ['spout', 'vòi bình'], dome: ['dome', 'cái mái vòm'],
    panes: ['panes', 'mấy ô kính'], pane: ['pane', 'ô kính'], ring: ['ring', 'cái vòng'], hook: ['hook', 'cái móc'],
    tassel: ['tassel', 'cái tua'], wave: ['wave', 'con sóng'], waves: ['waves', 'mấy con sóng'],
    stem: ['stem', 'thân cây xương rồng'], brim: ['brim', 'vành mũ'], crown: ['crown', 'chóp mũ'], rug: ['carpet', 'tấm thảm'],
    pattern: ['pattern', 'hoa văn']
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
  NAMES.en.animal = { camel: 'camel', fennec: 'fennec fox', lizard: 'lizard', tortoise: 'tortoise', meerkat: 'meerkat',
    frog: 'frog', duck: 'duck', bird: 'bird' };
  NAMES.vi.animal = { camel: 'con lạc đà', fennec: 'con cáo sa mạc', lizard: 'con thằn lằn', tortoise: 'con rùa',
    meerkat: 'con cầy meerkat', frog: 'con ếch', duck: 'con vịt', bird: 'con chim' };
  NAMES.en.word = NAMES.en.animal;
  NAMES.vi.word = { camel: 'lạc đà', fennec: 'cáo sa mạc', lizard: 'thằn lằn', tortoise: 'rùa', meerkat: 'cầy meerkat',
    frog: 'ếch', duck: 'vịt', bird: 'chim' };
  NAMES.en.pic = {}; NAMES.vi.pic = {};
  Object.keys(PICS).forEach(function (k) { NAMES.en.pic[k] = PICS[k][0]; NAMES.vi.pic[k] = PICS[k][1]; });
  NAMES.en.part = {}; NAMES.vi.part = {};
  Object.keys(PARTS).forEach(function (k) { NAMES.en.part[k] = PARTS[k][0]; NAMES.vi.part[k] = PARTS[k][1]; });
  NAMES.en.spot = { balloon: 'balloon', flower: 'flower', apple: 'apple', bun: 'bun' };
  NAMES.vi.spot = { balloon: 'quả bóng bay', flower: 'bông hoa', apple: 'quả táo', bun: 'cái bánh' };
  NAMES.en.parity = { odd: 'odd', even: 'even' };
  NAMES.vi.parity = { odd: 'lẻ', even: 'chẵn' };
  var SPOT_PLURAL = { balloon: 'balloons', flower: 'flowers', apple: 'apples', bun: 'buns' };
  var GENERIC_SPOT = { en: ['pebble', 'pebbles'], vi: ['viên sỏi', 'viên sỏi'] };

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
  var DOT = { en: ['pebble', 'pebbles'], vi: ['viên sỏi', 'viên sỏi'] };   // name kind 'dots': "three pebbles"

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
      animal: { camel: ['camel', 'camels', 'camel hump', 'dromedary', 'hump'],
        fennec: ['fennec', 'fennec fox', 'fenneck', 'fox', 'desert fox', 'big ears'],
        lizard: ['lizard', 'lizards', 'gecko', 'iguana', 'lizzard'], tortoise: ['tortoise', 'tortoises', 'turtle', 'turtles', 'tortus'],
        meerkat: ['meerkat', 'meerkats', 'meer cat', 'mere cat', 'mirror cat'],
        frog: ['frog', 'frogs', 'froggy', 'toad', 'ribbit'], duck: ['duck', 'ducks', 'ducky', 'duckling', 'quack'],
        bird: ['bird', 'birds', 'birdie', 'sparrow', 'tweet'] },
      spot: { balloon: ['balloon', 'balloons'], flower: ['flower', 'flowers'], apple: ['apple', 'apples'],
        bun: ['bun', 'buns', 'bread roll', 'roll'] },
      pic: { tent: ['tent', 'tents', 'desert tent'], pyramid: ['pyramid', 'pyramids', 'pyramid tomb'],
        pennant: ['flag', 'pennant', 'flags'], jeep: ['jeep', 'jeeps', 'car', 'truck', 'safari car'],
        well: ['well', 'water well', 'wishing well'], canoe: ['canoe', 'kayak', 'boat'],
        sailboat: ['sailboat', 'sail boat', 'boat'], balloon: ['balloon', 'hot air balloon'], kite: ['kite', 'kites'],
        lantern: ['lantern', 'lamp', 'light'], cactus: ['cactus', 'cactuses', 'cacti', 'cactus plant'],
        fish: ['fish', 'fishy'], palm: ['palm tree', 'palm', 'tree', 'date palm', 'coconut tree'],
        campfire: ['campfire', 'camp fire', 'fire', 'bonfire'], jug: ['jug', 'clay jug', 'water jug', 'jar', 'pot', 'vase'],
        hat: ['hat', 'sun hat', 'straw hat', 'cap'], carpet: ['carpet', 'flying carpet', 'magic carpet', 'rug', 'mat'],
        watermelon: ['watermelon', 'watermelons', 'watermelon slice', 'melon'],
        bus: ['bus', 'buses'], firetruck: ['fire truck', 'fire engine'], icecream: ['ice cream', 'ice cream cart', 'ice-cream'],
        scooter: ['scooter', 'motorbike'], tram: ['tram', 'streetcar', 'trolley'], car: ['car', 'auto'] },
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
      animal: { camel: ['con lạc đà', 'lạc đà', 'lạc đà con', 'chú lạc đà'],
        fennec: ['con cáo sa mạc', 'cáo sa mạc', 'con cáo', 'cáo', 'cáo tai to', 'cáo fennec'],
        lizard: ['con thằn lằn', 'thằn lằn', 'thằn lằn con', 'kỳ nhông', 'tắc kè', 'rắn mối'],
        tortoise: ['con rùa', 'rùa', 'rùa cạn', 'rùa con', 'chú rùa'],
        meerkat: ['con cầy meerkat', 'cầy meerkat', 'meerkat', 'mia cát', 'con cầy', 'cầy'],
        frog: ['con ếch', 'ếch', 'ộp ộp', 'con nhái'], duck: ['con vịt', 'vịt', 'vịt con', 'cạp cạp'],
        bird: ['con chim', 'chim', 'chim sẻ', 'chíp chíp'] },
      // no bare "bóng" / "bông": both become "bong" without diacritics
      spot: { balloon: ['quả bóng', 'bóng bay', 'quả bóng bay', 'trái bóng'], flower: ['bông hoa', 'hoa', 'đóa hoa'],
        apple: ['quả táo', 'táo', 'trái táo'], bun: ['cái bánh', 'bánh', 'bánh mì', 'bánh bao'] },
      pic: { tent: ['cái lều', 'lều', 'lều trại', 'túp lều'], pyramid: ['kim tự tháp', 'cái kim tự tháp', 'tháp'],
        pennant: ['lá cờ', 'cờ', 'cái cờ', 'cờ đuôi nheo'], jeep: ['xe địa hình', 'xe jeep', 'xe jíp', 'xe díp', 'ô tô', 'xe hơi'],
        well: ['cái giếng', 'giếng', 'giếng nước', 'giếng đá'],
        canoe: ['chiếc xuồng', 'xuồng', 'cái xuồng', 'thuyền', 'con thuyền'],
        sailboat: ['thuyền buồm', 'chiếc thuyền buồm', 'thuyền', 'con thuyền'], balloon: ['khinh khí cầu', 'bóng bay', 'quả bóng bay'],
        kite: ['con diều', 'diều', 'cái diều'], lantern: ['cái đèn lồng', 'đèn lồng', 'cái đèn', 'đèn'],
        cactus: ['cây xương rồng', 'xương rồng', 'cây gai'], fish: ['con cá', 'cá'],
        palm: ['cây chà là', 'chà là', 'cây cọ', 'cây dừa', 'cây'],
        campfire: ['đống lửa trại', 'lửa trại', 'đống lửa', 'lửa'], jug: ['cái bình gốm', 'bình gốm', 'cái bình', 'bình nước', 'cái vò', 'vò', 'cái lu'],
        hat: ['cái mũ rơm', 'mũ rơm', 'cái mũ', 'mũ', 'cái nón', 'nón'], carpet: ['tấm thảm bay', 'thảm bay', 'tấm thảm', 'thảm', 'cái thảm'],
        watermelon: ['miếng dưa hấu', 'dưa hấu', 'watermelon'],
        bus: ['xe buýt', 'xe bus'], car: ['xe ô tô', 'ô tô', 'xe hơi'], firetruck: ['xe cứu hỏa', 'xe chữa cháy'],
        icecream: ['xe kem', 'kem'], scooter: ['xe máy', 'xe tay ga', 'xe scooter'], tram: ['xe điện', 'tàu điện'],
        umbrella: ['cái ô', 'cái dù', 'ô', 'dù'], tree: ['cái cây', 'cây'] },
      parity: { odd: ['lẻ', 'số lẻ', 'lẽ', 'lẹ'], even: ['chẵn', 'số chẵn', 'chặn', 'chắn'] }
    }
  };

  // Default OD.WORDS for the 'initial' topic. content.js may replace it ({en:[{word, initial, animal|pic}], vi:[…]}).
  // vi words are the names WITHOUT the classifier "con"; the vi initial is the Vietnamese letter (ếch → Ê), tone marks dropped.
  var WORD_LIST = {
    en: [['camel', 'camel', 'C'], ['fennec fox', 'fennec', 'F'], ['lizard', 'lizard', 'L'], ['tortoise', 'tortoise', 'T'],
      ['meerkat', 'meerkat', 'M'], ['frog', 'frog', 'F'], ['duck', 'duck', 'D'], ['bird', 'bird', 'B']],
    vi: [['lạc đà', 'camel', 'L'], ['cáo sa mạc', 'fennec', 'C'], ['thằn lằn', 'lizard', 'T'], ['rùa', 'tortoise', 'R'],
      ['cầy meerkat', 'meerkat', 'C'], ['ếch', 'frog', 'Ê'], ['vịt', 'duck', 'V'], ['chim', 'bird', 'C']]
  };
  function defaultEntries(lang) {
    return WORD_LIST[lang].map(function (w) { return { id: w[1], word: w[0], animal: w[1], initial: w[2] }; });
  }
  if (!OD.WORDS) {
    OD.WORDS = {};
    LANGS.forEach(function (l) { OD.WORDS[l] = defaultEntries(l); });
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
      'ui.title': 'Coco\'s Oasis Dots',
      'ui.logo1': 'Coco\'s',
      'ui.logo2': 'Oasis Dots',
      'ui.subtitle': 'Join the pebbles and watch the picture come alive!',
      'ui.tagline': 'Join the pebbles with Coco and Zip, and watch the picture come alive!',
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
      'ui.voice': 'Coco’s voice',
      'ui.mic': 'Answer by voice',
      'ui.done': 'Done',
      'ui.stars': 'Stars',
      'ui.chapter': 'Chapter {n}',
      'ui.allDone': 'All done! {stars} stars',
      'ui.welcome': ['Hi {child}! I am Coco the little puppy. Let’s join the pebbles with Zip!',
        'Hi! I am Coco the little puppy. Let’s join the pebbles with Zip!'],
      'ui.micUnsupported': 'Voice answers are not available here. Tap the pictures!',
      'ui.micDenied': 'The microphone is off. Tap the pictures instead!',
      'ui.voiceMissing': 'Tip for parents: add a voice in Settings › Accessibility › Spoken Content › Voices.',
      'ui.tapOrSay': 'Tap or say the answer!',
      'ui.listening': 'Coco is listening…',
      'ui.tapCoco': 'Tap Coco to hear it again',
      'ui.tapHint': 'Tap the next pebble, or draw a water stream to it',
      'ui.skip': 'Skip',
      'ui.gallery': 'Our pictures',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Colour Pebbles',
      'topic.shapes': 'Shape Pebbles',
      'topic.size': 'Big and Small',
      'topic.count': 'Count the Pebbles',
      'topic.animals': 'Desert Animals',
      'topic.letters': 'ABC Pebbles',
      'topic.lower': 'Big and Small Letters',
      'topic.initial': 'First Letters',
      'topic.add': 'Adding Up',
      'topic.sub': 'Take Away',
      'topic.oddeven': 'Odd and Even',

      'weather.0': 'Hello, spring flowers!',
      'weather.1': 'Sunny summer at the oasis!',
      'weather.2': 'Breezy autumn — the dates are ripe!',
      'weather.3': 'Brrr, a cool starry winter night!',

      'enter': ['A new tile wall! Let’s join the pebbles!', 'Splish, splash! A fresh tile wall. Let’s join the pebbles!',
        'New pebbles! What will it be?'],

      // ---- prompts (ask) — every one is "find the pebble"
      'p.any': ['Let’s join the pebbles!', 'Find the next pebble!', 'Tap the next pebble!'],
      'p.colors': ['{color}! Find the {color} pebble!', 'Where is the {color} pebble? Let’s draw to it!', 'Let’s find the {color} pebble!'],
      'p.shapes': ['Find the {color} {shape}!', 'Where is the {color} {shape}? Draw a stream to it!',
        'Which pebble has the {color} {shape}? Find it!'],
      'p.size': ['Find the {size} {shape}!', 'Which {shape} is {size}? Find it!', 'Let’s find the {size} {shape}!'],
      'p.sizeOne': ['Find the {size} one!', 'Which pebble is {size}? Find it!', 'Let’s find the {size} one!'],
      'p.animals': ['{clue} Find the {animal}!', '{clue} Where is the {animal} pebble?', '{clue} It’s the {animal}! Find it!'],
      'p.lower': ['Big {letter} has a little friend. Find small {lower}!', 'Find small {lower}! It goes with big {letter}.',
        'Where is small {lower}? Let’s draw to it!'],
      'p.initial': ['{word}! Which letter does {word} start with? Find the pebble!', 'Listen: {word}! Find its first letter!',
        'What does {word} start with? Find the letter pebble!'],
      'p.add': ['What is {a} + {b}? Find the answer pebble!', 'Let’s add! {a} + {b}. Find the answer!',
        'Count it up: {a} + {b}! Which pebble is the answer?'],
      'p.sub': ['What is {a} − {b}? Find the answer pebble!', 'Take away! {a} − {b}. Find the answer!',
        'Start with {a}, take away {b}! Which pebble is the answer?'],
      'p.oddeven': ['Find an {parity} number!', 'Which pebble has an {parity} number? Find it!', 'Let’s find an {parity} number!'],
      'p.seq': ['Now {value}!', 'Next is {value}! Where is it?', 'And now {value}!'],
      'p.seq.first': ['Start at {start}! Where is {value}?', 'We start at {start}. Now find {value}!', 'Here is {start}! Where is {value}?'],
      'p.seq.letter': ['Now {value}!', 'Next is {value}! Where is it?', 'And now {value}!'],
      'p.seq.letterFirst': ['{start}, then … {value}! Where is {value}?', 'We start at {start}. Now find {value}!',
        'Here is {start}! Where is {value}?'],

      // the animal clue spoken with p.animals / talk.animals (sound or trait) — OASIS_ANIMALS
      'clue.camel': 'Who has a hump?',
      'clue.fennec': 'Who has super big ears?',
      'clue.lizard': 'Who loves to sunbathe on a warm rock?',
      'clue.tortoise': 'Who carries a house on its back?',
      'clue.meerkat': 'Who stands up tall to look around?',
      'clue.frog': 'Who says ribbit?',
      'clue.duck': 'Who says quack quack?',
      'clue.bird': 'Who says tweet tweet?',

      // ---- connect: name the label
      'say.connect.color': ['{color}!', '{color}! Plip!', 'Yes, {color}!'],
      'say.connect.shape': ['{size} {color} {shape}!', 'The {size} {color} {shape}!', 'Yes! The {size} {color} {shape}!'],
      'say.connect.animal': ['The {animal}!', 'The {animal}! Hooray!', 'Yes! The {animal}!'],
      'say.connect.letter': ['{letter}!', 'Yes, {letter}!'],
      'say.connect.lower': ['Small {letter}!', 'Yes! Small {letter}!'],
      'say.connect.initial': ['{letter} is for {word}!', 'Yes! {word} starts with {letter}!'],
      'say.connect.sum': ['{expr} is {ans}!', 'Yes! {expr} is {ans}!'],
      'say.connect.parity': ['{num} is {parity}!', 'Yes! {num} is {parity}!'],
      'say.connect.any': ['Plip!', 'Yes!', 'Super!'],

      // ---- kind words: name what was tapped, then the goal (never "wrong")
      'wrong.dot': ['That’s {got}. Let’s find {want}!', 'Hmm, that one is {got}. Where is {want}?',
        'Ooh, {got}! Now let’s look for {want}!'],
      'wrong.seq': ['That’s {got}! First we need {want}.', 'Ooh, {got}! Let’s find {want} first!', 'Hmm, {got} comes later. Where is {want}?'],
      'wrong.math': ['That’s {got}. Let’s count again!', 'Hmm, {got}. Let’s count one more time!', 'That one says {got}. Let’s think again!'],
      'wrong.parity': ['{num} is {parity}! Let’s look for another one!', '{num} is {parity}. Let’s find a different one!'],
      'wrong.initial': ['That’s letter {letter}. Listen again: {word}!', 'Hmm, letter {letter}. Let’s say it slowly: {word}!'],
      'wrong.any': ['Let’s look again!', 'Let’s try another pebble!', 'Hmm, let’s think again!', 'Keep going, you can do it!'],
      'notYet': ['Not yet! First {want}.', 'Not yet! Let’s find {want} first!', 'Wait a moment! First {want}.'],
      'notYet.any': ['Not yet! One pebble at a time!', 'Not yet! Let’s find the next pebble first!', 'Wait a moment! One pebble at a time!'],
      'already': ['We joined that one already! Find the next pebble!', 'That pebble is done! Let’s find the next one!',
        'Already done! Where is the next pebble?'],
      'dragCancel': ['Draw the stream to a pebble!', 'Slide your finger all the way to a pebble!', 'Draw right to the pebble!'],
      'startAtPen': ['Start at the shiny drop!', 'Put your finger on the shiny drop first!', 'Begin where Zip is waiting!'],
      'close': ['Let’s close it up!', 'Back to the start! Splash!', 'One more stream to close it!'],
      'reveal': ['What is it? … It’s a {pic}!', 'Ooh, what is it? … A {pic}!', 'Look! … It’s a {pic}!'],
      'reveal.any': ['What is it? … Wow, look!', 'Ta-da! Look what we made!', 'Wow! Look at our water picture!'],
      'alive.drive': ['Beep beep! There it goes!', 'Vroom! Off it drives!', 'Bye-bye! Beep beep!'],
      'alive.hop': ['Hop, hop, hop!', 'Boing, boing! Bye-bye!', 'Look! Hop, hop, away!'],
      'alive.fly': ['Flap, flap! Up, up and away!', 'Whoosh! Off to the sky!', 'Bye-bye! Fly high!'],
      'alive.float': ['Off it sails!', 'Float away! Bye-bye!', 'Bobbing along! Bye-bye!'],
      'alive.glow': ['Look, it’s glowing!', 'Shimmer, shimmer! So bright!', 'Wow, what a warm glow!'],
      'alive.any': ['Look, it’s alive!', 'Wow! Look at it go!', 'Bye-bye, picture!'],
      // naming the picture: no verb right after {thing}
      'alive.drive.thing': ['Bye-bye, {thing}! Beep beep!', 'Look at your {thing} go, {child}!', 'Vroom! Bye-bye, {thing}!'],
      'alive.hop.thing': ['Bye-bye, {thing}! Hop, hop!', 'Look at your {thing} go, {child}!', 'Boing! Bye-bye, {thing}!'],
      'alive.fly.thing': ['Bye-bye, {thing}! Fly high!', 'Look at your {thing} fly, {child}!', 'Flap, flap! Bye-bye, {thing}!'],
      'alive.float.thing': ['Bye-bye, {thing}! Off it sails!', 'Look at your {thing} float, {child}!', 'Whoosh! Bye-bye, {thing}!'],
      'alive.glow.thing': ['Look at the {thing}! So bright!', 'Look at your {thing} glow, {child}!', 'Shimmer! What a pretty {thing}!'],
      // pictures with their own "alive" line (glow pictures stay on the wall) — sayAlive uses these first
      'alive.pic.well': ['Splash! The well is full of water!', 'Look, the well is sparkling!', 'Drip, drop! A shiny well!'],
      'alive.pic.palm': ['Look, the palm tree is glowing!', 'Swish, swish! A sunny palm tree!', 'Yum! Sweet dates on the palm!'],
      'alive.pic.cactus': ['Look, the cactus has a flower!', 'Wow! A happy glowing cactus!', 'A pretty pink flower on the cactus!'],
      'alive.pic.jug': ['Glug, glug! The jug is full of water!', 'Look, the clay jug is glowing!', 'A cool drink from the jug!'],
      'alive.pic.pyramid': ['Twinkle! The sun shines on the pyramid!', 'Look, the pyramid is glowing!', 'Wow, a golden pyramid!'],
      'alive.pic.tent': ['Look, a warm light in the tent!', 'The tent is glowing! So cosy!', 'Peek! A glowing tent door!'],
      'alive.pic.campfire': ['Crackle, crackle! A warm campfire!', 'Look, the fire is glowing!', 'So warm and cosy!'],
      // surprises — keys kept from the fork: surprise.pigeon / pigeon.tap = the HOOPOE, surprise.ladybug / bug.tap = the JERBOA
      'surprise.pigeon': ['Look! A hoopoe is gliding in!', 'A hoopoe with a fancy crest! Can you tap it?', 'Look up! A little hoopoe!'],
      'pigeon.tap': ['Hoop-hoop!', 'Hoop-hoop! Wheee, a loop!', 'Wow! Look at that crest!'],
      'surprise.ladybug': ['Look! A jerboa on the arch!', 'A little jerboa on the tile wall! Can you tap it?',
        'Psst! Look up! A jerboa!'],
      'bug.tap': ['Boing! A jerboa jump!', 'Boing! Round and round!', 'Hee hee! Hop and flip, little jerboa!'],

      'praise': ['Yes!', 'Great job!', 'You got it!', 'Super!', 'Wonderful!', 'Nice one!', 'Hooray!', 'Well done!'],
      'great': ['Great water picture, {child}!', 'You did it, {child}!', 'What a picture!', 'Wow, {child}, super pebble joiner!',
        'Hooray! The picture is done!', 'You are so clever!', 'Super pebble connector!'],
      'party': ['Look at all our pictures!', 'Hooray! What a happy oasis!', 'So many pictures!'],
      'hint': ['This one! Tap the glowing pebble.', 'Watch the little hand!', 'Zip will help! This pebble!',
        'Look, this pebble is glowing!', 'The shiny pebble! Tap it!'],
      'idle': ['Let’s join the pebbles!', 'Coco is waiting! Your turn!', 'Tap a pebble!', 'I am here, {child}! Let’s draw!',
        'Zip is waiting for you!', 'Which pebble is next?'],

      'talk.intro': 'Talk time!',
      'talk.colors': 'Which one is {color}?',
      'talk.colorsAny': 'What colour is this?',
      'talk.shapes': 'Where is the {shape}?',
      'talk.shapesAny': 'What shape is this?',
      'talk.size': 'Which {animal} is {size}?',
      'talk.sizeOne': 'Which one is {size}?',
      'talk.sizeAny': 'Which one is big?',
      'talk.count': 'How many {spot} are there?',
      'talk.countAny': 'How many can you count?',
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
      'talk.wrong.any': 'Good try! Let’s keep going!',

      'session.done': ['What a happy oasis! {stars} stars! Hooray!', 'Amazing, {child}! {stars} stars!',
        'So many water pictures! {stars} stars!']
    },
    vi: {
      'ui.title': 'Cún Coco Nối Chấm Ốc Đảo',
      'ui.logo1': 'Cún Coco',
      'ui.logo2': 'Nối Chấm Ốc Đảo',
      'ui.subtitle': 'Bé nối các viên sỏi, rồi xem bức tranh hiện ra và nhảy múa nhé!',
      'ui.tagline': 'Bé cùng cún Coco và chuồn chuồn Zip nối các viên sỏi, rồi xem bức tranh hiện ra nhé!',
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
      'ui.voice': 'Giọng của Coco',
      'ui.mic': 'Nói để trả lời',
      'ui.done': 'Xong',
      'ui.stars': 'Ngôi sao',
      'ui.chapter': 'Chương {n}',
      'ui.allDone': 'Hoàn thành! {stars} ngôi sao',
      'ui.welcome': ['Chào bé {child}! Mình là cún Coco. Mình cùng chuồn chuồn Zip nối sỏi nhé!',
        'Chào bé! Mình là cún Coco. Mình cùng chuồn chuồn Zip nối sỏi nhé!'],
      'ui.micUnsupported': 'Máy này chưa nghe được giọng nói. Bé chạm vào hình nhé!',
      'ui.micDenied': 'Micrô đang tắt. Bé chạm vào hình nhé!',
      'ui.voiceMissing': 'Mẹo cho bố mẹ: thêm giọng tiếng Việt trong Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói.',
      'ui.tapOrSay': 'Bé chạm hoặc nói đáp án nhé!',
      'ui.listening': 'Coco đang nghe…',
      'ui.tapCoco': 'Chạm vào Coco để nghe lại nhé',
      'ui.tapHint': 'Bé chạm vào viên sỏi tiếp theo, hoặc kéo dòng nước tới đó nhé',
      'ui.skip': 'Bỏ qua',
      'ui.gallery': 'Tranh của bé',
      'ui.langName.en': 'English',
      'ui.langName.vi': 'Tiếng Việt',

      'topic.colors': 'Sỏi màu sắc',
      'topic.shapes': 'Sỏi hình khối',
      'topic.size': 'To và nhỏ',
      'topic.count': 'Đếm và nối sỏi',
      'topic.animals': 'Các con vật sa mạc',
      'topic.letters': 'Nối sỏi chữ cái',
      'topic.lower': 'Chữ hoa, chữ thường',
      'topic.initial': 'Chữ cái đầu tiên',
      'topic.add': 'Phép cộng',
      'topic.sub': 'Phép trừ',
      'topic.oddeven': 'Số chẵn, số lẻ',

      'weather.0': 'Chào mùa xuân, hoa nở rồi!',
      'weather.1': 'Mùa hè nắng vàng ở ốc đảo!',
      'weather.2': 'Mùa thu gió mát, chà là chín rồi!',
      'weather.3': 'Brrr! Đêm mùa đông mát lạnh đầy sao!',

      'enter': ['Bức tường gạch men mới rồi! Mình cùng nối sỏi nhé!', 'Ào ào! Bức tường sạch bóng rồi. Mình nối sỏi nào!',
        'Sỏi mới nè! Sẽ là hình gì nhỉ?'],

      'p.any': ['Bé ơi, mình nối sỏi nhé!', 'Bé tìm viên sỏi tiếp theo nào!', 'Bé chạm vào viên sỏi tiếp theo nha!'],
      'p.colors': ['{color}! Bé tìm viên sỏi {color} nhé!', 'Bé ơi, viên sỏi {color} ở đâu nhỉ? Mình vẽ tới đó nào!',
        'Mình tìm viên sỏi {color} nào!'],
      'p.shapes': ['Bé ơi, tìm {shape} {color} nhé!', '{shape} {color} ở đâu nhỉ? Bé nối dòng nước tới đó nào!',
        'Viên sỏi nào có {shape} {color} nhỉ? Bé tìm nào!'],
      'p.size': ['Bé ơi, tìm {shape} {size} nhé!', '{shape} nào {size} nhỉ? Bé tìm nào!', 'Mình tìm {shape} {size} nào!'],
      'p.sizeOne': ['Bé ơi, tìm cái {size} nhé!', 'Viên sỏi nào {size} nhỉ? Bé tìm nào!', 'Mình tìm cái {size} nào!'],
      'p.animals': ['{clue} Bé tìm {animal} nhé!', '{clue} Bé ơi, {animal} ở đâu nhỉ? Bé nối tới đó nhé!', '{clue} Là {animal} đó! Bé tìm nào!'],
      'p.lower': ['Bé ơi, chữ {letter} hoa có một bạn nhỏ. Bé tìm chữ {lower} thường nhé!',
        'Bé tìm chữ {lower} thường nào! Bạn ấy đi cùng chữ {letter} hoa đó.', 'Chữ {lower} thường ở đâu nhỉ? Mình vẽ tới đó nào!'],
      'p.initial': ['Bé ơi, {word}! {word} bắt đầu bằng chữ gì? Bé tìm viên sỏi nhé!', 'Bé nghe nè: {word}! Bé tìm chữ cái đầu tiên nào!',
        '{word} bắt đầu bằng chữ gì nhỉ? Bé tìm viên sỏi chữ cái nhé!'],
      'p.add': ['Bé ơi, {a} + {b} bằng mấy? Bé tìm viên sỏi đáp án nhé!', 'Mình cộng nào! {a} + {b}. Bé tìm đáp án nhé!',
        'Bé tính nhé: {a} + {b}! Viên sỏi nào là đáp án?'],
      'p.sub': ['Bé ơi, {a} − {b} bằng mấy? Bé tìm viên sỏi đáp án nhé!', 'Mình trừ nào! {a} − {b}. Bé tìm đáp án nhé!',
        'Có {a}, bớt đi {b}! Viên sỏi nào là đáp án nhỉ?'],
      'p.oddeven': ['Bé ơi, tìm một số {parity} nhé!', 'Viên sỏi nào có số {parity} nhỉ? Bé tìm nào!', 'Mình tìm số {parity} nào!'],
      'p.seq': ['Giờ số {value} nè!', 'Tiếp theo là số {value}! Ở đâu nhỉ?', 'Bé ơi, giờ tới số {value} nhé!'],
      'p.seq.first': ['Bé ơi, mình bắt đầu ở số {start}! Số {value} ở đâu nhỉ?', 'Bắt đầu từ số {start} nè! Bé tìm số {value} nhé!',
        'Đây là số {start}! Số {value} ở đâu nào?'],
      'p.seq.letter': ['Giờ chữ {value} nè!', 'Tiếp theo là chữ {value}! Ở đâu nhỉ?', 'Bé ơi, giờ tới chữ {value} nhé!'],
      'p.seq.letterFirst': ['Bé ơi, chữ {start}, rồi tới … chữ {value}! Chữ {value} ở đâu nhỉ?',
        'Bắt đầu từ chữ {start} nè! Bé tìm chữ {value} nhé!', 'Đây là chữ {start}! Chữ {value} ở đâu nào?'],

      'clue.camel': 'Ai có cái bướu trên lưng?',
      'clue.fennec': 'Ai có đôi tai to thật to?',
      'clue.lizard': 'Ai thích nằm phơi nắng trên tảng đá?',
      'clue.tortoise': 'Ai cõng nhà trên lưng?',
      'clue.meerkat': 'Ai đứng thẳng lên để nhìn quanh?',
      'clue.frog': 'Ai kêu ộp ộp?',
      'clue.duck': 'Ai kêu cạp cạp?',
      'clue.bird': 'Ai hót chíp chíp?',

      'say.connect.color': ['{color}!', '{color} nè!', 'Đúng rồi, {color}!'],
      'say.connect.shape': ['{shape} {color} {size}!', 'Đúng rồi! {shape} {color} {size}!', '{shape} {color} {size} nè!'],
      'say.connect.animal': ['{animal}!', '{animal} nè! Hoan hô!', 'Đúng rồi! {animal}!'],
      'say.connect.letter': ['Chữ {letter}!', 'Đúng rồi, chữ {letter}!'],
      'say.connect.lower': ['Chữ {letter} thường!', 'Đúng rồi! Chữ {letter} thường!'],
      'say.connect.initial': ['Chữ {letter}, {word}!', 'Đúng rồi! {word} bắt đầu bằng chữ {letter}!'],
      'say.connect.sum': ['{expr} bằng {ans}!', 'Đúng rồi! {expr} bằng {ans}!'],
      'say.connect.parity': ['{num} là số {parity}!', 'Đúng rồi! {num} là số {parity}!'],
      'say.connect.any': ['Róc rách!', 'Đúng rồi!', 'Giỏi quá!'],

      'wrong.dot': ['Đây là {got}. Bé tìm {want} nhé!', 'Ồ, đây là {got}. {want} ở đâu nhỉ?', 'À, {got} đó! Mình tìm {want} nào!'],
      'wrong.seq': ['Đây là {got}! Mình tìm {want} trước nhé!', 'Ồ, {got} nè! Bé tìm {want} trước nào!', '{got} để sau nhé! {want} ở đâu nhỉ?'],
      'wrong.math': ['Đây là {got}. Mình đếm lại nhé!', 'Ồ, {got}. Bé đếm thêm lần nữa nào!', 'Viên sỏi này là {got}. Bé nghĩ thêm chút nhé!'],
      'wrong.parity': ['{num} là số {parity}! Mình tìm số khác nhé!', '{num} là số {parity}. Bé tìm số khác nào!'],
      'wrong.initial': ['Đây là chữ {letter}. Bé nghe lại nè: {word}!', 'Ồ, chữ {letter}. Mình đọc chậm nhé: {word}!'],
      'wrong.any': ['Mình tìm lại nhé!', 'Bé thử viên sỏi khác nào!', 'Bé nghĩ thêm chút nữa nhé!', 'Cố lên, bé làm được mà!'],
      'notYet': ['Từ từ nhé! Trước tiên là {want} nè!', 'Viên sỏi này để sau nha! Mình tìm {want} trước nhé!',
        'Đợi chút nhé! Trước tiên là {want}.'],
      'notYet.any': ['Từ từ nhé! Mình nối từng viên sỏi một nào!', 'Viên sỏi này để sau nha! Bé tìm viên sỏi tiếp theo trước nhé!',
        'Đợi chút nhé! Mình nối từng viên sỏi một!'],
      'already': ['Viên sỏi này nối rồi nè! Bé tìm viên sỏi tiếp theo nhé!', 'Viên sỏi này xong rồi! Mình tìm viên sỏi khác nào!',
        'Nối rồi nè! Viên sỏi tiếp theo ở đâu nhỉ?'],
      'dragCancel': ['Bé kéo dòng nước tới một viên sỏi nhé!', 'Bé trượt ngón tay tới tận viên sỏi nào!', 'Kéo tới viên sỏi luôn nha!'],
      'startAtPen': ['Bắt đầu từ giọt nước đang sáng nhé!', 'Bé đặt ngón tay lên giọt nước đang sáng trước nha!',
        'Mình bắt đầu ở chỗ chuồn chuồn Zip đang chờ nào!'],
      'close': ['Mình nối lại cho kín nhé!', 'Quay về viên sỏi đầu tiên nào! Róc rách!', 'Thêm một dòng nước nữa là xong nè!'],
      'reveal': ['Là gì đây? … Là {pic}!', 'Ồ, hình gì nhỉ? … Là {pic} nè!', 'Nhìn kìa! … Là {pic}!'],
      'reveal.any': ['Là gì đây? … Oa, nhìn kìa!', 'Ta-da! Nhìn bức tranh nước mình làm nè!', 'Oa! Bức tranh đẹp quá!'],
      'alive.drive': ['Bíp bíp! Xe chạy rồi!', 'Brừm brừm! Chạy đi nào!', 'Tạm biệt! Bíp bíp!'],
      'alive.hop': ['Nhảy, nhảy, nhảy!', 'Tưng tưng! Tạm biệt nhé!', 'Nhìn kìa! Nhảy tưng tưng!'],
      'alive.fly': ['Vỗ cánh, vỗ cánh! Bay lên cao!', 'Vù! Bay lên trời rồi!', 'Tạm biệt! Bay cao nhé!'],
      'alive.float': ['Lướt đi rồi!', 'Bồng bềnh trôi đi! Tạm biệt!', 'Tạm biệt! Bồng bềnh đi nhé!'],
      'alive.glow': ['Nhìn kìa, sáng lên rồi!', 'Lấp la lấp lánh! Sáng quá!', 'Oa, sáng ấm áp quá!'],
      'alive.any': ['Nhìn kìa, tranh sống động quá!', 'Oa! Nhìn kìa!', 'Tạm biệt bức tranh nhé!'],
      'alive.drive.thing': ['Tạm biệt {thing}! Bíp bíp!', 'Nhìn kìa bé {child}, {thing} chạy rồi!', 'Brừm brừm! Tạm biệt {thing}!'],
      'alive.hop.thing': ['Tạm biệt {thing}! Nhảy, nhảy!', 'Nhìn kìa bé {child}, {thing} nhảy đi rồi!', 'Tưng tưng! Tạm biệt {thing}!'],
      'alive.fly.thing': ['Tạm biệt {thing}! Bay cao nhé!', 'Nhìn kìa bé {child}, {thing} bay rồi!', 'Vỗ cánh! Tạm biệt {thing}!'],
      'alive.float.thing': ['Tạm biệt {thing}! Lướt đi nào!', 'Nhìn kìa bé {child}, {thing} trôi đi rồi!', 'Bồng bềnh! Tạm biệt {thing}!'],
      'alive.glow.thing': ['Nhìn {thing} kìa! Sáng quá!', 'Nhìn kìa bé {child}, {thing} sáng rực!', 'Lấp lánh! {thing} đẹp quá!'],
      'alive.pic.well': ['Tõm! Giếng đầy nước rồi!', 'Nhìn kìa, cái giếng lấp lánh!', 'Tí tách! Cái giếng sáng quá!'],
      'alive.pic.palm': ['Nhìn kìa, cây chà là sáng lên rồi!', 'Xào xạc! Cây chà là đẹp quá!', 'Oa! Chà là ngọt trên cây nè!'],
      'alive.pic.cactus': ['Nhìn kìa, cây xương rồng nở hoa!', 'Oa! Cây xương rồng sáng lên rồi!', 'Bông hoa hồng xinh trên cây xương rồng!'],
      'alive.pic.jug': ['Ọc ọc! Bình gốm đầy nước rồi!', 'Nhìn kìa, cái bình gốm sáng lên!', 'Bình nước mát quá!'],
      'alive.pic.pyramid': ['Lấp lánh! Nắng chiếu lên kim tự tháp!', 'Nhìn kìa, kim tự tháp sáng lên rồi!', 'Oa, kim tự tháp vàng óng!'],
      'alive.pic.tent': ['Nhìn kìa, trong lều sáng đèn ấm áp!', 'Cái lều sáng lên rồi! Ấm quá!', 'Ú òa! Cửa lều sáng rực!'],
      'alive.pic.campfire': ['Lách tách! Đống lửa ấm quá!', 'Nhìn kìa, lửa sáng bập bùng!', 'Ấm áp quá đi!'],
      'surprise.pigeon': ['Nhìn kìa! Có bạn chim đầu rìu bay tới!', 'Chim đầu rìu có cái mào xinh nè! Bé chạm vào nhé!',
        'Bé nhìn lên kìa! Bạn chim đầu rìu nhỏ!'],
      'pigeon.tap': ['Húp húp!', 'Húp húp! Chim đầu rìu nhào lộn nè!', 'Oa! Cái mào xòe ra đẹp quá!'],
      'surprise.ladybug': ['Nhìn kìa! Bạn chuột nhảy trên mái vòm!', 'Có bạn chuột nhảy nhỏ trên bức tường gạch men nè! Bé chạm vào nhé!',
        'Bé nhìn lên kìa! Bạn chuột nhảy!'],
      'bug.tap': ['Tưng! Bạn chuột nhảy nhảy cao nè!', 'Tưng! Quay một vòng nè!', 'Hi hi! Chuột nhảy lộn một vòng rồi!'],

      'praise': ['Đúng rồi!', 'Giỏi quá!', 'Tuyệt vời!', 'Hoan hô!', 'Bé giỏi lắm!', 'Chính xác!', 'Siêu quá!', 'Hay lắm!'],
      'great': ['Bé {child} nối sỏi giỏi quá!', 'Hoan hô bé {child}!', 'Bức tranh đẹp quá!', 'Oa, bé {child} là nhà nối sỏi tí hon!',
        'Hoan hô, tranh xong rồi!', 'Bé thông minh quá!', 'Bé nối sỏi siêu giỏi!'],
      'party': ['Nhìn tranh của mình nè!', 'Hoan hô! Ốc đảo vui quá!', 'Bao nhiêu là tranh đẹp!'],
      'hint': ['Viên sỏi này nè! Bé chạm vào viên sỏi đang sáng nhé.', 'Bé xem bàn tay nhỏ chỉ nè!',
        'Chuồn chuồn Zip giúp bé nhé! Viên sỏi này nè!', 'Nhìn kìa, viên sỏi này đang sáng lên!', 'Viên sỏi lấp lánh đó! Bé chạm vào nhé!'],
      'idle': ['Mình nối sỏi tiếp nào!', 'Coco đang chờ bé nè!', 'Bé chạm vào một viên sỏi nhé!', 'Bé {child} ơi, mình nối tiếp nhé!',
        'Chuồn chuồn Zip đang chờ bé nè!', 'Viên sỏi nào tiếp theo nhỉ?'],

      'talk.intro': 'Giờ trò chuyện!',
      'talk.colors': 'Cái nào {color} nhỉ?',
      'talk.colorsAny': 'Cái này màu gì nhỉ?',
      'talk.shapes': '{shape} ở đâu nhỉ?',
      'talk.shapesAny': 'Cái này hình gì nhỉ?',
      'talk.size': '{animal} nào {size} nhỉ?',
      'talk.sizeOne': 'Bé chỉ cái nào {size} nhé?',
      'talk.sizeAny': 'Bé chỉ cái nào to nhé?',
      'talk.count': 'Có mấy {spot} nào?',
      'talk.countAny': 'Bé đếm được mấy cái nào?',
      'talk.animals': '{clue} Bé chỉ cho Coco nhé!',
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
      'talk.wrong.any': 'Bé cố gắng lắm! Mình chơi tiếp nhé!',

      'session.done': ['Ốc đảo vui quá! {stars} ngôi sao!', 'Bé {child} giỏi quá! {stars} ngôi sao!',
        'Bé làm bao nhiêu là tranh! {stars} ngôi sao!']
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
    return OASIS_ANIMALS.indexOf(s) >= 0 ? s : null;
  }
  function sizeOf(v) {
    var s = low(v);
    if (/(^|[_:\-\s])(big|large)($|[_:\-\s])/.test(s)) return 'big';
    if (/(^|[_:\-\s])(small|little)($|[_:\-\s])/.test(s)) return 'small';
    return null;
  }
  // picture name key from a template id / name ("pine_tree" → pine, "red_tent_2" → tent); null when unknown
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
  // the animal's clue question ("Who loves honey?" / "Ai thích ăn mật ong?") — null for an unknown animal
  function clueOf(lang, v) { var a = animalOf(v); return a ? STR[lang]['clue.' + a] : null; }
  function spotName(lang, s, n) {
    if (!s) return GENERIC_SPOT[lang][n === 1 ? 0 : 1];
    if (lang === 'vi') return NAMES.vi.spot[s];
    return n != null && n !== 1 ? SPOT_PLURAL[s] : NAMES.en.spot[s];
  }

  // ---- words for the 'initial' topic: tolerant of whatever shape content.js gives OD.WORDS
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
    var src = OD.WORDS, list = [];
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
  // a word as said in a sentence: an entry's word, an animal without "con", a picture ("tent" / "cái lều"), or the raw text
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
        if (lang === 'vi') pf.push(pn.replace(/^(con|cái|chiếc|quả|bông|ngôi|ngọn|căn|đống|lá|cây|miếng|chú|chùm|viên) /, ''));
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
  // a PEBBLE DOT named for a sentence: colours say "pebble" ("the red pebble" / "viên sỏi màu đỏ"), the rest as phraseOf
  function dotPhrase(lang, th) {
    if ((th.k === 'color' || th.k === 'hue') && th.v != null && th.v !== '')
      return lang === 'vi' ? 'viên sỏi ' + name(lang, 'color', th.v) : 'the ' + name(lang, 'color', th.v) + ' pebble';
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
  I18N.OASIS_ANIMALS = OASIS_ANIMALS.slice();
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

  // `connect {label, n, total, last}` + main adds topic / params → names the label: "Red!", "Two!", "The camel!", "Big star!"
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

  // `notYet` — main passes the current target as `want` ({nameKind, nameValue} of the step) → "Not yet! First the red pebble."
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

  // `reveal {name}` → "What is it? … It’s a tent!" (unknown picture → a nameless "Ta-da!")
  I18N.sayReveal = function (lang, ev, rng) {
    var v = ev && typeof ev === 'object' ? (ev.name != null ? ev.name : ev.pic != null ? ev.pic : ev.templateId) : ev;
    var k = picKey(v);
    return k ? I18N.t(lang, 'reveal', { pic: k }, rng) : I18N.t(lang, 'reveal.any', null, rng);
  };

  // sayAlive(lang, kind) or sayAlive(lang, {kind, name?|templateId?|thing?}): names the picture when it is known
  I18N.sayAlive = function (lang, kind, rng) {
    var thing = '', pk = null;
    if (kind && typeof kind === 'object') {
      pk = picKey(kind.name != null ? kind.name : kind.templateId);
      thing = kind.thing || I18N.picName(lang, kind.name != null ? kind.name : kind.templateId);
      kind = kind.kind;
    }
    var k = 'alive.' + kind;
    if (ALIVE_KINDS.indexOf(String(kind)) < 0) k = 'alive.any';
    // a picture with its own line (the well fills with water, the palm shows its dates …) — for the known alive kinds
    if (pk && k !== 'alive.any' && STR.en['alive.pic.' + pk]) return I18N.t(lang, 'alive.pic.' + pk, null, rng);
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
    // "What is it? … It’s a tent!" → a pause; "A, then … B!" → "A, then, B!"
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
      // Vietnamese voices read the Latin "Coco" as one clipped syllable; "Cô Cô" sounds like the puppy's name
      s = s.replace(/\bCoco\b/g, 'Cô Cô');
      // "Zip" (the dragonfly): a final "p" after a Latin "Z" is spelled out or read "Zíp" — "Díp" is the Vietnamese sound
      s = s.replace(/\bZip\b/g, 'Díp');
      // the meerkat ("con cầy meerkat" on screen) is read "mia-cát" — a Latin "ee" is otherwise read letter by letter
      s = s.replace(/\bmeerkat\b/gi, 'mia-cát');
    }
    return s.replace(/\.\s*\./g, '.').replace(/\s{2,}/g, ' ').trim();
  };

  OD.I18N = I18N;
})(window.OD = window.OD || {});
