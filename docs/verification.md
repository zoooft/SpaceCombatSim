# Verification

[Launch](../README.md) · [Pilot’s guide](pilots-guide.md) · [Engineering](engineering.md)

## Reproduce a release check

Install Node.js 22.12+ or 24 LTS and a WebGL 2 capable Chromium. The harness uses `CHROMIUM` when set, then `/usr/bin/chromium` if installed, otherwise Playwright’s Chromium.

```sh
npm ci
npx playwright install chromium
npm run format:check
npm run build
npm test
```

The browser suites start a local Vite server if no URL is supplied. To exercise the actual production bundle, run `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort` in another terminal. Use these commands from the project root.

```sh
export GAME_URL=http://127.0.0.1:4173/
npm run test:attrition
ENFORCE=1 npm run test:balance
TALENT_PATHS=1 npm run test:balance
npm run test:browser
QUALITY=ultra npm run test:browser
npm run test:input
npm run test:flightdeck
npm run test:campaign
STEERING=stick npm run test:campaign
npm run test:recovery
npm run test:visibility
npm run test:soak
npm run portable
npm run test:portable -- --assets-only
npm run test:portable
PORTABLE=1 npm run test:campaign
```

On Linux machines without a physical GPU, `MESA=1` requests Chromium ANGLE over Mesa llvmpipe. This requires an EGL-capable Mesa installation. Omit it to test the browser’s own graphics configuration. The adapter and software flag are available in `riftwing.snapshot().device`. Use `SHOTS=0` to skip PNG artifacts. The cockpit check still reads the displayed HUD. Set `QUALITY=high` or `QUALITY=ultra` on the browser campaign to verify the detailed flight shaders. Each launch checks the active preset and prints the actual 3D resolution.

## What runs

| Suite | Coverage |
| --- | --- |
| `npm test` | Deterministic combat and progression, every legal class and sector combination, threat allocation, warning cadence, support, talent effects, movement, lead math, docking, defeat, mission events, geometry, save validation, audio queues and frame statistics. |
| `test:balance` | Three seeds across every legal sector and class, plus 15 matched flights with evasion disabled. Reports time, losses, shield breaks, hit sources, Talon activity, allied support, attacker cap and objectives. `ENFORCE=1` requires wins in every active flight and at least 80% within 5–10 minutes. |
| `TALENT_PATHS=1 npm run test:balance` | Replays all 15 combinations with each branch fully equipped. Uses a separate file, `artifacts/talent-paths.json`. The pilot starts with 19 points, buys a single path using the normal purchase function and checks all four active tiers. The default seed offset is 999. `SEEDS` can supply a comma-separated list. |
| `test:attrition` | An unattended battle in each sector with normal AI and no damage overrides. The pilot holds Recall and stays docked. Checks that both fleets launch replacements, bombers attack Atlas, the unprotected fleet eventually loses and no mission unlocks. |
| `test:browser` | Title through Victory in a real browser. A deterministic pilot supplies only flight controls for the campaign. It opens Fleet Recon in each briefing, rotates, zooms, checks projected mount locations and checks that the renderer restores its viewport. The flight checks all four ribbons, the jump and corvette handoff, class availability, mission records, reload and campaign backup. Separate fixtures exercise simultaneous heavy losses, support saves, missile screening, timed rebuild and Atlas defeat. The browser also denies access to local storage to verify the session-only warning and the download and restore flow. |
| `test:input` | Early launch while assets stream, left and right mouse chords in both orders, keyboard, a simulated fourth-slot gamepad and vibration actuator, multi-touch movement, pause and tactical orders. The pilot also returns a surviving Gunship, inspects hardware at seven viewport sizes, then launches a Bomber and checks the restored fleet slots. |
| `test:flightdeck` | Stages crossing fighters and a missile attack. Checks range-gated lead, Talon selection, cockpit instruments, the sector map, evasive roll, Gunship brace and imminent collision warnings. |
| `test:live` / `test:campaign` | Real-time Playwright mouse and key events drive one mission or the full campaign. The test pilots read the public instruments for guidance. No mutable game handle, time stepping, injected damage or mission skips. A fresh context starts with Mission 1 and spends points earned in previous sectors. A separate checkpoint file for each steering mode supports `RESUME=1` after interruption. |
| `test:recovery` | Forces real WebGL context losses during launch and active combat, checks state and image restoration and then changes sector. For a network build, three deliberately broken graphics responses also exercise the low-resolution sky and dynamic hull lighting. Those three fallback notices are expected only in this test. |
| `test:visibility` | Compares the pixels of 24 rendered frames against the complete hull geometry at exactly the same camera position and time. All four classes, both flight detail levels and three points in a sortie are covered. The script defaults to the High preset. |
| `test:soak` | Twelve launches, simulation, rendering and exits across the four sectors in one tab. After warming all caches the last pass may not exceed the second pass’s texture, geometry or program counts. Set `PASSES` to extend it. |
| `test:portable` | Compares the embedded textures, audio, fonts, badge and notices against the source files. Use `-- --assets-only` to stop after that step. The full run continues with the browser campaign, input tests and a real-time first sortie with browser networking disabled. Only the generated HTML is fulfilled in memory. Any extra web request fails the check. This verifies the one-file payload separately from local file navigation policy. |

The browser harness records page exceptions, failed HTTP responses, console errors, shader errors and invalid WebGL operations. It also samples `gl.getError()` and the context state. PNGs and JSON reports go in `artifacts/`. Fresh contexts keep tests separate from a pilot’s normal save.

## Frame pacing

```sh
LEVEL=all npm run benchmark
LEVEL=all UNLIMITED=1 npm run benchmark
LEVEL=all FLEET_STRESS=1 npm run benchmark
LEVEL=all FLEET_STRESS=1 UNLIMITED=1 npm run benchmark
LEVEL=all ENGAGED=1 npm run benchmark
LEVEL=all ENGAGED=1 UNLIMITED=1 TRACE_FRAMES=1 npm run benchmark
LEVEL=2 TRACE_FRAMES=1 npm run benchmark
LEVEL=4 QUALITY=high WIDTH=1920 HEIGHT=1080 BENCH_MS=15000 npm run benchmark
LEVEL=all STRICT_FPS=1 npm run benchmark
```

The benchmark uses the shipped flight loop and mouse/keyboard interface. Each run begins with 20 deployed slots on both sides. A pilot coasts toward the front line with cannon and secondary fire, then cycles threats or activates ship abilities. Audio, targeting, full HUD, projectiles, capital weapons, AI and respawns remain active. The first 4.5 seconds are a separate warmup. Each measured interval defaults to 12 seconds. The test prints the effective **3D render size** as well as the **browser viewport**.

- **Frame interval** is elapsed time between animation frame timestamps. The CPU column is time spent in the game callback through WebGL submission. GPU work and compositing can continue after submission.
- **Strict pass** requires at least 59 FPS, a 95th percentile interval of at most 18.5 ms and between 95% and 105% coverage of the wall-clock sample. Without `STRICT_FPS=1` a miss is reported and the remaining sectors still run.
- **Uncapped** launches Chromium with the frame limit and GPU vsync disabled. It measures available throughput. Its intervals can vary even when average throughput exceeds 60 FPS.
- **Load** includes deployed slot and projectile averages, peaks and the number of sampled frames at full deployed capacity. Replacement queues remain part of the 20-slot allocation through casualties.
- **Configuration** accepts `LEVEL=1` through `4` or `all`, `QUALITY=auto`, `performance`, `high` or `ultra`, `WIDTH`, `HEIGHT`, `WARM_MS`, `BENCH_MS` and an optional legal `SHIP`. Copy `artifacts/benchmark.json` between runs to retain multiple captures.

### Inspect long intervals

`TRACE_FRAMES=1` attaches a Chromium performance trace only during the timed window. The optional `rendererTrace` in the JSON report includes animation callbacks, minor and major collections, browser pixel readbacks and layer updates on the renderer thread. Each event type reports its count, median, p95, maximum and the number of events longer than one 60 Hz frame. Missing event types yield zero samples and null durations. The trace keeps aggregate timing only. Tracing incurs its own overhead, so leave it off for ordinary comparisons.

A frame can include several overlapping events. Do not sum the durations. A long interval may also originate outside the animation callback. For example, in this software configuration Chromium can copy the WebGL surface back for compositing. The flight loop itself does not request a pixel readback.

### Sustained 20 versus 20

`FLEET_STRESS=1` is an optional synthetic test. The test harness launches replacements from their bays on the same tick an AI pilot dies. This holds the deployed count at 40 even as pilots are shot down. It keeps the normal flight clock, rendering, player rules, damage, effects, three-slot reservations and separate Gunship rebuild. The GPU must continue to render combat while explosions and fresh launches overlap. Every timed frame must have 40 deployed slots and the pilot must finish the sample in combat. The fixture is confined to a test page and writes `artifacts/benchmark-stress.json`.

`ENGAGED=1` applies the same replacement rule and supplies the test pilot’s steering, target selection, gun, missile and ability controls on each tick. The pilot flies into the opening engagement. Warmups are 9.2, 13.5, 10.4 and 5.45 seconds so the sample starts near the crossing of each pair of fleets. The browser still advances and draws the game on its usual animation clock. Output goes to `artifacts/benchmark-engaged.json`.

Use the default mode to measure the campaign with its actual rebuild and launch delays. That mode also checks for an absent mutable game handle.

## Release observations

The packaged build in [revision 1a8756e](https://github.com/zoooft/SpaceCombatSim/commit/1a8756e) contains 35 game assets plus eight font subsets. Each embedded file matched its source. A separate copy with a truncated radio clip failed this check and identified the affected asset. The standalone file has SHA-256 `e500dc34cb86a7ee612cc974b891295705e2819788aa0153924def16a497ea32`. A fresh GitHub checkout reproduced the entire static site and the HTML byte for byte with Node 24.22.3 and npm 11.19.1. Formatting, both TypeScript projects and 62 Node tests passed.

The browser here is Chromium 156 on Linux with ANGLE over Mesa llvmpipe. It has a four-CPU quota and software rendering. An independent run of the one-file campaign used Chromium’s SwiftShader backend. Its mission records matched the Mesa campaign exactly. Neither backend reported a console error, shader error or WebGL error. SwiftShader emitted four driver performance warnings about pixel readback. Mesa reported no warnings. Local file navigation is disabled by browser policy. For the single-file tests Playwright supplies the exact HTML in memory for one URL while the browser is offline, and treats any request for an extra file as an error. This verifies the embedded resources and game logic. Acceptance of `file://` URLs depends on the browser you use.

### Timing, survival and roles

![Clear times by starting craft for 45 untrained missions and 45 replays with a complete talent branch.](screens/mission-times.svg)

The balance study supplies flight inputs in simulation time. It starts without talents, uses each available class at every level, and repeats the sweep with seed offsets 999, 18,173 and 49,807. Pilots relaunch when available. A pilot whose Gunship is rebuilding switches to a Bomber. No clock gate forces a minimum mission length.

| Sector | Wins | In 5–10 min | Mean | Fastest | Slowest | Mean player losses | Mean Atlas hull left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 9/9 | 5 | 5:08 | 4:18 | 6:04 | 3.8 | 43% |
| Carriers | 12/12 | 12 | 8:10 | 6:15 | 9:51 | 5.2 | 49% |
| Citadel | 12/12 | 11 | 8:34 | 6:23 | 10:10 | 7.0 | 52% |
| Reckoning | 12/12 | 12 | 8:17 | 6:42 | 9:48 | 4.7 | 47% |

**Evasion matters.** In the first set of 15 flights, the active pilot averaged 5.3 losses, 20.7 missiles shaken and 0.6 damage from ordnance. Disabling the evade or brace button produced 12.8 losses and 541.8 ordnance damage on average. One of these runs lost Atlas and another reached the 16-minute test cutoff. Starting seeds match. Ship positions and the battle diverge once the controls differ. The active pilot can react to every simulation tick, so these results describe the game mechanics and do not predict human reaction times.

**Every active run included at least one shield break and one damaging collision.** In a separate controlled pursuit, a full-speed Strike Fighter took a missile from 570 m astern. Straight flight left at most 20% of its initial shield. A timed roll preserved the full shield in all four sectors. The test isolates the missile from allied point defense.

These are averages per mission in the 45 active runs. The Gunship row includes flights where the pilot switched to a Bomber during the rebuild. Damage share counts only the pilot’s own hits on subsystems. Fleet salvos count as allied fire.

| Starting craft | Runs | First shield break | Shield breaks | Player losses | Fleet salvos | Allies lost to Talon | Pilot damage share |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Interceptor | 12 | 79.8 s | 10.6 | 5.0 | 24.4 | 5.9 | <0.1% |
| Strike Fighter | 12 | 38.6 s | 11.6 | 8.6 | 17.9 | 27.3 | 24.2% |
| Torpedo Bomber | 12 | 38.8 s | 9.0 | 5.5 | 0 | 24.1 | 69.2% |
| Assault Gunship | 9 | 82.6 s | 9.6 | 0.8 | 2.9 | 22.2 | 62.4% |

**Air cover matters.** The Interceptor pilots hunted the elite squadron, shooting down 12.5 Talon fighters per mission. The Bomber pilots concentrated on installations. Talon inflicted four times as many allied losses on those runs. The figures compare both tactics and airframes.

**Direct hits.** The close-range attack test starts about 607 m from a generator in Mission 4. The player has a completed lock. All ships, projectiles and damage rules advance normally. The numbers below count only the player’s subsystem damage, recorded after the rounds hit. The weapons were tested on separate passes.

| Weapon | Target | Damage | Fraction of that generator |
| --- | --- | ---: | ---: |
| Interceptor guns for one second | Harbinger | 1.08 | 0.014% |
| Strike Fighter guns for one second | Harbinger | 35.28 | 0.45% |
| Strike Fighter guns for one second | Warden | 113.76 | 2.21% |
| Gunship guns for one second | Harbinger | 90.72 | 1.17% |
| Single Bomber torpedo | Harbinger | 383.09 | 4.92% |
| Single Bomber launch with Split Payload | Harbinger | 620.60 | 7.98% |

All Harbinger passes left both generator seals in place. The separate seal test applies extreme damage from pilot cannons, torpedoes, clusters and turrets and checks that the generator and exposed core survive until allied siege fire arrives.

**Upgraded replays.** A separate sweep bought all four perks of one branch before each flight. It used every legal ship and sector combination, including Mission 1 as a replay. A fresh campaign could only afford one initial perk. All 45 replays won. Of those, 35 lasted five to ten minutes and ten ran shorter. The fastest was a Siege Bomber on Blockade Ambush in 3:40. A fully trained Fleet Command Gunship kept its shields above zero on two runs, despite taking a total of 3,983 and 1,461 damage respectively.

| Branch | Wins | In 5–10 min | Mean time | Mean losses | Mean shield breaks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Siege | 15/15 | 11 | 6:24 | 4.4 | 7.9 |
| Ace Pilot | 15/15 | 13 | 6:41 | 2.5 | 9.9 |
| Fleet Command | 15/15 | 11 | 6:05 | 0.4 | 13.2 |

**Unattended battles end in defeat.** With the pilot docked, Atlas lost its shield after 100, 73, 93 and 80 seconds respectively. It fell after 522, 614, 719 and 879 seconds. Both sides continued launching replacement ships. No new sector was unlocked.

### Campaign acceptance

The browser campaign with the manual test clock used 121,497 fixed steps including warp and destruction sequences. It earned all four optional ribbons, with no more than two hostile pilots allocated to the player. Its Interceptor, Gunship, Strike Fighter and Bomber runs took 5:22, 7:04, 10:06 and 10:42 of recorded combat. The last two include the trench run and the optional escort objective. The Ultra run used the detailed shaders at 1920 × 1080. Its mission records matched adaptive quality exactly.

The real-time runs below count the interval between entering flight and reaching each debrief. They include respawns and cinematics, and exclude preflight menus. They use Playwright pointer and key events with the player’s usual camera and real browser timing.

| Sector | Starting craft | Mouse | Virtual stick | Player losses | Shield breaks | Allied share of subsystem damage |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Blockade | Strike | 5:00 | 5:00 | 3 / 4 | 5 / 5 | 40% / 40% |
| Carriers | Gunship | 6:19 | 6:35 | 0 / 0 | 0 / 0 | 27% / 36% |
| Citadel | Bomber | 5:22 | 5:12 | 3 / 3 | 8 / 8 | 32% / 31% |
| Reckoning | Bomber | 6:49 | 6:07 | 5 / 3 | 9 / 6 | 26% / 28% |

Paired values list relative mouse first, then virtual stick. Total times were 23:30 and 22:54, including 11 and 10 player losses respectively. After losing a ship, the pilot waits for the player respawn timer and selects a Bomber. The Gunship uses repair and overcharge. The later Bomber runs use the Ace Pilot and Siege branches. Both campaigns finished the flagship and retained Victory on reload. Six generator seals fell in the opening battle and nine seals fell in the final battle. Every seal was broken by an allied siege hit.

Both Gunship pilots used the Relay Grid repair field and missile defenses to keep their shields above zero. Their recorders logged 3,220 and 4,035 damage, including collisions that penetrated the shields. They earned 10 and 11 support saves respectively. During the first run a sample at the four-minute mark showed 286 out of 720 shield.

The mouse run began before the 3D viewer was added. The virtual-stick run used the one-file edition with the viewer. Its final reload included a contrast adjustment to that screen. Both builds used the same simulation.

### Reliability

- A completed campaign from before per-tier equipment restored 98 earned points, nine purchases and all four mission records. Swapping two active talents and reloading preserved every purchase.
- A forced graphics context interruption preserved the active fleet, player cooldowns, live projectiles and campaign. The isolated save test also ran through backup transfer without local storage.
- A comparison of the chase-view reduced model and the full model matched every pixel in 24 frames covering 12,441,600 pixels. The resource soak returned to 12 textures, 64 geometries and 16 shader programs after each of the final four launches.

### Frame pacing observations

These samples use the offline HTML file, `MESA=1`, `LP_NUM_THREADS=2` and a 1280 × 720 viewport. The quality setting is Adaptive except where the Performance preset is specified. The HUD draws at the viewport resolution. The 3D scene adapts separately. Timing runs were isolated from the campaign and other test jobs.

The **engaged** pilot flies into the crossing formations. Immediate AI launches keep 20 slots deployed on each side. Every one of the 2,575 timed frames with vsync active had all 40 slots deployed. Times are in milliseconds. The final column is the ending 3D resolution.

| Sector | Frames | FPS | Median | p95 | p99 | CPU p95 | Simulation p95 | Peak shots | Peak draws | 3D |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 671 | 55.76 | 16.7 | 16.8 | 66.7 | 4.4 | 1.5 | 111 | 28 | 476 × 268 |
| Carriers | 639 | 53.18 | 16.7 | 33.3 | 50.0 | 5.4 | 1.7 | 93 | 21 | 476 × 268 |
| Citadel | 611 | 51.13 | 16.7 | 33.3 | 66.7 | 4.5 | 1.4 | 83 | 18 | 476 × 268 |
| Reckoning | 654 | 54.35 | 16.7 | 16.8 | 50.0 | 4.1 | 1.2 | 92 | 20 | 476 × 268 |

For comparison, the table below shows FPS and p95 frame interval in milliseconds. Regular and immediate launch samples use the coasting approach. Uncapped samples measure throughput with browser vsync disabled.

| Run | Blockade | Carriers | Citadel | Reckoning |
| --- | ---: | ---: | ---: | ---: |
| Engaged, uncapped | 82.00 / 16.2 | 67.33 / 32.5 | 59.12 / 33.7 | 63.55 / 33.5 |
| Regular launches | 56.42 / 16.8 | 52.56 / 33.3 | 53.69 / 33.3 | 53.11 / 33.3 |
| Immediate launches | 56.60 / 16.8 | 55.86 / 16.8 | 55.26 / 16.8 | 54.61 / 16.8 |
| Immediate, uncapped | 62.25 / 33.5 | 58.53 / 34.2 | 55.68 / 34.4 | 61.58 / 32.7 |
| Regular, uncapped | 64.36 / 32.1 | 65.60 / 32.1 | 66.18 / 32.9 | 64.75 / 32.4 |

**All four engaged samples fell short of the strict 60 Hz target.** This machine uses a CPU rasterizer. A consistent 60 FPS on a hardware GPU remains unverified. Across the four engaged windows, the aggregate rate was 53.6 FPS with vsync. Of the 2,575 intervals, 160 exceeded 25 ms, including 28 over 50 ms. The equivalent uncapped rate was 68.0 FPS.

A separate trace of Twin Carriers captured 671 animation callbacks on the renderer thread. Only 1 exceeded 16.67 ms. It recorded 2 minor and 3 major garbage collections. The longest recorded collection took 4.67 ms. Chromium recorded 670 layer updates with a median of 11.54 ms, and 71 exceeded the frame budget. The trace also included 670 pixel readbacks on that thread. The median readback took 8.62 ms and 16 exceeded 16.67 ms. Layer updates, callbacks and readbacks can overlap.

**Close carrier pass.** The same Gunship pilot continued well past the first formation crossing. With `ENGAGED=1 LEVEL=2 WARM_MS=45000 BENCH_MS=14500` the window began 45.2 seconds into the battle and ended at 59.8 seconds. All 697 frames had 40 deployed slots. This sample averaged 47.91 FPS with a p95 interval of 33.4 ms. The 3D scene finished at 471 × 265. The simulation p95 was 1.3 ms and the full game callback p95 was 4.9 ms. Peak load reached 98 projectiles, 20 draw calls and 13,141 triangles.

**Quality comparison.** The Citadel was the heaviest crossing in the first set. Repeating its engaged test with `QUALITY=performance` produced 55.18 FPS at 473 × 266 with a p95 interval of 33.3 ms. The adaptive sample averaged 51.13 FPS. These are individual samples on the software renderer. Uncapped throughput with the Performance preset was 61.13 FPS.

## Public instruments

Normal play exposes serializable observations. Inspect them in the console during combat. Press **F8** to show the live performance meter.

```js
riftwing.snapshot()      // Mission, save, player, targeting, teams, systems, device and sound
riftwing.check()         // Fleet assertions, WebGL error code and context health
riftwing.resetMetrics()  // Clear the timing window
riftwing.metrics()       // Intervals, CPU, simulation, draw calls, triangles and battle load
```

Percentiles use the most recent 7,200 controlled flight frames. Totals and peaks cover the entire window since reset. Menus, docking and cinematic sequences are excluded. Use `?test=1` only in the automated test harness. It adds a manual clock and a mutable game handle. **Dev Mode** in the interface keeps normal timing and uses an isolated save copy.
