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

export function clearRun(p: Pick<Craft, 'p' | 'radius'>, destination: Vector3, caps: Capital[], margin = 0) {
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
  exiting = false
  entry = false
  private entryLocal = new Vector3()
  private planned: Hardpoint | null = null
  private standOff = 0
  plan(t: Hardpoint, entry: Vector3, standOff: number) {
    this.reset()
    this.planned = t
    this.standOff = standOff
    t.cap.toLocal(entry, this.entryLocal)
  }
  reset() {
    this.planned = null
    this.active = this.entry = this.exiting = false
    this.wait = this.recheck = 0
  }
  /** The Ambush can end on field damage alone. Sample clear outbound
   * headings against the exact oriented field and give the pilot enough
   * separation for a turn, even starting beneath Harbinger's keel. */
  leaveField(p: Craft, t: Hardpoint, caps: Capital[], dt: number) {
    const cap = t.cap
    if (!this.exiting) {
      this.reset()
      this.exiting = true
    }
    if (this.active) cap.toWorld(this.local, this.point)
    if ((this.recheck -= dt) > 0) return
    this.recheck = 0.22
    if (this.active && clearRun(p, this.point, caps, 5)) return
    this.active = false
    const radii = cap.shieldSize
    const start = cap.toLocal(p.p, offset)
    const x = start.x / radii.x,
      y = start.y / radii.y,
      z = start.z / radii.z
    const c = x * x + y * y + z * z - 1
    if (c >= 0) return
    let best = Infinity
    const gap = Math.min(13, Math.max(0, cap.surface(p.p) - p.radius - 2))
    for (const r of rays) {
      const dx = r.x / radii.x,
        dy = r.y / radii.y,
        dz = r.z / radii.z
      const a = dx * dx + dy * dy + dz * dz,
        h = x * dx + y * dy + z * dz
      const exit = (Math.sqrt(h * h - a * c) - h) / a
      const run = exit + 322
      leg.copy(start).addScaledVector(r, run)
      cap.toWorld(leg, candidate)
      if (candidate.lengthSq() > (PERIMETER - 200) ** 2) continue
      const turn = 1 - p.dir.dot(leg.subVectors(candidate, p.p)) / run
      const cost = run + turn * 137 + Math.max(0, candidate.distanceTo(t.p) - 1100) * 0.23
      if (cost >= best || !clearRun(p, candidate, caps, gap)) continue
      best = cost
      cap.toLocal(candidate, this.local)
      this.point.copy(candidate)
    }
    this.active = Number.isFinite(best)
  }
  update(p: Craft, t: Hardpoint, caps: Capital[], blocked: boolean, dt: number) {
    if (this.exiting || (this.planned && this.planned !== t)) this.reset()
    if (this.planned) {
      // A marked lane rotates with the target. Give way to normal flank
      // guidance if a different hull gets between us and the entry point.
      t.cap.toWorld(this.entryLocal, candidate)
      const arrived = candidate.distanceToSquared(p.p) < 215 ** 2
      const close = p.p.distanceToSquared(t.p) < (this.standOff + 65) ** 2
      if (arrived || (close && visible(p.p, t, caps))) this.reset()
      else if (
        candidate.lengthSq() < (PERIMETER - 120) ** 2 &&
        clearRun(p, candidate, caps, 5) &&
        visible(candidate, t, caps)
      ) {
        this.entry = this.active = true
        this.point.copy(candidate)
        return
      } else if (this.entry) this.entry = this.active = false
    }
    if (!blocked) {
      this.active = false
      this.wait = this.recheck = 0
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
