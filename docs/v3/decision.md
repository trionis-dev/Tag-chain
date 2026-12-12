# Decision: how people look (v3)

Goal: runner, chaser, officers, grandmothers, women and crowd read as real people at phone size (390 x 780), within the character budget (< 400 KB) and the tier limits (lite 15k triangles / 30 calls, medium 25k / 50, max 45k / 80).

## Options (costs per frame on medium; KB is shipped image data for people)

| | Option | KB | Triangles | Calls | Frame cost | Main risk |
|---|---|---:|---:|---:|---|---|
| A | Procedural features only (flat skin, sphere eyes; state before this step) | +0 | ~1k | +0 | none | Reads as a toy; owner rejected it |
| B | Lit relief head with the portrait sheet blended into its own cheek tone (no cut-out edge), separate shaped shoes | +0 (reuses `faces`, 81 KB) | +~1.6k runner/chaser, +~0.3k per near crowd head | +0 | a few ALU ops in the head shader | Portrait is frontal only: side views fall back to skin tone |
| C | B plus photographic impostor cards (8 angles x 7 roles) for the far crowd | +150 to 250 | -3k (cards replace far bodies) | +1 | one alpha-tested batch | Needs a new owner sheet per role and angle; licence review |
| D | Skinned scanned or library humans (glTF, Draco), clip animation | +600 to 2,000 | +20k to 60k | +8 to 20 | skinning on weak phones; misses lite and medium triangle limits | Over the 400 KB character budget; paid licence |

## Five views

- Art: only C and D can get near a film still at a distance; up close, B removes the two things that look worst now (flat face plane, white block under the feet).
- Performance: B costs nothing in calls or bytes; C costs one call; D breaks medium and lite limits.
- Gameplay: the simulation and poses stay the same in all options; D would need retimed clips and risks replay drift if poses come from clip time instead of ticks.
- Player: the face is seen mostly from behind and in the 1.6 s orbit; readable faces in the orbit and clean feet in every view matter most.
- Rights and privacy: the nine portraits must be invented people. B and C reuse or add owner-generated sheets; D needs a third-party licence. No police insignia, brands or real likenesses in any option.

## Decision

B now (implemented: `game/src/skins/anatomy.ts` `faceMaterial`, used by `people.ts` for runner and chaser and by `crowd.ts` for near officers and pedestrians; shoes in `crowd.ts`). C is the next step once the owner supplies impostor sheets. D is not taken: it breaks the budgets.

Not decided here (owner): the licence and origin of `faces.webp` (listed in `game/ASSETS.md` as a generated sheet; the owner checks the terms); whether "film quality" needs C or a paid D, which is a money decision.
