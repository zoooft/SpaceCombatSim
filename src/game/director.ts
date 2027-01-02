import { Matrix4, Quaternion, Vector3 } from 'three'
import { RIGHT, UP, type Craft, type Target } from './actors'
import { dotTarget, lead, steer, visible } from './aim'
import type { Battle } from './battle'
import type { Capital, Hardpoint } from './capital'
import { clamp, PERIMETER, smooth } from './data'

const destination = new Vector3(),
  aim = new Vector3(),
  forward = new Vector3()
const cast = new Vector3(),
  normal = new Vector3(),
  origin = new Vector3(),
  temporary = new Vector3()
const matrix = new Matrix4(),
  turn = new Quaternion()
const worldZero = new Vector3()
const ATTACK_LIMIT = 2
export type WingOrder = 'auto' | 'focus' | 'guard'
export const orderNames = { auto: 'Free hunt', focus: 'Focus fire', guard: 'Guard Atlas' }
const confirmations = {
  auto: 'Wing free to engage',
  focus: 'Wing attacking your target',
  guard: 'Wing defending Atlas',
}

/** Distributed sortie decisions with per-target leases, not per-frame global
 * retargeting. Only two pilots can pursue the player, including the rival ace. */
export class Director {
  private forced: 'intercept' | 'raid' | '' = ''
  private forceUntil = 0
  private playerMissileAt = 10
  private lastFlakCall = -90
  private flakPlayerAt = 4
  private playerMissile: Craft | null = null
  private g: Battle
  constructor(g: Battle) {
    this.g = g
  }
  get limit() {
    return ATTACK_LIMIT
  }
  order: WingOrder = 'auto'
  commanded(u: Craft) {
    return !u.team && (u.slot === 3 || u.slot === 6 || u.slot === 9 || u.slot === 14)
  }
  orderWing(order: WingOrder = this.order === 'auto' ? 'focus' : this.order === 'focus' ? 'guard' : 'auto') {
    const g = this.g
    this.order = order
    // Reassign four existing ships. Personal wingmen, reserves and active
    // evasive manoeuvres do not get cancelled when the order changes.
    for (const u of g.roster.teams[0]) if (this.commanded(u)) u.decision = 0
    g.events.notice(confirmations[order])
    g.events.cue('lock')
  }
  private focusTarget() {
    const g = this.g,
      mark = g.player.target
    if (
      mark?.alive &&
      mark.team &&
      (mark.type === 'system' ? mark.vulnerable : mark.gen === g.player.targetGen)
    )
      return mark
    return g.objective?.vulnerable ? g.objective : null
  }
  assigned(target: Target) {
    let n = 0
    for (const u of this.g.roster.teams[1 - target.team]) if (u.alive && u.target === target) n++
    return n
  }
  detachPlayer() {
    for (const u of this.g.roster.teams[1]) {
      if (u.target === this.g.player) {
        u.target = null
        u.seeking = u.decision = u.pursuit = 0
      }
    }
    this.playerMissile = null
  }
  breakLocks() {
    this.playerMissileAt = Math.max(this.playerMissileAt, this.g.time + 4)
    for (const u of this.g.roster.teams[1]) {
      if (u.target === this.g.player) {
        u.seeking = 0
        this.breakAway(u, this.g.player.p)
        u.target = null
      }
    }
    this.playerMissile = null
  }
  sortie(order: 'intercept' | 'raid') {
    this.forced = order
    this.forceUntil = this.g.time + 14
    for (const u of this.g.roster.teams[1]) if (u.alive) u.decision = this.g.rng() * 0.6
  }
  private hostileCap(u: Craft) {
    const g = this.g
    if (u.team === 1) return g.atlas
    if (g.level === 2) {
      const first = g.caps[u.hand === 1 ? 1 : 2]
      if (first.active) return first
    }
    if (g.level === 4 && u.slot % 3 === 0 && g.caps[2].active && !g.cover.coverRun) return g.caps[2]
    return g.enemy
  }
  private raidTarget(u: Craft, c: Capital) {
    const g = this.g
    let best = Infinity
    let candidate: Hardpoint | null = null
    for (const t of c.points) {
      if (!t.vulnerable || (!u.team && t.hacked > 0)) continue
      let cost = u.p.distanceToSquared(t.p) + 75000
      if (t.system === 'core') cost *= 0.08
      if (!u.team) {
        // They are also the only flight that can break a seal on approach.
        const bomber = u.kind === 'bomber'
        if (t.system === 'shield') cost *= bomber ? (t.seals ? 0.048 : 0.21) : 0.6
        if (g.cover.coverRun && t.required) cost *= 0.52
        if (g.level === 1 && c.kind === 'dreadnought' && t.system !== 'shield') cost *= 2.8
        if (bomber && t.ventral && u.p.y > c.p.y) cost *= 4
      }
      if (t.system === 'battery' || t.system === 'hangar') cost *= 0.72
      if (t.system === 'engine') cost *= u.team ? 0.96 : 0.74
      if (!u.team && !t.required && t.system !== 'core' && g.level >= 3) cost *= 1.8
      if (t.system === 'defense') cost *= u.kind === 'bomber' ? 1.17 : 0.78
      if (this.assigned(t) >= 3) cost *= 1.41
      // Open approaches after removing a sector's flak have priority.
      if (u.kind === 'bomber')
        for (const b of c.points) {
          if (b.hp > 0 && b.system === 'defense' && t.p.distanceToSquared(b.p) < 307 ** 2) cost *= 1.29
        }
      if (!visible(u.p, t, g.caps)) cost *= 2.6
      cost *= 1 + g.rng() * 0.29
      if (cost < best) {
        best = cost
        candidate = t
      }
    }
    return candidate
  }
  private bomber(u: Craft) {
    let best = Infinity,
      chosen: Craft | null = null
    for (const ship of this.g.roster.teams[u.team]) {
      if (!ship.alive || ship.kind !== 'bomber') continue
      const score = ship.p.distanceToSquared(u.p)
      if (score < best) {
        best = score
        chosen = ship
      }
    }
    return chosen
  }
  private decide(u: Craft) {
    const g = this.g
    const force = u.team && this.forceUntil > g.time ? this.forced : ''
    const old = u.target
    let t: Target | null = null
    const escort = !u.elite && u.role === 'escort' ? this.bomber(u) : u.role === 'wingman' ? g.player : null
    const commanded = this.order !== 'auto' && this.commanded(u)
    const guard = commanded && this.order === 'guard'
    const focus = guard
      ? g.atlas.p
      : escort?.alive
        ? escort.p
        : !u.elite && u.role === 'defend' && u.home?.active
          ? u.home.p
          : u.p
    const attack =
      u.role === 'strike' ||
      (!u.elite && force === 'raid' && u.slot % 3 === 0) ||
      (!u.team && g.cover.coverRun && (u.slot === 6 || u.slot === 11 || u.slot === 16)) ||
      (u.role === 'support' && u.ttl % 29 < 12)
    if (commanded && this.order === 'focus') t = this.focusTarget()
    else if (!u.team && u.kind === 'bomber' && (u.slot === 4 || u.slot === 15) && g.cover.request)
      t = g.cover.request
    if (!t && !guard && attack) t = this.raidTarget(u, this.hostileCap(u))
    let best = Infinity
    if (!t) {
      for (const foe of g.roster.teams[1 - u.team]) {
        if (!foe.alive || foe.invuln > 1.3) continue
        if (guard && focus.distanceToSquared(foe.p) > 1400 ** 2) continue
        if (
          !guard &&
          !u.elite &&
          u.role === 'defend' &&
          u.home?.active &&
          u.home.p.distanceToSquared(foe.p) > (u.home.bound + 1370) ** 2
        )
          continue
        const chasers = this.assigned(foe) - Number(foe === old)
        if ((foe.player && chasers >= ATTACK_LIMIT) || chasers > 3) continue
        const distance = u.p.distanceTo(foe.p)
        const dot = dotTarget(u.p, u.dir, foe.p)
        let score =
          distance * (guard ? 0.28 : 0.72) + focus.distanceTo(foe.p) * (guard ? 0.72 : 0.28) + chasers * 143
        score += clamp(0.68 - dot) * 137
        if (foe === old) score *= 0.78
        if (foe.target === escort && escort) score *= 0.52
        if (guard) {
          if (foe.kind === 'bomber') score *= 0.34
          if (foe.target?.type === 'system' && foe.target.cap === g.atlas) score *= 0.48
          if (foe.kind === 'gunship') score *= 0.66
        } else if (foe.kind === 'bomber' && u.role === 'defend') score *= 0.33
        if (foe.kind === 'gunship' && u.kind === 'gunship') score *= 0.34
        if (u.elite) {
          if (foe.kind === 'bomber') score *= 0.18
          else if (foe.kind === 'strike' && foe.role === 'strike') score *= 0.59
          if (foe.player && g.time - u.lastPlayerHit < 4) score *= 0.27
        } else if (!foe.team && u.ace && foe.role === 'screen') score *= 0.8
        if (foe.player) {
          score *= u.elite ? 1.48 : u.ace || force === 'intercept' ? 0.48 : 0.94
          if (u.ace && !u.elite && g.time >= 6) score -= 180
          if (!u.elite && u.role === 'defend' && distance < 1450) score *= 0.56
          if (u.seeking > 0 && distance < 1300) score *= 0.29
        }
        if (u.role === 'wingman' && g.player.target === foe) score *= 0.28
        if (old === foe && u.pursuit > 9.4) score += 619
        score *= 1 + 0.26 * g.rng()
        if (score < best) {
          best = score
          t = foe
        }
      }
    }
    if (!t && !guard && u.role !== 'defend') t = this.raidTarget(u, this.hostileCap(u))
    if (old !== t) {
      if (this.playerMissile === u) this.playerMissile = null
      u.target = t
      u.targetGen = t?.type === 'craft' ? t.gen : 0
      u.seeking = u.pursuit = 0
    }
    u.decision = commanded ? 0.2 + g.rng() * 0.25 : 0.59 + g.rng() * 0.65
  }
  private breakAway(u: Craft, from: Vector3) {
    const rng = this.g.rng
    u.breakTime = 1.17 + rng() * 1.51
    u.waypoint.subVectors(u.p, from)
    if (u.waypoint.lengthSq() < 1) u.waypoint.set(0, 1, 0.3)
    u.waypoint.normalize().multiplyScalar(158)
    u.waypoint.addScaledVector(u.dir, 215)
    u.waypoint.x += u.hand * (90 + rng() * 161)
    u.waypoint.y += (u.p.y < 80 ? 1 : -1) * (140 + rng() * 136)
    u.waypoint.add(u.p)
    u.pursuit = 0
    u.seeking = 0
  }

  private seek(u: Craft, t: Craft, distance: number, dot: number, dt: number) {
    const g = this.g
    if (!t.player) {
      if (
        distance > 245 &&
        distance < 760 &&
        dot > 0.957 &&
        u.secondaryCd <= 0 &&
        g.rng() < 0.021 &&
        visible(u.p, t, g.caps)
      ) {
        g.combat.secondary(u, t)
      }
      return
    }
    if (
      u.secondaryCd > 0 ||
      g.time < this.playerMissileAt ||
      (this.playerMissile && this.playerMissile !== u)
    )
      return
    if (t.evadeTime || distance > 1320 || distance < 165 || dot < 0.65 || !visible(u.p, t, g.caps)) {
      u.seeking = Math.max(0, u.seeking - dt * 1.21)
      if (u.seeking <= 0 && this.playerMissile === u) this.playerMissile = null
      return
    }
    this.playerMissile = u
    u.seeking += dt / (2.21 - g.level * 0.135)
    if (u.seeking >= 1) {
      g.combat.secondary(u, t)
      g.events.cue('missile', u.p)
      u.seeking = 0
      this.playerMissileAt = g.time + 11.1 - g.level * 0.7
      this.playerMissile = null
    }
  }
  private shoot(u: Craft, t: Target, dt: number) {
    const g = this.g
    if (u.disrupted > 0) {
      if (this.playerMissile === u) this.playerMissile = null
      return
    }
    const range = u.p.distanceTo(t.p)
    const dot = dotTarget(u.p, u.dir, t.p)
    const raid = t.type === 'system'
    if (t.type === 'craft') this.seek(u, t, range, dot, dt)
    const canHit = range < (raid ? 1335 : u.elite ? 1160 : 935) && dot > (raid ? 0.79 : 0.867)
    if (!canHit || u.burst > 0 || u.fireCd > 0) return
    if (!visible(u.p, t, g.caps)) return
    const ace = u.ace
    const precision = u.elite ? 0.49 : ace ? 0.7 : 1
    // The angular cone is wider against the pilot than against AI ships.
    const factor = raid
      ? 0.019
      : t.player
        ? 0.078 - g.level * 0.006
        : u.team
          ? 0.045 - 0.004 * g.level
          : 0.032
    const spread =
      precision * factor * (t.type === 'craft' && t.player && t.v.lengthSq() < 29 ** 2 ? 0.58 : 1)
    lead(u.p, t, u.spec.shot, aim)
    forward.subVectors(aim, u.p).normalize()
    forward.x += (g.rng() - 0.5) * spread * 2
    forward.y += (g.rng() - 0.5) * spread * 2
    forward.z += (g.rng() - 0.5) * spread * 2
    forward.normalize()
    g.combat.aiCannon(u, t, forward)
    if (u.shootIndex % (raid ? 5 : 7) === 0) u.burst = (ace ? 0.46 : 0.67) + g.rng() * 0.86
    if (raid && u.secondaryCd <= 0 && u.kind !== 'interceptor' && range > 110) {
      if (u.kind === 'bomber') {
        // Keep the expensive payload for the far side of the envelope.
        // Guns can keep working on the bubble all the way in.
        if (range > 984 || (t.cap.shield && !t.cap.inside(u.p))) return
      }
      g.combat.secondary(u, t)
    }
  }
  private approach(u: Craft, t: Target) {
    destination.copy(t.p)
    const dist = u.p.distanceTo(t.p)
    if (t.type === 'system') {
      // Bank well before reaching a tower and come back from a new angle.
      const bombing = u.kind === 'bomber'
      const belly = t.ventral ? -1 : 1
      if (dist < t.radius + (bombing ? 89 : 143) || (dist < 620 && u.pursuit > 14.5)) {
        this.breakAway(u, t.p)
        u.waypoint.y = t.ventral
          ? Math.min(t.cap.p.y - 360, u.waypoint.y)
          : Math.max(t.cap.p.y + 384, u.waypoint.y)
        destination.copy(u.waypoint)
      } else if (dist > 610) {
        // Approach the upper half of the deck from altitude. A large
        // flagship can lie between the launch aperture and a firing lane.
        const deck =
          t.cap.kind === 'dreadnought' ? 628 : t.cap.station ? 356 : t.cap.kind === 'carrier' ? 305 : 184
        const altitude = Math.max((t.p.y - t.cap.p.y) * belly + (bombing ? 103 : 155), deck)
        destination.y = t.cap.p.y + belly * altitude
        if ((destination.y - u.p.y) * belly > 0 && !visible(u.p, t, this.g.caps))
          destination.y += belly * Math.min(1150, dist * 0.55)
      } else destination.y += belly * (bombing ? 54 : 72)
    } else {
      destination.addScaledVector(t.v, Math.min(0.75, (dist / u.spec.shot) * 0.9))
      const jitter = this.g.time * (u.ace ? 1.5 : 1.05) + u.id * 2.2
      destination.y += Math.sin(jitter) * Math.min(62, dist * 0.085)
      destination.x += Math.sin(jitter * 1.28) * Math.min(71, dist * 0.081)
      if (dist < 69 || (u.pursuit > 8.8 && dist < 330)) {
        this.breakAway(u, t.p)
        destination.copy(u.waypoint)
        u.decision = 0.73
      }
    }
  }
  private navigate(u: Craft, dt: number) {
    const g = this.g
    if (u.p.lengthSq() > (PERIMETER - 420) ** 2) destination.set(0, 144, 0)
    if (u.role === 'wingman' && g.player.alive) {
      const p = g.player
      destination
        .copy(p.p)
        .addScaledVector(p.right, u.hand * 55)
        .addScaledVector(p.dir, -31)
      destination.y += 12 * u.hand
      if (u.p.distanceToSquared(destination) < 89 ** 2) destination.addScaledVector(p.dir, 151)
    }
    forward.subVectors(destination, u.p).normalize()
    let throttle = u.role === 'strike' ? 0.83 : 0.78 + 0.126 * Math.sin(u.id + g.time * 0.9)
    if (u.ace) throttle += 0.12
    const range = u.p.distanceToSquared(destination)
    if (range > 1240 ** 2 && forward.dot(u.dir) > 0.79) throttle = range > 1950 ** 2 ? 1.76 : 1.33
    if (u.disrupted > 0) throttle *= 0.54
    if (u.breakTime > 0) throttle = 0.98
    if (u.role === 'wingman' && g.player.alive) {
      const dist = u.p.distanceTo(g.player.p)
      throttle = dist > 287 ? 1.78 : clamp(g.player.v.length() / u.spec.speed + 0.12, 0.21, 1.31)
    }
    // Short-horizon steering checks only large structures near the pilot.
    cast.copy(u.dir).multiplyScalar(57 + u.v.length() * 0.64)
    for (let index = 0; index < g.caps.length; index++) {
      const c = g.caps[index]
      if (!c.active || u.p.distanceToSquared(c.p) > (c.bound + 250) ** 2) continue
      const hit = c.cast(u.p, cast, u.radius * 1.5 + 13, normal)
      if (hit > 1) continue
      forward.addScaledVector(normal, 1.78 + (1 - hit) * 2.06)
      forward.y += u.p.y < c.p.y - 48 ? -1.27 : 1.27
      forward.normalize()
      throttle *= 0.72
      if (hit < 0.38 && u.breakTime <= 0) {
        this.breakAway(u, c.p)
        u.waypoint.y =
          u.p.y < c.p.y - 48 ? Math.min(u.p.y - 145, u.waypoint.y) : Math.max(u.p.y + 145, u.waypoint.y)
      }
    }
    // Small repulsion prevents squadrons on the same run merging visually.
    if ((g.tickCount + u.id) % 3 === 0) {
      for (let slot = 0; slot < g.units.length; slot++) {
        const v = g.units[slot]
        if (u === v || !v.alive) continue
        const d = u.p.distanceToSquared(v.p)
        if (d > 47 * 47) continue
        temporary.subVectors(u.p, v.p)
        forward.addScaledVector(temporary, 52 / (d + 125))
      }
      forward.normalize()
    }
    const turnRate = u.spec.turn * (u.elite ? 1.04 : u.ace ? 0.94 : u.team ? 0.71 + 0.033 * g.level : 0.8)
    const bank = clamp(u.right.dot(forward) * -1.7, -1.23, 1.23)
    u.bank += (bank - u.bank) * smooth(4, dt)
    steer(u.dir, forward, turnRate * dt)
    matrix.lookAt(worldZero, u.dir, UP)
    turn.setFromRotationMatrix(matrix)
    u.q.slerp(turn, smooth(14, dt))
    u.right.copy(RIGHT).applyQuaternion(u.q)
    u.up.copy(UP).applyQuaternion(u.q)
    const speed = u.spec.speed * throttle
    u.throttle = throttle
    u.boosting = throttle > 1.06
    u.v.lerp(temporary.copy(u.dir).multiplyScalar(speed), smooth(4.9, dt))
    g.flight.move(u, dt)
  }

  fly(u: Craft, dt: number) {
    if (this.playerMissile && !this.playerMissile.alive) this.playerMissile = null
    u.decision -= dt
    u.breakTime -= dt
    u.burst -= dt
    if (
      u.decision <= 0 ||
      (u.target &&
        (!u.target.alive ||
          (u.target.type === 'craft' && u.targetGen !== u.target.gen) ||
          (u.target.type === 'system' && !u.target.vulnerable)))
    )
      this.decide(u)
    const t = u.target
    if (u.breakTime > 0) {
      destination.copy(u.waypoint)
      if (this.playerMissile === u) {
        u.seeking = 0
        this.playerMissile = null
      }
    } else if (t) {
      u.pursuit += dt
      this.approach(u, t)
      this.shoot(u, t, dt)
    } else if (u.home?.active && (u.role === 'defend' || (this.order === 'guard' && this.commanded(u)))) {
      const orbit = this.g.time * 0.23 + u.slot * 2
      destination.copy(u.home.p)
      destination.x += Math.sin(orbit) * 450
      destination.z += Math.cos(orbit) * 310
      destination.y += 279
      u.waypoint.copy(destination)
    } else destination.set(0, 66, 0)
    this.navigate(u, dt)
  }
  /** Real fire control for one flak sector. The gun slews as the target
   * approaches, shows an optical warning, then commits to a short burst.
   * There is no fire through the keel, even after the first shell. */
  defense(p: Hardpoint) {
    const g = this.g
    if (p.hacked > 0) {
      p.burst = p.charge = p.trackingPilot = 0
      if (p.timer > 0) return
      const c = p.cap
      const t = c.find('battery') ?? c.find('engine') ?? c.find('bridge')
      if (t) g.damageCapital(c, t, 92, p, 'turret', t.p)
      g.bleed(c, 45)
      g.events.fx('beam', p.p, 2.5, 0, t?.p || c.p)
      p.timer = 0.71
      return
    }
    if (p.cap.warded || !p.alive) return
    const speed = 682
    const range = p.cap.station
      ? 1210
      : p.cap.kind === 'dreadnought'
        ? 1420
        : p.cap.kind === 'corvette'
          ? 980
          : 1120
    if (p.burst === 0) {
      if (p.timer > 0) return
      let best = range ** 2
      let t: Craft | null = null
      for (const u of g.roster.teams[1 - p.team]) {
        if (!u.alive || u.invuln > 0.6) continue
        const d = u.p.distanceToSquared(p.p)
        if (d > range ** 2) continue
        if (u.player && (g.time < this.flakPlayerAt || this.flakOnPilot >= 2)) continue
        const weight = u.player
          ? u.kind === 'bomber' || u.kind === 'gunship'
            ? 0.036
            : 0.11
          : u.kind === 'bomber'
            ? 0.65
            : 1
        const priority = d * weight
        if (priority >= best || !this.firingLine(p, u)) continue
        best = priority
        t = u
      }
      if (!t) {
        p.timer = 0.14
        return
      }
      p.flakId = t.id
      p.flakGen = t.gen
      p.burst = 3
      p.timer = t.player ? 0.54 : 0.34
      if (t.player) {
        p.trackingGen = t.gen
        p.trackingPilot = 1.15
        this.flakPlayerAt = g.time + 0.46
        if (g.time - this.lastFlakCall > 85) {
          this.lastFlakCall = g.time
          g.events.call('tracking')
        }
      }
    }
    const t = g.units[p.flakId]
    if (
      !t.alive ||
      t.gen !== p.flakGen ||
      t.p.distanceToSquared(p.p) > (range + 80) ** 2 ||
      (p.timer <= 0 && !this.firingLine(p, t))
    ) {
      p.burst = p.trackingPilot = p.charge = 0
      p.timer = 0.15
      return
    }
    lead(p.p, t, speed, aim)
    forward.subVectors(aim, p.p).normalize()
    p.bearing = Math.atan2(-forward.x, -forward.z) - p.cap.yaw
    p.elevation = Math.asin(clamp(forward.y, -1, 1))
    p.charge = p.burst === 3 ? clamp(1 - p.timer / 0.54) : 0
    if (p.timer > 0) return

    const error = t.player ? 20 - g.level * 1.4 : 18
    aim.x += (g.rng() * 2 - 1) * error
    aim.y += (g.rng() * 2 - 1) * error
    aim.z += (g.rng() * 2 - 1) * error
    // The muzzle sits on the exposed face of the turret. Don't skip
    // targets flying closer than one barrel length to the pivot.
    origin.copy(p.p)
    origin.y += (p.ventral ? -0.45 : 0.45) * p.radius
    const d = origin.distanceTo(aim)
    forward.subVectors(aim, origin).normalize()
    origin.addScaledVector(forward, Math.min(p.radius * 1.37, d * 0.52))
    const power = t.kind === 'gunship' ? 29 + g.level * 4 : t.player ? 10 + g.level * 1.6 : 10
    const q = g.ordnance.allocate(
      p,
      p.team,
      'flak',
      origin,
      forward,
      speed,
      power,
      Math.max(0.025, origin.distanceTo(aim) / speed),
      t,
    )
    if (q) {
      p.muzzleFlash = 1
      q.splash = 53
      q.size = 2.6
      if (t.player) this.flakShots++
    }
    p.charge = 0
    p.burst--
    p.timer = p.burst ? 0.145 : 1.26 + g.rng() * 0.49
  }

  flakShots = 0
  get flakOnPilot() {
    let n = 0
    for (const cap of this.g.caps) {
      if (!cap.active || !cap.team) continue
      for (const gun of cap.points)
        if (gun.trackingPilot > 0 && gun.trackingGen === this.g.player.gen && gun.alive) n++
    }
    return n
  }

  private firingLine(p: Hardpoint, u: Craft) {
    const height = (u.p.y - p.p.y) * (p.ventral ? -1 : 1)
    if (height < -p.radius * 1.25) return false
    origin.copy(p.p)
    origin.y += (p.ventral ? -0.45 : 0.45) * p.radius
    return visible(origin, u, this.g.caps)
  }
}
