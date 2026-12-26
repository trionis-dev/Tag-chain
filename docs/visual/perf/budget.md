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
- The check reads a few points of each section, not every metre. It does not cover the Comic look or the dawn.

Phone numbers are in [results](results.md); the 30-minute session on a phone is still to be done.
