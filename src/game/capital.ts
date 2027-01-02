import { Vector3 } from 'three'
import { ATLAS_Z, clamp } from './data'
import { hullPlans, type Rib } from './hullPlans'
import { Loft } from './loft'
import { indexHull, type HullNode } from './hullIndex'
import type { Level, Side } from './data'

/** External fire must first exhaust the directional field. Each intact emitter
 * owns an equal share of the field's energy and of its next restart. */
export const FIELD_RESET = 30

const atlasEmitterHp = [0, 1710, 2370, 2240, 2490]

export type HullType = 'atlas' | 'corvette' | 'dreadnought' | 'carrier' | 'citadel'
export type System = 'shield' | 'battery' | 'defense' | 'hangar' | 'engine' | 'bridge' | 'core'
export type SectionType =
  'keel' | 'bow' | 'wing' | 'tower' | 'ring' | 'arm' | 'wall' | 'deck' | 'motor' | 'spindle' | 'spar' | 'fin'

export const systemNames: Record<System, string> = {
  shield: 'Shield generator',
  battery: 'Heavy battery',
  defense: 'Flak turret',
  hangar: 'Hangar bay',
  engine: 'Engine',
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
  readonly designation: string
  readonly label: string
  hp: number
  timer = 0
  hacked = 0
  flash = 0
  charge = 0
  bearing = 0
  muzzleFlash = 0
  elevation = 0
  /** Positive only during a flak solution on the player's current airframe. */
  trackingPilot = 0
  trackingGen = -1
  salvo = 0
  burst = 0
  flakId = -1
  flakGen = -1
  number = 1
  readonly ventral: boolean
  readonly bank: 'Port' | 'Center' | 'Starboard'
  destroyedAt = -100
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
    this.ventral = y < 0 && (system === 'defense' || system === 'battery')
    this.bank = x < 0 ? 'Port' : x > 0 ? 'Starboard' : 'Center'
    for (const other of cap.points) if (other.system === system) this.number++
    this.local.set(x, y, z)
    this.timer = system === 'battery' ? 6.8 + ((id * 7) % 42) * 0.17 : 0.55 + ((id * 13) % 11) * 0.16
    this.name =
      system === 'engine'
        ? this.bank + ' engine'
        : cap.station && system === 'shield'
          ? 'Shield pylon'
          : this.ventral
            ? 'Ventral flak'
            : systemNames[system]
    const indexed =
      system === 'defense' ||
      (system === 'battery' && cap.kind !== 'corvette' && cap.kind !== 'atlas') ||
      (system === 'shield' && cap.kind !== 'corvette') ||
      (system === 'hangar' && cap.station)
    this.designation = this.name + (indexed ? ' ' + this.number : '')
    this.label = this.designation.toUpperCase()
  }
  get alive() {
    return this.hp > 0 && this.cap.active
  }
  get vulnerable() {
    if (!this.alive) return false
    // The shell absorbs incoming shots at its surface. Once inside, hardware
    // is independent of the live field, including the generators themselves.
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
  private readonly spans: HullNode[]
  readonly p = new Vector3()
  readonly v = new Vector3()
  readonly origin = new Vector3()
  readonly shieldSize = new Vector3()
  readonly impact = new Vector3(0, 1, 0)
  // Point contacts that are not on a mount live in the hull's own space.
  // A concentrated burst heats a patch of plating before it blackens.
  readonly burns = Array.from({ length: 4 }, () => ({ at: new Vector3(), radius: 0, hot: 0 }))
  private nextBurn = 0
  private readonly contact = new Vector3()
  scar(point: Vector3, damage: number) {
    this.toLocal(point, this.contact)
    const radius = clamp(4.6 + Math.sqrt(damage) * 3.1, 5, 79)
    for (const b of this.burns) {
      if (b.radius > 0 && b.at.distanceToSquared(this.contact) < (b.radius * 0.67) ** 2) {
        b.at.lerp(this.contact, 0.16)
        b.hot = 1
        b.radius = Math.min(90, Math.max(b.radius, radius) + radius * 0.12)
        return
      }
    }
    const mark = this.burns[this.nextBurn]
    this.nextBurn = (this.nextBurn + 1) % this.burns.length
    mark.at.copy(this.contact)
    mark.hot = 1
    mark.radius = radius
  }
  readonly bay = new Vector3()
  readonly bayLocal = new Vector3()
  readonly station: boolean
  readonly maxHull: number
  readonly maxShield: number
  readonly turnRate: number
  readonly generators: number
  readonly engines: number
  recharge = 0
  /** A ship can fire and take a hit in the same tick. Keep both sides of
   * that exchange independent, even when a second enemy hull is active. */
  readonly gunnery = {
    fired: -60,
    gun: null as Hardpoint | null,
    stopped: -60,
    canceled: null as Hardpoint | null,
    received: -60,
    from: null as Hardpoint | null,
    field: false,
    mount: null as Hardpoint | null,
    damage: 0,
  }
  /** Local path time advances more slowly as engines are lost. */
  cruise = 0
  readonly team: Side
  readonly label: string
  hull: number
  shield = 0
  c = 1
  s = 0
  yaw: number
  active = true
  visible = true
  // The blockade picket holds its patrol and reactor doors until the
  // flagship jumps. Its field, plating, flak and engines are always live.
  holding = false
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
    this.spans = indexHull(this.sections)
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
            ? 23200
            : 16500
          : kind === 'carrier'
            ? 24300
            : this.station
              ? 32700
              : 54000
    this.generators = this.live('shield')
    this.engines = this.live('engine')
    this.maxShield = this.shield =
      kind === 'dreadnought'
        ? this.generators * Math.round((1.29 * this.shield) / this.generators)
        : this.shield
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
    this.shieldSize.set(397, 336, 768)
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
    this.add('shield', -124, 78, -31, 34, atlasEmitterHp[this.level], true)
    this.add('shield', 124, 78, -31, 34, atlasEmitterHp[this.level], true)
    this.add('defense', -137, 82, 193, 26, 1510)
    this.add('defense', 137, 82, 193, 26, 1510)
    this.add('battery', 0, 44, -464, 33, 4380)
    this.add('hangar', 0, 93, -379, 43, 7160)
    this.add('bridge', 0, 176, 183, 45, 2650)
    this.add('engine', 0, 14, 494, 40, 1120)
    for (const s of [-1, 1]) this.add('engine', s * 107, 9, 496, 54, 840)
    this.add('defense', 0, -81, -120, 27, 1270)
    this.add('core', 0, 87, 9, 44, 25700)
  }
  private corvette() {
    this.shieldSize.set(328, 304, 552)
    this.add('shield', 0, 73, -92, 39, this.level === 1 ? 7090 : 5150, true)
    this.add('battery', 0, 81, -255, 37, this.level === 1 ? 6200 : 4370, true)
    this.add('defense', 81, 66, -217, 24, 1030)
    this.add('defense', -83, 90, 175, 26, 1030)
    this.add('defense', 0, -88, -236, 24, 1030)
    // Sable is the blockade picket. Only Warden carries a fighter bay.
    if (this.level !== 1) this.add('hangar', -134, 6, 191, 38, 1560)
    this.add('engine', 0, -3, 301, 39, this.level === 1 ? 2360 : 1310, this.level === 1)
    for (const s of [-1, 1])
      this.add('engine', s * 95, 0, 303, 51, this.level === 1 ? 1590 : 930, this.level === 1)
    this.add('core', 0, 137, 95, 42, this.level === 1 ? 8200 : 6010)
  }
  private carrier() {
    this.shieldSize.set(768, 608, 1350)
    for (const s of [-1, 1]) {
      this.add('shield', s * 219, s === 1 ? 163 : 223, s === 1 ? -708 : 503, 65, 4250, true)
      this.add('defense', s * 238, 166, s === 1 ? -291 : -655, 41, 1230)
      this.add('battery', s * 397, 121, 202, 51, 2130)
    }
    this.add('hangar', 0, 16, -245, 98, 3840, true)
    this.add('engine', 0, 11, 862, 90, 1610)
    for (const s of [-1, 1]) {
      this.add('engine', s * 222, 19, 836, 70, 1240)
      this.add('defense', s * 265, -158, s === 1 ? 401 : -198, 41, 1340)
    }
    this.add('bridge', 268, 304, 229, 60, 2770, true)
    this.add('core', 0, 226, 420, 91, 5780)
  }
  private dreadnought() {
    const refit = this.level === 4
    this.shieldSize.set(2400, 1120, 4690)
    for (const s of [-1, 1]) this.add('engine', s * 672, 0, 3505, 181, refit ? 4590 : 3100, true)
    const hp = this.level === 1 ? 7560 : 7780
    this.add('shield', 0, 159, -2450, 105, hp, true)
    this.add('shield', -627, 229, 34, 105, hp, true)
    this.add('shield', 903, 276, 2036, 105, hp, true)
    this.add('defense', 356, 151, -1650, 62, refit ? 2110 : 1780, true)
    this.add('defense', -487, 175, -415, 62, refit ? 2110 : 1780, true)
    this.add('defense', -1006, 278, 1770, 62, refit ? 2110 : 1780, true)
    this.add('defense', 851, 250, 2786, 62, refit ? 2110 : 1780, true)
    this.add('defense', -284, -154, -1368, 63, 1540)
    this.add('defense', 563, -240, 1692, 63, 1540)
    this.add('battery', 0, 169, -1634, 92, refit ? 3910 : 3220, true)
    this.add('battery', 707, 242, 752, 92, refit ? 3910 : 3220, true)
    this.add('hangar', -1680, -20, 1955, 116, 2490)
    this.add('bridge', 0, 636, 1933, 111, 2870)
    this.add('core', 0, 211, 220, 136, refit ? 11400 : 7810)
  }
  private citadel() {
    this.shieldSize.set(2210, 937, 2210)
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
      this.add('defense', s * 1204, -137, 0, 56, 1790)
      this.add('battery', s * 1086, 162, 0, 78, 3950, true)
      for (const t of [-1, 1]) {
        const x = s * 1131,
          z = t * 1131
        // Diagonal umbilicals tie each pylon into the inner point-defense
        // ring. Keep two uninterrupted approach lanes on the reactor axis.
        this.shape('spar', s * 881, 4, t * 881, 111, 84, 685, Math.atan2(s, t))
        this.shape('fin', s * 196, 260, t * 429, 103, 146, 203)
        this.shape('tower', x, 37, z, 178, 318, 176)
        this.add('shield', x, 224, z, 84, 5430, true)
        this.add('defense', s * 627, 171, t * 627, 55, 2610, true)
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
  /** Only the inner-ring batteries feed the citadel pulse grid. */
  get grid() {
    let live = 0
    for (const p of this.points) if (p.hp > 0 && p.system === 'defense' && !p.ventral) live++
    return live
  }
  get thrust() {
    if (this.station) return 0
    const active = this.live('engine')
    // Dead ships coast. Taking out an individual engine is immediately useful.
    return active ? active / this.engines : 0.032
  }
  get spin() {
    return this.station ? this.turnRate : (this.turnRate * this.live('engine')) / this.engines
  }
  get capacity() {
    return (this.maxShield / this.generators) * this.live('shield')
  }
  /** Relative to the same oriented ellipsoid used by shieldCast and the GPU. */
  fieldRadiusSq(p: Vector3) {
    const x = p.x - this.p.x,
      z = p.z - this.p.z
    return (
      ((this.c * x - this.s * z) / this.shieldSize.x) ** 2 +
      ((p.y - this.p.y) / this.shieldSize.y) ** 2 +
      ((this.s * x + this.c * z) / this.shieldSize.z) ** 2
    )
  }
  inside(p: Vector3) {
    return this.fieldRadiusSq(p) < 1
  }
  /** A destroyed generator takes its own share of the remaining energy.
   * The others keep exactly the fraction of charge they had before the hit. */
  loseEmitter() {
    const n = this.live('shield')
    this.shield = (this.shield * n) / (n + 1)
    if (!n) this.recharge = 0
  }
  /** Do not reset the countdown when the hull is hit during a brownout. */
  restart(dt: number) {
    if (this.recharge <= 0 || !this.active) return false
    this.recharge -= dt
    if (this.recharge > 1e-8) return false
    this.recharge = 0
    this.shield = this.capacity
    this.shieldFlash = 1
    return this.shield > 0
  }
  get nextBattery() {
    if (this.holding || !this.active) return null
    if (!this.station && this.kind !== 'corvette' && !this.live('bridge')) return null
    let next: Hardpoint | null = null
    for (const p of this.points)
      if (p.system === 'battery' && p.hp > 0 && p.hacked <= 0 && (!next || p.timer < next.timer)) next = p
    return next
  }
  get broadside() {
    return this.nextBattery?.timer ?? Infinity
  }
  recompute() {
    this.c = Math.cos(this.yaw)
    this.s = Math.sin(this.yaw)
    const omega = this.spin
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
    // Bound the whole sweep, including the padding on rotated ring blocks.
    // Loft planes retain their own narrow phase and current hit limit.
    const inflate = pad * Math.SQRT2,
      reachX = Math.abs(vx) + inflate,
      reachY = Math.abs(vy) + pad,
      reachZ = Math.abs(vz) + inflate
    const spans = this.spans
    for (let cursor = 0; cursor < spans.length;) {
      const span = spans[cursor]
      if (
        Math.abs(py - span.y) > span.hy + reachY ||
        Math.abs(px - span.x) > span.hx + reachX ||
        Math.abs(pz - span.z) > span.hz + reachZ
      ) {
        cursor = span.skip
        continue
      }
      cursor++
      for (let i = span.start; i < span.end; i++) {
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
      fleet[2].holding = true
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
