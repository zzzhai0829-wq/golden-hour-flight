# golden-hour-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zzzhai0829-wq/golden-hour-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zzzhai0829-wq/golden-hour-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Golden Hour Flight** — an original, complete, offline flight game. Take a little cream-and-crimson aeroplane over a golden coastline: a bay and harbour town to the west, patchwork fields, hills and wind turbines to the east, a lighthouse on the point, and runway 36/18 with edge lights, PAPI and a windsock. Thread glowing target rings, mind the stall buffet and the crosswind, drop the gear, and grease the landing for a graded touchdown (S/A/B/C/D).

Three missions at three times of day: **Golden Circuit** (dawn takeoff, 8 rings, land home), **Coastal Run** (midday, 10 low rings along the shoreline in a 14 kt crosswind) and **Dusk Approach** (sunset final, 4 rings, lit runway). Chase view and a lit six-gauge cockpit (C), full HUD — compass tape with ring bearing bug, speed and altitude tapes, vertical speed, throttle, gear, wind and a north-up minimap. Real flight feel: throttle/pitch/roll, coordinated banked turns, energy bleed in the climb, stall warning and buffet, retractable gear with drag, gusting wind drift, ground roll and braking. Synthesized piston engine, wind rush, ring chimes and stall horn — no audio files, no libraries, no network, no build step.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html` in desktop Chrome.

- **W/S or ↑/↓** pitch · **A/D or ←/→** bank · **Shift/Ctrl or mouse wheel** throttle · **drag mouse** to steer like a stick
- **G** gear · **C** cockpit/chase · **Space** brake · **P** pause · **R** restart · **M** mute · **1/2/3** missions
- Rotate at 58 kt, stall below ~45 kt nose-up, land near 62 kt with the gear down and the sink rate gentle.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rp2gabr7&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
