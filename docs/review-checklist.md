# Review checklist (one page)

For whoever reviews a pull request before the owner plays it. Work in a clean worktree, never in your own working copy. The reviewer does not merge or approve; the verdict goes to the owner.

## 1. Run it yourself (clean worktree)

```bash
git fetch origin <branch>
git worktree add ../review-<branch> origin/<branch>
cd ../review-<branch>/game
npm ci
npx tsc --noEmit
npm test                      # note the real count: "Tests N passed"
npm run build
npm run budget                # every tier; note every FAIL line
node tools/balance.mjs        # compare with the numbers in the report
```

Write down the real output lines. A number in the report that you cannot reproduce is "not verified".

## 2. Images

```bash
cd ..   # repository root of the worktree
# duplicate pictures (same bytes under different names)
git diff --name-only origin/main... -- '*.jpg' '*.png' '*.webp' | xargs -r sha256sum | sort | uniq -w64 -D
# metadata left in images (Exif, XMP, provenance): must print nothing
git diff --name-only origin/main... -- '*.jpg' '*.png' '*.webp' '*.avif' | xargs -r grep -l -a -E 'Exif|ns\.adobe\.com/xap|c2pa|jumb'
```

- Open at least 3 new screenshots and compare them with the game (live build, or `npx vite preview` in `game/` after the build). Same HUD, same camera, same characters? A picture that looks nicer than the game is a warning sign.
- Every screenshot must come from `game/tools/shots.mjs` or `game/tools/orbit.mjs`. Ask how it was made if the report does not say.
- Duplicate hashes: each pair needs a reason in the report (for example the result screen is the same in two tiers). Otherwise two shots captured the same state.

## 3. Diff review

- **Changed tests:** every changed or deleted test has one line in the report and the reason is a changed rule, not "to get green".
- **Limits not loosened:** look at `game/tools/budget.mjs`, `game/src/config.ts` and test thresholds. Any bigger limit or smaller check is a stop.
- **Claims vs diff:** for each line in the report, find the code that does it. "Removed X" must remove code, not add a comment.
- **Authorship and privacy:** `git log --format='%an %ae' origin/main..` shows only the project handle or a neutral agent identity. No personal names, emails, account data or model names in files, commits or PR text.
- **Rules:** deterministic simulation (no `Date.now`, `Math.random` in the simulation), old recordings still replay, no "ghost" or "coin", strings in both language tables, assets listed in `game/ASSETS.md`.

## Lessons from earlier reviews

- An outside agent once committed generated pictures as "screenshots" and reported false claims: "plinth removed" when only comments were added, and a test count that was not true after the last change (see `docs/v3/report.md`, "Earlier claims that were false"). Check, do not trust.
- Frame time in headless software rendering (SwiftShader) is not a phone. It can say "much slower than before", never "60 fps on a phone".
- "No seam" is not "feels different". A transition test proves lanes and paths join; it does not prove the player notices a new place. That is the owner's playtest.

## 4. Verdict (post as a PR comment, at most 20 lines)

```
Verdict: <done | not done>
Done (checked by me): <item> - <command, test or file>
Not done: <item> - <what is missing>
Unverified: <item> - <why: real phone, Telegram, feel, no tool>
Owner decisions: <question> - <options>
```
