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
| Bomb trajectory and projectile hits | [BombPath](../src/game/bombs.ts), [CapitalTrace](../src/game/trace.ts), [Gunnery](../src/ui/gunnery.ts) |
| Player-operated turrets | [Gunner](../src/game/gunner.ts), [Emplacement](../src/art/emplacement.ts), [Map cursor](../src/ui/mapCursor.ts) |
| Capital motion and broadsides | [Fleet](../src/game/fleet.ts), [Encounter](../src/game/encounter.ts) |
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

Each replacement comes from a surviving launch bay. An opening formation can be in flight before the first wave. Destroy a bay and the next launch must use a different one. When the last bay goes, queued fighters, heavy refits and reserve Talon pilots stay grounded. Atlas has a separate emergency pilot pickup so a loss of its bay does not strand a player in the Hangar. Its AI reinforcements still stop.

The director separates attack, screen, escort, support and defense assignments. At most two hostile pilots can pursue the player. Separately, up to two flak guns can track the pilot, with a 0.46-second gap between assignments. Each acquires a craft and generation, warns the pilot for 0.54 seconds and rechecks line of sight before every shot of a three-round burst. Removing the mount cancels the rest of its burst. Rounds already in flight remain dangerous. A crossing fighter can also be struck by a projectile fired at another target.

Talon pilots take over three existing interceptor positions. Their first deployment is at 32, 24, 24 and 18 seconds across the four levels. They hunt bomber formations. Clearing a wave with at least one pilot-assisted kill refills the surviving allied bombers, boosts them for 14 seconds and resets the fleet salvo cooldown. Two charges buy a volley. A kill on an ordinary fighter earns one. An ace, heavy, flak gun or bay earns two. Salvos prefer a surviving bomber inside the field with a clear shot within 1,240 m. Otherwise an operational Atlas battery and bridge can deliver the strike. Losing either requires a real bomber within 2,950 m. Four charges extend its reach to 4,530 m against a flagship.

A fully stripped seal can mark a bomber approach for up to 68 seconds. The escort cue uses the nearest assigned bomber and its current pursuer within 1,300 m. The reference changes when orders, generations or survival change. After all enemy bays are lost, an advantage of at least three active slots against seven or fewer defenders enables repeated salvos. The first charge arrives after five seconds and subsequent charges every 20 seconds. The fleet still needs a valid source and target.

### Aim and cover

Straight-firing bolts have fixed inertial speeds. For a shooter at the origin, relative position **r**, target velocity **v** and bolt speed *s*, the lead calculation solves `|r + vt|² = s²t²` for the earliest nonnegative time. A degenerate linear case and impossible intercepts are handled explicitly. The pip and the weapons use the same solution. A target can still accelerate away from the prediction.

Missiles have turn limits and use target generations to distinguish a respawn from a surviving pilot. The collision pass sweeps each round’s segment against the hull sections, shields and hit volumes. Hull geometry also constrains pilot motion and the chase-camera boom. For an obscured subsystem the hint system looks for a firing position with both ship clearance on the way there and line of sight to the mount. It follows the moving hull until the pilot has a shot.

The flight model requests 32% of normal speed at minimum throttle, 19% with the brake held, and limits backward drift with a 14% forward floor outside collision stagger. Bracing uses a lower floor. Only the forward component is corrected. Lateral drift and strafe survive the clamp. A full combat boost spends 24.8% of the reservoir per second and an empty reservoir must refill to 27% before reignition.

**Bombs.** The belly vector includes bank and roll. A free bomb inherits 94% of the current velocity plus a forward ejection of 156 m/s and a downward ejection of 22 m/s. It accelerates along that belly vector at 69 m/s². A guided bomb needs a clear system inside 1,060 m and a 0.948 aim dot for 1.52 seconds. It solves a fixed arc to the moving mount on release. The sight samples the same curve and calls the same capital sweep as the live projectile. The first shield, hull or system intercept determines the cross. A later course change or a destroyed system can invalidate the prediction.

**Turrets.** The Gunship copilot writes to a separate set of ordinary flight controls. A contact order stores its generation. A chart waypoint uses XZ coordinates at the present altitude and rises over a hull if necessary. Steering checks mount collars and the hull sweep, chooses a flank, and can divert. Turret yaw and pitch stay independent of that heading. Returning the helm clears the order and cancels the zoom. A manned station replaces its automatic gun. It uses the same pilot, shields, ammunition and repair timers.

### Battery telemetry

Each capital ship tracks its outgoing, incoming and interrupted shots separately. The [fleet controller](../src/game/fleet.ts) samples the target’s field, mount or hull on either side of the damage call. Its contact display reports the actual loss on that layer. A beam that exhausts a sliver of field displays just that sliver. Armor spill into the keel is excluded from the number for a mount. The [instruments](../src/ui/tactical.ts) keep a simultaneous return volley visible. A radio warning carries the ID of a live, charging gun. Losing the battery or its fire control cancels the warning and the shot.

### Planning an approach

[AttackLane](../src/game/planning.ts) converts the selected viewing direction into a candidate firing position, with room for the selected airframe inside the current shield. Two separate queries test the pilot’s inbound path and the first surface a shot would hit. The range test and occlusion check for each flak gun are the same ones used by the [combat director](../src/game/director.ts). The count estimates how many guns cover the position, including idle guns. The director still limits concurrent attacks on the player.

A designation holds a mount ID and optionally the bearing in ship-local coordinates. The live Hangar rechecks the ID against the battle. On launch, [Approach](../src/game/approach.ts) transforms the bearing with the ship and tests the player’s route. An obstructed waypoint yields to flank guidance. This command does not move the aircraft or advance weapon lock.

### Armor and collision

One world unit represents one meter. The combat boundary has a 10,400 m radius. The dreadnought is 7,250 m long. Its longitudinal sections are shared with the render meshes, map outlines and tapered collision volumes. The station uses rotated volumes for its rings, spokes and trench. Each hull has a local bounding volume hierarchy laid out in depth-first order. One failed bounds test skips a whole group of sections. The hierarchy follows the authored section order so the same surface wins ties at seams. Broad-phase padding includes the diagonal expansion of an angled ring block. There are no tree updates as a ship turns, and the collision loop requires no stack allocations.

The collision sweep includes mount collars and skips the hangar opening. It checks relative velocity against a moving deck, sweeps pilot pairs and resolves mass, closing speed and surface orientation. At most 68% of an impact goes to shields. Flares and Gunship bracing do not absorb physical impacts after launch protection expires.

The weapon keeps its launching class even if its owner respawns in a new craft. At close range, the primary gun’s base multiplier depends on both ships. Flak emplacements have lighter plating, open hangars are particularly vulnerable to Strike Fighters and glide bombs carry a penetrator. Cannon damage starts tapering beyond 55% of gun range. The primary-fire table uses the ordinary armor multipliers before range falloff.

| Attacker | Corvette | Fleet carrier | Citadel | Harbinger |
| --- | ---: | ---: | ---: | ---: |
| Interceptor | 12.2% | 3.6% | 2.3% | 0.6% |
| Strike Fighter | 79% | 43% | 35% | 24.5% |
| Siege Bomber | 86% | 81% | 77% | 69% |
| Assault Gunship | 11.21% | 9.12% | 7.98% | 6.84% |

Gunship cannon and turret damage against systems is 19% of the class’s base armor multiplier. The shaped-charge rockets instead use 128%, 117%, 117% and 108% respectively. A glide bomb on armor multiplies its class factor by 1.6. A direct hit on a fighter delivers 29% of the bomb’s damage.

**Field boundaries.** An inward crossing sweeps against the oriented ellipsoid used by the renderer. Incoming fire spends its damage against field energy. The killing hit cannot leak splash through a collapsed field. A shot already inside can hit plating, generators or other live hardware before the field drops. The Siege Lance talent can pierce the shell. A generator loss multiplies current charge by the surviving count divided by the previous count. Capacity uses the remaining fraction of the original count. Restart waits for 1,800 ticks and uses the surviving capacity at that instant. Losing the final generator cancels the timer.

**Motion and fire.** Fleet patrol time scales with surviving engine fraction. The last engine loss stops rotation, leaves 3.2% drift and starts a hull leak. The station rotates independently. Heavy batteries aim, charge for 3.6 seconds and then resolve a beam from the muzzle against field or metal. Fire periods vary by hull and mission. The Dreadnought warning requires a real charging gun, a live bridge and an available radio channel. Destroying the gun or bridge interrupts the charge. Player-directed fleet salvos and the bridge lance use separate triggers.

Each flagship seal protects 17% of its mount’s original HP. Each generator starts with two seals, and the reactor has three. A strike from Atlas or an allied bomber’s bomb removes one. The same rule applies to a fleet salvo directed by a fighter. Pilot fire, overkill and damage cascades cannot bypass the remaining protection.

## Mission transitions

| Sector | Trigger | Effect |
| --- | --- | --- |
| Blockade Ambush | Harbinger’s field reaches zero | Enter `warp` immediately. Harbinger leaves at 3.64 s. Enemy launches end. At 5.4 s the corvette becomes vulnerable, the target changes and control returns. The siege battery fires 10.5 seconds later, then every 9.25 to 12.25 seconds until disabled. |
| Twin Carriers | Both launch bays survive | A transfer repairs a damaged generator or tops up the live field and nearby shields at 12 s, then every 16 s. A bay kill breaks the link. Both carriers must sink. |
| Orbital Citadel | First shield collapse | The flak grid sends out ion waves until all four upper flak mounts fail. The ventral pair has independent fire control. Evading, bracing or sheltering in the channel protects pilots. Two heavy batteries must also go down. Crossing from an entrance to the middle with the reactor exposed earns a rearm. |
| Dreadnought Reckoning | Shield collapses | The bridge begins a 34-second lance charge. Destroying it cancels the beam and suppresses batteries. Required systems expose the reactor. Warden is an optional kill. |

Critical missions gate structural damage so an indirect cascade cannot skip the jump or a required reactor assault. Destroying Atlas triggers defeat. In the finale a permanent loss of every possible seal breaker can also trigger defeat. The check accounts for bomber replacements and bombs still in flight. A decisive kill commits the result exactly once before the 6.3-second breakup sequence, followed by debrief or Victory.

## Rendering

**Build the mesh once.** [Foundry](../src/art/foundry.ts) lofts sections, extrudes planar outlines, lathes engine bells and mirrors subassemblies in local coordinates. The nose points down −Z and +Y is up. All opaque surfaces contribute to a packed geometry with paint and material attributes. UV, paint and normal seams survive index reuse. [Fighters](../src/art/fighters.ts) also exports the gun and exhaust sockets. The two halves of each capital share their layout with its collision sections. Independent mounts can rotate, become scorched wrecks and stop emitting light.

The briefing's 3D survey uses a separate orthographic camera with the same plated hull buffers and hardpoint sockets as the battle. It fits a set of support points to the visible rectangle, projects mount markers into that space and restores the renderer viewport before any launch. The flight recorder uses typed arrays for eight synchronized tracks. It retains up to 1,536 samples, halving sample density in place when a flight continues beyond capacity.

**Choose detail by projected size.** The turntable and player can use the coated model. The chase view chooses one of two conservative index subsets according to camera position. A tight box covers ordinary flight and a wider wedge accommodates banking and long booms. Outside both regions the full mesh returns. Nearby AI, distant aircraft and very small silhouettes have separate instanced batches. Turrets and shield modules also share batches. The culler tests visibility before submitting aircraft, debris and particle records.

The following triangle counts come from the mesh indices. The hull columns cover the two breakup sections together. The last column includes the hull, closed reactor doors and every intact hardpoint in full detail. Shields, engine glow, debris and particle effects are separate.

| Design | Length or diameter | Distant hull | Detailed hull | Mounts | Hull and mounts |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sable · Corvette | 646 m | 2,586 | 7,418 | 9 | 22,018 |
| Atlas · Allied carrier | 1,030 m | 3,122 | 10,806 | 12 | 27,652 |
| Scylla · Fleet carrier | 1,790 m | 3,410 | 12,234 | 14 | 34,758 |
| The Spindle · Citadel | 3,530 m | 6,624 | 27,752 | 15 | 49,472 |
| Harbinger · Dreadnought | 7,250 m | 6,590 | 40,628 | 16 | 66,014 |

For example, the allied Gunship uses 26,362 triangles on the Hangar turntable. Its intermediate model uses 5,376, the distant model 224 and the distant silhouette 80. The image comparison in the [visibility test](verification.md) checks camera-dependent triangle removal separately from distance-based model changes.

**Keep effects bounded.** The simulation recycles 960 projectile records. The visual effects pool has 1,952 particles, up to 4,608 light and trail instances, and 256 gas sprites. Removing a live projectile swaps in the last element of a dense array. Dropping an optional spark under load cannot erase a shot. Shared geometry, materials and baked hull data remain cached between flights. Scene-specific resources are disposed on departure.

**Protect HUD readability.** The WebGL canvas renders the world. Canvas 2D preserves a separate high-resolution aim and status layer. Menus are HTML, CSS and SVG. Adaptive mode measures actual frame intervals and uses hysteresis before changing the 3D resolution. Hardware starts with a 2.19-million-pixel ceiling. Detected software rasterizers use smaller targets, simpler shading and no multisample resolve. High and Ultra provide fixed quality alternatives. See [frame measurements](verification.md) for the limits of the available test machine.

## Sound and controls

A user gesture opens the Web Audio graph. The game layers generated Sound tool recordings for the original score, radio and effects with synthesized weapon transients, engine and warning sounds. The mixer uses separate music, radio and effect buses, distance and stereo placement, a master compressor and radio ducking. Priority calls can interrupt chatter. Queued reactor calls expire if they no longer apply. Captions remain usable with audio off.

A browser may keep `AudioContext.resume()` pending if it has no output device or lacks user activation. The mixer coalesces duplicate requests from held inputs, allows a trusted gesture to supersede an automatic request and handles cancellation on navigation. An unrelated completion cannot clear a newer pause or resume request.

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
