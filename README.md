# Tag Chain

Ukrainian runner. In Ukrainian: «Доганялки / У квача».

A third-person, three-lane endless runner on a Ukrainian city street. Before a run the
player picks a role: **runner** (flees) or **chaser** (catches). The opponent is never
live. It is a **recording** of an earlier player's run, replayed in the opposite role.
Every finished run is saved and becomes the opponent of a later run, forming a **chain**.

## Repository layout

| Path | Purpose |
|------|---------|
| `docs/concept.md` | Game rules, terminology, roadmap |
| `docs/acceptance.md` | Delivery checklist the MVP must pass |
| `prompts/mvp.md` | The prompt used to generate the MVP |
| `prompts/patch-v1.md` | Audit-then-patch prompt for the first version |
| `docs/patch-v1-report.md` | Audit report template filled in before patching |
| `game/` | The gameplay v2 project: TypeScript, Vite, three.js |
| [Gameplay v2](docs/v2/report.md) | Balance, tests, budgets and camera evidence |
| `releases/` | v1 as delivered: source dump, zip, standalone HTML |
| `.github/workflows/ci.yml` | Install, test and build `game/` |

## How delivery works

1. Run the prompt in `prompts/mvp.md`.
2. Save every returned file under `game/`, using the paths it gives
   (`game/package.json`, `game/src/...`, `game/README.md`).
3. Open a pull request. CI installs, tests and builds `game/`.
4. Walk through `docs/acceptance.md` and tick each item in the PR description.

## Terminology

Use only: **recording**, **opponent**, **runner**, **chaser**, **chain**.

## Licence and contributing

The code is shared under the PolyForm Shield License 1.0.0 (see `LICENSE`). The look and sound of the game are kept as the project's signature (see `ASSETS-LICENSE.md`). Contributions are welcome: see `CONTRIBUTING.md` and `CLA.md`.
