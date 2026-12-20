# Suri's Candy Cards — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §1 / §5. Tests: `node tests/unit/i18n_voice.test.js` (≈ 56 800 checks:
every key in both languages with identical `{params}`, names + accepted spoken forms for every animal / home / thing /
colour / shape / number / letter, **no space / Popo word** in any raw or rendered line (EN Popo, pod, planet, space,
rocket, station, astronaut, satellite, comet, moon bunny, zero-g, elephant, porthole, docking, Beep-boop · VI Popo / Pô Pô,
tàu, tàu sao, hành tinh, vũ trụ, tên lửa, phi hành gia, vệ tinh, sao chổi, thỏ mặt trăng, trạm, voi, Bíp-bíp; whole words, so
"ngôi sao" = star is fine), no dino-game word (Bao, stone / đá / hòn, dino, dig / đào, valley …), no jungle / food / city
leftovers, no negative words, ≤ 12 words per line, exact lines per topic, real rounds and Talk questions from `content.js`,
the "Ki Ki" rule, the EN/VI matcher, the voice queue with a fake `speechSynthesis`, the recognizer, input (touch point
passed unchanged) and the parent gate). The engine (queue, iOS fixes, matcher, kid-proofing) is the proven one from the
earlier games; the wording is new.

## 0. Wording principles
- **Suri** is a little candy-maker penguin girl (mint apron, cream bow) who runs the sweet shop of Candy Village. The bubble
  says **"Suri"** in both languages (EN logo "Suri's" / "Candy Cards", VI "Cánh Cụt Suri" / "Lật Thẻ Kẹo"; vi lines say
  "cánh cụt Suri" when introducing her). EN voices (Samantha) read "Suri" as "KEE-kee" — fine.
  **vi-VN TTS**: Linh / Google Tiếng Việt see "Suri" as one foreign word (a clipped single syllable, English stress, or
  spelled "K-I-K-I"). "ki" is a real Vietnamese syllable (level tone, as in "ki lô"), so `Voice.spoken()` sends **"Ki Ki"**
  — two even level-tone syllables, the same "KEE-kee". Display text, `Voice.log` and `onStart` keep "Suri". Whole word
  only; the EN possessive "Suri's" never occurs in a vi line.
- **Card vocabulary**: card / flip / flip back / pair / look again / candy shop / Candy Village / shelf — vi **thẻ (thẻ kẹo)
  / lật / lật lại, úp lại / một đôi (cặp for letters) / xem lại / cửa hàng kẹo / Làng Kẹo / kệ**. Places: one shop per
  season — **spring** candy-floss trees in bloom, **summer** ice-cream street, **autumn** caramel apples and falling leaves,
  **winter** peppermint snow (VI mùa xuân / hè / thu / đông). Count cards show dots: **dots** / **chấm tròn** (mic also
  takes "spots", "gems", "chấm", "hạt", "viên").
- **Candy-penguin flavour in moderation**: "Sweet!", "Yummy!" (praise, cheer), "Ngọt ngào quá!", one "Kẹo mút ngon quá!".
  Never so much that the learning line (the picture's name) gets lost.
- **Short, concrete, never negative**: ≤ 12 words (match ≤ 14, VI mismatch ≤ 18 syllables). Banned: no / not / wrong / bad /
  fail / mistake / oops · sai / dở / tệ / hỏng / không đúng / chưa đúng / trật. (The mismatch wobble is never called
  "no-no" in speech.)
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers (con chó,
  quả bóng bay, ngôi sao, chú chim xanh, chú cừu, cây kẹo mút); "Chú chim …" when an animal is the subject of a home line.
  Variants: 5–8 with a `{child}` and a no-name form; prompts 3; critters / weather 2.
- TTS tweaks (`I18N.speech`): "Tweet-tweet" → "Tweet tweet", "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "Brrr" → "Brr",
  "—" → comma pause, letter names, + − =.

## 1. Names and accepted spoken forms (topic `homes`, unchanged)
Animals: dog con chó (cún) · cat con mèo · bird con chim · fish con cá · bee con ong · rabbit **bunny** / con thỏ ·
duck con vịt · hen con gà (chicken) · spider con nhện.
Homes: kennel nhà chó · basket cái giỏ · nest tổ chim · bowl **fish bowl** / bể cá · hive **beehive** / tổ ong · hutch
chuồng thỏ · pond cái ao · coop **hen house** / chuồng gà · web mạng nhện. Bare "tổ" / "chuồng" / "nhà" are not accepted
(ambiguous). Every form also without diacritics. Things stay butterfly, balloon, flower, kite, cup, boot.
Home lines use derived params `{friend}` (animal without classifier) and `{where}` (en "in a nest", "on a web"; vi
"trong tổ", "trong tổ ong", "dưới ao", "trên mạng nhện"). A home card never names its animal. Initial words: en dog D,
cat C, bird B, fish F, bee B, rabbit R, duck D, hen H, spider S; vi mèo M, cá C, ong O, vịt V, gà G.

## 2. Event → line table (main.js)
| event | line (EN / VI) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "Spring in Candy Village — the candy-floss trees are blooming!" / "Mùa xuân ở Làng Kẹo — cây kẹo bông nở hoa!"; 1 "Summer! Ice cream for everyone!" / "Mùa hè! Kem cho mọi người!"; 2 "Autumn — caramel apples and falling leaves!" / "Mùa thu — táo caramen và lá rơi!"; 3 "Winter! Peppermint snow!" / "Mùa đông! Tuyết kẹo bạc hà!" (+ a "Hello, spring!" / "Chào mùa xuân!" variant each) | chapter interrupts; weather only if quiet |
| **`deal`** (NEW, first `deal` event of a chapter's FIRST round only) | `deal[]` "Here come the cards!" / "Suri chia thẻ nè!", "Swish, swish! Here come the cards!" / "Vút vút! Suri chia thẻ kẹo nè!", "Fresh candy cards for you, {child}!" / "Thẻ kẹo mới cho bé {child} nè!" | once per chapter, only when quiet (never over the chapter title or the prompt); the other rounds deal silently (just the "fwip" SFX) |
| `round` | `p.<topic>`: `p.any` "Find two cards that match!" / "Bé ơi, tìm hai thẻ giống nhau nhé!"; `p.homes` "Who lives where? Find each animal's home!" / "Ai sống ở đâu? Bé tìm nhà cho các bạn nhé!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now they flip back!" / "Thẻ lật lại rồi!" | only when quiet |
| `flip` | `sayFlip` "A red star!", "A nest!" / "Tổ chim!", "One, two, three dots!" | after the prompt; queues ≈ 2.6 s after a pair line |
| `match` | `sayMatch` "Two red stars — a pair!", "The bird lives in a nest!" / "Chú chim sống trong tổ!", "Three — one, two, three! A pair!" | interrupts, then protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A heart and a star. Let's look again!" / "… Mình xem lại nhé!"; "… Try two more cards!"; homes "A dog and a nest. Where does the dog live?" | after the prompt |
| `bloom` | no line (lollipop pops up + wrapped sweet SFX); `reward.bloom` "Look, a little lollipop pops up!" / "Nhìn kìa, cây kẹo mút nhỏ mọc lên!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing cards!" / "Nhìn nè! Hai thẻ này đang sáng." · "Tap a card to flip it!" / "Bé ơi, lật thẻ tiếp nào!" + prompt | queued; idle max 4 |
| `cheer` | "Every card is sparkling!" / "Thẻ nào cũng lấp lánh!", "Yummy, {child}! Every card is sparkling!" / "Giỏi quá, {child}! Thẻ nào cũng lấp lánh!", "Hooray! The whole candy shop is sparkling!" / "Hoan hô! Cả cửa hàng kẹo sáng rực rồi!" | queued after the last match |
| `backflip` | "A belly-flop somersault! Ta-da!" / "Lộn nhào nè! Ta-đa!", "Wheee! Suri flips over!" / "Vút! Suri lộn một vòng!" | only when quiet |
| `swing {phase:'leap'}` | `swing` "Whee! Off to the next shop!" / "Vèo! Tới cửa hàng mới nào!", "Whoosh! Up go the balloons!" / "Vù! Bóng bay kẹo bông bay lên nào!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `sayCritter(lang, type)`: `ptero_baby` (bluebird) "Tweet-tweet! A little bluebird!" / "Líu lo! Một chú chim xanh nhỏ xíu!"; `trike` (cotton-candy lamb) "Baa! A fluffy candy lamb!" / "Be be! Chú cừu kẹo bông xinh quá!"; `dragonfly` (lollipop butterfly) "Look! A lollipop butterfly!" / "Nhìn kìa! Bướm kẹo mút bay qua!" | queued after the prompt |
| `critter tap` | "Tweet-tweet! Bye bye, little bluebird!" / "Líu lo! Tạm biệt chim xanh nhé!"; "Boing! What a big happy hop!" / "Tưng! Cừu nhảy cao quá!"; "Whee! Look at it loop!" / "Ui! Bướm bay vòng lấp lánh!" | never a mistake |
| `talk` | `talk.intro` "Talk time! Suri has a question." / "Giờ trò chuyện! Suri hỏi bé nhé." + `talk.<topic>` ("Where does the {animal} live?" / "Con chim sống ở đâu nhỉ?") | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The bird lives in a nest! Good try!" / "Chú chim sống trong tổ đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | `session.done` "All of Candy Village is sparkling! {stars} stars!" / "Cả Làng Kẹo lấp lánh! {stars} ngôi sao!" | interrupts |

UI: `ui.title` "Suri's Candy Cards" / "Cánh Cụt Suri Lật Thẻ Kẹo", `ui.welcome` "Hi {child}! I am Suri. Let's find the
candy card pairs!" / "Chào bé {child}! Mình là cánh cụt Suri. Mình cùng tìm đôi thẻ kẹo nhé!", `ui.voice` "Suri's voice" /
"Giọng của Suri", `ui.listening` "Suri is listening…" / "Suri đang nghe…", `ui.tapBao` "Tap Suri to hear it again" /
"Chạm vào Suri để nghe lại nhé".

### 2.1 Keys (for the lead)
- **Added: `deal`** (array, 5 variants, one with `{child}`, no other params) in both languages. Wire it in main.js on the
  first `deal` world event of a chapter's first round: `if (firstRoundOfChapter && !dealSaid) { dealSaid = true;
  if (quiet()) speak(T('deal')); }` — never interrupt, never on later rounds.
- Nothing removed or renamed; every `{param}` unchanged. Internal ids keep their old names: `ui.tapBao`, critters
  `ptero_baby` (bluebird) / `trike` (cotton-candy lamb) / `dragonfly` (lollipop butterfly), `weather.0..3` = spring /
  summer / autumn / winter.
- Lead's own leftovers seen while checking (not my files): `ui.js` line 26 hard-codes `document.title = "Popo's Star Pods"`
  (use `T('ui.title')` or "Suri's Candy Cards"); `tests/e2e/functional.js` still expects a "Popo" / "Star Pods" logo.

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; round praise and hints
queue; deal / peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale
after 5 s; same card name not within 3 s; speech off at `speed > 1` (still logged in `SC.Voice.log`).

## 3. Voice engine (`SC.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng
Việt, Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9,
pitch 1.25** for a little penguin girl: 1.2 already reads as a young girl, 1.25 adds a smile; above ~1.3 iOS voices get
squeaky and synthetic; rate < 0.85 smears VI tones (Linh drags the hỏi/ngã contours). Interrupt = flush + cancel + speak
after 50–90 ms; watchdog for lines iOS never ends; Chrome keep-alive; hidden page → stop. Spoken text = `I18N.speech`
(letter names, + − =, "—" → comma, "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "Tweet-tweet" → "Tweet tweet") + vi
`Suri` → `Ki Ki`.

## 4. Speech recognition (Talk time, optional)
New recognizer per `listen()`, interim results, 5 alternatives, final match at once, interim after 450 ms, 7 s timeout;
`not-allowed` disables the mic for the session; `audioSession` = play-and-record while listening. Matcher: exact >
diacritic-free > number words > edit distance; `=word` forms only as the whole utterance; ties are ambiguous.

## 5. iOS / Safari findings (kept)
- First `speak()` needs a gesture: `unlock()` on the first touchend/click; refused lines re-spoken after unlock.
- Enhanced voices often missing from `getVoices()`; Samantha and Linh are built in; no VI voice → `ui.voiceMissing`.
- iOS ignores the system voice preference → `utterance.voice` always set by name.
- Recognition needs Siri/Dictation; not in Home-Screen web apps → `canListen()` false when standalone.
- Safari ducks WebAudio while speaking; iPadOS has a desktop UA (detect `MacIntel` + touch points).
- Back from background the synth can stay paused → cancel + resume on `visibilitychange`.
- No regex look-behind (SyntaxError on iOS < 16.4; tested).

## 6. Input (`SC.Input`)
`down(x, y, ev)` fires synchronously in `pointerdown`, so the card flips on touch-down. **Flip where you touch**
(DESIGN §1.1): `(x, y)` is the touch point exactly as `toLogical()` returned it — no snapping to the card centre, no
rounding (unit-tested with fractional and edge points) — and main.js passes it straight to `world.pointerDown(x, y)`,
which picks the flip axis and lifting edge from its offset to the card centre. One pointer (extra fingers ignored);
swallowed `pointerup` recovers; cancel on pointercancel / blur / hide; UI targets ignored; touch + mouse fallback. Taps on
Suri / critters are resolved by `world.pointerDown`. `kidProof()` blocks zoom / callout / selection; `holdButton()` = the
2 s parent gate.
