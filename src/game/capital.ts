import { Vector3 } from 'three'
import { clamp } from './data'
import type { Level, Side } from './data'

export type HullType = 'atlas' | 'corvette' | 'dreadnought' | 'carrier' | 'citadel'
export type System = 'shield' | 'battery' | 'defense' | 'hangar' | 'engine' | 'bridge' | 'core'
export type SectionType = 'keel' | 'bow' | 'wing' | 'tower' | 'ring' | 'arm' | 'wall' | 'deck' | 'motor'

export const systemNames: Record<System, string> = {
  shield: 'Shield generator',
  battery: 'Heavy battery',
  defense: 'Flak turret',
  hangar: 'Hangar bay',
  engine: 'Drive array',
  bridge: 'Bridge',
  core: 'Reactor core',
}
export const hullNames: Record<HullType, string> = {
  atlas: 'Allied carrier',
  corvette: 'Blockade corvette',
  dreadnought: 'Dreadnought',
  carrier: 'Fleet carrier',
  citadel: 'Orbital citadel',
}

export class Hardpoint {
  readonly type = 'system'
  readonly p = new Vector3()
  readonly v = new Vector3()
  readonly local = new Vector3()
  readonly team: Side
  readonly name: string
  hp: number
  timer = 0
  hacked = 0
  flash = 0
  charge = 0
  bearing = 0
  lastPlayerHit = -100
  constructor(
    readonly id: number,
    readonly cap: Capital,
    readonly system: System,
    x: number,
    y: number,
    z: number,
    readonly radius: number,
    readonly maxHp: number,
    readonly required: boolean,
  ) {
    this.team = cap.team
    this.hp = maxHp
    this.local.set(x, y, z)
    this.timer = (system === 'battery' ? 12 : 2) + ((id * 13) % 11)
    this.name = cap.station && system === 'shield' ? 'Shield pylon' : systemNames[system]
  }
  get alive() {
    return this.hp > 0 && this.cap.active
  }
  get vulnerable() {
    if (!this.alive || this.cap.warded) return false
    if (this.system === 'shield') return true
    if (this.cap.shield > 0) return false
    return this.system !== 'core' || this.cap.coreOpen
  }
  get ratio() {
    return Math.max(0, this.hp / this.maxHp)
  }
}

/** Structural solids are shared by collision, line of sight, and the shipyard. */
export class Section {
  readonly center: Vector3
  readonly half: Vector3
  readonly c: number
  readonly s: number
  constructor(
    readonly kind: SectionType,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    readonly angle: number,
  ) {
    this.center = new Vector3(x, y, z)
    this.half = new Vector3(w * 0.5, h * 0.5, d * 0.5)
    this.c = Math.cos(angle)
    this.s = Math.sin(angle)
  }
}

export class Capital {
  readonly points: Hardpoint[] = []
  readonly sections: Section[] = []
  readonly p = new Vector3()
  readonly v = new Vector3()
  readonly origin = new Vector3()
  readonly shieldSize = new Vector3()
  readonly impact = new Vector3(0, 1, 0)
  readonly bay = new Vector3()
  readonly bayLocal = new Vector3()
  readonly station: boolean
  readonly maxHull: number
  readonly maxShield: number
  readonly turnRate: number
  readonly team: Side
  readonly label: string
  hull: number
  shield = 0
  c = 1
  s = 0
  yaw: number
  active = true
  visible = true
  warded = false
  coreOpen = false
  jumped = false
  jump = 0
  sinking = 0
  shieldFlash = 0
  flash = 0
  gate = 0
  // Largest point of the hull along each axis, including weapon towers.
  bound = 0
  constructor(
    readonly index: number,
    readonly kind: HullType,
    readonly name: string,
    x: number,
    y: number,
    z: number,
    readonly heading: number,
    readonly level: Level,
  ) {
    this.team = kind === 'atlas' ? 0 : 1
    this.station = kind === 'citadel'
    this.label = hullNames[kind]
    this.p.set(x, y, z)
    this.origin.copy(this.p)
    this.yaw = heading
    this.turnRate = this.station ? 0.011 : kind === 'atlas' ? 0 : kind === 'dreadnought' ? 0.009 : 0.019
    if (kind === 'atlas') this.atlas()
    if (kind === 'carrier') this.carrier()
    if (kind === 'corvette') this.corvette()
    if (kind === 'dreadnought') this.dreadnought()
    if (kind === 'citadel') this.citadel()
    this.maxHull = this.hull =
      kind === 'atlas'
        ? 10800
        : kind === 'corvette'
          ? 3350
          : kind === 'carrier'
            ? 5800
            : this.station
              ? 10600
              : 12300
    this.maxShield = this.shield
    this.bound = Math.max(this.shieldSize.x, this.shieldSize.z) + 65
    this.recompute()
  }

  private shape(
    kind: SectionType,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    heading = 0,
  ) {
    this.sections.push(new Section(kind, x, y, z, w, h, d, heading))
  }
  private add(system: System, x: number, y: number, z: number, r: number, hp: number, required = false) {
    const p = new Hardpoint(
      100 + this.index * 50 + this.points.length,
      this,
      system,
      x,
      y,
      z,
      r,
      hp,
      required,
    )
    this.points.push(p)
    if (system === 'shield') this.shield += hp
    if (system === 'hangar' && this.bayLocal.lengthSq() === 0) this.bayLocal.copy(p.local)
  }
  private atlas() {
    this.shieldSize.set(260, 245, 628)
    this.shape('keel', 0, -16, 0, 174, 104, 964)
    this.shape('bow', 0, -2, -450, 112, 99, 124)
    for (const s of [-1, 1]) {
      this.shape('wing', s * 119, 1, 48, 92, 121, 691)
      this.shape('deck', s * 93, 78, -249, 55, 108, 267)
      this.shape('motor', s * 81, 9, 393, 136, 153, 185)
    }
    // A flight deck open at both ends. The blue mouth is a physical return gate.
    this.shape('deck', 0, 150, -246, 251, 31, 245)
    this.shape('tower', 0, 86, 164, 139, 141, 182)
    this.add('shield', -124, 78, -31, 34, 1150, true)
    this.add('shield', 124, 78, -31, 34, 1150, true)
    this.add('defense', -137, 82, 193, 26, 455)
    this.add('defense', 137, 82, 193, 26, 455)
    this.add('battery', 0, 64, -419, 33, 760)
    this.add('hangar', 0, 93, -379, 43, 1080)
    this.add('bridge', 0, 176, 183, 45, 980)
    this.add('engine', 0, 14, 494, 54, 1080)
    this.add('core', 0, 87, 9, 44, 11200)
  }
  private corvette() {
    this.shieldSize.set(169, 153, 340)
    this.shape('keel', 0, -8, 0, 114, 88, 488)
    this.shape('bow', 0, 0, -198, 91, 87, 115)
    for (const s of [-1, 1]) {
      this.shape('wing', s * 61, 4, 56, 54, 72, 266, s * 0.16)
      this.shape('motor', s * 61, 6, 191, 64, 92, 112)
    }
    this.shape('tower', 0, 58, 84, 89, 79, 114)
    this.add('shield', -36, 63, -88, 38, 690, true)
    this.add('battery', 0, 61, -192, 32, 535, true)
    this.add('defense', 68, 62, 3, 25, 310)
    this.add('defense', -74, 68, 66, 25, 310)
    this.add('hangar', -72, 27, 153, 37, 495)
    this.add('engine', 0, 11, 241, 52, 560)
    this.add('core', 0, 121, 81, 42, 820)
  }
  private carrier() {
    this.shieldSize.set(267, 216, 575)
    this.shape('keel', 0, -19, 86, 163, 112, 729)
    this.shape('tower', 0, 72, 222, 127, 147, 201)
    for (const s of [-1, 1]) {
      this.shape('wing', s * 119, 0, 8, 125, 124, 872)
      this.shape('bow', s * 109, -9, -392, 92, 96, 146)
      this.shape('motor', s * 114, 19, 354, 138, 139, 187)
      this.shape('deck', s * 123, 67, -73, 94, 67, 251)
      this.add('shield', s * 119, 103, -195, 39, 725, true)
      this.add('defense', s * 127, 79, -338, 28, 375)
      this.add('battery', s * 125, 92, 108, 35, 665)
    }
    this.shape('deck', 0, 70, -169, 171, 22, 164)
    this.add('hangar', 0, 13, -282, 56, 785, true)
    this.add('engine', 0, 25, 425, 53, 634)
    this.add('bridge', 0, 159, 270, 41, 663)
    this.add('core', 0, 163, 136, 47, 1075)
  }
  private dreadnought() {
    this.shieldSize.set(361, 303, 859)
    this.shape('keel', 0, -13, 10, 264, 172, 1195)
    this.shape('bow', 0, -6, -580, 135, 138, 221)
    this.shape('deck', 0, 71, -139, 158, 125, 760)
    for (const s of [-1, 1]) {
      this.shape('wing', s * 129, 31, -345, 92, 127, 398, -s * 0.14)
      this.shape('wing', s * 143, 18, 141, 144, 188, 633, s * 0.075)
      this.shape('arm', s * 204, -3, 214, 99, 105, 213, s * 0.131)
      this.shape('motor', s * 112, 20, 492, 143, 203, 292)
      this.add('engine', s * 111, 64, 645, 58, 770, true)
      this.add('shield', s * 119, 154, -229, 51, this.level === 1 ? 1225 : 1390, true)
    }
    this.shape('tower', 0, 141, 255, 177, 164, 242)
    this.shape('tower', 0, 214, 306, 111, 98, 122)
    this.add('shield', -89, 186, 232, 49, this.level === 1 ? 1080 : 1260, true)
    this.add('defense', -141, 120, -404, 33, 475, true)
    this.add('defense', -172, 129, 8, 34, 475, true)
    this.add('defense', 164, 138, 201, 34, 475, true)
    this.add('battery', 0, 135, -524, 49, 835, true)
    this.add('battery', -134, 146, 403, 49, 835, true)
    this.add('hangar', -234, 18, 202, 50, 715)
    this.add('bridge', 0, 282, 312, 45, 715)
    this.add('core', 0, 176, -55, 60, 1830)
  }
  private citadel() {
    this.shieldSize.set(811, 354, 811)
    // Two concentric habitable rings. Axial gaps leave a real fly-through trench.
    for (let i = 0; i < 2; i++) {
      const count = i ? 20 : 28
      const radius = i ? 399 : 638
      for (let j = 0; j < count; j++) {
        const a = (j / count) * Math.PI * 2
        if (j === 0 || j === count / 2) continue
        const x = Math.sin(a) * radius,
          z = Math.cos(a) * radius
        this.shape(
          'ring',
          x,
          i ? 28 : -18,
          z,
          2.02 * radius * Math.tan(Math.PI / count),
          i ? 116 : 97,
          i ? 101 : 85,
          a,
        )
      }
    }
    this.shape('keel', 0, -86, 0, 428, 130, 494)
    this.shape('tower', 0, -197, 0, 212, 165, 204)
    for (const s of [-1, 1]) {
      this.shape('wall', s * 146, 46, 0, 117, 193, 692)
      this.shape('arm', s * 420, 2, 0, 514, 150, 167)
      this.shape('arm', s * 649, -34, 0, 161, 145, 262)
      this.add('hangar', s * 668, 31, 132, 49, 760)
      this.add('battery', s * 449, 107, 0, 45, 730)
      for (const t of [-1, 1]) {
        const x = s * 451,
          z = t * 451
        this.shape('tower', x, 25, z, 101, 221, 93)
        this.add('shield', x, 153, z, 53, 696, true)
        this.add('defense', s * 282, 118, t * 282, 36, 487, true)
      }
    }
    this.add('core', 0, 36, 0, 61, 1610)
  }
  live(system: System) {
    let count = 0
    for (const pt of this.points) if (pt.system === system && pt.hp > 0) count++
    return count
  }
  find(system: System) {
    for (const pt of this.points) if (pt.system === system && pt.hp > 0) return pt
    return null
  }
  remaining() {
    let n = 0
    for (const p of this.points) if (p.required && p.hp > 0) n++
    return n
  }
  get mobile() {
    return this.station || this.live('engine') > 0
  }
  get broadside() {
    if (!this.station && this.kind !== 'corvette' && !this.live('bridge')) return Infinity
    let remaining = Infinity
    for (const p of this.points)
      if (p.system === 'battery' && p.hp > 0 && p.hacked <= 0) remaining = Math.min(remaining, p.timer)
    return remaining
  }
  recompute() {
    this.c = Math.cos(this.yaw)
    this.s = Math.sin(this.yaw)
    const omega = this.mobile ? this.turnRate : 0
    for (const p of this.points) {
      this.toWorld(p.local, p.p)
      p.v.copy(this.v)
      p.v.x += (p.p.z - this.p.z) * omega
      p.v.z -= (p.p.x - this.p.x) * omega
    }
    this.toWorld(this.bayLocal, this.bay)
  }
  toWorld(a: Vector3, out: Vector3) {
    return out.set(
      this.p.x + this.c * a.x + this.s * a.z,
      this.p.y + a.y,
      this.p.z - this.s * a.x + this.c * a.z,
    )
  }
  toLocal(a: Vector3, out: Vector3) {
    const x = a.x - this.p.x,
      z = a.z - this.p.z
    return out.set(this.c * x - this.s * z, a.y - this.p.y, this.s * x + this.c * z)
  }
  /** Stable ray/ellipsoid intersection, returning fraction along delta. */
  shieldCast(o: Vector3, d: Vector3) {
    const b = this.shieldSize
    const x = o.x - this.p.x,
      z = o.z - this.p.z
    const ox = (this.c * x - this.s * z) / b.x,
      oy = (o.y - this.p.y) / b.y,
      oz = (this.s * x + this.c * z) / b.z
    const dx = (this.c * d.x - this.s * d.z) / b.x,
      dy = d.y / b.y,
      dz = (this.s * d.x + this.c * d.z) / b.z
    const a = dx * dx + dy * dy + dz * dz
    const h = ox * dx + oy * dy + oz * dz,
      k = ox * ox + oy * oy + oz * oz - 1
    if (k < 0 || h >= 0 || a === 0) return 2
    const disc = h * h - a * k
    if (disc < 0) return 2
    const f = k / (-h + Math.sqrt(disc))
    return f <= 1 ? f : 2
  }
  /** Swept point vs. inflated oriented hull sections. 2 is the miss sentinel.
   * Expands by craft radius for navigation. Returns contact normal if requested. */
  cast(o: Vector3, d: Vector3, pad = 0, normal?: Vector3) {
    const x = o.x - this.p.x,
      z = o.z - this.p.z,
      px = this.c * x - this.s * z,
      py = o.y - this.p.y,
      pz = this.s * x + this.c * z
    const vx = this.c * d.x - this.s * d.z,
      vy = d.y,
      vz = this.s * d.x + this.c * d.z
    let first = 2
    for (let i = 0; i < this.sections.length; i++) {
      const box = this.sections[i]
      const u = px - box.center.x,
        b = py - box.center.y,
        w = pz - box.center.z
      const hy = box.half.y + pad
      if (Math.abs(b) > hy + Math.abs(vy)) continue
      const a = u * box.c - w * box.s,
        c = u * box.s + w * box.c
      const dx = vx * box.c - vz * box.s,
        dz = vx * box.s + vz * box.c
      const hx = box.half.x + pad,
        hz = box.half.z + pad
      if (Math.abs(a) > hx + Math.abs(dx) || Math.abs(c) > hz + Math.abs(dz)) continue
      const ix = 1 / (dx || 1e-12),
        iy = 1 / (vy || 1e-12),
        iz = 1 / (dz || 1e-12)
      const ax = (-hx - a) * ix,
        bx = (hx - a) * ix
      const ay = (-hy - b) * iy,
        by = (hy - b) * iy
      const az = (-hz - c) * iz,
        bz = (hz - c) * iz
      const nx = Math.min(ax, bx),
        ny = Math.min(ay, by),
        nz = Math.min(az, bz)
      const near = Math.max(nx, ny, nz)
      if (near >= first || near > 1) continue
      const far = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz))
      if (far < Math.max(0, near)) continue
      first = Math.max(0, near)
      if (!normal) continue
      const ux = hx - Math.abs(a),
        uy = hy - Math.abs(b),
        uz = hz - Math.abs(c)
      const hitX = near < 0 ? ux <= uy && ux <= uz : near === nx
      const hitY = !hitX && (near < 0 ? uy <= uz : near === ny)
      const X = hitX ? Math.sign(a) || 1 : 0,
        Y = hitY ? Math.sign(b) || 1 : 0,
        Z = hitX || hitY ? 0 : Math.sign(c) || 1
      const C = this.c * box.c - this.s * box.s,
        S = this.s * box.c + this.c * box.s
      normal.set(C * X + S * Z, Y, -S * X + C * Z)
    }
    return first
  }
  surface(p: Vector3) {
    const x = p.x - this.p.x,
      z = p.z - this.p.z,
      px = this.c * x - this.s * z,
      py = p.y - this.p.y,
      pz = this.s * x + this.c * z
    let closest = 1e12
    for (const b of this.sections) {
      const X = px - b.center.x,
        Z = pz - b.center.z
      const dx = Math.max(0, Math.abs(X * b.c - Z * b.s) - b.half.x)
      const dy = Math.max(0, Math.abs(py - b.center.y) - b.half.y)
      const dz = Math.max(0, Math.abs(X * b.s + Z * b.c) - b.half.z)
      closest = Math.min(closest, dx * dx + dy * dy + dz * dz)
    }
    return Math.sqrt(closest)
  }
  get integrity() {
    return clamp(this.hull / this.maxHull)
  }
}

export function sector(level: Level) {
  const fleet: Capital[] = [new Capital(0, 'atlas', 'Atlas', 0, -62, 1390, 0, level)]
  switch (level) {
    case 1:
      fleet.push(new Capital(1, 'dreadnought', 'Harbinger', -86, -62, -771, 1.97, level))
      fleet.push(new Capital(2, 'corvette', 'Sable', 1072, 292, -821, 1.13, level))
      fleet[2].warded = true
      break
    case 2:
      fleet.push(new Capital(1, 'carrier', 'Scylla', -541, 5, -548, 2.19, level))
      fleet.push(new Capital(2, 'carrier', 'Charybdis', 526, -113, -693, -2.43, level))
      break
    case 3:
      fleet.push(new Capital(1, 'citadel', 'The Spindle', 0, -56, -489, 0, level))
      break
    case 4:
      fleet.push(new Capital(1, 'dreadnought', 'Harbinger', 16, -82, -627, 2.18, level))
      fleet.push(new Capital(2, 'corvette', 'Warden', -755, 110, -165, 0.83, level))
  }
  return fleet
}
