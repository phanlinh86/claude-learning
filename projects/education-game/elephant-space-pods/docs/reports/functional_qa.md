# Functional QA — Popo's Star Pods (2026-12-10)

Suite: `node tests/e2e/functional.js` (headless Chromium, Playwright `isMobile/hasTouch`, real CDP touch; iPhone 393×852 @3,
852×393, iPad 820×1180 / 1180×820 @2).

## Result
- First run (Bao's unchanged suite): **453/464**; all 11 failures were the old title/logo/"Bảo" expectations, not game bugs.
- After updating the test file: **473/473 PASS, exit 0** (21 groups, 415 s).

## Test-file changes (tests/e2e/functional.js only)
1. boot ×4, lang, flags: logo/title now expected "Popo's" / "Star Pods" (EN) and "Voi Popo" / "Tìm Đôi Tàu Sao" (VI),
   instead of "Bao's Dino Stones" / "Gấu Trúc Bảo".
2. lang: the "Bao → Bảo" spoken-respelling check now checks VOICE.md §0's rule: display text and `Voice.log` say "Popo";
   `Voice.spoken('vi')` sends "Pô Pô"; "Bao nhiêu" is kept; EN keeps "Popo".
3. `badText()` now also rejects the old theme's words (Bao (not "Bao nhiêu") / Bảo / stone / dino / dig / valley / panda / gấu trúc /
   khủng long / thung lũng / hòn đá / fossil / fern / dragonfly / pterosaur / geode). It matches whole words and handles Vietnamese
   letters. Every bubble, Talk and voice-log check uses it, including all 10 bot sessions.
4. New `theme` group (en + vi): every raw i18n string (all keys), all DOM text plus aria-label/title/alt on the title, settings,
   play and pause screens, `document.title`, the web manifest, and the voice log after a real-touch match. Clean.

The float-twirl, idle bob and sx-turn needed no test changes: the hop apex, land, clack and layout checks pass with the new float profile.

## Covered and passing
Boot/title/no page scroll · language switch + persistence · parent gate (short tap does not open; hold opens) · settings
persistence, URL flags never saved · real touch on pods: match, mismatch, third tap, tap on an open pod, empty taps · Popo tap repeats
prompt · critters · Talk time by tap (incl. homes) · pause/resume, visibility pause · rotate mid-round (pods inside, no
overlap, taps work) · volume slider → settings/Audio/Voice, chain gain = vol×1.6, persists · bot sessions ages 3/4/5/6/7 ×
en/vi all finish (16 rounds, 50–52 stars) · zero console errors.

## Bugs
- No P1 or P2 bugs.
- **P3 (docs, not game):** `CLAUDE.md` still describes Bao's Dino Stones (title, goal, "bubble Bao/Bảo" rule). The lead should rewrite it.

## Not verified
Real iOS Safari TTS/mic. The volume slider touch-drag falls back to input events in headless Chromium.
