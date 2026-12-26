# Tools

[English](README.md) | [Українська](README.uk.md)

Every script in this folder: what it is for, how to run it and what it leaves behind. Run them from `game/` after `npm ci`. The top
of each script describes its options in full.

- **Browser:** yes means Playwright with Chromium, which is not a project dependency:
  `npm install --no-save playwright@1 && npx playwright install chromium`.
- **Build:** yes means `npm run build` first, because the script reads or serves `dist/`.
- `[...]` can be left out. Tiers are a list such as `lite,medium,max`, styles `classic,comic`.
- Frame times in a browser without a graphics card say nothing about a phone.

Before a push, `npm run verify` runs the build, the tests, the invariants, the privacy and image checks and the size budgets. It needs no
browser.

## Checks

They print their result, write no files unless the table says so, and exit with 1 when something is wrong.

| Script | Purpose | Command | Browser | Build | Output |
|---|---|---|---|---|---|
| `budget.mjs` | Size, texture, scene and memory limits | `npm run budget [-- --static-only]`; also `--city lviv`, `--tier lite`, `--scene`, `--style comic`, `--dawn` | yes, except `--static-only` | yes | console |
| `check-budget.mjs` | The same, with frame times as a warning only | `npm run check:budget [-- --static-only]`, same options | yes, except `--static-only` | yes | console; a summary on the page of a CI run |
| `check-webgl.mjs` | WebGL errors, and GPU memory that stays after a run | `npm run check:webgl [-- tiers] [styles]` | yes | yes | console |
| `check-invariants.mjs` | Wording of the project and a simulation without clock or chance | `npm run check:invariants` | no | no | console |
| `check-privacy.mjs` | Email addresses in files and commits, names in file paths. Exceptions: `check-privacy.allow.json` | `npm run check:privacy [-- --commits 50]` | no | no | console |
| `check-images.mjs` | Metadata and duplicates among the images in git. Exceptions: `check-images.allow.json` | `npm run check:images` | no | no | console |
| `check-report.mjs` | Test counts stated in changed reports against a real test run | `npm run check:report [-- --base <ref>]` | no | no | console |
| `hitches.mjs` | Shader programs that first appear during a run | `node tools/hitches.mjs [tiers] [styles] [seconds]` | yes | yes | console |
| `pause.mjs` | Pausing, starting over and leaving a run | `node tools/pause.mjs [folder]` | yes | yes | console; two captures with a folder |
| `menu.mjs` | The menu in two browser engines | `node tools/menu.mjs [folder]` | yes, and WebKit | yes | console; captures with a folder |
| `menu-challenge.mjs` | The challenge screen of the menu on a phone | `node tools/menu-challenge.mjs [folder]` | yes | yes | console; captures with a folder |
| `offline.mjs` | Repeat visits without a network and an update of the site | `node tools/offline.mjs lite` | yes | no, it makes its own two | console; builds in a temporary folder |
| `pixel-probe.mjs` | Image decoding, pixel by pixel | `node tools/pixel-probe.mjs`, or `node tools/pixel-probe.mjs frame <file.jpg> [tier]` for one fixed frame of a run | yes | yes | console; the named file with `frame` |

`offline.mjs` on `medium`, its default, often stops at the update step: a worker that the test browser watches does not always hand over.
In the same browser without Playwright the update went through in 3 of 3 tries (2026-12-26).

## Measurements

| Script | Purpose | Command | Browser | Build | Output |
|---|---|---|---|---|---|
| `balance.mjs` | Bot runs: hits, cash and catches of a route set | `npm run balance -- --curve city-26`, `-- --roles city-26`, or no options for the fixed sample | no | no | console |
| `bench.mjs` | The `?bench=1` benchmark on Lite and Max | `node tools/bench.mjs` | yes | yes | console, one JSON line per tier |
| `sfx-render.mjs` | Peak level and length of each sound effect | `node tools/sfx-render.mjs` | yes | no | console |
| `street-cost.mjs` | Texture reads and arithmetic in the street shaders | `node tools/street-cost.mjs` (Linux, needs `cpp`) | yes | no | console |

## Captures

| Script | Purpose | Command | Browser | Build | Output |
|---|---|---|---|---|---|
| `shots.mjs` | Screenshots of the game, on phone and desktop sizes | `npm run shots -- <folder> [tiers] [mode]` | yes | yes | JPEG files in the folder, by default `docs/v3/` |
| `cast/shots.mjs` | The people of the game side by side, on the page `cast/index.html` drawn by `cast/preview.ts` | `node tools/cast/shots.mjs <folder>` | yes | no | JPEG files in the folder, by default `docs/v2/` |
| `cast/game-shots.mjs` | Every officer, grandmother and woman of a run on Medium: behind the runner, in the orbit, at a strike | `node tools/cast/game-shots.mjs <folder>` | yes | yes | ten JPEG files in the folder, which has to be named |
| `cast/far-shots.mjs` | The four officers of a run from 44 m to 7 m, at the same places on every build | `node tools/cast/far-shots.mjs <folder> [tiers] [styles]` | yes | yes | PNG files in the folder, which has to be named |

Always name a folder for captures: the defaults overwrite pictures of old reports. The modes of `shots.mjs` capture one subject each, for
example `style` for both looks or `lviv` for Lviv; they are described at the top of the script.

## Making assets

They write into the source tree, so look at the diff before a commit. Sources and licences are in [`ASSETS.md`](../ASSETS.md).

| Script | Purpose | Command | Browser | Output |
|---|---|---|---|---|
| `make-assets.mjs` | Street and character textures | `npm run assets [-- --preview <folder>]` | yes | `src/skins/assets/` |
| `make-lviv.mjs` | Lviv's street textures | `node tools/make-lviv.mjs [--preview <folder>]` | yes | `src/skins/assets/` |
| `make-cast.mjs` | Fabrics of officers and passers-by; part of `make-assets.mjs` | `node tools/make-cast.mjs [--preview <folder>]` | no | `src/skins/assets/` |
| `make-courtyard.mjs` | The courtyard sheet; part of `make-assets.mjs` | `node tools/make-courtyard.mjs` | no | `src/skins/assets/` |
| `make-humans.mjs` | Models of the runner and the chaser, and two figures for the preview page | `MH_SRC=<folder> node tools/make-humans.mjs [name ...]`; `--medium` alone makes the smaller atlases without sources | no | `src/visual/humans/` |
| `make-people.mjs` | Models of the people in the way | `RB_SRC=<folder> node tools/make-people.mjs` | no | `src/visual/people/` |
| `make-people-far.mjs` | Distant figures of officers and soldiers, made from the near ones; part of `make-people.mjs` | `node tools/make-people-far.mjs` | no | `src/visual/people/people.bin` |
| `make-icons.mjs` | Home screen icons | `node tools/make-icons.mjs [--preview <file.png>]` | no | `public/` |

## Parts of other scripts

Not run by themselves.

| File | Used by |
|---|---|
| `play.mjs` | the captures and checks: opens the menu and starts a run |
| `offline-worker.mjs`, `offline-worker.d.mts` | `vite.config.ts`: writes `dist/sw.js` at every build |
| `make-humans-bake.mjs` | `make-humans.mjs` |
| `paint/core.js`, `paint/street.js`, `paint/people.js`, `paint/lviv.js` | `make-assets.mjs` and `make-lviv.mjs`: the painters |
