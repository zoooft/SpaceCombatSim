import { Vector3 } from 'three'
import { Craft, Projectile, droneOffset, type Target, type Weapon } from './actors'
import type { Battle } from './battle'
import type { Capital, Hardpoint } from './capital'
import { bomberMount, gunshipMounts, clamp, type ShipClass } from './data'
import { capitalHit, craftHit, gunLife } from './arsenal'
import { dotTarget, lead, sphereCast, steer, visible } from './aim'

const aim = new Vector3(),
  direction = new Vector3(),
  barrel = new Vector3(),
  offset = new Vector3()
const point = new Vector3(),
  newDir = new Vector3(),
  delta = new Vector3(),
  impact = new Vector3()
const axis = new Vector3(),
  end = new Vector3()
const extra = new Vector3(),
  emitter = new Vector3()
const ports: Record<ShipClass, [number, number, number]> = {
  strike: [3.92, -0.11, -6.47],
  interceptor: [3.58, 0.22, -7.05],
  bomber: [1.78, -0.06, -9.5],
  gunship: [4.47, -0.87, -14.52],
}
export const pulseRadius = 530
export const supportRecharge = 14
export const overchargeRecharge = 21

/** Direct and splash damage live here, not in the renderer. All flight, turret,
 * defensive and homing shots share the same bounded ordnance pool. */
export class Combat {
  interceptions = 0
  readonly guns = Array.from({ length: 4 }, () => ({
    gen: -1,
    time: -10,
    yaw: 0,
    tip: new Vector3(),
  }))
  private portShot = 0
  private readonly recipients = { radius: 0, wing: 0, hurt: 0, critical: 0, carrier: false }
  private droneClock = 0
  private droneGuns = 0
  private droneShield = 0
  private allyClock = 0
  private interceptClock = 0
  private lastLockHint = -10
  private lanceReady = 0
  constructor(private g: Battle) {}
  get radius() {
    return this.g.has('link') ? 850 : pulseRadius
  }

  /** The pulse also restores its operator. Report teammates separately so
   * the pilot can judge whether to spend a cooldown or close the distance. */
  support() {
    const g = this.g,
      p = g.player,
      r = this.recipients
    const radius = (r.radius = this.radius)
    r.wing = r.hurt = r.critical = 0
    for (const ally of g.roster.teams[0]) {
      if (ally === p || !ally.alive || ally.p.distanceToSquared(p.p) > radius * radius) continue
      r.wing++
      if (ally.hp < ally.maxHp || ally.shield < ally.maxShield) r.hurt++
      if (ally.ratio < 0.38) r.critical++
    }
    r.carrier = g.atlas.active && g.atlas.hull < g.atlas.maxHull && g.atlas.surface(p.p) <= radius
    return r
  }

  // Assistance only trims a small angular miss around the actual lead pip.
  // The pilot still has to put the reticle at the intercept point.
  private solution(u: Craft, out: Vector3) {
    const g = this.g
    let score = 0.999,
      picked: Target | null = null
    const target = u.target
    if (target?.alive) {
      const p = lead(u.p, target, u.spec.shot, aim)
      const dot = dotTarget(u.p, u.dir, p)
      const r = target.radius / Math.max(12, p.distanceTo(u.p))
      const tolerance = (g.settings.aimAssist ? 0.051 : 0.003) + Math.min(0.19, r * 0.81)
      if (dot > Math.cos(tolerance) && !g.flight.obscured) {
        score = dot
        picked = target
        out.copy(p)
      }
    }
    if (!picked && g.settings.aimAssist) {
      for (const t of g.roster.teams[1]) {
        if (!t.alive || dotTarget(u.p, u.dir, t.p) < 0.93) continue
        const p = lead(u.p, t, u.spec.shot, aim)
        const dot = dotTarget(u.p, u.dir, p)
        if (dot > score) {
          score = dot
          picked = t
          out.copy(p)
        }
      }
      for (const cap of g.caps) {
        if (!cap.team || !cap.active || cap.warded) continue
        for (const t of cap.points) {
          if (!t.vulnerable) continue
          const dot = dotTarget(u.p, u.dir, t.p)
          if (dot > score) {
            score = dot
            picked = t
            lead(u.p, t, u.spec.shot, out)
          }
        }
      }
    }
    if (!picked) out.copy(u.p).addScaledVector(u.dir, clamp(target?.p.distanceTo(u.p) ?? 580, 30, 1200))
    return picked
  }

  cannon(u: Craft) {
    const g = this.g
    const t = this.solution(u, point)
    const spec = u.spec
    const boost = (u.overdrive > 0 ? 1.7 : 1) * (g.flight.skim ? 2 : 1)
    u.fireCd = spec.interval / boost + Math.max(-0.014, u.fireCd)
    u.shootIndex++
    u.heat += (0.026 * spec.interval) / 0.116 / boost
    if (u.heat >= 1) {
      u.overheat = 1.28
      u.heat = 0.64
      g.events.notice('Cooling cannons', 'danger')
    }
    const count = u.kind === 'interceptor' ? 1 : 2
    const lance = g.has('rail') && u.shootIndex % 8 === 0 && this.lanceReady <= g.time
    if (lance) this.lanceReady = g.time + 3.6
    const [x, y, z] = ports[u.kind]
    for (let i = 0; i < count; i++) {
      const s = count === 1 ? (u.shootIndex % 2 ? 1 : -1) : i ? 1 : -1
      offset.set(s * x, y - (u.kind === 'gunship' && u.shootIndex % 2 ? 0.82 : 0), z)
      offset.applyAxisAngle(axis.set(0, 0, 1), u.bank + u.roll)
      barrel.copy(offset).applyQuaternion(u.q).add(u.p)
      direction.subVectors(point, barrel).normalize()
      const rail = lance && i === 0
      const dmg = rail ? 410 : spec.damage / count
      const q = g.ordnance.allocate(
        u,
        0,
        rail ? 'lance' : 'laser',
        barrel,
        direction,
        spec.shot,
        dmg,
        gunLife(u.kind),
        t,
      )
      if (q) q.size = rail ? 3.6 : u.kind === 'gunship' ? 2.1 : u.kind === 'bomber' ? 1.79 : 1.16
      g.events.fx('trail', barrel, rail ? 4 : 1.54, 0)
    }
    if (g.has('escort') && this.allyClock <= 0) {
      for (let i = 1; i <= 2; i++) {
        const wing = g.units[i]
        if (!wing.alive || wing.p.distanceToSquared(u.p) > 550 * 550) continue
        direction.subVectors(point, wing.p).normalize()
        g.ordnance.allocate(wing, 0, 'laser', wing.p, direction, spec.shot, 8, gunLife(u.kind), t)
        wing.fired = true
      }
      this.allyClock = 0.179
    }
    u.fired = true
    g.events.cue(lance ? 'ion' : u.kind)
  }
  aiCannon(u: Craft, t: Target, dir: Vector3) {
    const g = this.g
    const factor = u.elite ? 1.73 : u.ace ? 1.22 : 1
    const amount = (t.type === 'system' ? (u.team ? 0.46 : 0.74) : t.player ? 0.54 : 0.78) * factor
    const damage = u.spec.damage * amount
    barrel
      .copy(u.p)
      .addScaledVector(u.right, u.shootIndex % 2 ? u.radius * 0.45 : -u.radius * 0.45)
      .addScaledVector(u.dir, u.radius * 0.72)
    const q = g.ordnance.allocate(u, u.team, 'laser', barrel, dir, u.spec.shot, damage, gunLife(u.kind), t)
    if (q) q.size = u.kind === 'gunship' ? 2.42 : 1.4
    u.fired = true
    u.shootIndex++
    u.fireCd = (u.spec.interval * 1.32 + 0.041) * (u.overdrive > 0 ? 0.58 : 1)
    if (barrel.distanceToSquared(g.player.p) < 195 ** 2 && g.rng() < 0.33) g.events.cue(u.kind, barrel)
  }
  secondary(u: Craft, aiTarget?: Target, extraVolley = false) {
    const g = this.g
    const guided = !!aiTarget || (u.lock >= 1 && !g.flight.obscured)
    const t = aiTarget || u.target
    const mode: Weapon =
      u.kind === 'interceptor'
        ? 'ion'
        : u.kind === 'bomber'
          ? 'torpedo'
          : u.kind === 'gunship'
            ? 'barrage'
            : 'missile'
    const ion = mode === 'ion',
      torpedo = mode === 'torpedo',
      barrage = mode === 'barrage'
    const onPilot = t?.type === 'craft' && t.player
    const speed = u.player
      ? ion
        ? 886
        : torpedo
          ? 445
          : barrage
            ? 582
            : 612
      : onPilot
        ? 392 + 11 * g.level
        : torpedo
          ? 349
          : 444
    const damage = u.player
      ? ion
        ? 17
        : torpedo
          ? 347
          : barrage
            ? 68
            : 91
      : onPilot
        ? 96 + 7 * g.level
        : t?.type === 'system'
          ? u.team
            ? 170
            : 268
          : u.elite
            ? 107
            : 69
    const baseCount = u.player ? (ion ? 4 : extraVolley ? 4 : barrage ? 2 : 1) : 1
    const count = baseCount + Number(u.player && guided && g.has('swarm')) * 2
    const extraPower = extraVolley ? 0.57 : 1
    for (let i = 0; i < count; i++) {
      const s = i % 2 ? 1 : -1
      barrel
        .copy(u.p)
        .addScaledVector(u.right, s * u.radius * 0.63)
        .addScaledVector(u.up, -u.radius * 0.125)
      if (guided && t) {
        lead(barrel, t, speed, aim)
        direction.subVectors(aim, barrel).normalize()
      } else direction.copy(u.dir)
      if (count > 1) {
        direction
          .addScaledVector(u.right, s * (0.046 + 0.054 * i))
          .addScaledVector(u.up, 0.149 * Math.sin(i * 3.85))
          .normalize()
      }
      const warhead = i >= baseCount ? 0.31 : 1
      const q = g.ordnance.allocate(
        u,
        u.team,
        mode,
        barrel,
        direction,
        speed,
        damage * warhead * extraPower,
        onPilot ? 5.5 : ion ? 1.68 : 5.85,
        guided ? t : null,
      )
      if (!q) continue
      q.tracking = guided
      q.guidance = guided
        ? u.player
          ? torpedo
            ? t?.type === 'craft'
              ? 0.63
              : 2.29
            : ion
              ? 4.25
              : barrage && t?.type === 'craft'
                ? 1.31
                : 3.17
          : onPilot
            ? 2.72 + 0.12 * g.level
            : u.elite
              ? 3.15
              : 2.06
        : 0
      q.splash = onPilot ? 42 : ion ? 14 : torpedo ? 76 : barrage ? 38 : 28
      q.size = ion ? 2 : torpedo ? 3.4 : 2.32
    }
    if (u.player) {
      if (!guided && this.g.time - this.lastLockHint > 7) {
        this.lastLockHint = this.g.time
        g.events.notice('Unguided shot  ·  Hold target in sight')
      }
      g.events.cue(ion ? 'ion' : 'missile')
      if (!extraVolley) u.ammo--
      u.secondaryCd = torpedo ? 1.53 : barrage ? 0.71 : 0.76
    } else u.secondaryCd = (u.elite ? 4.2 : 6) + g.rng() * 4
    u.fired = true
  }
  special(u: Craft, pulse: boolean) {
    const g = this.g
    if (u.kind === 'gunship' && pulse) {
      if (u.pulseCd > 0) return
      const radius = u.player ? this.radius : 440
      let boosted = 0
      for (const friend of g.roster.teams[u.team]) {
        if (!friend.alive || friend.p.distanceToSquared(u.p) > radius * radius) continue
        friend.overdrive = Math.max(friend.overdrive, 8)
        friend.ammo = friend.spec.payload
        friend.heat = friend.overheat = friend.secondaryCd = 0
        friend.reload = 0
        boosted++
        if (friend !== u) g.events.fx('chain', u.p, 1.6, u.team, friend.p)
      }
      u.pulseCd = overchargeRecharge
      g.events.fx('fleet', u.p, radius, u.team)
      if (u.player) {
        g.events.cue('fleet')
        g.events.notice('Overcharged  ·  ' + boosted + (boosted === 1 ? ' ship' : ' ships'), 'reward')
      }
      return
    }
    if (u.specialCd > 0) return
    if (u.kind === 'gunship') {
      const extra = g.has('link') && u.player
      const radius = u.player ? this.radius : 440
      const healed = this.repair(u, radius, extra ? 164 : 82, extra ? 148 : 106, true)
      g.events.fx('repair', u.p, radius, u.team)
      if (u.player) {
        g.events.cue('repair')
        if (healed === 0) g.events.notice('Shield field deployed')
        else g.events.notice('Repair pulse  ·  ' + healed + ' restored', 'reward')
      }
      u.specialCd = supportRecharge
      u.fieldCd = 5.5
    } else if (u.kind === 'interceptor') {
      u.specialCd = 13
      u.overdrive = 5
      u.boost = 1
      u.heat = u.overheat = u.evadeCd = 0
      g.events.fx('fleet', u.p, 115, 0)
      g.events.cue('fleet')
      g.events.notice('Afterburn surge', 'reward')
    } else if (u.kind === 'bomber') {
      for (let i = -5; i <= 5; i++) {
        const t = u.target?.type === 'system' && u.lock >= 1 ? u.target : null
        if (t) direction.subVectors(t.p, u.p).normalize()
        else direction.copy(u.dir)
        direction
          .addScaledVector(u.right, i * 0.044)
          .addScaledVector(u.up, -0.07 + 0.105 * Math.sin(i * 17))
          .normalize()
        barrel.copy(u.p).addScaledVector(u.up, -2.16)
        const q = g.ordnance.allocate(
          u,
          u.team,
          'cluster',
          barrel,
          direction,
          300 + g.rng() * 42,
          64,
          2.53,
          t,
        )
        if (q) {
          q.splash = 86
          q.size = 2.47
          if (t) {
            q.tracking = true
            q.guidance = 0.38
          }
        }
      }
      u.specialCd = 13.5
      g.events.cue('missile')
      g.events.notice('Cluster spread  ·  800 m range')
    } else {
      this.secondary(u, undefined, true)
      u.specialCd = 11
    }
  }
  private drone(u: Craft, index: number) {
    return droneOffset(emitter, u, index)
      .applyAxisAngle(axis.set(0, 0, 1), u.bank + u.roll)
      .applyQuaternion(u.q)
      .add(u.p)
  }
  repair(u: Craft, radius: number, hull: number, shield: number, affectCarrier: boolean, drone = false) {
    const g = this.g
    let restored = 0
    const team = g.roster.teams[u.team]
    for (const ship of team) {
      if (!ship.alive || ship.p.distanceToSquared(u.p) > radius * radius) continue
      const hp = ship.hp,
        sp = ship.shield
      ship.hp = Math.min(ship.maxHp, ship.hp + hull)
      ship.shield = Math.min(ship.maxShield, ship.shield + shield)
      if (ship.hp === hp && sp === ship.shield) continue
      restored++
      if (ship !== u) {
        g.events.fx('chain', drone ? this.drone(u, ship.id & 1) : u.p, 2.3, u.team, ship.p)
        if (u.player && hp / ship.maxHp < 0.38 && ship.coverSaves === 0) {
          g.record.saves++
          ship.coverSaves++
          if (!drone) g.cover.save()
          g.grant(1, 'Wingmate saved')
        }
      }
    }
    if (affectCarrier) {
      for (let index = 0; index < g.caps.length; index++) {
        const c = g.caps[index]
        if (c.team !== u.team || !c.active || c.surface(u.p) > radius || c.hull >= c.maxHull) continue
        const wasCritical = c.integrity < 0.5
        c.hull = Math.min(c.maxHull, c.hull + hull * 3.4)
        restored++
        if (u.player && c === g.atlas && wasCritical && u.coverSaves < 1) {
          u.coverSaves++
          g.record.saves++
          g.cover.save()
          g.grant(1, 'Carrier stabilized')
        }
        g.events.fx('chain', u.p, 3.7, u.team, c.bay)
      }
    }
    return restored
  }
  shakeMissiles() {
    const g = this.g,
      p = g.player
    for (const q of g.ordnance.active) {
      if (q.team === 0 || q.target !== p || !q.tracking || q.targetGen !== p.gen) continue
      g.recorder.shaken++
      if (
        g.has('reflect') &&
        q.p.distanceToSquared(p.p) < 240 ** 2 &&
        q.owner?.alive &&
        (q.owner.type === 'system' || q.owner.gen === q.ownerGen)
      ) {
        q.team = 0
        q.target = q.owner
        q.targetGen = q.owner.type === 'craft' ? q.owner.gen : 0
        q.owner = p
        q.ownerGen = p.gen
        q.player = true
        q.v.subVectors(q.target.p, q.p).normalize().multiplyScalar(581)
        q.speed = 581
        q.damage *= 3
        q.guidance = 4
        q.life = 4
        g.recorder.reflected++
        g.events.notice('Missile returned', 'reward')
      } else {
        q.target = null
        q.tracking = false
        q.guidance = 0
        q.life = Math.min(0.35, q.life)
      }
    }
  }
  /** Friendly point defense scans only ordnance headed toward its own side. */
  screen(u: Craft, range: number, drone = false) {
    const g = this.g
    let nearest: Projectile | null = null
    let dist = range * range
    for (const q of g.ordnance.active) {
      if (
        q.team === u.team ||
        q.life <= 0 ||
        !q.tracking ||
        !q.target?.alive ||
        (q.target.type === 'craft' && q.targetGen !== q.target.gen)
      )
        continue
      const d = q.p.distanceToSquared(u.p)
      if (d >= dist) continue
      dist = d
      nearest = q
    }
    if (!nearest) return false
    nearest.life = 0
    nearest.tracking = false
    g.events.fx('chain', drone ? this.drone(u, this.interceptions & 1) : u.p, 1.84, u.team, nearest.p)
    g.events.fx('flak', nearest.p, 10, u.team)
    if (u.player) {
      this.interceptions++
      g.events.cue('plink')
      const t = nearest.target
      if (t && (t.type === 'system' || (t !== u && t.hp < t.maxHp * 0.64)) && this.interceptClock <= 0) {
        this.interceptClock = 10
        g.record.saves++
        g.grant(1, 'Missile screened')
      }
    }
    return true
  }
  /** Articulate the nearest side of the pilot's upper battery. The passed
   * lead point is in world space. Work in local hull space for the traverse,
   * then transform the actual barrel back through pilot bank and roll. */
  private gunPort(u: Craft, to: Vector3, tail: boolean) {
    const chassis = u.bank + u.roll
    const dx =
      extra.subVectors(to, u.p).dot(u.right) * Math.cos(chassis) + extra.dot(u.up) * Math.sin(chassis)
    const dz = -extra.dot(u.dir)
    const port = dx < 0,
      aft = dz > 0
    const i = tail ? 0 : (port ? 2 : 0) + (aft ? 1 : 0)
    const [abs, y, z, r, back] = tail ? bomberMount : gunshipMounts[aft ? 1 : 0]
    const x = port ? -abs : abs
    const facing = back ? -1 : 1
    const gun = this.guns[i]
    const yaw = Math.atan2((dx - x) * facing, (z - dz) * facing)
    gun.time = this.g.time
    gun.gen = u.gen
    gun.yaw = yaw
    const side = (++this.portShot % 2 ? 1 : -1) * 0.44 * r
    gun.tip.set(
      x + side * Math.cos(yaw) + facing * r * 2.31 * Math.sin(yaw),
      y + 0.58 * r,
      z + side * Math.sin(yaw) - facing * r * 2.31 * Math.cos(yaw),
    )
    barrel
      .copy(gun.tip)
      .applyAxisAngle(axis.set(0, 0, 1), chassis)
      .applyQuaternion(u.q)
      .add(u.p)
  }
  private turret(u: Craft, range: number, rear: boolean, drone = false) {
    const g = this.g
    let target: Craft | null = null
    let distance = range * range
    for (const e of g.roster.teams[1 - u.team]) {
      if (!e.alive || (e.player && u.target !== e)) continue
      const d = e.p.distanceToSquared(u.p)
      if (d >= distance || (rear && dotTarget(u.p, u.dir, e.p) > -0.13)) continue
      if (!visible(u.p, e, g.caps)) continue
      target = e
      distance = d
    }
    if (!target) return false
    lead(u.p, target, 1080, point)
    if (drone) barrel.copy(this.drone(u, target.id & 1))
    else if (u.player) this.gunPort(u, point, rear)
    else
      barrel
        .copy(u.p)
        .addScaledVector(u.up, u.radius * 0.3)
        .addScaledVector(u.dir, rear ? -5 : 0)
    // Even a 10 m off-center gun needs its own lead against a crossing ace.
    lead(barrel, target, 1080, point)
    direction.subVectors(point, barrel).normalize()
    const q = g.ordnance.allocate(
      u,
      u.team,
      'turret',
      barrel,
      direction,
      1080,
      drone ? 9 : u.player ? (rear ? 9 : 14) : rear ? 6 : 10,
      0.64,
      target,
    )
    if (q) q.size = 1.42
    if (u.player) g.events.cue('turret', u.p)
    return true
  }
  automated(u: Craft) {
    const gun = u.kind === 'gunship',
      drones = u.player && this.g.has('drones')
    if (drones) {
      if (this.droneShield <= 0) this.droneShield = this.screen(u, 169, true) ? 7.6 : 0.16
      if (this.droneGuns <= 0) this.droneGuns = this.turret(u, 313, false, true) ? 0.4 : 0.16
      if (this.droneClock <= 0) {
        this.repair(u, 263, 5, 7, false, true)
        this.droneClock = 1.69
      }
    }
    if (gun) {
      if (u.screenCd <= 0) u.screenCd = this.screen(u, 317) ? 2.82 : 0.12
      if (u.turretCd <= 0) u.turretCd = this.turret(u, 556, false) ? 0.2 : 0.16
      if (!u.player && gun) {
        if (u.specialCd <= 0 && u.ttl > 12) this.special(u, false)
        if (u.pulseCd <= 0 && u.ttl > 18) this.special(u, true)
      }
      if (u.fieldCd > 0 && u.fieldPulse <= 0) {
        this.repair(u, u.player ? this.radius : 440, 9, 12, false)
        u.fieldPulse = 0.91
      }
    } else if (u.kind === 'bomber' && u.turretCd <= 0) {
      u.turretCd = this.turret(u, 448, true) ? 0.29 : 0.2
    }
  }

  private impactCapital(q: Projectile, c: Capital, t: Hardpoint | null) {
    const g = this.g
    if (c.team === q.team && !q.friendlyFire) {
      g.events.fx('spark', impact, 3, q.team)
      return
    }
    const generatorHit =
      q.target?.type === 'system' && q.target.cap === c && q.target.system === 'shield' && q.target.alive
    if (c.shield > 0 && generatorHit) t = q.target as Hardpoint
    const dmg = capitalHit(q, c, t)
    const wasUp = c.shield > 0
    g.damageCapital(c, t, dmg, q.owner, q.mode, impact)
    if (q.splash > 22 && !wasUp && q.mode !== 'flak') {
      for (const other of c.points) {
        if (other === t || !other.vulnerable) continue
        const d = Math.max(0, impact.distanceTo(other.p) - other.radius)
        if (d >= q.splash) continue
        g.damageCapital(
          c,
          other,
          capitalHit(q, c, other) * (1 - d / q.splash) * 0.45,
          q.owner,
          q.mode,
          impact,
        )
      }
    }
  }

  private explode(q: Projectile, hit: Craft | null) {
    const g = this.g
    if (q.splash <= 0) return
    const flak = q.mode === 'flak'
    g.events.fx(flak ? 'flak' : 'blast', impact, q.splash * (flak ? 0.68 : 0.49), q.team)
    if (impact.distanceToSquared(g.player.p) < 490 ** 2 || (q.player && q.mode === 'torpedo'))
      g.events.cue(flak ? 'plink' : 'explosion', impact)
    for (const u of g.roster.teams[1 - q.team]) {
      if (u === hit || !u.alive) continue
      const d = impact.distanceTo(u.p)
      if (d > q.splash) continue
      g.hurtUnit(u, craftHit(q) * (1 - d / q.splash) * (flak ? 0.88 : 0.39), q.owner, impact, q.mode)
    }
  }
  private trace(q: Projectile, dt: number) {
    const g = this.g
    const t = q.target
    if (q.tracking && t?.alive && (t.type === 'system' || t.gen === q.targetGen) && q.age > 0.086) {
      const travel = Math.min(0.46, q.p.distanceTo(t.p) / q.speed)
      newDir
        .copy(t.p)
        .addScaledVector(t.v, travel * 0.79)
        .sub(q.p)
        .normalize()
      direction.copy(q.v).normalize()
      steer(direction, newDir, q.guidance * dt)
      q.v.copy(direction).multiplyScalar(q.speed)
    } else if (!t?.alive || (t.type === 'craft' && t.gen !== q.targetGen)) q.tracking = false
    delta.copy(q.v).multiplyScalar(dt)
    q.prev.copy(q.p)
    const padding = q.player ? 1.66 : q.mode === 'flak' ? 6.7 : q.tracking ? 5.5 : 0.98
    let first = 2
    let victim: Craft | null = null,
      cap: Capital | null = null,
      pt: Hardpoint | null = null
    const opponents = g.roster.teams[1 - q.team]
    for (let slot = 0; slot < opponents.length; slot++) {
      const u = opponents[slot]
      if (!u.alive || u.invuln > 0 || u.evadeTime > 0.08) continue
      const d = u.p.distanceToSquared(q.p)
      if (d > 2350) continue
      // Relative swept collision uses the target's position at tick start.
      extra.copy(u.p).addScaledVector(u.v, -dt)
      axis.copy(delta).addScaledVector(u.v, -dt)
      const f = sphereCast(q.p, axis, extra, u.radius + padding)
      if (f < first) {
        victim = u
        first = f
      }
    }
    for (let index = 0; index < g.caps.length; index++) {
      const c = g.caps[index]
      if (!c.active || q.p.distanceToSquared(c.p) > (c.bound + 28) ** 2) continue
      const own = q.team === c.team && !q.friendlyFire
      if (own && q.owner?.type === 'system' && q.owner.cap === c) continue
      const shield = !own && c.shield > 0 && q.mode !== 'lance'
      if (shield) {
        const f = c.shieldCast(q.p, delta)
        if (f < first) {
          cap = c
          pt = null
          victim = null
          first = f
        }
      }
      if (!own) {
        for (let point = 0; point < c.points.length; point++) {
          const module = c.points[point]
          if (!module.alive) continue
          const f = sphereCast(q.p, delta, module.p, module.radius + q.size)
          if (f < first) {
            cap = c
            pt = module
            victim = null
            first = f
          }
        }
      }
      const f = c.cast(q.p, delta)
      if (f < first) {
        first = f
        cap = c
        pt = null
        victim = null
        // Contact with the edge of a pedestal counts as a module hit.
        if (!own) {
          end.copy(q.p).addScaledVector(delta, f)
          for (const p of c.points)
            if (p.alive && p.p.distanceToSquared(end) < (p.radius * 1.13) ** 2) {
              pt = p
              break
            }
        }
      }
    }
    if (first <= 1) {
      impact.copy(q.p).addScaledVector(delta, first)
      if (victim) g.hurtUnit(victim, craftHit(q), q.owner, impact, q.mode)
      else if (cap) this.impactCapital(q, cap, pt)
      this.explode(q, victim)
      return false
    }
    q.p.add(delta)
    q.life -= dt
    q.age += dt
    if (q.life <= 0) {
      if (q.splash > 0) {
        impact.copy(q.p)
        this.explode(q, null)
      }
      return false
    }
    return true
  }
  tick(dt: number) {
    this.droneClock -= dt
    this.droneShield -= dt
    this.droneGuns -= dt
    this.allyClock -= dt
    this.interceptClock -= dt
    const ord = this.g.ordnance
    for (let i = ord.active.length - 1; i >= 0; i--) {
      const q = ord.active[i]
      if (q.life <= 0 || !this.trace(q, dt)) ord.release(i)
    }
    this.g.flight.warn(dt)
  }
}
