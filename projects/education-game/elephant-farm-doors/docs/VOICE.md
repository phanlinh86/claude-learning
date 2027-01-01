# Toto's Barn Doors — voice, language and input (`i18n.js`, `voice.js`, `input.js`)

Owner: voice & input engineer. Contract: `DESIGN.md` §5 (content names), §7 (text / voice keys) and the banned-word list at
its top. Tests: `node tests/unit/i18n_voice.test.js` (≈ 68 500 checks, ≈ 3 s): every key in both languages with identical
`{params}`; names + accepted spoken forms (with and without diacritics) for every farm friend / home / colour thing and
the older land values; the **banned-word scan** over every raw and rendered line (the DESIGN header list in EN and VI —
Yuki, kitten, globe, snow, frost, ice, icy, icicle, iceberg, igloo, arctic, polar, penguin, whale, seal, hare, puffin, goose,
scarf, beanie, mitten, sled, Bin, turtle, jungle, bud, bloom, petal, pollen, hornbill, liana, monkey, parrot, tiger, gecko,
hummingbird, fern, hedgehog, clam, reef, coral, manta, pearl, card, candy, dino, valley, spring, summer, autumn, winter,
season · tuyết, băng, quả cầu, găng tay, ngỗng, mèo con, hải cẩu, cánh cụt, cá voi, gấu trắng, bắc cực, khăn quàng, mũ len,
xe trượt, chim cổ rụt, rùa, rừng, nụ, nở, cánh hoa, phấn hoa, khỉ, vẹt, hổ, tắc kè, dương xỉ, nhím, san hô, thẻ, kẹo, khủng
long, thung lũng, mùa … — plus the older forks' lists); **allowed now: flower / hoa, sunflower / hoa hướng dương, butterfly /
bướm, tree, farm / nông trại, elephant / voi, "bọ rùa" (ladybird; a bare "rùa" is still caught), "chữ hoa" / "in hoa", a bare
"mèo" (cat, the vi letter word M)**; a source scan (no snow-globe / jungle / reef / Kiki leftovers in the three files; the
UPPER-CASE alias names `ARCTIC*` / `JUNGLE*` / `SEA*` may stay); EN never "she / her / girl"; no negative words; ≤ 12 words per
line; exact REQUIREMENT / DESIGN lines; real rounds and Talk questions from `content.js`; the EN/VI matcher; the voice queue
with a fake `speechSynthesis`; the recognizer; input and the parent gate. The engine is unchanged from Yuki's game; the
wording is new.

## 0. Wording principles
- **Toto** is a little **baby elephant boy** (EN he / his) in a straw farmer hat, helping on a sunny farm. Bubble name
  **"Toto"** in both languages; EN "Toto the little elephant", VI "voi Toto". Logo "Toto's" / "Barn Doors" · "Voi Toto" /
  "Tìm Đôi Cửa Nhà Kho". His trumpet on a finished barn: **"Pa-oo!"** (both languages, `cheer` + `backflip`).
- **TTS name**: "Toto" is sent unchanged in both languages (`NAME_SPOKEN` stays an empty hook).
- **Vocabulary**: door / little doors / the doors open / the doors close / the barn / pair / look again — VI **cánh cửa /
  những cánh cửa nhỏ / cửa mở ra / cửa đóng lại / nhà kho / một đôi (cặp for letters) / xem lại**. Stork = **cò** ("Cò đưa
  mình sang nhà kho mới nào!", "bạn cò"), the rope swing ride = "swing" / **đu**; sunflower = **hoa hướng dương**; butterfly =
  **bướm**; the farm = **nông trại**; straw = **rơm**. Count doors show **dots** / **chấm tròn**.
- **Weathers, one barn per chapter** (never seasons): 0 **sunny** (nắng / mặt trời), 1 **breezy** (wind blows the straw /
  gió thổi rơm), 2 **rain** ("Pitter-patter!" / "Tí tách!"), 3 **rainbow** (cầu vồng). Every `weather.N` variant names its
  weather.
- **Vietnamese for a 4-year-old**: "Bé ơi, … nhé!", "nào!", "nè", "nhỉ?", "giỏi quá!"; nouns with classifiers (con bò, con
  heo, con gà mái, con vịt, con chó, con thỏ; chiếc máy cày, cái xô, chiếc ủng, quả bóng, con diều, bình tưới). Home lines
  start with the bare animal ("Bò sống trong chuồng bò!"). Variants 5–8 with a `{child}` and a no-name form; prompts 3;
  critters / weather 2. Never negative (no / not / wrong / oops · sai / không đúng …).
- TTS tweaks (`I18N.speech`): "Pitter-patter", "Loop-de-loop", "Tweet-tweet", "Ta-da" / "Ta-đa" → two words; **"Pa-oo" →
  "Pa oo" (en) / "Pa ù" (vi, so a Vietnamese voice says one trumpet syllable instead of spelling "o o")**; "—" → comma
  pause; letter names; + − =.

## 1. Names and accepted spoken forms (DESIGN §5)
| value | EN name (phrase) | VI name | some extra accepted forms (all also without diacritics) |
|---|---|---|---|
| cow | cow | con bò | cows, moo cow, calf · bò, bò sữa, con bê |
| pig | pig | con heo | piggy, piglet, hog · heo, **con lợn, lợn** (Northern), heo con, ụt ịt |
| hen | hen | con gà mái | chicken, chick · **gà, con gà**, gà mái, gà mẹ |
| duck | duck | con vịt | duckling, ducky · vịt, vịt con |
| dog | dog | con chó | puppy, doggy · chó, **cún, con cún** |
| rabbit | rabbit | con thỏ | **bunny**, bunny rabbit · thỏ, thỏ con |
| home barn | barn ("the barn") | chuồng bò | **shed, cow shed**, cowshed, stable · nhà bò, nhà kho |
| home mud | mud puddle ("the mud puddle") | vũng bùn | **mud**, puddle, muddy puddle · bùn, vũng, bãi bùn |
| home coop | hen house ("the hen house") | chuồng gà | **coop**, chicken coop, henhouse · nhà gà, chuồng gà mái |
| home pond | pond ("the pond") | cái ao | duck pond, pool · ao, ao làng, dưới ao |
| home kennel | kennel ("a kennel") | nhà của cún | dog house, doghouse · nhà cún, nhà chó, chuồng chó |
| home hutch | hutch ("a hutch") | chuồng thỏ | rabbit hutch, bunny house · nhà thỏ |
| thing tractor / bucket | tractor / bucket | chiếc máy cày / cái xô | farm tractor · pail · máy cày, máy kéo · xô, cái thùng |
| thing boot / ball | boot / ball | chiếc ủng / quả bóng | wellies, rain boots · beach ball · ủng, đôi ủng · bóng, banh |
| thing kite / can | kite / **watering can** | con diều / bình tưới | paper kite · **can**, water can · diều · bình tưới nước, bình |

Home lines (`match.home` / `talk.wrong.home`, derived `{friend}` + `{where}`; **`{where}` now carries the verb**, because
the pig *loves* the mud, the duck *swims*, the dog *sleeps*): "The cow lives in the barn!" / "Bò sống trong chuồng bò!", "The
pig loves the mud puddle!" / "Heo thích lăn trong vũng bùn!", "The hen lives in the hen house!" / "Gà mái sống trong chuồng
gà!", "The duck swims in the pond!" / "Vịt bơi dưới ao!", "The dog sleeps in the kennel!" / "Cún ngủ trong nhà của cún!", "The
rabbit lives in the hutch!" / "Thỏ sống trong chuồng thỏ!". A home door never names its animal. Bare "tổ" / "chuồng" / "nhà"
are never accepted (they fit several homes); the longest form wins, so "bò sống trong chuồng bò" → barn when the choices
are homes. The land list agrees with the farm list for hen / duck / dog / rabbit; `ANIMAL_OF_HOME`: barn → cow, mud → pig,
coop → hen, pond → duck, kennel → dog, hutch → rabbit, nest → bird, bowl → fish, hive → bee, basket → cat, web → spider.

Kept for the letter topics / older data: animals dog, cat, bird, fish, bee, rabbit, duck, hen, spider; their homes kennel,
basket, nest, bowl, hive, hutch, pond, coop, web; older things cup, umbrella, boat. **Removed** (snow game): bear, penguin,
whale, owl; cave, iceberg, sea, tree, lake; mitten, woolly hat, sled — `name()` returns the raw id and `talk.colors` falls
back to "What colour is this?". EN rabbit is now "rabbit" (was "bunny"; "bunny" is still accepted). Initial words unchanged
(en dog D … spider S; vi mèo M, cá C, ong O, vịt V, gà G — `content.js` owns `FD.WORDS`; the test checks each is nameable).

Exports: `I18N.FARM`, `FARM_HOMES`, `FARM_HOME_LIST`, `FARM_THINGS` (`ARCTIC*` / `JUNGLE*` / `SEA*` = the same lists),
`LAND_ANIMALS`, `LAND_HOME_OF`, `ANIMALS` / `HOMES` / `THINGS`, `HOME_OF`, `ANIMAL_OF_HOME`.

## 2. Event → line table (main.js)
| event | line (EN / VI, first variant) | rule |
|---|---|---|
| `level` | `ui.chapter` + `topic.*`, then `weather.N`: 0 "A sunny day on the farm!" / "Trời nắng đẹp ở nông trại!"; 1 "Whoosh! The wind is blowing the straw!" / "Vù vù! Gió thổi rơm bay!"; 2 "Pitter-patter, here comes the rain!" / "Tí tách, tí tách, mưa rồi!"; 3 "Look, a rainbow over the farm!" / "Nhìn kìa, cầu vồng trên nông trại!" | chapter interrupts; weather only if quiet |
| `deal` (chapter's first round only) | "Look, the little doors are popping up!" / "Nhìn kìa, những cánh cửa nhỏ hiện ra rồi!" | once, only when quiet |
| `round` | `p.any` "Find two doors that match!" / "Bé ơi, tìm hai cánh cửa giống nhau nhé!"; `p.homes` "Who lives where? Find each farm friend's home!" | protected until spoken |
| `peek` / `hide` | "Look carefully!" / "Bé nhìn kỹ nhé!" · "Now the doors close!" / "Cửa đóng lại rồi!" | only when quiet |
| `flip` (doors open) | `sayFlip` "A red tractor!" / "Chiếc máy cày màu đỏ!", "A cow!" / "Con bò!", "The barn!" / "Chuồng bò!", "One, two, three dots!" | after the prompt |
| `match` | `sayMatch` "Two red tractors — a pair!" / "Hai chiếc máy cày màu đỏ — một đôi!", "The cow lives in the barn!" | interrupts, protected ≈ 2.6 s |
| `mismatch` | `sayMismatch` "A ball and a kite. Let's look again!" / "Quả bóng và con diều. Mình xem lại nhé!"; "… Try two more doors!"; homes "A pig and the barn. Where does the pig live?" | after the prompt |
| `bloom` (sunflower + butterfly) | no line; `reward.bloom` "Look, a sunflower is growing!" / "Nhìn kìa, hoa hướng dương mọc lên!" exists | — |
| `hint` / `idle` | "Psst! Look at the glowing doors!" · "Tap a door to open it!" / "Bé ơi, chạm cánh cửa tiếp nào!" | queued; idle max 4 |
| `cheer` | "You found every pair!" / "Bé tìm được hết rồi!", "Hooray, {child}! You found every pair!" / "Giỏi quá, {child}! Bé tìm được hết rồi!", "Pa-oo! You found them all!" / "Pa-oo! Bé tìm hết rồi!" | after the last match |
| `backflip` (Toto's spin) | "Toto spins round on his toes! Ta-da!" / "Toto xoay một vòng thật vui! Ta-đa!" | only when quiet |
| `swing {phase:'leap'}` | "Whee! The stork is taking us to the next barn!" / "Vút! Cò đưa mình sang nhà kho mới nào!", "Clack clack! Here comes the stork!" / "Lạch cạch! Bạn cò tới rồi!" (`walk` = alias) | once per scroll, only when quiet |
| `critter enter` | `ptero_baby` (piglet) "Oink oink! A little piglet!" / "Ụt ịt! Chú heo con!"; `trike` (lamb) "Baa! A little lamb!" / "Be be! Chú cừu non!"; `dragonfly` (ladybird) "A little ladybird!" / "Bọ rùa nhỏ kìa!" | queued after the prompt |
| `critter tap` | "Oink oink! Up it hops!" / "Ụt ịt! Heo con nhảy lên nè!"; "Boing! Baa! What a big hop!" / "Tưng! Cừu non nhảy cao quá!"; "Whee! Look at it loop!" / "Ui! Bọ rùa lộn vòng nè!" | never a mistake |
| `talk` | "Talk time! Toto has a question." + "What colour is this tractor?", "How many dots?", "Where does the cow live?" / "Con bò sống ở đâu nhỉ?" | priority |
| `talkResult` | `talk.right` / `talkWrong` home: "The cow lives in the barn! Good try!" / "Bò sống trong chuồng bò đó! Bé cố gắng lắm!" | interrupts |
| `sessionDone` | "The whole farm is cheering! {stars} stars!" / "Cả nông trại reo vui! {stars} ngôi sao!" | interrupts |

UI: `ui.title` "Toto's Barn Doors" / "Voi Toto Tìm Đôi Cửa Nhà Kho", `ui.subtitle` / `ui.tagline` "Help Toto on the farm and
find the matching doors!" / "Cùng voi Toto ra nông trại, tìm hai cánh cửa giống nhau nhé!", `ui.welcome` "Hi {child}! I am
Toto the little elephant. Let's find the door pairs!", topics "Farm Friends" / "Bạn ở nông trại", "Farm Friends' Homes" /
"Nhà của các bạn nông trại", `ui.board` "Barn" / "Nhà kho", `ui.card` "Little door" / "Cánh cửa", `ui.helper` "Toto".

### 2.1 Keys (for the lead)
- Nothing added, removed or renamed; every `{param}` is unchanged. Only the meaning of the derived `{where}` changed (it now
  includes the verb: "lives in the barn" / "sống trong chuồng bò"), used only inside i18n.js (`match.home`,
  `talk.wrong.home`).
- Internal ids keep old names: `ui.tapBao`, critters `ptero_baby` / `trike` / `dragonfly`, `backflip` = Toto's spin,
  `swing` / `walk` = the stork ride, `reward.bloom` = sunflower + butterfly.

### 2.2 Speaking rules (unchanged)
Feedback interrupts; the prompt is protected until spoken; match/mismatch lines protected ≈ 2.6 s; praise and hints queue;
deal / peek / hide / cheer / swing / backflip / weather only when quiet; queue = 1 speaking + ≤ 2 waiting, stale after 5 s;
speech off at `speed > 1` (still logged); the bubble stays hidden during the stork ride.

## 3. Voice engine (`FD.Voice`)
Voices scored by language, exact tag, preferred names (en **Samantha**, Nicky, Karen, Ava…; vi **Linh**, Google Tiếng Việt,
Microsoft HoaiMy), Enhanced/Premium +12, novelty voices −60; list polled 6 s (iOS fills it late). **Rate 0.9, pitch 1.25**
for a little elephant boy (1.25 reads as a bright young child, boy or girl, with the built-in voices; above ~1.3 iOS voices
get squeaky; rate < 0.85 smears VI tones). Interrupt = flush + cancel + speak after 50–90 ms; watchdog for lines iOS never
ends; Chrome keep-alive; hidden page → stop. Spoken text = `I18N.speech`.

## 4. Speech recognition (Talk time, optional)
New recognizer per `listen()`, interim results, 5 alternatives, final match at once, interim after 450 ms, 7 s timeout;
`not-allowed` disables the mic for the session. Matcher: exact > diacritic-free > number words > edit distance; `=word`
forms only as the whole utterance; ties are ambiguous; the longest matching form wins ("bò sống trong chuồng bò" → barn
when the choices are homes; "chuồng" alone is ambiguous → null).

## 5. iOS / Safari findings (kept)
- First `speak()` needs a gesture: `unlock()` on the first touchend/click; refused lines re-spoken after unlock.
- Enhanced voices often missing from `getVoices()`; Samantha and Linh are built in; no VI voice → `ui.voiceMissing`.
- iOS ignores the system voice preference → `utterance.voice` always set by name.
- Recognition needs Siri/Dictation; not in Home-Screen web apps → `canListen()` false when standalone.
- Safari ducks WebAudio while speaking; iPadOS has a desktop UA (detect `MacIntel` + touch points).
- Back from background the synth can stay paused → cancel + resume on `visibilitychange`.
- No regex look-behind (SyntaxError on iOS < 16.4; tested).

## 6. Input (`FD.Input`) — tap to open
`down(x, y, ev)` fires synchronously in `pointerdown`, so the hatch doors start swinging open on touch-down. Every hatch
opens the same way, so where the finger lands inside it does not matter, but `(x, y)` is the touch point exactly as
`toLogical()` returned it (no snapping / rounding) and goes straight to `world.pointerDown(x, y)` (hatch boxes + 10 px,
Toto, critters). One pointer (extra fingers ignored); a swallowed `pointerup` recovers; cancel on pointercancel / blur /
hide; UI targets ignored; touch + mouse fallback. `kidProof()` blocks zoom / callout / selection; `holdButton()` = the 2 s
parent gate. Code unchanged apart from the header comment.
