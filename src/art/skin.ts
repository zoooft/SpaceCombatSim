import type { Foundry, Point, Outline } from './foundry'

type Strip = [Point, Point, Point, Point]

/** Parameterize a four-sided plate between two ribs. The first coordinate
 * follows the keel, the second runs across the beam. Insets, cut lines,
 * lights and deck stencils stay attached when the beam or rake changes. */
export class Skin {
  private readonly ux: number
  private readonly vy: number
  private readonly facing: Point
  constructor(
    private f: Foundry,
    private corners: Strip,
    outward: Point,
  ) {
    const [a, b, c, d] = corners
    const len = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    this.ux = (len(a, b) + len(c, d)) * 0.5
    this.vy = (len(b, c) + len(a, d)) * 0.5
    // Use the face's true slope for the relief, including slanted outriggers.
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const i = d[0] - a[0],
      j = d[1] - a[1],
      k = d[2] - a[2]
    const u = y * k - z * j,
      v = z * i - x * k,
      w = x * j - y * i
    const scale =
      (u * outward[0] + v * outward[1] + w * outward[2] < 0 ? -1 : 1) / Math.max(0.0001, Math.hypot(u, v, w))
    this.facing = [u * scale, v * scale, w * scale]
  }
  at(s: number, t: number, h = 0): Point {
    const [a, b, c, d] = this.corners,
      n = this.facing
    const i = (1 - s) * (1 - t),
      j = s * (1 - t),
      k = s * t,
      l = (1 - s) * t
    return [
      a[0] * i + b[0] * j + c[0] * k + d[0] * l + n[0] * h,
      a[1] * i + b[1] * j + c[1] * k + d[1] * l + n[1] * h,
      a[2] * i + b[2] * j + c[2] * k + d[2] * l + n[2] * h,
    ]
  }
  private quad(s: number, t: number, u: number, v: number, h: number, slant = 0): Strip {
    return [this.at(s, t, h), this.at(u, t, h), this.at(u + slant, v, h), this.at(s + slant, v, h)]
  }
  band(from: number, to: number, left: number, right: number, paint: number, h = 0, slant = 0, period = 0) {
    const map: Outline | undefined = period
      ? [
          [from, left],
          [to, left],
          [to, right],
          [from, right],
        ].map(([x, y]) => [(x * this.ux) / period, (y * this.vy * 2) / period] as [number, number])
      : undefined
    this.f.face(this.quad(from, left, to, right, h, slant), paint, this.facing, map)
  }
  motif(shape: Outline, paint: number, h: number) {
    this.f.face(
      shape.map(([s, t]) => this.at(s, t, h)),
      paint,
      this.facing,
    )
  }
  /** A raised plate with closed ends. Side faces point away from its center. */
  panel(
    from: number,
    to: number,
    left: number,
    right: number,
    paint: number,
    h: number,
    edge: number,
    inset = 0.025,
  ) {
    const a = this.quad(from, left, to, right, -0.55)
    const dw = inset * (to - from),
      dh = inset * (right - left)
    const b = this.quad(from + dw, left + dh, to - dw, right - dh, h)
    const m = this.at((from + to) * 0.5, (left + right) * 0.5)
    this.f.face(b, paint, this.facing)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      const n: Point = [
        a[i][0] + a[j][0] - 2 * m[0],
        a[i][1] + a[j][1] - 2 * m[1],
        a[i][2] + a[j][2] - 2 * m[2],
      ]
      this.f.face([a[i], a[j], b[j], b[i]], edge, n)
    }
  }
}

export function bay(
  f: Foundry,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  paint: number,
  period: number,
  back = false,
) {
  const a = x - w * 0.5,
    b = x + w * 0.5,
    u = y - h * 0.5,
    v = y + h * 0.5
  new Skin(
    f,
    [
      [a, u, z],
      [b, u, z],
      [b, v, z],
      [a, v, z],
    ],
    [0, 0, back ? 1 : -1],
  ).band(0, 1, 0, 1, paint, 0, 0, period)
}
