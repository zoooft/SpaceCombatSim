# Riftwing · Fleet Assault

![Riftwing flight deck with a Meridian strike fighter over Pelagos](docs/screens/title.webp)

Fly from the carrier **ACS Atlas** in a four-mission space battle campaign. Hunt the flagship Harbinger, fight through two linked carriers, cut a path into an orbital fortress and stop the flagship from escaping again.

Riftwing is an original Three.js arcade flight game. Its ships, hull layouts, star systems, controls, music and radios were built for this campaign. It runs locally in a WebGL 2 browser. No game server, account or external asset service is needed.

## Launch

**[Download Riftwing.html](https://github.com/zoooft/SpaceCombatSim/raw/refs/heads/work/release/Riftwing.html)** (29.45 MiB). Save the file and open it in a WebGL 2 browser. The game includes its own music, textures and fonts and works offline.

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

## First sortie

![Bastion flanked by both carriers in the ring plane](docs/screens/carriers.webp)

The first locked target is already a shield generator. Move the mouse to steer and fire at the red shield. When the lock ring fills, use your secondary weapon. On a fighter, follow the green lead pip. A blue **Flank** cue suggests a firing position if the hull blocks a subsystem.

| Action | Keyboard and mouse |
| --- | --- |
| Steer | Mouse or arrow keys |
| Throttle and roll | W / S or scroll wheel, A / D |
| Afterburner and brake drift | Shift, Space |
| Evasive roll and flares | E |
| Fire primary and secondary | Left / right mouse button or J / K |
| Cycle reticle, threat or capital targets | Q or middle click, T, H |
| Class ability and Gunship overcharge | F, R |
| Order four wingmates | C cycles Focus Fire, Guard Atlas and Free Hunt |
| Look around | V switches chase and nose views, hold B for rear view |
| Toggle auto-level | L |
| Tactical schematics | Hold Tab |
| Repair, rearm or change ship | Fly through the blue Atlas bay or hold G for 1.8 seconds |
| Pause, mute, frame meter, fullscreen | Esc or P, M, F8, F11 |

**Atlas can be destroyed.** The battle continues during a live redeployment. Pause if you need time to read the controls or study a build. If the browser prevents pointer lock, the mouse becomes an on-screen flight stick. Move toward the center to fly straight.

Print the [two-sided flight reference](docs/Riftwing-flight-reference.pdf) for keyboard, controller and touch controls, aiming and ship abilities. Read the [pilot's guide](docs/pilots-guide.md) for mission tactics, talent builds and support saves.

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
npx playwright install chromium
npm run test:browser
npm run test:input
npm run test:campaign
npm run test:recovery
npm run test:visibility
npm run test:soak
LEVEL=all npm run benchmark
FLEET_STRESS=1 LEVEL=all npm run benchmark
```

The browser checks start their own server by default. They use a local Chromium executable when available. Set `CHROMIUM` for a custom path or `GAME_URL` to check a running build. An optional `MESA=1` path selects llvmpipe on supported Linux hosts without a GPU.

- [Engineering guide](docs/engineering.md) covers simulation, steering, rendering, asset generation and sound.
- [Verification notes](docs/verification.md) explain each test, what runs in real time, performance budgets and measured results.
- [Third-party notices](public/NOTICE.txt) include Three.js and the bundled font licenses.
