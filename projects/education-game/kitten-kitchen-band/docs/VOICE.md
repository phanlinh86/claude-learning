# Miu's Kitchen Band — Voice, language and input

Files: `game/js/i18n.js` (`KB.I18N`), `game/js/voice.js` (`KB.Voice`), `game/js/input.js` (`KB.Input`).
Tests: `node tests/unit/i18n_voice.test.js` (≈ 46 000 checks, self-contained): every key in both languages with identical
key sets **and identical `{params}`**, every `ui.*` / `talk.*` / `topic.*` / surprise key that `index.html` / `ui.js` / `main.js`
use, 3 wordings per instruction and reaction, Vietnamese lines carry diacritics and a warm "Bé ơi … nhé!" wording, every
prompt × colour / shape / size / animal / n, every name kind × value, `drumPhrase` for every pot kind, no `màu màu` /
`nồi nồi`, no unfilled `{param}`, a negative-word ban, **an old-theme ban** (whole words, on every source line of `i18n.js`
and every string: EN ice / floe / snow / penguin / seal / puffin / sea / arctic / Lumi / walrus / owl / wolf / fox / polar,
VI băng / tuyết / biển / cánh cụt / hải cẩu / hải mã / cú / sói / gấu / cáo — "bằng" is a different word and passes; only
the colour "xanh nước biển" and "sea" as a mishearing of letter C are exempt; lines also may not say drum / boom / trống /
bùm), animal sounds unique without diacritics and never another animal's name, `words()` matched back by the matcher, exact
right / wrong / beat lines plus a sweep, Talk choices, speech text, input layer, hold gate, voice queue with a fake
`speechSynthesis` (pitch 1.25), recognizer; with `content.js` every prompt / Talk key it produces for ages 3–7.

## 0. Wording principles (Miu)
- **Miu** is a cheerful little kitten baker with two wooden spoons who leads a band in her bakery kitchen (DESIGN §K.5/§K.6).
  EN "Miu"; VI lines "Miu", titles **"Mèo Miu"** (welcome: "Mình là mèo Miu"). Title "Miu’s Kitchen Band" / "Ban Nhạc Nhà
  Bếp Của Mèo Miu"; logo "Miu’s" / "Kitchen Band", "Mèo Miu" / "Ban Nhạc Nhà Bếp".
- **TTS of "Miu" — no rewrite**: one ordinary syllable in both languages (Linh reads it like a pet name). Tested.
- **Vocabulary** (internal names unchanged, DESIGN §K.1): drum → **pot / nồi**; hit sound **Bong! / Boong!**; verb bong /
  tap / beat — vi **gõ**; big drum → **the big pot / nồi to**; cymbal → **the frying pan / cái chảo** ("Clang!", "BONNNG!" /
  "Keng!"); lanterns → **cookie lights / đèn bánh quy**; song "our kitchen song" / "bài hát nhà bếp".
- **Things**: "the red pot" / "nồi màu đỏ"; "the big pot" / "nồi to", "nồi nhỏ"; "the star pot" / "nồi ngôi sao", "nồi hình
  tròn"; "the pot with seven dots" / "nồi có bảy chấm"; animals **"bạn bò, bạn vịt, bạn heo, bạn ếch, bạn cừu, bạn gà mái,
  bạn chuột"** (no cat: Miu is the cat); as a pot "nồi của bạn bò"; "letter B" / "chữ B".
- **Animal sounds** (proven in Bibi's Cloud Drums): EN cow moo, duck quack, pig oink, frog ribbit, sheep baa, hen cluck,
  mouse squeak; VI **ùm bò, cạp cạp, ụt ịt, ộp ộp, be be, cục tác, chít chít**. Without marks: um bo / cap cap / ut it /
  op op / be be / cuc tac / chit chit — all different, and none contains another animal's name (tested). Spoken answers
  may be the name ("bò", "con vịt", "con lợn", "gà"), the sound, or both without diacritics.
- **Colours**: `{color}` = "màu đỏ", so VI lines say "nồi {color}", never "màu {color}" (tested).
- **Counting by beating** (ages ≤ 4): the number first — "Three times! Beat the big pot three times!" / "Ba cái nhé! Bé
  gõ nồi to ba cái nhé!"; each beat counted aloud ("One!" / "Một!"); nudge "Two! One more!" / "Hai rồi! Thêm một cái nữa!".
- **Never negative**: a wrong pot names what was tapped, then the goal ("That’s the blue pot. Let’s bong the red one!" /
  "Đây là nồi màu xanh dương. Mình gõ nồi màu đỏ nhé!"). Maths never gives the answer away.
- **Vietnamese for a 4-year-old**: every prompt has a "Bé ơi, … nhé!" wording; "nào!", "nè", "nhỉ?", "hay quá!";
  `ask(…, {next:true})` drops a leading "Bé ơi,". Empty child name → no dangling comma.
- **Initials (age 6–7)**: EN C D P F S H M (all distinct); VI bò B, vịt V, heo H, ếch Ê, cừu C, gà mái G, chuột C (cừu /
  chuột share C: content.js picks distinct initials per round).
- **Weather** (outside the windows): "The sun is shining in the window!" / "Nắng chiếu qua cửa sổ rồi!", "Whoosh! A breezy
  day outside!" / "Vù vù! Ngoài trời có gió!", "Pitter-patter — rain on the window!" / "Tí tách — mưa rơi ngoài cửa sổ!",
  "Look, a rainbow in the window!" / "Nhìn kìa, cầu vồng ngoài cửa sổ!".
- **Surprises** (keys unchanged): `lamb` = a fluffy chick ("A fluffy chick!" / "Bạn gà con kìa!"; tap "Cheep cheep! Flap,
  flap!" / "Chiếp chiếp! Bạn gà con vỗ cánh nè!"), `bird` = a robin ("A robin came to sing!" / "Chim cổ đỏ đến hát kìa!"),
  `fireflies` = soap bubbles ("Soap bubbles!" / "Bong bóng xà phòng!"; tap "Pop!" / "Bụp!").

## 1. API (`KB.I18N`) — for main.js
Unchanged from the ice band (see the header of `i18n.js`): `t`, `ask`, `sayRight`, `sayWrong`, `sayCount`, `sayCountRun`,
`sayCountDone`, `sayBeatNudge`, `sayName`, `sayPickup` / `sayTap`, `talkWrong`, `choiceWords`, `drumPhrase` (alias
`piecePhrase`), `phrase`, `name`, `words`, `soundOf`, `speech`, `initialOf`, `setChild`, `has`, `keys`, `raw`, `kindValue`,
constants (`ANIMALS = cow duck pig frog sheep hen mouse`, `DRUM_KINDS`, `PROMPTS`, `PARAMS`, …). `e` = the world event plus
`{ topic, params, promptKey, mode, thing }`. Internal names stay "drum"; every spoken / shown word says pot / nồi.

### 1.1 World event → line (short) — main.js follows this
Speech policy unchanged (prompts protected; feedback interrupts unless a prompt is protected; beat counts always interrupt;
praise / hints / song ask queue; brushes, `land`, `splash`, `drumIn`, lanterns, `cymbal`, `songNote` have no line;
log-only at `speed > 1`).

| world event | line (EN / VI example) | how |
|---|---|---|
| `level` | `ui.chapter` + `topic.*` ("Colour Pots" / "Nồi sắc màu"), then `weather.N` | interrupt, weather queued |
| `round` | `enter` in the bubble ("Here come the pots!") | not spoken |
| `ask` | `ask(...)` — "Bong the red pot!" / "Bé ơi, gõ nồi màu đỏ nhé!"; "Who says moo? Tap the cow!" / "Ai kêu ùm bò nhỉ? Bé gõ nồi của bạn bò nhé!"; "Three times! Beat the big pot three times!" | protected prompt |
| `count` (beat, i < n) | `sayCount` "Two!" / "Hai!" | interrupt |
| `right` | `sayRight` — "Bong! The red pot!" / "Boong! Nồi màu đỏ đây rồi!"; "Moo! The cow!" / "Ùm bò! Bạn bò!"; beat "Three! You beat it three times!" | interrupt (then protected) |
| `beatNudge` | "Two! One more!" / "Hai rồi! Thêm một cái nữa!" | queue |
| `wrong` | `sayWrong` — "The duck says quack! Let’s find the cow!" / "Bạn vịt kêu cạp cạp! Mình tìm nồi của bạn bò nhé!" | interrupt unless protected |
| `hint` / `assist` | "Psst! Look at the shining pot!" / "Nhìn nè! Nồi này đang lấp lánh." | queue |
| `idle` | `idle` + the prompt ("Tap a pot!" / "Bé chạm vào một cái nồi nhé!") | queue, ≤ 4 |
| `pokeMiu` | repeat the prompt, else `miu.poke` ("Meow! Hi there!" / "Meo meo! Chào bé nè!") | interrupt |
| `cymbalTap` (frying pan) | `cymbal.tap` ("Clang!" / "Keng!"), at most once per 8 s, only when quiet | no queue |
| `lantern` | optional bubble `lantern` ("A cookie light lights up!" / "Đèn bánh quy sáng lên rồi!") | no voice |
| `roundDone` | `great` ("Great drumming, {child}!" / "Bé {child} gõ nồi hay quá!") or `praise` | queue |
| `songAsk` | `song` once ("Now play our kitchen song — tap the pots!" / "Giờ chơi bài hát nhà bếp! Bé gõ nồi nhé!"), then `songShort` | queue, protected |
| `songDone` (last song of a chapter) | `songDone` ("What a band!" / "Ban nhạc hay quá!") | queue |
| `lamb` / `lambTap` | `surprise.lamb` ("A fluffy chick!" / "Bạn gà con kìa!") / `lamb.tap` | queue / interrupt |
| `bird` / `birdTap` | `surprise.bird` ("A robin came to sing!" / "Chim cổ đỏ đến hát kìa!") / `bird.tap` | same |
| `fireflies` / `fireflyTap` | `surprise.fireflies` ("Soap bubbles!" / "Bong bóng xà phòng!") / `firefly.tap` ("Pop!" / "Bụp!") | same, ≤ 1 per 2 s |
| `talk` | `talk.intro` + `talk.<topic>` ("Who says quack?" / "Ai kêu cạp cạp nhỉ?"; "What colour is this pot?") | queued, protected |
| `talkResult` | `talk.right` or `talkWrong` ("It is the cow, moo! Good try!") | interrupt |
| `levelDone` | `great` | queue |
| `sessionDone` | `party` ("Look at all our cookie lights!" / "Nhìn đèn bánh quy của mình nè!"), then `session.done` | interrupt, then queue |

All keys main.js / ui.js / index.html use exist in both languages (checked 12 Dec 2026; `topic.` / `weather.` are built by
concatenation). Key list = `I18N.keys(lang)`; required params per key = `I18N.PARAMS`.

## 2. Voice (`KB.Voice`) — the proven engine
`init({lang, enabled, speed?})`, `unlock()` (inside the FIRST touchend/click), `setLang`, `setEnabled`, `setVolume(0..1)`,
`setSpeed(n)` / `getSpeed()` (n > 1 → **log only**, `say` resolves `{spoken:false, reason:'speed'}`; `init` reads `?speed=`),
`say(text, {interrupt, priority, rate, pitch, lang}) → Promise<{spoken, reason}>`, `sayKey(key, params, opts)` (promise
`.text`), `stop()`, `dropQueued()`, `isSpeaking()`, `hasVoice(lang)`, `voiceName(lang)`, `onStart(display)` / `onEnd`,
`onVoicesChanged(fn)`, `log` (+ `KB.debug.voiceLog`, also when muted or at test speed), `spoken(lang, text)`, `RATE` 0.9 /
`PITCH` 1.25, `canListen()`, `listen({lang, choices:[{id, words}|{id, kind, value}], timeoutMs}) → Promise<{id|null,
transcript, reason?}>`, `stopListening()`, `isListening()`, `onListen(bool)`, `match(transcripts, choices, lang)`, `matchDetail(...)`.
- Voices: best local per language — vi **Linh** / Google Tiếng Việt / Microsoft HoaiMy; en **Samantha** / Nicky / Karen /
  Google US English / Microsoft Aria; Enhanced/Premium +12; novelty voices (Fred, Albert, Zarvox, Bells …) −60. Lists are
  read at init, on `voiceschanged` and polled for 6 s (iOS fills late).
- Miu: **rate 0.9, pitch 1.25** (a small cheerful kitten; above ≈ 1.3 iOS voices go robotic, rate < 0.85 smears Vietnamese
  tones).
- Count words are tiny utterances ("One!"); with `interrupt` the engine cancels and speaks after 50–90 ms, so a beat every
  0.35 s still gets its number (the previous one is cut, never queued).
- Volume: `setVolume(v)` → every utterance's `u.volume` (follows the game's volume setting). TTS loudness itself is the
  phone's media volume.
- Queue: 1 speaking + ≤ 2 waiting (oldest non-priority dropped, non-priority lines > 5 s old skipped); `interrupt` flushes +
  cancels; watchdog for a missing `onend`; Chrome desktop keep-alive (pause/resume every 10 s, Chrome cuts utterances at
  ~15 s); page hidden → stop. Before `unlock()` only the newest line is kept.
- Music ducking: duck the music bed on `onStart`, restore on `onEnd`; the song wave's own bongs are not ducked.

## 3. iOS / Safari findings (re-checked 12 Dec 2026)
- **Current state (Dec 2026)**: nothing new for web pages since 4 Dec — `speechSynthesis` / `webkitSpeechRecognition`
  behave as below. The Vietnamese voice is **Linh** (vi-VN, built in, always listed by `getVoices()`); parents can add the
  better "Linh (Enhanced)" in **Settings → Accessibility → Spoken Content → Voices → Vietnamese** (`ui.voiceMissing` says so,
  VI text names Linh). iOS 26+ still ignores the voice picked in Spoken Content for web speech, so `voice.js` always sets
  `utterance.voice` by name. Linh reads the farm sounds ("ùm bò", "cạp cạp", "ụt ịt", "ộp ộp", "chít chít", "Boong", "Keng")
  as ordinary syllables; Samantha reads "moo", "quack", "oink", "ribbit", "baa", "cluck", "squeak", "Bong", "Clang" well.
- **2026 check**: a web search for iOS 26 / Safari 26–27 Web Speech changes turned up the Safari 27 release notes and the
  same iOS 26 voice-selection regression thread as before, plus native-only reports (SFSpeechRecognizer on iOS 26.4/26.5
  simulators, phonetic pronunciation in the iOS 27 beta). Nothing changes `speechSynthesis` / `webkitSpeechRecognition` for a
  web page in a way that needs a code change, so the engine stays as it is. Re-test on a real device when iOS 27 ships widely.
- **Audio session**: Web Audio is on the quiet *ambient* channel (muted by the side switch) unless
  `navigator.audioSession.type = 'playback'` (Safari 16.4+, still WebKit-only; W3C Audio Session draft) — `Audio.unlock()`
  (lead) sets it. While the mic listens `voice.js` switches to `'play-and-record'` and restores the previous type afterwards
  (otherwise speech goes to the earpiece / gets quiet). The pot bongs are synthesized Web Audio, so this matters most here.
- **First utterance inside a gesture**: iOS speaks nothing until a `speak()` happens inside a user gesture. `unlock()` in the
  first `pointerup`/`touchend`/`click` speaks a silent `' '`; a line refused with `not-allowed` is kept and spoken on the next
  `unlock()`; lines queued before the first tap are re-timestamped (not "stale").
- **Vietnamese voice "Linh"**: built into iOS/iPadOS (vi-VN), so `getVoices()` lists it even when nothing was downloaded;
  `voice.js` sets `utterance.voice` by name. Better one: **Settings › Accessibility › Spoken Content › Voices › Vietnamese**
  (Linh Enhanced if offered). iOS 26 regression: the voice chosen in Spoken Content is ignored by web speech and downloaded
  Enhanced voices are often missing from `getVoices()` — so we never rely on the default voice. `hasVoice('vi') === false`
  (no vi voice at all, e.g. some Android / desktop browsers) → show `ui.voiceMissing`.  Keep sound words short:
  Samantha stretches long letter runs ("BONNNG" is fine, "grrrr" is not) into spelled letters on some iOS versions.
- **Speech recognition** (`webkitSpeechRecognition`) works in Safari tabs only when **Siri & Dictation** are enabled (it
  usually needs a network) and is **missing in Home-Screen (standalone) mode** → `canListen()` false there; `not-allowed`
  turns it off for the session. Vietnamese recognition (`vi-VN`) works but often returns words without diacritics or with the
  wrong tone ("con vit", "ga mai", "chuot") — the matcher compares stripped forms too, and every animal's stripped forms
  are unique (tested). Apple's on-device SpeechAnalyzer (iOS 26) is
  native-only. The mic is optional: **tap answers always work**; main hides the mic when `!canListen()`.
- Reported WebKit hang: `start()` after an `<audio>` element played may never fire events → we never use `<audio>`, create a
  fresh recognizer per `listen()`, and a 7 s timeout always resolves.
- After backgrounding, the synthesizer can stay paused: on `visibilitychange` back we `cancel()` + `resume()`.
- iPadOS reports a desktop UA: detected via `MacIntel` + `maxTouchPoints > 1`. No regex look-behind in these files (iOS < 16.4).
Sources: MDN `AudioSession.type`; W3C Audio Session WD; Apple Developer Forums thread 804648 ("AVSpeechSynthesisVoice ignores
user-selected voices in iOS 26"), 840302 (SFSpeechRecognizer on iOS 26.4/26.5 simulators), 835921 (phonetic pronunciations
in iOS 27 beta 1); Safari 27 release notes (developer.apple.com/documentation/safari-release-notes); Apple support "Hear
iPhone speak the screen" (Spoken Content).

## 4. Input (`KB.Input`) — one-finger TAP / SWIPE
```js
const detach = KB.Input.attach(canvas, {
  toLogical: (clientX, clientY) => ({ x, y }),   // CSS client px → logical world px (your function returns the object)
  down:   (x, y, ev) => world.pointerDown(x, y), // press on a pot → it is struck at once (bong + judged first contact)
  move:   (x, y, ev) => world.pointerMove(x, y), // EVERY move of that finger, in order (swipe segments strike pots)
  up:     (x, y, ev) => world.pointerUp(x, y),   // end of the gesture
  cancel: ()         => world.cancelDrag(),      // pointercancel, blur, hidden, rotation → the gesture ends, no more strikes
  hover:  (x, y)     => {}                       // optional, mouse without a button
});
detach.cancel();    // main: on resize / rotation / pause → one cancel(), the rest of that finger is dropped
detach.isActive();  // a finger (or mouse button) is down
detach();           // remove all listeners
```
**Signature: `down(x, y, ev)`, `move(x, y, ev)`, `up(x, y, ev)`, `cancel()` — two NUMBERS in logical px, then the raw
event. Never a point object** (the Dino Nest Sort pitfall: `p => world.pointerDown(p.x, p.y)` strikes nothing). It is
documented in a box at the top of `input.js` and tested. Non-finite points are dropped; an `up` without a mappable point
becomes `cancel()`.
- **One active pointer.** `down` fires synchronously inside `pointerdown` (canvas `touch-action: none`, `preventDefault`,
  **pointer capture**) — the pot bongs with no tap delay, which matters for beat mode (a fast second tap is a new
  `pointerdown`, so every beat ≥ `beatGap` 0.2 s reaches the world; there is no double-tap zoom: `kidProof`). Every
  `pointermove` of that finger reaches `move` synchronously and unthrottled (tested: a 60-move swipe arrives complete and in
  order, the release point far outside the canvas still reaches `up`), `up` arrives exactly once — also when lifted over the
  HUD / bubble (capture + window fallback, no double delivery). iOS sends one move per frame, so a fast swipe jumps 40–80 px
  between moves: the world tests the **segment** from the previous point against each drum's hit circle, not just the point.
- **Extra fingers are ignored** (a resting second hand never strikes a second drum or restarts the gesture — and never adds
  a beat). Recovery when the active finger is known to be gone (iOS swallowed its `pointerup`): a new `isPrimary` touch, a
  mouse press replacing a touch, the touch-fallback's active touch missing from `e.touches`, or silence ≥ `Input.STALE_MS`
  (6 s; only checked when another finger presses) → `cancel()` for the old, `down()` for the new.
- `pointercancel` (canvas or window), `lostpointercapture` while down, window `blur`, page hidden → `cancel()` once.
- Targets `button, .screen, #hud, .no-game-input` (`Input.IGNORE`) are skipped on press. Touch + mouse fallback when
  `PointerEvent` is missing. A throwing handler is caught and logged.
- `kidProof()` (idempotent): blocks pinch (`gesturestart`), double-tap zoom, long-press callout / selection / image drag,
  rubber-band & pull-to-refresh, context menu, Ctrl/⌘ zoom and refresh keys.
- `holdButton(el, ms = Input.HOLD_MS (2000), onDone, onProgress(p 0..1))` → `off()`: the parent gate; a quick tap or
  sliding off does nothing.
- Functional QA must drive **real CDP touch events** (taps on a pot, N quick taps on the big pot for a beat step, a ≥ 10-move
  swipe across the pots for the song) — the bot calls `world.pointerDown/Move/Up` directly and proves nothing about fingers.

## 5. Adding a language / a thing
- New animal: `ANIMALS`, `NAMES.*.animal|word|sound`, `WORDS.*.animal`, `WORD_LIST`, run the test.
- New pot kind: `DRUM_KINDS`, `drumPhrase`, `kvRaw`, `thingFromName`, `sayRight` / `sayWrong` branches, the test sweep.
- New language: `LANGS`, `NAMES[xx]` (all kinds incl. sounds), `ITEMS`, `RUN`, `timesWord`, `NUM`, `NUM_ALT`, letters,
  `WORDS[xx]`, `WORD_LIST[xx]`, a complete `STR[xx]` (identical key set and params — tested), `CHILD_FALLBACK[xx]`,
  `drumPhrase` word order; `voice.js`: `LANG_TAG`, `PREFERRED`.
