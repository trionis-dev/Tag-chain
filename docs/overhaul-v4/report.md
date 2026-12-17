# Overhaul v4 close report

Head: see merge commit (gate below). Rollback point for the whole series: main `6c4c870` (before docs). Per-step rollback SHAs are in `sNN-report.md` and `/workspace/pi-runs/tag-chain/progress.md`.

What shipped (S1-S11 on main; public set stays city-8)
- S1 medium heroes 1024/512; budget counts real per-tier loads. Medium decoded texture memory 45056.0 KB (44.00 MiB) of 64 MiB, measured.
- S2 page-lifetime Blob cache and per-run ImageBitmap decode (`colorSpaceConversion: none`, `premultiplyAlpha: none`, `imageOrientation: flipY`); old Safari/Firefox use the image path.
- S3 recording v4 and city-9 shell (`current` still city-8). S4 rules-9 dash, sprint, lunge, combo in `advance`. S5 bots dash; balance tool counts them.
- S6 swipe-up / Space / ArrowUp / W send `S` only on rules >= 9; HUD meter and combo labels (EN/UA).
- S7 FOV kick (medium/max) and speed lines (max). S8 shield, magnet, radio pickups on city-9. S9 night lamp glow and per-place grade table. S10 instanced particles. S11 daily run and streak (city-9, local only).

S12 not done: balance targets not met. Measured city-9 vs city-8 (`s8-balance/city9-full.txt`, 200 seeds, $0 wallet): lunge share of touches 51.2-96.8% (target 15-40%); skilled chaser median 4.78 min (target 2.5-5, at the edge); several runner-mode medians longer than the plan band. `current` stays `city-8`. Switching it would change public matchmaking (F9).

S13 cut (plan order, first cut first): result card, lucky trail, scooter/roadworks, hero rim, wet road, M4 KTX2. Cut because S12 did not land and the plan says stop adding scope; KTX2 also breaks the shipped-format rule (F15).

Limits (S1 only; none loosened): medium decoded texture memory stays 64 MiB and now counts the real load; new row "Decoded texture memory, max (real)" 112 MiB (old gate reading); per-tier texture rows 64/192/512 MiB unchanged, input is the real sum. `medium package` input now counts files medium requests (2943.7 -> 2104.0 KB, limit 3072 unchanged).

Name clash: draft PR #41 also used city-9, rules 9 and recording v4. This plan took those names; #41 would be renumbered.

Assumptions
- Public players stay on city-8. city-9 is reachable via the daily run and `?debug&set=city-9`.
- Daily recordings are stored as city-9 v4 and skipped by city-8 matchmaking.
- Wallet is shared across sets (unchanged).
- SwiftShader frame times are not a phone.

Not verified
- Phone feel and real-phone frame time (owner will not playtest; agents self-test in headless Chromium).
- Full browser budget on the final head (last full run was the S2 head, exit 0; later steps added no textures and small call/triangle counts, estimated).
- Safari ImageBitmap options on a real device (gated in code; unit-tested UA strings only).
