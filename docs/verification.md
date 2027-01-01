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
npm run test:browser
npm run test:input
npm run test:campaign
STEERING=stick npm run test:campaign
npm run test:recovery
npm run test:visibility
npm run test:soak
npm run portable
npm run test:portable
```

On Linux machines without a physical GPU, `MESA=1` requests Chromium ANGLE over Mesa llvmpipe. This requires an EGL-capable Mesa installation. Omit it to test the browser’s own graphics configuration. The adapter and software flag are available in `riftwing.snapshot().device`. Use `SHOTS=0` to skip PNG artifacts. The cockpit check still reads the displayed HUD.

## What runs

| Suite | Coverage |
| --- | --- |
| `npm test` | Deterministic combat and progression, every legal class and sector combination, threat allocation, warning cadence, support, talent effects, movement, lead math, docking, defeat, mission events, geometry, save validation, audio queues and frame statistics. |
| `test:attrition` | An unattended battle in each sector with normal AI and no damage overrides. The pilot holds Recall and stays docked. Checks that both fleets launch replacements, bombers attack Atlas, the unprotected fleet eventually loses and no mission unlocks. |
| `test:browser` | Title through Victory in a real browser. A deterministic pilot supplies only flight controls for the campaign. The test checks all four ribbons, the jump and corvette handoff, class availability, mission records, reload and campaign backup. Separate fixtures exercise simultaneous heavy losses, support saves, missile screening, timed rebuild and Atlas defeat. The browser also denies access to local storage to verify the session-only warning and the download and restore flow. |
| `test:input` | Early launch while assets stream, left and right mouse chords in both orders, keyboard, a simulated fourth-slot gamepad and vibration actuator, multi-touch movement, pause and tactical orders. |
| `test:live` / `test:campaign` | Real-time Playwright mouse and key events drive one mission or the full campaign. The test pilots read the public instruments for guidance. No mutable game handle, time stepping, injected damage or mission skips. A fresh browser context starts with Mission 1. |
| `test:recovery` | Forces real WebGL context losses during launch and active combat, checks state and image restoration and then changes sector. Three deliberately broken graphics responses exercise the low-resolution sky and dynamic hull lighting. Those three fallback notices are expected only in this test. |
| `test:visibility` | Compares the pixels of 24 rendered frames against the complete hull geometry at exactly the same camera position and time. All four classes, both flight detail levels and three points in a sortie are covered. The script defaults to the High preset. |
| `test:soak` | Twelve launches, simulation, rendering and exits across the four sectors in one tab. After warming all caches the last pass may not exceed the second pass’s texture, geometry or program counts. Set `PASSES` to extend it. |
| `test:portable` | Runs the browser campaign, input tests and a real-time first sortie with browser networking disabled. Only the generated HTML is fulfilled in memory. Any extra web request fails the check. This verifies the one-file payload separately from local file navigation policy. |

The browser harness records page exceptions, failed HTTP responses, console errors, shader errors and invalid WebGL operations. It also samples `gl.getError()` and the context state. PNGs and JSON reports go in `artifacts/`. Fresh contexts keep tests separate from a pilot’s normal save.

## Frame pacing

```sh
LEVEL=all npm run benchmark
LEVEL=all UNLIMITED=1 npm run benchmark
LEVEL=all FLEET_STRESS=1 npm run benchmark
LEVEL=4 QUALITY=high WIDTH=1920 HEIGHT=1080 BENCH_MS=15000 npm run benchmark
LEVEL=all STRICT_FPS=1 npm run benchmark
```

The benchmark uses the shipped flight loop and mouse/keyboard interface. Each run begins with 20 deployed slots on both sides. A pilot coasts toward the front line with cannon and secondary fire, then cycles threats or activates ship abilities. Audio, targeting, full HUD, projectiles, capital weapons, AI and respawns remain active. The first 4.5 seconds are a separate warmup. Each measured interval defaults to 12 seconds. The test prints the effective **3D render size** as well as the **browser viewport**.

- **Frame interval** is elapsed time between animation frame timestamps. The CPU column is time spent in the game callback through WebGL submission. GPU work and compositing can continue after submission.
- **Strict pass** requires at least 59 FPS, a 95th percentile interval of at most 18.5 ms and between 95% and 105% coverage of the wall-clock sample. Without `STRICT_FPS=1` a miss is reported and the remaining sectors still run.
- **Uncapped** launches Chromium with the frame limit and GPU vsync disabled. It measures available throughput. Its intervals can vary even when average throughput exceeds 60 FPS.
- **Load** includes deployed slot and projectile averages, peaks and the number of sampled frames at full deployed capacity. Replacement queues remain part of the 20-slot allocation through casualties.
- **Configuration** accepts `LEVEL=1` through `4` or `all`, `QUALITY=auto`, `performance`, `high` or `ultra`, `WIDTH`, `HEIGHT`, `WARM_MS`, `BENCH_MS` and an optional legal `SHIP`. Copy `artifacts/benchmark.json` between runs to retain multiple captures.

### Sustained 20 versus 20

`FLEET_STRESS=1` is an optional synthetic test. The test harness launches replacements from their bays on the same tick an AI pilot dies. This holds the deployed count at 40 even as pilots are shot down. It keeps the normal flight clock, rendering, player rules, damage, effects, three-slot reservations and separate Gunship rebuild. The GPU must continue to render combat while explosions and fresh launches overlap. Every timed frame must have 40 deployed slots and the pilot must finish the sample in combat. The fixture is confined to a test page and writes `artifacts/benchmark-stress.json`.

Use the default mode to measure the campaign with its actual rebuild and launch delays. That mode also checks for an absent mutable game handle.

## Release measurements

These measurements use the production bundle on Linux with a four-CPU quota. Chromium 156 ran headlessly with ANGLE and Mesa llvmpipe (LLVM 19.1.7). **All rendering was in software.** The Adaptive setting kept the HUD at 1280 × 720 and adjusted the 3D pass between 476 × 268 and 604 × 340 at the observed endpoints. The two regular runs used the default Mesa thread count. The continuously deployed run used `LP_NUM_THREADS=3`. Each cell represents one run in that sector after warmup.

| Sector and ship | Normal FPS | Normal p95 / p99 ms | Uncapped FPS | Uncapped p95 ms | Normal mean deployed slots |
| --- | ---: | ---: | ---: | ---: | ---: |
| Blockade · Strike Fighter | 55.13 | 16.8 / 83.3 | 79.36 | 17.0 | 33.82 |
| Carriers · Gunship | 55.55 | 16.8 / 83.3 | 71.96 | 27.4 | 34.54 |
| Citadel · Bomber | 58.18 | 16.8 / 33.4 | 76.32 | 17.4 | 34.33 |
| Reckoning · Strike Fighter | 56.93 | 16.8 / 50.0 | 72.42 | 30.3 | 34.19 |

The table below uses the same missions and ships with immediate AI replacements. All **2,701 measured frames** had 20 deployed slots on each side. Frame intervals and CPU times are in milliseconds.

| Sector | Frames | FPS | p95 / p99 interval | p95 CPU | p95 simulation | Peak shots | Peak draws |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 683 | 56.60 | 16.8 / 33.4 | 4.5 | 1.3 | 81 | 26 |
| Carriers | 683 | 56.29 | 16.8 / 66.7 | 4.0 | 1.0 | 120 | 27 |
| Citadel | 661 | 54.71 | 16.8 / 83.4 | 4.3 | 1.0 | 76 | 22 |
| Reckoning | 674 | 55.94 | 16.8 / 49.9 | 3.2 | 0.7 | 67 | 27 |

**The strict 60 Hz criterion failed on this machine.** All four continuously deployed runs had median frame intervals of 16.7 ms. Across those runs 27 intervals exceeded 50 ms. The uncapped samples show headroom in average throughput. A hardware-accelerated WebGL 2 browser still needs its own test at the intended display size.

## Public instruments

Normal play exposes serializable observations. Inspect them in the console during combat. Press **F8** to show the live performance meter.

```js
riftwing.snapshot()      // Mission, save, player, targeting, teams, systems, device and sound
riftwing.check()         // Fleet assertions, WebGL error code and context health
riftwing.resetMetrics()  // Clear the timing window
riftwing.metrics()       // Intervals, CPU, simulation, draw calls, triangles and battle load
```

Percentiles use the most recent 7,200 controlled flight frames. Totals and peaks cover the entire window since reset. Menus, docking and cinematic sequences are excluded. Use `?test=1` only in the automated test harness. It adds a manual clock and a mutable game handle. **Dev Mode** in the interface keeps normal timing and uses an isolated save copy.
