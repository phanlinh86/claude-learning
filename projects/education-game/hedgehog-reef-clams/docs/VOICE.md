# Suri's Clam Pairs — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §5 (content names) / §7 (text and voice keys) and the forbidden-words
list at its top. Tests: `node tests/unit/i18n_voice.test.js` (≈ 69 900 checks): every key in both languages with identical
`{params}`; names + accepted spoken forms (with and without diacritics) for every sea friend / sea home / colour thing /
colour / shape / number / letter, and for the older land animals / homes / things still used by the letter topics; the
**forbidden-word scan** over every raw and rendered line (EN Kiki, card, candy, sweet, lollipop, cookie, shop, balloon,
penguin, Popo, pod, planet, space, rocket, station, stone, dino, valley, yummy, season · VI Kiki / Ki Ki, thẻ, kẹo, ngọt,
cửa hàng, bóng bay, cánh cụt, Pô Pô, tàu, hành tinh, vũ trụ, tên lửa, trạm, hòn đá, khủng long, thung lũng, Làng Kẹo,
mùa xuân/hè/thu/đông; whole words, so "ngôi sao" = star and "hang đá" = rock cave are fine), plus a source scan (no
"penguin" / "cánh cụt" / "Kiki" / "candy" anywhere in the three files); older-fork leftovers (space, dino, jungle); no
negative words; ≤ 12 words per line; exact REQUIREMENT / DESIGN lines; real rounds and Talk questions from `content.js`
(incl. `SC.SEA`, `SC.SEA_HOMES`, `SC.THINGS` when present); the "Su Ri" rule; the EN/VI matcher; the voice queue with a
fake `speechSynthesis`; the recognizer; input (touch point passed unchanged) and the parent gate. The engine (queue, iOS
fixes, matcher, kid-proofing) is the proven one from the earlier games; the wording is new.

## 0. Wording principles
- **Suri** is a little hedgehog girl in a round glass **bubble diving helmet** who dives to the coral reef. The bubble
  says **"Suri"** in both languages (EN logo "Suri's" / "Clam Pairs", VI "Nhím Suri" / "Tìm Đôi Vỏ Sò"; vi lines say
  "nhím Suri" when introducing her). EN voices (Samantha) read "Suri" as "SOO-ree" — fine.
- **vi-VN TTS name**: Linh / Google Tiếng Việt see "Suri" as one foreign word (English stress, a clipped "Sủi"-like
  syllable, or spelled "S-U-R-I"). "su" (su hào, su su) and "ri" are both real level-tone Vietnamese syllables, so
  `Voice.spoken()` sends **"Su Ri"** — two even syllables, the same "SOO-ree", the way Vietnamese children's books write
  foreign names. Display text, `Voice.log` and `onStart` keep "Suri". Whole word only ("Suris" / "Surii" untouched); the
  EN possessive "Suri's" never occurs in a vi line.
- **Clam vocabulary**: clam / open / close (clack shut) / pair / look again / reef / coral reef — vi **vỏ sò / mở / khép lại
  (cạch!) / một đôi (cặp for letters) / xem lại / rạn san hô**. The manta ray = **cá đuối**; pearl = **ngọc trai**; sea
  anemone = **hải quỳ**; bubbles = **bong bóng (nước)**. Count clams show dots: **dots** / **chấm tròn** (mic also takes
  "spots", "gems", "chấm", "hạt", "viên").
- **Times of day, one reef per chapter**: 0 **morning** / buổi sáng, 1 **noon** / buổi trưa, 2 **sunset** / hoàng hôn,
  3 **starry night** / ban đêm. Every `weather.N` variant names its time of day.
- **Short, concrete, never negative**: ≤ 12 words (match ≤ 14, VI mismatch ≤ 18 syllables). Banned: no / not / wrong / bad /
  fail / mistake / oops · sai / dở / tệ / hỏng / không đúng / chưa đúng / trật. (The mismatch shiver is never called
  "no-no" in speech.)
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers (con bạch
  tuộc, con cua, con cá, con cá ngựa, con sao biển, con rùa, quả bóng, cái xô). Home lines start with the bare animal,
  capitalised ("Bạch tuộc sống trong hang đá!"), as in the REQUIREMENT. Variants: 5–8 with a `{child}` and a no-name form;
  prompts 3; critters / weather 2.
- TTS tweaks (`I18N.speech`): "Click-clack" → "Click clack", "Loop-de-loop" → "Loop de loop", "Tweet-tweet" → "Tweet
  tweet", "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "—" → comma pause, letter names, + − =.

## 1. Names and accepted spoken forms
**This game (DESIGN §5)** — topics animals / size / homes use the sea friends, topic colours the sea things.

| value | EN name | VI name | some extra accepted forms (all also without diacritics) |
|---|---|---|---|
| octopus | octopus | con bạch tuộc | octopi, octo · bạch tuộc, bạch tuột |
| crab | crab | con cua | hermit crab · cua, cua biển, ốc mượn hồn |
| fish | fish | con cá | goldfish, fishy · cá, cá con |
| seahorse | seahorse | con cá ngựa | sea horse · cá ngựa, ngựa biển |
| starfish | starfish | con sao biển | star fish, sea star · sao biển, ngôi sao biển |
| turtle | turtle | con rùa | sea turtle, tortoise · rùa, rùa biển |
| home cave | rock cave ("a rock cave") | hang đá | cave, hole · hang, hang động |
| home shell | shell ("a shell") | vỏ ốc | spiral shell, seashell · ốc |
| home coral | coral ("the coral") | rạn san hô | coral reef, reef · san hô |
| home seagrass | seagrass ("the seagrass") | cỏ biển | sea grass, seaweed, kelp · cỏ, rong biển |
| home rockpool | rock pool ("a rock pool") | vũng đá | tide pool, pool, puddle · vũng nước, vũng |
| home beach | sandy beach ("the sandy beach") | bãi cát | beach, sand, nest, eggs · cát, bãi biển, trứng rùa |
| thing fish / shell / starfish | fish / shell / starfish | con cá / vỏ sò / sao biển | little fish · seashell, scallop · sea star |
| thing boat / ball / bucket | boat / ball / bucket | thuyền buồm / quả bóng / cái xô | sailboat, ship · beach ball · pail · thuyền · bóng, banh · xô |

Bare "đá" is not accepted (it fits hang đá and vũng đá). The thing "shell" is **vỏ sò** (scallop), the crab's home is
**vỏ ốc** (spiral shell). `I18N.HOME_OF.fish` is now `coral` (the sea home wins); `ANIMAL_OF_HOME.bowl` is still `fish`.
Home lines use derived params `{friend}` (animal without classifier: "octopus" / "bạch tuộc", turtle vi "rùa biển") and
`{where}` (en "in a rock cave", "in the coral", "on the sandy beach"; vi "trong hang đá", "quanh rạn san hô", "trên bãi
cát"). The turtle uses `match.homeEggs` / `talk.wrong.homeEggs`: "The turtle lays her eggs on the sandy beach!" / "Rùa
biển đẻ trứng trên bãi cát!". A home clam never names its animal. EN home phrases carry the DESIGN articles ("The coral!",
"A rock pool!", "The coral and the sandy beach. Let's look again!").

**Kept for the letter topics / older data** (unchanged): animals dog, cat, bird, fish, bee, rabbit (bunny), duck, hen,
spider; homes kennel, basket, nest, bowl, hive, hutch, pond, coop, web; things butterfly, balloon, flower, kite, cup, boot
(content no longer uses these things; "balloon" stays nameable only for old data and is excluded from the forbidden scan
of content names). Initial words: en dog D, cat C, bird B, fish F, bee B, rabbit R, duck D, hen H, spider S; vi mèo M, cá
C, ong O, vịt V, gà G.

Exports: `I18N.SEA`, `SEA_HOMES`, `SEA_THINGS` (this game), `LAND_ANIMALS`, `LAND_HOME_OF` (letter topics),
`ANIMALS` / `HOMES` / `THINGS` (every nameable value, land + sea), `HOME_OF`, `ANIMAL_OF_HOME`.

## 2. Event → line table (main.js)
| event | line (EN / VI) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "Good morning, coral reef!" / "Chào buổi sáng, rạn san hô!"; 1 "Noon — the sun is dancing on the sand!" / "Buổi trưa — nắng nhảy múa trên cát!"; 2 "Sunset — the sea is turning pink!" / "Hoàng hôn — biển hồng rực!"; 3 "Night time — the sea is twinkling!" / "Ban đêm — biển lấp lánh ánh sao!" (+ one more variant each) | chapter interrupts; weather only if quiet |
| `deal` (first `deal` event of a chapter's FIRST round only) | `deal[]` "Here come the clams!" / "Vỏ sò chìm xuống rồi kìa!", "Look up! The clams are sinking down!" / "Bé nhìn lên nè! Vỏ sò đang chìm xuống!", "New clams for you, {child}!" / "Vỏ sò mới cho bé {child} nè!" | once per chapter, only when quiet; other rounds sink silently (just the "thup" SFX) |
| `round` | `p.<topic>`: `p.any` "Find two clams that match!" / "Bé ơi, tìm hai vỏ sò giống nhau nhé!"; `p.homes` "Who lives where? Find each sea friend's home!" / "Ai sống ở đâu? Bé tìm nhà cho các bạn nhé!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now they close!" / "Vỏ sò khép lại rồi!" | only when quiet |
| `flip` (a clam opens) | `sayFlip` "A red fish!" / "Con cá màu đỏ!", "An octopus!", "A rock cave!" / "Hang đá!", "One, two, three dots!" | after the prompt; queues ≈ 2.6 s after a pair line |
| `match` | `sayMatch` "Two red fish — a pair!" / "Hai con cá màu đỏ — một đôi!", "The octopus lives in a rock cave!" / "Bạch tuộc sống trong hang đá!", turtle "The turtle lays her eggs on the sandy beach!", "Three — one, two, three! A pair!" | interrupts, then protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A fish and a starfish. Let's look again!" / "… Mình xem lại nhé!"; "… Try two more clams!"; homes "A crab and a rock cave. Where does the crab live?" | after the prompt |
| `bloom` | no line (anemone sprouts + pearl bubble SFX); `reward.bloom` "Look, a little sea anemone!" / "Nhìn kìa, hải quỳ nhỏ mọc lên!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing clams!" / "Nhìn nè! Hai vỏ sò này đang sáng." · "Tap a clam to open it!" / "Bé ơi, mở vỏ sò tiếp nào!" + prompt | queued; idle max 4 |
| `cheer` | "Every clam is shining!" / "Vỏ sò nào cũng lấp lánh!", "Hooray, {child}! Every clam is shining!" / "Giỏi quá, {child}! Vỏ sò nào cũng lấp lánh!", "Hooray! The whole reef is shining!" / "Hoan hô! Cả rạn san hô sáng rực rồi!" | queued after the last match |
| `backflip` | "A somersault in the water! Ta-da!" / "Lộn nhào dưới nước nè! Ta-đa!", "Wheee! Suri flips over!" / "Vút! Suri lộn một vòng!" | only when quiet |
| `swing {phase:'leap'}` | `swing` "Whee! The manta ray is taking us to the next reef!" / "Vèo! Cá đuối chở mình tới rạn san hô mới nào!", "Whoosh! Here comes the manta ray!" / "Vù! Bạn cá đuối tới rồi!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `sayCritter(lang, type)`: `ptero_baby` (puffer fish) "Puff! A little puffer fish!" / "Phồng! Một chú cá nóc nhỏ xíu!"; `trike` (hermit crab) "Click-clack! A little hermit crab!" / "Lạch cạch! Một chú ốc mượn hồn nhỏ!"; `dragonfly` (seahorse) "Look! A little seahorse!" / "Nhìn kìa! Một chú cá ngựa nhỏ!" | queued after the prompt |
| `critter tap` | "Puff! It puffed up round! Hee hee!" / "Phồng! Cá nóc phồng tròn vo! Hi hi!"; "Peekaboo! In and out of its shell!" / "Ú òa! Chui vào rồi lại ló ra!"; "Whee! Look at it loop!" / "Ui! Cá ngựa lộn vòng nè!" | never a mistake |
| `talk` | `talk.intro` "Talk time! Suri has a question." / "Giờ trò chuyện! Suri hỏi bé nhé." + `talk.<topic>` ("What colour is this fish?", "How many dots?", "Where does the octopus live?" / "Con bạch tuộc sống ở đâu nhỉ?") | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The octopus lives in a rock cave! Good try!" / "Bạch tuộc sống trong hang đá đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | `session.done` "The whole coral reef is shining! {stars} stars!" / "Cả rạn san hô lấp lánh! {stars} ngôi sao!" | interrupts |

UI: `ui.title` "Suri's Clam Pairs" / "Nhím Suri Tìm Đôi Vỏ Sò", `ui.subtitle` "Dive with Suri, open the clams and find the
pairs!" / "Cùng nhím Suri lặn biển, mở vỏ sò, tìm đôi giống nhau nhé!", `ui.welcome` "Hi {child}! I am Suri. Let's find
the clam pairs!" / "Chào bé {child}! Mình là nhím Suri. Mình cùng tìm đôi vỏ sò nhé!", `ui.voice` "Suri's voice" / "Giọng
của Suri", `ui.listening` "Suri is listening…" / "Suri đang nghe…", `ui.tapBao` "Tap Suri to hear it again" / "Chạm vào
Suri để nghe lại nhé". Topics: `topic.animals` "Sea Friends" / "Bạn dưới biển", `topic.homes` "Sea Friends' Homes" /
"Nhà của các bạn dưới biển".

### 2.1 Keys (for the lead)
- **Added**: `match.homeEggs`, `talk.wrong.homeEggs` (params `{friend}`, `{where}`; fall back to `match.home` /
  `talk.wrong.home`) — chosen inside `sayMatch` / `talkWrong` for the beach, nothing to wire.
- Nothing removed or renamed; every `{param}` unchanged. Every user-visible line rewritten for the reef. Internal ids keep
  their old names: `ui.tapBao`, critters `ptero_baby` (puffer fish) / `trike` (hermit crab) / `dragonfly` (seahorse),
  `weather.0..3` = morning / noon / sunset / night, `backflip` = Suri's somersault, `swing` / `walk` = the manta ray tow.

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; round praise and hints
queue; deal / peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale
after 5 s; same clam name not within 3 s; speech off at `speed > 1` (still logged in `SC.Voice.log`).

## 3. Voice engine (`SC.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng
Việt, Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9,
pitch 1.25** for a little hedgehog girl: 1.2 already reads as a young girl, 1.25 adds a smile; above ~1.3 iOS voices get
squeaky and synthetic; rate < 0.85 smears VI tones (Linh drags the hỏi/ngã contours). Interrupt = flush + cancel + speak
after 50–90 ms; watchdog for lines iOS never ends; Chrome keep-alive; hidden page → stop. Spoken text = `I18N.speech`
(letter names, + − =, "—" → comma, "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "Click-clack" → "Click clack") + vi
`Suri` → `Su Ri`.

## 4. Speech recognition (Talk time, optional)
New recognizer per `listen()`, interim results, 5 alternatives, final match at once, interim after 450 ms, 7 s timeout;
`not-allowed` disables the mic for the session; `audioSession` = play-and-record while listening. Matcher: exact >
diacritic-free > number words > edit distance; `=word` forms only as the whole utterance; ties are ambiguous; the longest
matching form wins ("cá ngựa" → seahorse, not fish; "bóng bay" stays a balloon, "bóng" is the ball).

## 5. iOS / Safari findings (kept)
- First `speak()` needs a gesture: `unlock()` on the first touchend/click; refused lines re-spoken after unlock.
- Enhanced voices often missing from `getVoices()`; Samantha and Linh are built in; no VI voice → `ui.voiceMissing`.
- iOS ignores the system voice preference → `utterance.voice` always set by name.
- Recognition needs Siri/Dictation; not in Home-Screen web apps → `canListen()` false when standalone.
- Safari ducks WebAudio while speaking; iPadOS has a desktop UA (detect `MacIntel` + touch points).
- Back from background the synth can stay paused → cancel + resume on `visibilitychange`.
- No regex look-behind (SyntaxError on iOS < 16.4; tested).

## 6. Input (`SC.Input`)
`down(x, y, ev)` fires synchronously in `pointerdown`, so the clam starts opening on touch-down. **Tap to open** (DESIGN
§1.1): every clam opens the same way on its hinge, so where the finger lands inside the clam no longer matters, but `(x, y)`
is still the touch point exactly as `toLogical()` returned it — no snapping, no rounding (unit-tested with fractional and
edge points) — and main.js passes it straight to `world.pointerDown(x, y)`, which hit-tests the clam boxes (+ 10 px), Suri
and the critters. One pointer (extra fingers ignored); swallowed `pointerup` recovers; cancel on pointercancel / blur /
hide; UI targets ignored; touch + mouse fallback. `kidProof()` blocks zoom / callout / selection; `holdButton()` = the 2 s
parent gate. Code unchanged from the earlier memory game apart from the header comment.
