import { Vector3 } from 'three'
import { ATLAS_Z, clamp } from './data'
import { hullPlans, type Rib } from './hullPlans'
import { Loft } from './loft'
import type { Level, Side } from './data'

export type HullType = 'atlas' | 'corvette' | 'dreadnought' | 'carrier' | 'citadel'
export type System = 'shield' | 'battery' | 'defense' | 'hangar' | 'engine' | 'bridge' | 'core'
export type SectionType =
  'keel' | 'bow' | 'wing' | 'tower' | 'ring' | 'arm' | 'wall' | 'deck' | 'motor' | 'spindle' | 'spar' | 'fin'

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
  muzzleFlash = 0
  lastPlayerHit = -100
  readonly initialSeals: number
  seals: number
  breachFlash = 0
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
    this.seals = this.initialSeals =
      cap.kind === 'dreadnought' ? (system === 'shield' ? 2 : system === 'core' ? 3 : 0) : 0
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
  get protectedHP() {
    return this.maxHp * this.seals * 0.17
  }
  get sealed() {
    return this.seals > 0 && this.hp <= this.protectedHP + 0.01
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
  loft?: Loft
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
  static between(kind: SectionType, a: Rib, b: Rib, bevel: number) {
    const left = Math.min(a[1] - a[3] * 0.5, b[1] - b[3] * 0.5)
    const right = Math.max(a[1] + a[3] * 0.5, b[1] + b[3] * 0.5)
    const bottom = Math.min(a[2] - a[4] * 0.5, b[2] - b[4] * 0.5)
    const top = Math.max(a[2] + a[4] * 0.5, b[2] + b[4] * 0.5)
    const section = new Section(
      kind,
      (left + right) * 0.5,
      (top + bottom) * 0.5,
      (a[0] + b[0]) * 0.5,
      right - left,
      top - bottom,
      b[0] - a[0],
      0,
    )
    section.loft = new Loft(a, b, bevel)
    return section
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
    this.turnRate = this.station
      ? 0.0048
      : kind === 'atlas'
        ? 0
        : kind === 'dreadnought'
          ? 0.0016
          : kind === 'carrier'
            ? 0.0061
            : 0.012
    const plans = hullPlans[kind]
    if (plans)
      for (const plan of plans) {
        for (let i = 1; i < plan.ribs.length; i++) {
          this.sections.push(Section.between(plan.kind, plan.ribs[i - 1], plan.ribs[i], plan.bevel))
        }
      }
    if (kind === 'atlas') this.atlas()
    if (kind === 'carrier') this.carrier()
    if (kind === 'corvette') this.corvette()
    if (kind === 'dreadnought') this.dreadnought()
    if (kind === 'citadel') this.citadel()
    this.maxHull = this.hull =
      kind === 'atlas'
        ? level === 1
          ? 15660
          : level === 2
            ? 21300
            : level === 3
              ? 22400
              : 28200
        : kind === 'corvette'
          ? level === 1
            ? 20600
            : 16500
          : kind === 'carrier'
            ? 24300
            : this.station
              ? 32700
              : 54000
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
    this.add('shield', -124, 78, -31, 34, 2460, true)
    this.add('shield', 124, 78, -31, 34, 2460, true)
    this.add('defense', -137, 82, 193, 26, 1510)
    this.add('defense', 137, 82, 193, 26, 1510)
    this.add('battery', 0, 44, -464, 33, 3110)
    this.add('hangar', 0, 93, -379, 43, 2960)
    this.add('bridge', 0, 176, 183, 45, 2650)
    this.add('engine', 0, 14, 494, 54, 2350)
    this.add('core', 0, 87, 9, 44, 25700)
  }
  private corvette() {
    this.shieldSize.set(207, 211, 411)
    this.add('shield', 0, 73, -92, 39, this.level === 1 ? 6610 : 5150, true)
    this.add('battery', 0, 81, -255, 37, this.level === 1 ? 5310 : 4370, true)
    this.add('defense', 81, 66, -217, 24, 1030)
    this.add('defense', -83, 90, 175, 26, 1030)
    this.add('hangar', -134, 6, 191, 38, 1560)
    this.add('engine', 0, -3, 301, 65, this.level === 1 ? 4290 : 2210, this.level === 1)
    this.add('core', 0, 137, 95, 42, this.level === 1 ? 7400 : 6010)
  }
  private carrier() {
    this.shieldSize.set(627, 438, 1175)
    for (const s of [-1, 1]) {
      this.add('shield', s * 219, s === 1 ? 163 : 223, s === 1 ? -708 : 503, 65, 5190, true)
      this.add('defense', s * 238, 166, s === 1 ? -291 : -655, 41, 1230)
      this.add('battery', s * 397, 121, 202, 51, 2130)
    }
    this.add('hangar', 0, 16, -245, 98, 5070, true)
    this.add('engine', 0, 11, 862, 113, 2560)
    this.add('bridge', 268, 304, 229, 60, 3280, true)
    this.add('core', 0, 226, 420, 91, 7020)
  }
  private dreadnought() {
    this.shieldSize.set(2170, 980, 4410)
    for (const s of [-1, 1]) this.add('engine', s * 672, 0, 3505, 181, 3100, true)
    const hp = this.level === 1 ? 7560 : 7780
    this.add('shield', 0, 159, -2450, 105, hp, true)
    this.add('shield', -627, 229, 34, 105, hp, true)
    this.add('shield', 903, 276, 2036, 105, hp, true)
    this.add('defense', 356, 151, -1650, 62, 1780, true)
    this.add('defense', -487, 175, -415, 62, 1780, true)
    this.add('defense', -1006, 278, 1770, 62, 1780, true)
    this.add('defense', 851, 250, 2786, 62, 1780, true)
    this.add('battery', 0, 169, -1634, 92, 3220, true)
    this.add('battery', 707, 242, 752, 92, 3220, true)
    this.add('hangar', -1680, -20, 1955, 116, 2490)
    this.add('bridge', 0, 636, 1933, 111, 2870)
    this.add('core', 0, 211, 220, 136, 7810)
  }
  private citadel() {
    this.shieldSize.set(1990, 827, 1990)
    // Two concentric habitable rings. Axial gaps leave a real fly-through trench.
    for (let i = 0; i < 2; i++) {
      const count = i ? 24 : 36
      const radius = i ? 886 : 1600
      for (let j = 0; j < count; j++) {
        const a = (j / count) * Math.PI * 2
        if (j === 0 || j === count / 2) continue
        const x = Math.sin(a) * radius,
          z = Math.cos(a) * radius
        this.shape(
          'ring',
          x,
          i ? 53 : -44,
          z,
          2.02 * radius * Math.tan(Math.PI / count),
          i ? 191 : 166,
          i ? 176 : 155,
          a,
        )
      }
    }
    this.shape('keel', 0, -134, 0, 634, 224, 1160)
    this.shape('spindle', 0, -342, 0, 372, 238, 372)
    this.shape('spindle', 0, -553, 0, 194, 199, 194)
    this.shape('spindle', 0, -702, 0, 97, 113, 97)
    this.shape('deck', 0, 215, 0, 444, 28, 353)
    for (const s of [-1, 1]) {
      this.shape('wall', s * 191, 76, 0, 166, 277, 1252)
      this.shape('arm', s * 941, 1, 0, 1480, 208, 305)
      this.shape('arm', s * 1599, -44, 0, 294, 205, 572)
      this.add('hangar', s * 1642, 59, 296, 79, 2610)
      this.add('battery', s * 1086, 162, 0, 78, 3950, true)
      for (const t of [-1, 1]) {
        const x = s * 1131,
          z = t * 1131
        // Diagonal umbilicals tie each pylon into the inner point-defense
        // ring. Keep two uninterrupted approach lanes on the reactor axis.
        this.shape('spar', s * 881, 4, t * 881, 111, 84, 685, Math.atan2(s, t))
        this.shape('fin', s * 196, 260, t * 429, 103, 146, 203)
        this.shape('tower', x, 37, z, 178, 318, 176)
        this.add('shield', x, 224, z, 84, 6840, true)
        this.add('defense', s * 627, 171, t * 627, 55, 3080, true)
      }
    }
    this.add('core', 0, 37, 0, 82, 9820)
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
      if (box.loft) {
        const time = box.loft.cast(px, py, pz, vx, vy, vz, pad, first, this.c, this.s, normal)
        if (time < first) first = time
        continue
      }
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
      const d = dx * dx + dy * dy + dz * dz
      if (d >= closest) continue
      if (b.loft) {
        const plane = b.loft.distance(px, py, pz)
        closest = Math.min(closest, Math.max(d, plane * plane))
      } else closest = d
    }
    return Math.sqrt(closest)
  }
  get integrity() {
    return clamp(this.hull / this.maxHull)
  }
}

export function sector(level: Level) {
  const fleet: Capital[] = [new Capital(0, 'atlas', 'Atlas', 0, -62, ATLAS_Z, 0, level)]
  switch (level) {
    case 1:
      fleet.push(new Capital(1, 'dreadnought', 'Harbinger', -348, -265, -3100, 2.25, level))
      fleet.push(new Capital(2, 'corvette', 'Sable', 3950, 526, 440, 1.14, level))
      fleet[2].warded = true
      break
    case 2:
      fleet.push(new Capital(1, 'carrier', 'Scylla', -2160, 91, -1790, -2.36, level))
      fleet.push(new Capital(2, 'carrier', 'Charybdis', 2350, -344, -2260, 2.02, level))
      break
    case 3:
      fleet.push(new Capital(1, 'citadel', 'The Spindle', 0, -151, -2320, 0, level))
      break
    case 4:
      fleet.push(new Capital(1, 'dreadnought', 'Harbinger', 317, -306, -3150, -2.766, level))
      fleet.push(new Capital(2, 'corvette', 'Warden', -3160, 375, 1045, 0.77, level))
  }
  return fleet
}
