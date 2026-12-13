# Prompts

One prompt per step. New prompts start from [TEMPLATE.md](TEMPLATE.md). Old prompts are kept as they were run; do not edit them, write a new one.

## Index

Some file names carry an old tag after the topic; they are listed here by topic and pattern.

| File | What it asks for | Status |
|---|---|---|
| `mvp-*.md` | First playable game: two roles, recordings, chain, orbit camera | used (the game in `game/`) |
| `patch-v1-*.md` | Audit of the first version, then the smallest safe patch | used ([report](../docs/patch-v1-report.md)) |
| `skin-upgrade-photoreal-*.md` | Photographic look, lite tier, budgets, Pages deploy | used ([screenshots](../docs/skin/)) |
| `gameplay-v2-image-prompts.md` | Image generator prompts for owner reference sheets | used (sheets in `game/assets-src/gameplay-v2/`) |
| `gameplay-v2-*.md`, longer of the two | Gameplay v2: cash, bribes, officers, grandmothers, visible orbit | superseded by the shorter one (same content) |
| `gameplay-v2-*.md`, shorter of the two | Same as above, outcome/constraints/acceptance layout | used (PR #11, [report](../docs/v2/report.md)) |
| [gameplay-v3-routes.md](gameplay-v3-routes.md) | Seven route types, transitions, 30 minute runs, tiers, people | used (PR #17 merged; open items in [report](../docs/v3/report.md)) |
| [cinematic-heroes.md](cinematic-heroes.md) | Film-quality runner and chaser as a new "Cinematic" tier | planned (waits for the phone test, see [roadmap](../docs/roadmap.md)) |
| [visual-overhaul.md](visual-overhaul.md) | Replace boxes with a console-quality look: decision, look-dev slice with owner gate, heroes, traffic, crowd, street light, tiers | in progress (decision and look-dev slice in [docs/visual](../docs/visual/); stopped at the owner gate) |
| [street-pixel-cost.md](street-pixel-cost.md) | Make the look-dev street cheap per pixel so Medium holds 1.25x on a weak phone; four street flaws; bake design note | done (PR #31 merged into `visual-overhaul`) |
| [street-pixel-cost-2.md](street-pixel-cost-2.md) | Round two on PR #31: a phone bench that can be trusted, edges, puddles removed, the last mirrored sign, a late governor step | done (PR #31 merged into `visual-overhaul`; the phone bench stayed unstable on the test phone) |
| [street-in-game.md](street-in-game.md) | The look-dev street light in the real game on medium and max: sun and shade baked by tiles for straight sections, heroes and crowd in shade | planned (branch `feat/street-in-game`, draft PR into `visual-overhaul`) |
| [vehicle-skins-image-prompts.md](vehicle-skins-image-prompts.md) | Image generator prompts for 34+ vehicle types: reference, lite, skins, shared detail atlas, max close-ups | planned (owner generates the sheets into `game/assets-src/vehicles/`) |
| [gameplay-v5-rules.md](gameplay-v5-rules.md) | Officers slow only the runner; grandmothers also block the chaser; a run ends only by a catch or at 30 minutes (opponent continues on autopilot after its recording ends) | used ([report](../docs/v5/report.md)) |

## How to choose a task

1. Open [docs/roadmap.md](../docs/roadmap.md): take the first item that is "planned" and not marked "owner".
2. Read the last report (`docs/<step>/report.md`): its "Not verified / not done" and "Owner decisions" lists are the next work.
3. Add the owner's playtest notes ([docs/playtest.md](../docs/playtest.md)), if any.

## How to start a task

1. Copy [TEMPLATE.md](TEMPLATE.md) into `prompts/<topic>.md` (topic name only, no tool or model name).
2. Fill GOAL, FACTS (with paths and numbers from the last report), STEPS with time boxes, PROOF, STOP CONDITIONS.
3. Commit it on its own branch, open a draft PR, and set the roadmap item to "in progress" only when the work PR exists.
4. Give the prompt to the agent. Review the result with [docs/review-checklist.md](../docs/review-checklist.md).
