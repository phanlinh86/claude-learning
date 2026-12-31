# Tibu's Lotus Pond Puzzle — Voice, language and input

Files: `game/js/i18n.js` (`LP.I18N`), `game/js/voice.js` (`LP.Voice`), `game/js/input.js` (`LP.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 60 900 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` / `talk.*` / `topic.*` / `weather.*` / `surprise.*` key that `index.html` /
`ui.js` / `main.js` use, 3 wordings per instruction and reaction, Vietnamese lines carry diacritics, every prompt × colour /
shape / size × thing / animal / n 1–12 (mangoes and dots, EN plurals), every name kind × value (DESIGN §E.6 names exactly),
`piecePhrase` for every piece kind, no `màu màu`, no unfilled `{param}`, no "a orange", a negative-word ban, and **no
old-theme words** in any string, name table, spoken form, initial word list or source file:
- **Lulu's Toy Box** (`TOY_EN` / `TOY_VI`, DESIGN §E.6 list): toy box, toy room, toy(s), chest, teddy, **bear**, nightcap,
  wind-up, hippo, music box, button(s), rug, parade, Lulu / hộp đồ chơi, phòng đồ chơi, đồ chơi, rương, **gấu**, mũ ngủ,
  hà mã, hộp nhạc, cúc áo, thảm, dây cót, diễu hành (sources: the same minus "button", a DOM word in input.js);
- **Mumu's Cloud Land** (`CLOUD_EN` / `CLOUD_VI`): cloud, bamboo, panda, whale, lamb, raindrop, balloon, rainbow / mây, tre,
  măng, gấu trúc, cá voi, cừu, giọt mưa, khinh khí cầu, cầu vồng — plus "Mumu" / `PC.` in the sources;
- **never "mầm"** (a child's name) in any line, name or source;
- the older forks: Nana's Hay Wagon farm (`FARM_EN` / `FARM_VI`), Pom's Puzzle Town (`OLD_THEME`), Mit's Treasure Map
  (`PIRATE_THEME`) and Toto's Rainy Garden (`GARDEN_THEME`). Words the lotus pond uses on purpose **left those lists**:
  elephant / voi and the four seasons spring / summer / autumn / winter, xuân / mùa hè / mùa thu / mùa đông (Puzzle Town);
  water / nước, float / trôi, parrot / con vẹt (Treasure Map); monkey / khỉ, frog / ếch, "Ooh-ooh" (Rainy Garden); rain /
  rainy / mưa (Cloud Land — the rainy season is a mood now).
Plus the helper's name / gender rule (below); `words()` (digits + no-diacritic forms) matched back by the matcher for every
thing, animal, colour, shape, size, parity and mango count; exact pickup / tap / placed / wrong / count-run lines ("The red
lantern!", "Chiếc đèn lồng màu đỏ!", "Where is the tiger cub?" / "Con hổ con đâu rồi nhỉ?", "One, two, three mangoes!" /
"Một, hai, ba quả xoài!"), a sweep of every piece × topic × wanted answer, every Talk choice kind (`choiceWords`,
`talkWrong`, spoken answer → right choice), speech text, the drag input layer (fake DOM), parent hold gate, voice queue /
interrupt / unlock / volume / test speed with a fake `speechSynthesis`, recognizer. The real `content.js` is loaded: every
`promptKey` / Talk key + params, the pickup line of every piece, the placed line of every target and the wrong line of every
other piece that `makeRound` / `makeTalk` produce for ages 3–7 in EN + VI are rendered and checked; `LP.TOY_WORDS` must equal
the i18n initial words and `Content.initialOf` the i18n initials. The engine (voice queue, iOS fixes, matcher, kid-proofing)
is the proven one from the sister games; the wording is new.

## 0. Wording principles (Tibu)
- **Tibu** is a small, round, chubby **little monkey BOY** (he/him) in a woven **nón lá**, at a jungle **lotus pond**
  ("hồ sen"); the seasons turn: spring → summer → rainy season → misty winter (he wears a knitted scarf). Young **lotus leaves
  ("lá sen")** rise out of the water and unfurl; chunky wooden puzzle pieces jump up onto them; the child fits each into its
  hole in the painting in the teak frame. EN **"Tibu"** everywhere; VI **"Khỉ Tibu" only in the titles** (`ui.title`,
  `ui.logo1` — tested) and plain **"Tibu"** in every line (tested). He is a boy: EN never "she / her", VI never "cô bé" /
  "chị" about him (tested); EN weather.3 says "Tibu has **his** scarf on" (tested); the welcome says "I am Tibu, a little
  monkey. Welcome to my lotus pond!" / "Mình là Tibu, **chú khỉ nhỏ**. Chào mừng bé đến hồ sen của mình!". Title "Tibu’s Lotus
  Pond Puzzle" / "Khỉ Tibu Ghép Tranh Hồ Sen"; logo lines "Tibu’s" / "Lotus Pond Puzzle", "Khỉ Tibu" / "Ghép Tranh Hồ Sen".
  Greeting "Hi!" / "Chào bé!".
- **His happy call**: **"Ooh-ooh-aah! Yay!" / "U-u-a-a! Vui quá!"** — every `ooh` variant starts with it (tested); one variant
  adds the child's name ("Ooh-ooh-aah! Yay! Great job, Mai!" / "U-u-a-a! Vui quá! Bé Mai giỏi quá!", skipped when no name is set).
- **TTS**: both voices read "Tibu" well as written → no rewrite. `speech('en')` sends the hyphenated calls with comma pauses
  ("Ooh-ooh-aah" → "Ooh, ooh, aah", "Ribbit-ribbit" → "Ribbit, ribbit", "Blub-blub" → "Blub, blub", "Bye-bye" → "Bye, bye")
  and `speech('vi')` "U-u-a-a" → "U u, a a", so no voice spells or swallows them. "Bloop!", "Splash!", "Plap!", "Clack!",
  "Ribbit!", "Twinkle!" and VI "Tõm!", "Bõm!", "Bì bõm!", "Ùm!", "Cạch!", "Ộp ộp!", "Lụp bụp!", "Tí tách" are read fine as
  written. (A run-together "Hihi" would still go out as "Hi hi"; no line uses it now.)
- **Puzzle + pond vocabulary**: piece / find / fits / **Clack!** (a wooden click) / Hooray! — vi **mảnh ghép / tìm / vừa khít
  / Cạch! / Hoan hô!**; picture "bức tranh" / "tranh hồ sen"; the pond **"hồ sen"**; the jungle "khu rừng"; lotus leaf
  **"lá sen"** (rises "nhô lên", sinks "lặn xuống"); page turn "lật trang"; a **firefly "đom đóm"** lights a new flower on
  the lotus bank ("A firefly lights up a new flower!" / "Đom đóm thắp sáng một bông hoa mới!"); the finale **giant lotus
  "bông sen khổng lồ"** with a gold star "ngôi sao vàng"; the walking surprise is a **tree frog "chú nhái bén"** ("A little
  tree frog! Hop, hop!" / "Chú nhái bén nhỏ kìa! Nhảy, nhảy!"; tap: "Ribbit!" / "Ộp ộp!", a somersault hop "nhào lộn"); the
  bubbles surprise is a **koi "cá chép"** ("A koi fish is blowing bubbles!" / "Bạn cá chép đang thổi bong bóng!"); winter:
  Tibu wears his **scarf "khăn"** ("quàng khăn ấm").
- **Things with classifiers** (DESIGN §E.2 / §E.6): lantern **"chiếc đèn lồng"**, ball **"quả bóng"**, drum **"cái trống"**,
  boat **"chiếc thuyền"**, kite **"con diều"**, spinning top **"con quay"** (EN name "spinning top"; "top" is accepted when
  spoken), bucket **"cái xô"**, umbrella **"cái ô"**; animals EN **parrot, duck, baby elephant, owl, tiger cub, butterfly,
  bee, turtle** / VI **"con vẹt, con vịt, con voi con, con cú, con hổ con, con bướm, con ong, con rùa"** (no monkey (Tibu),
  no frog (the surprise), no fish (the koi)); MANGOES **"quả xoài"** (also when counting aloud: "Một, hai, ba quả xoài!";
  one: "một quả xoài"); dots "chấm"; shapes "hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình
  thoi, hình bầu dục".
- Talk-time sounds / traits (`I18N.SOUNDS`, for lines that want them): parrot "squawk" / "két két", tiger "rawr" / "gừ gừ",
  elephant "pawoo" / "pa-ù", duck "quack quack" / "cạp cạp", owl "hoo-hoo" / "hú hú", bee "buzz" / "vo ve".
- **`eggs`** is the counting kind for ages ≤ 4 — the internal id stays on purpose, but every line says **mangoes / quả xoài**
  ("Find the piece with three mangoes!" / "Bé ơi, tìm mảnh có ba quả xoài nhé!"). The old kind `'bunch'` is still accepted
  everywhere (name, words, piecePhrase, count run, wrong, talkWrong) and says mango wording. Content gives mango pieces
  `nameKind 'eggs'` — handled like `'number'`. Spoken answers accept "ba xoài", Southern "ba trái xoài", "four mangos" /
  "four ripe mangoes" as well as the plain number.
- **The slot is the "hole" / "chỗ trống"**, never "shadow" / "cái bóng" (tested).
- **Sums** are shown as "2 + 3" with NO-BREAK SPACES (U+00A0) around + − = (`exprText` and every `t()` line), so a sum never
  wraps in the bubble; `speech()` still reads "2 plus 3" / "2 cộng 3" (tested).
- **Colours**: `name('vi','color','red')` = **"màu đỏ"**; VI lines put `{color}` right after the noun ("mảnh ghép {color}"
  → "mảnh ghép màu đỏ", "chiếc đèn lồng màu đỏ") and **never write "màu {color}"** (tested). Bare form (`hue`) "đỏ".
- **Never negative**: a wrong drop names what was dropped, then the goal ("That’s the blue lantern. Let’s find the red one!" /
  "Đây là chiếc đèn lồng màu xanh dương. Mình tìm mảnh màu đỏ nhé!"). The near miss is not a mistake ("It goes here — look at
  the hole!"); a piece that hops back onto its leaf is not a mistake either. Maths never gives the answer away. Tested word
  ban: no / not / wrong / bad / fail / mistake / oops / fall / sorry … and sai / dở / tệ / hỏng / không đúng / chưa đúng /
  trật / đổ / ngã / không phải / nhầm.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "giỏi quá!".
  `ask(…, {next:true})` drops a leading "Bé ơi," after **every** VI prefix ("Thêm một mảnh nữa nhé! Bé tìm …", "Giờ thì bé tìm
  mảnh ghép màu đỏ nhé!"), and never puts a prefix ending in "nhé!" / "nào!" before a prompt that already says that particle.
- **Initials (age 6–7)** = content.js `LP.TOY_WORDS` / `Content.initialOf` (both tested equal): EN parrot P, duck D,
  elephant E, owl O, tiger T, butterfly B, bee B, turtle T (the initial word is "tiger" / "elephant", not "tiger cub" / "baby
  elephant": "T is for tiger!"); VI words without classifier: vẹt V, vịt V, voi V, cú C, hổ H, bướm B, ong O, rùa R (the
  first written letter with tone marks dropped). EN speech: "T is for tiger!" → "tee is for tiger!"; VI "Chữ H, hổ!" →
  "Chữ hờ, hổ!".

## 1. API (`LP.I18N`) — for main.js
All helpers never throw and never return '' or a raw `{x}`; `rng` is optional (`rng.next()`, a function, or Math.random).
`e` = the world event **plus** `{ topic: world.topic, params: <current step's params>, promptKey: <current step's key>,
thing: <the piece's thing> }` (the world events already carry `thing` for pickup / tapPiece / placed; for `wrong` add the
dropped piece's thing if it is missing).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | the line (a random variant). Raw params are named: `{color:'red'}`, `{shape:'star'}`, `{animal:'tiger'}`, `{obj:'lantern'}`, `{n:3, kind:'eggs'|'dots'}`; `{thing:{…}}` → its piece phrase; `{kind,value}` / `{nameKind,nameValue}` objects are named |
| `ask(lang, promptKey, params, {next?, rng?})` | the step prompt; `next:true` → "Next one! Find the red piece!" / "Now, where is the tiger cub?" / "Giờ thì bé tìm …" |
| `sayPickup(lang, e, rng?)` | `pickup` → "The red lantern!", "The triangle!" (shapes5 "The blue star!"), "Three mangoes!", "Five dots!", "The tiger cub!", "The big ball!", "Letter B!", "Small b!", "Five!" · vi "Chiếc đèn lồng màu đỏ!", "Cái ô màu xanh dương!", "Ngôi sao màu xanh dương!", "Ba quả xoài!", "Con voi con!", "Cái ô nhỏ!", "Chữ B!" |
| `sayTap(lang, e, rng?)` | `tapPiece` → "The red ball!" / "Look, the red ball!" / "This is the red ball!" (vi "Nhìn nè, …", "Đây là … nè!") |
| `sayPlaced(lang, e, rng?)` | `placed` → "Clack! The red ball fits!" / "Cạch! Quả bóng màu đỏ vừa khít rồi!"; **`e.named`** (Tibu said the piece's name at pickup < 8 s ago) → `placed.any` "Clack! It fits!" / "Cạch! Vừa khít rồi!"; **mangoes (`eggs`) / dots → the count run** "One, two, three mangoes!" / "Một, hai, ba quả xoài!"; add/sub "Five! 2 + 3 is five!"; oddeven "Seven is odd!"; initial "T is for tiger!" / "Chữ H, hổ!"; letters "Clack! Letter B!" |
| `sayWrong(lang, e, rng?)` | `wrong` → colours "That’s the blue lantern. Let’s find the red one!"; shapes "That’s the circle. Let’s find the triangle!"; shapes5 "That’s the red star. Let’s find the blue star!"; size "That’s the small ball. Let’s find the big one!" (vi "… Mình tìm quả bóng to nhé!"); animals "That’s the parrot. Let’s find the tiger cub!" (vi "Đây là con vịt. Mình tìm con rùa nhé!"); count "That one has four mangoes. Let’s find three mangoes!" (vi "Mảnh này có bốn quả xoài. Mình tìm mảnh có ba quả xoài nhé!"); letters "That’s letter D. Let’s find letter B!"; maths "That’s number six. Let’s count again!"; parity "Four is even! Let’s look for another one!"; initial "Duck starts with D! Let’s look again!" / "Voi bắt đầu bằng chữ V! Mình tìm lại nhé!" |
| `sayCount(lang, i)` | "Zero!" … "Twenty!" (= `count.<i>`; beyond 20 the digits) |
| `sayCountRun(lang, n, kind?)` | "One, two, three mangoes!" / "Một, hai, ba quả xoài!"; n = 1 "One mango!" / "Một quả xoài!"; kind `'eggs'` (default, `'bunch'` = alias) / `'dots'` / a thing |
| `sayCountDone(lang, n, kind?, rng?)` | "Three mangoes! Hooray!" / "Ba chấm! Hoan hô!" (optional) |
| `talkWrong(lang, choice)` / `talkWrong(lang, kind, value)` | missed Talk answer: "It is blue! Good try!", "It is an oval! Good try!", "It is the tiger cub! Good try!", "It is the big one! Good try!", "Là con ong đó! Bé cố gắng lắm!", "Là số bảy đó! Bé cố gắng lắm!" |
| `choiceWords(lang, choice)` | spoken forms for a Talk choice `{id, thing}` — pass as `Voice.listen({choices:[{id, words}]})` |
| `piecePhrase(lang, thing, {art, color, size, bare})` | "the red bucket", "the triangle" (colour only with `color:true`), "three mangoes", "five dots", "the tiger cub", "the big lantern", "a red umbrella" / "an umbrella" / "a baby elephant" / "an orange spinning top" (`art:'a'`), "letter B", "small b", "number five" / "cái xô màu đỏ", "con quay màu đỏ", "hình tam giác", "ba quả xoài", "con hổ con", "chiếc đèn lồng to", "chữ b thường", "số năm" |
| `phrase(lang, thing \| choice \| {nameKind, nameValue})` | the same for anything (ui.js aria labels) |
| `name(lang, kind, value, opts?)` | kinds `color, hue, shape, size, obj ({size}), animal ({size}), word, number, dots, eggs (= mangoes), bunch (= eggs), letter, text, sum, diff, parity` |
| `words(lang, kind, value)` | accepted spoken forms (lower-case, + no-diacritic forms, digits and "số năm" for numbers) |
| `speech(lang, text)` | TTS text (Voice.say calls it): letter names ("letter D" → "letter dee", "T is for", "starts with D", "Big B / small b"), + − =, " — " → ", ", "…" → ".", "Ooh-ooh-aah" / "Ribbit-ribbit" / "Blub-blub" / "Bye-bye" → comma pauses, vi "U-u-a-a" → "U u, a a", vi "chữ B" → "chữ bờ"; "Tibu" unchanged |
| `initialOf(lang, animal)` | `{word, first}` ("vẹt", "V"; "hổ", "H"; "voi", "V"; "tiger", "T") |
| `setChild(name)`, `has`, `keys`, `raw`, `kindValue(choice)` | `{child}` default for every `t()`; key checks; a choice → `[kind, value]` |
| constants | `langs, TOPICS, ANIMALS (parrot, duck, elephant, owl, tiger, butterfly, bee, turtle), OBJECTS (lantern, ball, drum, boat, kite, top, bucket, umbrella) — both = content.js, same order; SHAPES, COLORS, PIECE_KINDS, NAME_KINDS, PROMPTS, PARAMS (required params per key), NAME_TABLE, LETTER_VI, WORD_LIST, SOUNDS, MAX_COUNT (20)` |

### 1.1 World event → line (DESIGN §E.3 / §5.2) — what main.js should do
**Speech policy** (skill rule, proven in the playtests): *feedback interrupts* unless the prompt is still protected (the
guard in `speakPrompt` lasts until the prompt has actually been spoken: from its `onStart` **600 ms + 95 ms × chars**);
*the wrong / near-miss line is protected the same way* (the next pickup only plays its sound); *round-done praise and hints
queue*; *the count run queues* (never cut); *skip a new praise if one started < 1.2 s ago*; speech is log-only for
`speed > 1` (`Voice.setSpeed(n)`, also read from `?speed=` by `Voice.init`). **The pond events add no new forced speech**:
the leaves rising, the pieces jumping onto them and landing are sounds only; `trainOut` / `hay.back` are bubble-first and
spoken only when nothing else is. Internal event and key names (`wave`, `pieceLand`, `parked`, `trainOut`, `train.out`,
`hay.back`, `hayPuff`, `peg`, `chick`, `chickTap`, `bubbles`, `plant`, `bloom`, kind `eggs`) are kept on purpose (DESIGN top:
they are API); only the words changed. **No key was added, renamed or removed** — main.js needs no key change.

| world event | line | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n:level+1}) + '. ' + t('topic.'+topic)` (banner + voice), then `t('weather.'+weather)` — 0 spring "Spring! Flowers are blooming on the pond." / "Mùa xuân rồi! Hoa nở khắp hồ sen nè.", 1 summer "Summer — the sun is shining on the water!" / "Mùa hè — nắng chiếu lấp lánh trên mặt nước!", 2 autumn = rainy season "Rainy season — plip, plop on the pond!" / "Mùa mưa rồi — tí tách, tí tách trên hồ sen!", 3 misty winter "Winter — misty and cool. Tibu has his scarf on." / "Mùa đông — sương mù se lạnh. Tibu quàng khăn ấm rồi nè." | interrupt (new chapter), weather queued |
| `round {round, surprise}` | `t('enter')` in the bubble ("Here come the lotus leaves!" / "Lá sen nhô lên rồi nè!"), not spoken — the prompt follows | — |
| `boardIn {x, y}` | — (teak frame slide-in "swoosh" + painting reveal) | |
| **`wave {row}`** (the first young lotus leaf rises out of the water) | — ("bloop" + water lap; the `enter` bubble already says it) | |
| **`pieceLand {id, x, y}`** (a piece jumped out of the water and landed standing on its leaf) | — no words ("plap" + ripple rings; the leaf dips) | |
| **`parked {row, x, y}`** (every piece of the row stands on its leaf) | — no words (the prompt is about to be spoken and must win) | |
| `ask {promptKey, params, mode, step, first}` | `ask(lang, promptKey, params, {next: !first && step > 0})` — bubble + voice; remember it for `pokeTibu` / `idle` | **protected prompt** (`priority: true`) |
| **`hayPuff {x, y}`** (a piece is lifted off its leaf) | — no words (water "plip" + leaf rustle; `weather.burst(x, y, {kind:'hay'})` = droplets); the name comes from `pickup` | |
| `pickup {id, thing, x, y}` | `sayPickup(lang, e)` — the piece's name ("The red lantern!" / "Chiếc đèn lồng màu đỏ!") | interrupt, but never over a protected prompt (then skip: the sound is enough); skip if the same piece was named < 2 s ago; **skip while a correction line (wrong / near miss / hint / assist) is playing — from its real start for max(2.5 s, its length)**; `placed` may still interrupt |
| `tapPiece {id, thing}` | `sayTap(lang, e)` (the piece wobbles on its leaf) | interrupt (not over a protected prompt) |
| `placed {id, slot, thing, x, y, count?}` | `sayPlaced(lang, e + {named})` — the wooden **"Clack!"** line; mangoes / dots: the count run "One, two, three mangoes!" / "Một, hai, ba quả xoài!" (light the mangoes one by one with the words) | interrupt (feedback) |
| `stepDone {step, last}` | — (the next `ask` follows with the `next` wording; the placed line is the praise) | |
| `nearMiss {id, slot}` | `t('nearMiss')` ("It goes here — look at the hole!") | interrupt unless protected (then queue); then **protected** |
| `wrong {id, got, want, streak, x, y}` | `sayWrong(lang, e)`; at most one wrong line per 1.5 s; after the 2nd miss the hint follows | interrupt unless protected (then queue); then **protected** |
| `peg {id, x, y}` (= the piece flew home and landed **back on its lotus leaf**, splash) / `home {id}` | — by default (splash "plap", wobble). Optional key `hay.back` ("Plap! Back on its lotus leaf!" / "Tõm! Về lại lá sen rồi!"): bubble only, or spoken only when nothing is speaking AND no wrong / near-miss line was said in the last 3 s (i.e. a drop off the board) — never after `wrong` | low priority |
| `soft {}` | — (pat sound + tiny board jiggle) | |
| `hint {id, slot}` / `assist {}` | `t('hint')` ("Tibu will help! This one goes here!") | **queue** |
| `idle {n}` | `t('idle') + ' ' + currentPromptText` (≤ 4 times, then pause) | queue |
| `pokeTibu` | repeat the current prompt (> 3 s after it was asked, not while Tibu is still saying it) | interrupt |
| `roundDone {round, stars, misses}` | bubble only: `t('alive')` ("The picture is done — look, it moves!"); spoken: ONE line, `t('great')` (0 misses, with the child's name) or `t('praise')` | **queue**; skip a praise < 1.2 s after the previous |
| `ooh {}` | `t('ooh')` ("Ooh-ooh-aah! Yay!" / "U-u-a-a! Vui quá!") — only if nothing is speaking (the monkey "ooh-ooh-aah" synth carries it) | queue, low priority |
| `poof {id, x, y}` | — (a leftover distractor hops off into the water, splash) | |
| `boardOut {}` (the page turns) | bubble `t('rollup')` ("Turn the page!" / "Lật trang nào!"); speak it only if nothing is speaking | queue, low priority |
| **`trainOut {}`** (the last leftover leaf furled up and sank, bubbles) | `t('train.out')` ("Bloop! The leaves sink down. Bye!" / "Tõm! Lá sen lặn xuống rồi!") — bubble; speak **only if nothing is speaking** (it usually coincides with `rollup` / `plant`: then the bubble alone) | queue, lowest priority |
| `plant {i, x, y}` (the glowing firefly lands on the bank, a new lotus flower pops up) | `t('plant')` ("A firefly lights up a new flower!" / "Đom đóm thắp sáng một bông hoa mới!") — bubble always; speak only if nothing is speaking (the next round's prompt must win) | queue, low priority |
| `chick {}` (the little tree frog hops along the bank) | `t('surprise.chick')` ("A little tree frog! Hop, hop!" / "Chú nhái bén nhỏ kìa! Nhảy, nhảy!") | queue, never over a protected prompt |
| **`chickTap {}`** (the frog puffs its throat and does a big somersault hop) | `t('chick.tap')` ("Ribbit! What a big jump!" / "Ộp ộp! Chú nhái bén nhảy xa quá!") | interrupt (tap feedback), never over a protected prompt; at most one per 2 s |
| `bubbles {}` / `bubblePop {x, y}` (the koi peeks out and blows bubbles) | `t('surprise.bubbles')` ("A koi fish is blowing bubbles!" / "Bạn cá chép đang thổi bong bóng!") / `t('bubble.pop')` (at most one pop line per 2 s) | same |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` ("What colour is this lantern?", "How many mangoes?", "Who is this?"); mic choices = `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | interrupt; protected like a prompt |
| `talkAsk {n}` | repeat the Talk question | interrupt |
| `talkResult {right, id}` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice)` | interrupt |
| `levelDone` | `t('great')` (heard: the next chapter waits `levelDoneTime`) | queue |
| `sessionDone {stars, pictures}` | bubble `t('party')` ("Look at all our pond pictures!"); `doneTitle` = `t('session.done', {stars})` | — |
| `bloomWave {i, x, y}` | — (the bank flowers sway in a wave; a soft chime each, no words) | |
| `bloom {}` | — (the giant lotus rises out of the pond, three wobbly swells) | |
| `bloomOpen {x, y}` (the giant lotus opens, the gold star rises from its centre) | `t('bloom')` ("Look — a giant lotus flower is opening!" / "Nhìn kìa — bông sen khổng lồ đang nở!"), then `t('session.done', {stars})` ("What a lovely day at the lotus pond! 12 stars! Hooray!" / "Một ngày ở hồ sen tuyệt quá! 12 ngôi sao!") | interrupt, then queue |

### 1.2 Key list
- **ui.\***: `title, logo1, logo2, subtitle, tagline, play, playAgain, home, paused, resume, settings, holdForParents, age,
  years {n}, language, name, namePlaceholder, sound, music, volume, quieter, louder, voice ("Tibu’s voice" / "Giọng của
  Tibu"), mic, done, stars, chapter {n}, allDone {stars}, welcome ({child}), micUnsupported, micDenied, voiceMissing,
  tapOrSay, listening ("Tibu is listening…" / "Tibu đang nghe…"), tapTibu, tapHint ("Drag a piece into its hole"), skip,
  pause ("Pause" — aria for the pause button), parentsAria ("For parents — hold to open settings" — aria for the gear),
  gallery ("Our pond pictures" / "Tranh hồ sen của bé"), langName.en, langName.vi`.
- **topic.\*** (one banner each): colors "Colour Pieces" / "Mảnh ghép sắc màu", shapes "Shape Puzzles" / "Ghép hình khối",
  size "Big and Small" / "To và nhỏ", count "Let’s Count" / "Cùng đếm nào", animals "Animal Friends" / "Những bạn thú đáng
  yêu", letters "Letter Puzzles" / "Ghép chữ cái", lower, initial, add, sub, oddeven.
- **weather.0..3** (moods spring, summer, autumn = rainy season, winter = misty): see the `level` row above.
- **Prompts** (3 wordings; required params → else the fallback) — exactly what content.js sends: `p.colors {color}`
  ("Find the red piece!" / "Bé ơi, tìm mảnh ghép màu đỏ nhé!"), `p.shapes {shape}`, `p.shapes5 {shape, color}` (→ `p.shapes`),
  `p.size {size, obj}` ("Find the big lantern!" / "Bé ơi, tìm con quay nhỏ nhé!"; → `p.sizeAny {size}`), `p.animals {animal}`
  ("Where is the tiger cub?" / "Con hổ con đâu rồi nhỉ?"), `p.count {n, kind 'eggs'|'dots'}` ("Find the piece with three
  mangoes!" / "Bé ơi, tìm mảnh có ba quả xoài nhé!" / "… with seven dots!"), `p.letters {letter}`, `p.lower {letter, small}`,
  `p.initial {letter, animal}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`; `p.any`; `p.next`.
- **Lines**: `pickup {thing}`, `tap {thing}`, `placed {thing}`, `placed.label {label}`, `placed.parity {num, parity}`,
  `placed.initial {letter, word}`, `placed.sum {expr, ans}`, `placed.any`, `countDone {n}`, `nearMiss`, `wrong.thing {got,
  want}`, `wrong.count {got, want}`, `wrong.math {got}`, `wrong.parity {num, parity}`, `wrong.initial {word, first}`,
  `wrong.any`, `stepDone`, `alive`, `ooh` (+ `{child}` in one variant), `enter` (leaves rising), **`train.out`** (leftover
  leaves sink), **`hay.back`** (optional, back on its leaf), `rollup` (= the page turn), `plant` (firefly → new flower),
  `bloom` (giant lotus), `surprise.chick` (tree frog), `chick.tap`, `surprise.bubbles` (koi), `bubble.pop`, `hint`, `idle`,
  `praise`, `great {child}`, `party`, `session.done {stars}`, `count.0..20`.
- **Talk** (content.js `makeTalk` → `promptKey 'talk.<topic>'`): `talk.intro, talk.right`; `talk.colors {obj}` "What colour
  is this lantern?" / "Chiếc đèn lồng này màu gì nhỉ?" (never says the colour; → `talk.colorsAny`), `talk.colorsWhich {color}`;
  `talk.shapes {shape}` (→ `talk.shapesAny`), `talk.shapes5 {shape, color}`; `talk.size {size, obj}` "Which drum is big?" /
  "Cái xô nào nhỏ nhỉ?" (→ `talk.sizeOne` → `talk.sizeAny`); `talk.count {n, kind}` "How many mangoes?" / "Có mấy quả xoài
  nào?" (never says n); `talk.animals {animal}` "Where is the baby elephant?" (without `{animal}` → "Who is this?"),
  `talk.animalsWho`; `talk.letters`, `talk.lower`, `talk.initial {word|animal}`, `talk.add / talk.sub {a, b}` (→ `talk.calc`),
  `talk.oddeven`; `talk.wrong(.a, .animal, .size, .letter, .small, .number, .any)`.
- **Changes vs the Toy Box fork** (for main.js): every key kept, all re-worded for the lotus pond; **no key was renamed,
  added or removed**, no param changed. `OBJECTS` = lantern (replaces car), ball, drum, boat, kite, top, bucket, umbrella;
  `ANIMALS` = parrot (replaces bird), duck, elephant (replaces rabbit), owl, tiger (replaces cat), butterfly, bee, turtle —
  same order as content.js; kind `eggs` says mangoes. `speech()` swapped the "Yay-yay / Squeak-squeak / Tick-tick-tick /
  Ting-a-ling" rule for "Ooh-ooh-aah / Ribbit-ribbit / Blub-blub / Bye-bye" (EN) and "U-u-a-a" (VI). `Voice.PITCH` stays 1.2.

### 1.3 Names (DESIGN §E.2 / §E.6)
| kind | EN | VI |
|---|---|---|
| color / hue | red blue yellow green orange purple pink | màu đỏ, màu xanh dương, màu vàng, màu xanh lá, màu cam, màu tím, màu hồng / bare: đỏ, xanh dương … |
| shape | circle, square, triangle, star, heart, rectangle (rect), diamond, oval | hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục |
| obj | lantern, ball, drum, boat, kite, spinning top (top), bucket, umbrella (+size "big lantern") | chiếc đèn lồng, quả bóng, cái trống, chiếc thuyền, con diều, con quay, cái xô, cái ô (+size "chiếc đèn lồng to") |
| animal | parrot, duck, baby elephant, owl, tiger cub, butterfly, bee, turtle (+size "big tiger cub") | con vẹt, con vịt, con voi con, con cú, con hổ con, con bướm, con ong, con rùa (+size "con vẹt nhỏ") |
| word (initial) | parrot P, duck D, elephant E, owl O, tiger T, butterfly B, bee B, turtle T | vẹt V, vịt V, voi V, cú C, hổ H, bướm B, ong O, rùa R |
| eggs (= mangoes; bunch alias) / dots | one mango, three mangoes / one dot, five dots | một quả xoài, ba quả xoài / năm chấm |
| size | big, small | to, nhỏ |
| number 0–20, letter, sum, diff, parity | words; letters as written; "two plus three"; odd / even | words; kindergarten phonics (b → bờ, c → cờ, h → hờ, k → ca …); "hai cộng ba"; lẻ / chẵn |

Spoken extras (`words`, always also without diacritics, numbers also as digits):
- EN things: "paper lantern", "lamp", "moon lantern" (lantern); "bouncy ball", "beach ball", "football" (ball); "drums"
  (drum); "sailboat", "ship" (boat); **"top"**, "spinner" (spinning top); "pail", "sand bucket" (bucket); "brolly",
  "parasol" (umbrella).
- EN animals: "polly", "parakeet", "macaw", **"bird"**, "birdie" (parrot — the only bird-shaped answer a child calls "bird");
  "duckling", "ducky"; "elephant", "little elephant", "ellie"; "owlet"; **"tiger"**, "baby tiger", "cub", "tigger";
  "butterflies"; "bumblebee", "honey bee"; "tortoise"; and the sounds a child may answer with ("squawk", "quack", "hoot",
  "hoo hoo", "rawr", "roar", "buzz").
- VI things (Southern + Northern): **"đèn lồng" / Southern "lồng đèn" / "đèn" / "đèn trung thu" / "đèn ông sao"** (lantern);
  **"bóng" / "trái banh" / "banh"** (ball); "trống", "tùng tùng" (drum); "thuyền", "thuyền buồm", **"tàu"** (boat); "diều";
  **"con quay" / "quay" / Southern "con vụ"** (top); "xô", **"thùng"** (bucket); **"ô" / "dù" / "cây dù"** (umbrella).
- VI animals: "vẹt", "chú vẹt", "chim vẹt", "két"; "vịt", "vịt con"; **"voi" / "con voi" / "voi con"**; **"cú" / "cú
  mèo"**; **"hổ" / "con hổ" / "hổ con" / Southern "cọp" / "con cọp"**; "bướm", "bươm bướm"; "ong", "ong mật"; "rùa", "rùa con".
- Longer forms win: "hổ" inside "con hổ con", "voi" inside "voi con", "đèn" inside "đèn lồng", "ô" (umbrella) — all resolve
  right (tested: "con ho con", "den long", "là cái ô đó"). "xanh" alone is ambiguous (no match), "con" alone matches nothing.
  Objects and animals are never in the same Talk choice set.

## 2. Voice (`LP.Voice`) — the proven engine
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**, `say` resolves `{spoken:false, reason:'speed'}`; `init` reads `?speed=`),
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `LP.debug.voiceLog`, also when muted or at test speed), `spoken(lang, text)`, `RATE` 0.9 /
`PITCH` 1.2, `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null,
transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox …) −60. Lists are read
  at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Tibu: **rate 0.9, pitch 1.2** (a small, cheerful little monkey boy: the bright default voices Samantha (en-US) and Linh
  (vi-VN) at pitch 1.2 sound like a young child, which fits a little boy better than a deep adult male voice; above ≈ 1.3
  iOS voices go robotic, rate < 0.85 smears Vietnamese tones). Voice choice re-checked for this fork: `LANG_TAG` en-US /
  vi-VN, Vietnamese picks Linh → Google Tiếng Việt → Microsoft HoaiMy, English Samantha first (tested with a fake voice list).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting; skill "Loud, clear sound"
  rule). TTS loudness itself is the phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels and speaks after 50–90 ms; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s,
  Chrome cuts utterances at ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.

## 3. iOS / Safari findings (re-checked 9 Nov 2026, reviewed again 2 Dec, 6 Dec, 21 Dec, 27 Dec and 31 Dec 2026 — nothing new known since; no engine change needed in voice.js)
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet).
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale"). main.js must call `LP.Voice.unlock()`
  (and `LP.Audio.unlock()`) **synchronously inside the Play button's handler** — not after an `await` / `setTimeout`,
  which leaves the gesture — and again on every later tap (cheap: it only resumes a paused synth after the first time).
- **Mute switch**: `speechSynthesis` plays even with the ring/silent switch on, Web Audio does not unless the session type is
  `'playback'` — so with the switch on the child hears Tibu but no sound effects until `Audio.unlock()` has set it.
- **Pitch / rate on iOS**: Safari hands `pitch` / `rate` to the system speech engine (AVSpeechUtterance's pitch multiplier
  is limited to 0.5–2). The sister games' listening checks found pitch ≈ 1.15–1.25 with rate 0.9 natural for Samantha and
  Linh and above ≈ 1.3 robotic, so Tibu stays at 1.2 (not re-measured on a device this time).
- **Vietnamese voice "Linh"**: built into iOS/iPadOS (vi-VN), so `getVoices()` lists it even when nothing was downloaded;
  `voice.js` sets `utterance.voice` by name. If a parent wants a better one: **Settings › Accessibility › Spoken Content ›
  Voices › Vietnamese** (download Linh Enhanced if offered). Note the iOS 26 regression: the voice chosen in Spoken Content
  is ignored by web speech and downloaded Enhanced voices are often missing from `getVoices()` — so we never rely on the
  default voice. `hasVoice('vi') === false` (no vi voice at all, e.g. some Android / desktop browsers) → show `ui.voiceMissing`.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled (it
  usually needs a network) and is **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed`
  turns it off for the session. Vietnamese recognition (`vi-VN`) works but returns words often without diacritics or with the
  wrong tone ("mầu đổ") — the matcher compares stripped forms too. Apple's on-device SpeechAnalyzer (iOS 26) is native-only.
  The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- Reported WebKit hang: `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a
  fresh recognizer per `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).
Sources: MDN `AudioSession.type`; W3C Audio Session WD; Apple Developer Forums thread 804648 ("AVSpeechSynthesisVoice ignores
user-selected voices in iOS 26"); WebKit "Safari 26" release notes; Apple support "Hear iPhone speak the screen" (Spoken Content).

## 4. Input (`LP.Input`) — one-finger DRAG
```js
const detach = LP.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y), // press on a tray piece → it lifts at once (pickup)
  move:   (x, y, ev) => world.pointerMove(x, y), // EVERY move of that finger, in order (the spring follows it)
  up:     (x, y, ev) => world.pointerUp(x, y),   // release point → snap / nearMiss / wrong / home; quick tap → tapPiece
  cancel: ()         => world.cancelDrag(),      // pointercancel, blur, hidden, rotation → the piece glides home
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event. Never a point object** (the Dino Nest Sort pitfall: `p => world.pointerDown(p.x, p.y)` grabs nothing). It is
documented in a box at the top of `input.js` and tested. Non-finite points are dropped; an `up` without a mappable point
becomes `cancel()`.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**), every `pointermove` of that finger reaches `move` synchronously and unthrottled (tested: a 60-move
  drag arrives complete and in order, the release point far outside the canvas still reaches `up`), `up` arrives exactly
  once — also when lifted over the HUD / bubble (capture + window fallback, no double delivery).
- **Extra fingers are ignored** (a resting second hand never drops the carried piece). Recovery when the active finger is
  known to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a mouse press replacing a touch, the
  touch-fallback's active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS` (6 s; only checked when another
  finger presses) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.
- Functional QA must drive **real CDP touch events** (a press on a tray piece, ≥ 10 moves to the slot, release) — the bot
  calls `world.pointerDown/Move/Up` directly and proves nothing about fingers.

## 5. Adding a language / a thing
- New object / animal: `OBJECTS` / `ANIMALS`, `NAMES.*.obj|animal|word`, `WORDS.*`, `WORD_LIST` (keep it equal to content.js
  `LP.TOY_WORDS`), the lists at the top of the test, run the test (it also bans the Toy Box words (`TOY_EN` / `TOY_VI`), the
  Cloud Land words (`CLOUD_EN` / `CLOUD_VI`), the Hay Wagon farm words (`FARM_EN` / `FARM_VI`), the old Puzzle Town words
  (`OLD_THEME`), the Treasure Map pirate words (`PIRATE_THEME`) and the Rainy Garden words (`GARDEN_THEME`) — add the current
  lotus-pond words to a new ban list when re-theming again, and drop from the older lists any word the new theme uses on
  purpose).
- New language: `LANGS`, `NAMES[xx]` (all kinds), `ITEMS` / `RUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `WORD_LIST[xx]`, a
  complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`, `piecePhrase` word order;
  `voice.js`: `LANG_TAG`, `PREFERRED`.
