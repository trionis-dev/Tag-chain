# Runtime budget on the current route sets

`npm run budget` for Kyiv, and the same check with `--city lviv`, which had not been measured in full before. 2026-12-25, set
`city-26`, the build with pauses, long goals, the clearer fork and the sound changes. Chromium in a container, software rendering.

Every limit on memory and the scene passes in both cities on all three tiers.

| | Limit | Kyiv | Lviv |
|---|---:|---:|---:|
| Lite: JS and GPU memory, estimated | 150 MB | 46.9 MB | 47.5 MB |
| Medium | 256 MB | 145.5 MB | 147.5 MB |
| Max | 640 MB | 254.0 MB | 256.9 MB |
| Lite: heap growth, run 10 to run 50 | 1,024 KB | 574 KB | 636 KB |
| Medium | 1,024 KB | 560 KB | 565 KB |
| Max | 1,024 KB | 597 KB | 612 KB |
| Lite: triangles on a pavement | 15,000 | 13,008 | 14,584 |
| Medium | 60,000 | 52,578 | 54,362 |
| Max | 180,000 | 90,751 | 93,763 |
| Medium: live geometries | 64 | 61 | 61 |
| Medium: live textures | 32 | 29 | 31 |

- **Closest to a limit:** Lviv on Medium, one texture and three geometries short of it. A new texture for that city needs an old one
  to go, or a place in an atlas.
- **Frame time** passes on Lite (p95 17 to 19 ms of 33.3) and fails on Medium and Max (p95 53 and 106 to 123 ms of 16.7). There was
  no graphics card and other work ran beside the check, so this says nothing about a phone.
- The check reads a few points of each section, not every metre.

## The Comic look and the dawn

Measured on 2026-12-26, on the same set, with two options of the tool. Without them it measures the default run as before.

```
node tools/budget.mjs --style comic                       # the whole check in the Comic look
node tools/budget.mjs --dawn --city lviv                  # whole dawns, then 50 dawns for memory
node tools/budget.mjs --dawn --style comic --tier medium --scene
```

`--dawn` starts a runner half a minute before the end (`?debug&dawn`), lets the bot finish and reads every frame of four whole
dawns, each on a street of its own. The heap is read while a dawn plays; of the 50 dawns for growth each is skipped after a second.

The Comic look broke the triangle limits of Lite and Medium in both cities (up to 19,820 of 15,000 and 84,369 of 60,000). Its
lines on those tiers [now cost no triangles](../comic/README.md#lines-within-the-triangle-budget). With that, every memory and scene
limit passes:

| | Limit | Comic, Kyiv | Comic, Lviv | Dawn, Kyiv | Dawn, Lviv |
|---|---:|---:|---:|---:|---:|
| Lite: JS and GPU memory, estimated | 150 MB | 47.1 MB | 47.8 MB | 48.4 MB | 48.8 MB |
| Lite: heap growth, run 10 to run 50 | 1,024 KB | 558 KB | 528 KB | 632 KB | 534 KB |
| Lite: triangles, peak | 15,000 | 13,284 | 14,732 | 10,588 | 11,804 |
| Medium: JS and GPU memory, estimated | 256 MB | 146.5 MB | 148.3 MB | 146.4 MB | 148.6 MB |
| Medium: heap growth, run 10 to run 50 | 1,024 KB | 556 KB | 526 KB | 746 KB | 658 KB |
| Medium: triangles, peak | 60,000 | 57,022 | 57,018 | 31,079 | 43,459 |
| Max: JS and GPU memory, estimated | 640 MB | 257.2 MB | 260.2 MB | 254.3 MB | 257.7 MB |
| Max: heap growth, run 10 to run 50 | 1,024 KB | 589 KB | 504 KB | 522 KB | 659 KB |
| Max: triangles, peak | 180,000 | 153,804 | 164,736 | 62,603 | 88,933 |
| Medium: live geometries | 64 | 62 | 63 | 53 | 60 |
| Medium: live textures | 32 | 29 | 31 | 29 | 31 |

- The dawn in the Comic look, scene only: within every limit; its peaks were 12,264 triangles on Lite, 57,040 on Medium and
  143,510 on Max, all in Lviv. The streets are drawn at random, so another four dawns give other peaks.
- **Closest to a limit:** Lviv on Medium again, one geometry and one texture short of it in Comic.
- Of a dawn no frame times are taken. In Comic, with nothing else running, Lite had a p95 of 18.5 to 19.5 ms (limit 33.3) before
  and after the change, and Medium about 79 ms (limit 16.7), 84 before it. There was no graphics card, so this says nothing about
  a phone.

Phone numbers are in [results](results.md); the 30-minute session on a phone is still to be done.
