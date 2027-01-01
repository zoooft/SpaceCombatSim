import { Vector3 } from 'three'
import type { Battle } from '../src/game/battle'
import { type ShipClass, clamp } from '../src/game/data'
import type { Craft } from '../src/game/actors'
import { visible, lead, dotTarget } from '../src/game/aim'

/**
 * A test pilot limited to steering, throttle, buttons and launch. It does not
 * change the simulation clock, combatants, health, cooldowns, missions or save.
 * An obstructed hangar requires moving around the carrier to get line of sight.
 */
export class Pilot {
  private blocked = 0
  private lastTarget = -1
  private flank = 0
  private entrance = 0
  private side = 0
  private local = new Vector3()
  private aim = new Vector3()
  private dir = new Vector3()
  constructor(
    readonly kind: ShipClass,
    readonly bonus = false,
  ) {}
  fly(b: Battle) {
    if (b.inHangar && b.player.respawn <= 0) b.launch(b.roster.available(this.kind, 0) ? this.kind : 'bomber')
    if (!b.controlsEnabled) return
    const u = b.player,
      i = b.inputs
    if (this.bonus && !b.bonus) {
      const enemy = b.roster.teams[1]
      if (b.level <= 2) {
        const rival = enemy[b.level === 1 ? 1 : 0]
        if (rival.alive && (rival.ace || rival.kind === 'gunship')) this.intercept(b, rival)
        else {
          i.clear()
          i.power = -1
        }
        return
      }
      if (b.level === 3 && b.enemy.coreOpen) {
        this.trench(b)
        return
      }
    }
    const t =
      this.bonus && b.level === 4 && b.caps[2].active
        ? b.pickObjective(u.p, b.caps[2])
        : (b.objective ?? b.pickObjective(u.p))
    if (!t) return
    if (t.id !== this.lastTarget) {
      this.blocked = this.flank = 0
      this.lastTarget = t.id
    }
    const dist = u.p.distanceTo(t.p)
    if (!visible(u.p, t, b.caps) && t.cap.shield <= 0) this.blocked += 1 / 60
    else this.blocked = 0
    if (this.blocked > 1.5) this.flank = 4
    else this.flank = Math.max(0, this.flank - 1 / 60)
    const aim = this.aim.copy(t.p).addScaledVector(t.v, dist / u.spec.shot)
    if (this.flank > 0) {
      aim.copy(t.p).addScaledVector(t.v, 1.8)
      aim.y += 369
      if (t.system === 'hangar' || t.system === 'engine') {
        const dz = t.system === 'hangar' ? -420 : 420
        aim.x += t.cap.s * dz
        aim.z += t.cap.c * dz
        aim.y -= 219
      }
      if (aim.distanceTo(u.p) < 104) {
        this.flank = 0
        this.blocked = 0
      }
    }
    const dir = this.dir.subVectors(aim, u.p).normalize()
    let yaw = dir.dot(u.right)
    const pitch = dir.dot(u.up)
    const dot = dir.dot(u.dir)
    if (dot < 0 && Math.abs(yaw) + Math.abs(pitch) < 0.16) yaw = 0.44
    i.yaw = clamp(yaw * 5, -1, 1)
    i.pitch = clamp(pitch * 5, -1, 1)
    i.brake = dot < 0.4
    const speed = this.flank ? 1 : dist > 800 ? 0.95 : dist > 486 ? 0.65 : dist < 309 ? 0 : 0.3
    i.power = Math.abs(speed - u.throttle) < 0.015 ? 0 : Math.sign(speed - u.throttle)
    i.boost = dot > 0.9 && dist > 1420
    i.fire = dot > 0.997 && dist < 1800 && !this.flank
    if (i.fire && u.target !== t && b.tickCount % 15 === 0) i.select = 'reticle'
    i.secondary = dot > 0.994 && !this.flank && u.target === t && u.lock >= 1 && dist < 1480
    i.evade = b.flight.incoming > 0 && b.flight.eta < 0.68
    i.action =
      i.fire && (u.kind === 'bomber' ? dist < 689 : u.kind === 'gunship' ? u.shield < 218 : dist < 1120)
    i.pulse = u.kind === 'gunship' && i.fire && u.ammo < 4
  }

  private steer(b: Battle, speed: number) {
    const p = b.player,
      i = b.inputs
    const direction = this.dir.subVectors(this.aim, p.p).normalize()
    const dot = direction.dot(p.dir)
    i.yaw = clamp(direction.dot(p.right) * 4.9, -1, 1)
    i.pitch = clamp(direction.dot(p.up) * 4.9, -1, 1)
    if (dot < 0 && Math.abs(i.yaw) + Math.abs(i.pitch) < 0.12) i.yaw = 1
    i.brake = dot < 0.63
    i.power = Math.abs(p.throttle - speed) < 0.02 ? 0 : Math.sign(speed - p.throttle)
    i.evade = b.flight.incoming > 0 && b.flight.eta < 0.6
    return dot
  }
  private intercept(b: Battle, rival: Craft) {
    const p = b.player,
      i = b.inputs
    i.clear()
    if (p.target === rival) lead(p.p, rival, p.spec.shot, this.aim)
    else this.aim.copy(rival.p)
    const dist = p.p.distanceTo(rival.p)
    const dot = this.steer(b, dist < 390 ? 0.04 : 0.45)
    if (p.target !== rival && dotTarget(p.p, p.dir, rival.p) > 0.99961 && b.tickCount % 5 === 0)
      i.select = 'reticle'
    i.fire = dot > 0.996
    i.secondary = p.target === rival && p.lock === 1
    i.action = i.secondary && p.kind === 'strike'
    i.pulse = p.kind === 'gunship' && p.ammo < 4
  }
  private trench(b: Battle) {
    const p = b.player,
      c = b.enemy,
      i = b.inputs
    i.clear()
    const local = c.toLocal(p.p, this.local)
    if (!this.side) this.side = local.z > 0 ? 1 : -1
    const z = this.side * local.z
    // Come over the wall, line up with the axial gap, then descend onto
    // the illuminated lane. Nothing snaps the ship onto the waypoints.
    if (!this.entrance && z > 402 && Math.abs(local.x) < 43 && local.y > 108 && local.y < 239)
      this.entrance = 1
    if (this.entrance === 1 && z < 343 && local.y < 142) this.entrance = 2
    if (this.entrance === 2 && z < 0) this.entrance = 0
    if (!this.entrance) this.aim.set(0, 188, this.side * 490)
    else this.aim.set(0, 75, this.side * (this.entrance === 1 ? 281 : 28))
    c.toWorld(this.aim, this.aim)
    const dist = this.aim.distanceTo(p.p)
    const dot = this.steer(b, this.entrance ? 0.8 : dist > 218 ? 1 : 0.64)
    i.boost = dist > 522 && dot > 0.87
  }
}
