import { Quaternion, Vector3 } from 'three'
import type { Hardpoint, Capital } from './capital'
import { ships, SLOTS } from './data'
import type { ShipClass, Side } from './data'
import type { Seat } from './gunner'
import type { Callout } from '../sound/radio'

export type Target = Craft | Hardpoint
export type AttackSource = Craft | Hardpoint | null
export type Sortie = 'screen' | 'strike' | 'defend' | 'escort' | 'support' | 'wingman'
export type Weapon =
  'laser' | 'missile' | 'bomb' | 'cluster' | 'barrage' | 'ion' | 'flak' | 'turret' | 'lance'
export type HitLayer = 'craft' | 'shield' | 'hull' | 'system'
export type Effect =
  | 'blast'
  | 'shield'
  | 'spark'
  | 'system'
  | 'chain'
  | 'fleet'
  | 'flare'
  | 'trail'
  | 'breach'
  | 'jump'
  | 'shock'
  | 'kill'
  | 'repair'
  | 'flak'
  | 'beam'
  | 'core'
  | 'boost'
  | 'missile'
export type SoundCue =
  | 'station'
  | 'drop'
  | 'membrane'
  | 'charging'
  | 'collapse'
  | 'interceptor'
  | 'strike'
  | 'bomber'
  | 'gunship'
  | 'missile'
  | 'explosion'
  | 'rupture'
  | 'warp'
  | 'detonate'
  | 'hit'
  | 'hurt'
  | 'plink'
  | 'shield'
  | 'slide'
  | 'evade'
  | 'lock'
  | 'acquired'
  | 'warning'
  | 'fleet'
  | 'repair'
  | 'beam'
  | 'boost'
  | 'deployed'
  | 'crash'
  | 'scrape'
  | 'brace'
  | 'seal'
  | 'salvo'
  | 'alert'
  | 'ace'
  | 'turret'
  | 'ion'

export interface Signals {
  fx(type: Effect, p: Vector3, scale: number, team: Side, end?: Vector3): void
  cue(type: SoundCue, p?: Vector3): void
  /** False if a higher-priority transmission already owns the channel. */
  call(line: Callout): boolean | void
  /** A situational message expires as soon as its underlying condition changes. */
  notice(text: string, tone?: 'danger' | 'reward' | 'normal', valid?: () => boolean): void
  confirm(dmg: number, kill: boolean, layer: HitLayer): void
  hurt(intensity: number, from: Vector3, shield: boolean): void
  persist(): void
}
export const silent: Signals = {
  fx() {},
  cue() {},
  call() {},
  notice() {},
  confirm() {},
  hurt() {},
  persist() {},
}

export class Controls {
  yaw = 0
  pitch = 0
  roll = 0
  power = 0
  boost = false
  brake = false
  fire = false
  secondary = false
  evade = false
  action = false
  pulse = false
  recall = false
  order = false
  seat: Seat | 'toggle' | 'swap' | '' = ''
  navigate = false
  select: '' | 'threat' | 'reticle' | 'objective' | 'priority' | 'mission' = ''
  /** Actions are latched through any render frames that have no physics tick. */
  consume() {
    this.evade = this.action = this.pulse = this.order = this.navigate = false
    this.seat = ''
    this.select = ''
  }
  clear() {
    this.yaw = this.pitch = this.roll = this.power = 0
    this.boost = this.brake = this.fire = this.secondary = this.recall = false
    this.consume()
  }
}

export class Craft {
  readonly type = 'craft'
  readonly p = new Vector3()
  readonly v = new Vector3()
  // The presentation layer samples between the last two fixed steps.
  readonly previous = new Vector3()
  readonly previousQ = new Quaternion()
  lastBank = 0
  lastRoll = 0
  readonly dir = new Vector3(0, 0, -1)
  readonly q = new Quaternion()
  readonly up = new Vector3(0, 1, 0)
  readonly right = new Vector3(1, 0, 0)
  readonly waypoint = new Vector3()
  readonly lastHitDir = new Vector3(0, 1, 0)
  readonly slot: number
  readonly team: Side
  readonly player: boolean
  readonly group: number
  readonly hand: number
  kind: ShipClass = 'strike'
  role: Sortie = 'screen'
  target: Target | null = null
  home: Capital | null = null
  spec = ships.strike
  gen = 0
  active = false
  reserved = false
  ace = false
  hp = 0
  maxHp = 0
  shield = 0
  maxShield = 0
  radius = 0
  ttl = 0
  respawn = 0
  invuln = 0
  flash = 0
  shieldFlash = 0
  bank = 0
  roll = 0
  throttle = 0.72
  boost = 1
  boosting = false
  heat = 0
  overheat = 0
  reload = 0
  ammo = 0
  fireCd = 0
  secondaryCd = 0
  turretCd = 0
  screenCd = 0
  pulseCd = 0
  fieldCd = 0
  fieldPulse = 0
  evadeCd = 0
  evadeTime = 0
  evadeSign = 1
  specialCd = 0
  overdrive = 0
  lastDamage = -100
  lastThreat = -100
  threatGen = -1
  lastShield = -100
  lastPlayerHit = -100
  lastAimedHit = -100
  shootIndex = 0
  collisionCd = 0
  contactCd = 0
  brace = 0
  disrupted = 0
  elite = false
  cruise = 0
  decision = 0
  rethink = 0
  pursuit = 0
  breakTime = 0
  evasive = 0
  stagger = 0
  burst = 0
  seeking = 0
  lock = 0
  focusAngle = 0
  targetGen = -1
  coverSaves = 0
  fired = false
  reviveUsed = false
  constructor(readonly id: number) {
    this.slot = id % SLOTS
    this.team = id < SLOTS ? 0 : 1
    this.player = id === 0
    this.group = Math.floor(this.slot / 4)
    this.hand = this.slot % 2 ? 1 : -1
  }
  get alive() {
    return this.active && !this.reserved && this.hp > 0
  }
  get ratio() {
    return this.hp / this.maxHp
  }
  assign(kind: ShipClass, ace: boolean, role: Sortie) {
    this.kind = kind
    this.spec = ships[kind]
    this.role = role
    this.ace = ace
    this.elite = false
    this.brace = this.cruise = this.disrupted = this.contactCd = 0
    this.hp = this.maxHp = Math.round(this.spec.hull * (ace ? 1.53 : 1))
    this.shield = this.maxShield = Math.round(this.spec.shield * (ace ? 1.47 : 1))
    this.radius = this.spec.radius
    this.gen++
    this.active = true
    this.reserved = false
    this.target = null
    this.targetGen = -1
    this.invuln = this.player ? 3.3 : 1
    this.ttl = this.respawn = this.flash = this.shieldFlash = this.bank = this.roll = 0
    this.throttle = 0.72
    this.boost = 1
    this.boosting = this.fired = this.reviveUsed = false
    this.heat =
      this.overheat =
      this.reload =
      this.fireCd =
      this.secondaryCd =
      this.turretCd =
      this.screenCd =
        0
    this.ammo = this.spec.payload
    this.pulseCd =
      this.fieldCd =
      this.fieldPulse =
      this.evadeCd =
      this.evadeTime =
      this.specialCd =
      this.overdrive =
        0
    this.threatGen = -1
    this.lastThreat = this.lastDamage = this.lastShield = this.lastPlayerHit = this.lastAimedHit = -100
    this.shootIndex =
      this.collisionCd =
      this.decision =
      this.rethink =
      this.pursuit =
      this.breakTime =
      this.evasive =
      this.stagger =
        0
    this.burst = this.seeking = this.lock = this.focusAngle = this.coverSaves = 0
    this.up.set(0, 1, 0)
    this.right.set(1, 0, 0)
    this.waypoint.set(0, 0, 0)
  }
  snapshot() {
    this.previous.copy(this.p)
    this.previousQ.copy(this.q)
    this.lastBank = this.bank
    this.lastRoll = this.roll
  }
  aimAt(x: number, y: number, z: number) {
    this.dir.set(x, y, z).sub(this.p).normalize()
    this.q.setFromUnitVectors(FORWARD, this.dir)
    this.right.copy(RIGHT).applyQuaternion(this.q)
    this.up.copy(UP).applyQuaternion(this.q)
  }
}

export const FORWARD = new Vector3(0, 0, -1),
  UP = new Vector3(0, 1, 0),
  RIGHT = new Vector3(1, 0, 0)

/** One orbit for the simulation emitters and the interpolated 3D drone mounts. */
export function droneOffset(out: Vector3, ship: Craft, index: number) {
  const angle = ship.ttl * 1.31 + Math.PI * index
  const r = ship.radius * 1.83
  return out.set(Math.cos(angle) * r, Math.sin(angle) * r * 0.39 + 1.6, Math.sin(angle) * r * 0.78)
}

export class Projectile {
  readonly acceleration = new Vector3()
  ballistic = false
  brokenLock = false
  active = false
  team: Side = 0
  mode: Weapon = 'laser'
  readonly p = new Vector3()
  readonly prev = new Vector3()
  readonly v = new Vector3()
  owner: AttackSource = null
  ownerGen = 0
  launcher: ShipClass | null = null
  target: Target | null = null
  targetGen = 0
  age = 0
  life = 0
  damage = 0
  splash = 0
  guidance = 0
  tracking = false
  speed = 0
  size = 1
  friendlyFire = false
  player = false
  get guided() {
    return this.ballistic ? this.tracking : this.guidance > 0
  }
}

export class Ordnance {
  private pool: Projectile[] = Array.from({ length: 960 }, () => new Projectile())
  private next = 0
  readonly active: Projectile[] = []
  peak = 0
  allocate(
    owner: AttackSource,
    team: Side,
    weapon: Weapon,
    p: Vector3,
    direction: Vector3,
    speed: number,
    damage: number,
    life: number,
    target: Target | null,
  ) {
    const n = this.pool.length
    let q = this.pool[this.next]
    if (q.active) {
      let i = 0
      for (; i < n && q.active; i++) {
        this.next = (this.next + 1) % n
        q = this.pool[this.next]
      }
      if (q.active) return null
    }
    this.next = (this.next + 1) % n
    q.active = true
    q.owner = owner
    q.ownerGen = owner?.type === 'craft' ? owner.gen : 0
    q.launcher = owner?.type === 'craft' ? owner.kind : null
    q.player = !!(owner?.type === 'craft' && owner.player)
    q.team = team
    q.mode = weapon
    q.acceleration.set(0, 0, 0)
    q.ballistic = q.brokenLock = false
    q.p.copy(p)
    q.prev.copy(p)
    q.v.copy(direction).multiplyScalar(speed)
    q.target = target
    q.targetGen = target?.type === 'craft' ? target.gen : 0
    q.age = 0
    q.life = life
    q.damage = damage
    q.speed = speed
    q.splash = 0
    q.guidance = 0
    q.tracking = false
    q.size = 1
    q.friendlyFire = false
    this.active.push(q)
    if (this.active.length > this.peak) this.peak = this.active.length
    return q
  }
  release(i: number) {
    const a = this.active
    const q = a[i]
    q.active = false
    q.owner = q.target = null
    const last = a.pop()!
    if (i < a.length) a[i] = last
  }
}
