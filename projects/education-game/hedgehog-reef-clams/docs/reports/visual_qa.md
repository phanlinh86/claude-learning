# Visual QA — Suri's Candy Cards (2026-12-14)
Every screen × 4 viewports × EN/VI, ages 3–7 × every topic, 4 seasons, the deal (sampled every 0.02 s), notch insets
(`node tests/visual/qa.js`). **P1: none** — Suri and the bubble never cover a card, HUD inside the safe areas, no clipped
text in either language, settings open through the real 2 s hold; flying deal cards never go off-screen or under the HUD;
the axis-x and axis-y flips show the edge thickness and the lean.
P2 (open, noted for a later pass): (1) iPhone portrait 2×4 rounds — the bubble hides the awning/sign; (2) iPhone cards are
capped at 200 logical px (≈ 109 CSS px) while the portrait counter cabinet takes ≈ 30 % of the height; (3) age 7 on
iPhone portrait (3×4) Suri sits in the empty bottom-left slots of the last row (30 px clear of every card).
P3: Talk-time colour choices showed butterflies under a flower question (**fixed**: the choices now show the same thing);
balloon string crosses the cards mid-swing (as in the earlier games, no taps possible then); lollipop touches the next
card's rim in narrow portrait gaps; white hen low contrast on cream; VI done title / mic button wrap on iPhone portrait;
stale "Bao" CSS comments (**fixed**). Answer-colour contrast on the cream face is carried by each face's own dark outline.
The portrait candy-counter cabinet (added after the first integration screenshot showed an empty panel) reads tidy and calm.
