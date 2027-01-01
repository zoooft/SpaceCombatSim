import { Vector3 } from 'three'
import type { Capital, Hardpoint } from './capital'
import type { Craft } from './actors'
import { PERIMETER } from './data'
import { visible, sphereCast } from './aim'

// The axial entries matter for deep launch bays. Other samples cover a
// sphere so a pilot below a keel gets a route around it, too.
const rays = [
  new Vector3(0, 1, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 0.34, -1).normalize(),
]
for (let i = 0; i < 32; i++) {
  const y = 1 - (2 * (i + 0.5)) / 32,
    radial = Math.sqrt(1 - y * y),
    angle = i * 2.39996323
  rays.push(new Vector3(radial * Math.cos(angle), y, radial * Math.sin(angle)))
}
const distances = [280, 510, 830, 1100, 1430, 1780, 2120, 2580, 3300, 4550, 5900]
const leg = new Vector3(),
  offset = new Vector3(),
  candidate = new Vector3()

export function clearRun(p: Craft, destination: Vector3, caps: Capital[], margin = 0) {
  leg.subVectors(destination, p.p)
  const pad = p.radius + margin
  for (const cap of caps) {
    if (!cap.active || sphereCast(p.p, leg, cap.p, cap.bound + pad) > 1) continue
    if (cap.cast(p.p, leg, pad) <= 1) return false
    // A pedestal can protrude well past the collision shape of its deck.
    // Match the physical flight model, including the open bay aperture.
    for (const system of cap.points) {
      if (!system.alive || system.system === 'hangar') continue
      if (sphereCast(p.p, leg, system.p, system.radius * 0.82 + pad) <= 1) return false
    }
  }
  return true
}

/**
 * A temporary bearing for an occluded subsystem. It never flies the ship,
 * changes the target or grants a missile lock. Require both a clear flight
 * path for the craft and a clear shot from the proposed firing position.
 * Store the winning sample on the moving hull, so the cue stays stable.
 */
export class Approach {
  readonly point = new Vector3()
  private local = new Vector3()
  private wait = 0
  private recheck = 0
  active = false
  reset() {
    this.active = false
    this.wait = this.recheck = 0
  }
  update(p: Craft, t: Hardpoint, caps: Capital[], blocked: boolean, dt: number) {
    if (!blocked) {
      this.reset()
      return
    }
    if (this.active) {
      t.cap.toWorld(this.local, this.point)
      if ((this.recheck -= dt) > 0) return
      this.recheck = 0.15
      if (
        this.point.distanceToSquared(p.p) > 48 ** 2 &&
        clearRun(p, this.point, caps) &&
        visible(this.point, t, caps)
      )
        return
      this.active = false
    }
    this.wait += dt
    if (this.wait < 0.48) return
    this.wait = 0
    let best = Infinity
    const extra = Math.min(11, Math.max(0, t.cap.surface(p.p) - p.radius - 2))
    for (const r of distances) {
      // From below the far side of a ring, the nearest safe ascent can
      // still be over a kilometre away from the gun on the upper deck.
      if (r > 970 && best < Infinity) break
      for (const v of rays) {
        offset.copy(t.local).addScaledVector(v, r)
        t.cap.toWorld(offset, candidate)
        if (candidate.lengthSq() > (PERIMETER - 160) ** 2) continue
        leg.subVectors(candidate, p.p)
        const run = leg.length()
        if (run < 64) continue
        const turn = 1 - p.dir.dot(leg) / run
        const cost = run + r * 0.29 + turn * 96
        if (cost >= best || !clearRun(p, candidate, caps, extra) || !visible(candidate, t, caps)) continue
        best = cost
        this.local.copy(offset)
      }
    }
    if (Number.isFinite(best)) {
      t.cap.toWorld(this.local, this.point)
      this.active = true
      this.recheck = 0.15
    }
  }
}
