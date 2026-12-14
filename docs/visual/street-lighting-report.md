# Street lighting tiles · local verification · base 7c4a27c
Medium and Max photo runs use reusable R8 projections for street, pavement and crossing. Lite and unsupported themes keep existing lighting.
See [decision](decision.md) and six [captures](street/).

## Verification
`npm ci`, `npx tsc --noEmit`, `npm test` (14 files, Vitest 114/114), `npm run build`, `check:images`, `check:privacy` and `check:report` passed. `check:budget` passed three times.
Retained growth after collection, in KB. Limit 1,024 KB per tier.
| Run | Lite | Medium | Max | p95 ms Lite / Medium / Max |
|---|---:|---:|---:|---|
| 1 | 329.8 | 784.7 | 528.3 | 23.2 / 37.8 / 65.0 |
| 2 | 87.9 | 422.7 | 783.9 | 18.6 / 52.0 / 75.3 |
| 3 | 376.8 | 829.1 | 873.9 | 18.1 / 38.4 / 57.1 |
All nine retained-growth readings passed. Medium and Max SwiftShader frame times exceeded targets in all runs. Frame time is informational.

| Tier | Peak triangles | Peak calls | Package KB |
|---|---:|---:|---:|
| Lite | 14,398 | 12 | 165.8 |
| Medium | 32,326 | 20 | 2,917.6 |
| Max | 55,300 | 21 | 2,917.6 |
Medium triangles remain below the upstream limit of 60,000.

## Tests and assumptions
Added three lighting tests covering tile reuse, seams, fallback, disposal and tier eligibility. No existing tests changed.
Assumption — run 1 is the first of three sequential budget checks.
Not verified — physical phone performance, heat, visual transitions after merge, music playback and interaction with late-loading characters. Gameplay and audio files are unchanged.
