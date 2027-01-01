import type { Battle } from '../game/battle'

const keys = [
  'LMB   Fire      RMB   Secondary      Q   Target      H   System',
  'SHIFT   Boost       SPACE   Drift       E   Evade       V   View',
  'T   Threat      C   Wing orders      G   Hold to dock      ESC   Pause',
]
const pad = [
  'RT   Fire     LT   Secondary     Y   Reticle     ←   System',
  'RB   Boost      LB   Drift      A   Evade      →   Switch view',
  '↑   Threat     L3   Wing orders     ↓   Hold to dock     MENU   Pause',
]

/** One hint occupies the instructor strip. Do not stack callouts over the
 * flight path or compete with the red lock and missile warnings. */
export function flightHint(b: Battle, controller: boolean, stick: boolean) {
  const p = b.player,
    t = p.target
  const age = b.time - b.launched
  const idx = Math.floor(age / 5.6) % 3
  const general = (controller ? pad : keys)[idx]
  const lock = controller
    ? 'Y   Reticle    ↑   Threat    ←   System'
    : 'Q   Reticle       T   Threat       H   Hardpoint'
  const turn = controller ? 'LB' : 'SPACE'
  const ability = controller ? 'X' : 'F'
  if (!t?.alive) return lock
  if (b.flight.approach.active) return 'Fly toward the blue flank marker to clear your shot'
  if (p.focusAngle < 0.52 && p.ttl > 0.25) return turn + '   Brake and steer toward the target arrow'
  if (b.flight.obscured && p.focusAngle > 0.6) {
    if (t.type === 'system' && t.cap.shield > 0) return 'Fire into the red shield or flank the generator'
    return 'Fly around the hull to clear your shot'
  }
  if (t.type === 'craft' && p.focusAngle > 0.78)
    return (controller ? 'RT' : 'LMB') + '   Aim at the green lead pip ahead of the ship'
  if (
    t.type === 'system' &&
    p.focusAngle > 0.7 &&
    p.p.distanceToSquared(t.p) < 242 ** 2 &&
    p.v.lengthSq() > 85 ** 2
  )
    return turn + '   Brake and turn for another pass'
  if (p.kind === 'gunship') {
    const r = b.combat.support()
    if (p.specialCd <= 0 && (r.critical > 0 || (r.carrier && b.atlas.integrity < 0.5)))
      return ability + '   Repair now   /   ' + (r.critical ? 'Wingmate critical' : 'Atlas in range')
    if (p.pulseCd <= 0 && p.ammo < 3 && r.wing > 0)
      return (controller ? 'B' : 'R') + '   Overcharge and rearm nearby ships'
    if (idx === 1 && p.ttl > 5)
      return controller ? 'X   Repair    B   Overcharge' : 'F   Repair       R   Overcharge'
  }
  if (p.kind === 'bomber' && p.specialCd <= 0 && p.lock >= 1 && p.p.distanceToSquared(t.p) < 765 ** 2)
    return ability + '   Cluster bombs   /   Target in range'
  if (!controller && stick && age < 3.4) return 'Move to turn   ·   Center to fly straight   ·   LMB to fire'
  if (age > 18 && idx === 0) return lock
  return general
}
