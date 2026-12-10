# Popo's Star Pods — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §1 / §5. Tests: `node tests/unit/i18n_voice.test.js` (≈ 55 800 checks:
every key in both languages with identical `{params}`, names + accepted spoken forms for every animal / home / thing /
colour / shape / number / letter, **no old-theme word** (Bao / Bảo, stone / đá / hòn, dino / khủng long, dig / đào,
valley / thung lũng, panda / gấu trúc, fern / dương xỉ, dragonfly / chuồn chuồn, pterosaur, triceratops / ba sừng, rock,
fossil) in any raw or rendered line, whole words only, plus no jungle / food / city leftovers, no negative words,
≤ 12 words per line, exact lines per topic, real rounds and Talk questions from `content.js`, the "Pô Pô" rule, the EN/VI
matcher, the voice queue with a fake `speechSynthesis`, the recognizer, input and the parent gate).
The engine (queue, iOS fixes, matcher, kid-proofing) is the proven one from Bao's / Lolo's / Gigi's games; the wording is new.

## 0. Wording principles
- **Popo** is a baby elephant astronaut visiting four little planets. The bubble says **"Popo"** in both languages
  (EN logo "Popo's" / "Star Pods", VI "Voi Popo" / "Tìm Đôi Tàu Sao"; vi lines say "voi Popo" when introducing him).
  EN voices (Samantha) read "Popo" as "POH-poh" — fine. "po" is not a Vietnamese syllable, so `Voice.spoken()` sends
  **"Pô Pô"** to the vi-VN voice (Linh / Google Tiếng Việt read it as two level-tone syllables, the same sound).
  Display text, `Voice.log` and `onStart` keep "Popo". "Bao nhiêu" (how many) is ordinary Vietnamese and stays.
- **Pod vocabulary**: pod / spin / open / pair / look again / space station / planet — vi **tàu sao (tàu) / quay /
  mở / một đôi (cặp for letters) / xem lại / trạm vũ trụ / hành tinh**. Planets: **Blossom / Sunny / Leafy / Snowy
  Planet** — **Hành tinh Hoa / Nắng / Lá / Tuyết**. Count pods show dots: **dots** / **chấm tròn** (mic also takes
  "spots", "gems", "chấm", "hạt", "viên").
- **Short, concrete, never negative**: ≤ 12 words (match ≤ 14, VI mismatch ≤ 18 syllables). Banned: no / not / wrong /
  bad / fail / mistake / oops · sai / dở / tệ / hỏng / không đúng / chưa đúng / trật. (So the mismatch wobble is never
  called "no-no" in speech.)
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers (con chó,
  quả bóng bay, ngôi sao); "Chú chim …" when an animal is the subject of a home line. Variants: 5–8 with a `{child}` and a
  no-name form; prompts 3; critters / weather 2.
- TTS tweaks (`I18N.speech`): "Beep-boop" → "Beep boop", "Bíp-bíp" → "Bíp bíp", "Ta-da"/"Ta-đa" → "Ta da"/"Ta đa",
  "Brrr" → "Brr".

## 1. Names and accepted spoken forms (topic `homes`, unchanged from Bao's game)
Animals: dog con chó (cún) · cat con mèo · bird con chim · fish con cá · bee con ong · rabbit **bunny** / con thỏ ·
duck con vịt · hen con gà (chicken) · spider con nhện.
Homes: kennel nhà chó · basket cái giỏ · nest tổ chim · bowl **fish bowl** / bể cá · hive **beehive** / tổ ong · hutch
chuồng thỏ · pond cái ao · coop **hen house** / chuồng gà · web mạng nhện. Bare "tổ" / "chuồng" / "nhà" are not accepted
(ambiguous). Every form also without diacritics. Things stay butterfly, balloon, flower, kite, cup, boot.
Home lines use derived params `{friend}` (animal without classifier) and `{where}` (en "in a nest", "on a web"; vi
"trong tổ", "trong tổ ong", "dưới ao", "trên mạng nhện"). A home pod never names its animal. Initial words: en dog D,
cat C, bird B, fish F, bee B, rabbit R, duck D, hen H, spider S; vi mèo M, cá C, ong O, vịt V, gà G.

## 2. Event → line table (main.js)
| event | line (EN / VI) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "The Blossom Planet — pink petals everywhere!" / "Hành tinh Hoa — cánh hoa hồng bay khắp nơi!"; 1 "The Sunny Planet! So bright!" / "Hành tinh Nắng! Sáng quá!"; 2 "The Leafy Planet — orange leaves!" / "Hành tinh Lá — lá cam bay bay!"; 3 "The Snowy Planet! Brrr, snow!" / "Hành tinh Tuyết! Lạnh quá, tuyết rơi!" (+ a "Hello, … Planet!" / "Chào Hành tinh …!" variant each) | chapter interrupts; weather only if quiet |
| `round` | `p.<topic>`: `p.any` "Find two pods that match!" / "Bé ơi, tìm hai tàu sao giống nhau nhé!"; `p.homes` "Who lives where? Find each animal's home!" / "Ai sống ở đâu? Bé tìm nhà cho các bạn nhé!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now they spin back!" / "Tàu quay lại rồi!" | only when quiet |
| `flip` | `sayFlip` "A red star!", "A nest!" / "Tổ chim!", "One, two, three dots!" | after the prompt; queues ≈ 2.6 s after a pair line |
| `match` | `sayMatch` "Two red stars — a pair!", "The bird lives in a nest!" / "Chú chim sống trong tổ!", "Three — one, two, three! A pair!" | interrupts, then protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A star and a ball. Let's look again!" / "… Mình xem lại nhé!"; "… Try two more pods!"; homes "A dog and a nest. Where does the dog live?" | after the prompt |
| `bloom` | no line (star sprout + shooting sparkle SFX); `reward.bloom` "Look, a little star sprouts!" / "Nhìn kìa, ngôi sao nhỏ mọc lên!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing pods!" / "Nhìn nè! Hai tàu sao này đang sáng." · "Tap a pod to open it!" / "Bé ơi, mở tàu sao tiếp nào!" + prompt | queued; idle max 4 |
| `cheer` | "Every pod is shining!" / "Tàu nào cũng sáng lấp lánh!", "Wow, {child}! Every pod is shining!" / "Giỏi quá, {child}! Tàu nào cũng sáng lấp lánh!", "Hooray! The whole space station is shining!" / "… Cả trạm vũ trụ sáng rực rồi!" | queued after the last match |
| `backflip` | "A somersault! Ta-da!" / "Lộn nhào nè! Ta-đa!", "Wheee! Popo flips in space!" / "Vút! Popo lộn một vòng!" (zero-g somersault) | only when quiet |
| `swing {phase:'leap'}` | `swing` "Whee! Off to the next planet!" / "Vèo! Bay tới hành tinh mới nào!", "Whoosh! Across space we go!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `sayCritter(lang, type)`: `ptero_baby` (satellite) "Beep-boop! A little satellite!" / "Bíp-bíp! Một vệ tinh nhỏ xíu!"; `trike` (moon bunny) "Look! A moon bunny is hopping by!" / "Nhìn kìa! Bạn thỏ mặt trăng nhảy qua nè!"; `dragonfly` (comet) "Look! A shiny comet is flying by!" / "Nhìn kìa! Sao chổi lấp lánh bay qua!" | queued after the prompt |
| `critter tap` | "Beep-boop! Bye bye, little satellite!" / "Bíp-bíp! Tạm biệt vệ tinh nhỏ nhé!"; "Boing! What a big floaty hop!" / "Tưng! Thỏ nhảy cao quá!"; "Whee! Look at it loop!" / "Ui! Sao chổi bay vòng lấp lánh!" | never a mistake |
| `talk` | `talk.intro` "Talk time! Popo has a question." / "Giờ trò chuyện! Popo hỏi bé nhé." + `talk.<topic>` ("Where does the {animal} live?" / "Con chim sống ở đâu nhỉ?") | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The bird lives in a nest! Good try!" / "Chú chim sống trong tổ đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | `session.done` "All the planets are sparkling! {stars} stars!" / "Cả bốn hành tinh lấp lánh! {stars} ngôi sao!" | interrupts |

UI: `ui.title` "Popo's Star Pods" / "Voi Popo Tìm Đôi Tàu Sao", `ui.welcome` "Hi {child}! I am Popo. Let's find the space
pod pairs!" / "Chào bé {child}! Mình là voi Popo. Mình cùng tìm đôi tàu sao nhé!", `ui.voice` "Popo's voice" /
"Giọng của Popo", `ui.listening` "Popo is listening…" / "Popo đang nghe…", `ui.tapBao` "Tap Popo to hear it again".

### 2.1 Keys (for the lead)
No key was added, removed or renamed versus Bao's game, and every `{param}` is unchanged; only the wording changed.
Internal ids keep their old names: `ui.tapBao`, critters `ptero_baby` (satellite) / `trike` (moon bunny) /
`dragonfly` (comet), `weather.0..3` = Blossom / Sunny / Leafy / Snowy Planet.

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; round praise and hints
queue; peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale after
5 s; same pod name not within 3 s; speech off at `speed > 1` (still logged in `SP.Voice.log`).

## 3. Voice engine (`SP.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng
Việt, Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9,
pitch 1.25** (above ~1.3 iOS gets squeaky; < 0.85 smears VI tones). Interrupt = flush + cancel + speak after 50–90 ms;
watchdog for lines iOS never ends; Chrome keep-alive; hidden page → stop. Spoken text = `I18N.speech` (letter names,
+ − =, "—" → comma, "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "Beep-boop" / "Bíp-bíp" → two words) + vi `Popo` → `Pô Pô`.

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

## 6. Input (`SP.Input`, unchanged)
`down(x, y, ev)` fires synchronously in `pointerdown` (the pod twirls on touch-down); one pointer; swallowed `pointerup`
recovers; cancel on pointercancel / blur / hide; UI targets ignored; touch + mouse fallback. Taps on Popo / critters are
resolved by `world.pointerDown`. `kidProof()` blocks zoom / callout / selection; `holdButton()` = the 2 s parent gate.
Nothing depended on the card art, so no change was needed for pods (only the header comment was renamed).
