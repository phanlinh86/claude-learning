# Rin's Moon Rover — Voice, language and input

Files: `game/js/i18n.js` (`MR.I18N`), `game/js/voice.js` (`MR.Voice`), `game/js/input.js` (`MR.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 180 000 checks, self-contained, exits non-zero on failure): identical key sets,
**identical `{params}`** and the same number of wordings in en / vi; every `ui.*` key that `index.html` / `ui.js` / `main.js` /
`render.js` use, and **every key main / render / ui pass to `T()` / `I.t()`** (+ the built ones: `surprise.*`, `*.tap`,
`weather.0..3`, `topic.*`); 3 wordings + `.first` for every prompt; every prompt × value × first × wording × with / without the
child's name (≈ 4 000 prompts); Vietnamese diacritics and a warm "bé … nhé / nào / nhỉ" in every prompt; classifiers ("viên đá
mặt trăng", "3 ngôi sao", "con bò", "mái vòm"); a negative-word ban (incl. "not"); an **old-game word grep-fail**
(`elephant, trunk, cupcake, cookie, bakery, gingerbread, oven, flour, voi, bánh, tiệm`, and in rendered lines also
`icing, sprinkle, Toot, Bim, Ding, Ting`) on every raw string, every name, every rendered line and the source of `i18n.js`,
`voice.js`, `input.js` and this file (code identifiers of the inherited contract — the `cookies` thing kind, `{cookieWord}`,
lines marked `LEGACY` — are allowed); the older river-game word ban; tidy rendering (no `{x}`, "undefined", "NaN", "@odd", no "a orange", capital after a stop);
every name kind × value; `initial()` (+ `content.js`'s own letter for every parcel / animal is the same); `words()` (no form
shared by two values, with and without diacritics) matched back by the matcher + noisy kid answers; REQUIREMENT example lines
exactly; a sweep of ≈ 20 000 right / wrong lines on a synthetic map per topic; the real `content.js` rounds (ages 3–7, EN + VI)
and every `makeTalk` question + choice; speech text; the input layer (fake DOM, coalesced events, a curved drag); the parent
gate; voice queue / interrupt / log / unlock / volume / speed / throttle with a fake `speechSynthesis`; the recognizer.

## 0. Wording principles (Rin)
- **Rin** is a cheerful baby fox astronaut. Written and spoken **"Rin"** in both languages ("Mình là cáo Rin"); titles
  "Rin’s Moon Rover" / **"Cáo Rin Lái Xe Vũ Trụ"**; logo lines "Rin’s" / "Moon Rover", "Cáo Rin" / "Lái Xe Vũ Trụ";
  `ui.voice` "Rin’s voice" / "Giọng của Rin". TTS: no rewrite — "Rin" is one ordinary syllable. Her fox howl is "Awoo!" /
  "A-hú!" (spoken "A hú"), the rover says "Beep!" / "Bíp!".
- **Words** (DESIGN §0.6): rover "moon rover" / "xe vũ trụ", dome "dome" / "mái vòm", road "moon road" / "đường mặt trăng",
  base "rocket base" / "trạm tên lửa", the hatch "Beep!" / "Bíp!", counting stars "stars" / "ngôi sao", a parcel "parcel" /
  "gói quà", the planets "Blossom / Sunny / Leafy / Snowy Planet" / "Hành tinh Hoa / Nắng / Lá / Tuyết", autumn's gust = the
  solar wind / "gió mặt trời". Code identifiers keep their inherited names (house = dome, cart = rover, `cookies` = the
  counting stars, `{cookieWord}` = "stars" / "ngôi sao", `treat` = a space parcel, mouse = the crater robot, bird = the
  shooting star).
- **An order = one cargo → one dome.** The question names the cargo and the dome kind, never the route: "Take the red moon
  gem to the red dome!", "Take 3 stars to dome number 3!", "Take the penguin home!". Round 0 of a chapter (`first`) starts with
  the hatch: "Beep! A red moon gem is ready! Drive it to the RED dome!" / "Bíp! Viên đá mặt trăng màu đỏ xong rồi! Bé lái xe
  đến mái vòm màu ĐỎ nhé!" (CAPS are display emphasis; `speech()` lowers them).
- **Never negative** (tested): no / not / wrong / incorrect / bad / fail / mistake / oops / sorry / don’t, sai / sai rồi / dở /
  tệ / hỏng / không đúng / chưa đúng / không phải / trật / nhầm / hư.
- **Parcels** (`MR.TREATS`, DESIGN §0.3; colour / size AFTER the noun in VI):

  | key | EN | VI | initial EN / VI |
  |---|---|---|---|
  | `gem` | moon gem | viên đá mặt trăng | M / D (đá) |
  | `planetball` | planet ball | quả bóng hành tinh | P / B (bóng) |
  | `rocket` | toy rocket | tên lửa đồ chơi | T / T |
  | `lantern` | star lantern | đèn lồng ngôi sao | S / D (đèn) |
  | `balloon` | balloon | quả bóng bay | B / B (bóng) |
  | `star` (one plain star) | star | ngôi sao | — |
  | `treat` (any) | parcel | gói quà | — |

  Size topic: a big / little moon gem ("Take the big moon gem to the big dome!" / "Bé chở viên đá mặt trăng nhỏ đến mái vòm
  nhỏ nhé!"). **Old keys** (`TREAT_ALIAS`, marked LEGACY in the code) still map to the space words, so an old key from another
  module still speaks the space word.
- **Other VI names**: shapes "hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu
  dục" (a shape parcel is just the shape: "a red star" / "ngôi sao màu đỏ"); counting "3 **ngôi sao**"; dots "4 chấm";
  animals con bò, con heo, con cừu, con vịt, con gà mái, con ngựa, con dê, con cua, bể cá vàng (home-line subject "bạn cá
  vàng"), chim cánh cụt, sư tử, con khỉ; homes nông trại, biển, xứ băng, đồng cỏ châu Phi, rừng rậm ("sống ở …").
  VI classifiers dropped for initials: con, cái, quả, chiếc, cây, bông, **viên** (content.js uses the same list).
- **Domes are named by their sign** (`house(lang, sign, ruleKind)`): colour blob "the blue dome" / "mái vòm màu xanh dương";
  shape "the star dome" / "mái vòm ngôi sao"; dots "dome number 4" / "mái vòm số 4"; letters "the dome with letter B" / "mái
  vòm chữ B", "the dome with small b" / "mái vòm chữ b thường"; numbers "dome number 7"; odd / even "the odd dome" / "mái vòm số
  lẻ"; animal "the cow’s dome" / "mái vòm của bạn bò"; home badge "the ice dome" / "mái vòm xứ băng"; big / small "the big
  dome" / "mái vòm to".
- **Right lines** name the delivery, then what is next: "A red moon gem for the red dome!" / "Viên đá mặt trăng màu đỏ cho mái
  vòm màu đỏ!", count "Three stars for dome number 3!" / "Ba ngôi sao cho mái vòm số 3!", friend "The cow found her friend!",
  home "The penguin lives on the ice!", initial "A horse! Horse starts with H!", maths "2 + 3 makes 5!", parity "7 is odd!".
  Tail from `e.left`: 1 → "One more!" (`right.one`), > 1 → "More to deliver!" (`right.more`), 0 → nothing (the party line
  says it); no `left` → no tail.
- **Wrong lines** name the dome, then the goal: "This is the blue dome. The moon gem is red!" / "Đây là mái vòm màu xanh
  dương. Viên đá mặt trăng màu đỏ cơ!"; count "This is dome number 4. We have 2 stars!"; home "This is the farm dome. The
  penguin lives on the ice!"; initial says the word again but **never the letter** ("Listen again: lion!").
- Numbers in prompts / dome names are **digits** (the signs show numerals); counting uses words ("One!", "Three stars!").
- Odd / even tile text: `t(lang, 'odd')` / `t(lang, 'even')` → "Odd" / "Even", "Lẻ" / "Chẵn" (content's `text: '@odd'`).
- **Child's name**: `setChild(name)`; with an empty name every `{child}` wording is skipped, "bé {child}" → "bé".
- **Initials (age 6–7)**: first letter of the name without the VI classifier or EN article, diacritics stripped to the base
  letter (đ → D, like content.js's `baseLetter`). EN cow C, pig P, sheep S, duck D, hen H, horse H, goat G, crab C, penguin P,
  lion L, monkey M, goldfish G + the parcels above. VI bò B, heo H, cừu C, vịt V, gà mái G, ngựa N, dê D, cua C, chim cánh cụt
  C, sư tử S, khỉ K, cá vàng C + the parcels above. `name(lang, 'initial', thing | value)` returns that letter.

## 1. API (`MR.I18N`) — for main.js
All helpers never throw (also with `null` events) and never return a raw `{x}`; `rng` is optional (`rng.next()`, a function,
or Math.random).

| function | returns |
|---|---|
| `t(lang, key, params?, rng?)` | a random wording. Raw params are named: `{color}` (+ `{COLOR}`), `{treat}` + `{color}` → `{cargo}` "red moon gem" / "viên đá mặt trăng màu đỏ" and `{cargoWord}`, `{shape}`, `{big}` → `{size}` (+ `{SIZE}`), `{n}` → `{num}` "three", `{cookieWord}`, `{dotWord}`, `{animal}` (+ `{word}`), `{home}` → "on the ice", `{who}`, `{letter}` (+ `{lower}`), `{a, b, op}` / `{expr}` / `{text}` → `{expr}` "2 + 3", `{parity}`, `{season}`, `{thing}` / `{house}` / `{cargo}` objects → phrases |
| `ask(lang, promptKey, params, {first, rng, cargo})` | the order. **Pass `cargo: world.orderObj.cargo`** (or `params.cargo`): `p.initial` / `p.oddeven` / `p.size` take the word / treat from it. Missing param / unknown key → `p.any` ("Drive the rover to a dome!") |
| `sayRight(lang, e, rng?)` | `e` = world `right` + `{topic, promptKey, params, sign, cargo}` (§1.1) → see §0 |
| `sayWrong(lang, e, rng?)` | `e` = world `wrong` + `{topic, promptKey, params, sign, cargo}`; without `sign` the dome comes from `e.got {nameKind, nameValue}`; without `cargo` it is rebuilt from the order's params |
| `sayWrongHint(lang, e, rng?)` | the miss that brings the hint: "This is the blue dome. Look at the glowing road!" |
| `sayCount(lang, i)` | "One!" … "Twenty!" (= `count.<i>`) — each star floating into the tray |
| `sayCountRun(lang, n, kind?)` | "Three stars!" / "Ba ngôi sao!" (default; kind `'cookies'` / `'stars'`), `'dots'` → "Four dots!" |
| `countList(lang, n)` | "One, two, three!" |
| `sayName(lang, thing)` / `phrase(lang, thing, opts?)` | "the red moon gem"; opts `{art: 'the' \| 'a' \| null, color, size, who}` |
| `house(lang, sign, ruleKind?)` | "the red dome", "dome number 3", "the cow’s dome" (§0) |
| `name(lang, kind, value)` | kinds `color, hue, shape, shapes, treat (obj / toy aliases), treats, treatWord (objWord), thing, cookies, dots, animal, animals, word, who, home, homeAt, lives, number / n / count, letter, lower, initial, sum, diff, parity, size, season, text / tile, house` |
| `words(lang, kind, value)` / `choiceWords(lang, choice)` | accepted spoken forms (lower-case + no-diacritic forms; numbers: digits, "số ba", "four stars", "3 ngôi sao", "ba ngôi", "mái vòm số ba", "dome three"); parcels "moon gem", "gem", "rocket", "bóng bay", "vien da mat trang" … |
| `initial`, `bareWord`, `initialOf`, `stripClassifier` | first letter / bare noun (content.js 'initial' topic) |
| `talkWrong(lang, choice, talk?)` | "It is blue! Good try!", "There are 4 stars! Good try!" (talk.topic `count`), "The penguin lives on the ice! Good try!" |
| `speech(lang, text)` | TTS text (`Voice.say` calls it): letter names, + − =, "…" → ", ", CAPS → lower-case, vi "chữ B" → "chữ bờ", vi "rô-bốt" → "rô bốt", "A-hú" → "A hú" |
| helpers / constants | `cargo(lang, params, promptKey)`, `homeOf`, `thingFromName`, `ruleOf`, `setChild`, `has`, `keys`, `raw`, `kindValue`, `numberName`, `stripMarks`; `TOPICS, COLORS, SHAPES, TREATS, TREATS_ALL, OBJS (= TREATS), TREAT_ALIAS, ANIMALS, HOMES, SEASONS, ANIMAL_HOME, CLASSIFIERS, RULE_KINDS, THING_KINDS, PROMPTS, PARAMS, NAME_TABLE, LETTER_VI, MAX_COUNT` |

Thing kinds: `treat, shape, cookies, dots, tile, animal, home, blob` (+ Talk icons `color, number, size`; legacy `obj` / `toy`
→ treat). Rule kinds (from the prompt key; `e.rule` / `e.want` also read): `color, shape, size, n, animal, home, letter, lower,
initial, sum, diff, parity`.

**Changed versus the inherited delivery game** (same keys, same params, same API — only the words):
- every string rewritten for the moon base (rover, moon road, domes, rocket base, stars, planets); `.first` = the hatch
  "Beep!" / "Bíp!" form; `honk` "Beep beep!" (+ an occasional "Awoo!"), `party` "Awoo! All delivered!", `thanks` "Thank you,
  Rin!" / "Cảm ơn Rin!"; surprises: `mouse` = a tiny robot in a crater, `bird` = a smiling shooting star, `snow` = big
  snowflakes on Snowy Planet; `weather.0..3` = the four planets (autumn: the solar wind).
- `TREATS` = gem, planetball, rocket, lantern, balloon (`TREAT_ALIAS` maps the old keys); `TREATS_ALL` adds `star`.
- VI classifier list: `viên` replaces `bánh`. `speech()` has no loan-word rewrites left (only "rô-bốt" → "rô bốt", "A-hú" →
  "A hú").
- `Voice.PITCH` 1.2 → **1.25** (a baby fox).

### 1.1 World event → line (DESIGN §5.2) — what main.js should do
`ev2(e)` for right / wrong: `Object.assign({topic: world.topic, promptKey: o.promptKey, params: o.params, cargo: o.cargo},
e, {sign: world.houseById(e.houseId).sign})` with `o = world.orderObj`.

**Speech policy** (proven in the sister games, kept):
1. **Prompts are protected** (`speakPrompt`, `priority + prompt`): the guard holds from the prompt's `onStart` until its
   promise resolves (+150 ms; fallback 600 ms + 95 ms × chars). While protected, feedback **queues behind it**.
2. **Count lines are queued and never cut**: each star's "One!" "Two!" … (`priority`, tag `count`) and the run "Three
   stars!"; the `ask` follows them in the queue (the load phase lasts 0.6 + 0.45 s × n, enough for the words).
3. **The wrong line is protected** once it starts; ≤ 1 wrong line per 1.5 s.
4. **Taps never cut a protected or count line.** Tap lines (`honk`, `poke`, `mouse.tap`, `bird.tap`, `snow.tap`) only when
   nothing protected speaks, each through `Voice.throttle(name, 2000)` (≤ once per 2 s).
5. **Praise is rate-limited** (skip if one started < 1.2 s ago). Speech is log-only for `speed > 1`.
6. **A question is only repeated while it can be answered** (`world.interactive`). Sound-only events (no line): `house`,
   `rollOut`, `bump`, `drive`, `grab`, `deliver`, `hearts`, `soft`, `gust`, `count` when not in the count topic.

| world event | line (EN / VI example) | how |
|---|---|---|
| `level {level, topic, weather}` | `t('ui.chapter',{n}) + '. ' + t('topic.'+topic)`, then `t('weather.'+weather)`: "Blossom Planet! It is spring!" / "Hành tinh Hoa! Mùa xuân đến rồi!", "Sunny Planet! Warm summer sun!", "Leafy Planet! Whoosh, a solar wind!", "Snowy Planet! Brr, it is winter!" | interrupt, weather queued (tag `flavour`) |
| `round {round, surprise}` | bubble text `t('roadDone')` "Look, a new moon road!" / "Nhìn kìa, đường mặt trăng mới nè!" (shown, not spoken) | — |
| `rollOut` | — (electric whirr) | — |
| `load {cargo}` | count topic: nothing here (see `count`); else nothing (hatch "pssh" + "ting" sound); `t('load')` "Beep! The hatch is open!" exists for main if wanted | — |
| `count {i}` (stars float into the tray) | `sayCount(lang, i + 1)` "One!" / "Một!"; after the last one `sayCountRun(lang, n)` "Three stars!" / "Ba ngôi sao!" | **count line** (rule 2) |
| `ask {promptKey, params, first}` | `ask(lang, promptKey, params, {first, cargo: world.orderObj.cargo})` "Beep! A red moon gem is ready! Drive it to the RED dome!" / "Bé chở 3 ngôi sao đến mái vòm số 3 nhé!"; bubble + voice; drop tag `flavour`. Warm-up of chapter 0: queue `t('drag')` after it | **protected prompt** |
| `grab` | — (sound) | — |
| `honk` (a tap on the rover, not a drive) | `t('honk')` "Beep beep!" / "Bíp bíp! A-hú!" then the current prompt again | honk only if `Voice.throttle('honk', 2000)`; prompt queued, never over a protected line |
| **2nd honk within 6 s** | `t('drag')` "Hold Rin’s moon rover and drive along the moon road!" / "Bé giữ xe vũ trụ của Rin rồi chạy theo đường mặt trăng nhé!" instead of the prompt; ≤ once per 12 s | queue, priority |
| `autoDrive {houseId?}` | — | — |
| `fork {x, y}` | `t('fork')` "Which way?" / "Đi đường nào nhỉ?" **only** in age ≤ 4 warm-up rounds, ≤ once per round (`throttle('fork', 8000)`), only when nothing speaks | queue, droppable |
| `right {houseId, cargo, left, home?}` | `sayRight(lang, ev2(e))` "A red moon gem for the red dome! One more!" / "Viên đá mặt trăng màu đỏ cho mái vòm màu đỏ!" | interrupt only once the prompt guard ended, else queue |
| `deliver` / `hearts` | `t('thanks')` (the friend floating out of the airlock) "Thank you, Rin!" / "Cảm ơn Rin!" — ≤ 1 per order, only when nothing speaks, pitch 1.35 | queue, droppable |
| `wrong {houseId, got, want, streak}` | `sayWrong(lang, ev2(e))` "This is the blue dome. The moon gem is red!" / "Đây là mái vòm màu xanh dương. Viên đá mặt trăng màu đỏ cơ!"; the miss that brings the hint: `sayWrongHint` "… Look at the glowing road!" | interrupt unless protected; then protected; ≤ 1 per 1.5 s |
| `reverse` | — ("beep-beep" sound; `t('reverse')` "Beep beep! Back to the fork!" only if nothing spoke for 3 s) | droppable |
| `back` | — (or `t('back')` "Back to the rocket base!" / "Về trạm tên lửa nào!" rarely, only when nothing speaks) | droppable |
| `soft {x, y}` | — (soft moon-dust "tk") | — |
| `hint {houseId, edges}` | nothing when the wrong line already pointed at it; else `t('hint')` "Look, this dome is glowing!" | priority |
| `idle {n}` | `t('idle') + ' ' + currentPrompt` (≤ 4 times); the first idle of a round with no grab yet: `t('drag')` | queue |
| `assist` | `t('hint')` | priority |
| `pokeRin` (not interactive) | `t('poke')` "Hee hee! My tail is wiggly!" / "Hi hi! Cái đuôi của Rin ngọ nguậy nè!" via `throttle('poke', 2000)` | tap rule 4 |
| `mouse` / `mouseTap` (the crater robot) | `t('surprise.mouse')` "Look! A little robot! Beep boop!" / "Nhìn kìa! Một bạn rô-bốt nhỏ! Bíp bốp!"; `t('mouse.tap')` "Beep boop! It waves at you!" | queue (never over a protected prompt) / rule 4 |
| `bird` / `birdTap` (the shooting star) | `t('surprise.bird')` "Look! A shooting star!" / "Nhìn kìa! Một ngôi sao băng!"; `t('bird.tap')` "Wheee! It does a loop!" | same |
| `snow` / `snowTap` (Snowy Planet) | `t('surprise.snow')` "Snowflakes on Snowy Planet!"; `t('snow.tap')` "Sparkle, sparkle!" | same |
| `party {x, y}` | `t('party')` "Awoo! All delivered!" / "A-hú! Giao hết rồi! Giỏi quá!" — this **is** the round's praise | queue |
| `roundDone {stars}` | — (stars fly) | — |
| `wipe {season}` | `t('wipe')` "Swish! A new moon base!" rarely (chapter 1 round 0, then ≤ 1 in 4), only when nothing speaks | droppable |
| pause → resume | play: the prompt; Talk: the question while unanswered | priority |
| `talk` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)` "Talk time! How many stars?" / "Mình cùng nói chuyện nhé! Có mấy ngôi sao nào?"; mic choices `talk.choices.map(c => ({id: c.id, words: choiceWords(lang, c)}))` | queued, protected |
| `talkAsk {n}` | repeat the Talk question (n ≤ 3) | interrupt |
| `talkResult` | right → `t('talk.right')`; else `talkWrong(lang, answerChoice, talk)` "There are 4 stars! Good try!" | interrupt |
| `levelDone` | `t('great')` | queue |
| `sessionDone {stars}` | `t('party')`, then `t('session.done', {stars})` "What a busy day in space! 12 stars! Hooray!" | interrupt, then queue |

## 2. Voice (`MR.Voice`) — the proven engine, Rin's voice
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST pointerup / touchend / click), `setLang`, `setEnabled`,
`setVolume(0..1)` (follows the game volume), `setSpeed(n)` / `getSpeed()` (n > 1 → **log only**; `init` reads `?speed=`),
`say(text, {interrupt, priority, prompt, tag, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)`
(promise `.text`), `stop()`, `dropQueued()`, `dropTagged(tags)`, `queuedTags()`, `currentTag()`, `isSpeaking()`,
`hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`, `onVoicesChanged(fn)`, `log` (+ `MR.debug.voiceLog`) —
**every line**, also muted / at test speed, `spoken(lang, text)`, `RATE` 0.9 / **`PITCH` 1.25**, **`throttle(name, ms)` /
`resetThrottle(name?)`** (new: cooldown bookkeeping for honk / poke / fork / drag), `canListen()`, `listen({lang, choices,
timeoutMs}) → Promise<{id|null, transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`,
`match(transcripts, choices, lang)`, `matchDetail(…)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced / Premium preferred; Apple novelty voices (Bubbles, Zarvox, Fred …) avoided.
- Rin: **rate 0.9, pitch 1.25** (a young, bright baby fox; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears
  Vietnamese tones). The friend's `thanks` may use pitch 1.35.
- Queue: 1 speaking + ≤ 2 waiting NORMAL lines (oldest dropped; non-priority lines > 5 s old skipped); priority lines are kept
  up to 6 waiting and the prompt is never dropped; `interrupt` flushes + cancels and speaks after 50 ms (90 ms on iOS);
  watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s, Chrome cuts utterances at ~15 s); page
  hidden → stop. Before `unlock()` only the newest line is kept; a `not-allowed` line waits for the next `unlock()`.
- Recognition (Talk time only): fuzzy matcher (exact tokens, no-diacritic tokens, number words → digits, edit distance 1 (≥ 5
  letters) / 2 (≥ 8) for single words with the same first letter, ambiguous → no match, interim matches wait 450 ms); a fresh
  recognizer per `listen()`, a timeout always resolves; the mic button is hidden when `!canListen()` or after `not-allowed`.
- Ducking: duck the music bed on `onStart`, restore on `onEnd`.

## 3. iOS / Safari findings (re-checked 27 Nov 2026; unchanged for this game, 16 Dec 2026 — no network here to re-check)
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

## 4. Input (`MR.Input`) — one finger, DRAG first
```js
const detach = MR.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),    // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y),  // grab the rover / tap a dome or the road / soft / surprise
  move:   (x, y, ev) => world.pointerMove(x, y),  // steer: the world projects the finger onto the road
  up:     (x, y, ev) => { MR.Voice.unlock(); world.pointerUp(x, y); },   // release (or a beep when it was a short tap)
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
  smooths the rover (target point on the road + speed / acceleration limits).
- **One active pointer**: extra fingers are ignored (a resting second hand never steals the rover); a stuck pointer is
  recovered (new primary touch, missing touch, silence ≥ `Input.STALE_MS` 6 s) with `cancel()` then `down()`.
- **pointercancel → `cancel()`** → `world.cancelDrag()` (the rover rolls to a stop, nothing judged); also lost capture while
  down, window blur, page hidden, `detach.cancel()` (main: rotation / resize / pause).
- Targets `button, .screen, #hud, .no-game-input` (HUD, speech bubble, menus) never reach the canvas.
- Touch + mouse fallback without `PointerEvent`.
- `kidProof()`: blocks pinch, double-tap zoom, long-press callout / selection / image drag, rubber-band & pull-to-refresh
  (every single-finger `touchmove` outside `.scroll` / range inputs is prevented), context menu, Ctrl/⌘ zoom and refresh
  keys. `holdButton(el, ms = 2000, onDone, onProgress)` → `off()`: the parent gate (tested: a quick tap does nothing).
- Functional QA must drive **real CDP touch events**: press at `debug.cartScreen()`, move along `debug.routeScreen(houseId)`
  every ≈ 20 px, release; taps at `debug.houseScreen(id)`.

## 5. Adding a thing / a language
- New parcel: `TREATS`, `NAMES.*.treat | treats`, `WORDS.*.treat`, `INITIAL` in the test (+ a VI `speech()` rewrite if the vi
  voice spells it). New animal: `ANIMALS`, `ANIMAL_HOME`, `NAMES.*.animal | animals | word | who`, `WORDS.*.animal`.
  New home: `HOMES`, `NAMES.*.home | homeAt`, `WORDS.*.home`. New sign kind: `thingKind`, `phrase`, `house`, `thingFromName`.
- New prompt: `PROMPTS` (required derived params) + `p.x` (3 wordings) and `p.x.first` in both languages; the test's
  `PROMPT_VALUES` and `mapsFor`.
- New rule kind: `RULE_KINDS`, `kindFromPrompt`, `goal.<kind>` in both languages, `sayRight` / `goalParams` branches.
- New language: `LANGS`, every `NAMES[xx]` table, `NOUN`, `NUM`, `NUM_ALT`, letters, `WORDS[xx]`, `CLASSIFIERS[xx]`, a complete
  `STR[xx]` (identical key set, params and wording count — tested), `CHILD_FALLBACK[xx]`, phrase word order; `voice.js`:
  `LANG_TAG`, `PREFERRED`.
