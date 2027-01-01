import { BufferAttribute, BufferGeometry, Euler, Matrix4, Vector3 } from 'three'

export type Point = [number, number, number]
export type Outline = [number, number][]
// Longitudinal section = z, center x, center y, beam, height
type Section = [number, number, number, number, number]
type Ring = [number, number]
export const metal = (rgb: number) => 0x1000000 + rgb
export const glass = (rgb: number) => 0x2000000 + rgb
export const lit = (rgb: number) => 0x3000000 + rgb
export const trim = (rgb: number) => 0x4000000 + rgb
export const windowLight = (rgb: number) => 0x5000000 + rgb
/** Inset equipment, with face-local coordinates along the maintenance bay. */
export const machinery = (rgb: number) => 0x6000000 + rgb
export const plasma = (rgb: number) => 0x7000000 + rgb
export const turbine = (rgb: number) => 0x8000000 + rgb

const v = (p: Point) => new Vector3(...p)
const toPoint = (a: Vector3) => a.toArray() as Point

/**
 * Mesh construction in ship coordinates. Components are compiled into a single
 * triangle stream, including glass, lights, paint and stencils. No component
 * objects survive compilation. All hulls point down local -Z with +Y up.
 */
export class Foundry {
  private xyz: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private st: number[] = []
  private model = new Matrix4()
  private polygons: number[] = []
  private indices: number[] = []
  private tile: number
  constructor(
    tile = 7,
    private readonly reduced = false,
  ) {
    this.tile = tile
  }

  get vertices() {
    return this.xyz.length / 3
  }
  place(at: Point, rot: Point, build: () => void, scale: Point = [1, 1, 1]) {
    const previous = this.model
    const next = new Matrix4().makeRotationFromEuler(new Euler(...rot, 'YXZ'))
    next.scale(v(scale)).setPosition(...at)
    this.model = previous.clone().multiply(next)
    build()
    this.model = previous
  }

  mirror(build: () => void) {
    build()
    this.place([0, 0, 0], [0, 0, 0], build, [-1, 1, 1])
  }

  // Convex polygons. The optional hint faces away from the solid.
  face(points: Point[], paint: number, outward: Point = [0, 1, 0], mapping?: Outline) {
    if (points.length < 3) return
    this.polygons.push((points.length - 2) * 3)
    const p = points.map((pt) => v(pt).applyMatrix4(this.model))
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize()
    const hint = v(outward).transformDirection(this.model)
    const flip = n.dot(hint) < 0
    if (flip) n.negate()
    const x = Math.abs(n.x),
      y = Math.abs(n.y),
      z = Math.abs(n.z)
    const nx = Math.round(n.x * 127),
      ny = Math.round(n.y * 127),
      nz = Math.round(n.z * 127)
    const red = (paint >> 16) & 255,
      green = (paint >> 8) & 255,
      blue = paint & 255,
      mode = paint >>> 24
    const vertex = (i: number) => {
      const q = p[i]
      this.xyz.push(q.x, q.y, q.z)
      this.normals.push(nx, ny, nz)
      this.colors.push(red, green, blue, mode)
      if (mapping) {
        this.st.push(mapping[i][0], mapping[i][1])
        return
      }
      const u = x > y && x > z ? q.y : q.x,
        w = z > x && z > y ? q.y : q.z
      this.st.push(u / this.tile, w / this.tile)
    }
    // Keep the expanded data for the occlusion baker but reference shared
    // corners once per face on the GPU. Each face owns its normal and UVs.
    const start = this.xyz.length / 3
    for (let i = 1; i < p.length - 1; i++) {
      const at = this.xyz.length / 3
      if (i === 1) this.indices.push(start, at + 1, at + 2)
      else if (flip) this.indices.push(start, at + 1, at - 2)
      else this.indices.push(start, at - 1, at + 2)
      vertex(0)
      vertex(flip ? i + 1 : i)
      vertex(flip ? i : i + 1)
    }
  }

  // Extrude a deck plate along y, or a fin along x.
  plate(shape: Outline, y: number, thickness: number, top: number, edge = top, bevel = 0, fin = false) {
    if (this.reduced) bevel = 0
    const count = shape.length
    const center = shape.reduce((p, q) => [p[0] + q[0] / count, p[1] + q[1] / count] as [number, number], [
      0, 0,
    ] as [number, number])
    const pt = (x: number, h: number, z: number): Point => (fin ? [h, x, z] : [x, h, z])
    const ring = (h: number, shrink: number) =>
      shape.map(([x, z]) => pt(x + (center[0] - x) * shrink, h, z + (center[1] - z) * shrink))
    const a = ring(y - thickness / 2, 0),
      b = ring(y + thickness * (bevel ? 0.2 : 0.5), 0)
    const c = bevel ? ring(y + thickness / 2, bevel) : b
    this.face(a, edge, pt(0, -1, 0))
    this.face(c, top, pt(0, 1, 0))
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      const out = pt(
        (shape[i][0] + shape[j][0]) * 0.5 - center[0],
        0,
        (shape[i][1] + shape[j][1]) * 0.5 - center[1],
      )
      this.face([a[i], a[j], b[j], b[i]], edge, out)
      if (bevel) this.face([b[i], b[j], c[j], c[i]], top, out)
    }
  }

  fin(shape: Outline, x: number, width: number, paint: number, edge = paint) {
    this.plate(shape, x, width, paint, edge, 0.035, true)
  }

  deck(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: number,
    edge = paint,
    cut = 0.12,
  ) {
    const a = w * 0.5,
      b = d * 0.5,
      k = this.reduced ? 0 : Math.min(w, d) * cut
    if (!k)
      this.plate(
        [
          [x - a, z - b],
          [x + a, z - b],
          [x + a, z + b],
          [x - a, z + b],
        ],
        y,
        h,
        paint,
        edge,
      )
    else
      this.plate(
        [
          [x - a + k, z - b],
          [x + a - k, z - b],
          [x + a, z - b + k],
          [x + a, z + b - k],
          [x + a - k, z + b],
          [x - a + k, z + b],
          [x - a, z + b - k],
          [x - a, z - b + k],
        ],
        y,
        h,
        paint,
        edge,
        0.044,
      )
  }

  // Loft a series of chamfered octagonal sections with separate dorsal, flank
  // and belly finishes. Narrow silhouettes can carry very broad bevels.
  loft(sections: Section[], top: number, side = top, bottom = side, taper = 0.31, chamfer = top) {
    const rings = sections.map(([z, x, y, w, h]) => {
      const a = w * 0.5,
        b = h * 0.5,
        c = a * (1 - taper),
        e = b * (1 - taper * 1.42)
      return [
        [x - c, y + b, z],
        [x + c, y + b, z],
        [x + a, y + e, z],
        [x + a, y - e, z],
        [x + c, y - b, z],
        [x - c, y - b, z],
        [x - a, y - e, z],
        [x - a, y + e, z],
      ] as Point[]
    })
    this.face(rings[0], side, [0, 0, -1])
    this.face(rings[rings.length - 1], side, [0, 0, 1])
    const colors = [top, chamfer, side, bottom, bottom, bottom, side, chamfer]
    const out: Point[] = [
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
      [1, -1, 0],
      [0, -1, 0],
      [-1, -1, 0],
      [-1, 0, 0],
      [-1, 1, 0],
    ]
    for (let r = 1; r < rings.length; r++) {
      const a = rings[r - 1],
        b = rings[r]
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8
        this.face([a[i], a[j], b[j], b[i]], colors[i], out[i])
      }
    }
  }

  // Lathed engine or barrel. Each entry is an axial coordinate and radius.
  lathe(x: number, y: number, profile: Ring[], paint: number | number[], segments = 10, vertical = false) {
    if (this.reduced) segments = Math.min(6, segments)
    const pt = (a: number, b: number, h: number): Point => (vertical ? [a, h, b] : [a, b, h])
    const rings = profile.map(([h, r]) =>
      Array.from({ length: segments }, (_, i) => {
        const a = ((i + 0.5) * Math.PI * 2) / segments
        return pt(x + Math.sin(a) * r, y + Math.cos(a) * r, h)
      }),
    )
    const color = (i: number) => (typeof paint === 'number' ? paint : paint[Math.min(i, paint.length - 1)])
    this.face(rings[0], color(0), pt(0, 0, -1))
    this.face(rings[rings.length - 1], color(rings.length - 1), pt(0, 0, 1))
    for (let r = 1; r < rings.length; r++) {
      const a = rings[r - 1],
        b = rings[r]
      for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments,
          angle = ((i + 1) * Math.PI * 2) / segments
        const sign = profile[r - 1][0] === profile[r][0] ? Math.sign(profile[r - 1][1] - profile[r][1]) : 0
        this.face([a[i], a[j], b[j], b[i]], color(r - 1), pt(Math.sin(angle), Math.cos(angle), sign))
      }
    }
  }

  pipe(start: Point, end: Point, r: number, paint: number, sides = 6) {
    if (this.reduced) sides = 4
    const a = v(start),
      b = v(end),
      n = b.clone().sub(a).normalize()
    const u = n
      .clone()
      .cross(Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0))
      .normalize()
      .multiplyScalar(r)
    const w = n.clone().cross(u)
    let prev: uPoint | undefined
    type uPoint = { a: Point; b: Point; d: Vector3 }
    for (let i = 0; i <= sides; i++) {
      const t = (i * 2 * Math.PI) / sides
      const d = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t))
      const cur = { a: toPoint(d.clone().add(a)), b: toPoint(d.clone().add(b)), d }
      if (prev) this.face([prev.a, cur.a, cur.b, prev.b], paint, toPoint(prev.d.clone().add(d)))
      prev = cur
    }
  }

  compile() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(this.xyz), 3))
    geo.setAttribute('normal', new BufferAttribute(new Int8Array(this.normals), 3, true))
    geo.setAttribute('paint', new BufferAttribute(new Uint8Array(this.colors), 4, true))
    geo.setAttribute('uv', new BufferAttribute(new Float32Array(this.st), 2))
    geo.userData.polygons = this.polygons
    geo.setIndex(this.indices)
    geo.computeBoundingSphere()
    return geo
  }
}
