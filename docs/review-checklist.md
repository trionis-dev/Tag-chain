# Review checklist

For anyone reviewing a pull request. Contributors can use it as a self-check.

## Run it

Use a clean checkout of the branch, in `game/`:

```bash
npm ci
npm run verify
npm run check:budget    # rendering changes; needs Playwright with Chromium
npm run balance         # rule or route changes
```

Compare the output with the numbers in the pull request. Record anything you could not reproduce as not verified.

Frame times from headless software rendering can show a regression, but they do not predict a phone.

## Read the diff

- **Scope:** one idea, and the description matches the code.
- **Tests:** every changed or deleted test has a stated reason. New behaviour has a test.
- **Limits:** no raised budget or narrowed check without the maintainer's agreement.
- **Simulation:** no wall clock or unseeded randomness; no dependence on the quality tier.
- **Compatibility:** released route sets are unchanged, older recordings and challenge links still replay, and registry ids are kept.
- **Text:** both languages updated, project terminology used.
- **Assets:** source and licence in `game/ASSETS.md`, WebP or AVIF, no metadata, no real brands or insignia.
- **Agreement:** before merging or copying any outside contribution, however small, every author has posted the [CLA](../CLA.md) acceptance comment from their own account, naming the current version. A maintainer never accepts for a contributor. Keep a dated copy of the comment.
- **Privacy:** no personal data in files, images or commits.

## Play it

- The game starts, and both roles are playable with empty browser storage.
- A finished run is saved and can return as an opponent in the other role.
- The camera stays behind the player for the whole run.
- For visual changes, compare the captures with the running game: Lite, Medium and Max, Classic and Comic, phone portrait.
- For documentation of extension points, follow the guide in `game/README.md` as written.

The [playtest guide](playtest.md) covers a longer session.

## Report

State what you checked and how, what is missing, and what remains unverified, such as a real phone.
