# Zuzu's Treehouse Beat — per-floor (isolated) study, `node tests/sim/gravity.js --runs 60`

Each floor started fresh (buzz 0.6). ² = lap 1 (+8 BPM, same apex, heavier g).

## baseline

Overrides: `{"easy":{},"normal":{},"hard":{}}`

Normal physics: F1 84 BPM, flight 1.43 s, g 1.44 · F2 92 BPM, flight 1.96 s, g 1.08 · F3 100 BPM, flight 1.20 s, g 1.60 · F4 104 BPM, flight 2.31 s, g 0.81 · F5 92 BPM, flight 1.30 s, g 1.73 · F6 100 BPM, flight 1.80 s, g 1.28 · F7 108 BPM, flight 1.11 s, g 1.87 · F8 112 BPM, flight 2.14 s, g 0.94

### clear rate

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 100 % | 100 % | 100 % | 98 % | 97 % | 100 % | 100 % | 100 % |
| normal · floatyReader | 100 % | 92 % | 98 % | 23 % | 100 % | 82 % | 97 % | 10 % |
| normal · heavyReader | 100 % | 100 % | 43 % | 100 % | 80 % | 100 % | 7 % | 98 % |
| normal · kid6n | 100 % | 88 % | 70 % | 50 % | 83 % | 62 % | 63 % | 23 % |
| normal · kid6 | 100 % | 93 % | 87 % | 72 % | 83 % | 62 % | 48 % | 37 % |
| normal · casual | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| easy · kid4 | 100 % | 98 % | 95 % | 92 % | 100 % | 93 % | 82 % | 73 % |
| easy · toddler3 | 100 % | 30 % | 10 % | 3 % | 28 % | 7 % | 0 % | 0 % |
| easy · floatyReader | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| easy · heavyReader | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| hard · casual | 93 % | 82 % | 73 % | 62 % | 72 % | 55 % | 52 % | 35 % |
| hard · floatyReader | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| hard · heavyReader | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| hard · veteran | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |

### accuracy

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 81 % | 82 % | 82 % | 82 % | 80 % | 82 % | 81 % | 82 % |
| normal · floatyReader | 82 % | 72 % | 82 % | 61 % | 82 % | 72 % | 81 % | 61 % |
| normal · heavyReader | 81 % | 84 % | 63 % | 83 % | 72 % | 84 % | 58 % | 81 % |
| normal · kid6n | 76 % | 74 % | 70 % | 66 % | 74 % | 70 % | 70 % | 65 % |
| normal · kid6 | 77 % | 74 % | 73 % | 71 % | 74 % | 69 % | 67 % | 66 % |
| normal · casual | 92 % | 92 % | 91 % | 91 % | 91 % | 91 % | 91 % | 91 % |
| easy · kid4 | 67 % | 65 % | 61 % | 57 % | 67 % | 59 % | 56 % | 55 % |
| easy · toddler3 | 36 % | 34 % | 32 % | 28 % | 36 % | 32 % | 30 % | 31 % |
| easy · floatyReader | 92 % | 89 % | 92 % | 83 % | 94 % | 90 % | 92 % | 82 % |
| easy · heavyReader | 92 % | 94 % | 83 % | 94 % | 88 % | 93 % | 77 % | 91 % |
| hard · casual | 84 % | 82 % | 79 % | 78 % | 81 % | 79 % | 78 % | 77 % |
| hard · floatyReader | 49 % | 45 % | 53 % | 34 % | 51 % | 46 % | 52 % | 37 % |
| hard · heavyReader | 48 % | 54 % | 36 % | 54 % | 41 % | 56 % | 32 % | 52 % |
| hard · veteran | 99 % | 98 % | 98 % | 98 % | 98 % | 98 % | 98 % | 98 % |

### chord coins missed (share of chord coins)

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 0 % | 0 % | 21 % | 22 % | 26 % | 24 % | 22 % | 22 % |
| normal · floatyReader | 0 % | 0 % | 23 % | 21 % | 22 % | 28 % | 21 % | 19 % |
| normal · heavyReader | 0 % | 0 % | 27 % | 21 % | 30 % | 22 % | 17 % | 21 % |
| normal · kid6n | 0 % | 0 % | 35 % | 35 % | 38 % | 37 % | 35 % | 28 % |
| normal · kid6 | 0 % | 0 % | 31 % | 31 % | 30 % | 30 % | 27 % | 28 % |
| normal · casual | 0 % | 0 % | 17 % | 17 % | 16 % | 15 % | 17 % | 16 % |
| hard · casual | 0 % | 22 % | 20 % | 18 % | 18 % | 19 % | 16 % | 16 % |
| hard · floatyReader | 0 % | 8 % | 8 % | 3 % | 7 % | 6 % | 6 % | 4 % |
| hard · heavyReader | 0 % | 11 % | 6 % | 6 % | 5 % | 9 % | 4 % | 7 % |
| hard · veteran | 0 % | 5 % | 5 % | 4 % | 4 % | 5 % | 4 % | 5 % |

### share of all misses that are chord coins

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 0 % | 0 % | 20 % | 21 % | 23 % | 24 % | 18 % | 17 % |
| normal · floatyReader | 0 % | 0 % | 22 % | 16 % | 22 % | 21 % | 19 % | 16 % |
| normal · heavyReader | 0 % | 0 % | 18 % | 20 % | 21 % | 23 % | 18 % | 15 % |
| normal · kid6n | 0 % | 0 % | 24 % | 21 % | 29 % | 28 % | 25 % | 19 % |
| normal · kid6 | 0 % | 0 % | 21 % | 21 % | 23 % | 23 % | 21 % | 18 % |
| normal · casual | 0 % | 0 % | 35 % | 29 % | 31 % | 31 % | 30 % | 23 % |
| hard · casual | 0 % | 26 % | 20 % | 17 % | 24 % | 22 % | 17 % | 11 % |
| hard · floatyReader | 0 % | 18 % | 15 % | 8 % | 18 % | 15 % | 14 % | 10 % |
| hard · heavyReader | 0 % | 23 % | 15 % | 10 % | 14 % | 19 % | 10 % | 12 % |
| hard · veteran | 0 % | 38 % | 29 % | 20 % | 33 % | 27 % | 27 % | 23 % |

## proposed

Overrides: `{"easy":{"missCost":0.035,"densStart":[1.2,1.4,1.8,2.2]},"normal":{"chordsFrom":4,"densStart":[1.5,1.8,2.1,2.4],"missCost":0.07,"firstLevelCostMul":0.57},"hard":{}}`

Normal physics: F1 84 BPM, flight 1.43 s, g 1.44 · F2 92 BPM, flight 1.96 s, g 1.08 · F3 100 BPM, flight 1.20 s, g 1.60 · F4 104 BPM, flight 2.31 s, g 0.81 · F5 92 BPM, flight 1.30 s, g 1.73 · F6 100 BPM, flight 1.80 s, g 1.28 · F7 108 BPM, flight 1.11 s, g 1.87 · F8 112 BPM, flight 2.14 s, g 0.94

### clear rate

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 100 % | 100 % | 100 % | 100 % | 98 % | 100 % | 100 % | 100 % |
| normal · floatyReader | 100 % | 97 % | 100 % | 52 % | 100 % | 97 % | 97 % | 32 % |
| normal · heavyReader | 100 % | 100 % | 70 % | 100 % | 93 % | 100 % | 17 % | 98 % |
| normal · kid6n | 100 % | 93 % | 98 % | 83 % | 95 % | 85 % | 80 % | 57 % |
| normal · kid6 | 100 % | 97 % | 97 % | 90 % | 92 % | 77 % | 70 % | 57 % |
| normal · casual | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| easy · kid4 | 100 % | 100 % | 100 % | 98 % | 100 % | 97 % | 97 % | 90 % |
| easy · toddler3 | 100 % | 58 % | 18 % | 13 % | 47 % | 20 % | 10 % | 5 % |
| easy · floatyReader | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| easy · heavyReader | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| hard · casual | 93 % | 82 % | 73 % | 62 % | 72 % | 55 % | 52 % | 35 % |
| hard · floatyReader | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| hard · heavyReader | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| hard · veteran | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |

### accuracy

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 81 % | 82 % | 83 % | 84 % | 80 % | 82 % | 81 % | 83 % |
| normal · floatyReader | 82 % | 72 % | 83 % | 62 % | 82 % | 74 % | 81 % | 63 % |
| normal · heavyReader | 81 % | 84 % | 65 % | 84 % | 73 % | 84 % | 58 % | 81 % |
| normal · kid6n | 76 % | 74 % | 75 % | 70 % | 75 % | 71 % | 71 % | 65 % |
| normal · kid6 | 77 % | 74 % | 75 % | 74 % | 74 % | 70 % | 69 % | 67 % |
| normal · casual | 92 % | 92 % | 93 % | 93 % | 91 % | 91 % | 91 % | 91 % |
| easy · kid4 | 67 % | 65 % | 63 % | 57 % | 67 % | 61 % | 59 % | 57 % |
| easy · toddler3 | 36 % | 35 % | 33 % | 30 % | 37 % | 31 % | 31 % | 32 % |
| easy · floatyReader | 92 % | 90 % | 92 % | 83 % | 94 % | 90 % | 92 % | 82 % |
| easy · heavyReader | 92 % | 94 % | 83 % | 94 % | 88 % | 94 % | 79 % | 92 % |
| hard · casual | 84 % | 82 % | 79 % | 78 % | 81 % | 79 % | 78 % | 77 % |
| hard · floatyReader | 49 % | 45 % | 53 % | 34 % | 51 % | 46 % | 52 % | 37 % |
| hard · heavyReader | 48 % | 54 % | 36 % | 54 % | 41 % | 56 % | 32 % | 52 % |
| hard · veteran | 99 % | 98 % | 98 % | 98 % | 98 % | 98 % | 98 % | 98 % |

### chord coins missed (share of chord coins)

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 0 % | 0 % | 0 % | 0 % | 27 % | 24 % | 23 % | 21 % |
| normal · floatyReader | 0 % | 0 % | 0 % | 0 % | 22 % | 29 % | 23 % | 26 % |
| normal · heavyReader | 0 % | 0 % | 0 % | 0 % | 30 % | 22 % | 23 % | 23 % |
| normal · kid6n | 0 % | 0 % | 0 % | 0 % | 40 % | 41 % | 36 % | 32 % |
| normal · kid6 | 0 % | 0 % | 0 % | 0 % | 31 % | 35 % | 34 % | 31 % |
| normal · casual | 0 % | 0 % | 0 % | 0 % | 16 % | 15 % | 15 % | 17 % |
| hard · casual | 0 % | 22 % | 20 % | 18 % | 18 % | 19 % | 16 % | 16 % |
| hard · floatyReader | 0 % | 8 % | 8 % | 3 % | 7 % | 6 % | 6 % | 4 % |
| hard · heavyReader | 0 % | 11 % | 6 % | 6 % | 5 % | 9 % | 4 % | 7 % |
| hard · veteran | 0 % | 5 % | 5 % | 4 % | 4 % | 5 % | 4 % | 5 % |

### share of all misses that are chord coins

| cell | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout | Root Hollow ² | Vine Lounge ² | Rain Deck ² | Moon Lookout ² |
|---|---|---|---|---|---|---|---|---|
| normal · beatReader | 0 % | 0 % | 0 % | 0 % | 23 % | 24 % | 20 % | 18 % |
| normal · floatyReader | 0 % | 0 % | 0 % | 0 % | 22 % | 20 % | 24 % | 17 % |
| normal · heavyReader | 0 % | 0 % | 0 % | 0 % | 21 % | 23 % | 18 % | 19 % |
| normal · kid6n | 0 % | 0 % | 0 % | 0 % | 30 % | 27 % | 24 % | 21 % |
| normal · kid6 | 0 % | 0 % | 0 % | 0 % | 23 % | 24 % | 23 % | 20 % |
| normal · casual | 0 % | 0 % | 0 % | 0 % | 31 % | 31 % | 29 % | 30 % |
| hard · casual | 0 % | 26 % | 20 % | 17 % | 24 % | 22 % | 17 % | 11 % |
| hard · floatyReader | 0 % | 18 % | 15 % | 8 % | 18 % | 15 % | 14 % | 10 % |
| hard · heavyReader | 0 % | 23 % | 15 % | 10 % | 14 % | 19 % | 10 % | 12 % |
| hard · veteran | 0 % | 38 % | 29 % | 20 % | 33 % | 27 % | 27 % | 23 % |

