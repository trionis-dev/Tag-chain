# MakeHuman sources for the max-tier characters

Nothing from MakeHuman is committed here: the sources are about 440 MB. Fetch them into any folder outside the repository and point `MH_SRC` at it.

| What | Where | Identifier | Licence |
|---|---|---|---|
| Base mesh, targets, skeleton, weights | https://github.com/makehumancommunity/makehuman | commit `a8bc2d54ff0ac92e78ff71431b1023eda42bf482` (2024-06-26), folder `makehuman/data` | CC0 1.0 (`LICENSE.md` section C, `LICENSE.ASSETS.md`); section D: the project claims nothing over output |
| Clothes, shoes, hair, skins, eyes, brows, lashes | https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip | sha256 `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107`, 280,737,770 bytes | CC0 1.0 for every listed asset (pack page: https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) |

The MakeHuman program code is AGPL and is not used: `game/tools/make-humans.mjs` reads the data files itself.

```
mkdir mh && cd mh
git clone --depth 1 https://github.com/makehumancommunity/makehuman.git
curl -LO https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
unzip -q makehuman_system_assets_cc0.zip -d sys
cd <repo>/game && MH_SRC=<path to mh> node tools/make-humans.mjs
```

Checked on 2026-12-12 when the owner approved the download. The people are parametric models, not scans of real persons.
