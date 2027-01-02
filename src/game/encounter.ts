import { Vector3 } from 'three'
import type { Battle } from './battle'
import type { Capital, Hardpoint } from './capital'
import { clamp } from './data'

export const SIEGE = { initial: 10.5, min: 9.25, max: 12.25, damage: 435 } as const
export const LINK_PERIOD = 16
export const PULSE_SPEED = 650
export const PULSE_LIMIT = 2350
export const LANCE_TIME = 34
const local = new Vector3()

/**
 * Mission-specific machinery runs on the combat clock. These attacks originate
 * at physical subsystems. Their cues and effects stop when those parts go down.
 */
export class Encounter {
  linkTime = 12
  linkFlash = 0
  linkPulses = 0
  pulseTime = 8
  radius = 0
  wave = 0
  pulseETA = Infinity
  sheltered = false
  trenchRun = false
  lanceTime = LANCE_TIME
  lances = 0
  private trenchEnd = 0
  private hitWave = new Uint16Array(40)
  private announced = false
  private siegeOrder = false
  private lanceArmed = false
  private pulseArmed = false
  private lastCarrier = 0
  private g: Battle

  constructor(game: Battle) {
    this.g = game
  }

  get siegeTime() {
    const g = this.g
    return g.level === 1 && g.caps[2].active && !g.caps[2].holding ? g.caps[2].broadside : Infinity
  }
  get linked() {
    const g = this.g
    return g.level === 2 && !!g.caps[1].find('hangar')?.alive && !!g.caps[2].find('hangar')?.alive
  }
  get pulseGrid() {
    const c = this.g.caps[1]
    return this.g.level === 3 && c.active && this.pulseArmed && !c.coreOpen && c.grid > 0
  }
  get charging() {
    const c = this.g.caps[1]
    return this.g.level === 4 && c.active && (this.lanceArmed || !c.shield) && !!c.live('bridge')
  }
  tick(dt: number) {
    const g = this.g,
      c = g.caps[1]
    switch (g.level) {
      case 1:
        if (!this.siegeOrder && this.siegeTime < 7.25) {
          this.siegeOrder = true
          g.events.call('siegeGun')
        }
        break
      case 2:
        if (g.caps[1].active !== g.caps[2].active && this.lastCarrier < 4.8) {
          this.lastCarrier += dt
          if (this.lastCarrier >= 4.8) g.events.call('retaliation')
        }
        this.linkFlash = Math.max(0, this.linkFlash - dt * 0.74)
        if (this.linked) {
          this.linkTime -= dt
          if (this.linkTime <= 0) {
            this.linkPulses++
            this.linkFlash = 1
            this.linkTime = LINK_PERIOD
            this.transfer(c)
            this.transfer(g.caps[2])
            if (this.linkPulses === 1) g.events.notice('Linked bays  ·  Enemy shields reinforced', 'danger')
          }
        }
        break
      case 3:
        if (!c.shield) this.pulseArmed = true
        if (this.pulseArmed) this.station(c, dt)
        break
      case 4:
        if (this.charging) {
          this.lanceArmed = true
          this.lance(c, dt)
        }
        break
    }
  }

  /** A bay can restore one surviving generator and nearby interceptors.
   * No ruined part can be revived by the other carrier. */
  private transfer(c: Capital) {
    const g = this.g
    let recipient: Hardpoint | null = null
    for (const p of c.points) {
      if (p.system === 'shield' && p.alive && p.hp < p.maxHp && (!recipient || p.ratio < recipient.ratio))
        recipient = p
    }
    const bay = c.find('hangar')!
    g.events.fx('fleet', bay.p, 288, 1)
    // Link energy cannot bypass the 30-second field collapse or revive
    // capacity belonging to a wrecked generator.
    if (c.shield > 0) c.shield = Math.min(c.capacity, c.shield + 112)
    if (recipient) {
      const amount = Math.min(112, recipient.maxHp - recipient.hp)
      recipient.hp += amount
      g.events.fx('chain', bay.p, 4, 1, recipient.p)
    }
    for (const u of g.roster.teams[1]) {
      if (!u.alive || u.p.distanceToSquared(bay.p) > 630 ** 2) continue
      u.shield = Math.min(u.maxShield, u.shield + 34)
      u.shieldFlash = 0.68
    }
  }

  private station(c: Capital, dt: number) {
    const g = this.g,
      p = g.player
    c.toLocal(p.p, local)
    const z = Math.abs(local.z)
    this.sheltered = p.alive && Math.abs(local.x) < 108 && z < 631 && local.y > -22 && local.y < 215
    this.pulseETA = Infinity
    if (c.coreOpen) {
      if (!this.sheltered) this.trenchEnd = 0
      else if (z > 450) this.trenchEnd = Math.sign(local.z)
      else if (z <= 122 && this.trenchEnd && !this.trenchRun) {
        this.trenchRun = true
        p.ammo = p.spec.payload
        p.heat = p.overheat = 0
        g.grant(1, 'Trench run  ·  Weapons rearmed')
        g.events.cue('repair')
        g.events.fx('repair', p.p, 38, 0)
      }
      return
    }
    if (!c.grid) return
    this.pulseTime -= dt
    if (this.pulseTime <= 0) {
      this.pulseTime = 14.5
      this.wave++
      this.radius = 1
      g.events.fx('fleet', c.p, 193, 1)
      g.events.cue('ion', c.p)
    }
    if (this.radius > 0) {
      this.radius += PULSE_SPEED * dt
      for (const u of g.roster.teams[0]) {
        if (!u.alive || this.hitWave[u.slot] === this.wave || u.p.distanceToSquared(c.p) > this.radius ** 2)
          continue
        this.hitWave[u.slot] = this.wave
        c.toLocal(u.p, local)
        if (Math.abs(local.x) < 108 && Math.abs(local.z) < 631 && local.y > -22 && local.y < 215) continue
        if (u.invuln > 0 || u.evadeTime > 0.08 || u.brace > 0) {
          if (u.player) g.events.notice(u.brace > 0 ? 'Brace absorbed ion pulse' : 'Pulse evaded', 'reward')
          continue
        }
        if (u.shield > 0) g.hurtUnit(u, Math.min(42, u.shield), c.find('defense'), c.p, 'turret')
        if (u.player) {
          u.boost = clamp(u.boost - 0.21)
          g.events.notice('Ion pulse  ·  Boost drained', 'danger')
        }
      }
      if (this.radius > PULSE_LIMIT) this.radius = 0
    }
    const distance = p.p.distanceTo(c.p)
    if (!p.alive || distance > PULSE_LIMIT || this.sheltered) return
    if (this.radius > 0 && this.hitWave[p.slot] === this.wave) return
    this.pulseETA =
      this.radius > 0 ? (distance - this.radius) / PULSE_SPEED : this.pulseTime + distance / PULSE_SPEED
    if (this.pulseETA < 3.8 && !this.announced) {
      this.announced = true
      if (this.wave % 4 === 0) g.events.call('surge')
      g.events.cue('alert')
    } else if (this.pulseETA > 5) this.announced = false
  }

  /** This weapon is independent of the regular batteries. The bridge is
   * optional, so pilots can choose between a fast kill and a safer assault. */
  private lance(c: Capital, dt: number) {
    const g = this.g
    const bridge = c.find('bridge')!
    const previous = this.lanceTime
    this.lanceTime -= dt
    bridge.charge = clamp(1 - this.lanceTime / LANCE_TIME)
    if (previous > 9 && this.lanceTime <= 9) {
      g.events.call('lance')
      g.events.notice('Hit the bridge to stop the lance', 'danger')
    }
    if (this.lanceTime > 0) return
    this.lances++
    this.lanceTime = LANCE_TIME + 6
    bridge.charge = 0
    const atlas = g.atlas
    const point = atlas.find('shield') ?? atlas.find('battery') ?? atlas.find('bridge') ?? atlas.find('core')
    const pos = point?.p ?? atlas.p
    g.fleet.strike(bridge, atlas, point, 1110, 26, true)
    g.events.cue('beam')
    g.events.cue('rupture', pos)
    g.events.notice('Atlas hit by the flagship lance', 'danger')
  }

  destroyed(p: Hardpoint) {
    const g = this.g
    if (!p.team) return
    if (g.level === 2 && p.system === 'hangar') {
      const other = g.caps[3 - p.cap.index]
      if (other.active && other.live('hangar')) {
        this.linkFlash = 0
        g.events.notice('Carrier link severed', 'reward')
        g.events.call('sister')
        g.ai.sortie('raid')
      }
    }
    if (g.level === 3 && p.system === 'defense' && !p.ventral && !p.cap.grid) {
      this.radius = 0
      this.pulseETA = Infinity
      g.events.notice(
        p.cap.live('battery')
          ? 'Pulse grid offline  ·  Target the batteries'
          : 'Pulse grid offline  ·  Trench open',
        'reward',
      )
    }
    if (g.level === 4 && p.system === 'bridge') {
      p.charge = 0
      for (const q of p.cap.points) if (q.system === 'battery') q.charge = 0
      g.events.notice('Lance and batteries silenced', 'reward')
      g.events.call('silenced')
    }
  }
}
