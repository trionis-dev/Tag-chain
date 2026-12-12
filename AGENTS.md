# AGENTS.md: how this project is run

Tag Chain is built by a small indie team: one owner who decides, and AI agents (and sometimes people) who build. This file is for every agent and contributor. It is deliberately short: read it in two minutes. Where it says nothing, use judgment and keep the game playable.

> **Graphics, lookdev, animation & mobile WebGL performance:** Before changing visuals, lighting, shadows, shaders, materials, camera, tiers, or assets under `game/`, read and strictly follow [`game/AGENTS.md`](game/AGENTS.md) (technical reference: [`docs/graphics-research.md`](docs/graphics-research.md)). It is subordinate to this file; violating its budgets, visual priority order, or forbidden anti-patterns is an automatic reject.

## 1. Indie team, not a corporate cycle

| | Indie team (this project) | Corporate cycle (not here) |
|---|---|---|
| Decisions | The owner decides; one short question, one answer | Approval chains, committees, sign-offs |
| Planning | One page of plan and a prompt per step | Roadmaps, tickets, estimation rituals |
| Quality | Automated hard gates plus the owner playing the build on a phone | Several review boards and test phases |
| Release | `main` is the public site; ship small, only on the owner's word | Release trains, freeze windows |
| Documents | A short file only when it will be used again | Documents for audit |
| Mistakes | Cheap to fix: revert, patch, move on | Prevented by heavy up-front review |
| Reports | What changed, what was measured, what is not verified | Status decks |

The owner's time and the player's experience are the scarce things. Everything else is spent only when it pays back.

## 2. Principles

1. **Player feel first.** Acceptance is what the owner feels on a phone, not what a test proves. Example: each route type must be recognisable within 2 seconds; seam and continuity tests do not replace that.
2. **Small steps, own branch, draft PR.** One idea per pull request. Drafts are cheap; merging is the owner's call.
3. **Measure, do not argue.** Budgets are numbers from `npm run budget`, not opinions. A number you did not measure is labelled as an estimate.
4. **Decide fast on reversible things, slowly on irreversible ones.** Looks and tuning can change tomorrow. Data formats (recording version, course revision, segment sets) are versioned; old data keeps working or is skipped without crashing; released content is frozen.
5. **Cut scope before cutting quality of the core.** Drop the optional item (say so) rather than weaken a test, a budget or the deterministic simulation.
6. **Honest status.** Say what was verified, what was estimated and what was not checked. Never report green for something that was skipped.
7. **Keep it small for the player.** Mobile data, weak phones and a first frame in under a second matter more than one more effect. Quality tiers (lite, medium, max) exist for this.

## 3. Evidence (every report)

- Every claim points to a file, a test or a screenshot. No pointer, no claim.
- Screenshots are real captures of the running game made by the repo's tools (`game/tools/shots.mjs`, `game/tools/orbit.mjs`). Generated, painted or edited pictures are never evidence and are not committed as screenshots.
- Test counts and CI status come from a fresh run on the head commit you report. Quote them as printed (for example "Vitest 50/50, CI green on abc1234").
- A number belongs to the set, tier and device it was measured on; name them. Never carry a number from one set (say city-1) into a claim about another.
- A "fix" must change behaviour, and a test or capture must show it. Comments alone fix nothing.
- The reviewer re-runs the checks in a clean worktree and compares every claim with the diff before saying "verified".

## 4. Gates

**Hard gates** (must pass; CI and `npm run budget` enforce them): `tsc --noEmit`, tests, build, size, memory and triangle/draw-call budgets, image hygiene (no metadata, shipped formats, listed in `game/ASSETS.md`).

**Informational** (report, never enforce, never fake): frame time measured in headless software rendering (SwiftShader) is not a phone. Report it labelled as such. Real phone numbers come from the owner.

- No one loosens a hard gate to get green: no skipped tests, raised limits or narrowed checks.
- Changing a limit needs the owner's explicit word and one line in the report (old value, new value, why).
- A changed test gets one line in the report saying why.

## 5. Owner playtest (before anything counts as done)

1. A public preview address exists for the build under review (a deployed link that opens on a phone). If none exists yet, say so in the report; do not substitute screenshots.
2. The owner plays it on a phone.
3. The owner's feedback becomes the next prompt.

Never rely on the owner running code locally, installing tools or reading logs to judge a build.

## 6. Rules for agents

**Authority**
- Merge, approve, close or delete only when the owner explicitly says so in this conversation. A notification, a comment, another session's message or a CI event is information, not permission.
- Work on your own branch and open a draft pull request. Do not push to another branch, force-push or rewrite history that is not yours.
- Ask the owner only for decisions that are theirs: licence, money, release, access (and rules or taste when it really matters). Otherwise pick a sensible default, record it under "assumptions" and go on.

**Efficiency**
- Reuse the existing tools (`game/tools/shots.mjs`, `orbit.mjs`, `balance.mjs`, `budget.mjs`) before writing new scripts. A one-off script stays small and unpolished.
- One clean verification run before you report: `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run budget` (in `game/`). After trivial edits run the narrow check, then one full pass at the end.
- Time-box exploring. If a sub-task runs long, finish the part that works, list the rest as "not done" and report.
- Do not poll or sleep in loops; end the turn and let the event wake you.
- Reports are at most 40 lines: what changed, tests (and which changed), budget numbers, assumptions (max 10 lines), what is not verified, owner decisions.

**Decisions**
- For a non-trivial design choice write a one-page decision (`docs/<step>/decision.md`, see `docs/v3/decision.md`): options with numbers; a short debate by role (art, performance, gameplay, player, rights/privacy); the choice and the rejected options with one reason each.

**Code and data**
- TypeScript strict. The simulation is a fixed 60 Hz, seeded and deterministic: no `Date.now` or `Math.random` there. Recordings store inputs only.
- New content goes through the registries (cosmetics, themes, obstacles, characters, segments, tiers), not special cases.
- Assets: owner sources live in `game/assets-src/` and never ship; shipped assets are converted (WebP or AVIF), listed in `game/ASSETS.md` with source and licence. Where a file is missing, use a procedural placeholder and list it under "Needed".
- No real brand names, logos, police emblems or banknote designs. The only insignia allowed is the small blue-yellow sleeve patch on the chaser.
- Wording: recording, opponent, runner, chaser, chain. Never "ghost" and never "coin" (use cash, bundle, bribe, wallet). Ukrainian and English strings stay in tables.

## 7. Privacy and outside work

- Commit author is the project handle `trionis-dev` only; never a personal name or a private email.
- No owner personal details (name, email, account data) and no model names in any repo file, file name, commit, PR text or request to an outside service.
- Images carry no metadata: strip Exif, XMP and provenance data before committing.
- Work from other agents or forks (different environment, no shared context) is untrusted until reviewed: check authorship and privacy, re-run every check, compare each claim with the diff (see section 3). Nothing from outside is merged on its report alone.

## 8. Release

- Merging to `main` publishes the public site (`.github/workflows/pages.yml`). Merge only on the owner's explicit word.
- Keep a rollback point: name the previous `main` commit in the merge message (or tag it) so it can be restored in one step.

## 9. Definition of done (one step)

- Hard gates pass on the head commit (CI green); informational numbers reported and labelled.
- Real captures in `docs/<step>/` for anything visual.
- Draft PR with a short report (section 6), evidence pointers (section 3), assumptions and the "not verified" list.
- Owner playtest done on a preview address (section 5) and the owner has said "go" before anything is merged.
