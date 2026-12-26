# Bubu's Teacup Boat — Voice, language and input

Files: `game/js/i18n.js` (`KB.I18N`), `game/js/voice.js` (`KB.Voice`), `game/js/input.js` (`KB.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 185 000 checks, self-contained, exits non-zero on failure): identical key sets,
**identical `{params}`** and the same number of wordings in en / vi; every `ui.*` key that `index.html` / `ui.js` / `main.js` /
`render.js` use, and **every key main / render / ui pass to `T()` / `I.t()`** (+ the built ones: `surprise.*`, `*.tap`,
`weather.0..3`, `topic.*`); 3 wordings + `.first` for every prompt; every prompt × value × first × wording × with / without the
child's name (≈ 4 000 prompts); Vietnamese diacritics and a warm "bé … nhé / nào / nhỉ" in every prompt; classifiers ("bánh
cupcake", "3 quả dâu tây", "con bò"); a negative-word ban (incl. "not"); an **old-game word grep-fail** (the words of the space
game: `rover, dome, moon, rocket, planet, astronaut, fox, Awoo, robot, shooting star, beep, drive, parcel, xe vũ trụ, mái vòm, hành tinh, mặt trăng, gói quà`, and the older `elephant / gingerbread / icing` words) on every raw string, every name, every rendered
line and the source of `i18n.js`, `voice.js`, `input.js` and this file (code identifiers of the inherited contract in
`backticks`, `{cookieWord}` and lines marked `LEGACY` are allowed); **no counting stars** (stars are only the HUD reward: every
count / odd-even line says strawberries); the older river-game word ban; tidy rendering (no `{x}`, "undefined", "NaN", "@odd",
no "a orange", capital after a stop); every name kind × value; `initial()` (+ `content.js`'s own letter for every treat /
animal is the same); `words()` (no form shared by two values, with and without diacritics) matched back by the matcher + noisy
kid answers; DESIGN / REQUIREMENT example lines exactly; a sweep of ≈ 20 000 right / wrong lines on a synthetic map per topic;
the real `content.js` rounds (ages 3–7, EN + VI) and every `makeTalk` question + choice; speech text; the input layer (fake
DOM, coalesced events, a curved drag); the parent gate; voice queue / interrupt / log / unlock / volume / speed / throttle with
a fake `speechSynthesis`; the recognizer.

## 0. Wording principles (Bubu)
- **Bubu** is a cheerful baby koala baker. Written and spoken **"Bubu"** in both languages ("Mình là koala Bubu"); titles
  "Bubu’s Teacup Boat" / **"Thuyền Tách Trà Của Koala Bubu"**; logo lines "Bubu’s" / "Teacup Boat", "Koala Bubu" / "Thuyền
  Tách Trà"; `ui.voice` "Bubu’s voice" / "Giọng của Bubu". TTS: no rewrite for "Bubu" or "koala". Her boat horn is
  **"Toot toot!" / "Tu tu!"**; a friend at the door says **"Thank you, Bubu!" / "Cảm ơn Bubu!"**.
- **Words** (DESIGN §0.6): boat "teacup boat" / "thuyền tách trà" (short "boat" / "thuyền"), house "cupcake house" / "nhà bánh
  cupcake" (short "house" / "nhà", "nhà bánh"), canal "milk river" / "dòng sông sữa" (short "dòng sữa"), start "milk jug" /
  "bình sữa", counting items "strawberries" / "quả dâu tây", verbs "sail / steer" / "lái thuyền", a treat "treat" / "món bánh",
  the door "Knock knock!" / "Cốc cốc!". Chapters = the weather in the big bakery window: **Sunny morning / Buổi sáng đầy nắng,
  Breezy day / Ngày lộng gió, Rainy afternoon / Buổi chiều mưa rơi, Rainbow evening / Buổi tối cầu vồng**. Code identifiers
  keep their inherited names (house = cupcake house, cart = teacup boat, road = milk river, `cookies` = the counting
  strawberries, `{cookieWord}` = "strawberries" / "quả dâu tây", `treat` = a bakery treat, mouse = the hamster in a tea tin,
  bird = the sparrow on the window sill, snow = the milk bubbles).
- **Warm Vietnamese**: "Bé ơi … nhé!", "… nào!", "… nhỉ?"; never a command without "bé" / "nhé" / "nào".
- **An order = one cargo → one house.** The question names the cargo and the house, never the route: "Take the red cupcake to
  the red house!", "Take 3 strawberries to house number 3!", "Take the penguin home!". Round 0 of a chapter (`first`) starts
  with the horn: "Toot toot! A red cupcake is ready! Sail it to the RED cupcake house!" / "Tu tu! Bánh cupcake màu đỏ xong rồi!
  Bé lái thuyền đến nhà bánh màu ĐỎ nhé!" (CAPS are display emphasis; `speech()` lowers them).
- **Never negative** (tested): no / not / wrong / incorrect / bad / fail / mistake / oops / sorry / don’t, sai / sai rồi / dở /
  tệ / hỏng / không đúng / chưa đúng / không phải / trật / nhầm / hư.
- **Treats** (`KB.TREATS`, DESIGN §0.3; colour / size AFTER the noun in VI):

  | key | EN | VI | initial EN / VI | also heard (`words()`) |
  |---|---|---|---|---|
  | `cupcake` | cupcake | bánh cupcake | C / C | cup cake, muffin · cupcake, cúp kếch, cắp kếch |
  | `macaron` | macaron | bánh macaron | M / M | macaroon(s) · macaron, ma ca rông |
  | `donut` | donut | bánh vòng | D / V | doughnut, ring · bánh donut, đô nát, bánh rán vòng |
  | `jelly` | jelly | thạch rau câu | J / T (content never asks it: "th") | jello · thạch, rau câu |
  | `lollipop` | lollipop | kẹo mút | L / K | lolly, candy · kẹo, kẹo que |
  | `strawberry` (one plain strawberry, `TREATS_ALL`) | strawberry | quả dâu tây | — | berry · dâu tây, quả dâu, dâu |
  | `treat` (any) | treat | món bánh | — | — |

  Every form is also accepted without diacritics ("banh vong", "keo mut", "thach rau cau"). Size topic: a big / little cupcake
  ("Take the big cupcake to the big house!" / "Bé chở bánh cupcake nhỏ đến nhà nhỏ nhé!"). **Old keys** (`TREAT_ALIAS`, marked
  LEGACY in the code: the rover's five parcel keys, cake, cookie, star …) map to today's treats, so a key from an older
  module still speaks a bakery word.
- **Other VI names**: shapes "hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu
  dục" (a shape treat is just the shape: "a red star" / "ngôi sao màu đỏ" — the star SHAPE stays a star); counting "3 **quả dâu
  tây**"; dots "4 chấm"; animals con bò, con heo, con cừu, con vịt, con gà mái, con ngựa, con dê, con cua, bể cá vàng (home-line
  subject "bạn cá vàng"), chim cánh cụt, sư tử, con khỉ; homes nông trại, biển, xứ băng, đồng cỏ châu Phi, rừng rậm ("sống ở
  …"). VI classifiers dropped for initials: con, cái, quả, chiếc, cây, bông, **bánh**, viên (content.js uses the same list).
- **Houses are named by their sign** (`house(lang, sign, ruleKind)`): colour blob "the blue house" / "nhà màu xanh dương";
  shape "the star house" / "nhà ngôi sao"; dots "house number 4" / "nhà số 4"; letters "the house with letter B" / "nhà chữ
  B", "the house with small b" / "nhà chữ b thường"; numbers "house number 7"; odd / even "the odd house" / "nhà số lẻ";
  animal "the cow’s house" / "nhà của bạn bò"; home badge "the ice house" / "nhà xứ băng"; big / small "the big house" / "nhà
  to"; a treat sign "the cupcake house" / "nhà bánh cupcake".
- **Right lines** name the delivery, then what is next: "A red cupcake for the red house!" / "Bánh cupcake màu đỏ cho nhà màu
  đỏ!", "Knock knock! A red cupcake for the red house!", count "Three strawberries for house number 3!" / "Ba quả dâu tây cho
  nhà số 3!", friend "The cow found her friend!", home "The penguin lives on the ice!", initial "A horse! Horse starts with H!",
  maths "2 + 3 makes 5!", parity "7 is odd!". Tail from `e.left`: 1 → "One more!" (`right.one`), > 1 → "More to deliver!"
  (`right.more`), 0 → nothing (the party line says it); no `left` → no tail.
- **Wrong lines** name the house, then the goal: "This is the blue house. The cupcake is red!" / "Đây là nhà màu xanh dương.
  Bánh cupcake màu đỏ cơ!"; count "This is house number 4. We have 2 strawberries!"; home "This is the farm house. The penguin
  lives on the ice!"; initial says the word again but **never the letter** ("Listen again: lion!").
- Numbers in prompts / house names are **digits** (the signs show numerals); counting uses words ("One!", "Three
  strawberries!").
- Odd / even tile text: `t(lang, 'odd')` / `t(lang, 'even')` → "Odd" / "Even", "Lẻ" / "Chẵn" (content's `text: '@odd'`).
- **Child's name**: `setChild(name)`; with an empty name every `{child}` wording is skipped, "bé {child}" → "bé".
- **Initials (age 6–7)**: first letter of the name without the VI classifier or EN article, diacritics stripped to the base
  letter (đ → D, like content.js's `baseLetter`). EN cow C, pig P, sheep S, duck D, hen H, horse H, goat G, crab C, penguin P,
  lion L, monkey M, goldfish G + the treats above. VI bò B, heo H, cừu C, vịt V, gà mái G, ngựa N, dê D, cua C, chim cánh cụt
  C, sư tử S, khỉ K, cá vàng C + the treats above. `name(lang, 'initial', thing | value)` returns that letter.
- **Weather moods** (`SEASONS` = `KB.Weather.NAMES` = `sunny, breezy, rain, rainbow`; old keys spring / summer / autumn /
  winter map to the same index): `name(lang, 'season', i | key)` → "sunny morning" / "buổi sáng đầy nắng" …

## 1. API (`KB.I18N`) — for main.js
All helpers never throw (also with `null` events) and never return a raw `{x}`; `rng` is optional (`rng.next()`, a function,
or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | a random wording. Raw params are named: `{color}` (+ `{COLOR}`), `{treat}` + `{color}` → `{cargo}` "red cupcake" / "bánh cupcake màu đỏ" and `{cargoWord}`, `{shape}`, `{big}` → `{size}` (+ `{SIZE}`), `{n}` → `{num}` "three", `{cookieWord}` "strawberries" / "quả dâu tây", `{dotWord}`, `{animal}` (+ `{word}`), `{home}` → "on the ice", `{who}`, `{letter}` (+ `{lower}`), `{a, b, op}` / `{expr}` / `{text}` → `{expr}` "2 + 3", `{parity}`, `{season}`, `{thing}` / `{house}` / `{cargo}` objects → phrases |
| `ask(lang, promptKey, params, {first, rng, cargo})` | the order. **Pass `cargo: world.orderObj.cargo`** (or `params.cargo`): `p.initial` / `p.oddeven` / `p.size` take the word / treat from it. Missing param / unknown key → `p.any` ("Sail the boat to a house!") |
| `sayRight(lang, e, rng?)` | `e` = world `right` + `{topic, promptKey, params, sign, cargo}` (§1.1) → see §0 |
| `sayWrong(lang, e, rng?)` | `e` = world `wrong` + `{topic, promptKey, params, sign, cargo}`; without `sign` the house comes from `e.got {nameKind, nameValue}`; without `cargo` it is rebuilt from the order's params |
| `sayWrongHint(lang, e, rng?)` | the miss that brings the hint: "This is the blue house. Look at the shiny milk river!" |
| `sayCount(lang, i)` | "One!" … "Twenty!" (= `count.<i>`) — each strawberry hopping onto the saucer |
| `sayCountRun(lang, n, kind?)` | "Three strawberries!" / "Ba quả dâu tây!" (default; kind `'cookies'` / `'strawberries'`), `'dots'` → "Four dots!" |
| `countList(lang, n)` | "One, two, three!" |
| `sayName(lang, thing)` / `phrase(lang, thing, opts?)` | "the red cupcake"; opts `{art: 'the' \| 'a' \| null, color, size, who}` |
| `house(lang, sign, ruleKind?)` | "the red house", "house number 3", "the cow’s house" (§0) |
| `name(lang, kind, value)` | kinds `color, hue, shape, shapes, treat (obj / toy aliases), treats, treatWord (objWord), thing, cookies, dots, animal, animals, word, who, home, homeAt, lives, number / n / count, letter, lower, initial, sum, diff, parity, size, season, text / tile, house` |
| `words(lang, kind, value)` / `choiceWords(lang, choice)` | accepted spoken forms (lower-case + no-diacritic forms; numbers: digits, "số ba", "four strawberries", "3 quả dâu tây", "ba quả", "nhà số ba", "house number three"); treats see §0 |
| `initial`, `bareWord`, `initialOf`, `stripClassifier` | first letter / bare noun (content.js 'initial' topic) |
| `talkWrong(lang, choice, talk?)` | "It is blue! Good try!", "There are 4 strawberries! Good try!" (talk.topic `count`), "The penguin lives on the ice! Good try!" |
| `speech(lang, text)` | TTS text (`Voice.say` calls it): letter names, + − =, "…" → ", ", CAPS → lower-case, vi loan words "cupcake" → "cắp kếch", "macaron" → "ma ca rông", "hamster" → "hăm xtơ", "donut" → "đô nát", vi "chữ B" → "chữ bờ" |
| helpers / constants | `cargo(lang, params, promptKey)`, `homeOf`, `thingFromName`, `ruleOf`, `setChild`, `has`, `keys`, `raw`, `kindValue`, `numberName`, `stripMarks`; `TOPICS, COLORS, SHAPES, TREATS, TREATS_ALL, OBJS (= TREATS), TREAT_ALIAS, ANIMALS, HOMES, SEASONS, ANIMAL_HOME, CLASSIFIERS, RULE_KINDS, THING_KINDS, PROMPTS, PARAMS, NAME_TABLE, LETTER_VI, MAX_COUNT` |

Thing kinds: `treat, shape, cookies, dots, tile, animal, home, blob` (+ Talk icons `color, number, size`; legacy `obj` / `toy`
→ treat). Rule kinds (from the prompt key; `e.rule` / `e.want` also read): `color, shape, size, n, animal, home, letter, lower,
initial, sum, diff, parity`.

**Changed versus the inherited maze-ride game** (same keys, same params, same API — only the words):
- every string rewritten for the bakery counter (teacup boat, milk river, cupcake houses, milk jug, strawberries, the weather
  in the window); `.first` = the horn "Toot toot!" / "Tu tu!" form; `honk` "Toot toot!", `party` "Toot toot! All delivered!",
  `thanks` "Thank you, Bubu!" / "Cảm ơn Bubu!"; surprises: `mouse` = a hamster in a tea tin, `bird` = a sparrow on the sill,
  `snow` = milk bubbles to pop (`snow.tap` = the pop line); `weather.0..3` = the four chapters.
- `TREATS` = cupcake, macaron, donut, jelly, lollipop (`TREAT_ALIAS` maps the old keys); `TREATS_ALL` adds `strawberry`;
  `SEASONS` = sunny, breezy, rain, rainbow (old keys aliased).
- VI classifier list: `bánh` added (same as content.js). `speech()` reads the bakery loan words the Vietnamese way.
- `Voice.PITCH` → **1.2** (a cheerful baby koala; rate stays 0.9).
- No key was removed and none was added: main.js keeps calling the same keys.

### 1.1 World event → line (DESIGN §5.2) — what main.js should do
`ev2(e)` for right / wrong: `Object.assign({topic: world.topic, promptKey: o.promptKey, params: o.params, cargo: o.cargo},
e, {sign: world.houseById(e.houseId).sign})` with `o = world.orderObj`.

**Speech policy** (proven in the sister games, kept):
1. **Prompts are protected** (`speakPrompt`, `priority + prompt`): the guard holds from the prompt's `onStart` until its
   promise resolves (+150 ms; fallback 600 ms + 95 ms × chars). While protected, feedback **queues behind it**.
2. **Count lines are queued and never cut**: each strawberry's "One!" "Two!" … (`priority`, tag `count`) and the run "Three
   strawberries!"; the `ask` follows them in the queue (the load phase lasts 0.6 + 0.45 s × n, enough for the words).
3. **The wrong line is protected** once it starts; ≤ 1 wrong line per 1.5 s.
4. **Taps never cut a protected or count line.** Tap lines (`honk`, `poke`, `mouse.tap`, `bird.tap`, `snow.tap`) only when
   nothing protected speaks, each through `Voice.throttle(name, 2000)` (≤ once per 2 s).
5. **Praise is rate-limited** (skip if one started < 1.2 s ago). Speech is log-only for `speed > 1`.
6. **A question is only repeated while it can be answered** (`world.interactive`). Sound-only events (no line): `house`,
   `rollOut`, `bump`, `drive`, `grab`, `deliver`, `hearts`, `soft`, `gust`, `count` when not in the count topic.

| world event (boat moment) | line (EN / VI example) | how |
|---|---|---|
| `level {level, topic, weather}` (new chapter) | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then `t('weather.'+weather)`: "Sunny morning! The sun is shining!" / "Buổi sáng đầy nắng! Ông mặt trời chiếu sáng rồi!", "Breezy day! Whoosh, the wind is blowing!", "Rainy afternoon! Pitter-patter on the window!", "Rainbow evening! Look, a rainbow!" | interrupt, weather queued (tag `flavour`) |
| `round {round, surprise}` (milk fills the canal) | bubble text `t('roadDone')` "Look, a new milk river!" / "Nhìn kìa, dòng sông sữa mới nè!" (shown, not spoken) | — |
| `rollOut` (**launch**: the boat plops into the milk) | — ("plop" + paddle splashes) | — |
| `load {cargo}` (**load**: a treat hops onto the saucer) | count topic: nothing here (see `count`); else nothing ("ting" + soft plop); `t('load')` "Plop! Into the teacup!" / "Tõm! Lên thuyền nào!" exists for main if wanted | — |
| `count {i}` (strawberries hop onto the saucer) | `sayCount(lang, i + 1)` "One!" / "Một!"; after the last one `sayCountRun(lang, n)` "Three strawberries!" / "Ba quả dâu tây!" | **count line** (rule 2) |
| `ask {promptKey, params, first}` | `ask(lang, promptKey, params, {first, cargo: world.orderObj.cargo})` "Toot toot! A red cupcake is ready! Sail it to the RED cupcake house!" / "Bé chở 3 quả dâu tây đến nhà số 3 nhé!"; bubble + voice; drop tag `flavour`. Warm-up of chapter 0: queue `t('drag')` after it | **protected prompt** |
| `grab` / `drive` (**sail**: the child steers) | — (paddle-splash rhythm, water burble) | — |
| `honk` (a tap on the boat, not a drive) | `t('honk')` "Toot toot!" / "Tu tu!" then the current prompt again | honk only if `Voice.throttle('honk', 2000)`; prompt queued, never over a protected line |
| **2nd honk within 6 s** | `t('drag')` "Hold Bubu’s teacup boat and sail along the milk river!" / "Bé giữ thuyền tách trà của Bubu rồi lái theo dòng sông sữa nhé!" instead of the prompt; ≤ once per 12 s | queue, priority |
| `autoDrive {houseId?}` (a tap on a house / the canal) | — | — |
| `bump` (a wave crest) | — ("bloop" splash) | — |
| `fork {x, y}` (**fork**) | `t('fork')` "Which way?" / "Đi lối nào nhỉ?" **only** in age ≤ 4 warm-up rounds, ≤ once per round (`throttle('fork', 8000)`), only when nothing speaks | queue, droppable |
| `right {houseId, cargo, left, home?}` (**delivered**: knock knock, the door opens) | `sayRight(lang, ev2(e))` "A red cupcake for the red house! One more!" / "Bánh cupcake màu đỏ cho nhà màu đỏ!", "Knock knock! …" / "Cốc cốc! …" | interrupt only once the prompt guard ended, else queue |
| `deliver` / `hearts` (the friend takes the treat, heart puffs from the cherry) | `t('thanks')` "Thank you, Bubu!" / "Cảm ơn Bubu!" — ≤ 1 per order, only when nothing speaks, pitch 1.35 | queue, droppable |
| `wrong {houseId, got, want, streak}` (**wrong house**: a soft bump on the pier, the friend shakes its head kindly) | `sayWrong(lang, ev2(e))` "This is the blue house. The cupcake is red!" / "Đây là nhà màu xanh dương. Bánh cupcake màu đỏ cơ!"; the miss that brings the hint: `sayWrongHint` "… Look at the shiny milk river!" | interrupt unless protected; then protected; ≤ 1 per 1.5 s |
| `reverse` (the boat paddles back to the fork) | — (low "toot-toot" sound; `t('reverse')` "Toot toot! Back to the fork!" / "Tu tu! Lùi về ngã ba nào!" only if nothing spoke for 3 s) | droppable |
| `back` (back to the milk jug) | — (or `t('back')` "Back to the milk jug!" / "Về bình sữa nào!" rarely, only when nothing speaks) | droppable |
| `soft {x, y}` | — (a soft milk "plip") | — |
| `hint {houseId, edges}` | nothing when the wrong line already pointed at it; else `t('hint')` "Look, this house is glowing!" / "Nhìn kìa, nhà bánh này lấp lánh!" | priority |
| `idle {n}` | `t('idle') + ' ' + currentPrompt` (≤ 4 times); the first idle of a round with no grab yet: `t('drag')` | queue |
| `assist` | `t('hint')` | priority |
| `pokeBubu` (not interactive) | `t('poke')` "Hee hee! My ears are so fluffy!" / "Hi hi! Tai của Bubu bông xù nè!" via `throttle('poke', 2000)` | tap rule 4 |
| `mouse` / `mouseTap` (**surprise**: the hamster in a tea tin) | `t('surprise.mouse')` "Look! A little hamster! Squeak!" / "Nhìn kìa! Một bạn chuột hamster! Chít chít!"; `t('mouse.tap')` "Nibble nibble! It waves at you!" / "Gặm gặm! Bạn ấy vẫy tay chào bé nè!" | queue (never over a protected prompt) / rule 4 |
| `bird` / `birdTap` (**surprise**: the sparrow on the sill) | `t('surprise.bird')` "Look! A sparrow! Tweet tweet!" / "Nhìn kìa! Một chú chim sẻ! Chíp chíp!"; `t('bird.tap')` "The sparrow sings a song!" / "Chim sẻ hát một bài nè!" | same |
| `snow` / `snowTap` (**surprise**: milk bubbles, rainbow evening) | `t('surprise.snow')` "Milk bubbles! Pop them!" / "Bong bóng sữa! Bé chọc vỡ nào!"; **each bubble pop** = `t('snow.tap')` "Pop! Sparkle, sparkle!" / "Bụp! Lấp lánh quá!" (≤ once per 2 s via `throttle('snow.tap', 2000)`; the pop sound plays every time) | same |
| `party {x, y}` (**party toot**: the sprinkle fountain) | `t('party')` "Toot toot! All delivered!" / "Tu tu! Giao hết rồi! Giỏi quá!" (with a name: "Hooray, all delivered! Great job, Mai!") — this **is** the round's praise | queue |
| `roundDone {stars}` | — (stars fly to the HUD) | — |
| `wipe {season}` (a swirl of water sparkles) | `t('wipe')` "Swish! A new milk river!" / "Vèo! Dòng sông sữa mới nè!" rarely (chapter 1 round 0, then ≤ 1 in 4), only when nothing speaks | droppable |
| pause → resume | play: the prompt; Talk: the question while unanswered | priority |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` "Talk time! How many strawberries?" / "Mình cùng nói chuyện nhé! Có mấy quả dâu tây nào?"; mic choices `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | queued, protected |
| `talkAsk {n}` | repeat the Talk question (n ≤ 3) | interrupt |
| `talkResult` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice, talk)` "There are 4 strawberries! Good try!" | interrupt |
| `levelDone` | `t('great')` | queue |
| `sessionDone {stars}` | `t('party')`, then `t('session.done', {stars})` "What a busy day at the bakery! 12 stars! Hooray!" | interrupt, then queue |

## 2. Voice (`KB.Voice`) — the proven engine, Bubu's voice
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST pointerup / touchend / click), `setLang`, `setEnabled`,
`setVolume(0..1)` (follows the game volume), `setSpeed(n)` / `getSpeed()` (n > 1 → **log only**; `init` reads `?speed=`),
`say(text, {interrupt, priority, prompt, tag, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)`
(promise `.text`), `stop()`, `dropQueued()`, `dropTagged(tags)`, `queuedTags()`, `currentTag()`, `isSpeaking()`,
`hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`, `onVoicesChanged(fn)`, `log` (+ `KB.debug.voiceLog`) —
**every line**, also muted / at test speed, `spoken(lang, text)`, `RATE` 0.9 / **`PITCH` 1.2**, **`throttle(name, ms)` /
`resetThrottle(name?)`** (cooldown bookkeeping for honk / poke / fork / drag / bubble pops), `canListen()`, `listen({lang,
choices, timeoutMs}) → Promise<{id|null, transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`,
`match(transcripts, choices, lang)`, `matchDetail(…)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced / Premium preferred; Apple novelty voices (Bubbles, Zarvox, Fred …) avoided.
- Bubu: **rate 0.9, pitch 1.2** (a cheerful, soft baby koala; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears
  Vietnamese tones). The friend's `thanks` may use pitch 1.35.
- Queue: 1 speaking + ≤ 2 waiting NORMAL lines (oldest dropped; non-priority lines > 5 s old skipped); priority lines are kept
  up to 6 waiting and the prompt is never dropped; `interrupt` flushes + cancels and speaks after 50 ms (90 ms on iOS);
  watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s, Chrome cuts utterances at ~15 s); page
  hidden → stop. Before `unlock()` only the newest line is kept; a `not-allowed` line waits for the next `unlock()`.
- Recognition (Talk time only): fuzzy matcher (exact tokens, no-diacritic tokens, number words → digits, edit distance 1 (≥ 5
  letters) / 2 (≥ 8) for single words with the same first letter, ambiguous → no match, interim matches wait 450 ms); a fresh
  recognizer per `listen()`, a timeout always resolves; the mic button is hidden when `!canListen()` or after `not-allowed`.
- Ducking: duck the music bed on `onStart`, restore on `onEnd`.

## 3. iOS / Safari findings (re-checked 27 Nov 2026; unchanged for this game, 26 Dec 2026 — no network here to re-check)
- **Nothing new in Safari 26.x / 27 for Web Speech**: no release-note item changes `speechSynthesis` or
  `webkitSpeechRecognition` behaviour; the known issues below still apply, so the proven workarounds stay.
- **Voices**: since iOS 18 downloaded Enhanced / Premium voices are often **missing from `getVoices()`**, and iOS 26 still
  ignores the voice chosen in Spoken Content (AVSpeechSynthesisVoice regression) → we never rely on the default voice; we pick
  by name (vi **Linh** is built in on iPhone / iPad). If Linh is missing, parents install it in **Settings › Accessibility ›
  Spoken Content › Voices › Vietnamese**, then reload (`ui.voiceMissing` shows the path when `hasVoice('vi') === false`). The
  list fills late: `voice.js` polls `getVoices()` for 6 s and `onVoicesChanged` re-checks.
- **First utterance inside a gesture**: `unlock()` in the first `pointerup` / `touchend` / `click` speaks a silent `' '`;
  lines queued before the first tap are re-timestamped (a slow first tap never makes the welcome "stale"). With the drag
  mechanic the first gesture can be a long press: `unlock()` must also run on the first `pointerup` of a drag.
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+) — `Audio.unlock()` sets it; while the mic listens `voice.js`
  switches to `'play-and-record'` and restores the previous type afterwards.
- **Speech recognition** (`webkitSpeechRecognition`) needs **Siri & Dictation** on and usually a network, and is
  **unavailable in Home-Screen (standalone) mode** → `canListen()` false there. `interimResults` on iOS is inconsistent
  (results may never be flagged `isFinal`, or repeat cumulatively) → an interim match resolves after 450 ms and `onend`
  re-matches everything heard. A recognize → speak → recognize loop can stall after the first cycle on iOS → we create a
  new recognizer each time, call `V.stop()` before listening and always time out. `vi-VN` results often lack tones ("xanh
  duong", "o xu bang", "ba ngoi sao") — the matcher compares stripped forms. Tap answers always work.
- After backgrounding the synthesizer can stay paused → `cancel()` + `resume()` on return. iPadOS desktop UA: detected via
  `MacIntel` + `maxTouchPoints > 1`. No regex look-behind (iOS < 16.4) — tested.

Sources: [Apple Developer Forums 804648 (iOS 26 voice regression)](https://developer.apple.com/forums/thread/804648),
[764438 (voices missing from Web Speech since iOS 18)](https://developer.apple.com/forums/thread/764438),
[723503 (not all installed voices listed)](https://developer.apple.com/forums/thread/723503),
[775699 (unclear interimResults on iOS Safari)](https://developer.apple.com/forums/thread/775699),
[748048 (webkitSpeechRecognition in a PWA)](https://developer.apple.com/forums/thread/748048),
[WebKit bug 225298 (recognition service not available)](https://bugs.webkit.org/show_bug.cgi?id=225298),
[caniuse Speech Recognition](https://caniuse.com/web-speech), [caniuse getVoices](https://caniuse.com/mdn-api_speechsynthesis_getvoices),
[Safari 27 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes).

## 4. Input (`KB.Input`) — one finger, DRAG first
```js
const detach = KB.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),    // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y),  // grab the boat / tap a house or the canal / soft / surprise
  move:   (x, y, ev) => world.pointerMove(x, y),  // steer: the world projects the finger onto the milk river
  up:     (x, y, ev) => { KB.Voice.unlock(); world.pointerUp(x, y); },   // release (or a toot when it was a short tap)
  cancel: ()         => world.cancelDrag(),       // pointercancel, blur, hidden, rotation / resize, pause
  hover:  (x, y)     => {}                        // optional, mouse without a button
});
detach.cancel(); detach.isActive(); detach();
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event. Never a point object.**
- `down` fires synchronously inside `pointerdown` (`touch-action: none`, `preventDefault`, **pointer capture**) — no tap
  delay; every later move / up of that finger reaches the canvas even over the HUD or outside the screen edge.
- **Smooth stream**: every `pointermove` is delivered at once, unthrottled, in order; **coalesced samples**
  (`getCoalescedEvents()`, 120 Hz iPad / Pencil, Chrome) each become a `move`, capped at `Input.MAX_COALESCED` (16) per
  event, the event's own point last — a fast swipe along a curve never skips the fork. The world, not the input layer,
  smooths the boat (target point on the canal + a soft watery spring).
- **One active pointer**: extra fingers are ignored (a resting second hand never steals the boat); a stuck pointer is
  recovered (new primary touch, missing touch, silence ≥ `Input.STALE_MS` 6 s) with `cancel()` then `down()`.
- **pointercancel → `cancel()`** → `world.cancelDrag()` (the boat glides to a stop, nothing judged); also lost capture while
  down, window blur, page hidden, `detach.cancel()` (main: rotation / resize / pause).
- Targets `button, .screen, #hud, .no-game-input` (HUD, speech bubble, menus) never reach the canvas.
- Touch + mouse fallback without `PointerEvent`.
- `kidProof()`: blocks pinch, double-tap zoom, long-press callout / selection / image drag, rubber-band & pull-to-refresh
  (every single-finger `touchmove` outside `.scroll` / range inputs is prevented), context menu, Ctrl/⌘ zoom and refresh
  keys. `holdButton(el, ms = 2000, onDone, onProgress)` → `off()`: the parent gate (tested: a quick tap does nothing).
- Functional QA must drive **real CDP touch events**: press at `debug.cartScreen()`, move along `debug.routeScreen(houseId)`
  every ≈ 20 px, release; taps at `debug.houseScreen(id)`.

## 5. Adding a thing / a language
- New treat: `TREATS`, `NAMES.*.treat | treats`, `WORDS.*.treat`, `INITIAL` in the test (+ a VI `speech()` rewrite if the vi
  voice spells it). New animal: `ANIMALS`, `ANIMAL_HOME`, `NAMES.*.animal | animals | word | who`, `WORDS.*.animal`.
  New home: `HOMES`, `NAMES.*.home | homeAt`, `WORDS.*.home`. New sign kind: `thingKind`, `phrase`, `house`, `thingFromName`.
- New prompt: `PROMPTS` (required derived params) + `p.x` (3 wordings) and `p.x.first` in both languages; the test's
  `PROMPT_VALUES` and `mapsFor`.
- New rule kind: `RULE_KINDS`, `kindFromPrompt`, `goal.<kind>` in both languages, `sayRight` / `goalParams` branches.
- New language: `LANGS`, every `NAMES[xx]` table, `NOUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `CLASSIFIERS[xx]`, a complete
  `STR[xx]` (identical key set, params and wording count — tested), `CHILD_FALLBACK[xx]`, phrase word order; `voice.js`:
  `LANG_TAG`, `PREFERRED`.
