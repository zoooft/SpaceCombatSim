import { Vector3 } from 'three'
import { sphereCast } from './aim'
import type { Capital, Hardpoint } from './capital'
import type { Side } from './data'

const end = new Vector3()
/** Shared sweep for weapon hits and the Osprey's projected impact point.
 * A miss never changes the caller's existing first contact with a fighter. */
export class CapitalTrace {
  cap: Capital | null = null
  part: Hardpoint | null = null
  field = false
  fraction = 2

  sweep(
    caps: Capital[],
    from: Vector3,
    delta: Vector3,
    radius: number,
    team: Side,
    first = 2,
    bypass = false,
    friendlyFire = false,
    mounting: Capital | null = null,
  ) {
    this.cap = this.part = null
    this.field = false
    this.fraction = first
    for (let index = 0; index < caps.length; index++) {
      const c = caps[index]
      if (!c.active || (mounting === c && !friendlyFire)) continue
      if (
        from.distanceToSquared(c.p) > (c.bound + 32) ** 2 &&
        sphereCast(from, delta, c.p, c.bound + radius) > 1
      )
        continue
      const own = team === c.team && !friendlyFire
      if (!own && !bypass && c.shield > 0) {
        const f = c.shieldCast(from, delta)
        if (f < this.fraction) {
          this.cap = c
          this.part = null
          this.field = true
          this.fraction = f
          continue
        }
      }
      if (!own) {
        for (let i = 0; i < c.points.length; i++) {
          const p = c.points[i]
          if (!p.alive) continue
          const f = sphereCast(from, delta, p.p, p.radius + radius)
          if (f < this.fraction) {
            this.cap = c
            this.part = p
            this.field = false
            this.fraction = f
          }
        }
      }
      const f = c.cast(from, delta)
      if (f >= this.fraction) continue
      this.cap = c
      this.field = false
      this.fraction = f
      this.part = null
      // Contact with the edge of a pedestal counts as a module hit.
      if (own) continue
      end.copy(from).addScaledVector(delta, f)
      for (const p of c.points) {
        if (p.alive && p.p.distanceToSquared(end) < (p.radius * 1.13) ** 2) {
          this.part = p
          break
        }
      }
    }
    return this.cap !== null
  }
}
