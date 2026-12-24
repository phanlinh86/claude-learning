# Functional QA — Bin's Jungle Blooms (2026-12-24)
`node tests/e2e/functional.js`: 734/734 checks pass (iPhone 393×852 @3 + 852×393, iPad 820×1180 + 1180×820 @2, touch).
Covered: boot, title, language switch (VI persists, `?lang=` never saved), parent gate (short tap / 1 s / slide-off never open; 2 s
opens), settings + volume persistence and audio chain, real touch taps (pair, mismatch, third tap, tap-not-a-drop, second finger
ignored), bloom / fold / droop / sprout timings, hint, tap Bin / bubble repeats, critters, Talk time by tap (EN + VI), pause/resume,
visibility pause, rotation mid-round / mid-scroll / mid-sprout, full bot sessions ages 3–7 × EN/VI, zero console errors, no 404s,
no forbidden (sea / clam / reef …) words in UI text, voice log or TTS text; VI speech keeps "Bin" (never "Su Ri").
No game bugs; fixed after the report: sprout landing now plays the sprout pop, stale comments, CLAUDE.md / README rewritten.
