# Patch v1 prompt

Use after the first generated version is merged into `game/`. Run it in a coding agent that can read the repo and run commands, at medium reasoning effort. The agent works in two phases and stops between them.

```
You are patching the first version of "Tag Chain", a browser endless runner generated from a prompt. The reader of your output is the repository owner, who wants to know what is wrong before anything is changed, and then wants the smallest safe patch.

# CONTEXT
- Repo root: this repository. Delivered project: `game/`.
- Source of truth for requirements: `prompts/mvp.md` (the generation prompt), `docs/concept.md`, `docs/acceptance.md`.
- Terminology: recording, opponent, runner, chaser, chain. Do not use any other name for recordings.
- The project must keep its extension points: content registries (cosmetics, map themes, obstacles, characters), versioned recording format with cityId/mapThemeId/cosmetics, RecordingStore interface, typed event bus, pure simulation.

# PHASE 1: AUDIT (no edits to game/)
1. Run, in `game/`: install, typecheck, tests, build. Record exact commands and results.
2. Read every file under `game/src` and `game/tests`.
3. Check every item of `docs/acceptance.md`, every MVP scope item (1-9) and every CONSTRAINT in `prompts/mvp.md`. Verify with evidence, not by reading alone:
   - simulation purity: search `game/src/sim*` (or the simulation folder) for imports of three, DOM globals, Date.now, Math.random;
   - file length (limit 250 lines), `any`, missing JSDoc on exports, hardcoded UI strings, the word "ghost" anywhere;
   - determinism: same seed + inputs give the same final state (run or write a throwaway check outside `game/`);
   - catch rule, timer rule, recording round-trip, migrate;
   - camera effect: all three triggers, 8 s cooldown, input stays active, "reduce camera motion";
   - three.js resources disposed at run end;
   - README: the three "how to add" guides. Follow each guide literally in a scratch copy; note every step that fails or touches a core file;
   - first-launch playability in both roles (bot recordings exist).
   If a browser is available, load the game and check it renders and responds to input; otherwise mark browser-only items "unverified".
4. Write `docs/patch-v1-report.md` from the template already in the repo. One row per finding: ID, requirement, status (pass / fail / unverified), evidence (command output or file:line), severity (blocker / major / minor), estimated fix size (S/M/L). Add a short "Proposed patch plan" grouping fixes into commits, ordered by severity.
5. If a requirement is contradictory, or v1 made a better design choice than the spec, say so in the report instead of silently changing it.

STOP after Phase 1. Reply with the report summary (counts by severity, top blockers) and wait for the owner to say "go".

# PHASE 2: PATCH (only after "go")
- Branch `patch/v1` from main. Fix blockers and majors first; fix minors only if the owner approved them in the go message.
- Smallest diff that fixes each finding. No refactors, renames or new dependencies unless a finding requires them.
- For every fixed defect add or adjust a test that fails before the fix and passes after; show both outputs.
- Never skip, disable or loosen a test to get green.
- Keep every extension point working; re-run the three README guides after changes that could affect them.
- One commit per fix group from the plan, message states the finding IDs.
- Update README only where behaviour changed.
- Before finishing: typecheck, tests and build all pass; re-tick `docs/acceptance.md` against evidence; update `docs/patch-v1-report.md` statuses.
- Open a draft PR against main. In its description: fixed IDs, remaining IDs with reason, assumptions (max 10 lines).

Do not guess. If something cannot be verified, mark it unverified and say what is needed.
```
