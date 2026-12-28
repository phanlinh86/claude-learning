# Yuki's Snow Globes — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §5 (content names), §7 (text / voice keys) and the banned-word list at
its top. Tests: `node tests/unit/i18n_voice.test.js` (≈ 68 000 checks, ≈ 3 s): every key in both languages with identical
`{params}`; names + accepted spoken forms (with and without diacritics) for every arctic friend / home / colour thing and
the older land values; the **banned-word scan** over every raw and rendered line (the DESIGN list in EN and VI — Bin, turtle,
jungle, flower, bud, bloom, petal, pollen, hornbill, liana, vine, monkey, parrot, tiger, frog, gecko, hummingbird, fern,
butterfly, hedgehog, clam, reef, coral, manta, pearl, diving, helmet, card, candy, dino, valley, spring, summer, autumn,
winter, season · rùa, rừng, hoa (except "chữ hoa" / "in hoa"), nụ, nở, chim mỏ sừng, dây leo, khỉ, vẹt, hổ, ếch, tắc kè,
chim ruồi, dương xỉ, bướm, nhím, vỏ sò, san hô, cá đuối, ngọc trai, lặn, thẻ, kẹo, khủng long, thung lũng, mùa … — plus the
older forks' lists); **"sea" / "biển", "tree", "penguin" / "cánh cụt", "owl", "kitten", "tảng băng", "cá voi" are allowed
now**; a source scan (no jungle / reef / Kiki leftovers in the three files); no negative words; ≤ 12 words per line; exact
REQUIREMENT / DESIGN lines; real rounds and Talk questions from `content.js`; the EN/VI matcher; the voice queue with a fake
`speechSynthesis`; the recognizer; input and the parent gate. The engine is unchanged from Bin's game; the wording is new.

## 0. Wording principles
- **Yuki** is a little kitten **girl** (EN she / her) in a teal knitted beanie, visiting the snowy north. Bubble name
  **"Yuki"** in both languages; EN "Yuki the little kitten", VI "mèo Yuki". Logo "Yuki's" / "Snow Globes" · "Mèo Yuki" /
  "Tìm Đôi Quả Cầu Tuyết".
- **TTS name**: "Yuki" is sent unchanged in both languages (`NAME_SPOKEN` stays an empty hook).
- **Vocabulary**: snow globe / ice wall / the snow settles / the snow swirls (shake) / pair / look again — VI **quả cầu
  tuyết / bức tường băng / tuyết lắng xuống / tuyết bay / một đôi (cặp for letters) / xem lại**. Snow goose = **ngỗng tuyết**
  (it flies Yuki to the next wall: "bay"); ice crystal = **tinh thể băng**; snowflake = **bông tuyết**; the arctic =
  **xứ tuyết**. Count globes show **dots** / **chấm tròn**.
- **Weathers, one ice wall per chapter** (never seasons): 0 **sunny** (nắng / mặt trời), 1 **breezy** (wind blows the snow /
  gió thổi tuyết), 2 **rain** ("Pitter-patter!" / "Tí tách!"), 3 **rainbow** (cầu vồng). Every `weather.N` variant names its
  weather.
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers. Home lines
  start with the bare animal ("Gấu trắng sống trong hang băng!"). Variants 5–8 with a `{child}` and a no-name form; prompts
  3; critters / weather 2. Never negative (no / not / wrong / oops · sai / không đúng …).
- TTS tweaks (`I18N.speech`): "Pitter-patter", "Loop-de-loop", "Tweet-tweet", "Ta-da" / "Ta-đa" → two words; "—" → comma
  pause; letter names; + − =.

## 1. Names and accepted spoken forms (DESIGN §5)
| value | EN name (phrase) | VI name | some extra accepted forms (all also without diacritics) |
|---|---|---|---|
| bear | polar bear | con gấu trắng | bear, white bear, ice bear · gấu trắng, gấu, gấu bắc cực |
| penguin | penguin | con chim cánh cụt | penguins, penguin chick · chim cánh cụt, cánh cụt |
| whale | whale | con cá voi | beluga, baby whale · cá voi, cá voi xanh |
| owl | snowy owl | con cú tuyết | owl, white owl, owlet · cú tuyết, con cú, cú |
| fish / bird | fish / bird | con cá / con chim | goldfish · birdie, snow bunting · cá · chim, chim sẻ |
| home cave | ice cave ("an ice cave") | hang băng | cave, snow cave, den · hang, hang tuyết |
| home iceberg | iceberg ("an iceberg") | tảng băng | ice floe · tảng băng trôi, băng trôi, núi băng |
| home sea | sea ("the sea") | biển | ocean, waves · biển xanh, biển cả, đại dương |
| home tree | pine tree ("a pine tree") | cây thông | tree, pine, fir tree · thông, cây |
| home lake | frozen lake ("the frozen lake") | hồ băng | lake, ice hole · hồ, lỗ băng |
| home nest | nest ("a nest") | tổ chim | bird nest · tổ chim nhỏ |
| thing mitten / hat | mitten / woolly hat | chiếc găng tay / chiếc mũ len | gloves, mitt · beanie, bobble hat · găng tay, bao tay · mũ len, nón len, mũ |
| thing sled / ball | sled / ball | chiếc xe trượt tuyết / quả bóng | sledge, toboggan · beach ball · xe trượt · bóng, banh |
| thing boot / kite | boot / kite | chiếc ủng / con diều | snow boots, wellies · paper kite · ủng, đôi ủng · diều |

Home lines (`match.home`, derived `{friend}` + `{where}`): "The polar bear lives in an ice cave!" / "Gấu trắng sống trong
hang băng!", "The penguin lives on an iceberg!" / "Chim cánh cụt sống trên tảng băng!", "The whale lives in the sea!" / "Cá
voi sống dưới biển!", "The snowy owl lives in a pine tree!" / "Cú tuyết sống trên cây thông!", "The fish lives in the frozen
lake!" / "Cá sống dưới hồ băng!", "The bird lives in a nest!" / "Chim sống trong tổ!". A home globe never names its animal.
Bare "tổ" / "chuồng" / "nhà" / "băng" are never accepted (they fit several homes); the longest form wins, so "cá voi" →
whale and "cá" → fish, "chim cánh cụt" → penguin and "chim" → bird. `HOME_OF.fish` = `lake` (arctic wins);
`ANIMAL_OF_HOME`: cave → bear, iceberg → penguin, sea → whale, tree → owl, lake → fish, nest → bird, bowl → fish (land).

Kept for the letter topics / older data: animals dog, cat, bird, fish, bee, rabbit (bunny), duck, hen, spider; their homes
kennel, basket, nest, bowl, hive, hutch, pond, coop, web; older things cup, umbrella, boat (flower / butterfly removed).
Initial words unchanged (en dog D … spider S; vi mèo M, cá C, ong O, vịt V, gà G).

Exports: `I18N.ARCTIC`, `ARCTIC_HOMES`, `ARCTIC_HOME_LIST`, `ARCTIC_THINGS` (`JUNGLE*` / `SEA*` = the same lists),
`LAND_ANIMALS`, `LAND_HOME_OF`, `ANIMALS` / `HOMES` / `THINGS`, `HOME_OF`, `ANIMAL_OF_HOME`.

## 2. Event → line table (main.js)
| event | line (EN / VI, first variant) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "A sunny day in the snow!" / "Trời nắng đẹp trên xứ tuyết!"; 1 "Whoosh! The wind is blowing the snow!" / "Vù vù! Gió thổi tuyết bay!"; 2 "Pitter-patter, here comes the rain!" / "Tí tách, tí tách, mưa rồi!"; 3 "Look, a rainbow over the ice!" / "Nhìn kìa, cầu vồng trên băng!" | chapter interrupts; weather only if quiet |
| `deal` (chapter's first round only) | "Look, the snow globes are popping up!" / "Nhìn kìa, quả cầu tuyết xuất hiện rồi!" | once, only when quiet |
| `round` | `p.any` "Find two snow globes that match!" / "Bé ơi, tìm hai quả cầu tuyết giống nhau nhé!"; `p.homes` "Who lives where? Find each arctic friend's home!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now the snow swirls!" / "Tuyết bay rồi!" | only when quiet |
| `flip` (snow settles) | `sayFlip` "A red mitten!" / "Chiếc găng tay màu đỏ!", "A polar bear!" / "Con gấu trắng!", "An ice cave!" / "Hang băng!", "One, two, three dots!" | after the prompt |
| `match` | `sayMatch` "Two red mittens — a pair!" / "Hai chiếc găng tay màu đỏ — một đôi!", "The polar bear lives in an ice cave!" | interrupts, protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A ball and a kite. Let's look again!" / "Quả bóng và con diều. Mình xem lại nhé!"; "… Try two more snow globes!"; homes "A whale and an ice cave. Where does the whale live?" | after the prompt |
| `bloom` (crystal + snowflake) | no line; `reward.bloom` "Look, a little ice crystal!" / "Nhìn kìa, tinh thể băng nhỏ mọc lên!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing snow globes!" · "Tap a snow globe to clear the snow!" / "Bé ơi, chạm quả cầu tuyết tiếp nào!" | queued; idle max 4 |
| `cheer` | "You found every pair!" / "Bé tìm được hết rồi!", "Hooray, {child}! You found every pair!" / "Giỏi quá, {child}! Bé tìm được hết rồi!" | after the last match |
| `backflip` (Yuki's spin) | "Yuki spins round on her toes! Ta-da!" / "Yuki xoay một vòng thật vui! Ta-đa!" | only when quiet |
| `swing {phase:'leap'}` | "Whee! The snow goose is taking us to the next ice wall!" / "Vút! Ngỗng tuyết đưa mình sang bức tường băng mới nào!", "Honk honk! Here comes the snow goose!" / "Quác quác! Bạn ngỗng tuyết tới rồi!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `ptero_baby` (baby seal) "Arf arf! A baby seal!" / "Áp áp! Một chú hải cẩu con!"; `trike` (arctic hare) "Boing! A snowy hare!" / "Tưng! Một chú thỏ tuyết!"; `dragonfly` (puffin) "A little puffin!" / "Một chú chim cổ rụt nhỏ!" | queued after the prompt |
| `critter tap` | "Arf arf! It claps its flippers!" / "Áp áp! Hải cẩu con vỗ tay nè!"; "Boing! What a big hop!" / "Tưng! Thỏ tuyết nhảy cao quá!"; "Whee! Look at it loop!" / "Ui! Chim cổ rụt lộn vòng nè!" | never a mistake |
| `talk` | "Talk time! Yuki has a question." + "What colour is this mitten?", "How many dots?", "Where does the polar bear live?" / "Con gấu trắng sống ở đâu nhỉ?" | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The polar bear lives in an ice cave! Good try!" / "Gấu trắng sống trong hang băng đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | "The whole ice wall is sparkling! {stars} stars!" / "Cả bức tường băng lấp lánh! {stars} ngôi sao!" | interrupts |

UI: `ui.title` "Yuki's Snow Globes" / "Mèo Yuki Tìm Đôi Quả Cầu Tuyết", `ui.subtitle` / `ui.tagline` "Visit the snowy north
with Yuki and find the snow globe pairs!" / "Cùng mèo Yuki đến xứ tuyết, tìm hai quả cầu tuyết giống nhau nhé!",
`ui.welcome` "Hi {child}! I am Yuki the little kitten. Let's find the snow globe pairs!", topics "Arctic Friends" / "Bạn ở
xứ tuyết", "Arctic Friends' Homes" / "Nhà của các bạn xứ tuyết".

### 2.1 Keys (for the lead)
- **Added** (aria labels / names, DESIGN §7): `ui.board` "Ice wall" / "Bức tường băng", `ui.card` "Snow globe" / "Quả cầu
  tuyết", `ui.helper` "Yuki" / "Yuki".
- Nothing removed or renamed; every `{param}` unchanged. Internal ids keep old names: `ui.tapBao`, critters `ptero_baby` /
  `trike` / `dragonfly`, `backflip` = Yuki's spin, `swing` / `walk` = the snow goose ride, `reward.bloom` = crystal +
  snowflake.

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; praise and hints queue;
deal / peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale after 5 s;
speech off at `speed > 1` (still logged); the bubble stays hidden during the snow-goose flight.

## 3. Voice engine (`YG.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng Việt,
Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9, pitch 1.25**
for a little kitten girl (1.25 reads as a smiling young child; above ~1.3 iOS voices get squeaky; rate < 0.85 smears VI
tones). Interrupt = flush + cancel + speak after 50–90 ms; watchdog for lines iOS never ends; Chrome keep-alive; hidden page
→ stop. Spoken text = `I18N.speech`.

## 4. Speech recognition (Talk time, optional)
New recognizer per `listen()`, interim results, 5 alternatives, final match at once, interim after 450 ms, 7 s timeout;
`not-allowed` disables the mic for the session. Matcher: exact > diacritic-free > number words > edit distance; `=word`
forms only as the whole utterance; ties are ambiguous; the longest matching form wins ("gấu trắng sống trong hang băng" →
cave when the choices are homes).

## 5. iOS / Safari findings (kept)
- First `speak()` needs a gesture: `unlock()` on the first touchend/click; refused lines re-spoken after unlock.
- Enhanced voices often missing from `getVoices()`; Samantha and Linh are built in; no VI voice → `ui.voiceMissing`.
- iOS ignores the system voice preference → `utterance.voice` always set by name.
- Recognition needs Siri/Dictation; not in Home-Screen web apps → `canListen()` false when standalone.
- Safari ducks WebAudio while speaking; iPadOS has a desktop UA (detect `MacIntel` + touch points).
- Back from background the synth can stay paused → cancel + resume on `visibilitychange`.
- No regex look-behind (SyntaxError on iOS < 16.4; tested).

## 6. Input (`YG.Input`) — tap to settle
`down(x, y, ev)` fires synchronously in `pointerdown`, so the snow starts settling on touch-down. Every globe clears the same
way, so where the finger lands inside it does not matter, but `(x, y)` is the touch point exactly as `toLogical()` returned
it (no snapping / rounding) and goes straight to `world.pointerDown(x, y)` (globe boxes + 10 px, Yuki, critters). One
pointer (extra fingers ignored); a swallowed `pointerup` recovers; cancel on pointercancel / blur / hide; UI targets
ignored; touch + mouse fallback. `kidProof()` blocks zoom / callout / selection; `holdButton()` = the 2 s parent gate. Code
unchanged apart from the header comment.
