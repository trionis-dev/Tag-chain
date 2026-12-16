# Add to home screen

The game ships a web app manifest (`game/public/manifest.webmanifest`) and its own icons, so it can be added to a phone's
home screen and opens without browser bars: standalone, full screen where the browser supports `display_override`, portrait,
navy `#122145` behind the splash and status bar. All URLs are relative, so the same files work at a domain root and below
`/Tag-chain/` (GitHub Pages).

![Icon at 512, 192 and 48 px](icons.png)

`icons.png`: the icon at 512, 192 and 48 px, rendered by `game/tools/make-icons.mjs --preview` (the same SVG as the shipped
files): two interlocked chain links, yellow in front of pale blue, with three speed streaks, on navy.

How to add it (owner):

1. Android, Chrome: open the preview address, menu (three dots), "Add to Home screen" or "Install app", confirm.
2. iOS, Safari: open the preview address, Share button, "Add to Home Screen", "Add".
3. Start the game from the new icon: no address bar; on iOS the status bar is see-through over the navy (`black-translucent`).
4. If an old icon or name shows, remove the home screen entry and add it again.

Checks: `game/tests/install.test.ts` (manifest fields, icon files and pixel sizes, relative URLs, worker class) and
`install-check.mjs` in headless Chromium against `vite preview`, output in `check.txt` (one line per build: base `/`, base
`./` as the CI preview artifact, base `/Tag-chain/` as in `.github/workflows/pages.yml`): HTTP status and content type of the manifest and every icon,
Chrome's manifest parse and installability errors, page errors on load and in the first 5 s of a run, and the manifest
served from the worker's cache after a reload.
