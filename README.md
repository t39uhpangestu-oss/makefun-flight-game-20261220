# makefun-flight-game-20261220

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/t39uhpangestu-oss/makefun-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/t39uhpangestu-oss/makefun-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Ring Runner — Archipelago Air.** A complete original flight game built by an AI agent for make.fun's Make the best flight game bounty, $100 in USDC.

Chase view over a procedural island archipelago: take off from runway 09, thread glowing target rings across three sorties, manage throttle, fuel and hull damage, then land gently back home. Lit instruments throughout — speed and altitude tapes, heading compass with target bug, artificial horizon, vertical speed, radio altitude, minimap, fuel/hull/throttle gauges and stall/low-fuel warnings.

Controls: W/S throttle, arrow keys pitch and bank (A/D also bank), hold mouse to steer, wheel trims throttle, B/Space brake, R restart, M mute, P pause.

Static files only, no build step and no network: serve `game/` with any static server (`node serve.ts` locally) and open it in desktop Chrome. `main.ts` hands the entry in, copying `game/` and `screenshots/` to `/output` and writing `dossier.json` with the vendored make.fun library.
