# Bibi's Rain Trails — Voice, language and input

Files: `game/js/i18n.js` (`RT.I18N`), `game/js/voice.js` (`RT.Voice`), `game/js/input.js` (`RT.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 27 700 checks, self-contained). It checks that every key exists in both
languages with the same key set, **the same `{params}` and the same variant structure**. It also checks:
- only known params are used, and every `ui.*` key `index.html` / `ui.js` / `main.js` uses exists;
- instructions and feedback have 3 wordings;
- every prompt (`p.*` and `p1.*`) renders for every colour, shape × size, n 1–20, animal × clue, letter and a+b;
- every name kind × value (DESIGN §6) is named;
- Vietnamese has its diacritics; no "màu màu", "the the", "chú chú" or "a orange", and no unfilled `{x}`;
- banned negative words are absent, and no bakery words are left;
- `words()` gives digits and no-diacritic forms for every Talk answer, and the matcher maps each one back;
- exact `sayNameTap / sayTraceDone / sayWrong / sayCountDone / sayCritter` lines, plus a sweep of every thing × topic;
- garbage events, speech text, and the tap + trace input layer (coalesced samples, a 600-sample trace, rotation mid-trace,
  the bubble ignored);
- the parent hold gate;
- voice queue / interrupt / unlock with a fake `speechSynthesis` (pitch 1.25), and the recognizer.

**When the garden `content.js` exists** (it has the snail), the test also renders the prompt, name tap, trace-done,
wrong line and Talk question for every step and path that `makeRound` / `makeTalk` produce, for ages 3–7 × every topic.

## 0. Wording principles (Bibi)
- **Bibi** is a fluffy little duckling in a teal rain hat. EN "Bibi". In VI, lines say "Bibi" and titles say "Vịt Bibi".
  - Titles: "Bibi’s Rain Trails" / "Vịt Bibi Dẫn Nước Tưới Vườn".
  - Logo lines: "Bibi’s" / "Rain Trails", and "Vịt Bibi" / "Dẫn Nước Tưới Vườn".
  - Tagline: "Follow the raindrops, water the garden, watch the flowers bloom!" / "Bé vẽ theo giọt mưa, tưới vườn và
    ngắm hoa nở nhé!".
  - **TTS**: English voices say "Bibi" as written. Vietnamese voices get **"Bi Bi"** (`I18N.speech`), because a VI voice
    reads the Latin "Bibi" as one clipped syllable, the same fix the bakery used for "Mô Chi". The display text keeps
    "Bibi".
  - Shouted bubble words are spoken as words: "SPLASH!" → "Splash!", "TÕM!" → "Tõm!" ("ABC" stays spelled).
- **Garden vocabulary**: raindrop(s) / the big raindrop (the start) / path / trace / slide / water / flower / pond /
  flower box / puddle. VI: **giọt mưa / giọt mưa to / đường / vẽ theo / miết theo / tưới / bông hoa / ao nước / chậu hoa /
  vũng nước**.
- **Classifiers (VI)**:
  - animals: "chú ếch", "con ong", "chú chim", "con mèo", "con chó", "chú chuột", "bạn ốc sên", "bạn thỏ";
  - shapes: "hình tròn / hình vuông / hình tam giác / ngôi sao / trái tim / hình chữ nhật / hình thoi". The `{form}` param
    always carries "hình" ("ao nước hình ngôi sao");
  - letters "chữ B", numbers "số năm", flowers "ba bông hoa".
- **Colours**: `name('vi','color','red')` = "màu đỏ", and `{hue}` = "đỏ". VI lines put `{color}` right after the noun
  ("đường {color}" → "đường màu đỏ") and use `{hue}` after "bông hoa" ("bông hoa đỏ"). Never write "màu {color}" (tested).
- **Never negative**: a wrong trace names what was traced, then the goal ("That’s the circle. Let’s trace the
  triangle!"). Maths never gives the answer away. Tapping a start, going off the path and offTap are not mistakes.
  - Banned EN words (tested): no / not / wrong / bad / fail / mistake / oops / fall / sorry / dead.
  - Banned VI words (tested): sai / dở / tệ / hỏng / không đúng / chưa đúng / trật / **đổ** / ngã / không phải / nhầm /
    chết / héo.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording, plus "nào!", "nè", "nhỉ?", "giỏi quá!".
- **Animals** (8): each has a sound line (`sound.<animal>`), a call for "Who says …?", and a trait.

| animal | sound EN / VI | call EN / VI | trait EN / VI |
|---|---|---|---|
| frog | Ribbit! / Ộp ộp! | ribbit / ộp ộp | jumps and swims in the pond / thích nhảy tõm xuống ao |
| bee | Buzz buzz! / Vo ve! | buzz / vo ve | makes sweet honey / làm ra mật ngọt |
| bird | Tweet tweet! / Chíp chíp! | tweet / chíp chíp | flies and sings in the trees / bay và hót líu lo trên cây |
| cat | Meow! / Meo meo! | meow / meo meo | loves to drink milk / thích uống sữa |
| dog | Woof woof! / Gâu gâu! | woof / gâu gâu | wags its tail / vẫy đuôi mừng chủ |
| mouse | Squeak squeak! / Chít chít! | squeak / chít chít | loves to nibble cheese / thích gặm phô mai |
| snail | Wiggle wiggle! / Ngọ nguậy! | — (trait only) | carries its house on its back / cõng nhà trên lưng |
| rabbit | Hop hop! / Nhảy tưng tưng! | — (trait only) | hops and loves carrots / nhảy tưng tưng và thích ăn cà rốt |

No trait contains the animal's own name, so a Talk question like "Who {trait}?" never gives the answer away (tested; the
bee's VI trait says "mật ngọt", not "mật ong").

## 1. World event → line (main.js follows this table)
### Speaking modes
- **prompt** = `speakPrompt(txt, {priority:true})`. It is protected until spoken and shown in the bubble.
- **feedback** = `speak(txt, {interrupt: canInterrupt()})`. It may cut a queued line, but never a protected prompt.
- **queue** = `speak(txt)`. It waits. The voice queue keeps ≤ 2 waiting lines; the oldest non-priority line is dropped,
  and a line goes stale after 5 s.
- **bubble** = `RT.UI.say(txt)` only. **sound** = synth sound only, no line.

### Helper names
- `ev2(e)` = the event + `{topic: world.topic, params: step.params}`.
- `path(e.id)` = `world.paths.find(p => p.id === e.id)`. Each path has `{what, color, label, goal, nameKind, nameValue}`.

### Event table
| world event | line (helper / key) | mode | rate limit / rule |
|---|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then `t('weather.'+w)` | interrupt, then queue | — |
| `round {surprise}` | `t('enter')` | bubble | — |
| `pathPop` | — | sound ("plip") | — |
| `ask {promptKey, params, n}` | `t(promptKey, params)`. content already sends `p1.*` when there is one path; `t()` falls back `p1.x → p.x → p.any` by itself | **prompt** | remember the text for `pokeBibi` / idle repeats |
| ↳ first `ask` of a chapter, ages ≤ 4 | `t('trace.start')` | queue (after the prompt) | once per chapter; **skipped when the prompt already says how**: `/raindrop|giọt mưa/i.test(promptText)` |
| `nameTap {id, right, nameKind, nameValue, what, color}` | `sayNameTap(lang, Object.assign(ev2(e), path(e.id), {right: e.right}))`. Right: "That’s the blue path! Yes! Now slide your finger along the raindrops!". Other: "That’s the circle! Let’s find the triangle!" (maths / initial / odd-even: only the name) | feedback | ≤ 1 per 1.5 s; never a mistake |
| `wrong {got, want, streak, misses}` | `sayWrong(lang, ev2(e))` | feedback | ≤ 1 per 1.5 s |
| `offTap` | `t('offTap')` ("Start at the big raindrop!") | feedback | **≤ 1 per 4 s** (shares the offPath timer) |
| `offPath {n}` | `t('offPath')` ("Follow the raindrops!") | feedback | **≤ 1 per 4 s** |
| `traceStart` | — | sound ("plip" + water loop) | — |
| `sprout` | — | **sound only** ("pip"), never a line | — |
| `traceProgress {total}` | `t('trace.progress')` ("Splish!") **only at total = 0.5, ages ≤ 4, path length ≥ 450 px** | queue, never interrupts | **at most one progress line per path**; others are sound only |
| `strokeDone {i, n}` | `t('trace.stroke')` only when `i === 0 && n > 1`; later strokes are a chime only | feedback | once per step |
| `tracePause` | optional `t('trace.pause')` if no `traceStart` follows within 3 s | queue | ≤ 1 per 6 s |
| `traceDone {id, what, value, color}` | `sayTraceDone(lang, Object.assign(ev2(e), path(e.id)))`. Colour "A red path! The water is there!", shape "A triangle! Beautiful!", size "You traced the big circle!", number "A beautiful three!", letter "Letter B! Beautiful!", initial "D for dog!", sum "2 + 3 is five!", parity "Four is even!". **Animal path → the critter line** "Ribbit! Thank you, says the frog!" | interrupt (`interrupt: true`) | lift the prompt guard first |
| `bloom {color}` | `t('bloom')` | bubble (+ glissando) | not spoken: traceDone just spoke |
| `pond {shape}` | `t('pond', {shape})` ("A triangle pond!" / "Ao nước hình tam giác!") | bubble (+ "bloop") | not spoken |
| `count {i, n}` | `sayCount(lang, i)` ("One!" … "Twenty!") — **always, every flower** | queue, never interrupts; set `promptUntil = now + 700` | never rate-limited: with the 2-line queue a fast pop still ends on the newest numbers, in order |
| `countDone {n}` | `sayCountDone(lang, {n})` ("Three flowers!" / "Ba bông hoa!") | queue (after the last count) | — |
| `critter {animal}` | — (traceDone already said `critter.<animal>`) | sound (animal synth) | — |
| `plant` | `t('plant')` ("Into the flower box!") | bubble (+ "pat") | — |
| `stepDone` | — | — | — |
| `splash` | `t('splash')` ("SPLASH! Puddle jump!") | queue | once per round |
| `roundDone {stars}` | `t(stars >= 3 ? 'great' : 'praise')` | queue | **skipped when a praise / splash line started < 1.2 s ago** |
| `hint {idle?}` | `t('hint.path')` | queue | world cooldown 6 s |
| `assist` | `t('assist')` ("Magic rain! Slide anywhere!") | feedback | once per step |
| `idle {n}` | `t('idle') + ' ' + currentPrompt()` (n ≤ 4; n ≥ 5 → pause) | queue | world backoff 12 → 18 → 27 → 30 s |
| `pokeBibi` | repeat the prompt (> 3 s after asked, not still waiting to be spoken, or stuck > 6 s); otherwise `t('pokeBibi')` | prompt | — |
| `butterfly` | `t('surprise.butterfly')` | queue if `canInterrupt()` | once per round |
| `butterflyTap` | `t('butterfly.tap')` | feedback | first 2 taps only |
| `mole` (it peeks out) | `t('surprise.mole')`, at the peek event, not right after the prompt | queue if `canInterrupt()` | once per round |
| `moleTap {taps}` | `t('mole.tap')` | feedback | taps ≤ 2 |
| `talk` / `talkAsk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` | prompt | — |
| `talkResult` | `t('talk.right')` / `talkWrong(lang, answerChoice)` | interrupt | — |
| `sessionDone {stars}` | `t('party')`, then `t('session.done', {stars})` | interrupt, then queue | — |
| `soft`, `levelDone` | — | — | — |

### Notes for main.js
- **Interrupting lines** (all through `feedback()`, so a protected prompt is never cut): nameTap, wrong, offTap, offPath,
  strokeDone, assist, butterflyTap, moleTap. traceDone uses `interrupt: true` after lifting the guard.
- **Protected prompts**: ask, pokeBibi repeats, the Talk question.
- **Queued lines**: trace.start, trace.progress, count, countDone, splash, praise, hint, surprises, idle.
- **Bubble only**: enter, bloom, pond, plant. **Sound only**: pathPop, traceStart, sprout, critter.
- **Never speak at high frequency.** `sprout` fires about every 70 px and `traceProgress` at 25 / 50 / 75 %. Both are
  sound only, except the one 50 % line for ages ≤ 4 on long paths. Counting is the only fast run of speech, and it uses
  the queue.
- **The trace IS the choice.** A tap on a start only names it (`nameTap`) and is never a mistake. `wrong` comes only after
  the finger has slid ≥ 36 px along a wrong path.
- **Praise skip.** `roundDone` praise is skipped when a praise line or the splash line started < 1.2 s ago (the splash
  usually just played).
- **p1 keys.** If content ever sends `p.*` with `n === 1`, main may try `p1.` + the rest first. `t()` handles missing
  `p1.*` keys by itself.
- **The animals prompt** (`p.animals {animal, clue}`) routes inside `t()`:
  - `clue:'sound'` → `.sound`: "Who says ribbit? Trace the path to the frog!";
  - `clue:'trait'` → `.trait`: "Who carries its house on its back? …".
  - The snail and the rabbit always use the trait.
  - `talk.animals` routes the same way: "Who says woof?" / "Ai kêu gâu gâu nhỉ?". The question never names the animal.
- **aria-labels**: `ui.pause`, `ui.parentsHold`, `ui.quieter`, `ui.louder`, `ui.volume`, `ui.language`, `ui.play`,
  `ui.mic`. HUD flower counter: `ui.flowers` ("Flowers" / "Bông hoa"). Gallery: `ui.gallery` ("Our flowers" / "Vườn hoa
  của bé").
- **Removed bakery keys** (`t()` returns the key itself for them):
  - `say.pick.*`, `needPick.*`, `p.chips*`, `chipsDone`, `already`, `finish`, `hop`, `home.*`;
  - `p.road`, `trace.done.road / stroke`, `wrong.bag / cookie`;
  - `surprise.bird / mouse`, `bird.tap`, `mouse.tap`, `talk.home`, `talk.wrong.home`.

## 2. API (`RT.I18N`)
All helpers never throw and never return '' or a raw `{x}`. `rng` is optional (`rng.next()`, a function, or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'frog'}`. Objects `{kind,value}` / `{nameKind,nameValue}` are named. `got / want / label / what` objects are phrased. An unknown animal is dropped (never "the zebra") |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, form, stroke, size, animal ({size}), word, call, trait, number, dots, flowers, letter, text, sum, diff, parity` |
| `words(lang, kind, value)` / `choiceWords(lang, choice)` | accepted spoken forms (lower-case, plus no-diacritic forms, digits and "số năm" for numbers). Animals also accept their call ("meo meo" → cat), since kids answer "Who says meow?" with the sound. `choice` may be `{id, thing:{kind…}}` or `{nameKind, nameValue}` |
| `phrase(lang, thing)` / `phrase(lang, kind, value)` | "the circle", "the frog", "the big circle", "the small one", "letter D", "small b", "number five", "2 + 3", "red". VI: "hình tròn", "chú ếch", "hình tròn to", "cái nhỏ", "chữ D", "chữ b thường", "số năm", "màu đỏ" |
| `sayNameTap(lang, ev)` (alias `sayPick`) | name of the tapped start; + `trace.go` when `ev.right`; + `name.look(.color)` towards the goal when not (from `ev.want` or `ev.params` by topic; none for add / sub / initial / oddeven) |
| `sayTraceDone(lang, ev)` | see the table. `ev` = path and/or event: `what / value / color / nameKind / nameValue / label / goal / path` (bakery spec) + `topic, params` |
| `sayWrong(lang, ev)` | colour "That’s the yellow path. Let’s trace the blue path!"; animal "Meow! That’s the cat. Let’s find the dog!"; size "That’s the small circle. Let’s trace the big circle!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "That’s letter M. Listen: Dog! Let’s look again!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountDone(lang, {n})` | "Three flowers!" / "Ba bông hoa!" |
| `sayCritter(lang, {animal} \| animal)` (alias `sayHome`) | `critter.<animal>`: "Ribbit! Thank you, says the frog!" / "Ộp ộp! Chú ếch cảm ơn bé nhé!" (≤ 48 chars) |
| `sound(lang, a)` / `call(lang, a)` / `trait(lang, a)` | "Ribbit!" / "ribbit" / "jumps and swims in the pond" ('' for unknown; call '' for snail and rabbit) |
| `talkWrong(lang, choice \| kind, value)` | "It is an oval! Good try!", "It is the snail! Good try!", "Là cái to đó! Bé cố gắng lắm!" |
| `speech(lang, text)` | TTS text (`Voice.say` calls it). EN: letter names ("letter D" → "letter dee", "D for", "Big G / small g"), + − =. VI: "chữ B" → "chữ bờ", "Bibi" → "Bi Bi", hyphens → spaces. Both: SHOUT → Shout |
| `initialOf(lang, animal)` | `{word, first}`: en dog → D; vi ếch → **Ê**, ốc sên → **Ô**, ong → O, chuột → C |
| `setChild(name)`, `has`, `keys`, `raw` | `{child}` default for every `t()`, and key checks |
| constants | `langs, TOPICS, ANIMALS (8), STROKES, NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, SOUNDS, LETTER_VI, WORD_LIST, MAX_COUNT (20)` |

### 2.1 Derived params
- `{hue}` ← color, and `{form}` ← shape.
- `{word}`, `{sound}`, `{call}`, `{trait}` ← animal.
- `{lower}` ← letter (`p.lower` / `talk.lower` take the capital in `letter`).
- `{expr}` ← a,b,op / text / sum / diff.
- `{num}` (number word) and `{flowers}` ("flower(s)" / "bông hoa") ← n.
- `{what}` for `p.trace`: `'stroke'` + color → "the red path"; `'road'` + animal → "the path to the frog"; other kind
  words name their value.

A missing required param switches to the fallback key:
- `p.size → p.size.any → p.any`;
- `p.animals.sound → .trait → p.animals → p.any`;
- `p1.x → p.x`;
- `trace.done.* → trace.done.any`, `wrong.animal → wrong.path → wrong.any`, `pond → pond.any`, `countDone → countDone.any`;
- `talk.animals.sound → .trait → talk.animalsFind → talk.animalsAny`, and `talk.* → talk.*Any`.

### 2.2 Key list (+ required params)
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, pause, parentsHold, resume, settings,
  holdForParents, age, years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice, mic, done,
  stars, flowers, chapter {n}, allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing, tapOrSay,
  listening, tapBibi, tapHint, skip, gallery, langName.en, langName.vi`.
- **topic.\*** (one banner each):

  | topic | EN | VI |
  |---|---|---|
  | colors | Colour Paths | Đường nước nhiều màu |
  | shapes | Shape Ponds | Ao nước hình khối |
  | size | Big and Small | To và nhỏ |
  | count | Counting Flowers | Đếm hoa |
  | animals | Garden Friends | Bạn bè trong vườn |
  | letters | ABC Trails | Chữ cái trong vườn |
  | lower | Big and Small Letters | Chữ hoa, chữ thường |
  | initial | First Letters | Chữ cái đầu tiên |
  | add | Adding Up | Phép cộng |
  | sub | Take Away | Phép trừ |
  | oddeven | Odd and Even | Số chẵn, số lẻ |
- **weather.0..3**: drizzle / shower / rainbow / night (DESIGN §6 wording, + VI).
- **Prompts** (3 wordings each, `p.*` and `p1.*`): `colors {color}`, `shapes {shape}`, `size {size, shape}` (+ `.any
  {size}`), `count {n}`, `animals {animal, clue}` → `.sound {animal, call}` / `.trait {animal, trait}`,
  `letters {letter}`, `lower {letter}`, `initial {word}` (or `{animal}`), `add {a, b}`, `sub {a, b}`, `oddeven {parity}`.
  Also `p.trace {what}` (+ `.any`) and `p.any`.
- **Naming**: `name.tap {label}`, `name.tap.color {color}`, `name.tap.animal {animal}`, `name.look {want}`,
  `name.look.color {color}`, `trace.go`.
- **Trace**: `trace.start`, `trace.progress`, `trace.stroke`, `trace.pause`, `offPath`, `offTap`, `traceTap`, `assist`,
  `hint`, `hint.path`, `trace.done.{color {color}, shape {shape}, size {label}, number {num}, letter {label},
  initial {letter, word}, sum {expr, ans}, parity {num, parity}, any}`.
- **Rewards**: `bloom`, `pond {form}` (+ `.any`), `count.0..20`, `countDone {num, flowers}` (+ `.any`), `plant`,
  `splash`, `critter.<animal>` (8), `critter.any {animal}`, `critter.any.0`, `sound.<animal>` (8).
- **Feedback**: `wrong.color {got, want}`, `wrong.path {got, want}`, `wrong.animal {got, want, sound}`, `wrong.math
  {got}`, `wrong.parity {num, parity}`, `wrong.initial {got, word}`, `wrong.any`, `idle`.
- **Story**: `enter`, `surprise.butterfly`, `butterfly.tap`, `surprise.mole`, `mole.tap`, `pokeBibi`, `praise`,
  `great {child}`, `party`, `session.done {stars}`.
- **Talk**:
  - `talk.intro`, `talk.right`;
  - questions: `talk.colors {color}` ("Which flower is red?"), `talk.shapes {shape}`, `talk.size {size}`, `talk.count`
    ("How many flowers are there?", no params: never says the answer), `talk.animals {animal, clue}` (→ `.sound {call}` /
    `.trait {trait}`), `talk.animalsFind {animal}`, `talk.letters {letter}`, `talk.lower {letter}`, `talk.initial
    {word}`, `talk.add {a,b}`, `talk.sub {a,b}`, `talk.oddeven {parity}`;
  - fallbacks: the `*Any` keys and `talk.calc`;
  - answers: `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`.

### 2.3 Names (DESIGN §6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape / form | circle, square, triangle, star, heart, rectangle, diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục / form: hình ngôi sao, hình trái tim … |
| animal | frog bee bird cat dog mouse snail rabbit (+size "big dog") | chú ếch, con ong, chú chim, con mèo, con chó, chú chuột, bạn ốc sên, bạn thỏ (+size "con chó to") |
| word (initial) | as animal (F B B C D M S R) | ếch Ê, ong O, chim C, mèo M, chó C, chuột C, ốc sên Ô, thỏ T |
| size | big, small | to, nhỏ |
| number / flowers | zero … twenty / "three flowers" | không … hai mươi (mười lăm) / "ba bông hoa" |
| letter | as written; speech "ay, bee, see…" | sound names as taught in kindergarten: a, bờ, cờ, dờ, đờ, e, ê, gờ, hờ, i, ca, lờ, mờ … (F ép, J gi, W vê kép, Z dét); the alphabet names "bê, xê, dê" are accepted as answers |
| parity | odd, even | lẻ, chẵn |
| sum / diff | "two plus three" | "hai cộng ba", "bảy trừ hai" |

Note for the content.js author:
- For the VI `initial` topic, use `I18N.initialOf('vi', animal).first` (ếch → **Ê**, ốc sên → **Ô**).
- The default `RT.WORDS` (set by i18n.js unless content sets one) has the 8 garden animals.

## 3. Input (`RT.Input`) — tap + trace (unchanged engine)
```
const detach = RT.Input.attach(canvas, { toLogical(cx, cy) → {x, y}, down(x, y, ev), move(x, y, ev), up(x, y, ev), cancel(), hover?(x, y) })
detach.cancel()   // end the active finger now (rotation, resize, pause, Talk) → cancel() once; that finger's later moves/ups dropped
detach.isActive() // a finger is down
detach.stats()    // { downs, moves, coalesced, ups, cancels }
detach()          // remove all listeners
RT.Input.kidProof()                                 // once at boot
RT.Input.holdButton(el, 2000, onDone, onProgress)   // parent gate (hold ⚙ 2 s)
RT.Input.COALESCE = true                            // deliver coalesced samples (tests may switch it off)
```
- **One active pointer.** Extra fingers are ignored: a palm on the iPad must not water a path or steal the stroke. The
  old finger is treated as gone → `cancel()`, then the new `down()` — when one of these happens:
  - a new *primary* touch arrives;
  - a mouse press replaces a touch;
  - the old pointer has been silent for 6 s (`STALE_MS`).
- **down** fires synchronously inside `pointerdown`, with **pointer capture**.
  - The canvas has `touch-action: none`, and every pointerdown / pointermove is `preventDefault`ed.
  - `kidProof()` blocks document touchmove (no scroll, rubber band or pull-to-refresh while tracing), pinch, double-tap
    zoom, long-press callout, text selection and Ctrl-wheel.
  - An extra finger's touchstart is blocked **only on the game**. When it lands on `Input.UI_TARGETS` (`button, input,
    label, select, textarea, a, [role="button"], .screen, #hud, #bubble, .no-game-input`), it is left alone so its click
    still fires.
- **move is continuous and never throttled**. Every pointermove of the active finger is delivered synchronously.
  - Coalesced samples (`getCoalescedEvents()`) are delivered one by one, in order, so the water ribbon never cuts a corner.
  - Exact repeats are dropped.
  - The samples' own `pointerId` is ignored (Safari 18.2 reports a wrong one).
- **up** of that finger also arrives when it is lifted over the HUD / bubble / outside the canvas (capture plus a window
  fallback), exactly once.
- **cancel** on `pointercancel`, `lostpointercapture` while down, window `blur`, page hidden, or `detach.cancel()`. The
  world keeps the trace progress (a lift = `tracePause`).
- **HUD / bubble / menus filtered**: presses on `button, .screen, #hud, #bubble, .no-game-input` (`Input.IGNORE`) never
  reach the world.
  - `#bubble` was added for this game: the bubble also carries `.no-game-input`, but the id keeps it safe if the class
    changes.
  - The bubble sits above the canvas, so a tap on it never reaches the canvas listeners. A "tap Bibi to repeat" on the
    bubble is a DOM click handled by main/ui.
- Handlers get **numbers** `(x, y, ev)` in logical px (never a point object). Non-finite points are dropped (`up` →
  cancel).

main.js wiring (unchanged):
- `down → world.pointerDown`, `move → world.pointerMove`, `up → world.pointerUp`, `cancel → world.cancelDrag()`.
- On resize / rotation / pause / Talk, call `inputCancel.cancel()`, then `world.cancelDrag()`.

## 4. Voice (`RT.Voice`) — the duckling's voice
**Calls**:
- `init({lang, enabled})`, and `unlock()` in the first touchend/click.
- `say(text, {interrupt, priority, rate, pitch, lang})` → Promise `{spoken, reason}`; `sayKey(key, params, opts)` (`.text`).
- `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `setLang`, `setEnabled`,
  `setVolume(0..1)`.
- `onStart(text)` / `onEnd(text)` (talk frames, music ducking), `onVoicesChanged(fn)`, `log` (mirrored to
  `RT.debug.voiceLog`), `spoken(lang, text)`.
- Listening: `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs})` → `{id|null, transcript,
  reason}`, `stopListening()`.
- Matching: `match()` / `matchDetail()`. Fuzzy, in this order: exact tokens → no-diacritic tokens → number words → edit
  distance ≤ 1–2 for long words. The longest / latest form wins; ties give no answer.

**Behaviour**:
- **Voice choice and settings.** The best voice per language is picked: Samantha / Ava / … for EN, **Linh** / Google
  tiếng Việt for VI. Novelty voices are avoided. **rate 0.9, pitch 1.25**: a young, bright duckling. Above ≈ 1.3, iOS
  voices sound robotic; below ≈ 0.85, VI tones smear.
- **Queue.** At most 2 waiting lines; the oldest non-priority line is dropped, and non-priority lines go stale after 5 s.
  `interrupt` flushes the queue, cancels, and speaks after 50 ms (90 ms on iOS, where `speak()` right after `cancel()` is
  dropped).
- **iOS.**
  - Unlock with a silent utterance inside the first gesture. A `not-allowed` error re-queues the line for the next unlock.
  - A watchdog covers `onend` never firing.
  - The synthesizer is reset when the page becomes visible again.
  - The voice list is polled, because it fills late.
- **Chrome desktop**: pause/resume every 10 s (it cuts speech off at 15 s).
- **Mic**:
  - a fresh recognizer per `listen()`;
  - interim results with a 450 ms settle, `maxAlternatives 5`;
  - `audioSession` set to `play-and-record` while listening (Safari 16.4+), restored after;
  - off in iOS home-screen apps (no recognition there).

### 4.1 Current iOS findings (checked 2026-12)
- **Speech needs a gesture.** `speechSynthesis.speak()` stays silent until the first user gesture. main calls
  `Voice.unlock()` inside the first `touchend`/`click` (the ▶ Play tap). The welcome line queued before that is kept and
  spoken right after the unlock, even when the first tap comes late. `speechSynthesis` can also get stuck after
  backgrounding; it is reset on `visibilitychange`.
- **Vietnamese voice.** The VI voice is **"Linh" (vi-VN)**. Since iOS 18 some system voices are missing from
  `speechSynthesis.getVoices()`. When no VI voice is listed, the utterance still gets `lang = 'vi-VN'` (iOS then uses its
  default VI voice if installed), `hasVoice('vi')` is false, and main shows `ui.voiceMissing` (Settings › Accessibility ›
  Spoken Content › Voices → Vietnamese → Linh).
- **Speech recognition (Talk time mic)** uses `webkitSpeechRecognition`, which Safari routes through Siri / Dictation.
  It needs **Siri or Dictation turned on** (Settings › General › Keyboard › Enable Dictation) and microphone permission.
  It is unavailable in **home-screen (standalone) mode**, so `canListen()` is false there and the mic button hides; tap
  answers always work. With permission denied, `canListen()` stays false for the session and main shows `ui.micDenied`.
- **Coalesced pointer samples.** Safari 18.2+ implements `PointerEvent.getCoalescedEvents()` (WebKit bug 210454). Its
  coalesced events can carry a wrong `pointerId`, so input.js trusts the parent event. Older iOS gives one move per event.

Sources: [WebKit bug 210454](https://bugs.webkit.org/show_bug.cgi?id=210454),
[Apple forums: TTS voices missing since iOS 18](https://developer.apple.com/forums/thread/764438).
