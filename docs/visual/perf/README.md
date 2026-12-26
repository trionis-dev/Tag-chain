# Phone performance check

1. Charge the phone, close other apps, keep it at room temperature and out of power-saving mode.
2. Quick check (3 minutes): open https://trionis-dev.github.io/Tag-chain/?perf=1 and wait for the menu. Leave graphics on Auto.
3. Tap Runner and play normally; when a run ends, tap Retry until about 3 minutes of play have passed.
4. On the result screen a dark panel with the numbers stays on top. Take one screenshot of it. (Copy puts the same text on the clipboard; Hide closes the panel.)
5. Repeat steps 2 to 4 with https://trionis-dev.github.io/Tag-chain/?perf=1&tier=max (forces Max).
6. Soak (30 minutes), once with each link: play run after run without closing the page for 30 minutes, then screenshot the result panel. Optionally screenshot the small live box during a run every 10 minutes.
7. If the phone gets hot or the game stutters, say when (the panel counts minutes from opening the page).
8. Note also: phone model, battery percent at start and end, and whether the charger was plugged in.

Memory and scene limits in both cities, measured without a phone: [runtime budget](budget.md).

What the panel says: frame times (p50 typical, p95 the slow 5 %, worst), the share of frames over 16.7 ms and 33.3 ms, the tier and where it came from, every automatic tier drop with its minute and reason, the per-minute line (rising numbers mean the phone is throttling), loading times and the overlay's own cost. Nothing is sent anywhere.
