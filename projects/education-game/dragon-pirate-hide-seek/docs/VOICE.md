# Kai's Pirate Island Hide & Seek — Voice, language and input

Files: `game/js/i18n.js` (`PK.I18N`), `game/js/voice.js` (`PK.Voice`), `game/js/input.js` (`PK.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 30 000 checks: every key in both languages with identical key sets, every
prompt key × every value with all params filled, every name kind × value, `sayFound` / `sayWrong` for ~1 600 synthetic
clues of all 11 topics with and without a friend, every round the real `content.js` makes, garbage events, never-negative
wording, animal matcher EN/VI with and without diacritics, voice queue / interrupt with a fake `speechSynthesis`,
recognizer, tap + drag input rules, parent hold gate).
The engine (voice queue, iOS fixes, matcher, kid-proofing) is unchanged from Bim's Rainbow Rocket / Pip's Camp / Kem's
Candy Hide & Seek; the wording is the pirate-island one (DESIGN §0.5).
**Ban list (tested):** no string or name table (STR, names, sounds, accepted mic forms, word lists) may contain any of
Kem, duckling, candy, sweet, sugar, sprinkle, fountain, gumdrop, cupcake, cookie, cake, lollipop, marshmallow, chocolate,
gingerbread, hamster, morning, noon, sunset, night, moon, cow, lion, sheep, kẹo, vịt — case-insensitive, on a Unicode
word boundary (plural / possessive forms included), so "kẹp" (the crab's "Kẹp kẹp!") is fine and "kẹo" is not. The older
rocket/camp ban list (Pip, fox, camp, tent, seasons, snow, leaf, duck, squirrel, butterfly · cáo, lều, mùa, tuyết…) stays.
Internal key names are kept from the fork (`ui.tapKem`, `p.colors.night` = the rain-chapter wording); only values change.

## 0. Wording principles (Kai)
- **Kai** is a cheerful tiny seafoam dragon in a cocoa pirate tricorn, on Pirate Island, one weather per chapter
  (sunny → breezy → rain → rainbow). Written **and spoken** "Kai" in both languages (vi voices read "Kai" fine), so there
  is no spoken-name substitution. Vietnamese introduces him as **"Rồng Kai"** (title, welcome, hints, idle, Talk time);
  short lines just say "Kai". Greeting **"Ahoy!" / "A-hoi!"**, and a soft friendly dragon call **"Rawr-rawr!" /
  "Grừ grừ!"** in welcome, party and session done (no friend makes that sound, so the mic never confuses it).
  Pirate flavour is light: "Yo-ho-ho!" (EN praise/party only), "mateys" once, "treasure dance".
- **Short and concrete**: ≤ 13 words per key (tested), the key word last ("Where is the friend in the **red** pirate hat?").
- **Island vocabulary**: hide / peek / found you / hiding place / pirate hat / flag (the pennant on a driftwood stick —
  "flag" is the word a 3-year-old knows) / starfish sign / gold coin badge / treasure chest / sand / lanterns / crab —
  vi **trốn tìm / chỗ trốn / tìm thấy rồi / mũ hải tặc / lá cờ / tấm bảng / đồng xu / rương kho báu / cát / đèn lồng /
  bạn cua / Đảo Hải Tặc**. Count tokens are **starfish** (its own plural: "1 starfish", "3 starfish") — vi **con sao
  biển** (always with "con": "Bạn nào có 3 con sao biển?"). The HUD score stays "stars" / "ngôi sao".
- **Classifiers**: "cái mũ hải tặc màu đỏ" (worn: "con heo đội mũ hải tặc màu xanh dương"), "lá cờ hình ngôi sao" (held:
  "con chuột cầm lá cờ hình tròn"), "tấm bảng có 3 con sao biển", animals always "con dê / con khỉ / con vẹt", colours
  carry "màu", shapes carry "hình".
- **Never negative.** A wrong peek: the friend pops up giggling and Kai names what popped out, then repeats the goal —
  "Hee hee! That’s the pig in the blue pirate hat. Let’s find the red pirate hat!" / "Hì hì! Đây là con heo đội mũ hải
  tặc màu xanh dương nè. Mình tìm cái mũ hải tặc màu đỏ nhé!". Maths never gives the answer away. The test bans no / not /
  wrong / bad / fail / incorrect / mistake / oops and sai / dở / tệ / hỏng / không đúng / chưa đúng / trật in every non-UI
  line and every generated line.
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!", "Ú òa!" (peekaboo).

### Animal friends (`animal` kind, `PK.ANIMALS` order) and their sounds
| id | EN | VI | sound EN / VI | also accepted by the mic |
|---|---|---|---|---|
| cat | cat | con mèo | meow / meo meo | kitty, kitten · mèo, mèo con |
| dog | dog | con chó | woof / gâu gâu | doggy, puppy · chó, **cún**, cún con |
| pig | pig | con heo | oink / ụt ịt | piggy, piglet · heo, **lợn, con lợn** |
| mouse | mouse | con chuột | squeak squeak / chít chít | mousey, mice, little mouse · chuột, chuột con, chuột nhắt |
| frog | frog | con ếch | ribbit / ộp ộp | froggy, toad · ếch, con nhái |
| monkey | monkey | con khỉ | ooh-ooh aah-aah / khẹc khẹc | monkeys, chimp, cheeky monkey · khỉ, khỉ con, chú khỉ |
| parrot | parrot | con vẹt | hello, hello / xin chào, xin chào | polly, parakeet · vẹt, chim vẹt, con két |
| goat | goat | con dê | maa-maa / be be | billy goat, nanny goat, baby goat · dê, dê con, chú dê |
Every no-diacritic form ("con khi", "khi", "vet", "de", "con lon") is accepted; "con" alone and sound words
("maa-maa", "hello hello", "khẹc khẹc", "xin chào") match nothing; the old friends (cow, lion, sheep, bò, sư tử) match nothing.

### Hiding places (`name(lang, 'spot', kind)`, `PK.SEASON_SPOTS`)
| kind | EN | VI | | kind | EN | VI |
|---|---|---|---|---|---|---|
| barrel | barrel | thùng gỗ | | boat | boat | thuyền |
| palm | palm tree | bụi dừa (the low frond clump hides the friend) | | crates | crates | thùng hàng |
| shell | shell | vỏ ốc | | hut | hut | chòi |
| rock | rock | tảng đá | | sandcastle | sandcastle | lâu đài cát |
Spoken today only in `miss` ("Peek behind a barrel or a rock!" / "Bé ơi, xem sau thùng gỗ hay tảng đá nhé!").

## 1. API for main.js (exact event fields)
`PK.I18N.t(lang, key, params, rng?)` · `name(lang, kind, value)` · `sound(lang, animal)` · `words(lang, kind, value)` ·
`has(lang, key)` · `speech(lang, text)` · `setChild(name)` · `talkWrong(lang, kind, value)`.
Hide-and-seek helpers (all `(lang, ev, rng?)`, never throw, never return '' or a raw `{x}`):
- `sayFound(lang, ev)` — ev `{ topic, nameKind, nameValue, clue, animal | friend, promptKey, params, n }`
- `sayWrong(lang, ev)` — ev `{ topic, nameKind, nameValue, clue, animal | friend, want:{kind, value}, promptKey, params, streak }`
- `sayEmpty(lang, ev)` · `cluePhrase(lang, ev)` → "the pig in the blue pirate hat" · `sayCount(lang, n, need)` · `phrase(…)`
- Back-compat: `sayGo` = `sayFound`, `sayCollect({topic, token})` → `sayFound`, `sayMatch/sayCorrect`, `sayMismatch`, `sayReward`, `sayFlip/sayTap`.
**main should add `clue` (the friend's clue object) and `animal` (the friend's animal) to `found` / `wrong` events** —
the world event only carries ids. Without them the line still works ("Found you! The red pirate hat!"), but cannot name
the friend. `topic`, `promptKey`, `params` come from the current ask (`ev2()` in main).

| world event | line |
|---|---|
| `level` | `t('ui.chapter', {n}) + '. ' + t('topic.' + topic)`, then `t('weather.' + level)` (0 sunny, 1 breezy, 2 rain, 3 rainbow) |
| `round` (+ `surprise`) | `t('surprise.swap')` / `t('surprise.critter')` (the crab) |
| `gather` | `t('gather')` |
| `countNum {n}` | `t('countNum.' + n)` (1 "One…", 2 "Two…", 3 "Three! Here I come!" / "Ba! Kai đi tìm đây!") |
| `ask` | `t(promptKey, params)` (`p.colors.night` holds the rain-chapter wording "It’s raining! Where is the red pirate hat?") |
| `found` | `sayFound(lang, ev)` |
| `wrong` | `sayWrong(lang, ev)`; after 2 misses `hint` follows |
| `empty` | `sayEmpty(lang, ev)` ("Nobody there now — just sand!") |
| `pokePip` | repeat the prompt (`ui.tapKai` is the bubble hint; `ui.tapKem` / `ui.tapPip` / `ui.tapBim` are kept as aliases) |
| `hint` / `idle` | `t('hint')` / `t('idle') + ' ' + prompt`; a tap on sand may use `t('miss')` |
| `critterTap` | `t('critter.tap')` ("Snip snap! Hello, little crab!" / "Kẹp kẹp! Chào bạn cua nhỏ!") |
| `roundDone` | `t('party')` ("Everybody found! Treasure dance!") then `t('great')` |
| `talk` / `talkAsk` / `talkResult` | `t('talk.intro') + ' ' + t(talk.promptKey, talk.params)`; `t('talk.right')` / `talkWrong(lang, kind, value)` |
| `sessionDone` | `t('session.done', {stars})` (rainbow beach party) |

### 1.1 Prompt keys and params (each has 3 wordings; a missing param falls back to `p.any`)
| key | params | example EN / VI |
|---|---|---|
| `p.colors` | `{color}` | Where is the friend in the red pirate hat? · Bé ơi, bạn đội mũ hải tặc màu đỏ đâu rồi nhỉ? |
| `p.shapes` | `{shape}` | Who has the star flag? · Bé ơi, ai cầm lá cờ hình ngôi sao nhỉ? |
| `p.countUp` | `{n}` | Let’s count! Find 2! · Giờ bé tìm số 3 nhé! |
| `p.count` | `{n}` | Who has 3 starfish? · Bạn nào có 3 con sao biển? |
| `p.animals` | `{animal}` | Where is the goat hiding? · Bé ơi, con dê trốn ở đâu nhỉ? |
| `p.sound` | `{animal}` (→ `{sound}`) | Who says maa-maa? Find them! · Con gì kêu khẹc khẹc? Bé tìm bạn ấy nhé! |
| `p.size` | `{size, animal}` | Find the big goat! / little pig · Bé ơi, tìm con dê nhỏ nhé! |
| `p.letters` | `{letter}` | Find the letter B! · Bé ơi, tìm chữ B nhé! (TTS "chữ bờ") |
| `p.lower` | `{letter}` (capital) | Big letter B! Find its small letter! |
| `p.initial` | `{letter}` | Who starts with the letter F? Find them! |
| `p.add` / `p.sub` | `{a, b}` (+ `op` '−') / `{text}` / `{expr}` | What is 2 + 3? Find the answer! |
| `p.oddeven` | `{parity}` | Find an odd number! · Bé ơi, tìm số chẵn nhé! |

### 1.2 What Kai says when a friend pops out
| topic | found | wrong |
|---|---|---|
| colors (pirate hat) | Found you! The goat in the red pirate hat! / Tìm thấy rồi! Con dê đội mũ hải tặc màu đỏ! | Hee hee! That’s the pig in the blue pirate hat. Let’s find the red pirate hat! |
| shapes (flag) | Found you! The mouse with the star flag! | Hee hee! That’s the mouse with the circle flag. Let’s find the star flag! |
| count (starfish sign) | One, two, three starfish! Found you! (counted ≤ 5; "Eight starfish!") / Một, hai, ba con sao biển! Tìm thấy rồi! | Hee hee! That’s the cat with two starfish. Let’s find three starfish! |
| animals (ears) | Found you, parrot! Hello, hello! / Tìm thấy con khỉ rồi! Khẹc khẹc! | Hee hee! That’s the cat. Let’s find the goat! |
| sound | The goat says maa-maa! Found you! | Hee hee! That’s the cat. Who says maa-maa? |
| size | Found you, big goat! Maa-maa! / Tìm thấy con heo nhỏ rồi! Ụt ịt! | Hee hee! That’s the little goat. Let’s find the big goat! |
| letters | Found you! The letter B! | Hee hee! That’s the letter C. Let’s find the letter B! |
| lower | Big B, small b! Found you! | Hee hee! That’s small letter d. Big letter B! Let’s find its small letter! |
| initial | Monkey starts with the letter M! Found you! | Hee hee! Dog starts with the letter D. Who starts with the letter F? |
| add / sub | 2 + 3 is five! Found you! | Hee hee! That’s six. What is 2 + 3? |
| oddeven | Seven is odd! Found you! | Hee hee! That’s four, an even number. Let’s find an odd number! |

### 1.3 Island lines
| key | EN | VI |
|---|---|---|
| `ui.logo1` / `ui.logo2` | Kai’s / Pirate Island Hide & Seek | Rồng Kai / Trốn Tìm Đảo Hải Tặc |
| `ui.welcome` | Ahoy, {child}! Rawr-rawr! I am Kai, a tiny dragon. Let’s play hide-and-seek on Pirate Island! | A-hoi! Grừ grừ! Chào bé {child}! Mình là Rồng Kai. Mình cùng chơi trốn tìm trên Đảo Hải Tặc nhé! |
| `weather.0` sunny | Ahoy! A sunny day on Pirate Island! | A-hoi! Đảo Hải Tặc hôm nay nắng đẹp quá! |
| `weather.1` breezy | Whoosh! It’s a breezy day! | Vù vù! Hôm nay gió thổi mạnh ghê! |
| `weather.2` rain | Pitter-patter — it’s raining! | Tí tách tí tách — trời mưa rồi! |
| `weather.3` rainbow | Look — a rainbow over the sea! | Nhìn kìa — cầu vồng trên biển! |
| `gather` | Hide-and-seek time, mateys! | Các bạn trốn đi! Kai đếm nhé! |
| `empty` | Nobody there now — just sand! | Chỗ này trống rồi, chỉ có cát thôi! |
| `party` | Everybody found! Treasure dance! | Tìm được hết rồi! Cùng nhảy điệu kho báu nào! |
| `surprise.swap` | Whoa, they switched places! | Ơ kìa, hai bạn đổi chỗ rồi! |
| `surprise.critter` | A little crab! Tap it! | Một bạn cua nhỏ kìa! Bé chạm thử nhé! |
| `critter.tap` | Snip snap! Hello, little crab! | Kẹp kẹp! Chào bạn cua nhỏ! |
| `talk.intro` | Talk time! Kai has a question. | Giờ trò chuyện! Rồng Kai hỏi bé nhé. |
| `session.done` | Rawr-rawr! What a rainbow beach party! {stars} stars! | Grừ grừ! Tiệc cầu vồng trên bãi biển vui quá! {stars} ngôi sao! |
| topics | Pirate Hat Colours · Shape Flags · Counting Starfish · Letter Coins · Peekaboo Animals … | Mũ hải tặc sắc màu · Lá cờ hình khối · Đếm sao biển · Đồng xu chữ cái · Bạn thú trốn tìm … |

## 2. How voices are chosen
`getVoices()` at init, on `voiceschanged`, and polled every 250 ms for 6 s (iOS fills the list late). Score: language
prefix · exact `en-US`/`vi-VN` +6 · preferred names (en Samantha, Nicky, Karen, Ava…, Google US English, Microsoft
Aria/Jenny; vi **Linh**, Google Tiếng Việt, Microsoft HoaiMy/An) · Enhanced/Premium/Natural +12 · Google off iOS +8 ·
local +3 · Apple novelty voices (Fred, Albert, Bubbles, Zarvox, Eddy, Flo, Grandma…) −60.
Utterances: **rate 0.9, pitch 1.2** (Kai, a cheerful tiny dragon: small and bright, a touch warmer than the duckling
of the fork at 1.25; above ≈ 1.3 iOS voices turn robotic, rate < 0.85 smears Vietnamese tones), `volume` = `Voice.setVolume()` (follows the game's volume slider).
Queue: one line + ≤ 2 waiting, oldest non-priority dropped, non-priority lines older than 5 s skipped; `interrupt`
flushes + cancels and speaks after 50–90 ms; `dropQueued()`; a watchdog ends lines iOS never ends; Chrome desktop
keep-alive; hidden page → stop. Spoken text = `Voice.spoken(lang, text)` = `I18N.speech` (letters, "big/small B",
+ − =, "…" → pause).

## 3. Vietnamese letter names (kindergarten phonics, "đọc theo âm")
a · ă→**á** · â→**ớ** · b→**bờ** · c→**cờ** · d→**dờ** · đ→**đờ** · e · ê · g→**gờ** · h→**hờ** · i · k→**ca** · l→**lờ** ·
m→**mờ** · n→**nờ** · o · ô · ơ · p→**pờ** · q→**quờ** · r→**rờ** · s→**sờ** · t→**tờ** · u · ư · v→**vờ** · x→**xờ** · y→**i dài**.
The screen shows the letter ("chữ B"), the voice says the phonics name. The mic also accepts alphabet names (bê, xê…).
`initial` words — en: cat C, dog D, pig P, mouse M, frog F, monkey M, parrot P, goat G; vi: mèo M, heo H, ếch Ê, vẹt V,
dê D (chó, chuột and khỉ are left out: Vietnamese phonics teaches "ch" and "kh" as their own sounds). content.js owns the live
list (`PK.WORDS`); i18n has the same default and reads `token.word` / `token.initial` when present.

## 4. Speech recognition (Talk time, optional)
A **new** `SpeechRecognition || webkitSpeechRecognition` per `listen()`, en-US/vi-VN, interim results, 5 alternatives,
TTS stopped first; final match resolves at once, interim waits 450 ms; 7 s timeout. `not-allowed` turns `canListen()` off
for the session; `navigator.audioSession.type = 'play-and-record'` while listening, restored after. Matcher: exact
tokens > diacritic-free > number words as digits > edit distance on long words; `=word` forms match the whole utterance
only (en "to" → 2, vi "không" → 0); ties at the same position are ambiguous. Choices `{id, kind, value}` use `words()`;
`stars` choices accept "three starfish" / "ba con sao biển" / "ba sao biển" / "ba con" and plain numbers.

## 5. iOS / Safari notes (re-checked 23 Dec 2026 for iOS 17 / 18 / 26 Safari)
- **Vietnamese voice for parents:** Settings → Accessibility → Spoken Content → Voices → **Vietnamese** → download
  **Linh** (the game picks it by name). English: Samantha / Nicky are built in. `ui.voiceMissing` shows this tip when no
  vi voice is found.
- **Answering by voice needs Siri / Dictation:** Settings → General → Keyboard → Enable Dictation (and/or Siri on), plus
  the microphone permission prompt in Safari. Without it Talk time stays tap-only (`ui.micUnsupported` / `ui.micDenied`).
- `speechSynthesis` works in Safari tabs and Home-Screen web apps on iOS 17, 18 and 26; `webkitSpeechRecognition`
  exists since iOS 14.5 and works in Safari tabs (it uses Siri dictation, so Siri/Dictation must be on; it needs a
  network connection on most devices — we treat it as optional and always offer taps).
- Downloaded Enhanced/Premium voices still mostly missing from `getVoices()` (WebKit bug 290497); Samantha and Linh are
  built in. `hasVoice('vi') === false` → show `ui.voiceMissing`.
- iOS 26 ignores the Settings voice preference for web speech: we always set `utterance.voice` by name.
- The first `speak()` must come from a gesture: `unlock()` in the first `touchend`/`click` speaks a silent `' '`; a line
  refused with `not-allowed` is kept and spoken on the next `unlock()`.
- Speech recognition works in Safari tabs but not in Home-Screen web apps → `canListen()` false when standalone.
- Safari ducks WebAudio while speaking; keep the music duck gentle. iPadOS desktop UA detected via `MacIntel` + touch.
- No regex look-behind in these files (a SyntaxError on iOS < 16.4 would kill the script; tested).

## 6. Input and kid-proofing (`PK.Input`)
- `attach(canvas, {toLogical, down, move, up, cancel, hover?})`: every handler gets **numbers** `(x, y, ev)` in logical
  px. `down` fires **synchronously in `pointerdown`** (instant response); every move of the same finger fires `move`
  (a finger sliding off a hiding place: the world turns a long slide into no tap), lifting fires `up` at the release point. One active pointer: a second
  finger never steals a drag; a swallowed `pointerup` recovers on the next primary touch.
- `pointercancel` (canvas or window) / `lostpointercapture` / window `blur` / page hide → `cancel()` **once**, and later
  moves/ups of that finger are ignored. An `up` whose point cannot be mapped becomes `cancel()`.
- If pointer capture is unavailable, moves/ups of the active finger over other elements (the HUD lies over the
  canvas) still arrive through window listeners — each event handled once (tested).
- Targets `button, .screen, #hud, .no-game-input` are ignored on press; touch + mouse fallback; a throwing handler is caught.
- `kidProof()` blocks pinch, double-tap zoom, callout, selection, rubber-band, context menu, zoom/refresh keys.
- `holdButton(el, ms, onDone, onProgress)`: the parent gate (a quick tap does nothing).

## 7. Adding a language
`i18n.js`: `LANGS`, `NAMES[xx]`, `SOUNDS[xx]`, `NUM[xx]`, letters, `WORDS[xx]`, `WORD_LIST[xx]`, `STAR[xx]`, a complete
`STR[xx]` (identical key set — tested), `CHILD_FALLBACK[xx]`; `voice.js`: `LANG_TAG`, `PREFERRED`. Run the unit test.
