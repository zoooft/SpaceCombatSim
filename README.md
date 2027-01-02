# Riftwing · Fleet Assault

![Riftwing flight deck with a Meridian strike fighter over Pelagos](docs/screens/title.webp)

Launch from **ACS Atlas** in a four-mission campaign. Hunt a 7.25 km dreadnought, separate two linked carriers, dive into a fortress trench and fight through a total eclipse. Each fleet gets 20 combat slots. Expect roughly five to ten minutes per battle, plus time in the Hangar.

Riftwing is an original Three.js arcade flight game. Its ships, hull layouts, star systems, controls, music and radios were built for this campaign. It runs locally in a WebGL 2 browser. No game server, account or external asset service is needed.

## Launch

**[Download Riftwing.html](https://github.com/zoooft/SpaceCombatSim/raw/refs/heads/work/release/Riftwing.html)** (about 36 MiB). Save the file and open it in a WebGL 2 browser. The game includes its own music, textures and fonts and works offline.

### Run from source

Use Node.js 22.12+ or 24 LTS and npm. The development build listens on the URL printed by Vite.

```sh
npm ci
npm run dev
```

- **Start Campaign** opens the first Hangar. Choose a ship, spend your first talent point if you like and press **Enter** to launch.
- **Mission Select** shows your unlocked sectors. Use **Flight Log** there to review victories, transfer a campaign or back it up.
- **Dev Mode** on the main menu or Mission Select opens all four sectors for practice. Toggle it with **F9**. It uses a separate copy of your campaign and keeps the Gunship locked in Mission 1.
- **Flight Controls** has keyboard, controller and touch layouts. Settings include steering mode, sensitivity, assistance, reduced motion, shake, controller vibration, captions, audio levels and graphics quality.
- **Release builds** can run from a static web host or a single portable HTML file. See [Packaging](#packaging).

## Pick your role

![Compare the four ships against Harbinger’s armor in the sortie briefing](docs/screens/briefing.webp)

Use **Q / E** in the Hangar to inspect your weapons up close. Press **I** to compare armor penetration, turn speed and weapon range. From the briefing press **V** for a rotatable 3D view of the fleet, including the belly guns. Press **Enter** on a mount and rotate the model to see which turrets can reach you there. Use **F** to mark the approach for your next launch. Switch frames for free when you dock.

- **Interceptor**. Hunt Talon aces with **X**. One ace or two regular kills earn an allied salvo against armor that your own repeaters barely dent.
- **Strike Fighter**. Protect Atlas from bombers, then hunt the corvette or pick off flak guns.
- **Siege Bomber**. Drop bombs from the belly rack along the amber arc. Hold a mount in sight within 1.06 km for a 1.52-second lock to guide the glide. Clear tracking flak before your run.
- **Assault Gunship**. Available from Mission 2. Use the cannons against fighters and siege rockets against hardpoints. Brace, strafe and repair your wing. Take either turret with **Z** or **2 / 3** and direct your copilot with **N** or the tactical map. A loss puts this three-slot ship in drydock for 55 seconds.

## First sortie

![Bastion flanked by both carriers in the ring plane](docs/screens/carriers.webp)

Start with the Strike Fighter. **Hold Shift without firing** to cruise toward the selected generator. Leave fuel for a boosted turn if a missile closes. Braking tightens your turn and preserves forward drift.

**Shoot the shield or fly through it.** Hits from outside drain field energy. From inside, your fire damages plating and exposed systems directly. Strike missiles lock within 1.65 km and guns reach 1.55 km. A surviving generator reboots a depleted field after 30 seconds at its remaining capacity. Harbinger jumps on the first collapse in Mission 1. No enemy reinforcements arrive after that.

**Gold seals require the fleet.** Keep allied bombers and Atlas batteries alive. They break seals on Harbinger’s generators and reactor. Follow the mint **Cover** mark to defend the strike lead. Keep killing enemy craft to earn salvos or select a vulnerable mount to direct the next strike.

| Action | Keyboard and mouse |
| --- | --- |
| Steer | Mouse or arrow keys |
| Throttle and roll or Gunship strafe | W / S or scroll wheel, A / D |
| Afterburner and brake drift | Shift, Space |
| Evasive roll and flares or Gunship brace | E when a missile closes |
| Fire primary and secondary | Left / right mouse button or J / K |
| Cycle reticle, threat, priority or capital targets | Q or middle click, T, X, H |
| Return to the mission objective | Y |
| Gunship stations | Z toggles pilot and turret. 1 / 2 / 3 select pilot, bow, aft. V swaps turrets. |
| In a turret | N orders an approach. W / S change orbit radius. Hold Space to zoom. |
| Class ability and Gunship overcharge | F, R |
| Order four wingmates | C cycles Focus Fire, Guard Atlas and Free Hunt |
| Look around | V switches chase and cockpit views, hold B for rear view |
| Toggle auto-level | L |
| Tactical map | Hold Tab. Left click to target, right click to direct your wing. Pick Atlas to defend it. A gunner can click empty space to set an orbit. |
| Briefing, fleet recon and flight recorder | I in the Hangar, V in the briefing, I in the debrief |
| Repair, rearm or change ship | Fly through the blue Atlas bay or hold G for 1.8 seconds |
| Pause, mute, frame meter, fullscreen | Esc or P, M, F8, F11 |

**Atlas can be destroyed.** The battle continues during a live redeployment. Pause if you need time to read the controls or study a build. If the browser prevents pointer lock, the mouse becomes an on-screen flight stick. Move toward the center to fly straight.

Print the [four-page flight reference](docs/Riftwing-flight-reference.pdf) for controls, ship selection, shield entry, bombing and Gunship station orders. Read the [pilot's guide](docs/pilots-guide.md) for mission tactics, talent builds and support saves.

## Packaging

```sh
npm run build
npm run preview
```

Serve the contents of `dist/` over HTTP or HTTPS. The bundle uses relative asset URLs and can live in a subdirectory. To build a single file for offline use, run the following command.

```sh
npm run portable
```

Open `release/Riftwing.html` in a browser that permits local HTML and WebGL 2. Scripts, styles, fonts, textures, sound and notices are included. Some managed browsers disable local file navigation. Use the static web build in those environments.

Normal progress saves in the browser's local storage. Moving between origins, changing a file path or using private browsing can give you a different save. Export a JSON backup from **Mission Select → Flight Log** before moving. Import shows both records and waits for confirmation. Controls and sound preferences stay on the current device. If the game reports **This session only**, export your progress before closing or reloading the tab.

## Verification

```sh
npm test
npm run test:attrition
ENFORCE=1 npm run test:air-war
ENFORCE=1 npm run test:gunnery
ENFORCE=1 npm run test:balance
TALENT_PATHS=1 npm run test:balance
npm run test:portable -- --assets-only
npx playwright install chromium
npm run test:browser
npm run test:assault
npm run test:planning
npm run test:input
npm run test:flightdeck
npm run test:campaign
npm run test:recovery
npm run test:visibility
npm run test:soak
LEVEL=all npm run benchmark
FLEET_STRESS=1 LEVEL=all npm run benchmark
ENGAGED=1 LEVEL=all npm run benchmark
```

The browser checks start their own server by default. They use a local Chromium executable when available. Set `CHROMIUM` for a custom path or `GAME_URL` to check a running build. After `npm run portable`, use `PORTABLE=1` to test the standalone file with networking disabled. An optional `MESA=1` path selects llvmpipe on supported Linux hosts without a GPU.

To check a download directly from disk, install Playwright’s Firefox with `npx playwright install firefox`. Run `npm run test:disk` on a machine with a display or use `xvfb-run -a npm run test:disk` on Linux with Xvfb. This opens the actual file offline, tests a normal launch and a settings reload, then flies all four missions in a fresh browser context. Use `npm run test:disk -- --launch-only` for a quick check.

- [Engineering guide](docs/engineering.md) covers simulation, steering, rendering, asset generation and sound.
- [Verification notes](docs/verification.md) explain each test, what runs in real time, performance budgets and measured results.
- [Third-party notices](public/NOTICE.txt) include Three.js and the bundled font licenses.
