# How Riftwing works

[Launch](../README.md) · [Pilot’s guide](pilots-guide.md) · [Verification](verification.md)

## Project map

| Responsibility | Start here |
| --- | --- |
| Startup and presentation | [main.ts](../src/main.ts), [Game](../src/runtime/game.ts), [Deck](../src/runtime/menu.ts) |
| Campaign state, backups and talents | [Profile](../src/game/profile.ts), [Flight Log](../src/ui/logbook.ts) |
| Simulation and mission transitions | [Battle](../src/game/battle.ts), [Encounter](../src/game/encounter.ts) |
| Ship data and fleet capacity | [Data](../src/game/data.ts), [Actors](../src/game/actors.ts), [Roster](../src/game/roster.ts) |
| Input, motion, aiming and guidance | [Input](../src/input.ts), [Flight](../src/game/flight.ts), [Aim](../src/game/aim.ts), [Approach](../src/game/approach.ts) |
| AI, air cover and weapons | [Director](../src/game/director.ts), [AirCover](../src/game/airCover.ts), [Arsenal](../src/game/arsenal.ts), [Combat](../src/game/combat.ts) |
| Capital systems and collisions | [Capital](../src/game/capital.ts), [hull plans](../src/game/hullPlans.ts), [Loft](../src/game/loft.ts), [Collisions](../src/game/collisions.ts) |
| Hull models and destruction | [Shipyard](../src/art/shipyard.ts), [Warships](../src/art/warships.ts), [Formation](../src/art/capitals.ts), [Rupture](../src/art/destruction.ts) |
| Live rendering and camera | [BattleView](../src/art/battleview.ts), [Chase](../src/art/camera.ts), [Screen](../src/runtime/frames.ts) |
| Flight instruments and tactical map | [HUD](../src/ui/hud.ts), [Cockpit](../src/art/cockpit.ts), [Tactical](../src/ui/tactical.ts), [Map cursor](../src/ui/mapCursor.ts) |
| Briefing and debrief | [Recon](../src/ui/recon.ts), [Survey](../src/art/survey.ts), [Recorder](../src/game/recorder.ts), [Flight report](../src/ui/flightReport.ts) |
| Audio and tactile feedback | [Mixer](../src/sound/mixer.ts), [Synthesis](../src/sound/synthesis.ts), [Rumble](../src/runtime/rumble.ts) |

## One sortie, two clocks

`Battle` owns the outcome of a sortie. It accepts a seed, controls and a sink for events. The Node tests run the same simulation without a document, audio context or GPU. For repeatable combat, use `Battle.rng` in game code. Cosmetic randomness must stay independent of it.

`Game.loop` accumulates elapsed time and advances `Battle.tick` in 1/60-second steps. A large browser stall contributes at most 240 ms. Tactical view accrues time at 38% speed. The live Hangar keeps the simulation running. Pausing, losing graphics or hiding the document stops progression. A restored WebGL context keeps the battle paused for the pilot. A launch interrupted before the first tick can also resume from its original state.

On each combat tick the fleet handles reservations and launches, updates capital weapons and orders sorties. Each pilot records a transform, cools weapons, steers and fires. Encounter mechanics and projectiles then advance and input edges are consumed. The renderer interpolates positions and orientations with the fractional remainder of the accumulator. Camera lag, particles, shake and display refresh do not feed back into targeting.

### Fleet rules

Each team has 20 fixed actor positions. A normal pilot consumes one position. A heavy at position 0 reserves 18 and 19 atomically. Their queued launches are removed. When the heavy dies, those positions return to the standard launch queue. The independent 55-second rebuild outlasts the regular four-second player respawn. The opposing captain refits once its timer expires. Docking a surviving player heavy releases the reservations immediately.

`Roster.slots(team)` counts all assigned capacity, including pending replacements. `Roster.slots(team, false)` reports deployed capacity, which can temporarily dip after losses. A team with a launched heavy and no losses has 18 physical craft. The four commanded wingmates, two potential escorts and all aces come from this roster. Small repair and screening drones are equipment.

The director separates attack, screen, escort, support and defense assignments. At most two hostile pilots can pursue the player. Flak comes from surviving gun mounts and can still hit a ship that lingers inside their arcs. A crossing fighter can also be struck by a projectile that was fired at a different target.

Talon pilots take over three existing interceptor positions. Their first deployment is at 32, 24, 24 and 18 seconds across the four levels. They hunt bomber formations. Clearing a wave with at least one pilot-assisted kill refills the surviving allied bombers, boosts them for 14 seconds and resets the fleet salvo cooldown. Three charges buy a volley. A salvo needs the Atlas battery or a surviving AI bomber within 2,950 m. With six charges a bomber can reach a flagship mount from 4,530 m.

### Aim and cover

Projectiles have fixed inertial speeds. For a shooter at the origin, relative position **r**, target velocity **v** and bolt speed *s*, the lead calculation solves `|r + vt|² = s²t²` for the earliest nonnegative time. A degenerate linear case and impossible intercepts are handled explicitly. The pip and the weapons use the same solution. A target can still accelerate away from the prediction.

Missiles have turn limits and use target generations to distinguish a respawn from a surviving pilot. The collision pass sweeps each round’s segment against the hull sections, shields and hit volumes. Hull geometry also constrains pilot motion and the chase-camera boom. For an obscured subsystem the hint system looks for a firing position with both ship clearance on the way there and line of sight to the mount. It follows the moving hull until the pilot has a shot.

### Armor and collision

One world unit represents one meter. The combat boundary has a 10,400 m radius. The dreadnought is 7,250 m long. Its longitudinal sections are shared with the render meshes, map outlines and tapered collision volumes. The station uses rotated volumes for its rings, spokes and trench. The collision sweep includes mount collars and skips the hangar opening. It checks relative velocity against a moving deck, sweeps pilot pairs and resolves mass, closing speed and surface orientation. At most 68% of an impact goes to shields. Flares and Gunship bracing do not absorb physical impacts after launch protection expires.

The weapon keeps its launching class even if its owner respawns in a new craft. At close range, the primary gun’s base multiplier depends on both ships. Flak emplacements have lighter plating, open hangars are particularly vulnerable to Strike Fighters and torpedoes carry a penetrator. Cannon damage starts tapering beyond 55% of gun range. A glancing shot on the capital shield passes 9.5% of the resulting damage to a generator.

| Attacker | Corvette | Fleet carrier | Citadel | Harbinger |
| --- | ---: | ---: | ---: | ---: |
| Interceptor | 12.2% | 3.6% | 2.3% | 0.6% |
| Strike Fighter | 79% | 43% | 35% | 24.5% |
| Torpedo Bomber | 86% | 81% | 77% | 69% |
| Assault Gunship | 59% | 48% | 42% | 36% |

Each flagship seal protects 17% of its mount’s original HP. Each generator starts with two seals, and the reactor has three. A strike from Atlas or an allied bomber torpedo removes one. The same rule applies to a fleet salvo directed by a fighter. Pilot fire, overkill and damage cascades cannot bypass the remaining protection.

## Mission transitions

| Sector | Trigger | Effect |
| --- | --- | --- |
| Blockade Ambush | Last Harbinger generator fails | Enter `warp` immediately. Harbinger leaves at 3.64 s. At 5.4 s the corvette becomes vulnerable, the target changes and control returns. The siege battery fires 10.5 seconds later, then every 9.25 to 12.25 seconds until disabled. |
| Twin Carriers | Both launch bays survive | A transfer repairs a damaged generator and nearby shields at 12 s, then every 16 s. A bay kill breaks the link. Both carriers must sink. |
| Orbital Citadel | Pylons fail | The flak grid sends out ion waves until all four flak mounts fail. Evading, bracing or sheltering in the channel protects pilots. Two heavy batteries must also go down. Crossing from an entrance to the middle with the reactor exposed earns a rearm. |
| Dreadnought Reckoning | Shield collapses | The bridge begins a 34-second lance charge. Destroying it cancels the beam and suppresses batteries. Required systems expose the reactor. Warden is an optional kill. |

Critical missions gate structural damage so an indirect cascade cannot skip the jump or a required reactor assault. Destroying Atlas triggers defeat. A decisive kill commits the result exactly once before the 6.3-second breakup sequence, followed by debrief or Victory.

## Rendering

**Build the mesh once.** [Foundry](../src/art/foundry.ts) lofts sections, extrudes planar outlines, lathes engine bells and mirrors subassemblies in local coordinates. The nose points down −Z and +Y is up. All opaque surfaces contribute to a packed geometry with paint and material attributes. UV, paint and normal seams survive index reuse. [Fighters](../src/art/fighters.ts) also exports the gun and exhaust sockets. The two halves of each capital share their layout with its collision sections. Independent mounts can rotate, become scorched wrecks and stop emitting light.

The briefing's 3D survey uses a separate orthographic camera with the same plated hull buffers and hardpoint sockets as the battle. It fits a set of support points to the visible rectangle, projects mount markers into that space and restores the renderer viewport before any launch. The flight recorder uses typed arrays for eight synchronized tracks. It retains up to 1,536 samples, halving sample density in place when a flight continues beyond capacity.

**Choose detail by projected size.** The turntable and player can use the coated model. The chase view chooses one of two conservative index subsets according to camera position. A tight box covers ordinary flight and a wider wedge accommodates banking and long booms. Outside both regions the full mesh returns. Nearby AI, distant aircraft and very small silhouettes have separate instanced batches. Turrets and shield modules also share batches. The culler tests visibility before submitting aircraft, debris and particle records.

The following triangle counts come from the mesh indices. The hull columns cover the two breakup sections together. The last column includes the hull and every intact hardpoint in full detail. Shields, engine glow, debris and particle effects are separate.

| Design | Length or diameter | Distant hull | Detailed hull | Mounts | Hull and mounts |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sable · Corvette | 646 m | 2,586 | 7,418 | 7 | 15,948 |
| Atlas · Allied carrier | 1,030 m | 3,122 | 10,806 | 9 | 21,226 |
| Scylla · Fleet carrier | 1,790 m | 3,410 | 12,234 | 10 | 24,118 |
| The Spindle · Citadel | 3,530 m | 6,624 | 27,752 | 13 | 41,940 |
| Harbinger · Dreadnought | 7,250 m | 6,590 | 40,628 | 14 | 58,482 |

For example, the allied Gunship uses 25,054 triangles on the Hangar turntable. Its intermediate model uses 5,376, the distant model 224 and the distant silhouette 80. The image comparison in the [visibility test](verification.md) checks camera-dependent triangle removal separately from distance-based model changes.

**Keep effects bounded.** The simulation recycles 960 projectile records. The visual effects pool has 1,952 particles, up to 4,608 light and trail instances, and 256 gas sprites. Removing a live projectile swaps in the last element of a dense array. Dropping an optional spark under load cannot erase a shot. Shared geometry, materials and baked hull data remain cached between flights. Scene-specific resources are disposed on departure.

**Protect HUD readability.** The WebGL canvas renders the world. Canvas 2D preserves a separate high-resolution aim and status layer. Menus are HTML, CSS and SVG. Adaptive mode measures actual frame intervals and uses hysteresis before changing the 3D resolution. Hardware starts with a 2.19-million-pixel ceiling. Detected software rasterizers use smaller targets, simpler shading and no multisample resolve. High and Ultra provide fixed quality alternatives. See [frame measurements](verification.md) for the limits of the available test machine.

## Sound and controls

A user gesture opens the Web Audio graph. The game layers generated Sound tool recordings for the original score, radio and effects with synthesized weapon transients, engine and warning sounds. The mixer uses separate music, radio and effect buses, distance and stereo placement, a master compressor and radio ducking. Priority calls can interrupt chatter. Queued reactor calls expire if they no longer apply. Captions remain usable with audio off.

Mouse lock is requested from Launch and Resume. A denied request falls back to a virtual stick. The active input source controls prompts. Touch identifiers remain independent so one finger can steer while another fires. Gamepad vibration is optional and prioritized. A controller disconnect cannot block input, and the motors reset on pause.

## Edit and regenerate assets

All runtime assets are included. Normal builds need only npm. Optional art generation also needs ImageMagick with WebP support. The sky baker needs a C++17 compiler with OpenMP.

```sh
# Regenerate all orbital panoramas and the small embedded safety copies
bash scripts/skies.sh

# Bake every playable hull, then the capital hulls
node --import tsx scripts/occlusion.ts
node --import tsx scripts/occlusion.ts fleet

# Or regenerate only the relevant mesh after changing its vertex layout
node --import tsx scripts/occlusion.ts bomber
node --import tsx scripts/occlusion.ts fleet citadel

# With a development server running on port 3000, refresh sector artwork
node scripts/posters.mjs
```

The sky baker also accepts sector numbers. The occlusion baker unwraps panel charts and integrates irradiance from software depth maps. Commit each changed `.uv` map with its matching `-ao.webp`. The geometry tests validate vertex counts and shared indices. At runtime a missing coat falls back to dynamically lit plating. An unavailable panorama uses an embedded small version of the same sector.

## Persistence and shipping

Normal progress and preferences have separate local storage records. Purchases, rewards, ship choice, equipped talents and completion persist. Each of four tiers can equip one purchased talent. A save without a loadout uses the last purchase at each tier. Buying or swapping Linked Wing while docked reassigns existing allied pilots. A battle in progress restarts on refresh. Dev Mode uses a copy of progress. Leaving Dev Mode drops that copy. Import validates the campaign envelope, talent prerequisites, earned points and records before replacing the saved campaign.

`npm run build` emits a static site with relative asset paths. `npm run portable` produces one self-contained HTML file. The portable loader lazily decodes assets from inert data blocks and caches their object URLs for the page lifetime. Its test permits a single document request with browser networking offline. See [packaging](../README.md#packaging) for hosting and file-origin behavior.
