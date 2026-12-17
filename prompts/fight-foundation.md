GOAL
Build the foundation of fight encounters: when the runner touches a `brawler` obstacle, a short deterministic duel decides the outcome and the run goes on. The owner will feel on a phone: a brawler is recognisable within 2 seconds, the duel answers touch at once, losing costs money and time but never ends the run.

CONTEXT PACK
- Repository trionis-dev/Tag-chain, game in `game/` (TypeScript strict, Vite, three.js, Vitest).
- Read first, in order: AGENTS.md, game/AGENTS.md, docs/fight/plan.md (the plan, with owner decisions), docs/concept.md, docs/roadmap.md, docs/v3/decision.md (decision format), game/README.md.
- Words: recording, opponent, runner, chaser, chain; cash, bundle, bribe, wallet. Never "ghost", never "coin". The opponent is a street brawler, never an officer.
- Branch `feat/fight-foundation` from `main`, push only it, open a DRAFT pull request into `main`. Follow `.github/pull_request_template.md`.

OWNER AUTHORISATION FOR THIS STEP (overrides the graphics-only write scope in game/AGENTS.md, for this step only)
You may edit: game/src/{simulation,types,recordings,world,registry,content,input,config,strings,ui}.ts and add game/src/duel.ts and tests. You may NOT edit: game/tools/budget.mjs, any budget or limit, game/package.json, existing test assertions (add tests; if one must change, one report line why).

FACTS (verified in the code; re-check before you start)
- `game/src/simulation.ts`: `step()` moves both actors through `advance(a, role, actions, items, emit, tick)`; items are rows consumed when `a.z` passes them; lanes are -1..1; `Action = 'L'|'R'|'J'|'S'` (`types.ts`); `validate()` in `recordings.ts` whitelists actions and rejects a recording whose `course` differs from `courseRevision` (now 2, `world.ts`).
- `Obstacle.kind` in `registry.ts` is a closed union; obstacles register in `content.ts`. `input.ts` handles only swipe L/R and keys.
- Consequence: adding brawlers to the course generator changes the course, so `courseRevision` must be bumped; older recordings are then skipped by design (not loaded). Prove they are skipped without a crash.
- Baseline: run `npm ci && npx tsc --noEmit && npm test && npm run build && npm run budget` first and write the real numbers in the report as the baseline. None are known to me.

STEPS (time-boxed; when a box ends, stop that step, list what is left as "not done", go on)
1. (45 min) Read, then write `docs/fight/decision.md` in the `docs/v3/decision.md` format. Options with numbers and a five-view debate (art, performance, gameplay, player, rights/privacy) for at least: (a) duel as per-actor state inside `step()`, (b) pure `duel.ts` module driven by `step()`, (c) separate mode outside the simulation; how duel inputs are recorded (new Action values vs reusing J/S); chase clock keeps running during the duel (owner default); how a chaser replay reproduces the recorded duel. Choose, reject the rest with one reason each.
2. (90 min) Core: pure deterministic duel (fixed 60 Hz, seeded from the run seed, no Date.now, no Math.random). Inputs strike / block / dodge; opponent telegraphs high / low / heavy, each with a counter; timer and health; win and lose rules from the plan. Every number lives in `config.ts`.
3. (60 min) Integration: register `brawler` through the registry, generate it in the course, trigger the duel on contact, apply result (win: small bundle + short immunity; lose: bribe + stagger, never a run end). Record duel inputs, bump the recording version and `courseRevision`, extend `validate()`.
4. (30 min) Minimal touch input for three inputs and a plain placeholder UI; strings in the uk and en tables. No art, no camera work.
5. (45 min) Tests for every new rule: determinism (same seed and inputs, same result), each telegraph has a counter, timeout rule, win and lose results, recording round trip, old recording skipped without a crash, chaser replay reproduces the duel.
6. (30 min) One clean verification run and the report.

PROOF (what counts as done)
- In `game/`: npm ci && npx tsc --noEmit && npm test && npm run build && npm run budget && npm run check:images && npm run check:privacy && npm run check:report && npm run check:budget. Paste the real result lines next to the baseline.
- One real capture of the duel placeholder by `game/tools/shots.mjs` in `docs/fight/`. No generated or edited pictures. If shots cannot show the duel, say so, do not substitute.
- Frame times from SwiftShader are labelled "SwiftShader, not a phone".
- If no public preview address exists for this build, say so in the report; the owner playtest is not done.
- Done means: tests above pass, the decision file exists, one capture exists, the report lists every gap.

RULES
- Draft PR only. Do not merge, approve, close or delete. No force-push, no other branches.
- Commit author only the project handle `trionis-dev` with its no-reply address. No personal data or model names in any file, commit, PR text or image metadata.
- Never weaken a test, budget or limit to get green.
- Fixed 60 Hz deterministic simulation; recordings store inputs only.
- No real brands, police emblems or banknote designs.
- Reuse existing tools (`shots.mjs`, `balance.mjs`) before writing new scripts.
- A claim you did not check is written "unverified".

STOP CONDITIONS (stop, list the question, wait for the owner)
- The step needs a budget or limit changed.
- A rule of the game would change beyond docs/fight/plan.md (for example a lost duel ending the run).
- Anything about licence, money or release.

REPORT (`docs/fight/report.md` and the PR, at most 40 lines)
What changed (each line points to a file, test or capture); verification commands with real results and baseline; changed tests with one reason each; assumptions (max 10 lines); unverified; not done; owner decisions.
