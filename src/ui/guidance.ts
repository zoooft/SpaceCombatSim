import type { Battle } from '../game/battle'
import { gunRange, lockRange, penetration } from '../game/arsenal'

const keys = [
  'LMB   Fire      RMB   Secondary      Q   Target      H   System',
  'SHIFT   Boost       SPACE   Drift       E   Evade       V   View',
  'X   Priority      C   Wing orders      G   Hold to dock      ESC   Pause',
]
const pad = [
  'RT   Fire     LT   Secondary     Y   Reticle     ←   System',
  'RB   Boost      LB   Drift      A   Evade      →   Switch view',
  'VIEW + ↑   Priority     L3   Orders     ↓   Hold to dock     MENU   Pause',
]

/** Keep a single line of contextual advice below the radio. Imminent risks
 * and chances to support the flight take priority over control reminders. */
export function flightHint(b: Battle, controller: boolean, stick: boolean) {
  const p = b.player,
    t = p.target
  const age = b.time - b.launched
  const idx = Math.floor(age / 5.6) % 3
  const heavy = p.kind === 'gunship'
  const fighter = p.kind === 'interceptor' || p.kind === 'strike'
  const general =
    heavy && idx === 1
      ? controller
        ? 'A   Brace     Right stick   Strafe     X   Repair     B   Charge'
        : 'E   Brace      A / D   Strafe       F   Repair      R   Overcharge'
      : (controller ? pad : keys)[idx]
  const lock = controller
    ? 'Y   Reticle    ↑   Threat    ←   System'
    : 'Q   Reticle       T   Threat       H   Hardpoint'
  const turn = controller ? 'LB' : 'SPACE',
    skill = controller ? 'X' : 'F',
    priority = controller ? 'VIEW + ↑' : 'X'
  const boost = controller ? 'RB' : 'SHIFT'
  const g = b.gunner
  if (g.active) {
    if (b.flight.incoming && p.evadeCd <= 0)
      return (controller ? 'A' : 'E') + '   Brace while the copilot steers'
    if (g.maneuver === 'Divert') return 'Copilot avoiding hull   ·   Keep firing'
    if (t && t !== g.mark && idx !== 1)
      return (controller ? 'VIEW + ←' : 'N') + '   Send the copilot toward the selected contact'
    if (idx === 1)
      return controller
        ? 'VIEW + ←   Approach       RS   Orbit radius'
        : 'N   Approach     W / S   Orbit radius     TAB   Plot course'
    return controller
      ? 'VIEW + →   Take helm       →   Swap      LB   Zoom'
      : 'Z   Take helm       V   Switch turret      SPACE   Zoom'
  }
  if (b.flight.terrainETA < 1.85) return turn + '   Brake and turn clear of the hull'
  if (b.flight.incoming) {
    if (p.evadeCd <= 0)
      return (
        (controller ? 'A' : 'E') +
        (heavy ? '   Brace and break missile tracking' : '   Roll and launch flares')
      )
    return p.kind === 'interceptor' && p.specialCd <= 0
      ? skill + '   Surge to reset your flares'
      : turn + '   Break hard or boost into a crossing turn'
  }
  const critical = b.atlas.shield / b.atlas.maxShield < 0.25 || b.atlas.integrity < 0.53
  if (heavy) {
    const r = b.combat.support()
    if (p.specialCd <= 0 && (r.critical > 0 || (r.carrier && critical)))
      return skill + '   Repair now   /   ' + (r.critical ? 'Wingmate critical' : 'Atlas in range')
    if (p.pulseCd <= 0 && p.ammo < 3 && r.wing > 0)
      return (controller ? 'B' : 'R') + '   Overcharge and rearm nearby ships'
  }
  if (critical && b.ai.order !== 'guard' && (idx === 0 || b.highAlert > 0)) {
    const k = controller ? 'L3' : 'C'
    return k + (b.ai.order === 'auto' ? ' twice' : '') + '   Send four pilots to guard Atlas'
  }
  if (heavy && (age < 10 || idx === 1))
    return controller
      ? 'VIEW + →   Take a turret       A   Brace'
      : 'Z   Take a turret      A / D   Strafe      E   Brace'
  if (b.ai.flakOnPilot && idx !== 2)
    return (controller ? '←' : 'H') + '   Target the tracking turret to clear this approach'
  if (b.flight.approach.entry && idx !== 2) return 'Follow the blue entry marker for your recon approach'
  if (b.finishField && t?.type === 'system' && t.cap === b.caps[1] && idx !== 2) {
    if (!b.flight.field) return 'Fire at the outer shell to force the jump'
    if (b.flight.approach.active && b.flight.approach.exiting)
      return 'Follow the blue exit marker, then fire at the shell'
    return t.sealed && idx === 1
      ? priority + '   Clear a path for the siege wing'
      : 'Fly above the field, turn back and fire into it'
  }
  if (b.cover.escort && b.cover.pursuer && !b.cover.airborne && b.cover.pursuer !== t && idx !== 2)
    return priority + '   Intercept the hostile chasing our marked bomber'
  if (t?.type === 'system' && t.sealed)
    return b.cover.request === t && idx !== 1
      ? priority + '   Escort the bombers closing on this seal'
      : priority + '   Hunt escorts to call in a fleet salvo'
  if (p.kind === 'bomber' && t?.type === 'system' && idx !== 2) {
    if (p.lock === 1)
      return b.flight.bombs.hit.field
        ? 'Cross the field before releasing bombs'
        : (controller ? 'LT' : 'RMB') + '   Drop glide bomb      ' + skill + '   Cluster'
    if (t.cap.shield > 0 && !t.cap.inside(p.p)) return 'Fly inside the shield to bomb the mount directly'
    return 'Hold aim within 1.06 km for 1.5s or use the drop arc'
  }
  if (!controller && stick && age < 3.4) return 'Move to turn   ·   Center to fly straight   ·   LMB to fire'
  const mission = (controller ? 'VIEW + Y' : 'Y') + '   Return to the mission objective'
  if (!t?.alive) return b.cover.airborne ? priority + '   Target Talon squadron' : mission
  const mount = t.type === 'system'
  if (!mount && idx === 1 && !b.flight.tailing) return mission
  if (mount && fighter && b.cover.airborne && idx !== 2)
    return priority + '   Hunt Talon to protect and rearm our bombers'
  if (mount && heavy && idx !== 2)
    return (controller ? 'LT' : 'RMB') + '   Siege rockets against systems. Cannons for fighters'
  if (mount && fighter && penetration(p.kind, t.cap.kind, t, 'laser') < 0.15 && idx !== 1)
    return priority + '   Hunt escorts. Two kills call a fleet salvo'
  if (b.flight.approach.active) return 'Follow the blue flank marker to clear your shot'
  if (p.focusAngle < 0.52 && p.ttl > 0.25) return turn + '   Brake and steer toward the target arrow'
  if (b.flight.obscured && p.focusAngle > 0.6)
    return mount && t.cap.shield > 0
      ? 'Flank the generator for a direct hit'
      : 'Fly around the hull to clear your shot'
  const dist = p.p.distanceTo(t.p)
  if (!mount && p.focusAngle > 0.78 && dist < gunRange(p.kind))
    return (controller ? 'RT' : 'LMB') + '   Aim at the green lead pip ahead of the ship'
  if (mount && p.focusAngle > 0.7 && dist < 242 && p.v.lengthSq() > 85 ** 2)
    return turn + '   Brake and turn for another pass'
  if (!p.boosting && dist > lockRange(p.kind) + 680 && idx !== 2 && (!heavy || age > 4))
    return boost + '   Boost to close the gap. Stop firing to cruise'
  if (p.kind === 'bomber' && p.specialCd <= 0 && p.lock >= 1 && dist < 765)
    return skill + '   Cluster bombs   /   Target in range'
  if (mount && t.seals > 0 && age > 10 && idx === 0)
    return 'Allied bomber hits and Atlas salvos break the gold seals'
  if (b.cover.charge === 0 && age > 30 && idx === 2 && !heavy)
    return 'Two kills or one ace call a fleet salvo'
  if (age > 18 && idx === 0) return lock
  return general
}
