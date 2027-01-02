import { Vector3 } from 'three'
import { clamp } from './data'
import type { Battle } from './battle'
import type { Capital, Hardpoint } from './capital'
import type { Craft } from './actors'
import { SIEGE } from './encounter'

const beam = new Vector3(),
  contact = new Vector3(),
  muzzle = new Vector3()
export const CHARGE = 3.6

/** Movement, battery control and capital-to-capital fire. All paths are in
 * metres and combat seconds. Nothing depends on the camera or render rate. */
export class Fleet {
  private lastWarning = -45
  private alerted: Hardpoint | null = null
  get warning() {
    const p = this.alerted
    return p?.alive && p.cap.active && p.charge > 0 && p.timer > 0 && !p.hacked && p.cap.live('bridge')
      ? p
      : null
  }
  readonly shots = [0, 0]
  lastBeam = -40
  lastGun: Hardpoint | null = null
  lastVictim: Capital | null = null
  lastField = false
  lastPower = 0
  constructor(private readonly g: Battle) {}

  update(c: Capital, dt: number) {
    const g = this.g
    c.shieldFlash = Math.max(0, c.shieldFlash - 2.7 * dt)
    c.flash = Math.max(0, c.flash - 4.5 * dt)
    for (const burn of c.burns) if (burn.hot) burn.hot = Math.max(0, burn.hot - 2.8 * dt)
    if (c.coreOpen) c.gate = clamp(c.gate + dt * 0.52)
    if (c.restart(dt)) {
      if (c.team) g.refreshObjective()
      g.events.fx('shock', c.p, c.bound * 0.8, c.team)
      if (c.team && c.p.distanceToSquared(g.player.p) < (c.bound + 1100) ** 2) g.events.call('restored')
      g.events.notice(
        c.name + ' shields online',
        c.team ? 'danger' : 'reward',
        () => c.active && c.shield > 0,
      )
    }
    this.maneuver(c, dt)
    if (!c.station && !c.live('engine')) {
      g.bleed(c, (c.coreOpen ? 23 : 9) * dt)
      if (!c.active) return
    }
    for (let i = 0; i < c.points.length; i++) {
      const p = c.points[i]
      p.flash = Math.max(0, p.flash - dt * 4)
      p.breachFlash = Math.max(0, p.breachFlash - dt)
      p.muzzleFlash = Math.max(0, p.muzzleFlash - 4.45 * dt)
      p.trackingPilot = Math.max(0, p.trackingPilot - dt)
      if (p.hp <= 0) continue
      if (p.hacked > 0 && p.hacked <= dt) p.timer = p.system === 'battery' ? 6.8 : 1.4
      p.hacked = Math.max(0, p.hacked - dt)
      if (p.system !== 'battery' && p.system !== 'defense') continue
      p.timer -= dt
      if (p.system === 'defense') g.ai.defense(p)
      else this.broadside(p)
      if (g.phase !== 'combat') return
    }
  }

  interrupt(p: Hardpoint) {
    const c = p.cap
    if (p.system === 'bridge' && !c.station && c.kind !== 'corvette') {
      for (const gun of c.points) if (gun.system === 'battery') this.interrupt(gun)
      return
    }
    if (p.system !== 'battery' || !p.charge || p.timer <= 0) return
    c.gunnery.stopped = this.g.time
    c.gunnery.canceled = p
    p.charge = 0
  }

  private maneuver(c: Capital, dt: number) {
    c.yaw += c.spin * dt
    if (!c.station) {
      const thrust = c.thrust
      c.cruise += dt * thrust
      // Broad patrol arcs keep the big hulls in formation and clear of
      // the playable perimeter. Losing engines scales path time, so a
      // ship cannot snap to another orbit when a drive goes dark.
      const home = c.kind === 'atlas',
        flagship = c.kind === 'dreadnought'
      const a = c.cruise * (flagship ? 0.0075 : home ? 0.009 : 0.013)
      const hand = c.index === 2 ? -1 : 1
      const speed = flagship ? 5.1 : home ? 6.5 : 10.7
      c.v.set(hand * speed * Math.cos(a), 0.86 * Math.cos(1.37 * a), hand * speed * 0.61 * Math.sin(a))
      if (c.kind === 'corvette' && !c.holding) {
        const atlas = this.g.atlas
        const x = c.p.x - atlas.p.x,
          z = c.p.z - atlas.p.z
        const d = Math.max(1, Math.hypot(x, z))
        const inbound = clamp((d - 1610) / 750)
        const v = (this.g.level === 1 ? 21 : 13) / d
        c.v.x = v * (-x * inbound + z * (1 - inbound))
        c.v.z = v * (-z * inbound - x * (1 - inbound))
      }
      c.v.multiplyScalar(thrust)
      c.p.addScaledVector(c.v, dt)
    }
    c.recompute()
  }

  /** A beam ends at the first field it enters. A bomber already underneath
   * can strike the selected mount, just like an internally released shot. */
  strike(
    source: Hardpoint | Craft,
    target: Capital,
    point: Hardpoint | null,
    power: number,
    width: number,
    heavy = false,
  ) {
    const g = this.g
    const pos = point ? point.p : target.p
    muzzle.copy(source.p)
    if (source.type === 'system' && source.system === 'battery') {
      beam.subVectors(pos, source.p).normalize()
      source.bearing = Math.atan2(-beam.x, -beam.z) - source.cap.yaw
      source.elevation = Math.asin(clamp(beam.y, -1, 1))
      muzzle.addScaledVector(beam, source.radius * 1.33)
      const yaw = source.bearing + source.cap.yaw
      muzzle.x -= source.radius * 0.28 * Math.sin(yaw)
      muzzle.y += source.radius * 0.23
      muzzle.z -= source.radius * 0.28 * Math.cos(yaw)
      source.muzzleFlash = 1
    }
    beam.subVectors(pos, muzzle)
    const f = target.shield > 0 ? target.shieldCast(muzzle, beam) : 2
    const field = f <= 1
    contact.copy(muzzle).addScaledVector(beam, field ? f : 1)
    g.events.fx('beam', muzzle, width, source.team, contact)
    g.events.fx(field ? 'shield' : 'system', contact, width * 4.7, target.team)
    if (source.type === 'system') {
      this.shots[source.team]++
      this.lastBeam = g.time
      this.lastGun = source
      this.lastVictim = target
      this.lastPower = power
      this.lastField = field
    }
    // The contact can exhaust a partial shield or hit the last unsealed
    // armor on a mount. Report only the energy or HP actually lost there.
    const mount = !field && point?.vulnerable ? point : null
    const before = field ? target.shield : mount ? mount.hp : target.hull
    const mode = source.type === 'system' ? 'turret' : 'bomb'
    if (field) {
      g.damageShield(target, power, source, mode, contact)
    } else if (heavy) {
      const absorbed = point?.vulnerable ? Math.min(point.hp, power) : 0
      if (absorbed) g.damageCapital(target, point, absorbed, source, mode, contact)
      if (target.active && power > absorbed) g.bleed(target, power - absorbed)
    } else {
      g.damageCapital(target, point, power, source, mode, contact)
    }
    if (source.type === 'system') {
      const fired = source.cap.gunnery,
        received = target.gunnery
      fired.fired = received.received = g.time
      fired.gun = received.from = source
      received.field = field
      received.mount = mount
      received.damage = Math.max(0, before - (field ? target.shield : mount ? mount.hp : target.hull))
    }
    return !field
  }

  private broadside(p: Hardpoint) {
    const g = this.g
    const cap = p.cap
    const target = cap.team ? g.atlas : g.enemy
    if (!target.active || cap.holding) return
    if (p.hacked > 0) {
      if (p.timer > 0) return
      p.timer = 3.72
      const victim = cap.find('engine') ?? cap.find('defense') ?? cap.find('bridge')
      g.events.fx('beam', p.p, 6.3, 0, victim?.p ?? cap.p)
      g.events.cue('beam', p.p)
      if (victim) g.damageCapital(cap, victim, 192, p, 'turret', victim.p)
      g.bleed(cap, 83)
      return
    }
    if (cap.kind !== 'corvette' && !cap.station && !cap.live('bridge')) {
      p.charge = 0
      return
    }
    const locked = p.charge > 0
    p.charge = clamp(1 - p.timer / CHARGE)
    if (!p.charge) return
    const t = cap.team
      ? (target.find('shield') ??
        target.find('battery') ??
        target.find('engine') ??
        target.find('bridge') ??
        target.find('hangar') ??
        target.find('defense') ??
        target.find('core'))
      : g.pickObjective(g.atlas.p, target)
    beam.subVectors(t?.p ?? target.p, p.p).normalize()
    p.bearing = Math.atan2(-beam.x, -beam.z) - cap.yaw
    p.elevation = Math.asin(clamp(beam.y, -1, 1))
    if (!locked && p.timer > 0) g.events.cue('charging', p.p)
    if (
      !locked &&
      cap.team &&
      p.timer > 0 &&
      g.time - this.lastWarning > 45 &&
      cap.kind === 'dreadnought' &&
      !g.encounter.charging &&
      g.time >= 11.5 &&
      g.events.call('beam') !== false
    ) {
      this.lastWarning = g.time
      this.alerted = p
    }
    if (p.timer > 0) return
    p.charge = 0
    const siege = g.level === 1 && cap.kind === 'corvette'
    p.timer = siege
      ? SIEGE.min + g.rng() * (SIEGE.max - SIEGE.min)
      : cap.team
        ? 10.7 - g.level * 0.42 + g.rng() * 3.6
        : 7.2 + g.rng() * 2.4

    const power = !cap.team
      ? 197
      : siege
        ? SIEGE.damage
        : cap.kind === 'dreadnought'
          ? g.level === 4
            ? 204
            : 275
          : cap.station
            ? 214
            : g.level === 4
              ? 104
              : 128
    this.strike(p, target, t, power, cap.kind === 'dreadnought' ? 15 : siege ? 14 : 10)
    g.events.cue('beam', p.p)
  }
}
