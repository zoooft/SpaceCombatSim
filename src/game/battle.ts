import { Vector3 } from 'three'
import {
  Controls,
  Craft,
  Ordnance,
  silent,
  type Signals,
  type Target,
  type AttackSource,
  type Weapon,
} from './actors'
import { Capital, Hardpoint, sector, type System } from './capital'
import { clamp, distinctions, type Level, type ShipClass, random, STEP } from './data'
import {
  type Settings,
  type Progress,
  type Talent,
  type RecordCard,
  complete,
  defaults,
  invest,
  newCampaign,
} from './profile'
import { Roster } from './roster'
import { Flight } from './flight'
import { Combat } from './combat'
import { Director } from './director'
import { Encounter, SIEGE } from './encounter'
import { type Callout } from '../sound/radio'

export type Phase = 'combat' | 'warp' | 'finale' | 'won' | 'lost'
const introductions: Record<Level, Callout> = { 1: 'blockade', 2: 'carriers', 3: 'citadel', 4: 'reckoning' }
const temp = new Vector3()
const scrap = new Vector3()
export const JUMP_TIME = 5.4,
  END_TIME = 6.3

/**
 * Deterministic game authority. Only this layer can change progression, damage
 * a target, start a set piece or complete a sortie. No WebGL or DOM required.
 */
export class Battle {
  readonly caps: Capital[]
  readonly atlas: Capital
  readonly roster: Roster
  readonly player: Craft
  readonly units: Craft[]
  readonly ordnance = new Ordnance()
  readonly inputs = new Controls()
  readonly rng: () => number
  readonly flight: Flight
  readonly combat: Combat
  readonly ai: Director
  readonly encounter: Encounter
  readonly record: RecordCard = {
    seconds: 0,
    kills: 0,
    aces: 0,
    gunships: 0,
    systems: 0,
    saves: 0,
    deaths: 0,
    carrier: 100,
    points: 0,
  }
  readonly talents: Set<Talent>
  readonly lastBlast = new Vector3()
  readonly focus = new Vector3()
  time = 0
  tickCount = 0
  phase: Phase = 'combat'
  elapsed = 0
  won = false
  finale: Capital | null = null
  wave = 0
  waveTimer = 28
  warned = false
  primary = ''
  detail = ''
  clearedSystems = 0
  bonus = false
  decorated = false
  launched = 0
  destroyed = false
  highAlert = 0
  private beamWarned = -40
  private outcomeCommitted = false
  private currentObjective: Hardpoint | null = null

  constructor(
    readonly level: Level,
    kind: ShipClass = 'strike',
    readonly progress: Progress = newCampaign(),
    readonly settings: Settings = { ...defaults },
    readonly events: Signals = silent,
    seed = 999 + level * 531,
  ) {
    this.rng = random(seed)
    this.caps = sector(level)
    this.atlas = this.caps[0]
    this.talents = new Set(progress.talents)
    this.roster = new Roster(level, this.caps, this.rng, this.has('escort'))
    this.units = this.roster.units
    this.player = this.roster.player
    this.roster.start(kind)
    this.flight = new Flight(this)
    this.combat = new Combat(this)
    this.ai = new Director(this)
    this.encounter = new Encounter(this)
    this.refreshObjective()
    this.flight.reset()
    this.events.call(introductions[level])
    this.events.cue('deployed')
  }
  has(id: Talent) {
    return this.talents.has(id)
  }
  train(id: Talent) {
    if (!this.inHangar || !invest(this.progress, id)) return false
    this.talents.add(id)
    if (id === 'escort') this.roster.attachEscort()
    this.events.persist()
    return true
  }
  get live() {
    return this.phase !== 'lost' && this.phase !== 'won'
  }
  get controlsEnabled() {
    return this.phase === 'combat' && this.player.alive
  }
  get inHangar() {
    return this.phase === 'combat' && !this.player.alive
  }
  get objective() {
    return this.currentObjective
  }
  get enemy() {
    if (this.level === 1 && !this.caps[1].active) return this.caps[2]
    if (this.level === 2) {
      const a = this.caps[1],
        b = this.caps[2]
      if (!a.active) return b
      if (!b.active) return a
      if (
        this.player.target?.type === 'system' &&
        this.player.target.team === 1 &&
        this.player.target.cap.active
      )
        return this.player.target.cap
      if (this.player.p.distanceToSquared(a.p) > this.player.p.distanceToSquared(b.p)) return b
    }
    return this.caps[1]
  }

  tick(dt = STEP) {
    if (!this.live) return
    this.elapsed += dt
    this.tickCount++
    this.highAlert = Math.max(0, this.highAlert - dt)
    if (this.phase === 'finale') {
      this.finishScene(dt)
      return
    }
    if (this.phase === 'warp') {
      this.jumpScene()
      return
    }
    this.time += dt
    this.record.seconds = this.time
    this.record.carrier = Math.ceil(this.atlas.integrity * 100)
    if (this.roster.tick(dt)) this.events.call('rival')
    this.updateFleet(dt)
    if (this.phase !== 'combat') return
    this.directWaves(dt)
    for (let slot = 0; slot < this.units.length; slot++) {
      const u = this.units[slot]
      if (!u.alive) continue
      u.snapshot()
      u.ttl += dt
      u.fired = false
      u.invuln = Math.max(0, u.invuln - dt)
      u.flash = Math.max(0, u.flash - 5.4 * dt)
      u.shieldFlash = Math.max(0, u.shieldFlash - 2.55 * dt)
      u.fireCd -= dt
      u.secondaryCd -= dt
      u.turretCd -= dt
      u.screenCd -= dt
      u.fieldCd -= dt
      u.fieldPulse -= dt
      u.pulseCd -= dt
      u.evadeCd -= dt
      u.specialCd -= dt
      u.collisionCd -= dt
      u.overdrive = Math.max(0, u.overdrive - dt)
      if (this.time - u.lastDamage > 4.55 && u.shield < u.maxShield) {
        u.shield = Math.min(u.maxShield, u.shield + dt * (u.maxShield * 0.095 + 3))
      }
      if (u.ammo < u.spec.payload) {
        u.reload += dt
        if (u.reload >= u.spec.reload) {
          u.ammo++
          u.reload = 0
        }
      }
      if (u.player) this.flight.tick(dt)
      else this.ai.fly(u, dt)
      if (!u.alive) continue
      this.combat.automated(u)
    }
    if (this.phase === 'combat') this.encounter.tick(dt)
    this.combat.tick(dt)
    if (!this.bonus) this.checkDistinction()
    if (this.tickCount % 13 === 0) this.refreshObjective()
    this.inputs.consume()
  }

  launch(kind: ShipClass) {
    if (!this.inHangar || !this.roster.launch(kind)) return false
    this.progress.ship = kind
    this.events.persist()
    this.inputs.clear()
    this.launched = this.time
    this.destroyed = false
    this.refreshObjective()
    this.flight.reset()
    this.events.cue('deployed')
    return true
  }
  dock() {
    if (!this.controlsEnabled || !this.roster.dock()) return false
    this.destroyed = false
    this.inputs.clear()
    this.events.cue('repair')
    this.ai.detachPlayer()
    return true
  }
  private directWaves(dt: number) {
    this.waveTimer -= dt
    if (this.waveTimer > 0) return
    this.wave++
    this.waveTimer = (this.level === 4 ? 30 : 39) + this.rng() * 13
    if (this.wave % 2 && !(this.level === 2 && this.caps[1].active !== this.caps[2].active)) {
      if (this.roster.count(1, 'gunship') && this.wave === 1) this.events.call('rival')
      else if (this.roster.teams[1][1].alive) this.events.call('ace')
      this.ai.sortie('intercept')
    } else {
      this.events.call('bombers')
      this.ai.sortie('raid')
    }
  }

  private updateFleet(dt: number) {
    for (let index = 0; index < this.caps.length; index++) {
      const c = this.caps[index]
      if (!c.active) {
        if (c.sinking > 0) this.breakup(c, dt)
        continue
      }
      c.shieldFlash = Math.max(0, c.shieldFlash - 2.7 * dt)
      c.flash = Math.max(0, c.flash - 4.5 * dt)
      if (c.coreOpen) c.gate = clamp(c.gate + dt * 0.52)
      if (c.mobile) {
        c.yaw += c.turnRate * dt
        c.v.set(0, 0, 0)
        if (!c.station && c.team) {
          const a = this.time * 0.026 + c.index * 2.8
          c.v.set(Math.sin(a) * 1.3, Math.cos(a * 0.84) * 0.48, Math.sin(a * 0.69) * 0.81)
          c.p.addScaledVector(c.v, dt)
        }
        c.recompute()
      } else if (c.kind !== 'atlas') {
        // A destroyed drive also eliminates every hardpoint's angular lead.
        if (c.v.lengthSq() > 0) {
          c.v.set(0, 0, 0)
          c.recompute()
        }
        this.bleed(c, (c.coreOpen ? 23 : 9) * dt)
        if (!c.active) continue
      }
      for (let i = 0; i < c.points.length; i++) {
        const p = c.points[i]
        p.flash = Math.max(0, p.flash - dt * 4)
        if (p.hp <= 0) continue
        if (p.hacked > 0 && p.hacked <= dt) p.timer = p.system === 'battery' ? 6.8 : 1.4
        p.hacked = Math.max(0, p.hacked - dt)
        if (p.system !== 'battery' && p.system !== 'defense') continue
        p.timer -= dt
        if (p.system === 'defense') this.ai.defense(p)
        else this.broadside(p)
      }
    }
  }
  private broadside(p: Hardpoint) {
    const cap = p.cap
    const target = cap.team ? this.atlas : this.enemy
    if (!target.active || cap.warded) return
    if (p.hacked > 0) {
      if (p.timer > 0) return
      p.timer = 3.72
      const victim = cap.find('engine') ?? cap.find('defense') ?? cap.find('bridge')
      this.events.fx('beam', p.p, 6.3, 0, victim?.p ?? cap.p)
      this.events.cue('beam', p.p)
      if (victim) this.damageCapital(cap, victim, 192, this.player, 'turret', victim.p)
      this.bleed(cap, 83)
      return
    }
    const bridge = cap.kind !== 'corvette' && !cap.station
    if (bridge && !cap.live('bridge')) {
      p.charge = 0
      return
    }
    if (p.timer > 3.6) {
      p.charge = 0
      return
    }
    p.charge = clamp(1 - p.timer / 3.6)
    if (
      cap.team &&
      p.timer > 0 &&
      this.time - this.beamWarned > 32 &&
      cap.kind === 'dreadnought' &&
      !this.encounter.charging
    ) {
      this.beamWarned = this.time
      this.events.call('beam')
    }
    if (p.timer > 0) return
    p.charge = 0
    // Sable's single siege battery has to sustain pressure after Harbinger
    // jumps. Its faster broadside ends as soon as the player takes it out.
    const siege = this.level === 1 && cap.kind === 'corvette'
    p.timer = siege
      ? SIEGE.min + this.rng() * (SIEGE.max - SIEGE.min)
      : cap.team
        ? 17.7 - this.level * 0.73 + this.rng() * 6
        : 10 + this.rng() * 8
    const victim = target
    const t =
      victim.find('shield') ||
      victim.find('battery') ||
      victim.find('engine') ||
      victim.find('bridge') ||
      (!victim.coreOpen && (victim.find('hangar') || victim.find('defense'))) ||
      victim.find('core')
    const pos = t ? t.p : victim.p
    this.events.fx('beam', p.p, cap.kind === 'dreadnought' ? 13 : 8, p.team, pos)
    this.events.cue('beam', p.p)
    const dmg = !cap.team
      ? 82
      : siege
        ? SIEGE.damage
        : cap.kind === 'dreadnought'
          ? 284
          : cap.station
            ? 230
            : 135
    this.damageCapital(victim, t, dmg, p, 'turret', pos)
  }
  /** The selected target and the mission marker are independent. */
  pickObjective(origin: Vector3, cap = this.enemy, skip: Hardpoint | null = null): Hardpoint | null {
    let best = Infinity,
      chosen: Hardpoint | null = null
    for (const p of cap.points) {
      if (!p.vulnerable || p === skip) continue
      if (!p.required && p.system !== 'core') continue
      const delta = p.p.distanceToSquared(origin)
      const score =
        delta * (p.hacked > 0 ? 5 : p.system === 'core' ? 0.06 : p.system === 'battery' ? 0.81 : 1)
      if (score < best) {
        best = score
        chosen = p
      }
    }
    return chosen
  }
  refreshObjective() {
    if (this.phase === 'finale' || !this.live) return
    const cap = this.enemy
    this.currentObjective = this.pickObjective(this.player.p, cap)
    let objective = '',
      tip = ''
    if (this.phase === 'warp') {
      objective = 'Dreadnought retreating'
      tip = 'Jump drive spooling'
    } else if (this.level === 1 && cap.kind === 'dreadnought') {
      objective = 'Break the dreadnought shield'
      tip = 'Hit the shield envelope or target its generators'
    } else if (this.level === 1) {
      objective = 'Destroy the blockade corvette'
      tip =
        cap.shield > 0
          ? 'Collapse the shield'
          : !cap.coreOpen
            ? 'Disable the heavy battery'
            : 'Destroy the exposed reactor'
    } else if (this.level === 2) {
      const n = Number(!this.caps[1].active) + Number(!this.caps[2].active)
      objective = 'Sink the twin carriers  ·  ' + n + ' / 2'
      tip =
        cap.shield > 0
          ? this.encounter.linked
            ? 'Hit generators before the next repair pulse'
            : 'Overload the generators'
          : !cap.coreOpen
            ? 'Disable the launch bay'
            : 'Destroy the exposed reactor'
    } else if (this.level === 3) {
      objective =
        cap.shield > 0
          ? 'Destroy the shield pylons'
          : !cap.coreOpen
            ? 'Clear the defense rings'
            : 'Strike the trench reactor'
      tip =
        cap.shield > 0
          ? cap.live('shield') + ' shield pylons online'
          : !cap.coreOpen
            ? cap.live('defense') + ' flak sectors  ·  Dodge the ion pulse'
            : this.encounter.trenchRun
              ? 'Weapons ready  ·  Hit the reactor'
              : 'Fly through the lit trench to rearm'
    } else {
      objective =
        cap.shield > 0
          ? 'Break the flagship shield'
          : !cap.coreOpen
            ? 'Cripple the dreadnought'
            : 'Destroy the flagship core'
      tip =
        cap.shield > 0
          ? 'Drop all three generators'
          : !cap.coreOpen
            ? cap.live('battery') +
              ' batteries   ·   ' +
              cap.live('engine') +
              ' engines   ·   ' +
              cap.live('defense') +
              ' defenses'
            : 'No retreat. Finish the Harbinger.'
    }
    if (this.primary !== objective || this.detail !== tip) {
      this.primary = objective
      this.detail = tip
    }
  }

  grant(points: number, reason: string) {
    this.progress.earned += points
    this.record.points += points
    this.events.notice(reason + '  +' + points + ' TP', 'reward')
    this.events.persist()
  }

  hurtUnit(u: Craft, damage: number, source: AttackSource, from: Vector3, mode: Weapon | 'collision') {
    if (!u.alive || u.invuln > 0 || u.evadeTime > 0.08 || this.phase !== 'combat') return
    const byPlayer = source?.type === 'craft' && source.player
    if (byPlayer) u.lastPlayerHit = this.time
    u.lastDamage = this.time
    const shield = u.shield > 0
    if (shield) {
      const factor = mode === 'ion' ? 3.4 : 1
      const dealt = Math.min(u.shield, damage * factor)
      u.shield -= dealt
      damage -= dealt / factor
      u.lastShield = this.time
      u.shieldFlash = 1
      u.lastHitDir.subVectors(from, u.p).normalize()
    }
    if (damage > 0.00001) u.hp = Math.max(0, u.hp - damage)
    u.flash = 1
    if (u.player) {
      this.events.hurt(clamp(damage * 0.017 + 0.13), from, shield)
      this.events.cue(shield ? 'shield' : 'hurt')
      if (u.hp <= 0 && this.has('revive') && !u.reviveUsed) {
        u.reviveUsed = true
        u.hp = u.maxHp * 0.5
        u.shield = u.maxShield
        u.invuln = 5
        this.events.fx('shock', u.p, 121, 0)
        this.events.notice('Second sun  ·  Shields restored', 'reward')
      }
    } else {
      this.events.fx(shield ? 'shield' : 'spark', from, u.radius * 0.88, u.team)
      if (byPlayer) this.events.confirm(damage, u.hp <= 0, false)
    }
    if (u.hp > 0) return
    const credit = byPlayer || this.time - u.lastPlayerHit < 3
    const heavy = u.kind === 'gunship'
    this.events.fx('blast', u.p, heavy ? 65 : u.radius * 3.3, u.team)
    this.events.cue(heavy ? 'rupture' : 'explosion', u.p)
    if (credit && u.team) {
      this.record.kills++
      if (u.ace) {
        this.record.aces++
        this.grant(1, 'Ace down')
      }
      if (heavy) {
        this.record.gunships++
        this.grant(2, 'Gunship down')
      }
      if (this.has('link')) this.combat.repair(this.player, 418, 21, 28, true)
    }
    if (u.player) {
      this.lastBlast.copy(u.p)
      this.record.deaths++
      this.destroyed = true
      this.inputs.clear()
      this.ai.detachPlayer()
    }
    this.roster.lose(u)
    if (this.player.target === u) this.flight.lostContact()
  }

  damageCapital(
    c: Capital,
    point: Hardpoint | null,
    damage: number,
    source: AttackSource,
    mode: Weapon,
    at: Vector3,
    chain = 0,
  ) {
    if (this.phase !== 'combat' || !c.active || c.warded) return
    const player = source?.type === 'craft' && source.player
    if (point && point.cap !== c) point = null
    const hitShield = c.shield > 0
    // Strike wings can dismantle the fleet without the pilot, but doing
    // so takes several coordinated passes. AI collateral hits use the same scale.
    if (source?.type === 'craft' && !player) damage *= source.team ? 0.29 : 0.22
    let bonus = 1
    if (hitShield) {
      if (!point || point.hp <= 0 || point.system !== 'shield') {
        let distance = Infinity
        point = null
        for (let i = 0; i < c.points.length; i++) {
          const p = c.points[i]
          if (p.system !== 'shield' || p.hp <= 0) continue
          const d = p.p.distanceToSquared(at)
          if (d < distance) {
            distance = d
            point = p
          }
        }
        bonus = 0.66
      }
      if (mode === 'ion') bonus *= 3.2
      else if (mode === 'lance') bonus *= 1.45
      c.shieldFlash = 1
      c.toLocal(at, c.impact).divide(c.shieldSize).normalize()
    }
    if (!point?.vulnerable) {
      const chip = damage * (mode === 'torpedo' ? 0.64 : 0.24)
      this.bleed(c, chip)
      if (player) this.events.confirm(chip, false, true)
      if (player && this.time - this.flight.lastArmorHint > 5 && point?.system === 'core') {
        this.flight.lastArmorHint = this.time
        this.events.notice('Reactor armored  ·  H targets defenses')
      }
      return
    }
    if (player) point.lastPlayerHit = this.time
    damage *= bonus
    const sabotage =
      player && c.team && this.has('hack') && mode !== 'laser' && mode !== 'turret' && mode !== 'lance'
    if (sabotage && (point.system === 'defense' || point.system === 'battery')) {
      if (point.hp <= point.maxHp * 0.75 && point.hacked <= 0) {
        point.hacked = 12
        point.timer = 0.36
        point.charge = 0
        this.events.notice('False orders  ·  Turret captured', 'reward')
        this.events.fx('fleet', point.p, 110, 0)
      }
      // Keep the captured gun intact through the triggering salvo. Primary
      // fire can still finish it immediately if it is the final objective.
      if (point.hacked > 11.5) damage = Math.min(damage, Math.max(0, point.hp - 1))
    }
    const dealt = Math.min(damage, point.hp)
    point.hp -= dealt
    point.flash = 1
    c.flash = 0.42
    if (hitShield) c.shield = Math.max(0, c.shield - dealt)
    if (player) this.events.confirm(dealt, point.hp <= 0, true)
    this.events.fx(hitShield ? 'shield' : 'spark', at, Math.min(23, damage * 0.075 + 4), c.team)
    // Generators absorb the shot completely. Structural damage propagates
    // into the keel once armor has been opened up by the attack.
    if (!hitShield) this.bleed(c, dealt * (c === this.atlas ? 0.81 : 0.74))
    if (point.hp > 0 || !c.active) return
    const credit = player || this.time - point.lastPlayerHit < 4
    this.clearedSystems++
    this.encounter.destroyed(point)
    this.events.fx('system', point.p, point.radius * 1.65, c.team)
    this.events.cue('rupture', point.p)
    if (credit && c.team) {
      this.record.systems++
      this.grant(point.system === 'core' ? 2 : 1, point.name + ' destroyed')
      if (this.has('link')) this.combat.repair(this.player, 500, 32, 38, true)
    }
    const selected = this.player.target === point
    if (selected) this.flight.clearLock()
    if (point.system === 'core') {
      this.sink(c)
      return
    }
    if (hitShield && c.live('shield') === 0) {
      c.shield = 0
      this.events.fx('shock', c.p, c.bound, c.team)
      if (this.level === 1 && c === this.caps[1]) {
        this.phase = 'warp'
        this.elapsed = 0
        this.focus.copy(c.p)
        this.events.call('jump')
        this.events.cue('warp')
        this.refreshObjective()
        this.inputs.clear()
        return
      }
      if (c.team) this.events.call('shield')
      else this.events.notice('Atlas shields lost', 'danger')
    }
    if (c.team && point.system === 'defense' && !c.live('defense') && c.remaining() > 0)
      this.events.call('flak')
    if (c === this.caps[1] && this.level === 4 && point.system === 'engine' && !c.live('engine'))
      this.events.call('pinned')
    if (!c.team && c.points.every((pt) => pt.hp <= 0 || pt.system === 'core')) {
      c.coreOpen = true
      this.events.notice('Atlas reactor exposed', 'danger')
    }
    if (!c.coreOpen && c.team && c.remaining() === 0) {
      c.coreOpen = true
      c.shield = 0
      // An escort can be destroyed before the long attack order has
      // finished. Use the short first sentence for secondary targets.
      const secondary =
        this.level === 2 ? this.caps[1].active && this.caps[2].active : this.level === 4 && c === this.caps[2]
      this.events.call(c.station ? 'trench' : secondary ? 'exposed' : 'core')
      const core = c.find('core')
      if (core) this.events.fx('shock', core.p, core.radius * 3.4, 1)
    }
    if (c.team && credit && this.has('breach')) this.bleed(c, damage - dealt + c.maxHull * 0.08)
    if (c.team && credit && chain < 2 && this.has('cascade') && c.active) {
      // Arc kills can propagate once more at half power. The depth limit
      // bounds secondary effects even inside the most crowded trench.
      let nearest: Hardpoint | null = null,
        second: Hardpoint | null = null
      let d0 = 450 * 450,
        d1 = d0
      for (const q of c.points) {
        if (!q.vulnerable) continue
        const d = q.p.distanceToSquared(point.p)
        if (d < d0) {
          second = nearest
          d1 = d0
          d0 = d
          nearest = q
        } else if (d < d1) {
          d1 = d
          second = q
        }
      }
      if (nearest) this.arc(point, nearest, chain)
      if (second) this.arc(point, second, chain)
    }
    this.refreshObjective()
    if (this.player.alive && !this.player.target && this.phase === 'combat') {
      // Keep a deliberate run on a flank escort or a distant carrier intact
      // even if the primary mission marker belongs to another ship.
      const next = selected && c.active ? this.pickObjective(this.player.p, c) : null
      this.flight.target(next ?? this.currentObjective)
    }
  }
  private arc(from: Hardpoint, to: Hardpoint, depth: number) {
    if (!to.vulnerable || this.phase !== 'combat') return
    this.events.fx('chain', from.p, 4.6, 0, to.p)
    this.damageCapital(from.cap, to, depth ? 165 : 330, this.player, 'turret', to.p, depth + 1)
  }
  bleed(c: Capital, dmg: number) {
    if (!c.active || c.warded || this.phase !== 'combat') return
    const mandatory = (this.level === 1 && c === this.caps[1]) || (c === this.caps[1] && this.level >= 3)
    const minimum = c.team && (mandatory || !c.coreOpen) ? c.maxHull * 0.055 : 0
    c.hull = Math.max(minimum, c.hull - dmg)
    if (!c.team && c.integrity < 0.42 && !this.warned) {
      this.warned = true
      this.events.call('breach')
      this.highAlert = 8
    }
    if (!c.hull) this.sink(c)
  }
  private sink(c: Capital) {
    if (!c.active || this.phase !== 'combat') return
    c.hull = 0
    c.active = false
    c.shield = 0
    c.sinking = 0.001
    this.events.fx('core', c.p, c.bound * 0.65, c.team)
    this.events.cue('detonate', c.p)
    if (this.player.target?.type === 'system' && this.player.target.cap === c) this.flight.clearLock()
    if (
      c === this.atlas ||
      (this.level === 1 && c === this.caps[2]) ||
      (this.level === 2 && !this.caps[1].active && !this.caps[2].active) ||
      (this.level >= 3 && c === this.caps[1])
    ) {
      this.won = c !== this.atlas
      this.phase = 'finale'
      this.elapsed = 0
      this.finale = c
      this.focus.copy(c.p)
      this.inputs.clear()
      this.record.carrier = Math.ceil(this.atlas.integrity * 100)
      this.primary = this.won ? 'Target destroyed' : 'Atlas lost'
      this.detail = ''
      this.commitOutcome()
    } else {
      if (this.level === 2) {
        this.events.call('oneLeft')
        this.waveTimer = 7
        this.ai.sortie('raid')
      }
      this.refreshObjective()
      if (!this.player.target) this.flight.target(this.currentObjective)
    }
  }
  private checkDistinction() {
    const done =
      this.level === 1
        ? this.record.aces > 0
        : this.level === 2
          ? this.record.gunships > 0
          : this.level === 3
            ? this.encounter.trenchRun
            : !this.caps[2].active
    if (!done) return
    this.bonus = true
    if (!this.progress.ribbons.includes(this.level) && this.phase === 'combat') {
      this.events.notice(distinctions[this.level].name + '  ·  Win to claim +2 TP', 'reward')
      this.events.cue('acquired')
    }
  }
  private commitOutcome() {
    if (this.outcomeCommitted) return
    this.outcomeCommitted = true
    if (this.won) {
      if (!this.bonus) this.checkDistinction()
      if (this.bonus && !this.progress.ribbons.includes(this.level)) {
        this.progress.ribbons.push(this.level)
        this.decorated = true
        this.grant(2, distinctions[this.level].name)
      }
      this.grant(3, 'Mission clear')
      complete(this.progress, this.level, this.record)
    }
    this.events.persist()
  }
  private breakup(c: Capital, dt: number) {
    c.sinking += dt
    const s = c.sinking
    if (s > 6.18) {
      c.visible = false
      c.sinking = 0
      return
    }
    if (Math.floor((s - dt) * 7) !== Math.floor(s * 7)) {
      const b = c.sections[Math.floor(this.rng() * c.sections.length)]
      scrap.copy(b.center)
      scrap.x += b.half.x * (this.rng() * 2 - 1)
      scrap.y += b.half.y
      scrap.z += b.half.z * (this.rng() * 2 - 1)
      c.toWorld(scrap, temp)
      temp.y -= s * s * 4
      this.events.fx('blast', temp, (0.04 + this.rng() * 0.14) * c.bound, c.team)
      if (this.rng() < 0.36) this.events.cue('explosion', temp)
    }
    if (s >= 2.62 && s - dt < 2.62) {
      this.events.fx('core', c.p, c.bound * 1.14, c.team)
      this.events.fx('shock', c.p, c.bound * 2.5, c.team)
      this.events.cue('detonate')
    }
  }
  private finishScene(dt: number) {
    for (const c of this.caps) if (c.sinking > 0) this.breakup(c, dt)
    if (this.elapsed >= 2.94 && this.elapsed - dt < 2.94)
      this.events.call(this.won ? (this.level === 4 ? 'victory' : 'clear') : 'lost')
    if (this.elapsed >= END_TIME) this.phase = this.won ? 'won' : 'lost'
  }
  private jumpScene() {
    const c = this.caps[1]
    c.jump = this.elapsed
    if (this.elapsed < 3.64) {
      if (this.tickCount % 4 === 0) {
        const p = c.points[(this.rng() * c.points.length) | 0]
        temp.copy(p.p)
        scrap.copy(c.p).addScaledVector(c.v, 0.5)
        scrap.x += (this.rng() - 0.5) * 1084
        scrap.y += (this.rng() - 0.2) * 395
        this.events.fx('chain', temp, 4 + this.elapsed * 2, 0, scrap)
      }
    } else if (!c.jumped) {
      c.jumped = true
      c.visible = c.active = false
      this.events.fx('jump', c.p, 690, 0)
      this.events.cue('detonate')
      this.events.call('corvette')
    }
    if (this.elapsed >= JUMP_TIME) {
      this.caps[2].warded = false
      // No free shot from a timer that elapsed while Sable was warded.
      const battery = this.caps[2].find('battery')
      if (battery) battery.timer = SIEGE.initial
      this.phase = 'combat'
      this.elapsed = 0
      this.inputs.clear()
      this.refreshObjective()
      this.flight.target(this.currentObjective)
      this.player.invuln = 2
      this.ai.sortie('intercept')
    }
  }
  systemTarget(cap: Capital, system: System): Target | null {
    return cap.find(system)
  }
}
