import { visible } from './aim'
import type { Craft } from './actors'
import type { Battle } from './battle'
import type { Hardpoint } from './capital'

export const COVER_COST = 2
export const BOMBER_REACH = 2950
export const RELAY_REACH = 4530
export const TALON_SLOTS = [7, 10, 14] as const
export function talonName(u: Craft) {
  return u.slot === 7 ? 'Talon One' : u.slot === 10 ? 'Talon Two' : 'Talon Three'
}

/** Air superiority supports siege pilots. Talon pilots take over three of
 * the ordinary interceptor slots. A kill removes that ace for the whole
 * sortie wave, even after a standard replacement comes through the bay. */
export class AirCover {
  private squad = 0
  private waveCredit = 0
  rallies = 0
  lastRally = -45
  private sortieAt = 0
  private lastVolley = -25
  private refit = 17
  private nextStrike = 0
  private marker: Hardpoint | null = null
  private expires = 0
  get request() {
    return this.marker?.sealed && this.marker.vulnerable && this.b.time < this.expires ? this.marker : null
  }
  /** Show the nearest *actual* bomber committed to a sealed objective.
   * A pilot can change targets to fight its pursuers without losing sight
   * of that approach. No credit for a parked, diverted or destroyed wing. */
  get escort() {
    const b = this.b
    if (b.level !== 4 && b.level !== 1) return null
    const t = b.player.target
    const mark = this.request ?? (t?.type === 'system' && t.sealed ? t : null)
    if (!mark?.vulnerable || !mark.cap.active) return null
    let leader: Craft | null = null,
      best = Infinity
    for (const u of b.roster.teams[0]) {
      if (!u.alive || u.player || u.kind !== 'bomber' || u.target !== mark) continue
      const dist = u.p.distanceToSquared(mark.p)
      if (dist < best) {
        leader = u
        best = dist
      }
    }
    return leader
  }
  get pursuer() {
    const leader = this.escort
    if (!leader) return null
    let attacker: Craft | null = null,
      best = 1300 ** 2
    for (const u of this.b.roster.teams[1]) {
      if (!u.alive || u.target !== leader || u.targetGen !== leader.gen) continue
      const d = u.p.distanceToSquared(leader.p)
      if (d < best) {
        attacker = u
        best = d
      }
    }
    return attacker
  }
  /** A pilot who has stripped a sealed face can call in the siege wing.
   * This is a route for two actual bombers, not another source of damage. */
  requestRun(t: Hardpoint) {
    if (!t.sealed || !t.vulnerable || t === this.request) return
    this.marker = t
    this.expires = this.b.time + 68
    this.b.events.notice(
      'Seal marked  ·  Cover incoming bombers',
      'normal',
      () => this.request === t && !this.b.finishField,
    )
  }
  /** A broken turret creates the same opportunity as clearing an escort.
   * Count only the pilot's actual finish, never a called-in salvo. */
  suppress(t: Hardpoint) {
    if (t.system === 'core') return
    const opening = t.system === 'defense' || t.system === 'hangar'
    this.clearAt = Math.max(this.clearAt, this.b.time + (opening ? 29 : 17))
    this.earn(opening ? COVER_COST : 1)
  }
  charge = 0
  volleys = 0
  deployed = 0
  losses = 0
  downed = 0
  lastShot = -15
  relays = 0
  awaitingWing = false
  dominance = false
  earned = 0
  private patrolAt = 0
  private clearAt = -100
  private clearReported = false
  private nextPass = 0
  get coverRun() {
    return this.dominance || this.b.time < this.clearAt
  }
  get nextPassIn() {
    return this.dominance ? Math.max(0, this.nextPass - this.b.time) : Infinity
  }
  get nextWave() {
    if (!this.b.roster.hasBay(1)) return Infinity
    return Math.max(0, this.sortieAt - this.b.time)
  }
  get untilShot() {
    return Math.max(this.cooldown, this.nextStrike - this.b.time, 0)
  }
  constructor(private readonly b: Battle) {
    this.sortieAt = b.level === 1 ? 32 : b.level === 4 ? 18 : 24
  }
  get strength() {
    let n = 0
    for (const id of TALON_SLOTS) if (this.squad & (1 << id)) n++
    return n
  }
  /** Only live contacts can be pursued. The rest of a wave may still
   * be waiting on a bay when its three reserve slots are assigned. */
  get airborne() {
    if (!this.squad) return 0
    let n = 0
    for (const id of TALON_SLOTS) {
      const u = this.b.roster.teams[1][id]
      if (u.alive && u.elite && this.squad & (1 << id)) n++
    }
    return n
  }
  get cooldown() {
    return Math.max(0, this.lastVolley + this.refit - this.b.time)
  }
  get ready() {
    return this.charge >= COVER_COST
  }
  get source() {
    if (this.b.atlas.live('battery') && this.b.atlas.live('bridge')) return 'Atlas'
    return 'Bombers'
  }
  private scramble() {
    const g = this.b
    for (const slot of TALON_SLOTS) this.squad |= 1 << slot
    this.deployed++
    this.waveCredit = 0
    this.sortieAt = g.time + (g.level === 4 ? 103 : 126)
    const full = TALON_SLOTS.every((slot) => g.roster.teams[1][slot].alive)
    if (TALON_SLOTS.some((slot) => g.roster.teams[1][slot].alive))
      g.events.call(this.deployed % 2 || !full ? 'talon' : 'elites')
    g.events.notice('Talon squadron  ·  Protect our bombers', 'danger')
  }
  private track() {
    const g = this.b
    for (const id of TALON_SLOTS) {
      const u = g.roster.teams[1][id]
      if (!(this.squad & (1 << id)) || !u.alive || u.elite) continue
      // Preserve damage when the interceptor switches from patrol to attack.
      u.elite = u.ace = true
      u.maxHp = Math.round(u.spec.hull * 2.18)
      u.maxShield = Math.round(u.spec.shield * 2.23)
      u.hp += u.maxHp - u.spec.hull
      u.shield += u.maxShield - u.spec.shield
      u.decision = u.breakTime = u.secondaryCd = 0
      u.overdrive = 6
      u.shieldFlash = 1
      g.events.fx('boost', u.p, 32, u.team)
    }
  }

  casualty(u: Craft, pilotCredit: boolean, killer: Craft | null) {
    if (!u.team && killer?.elite) this.losses++
    if (u.elite) {
      this.squad &= ~(1 << u.slot)
      if (pilotCredit) {
        this.downed++
        this.waveCredit++
      }
      if (!this.squad) {
        // A pilot who helped clear Talon opens a short window for an
        // immediate follow-up. This never creates free ships or fake hits.
        const rallied = this.waveCredit > 0 && this.rally()
        this.b.events.notice(
          rallied ? 'Talon down  ·  Bombers rearmed' : 'Talon squadron neutralized',
          'reward',
        )
        this.b.events.call(this.deployed % 2 ? 'cleared' : 'another')
        this.sortieAt = Math.max(this.sortieAt, this.b.time + 67)
      }
    }
    if (!u.team || !pilotCredit) return
    const points = u.elite || u.ace || u.kind === 'gunship' ? COVER_COST : 1
    this.earned += points
    this.clearAt = Math.min(this.b.time + 45, Math.max(this.clearAt, this.b.time) + points * 11)
    this.earn(points)
  }
  private rally() {
    let n = 0
    for (const ship of this.b.roster.teams[0]) {
      if (ship.player || !ship.alive || ship.kind !== 'bomber') continue
      ship.overdrive = Math.max(ship.overdrive, 14)
      ship.ammo = ship.spec.payload
      ship.secondaryCd = Math.min(ship.secondaryCd, 0.38)
      ship.reload = 0
      this.b.events.fx('fleet', ship.p, 32, 0)
      n++
    }
    if (n === 0) return false
    this.rallies++
    this.lastRally = this.b.time
    this.lastVolley = -25
    return true
  }
  save() {
    this.earn(1)
  }
  private earn(count: number) {
    const wasReady = this.ready
    this.charge = Math.min(COVER_COST * 2, this.charge + count)
    if (!wasReady && this.ready) {
      this.nextStrike = this.b.time + 1.25
      this.b.events.cue('acquired')
    }
  }
  private target(): Hardpoint | null {
    // Prioritize a selected objective. A pilot busy fighting an ace can let
    // flight control pick the closest required mount on the current hull.
    const g = this.b,
      t = g.player.target
    if (t?.type === 'system' && t.vulnerable && t.team) return t
    return this.request ?? (g.objective?.vulnerable ? g.objective : g.pickObjective(g.player.p))
  }
  private volley() {
    const g = this.b
    const t = this.target()
    if (!t) return
    let support: Craft | Hardpoint | null = g.atlas.live('bridge') ? g.atlas.find('battery') : null
    // A full reserve buys a long-range launch against Harbinger. The
    // attacking wing has to exist and reach its release point first.
    let relay = false
    if (t.cap.shield) {
      // A clear shot by a real allied bomber inside the field takes priority
      // over an Atlas salvo that would splash on the outside.
      let near = 1240 ** 2
      for (const wing of g.roster.teams[0]) {
        if (!wing.alive || wing.player || wing.kind !== 'bomber') continue
        const d = wing.p.distanceToSquared(t.p)
        if (d >= near || !t.cap.inside(wing.p) || !visible(wing.p, t, g.caps)) continue
        support = wing
        near = d
      }
    }
    if (!support) {
      const extended = this.charge >= 2 * COVER_COST && t.cap.kind === 'dreadnought'
      let best = (extended ? RELAY_REACH : BOMBER_REACH) ** 2
      for (const u of g.roster.teams[0]) {
        if (!u.alive || u.player || u.kind !== 'bomber') continue
        const d = u.p.distanceToSquared(t.p)
        if (d < best) {
          best = d
          support = u
          relay = d > BOMBER_REACH ** 2
        }
      }
    }
    this.awaitingWing = !support
    if (!support) return
    this.charge -= relay ? 2 * COVER_COST : COVER_COST
    if (relay) this.relays++
    this.volleys++
    this.lastVolley = this.lastShot = g.time
    const capital = support.type === 'system'
    const heavy = t.cap.kind === 'dreadnought' && t.cap.shield === 0
    // Once the flagship shield is down, bombers can use shorter attack
    // runs on the naked deck. Killing threats keeps these salvos coming.
    this.refit = heavy && g.level === 4 ? 19 : g.level === 1 && t.cap.kind === 'corvette' ? 21 : 17
    g.events.notice(
      (capital ? 'Atlas' : relay ? 'Long-range' : 'Bomber') + ' salvo  ·  ' + t.designation,
      'reward',
    )
    if (this.volleys % 2) g.events.call(capital && this.dominance ? 'volley' : 'salvo')
    g.events.cue('salvo')
    // Fleet salvos obey the same barrier as every other shot. A designated
    // attack on a shielded target softens the field for the whole wing.
    if (!t.cap.shield || t.cap.inside(support.p)) t.lastPlayerHit = g.time
    g.fleet.strike(support, t.cap, t, capital ? (heavy ? 2460 : 1930) : heavy ? 4990 : 3960, capital ? 17 : 9)
  }

  tick() {
    const g = this.b
    const liveBay = g.roster.hasBay(1)
    if (liveBay && !this.squad && g.time >= this.sortieAt) this.scramble()
    if (this.squad) {
      if (!liveBay) for (const id of TALON_SLOTS) if (!g.roster.teams[1][id].alive) this.squad &= ~(1 << id)
      if (this.squad) this.track()
    }
    if (g.time >= this.patrolAt) {
      this.patrolAt = g.time + 0.33
      // Once the last launch bay is gone, a fighter pilot must still be
      // able to finish the operation after the last target disappears.
      // Sustained numerical control allows repeated real allied strikes.
      const hostile = g.roster.slots(1, false)
      const friendly = g.roster.slots(0, false)
      const advantage = !liveBay && hostile <= 7 && friendly >= hostile + 3
      if (advantage && !this.dominance) {
        this.nextPass = g.time + 5
        this.rally()
        g.events.notice('Air superiority  ·  Fleet on attack runs', 'reward')
      }
      if (!this.clearReported && !liveBay && hostile === 0 && g.roster.count(0, 'bomber') > 0) {
        this.clearReported = true
        g.events.call('airControl')
      }
      this.dominance = advantage
      if (advantage && g.time >= this.nextPass) {
        this.earn(COVER_COST)
        this.nextPass = g.time + 20
      }
    }
    if (this.ready && !this.cooldown && g.time >= this.nextStrike) {
      this.nextStrike = g.time + 0.5
      this.volley()
    }
  }
}
