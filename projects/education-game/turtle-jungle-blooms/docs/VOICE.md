# Bin's Jungle Blooms — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §5 (content names) / §7 (text and voice keys) and the forbidden-words
list at its top. Tests: `node tests/unit/i18n_voice.test.js` (≈ 68 000 checks, ≈ 2 s): every key in both languages with
identical `{params}`; names + accepted spoken forms (with and without diacritics) for every jungle friend / jungle home /
colour thing / colour / shape / number / letter, and for the older land animals / homes / things still used by the letter
topics; the **forbidden-word scan** over every raw and rendered line — the old list (EN Kiki, card, candy, sweet, lollipop,
cookie, shop, balloon, penguin, Popo, pod, planet, space, rocket, station, stone, dino, valley, yummy · VI Kiki / Ki Ki, thẻ,
kẹo, ngọt, cửa hàng, bóng bay, cánh cụt, Pô Pô, tàu, hành tinh, vũ trụ, tên lửa, trạm, hòn đá, khủng long, thung lũng) plus
the reef game it was forked from (EN Suri, hedgehog, clam, reef, coral, manta, pearl, **sea** (whole word — "season" is
fine), ocean, diving, helmet, octopus, crab, seahorse, starfish, puffer, anemone, bubble … · VI nhím, vỏ sò, sò, rạn san hô,
san hô, cá đuối, ngọc trai, biển, lặn, bạch tuộc, cá ngựa, cá nóc, ốc mượn hồn, hải quỳ, bong bóng …); a source scan (no
Suri / Su Ri / hedgehog / clam / reef / coral / manta / pearl / helmet / nhím / vỏ sò … in the three files); older-fork
leftovers (space, dino, Dee, Gigi …); no negative words; ≤ 12 words per line; exact REQUIREMENT / DESIGN lines; real rounds
and Talk questions from `content.js` (incl. `JB.SEA` = `JB.JUNGLE`, `JB.SEA_HOMES`, `JB.THINGS`); the "Bin is spoken as is"
rule; the EN/VI matcher; the voice queue with a fake `speechSynthesis`; the recognizer; input (touch point passed unchanged)
and the parent gate. The engine (queue, iOS fixes, matcher, kid-proofing) is the proven one from the earlier games; the
wording is new.

## 0. Wording principles
- **Bin** is a little baby **turtle** boy in a cream explorer hat, exploring the jungle. The bubble says **"Bin"** in both
  languages (EN logo "Bin's" / "Jungle Blooms", VI "Rùa Bin" / "Tìm Đôi Hoa Rừng"; vi lines say "rùa Bin" when
  introducing him, EN "Bin the little turtle").
- **TTS name**: "Bin" is a common Vietnamese nickname (bé Bin) and a plain level-tone syllable — Linh and Google Tiếng
  Việt read it naturally, English voices say "bin". So `Voice.spoken()` sends **"Bin" unchanged in both languages** (the
  reef game's "Su Ri" respelling is gone; `NAME_SPOKEN` is kept empty as a hook).
- **Flower vocabulary**: flower / bud / bloom / close (fwup) / pair / look again / tree — vi **bông hoa / nụ hoa / nở /
  khép lại (phụp!) / một đôi (cặp for letters) / xem lại / cây**. The hornbill = **chim mỏ sừng**; its liana = swing
  (**đu**); fern = **dương xỉ**; butterfly = **bướm**. Count flowers show dots: **dots** / **chấm tròn** (mic also takes
  "spots", "gems", "chấm", "hạt", "viên").
- **Seasons, one jungle tree per chapter**: 0 **spring** / mùa xuân (blossoms), 1 **summer** / mùa hè (sunbeams),
  2 **autumn** / mùa thu (the rainy season: "Pitter-patter!" / "Tí tách!"), 3 **winter** / mùa đông (misty, cool). Every
  `weather.N` variant names its season; autumn lines always say rain, winter lines mist.
- **Short, concrete, never negative**: ≤ 12 words (match ≤ 14, VI mismatch ≤ 18 syllables). Banned: no / not / wrong / bad /
  fail / mistake / oops · sai / dở / tệ / hỏng / không đúng / chưa đúng / trật. (The mismatch droop is never called "no-no"
  in speech.)
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers (con khỉ,
  con ếch, con vẹt, con ong, con cá, con hổ, con bướm, con chim, quả bóng, con diều, cái ô, con thuyền). Home lines start with
  the bare animal, capitalised ("Khỉ sống trên cây!"), as in DESIGN §5. Variants: 5–8 with a `{child}` and a no-name form;
  prompts 3; critters / weather 2.
- TTS tweaks (`I18N.speech`): "Pitter-patter" → "Pitter patter", "Loop-de-loop" → "Loop de loop", "Tweet-tweet" → "Tweet
  tweet", "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "—" → comma pause, letter names, + − =.

## 1. Names and accepted spoken forms
**This game (DESIGN §5)** — topics animals / size / homes use the jungle friends, topic colours the colour things.

| value | EN name | VI name | some extra accepted forms (all also without diacritics) |
|---|---|---|---|
| monkey | monkey | con khỉ | monkeys, chimp · khỉ, khỉ con, bạn khỉ |
| frog | frog | con ếch | froggy, tree frog, toad · ếch, ếch xanh, nhái |
| parrot | parrot | con vẹt | polly, macaw, parakeet · vẹt, chim vẹt |
| bee | bee | con ong | bumblebee, honey bee · ong, ong mật |
| fish | fish | con cá | goldfish, fishy · cá, cá con |
| tiger | tiger (EN "tiger cub" accepted) | con hổ | tiger cub, cub · hổ, hổ con, cọp, con cọp |
| home tree | tree ("a tree") | cây | treetop, jungle tree · cái cây, ngọn cây, trên cây |
| home pond | pond ("the pond") | cái ao | lily pad, lily pond, lake · ao, ao sen, dưới ao |
| home nest | nest ("a nest") | tổ chim | bird nest, parrot nest · tổ vẹt |
| home hive | beehive ("a beehive") | tổ ong | hive, bee house · nhà ong |
| home river | river ("the river") | dòng sông | stream, creek · sông, suối, dưới sông |
| home cave | cave ("a cave") | hang đá | rock cave, den, cavern · hang, hang động, trong hang |
| thing butterfly / bird | butterfly / bird (pl. butterflies / birds) | con bướm / con chim | flutterby · birdie · bươm bướm · chim |
| thing ball / kite | ball / kite (balls / kites) | quả bóng / con diều | bouncy ball · paper kite · bóng, banh · diều |
| thing umbrella / boat | umbrella / boat (umbrellas / boats) | cái ô / con thuyền | brolly, parasol · sailboat · ô, cái dù, dù · thuyền, ghe |

DESIGN §5 writes the pond as "ao"; the name is **"cái ao"** (a flower card that just says "Ao!" reads oddly) — "ao" is
accepted when listening and the home line still says "ở dưới ao". Bare "tổ" / "chuồng" / "nhà" are never accepted (they
fit several homes). `I18N.HOME_OF.fish` is `river` (the jungle home wins); `ANIMAL_OF_HOME` gives the jungle friend for the
shared homes (nest → parrot, pond → frog, hive → bee) and the land animal otherwise (bowl → fish, kennel → dog).
Home lines use derived params `{friend}` (animal without classifier: "monkey" / "khỉ") and `{where}` (en "in a tree",
"in the pond", "in a nest", "in a beehive", "in the river", "in a cave"; vi "trên cây", "ở dưới ao", "trong tổ", "trong tổ
ong", "dưới sông", "trong hang"), giving exactly the DESIGN lines: "The monkey lives in a tree!" / "Khỉ sống trên cây!",
"The frog lives in the pond!" / "Ếch sống ở dưới ao!", "The parrot lives in a nest!" / "Vẹt sống trong tổ!", "The bee lives
in a beehive!" / "Ong sống trong tổ ong!", "The fish lives in the river!" / "Cá sống dưới sông!", "The tiger lives in a
cave!" / "Hổ sống trong hang!". A home flower never names its animal. EN home phrases carry the DESIGN articles ("The
river!", "A cave!", "The river and the pond. Let's look again!").

**Kept for the letter topics / older data**: animals dog, cat, bird, fish, bee, rabbit (bunny), duck, hen, spider; homes
kennel, basket, nest, bowl, hive, hutch, pond, coop, web; older things flower, cup, boot (the old balloon / sea things are
gone). Initial words: en dog D, cat C, bird B, fish F, bee B, rabbit R, duck D, hen H, spider S; vi mèo M, cá C, ong O,
vịt V, gà G.

Exports: `I18N.JUNGLE`, `JUNGLE_HOMES`, `JUNGLE_THINGS` (this game; `SEA`, `SEA_HOMES`, `SEA_THINGS` = the same lists for
old callers), `LAND_ANIMALS`, `LAND_HOME_OF` (letter topics), `ANIMALS` / `HOMES` / `THINGS` (every nameable value, land +
jungle, each once), `HOME_OF`, `ANIMAL_OF_HOME`.

## 2. Event → line table (main.js)
| event | line (EN / VI) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "Spring in the jungle — the flowers are waking up!" / "Mùa xuân — hoa rừng thức dậy rồi!"; 1 "Summer — the sun is warm and bright!" / "Mùa hè — nắng ấm chan hoà!"; 2 "Autumn — here comes the rain! Pitter-patter!" / "Mùa thu — mưa đến rồi! Tí tách, tí tách!"; 3 "Winter — the jungle is misty and cool!" / "Mùa đông — rừng sương mờ mát lạnh!" (+ one more variant each) | chapter interrupts; weather only if quiet |
| `deal` (first `deal` event of a chapter's FIRST round only) | `deal[]` "Look, the flowers are growing!" / "Nhìn kìa, hoa đang mọc lên!", "Pop, pop, pop! Here come the flower buds!" / "Bụp, bụp, bụp! Nụ hoa nhú lên rồi!", "New flowers for you, {child}!" / "Hoa mới cho bé {child} nè!" | once per chapter, only when quiet; other rounds sprout silently (just the "pop" SFX) |
| `round` | `p.<topic>`: `p.any` "Find two flowers that match!" / "Bé ơi, tìm hai bông hoa giống nhau nhé!"; `p.homes` "Who lives where? Find each jungle friend's home!" / "Ai sống ở đâu? Bé tìm nhà cho các bạn nhé!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now they close!" / "Hoa khép lại rồi!", "Fwup! The flowers close! Your turn!" / "Phụp! Hoa khép lại! Đến lượt bé nhé!" | only when quiet |
| `flip` (a bud blooms) | `sayFlip` "A red butterfly!" / "Con bướm màu đỏ!", "An orange umbrella!" / "Cái ô màu cam!", "A monkey!" / "Con khỉ!", "A tree!" / "Cây!", "One, two, three dots!" | after the prompt; queues ≈ 2.6 s after a pair line |
| `match` | `sayMatch` "Two red butterflies — a pair!" / "Hai con bướm màu đỏ — một đôi!", "The monkey lives in a tree!" / "Khỉ sống trên cây!", "Three — one, two, three! A pair!" | interrupts, then protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A ball and a kite. Let's look again!" / "Quả bóng và con diều. Mình xem lại nhé!"; "… Try two more flowers!"; homes "A frog and a cave. Where does the frog live?" / "… Con ếch sống ở đâu nhỉ?" | after the prompt |
| `bloom` | no line (fern unfurls + butterfly SFX); `reward.bloom` "Look, a little fern!" / "Nhìn kìa, cây dương xỉ nhỏ mọc lên!", "Flutter! A butterfly flies up!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing flowers!" / "Nhìn nè! Hai bông hoa này đang sáng." · "Tap a flower to open it!" / "Bé ơi, mở hoa tiếp nào!" + prompt | queued; idle max 4 |
| `cheer` | "Every flower is blooming!" / "Bông hoa nào cũng nở rồi!", "Hooray, {child}! Every flower is blooming!" / "Giỏi quá, {child}! Bông hoa nào cũng nở rồi!", "Hooray! The whole tree is in bloom!" / "Hoan hô! Cả cây nở hoa rồi!" | queued after the last match |
| `backflip` (Bin's shell spin) | "Bin spins on his shell! Ta-da!" / "Bin xoay tròn trên mai! Ta-đa!", "Wheee! Round and round!" / "Vút! Bin xoay một vòng!" | only when quiet |
| `swing {phase:'leap'}` | `swing` "Whee! The hornbill is swinging us to the next tree!" / "Vút! Chim mỏ sừng đưa mình sang cây mới nào!", "Whoosh! Here comes the hornbill!" / "Vù! Bạn chim mỏ sừng tới rồi!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `sayCritter(lang, type)`: `ptero_baby` (tree frog) "Ribbit! A little tree frog!" / "Ộp ộp! Một chú ếch cây nhỏ xíu!"; `trike` (gecko) "Look! A little gecko!" / "Nhìn kìa! Một chú tắc kè nhỏ!"; `dragonfly` (hummingbird) "Look! A little hummingbird!" / "Nhìn kìa! Một chú chim ruồi nhỏ!" | queued after the prompt |
| `critter tap` | "Ribbit, ribbit! Look at its round throat!" / "Ộp ộp! Cổ ếch phồng tròn vo! Hi hi!"; "Hop! The gecko jumps up!" / "Tưng! Tắc kè nhảy lên rồi!"; "Whee! Look at it loop!" / "Ui! Chim ruồi lộn vòng nè!" | never a mistake |
| `talk` | `talk.intro` "Talk time! Bin has a question." / "Giờ trò chuyện! Bin hỏi bé nhé." + `talk.<topic>` ("What colour is this butterfly?", "How many dots?", "Where does the monkey live?" / "Con khỉ sống ở đâu nhỉ?") | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The monkey lives in a tree! Good try!" / "Khỉ sống trên cây đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | `session.done` "The whole jungle is blooming! {stars} stars!" / "Cả khu rừng nở hoa! {stars} ngôi sao!" | interrupts |

UI: `ui.title` "Bin's Jungle Blooms" / "Rùa Bin Tìm Đôi Hoa Rừng", `ui.logo1`/`ui.logo2` "Bin's" / "Jungle Blooms" ·
"Rùa Bin" / "Tìm Đôi Hoa Rừng", `ui.subtitle` "Explore the jungle with Bin and find the flower pairs!" / "Cùng rùa Bin
khám phá rừng xanh, tìm đôi hoa giống nhau nhé!", `ui.welcome` "Hi {child}! I am Bin the little turtle. Let's find the
flower pairs!" / "Chào bé {child}! Mình là rùa Bin. Mình cùng tìm đôi hoa nhé!", `ui.voice` "Bin's voice" / "Giọng của
Bin", `ui.listening` "Bin is listening…" / "Bin đang nghe…", `ui.tapBao` "Tap Bin to hear it again" / "Chạm vào Bin để
nghe lại nhé". Topics: `topic.animals` "Jungle Friends" / "Bạn trong rừng", `topic.homes` "Jungle Friends' Homes" / "Nhà
của các bạn trong rừng".

### 2.1 Keys (for the lead)
- **Removed**: `match.homeEggs`, `talk.wrong.homeEggs` (the reef turtle's beach line; only used inside `sayMatch` /
  `talkWrong`, nothing to unwire).
- **Nothing added or renamed**; every other key and `{param}` unchanged. Every user-visible line rewritten for the jungle.
  Internal ids keep their old names: `ui.tapBao`, critters `ptero_baby` (tree frog) / `trike` (gecko) / `dragonfly`
  (hummingbird), `weather.0..3` = spring / summer / autumn (rainy) / winter (misty), `backflip` = Bin's shell spin,
  `swing` / `walk` = the hornbill's liana swing.
- `tests/e2e/functional.js` still expects the vi voice to say "Su Ri" (≈ lines 290–297, 1047): it must now expect
  `Voice.spoken('vi', …)` to keep "Bin" and never contain "Su Ri".

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; round praise and hints
queue; deal / peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale
after 5 s; same flower name not within 3 s; speech off at `speed > 1` (still logged in `JB.Voice.log`); the bubble stays
hidden during the hornbill swing.

## 3. Voice engine (`JB.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng
Việt, Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9,
pitch 1.25** for a little turtle boy: 1.2 already reads as a young child, 1.25 adds a smile; above ~1.3 iOS voices get
squeaky and synthetic; rate < 0.85 smears VI tones (Linh drags the hỏi/ngã contours). Interrupt = flush + cancel + speak
after 50–90 ms; watchdog for lines iOS never ends; Chrome keep-alive; hidden page → stop. Spoken text = `I18N.speech`
(letter names, + − =, "—" → comma, "Ta-da" / "Ta-đa" → "Ta da" / "Ta đa", "Pitter-patter" → "Pitter patter"); the name
"Bin" goes through unchanged.

## 4. Speech recognition (Talk time, optional)
New recognizer per `listen()`, interim results, 5 alternatives, final match at once, interim after 450 ms, 7 s timeout;
`not-allowed` disables the mic for the session; `audioSession` = play-and-record while listening. Matcher: exact >
diacritic-free > number words > edit distance; `=word` forms only as the whole utterance; ties are ambiguous; the longest
matching form wins ("chim vẹt" → parrot; "con khỉ sống trên cây" → tree when the choices are homes).

## 5. iOS / Safari findings (kept)
- First `speak()` needs a gesture: `unlock()` on the first touchend/click; refused lines re-spoken after unlock.
- Enhanced voices often missing from `getVoices()`; Samantha and Linh are built in; no VI voice → `ui.voiceMissing`.
- iOS ignores the system voice preference → `utterance.voice` always set by name.
- Recognition needs Siri/Dictation; not in Home-Screen web apps → `canListen()` false when standalone.
- Safari ducks WebAudio while speaking; iPadOS has a desktop UA (detect `MacIntel` + touch points).
- Back from background the synth can stay paused → cancel + resume on `visibilitychange`.
- No regex look-behind (SyntaxError on iOS < 16.4; tested).

## 6. Input (`JB.Input`)
`down(x, y, ev)` fires synchronously in `pointerdown`, so the bud starts blooming on touch-down. **Tap to bloom** (DESIGN
§1.1): every bud blooms the same way, petals all around, so where the finger lands inside the bud does not matter, but
`(x, y)` is still the touch point exactly as `toLogical()` returned it — no snapping, no rounding (unit-tested with
fractional and edge points) — and main.js passes it straight to `world.pointerDown(x, y)`, which hit-tests the flower
boxes (+ 10 px), Bin and the critters. One pointer (extra fingers ignored); swallowed `pointerup` recovers; cancel on
pointercancel / blur / hide; UI targets ignored; touch + mouse fallback. `kidProof()` blocks zoom / callout / selection;
`holdButton()` = the 2 s parent gate. Code unchanged apart from the header comment.
