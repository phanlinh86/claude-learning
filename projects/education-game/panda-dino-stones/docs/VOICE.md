# Bao's Dino Stones — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §1 / §5. Tests: `node tests/unit/i18n_voice.test.js` (≈ 55 000 checks:
every key in both languages with identical `{params}`, names + accepted spoken forms for every animal / home / thing /
colour / shape / number / letter, no jungle / monkey / food (or city) leftovers in lines or source, no negative words,
≤ 12 words per line, exact lines per topic, real rounds and Talk questions from `content.js`, the "Bảo" rule, the EN/VI
matcher, the voice queue with a fake `speechSynthesis`, the recognizer, input and the parent gate).
The engine (queue, iOS fixes, matcher, kid-proofing) is the proven one from Lolo's / Gigi's games; the wording is new.

## 0. Wording principles
- **Bao** is a little panda explorer on a dinosaur dig. EN **"Bao"** (Samantha says "bow", like "cow" — right);
  VI **"Bảo"** everywhere ("gấu trúc Bảo", "Bảo gợi ý nè"). Linh reads "Bảo" correctly, so no respelling;
  `Voice.spoken()` only turns a stray ASCII `Bao` in a Vietnamese line into "Bảo" (never "Bao nhiêu"). Display text untouched.
- **Stone vocabulary**: stone / turn over / pair / look again / dig site / Dino Valley — vi **hòn đá / lật / một đôi
  (cặp for letters) / xem lại / chỗ đào / Thung Lũng Khủng Long**. Count stones show dots: **dots** / **chấm tròn**
  (mic also takes "spots", "gems", "chấm", "hạt", "viên").
- **Short, concrete, never negative**: ≤ 12 words (match ≤ 14, VI mismatch ≤ 18 syllables). Banned: no / not / wrong /
  bad / fail / mistake / oops · sai / dở / tệ / hỏng / không đúng / chưa đúng / trật.
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers (con chó,
  quả bóng bay, hòn đá); "Chú chim …" when an animal is the subject of a home line. Variants: 5–8 with a `{child}` and a
  no-name form; prompts 3; critters / weather 2.
- "pterosaur" → TTS gets "terosaur" (silent p, `I18N.speech`).

## 1. Names and accepted spoken forms (topic `homes`, ported from Gigi)
Animals (Gigi's list, also used by `size` / `animals` / `initial`): dog con chó (cún) · cat con mèo · bird con chim ·
fish con cá · bee con ong · rabbit **bunny** / con thỏ · duck con vịt · hen con gà (chicken) · spider con nhện.
Homes: kennel nhà chó · basket cái giỏ · nest tổ chim · bowl **fish bowl** / bể cá · hive **beehive** / tổ ong · hutch
chuồng thỏ · pond cái ao · coop **hen house** / chuồng gà · web mạng nhện. Bare "tổ" / "chuồng" / "nhà" are not accepted
(ambiguous). Every form also without diacritics. Things stay butterfly, balloon, flower, kite, cup, boot.
Home lines use derived params `{friend}` (animal without classifier: "chim", en "bird"/"bunny") and `{where}` (en "in a
nest", "on a web"; vi "trong tổ", "trong tổ ong", "dưới ao", "trên mạng nhện"), filled from `{animal}` / `{home}`.
A home stone never names its animal. Initial words: en dog D, cat C, bird B, fish F, bee B, rabbit R, duck D, hen H,
spider S; vi mèo M, cá C, ong O, vịt V, gà G (ch / th / nh words skipped).

## 2. Event → line table (main.js)
| event | line (EN / VI) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "Spring in Dino Valley — the flowers are out!" / "Mùa xuân ở Thung Lũng Khủng Long — hoa nở rồi!"; 1 "Summer! The sun is hot." / "Mùa hè! Nắng thật là nóng."; 2 "Autumn — the leaves are golden!" / "Mùa thu — lá vàng rơi!"; 3 "Winter! Snow is falling." / "Mùa đông! Tuyết rơi rồi." | chapter interrupts; weather only if quiet |
| `round` | `p.<topic>`: `p.any` "Find two stones that match!" / "Bé ơi, tìm hai hòn đá giống nhau nhé!"; `p.homes` "Who lives where? Find each animal's home!" / "Ai sống ở đâu? Bé tìm nhà cho các bạn nhé!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now they turn back!" / "Đá lật lại rồi!" | only when quiet |
| `flip` | `sayFlip` "A red star!", "A nest!" / "Tổ chim!", "One, two, three dots!" | after the prompt; queues ≈ 2.6 s after a pair line |
| `match` | `sayMatch` "Two red stars — a pair!", "The bird lives in a nest!" / "Chú chim sống trong tổ!", "Three — one, two, three! A pair!" | interrupts, then protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A star and a ball. Let's look again!" / "… Mình xem lại nhé!"; homes "A dog and a nest. Where does the dog live?" | after the prompt |
| `bloom` | no line (fern + dragonfly SFX); `reward.bloom` "Look, a fern uncurls!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing stones!" · "Tap a stone to turn it over!" + prompt | queued; idle max 4 |
| `cheer` | "Every stone is sparkling!" / "Hòn đá nào cũng lấp lánh!", "Wow, {child}! Every stone is sparkling!" / "Giỏi quá, {child}! Hòn đá nào cũng lấp lánh!" | queued after the last match |
| `backflip` | "A somersault! Ta-da!" / "Lộn nhào nè! Ta-đa!" (panda somersault) | only when quiet |
| `swing {phase:'leap'}` | `swing` "Wheee! To the next dig!" / "Vèo! Đến chỗ đào mới nào!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `sayCritter(lang, type)`: `ptero_baby` "Squawk! A baby pterosaur came to say hi!" / "… khủng long bay …"; `trike` "Look! A baby triceratops is trotting by!" / "… khủng long ba sừng …"; `dragonfly` "Look! A shiny dragonfly is flying by!" / "… chuồn chuồn …" | queued after the prompt |
| `critter tap` | "Squawk! Bye bye, little pterosaur!", "Squeak! What a happy hop!", "Whee! Look at it loop!" | never a mistake |
| `talk` | `talk.intro` + `talk.<topic>`: `talk.homes` "Where does the {animal} live?" / "Con chim sống ở đâu nhỉ?" (no animal → `talk.homesAny`) | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The bird lives in a nest! Good try!" / "Chú chim sống trong tổ đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | `session.done` "All of Dino Valley is sparkling! {stars} stars!" | interrupts |

### 2.1 Renamed keys (for the lead)
- Topic `food` → **`homes`**: `topic.homes`, `p.homes`, `talk.homes`, `talk.homesAny`, `flip.home`, `match.home`
  ({friend},{where}), `mismatch.home` ({A},{B},{animal}), `talk.wrong.home` ({friend},{where}); name kind `food` → `home`;
  `I18N.FOODS/FOOD_OF/ANIMAL_OF_FOOD` → `I18N.HOMES/HOME_OF/ANIMAL_OF_HOME`. All food keys removed.
- Critters `toucan/frog/butterfly` → **`ptero_baby`, `trike`, `dragonfly`** (+ `.tap`); old types fall back to praise.
- `weather.0..3` = spring / summer / autumn / winter. Every other key name and its `{params}` unchanged.

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; round praise and hints
queue; peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale after
5 s; same stone name not within 3 s; speech off at `speed > 1` (still logged in `BS.Voice.log`).

## 3. Voice engine (`BS.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng
Việt, Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9,
pitch 1.25** (above ~1.3 iOS gets squeaky; < 0.85 smears VI tones). Interrupt = flush + cancel + speak after 50–90 ms;
watchdog for lines iOS never ends; Chrome keep-alive; hidden page → stop. Spoken text = `I18N.speech` (letter names,
+ − =, "—" → comma, "Ta-da" → "Ta da", pterosaur) + vi `Bao` → `Bảo`.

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

## 6. Input (`BS.Input`, unchanged)
`down(x, y, ev)` fires synchronously in `pointerdown` (the stone hops on touch-down); one pointer; swallowed `pointerup`
recovers; cancel on pointercancel / blur / hide; UI targets ignored; touch + mouse fallback. Taps on Bao / critters are
resolved by `world.pointerDown`. `kidProof()` blocks zoom / callout / selection; `holdButton()` = the 2 s parent gate.
Nothing depended on stems / vines, so no change was needed for stones.
