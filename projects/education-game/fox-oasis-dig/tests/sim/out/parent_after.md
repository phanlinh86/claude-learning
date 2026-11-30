# hs_parent after — 100 sessions (0 failed), config {}, patch '' (12 s)

### A. Pace, help, stars

| model | age | n | done % | aborted (round > 300 s) | session min (p90, max) | chapter s [p10–p90] | round s (p90, max) | rounds > 120 s | hint rounds % (hints/round) | assist rounds % (/round) | stars 3/2/1 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| sameWrong | 3 | 20 | 100.0 | 0 | 6.8 (7.1, 7.1) | 100.7 [96.1–105.1] | 21.1 (22.1, 40.8) | 0 | 100.0 (1.03) | 100.0 (1.03) | 0.0/100.0/0.0 |
| sameWrong | 4 | 20 | 100.0 | 0 | 6.2 (6.4, 6.4) | 91.2 [77.9–98.7] | 19.7 (35.3, 41.0) | 0 | 72.4 (0.83) | 72.4 (0.83) | 27.6/68.6/3.8 |
| sameWrong | 5 | 20 | 100.0 | 0 | 7.1 (7.2, 7.2) | 104.5 [84.3–113.8] | 26.5 (38.1, 40.0) | 0 | 69.2 (1.15) | 69.2 (1.15) | 30.8/44.2/25.0 |
| sameWrong | 6 | 20 | 100.0 | 0 | 6.8 (6.9, 6.9) | 100.2 [83.0–107.6] | 25.1 (35.9, 37.8) | 0 | 69.2 (1.15) | 69.2 (1.15) | 30.8/40.4/28.8 |
| sameWrong | 7 | 20 | 100.0 | 0 | 6.4 (6.5, 6.5) | 93.6 [71.3–103.5] | 23.0 (33.9, 36.4) | 0 | 69.6 (1.15) | 69.2 (1.15) | 25.0/46.9/28.1 |

### B. Dig + waiting after the step's last right tap (s)

| model | age | tap → 1st gust | tap → reveal (alone, p90) | tap → judged | WAIT → next step answerable / its prompt spoken | WAIT → next round answerable / prompt spoken | parts: dig · judge · fountain+float · askGap (step) · cheer+clear+enter (round) | watching % of round time |
|---|---|---|---|---|---|---|---|---|
| sameWrong | 3 | 0.40 | 0.90 (0.90) | 1.31 | 3.40 / 7.46 (n 8) | 7.31 / 9.85 (n 226) | 0.85 · 0.47 · 1.50 · 0.59 · 4.50 | 36.5 |
| sameWrong | 4 | 0.39 | 1.09 (1.27) | 1.48 | 3.68 / 6.98 (n 30) | 7.56 / 10.10 (n 210) | 1.05 · 0.46 · 1.50 · 0.60 · 4.56 | 43.7 |
| sameWrong | 5 | 0.39 | 1.07 (1.27) | 1.47 | 3.69 / 7.46 (n 120) | 7.63 / 10.08 (n 180) | 1.07 · 0.46 · 1.50 · 0.60 · 4.64 | 41.0 |
| sameWrong | 6 | 0.39 | 1.07 (1.27) | 1.47 | 3.68 / 8.27 (n 120) | 7.66 / 10.71 (n 180) | 1.06 · 0.46 · 1.50 · 0.60 · 4.68 | 43.4 |
| sameWrong | 7 | 0.39 | 1.27 (1.27) | 1.57 | 3.66 / 8.43 (n 120) | 7.70 / 10.69 (n 180) | 1.11 · 0.46 · 1.50 · 0.59 · 4.63 | 45.2 |

### C. Taps by phase (count · % with no feedback at all) and voice

| model | age | taps / min | ignored % | answerable | digging | finishing | enter | pounce | clear | other | lines / min | talk time % | top line kinds / min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sameWrong | 3 | 19.9 | 0.0 | 2238 · 0.0 | 484 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 25.3 | 80.9 | already 5.7, prompt 2.9, hint 2.3, assist 2.3, found 2.3, wrong 2.2, praise 2.2 |
| sameWrong | 4 | 22.8 | 0.0 | 1955 · 0.0 | 874 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 25.4 | 76.5 | already 4.1, prompt 3.2, praise 2.3, count 1.9, hint 1.9, assist 1.9, found 1.9 |
| sameWrong | 5 | 26.7 | 0.0 | 2752 · 0.0 | 1030 · 0.0 | 1 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 25.5 | 77.3 | already 4.7, prompt 3.2, count 2.2, hint 2.1, assist 2.1, found 2.1, praise 1.8 |
| sameWrong | 6 | 28.4 | 0.0 | 2763 · 0.0 | 1105 · 0.0 | 1 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 26.4 | 80.7 | already 4.6, prompt 3.4, count 2.4, hint 2.2, assist 2.2, found 2.2, praise 1.9 |
| sameWrong | 7 | 28.9 | 0.0 | 2634 · 0.0 | 1046 · 0.0 | 1 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 0 · 0.0 | 26.9 | 81.7 | already 4.7, prompt 3.6, hint 2.4, found 2.4, assist 2.4, wrong 2.1, praise 2.0 |
