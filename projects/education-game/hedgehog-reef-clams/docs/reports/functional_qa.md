# Functional QA — Suri's Candy Cards (2026-12-14)
`node tests/e2e/functional.js`: **646 / 646 checks pass**, exit 0 (Playwright isMobile/hasTouch on iPhone 393×852 @3,
852×393 @3, iPad 820×1180 @2, 1180×820 @2; all card input by real touch).
Groups: boot, lang, gate (short tap does NOT open, 2 s hold opens), settings / flags (URL flags never saved, prefix `sc:`),
volume chain + persistence, phases, **axis** (left/right/top/bottom/corner/boundary/centre taps → axis + fdir; turn-back
keeps the axis, reverses fdir), **deal** (no taps during the deal, one deal + one land per card, timing, on-screen, under
the HUD, every card ends in its slot), **dealrotate** (rotate mid-deal ×4: snap to rest, no stuck phase), **hint**, pair,
mismatch, impatient third tap, Talk time, pause / visibility, rotate mid-round, critters, assets, theme words (no Popo /
pod / planet / space / rocket / station in EN or VI DOM text, voice log, i18n, manifest), bot sessions ages 3–7 EN + VI.
Zero console errors. Bugs: P1 none, P2 none. P3: README/CLAUDE.md still described Popo (fixed), stale comments (fixed).
