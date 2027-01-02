import { BOMB_RANGE } from './bombs'
import type { Projectile, Weapon } from './actors'
import type { Capital, Hardpoint, HullType } from './capital'
import { clamp, type ShipClass, ships } from './data'

// Fractions of kinetic energy that reach a capital's systems. Both fleets
// have the same armor. A flyweight's fast cycling is for chasing small craft.
const plating: Record<HullType, Record<ShipClass, number>> = {
  corvette: { interceptor: 0.122, strike: 0.79, bomber: 0.86, gunship: 0.59 },
  carrier: { interceptor: 0.036, strike: 0.43, bomber: 0.81, gunship: 0.48 },
  atlas: { interceptor: 0.036, strike: 0.43, bomber: 0.87, gunship: 0.57 },
  citadel: { interceptor: 0.023, strike: 0.35, bomber: 0.77, gunship: 0.42 },
  dreadnought: { interceptor: 0.006, strike: 0.245, bomber: 0.69, gunship: 0.36 },
}

export function penetration(frame: ShipClass, hull: HullType, point: Hardpoint | null, mode: Weapon) {
  let armor = plating[hull][frame]
  // Fighters can silence light flak platforms on their way to a dogfight.
  // The underlying keel, generators and reactor retain their full armor.
  if (point?.system === 'defense' && point.vulnerable)
    armor = Math.max(armor, frame === 'interceptor' ? 0.42 : 0.87)
  if (point?.system === 'hangar' && point.vulnerable && frame === 'strike') armor = Math.max(armor, 0.68)
  if (frame === 'gunship') {
    // Paired rapid rails shred craft, but splash harmlessly on armor. The
    // separately loaded shaped-charge rockets are the siege weapon.
    if (mode === 'barrage') return hull === 'dreadnought' ? 1.08 : hull === 'corvette' ? 1.28 : 1.17
    if (mode === 'laser' || mode === 'turret') return armor * 0.19
  }
  if (mode === 'bomb') return armor * 1.6
  if (mode === 'cluster') return armor * 1.15
  if (mode === 'missile') return armor * 1.18
  if (mode === 'ion') return armor * 0.36
  if (mode === 'lance') return armor * 0.67
  if (mode === 'turret') return armor * 0.55
  return armor
}

export function gunRange(kind: ShipClass) {
  return kind === 'interceptor' ? 1340 : kind === 'strike' ? 1550 : kind === 'bomber' ? 1460 : 1640
}

export function gunLife(kind: ShipClass) {
  return gunRange(kind) / ships[kind].shot
}

export function lockRange(kind: ShipClass) {
  return kind === 'bomber' ? BOMB_RANGE : kind === 'interceptor' ? 1280 : 1650
}

/** Damage at the impact site. Keep the launch type even if the shooter was
 * destroyed and came back with a different airframe while the shot travelled. */
export function capitalHit(q: Projectile, cap: Capital, point: Hardpoint | null) {
  if (q.mode === 'flak') return q.damage * 0.12
  const frame = q.launcher
  if (!frame) return q.damage
  let amount = q.damage * penetration(frame, cap.kind, point, q.mode)
  if (q.mode === 'laser' || q.mode === 'lance') {
    const travel = q.age * q.speed
    amount *= 1 - 0.76 * clamp((travel / gunRange(frame) - 0.55) / 0.45)
  }
  if (q.owner?.type === 'craft' && q.owner.role === 'wingman') amount *= 0.68
  return amount
}

/** Field disruption and armor penetration are deliberately different. The
 * interceptor can help open a window without drilling through the keel. */
export function fieldHit(q: Projectile) {
  if (q.mode === 'flak') return q.damage * 0.12
  if (q.mode === 'ion') return q.damage * 1.78
  if (q.mode === 'barrage') return q.damage * 0.88
  if (q.mode === 'bomb') return q.damage * 0.94
  if (q.mode === 'cluster') return q.damage * 0.54
  if (q.mode === 'missile') return q.damage * 0.84
  return q.damage * (q.launcher === 'interceptor' ? 0.19 : q.launcher === 'gunship' ? 0.22 : 0.49)
}

export function craftHit(q: Projectile) {
  // An anti-ship shaped charge spends its heavy penetrator on the far
  // side of a fighter. Fragments still hurt, including on a direct hit.
  if (q.mode === 'bomb') return q.damage * 0.29
  if (q.mode === 'cluster') return q.damage * 0.34
  if (q.mode === 'lance') return q.damage * 0.21
  return q.damage
}
