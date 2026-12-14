# High-speed playtest — Kiki's Candy Cards (2026-12-14)
810 headless sessions (10 drivers × ages 3–7 × EN/VI × 4 viewports + absent child) and a browser run at ×8 per age:
**0 stuck, 0 NaN, 0 errors**, 0 Kiki-crowding in 295 k checks, smallest card 114 px. Typical child: age 3 session 387 s
(p90 416), age 4 369 s (p90 389), max all ages 427 s (≤ 8 min ✓); toddler chapters 91–95 s (60–100 s ✓). Slow dreamy
3-year-old model exceeds both (rounds ≈ 31 s from slow reactions; info only). The new **deal** costs ≈ 1 s a round
(4.6 % of a session). ≈ 60 000 spammer taps during locked phases (intro/scroll/deal/peek/hide/cheer) turned no card.
Age-4 chapter 1 is easy but not trivial (typical 0.5 mismatches/round, 90 % three-star).
**Applied** CONFIG change: `dealStagger 0.09 → 0.07`, `dealAir [0.45,0.55] → [0.40,0.50]`, `dealPeekDelay 0.25 → 0.12`,
`scrollSettle 0.15 → 0.08`, `peekByAge 3: 2.8 → 2.4, 4: 2.2 → 2.0` → deal 1.1 → 0.8 s a round, waiting share
27 → 25 %, typical age-3 chapter 95 → 93 s, same mismatch rates. Rejected: `easyFirstMaxAge 3`, faster scroll.
Tools: `tests/sim/pt_deal.js`, `tests/sim/pt_speed_browser.js`.
