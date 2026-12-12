# Task prompt template

Copy the block, fill every `<...>`, delete lines that do not apply. Keep it short: a prompt that fits on one screen is read in full.
Before you write it: read `prompts/README.md`, `docs/roadmap.md` and the last report in `docs/<step>/report.md`.

```
GOAL
<One sentence: what changes in the game.> The owner will see/feel: <what the owner notices on the phone, e.g. "each route type looks different within 2 seconds">.

CONTEXT PACK (outside agents do not know this repo)
- Repository trionis-dev/Tag-chain, game in `game/` (TypeScript strict, Vite, three.js, Vitest). Live build of `main`: https://trionis-dev.github.io/Tag-chain/
- Read first, in this order: AGENTS.md, docs/concept.md, docs/roadmap.md, <last report, e.g. docs/v3/report.md>, game/README.md, game/ASSETS.md.
- Words: recording, opponent, runner, chaser, chain; cash, bundle, bribe, wallet. Never "ghost", never "coin".
- Branch: create `<branch-name>` from `main`, push only that branch (`git push origin <branch-name>`), open a DRAFT pull request into `main`.
- If you cannot push: reply with every changed file in full as `### path` plus one code block, and list deleted files.

FACTS (check them against the code before you start)
- Exists: <module or tool, with path, e.g. `game/src/routes.ts`, `game/tools/shots.mjs`>.
- Known broken or missing: <item, with the file or report line that says so>.
- Baseline numbers: <tests count, budget lines, balance numbers from the last report>.

STEPS (in order; when a time box runs out, stop that step, write what is left as "not done", go on)
1. <Read and plan, write the plan in the PR description.> (30 min)
2. <Main change.> (<time>)
3. <Tests for every new rule.> (<time>)
4. <Screenshots and numbers.> (<time>)
5. One clean verification run and the report. (30 min)

PROOF (what counts as done)
- In `game/`: npm ci && npx tsc --noEmit && npm test && npm run build && npm run budget && node tools/balance.mjs. Paste the real result lines.
- Screenshots only as real captures of the running game by `game/tools/shots.mjs` (or `tools/orbit.mjs`), saved in `docs/<step>/`. Never generated, drawn or edited pictures. Every image file different (no duplicate hashes) unless the report explains why.
- Frame times from headless SwiftShader are labelled "SwiftShader, not a phone".
- Done means: <the exact observable result, e.g. "test X passes and screenshot Y shows Z">.

RULES
- Draft PR only. Do not merge, approve, close or delete anything. No force-push, no history rewrite, no other branches.
- Commit author: the project handle `trionis-dev` or a neutral agent identity. No personal names, emails or account data anywhere (code, commits, PR text, image metadata). No model names in files or commits.
- Never delete or weaken a test, a budget or a limit to get green. Each changed test gets one line in the report saying why.
- Fixed 60 Hz deterministic simulation; recordings store inputs only; old recordings still replay or are skipped safely.
- No real brands, police emblems, banknote designs or real people's likeness. Strings in Ukrainian and English tables.
- Plain words. A claim you did not check is written as "unverified", not as done.

STOP CONDITIONS (stop, list the question, wait for the owner)
- A rule of the game, a licence, money, a paid tool, or a release/merge decision.
- A budget or test can only pass by loosening it.
- <task-specific owner decision>

REPORT (in `docs/<step>/report.md` and the PR, at most 40 lines)
- What changed (each line points to a file, test or screenshot).
- Verification: commands and real results; budget and balance numbers next to the baseline.
- Changed tests, one line each with the reason.
- Assumptions (max 10 lines).
- Unverified: everything not measured (real phone, Telegram, feel).
- Not done, and owner decisions.
```

Reviewers check the result with `docs/review-checklist.md`; the owner plays it with `docs/playtest.md`.
