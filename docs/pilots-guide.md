# Pilot’s guide

[Return to the project](../README.md) · [Engineering](engineering.md) · [Test notes](verification.md)

## Launch from Atlas

1. Pick **Meridian** for your first run. Press **I** to inspect enemy hull diagrams, compare all four craft and read your orders. Return to the Hangar and press **Enter** to launch.
2. **Hold Shift without firing.** Your ship accelerates into cruise as long as there are no nearby threats or recent hits. Follow the orange bracket across the gap. The range indicator changes as each weapon comes within reach.
3. Approach the selected shield generator from above its own side of the hull. Keep the reticle steady inside 1.65 km until the ring fills, then press **right mouse** for a guided missile. Open fire with **left mouse** inside 1.55 km. Aim at the generator itself. The rest of the shield disperses most of the hit.
4. Throttle down with **S** as you approach. **Space** tightens the turn. Pull away at the first collision warning, then boost clear. Use the next pass to kill the fighters chasing your bombers.

A quick mouse sweep changes your heading. If the cursor cannot be captured, a small on-screen stick appears. Displace it to turn continuously and move it back to center to stop turning. Switch between these styles in Settings. Arrow keys work alongside the mouse.

**Reduced motion** in Settings steadies the field of view, removes incidental shake and camera bank, reduces cinematic sweeps and turns off the full-screen glare flash. It starts from your system’s motion preference on a new profile. You can still roll and steer normally. On compatible controllers, **Controller rumble** gives different pulses for weapons, boosts and damage. Pause or leave flight to stop the motors.

![Approaching the dreadnought above Pelagos](screens/ambush.webp)

### Tune the flight view

Press **F8** in combat to see FPS, draw calls and the current 3D resolution. The targeting instruments render separately, so they stay sharp as the scene resolution changes. Compare settings during a close pass while the fleets cross. The menu and the Hangar use a different refresh rate.

Press **P → Settings → Video → Quality** to change the preset.

- **Adaptive** follows the frame rate and is the default. Give it a few seconds after launching to settle.
- **Performance** uses a smaller 3D image and simpler shading. Try this first if steering feels uneven.
- **High** and **Ultra** favor detail. Ultra can render above the display resolution, which costs more graphics time.

If the hull looks soft while the HUD stays crisp, check that the browser has hardware acceleration enabled. Moving to a different browser or file location can select a different save. Export your campaign from **Mission Select → Flight Log** before moving.

## Reconnaissance

![The 7.25 km dreadnought and its three shield generators](screens/recon.webp)

From the Hangar, press **I**, then **V**. Select Atlas or an enemy ship at the top. The length bars share a common scale. The view fits each model to the screen. Choose a system at left or click directly on a marker. Repeated selections cycle between matching mounts.

| Action | Keyboard and mouse |
| --- | --- |
| Switch ship or system | Left / right or up / down arrows |
| Rotate | Drag the model or use W / A / S / D |
| Cycle individual mounts | Q / E |
| Inspect mount or return to full ship | Enter |
| Zoom or reset | Scroll wheel or + / −, then R to reset |
| Return to briefing | Esc |

On a controller press **X** in the Hangar and **Y** in the briefing. Use the D-pad for ship and system, bumpers for individual mounts and **A** to inspect. On a touchscreen, drag to rotate and use the zoom buttons. Recon shows the original hull layout, including systems that have already been destroyed. For current damage use the tactical map in flight.

## Read the fight

| Instrument | How to use it |
| --- | --- |
| Green circle ahead of a fighter | Put the crosshair over the predicted intercept. The pip accounts for projectile speed and the target’s velocity. A hard turn can still spoil the shot. |
| Target brackets | Orange marks an enemy system, red a hostile craft. **Q** cycles contacts near the sight. Swing the nose to a new bearing to start a fresh selection. |
| Screen-edge arrow | This is a turn direction. Hold **Space** and steer toward it until the target appears. |
| Blue flank marker | A hull blocks your shot. Turn toward this temporary firing position. Once clear, return to the original bracket. Disable Flight Hints to hide these cues. |
| Amber diamonds | Look for required systems and the highlighted objective. **H** cycles vulnerable capital targets, including optional guns and bays. |
| Missile warning | An enemy lock precedes launch. Once the missile is close, tap **E** to break tracking. Light ships roll and release flares. A Gunship fires chaff and braces in place. |
| Collision countdown | Pitch toward open space. Striking a capital ship at speed can tear through shields and hull. Ramming a smaller ship hurts both craft. Allies count. Evasion cannot protect you from a collision. |
| Threat bands and radar | **T** prioritizes current attackers. **X** prioritizes Talon and raiders heading for Atlas. Hold **B** to check your tail. |
| Atlas readout | Your carrier has its own generators, batteries, defenses and launch bay. Use **Tab** to locate raids and order a defense. |
| Gold seals | You can damage the exposed armor. The last portion of each sealed system needs allied siege fire. Protect the crews on their approach. |

A launch without a completed lock fires straight ahead. Watch heat and ammunition. Both recover during combat. Auto-level is on by default. Use **L** to disable it if you prefer a fully manual roll axis.

## The flight deck

![Bastion arriving in the Hangar for Twin Carriers](screens/deck.webp)

| Class | Speed / boost in m/s | Shield / hull | What makes it useful |
| --- | ---: | ---: | --- |
| Kestrel · Interceptor | 236 / 436 | 76 / 104 | Fast turns, repeaters and an ion burst for stripping fighter shields. **F** resets heat, boost and evade, with five seconds of overdrive. |
| Meridian · Strike Fighter | 176 / 333 | 125 / 175 | Twin autocannons and six guided missiles. **F** fires a salvo. A strong choice for escort duty, flak mounts and corvette hunting. |
| Osprey · Torpedo Bomber | 104 / 203 | 195 / 330 | Lock torpedoes at 2.12 km. Use the **F** cluster spread inside 800 m. A defensive turret covers the slow turn. |
| Bastion · Assault Gunship | 76 / 158 | 720 / 1,160 | Heavy lances, rockets, independent turrets, missile screening and two fleet powers. Unlocked at the start of Twin Carriers. |

The listed boost speeds apply during combat. In open space, cruise can add up to 37% more speed. Release both triggers, hold **Shift** and fly clear of nearby fighters and capital hulls. After taking a hit, allow five seconds before cruise can engage.

**Bastion cannot roll.** Use **A / D** to strafe and hold the nose on target. **E** scatters chaff and reduces weapon damage by 72% for 2.6 seconds. The brace slows you and needs 12 seconds to recharge. Keep some distance from the deck.

Each side has 20 combat slots. Bastion and its rival each use three, with one heavy allowed per team. A side fielding a heavy flies 18 ships. The other 17 craft use one slot each. A destroyed heavy starts a 55-second rebuild. Standard craft fill the released slots, so you can keep fighting in another airframe. A normal player respawn takes four seconds.

Fly through the blue cross on Atlas or hold **G** to return voluntarily. Docking a surviving Gunship preserves its availability. Select a class and launch with full stores. The Hangar and the live Talents screen leave the battle running. Use the pause menu to stop time.

### Support a strike run

- Follow the bombers into range. The support strip counts nearby allies and indicates critically damaged ships. A blue-green cross marks a wingmate you can save.
- **F** restores hull and shields, then sustains a field for 5.5 seconds. It also repairs damaged capital hulls in range. It recharges in 14 seconds.
- **R** refills nearby weapons, clears heat and grants eight seconds of overdrive. It recharges in 21 seconds. Fire after your bombers have spent their first torpedoes.
- The standard pulse radius is **530 m**. **Relay Grid** takes it to **850 m**. A rescue can earn a talent point when a wingmate has less than 38% hull or Atlas has less than half its hull.
- Use **C** to assign four existing allies to your target, send them back to defend Atlas or restore their independent orders. Personal escorts keep their own role.

## Command the attack

![The live plot shows the full size of Harbinger and the approach lanes](screens/map.webp)

Hold **Tab** to slow combat to 38% speed. Select a blip, a mount or a system row. **Left click** targets it. **Right click** sends four existing pilots to focus fire. Select Atlas to guard the carrier. A second selection on a system row can cycle through matching mounts. Steer the cursor with the arrow keys and use **J / K** for the same orders. With a controller, hold **View**, steer with the left stick and use **RT / LT**. On touch screens, hold **Map** with one finger and tap with another.

### Make an Interceptor count

A Kestrel’s ordinary guns transfer about **0.6%** of their close-range damage through dreadnought armor. Even with a full loadout, firing at the keel wastes the opening. Look for the three Talon pilots hunting your bombers. Press **X**, take the green lead pip, then use your ion shots to open their shields. Flak mounts are a good secondary target.

- Take down three ordinary craft, one Talon or one Gunship to charge a **fleet salvo**. An ordinary ace counts for two charges. Support saves count for one.
- The strike fires automatically when ready. Select a vulnerable mount to direct it, or keep dogfighting and let Atlas choose. Your reserve holds six charges.
- If Atlas has lost its heavy battery, help a bomber get within 2.95 km. A full reserve extends this to 4.53 km against Harbinger. Watch the blue strike trace. Only fire from a surviving ally can break a seal.
- Help finish off a Talon wave to reload the surviving bombers, give them 14 seconds of overdrive and clear the salvo cooldown.

## Campaign orders

The following section reveals the mission escalations. Each sector has a ribbon worth two extra talent points the first time you meet the bonus objective and win.

### 01 · Blockade Ambush

Harbinger’s three generators have two seals each. Bring them down and look for the jump arcs around its drives. When the dreadnought leaves, the remaining corvette Sable makes a run on Atlas. Strip Sable’s shield, knock out the siege gun and destroy its engine. Hit the exposed reactor. **Siege Gun** counts down to the next broadside against Atlas. The timer turns red in the final 3.6 seconds of charging. For **Ace Hunter**, cycle threats early and look for an ace marker.

![Harbinger spooling up for the jump](screens/jump.webp)

### 02 · Twin Carriers

Scylla and Charybdis share a repair link through their hangars. Concentrate on one carrier. The first pulse arrives after 12 seconds, then every 16 seconds while the link holds. Destroy a launch bay to sever the link and slow reinforcements. Move around the bow if you cannot see into the bay. Knock out the bridge and reactor, then converge on the survivor. Switch to **Guard Atlas** if enemy bomber waves get through. **Heavy Hitter** requires a kill on the rival Gunship.

### 03 · Orbital Citadel

![The Spindle’s rings and shield pylons](screens/rings.webp)

Take out the four shield pylons. This activates the ion pulse grid. The four flak sectors around the trench power the grid. Evade, brace or duck between the walls as each ion wave reaches you. An undefended hit drains boost and shields. Clear all four flak mounts to stop the pulses, and destroy both heavy batteries to expose the reactor.

For **Trench Runner**, enter the channel from either end after the reactor opens. Line up with the illuminated lane, descend below the wall tops and stay between them until the rearm cue appears. Your ordnance refills and your guns cool. You can also attack the open core from above.

![Following the trench to the reactor](screens/trench.webp)

### 04 · Dreadnought Reckoning

![Returning to Harbinger under an eclipse](screens/eclipse.webp)

Harbinger returns with a bridge-controlled lance aimed at Atlas. Its bow and stern are 7.25 km apart. Cruise between attack runs and use the map to see which flank is closer. The 34-second countdown starts when its primary shield falls. Breaking the bridge silences the lance and broadsides. Destroy the required heavy batteries, drives and point defenses. Use the rear of the ship to line up shots on the engine nacelles. Three final seals guard the reactor. Cover the bomber formation or call fleet salvos. Destroying that reactor ends the campaign. Destroy the escort Warden first to earn **Clean Sweep**.

## Build a pilot

![Siege, Ace Pilot and Fleet Command talent branches](screens/talents.webp)

You start with one point. Destroying a subsystem or downing an ace earns one. A reactor or Gunship is worth two, and a mission clear adds three. You can buy talents while docked. Each horizontal tier has **one active talent**. Purchasing a second option in that row equips it and keeps your previous purchase. Switch between owned options free of charge. Between missions, **Free Respec** refunds all purchases without erasing mission progress. Older saves retain all purchases and initially equip the last purchase in each row.

- **Siege** starts with Arc Cascade. Follow it with Split Payload for guided salvos. Hull Breach turns module kills into structural damage. A charged Siege Lance adds a piercing shot on the eighth volley, with a 3.6-second recharge.
- **Ace Pilot** rewards low passes and repeated brake turns. Start with Hull Skimmer and Slipstream. Return to Sender hijacks a guided round within 240 m when you evade or brace. Second Sun saves you from one fatal hit per deployment.
- **Fleet Command** spreads healing through Relay Grid and brings two existing wingmates alongside for synchronized volleys. False Orders can turn wounded guns against their own ship. Drone Screen adds two small orbiting support drones.

Talent tiers cost 1, 3, 6 and 9 points. Mix branches if you like. An early Split Payload and Relay Grid pairing gives a Gunship both a powerful opening salvo and a longer repair reach.

## Review the sortie

![Scrub the flight recorder to inspect your own ship and Atlas over time](screens/recorder.webp)

On the results screen press **I**. Drag across the flight recorder to check how a change of tactics affected the carrier. The four lines track your hull and shield and those of Atlas. The breakdown below separates incoming weapons from impacts and shows how much damage came from your own guns, allied pilots and fleet weapons. The timeline stays available for this debrief. Your campaign record, ribbons, points and loadout persist across sessions.
