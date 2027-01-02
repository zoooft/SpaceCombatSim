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
import { Capital, FIELD_RESET, Hardpoint, sector, type System } from './capital'
import { clamp, distinctions, type Level, type ShipClass, random, SHIELD_DELAY, STEP } from './data'
import {
  type Settings,
  type Progress,
  type Talent,
  type RecordCard,
  complete,
  defaults,
  loadout,
  equip,
  newCampaign,
} from './profile'
import { Roster } from './roster'
import { Recorder } from './recorder'
import { Flight } from './flight'
import { Collisions } from './collisions'
import { AirCover } from './airCover'
import { Combat } from './combat'
import { Director } from './director'
import { Gunner } from './gunner'
import { Fleet } from './fleet'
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
  readonly collisions = new Collisions(this)
  readonly flight: Flight
  readonly combat: Combat
  readonly ai: Director
  readonly encounter: Encounter
  readonly cover: AirCover
  readonly recorder = new Recorder()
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
  withdrawn = false
  siegeAtRisk = false
  primary = ''
  detail = ''
  clearedSystems = 0
  bonus = false
  decorated = false
  launched = 0
  destroyed = false
  highAlert = 0
  readonly fleet = new Fleet(this)
  readonly gunner = new Gunner(this)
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
    this.talents = new Set(loadout(progress))
    this.roster = new Roster(level, this.caps, this.rng, this.has('escort'))
    this.units = this.roster.units
    this.player = this.roster.player
    this.roster.start(kind)
    this.flight = new Flight(this)
    this.combat = new Combat(this)
    this.ai = new Director(this)
    this.encounter = new Encounter(this)
    this.cover = new AirCover(this)
    this.recorder.sample(this)
    this.refreshObjective()
    this.flight.reset()
    this.events.call(introductions[level])
    this.events.cue('deployed')
  }
  has(id: Talent) {
    return this.talents.has(id)
  }
  train(id: Talent) {
    if (!this.inHangar || !equip(this.progress, id)) return false
    const previous = this.has('escort')
    this.talents.clear()
    for (const talent of loadout(this.progress)) this.talents.add(talent)
    if (previous !== this.has('escort')) this.roster.attachEscort(!previous)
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
  /** In the ambush, hitting the field is itself a win condition. When
   * little charge remains or the exposed faces are all stripped, point
   * pilots at that route instead of repeatedly prompting a sealed run. */
  get finishField() {
    const c = this.caps[1]
    if (this.level !== 1 || !c.active || !c.shield || this.phase !== 'combat') return false
    if (c.shield < c.maxShield * 0.145) return true
    for (const p of c.points) if (p.system === 'shield' && p.alive && !p.sealed) return false
    return true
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
    if (this.tickCount === 435 && (this.level === 1 || this.level === 4) && this.caps[1].shield > 0)
      this.events.call('seals')
    this.recorder.sample(this)
    this.record.seconds = this.time
    this.record.carrier = Math.ceil(this.atlas.integrity * 100)
    if (this.roster.tick(dt)) this.events.call('rival')
    this.updateFleet(dt)
    if (this.phase !== 'combat') return
    this.cover.tick()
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
      u.contactCd -= dt
      u.stagger = Math.max(0, u.stagger - dt)
      u.brace = Math.max(0, u.brace - dt)
      u.disrupted = Math.max(0, u.disrupted - dt)
      u.overdrive = Math.max(0, u.overdrive - dt)
      if (this.time - u.lastDamage > SHIELD_DELAY && u.shield < u.maxShield) {
        u.shield = Math.min(u.maxShield, u.shield + dt * Math.min(23, u.maxShield * 0.065 + 2.2))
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
    if (this.phase === 'combat') {
      this.collisions.pairs()
      this.encounter.tick(dt)
    }
    this.combat.tick(dt)
    if (this.level === 4 && this.phase === 'combat') this.checkSiege()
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
    this.gunner.reset()
    this.inputs.clear()
    this.events.cue('repair')
    this.ai.detachPlayer()
    return true
  }
  private directWaves(dt: number) {
    if (!this.roster.hasBay(1)) return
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
      this.fleet.update(c, dt)
      if (this.phase !== 'combat') return
    }
  }

  /** The selected target and the mission marker are independent. */
  pickObjective(origin: Vector3, cap = this.enemy, skip: Hardpoint | null = null): Hardpoint | null {
    // The bridge is a strategic target during the final lance charge.
    // Its destruction also deprives the broadside guns of fire control.
    if (this.level === 4 && cap === this.caps[1] && this.encounter.charging && !cap.coreOpen && !skip) {
      const bridge = cap.find('bridge')
      if (bridge?.vulnerable) return bridge
    }
    let best = Infinity,
      chosen: Hardpoint | null = null
    for (const p of cap.points) {
      if (!p.vulnerable || p === skip) continue
      if (this.level === 1 && cap === this.caps[1] && p.system !== 'shield') continue
      if (!p.required && p.system !== 'core') continue
      const delta = p.p.distanceToSquared(origin)
      const score =
        (delta + (p.sealed ? 100_000_000 : 0)) *
        (p.system === 'shield' ? (cap.shield ? 0.19 : 0.41) : 1) *
        (p.hacked > 0 ? 5 : p.system === 'core' ? 0.06 : p.system === 'battery' ? 0.81 : 1)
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
      tip = this.finishField
        ? cap.inside(this.player.p)
          ? 'Climb out and fire back into the field'
          : 'Finish the shield from outside'
        : cap.inside(this.player.p)
          ? 'Inside field  ·  Hit the generators'
          : 'Drain the field or fly inside to hit generators'
    } else if (this.level === 1) {
      objective = 'Destroy the blockade corvette'
      tip =
        cap.live('shield') > 0
          ? 'Fly inside the shield to hit the generator'
          : !cap.coreOpen
            ? cap.live('battery')
              ? cap.live('engine')
                ? 'Destroy the battery and engines'
                : 'Silence the battery'
              : 'Disable the remaining engines'
            : 'Destroy the exposed reactor'
    } else if (this.level === 2) {
      const n = Number(!this.caps[1].active) + Number(!this.caps[2].active)
      objective = 'Sink the twin carriers  ·  ' + n + ' / 2'
      tip =
        cap.live('shield') > 0
          ? this.encounter.linked
            ? 'Hit bays to stop repairs and launches'
            : 'Destroy generators under the field'
          : !cap.coreOpen
            ? cap.live('hangar')
              ? cap.live('bridge')
                ? 'Disable the launch bay and bridge'
                : 'Disable the launch bay'
              : 'Silence the bridge'
            : 'Destroy the exposed reactor'
    } else if (this.level === 3) {
      objective =
        cap.live('shield') > 0
          ? 'Destroy the shield pylons'
          : !cap.coreOpen
            ? 'Clear the defense rings'
            : 'Strike the trench reactor'
      tip =
        cap.live('shield') > 0
          ? cap.live('shield') + ' of 4 pylons online'
          : !cap.coreOpen
            ? cap.grid +
              ' flak  ·  ' +
              cap.live('battery') +
              ' batteries  ·  ' +
              (cap.grid ? 'Evade pulses' : 'Grid offline')
            : this.encounter.trenchRun
              ? 'Weapons ready  ·  Hit the reactor'
              : 'Fly through the lit trench to rearm'
    } else {
      objective =
        cap.live('shield') > 0
          ? 'Disable the shield generators'
          : !cap.coreOpen
            ? 'Cripple the dreadnought'
            : 'Destroy the flagship core'
      tip =
        cap.live('shield') > 0
          ? cap.live('shield') + ' of 3 emitters  ·  Escort bombers to breach seals'
          : !cap.coreOpen
            ? this.encounter.charging
              ? 'Hit the bridge to stop the lance'
              : cap.live('battery') +
                ' batteries   ·   ' +
                cap.live('engine') +
                ' engines   ·   ' +
                cap.grid +
                ' defenses'
            : cap.find('core')?.seals
              ? 'Cover bombers to breach the core'
              : 'No retreat. Finish the Harbinger.'
    }
    if (cap.recharge > 0 && cap.live('shield')) tip = 'Field down  ·  Destroy generators before reset'
    if (
      this.phase === 'combat' &&
      this.siegeAtRisk &&
      this.level === 4 &&
      cap === this.caps[1] &&
      cap.points.some((part) => part.alive && part.seals > 0)
    )
      tip = 'Final bombers  ·  Keep them alive to break seals'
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

  hurtUnit(
    u: Craft,
    damage: number,
    source: AttackSource,
    from: Vector3,
    mode: Weapon | 'collision',
    surface?: string,
  ) {
    if (!u.alive || damage <= 0 || this.phase !== 'combat') return
    const physical = mode === 'collision'
    // Countermeasures shake off weapons. They don't phase through a keel.
    if (physical ? u.invuln > 0.55 : u.invuln > 0 || u.evadeTime > 0.08) return
    if (u.brace > 0 && !physical) damage *= 0.28
    const byPlayer = source?.type === 'craft' && source.player && u.team !== source.team
    const incoming = damage
    if (byPlayer && mode === 'ion' && u.kind !== 'gunship') {
      u.disrupted = Math.max(u.disrupted, 1.65)
      u.seeking = 0
    }
    if (byPlayer) {
      u.lastPlayerHit = this.time
      if (mode !== 'turret' && mode !== 'collision') u.lastAimedHit = this.time
    }
    u.lastDamage = this.time
    const totalBefore = u.hp + u.shield
    const shield = u.shield > 0
    if (shield) {
      const factor = mode === 'ion' ? (byPlayer ? 2.35 : 1.22) : 1
      const dealt = Math.min(u.shield, damage * factor * (physical ? 0.68 : 1))
      u.shield -= dealt
      damage -= dealt / factor
      u.lastShield = this.time
      u.shieldFlash = 1
      u.lastHitDir.subVectors(from, u.p).normalize()
    }
    if (damage > 0.00001) u.hp = Math.max(0, u.hp - damage)
    u.flash = 1
    if (u.player) {
      if (!physical && source?.type === 'craft' && source.team !== u.team) {
        source.threatGen = u.gen
        source.lastThreat = this.time
      }
      this.recorder.hit(mode, totalBefore - u.hp - u.shield, shield && u.shield === 0)
      this.events.hurt(clamp(incoming / Math.max(85, u.maxShield * 0.67) + 0.1), from, shield)
      if (shield && !u.shield && !physical)
        this.events.notice('Shields down  ·  Break away', 'danger', () => u.alive && !u.shield)
      this.events.cue(physical ? (incoming >= 60 ? 'crash' : 'scrape') : shield ? 'shield' : 'hurt')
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
      if (byPlayer) this.events.confirm(incoming, u.hp <= 0, 'craft')
    }
    if (u.hp > 0) return
    const credit = byPlayer || this.time - u.lastPlayerHit < 3
    const heavy = u.kind === 'gunship'
    this.events.fx('blast', u.p, heavy ? 65 : u.radius * 3.3, u.team)
    this.events.cue(heavy ? 'rupture' : 'explosion', u.p)
    this.cover.casualty(u, this.time - u.lastAimedHit < 3, source?.type === 'craft' ? source : null)
    if (credit && u.team) {
      this.record.kills++
      if (u.ace) {
        this.record.aces++
        this.grant(1, u.elite ? 'Talon down' : 'Ace down')
      }
      if (heavy) {
        this.record.gunships++
        this.grant(2, 'Gunship down')
      }
      if (this.has('link')) this.combat.repair(this.player, 418, 21, 28, 'relay')
    }
    if (u.player) {
      this.recorder.lost(mode, source, surface)
      this.lastBlast.copy(u.p)
      this.record.deaths++
      this.destroyed = true
      this.gunner.reset()
      this.inputs.clear()
      this.ai.detachPlayer()
    }
    this.roster.lose(u)
    if (this.player.target === u) this.flight.lostContact()
  }

  private scaleSiege(source: AttackSource, damage: number) {
    if (source?.type !== 'craft' || source.player) return damage
    if (source.team) return damage * (this.level === 4 ? 0.3 : this.level === 1 ? 0.46 : 0.405)
    // Formation flights get their largest window while a pilot actively
    // clears the enemy screen. With every defender gone there are many
    // more pilots available to attack, even between directed salvos.
    if (this.level === 1) return damage * (this.cover.dominance ? 0.37 : this.cover.coverRun ? 0.59 : 0.39)
    return damage * (this.cover.coverRun ? 0.65 : 0.52)
  }

  /** The shield and the hardpoints have separate hit ledgers. This path is
   * reached only when a swept shot actually enters a live ellipsoid. A
   * killing hit is consumed at the boundary, including its area damage. */
  damageShield(c: Capital, damage: number, source: AttackSource, mode: Weapon, at: Vector3) {
    if (this.phase !== 'combat' || !c.active || c.shield <= 0) return
    const dealt = Math.min(c.shield, this.scaleSiege(source, damage))
    c.shield -= dealt
    c.shieldFlash = 1
    c.toLocal(at, c.impact).divide(c.shieldSize).normalize()
    this.events.fx('shield', at, Math.min(63, 8 + damage * 0.086), c.team)
    if (c.team) this.recorder.energy[source?.type === 'craft' ? (source.player ? 0 : 1) : 2] += dealt
    if (source?.type === 'craft' && source.player) {
      this.events.confirm(dealt, false, 'shield')
      if (
        (mode === 'bomb' || mode === 'cluster') &&
        !(this.level === 1 && c === this.caps[1]) &&
        this.time - this.flight.lastArmorHint > 6
      ) {
        this.flight.lastArmorHint = this.time
        this.events.notice(
          'Field absorbed bomb  ·  Fly inside to hit modules',
          'normal',
          () => c.active && c.shield > 0 && !c.inside(this.flight.sightOrigin),
        )
      }
    }
    if (!c.shield) this.shieldDown(c)
  }

  private shieldDown(c: Capital) {
    c.shield = 0
    c.shieldFlash = 0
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
    c.recharge = c.capacity > 0 ? FIELD_RESET : 0
    this.events.cue('collapse', c.p)
    if (c.team) this.events.call(c.recharge ? 'reset' : 'permanent')
    this.events.notice(
      c.name + (c.recharge ? ' field down  ·  Reboot in 30s' : ' field disabled permanently'),
      c.team ? 'reward' : 'danger',
      c.recharge ? () => c.active && c.recharge > 0 : undefined,
    )
    this.refreshObjective()
  }

  /** Damage at a physical contact already inside the field. */
  damageCapital(
    c: Capital,
    point: Hardpoint | null,
    damage: number,
    source: AttackSource,
    mode: Weapon,
    at: Vector3,
    chain = 0,
  ) {
    if (this.phase !== 'combat' || !c.active) return
    // Credit the pilot for a captured battery's kill while preserving the
    // actual weapon platform in the flight recorder.
    const player =
      (source?.type === 'craft' && source.player) ||
      (source?.type === 'system' && source.cap === c && source.hacked > 0)
    if (point && point.cap !== c) point = null
    damage = this.scaleSiege(source, damage)
    if (!point?.vulnerable) {
      const chip = damage * (mode === 'bomb' ? 0.64 : 0.24)
      const before = c.hull
      this.bleed(c, chip)
      const dealt = before - c.hull
      if (dealt > 0) {
        if (c.team) this.recorder.plating[source?.type === 'craft' ? (source.player ? 0 : 1) : 2] += dealt
        if (player) this.events.confirm(dealt, !c.active, 'hull')
        if (player || dealt >= 9) c.scar(at, dealt)
      }
      if (player || dealt >= 9) this.events.fx('spark', at, clamp(2 + Math.sqrt(dealt) * 0.71, 2, 23), c.team)
      if (player && this.time - this.flight.lastArmorHint > 5 && (point?.system === 'core' || !dealt)) {
        this.flight.lastArmorHint = this.time
        this.events.notice(
          c.holding && c.remaining() === 0
            ? 'Core secured  ·  Force Harbinger to jump'
            : c.coreOpen
              ? 'Finish the exposed core'
              : this.finishField
                ? 'Hull breached  ·  Drain the field outside'
                : 'Reactor armored  ·  Target the defenses',
        )
      }
      return
    }
    // Atlas and allied bombers remove the final layers of
    // a flagship's armor. A player can work on the exposed face in parallel,
    // but no amount of pilot fire, overkill or arcing can break the seals.
    if (point.seals > 0) {
      const siege =
        source?.team === 0 &&
        !player &&
        (source.type === 'system' ? source.cap === this.atlas : mode === 'bomb')
      if (siege) {
        point.seals--
        this.recorder.seals++
        point.breachFlash = 1.5
        this.events.fx('shock', point.p, point.radius * 2.25, 0)
        this.events.fx('chain', source.p, 3.4, 0, point.p)
        this.events.cue('seal', point.p)
        if (point.seals === 0) {
          this.events.notice(
            'Fleet breach  ·  ' + point.designation + ' open',
            'reward',
            () => !!point?.alive && !point.sealed,
          )
          if (point.hp > damage) this.events.call(point.system === 'core' ? 'pierce' : 'opened')
        }
      }
      if (player && point.sealed) this.cover.requestRun(point)
      if (player && point.sealed && this.time - this.flight.lastArmorHint > 5) {
        this.flight.lastArmorHint = this.time
        this.events.notice(
          this.finishField
            ? 'Seal intact  ·  Fire from outside the shield'
            : 'Seal intact  ·  Escort allied bombers',
          'danger',
        )
      }
      damage = Math.min(damage, Math.max(0, point.hp - point.protectedHP))
      if (damage <= 0) return
    }
    if (player) point.lastPlayerHit = this.time
    const sabotage =
      player && c.team && this.has('hack') && mode !== 'laser' && mode !== 'turret' && mode !== 'lance'
    if (sabotage && (point.system === 'defense' || point.system === 'battery')) {
      if (point.hp <= point.maxHp * 0.75 && point.hacked <= 0) {
        this.fleet.interrupt(point)
        point.hacked = 12
        point.timer = 0.36
        point.charge = 0
        this.events.notice(
          'False orders  ·  Turret captured',
          'reward',
          () => !!point?.alive && point.hacked > 0,
        )
        this.events.call('captured')
        this.events.fx('fleet', point.p, 110, 0)
      }
      // Keep the captured gun intact through the triggering salvo. Primary
      // fire can still finish it immediately if it is the final objective.
      if (point.hacked > 11.5) damage = Math.min(damage, Math.max(0, point.hp - 1))
    }
    const dealt = Math.min(damage, point.hp)
    if (c.team) this.recorder.damage(source, dealt, mode, chain)
    point.hp -= dealt
    if (player && point.sealed) this.cover.requestRun(point)
    point.flash = 1
    c.flash = 0.42
    if (player) this.events.confirm(dealt, point.hp <= 0, 'system')
    this.events.fx('spark', at, Math.min(23, damage * 0.075 + 4), c.team)
    // This hit really landed on the hull. A generator is also a physical
    // mount, and damage to its housing transfers a little into the deck.
    this.bleed(c, dealt * (point.system === 'shield' ? 0.24 : c === this.atlas ? 0.81 : 0.74))
    if (point.hp > 0 || !c.active) return
    const credit = player || this.time - point.lastPlayerHit < 4
    this.fleet.interrupt(point)
    point.destroyedAt = this.time
    point.charge = point.trackingPilot = point.muzzleFlash = point.burst = point.salvo = 0
    this.clearedSystems++
    this.encounter.destroyed(point)
    if (!c.team && point.system !== 'shield') {
      this.events.notice('Atlas  ·  ' + point.designation + ' lost', 'danger')
      this.highAlert = 7
    }
    if (point.system === 'hangar') {
      if (c.team && !this.roster.hasBay(1)) {
        this.events.notice('Last bay down  ·  Enemy launches stopped', 'reward')
        this.events.call('cutOff')
      } else if (!c.team) this.events.call('atlasBay')
    }
    this.events.fx('system', point.p, point.radius * 1.65, c.team)
    this.events.cue('rupture', point.p)
    if (credit && c.team) {
      this.record.systems++
      if (player) this.cover.suppress(point)
      this.grant(point.system === 'core' ? 2 : 1, point.designation + ' destroyed')
      if (this.has('link')) this.combat.repair(this.player, 500, 32, 38, 'relay')
    }
    const selected = this.player.target === point
    if (selected) this.flight.clearLock()
    if (point.system === 'core') {
      this.sink(c)
      return
    }
    if (point.system === 'shield') {
      const wasUp = c.shield > 0
      c.loseEmitter()
      if (c.team && c.capacity && c.remaining() > 0) this.events.call('reduced')
      if (!c.capacity) {
        if (wasUp) this.shieldDown(c)
        else {
          if (c.team) this.events.call('permanent')
          this.events.notice(c.name + ' field disabled permanently', c.team ? 'reward' : 'danger')
        }
        if (this.phase !== 'combat') return
      }
    }
    if (c.team && point.system === 'defense' && c.remaining() > 0) {
      if (!c.live('defense')) this.events.call('flak')
      else if (!c.grid && !point.ventral) this.events.call('topside')
    }
    if (
      c.team &&
      point.system === 'engine' &&
      !c.live('engine') &&
      c.remaining() > 0 &&
      !(c === this.caps[1] && this.level === 4)
    )
      this.events.call('coasting')
    if (c === this.caps[1] && this.level === 4 && point.system === 'engine' && !c.live('engine'))
      this.events.call('pinned')
    if (!c.team && c.points.every((pt) => pt.hp <= 0 || pt.system === 'core')) {
      c.coreOpen = true
      this.events.notice('Atlas reactor exposed', 'danger')
    }
    if (c.team && !c.coreOpen && c.remaining() === 0) {
      if (!c.holding) this.expose(c)
      else if (point.required)
        this.events.notice('Sable disabled  ·  Force Harbinger to jump', 'reward', () => c.holding)
    }
    if (c.team && credit && this.has('breach')) this.bleed(c, damage - dealt + c.maxHull * 0.08)
    if (c.team && credit && chain < 2 && this.has('cascade') && c.active) {
      // Arc kills can propagate once more at half power. The depth limit
      // bounds secondary effects even inside the most crowded trench.
      let nearest: Hardpoint | null = null,
        second: Hardpoint | null = null
      let d0 = 1770 * 1770,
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
  private expose(c: Capital, afterJump = false) {
    c.coreOpen = true
    c.shield = 0
    // The jump already has a spoken order. Use a visual confirmation
    // there. Other secondary hulls get a shorter callout.
    if (afterJump) this.events.notice('Sable reactor exposed', 'reward')
    else {
      const secondary =
        this.level === 2 ? this.caps[1].active && this.caps[2].active : this.level === 4 && c === this.caps[2]
      this.events.call(c.station ? 'trench' : secondary ? 'exposed' : 'core')
    }
    const core = c.find('core')
    if (core) this.events.fx('shock', core.p, core.radius * 3.4, 1)
  }
  private arc(from: Hardpoint, to: Hardpoint, depth: number) {
    if (!to.vulnerable || this.phase !== 'combat') return
    this.events.fx('chain', from.p, 4.6, 0, to.p)
    this.damageCapital(from.cap, to, depth ? 165 : 330, this.player, 'turret', to.p, depth + 1)
  }
  bleed(c: Capital, dmg: number) {
    if (!c.active || this.phase !== 'combat') return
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
    this.events.fx('core', c.p, c.bound * 0.392, c.team)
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
      this.recorder.sample(this, true)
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
  /** There are no phantom reserve launches. If the last actual siege ship
   * and its launch bay have been lost, never strand a pilot at an unbreakable
   * reactor. A bomb still in flight gets its chance to finish the breach. */
  private checkSiege() {
    const flagship = this.caps[1]
    if (this.roster.hasBay(0) || (this.atlas.live('battery') && this.atlas.live('bridge'))) return
    let sealed = false
    for (const p of flagship.points) if (p.alive && p.seals) sealed = true
    if (!sealed) return
    if (!this.siegeAtRisk) {
      this.siegeAtRisk = true
      this.events.call('lastWing')
      this.events.notice('Last strike wing  ·  Keep our bombers alive', 'danger')
    }
    for (const u of this.roster.teams[0]) if (u.alive && !u.player && u.kind === 'bomber') return
    for (const q of this.ordnance.active) if (!q.team && !q.player && q.mode === 'bomb') return
    this.withdrawn = true
    this.events.call('withdraw')
    this.phase = 'finale'
    this.elapsed = 0
    this.finale = this.atlas
    this.focus.copy(this.atlas.p)
    this.primary = 'Strike wing lost'
    this.detail = 'Armor intact  ·  Fall back'
    this.inputs.clear()
    this.recorder.sample(this, true)
    this.commitOutcome()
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
      temp.y -= s * s * c.bound * 0.004
      if (s > 1.3) {
        const sign = (c.station || c.kind === 'atlas' ? scrap.x : scrap.z) > 0 ? 1 : -1
        const slip = sign * c.bound * (0.036 * s + 0.18 * clamp((s - 2) / 3))
        temp.x += (c.c * 0.58 + c.s) * slip
        temp.z += (c.c - c.s * 0.58) * slip
      }
      this.events.fx('blast', temp, (0.04 + this.rng() * 0.14) * c.bound, c.team)
      if (this.rng() < 0.36) this.events.cue('explosion', temp)
    }
    if (s >= 2.62 && s - dt < 2.62) {
      this.events.fx('core', c.p, c.bound * 0.91, c.team)
      this.events.fx('shock', c.p, c.bound * 2.5, c.team)
      this.events.cue('detonate')
    }
  }
  private finishScene(dt: number) {
    for (const c of this.caps) if (c.sinking > 0) this.breakup(c, dt)
    if (!this.withdrawn && this.elapsed >= 2.94 && this.elapsed - dt < 2.94)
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
        scrap.x += (this.rng() - 0.5) * c.shieldSize.x
        scrap.y += (this.rng() - 0.2) * c.shieldSize.y
        this.events.fx('chain', temp, 14 + this.elapsed * 7, 0, scrap)
      }
    } else if (!c.jumped) {
      c.jumped = true
      c.visible = c.active = false
      this.events.fx('jump', c.p, c.bound * 0.79, 0)
      this.events.cue('detonate')
      this.events.call('corvette')
    }
    if (this.elapsed >= JUMP_TIME) {
      const picket = this.caps[2]
      picket.holding = false
      // Respect damage from early strafing. The reactor is the only
      // interlock. It can open on the very first frame after the jump.
      if (!picket.remaining()) this.expose(picket, true)
      // No free shot from an elapsed timer while holding formation.
      const battery = picket.find('battery')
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
