# Overhaul v4 close report

Head: see merge commit (gate below). Rollback point for the whole series: main `6c4c870` (before docs). Per-step rollback SHAs are in `sNN-report.md` and `/workspace/pi-runs/tag-chain/progress.md`.

What shipped (S1-S11 on main; S12 switches the public set to city-9)
- S1 medium heroes 1024/512; budget counts real per-tier loads. Medium decoded texture memory 45056.0 KB (44.00 MiB) of 64 MiB, measured.
- S2 page-lifetime Blob cache and per-run ImageBitmap decode (`colorSpaceConversion: none`, `premultiplyAlpha: none`, `imageOrientation: flipY`); old Safari/Firefox use the image path.
- S3 recording v4 and city-9 shell (`current` still city-8). S4 rules-9 dash, sprint, lunge, combo in `advance`. S5 bots dash; balance tool counts them.
- S6 swipe-up / Space / ArrowUp / W send `S` only on rules >= 9; HUD meter and combo labels (EN/UA).
- S7 FOV kick (medium/max) and speed lines (max). S8 shield, magnet, radio pickups on city-9. S9 night lamp glow and per-place grade table. S10 instanced particles. S11 daily run and streak (city-9, local only).

S12 done. `current` is city-9. `node tools/balance.mjs --curve city-9`, 200 seeds, runner $0, autopilot runner $1000 (city-8 skilled cash $652/min, cap $848): casual median 2.63 min; skilled 12.26; expert0 reach30 19.0% median 20.56; expert2 reach30 5.5% (reach falls with skip); skilled chaser median 3.48, p10 2.60, caught 100%, bribes 1.36; lunge share of touches 18.4-29.5% on every mode; load ratio from minute 3 skilled 0.90-1.08, casual 0.93-1.08; cash offered skilled $803/min, casual $772. Tune: lunge speed 2.45, slow 0.45; edge9 0.012/0.072/0.091/0.092; pilot9. City-8 stays frozen. Stored city-8 chains are kept and skipped.

S13 cut (plan order, first cut first): result card, lucky trail, scooter/roadworks, hero rim, wet road, M4 KTX2. Left cut: the plan says stop adding scope, and KTX2 breaks the shipped-format rule (F15).

Limits (S1 only; none loosened): medium decoded texture memory stays 64 MiB and now counts the real load; new row "Decoded texture memory, max (real)" 112 MiB (old gate reading); per-tier texture rows 64/192/512 MiB unchanged, input is the real sum. `medium package` input now counts files medium requests (2943.7 -> 2104.0 KB, limit 3072 unchanged).

Name clash: draft PR #41 also used city-9, rules 9 and recording v4. This plan took those names; #41 would be renumbered.

Assumptions
- Public set is city-9. Stored city-8 chains stay in storage and are skipped by matching.
- Daily recordings are city-9 v4. An old cached build's migrate throws on v4, so those entries are skipped.
- Wallet is shared across sets (unchanged).
- SwiftShader frame times are not a phone.

Not verified
- Phone feel and real-phone frame time (owner will not playtest; agents self-test in headless Chromium).
- Full browser budget on the final head (last full run was the S2 head, exit 0; later steps added no textures and small call/triangle counts, estimated).
- Safari ImageBitmap options on a real device (gated in code; unit-tested UA strings only).
