import type { Craft } from './actors'
import type { Battle } from './battle'
import type { Hardpoint } from './capital'

export const COVER_COST = 3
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
  private refit = 23
  private nextStrike = 0
  charge = 0
  volleys = 0
  deployed = 0
  losses = 0
  downed = 0
  lastShot = -15
  relays = 0
  awaitingWing = false
  get nextWave() {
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
  get cooldown() {
    return Math.max(0, this.lastVolley + this.refit - this.b.time)
  }
  get ready() {
    return this.charge >= COVER_COST
  }
  get source() {
    if (this.b.atlas.live('battery')) return 'Atlas'
    return 'Bombers'
  }
  private scramble() {
    const g = this.b
    for (const slot of TALON_SLOTS) this.squad |= 1 << slot
    this.deployed++
    this.waveCredit = 0
    this.sortieAt = g.time + (g.level === 4 ? 103 : 126)
    g.events.call(this.deployed % 2 ? 'talon' : 'elites')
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
    this.earn(u.elite || u.kind === 'gunship' ? 3 : u.ace ? 2 : 1)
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
    return g.objective?.vulnerable ? g.objective : g.pickObjective(g.player.p)
  }
  private volley() {
    const g = this.b
    const t = this.target()
    if (!t) return
    let support: Craft | Hardpoint | null = g.atlas.find('battery')
    // A full reserve buys a long-range launch against Harbinger. Pilots
    // still need a living bomber within reach, even with six charges.
    let relay = false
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
    this.refit = heavy ? 14 : 23
    g.events.notice((capital ? 'Atlas' : relay ? 'Long-range' : 'Bomber') + ' salvo  ·  ' + t.name, 'reward')
    if (this.volleys % 2) g.events.call(capital && this.volleys % 4 === 1 ? 'volley' : 'salvo')
    g.events.cue('salvo')
    g.events.fx('beam', support.p, capital ? 17 : 9, 0, t.p)
    g.events.fx('system', t.p, t.radius, 1)
    t.lastPlayerHit = g.time
    // The salvo comes from a surviving ally. It also pierces a single
    // flagship seal, using the same rules as a normal siege run.
    g.damageCapital(
      t.cap,
      t,
      capital ? (heavy ? 2820 : 1580) : heavy ? 5900 : 3100,
      support,
      capital ? 'turret' : 'torpedo',
      t.p,
    )
  }
  tick() {
    const g = this.b
    if (!this.squad && g.time >= this.sortieAt) this.scramble()
    if (this.squad) this.track()
    if (this.ready && !this.cooldown && g.time >= this.nextStrike) {
      this.nextStrike = g.time + 0.5
      this.volley()
    }
  }
}
