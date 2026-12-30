## Speech queue playtest "base" — real i18n text, voice.js queue rules, 12.5 chars/s

| age | model | sessions | lines said / min | Kai speaking % of time | prompt start latency mean / p90 (s) | longest silence while child can tap (s, p90) | cut % (all) | dropped+stale % (all) | worst kinds (cut / dropped %) |
|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 80 | 32.9 | 55 | 1.60 / 2.77 | 8 | 40.6 | 5.7 | weather 55/45, gather 100/0, hint 4/96, idle 100/0 |
| 3 | slow3 | 80 | 25.3 | 56 | 1.69 / 3.00 | 9 | 33.5 | 2.5 | weather 55/45, gather 100/0, hint 3/97, wrong 94/1 |
| 3 | bot0.8 | 80 | 39.9 | 52 | 1.19 / 2.07 | 0 | 41.0 | 11.4 | weather 55/45, gather 100/0, talkIntro 29/71, wrong 34/66 |
| 3 | spammer | 80 | 48.1 | 49 | 1.20 / 2.23 | 0 | 37.9 | 24.5 | weather 55/45, gather 100/0, wrong 34/66, hint 2/98 |
| 3 | kaiSand | 80 | 29.8 | 44 | 0.19 / 0.07 | 10 | 44.1 | 13.9 | weather 55/45, gather 100/0, hint 0/100, talkIntro 89/7 |
| 4 | typical | 80 | 33.5 | 54 | 1.64 / 2.80 | 8 | 40.7 | 9.6 | weather 57/43, gather 100/0, hint 5/95, idle 100/0 |
| 4 | slow3 | 80 | 24.1 | 57 | 1.87 / 3.10 | 9 | 33.7 | 2.9 | weather 57/43, gather 100/0, hint 7/93, wrong 94/0 |
| 4 | bot0.8 | 80 | 39.7 | 50 | 1.33 / 2.57 | 0 | 41.4 | 14.6 | weather 57/43, gather 100/0, wrong 31/69, talkIntro 20/80 |
| 4 | spammer | 80 | 51.1 | 45 | 1.49 / 2.80 | 0 | 39.2 | 30.2 | weather 57/43, gather 100/0, wrong 45/55, hint 2/98 |
| 4 | kaiSand | 80 | 29.2 | 43 | 0.21 / 0.07 | 11 | 45.1 | 15.2 | weather 56/44, gather 100/0, hint 0/100, idle 57/37 |
| 5 | typical | 80 | 35.0 | 50 | 1.55 / 2.63 | 9 | 42.2 | 13.5 | weather 56/44, gather 100/0, idle 100/0, hint 1/99 |
| 5 | slow3 | 80 | 22.1 | 55 | 1.97 / 3.10 | 9 | 32.8 | 3.6 | weather 56/44, gather 100/0, hint 10/90, wrong 90/0 |
| 5 | bot0.8 | 80 | 39.4 | 48 | 1.40 / 2.57 | 0 | 42.9 | 16.8 | weather 56/44, gather 100/0, wrong 38/62, hint 0/100 |
| 5 | spammer | 80 | 55.3 | 38 | 1.66 / 3.03 | 0 | 41.9 | 35.8 | weather 56/44, gather 100/0, wrong 57/43, empty 45/55 |
| 5 | kaiSand | 80 | 28.2 | 41 | 0.21 / 0.07 | 13 | 45.2 | 17.0 | weather 56/44, gather 100/0, hint 0/100, talkIntro 91/2 |
| 6 | typical | 80 | 36.2 | 50 | 1.46 / 2.30 | 9 | 42.5 | 14.0 | weather 74/26, gather 100/0, hint 6/94, idle 100/0 |
| 6 | slow3 | 80 | 21.2 | 54 | 1.77 / 2.63 | 9 | 31.0 | 3.0 | weather 74/26, gather 100/0, hint 16/84, wrong 86/0 |
| 6 | bot0.8 | 80 | 39.2 | 50 | 1.43 / 2.30 | 0 | 43.5 | 15.1 | weather 74/26, gather 100/0, talkIntro 54/46, hint 2/98 |
| 6 | spammer | 80 | 56.7 | 33 | 1.60 / 2.57 | 0 | 45.7 | 35.3 | weather 74/26, gather 100/0, wrong 64/36, hint 1/99 |
| 6 | kaiSand | 80 | 27.9 | 41 | 0.21 / 0.07 | 13 | 44.5 | 17.1 | weather 74/26, gather 100/0, hint 0/100, idle 61/32 |
| 7 | typical | 80 | 37.2 | 46 | 1.50 / 2.23 | 8 | 42.5 | 17.9 | weather 88/13, gather 100/0, hint 9/91, idle 100/0 |
| 7 | slow3 | 80 | 21.2 | 55 | 1.91 / 2.63 | 9 | 32.1 | 2.8 | weather 88/13, gather 100/0, hint 18/82, idle 84/0 |
| 7 | bot0.8 | 80 | 39.2 | 49 | 1.54 / 2.40 | 0 | 43.4 | 17.2 | weather 88/13, gather 100/0, talkIntro 50/50, hint 1/99 |
| 7 | spammer | 80 | 56.8 | 34 | 1.71 / 2.57 | 0 | 44.8 | 36.3 | weather 88/13, gather 100/0, wrong 62/38, hint 1/99 |
| 7 | kaiSand | 80 | 27.7 | 41 | 0.22 / 0.07 | 13 | 45.9 | 17.2 | weather 87/13, gather 100/0, hint 0/100, idle 59/34 |

### All sessions, per line kind

| kind | said | finished % | cut % | dropped % | stale % |
|---|---|---|---|---|---|
| prompt | 148534 | 30 | 50.9 | 19.1 | 0.0 |
| count | 85233 | 93 | 6.7 | 0.0 | 0.0 |
| found | 81193 | 69 | 31.0 | 0.0 | 0.0 |
| wrong | 42390 | 2 | 60.5 | 37.4 | 0.0 |
| gather | 28411 | 0 | 100.0 | 0.0 | 0.0 |
| party | 28385 | 22 | 77.3 | 0.4 | 0.0 |
| hint | 26470 | 0 | 1.3 | 98.7 | 0.0 |
| empty | 18908 | 0 | 48.9 | 51.1 | 0.0 |
| idle | 13068 | 7 | 62.5 | 30.3 | 0.0 |
| chapter | 7966 | 66 | 34.3 | 0.0 | 0.0 |
| weather | 7966 | 0 | 65.7 | 34.3 | 0.0 |
| talkIntro | 7940 | 13 | 59.9 | 27.1 | 0.0 |
| surprise | 7642 | 32 | 26.3 | 39.6 | 1.7 |
| talkRight | 4679 | 100 | 0.0 | 0.0 | 0.0 |
| talkWrong | 3261 | 100 | 0.0 | 0.0 | 0.0 |
| done | 1974 | 0 | 0.0 | 0.0 | 0.0 |
| critterTap | 1492 | 30 | 34.8 | 35.0 | 0.3 |

### Who cuts / drops whom (top 14)

- prompt cut by found: 34370
- prompt cut by prompt: 34018
- gather cut by count: 28411
- prompt drop by found: 21128
- party cut by gather: 19785
- found cut by found: 16048
- hint drop by prompt: 13068
- wrong cut by found: 10331
- wrong cut by wrong: 9323
- prompt drop by prompt: 6614
- wrong drop by found: 6528
- wrong cut by empty: 5975
- empty cut by wrong: 5925
- prompt cut by wrong: 5563

### First cut example per kind

- **chapter**: Chapter 1. Counting Starfish  ⟵ by gather
- **gather**: Mình chơi trốn tìm nhé!  ⟵ by count
- **prompt**: Bé ơi, tìm tấm bảng có 5 con sao biển nhé!  ⟵ by prompt
- **party**: Hoan hô! A-hoi, nhảy điệu kho báu nào!  ⟵ by gather
- **found**: Một, hai, ba, bốn, năm con sao biển! Tìm thấy rồi!  ⟵ by prompt
- **talkIntro**: Giờ trò chuyện! Rồng Kai hỏi bé nhé. Có mấy con sao biển nào?  ⟵ by talkWrong
- **count**: Ba! Kai đi tìm đây!  ⟵ by prompt
- **wrong**: Hì hì! Đây là con khỉ có ba con sao biển nè. Bé tìm hai con sao biển nào!  ⟵ by empty
- **weather**: A-hoi! Đảo Hải Tặc hôm nay nắng đẹp quá!  ⟵ by gather
- **critterTap**: Snip snap! You found the crab! Wow!  ⟵ by prompt
- **surprise**: Nhìn kìa! Hai bạn tinh nghịch đang đổi chỗ đó!  ⟵ by prompt
- **idle**: Bé ơi, chạm chỗ trốn để xem nào! Bạn nào có 2 con sao biển?  ⟵ by found
- **hint**: Look! That clue is bouncing!  ⟵ by wrong
- **empty**: Sột soạt! Chỉ có cát thôi!  ⟵ by wrong

_202 s wall_
