import type { AttackSource, Weapon } from './actors'
import type { Battle } from './battle'
import { talonName } from './airCover'

type Cause = Weapon | 'collision'
const causes: Record<Cause, string> = {
  collision: 'Collision',
  laser: 'Cannon fire',
  missile: 'Missile',
  bomb: 'Glide bomb',
  ion: 'Ion burst',
  barrage: 'Rocket',
  flak: 'Flak',
  cluster: 'Cluster charge',
  turret: 'Turret fire',
  lance: 'Lance',
}
function sourceName(source: AttackSource, surface?: string) {
  if (surface) return surface
  if (!source) return ''
  if (source.type === 'system') return source.cap.name
  return source.elite
    ? talonName(source)
    : source.team
      ? (source.ace ? 'Ace ' : '') + source.spec.name
      : 'Friendly ' + source.spec.frame
}
const capacity = 1536
export class Recorder {
  readonly time = new Float32Array(capacity)
  readonly carrier = new Float32Array(capacity)
  readonly screen = new Float32Array(capacity)
  readonly shield = new Float32Array(capacity)
  readonly hull = new Float32Array(capacity)
  readonly kills = new Uint16Array(capacity)
  readonly salvos = new Uint16Array(capacity)
  readonly loss = new Uint16Array(capacity)
  readonly hits = new Float32Array(4)
  readonly energy = new Float32Array(3)
  readonly plating = new Float32Array(3)
  readonly siege = new Float32Array(3)
  readonly weapons = new Float32Array(4)
  releases = 0
  guided = 0
  release(guided: boolean) {
    this.releases++
    if (guided) this.guided++
  }
  private step = 1
  count = 0
  seals = 0
  breaks = 0
  reflected = 0
  shaken = 0
  outflown = 0
  impacts = 0
  finisher = ''
  // Condense old samples in place for very long flights. The history has a
  // fixed ceiling, and updates never allocate or retain entity references.
  sample(b: Battle, force = false) {
    let n = this.count
    if (!force && n && b.time + 1e-6 < this.time[n - 1] + this.step - 0.001) return
    if (force && n && b.time - this.time[n - 1] < 0.008) n--
    if (n >= capacity) {
      for (const track of [
        this.time,
        this.carrier,
        this.screen,
        this.shield,
        this.hull,
        this.kills,
        this.salvos,
        this.loss,
      ]) {
        for (let i = 1; i < n / 2; i++) track[i] = track[i * 2]
      }
      this.step *= 2
      n = capacity / 2
    }
    const p = b.player
    this.time[n] = b.time
    this.carrier[n] = b.atlas.integrity
    this.screen[n] = b.atlas.shield / b.atlas.maxShield
    this.shield[n] = p.alive ? p.shield / p.maxShield : 0
    this.hull[n] = p.alive ? p.ratio : 0
    this.kills[n] = b.record.kills
    this.salvos[n] = b.cover.volleys
    this.loss[n] = b.record.deaths
    this.count = n + 1
  }
  hit(mode: Cause, amount: number, broken: boolean) {
    const group =
      mode === 'collision'
        ? 3
        : mode === 'flak' || mode === 'turret'
          ? 2
          : mode === 'missile' || mode === 'bomb' || mode === 'barrage'
            ? 1
            : 0
    this.hits[group] += amount
    if (broken) this.breaks++
    if (group === 3) this.impacts++
  }
  lost(mode: Cause, source: AttackSource, surface?: string) {
    const name = sourceName(source, surface)
    this.finisher = causes[mode] + (name ? '  ·  ' + name : '')
  }
  damage(source: AttackSource, amount: number, mode: Weapon, chain: number) {
    if (source?.type === 'craft' && source.player) {
      const channel = chain || mode === 'lance' ? 3 : mode === 'turret' ? 2 : mode === 'laser' ? 0 : 1
      this.weapons[channel] += amount
    }
    this.siege[source?.type === 'craft' ? (source.player ? 0 : 1) : 2] += amount
  }
}
