# Pilot’s guide

[Return to the project](../README.md) · [Engineering](engineering.md) · [Test notes](verification.md)

## Launch from Atlas

1. Pick **Meridian** for your first run. Cycle its weapons with **Q / E** or select them on the deck. Press **I** to inspect enemy hull diagrams, compare all four craft and read your orders. Return to the Hangar and press **Enter** to launch.
2. **Hold Shift without firing.** Your ship accelerates into cruise as long as there are no nearby threats or recent hits. Follow the orange bracket across the gap. The range indicator changes as each weapon comes within reach.
3. Watch for **Inside Harbinger field**. Fly through the shield to attack a generator or fire into the bubble from outside to drain its charge. Either route can force the retreat. Aim within 1.65 km until the ring fills and press **right mouse** for a guided missile. Open fire with **left mouse** inside 1.55 km.
4. Throttle down with **S** as you approach. **Space** slows forward motion and tightens the turn. You still drift. Bank out before the collision countdown runs down and boost clear. Use the next pass to kill fighters chasing your bombers.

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
| Mark or clear a launch target | F |
| Zoom or reset | Scroll wheel or + / −, then R to reset |
| Return to briefing | Esc |

![Checking which flak guns cover a shot at Scylla’s battery](screens/lane.webp)

Press **Enter** to line up a run on the selected mount. Rotate the hull to look down the path you want to fly. The readout tests whether your craft fits inside the shield with a clear shot. The orange lines show intact flak guns that can reach that position. A clear shot can still put you under fire. Look for an angle with fewer guns, or hit those turrets first.

Press **F** to carry the target into your next launch. If you mark a clear approach while zoomed in, the blue **Entry** cue follows the moving hull. If the ship blocks the way, follow the flank cue until you can approach safely. You still need to acquire your weapon lock. Change targets or press **Y** to return to mission guidance.

Recon tracks live hull damage while you are docked. Crossed-out mounts have been destroyed. A mark expires if the target is lost. You can also clear it on the launch deck.

On a controller press **X** in the Hangar and **Y** in the briefing. Use the D-pad for ship and system, bumpers for individual mounts, **A** to inspect and **X** to mark. On a touchscreen, drag to rotate and tap the inspection and marking controls.

## Cross a shield

**Field** hit confirmations mean your fire stopped at the bubble. **Sys** means damage reached the mount and **Hull** means it reached the plating. A long-range round can finish the shield but its blast stays outside. A shot released inside can damage the hull, flak guns, hangars and generators immediately. A closed reactor still has blast doors. Inspect the required systems on **Tab** to open them.

The generator icons tell you how much power a ship can recover. Harbinger has three, each carrier and Atlas have two, the Spindle has four and a corvette has one. Losing a generator removes its share of both the current charge and the maximum. For example, a carrier at 60% drops to 30% when its first generator goes. The remaining one can restore it to 50%.

After a collapse you have **30 seconds** to work from outside. Each generator you destroy during the outage reduces the recharge. Break all of them to keep the shield down permanently. In the opening ambush Harbinger jumps at the first collapse.

### Choose an approach

![A tracking gun covers the upper deck. The highlighted barrel warns before firing.](screens/flak.webp)

| Target | What changes when you destroy it |
| --- | --- |
| Flak turret | The gun stops tracking you and the sector gets safer. A belly approach may have its own ventral guns. |
| Launch bay | That bay can no longer launch replacements. Surviving enemies keep fighting. Twin Carriers also lose their repair link. |
| Heavy battery | The gun stops firing on Atlas. Catch it during its 3.6-second charge to cancel the upcoming beam. |
| Bridge | The ship loses its broadsides. In Mission 4 it also loses the lance. |
| Engine | Destroy an individual bank to slow movement and turning. With every drive out the hull coasts and takes damage. |
| Reactor | Destroy the exposed core to break the hull apart. Harbinger’s core in the finale needs allied help. |

Approach from above or below using the silhouette. Look for a rotating barrel, heating coils, scorch marks, sparks and smoke. A dead emplacement loses its lights and leaves a wreck on the hull. A gun around the far side has to wait until it can see you.

![A charged battery fires from Harbinger toward Atlas](screens/broadside.webp)

When the radio calls out a charge, look for **Gun 1** or **Gun 2** and the countdown above the ship’s shield bar. Press **Tab** and select the **Batteries** row to pick the charging mount first. Clicking the countdown under the schematic always picks that gun. Right-click to send your wing.

The firing ship shows **Fired**. The receiving ship briefly displays the system hit and how much energy or armor it lost. **Stopped** confirms you interrupted the shot. If two batteries are active, the other one can still fire.

![After selecting Gun 2 on the map, a close cannon pass stops the charge](screens/stopped.webp)

## Read the fight

| Instrument | How to use it |
| --- | --- |
| Green circle ahead of a fighter | Put the crosshair over the predicted intercept. The pip accounts for projectile speed and the target’s velocity. A hard turn can still spoil the shot. |
| Target brackets | Orange marks an enemy system, red a hostile craft. **Q** cycles contacts near the sight. Swing the nose to a new bearing to start a fresh selection. |
| Screen-edge arrow | This is a turn direction. Hold **Space** and steer toward it until the target appears. |
| Blue flank marker | A hull blocks your shot. Turn toward this temporary firing position. Once clear, return to the original bracket. Disable Flight Hints to hide these cues. |
| Amber diamonds | Look for required systems and the highlighted objective. **H** favors a flak turret tracking you and cycles through exposed mounts. **Y** reacquires the mission objective. |
| Missile warning | Cross the missile’s path with a sharp turn and accelerate away. A hull can intercept it. Tap **E** on a late approach for flares and a roll. A Gunship fires chaff and braces while moving. |
| Collision countdown | Pitch toward open space. Striking a capital ship at speed can tear through shields and hull. Ramming a smaller ship hurts both craft. Allies count. Evasion cannot protect you from a collision. |
| Threat bands and radar | Look for highlighted attackers within 1.2 km. **T** prioritizes threats to you. **X** cycles Talon, threats to the marked bomber, aces and raiders heading for Atlas. Hold **B** to check your tail. |
| Atlas readout | Your carrier has its own generators, batteries, defenses and launch bay. Use **Tab** to locate raids and order a defense. |
| Gold seals | You can damage the exposed armor. The last portion of each sealed system needs allied siege fire. Protect the crews on their approach. |

Unguided rockets and missiles leave along the firing line. Bombs follow the drop arc. Guns cool when you ease off the trigger and ordnance reloads over time. Auto-level is on by default. Use **L** to disable it if you prefer a fully manual roll axis.

## The flight deck

![Bastion arriving in the Hangar for Twin Carriers](screens/deck.webp)

| Class | Speed / boost in m/s | Shield / hull | What makes it useful |
| --- | ---: | ---: | --- |
| Kestrel · Interceptor | 168 / 320 | 76 / 104 | Fast turns, repeaters and an ion burst for stripping fighter shields. **F** resets heat, boost and evade, with five seconds of overdrive. |
| Meridian · Strike Fighter | 126 / 250 | 125 / 175 | Twin autocannons and six guided missiles. **F** fires a salvo. A strong choice for escort duty, flak mounts and corvette hunting. |
| Osprey · Siege Bomber | 94 / 191 | 195 / 330 | Four glide bombs, a rear turret and a separate **F** cluster spread. Slow turns make a cleared attack lane valuable. |
| Bastion · Assault Gunship | 74 / 152 | 720 / 1,160 | Aim the lances at fighters and the siege rockets at armor. Two manned or automatic turrets, missile screening and two fleet powers. Unlocked at the start of Twin Carriers. |

**Keep a little boost in reserve.** A full tank lasts about four seconds in a dogfight. Run it dry and the engine needs 27% charge before you can boost again, about three seconds without upgrades. If a missile closes from behind, turn across its path. A short burst of **Shift** during the turn can save a late dodge. Flying straight under boost still leaves you exposed.

**Use Space to turn inside a target.** At full throttle, the Strike Fighter takes about 1.3 seconds to turn 90°. Hold the brake and it turns in 0.8 seconds. Even with the throttle closed and the brake held, it still moves forward at about 24 m/s. Leave room to clear the deck.

The listed boost speeds apply during combat. In open space, cruise can add up to 29% more speed and greatly reduce fuel use. Release both triggers, hold **Shift** and fly clear of nearby fighters and capital hulls. After taking a hit, allow five seconds before cruise can engage.

**Bastion cannot roll.** Use **A / D** to strafe and hold the nose on target. **E** scatters chaff and reduces weapon damage by 72% for 2.6 seconds. The brace slows you and needs 12 seconds to recharge. Keep some distance from the deck.

Each side has 20 combat slots. Bastion and its rival each use three, with one heavy allowed per team. A side fielding a heavy flies 18 ships. The other 17 craft use one slot each. A destroyed heavy starts a 55-second rebuild. Standard craft fill the released slots, so you can keep fighting in another airframe. A normal player respawn takes four seconds.

Fly through the blue cross on Atlas or hold **G** to return voluntarily. If Atlas loses its bay, allied AI launches stop. Emergency pickup still lets you recall with **G** and redeploy. Docking a surviving Gunship preserves its availability. Select a class and launch with full stores. The Hangar and the live Talents screen leave the battle running. Use the pause menu to stop time.

### Aim a glide bomb

![Osprey lined up on a carrier generator after crossing the shield](screens/glide.webp)

1. Use **H** to find the tracking guns. Destroy them or make another pass from a different side. Watch for fire from below the hull.
2. Point your belly toward the deck. The cross at the end of the arc predicts the first impact. Bank to rotate the arc. A free drop inherits your drift and bends away from your belly. Aim high enough that the cross lands on the mount.
3. For a guided attack, select a system. Keep it within the aiming circle with a clear line of sight for **1.52 seconds inside 1.06 km**. A lock can complete while the field is still between you and the target. Wait for the cross to reach the mount and turn green before releasing.
4. Press **right mouse** to drop. The glide path is fixed at release. Break away immediately. Use **F** to cover a larger area with cluster charges. You can check remaining loads on the wing racks or the armament readout.

### Take a Gunship turret

![Bastion’s bow station tracking a battery over Scylla](screens/turret.webp)

Press **Z** to hand over to the copilot and enter your previous turret. **1 / 2 / 3** select the helm, bow gun and aft gun. **V** swaps guns. Hold **Space** to zoom. Fire with the usual triggers. You keep control of the brace and support abilities. The other turret continues to defend the ship.

- The copilot initially heads toward your selected target. Pick a different contact with **Q**, **H**, **T**, **X** or **Y** to aim independently. Press **N** to change the flight order to that contact.
- On **Tab**, choose a hostile to approach, Atlas to guard or an empty point to orbit. Hover over empty space to preview the path, altitude and radius. A right click on a hostile also directs your wing.
- The cyan diamond on the traverse scale shows the ship’s nose. The mint chevron shows the direction of your order and points up or down toward it. The lower readout shows the current order and range.
- **W / S** shrink or widen the orbit between 180 and 810 m. The copilot can divert around a hull. Take back the helm with **1** or **Z** whenever you like.
- On a controller use **View + Right** for the seat, **Right** to swap guns, **View + Left** to approach, **LB** for zoom and the right stick for orbit distance. On touch use **Gunner**, **Approach**, **Zoom** and the map.

### Support a strike run

- Follow the bombers into range. The support strip counts nearby allies and indicates critically damaged ships. A blue-green cross marks a wingmate you can save.
- **F** restores hull and shields, then sustains a field for 5.5 seconds. It also repairs damaged capital hulls in range. It recharges in 14 seconds.
- **R** refills nearby weapons, clears heat and grants eight seconds of overdrive. It recharges in 21 seconds. Fire after your bombers have spent their first bombs.
- The standard pulse radius is **530 m**. **Relay Grid** takes it to **850 m**. Your pulse also repairs your own ship. Relay Grid’s automatic kill effect repairs nearby allies only. A rescue can earn a talent point when a wingmate has less than 38% hull or Atlas has less than half its hull.
- Use **C** to assign four existing allies to your target, send them back to defend Atlas or restore their independent orders. Personal escorts keep their own role.

## Command the attack

![The live plot shows the two carriers, the launch bays and the active link between them](screens/map.webp)

Hold **Tab** to slow combat to 38% speed. Select a blip, a mount or a system row. **Left click** targets it. **Right click** sends four existing pilots to focus fire. Select Atlas to guard the carrier. A second selection on a system row can cycle through matching mounts. Steer the cursor with the arrow keys and use **J / K** for the same orders. With a controller, hold **View**, steer with the left stick and use **RT / LT**. On touch screens, hold **Map** with one finger and tap with another.

### Make an Interceptor count

![Talon Three closing on a Strike Fighter. The missile warning shows time to impact.](screens/talon.webp)

A Kestrel’s ordinary guns transfer about **0.6%** of their close-range damage through dreadnought armor. Even with a full loadout, firing at the keel wastes the opening. Look for the three Talon pilots hunting your bombers. Press **X**, take the green lead pip, then use your ion shots to open their shields. Flak mounts are a good secondary target.

- Two ordinary kills or one ace, Talon or Gunship kill charge a **fleet salvo**. A destroyed flak turret or bay also earns a full salvo. A support save adds one charge.
- A surviving battery or bomber fires when ready. Select a vulnerable mount to direct the shot, or keep dogfighting and let the fleet choose. Your reserve holds four charges. A bomber already inside the shield with a clear shot can deliver the salvo directly.
- If Atlas has lost its heavy battery, help a bomber get within 2.95 km. A full reserve extends this to 4.53 km against Harbinger. Watch the blue strike trace. Only fire from a surviving ally can break a seal.
- Help finish off a Talon wave to reload the surviving bombers, give them 14 seconds of overdrive and clear the salvo cooldown. A mint **Cover** symbol tracks the lead bomber assigned to a stripped seal. Press **X** to find Talon and any fighter pursuing that bomber.
- Once the last enemy bay is gone, bring the enemy down to seven or fewer active slots and keep a lead of at least three. Air superiority gives your surviving allies repeated attack runs. You can win each mission while aiming exclusively at enemy craft.

## Campaign orders

The following section reveals the mission escalations. Each sector has a ribbon worth two extra talent points the first time you meet the bonus objective and win.

### 01 · Blockade Ambush

Drain Harbinger’s field or work with the bombers to destroy its three generators. Each starts with two gold seals. If a stripped generator resists your fire, cover the marked bombers or follow the blue exit cue and fire back at the shield. Watch for the jump arcs around the drives.

Sable is on picket duty before the jump. Its shields, plating, engines and guns take damage immediately. Its flak will fire back. You can disable the siege gun early. The reactor stays sealed until Harbinger leaves, and all damage carries over.

The last launch bay leaves with Harbinger. Sable carries no hangar and its surviving pilots have one life left. The corvette closes on Atlas. Destroy Sable’s generator, siege gun and three engines, then hit its exposed reactor. **Siege Gun** counts down to the next broadside against Atlas. The timer turns red in the final 3.6 seconds of charging. For **Ace Hunter**, cycle threats early and look for an ace marker.

![Harbinger spooling up for the jump](screens/jump.webp)

### 02 · Twin Carriers

Scylla and Charybdis share a repair link through their hangars. Concentrate on one carrier. The first pulse arrives after 12 seconds, then every 16 seconds while the link holds. Destroy a launch bay to sever the link and stop reinforcements from that carrier. Move around the bow if you cannot see into the bay. Destroy the two generators, bay and bridge to open its reactor. Finish it and converge on the survivor. Switch to **Guard Atlas** if enemy bomber waves get through. **Heavy Hitter** requires a kill on the rival Gunship.

### 03 · Orbital Citadel

![The Spindle’s rings and shield pylons](screens/rings.webp)

Take out the four shield pylons. The first shield collapse activates the ion pulse grid, even if the field later returns. The four upper flak sectors around the trench power the grid. Evade, brace or duck between the walls as each ion wave reaches you. An undefended hit drains boost and shields. Clear all four upper flak mounts to stop the pulses, and destroy both heavy batteries to expose the reactor. Watch for two independent underside turrets. The station can launch fighters from either arm until both hangars fall.

For **Trench Runner**, enter the channel from either end after the reactor opens. Line up with the illuminated lane, descend below the wall tops and stay between them until the rearm cue appears. Your ordnance refills and your guns cool. You can also attack the open core from above.

![Following the trench to the reactor](screens/trench.webp)

### 04 · Dreadnought Reckoning

![Returning to Harbinger under an eclipse](screens/eclipse.webp)

Harbinger returns with a bridge-controlled lance aimed at Atlas. Its bow and stern are 7.25 km apart. Cruise between attack runs and use the map to see which flank is closer. The 34-second countdown starts when its primary shield falls. Breaking the bridge silences the lance and broadsides. Remove the three generators, both heavy batteries, both drive banks and four upper point-defense turrets. The two belly guns are optional. Use the rear of the ship to line up shots on the engine nacelles. Three final seals guard the reactor. Cover the bomber formation or call fleet salvos. Destroying that reactor ends the campaign. Destroy the escort Warden first to earn **Clean Sweep**.

## Build a pilot

![Siege, Ace Pilot and Fleet Command talent branches](screens/talents.webp)

You start with one point. Destroying a subsystem or downing an ace earns one. A reactor or Gunship is worth two, and a mission clear adds three. You can buy talents while docked. Each horizontal tier has **one active talent**. Purchasing a second option in that row equips it and keeps your previous purchase. Switch between owned options free of charge. Between missions, **Free Respec** refunds all purchases without erasing mission progress. Older saves retain all purchases and initially equip the last purchase in each row.

- **Siege** starts with Arc Cascade. Follow it with Split Payload for guided salvos. Hull Breach turns module kills into structural damage. A charged Siege Lance adds a piercing shot on the eighth volley, with a 3.6-second recharge.
- **Ace Pilot** rewards low passes and repeated brake turns. Start with Hull Skimmer and Slipstream. Return to Sender hijacks a guided round within 240 m when you evade or brace. Second Sun saves you from one fatal hit per deployment.
- **Fleet Command** spreads healing through Relay Grid and brings two existing wingmates alongside for synchronized volleys. False Orders can turn wounded guns against their own ship. Drone Screen adds two small orbiting support drones.

Talent tiers cost 1, 3, 6 and 9 points. Mix branches if you like. An early Split Payload and Relay Grid pairing gives a Gunship both a powerful opening salvo and a longer repair reach.

## Review the sortie

![Scrub the flight recorder to inspect your own ship and Atlas over time](screens/recorder.webp)

On the results screen press **I**. Drag across the flight recorder to check how a change of tactics affected the carrier. The four lines track your hull and shield and those of Atlas. The lower panels give totals for the full sortie. The left one separates incoming weapons from collisions. Use **Q / E** on the right to switch between the fleet and your weapon breakdown. The first compares your hardpoint damage with that of allies and capital weapons. The second separates your main guns, ordnance, automatic turrets and talent effects. It counts guided and free releases by ammunition spent. A multishot launch uses one load. The timeline stays available for this debrief. Your campaign record, ribbons, points and loadout persist across sessions.

![The weapons tab breaks down damage by source and shows how many releases were locked](screens/weapons.webp)
