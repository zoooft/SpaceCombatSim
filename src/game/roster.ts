import { Vector3 } from 'three'
import { Craft, type Sortie } from './actors'
import type { Capital, Hardpoint } from './capital'
import { type Level, type ShipClass, type Side, SLOTS, REBUILD, RESPAWN } from './data'

const launch = new Vector3()
const regular: ShipClass[] = [
  'strike',
  'interceptor',
  'strike',
  'interceptor',
  'bomber',
  'bomber',
  'strike',
  'interceptor',
  'strike',
  'bomber',
  'interceptor',
  'strike',
  'interceptor',
  'strike',
  'interceptor',
  'bomber',
  'strike',
  'interceptor',
  'strike',
  'interceptor',
]
export class Roster {
  readonly units: Craft[] = Array.from({ length: SLOTS * 2 }, (_, id) => new Craft(id))
  readonly teams = [this.units.slice(0, SLOTS), this.units.slice(SLOTS)]
  readonly player = this.units[0]
  readonly rebuild = [0, 0]
  readonly bays: Hardpoint[][] = [[], []]
  private rotation = [0, 0]
  constructor(
    readonly level: Level,
    readonly caps: Capital[],
    private rng: () => number,
    private withEscort: boolean,
  ) {
    for (const c of caps) for (const p of c.points) if (p.system === 'hangar') this.bays[p.team].push(p)
  }
  start(kind: ShipClass) {
    if (!this.available(kind, 0)) throw new Error('Unavailable class for this sector')
    if (kind === 'gunship') this.reserve(0, true)
    if (this.level >= 2) this.reserve(1, true)
    for (const u of this.units) {
      if (u.reserved) continue
      const ship = u.player ? kind : u.team && u.slot === 0 && this.level >= 2 ? 'gunship' : this.standard(u)
      this.spawn(u, ship, true)
    }
    this.check()
  }
  attachEscort() {
    this.withEscort = true
    for (let i = 1; i <= 2; i++) {
      const wing = this.units[i]
      wing.role = 'wingman'
      wing.decision = 0
    }
  }
  private standard(u: Craft) {
    if (u.team && this.level === 2 && (u.slot === 6 || u.slot === 11)) return 'bomber'
    if (u.team && this.level === 4 && u.slot === 17) return 'bomber'
    return regular[u.slot]
  }
  private role(u: Craft, ship: ShipClass): Sortie {
    if (!u.team && this.withEscort && (u.slot === 1 || u.slot === 2)) return 'wingman'
    if (ship === 'gunship') return 'support'
    if (ship === 'bomber' || u.slot === 8 || u.slot === 13) return 'strike'
    if (u.slot === 2 || u.slot === 7 || u.slot === 12) return 'escort'
    if (u.slot === 3 || u.slot === 10 || u.slot === 16) return 'defend'
    return 'screen'
  }
  slots(team: Side, includeWaiting = true) {
    let occupied = 0
    for (const u of this.teams[team]) {
      if (u.reserved) continue
      if (u.active) occupied += u.spec.slots
      else if (includeWaiting) occupied++
    }
    return occupied
  }
  count(team: Side, kind: ShipClass) {
    let n = 0
    for (const u of this.teams[team]) if (u.alive && u.kind === kind) n++
    return n
  }
  available(kind: ShipClass, team: Side) {
    if (kind !== 'gunship') return true
    return this.level >= 2 && this.rebuild[team] <= 0 && this.count(team, 'gunship') === 0
  }
  /** No queue may claim a reserved slot. Swapping a heavy releases the other
   * two positions atomically, including on the same tick as a destruction. */
  private reserve(team: Side, take: boolean, wait = 0) {
    for (let i = SLOTS - 2; i < SLOTS; i++) {
      const u = this.teams[team][i]
      if (u.reserved === take) continue
      u.active = false
      u.reserved = take
      u.target = null
      u.respawn = take ? 0 : wait
      if (!take && !wait) this.spawn(u, this.standard(u))
    }
  }
  launch(kind: ShipClass) {
    const p = this.player
    if (p.active || p.respawn > 0 || !this.available(kind, 0)) return false
    this.reserve(0, kind === 'gunship')
    this.spawn(p, kind)
    this.check()
    return true
  }
  dock() {
    const p = this.player
    if (!p.alive) return false
    p.active = false
    p.target = null
    p.respawn = 0
    if (p.kind === 'gunship') this.reserve(0, false)
    this.check()
    return true
  }
  lose(u: Craft) {
    if (!u.active) return
    u.active = false
    u.target = null
    const delay = this.delay(u.team)
    u.respawn = u.player ? RESPAWN : delay + this.rng() * 0.85
    if (u.kind === 'gunship') {
      this.rebuild[u.team] = REBUILD
      this.reserve(u.team, false, delay)
    }
  }
  delay(team: Side) {
    let total = 0,
      active = 0
    for (const p of this.bays[team]) {
      if (p.cap.active) {
        total++
        if (p.alive) active++
      }
    }
    if (!total) return RESPAWN + 11
    return (
      RESPAWN +
      (1 - active / total) * (team ? 9 : 3.35) +
      (this.level === 2 && team && active === 2 ? -0.85 : 0)
    )
  }
  private chooseBay(team: Side) {
    const bays = this.bays[team]
    const start = this.rotation[team]++
    let backup: Hardpoint | undefined
    for (let i = 0; i < bays.length; i++) {
      const p = bays[(i + start) % bays.length]
      if (!p.cap.active) continue
      if (p.alive) return p
      backup = p
    }
    return backup
  }
  private spawn(u: Craft, kind: ShipClass, opening = false) {
    const bay = this.chooseBay(u.team)
    if (!bay) return
    const cap = bay.cap
    const ally = !u.team
    const i = u.slot
    const ace = u.team === 1 && (i === 1 || (this.level >= 3 && i === 12))
    u.assign(kind, ace, this.role(u, kind))
    u.home = cap
    const rand = this.rng
    if (u.player) {
      if (opening) u.p.set(0, this.level === 3 ? 267 : this.level === 4 ? 195 : 199, 893)
      else u.p.set(cap.p.x, cap.p.y + 101, cap.p.z - 455)
      u.aimAt(0, this.level === 3 ? 27 : 40, -540)
    } else if (opening) {
      // Both sides are already on sortie when the player leaves the deck.
      const row = Math.floor((i + 2) / 4)
      const lane = (i % 4) - 1.5
      if (ally) {
        u.p.set(
          lane * (row ? 161 : 96) + (rand() - 0.5) * 60,
          86 + rand() * 164 - 71,
          832 - row * 141 - rand() * 94,
        )
        if (i === 1 || i === 2) u.p.set(i === 1 ? -61 : 68, this.player.p.y + 15 + i * 8, 843 - i * 8)
        u.aimAt((rand() - 0.5) * 590, 50 + rand() * 116, -692)
      } else {
        u.p.set(lane * 244 + (rand() - 0.5) * 146, 99 + rand() * 299 - 85, -298 + row * 83 + rand() * 91)
        if (this.level === 3 || this.level === 4) u.p.y += 146
        if (i === 1) u.p.set(144, 149, 154)
        if (i === 3) u.p.set(-153, 57, 228)
        if (kind === 'gunship') u.p.set(0, 173, -135)
        u.aimAt(rand() * 548 - 274, rand() * 157, 1030)
      }
      // Keep opening flights outside the silhouette of a flank escort.
      for (const c of this.caps) if (c.surface(u.p) < u.radius + 14) u.p.y = c.p.y + c.shieldSize.y + 50
    } else {
      if (ally) {
        u.p.set(cap.p.x + (rand() - 0.5) * 46, cap.p.y + 105 + rand() * 11, cap.p.z - 427 - rand() * 32)
        u.aimAt(u.hand * (178 + rand() * 821), 155 + rand() * 360, -481)
      } else {
        launch.copy(bay.local)
        if (cap.kind === 'carrier') launch.z -= 142
        else if (cap.station) launch.z += 105
        else launch.x -= 116
        cap.toWorld(launch, u.p)
        u.p.x += (rand() - 0.5) * 28
        u.p.y += 18 + rand() * 37
        u.aimAt(rand() * 590 - 295, 141 + rand() * 191, 865)
      }
    }
    u.snapshot()
    u.v.copy(u.dir).multiplyScalar(u.spec.speed * (u.player ? 0.72 : 0.74 + rand() * 0.15))
    u.decision = rand() * 0.35
    u.fireCd = rand() * 0.77
    u.secondaryCd = rand() * 5.7 + 2
    u.fieldPulse = rand() * 0.96
    if (u.player) u.fireCd = u.secondaryCd = u.fieldCd = 0
    if (!u.player) u.invuln = opening ? 0.24 : ally ? 2.84 : 1.64
  }
  tick(dt: number) {
    for (let i = 0; i < 2; i++) this.rebuild[i] = Math.max(0, this.rebuild[i] - dt)
    for (const u of this.units) {
      if (u.reserved || u.active) continue
      u.respawn = Math.max(0, u.respawn - dt)
      if (!u.player && u.respawn === 0) this.spawn(u, this.standard(u))
    }
    // An enemy gunship is a refit of three regular slots after a long rebuild.
    const captain = this.teams[1][0]
    if (
      this.level >= 2 &&
      this.rebuild[1] === 0 &&
      captain.kind !== 'gunship' &&
      this.chooseBayAvailable(1)
    ) {
      this.reserve(1, true)
      this.spawn(captain, 'gunship')
      return true
    }
    return false
  }
  private chooseBayAvailable(team: Side) {
    for (const b of this.bays[team]) if (b.cap.active) return true
    return false
  }
  /** Called from tests and diagnostic mode, including every respawn boundary. */
  check() {
    for (const side of [0, 1] as const) {
      if (this.slots(side) !== SLOTS || this.slots(side, false) > SLOTS)
        throw Error('Fleet slot imbalance on side ' + side)
      const heavy = this.count(side, 'gunship')
      if (heavy > 1 || (heavy && (this.level < 2 || this.rebuild[side] > 0)))
        throw Error('Invalid gunship allocation')
      for (const u of this.teams[side]) {
        if (u.reserved !== (heavy === 1 && u.slot >= SLOTS - 2) || (u.reserved && u.active))
          throw Error('Invalid slot reservation')
      }
    }
  }
}
