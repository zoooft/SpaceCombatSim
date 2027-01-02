import { Vector3 } from 'three'
import type { Target } from './actors'
import type { Capital, Hardpoint } from './capital'
import { clamp } from './data'

/** The smallest nonnegative t solving |(target-origin)+v*t| = speed*t.
 * Projectiles have a fixed inertial velocity and do not inherit ship motion. */
export function flightTime(origin: Vector3, p: Vector3, v: Vector3, speed: number) {
  const x = p.x - origin.x,
    y = p.y - origin.y,
    z = p.z - origin.z
  const a = v.lengthSq() - speed * speed,
    h = x * v.x + y * v.y + z * v.z,
    c = x * x + y * y + z * z
  if (c < 1e-9) return 0
  if (Math.abs(a) < 1e-6) return h < 0 ? -c / (2 * h) : Infinity
  const b = h * h - a * c
  if (b < 0) return Infinity
  const d = -h + Math.sqrt(b)
  return d > 0 ? c / d : Infinity
}
export function lead(origin: Vector3, target: Target, speed: number, out: Vector3) {
  const t = flightTime(origin, target.p, target.v, speed)
  return out.copy(target.p).addScaledVector(target.v, Number.isFinite(t) ? t : 0)
}
export function dotTarget(p: Vector3, dir: Vector3, t: Vector3) {
  const x = t.x - p.x,
    y = t.y - p.y,
    z = t.z - p.z
  return (x * dir.x + y * dir.y + z * dir.z) / Math.sqrt(x * x + y * y + z * z + 0.000001)
}
/** First hit along a finite segment, including initial overlap. */
export function sphereCast(p: Vector3, delta: Vector3, center: Vector3, r: number) {
  const x = p.x - center.x,
    y = p.y - center.y,
    z = p.z - center.z
  const h = x * delta.x + y * delta.y + z * delta.z
  const c = x * x + y * y + z * z - r * r
  if (c <= 0) return 0
  if (h >= 0) return 2
  const k = h * h - delta.lengthSq() * c
  if (k < 0) return 2
  const t = c / (-h + Math.sqrt(k))
  return t <= 1 ? t : 2
}
const line = new Vector3()
type Contact = Pick<Target, 'p' | 'radius'>
export function visible(p: Vector3, target: Contact, caps: Capital[]) {
  line.subVectors(target.p, p)
  const reach = 1 - target.radius / Math.max(0.001, line.length())
  for (const cap of caps) {
    if (!cap.active) continue
    if (sphereCast(p, line, cap.p, cap.bound) > 1) continue
    if (cap.cast(p, line) < reach) return false
  }
  return true
}

// Flight control and the recon projection use the same mount limits.
export function flakRange(cap: Capital) {
  return cap.station ? 1210 : cap.kind === 'dreadnought' ? 1420 : cap.kind === 'corvette' ? 980 : 1120
}
const muzzle = new Vector3()
export function flakLine(p: Hardpoint, contact: Contact, caps: Capital[]) {
  const side = p.ventral ? -1 : 1
  if ((contact.p.y - p.p.y) * side < -p.radius * 1.25) return false
  muzzle.copy(p.p)
  muzzle.y += side * 0.45 * p.radius
  return visible(muzzle, contact, caps)
}

const turnAxis = new Vector3()
/** Constant-bounded angular speed, including antiparallel vectors. */
export function steer(dir: Vector3, to: Vector3, angle: number) {
  const dot = clamp(dir.dot(to), -1, 1)
  if (dot > 0.99999 || dot >= Math.cos(angle)) {
    dir.copy(to)
    return
  }
  turnAxis.crossVectors(dir, to)
  if (turnAxis.lengthSq() < 1e-9) {
    if (Math.abs(dir.y) > 0.98) turnAxis.set(0, -dir.z, dir.y)
    else turnAxis.set(dir.z, 0, -dir.x)
  }
  dir.applyAxisAngle(turnAxis.normalize(), angle)
}
