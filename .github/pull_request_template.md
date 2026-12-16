## What is delivered

## Checklist (answer each; "no" with a reason is fine, an unchecked box is not)

- [ ] CI green from a fresh run on the last commit (`npm ci`, tsc, tests, build, budgets, `check:images`, `check:privacy`, `check:report`); test counts in reports copied from that run
- [ ] Screenshots are real captures of this build (tool and viewport named); no generated or edited pictures presented as captures, no copies under a second name
- [ ] Budgets: `npm run check:budget` result pasted; no limit relaxed (SwiftShader frame times are informational, not phone results)
- [ ] No personal data: no-reply commit email, no addresses, names or model names added to files or paths
- [ ] Owner playtest on a phone done (preview artifact `preview-<PR>` or Pages after merge)? Result:
- [ ] Rollback: last good commit to revert to:

## Acceptance (see docs/acceptance.md)

- [ ] dev server starts
- [ ] tests pass
- [ ] runner and chaser playable on first launch
- [ ] camera follows from behind for the whole run (no orbit, no slow motion)
- [ ] extension guides in game/README.md work as written

## Assumptions made by the generator
