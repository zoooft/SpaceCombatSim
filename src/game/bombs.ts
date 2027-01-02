import { Vector3 } from 'three'
import type { Craft, Projectile } from './actors'
import type { Capital, Hardpoint } from './capital'
import { clamp } from './data'
import { CapitalTrace } from './trace'

export const BOMB_RANGE = 1060
export const BOMB_CONE = 0.948
export const BOMB_RADIUS = 3.5
const SAMPLES = 28
const direction = new Vector3(),
  down = new Vector3(),
  across = new Vector3()
const step = new Vector3(),
  tmp = new Vector3()

/** The belly ejector imparts the same local "down" in every orientation.
 * An unguided bomb inherits the pilot's drift and accelerates away from
 * the keel. A locked glide bomb uses a precomputed lift curve to meet a
 * moving surface target. It cannot turn around or select a new victim. */
export class BombPath {
  readonly origin = new Vector3()
  readonly velocity = new Vector3()
  readonly acceleration = new Vector3()
  life = 0
  time = 0
  solve(u: Craft, aim: Hardpoint | null, spread = 0, offset = 0) {
    const bank = u.bank + u.roll
    const s = Math.sin(bank),
      c = Math.cos(bank)
    down.copy(u.up).multiplyScalar(-c).addScaledVector(u.right, s)
    across.copy(u.right).multiplyScalar(c).addScaledVector(u.up, s)
    this.origin.copy(u.p).addScaledVector(down, 2.65).addScaledVector(across, offset)
    if (!aim) {
      this.velocity
        .copy(u.v)
        .multiplyScalar(0.94)
        .addScaledVector(u.dir, 156)
        .addScaledVector(down, 22)
        .addScaledVector(across, spread * 40)
      this.acceleration.copy(down).multiplyScalar(69)
      this.time = this.life = 3.44
      return this
    }
    const distance = direction.subVectors(aim.p, this.origin).length()
    const speed = 253 + 0.7 * Math.max(0, u.dir.dot(u.v))
    const t = (this.time = clamp(distance / speed, 0.29, 3.85))
    // The pre-programmed path passes below its chord at mid-flight.
    // Limit the dip on low skims so a straight run over a deck stays usable.
    const clearance = Math.max(0, direction.dot(down))
    const dip = Math.min(0.097 * distance, 78, 0.57 * aim.radius + clearance * 0.22)
    this.velocity
      .copy(direction)
      .multiplyScalar(1 / t)
      .add(aim.v)
      .addScaledVector(down, (4 * dip) / t)
      .addScaledVector(across, (spread * 79) / t)
    this.acceleration.copy(down).multiplyScalar((-8 * dip) / (t * t))
    this.life = t + 0.09
    return this
  }
  sample(t: number, out: Vector3) {
    return out
      .copy(this.origin)
      .addScaledVector(this.velocity, t)
      .addScaledVector(this.acceleration, 0.5 * t * t)
  }
  configure(q: Projectile, guided: boolean) {
    q.acceleration.copy(this.acceleration)
    q.ballistic = true
    // A lock can be screened by a Gunship. It never enables missile steering.
    q.tracking = guided
    q.guidance = 0
  }
}

/** Aiming aid in world space. Sweep the same trajectories, surfaces, fields
 * and apertures as the simulation. No hit is granted by the forecast. */
export class BombSight {
  readonly path = new BombPath()
  readonly hit = new CapitalTrace()
  readonly points = Array.from({ length: SAMPLES + 1 }, () => new Vector3())
  count = 0
  time = 0
  target: Hardpoint | null = null
  private countdown = 0
  update(u: Craft, aim: Hardpoint | null, caps: Capital[], dt: number) {
    // 30 Hz is sufficient for the trail. Recompute immediately on lock.
    this.countdown -= dt
    if (this.countdown > 1e-9 && this.target === aim) return
    this.countdown = 1 / 30
    this.target = aim
    const path = this.path.solve(u, aim)
    const points = this.points
    points[0].copy(path.origin)
    this.count = 1
    const stepTime = path.time / SAMPLES
    for (let n = 1; n <= SAMPLES; n++) {
      const a = points[n - 1],
        p = points[n]
      this.count++
      this.time = stepTime * n
      path.sample(this.time, p)
      step.subVectors(p, a)
      if (this.hit.sweep(caps, a, step, BOMB_RADIUS, u.team)) {
        p.copy(a).addScaledVector(step, this.hit.fraction)
        this.time -= stepTime * (1 - this.hit.fraction)
        return
      }
    }
  }
}

export function deployBombDirection(path: BombPath) {
  return tmp.copy(path.velocity).normalize()
}
