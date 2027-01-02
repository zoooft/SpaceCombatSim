# Verification

[Launch](../README.md) · [Pilot’s guide](pilots-guide.md) · [Engineering](engineering.md)

**Playtest results** · [Campaign times](#campaign-balance) · [Dogfighting](#fighting-for-air-superiority) · [Gunship stations](#flying-from-the-gunship-turrets) · [Flight handling](#flight-handling) · [Bombs and flak](#isolated-weapon-and-field-checks) · [Real-time flights](#real-time-browser-flights) · [Frame measurements](#frame-measurements)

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
node scripts/timing-chart.mjs
ENFORCE=1 npm run test:gunnery
for seed in 15793 6369 74539; do
  for duty in 1 .42 .22; do
    SEED=$seed DUTY=$duty ENFORCE=1 npm run test:air-war
  done
done
npm run test:browser
QUALITY=ultra npm run test:browser
npm run test:assault
npm run test:planning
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

Use `PORTABLE=1` with any browser suite to check the one-file edition. On Linux machines without a physical GPU, `MESA=1` requests Chromium ANGLE over Mesa llvmpipe. This requires an EGL-capable Mesa installation. Omit it to test the browser’s own graphics configuration. The adapter and software flag are available in `riftwing.snapshot().device`. Use `SHOTS=0` to skip PNG artifacts. The cockpit check still reads the displayed HUD. Set `QUALITY=high` or `QUALITY=ultra` on the browser campaign to verify the detailed flight shaders. Each launch checks the active preset and prints the actual 3D resolution.

### Test the downloaded file directly

On a desktop with a display, run the following from the project root. The disk test defaults to a visible Firefox window. A Linux CI worker can supply a virtual display with `xvfb-run -a npm run test:disk`. Headless Firefox may lack WebGL 2. Set `HEADED=0` only with a compatible driver.

```sh
npx playwright install firefox
npm run portable
npm run test:disk
```

Use `-- --launch-only` for a normal local-file launch and settings reload. The full run continues through the campaign. `FIREFOX=0` selects Chromium on machines that allow local file navigation. A separate `PORTABLE=1 npm run test:browser` exercises the bytes in memory on managed machines.

To check the attack instruments directly from disk on a desktop with Firefox installed by Playwright, run the following command.

```sh
FIREFOX=1 HEADED=1 GAME_URL="file://$PWD/release/Riftwing.html" npm run test:assault
```

The assault test selects the virtual stick in Firefox and leaves Chromium on its default direct controls. Use `STEERING=stick` or `STEERING=relative` to require a specific mode. The test prints the actual input mode after launch.

## What runs

| Suite | Coverage |
| --- | --- |
| `npm test` | Deterministic combat and progression, every legal class and sector combination, threat allocation, warning cadence, support, talent effects, movement, lead math, docking, defeat, mission events, geometry, save validation, audio queues and frame statistics. |
| `test:balance` | Three seeds across every legal sector and class, plus 15 matched flights with evasion disabled. Reports time, losses, shield breaks, hit sources, Talon activity, allied support, attacker cap and objectives. `ENFORCE=1` requires wins in every active flight and at least 80% within 5–10 minutes. |
| `TALENT_PATHS=1 npm run test:balance` | Replays all 15 combinations with each branch fully equipped. Uses a separate file, `artifacts/talent-paths.json`. The pilot starts with 19 points, buys a single path using the normal purchase function and checks all four active tiers. The default seed offset is 999. `SEEDS` can supply a comma-separated list. |
| `test:attrition` | An unattended battle in each sector with normal AI and no damage overrides. The pilot holds Recall and stays docked. Checks that both fleets launch replacements, bombers attack Atlas, the unprotected fleet eventually loses and no mission unlocks. |
| `test:air-war` | Each Interceptor and Strike Fighter pursues only airborne enemies. The test rejects an attack command at a subsystem, a launch after the last bay is gone or a victory without damage from surviving allies. `DUTY` limits firing opportunities in each eight-second window. |
| `test:gunnery` | Four starting seeds, three missions and two manned stations. The copilot flies every pass. The gunner uses approach, aim, fire, support, brace and wing orders. After a loss, the pilot waits for the entire heavy refit. Checks orbit time, shield entry, formation costs and weapon attribution. |
| `test:assault` | Staged browser passes test the curved bomb sight, simulated and observed impacts, charge and interruption, gunner commands, tracking flak, escort and pursuer tracks, radar, ace selection and a full Citadel field restart. |
| `test:planning` | Six viewport sizes. Inspect live mounts, alter the line of approach, mark a ventral turret, change aircraft, follow the entry cue and clear an invalidated mark while docked. |
| `test:browser` | Title through Victory in a real browser. A deterministic pilot supplies only flight controls for the campaign. It opens Fleet Recon in each briefing, rotates, zooms, checks projected mount locations and checks that the renderer restores its viewport. The flight checks all four ribbons, the jump and corvette handoff, class availability, mission records, reload and campaign backup. Separate fixtures exercise simultaneous heavy losses, support saves, missile screening, timed rebuild and Atlas defeat. The browser also denies access to local storage to verify the session-only warning and the download and restore flow. |
| `test:input` | Early launch while assets stream, left and right mouse chords in both orders, keyboard, a simulated fourth-slot gamepad and vibration actuator, multi-touch movement, pause and tactical orders. The pilot also returns a surviving Gunship, inspects hardware at seven viewport sizes, then launches a Bomber and checks the restored fleet slots. |
| `test:flightdeck` | Stages crossing fighters and a missile attack. Checks range-gated lead, Talon selection, cockpit instruments, the sector map, evasive roll, Gunship brace and imminent collision warnings. |
| `test:live` / `test:campaign` | Real-time Playwright mouse and key events drive one mission or the full campaign. The test pilots read the public instruments for guidance. No mutable game handle, time stepping, injected damage or mission skips. A fresh context starts with Mission 1 and spends points earned in previous sectors. A separate checkpoint file for each steering mode supports `RESUME=1` after interruption. |
| `test:recovery` | Forces real WebGL context losses during launch and active combat, checks state and image restoration and then changes sector. For a network build, three deliberately broken graphics responses also exercise the low-resolution sky and dynamic hull lighting. Those three fallback notices are expected only in this test. |
| `test:visibility` | Compares the pixels of 24 rendered frames against the complete hull geometry at exactly the same camera position and time. All four classes, both flight detail levels and three points in a sortie are covered. The script defaults to the High preset. |
| `test:soak` | Twelve launches, simulation, rendering and exits across the four sectors in one tab. After warming all caches the last pass may not exceed the second pass’s texture, geometry or program counts. Set `PASSES` to extend it. |
| `test:disk` | Resolves the HTML path to a file URL and disables networking. The first run uses no query string or mutable game API. It checks the title, Hangar, launch, 20 slots per fleet, audio readiness, displayed instruments and settings persistence. A new context then runs the full browser campaign on that file. |
| `test:portable` | Compares the embedded textures, audio, fonts, badge and notices against the source files. Use `-- --assets-only` to stop after that step. The full run continues with the browser campaign, input tests and a real-time first sortie with browser networking disabled. Only the generated HTML is fulfilled in memory. Any extra web request fails the check. This verifies the one-file payload separately from local file navigation policy. |

The browser harness records page exceptions, failed HTTP responses, console errors, shader errors and invalid WebGL operations. It also samples `gl.getError()` and the context state. PNGs and JSON reports go in `artifacts/`. Fresh contexts keep tests separate from a pilot’s normal save.

## Frame pacing

```sh
LEVEL=all npm run benchmark
LEVEL=all UNLIMITED=1 npm run benchmark
LEVEL=all FLEET_STRESS=1 npm run benchmark
LEVEL=all FLEET_STRESS=1 UNLIMITED=1 npm run benchmark
LEVEL=all ENGAGED=1 npm run benchmark
cp artifacts/benchmark-engaged.json artifacts/display.json
LEVEL=all ENGAGED=1 UNLIMITED=1 npm run benchmark
node scripts/frame-chart.mjs artifacts/display.json artifacts/benchmark-engaged.json artifacts/comparison.svg
LEVEL=2 ENGAGED=1 TRACE_FRAMES=1 npm run benchmark
LEVEL=4 QUALITY=high WIDTH=1920 HEIGHT=1080 BENCH_MS=15000 npm run benchmark
LEVEL=all STRICT_FPS=1 npm run benchmark
```

The benchmark uses the shipped flight loop and mouse/keyboard interface. Each run begins with 20 deployed slots on both sides. A pilot coasts toward the front line with cannon and secondary fire, then cycles threats or activates ship abilities. Audio, targeting, full HUD, projectiles, capital weapons, AI and respawns remain active. The first 4.5 seconds are a separate warmup. Each measured interval defaults to 12 seconds. The test prints the effective **3D render size** as well as the **browser viewport**.

- **Frame interval** is elapsed time between animation frame timestamps. The CPU column is time spent in the game callback through WebGL submission. GPU work and compositing can continue after submission.
- **Strict pass** requires at least 59 FPS, a 95th percentile interval of at most 18.5 ms and between 95% and 105% coverage of the wall-clock sample. Without `STRICT_FPS=1` a miss is reported and the remaining sectors still run.
- **Uncapped** launches Chromium with the frame limit and GPU vsync disabled. It measures available throughput. Its intervals can vary even when average throughput exceeds 60 FPS.
- **Load** includes deployed slot and projectile averages, peaks and the number of sampled frames at full deployed capacity. Replacement queues remain part of the 20-slot allocation through casualties.
- **Configuration** accepts `LEVEL=1` through `4` or `all`, `QUALITY=auto`, `performance`, `high` or `ultra`, `WIDTH`, `HEIGHT`, `WARM_MS`, `BENCH_MS` and an optional legal `SHIP`. Copy `artifacts/benchmark.json` between runs to retain multiple captures.

The comparison chart takes the two engaged JSON reports in display-timed, then uncapped order. Keep the same browser, graphics adapter, viewport, quality setting and ship choice. Omit the output filename to update `docs/screens/frame-pacing.svg`.

### Inspect long intervals

`TRACE_FRAMES=1` attaches a Chromium performance trace only during the timed window. The optional `rendererTrace` in the JSON report includes animation callbacks, minor and major collections, browser pixel readbacks and layer updates on the renderer thread. Each event type reports its count, median, p95, maximum and the number of events longer than one 60 Hz frame. Missing event types yield zero samples and null durations. The trace keeps aggregate timing only. Tracing incurs its own overhead, so leave it off for ordinary comparisons.

A frame can include several overlapping events. Do not sum the durations. A long interval may also originate outside the animation callback. For example, in this software configuration Chromium can copy the WebGL surface back for compositing. The flight loop itself does not request a pixel readback.

### Sustained 20 versus 20

`FLEET_STRESS=1` is an optional synthetic test. The test harness launches replacements from their bays on the same tick an AI pilot dies. This holds the deployed count at 40 even as pilots are shot down. It keeps the normal flight clock, rendering, player rules, damage, effects, three-slot reservations and separate Gunship rebuild. The GPU must continue to render combat while explosions and fresh launches overlap. Every timed frame must have 40 deployed slots and the pilot must finish the sample in combat. The fixture is confined to a test page and writes `artifacts/benchmark-stress.json`.

`ENGAGED=1` applies the same replacement rule and supplies the test pilot’s steering, target selection, gun, missile and ability controls on each tick. The pilot flies into the opening engagement. Warmups are 9.2, 13.5, 10.4 and 5.45 seconds so the sample starts near the crossing of each pair of fleets. The browser still advances and draws the game on its usual animation clock. Output goes to `artifacts/benchmark-engaged.json`.

Use the default mode to measure the campaign with its actual rebuild and launch delays. That mode also checks for an absent mutable game handle.

## Release observations

[The single HTML file](https://github.com/zoooft/SpaceCombatSim/blob/fdec4d129dd14b824887bdcfd9cdf7059dac3b68/release/Riftwing.html) contains 37 game assets and eight font subsets. Its badge, notices and binary assets matched the project files. SHA-256 `f482df2e4a50f8b8a95e7ffffce7a875807580d2a7abd32c69ed6df3963a88a2`.

Chromium 156 and Firefox 162 ran on Linux with a four-CPU quota and software rendering. Firefox opened the download directly from disk. Managed Chromium blocked file navigation, so Playwright supplied the exact bytes as its initial response. Both offline paths disabled networking and rejected any attempt to fetch additional web assets.

**How to read the results.** The seeded studies use simulation time and include deaths and redeployment. The unaccelerated browser flights use elapsed time between flight and outcome screens. They include the final cinematic. All pilots in this report are automated. A human pilot's times will vary.

### Campaign balance

![Times by mission, starting ship and training for 90 successful seeded flights](screens/mission-times.svg)

All 45 untrained flights finished. **42 took between five and ten minutes.** The three starting seeds were 999, 18,173 and 49,807. Each seed covered all 15 available ship and sector combinations. The times are outcomes of combat. There is no minimum survival timer.

| Sector | Wins | In range | Mean | Fastest | Slowest | Mean losses | Atlas hull left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 9/9 | 9 | 6:02 | 5:12 | 8:43 | 2.4 | 77% |
| Carriers | 12/12 | 12 | 7:03 | 5:07 | 9:33 | 4.6 | 81% |
| Citadel | 12/12 | 10 | 7:08 | 4:37 | 11:17 | 5.2 | 86% |
| Reckoning | 12/12 | 11 | 7:25 | 5:14 | 10:41 | 3.2 | 85% |

Each active flight included a shield break, at least one damaging collision, fire from both capital fleets and at most two pilots pursuing the player. The Gunship runs include any Bomber sorties during a refit. The last column measures the pilot’s share of damage to hardpoints. It excludes field energy, plating and allied follow-up fire.

| Starting craft | Flights | First break | Breaks | Losses | Fleet salvos | Allies lost to Talon | Pilot share |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Interceptor | 12 | 42.3 s | 7.6 | 4.2 | 24.2 | 5.1 | <0.1% |
| Strike Fighter | 12 | 37.6 s | 8.9 | 5.5 | 26.7 | 14.3 | 11.1% |
| Siege Bomber | 12 | 36.1 s | 7.6 | 2.7 | 8.1 | 20.5 | 63.7% |
| Gunship | 9 | 50.4 s | 19.9 | 3.2 | 8.8 | 21.8 | 58.2% |

**Missile counterplay.** For 15 pairs on the same starting seeds, disabling the roll or brace button changed the average ordnance damage from 4.6 to 460.1 and average losses from 4.3 to 11.9. The second group lost 3 missions. Each pair diverges naturally after the first maneuver.

A separate [tail-chase test](../tests/attack-run.test.ts) starts with a missile fired from 640 m astern at a Strike Fighter. In all four sectors a hard turn beginning at 0.85 seconds to impact or a boosted turn at 0.56 seconds escaped. A straight boost, a straight flight or an unboosted turn at 0.56 seconds left less than 28 of 125 shield. This exercise removes screening by nearby fighters and uses neither flares nor invulnerability.

**Upgraded replays.** On the first seed, each pilot could also buy and equip a complete branch. 21 of these 45 runs landed in the target range. Upgraded builds can finish sooner than five minutes, particularly on repeat bombing runs.

| Branch | Wins | In range | Mean | Losses | Shield breaks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Siege | 15/15 | 8 | 5:42 | 3.6 | 7.7 |
| Ace pilot | 15/15 | 7 | 5:11 | 1.5 | 8.6 |
| Fleet command | 15/15 | 6 | 5:03 | 1.3 | 22.9 |

### Fighting for air superiority

**72 wins in 72 attempts without aiming at any capital ship.** These pilots used only Interceptors and Strike Fighters. They did not select hardpoints or fire at them. They could still direct attention to fighters, defend bomber runs and earn fleet salvos. A stray projectile can still touch a hull.

The pilots flew all four missions at each of three seed offsets and three firing schedules. Each entry gives the average clear time. The 42% and 22% columns permit firing during just the first 3.36 or 1.76 seconds of each eight-second interval. Figures in the final two columns cover all 18 flights in that sector.

| Sector | Wins | Full window | 42% | 22% | Fleet salvos | Atlas hull left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 18/18 | 5:04 | 5:14 | 5:03 | 18.4 | 93% |
| Carriers | 18/18 | 6:32 | 7:10 | 7:37 | 27.3 | 86% |
| Citadel | 18/18 | 6:51 | 9:13 | 9:20 | 32.3 | 91% |
| Reckoning | 18/18 | 6:35 | 9:17 | 8:45 | 30.5 | 89% |

In every Blockade run the enemy eventually ran out of fighters. The median gap from the last usable hangar leaving to the final defender falling was 42 seconds. The launch counter stayed fixed even when an elite wave or heavy refit was pending. Across all sectors the test checks this counter every simulation step after the last bay is gone.

**Unattended control.** Holding recall and staying docked produced four defeats. Blockade 9:51 (Atlas lost) · Carriers 13:24 (Atlas lost) · Citadel 14:08 (Atlas lost) · Reckoning 11:23 (Strike wing lost).

### Flying from the Gunship turrets

**24 wins from the gun seats.** The player never piloted a pass. Each flight used one turret for the entire mission and waited in the live Hangar for any rebuild. In every flight the copilot entered the shield envelope and reached an orbit under orders. This includes time inside the ellipsoid when its field was down. The damage columns measure average total damage to hardpoints from the manned cannon and rockets, excluding shield depletion, plating, automated guns and the allied wing.

| Station | Sector | Wins | Mean | Inside | Losses | Cannons | Rockets |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bow | Carriers | 4/4 | 8:42 | 2:19 | 3.0 | 2,772 | 20,992 |
| Bow | Citadel | 4/4 | 5:36 | 3:10 | 1.2 | 3,062 | 23,686 |
| Bow | Reckoning | 4/4 | 7:05 | 4:48 | 1.2 | 3,400 | 32,422 |
| Aft | Carriers | 4/4 | 7:57 | 1:58 | 3.0 | 2,139 | 18,632 |
| Aft | Citadel | 4/4 | 6:28 | 3:35 | 1.5 | 3,199 | 27,481 |
| Aft | Reckoning | 4/4 | 6:45 | 4:25 | 1.2 | 2,660 | 27,544 |

### Flight handling

An isolated [flight control check](../tests/attack-run.test.ts) runs each airframe at 60 simulation steps per second. For this comparison, the pilot started at full throttle in clear space and held full yaw until the nose moved 90°. Holding the trigger prevented cruise assist. The two straight-line speeds at right were sampled after five seconds at zero throttle, then five more seconds with the brake held. All speed columns use m/s. Paired values show the [previous build](https://github.com/zoooft/SpaceCombatSim/commit/f9d0cd7ab5f7abaf874b0b82193f7f78d0b2dc40) and this release.

| Craft | Full speed | 90° in s | On brake (s) | On boost (s) | Zero throttle | Braking |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Interceptor | 236 → 168 | 0.73 → 1.05 | 0.63 | 1.23 | 53.8 | 31.9 |
| Strike Fighter | 176 → 126 | 0.95 → 1.33 | 0.80 | 1.58 | 40.3 | 23.9 |
| Siege Bomber | 104 → 94 | 1.53 → 1.68 | 1.00 | 1.98 | 30.1 | 17.9 |
| Gunship | 76 → 74 | 2.13 → 2.20 | 1.58 | 2.62 | 23.7 | 14.1 |

The Interceptor and Strike Fighter lost about 29% of their full-throttle speed and turn rate. Braking shortens the turn. Boost helps the pilot travel farther across an incoming missile’s path. Combat boost ran for 4.03 seconds on every airframe, down from 5.17. With the button held, it returned 3.08 seconds after depletion. Repeated taps did not bypass recovery. All four still had more than 60% fuel after five seconds of uninterrupted cruise.

### Isolated weapon and field checks

[Controlled attack passes](../tests/balance.test.ts) began under the field, 607 m from Harbinger’s generator or 144 m from Warden’s. Each aimed shot began with a full lock and used the regular damage, flight and collision rules. Both flagship seals survived all player attacks. The individual rows describe one firing window or one release.

| Weapon | Target | Damage | Generator lost |
| --- | --- | ---: | ---: |
| Interceptor, 1 s of fire | Harbinger | 1.08 | 0.014% |
| Strike Fighter, 1 s of fire | Harbinger | 35.28 | 0.453% |
| Strike Fighter, 1 s of fire | Warden | 113.76 | 2.209% |
| Gunship, 1 s of fire | Harbinger | 17.24 | 0.222% |
| Gunship siege rocket | Harbinger | 213.84 | 2.749% |
| Bomber glide bomb | Harbinger | 736.37 | 9.465% |
| Glide bomb with Split Payload | Harbinger | 1,192.92 | 15.333% |

The [browser approach](../scripts/assault.mjs) used a different target, a moving carrier generator. The predicted contact took 0.846 seconds. The projectile struck after 0.850 seconds within 2.51 m of the predicted point. The pilot could turn away after release. The test also checked that the four visible bomb racks lost one store.

A second pass started outside the Citadel, with one of four pylons gone. A cannon hit removed the last two units of field energy. On the 1,799th simulation step the field was still dark. On step 1,800 it returned at three quarters of original capacity. The station’s ion pulses stayed active.

**Capital batteries.** A real charge produced a beam at the expected tick, reduced the receiving field and lit the firing mount on its own ship. A separate radio call matched a charging battery by ID. A Strike Fighter then picked a weakened second gun from the map and destroyed it during its charge. No beam fired at the scheduled time. A separate [unit test](../tests/attack-run.test.ts) covered simultaneous return fire and interruption at the bridge.

**Clearing a moving carrier.** The [Bomber pass test](../tests/attack-run.test.ts) flew the same 1,692 m line at 94 m/s, 185 m above or below Scylla’s flak mounts. Each 18-second pass spent more than ten seconds within an active shield. The test ran four seeds on both faces, removing the first gun and then both guns. Only the moving carrier’s weapons fired. Each destroyed gun reduced both the shots fired and the damage received on every seed.

| Approach | Both guns active | One gun active | Both cleared |
| --- | ---: | ---: | ---: |
| Above the ship | 407.4 | 208.1 | 0.0 |
| Under the ship | 252.5 | 141.7 | 0.0 |

Amounts are the Bomber’s average combined shield and hull loss. The live fleet can still attack a cleared approach.

**Recon.** The [approach check](../scripts/planning.mjs) tested six sizes from 320 × 568 to 1440 × 810. The battery had a shot from 345 m covered by two guns. From the tested bearing on the hangar an 850 m shot had no flak coverage. The ventral turret had a clear shot from 367 m covered by one gun. Changing ships preserved the designation, launching gave no free weapon lock, and the loss of a marked hardpoint cleared the pending order.

### Browser campaign

[Playwright](../scripts/verify.mjs) started with a clean profile, used the Hangar to launch, advanced the simulation on a controlled clock and flew through all four victory conditions. The production web build and the single HTML at both Adaptive and Ultra produced identical mission records without shader, WebGL or console errors or warnings on Mesa. Times here are combat time on the mission recorder. A pilot may fly other craft after losing a Gunship.

| Mission | Starting craft | Flight | Kills | Aces | Deaths | Saves | Systems | Shield breaks | Atlas |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | Interceptor | 5:23 | 68 | 12 | 1 | 0 | 3 | 4 | 97% |
| Carriers | Gunship | 6:03 | 49 | 13 | 3 | 7 | 14 | 18 | 87% |
| Citadel | Strike Fighter | 9:03 | 66 | 26 | 8 | 0 | 10 | 11 | 83% |
| Reckoning | Siege Bomber | 9:51 | 26 | 9 | 5 | 0 | 17 | 15 | 89% |

The first pilot did **zero direct hardpoint damage**. Friendly ships dealt the damage. Three systems destroyed with fleet support earned the pilot contribution credit. The flagship warped, the last enemy bay left the sector and the corvette went down. In the finale, allies broke nine seals, the flagship split and the campaign save recorded victory.

On a second renderer, ANGLE over Vulkan SwiftShader, the offline campaign generated the same four records and no errors. The driver issued 4 pixel readback performance warnings.

**Direct file launch in Firefox 162.0.1.** [The disk test](../scripts/disk.mjs) opened the release from its local path with the network disabled. It passed a title-to-flight launch with no test API and retained the new quality setting after reload. In a fresh context the same local file ran all four missions using a controlled clock. Times on the recorder were 5:24 · 6:03 · 9:51 · 9:16. Each mission completed its optional objective. The game downloaded, imported and restored progress, including a separate transfer with storage disabled. Firefox recorded no errors or warnings. Small numeric differences between engines can change the outcome of individual dogfights.

**Sound.** The mixer had left resume promises pending when a browser had no output device. Repeated input followed by a reload produced 41 rejected requests. After coalescing those requests, the same test produced zero rejections. Three [transport tests](../tests/transport.test.ts) cover concurrent inputs, fast pause and resume, and a denied start. In another disk launch, Firefox ran through an isolated virtual stereo output. The flight mixed 105 sounds by the evasion sample. A 48 kHz capture confirmed a quiet pause, audible output on resuming, and a −4.9 dBFS peak. There was no physical speaker or microphone in this test.

**Extracted offline package.** A second Firefox run opened the zipped game's HTML after extraction into a directory containing spaces, a number sign and accented characters. The file matched the single download. With networking disabled, `QUALITY=high npm run test:disk` used the full 1280 × 720 scene on all four launches. It reached Victory with the same four mission records as Adaptive. This was a controlled-clock graphics and campaign check. The frame timing tests below ran separately.

**Tactical map input.** The first Firefox attempt to pick Atlas used a locked pointer. Playwright split one move into five events. Their relative distances added up to more than twice the intended horizontal travel and the cursor hit the map edge. For reproducible clicks, the Firefox fixture now selects the virtual stick in Settings. The Chromium fixture used captured relative motion. Both selected Guard, an empty orbit point and a hostile target, then interrupted a charged battery with a separate map selection. The Firefox flight instruments and six-size planning checks also passed. A second Firefox run retained pointer lock and sent calibrated DOM mouse movements followed by Playwright clicks. It hit all four targets within a pixel on each axis. This verifies the relative event handler. The original five-step Playwright motion remains unreliable under Firefox pointer lock. Physical mouse hardware was unavailable.

### Real-time browser flights

[The second pilot](../scripts/live.mjs) sent keyboard and mouse events to the public game. Both flights launched from the [offline combat build](https://github.com/zoooft/SpaceCombatSim/commit/809ae0e5d0332df13523a35ab655dd7dea4fae02) at 1280 × 720. The subsequent [browser patch](https://github.com/zoooft/SpaceCombatSim/commit/2185dc39e584863a4c614f852cfa107ecb323389) changed software renderer detection and audio startup. The flight controls, simulation and mission scripts are identical. The pilot had access to read-only telemetry, a real advantage over a human pilot. It could buy talents between missions but could never set a target, advance the clock, modify a ship or change damage through the diagnostic interface.

Paired values list relative mouse first and virtual stick second. Allied share includes the friendly carrier and escorts. It excludes personal fire. Total times run from first control to each outcome, including combat redeployments. They exclude the time spent choosing a ship or upgrades between missions.

| Sector | Starting craft | Mouse | Stick | Deaths | Shield breaks | Allied share | Enemy beams |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | Strike Fighter | 6:55 | 9:10 | 5 / 6 | 8 / 9 | 73% / 74% | 52 / 68 |
| Carriers | Gunship | 2:56 | 2:45 | 0 / 0 | 8 / 10 | 69% / 64% | 38 / 39 |
| Citadel | Siege Bomber | 3:47 | 3:26 | 1 / 1 | 4 / 4 | 40% / 29% | 22 / 26 |
| Reckoning | Siege Bomber | 10:37 | 7:09 | 5 / 4 | 9 / 6 | 17% / 27% | 75 / 62 |

**Both campaigns ended in Victory.** Total play times were 24:15 with 11 losses and 22:30 with 11 losses. Both sides fired on the other fleet in all eight flights. The player faced at most two pursuing fighter pilots. The game passed WebGL and roster checks on every outcome screen, and reloading preserved each complete pilot record.

The stick pilot forced Harbinger to jump with 2 of the six generator seals still intact. In the final assault, both crews had to break all nine seals, including those over the reactor.

In Twin Carriers the two pilots logged 4 / 7 support saves and 8 / 10 shield breaks. The hardpoint damage recorded under main guns was 1,589 / 1,371. Ordnance contributed 12,389 / 13,313. The totals include any redeployments during a heavy refit.

**Real-time flight from disk.** On Firefox with virtual audio enabled, an additional full-speed run launched the final release without the test API. It finished Blockade in 8:23 using the Strike Fighter, with 6 losses, 4 ace kills and 49% of Atlas remaining. Both fleets fired a combined 110 broadsides. The game unlocked Twin Carriers and verified the save after a real reload. All playtests were automated and ran independently of the isolated pacing tests below.

### Reliability and output checks

**Save migration.** A completed campaign from the [previous version](https://github.com/zoooft/SpaceCombatSim/commit/1a8756e791d8bba9ce588dd611fdc0748e563417) survived replacing the HTML in place. The old version also exported a backup. A second Firefox profile started from one point and opened the current game under a different filename. Importing the backup and reloading restored the exact record, including four results, nine talent purchases and 98 points earned. The test paths contained spaces, accented characters and a number sign.

- Both the working copy and a fresh checkout passed all **114 Node tests**. The fresh checkout also passed formatting, type checking and the production build. Its web files and regenerated single HTML were byte-for-byte identical to the packaged versions.
- The visibility test compared 24 flight frames with culling on and off. All 12,441,600 pixels matched.
- Five consecutive tours launched 20 missions in one browser tab. Once the four environments were loaded, each return to the menu reported 12 textures, 65 geometries and 18 shader programs. Each sector’s combat allocations were stable from the second tour through the fifth. These counts come from Three.js and do not measure total browser memory.
- Forced WebGL context loss recovered on launch and in combat, preserving projectiles, cooldowns, allocation and progress. The web build also launched with three missing visual assets deliberately intercepted. The game reported fallback graphics for each one.
- Playwright exercised keyboard, mouse, emulated touch and controller input. The checks covered both Gunship seats, approach and focus orders, docking, launch, the talent deck, the tactical map, reduced motion, save import and export, pause and settings. Physical controller vibration and mobile GPU performance were not measured.

### Frame measurements

The following runs use the single HTML on ANGLE and Mesa llvmpipe with two raster threads. The viewport and flight instruments are 1280 × 720. Adaptive quality selects the internal scene resolution independently. The final column shows that resolution at the end of each window. Software rendering uses simplified shaders and detail levels.

![Percentage of combat frames over 25 ms and 50 ms in each mission, with and without display timing.](screens/frame-pacing.svg)

**Engaged pilot, display timing enabled.** All 40 combat slots were deployed on every measured frame. The test pilot steered and fired while both fleets crossed. The fixture immediately launched replacements for fallen AI to keep the load constant. The regular campaign has launch and rebuild delays. Times in the table are milliseconds.

| Sector | Frames | FPS | Median | p95 | p99 | CPU p95 | Physics p95 | Peak shots | Peak draws | 3D |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 651 | 54.18 | 16.7 | 16.8 | 83.3 | 4.0 | 1.3 | 76 | 15 | 476 × 268 |
| Carriers | 637 | 53.01 | 16.7 | 16.8 | 99.9 | 4.4 | 1.3 | 82 | 19 | 476 × 268 |
| Citadel | 644 | 53.59 | 16.7 | 16.8 | 83.3 | 4.9 | 1.0 | 77 | 16 | 476 × 268 |
| Reckoning | 667 | 55.51 | 16.7 | 16.8 | 66.6 | 2.6 | 0.8 | 79 | 34 | 476 × 268 |

**0 of 4 active flights met all three frame timing targets.** The combined rate was 54.07 FPS. Of 2,599 measured intervals, 87 exceeded 25 ms including 38 over 50 ms. These runs do not establish a sustained 60 FPS on a hardware GPU.

The next table lists **FPS / p95 interval in milliseconds**. In the regular and immediate launch rows, the pilot coasts into the fight. In the uncapped rows, Chromium disables its frame limiter and GPU vsync. A high uncapped average can hide uneven frame delivery.

| Mode | Blockade | Carriers | Citadel | Reckoning |
| --- | ---: | ---: | ---: | ---: |
| Engaged, uncapped | 82.33 / 16.8 | 83.82 / 17.8 | 67.39 / 29.5 | 72.48 / 29.6 |
| Regular launches | 57.59 / 16.8 | 57.59 / 16.8 | 58.34 / 16.8 | 55.04 / 16.8 |
| Immediate launches | 56.68 / 16.8 | 57.18 / 16.8 | 57.18 / 16.8 | 56.41 / 16.8 |
| Immediate, uncapped | 77.87 / 16.7 | 73.85 / 16.4 | 73.52 / 17.1 | 76.82 / 16.4 |

The four uncapped engaged runs delivered 76.51 FPS in aggregate. Their p95 intervals ranged from 16.8 to 29.6 ms. The target concerns frame delivery as well as average rendering throughput.

**Separate Twin Carriers trace.** Chromium captured 696 animation callbacks. Of these, 1 exceeded 16.67 ms. It recorded 5 minor and 0 major garbage collections. The longest recorded collection took 1.58 ms. The 696 layer updates had a median of 10.57 ms, with 24 over budget. The 696 browser pixel readbacks had a median of 8.19 ms, with 8 over budget.

**Close carrier pass.** The original 45-second warmup and 14.5-second sample ended in the Hangar. Scylla’s flak destroyed the Gunship before the last frame. The benchmark rejected this window because the pilot had left combat. With `ENGAGED=1 LEVEL=2 WARM_MS=36000 BENCH_MS=12000` the Gunship pilot fought from T+36.2 to T+48.3 seconds during the measured window. With 49 shots in flight at peak, this sample reached 50.84 FPS with p95 33.4 ms and p99 33.4 ms.

**Firefox local file.** A separate engaged run opened the HTML from disk using Firefox, a virtual display, a virtual stereo device and llvmpipe with one raster thread. All 2,749 measured frames had 20 deployed slots per side. The rate across the four sectors was 57.21 FPS. The browser, compositor and worker count differ from the Chromium measurements. To reproduce, use `FIREFOX=1 HEADED=1 GAME_URL="file://$PWD/release/Riftwing.html" LEVEL=all ENGAGED=1 npm run benchmark` from the project root with a working audio device and display.

| Sector | Frames | FPS | Median | p95 | p99 | CPU p95 | Peak shots | 3D |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Blockade | 696 | 57.92 | 17.1 | 17.3 | 33.9 | 7.0 | 76 | 574 × 323 |
| Carriers | 685 | 57.00 | 17.1 | 17.3 | 34.3 | 7.0 | 87 | 476 × 268 |
| Citadel | 687 | 57.17 | 17.1 | 17.4 | 34.5 | 8.0 | 76 | 476 × 268 |
| Reckoning | 681 | 56.75 | 17.1 | 17.3 | 34.4 | 9.0 | 79 | 476 × 268 |

**Repeatability.** Repeating the four Chromium engaged measurements at the same settings produced 58.59 / 57.67 / 55.43 / 57.09 FPS in sector order, with 20 frames longer than 50 ms. Pooling all eight display-timed windows gives **55.63 FPS**. All 5,349 frames had 40 slots deployed. Of these, 139 took longer than 25 ms and 58 took longer than 50 ms. The Chromium comparison table retains the first run.

**Checking the browser patch.** Four extra Twin Carriers traces used a 13.5-second sample each. The release ran first and last (58.59 and 59.04 FPS). The version before the audio and renderer detection changes ran twice in between (57.71 and 58.89 FPS). The runs are too short to isolate a change in performance. Across the two release traces, 4 of 1,595 animation callbacks and 32 of 1,594 layer updates exceeded 16.67 ms. No single recorded garbage collection exceeded that budget.

For a check on your own computer, press **F8** in combat to see the resolution and frame rate. Compare Adaptive or Performance during a close pass. The frame rate in menus is capped separately.

## Public instruments

Normal play exposes serializable observations. Inspect them in the console during combat. Press **F8** to show the live performance meter.

```js
riftwing.snapshot()      // Mission, save, player, targeting, teams, systems, device and sound
riftwing.check()         // Fleet assertions, WebGL error code and context health
riftwing.resetMetrics()  // Clear the timing window
riftwing.metrics()       // Intervals, CPU, simulation, draw calls, triangles and battle load
```

Percentiles use the most recent 7,200 controlled flight frames. Totals and peaks cover the entire window since reset. Menus, docking and cinematic sequences are excluded. Use `?test=1` only in the automated test harness. It adds a manual clock and a mutable game handle. **Dev Mode** in the interface keeps normal timing and uses an isolated save copy.
