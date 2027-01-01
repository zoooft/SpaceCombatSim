import { Euler, Quaternion, Vector3 } from 'three'
import { FORWARD, RIGHT, UP, type Craft, type Target } from './actors'
import { dotTarget, flightTime, visible } from './aim'
import { Approach } from './approach'
import type { Battle } from './battle'
import { clamp, smooth, PERIMETER, DOCK_RADIUS, BRACE_COOLDOWN, BRACE_DURATION } from './data'
import { lockRange } from './arsenal'

const stepRotation = new Quaternion()
const angle = new Euler()
const temp = new Vector3(),
  guide = new Vector3()

export const evadeCooldown = 5.8
export const recallTime = 1.8

export class Flight {
  readonly approach = new Approach()
  private yawVelocity = 0
  private pitchVelocity = 0
  private rollVelocity = 0
  private lastSelect = 0
  private selectionAxis = new Vector3()
  private lastMethod = ''
  private previousBrake = false
  private retryBoost = false
  private driftRecharge = 0
  terrainETA = Infinity
  attacker: Craft | null = null
  lastArmorHint = -10
  skim = false
  obscured = false
  outOfBounds = false
  nearBay = false
  recall = 0
  focus = 0
  readonly threatPos = new Vector3()
  incoming = 0
  tailing = 0
  warning = 0
  eta = Infinity
  skid = 0
  private tone = 0
  private locked = false
  constructor(private game: Battle) {}
  reset() {
    this.yawVelocity = this.pitchVelocity = this.rollVelocity = 0
    this.lastSelect = this.recall = this.warning = this.tone = this.focus = this.skid = this.driftRecharge = 0
    this.skim = this.previousBrake = this.outOfBounds = this.nearBay = this.retryBoost = false
    this.incoming = this.tailing = 0
    this.terrainETA = this.eta = Infinity
    this.attacker = null
    this.target(this.game.objective)
  }
  clearLock() {
    this.approach.reset()
    const p = this.game.player
    p.target = null
    p.lock = 0
    p.targetGen = -1
    this.obscured = false
    this.locked = false
    this.lastMethod = ''
  }
  target(t: Target | null) {
    const p = this.game.player
    if (t === p.target && p.targetGen === (t?.type === 'craft' ? t.gen : 0)) return
    this.clearLock()
    p.target = t
    p.targetGen = t?.type === 'craft' ? t.gen : 0
    if (t) this.game.events.cue('lock')
  }
  /** A downed fighter cannot carry its lock through the replacement's
   * launch. Assisted pilots get a fresh, empty lock on a visible contact
   * ahead, or guidance back to the mission when the attack lane clears. */
  lostContact() {
    const g = this.game,
      p = g.player
    this.clearLock()
    if (!g.settings.aimAssist || !g.controlsEnabled) return
    let next: Craft | null = null,
      best = Infinity
    for (const other of g.roster.teams[1]) {
      if (!other.alive) continue
      const d = p.p.distanceToSquared(other.p)
      if (d > 1400 ** 2) continue
      const dot = dotTarget(p.p, p.dir, other.p)
      if (dot < 0.81) continue
      const score = (1 - dot) * 7 + d / 1400 ** 2
      if (score >= best || !visible(p.p, other, g.caps)) continue
      best = score
      next = other
    }
    this.target(next ?? g.objective)
  }
  select(mode: string) {
    const g = this.game,
      p = g.player
    // Sweep the reticle to a different part of the sky to start a new
    // selection. Repeated taps on a steady bearing still cycle the list.
    const moved = mode === 'reticle' && p.dir.dot(this.selectionAxis) < 0.992
    const old = !moved && this.lastMethod === mode && g.time - this.lastSelect < 2.4 ? p.target : null
    let best = Infinity,
      first = Infinity,
      after = Infinity,
      value = Infinity
    let choice: Target | null = null,
      firstTarget: Target | null = null
    // Repeated presses walk an ordered list, not just a nearest-pair toggle.
    const rate = (t: Target) => {
      const dist = p.p.distanceTo(t.p)
      const dot = dotTarget(p.p, p.dir, t.p)
      const angle = Math.acos(clamp(dot, -1, 1))
      const size = Math.asin(clamp(t.radius / Math.max(t.radius, dist)))
      if (mode === 'reticle') return Math.max(0, angle - size) + dist * 0.000011
      if (mode === 'priority' && t.type === 'craft') {
        const raid = t.kind === 'bomber' && t.target?.type === 'system' && t.target.cap === g.atlas
        const rank = t.elite ? 0 : raid ? 1 : t.ace || t.kind === 'gunship' ? 2 : 3
        return rank * 24000 + dist * (1.04 - dot * 0.12)
      }
      if (mode === 'threat')
        return (
          dist *
          (t === this.attacker ? 0.08 : t.type === 'craft' && t.target === p ? 0.53 : 1) *
          (1.04 - dot * 0.12)
        )
      const priority =
        t.type === 'system' && t.system === 'bridge' && g.encounter.charging
          ? 0.4
          : t.type === 'system' && t.required
            ? 0.68
            : 1
      return dist * priority * (1.12 - dot * 0.26)
    }
    if (old) value = rate(old)
    const consider = (t: Target) => {
      const score = rate(t)
      if (score < first) {
        first = score
        firstTarget = t
      }
      if (old) {
        if ((score > value || (score === value && t.id > old.id)) && score < after) {
          choice = t
          after = score
        }
      } else if (score < best) {
        choice = t
        best = score
      }
    }
    if (mode !== 'objective') for (const u of g.roster.teams[1]) if (u.alive) consider(u)
    if (mode !== 'threat' && mode !== 'priority')
      for (const cap of g.caps) {
        if (!cap.team || !cap.active || cap.warded) continue
        for (const point of cap.points) if (point.vulnerable) consider(point)
      }
    this.target(choice || firstTarget || g.objective)
    this.lastMethod = mode
    this.lastSelect = g.time
    this.selectionAxis.copy(p.dir)
  }
  private lock(dt: number) {
    const g = this.game,
      p = g.player
    if (g.inputs.select) this.select(g.inputs.select)
    const t = p.target
    if (t?.type === 'craft' && (!t.alive || p.targetGen !== t.gen)) {
      this.lostContact()
      return
    }
    if (!t || !t.alive || (t.type === 'system' && !t.vulnerable)) {
      this.clearLock()
      return
    }
    const dist = t.p.distanceTo(p.p)
    const dot = dotTarget(p.p, p.dir, t.p)
    p.focusAngle = dot
    const route = t.type === 'system' && g.settings.hints && !this.outOfBounds
    const blocked = (dot > 0.6 || this.approach.active) && !visible(p.p, t, g.caps)
    this.obscured = dot > 0.6 && blocked
    if (route) this.approach.update(p, t, g.caps, blocked, dt)
    else this.approach.reset()
    const cone = t.type === 'system' ? 0.895 : 0.927
    const range = lockRange(p.kind)
    const on = dot > cone && dist < range && !this.obscured
    p.lock = clamp(p.lock + (on ? dt / p.spec.lockTime : -dt * 2.8))
    if (p.lock === 1 && !this.locked) {
      this.locked = true
      g.events.cue('acquired')
    } else if (p.lock < 0.32) this.locked = false
  }
  private dodge() {
    const g = this.game,
      p = g.player
    if (p.evadeCd > 0) return
    if (p.kind === 'gunship') {
      p.brace = BRACE_DURATION
      p.evadeCd = BRACE_COOLDOWN
      g.events.fx('fleet', p.p, 52, 0)
      g.events.cue('brace')
      g.combat.shakeMissiles()
      g.ai.breakLocks()
      this.warning = this.incoming = 0
      g.events.notice('Brace  ·  Damage reduced 72%', 'reward')
      return
    }
    p.evadeTime = 0.82
    p.evadeCd = evadeCooldown
    p.evadeSign = (g.inputs.roll || g.inputs.yaw) < 0 ? 1 : -1
    p.v.addScaledVector(p.right, -p.evadeSign * 98)
    p.invuln = Math.max(p.invuln, 0.53)
    g.events.cue('evade')
    g.events.fx('flare', p.p, 24, 0)
    g.combat.shakeMissiles()
    g.ai.breakLocks()
    this.warning = this.incoming = 0
  }
  private steering(dt: number) {
    const g = this.game,
      p = g.player,
      i = g.inputs
    let yaw = clamp(i.yaw, -1, 1),
      pitch = clamp(i.pitch, -1, 1)
    this.outOfBounds = p.p.lengthSq() > PERIMETER * PERIMETER
    if (this.outOfBounds) {
      guide.copy(p.p).negate().normalize()
      const dot = guide.dot(p.dir)
      if (dot < 0.94) {
        yaw = clamp(guide.dot(p.right) * 3, -1, 1)
        pitch = clamp(guide.dot(p.up) * 3, -1, 1)
        if (Math.abs(yaw) + Math.abs(pitch) < 0.23) yaw = 1
      } else yaw = pitch = 0
    }
    if (!i.boost || p.boost > 0.35) this.retryBoost = false
    if (p.boost <= 0) this.retryBoost = true
    const heavy = p.kind === 'gunship'
    const boost = i.boost && !i.brake && !this.retryBoost && p.boost > 0 && p.brace <= 0 && p.stagger <= 0
    if (boost && !p.boosting) {
      g.events.cue('boost')
      g.events.fx('boost', p.p, 22, 0)
    }
    p.boosting = boost
    // Long crossings between distinct fronts consume less fuel. A nearby
    // hostile, an attack run, or a recent hit returns afterburn to combat use.
    let clear = boost && !i.fire && !i.secondary && g.time - p.lastDamage > 5
    if (clear)
      for (const foe of g.roster.teams[1]) {
        if (foe.alive && foe.p.distanceToSquared(p.p) < 805 ** 2) {
          clear = false
          break
        }
      }
    if (clear)
      for (const c of g.caps) {
        if (c.team && c.active && c.p.distanceToSquared(p.p) < (c.bound + 850) ** 2 && c.surface(p.p) < 850) {
          clear = false
          break
        }
      }
    p.cruise = clamp(p.cruise + dt * (clear ? 0.57 : -3.5))
    p.boost = clamp(
      p.boost + dt * ((boost ? -0.194 * (1 - 0.89 * p.cruise) : 0.121) + (this.skim ? 0.49 : 0)),
    )
    p.throttle = clamp(p.throttle + i.power * dt * 0.75, 0, 1)
    if (i.brake && !this.previousBrake) {
      g.events.cue('slide')
      if (this.driftRecharge <= 0 && g.has('drift')) {
        p.overdrive = Math.max(p.overdrive, 3)
        this.driftRecharge = 9
        p.ammo = Math.min(p.spec.payload, p.ammo + 2)
        g.events.notice('Slipstream  ·  Overdrive', 'reward')
      }
    }
    this.previousBrake = i.brake
    this.skid += ((i.brake ? 1 : 0) - this.skid) * smooth(12, dt)
    const turn = p.spec.turn * (boost ? 0.62 : i.brake ? (heavy ? 1.36 : 1.76) : 1.12 - 0.18 * p.throttle)
    const radius = Math.max(1, Math.sqrt(yaw * yaw + pitch * pitch))
    this.yawVelocity += ((yaw / radius) * turn - this.yawVelocity) * smooth(23, dt)
    this.pitchVelocity += ((pitch / radius) * turn - this.pitchVelocity) * smooth(23, dt)
    let roll = heavy ? 0 : -i.roll * (p.spec.turn + 1.51)
    if ((heavy || !i.roll) && g.settings.autoLevel && Math.abs(p.dir.y) < 0.91) {
      const tilt = Math.atan2(p.right.y, p.up.y)
      roll = clamp(-tilt * 1.75, -1.77, 1.77)
    }
    this.rollVelocity += (roll - this.rollVelocity) * smooth(11, dt)
    angle.set(this.pitchVelocity * dt, -this.yawVelocity * dt, this.rollVelocity * dt, 'YXZ')
    p.q.multiply(stepRotation.setFromEuler(angle)).normalize()
    p.dir.copy(FORWARD).applyQuaternion(p.q)
    p.right.copy(RIGHT).applyQuaternion(p.q)
    p.up.copy(UP).applyQuaternion(p.q)
    p.bank += (-this.yawVelocity * (heavy ? 0.23 : 0.37) - p.bank) * smooth(6.3, dt)
    p.evadeTime = Math.max(0, p.evadeTime - dt)
    if (p.evadeTime > 0) {
      const t = 1 - p.evadeTime / 0.82
      p.roll = p.evadeSign * Math.PI * 2 * t * t * (3 - 2 * t)
    } else p.roll = 0
    const ask = boost
      ? p.spec.boost * (1 + p.cruise * 0.37)
      : i.brake
        ? 0.14 * p.spec.speed
        : p.spec.speed * p.throttle
    const speed = this.outOfBounds ? Math.max(ask, p.spec.speed * 0.84) : ask
    temp.copy(p.dir).multiplyScalar(speed * (p.brace > 0 ? 0.43 : 1))
    if (heavy) temp.addScaledVector(p.right, clamp(i.roll, -1, 1) * (boost ? 17 : 41))
    p.v.lerp(temp, smooth(p.stagger > 0 ? 1.08 : i.brake ? 1.66 : boost ? 6.8 : heavy ? 3.85 : 5.84, dt))
    if (p.evadeTime > 0.36) p.v.addScaledVector(p.right, -p.evadeSign * dt * 245)
    if (g.has('drift')) this.driftRecharge -= dt
  }
  tick(dt: number) {
    const g = this.game,
      p = g.player,
      i = g.inputs
    if (i.evade) this.dodge()
    this.steering(dt)
    this.move(p, dt)
    if (!p.alive) return
    this.skim = false
    if (g.has('skim') && p.v.lengthSq() > 1600) {
      for (const c of g.caps)
        if (c.active && c.team && c.p.distanceToSquared(p.p) < (c.bound + 130) ** 2 && c.surface(p.p) < 100) {
          this.skim = true
          break
        }
    }
    const bay = g.atlas.bay
    const d = p.p.distanceTo(bay)
    this.nearBay = d < 270
    if (d < DOCK_RADIUS && p.ttl > 3) {
      g.dock()
      return
    }
    this.recall = i.recall ? this.recall + dt : 0
    if (this.recall >= recallTime) {
      g.dock()
      return
    }
    this.lock(dt)
    if (i.order) g.ai.orderWing()
    if (i.action) g.combat.special(p, false)
    if (i.pulse && p.kind === 'gunship') g.combat.special(p, true)
    p.overheat = Math.max(0, p.overheat - dt)
    p.heat = clamp(p.heat - dt * (i.fire ? 0.033 : 0.42))
    if (i.fire && p.fireCd <= 0 && !p.overheat) g.combat.cannon(p)
    if (i.secondary && p.secondaryCd <= 0 && p.ammo > 0) g.combat.secondary(p)
  }
  move(u: Craft, dt: number) {
    this.game.collisions.move(u, dt)
  }
  warn(dt: number) {
    const g = this.game,
      p = g.player
    if (!p.alive) return
    this.eta = Infinity
    this.attacker = null
    this.incoming = 0
    if (g.tickCount % 3 === 0) this.terrainETA = g.collisions.terrain(p)
    for (let index = 0; index < g.ordnance.active.length; index++) {
      const m = g.ordnance.active[index]
      if (m.target !== p || !m.tracking || m.team === p.team || m.life <= 0 || m.targetGen !== p.gen) continue
      this.incoming++
      const eta = flightTime(m.p, p.p, p.v, m.speed)
      const left = Number.isFinite(eta) ? eta : m.p.distanceTo(p.p) / m.speed
      if (left < this.eta) {
        this.eta = left
        this.threatPos.copy(m.p)
        this.attacker = m.owner?.type === 'craft' && m.owner.gen === m.ownerGen ? m.owner : null
      }
    }
    let threat = 0
    this.tailing = 0
    for (const u of g.roster.teams[1])
      if (u.alive && u.target === p) {
        this.tailing++
        if (u.seeking > threat) {
          threat = u.seeking
          if (!this.incoming) {
            this.attacker = u
            this.threatPos.copy(u.p)
          }
        }
      }
    this.warning = threat
    this.tone -= dt
    if ((this.incoming || this.warning > 0.04) && this.tone <= 0) {
      g.events.cue(this.incoming ? 'warning' : 'alert')
      this.tone = this.incoming ? clamp(this.eta * 0.15, 0.085, 0.36) : 0.44 - 0.24 * threat
    }
  }
}
