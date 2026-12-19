# Nunu's Camp Peekaboo — Voice, language and input

Files: `game/js/i18n.js` (`CP.I18N`), `game/js/voice.js` (`CP.Voice`), `game/js/input.js` (`CP.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 45 900 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` / `talk.*` / `topic.*` / surprise / `peekTap` / `leap` key that
`index.html` / `ui.js` / `main.js` use, ≥ 3 distinct wordings per instruction and reaction (≥ 4 for the frequent `peekTap` /
`leap`, each ≤ 4 words), Vietnamese lines carry diacritics and a warm "Bé ơi … nhé!" wording, every prompt × colour / shape /
size / animal / n (acorns 1–12, EN singular "one acorn"), every name kind × value (the 8 forest friends' names and sounds
exactly, stripped sounds unique), `drumPhrase` for every peeker kind, VI hats say "mũ đỏ" (never "mũ màu đỏ"), no `màu màu`,
no unfilled `{param}`, no "a oval", a negative-word ban, **no word of the bakery this was forked from in any visible line**
(bakery / baker / cookie / cupcake / pot / jar / frosting / puppy / woof / bell / hedgehog / sparrow / oven / chef /
chocolate / chips / crumbs / shelf / window / the farm animals cow, pig, sheep, hen, cat, moo, oink, meow — and the older
ice-band words ice / drum / penguin / lantern / cymbal / music / song / band … — VI bánh / hũ / cún / nhím / chim sẻ / lò
nướng / sô-cô-la / kem / gâu / tiệm / chuông / reng / trống / cánh cụt / băng / đèn / bò / heo / lợn / mèo / cừu / gà / nhạc /
bài hát; only the `ui.music` setting "Music" / "Nhạc nền" stays) **and none in the source comments of the three files**
(bakery / cookie / cupcake / puppy / hedgehog / sparrow / bánh / cún / nhím / penguin / ice / trống …; internal identifiers
`drum*`, `lantern`, `cymbal` stay by contract), holes not pots in the enter / party / idle / knock lines, the child's name
(empty name → no dangling comma), `words()` (digits, no-diacritic forms, animal sounds) matched back by the matcher, exact
right / wrong / count-run lines plus a sweep of every peeker × topic × wanted answer, first-letter words (animals + camp
words, no tone marks, no digraphs), every Talk choice kind (`choiceWords`, `talkWrong`, spoken answer — also the animal's
sound — → right choice), speech text, the tap input layer (fake DOM: a 60-move slide, capture, extra fingers, cancel),
parent hold gate, voice queue / interrupt / unlock / volume / test speed with a fake `speechSynthesis`, recognizer. **With
the camp `content.js`** (detected by its forest `CP.ANIMALS`) the test renders every `promptKey` / Talk key + params, the
name of every peeker, the right line of every target and the wrong line of every other peeker that `makeRound` /
`makeTalk` produce for ages 3–7 in EN + VI. The engine (voice queue, iOS fixes, matcher, kid-proofing) is the proven one
from the sister games; the wording is new.

## 0. Wording principles (Nunu, the baby elephant camper)
- **Nunu** is a small, round, warm-grey baby elephant in a khaki bucket hat and a cream neckerchief (DESIGN §0.6).
  EN "Nunu"; VI lines "Nunu", titles **"Voi Nunu"** (the welcome introduces him: "Mình là voi Nunu"). Title "Nunu’s Camp
  Peekaboo" / "Voi Nunu Chơi Ú Òa Ở Trại"; logo lines `ui.logo1` / `ui.logo2` = "Nunu’s" / "Camp Peekaboo", "Voi Nunu" /
  "Chơi Ú Òa Ở Trại".
- **TTS of "Nunu" — no rewrite.** English voices read /ˈnuːnuː/; "Nu-nu" is two ordinary Vietnamese syllables for Linh.
- **Peekaboo flavour everywhere**: EN "Peekaboo!", "Boo!", "Whee!", "Hee-hee!", "Knock knock!" — VI **"Ú òa!"**, "Hú hà!",
  "Hi hi!", "Cốc cốc!". The verbs are **find / tap / spot** — VI **tìm / chạm**. No hitting words (no "boom", "whack",
  "đập"): the friends are played with, not hit.
- **Holes**: a burrow, a hollow stump, a hollow log or a rocky den — every line just says **"hole" / "cái hang"** ("Tap a
  hole!" / "Bé chạm vào cái hang nhé!").
- **Things** (DESIGN §0.3/§0.10; the internal kind names stay): beanie mole (`drum`) "the mole in the red hat" / **"bạn chuột
  chũi đội mũ đỏ"** (VI uses the bare colour after "mũ": "mũ đỏ", "mũ xanh dương" — `{hue}` in the prompt strings, never
  "mũ màu đỏ"); size "the big mole" / **"bạn chuột chũi to"**, "bạn chuột chũi nhỏ"; shape sign (`shape`) "the mole with the
  star sign" / **"bạn chuột chũi cầm biển hình ngôi sao"** (VI always `shapeH`: "hình tròn / hình vuông / hình tam giác /
  hình ngôi sao / hình trái tim / hình chữ nhật / hình thoi / hình bầu dục"; a Talk question "Hình ngôi sao là cái nào
  nhỉ?"); counting mole (`dots`) "the mole with 3 acorns" / **"bạn chuột chũi có ba quả sồi"** (EN "one acorn"; `{items}`
  = "acorns" / "quả sồi" with the classifier "quả"; the count run "One, two, three acorns!" / "Một, hai, ba quả sồi!");
  animals "the owl" / **"con cú"** (the classifier "con"); glyph signs "letter B", "number five" / "chữ B", "số năm". The
  legacy `big` kind (beat mode, never generated) is "the big mole" / "bạn chuột chũi to".
- **Wrong lines name the tapped mole short in VI** (`drumPhrase(…, {short:true})`): "Hi hi! Đó là bạn đội mũ xanh dương.
  Bạn đội mũ đỏ đâu nhỉ?", "Đó là bạn cầm biển hình tròn. Biển hình ngôi sao đâu nhỉ?", "Bạn này có bốn quả sồi. Bạn có
  ba quả sồi đâu nhỉ?". Size keeps the full "bạn chuột chũi nhỏ / to" ("bạn nhỏ" alone would mean "little friend").
- **Forest friends + sounds** (`name(lang, 'sound', a)`, `soundOf`):

  | animal | EN | EN sound | VI | VI sound | VI word (initial) |
  |---|---|---|---|---|---|
  | owl | owl | hoo-hoo | con cú | cú cú | cú (C) |
  | frog | frog | ribbit | con ếch | ộp ộp | ếch (Ê — skipped) |
  | duck | duck | quack | con vịt | cạp cạp | vịt (V) |
  | bear | bear | grr | con gấu | gừ gừ | gấu (G) |
  | mouse | mouse | squeak | con chuột | chít chít | chuột (C — skipped: digraph "ch") |
  | wolf | wolf | awoo | con sói | hú hú | sói (S) |
  | bee | bee | buzz | con ong | vo ve | ong (O) |
  | goat | goat | maa | con dê | be be | dê (D) |

  The owl says **"cú cú"**, never "hù hù" (stripped it would be the wolf's "hu hu"). Every sound stays unique without
  diacritics (tested), so a spoken "cap cap" or "gu gu" names one animal. The animal ask is by the sound: "Who says
  hoo-hoo? Find the owl!" / "Ai kêu cú cú? Bé tìm con cú nhé!"; right = sound + name ("Hoo-hoo! The owl!" / "Cú cú! Con
  cú!"); a wrong animal giggles and says ITS sound, then the goal ("Hee-hee! The frog says ribbit! Where’s the owl?" / "Hi
  hi! Con ếch kêu ộp ộp! Con cú đâu nhỉ?").
- **Colours**: `name('vi','color','red')` = **"màu đỏ"** (Talk answers "Là màu đỏ đó!", shape signs "biển hình ngôi sao màu
  xanh dương"); hats use the bare form (`hue`) "đỏ". VI strings **never write "màu {color}"** (tested).
- **Never negative**: a wrong friend *giggles* — the line starts with "Hee-hee!" / "Hi hi!", names what was tapped, then
  asks where the goal is ("Hee-hee! That’s the mole in the blue hat. Where’s the red one?"). Taps on hidden holes ("Knock
  knock!"), brushes, triangle taps and taps on the meadow are never mistakes. Maths never gives the answer away. Tested word
  ban: no / not / wrong / bad / fail / mistake / oops / fall / sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng /
  trật / đổ / ngã / không phải / nhầm ("Autumn leaves are falling" / "lá rơi" is fine: not the banned words).
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "kìa!", "giỏi quá!";
  correct classifiers: **con** cú / con ếch …, **quả** sồi, **cái** mũ / cái hang, **tấm** biển, **lá** cờ, **chú** chim
  xanh. `ask(…, {next:true})` drops a leading "Bé ơi," after every VI prefix ("Thêm nữa nhé! Bạn nào kêu …", "Tiếp nào! Bé
  tìm bạn chuột chũi đội mũ đỏ nhé!"), never puts a prefix ending in "nhé!" / "nào!" before a prompt with the same
  particle, and **never runs the open prefix "Now," / "Giờ thì" into an exclamation** ("Peekaboo!", "Ú òa!", "Listen:",
  "Mình …"): then a "Next one!" / "Tiếp nào!" kind is used.
- **Child's name**: `setChild(name)`; with an empty name every `{child}` variant is skipped, and "bé {child}" → "bé",
  ", {child}!" → "!" (no dangling comma; tested over every key). `right` has a name variant (REQUIREMENT): "Peekaboo — you
  found it, Mai! The mole in the red hat!" / "Ú òa! Bé tìm ra rồi, Mai ơi! Bạn chuột chũi đội mũ đỏ!".
- **First letters (age 6–7)**: EN owl O, frog F, duck D, bear B, mouse M, wolf W, bee B, goat G; VI cú C, ếch Ê, vịt V, gấu G,
  chuột C, sói S, ong O, dê D (`WORD_LIST`; = content.js `CP.TOY_WORDS`). The VI initial never carries a tone mark (cú → C).
  Initials repeat (bear / bee B, cú / chuột C), so content.js picks animals with distinct initials per round. **Never an
  ambiguous letter**: `INITIAL_SKIP` / `initialOk(lang, animal)` keeps vi "chuột" (starts with the digraph "ch", which a
  child hears as "chờ", not "cờ") and vi "ếch" (Ê, not in the letter pool) out of 'initial' rounds. Camp words for
  first-letter lines (`CAMP_WORDS`, found by `initialOf`): tent T / lều L, acorn A / hạt sồi H, hat H / mũ M, log L / gỗ G,
  flag F / cờ C.
- **Chapters = seasons (DESIGN §0.10)**, `weather.<mood index 0..3>`: `weather.0` "Spring at the camp — flowers everywhere!" /
  "Mùa xuân ở trại — hoa nở khắp nơi!", `weather.1` "Summer! Sunny and warm!" / "Mùa hè rồi! Nắng ấm quá!", `weather.2`
  "Autumn leaves are falling!" / "Mùa thu lá rơi kìa!", `weather.3` "Winter! Snow on the tents!" / "Mùa đông! Tuyết phủ trên
  lều kìa!" (the dash = a short pause).
- **Surprises** (internal keys unchanged): `lamb` = a chipmunk along the meadow edge ("A chipmunk is filling its cheeks!" /
  "Bạn sóc chuột nhét đầy má kìa!"; tap → "Munch munch! Puffy cheeks!" / "Măm măm! Má phồng to quá!"), `bird` = a bluebird on
  the bunting rope ("A bluebird on the flags!" / "Chim xanh đậu trên dây cờ kìa!"; tap → "Tweet! The bluebird sings!" /
  "Chíp chíp! Chim xanh hót nè!"), `fireflies` = summer fireflies ("Fireflies! Tap them!" / "Đom đóm kìa! Bé chạm thử
  nhé!"; tap → "Twinkle!" / "Lấp lánh!").
- **Flags** (`lantern`, bubble only): "A new flag for the camp!" / "Thêm một lá cờ cho trại nè!". **Triangle** (`cymbal`):
  "Ting!" / "Leng keng!"; the party end "Ting-a-ling! Peekaboo, everybody!" / "Leng keng! Ú òa cả nhà!".

## 1. API (`CP.I18N`) — for main.js
All helpers never throw and never return a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).
`e` = the world event **plus** `{ topic: world.topic, params: <current step's params>, promptKey: <current step's key>,
mode: <step mode>, thing: <the peeker's thing> }` (main's `ev2(e)` does this). For `wrong` add the tapped peeker's thing —
if it is missing, it is rebuilt from `e.got` {nameKind, nameValue} + topic.

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}` (also gives `{hue}`), `{shape:'star'}`, `{animal:'owl'}` (also gives `{sound}`, `{word}`), `{size:'big'}` / `{big:true}`, `{n:3}` (gives `{num}`, `{times}`, `{items}`), `{i, n}` (gives `{done}`, `{left}`); `{thing:{…}}` → its phrase; `{kind,value}` / `{nameKind,nameValue}` objects are named |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Peekaboo! Where’s the mole in the red hat?" / "Now, can you spot the mole in the red hat?" / "Tiếp nào! Bé tìm bạn chuột chũi đội mũ đỏ nhé!" |
| `sayRight(lang, e, rng?)` | `right` → "Peekaboo! The mole in the red hat!", "You found the mole in the red hat! Whee!", "Peekaboo! The mole with the blue star sign!" (p.shapes5 only), "Peekaboo! Letter B!" · vi "Ú òa! Bạn chuột chũi đội mũ đỏ!"; **animals** "Hoo-hoo! The owl!" / "Cú cú! Con cú!"; acorns: with `e.count {n}` the run "One, two, three acorns!" / "Một, hai, ba quả sồi!", without it "Peekaboo! The mole with three acorns!"; add/sub "Five! 2 + 3 is five!"; oddeven "Seven is odd!"; initial "W is for wolf!" / "Chữ D, dê!" |
| `sayWrong(lang, e, rng?)` | `wrong` → colours "Hee-hee! That’s the mole in the blue hat. Where’s the red one?" / "Hi hi! Đó là bạn đội mũ xanh dương. Bạn đội mũ đỏ đâu nhỉ?"; shapes "Hee-hee! That’s the mole with the circle sign. Where’s the triangle sign?"; size "Hee-hee! That’s the small mole. Where’s the big one?" / "Hi hi! Đó là bạn chuột chũi nhỏ. Bạn chuột chũi to đâu nhỉ?"; animals "Hee-hee! The frog says ribbit! Where’s the owl?"; acorns "Hee-hee! That mole has four acorns. Where’s the mole with three acorns?" / "Hi hi! Bạn này có bốn quả sồi. Bạn có ba quả sồi đâu nhỉ?"; letters "Hee-hee! That’s letter D. Where’s letter B?"; maths "Hee-hee! That’s number six. Let’s count again!"; parity, initial as before |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`) — one acorn counted aloud |
| `sayCountRun(lang, n, kind?)` | "One, two, three!" (default); `'dots'` or an acorn-mole thing → "One, two, three acorns!" / "Một, hai, ba quả sồi!"; n = 1 "One acorn!" |
| `sayCountDone(lang, n, 'dots', rng?)` | "Three acorns! Hooray!" / "Ba quả sồi! Hoan hô!" (optional) |
| `sayBeatNudge(lang, e, rng?)` | legacy beat mode only (never generated here): "Two! One more!" / "Hai lần rồi! Thêm một lần nữa!" |
| `sayName(lang, thing \| e)` | a peeker's plain name: "the mole in the red hat" / "bạn chuột chũi đội mũ đỏ", "con dê" (Talk aria, tests) |
| `sayPickup(lang, e)` / `sayTap(lang, e)` | "The mole in the red hat!" / "Look, the owl!" (`name.say`, `tap`); `sayPlaced` = `sayRight` |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | missed Talk answer: "It is blue! Good try!", "It is an oval! Good try!", "It is the bee, buzz! Good try!" / "Là con vịt đó, cạp cạp! Bé cố gắng lắm!", "It is the big one! Good try!" / "Là bạn chuột chũi to đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing}` (color / beanie mole with colour → colour; mole with `big` / size → size; shape → shape; animal / sound → animal incl. its sound; number / dots → number; glyph → letter / number) — pass as `Voice.listen({choices:[{id, words}]})` |
| `drumPhrase(lang, thing, {art, color, size, short, bare})` (alias `piecePhrase`) | "the mole in the red hat", "the big mole", "the mole with the star sign" (colour only with `color:true`), "the mole with five acorns", "the owl", "letter B", "small b", "number five" / "bạn chuột chũi đội mũ đỏ", "bạn chuột chũi to", "bạn chuột chũi cầm biển hình ngôi sao", "bạn chuột chũi có năm quả sồi", "con cú", "chữ b thường", "số năm"; `short:true` (vi) → "bạn đội mũ đỏ", "bạn cầm biển hình tròn" (`drum:true` is accepted and ignored) |
| `phrase(lang, thing \| choice \| {nameKind, nameValue})` | the same for anything (ui.js aria labels) |
| `name(lang, kind, value)` | kinds `color, hue, shape, shapeH, size, drum (→ beanie mole), big, dots (→ acorns), animal, sound, word, number, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers, sounds for animals) |
| `soundOf(lang, animal)` | "hoo-hoo" / "cú cú" |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "G is for", "starts with F", "Big B / small b"), + − =, " — " → ", ", "…" → ".", vi "chữ B" → "chữ bờ"; EN short sounds a voice might spell: "grr" → "gurr", "maa" → "mah", "awoo" → "ah-woo"; "Nunu" unchanged |
| `initialOf(lang, animal \| campWord)` | `{word, first}` ("cú", "C"; "tent", "T"; "hạt sồi", "H") |
| `initialOk(lang, animal)` | false for vi mouse ("chuột", digraph ch) and vi frog ("ếch", Ê) — keep them out of 'initial' rounds |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS (owl frog duck bear mouse wolf bee goat), SHAPES, COLORS, DRUM_KINDS (drum shape big dots animal glyph), NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, LETTER_VI, WORD_LIST, CAMP_WORDS, INITIAL_SKIP, MAX_COUNT (20)` |

### 1.1 World event → line (DESIGN §0.9) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *prompts are protected* (the guard in `speakPrompt` lasts until the
prompt has actually been spoken: from its `onStart` **600 ms + 95 ms × chars**); *feedback (right / wrong) interrupts* unless
the prompt is still protected; *the wrong line is protected the same way*; *count words interrupt the previous count word*
(never queue counts); *round-done praise, hints and the party ask queue*; *skip a new praise if one started < 1.2 s ago*;
the peekaboo motion itself (`peekUp`, `peekDown`, `land`, `drumIn`), brushes, soft taps, painted flags, the triangle ring
and the party wave have **no line** (sound only — the friends' "boo!" / "hee-hee" are synthesized sounds, not speech);
`peekTap` and `leap` are **rare, short and only when Nunu is free**; speech is log-only for `speed > 1`
(`Voice.setSpeed(n)`, also read from `?speed=` by `Voice.init`). Nunu never talks over the child's turn more than needed:
one line per event at most. No wording repeats one of the last 3 of the same key (main's no-repeat picker over the variant
arrays — every key keeps ≥ 3 variants).

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` — weather = the mood index 0..3: "Spring at the camp — flowers everywhere!" / "Summer! Sunny and warm!" / "Autumn leaves are falling!" / "Winter! Snow on the tents!" | interrupt (new chapter), weather queued |
| `round {round, surprise}` | `t('enter')` in the bubble ("Here come the peekaboo friends!" / "Các bạn ú òa tới rồi nè!"), not spoken — the prompt follows | — |
| `drumIn {id, i, x, y}` | — (the hole opens, a soft grass "fwump") | no line |
| `peekUp {id, x, y, quick}` | — (a soft "pop" / "boo!" sound per friend; at enter and in the party wave many come at once) | **no line ever** |
| `peekDown {id, x, y}` | — (a soft "fwip" as it ducks) | **no line ever** |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first && step > 0})` — bubble + voice ("Peekaboo! Where’s the mole in the red hat?", "Who says hoo-hoo? Find the owl!", "Find the mole with three acorns!"); remember it for `pokeNunu` / `idle`; Nunu `beat` pose (ears over his eyes) 0.6 s | **protected prompt** (`priority: true`) |
| `peekTap {id, x, y}` (a tap on a hidden hole: the friend quick-peeks up; never judged) | `t('peekTap')` ("Knock knock!", "Who’s in there?", "Hello in there!", "Knock knock! Peekaboo!" / "Cốc cốc!", "Ai ở trong đó?", "Chào bạn trong hang!", "Cốc cốc! Ú òa!") — **at most 1 in 4 peekTaps** (`if (++peekTaps % 4 === 1)`) **and only when Nunu is free** (`canInterrupt() && !speaking()`), never within 2.5 s of the last one; otherwise only the knock sound | never interrupts, never queued (drop it) |
| `ring {id, thing, note, judged, brush?}` | — (the tap sound; a brush softer) | no line ever |
| `count {id, i, n, x, y}` (acorn mole, right answer: the acorns light one by one before the leap) | `sayCount(lang, i)` ("One!", "Two!" / "Một!", "Hai!") for **i < n**; for i === n say nothing — the `right` line that follows is the count run | **interrupt** the previous count word; no queue |
| `right {id, thing, x, y, count?}` | `sayRight(lang, e)` — "Peekaboo! The mole in the red hat!", animals "Hoo-hoo! The owl!", acorns (with `e.count`) "One, two, three acorns!" | interrupt (feedback), never over a protected prompt (then queue); then protected |
| `leap {id, x, y}` (take-off of the somersault, right after `right`) | optional `t('leap')` ("Whee!", "Boing!", "Up, up, up!", "What a flip!" / "Hú hà!", "Hây da!", "Nhảy nào!", "Lộn một vòng nè!") **only when nothing is speaking** — normally the `right` line is still playing, so this is skipped; the soil puff + "boing" sound do the work | never interrupts, never queued |
| `land {id, x, y, v}` | — (a soft thud into the hole, the mound wobbles) | no line |
| `lantern {i, x, y}` | — (the flag fills with colour, a white star stamps on; optional bubble `t('lantern')` "A new flag for the camp!" / "Thêm một lá cờ cho trại nè!") | no voice |
| `stepDone {step, last}` | — (the next `ask` follows `askGap` with the `next` wording; the right line is the praise) | |
| `wrong {id, got, want, streak, x, y}` | `sayWrong(lang, e + {thing})` ("Hee-hee! That’s the mole in the blue hat. Where’s the red one?" / "Hi hi! Đó là bạn đội mũ xanh dương. Bạn đội mũ đỏ đâu nhỉ?"); at most one wrong line per 1.5 s; after the 2nd miss the hint follows | interrupt unless protected (then queue); then **protected** for 600 + 95 ms × chars |
| `soft {x, y}` / brush of a done hole | — (a soft "tok") | no line |
| `hint {id}` | `t('hint')` ("Psst! Look at the shining one!" / "Nhìn nè! Bạn này đang lấp lánh.") | **queue** (the wrong line goes first) |
| `assist {}` | `t('hint')` ("Nunu will help! Tap this one!") | queue |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` (≤ 4 times, then stay quiet) | queue |
| `pokeNunu` | repeat the current prompt (> 3 s after it was asked, not while Nunu is still saying it); with no prompt (party / out) `t('nunu.poke')` ("Toot toot! Hi there!" / "Voi Nunu chào bé nè!") | interrupt |
| `cymbalTap {x, y}` (the child taps the camp triangle) | `t('cymbal.tap')` ("Ting!" / "Leng keng!") — **rarely**: at most once per 8 s and only when nothing is speaking; otherwise just the triangle sound | never over a prompt; no queue |
| `roundDone {round, stars, misses}` | ONE line: `t('great')` (0 misses, "Great finding, {child}!") or `t('praise')` | **queue** (never cut the right line); skip if a praise started < 1.2 s ago |
| `songAsk {}` (party starts) | `t('song')` ("Peekaboo party! Tap a hole!" / "Tiệc ú òa nào! Bé chạm vào cái hang nhé!", ≤ 10 words) **once per session**, then `t('songShort')` ("Peekaboo party!" / "Tiệc ú òa!", ≤ 3 words) + bubble | queue after the praise, protected like a prompt; dropped when the child already started the wave |
| `songNote {id, i, note}` | — (the wave: every friend pops up "boo!", the flag above flutters; duck the music) | no line |
| `cymbal {x, y}` (Nunu rings the triangle with his trunk at the end of the wave) | — (the "ting-a-ling!" sound; Nunu `cheer`) | no line |
| `songDone {auto}` | `t('songDone')` ("Ting-a-ling! Peekaboo, everybody!" / "Leng keng! Ú òa cả nhà!") **only after the last party of a chapter** (before `levelDone`); otherwise no line — the wave + triangle is the reward | queue |
| `drumsOut {}` | — (every friend ducks, the holes sink away) | |
| `lamb` / `lambTap` | `t('surprise.lamb')` ("A chipmunk is filling its cheeks!" / "Bạn sóc chuột nhét đầy má kìa!") via `sayWhenFree` / `t('lamb.tap')` ("Munch munch! Puffy cheeks!" / "Măm măm! Má phồng to quá!") | free-line / interrupt (tap feedback), never over a protected prompt |
| `bird` / `birdTap {note}` | `t('surprise.bird')` ("A bluebird on the flags!" / "Chim xanh đậu trên dây cờ kìa!") / `t('bird.tap')` (the bluebird sings; line only if nothing is speaking) | same |
| `fireflies` / `fireflyTap {x, y}` (summer chapter) | `t('surprise.fireflies')` ("Fireflies! Tap them!" / "Đom đóm kìa! Bé chạm thử nhé!") / `t('firefly.tap')` (at most one tap line per 2 s) | same |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` ("What colour is this hat?", "Which shape is the sign?", "How many acorns?", "Who says ribbit?"); mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | queued after the praise; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question (n ≤ 3) | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` | queue |
| `sessionDone {stars, songs}` | `t('party')` ("Look at all our camp flags!" / "Nhìn cờ trại của mình nè!"), then `t('session.done', {stars})` | interrupt, then queue |

Notes for main.js (lead):
- **No key was added, renamed or removed** — every key main.js / ui.js / index.html use is still there with the same
  `{params}` (tested). The only new param is `{hue}` inside the `p.colors` strings; it is derived from `{color}`, so
  main / content keep sending `{color:'red'}`.
- `weather.<i>` is still indexed by the mood index 0..3 (= spring, summer, autumn, winter).
- `sayBeatNudge` / `beatNudge` / `p.beat` / `right.beat` stay (reworded, harmless) because main.js still references
  `sayBeatNudge`; nothing generates beat steps.
- Comments in main.js that still describe the older games (the header's drums / lanterns / bells, the `peekTap` case's
  "a knock on a pot") are only comments — say hole / flag / triangle when convenient.
- `index.html` still has the bakery first-paint text (title, apple-mobile-web-app-title "Peekaboo Bakery", description,
  canvas aria-label, `#logo2` "Peekaboo Bakery"). ui.js overwrites the logo from `ui.logo1/2` at boot, but the static text
  should read: `<title>Nunu's Camp Peekaboo · Voi Nunu Chơi Ú Òa Ở Trại</title>`, app title "Camp Peekaboo", logo "Nunu’s" /
  "Camp Peekaboo", and a camp description.
- content.js: for VI 'initial' rounds skip `I18N.initialOk('vi', a) === false` animals (chuột: digraph "ch"; ếch: Ê).
  content.js's own `initialOf` already drops ếch; it should also drop chuột.

### 1.2 Key list
- **ui.\***: `title, logo1, logo2, subtitle ("Find the peekaboo friends, paint the camp flags!" / "Bé tìm các bạn ú òa, tô màu
  cờ trại nhé!"), tagline ("Play peekaboo at camp with Nunu the little elephant!" / "Bé cùng voi Nunu chơi ú òa ở khu cắm trại
  nhé!"), play, playAgain, home, paused, resume, settings, holdForParents, age, years {n}, language, name, namePlaceholder,
  sound, music, volume, quieter, louder, voice ("Nunu’s voice" / "Giọng của Nunu"), mic, done, stars, chapter {n}, allDone
  {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay, listening ("Nunu is listening…"), tapNunu,
  tapHint ("Tap a friend when it peeks out"), swipeHint ("Tap a hole to say hello" / "Bé chạm vào cái hang để chào các bạn
  nhé"), skip, gallery ("Our camp flags" / "Cờ trại của bé"), langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colours" / "Màu sắc", shapes "Shapes" / "Hình dạng", size "Big and Small" / "To và
  nhỏ", count "Count the Acorns" / "Đếm quả sồi", animals "Forest Friends" / "Bạn trong rừng", letters "Letter Signs" /
  "Biển chữ cái", lower, initial, add, sub, oddeven (unchanged).
- **weather.0..3** (spring, summer, autumn, winter — one string each, see §0).
- **Prompts** (3 wordings; required params → else the fallback) — what content.js sends: `p.colors {color}` (strings use the
  derived `{hue}`), `p.shapes {shape}` (a `{color}` param is ignored), `p.shapes5 {shape, color}` (→ `p.shapes`), `p.size
  {size}` or `{big}` (→ `p.sizeAny`), `p.animals {animal}` (+ derived `{sound}`), `p.count {n, kind 'dots'}`, `p.letters
  {letter}`, `p.lower {letter, small}`, `p.initial {letter, animal}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`;
  legacy `p.beat {n}` (`{timesHead}`, `{times}`; vi "lần"); `p.any`; `p.next` ("Next one!", "One more!", "Now," / "Tiếp
  nào!", "Thêm nữa nhé!", "Giờ thì").
- **Lines**: `name.say {thing}`, `tap {thing}`, `right {thing}` (+ a `{child}` variant), `right.label {label}`,
  `right.animal {sound, thing}`, `right.beat {num, times}` (legacy), `right.parity {num, parity}`, `right.initial {letter,
  word}`, `right.sum {expr, ans}`, `right.any`, `countDone {num, items}`, `beatNudge {done, left}` (legacy), `lantern`,
  **`peekTap`** (4 wordings, ≤ 4 words), **`leap`** (4 wordings, ≤ 4 words), `wrong.thing {got, want}`, `wrong.animal {got,
  gotSound, want, sound}`, `wrong.count {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`, `wrong.initial
  {word, first}`, `wrong.any`, `stepDone`, `song` (party ask, ≤ 10 words), `songShort` (≤ 3 words), `songDone {child}`,
  `cymbal.tap`, `enter`, `surprise.lamb`, `lamb.tap`, `surprise.bird`, `bird.tap`, `surprise.fireflies`, `firefly.tap`,
  `nunu.poke`, `hint`, `idle {child}`, `praise`, `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors` "What colour is this
  hat?" / "Cái mũ này màu gì nhỉ?" (never says the colour), `talk.colorsWhich {color}` "Which hat is red?" / "Cái mũ nào màu
  đỏ nhỉ?", `talk.shapes {shape}` "Which one is the star?" / "Hình ngôi sao là cái nào nhỉ?", `talk.shapesAny` "Which shape
  is the sign?" / "Tấm biển này hình gì nhỉ?", `talk.shapes5`, `talk.size {size}` "Which mole is big?" / "Bạn chuột chũi nào
  to nhỉ?", `talk.count` "How many acorns?" / "Có mấy quả sồi nào?" (never says n), `talk.animals {animal}` → **"Who says
  ribbit?" / "Ai kêu ộp ộp nhỉ?"** (→ "Who is this?" / "Đây là con gì nhỉ?"), `talk.animalsWho`, `talk.letters`,
  `talk.lower`, `talk.initial {animal}`, `talk.add / sub {a, b}` (→ `talk.calc`), `talk.oddeven {parity}`; `talk.wrong(.a,
  .animal {answer, sound}, .size, .letter, .small, .number, .any)`.

### 1.3 Names
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare (hats): đỏ, xanh dương … |
| shape (shapeH) | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục (shapeH — used in every sign phrase and prompt: hình ngôi sao, hình trái tim) |
| drum (a beanie mole) | mole in the red hat, big mole | bạn chuột chũi đội mũ đỏ, bạn chuột chũi to |
| shape (a sign mole) | mole with the star sign | bạn chuột chũi cầm biển hình ngôi sao |
| big (legacy) | big mole | bạn chuột chũi to |
| dots | one acorn, five acorns | năm quả sồi (phrase "bạn chuột chũi có năm quả sồi") |
| animal | owl, frog, duck, bear, mouse, wolf, bee, goat | con cú, con ếch, con vịt, con gấu, con chuột, con sói, con ong, con dê |
| sound | hoo-hoo, ribbit, quack, grr, squeak, awoo, buzz, maa | cú cú, ộp ộp, cạp cạp, gừ gừ, chít chít, hú hú, vo ve, be be |
| word (initial) | as animal (O, F, D, B, M, W, B, G) + camp words tent T, acorn A, hat H, log L, flag F | cú C, ếch Ê, vịt V, gấu G, chuột C, sói S, ong O, dê D + lều L, hạt sồi H, mũ M, gỗ G, cờ C |
| size | big, small | to, nhỏ |
| number 0–20, letter, sum, diff, parity | words; letters as written; "two plus three"; odd / even | words; kindergarten phonics (b → bờ, c → cờ, k → ca, q → quờ, y → i dài …); "hai cộng ba"; lẻ / chẵn |

Spoken extras (`words`): EN "an owl", "owlet", "hoot", "hoo hoo", "froggy", "croak", "ducky", "duckling", "quack quack",
"teddy bear", "bear cub", "grrr", "growl", "mice", "squeak squeak", "eek", "wolfie", "howl", "aroo", "bumblebee", "honeybee",
"buzz buzz", "billy goat", "maa maa", "meh" … / VI "cú", "cú mèo", "chim cú", "ếch", "con nhái", "ộp", "vịt", "quạc quạc",
"gấu", "gấu con", "gấu nâu", "gừ", "chuột", "chuột nhắt", "chút chít", "sói", "chó sói", "hú", "a hú", "ong", "ong mật", "vù
vù", "dê", "dê con", "bê bê" — every form also without diacritics ("cu", "vit", "gau", "chuot", "soi", "de", "cap cap",
"op op", "gu gu", "hu hu"). Size: "bạn to", "chuột chũi to", "bạn chuột chũi nhỏ", "big mole". Ambiguous single words match
nothing: "con", "bạn", "xanh". "là con cú đó", "mũ đỏ", "biển hình ngôi sao", "the mole in the red hat", "the red hat",
"the star sign", "the big mole" all match. No spoken form is shared by two values of one kind (tested). `animalOf` also
accepts "owlet" → owl, "duckling" → duck, "bear_cub" / "cub" / "teddy" → bear, "wolf_pup" → wolf, "bumblebee" /
"honeybee" → bee, "billy_goat" → goat; an unknown animal is named as written (underscores → spaces) and never throws.

## 2. Voice (`CP.Voice`) — the proven engine
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**, `say` resolves `{spoken:false, reason:'speed'}`; `init` reads `?speed=`),
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `CP.debug.voiceLog`, also when muted or at test speed), `spoken(lang, text)`, `RATE` 0.9 /
`PITCH` 1.2, `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null,
transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox, Bells …) −60. Lists are
  read at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Nunu: **rate 0.9, pitch 1.2** (a small cheerful baby elephant — young and bright, not squeaky; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese
  tones).
- Count words are tiny utterances ("One!"); with `interrupt` the engine cancels and speaks after 50–90 ms, so an acorn lit every
  0.5 s still gets its number (the previous one is cut, never queued).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting). TTS loudness itself is the
  phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s, Chrome cuts utterances at
  ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.
- Music ducking: duck the music bed on `onStart`, restore on `onEnd`; the party wave's own pops and the triangle are not ducked.

## 3. iOS / Safari findings (re-checked 4 Dec 2026)
- **2026 check**: a web search for iOS 26 / Safari 26–27 Web Speech changes turned up the Safari 27 release notes and the
  same iOS 26 voice-selection regression thread as before, plus native-only reports (SFSpeechRecognizer on iOS 26.4/26.5
  simulators, phonetic pronunciation in the iOS 27 beta). Nothing changes `speechSynthesis` / `webkitSpeechRecognition` for a
  web page in a way that needs a code change, so the engine stays as it is. Re-test on a real device when iOS 27 ships widely.
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet). All game sounds (pops, giggles, the triangle) are synthesized Web Audio, so this matters most here.
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale").
- **Vietnamese voice "Linh"**: built into iOS/iPadOS (vi-VN), so `getVoices()` lists it even when nothing was downloaded;
  `voice.js` sets `utterance.voice` by name. Better one: **Settings › Accessibility › Spoken Content › Voices › Vietnamese**
  (Linh Enhanced if offered). iOS 26 regression: the voice chosen in Spoken Content is ignored by web speech and downloaded
  Enhanced voices are often missing from `getVoices()` — so we never rely on the default voice. `hasVoice('vi') === false`
  (no vi voice at all, e.g. some Android / desktop browsers) → show `ui.voiceMissing`. Linh reads the onomatopoeia ("ùm bò",
  "cạp cạp", "gừ gừ", "ộp ộp", "hú hú", "vo ve", "chít chít", "Ú òa", "Cốc cốc", "Leng keng") as ordinary syllables — fine.
  EN voices read "hoo-hoo" (the hyphen is a short break), "quack", "ribbit", "buzz", "squeak", "Ting-a-ling", "Peekaboo",
  "Hee-hee", "Whee" naturally; consonant-only or doubled-vowel sounds are sent as "gurr" (grr), "mah" (maa), "ah-woo"
  (awoo) so no voice spells them. Keep sound words short: Samantha stretches long letter runs ("grrrrr") into
  odd vowels or spelled letters on some iOS versions.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled (it
  usually needs a network) and is **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed`
  turns it off for the session. Vietnamese recognition (`vi-VN`) works but often returns words without diacritics or with the
  wrong tone ("con cu", "con vit", "cap cap", "gau") — the matcher compares stripped forms too, and keeps every animal's
  stripped forms unique (tested). Apple's on-device SpeechAnalyzer (iOS 26) is
  native-only. The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- Reported WebKit hang: `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a
  fresh recognizer per `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).
Sources: MDN `AudioSession.type`; W3C Audio Session WD; Apple Developer Forums thread 804648 ("AVSpeechSynthesisVoice ignores
user-selected voices in iOS 26"), 840302 (SFSpeechRecognizer on iOS 26.4/26.5 simulators), 835921 (phonetic pronunciations
in iOS 27 beta 1); Safari 27 release notes (developer.apple.com/documentation/safari-release-notes); Apple support "Hear
iPhone speak the screen" (Spoken Content).

## 4. Input (`CP.Input`) — one-finger TAP
```js
const detach = CP.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y), // press on a hole / friend → judged at once (or it peeks up)
  move:   (x, y, ev) => world.pointerMove(x, y), // EVERY move of that finger, in order (a slide may start the party)
  up:     (x, y, ev) => world.pointerUp(x, y),   // end of the gesture
  cancel: ()         => world.cancelDrag(),      // pointercancel, blur, hidden, rotation → the gesture ends, no more taps
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event. Never a point object** (the Dino Nest Sort pitfall: `p => world.pointerDown(p.x, p.y)` taps nothing). It is
documented in a box at the top of `input.js` and tested. Non-finite points are dropped; an `up` without a mappable point
becomes `cancel()`.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**) — the tap lands with no delay, which matters for peekaboo (a friend is up only a few seconds; a fast
  second tap is a new `pointerdown`; there is no double-tap zoom: `kidProof`). Every `pointermove` of that finger reaches
  `move` synchronously and unthrottled (tested: a 60-move slide arrives complete and in order, the release point far outside
  the canvas still reaches `up`), `up` arrives exactly once — also when lifted over the HUD / bubble (capture + window
  fallback, no double delivery). iOS sends one move per frame, so a fast slide jumps 40–80 px between moves: the world tests
  the **segment** from the previous point against each hole's hit area, not just the point.
- **Extra fingers are ignored** (a resting second hand never taps a second friend or restarts the gesture). Recovery when the active finger is known to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a
  mouse press replacing a touch, the touch-fallback's active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS`
  (6 s; only checked when another finger presses) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.
- Functional QA must drive **real CDP touch events** (a tap on an up friend, a tap on a hidden hole → peek-up, a tap on the
  triangle, a tap that starts the party) — the bot calls `world.pointerDown/Move/Up` directly and proves nothing about fingers.

## 5. Adding a language / a thing
- New animal: `ANIMALS`, `NAMES.*.animal|word|sound`, `WORDS.*.animal`, `WORD_LIST`, run the test.
- New peeker kind: `DRUM_KINDS`, `drumPhrase`, `kvRaw`, `thingFromName`, `sayRight` / `sayWrong` branches, the test sweep.
- New language: `LANGS`, `NAMES[xx]` (all kinds incl. sounds), `ITEMS`, `RUN`, `timesWord`, `NUM`, `NUM_ALT`, letters,
  `WORDS[xx]`, `WORD_LIST[xx]`, a complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`,
  `drumPhrase` word order; `voice.js`: `LANG_TAG`, `PREFERRED`.
