import type { Vector3 } from 'three'
import type { Rib } from './hullPlans'

/** A convex slice between two structural frames. The four side slopes,
 * two ends and four bevels are baked once. Padding is in world metres
 * because every plane has a unit normal. */
export class Loft {
  private planes = new Float64Array(40)
  constructor(a: Rib, b: Rib, bevel: number) {
    const planes = this.planes
    let at = 0
    const plane = (x: number, y: number, z: number, d: number) => {
      const k = 1 / Math.hypot(x, y, z)
      planes[at++] = x * k
      planes[at++] = y * k
      planes[at++] = z * k
      planes[at++] = d * k
    }
    plane(0, 0, -1, -a[0])
    plane(0, 0, 1, b[0])
    const edge = (x: number, y: number) => {
      const extent = (r: Rib) => {
        const w = Math.abs(x) * r[3] * 0.5,
          h = Math.abs(y) * r[4] * 0.5
        return r[1] * x + r[2] * y + w + h - bevel * Math.min(w, h * 1.42)
      }
      const d = extent(a),
        slope = (extent(b) - d) / (b[0] - a[0])
      plane(x, y, -slope, d - a[0] * slope)
    }
    const ratio = (a[3] + b[3]) / (1.42 * (a[4] + b[4]))
    for (const sign of [-1, 1]) {
      edge(0, sign)
      edge(sign, 0)
      edge(sign, ratio)
      edge(sign, -ratio)
    }
  }

  distance(x: number, y: number, z: number) {
    let max = 0
    const p = this.planes
    for (let i = 0; i < 40; i += 4) max = Math.max(max, x * p[i] + y * p[i + 1] + z * p[i + 2] - p[i + 3])
    return max
  }

  cast(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    pad: number,
    limit: number,
    c: number,
    s: number,
    normal?: Vector3,
  ) {
    let enter = -Infinity,
      exit = Math.min(1, limit),
      face = 0,
      nearest = -Infinity,
      inside = 0
    const p = this.planes
    for (let i = 0; i < 40; i += 4) {
      const depth = x * p[i] + y * p[i + 1] + z * p[i + 2] - p[i + 3] - pad
      const speed = dx * p[i] + dy * p[i + 1] + dz * p[i + 2]
      if (depth > nearest) {
        nearest = depth
        inside = i
      }
      if (speed < -1e-9) {
        const t = -depth / speed
        if (t > enter) {
          enter = t
          face = i
        }
      } else if (speed > 1e-9) {
        exit = Math.min(exit, -depth / speed)
      } else if (depth > 0) return 2
      if (exit < 0 || exit < enter) return 2
    }
    if (enter >= limit || (enter < 0 && limit === 0)) return 2
    if (normal) {
      const i = enter < 0 ? inside : face
      normal.set(c * p[i] + s * p[i + 2], p[i + 1], -s * p[i] + c * p[i + 2])
    }
    return Math.max(0, enter)
  }
}
