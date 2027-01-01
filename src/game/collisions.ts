import { Vector3 } from 'three'
import { sphereCast } from './aim'
import type { Craft } from './actors'
import type { Battle } from './battle'
import type { Capital } from './capital'
import { clamp, DOCK_RADIUS, type ShipClass } from './data'

const mass: Record<ShipClass, number> = { interceptor: 0.68, strike: 1, bomber: 2.1, gunship: 5.4 }
const n = new Vector3(),
  point = new Vector3(),
  relative = new Vector3()
const step = new Vector3(),
  start = new Vector3(),
  drift = new Vector3(),
  zero = new Vector3()

/** Only closing speed along the contact normal loads the structure. A scrape
 * along the trench at full throttle leaves sparks. A boost into a wall kills. */
export function impactDamage(kind: ShipClass, closing: number) {
  if (closing <= 8) return 0
  return mass[kind] * (0.024 * closing ** 1.67 + 0.08 * closing)
}

export class Collisions {
  private scrapeTick = 0
  constructor(private readonly b: Battle) {}

  /** Approximate rigid-body velocity at this point on a turning hull. */
  private velocity(c: Capital, p: Vector3) {
    const omega = c.mobile ? c.turnRate : 0
    return drift.set(c.v.x + (p.z - c.p.z) * omega, c.v.y, c.v.z - (p.x - c.p.x) * omega)
  }

  /** Sweeps both deck sections and spherical mount collars. Returning to
   * Atlas through the hangar mouth must remain possible with a damaged bay. */
  private contact(c: Capital, from: Vector3, delta: Vector3, padding: number) {
    let f = c.cast(from, delta, padding, n)
    for (let index = 0; index < c.points.length; index++) {
      const p = c.points[index]
      if (p.system === 'hangar' || !p.alive) continue
      const hit = sphereCast(from, delta, p.p, 0.82 * p.radius + padding)
      if (hit >= f) continue
      point.copy(from).addScaledVector(delta, hit)
      n.subVectors(point, p.p).normalize()
      if (n.lengthSq() === 0) n.set(0, 1, 0)
      f = hit
    }
    return f
  }

  /** Time to impact along the current velocity, for the pull-up indicator. */
  terrain(u: Craft, horizon = 2.1) {
    let eta = Infinity
    const speed = u.v.length()
    if (speed < 28) return eta
    for (const c of this.b.caps) {
      if (!c.active || u.p.distanceToSquared(c.p) > (c.bound + speed * horizon + 60) ** 2) continue
      step.subVectors(u.v, this.velocity(c, u.p)).multiplyScalar(horizon)
      const f = this.contact(c, u.p, step, u.radius * 0.86)
      // An aligned landing reaches the blue gate before the hangar wall.
      // A missed approach still gets the same collision alert as any hull.
      if (
        f <= 1 &&
        c === this.b.atlas &&
        u.player &&
        u.ttl > 3 &&
        sphereCast(u.p, step, c.bay, DOCK_RADIUS) < f
      )
        continue
      if (f <= 1 && -step.dot(n) > horizon * 21) eta = Math.min(eta, f * horizon)
    }
    return eta
  }

  move(u: Craft, dt: number) {
    const g = this.b
    const padding = u.radius * 0.86
    let time = dt
    for (let index = 0; index < g.caps.length; index++) {
      const c = g.caps[index]
      if (!c.active || u.p.distanceToSquared(c.p) > (c.bound + 31) ** 2) continue
      this.velocity(c, u.p)
      start.copy(u.p).addScaledVector(drift, time)
      step.subVectors(u.v, drift).multiplyScalar(time)
      const f = this.contact(c, start, step, padding)
      if (f > 1) continue
      u.p.addScaledVector(u.v, time * f)
      time *= 1 - f
      const closing = drift.dot(n) - u.v.dot(n)
      if (closing > 0) u.v.addScaledVector(n, closing * 1.39)
      u.p.addScaledVector(n, f === 0 ? 1.6 : 0.18)
      if (u.player) {
        if (this.scrapeTick <= g.time) {
          this.scrapeTick = g.time + 0.14
          g.events.fx('spark', u.p, 8, 0)
        }
      } else {
        u.waypoint.copy(u.p).addScaledVector(n, 269)
        u.waypoint.y += 124
        u.breakTime = 1.64
        u.dir.lerp(n, 0.33).normalize()
      }
      if (closing > 8 && u.collisionCd <= 0) {
        u.collisionCd = 0.52
        point.copy(u.p).addScaledVector(n, -padding)
        if (closing > 35) {
          u.throttle = Math.min(0.24, u.throttle)
          u.stagger = 0.48
          g.events.fx('spark', point, clamp(closing * 0.15, 8, 35), u.team)
          if (u.player) g.events.notice(c.name + '  ·  Hull impact', 'danger')
        }
        g.hurtUnit(u, impactDamage(u.kind, closing), null, point, 'collision', c.name)
        if (!u.alive) return
      }
    }
    u.p.addScaledVector(u.v, time)
  }

  /** Each unordered pair is visited once after both ships have moved. Solve
   * in relative space so a boosted crossing can't tunnel through a wingman.
   * Use a low coefficient of restitution and distribute impulse by mass. */
  pairs() {
    const list = this.b.units
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i]
      if (!a.alive) continue
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]
        if (!b.alive || Math.abs(a.p.x - b.p.x) > 42 || Math.abs(a.p.z - b.p.z) > 42) continue
        const radii = (a.radius + b.radius) * 0.84
        if (a.p.distanceToSquared(b.p) > (radii + 19) ** 2) continue
        start.subVectors(a.previous, b.previous)
        relative.subVectors(a.p, b.p)
        step.subVectors(relative, start)
        const f = sphereCast(start, step, zero, radii)
        if (f > 1) continue
        n.copy(start).addScaledVector(step, f).normalize()
        if (n.lengthSq() < 0.5) n.copy(a.right)
        const ma = mass[a.kind],
          mb = mass[b.kind]
        const share = mb / (ma + mb)
        const overlap = Math.max(0, radii - relative.dot(n) + 0.16)
        a.p.addScaledVector(n, overlap * share)
        b.p.addScaledVector(n, -overlap * (1 - share))
        const closing = b.v.dot(n) - a.v.dot(n)
        if (closing <= 0) continue
        a.v.addScaledVector(n, 1.35 * share * closing)
        b.v.addScaledVector(n, -1.35 * (1 - share) * closing)
        if (closing < 28 || a.contactCd > 0 || b.contactCd > 0 || a.invuln > 0.55 || b.invuln > 0.55) continue
        a.contactCd = b.contactCd = 0.36
        point.copy(a.p).addScaledVector(n, -a.radius * 0.84)
        this.b.events.fx('spark', point, clamp(0.075 * closing, 6, 27), a.team)
        if (a.player) this.b.events.notice((b.team ? 'Enemy' : 'Friendly') + '  ·  Collision', 'danger')
        this.b.hurtUnit(a, impactDamage(a.kind, closing * share), b, point, 'collision')
        this.b.hurtUnit(b, impactDamage(b.kind, closing * (1 - share)), a, point, 'collision')
        if (!a.alive) break
      }
    }
  }
}
