import { Vector3 } from 'three'
import type { Battle } from '../src/game/battle'
import { type ShipClass, clamp } from '../src/game/data'
import type { Craft } from '../src/game/actors'
import type { Hardpoint } from '../src/game/capital'
import { visible, lead, dotTarget } from '../src/game/aim'
import { gunRange, lockRange } from '../src/game/arsenal'

/**
 * This pilot may only steer, issue orders, operate the guns and change craft
 * at a live hangar. It never changes a target directly, or edits a health
 * value, cooldown, wave timer, inventory, position or campaign variable.
 */
export class Pilot {
  private escape = 0
  private nextSearch = 0
  private entrance = 0
  private side = 0
  private hunting = false
  private flak: Hardpoint | null = null
  private local = new Vector3()
  private aim = new Vector3()
  private dir = new Vector3()
  constructor(
    readonly kind: ShipClass,
    readonly bonus = false,
    readonly wingOnly = false,
  ) {}

  relaunch(b: Battle): ShipClass {
    return b.roster.available(this.kind, 0) ? this.kind : 'bomber'
  }
  fly(b: Battle) {
    if (b.inHangar && b.player.respawn <= 0) b.launch(this.relaunch(b))
    if (!b.controlsEnabled) return
    const p = b.player,
      i = b.inputs
    i.clear()
    if (p.ttl < 0.04) {
      this.escape = this.entrance = this.side = this.nextSearch = 0
      this.hunting = false
      this.flak = null
    }
    if (this.bonus && !b.bonus) {
      if (b.level <= 2) {
        const rival = b.roster.teams[1][b.level === 1 ? 1 : 0]
        if (rival.alive && (rival.ace || rival.kind === 'gunship')) {
          this.intercept(b, rival)
          return
        }
      }
      if (b.level === 3 && b.enemy.coreOpen) {
        this.trench(b)
        return
      }
    }
    const warden = this.bonus && b.level === 4 && b.caps[2].active
    // Light craft can win by keeping the attack wings alive and earning
    // allied salvos. Do not sit there trying to drill a hole in heavy plate.
    const light = (p.kind === 'interceptor' || this.wingOnly) && !warden
    if (p.kind === 'strike' && !warden && !light) {
      // As a multi-role fighter, answer an ace challenge before turning
      // back to the next mount. Keep intercepts within the combat area.
      const elite = b.level >= 2 && b.cover.strength > 0 && !b.enemy.coreOpen
      if ((b.flight.tailing || elite) && !this.hunting && b.time > this.nextSearch) {
        this.hunting = true
        this.nextSearch = b.time + (elite ? 19 : 9)
        i.select = elite ? 'priority' : 'threat'
      } else if (this.hunting && (b.time > this.nextSearch || p.target?.type !== 'craft')) {
        this.hunting = false
        this.nextSearch = b.time + (b.level >= 2 ? 8 : 14)
      }
    }
    if (light || this.hunting) {
      const t = p.target
      if (
        light &&
        b.time >= this.nextSearch &&
        (!t?.alive ||
          t.type !== 'craft' ||
          (!t.elite && b.cover.strength) ||
          p.p.distanceToSquared(t.p) > 1600 ** 2)
      ) {
        this.nextSearch = b.time + 2.51
        i.select = b.cover.strength ? 'priority' : 'threat'
      }
      if (t?.alive && t.type === 'craft') {
        this.intercept(b, t)
        return
      }
      if (light) {
        i.brake = true
        return
      }
    }
    const cap = warden ? b.caps[2] : b.enemy
    // A bomber can clear its lane instead of eating all three shots on
    // every pass. The pilot has the H key and visible turret warnings only.
    if (p.kind === 'bomber') {
      if (
        this.flak &&
        (!this.flak.vulnerable ||
          this.flak.p.distanceToSquared(p.p) > 1680 ** 2 ||
          !visible(p.p, this.flak, b.caps))
      )
        this.flak = null
      if (
        !this.flak &&
        b.ai.flakOnPilot &&
        !(p.target?.type === 'system' && p.lock > 0.45 && p.target.hp < 1400)
      ) {
        let nearest = 1500 ** 2
        for (const mount of cap.points) {
          if (mount.trackingPilot <= 0 || mount.trackingGen !== p.gen || !mount.vulnerable) continue
          const d = p.p.distanceToSquared(mount.p)
          if (d < nearest && visible(p.p, mount, b.caps)) {
            this.flak = mount
            nearest = d
          }
        }
        if (this.flak && p.target !== this.flak) i.select = 'objective'
      }
      if (this.flak) {
        this.assault(b, this.flak)
        return
      }
    }
    const selected = p.target?.type === 'system' && p.target.cap === cap ? p.target : null
    const t =
      selected?.vulnerable && !selected.sealed && (selected.required || selected.system === 'core')
        ? selected
        : b.pickObjective(p.p, cap)
    if (t) this.assault(b, t)
  }

  private assault(b: Battle, t: Hardpoint) {
    const p = b.player,
      i = b.inputs,
      f = b.flight
    const d = p.p.distanceTo(t.p)
    if (b.ai.order === 'auto' && p.target === t && p.ttl > 1) i.order = true
    // When the two carrier wings get through, commit four defenders.
    if (
      b.ai.order === 'focus' &&
      (b.atlas.shield < b.atlas.maxShield * (b.level === 2 ? 0.39 : 0.22) || b.atlas.live('shield') < 2)
    )
      i.order = true
    const shell = p.target === t && f.fieldAttack
    const blocked = !shell && !visible(p.p, t, b.caps)
    const flank = p.target === t && f.approach.active
    if (flank) this.aim.copy(f.approach.point)
    else if (blocked && (p.target !== t || !f.approach.active)) {
      this.aim.copy(t.p)
      if (p.target === t && f.obscured) this.aim.y += 235
    } else lead(p.p, t, p.spec.shot, this.aim)
    if (f.terrainETA < 1.44) this.escape = b.time + 1.6
    if (this.escape > b.time) {
      this.aim.copy(p.p).addScaledVector(p.right, 64)
      this.aim.y += 365
    }
    const turning = this.escape > b.time || flank
    const throttle = turning ? 0.91 : d > 980 ? 0.95 : d > 645 ? 0.59 : d > 319 ? 0.3 : 0.02
    const dot = this.steer(b, throttle)
    i.boost = dot > 0.89 && this.escape < b.time && (flank ? this.aim.distanceTo(p.p) > 970 : d > 1300)
    if (p.target !== t && dot > 0.997 && b.tickCount % 12 === 0) i.select = 'reticle'
    i.fire = !turning && !blocked && dot > 0.996 && (shell ? f.fieldRange : d) < gunRange(p.kind)
    const release =
      p.kind !== 'bomber' ||
      (f.bombs.hit.part === t && !f.bombs.hit.field) ||
      (shell && f.bombs.hit.field && f.bombs.hit.cap === t.cap)
    i.secondary = release && !turning && p.target === t && p.lock >= 1 && dot > 0.985 && d < lockRange(p.kind)
    i.action =
      p.kind === 'gunship'
        ? p.shield < p.maxShield * 0.79 || b.combat.support().critical > 0
        : i.fire && (p.kind === 'bomber' ? i.secondary && d < 823 : d < 1150 && p.lock === 1)
    i.pulse = p.kind === 'gunship' && i.fire && p.ammo < 4
    if (p.kind === 'gunship' && d < 1250 && !turning) i.roll = Math.sin(b.time * 0.51)
  }

  private steer(b: Battle, speed: number) {
    const p = b.player,
      i = b.inputs
    const direction = this.dir.subVectors(this.aim, p.p).normalize()
    const dot = direction.dot(p.dir)
    i.yaw = clamp(direction.dot(p.right) * 5.3, -1, 1)
    i.pitch = clamp(direction.dot(p.up) * 5.3, -1, 1)
    if (dot < 0 && Math.abs(i.yaw) + Math.abs(i.pitch) < 0.12) i.yaw = 1
    i.brake = dot < 0.53
    i.power = Math.abs(p.throttle - speed) < 0.019 ? 0 : Math.sign(speed - p.throttle)
    i.evade = (b.flight.incoming > 0 && b.flight.eta < 0.64) || b.encounter.pulseETA < 0.34
    return dot
  }
  private intercept(b: Battle, rival: Craft) {
    const p = b.player,
      i = b.inputs
    if (p.target === rival) lead(p.p, rival, p.spec.shot, this.aim)
    else this.aim.copy(rival.p)
    const dist = p.p.distanceTo(rival.p)
    if (b.flight.terrainETA < 1.04) this.escape = b.time + 1.42
    if (b.time < this.escape) {
      this.aim.copy(p.p).addScaledVector(p.right, 50)
      this.aim.y += 300
      this.steer(b, 0.8)
      return
    }
    const dot = this.steer(b, dist < 215 ? 0.19 : dist < 440 ? 0.53 : dist < 710 ? 0.81 : 1)
    if (!i.select && p.target !== rival && dotTarget(p.p, p.dir, rival.p) > 0.99952 && b.tickCount % 5 === 0)
      i.select = 'reticle'
    i.fire = dot > 0.996 && dist < gunRange(p.kind)
    i.boost = dist > 977 && dot > 0.9
    i.secondary = p.target === rival && p.lock === 1
    i.action =
      p.kind === 'gunship'
        ? p.shield < p.maxShield * 0.77
        : p.kind === 'interceptor'
          ? i.fire && dist < 690
          : i.secondary && p.kind === 'strike'
    i.pulse = p.kind === 'gunship' && p.ammo < 4
  }
  private trench(b: Battle) {
    const p = b.player,
      c = b.enemy,
      i = b.inputs
    const local = c.toLocal(p.p, this.local)
    if (!this.side) this.side = local.z > 0 ? 1 : -1
    const z = this.side * local.z
    if (!this.entrance && z > 694 && Math.abs(local.x) < 50 && local.y > 130 && local.y < 357)
      this.entrance = 1
    if (this.entrance === 1 && z < 615 && local.y < 212) this.entrance = 2
    if (this.entrance === 2 && z < 0) this.entrance = 0
    if (!this.entrance) this.aim.set(0, 275, this.side * 791)
    else this.aim.set(0, 110, this.side * (this.entrance === 1 ? 523 : 32))
    c.toWorld(this.aim, this.aim)
    const dist = this.aim.distanceTo(p.p)
    const dot = this.steer(b, this.entrance ? 0.81 : dist > 265 ? 1 : 0.64)
    i.boost = dist > 653 && dot > 0.87
  }
}
