# Gameplay street light · base 7c4a27c
Medium and Max photo runs use three reusable R8 projections for street, pavement and crossing.
The dry surface and direct-light shader code is shared with the slice. Crowd batches include instance transforms.
Wall shading estimates blockage from ground sun and height. The bake omits props, raised kerbs and adjoining roofs.
The last four metres fade to original light at every boundary. Bends, courtyards, parks and tunnels keep their prior materials.
Unready slots use the original light. Shader warmup completes before releasing the figures it references.
The tile module loads after the first gameplay draw. No changes to the simulation, recordings, tier limits or Lite visuals intended.
## Captures from d630fec
Medium [shade](street/medium-street-shade.jpg) · [sun](street/medium-crossing-sun.jpg) · [turn](street/medium-seam.jpg)
Max [shade](street/max-street-shade.jpg) · [sun](street/max-crossing-sun.jpg) · [turn](street/max-seam.jpg)
New tests/tiles.test.ts checks bounded reuse, seam deferral, cold and unsupported fallback, disposal and tier eligibility.
The earlier crossing checks on d630fec observed no new bakes, GPU resources or shader links on sampled seams.
The upstream Medium triangle cap rose from 45,000 to 60,000 with owner approval after the phone load ladder.
The ladder sustained 60 fps at 60,224 triangles and recorded 84 slow frames out of 300 at 88,486. See [decision](decision.md).
No existing tests or limits changed in the lighting branch relative to 7c4a27c.

## Local verification on f67decd
Clean install, type check, tests, production build, image hygiene and privacy passed.
Test Files 14 passed (14). Tests 114 passed (114). All three budget checks exited 0.
Retained growth after collection from run 5 to 50, limit 1,024 KB per tier.
Software rendering at 390 × 780. Frame times are informational. Medium and Max exceeded their targets in all three passes.

| Pass | Lite KB | Medium KB | Max KB | p95 ms Lite / Medium / Max |
|---|---:|---:|---:|---|
| 1 | 329.8 | 784.7 | 528.3 | 23.2 / 37.8 / 65.0 |
| 2 | 87.9 | 422.7 | 783.9 | 18.6 / 52.0 / 75.3 |
| 3 | 376.8 | 829.1 | 873.9 | 18.1 / 38.4 / 57.1 |

| Tier | Peak triangles | Peak calls | Package KB |
|---|---:|---:|---:|
| Lite | 14,398 | 12 | 165.8 |
| Medium | 32,326 | 20 | 2,917.6 |
| Max | 55,300 | 21 | 2,917.6 |

Assumption — the first budget check counts as pass 1. No gameplay or audio changes relative to the base.
Unverified on this merge — phone frame pacing, heat, visual transitions, music playback and the interaction with late-loading characters.
