import { Vector3 } from 'three'
import { flakLine, flakRange } from './aim'
import { clearRun } from './approach'
import { gunRange } from './arsenal'
import type { Battle } from './battle'
import type { Capital, Hardpoint } from './capital'
import { type Level, type ShipClass, ships } from './data'
import { CapitalTrace } from './trace'

/** A one-sortie designation, independent of the campaign and mission orders.
 * Store IDs so a blueprint can never become a target in the live simulation. */
export class LaunchTarget {
  private choice?: { level: Level; ship: number; point: number; label: string; direction?: Vector3 }
  get label() {
    return this.choice?.label || ''
  }
  clear() {
    this.choice = undefined
  }
  marked(p: Hardpoint) {
    const a = this.choice
    return !!a && a.level === p.cap.level && a.ship === p.cap.index && a.point === p.id
  }
  toggle(p: Hardpoint, direction?: Vector3) {
    if (this.marked(p)) this.clear()
    else if (p.team && p.vulnerable)
      this.choice = {
        level: p.cap.level,
        ship: p.cap.index,
        point: p.id,
        direction: direction?.clone(),
        label: p.cap.name + ' · ' + p.designation,
      }
  }
  resolve(b: Battle) {
    const a = this.choice
    if (!a || a.level !== b.level) return null
    const cap = b.caps[a.ship]
    if (cap?.active && cap.team) for (const p of cap.points) if (a.point === p.id && p.vulnerable) return p
    return null
  }
  apply(b: Battle) {
    if (!this.choice) return
    const p = this.resolve(b),
      direction = this.choice.direction
    this.clear()
    if (p) {
      b.flight.target(p)
      // Re-evaluate with the launch hull and current field state. Switching
      // to a wider airframe can close a gap seen in the dry blueprint.
      if (direction && b.settings.hints) {
        const lane = new AttackLane()
        lane.probe(p, direction, b.player.kind, b.caps)
        if (lane.state === 'clear') b.flight.approach.plan(p, lane.start.p, lane.range)
      }
      b.events.notice(
        p.cap.name + ' · ' + p.designation + ' marked',
        'reward',
        () => b.player.target === p && p.vulnerable,
      )
    } else b.events.notice('Mark offline  ·  Mission target restored')
  }
}

/** Inspect the line perpendicular to the screen in the orthographic viewer.
 * Report a possible firing position rather than a prediction of future damage.
 * A firing line is safe to reach only if the hull and protrusions are clear.
 * A shot is clear only if the selected mount is the FIRST swept contact. */
export class AttackLane {
  readonly point = new Vector3()
  readonly cover: Hardpoint[] = []
  readonly start = { p: new Vector3(), radius: 0 }
  private readonly contact = { p: this.point, radius: 0 }
  private readonly offset = new Vector3()
  private readonly ray = new Vector3()
  private readonly trace = new CapitalTrace()
  range = 0
  depth = 0
  state: 'clear' | 'blocked' | 'tight' | 'offline' = 'offline'

  probe(p: Hardpoint, local: Vector3, kind: ShipClass, fleet: Capital[]) {
    this.range = this.depth = this.cover.length = 0
    this.state = 'offline'
    if (!p.alive) return
    const c = p.cap,
      air = ships[kind]
    const { start, offset, ray, point } = this
    this.contact.radius = start.radius = air.radius
    // Rotate a direction, not a position. The actual ship may have turned
    // or moved a long way since the briefing blueprint was assembled.
    ray.set(c.c * local.x + c.s * local.z, local.y, -c.s * local.x + c.c * local.z).normalize()
    const far = c.bound * 2 + 80
    start.p.copy(p.p).addScaledVector(ray, far)
    offset.copy(ray).multiplyScalar(-far)
    if (c.shield > 0) this.depth = Math.max(0, (1 - c.shieldCast(start.p, offset)) * far)
    const preferred = Math.min(850, gunRange(kind) * 0.78)
    const standOff = c.shield > 0 ? Math.min(this.depth - air.radius - 16, preferred) : preferred
    if (standOff < p.radius + air.radius + 18) {
      this.state = 'tight'
      return
    }
    this.range = standOff
    point.copy(p.p).addScaledVector(ray, standOff)
    start.p.copy(p.p).addScaledVector(ray, Math.max(this.depth + 64, standOff + 395))
    offset.subVectors(p.p, point)
    this.state = 'blocked'
    if (!clearRun(start, point, fleet, 3)) return
    if (!this.trace.sweep(fleet, point, offset, 1, 0) || this.trace.part !== p) return
    this.state = 'clear'
    for (const cap of fleet) {
      if (!cap.active || !cap.team) continue
      const limit = flakRange(cap) ** 2
      for (const gun of cap.points) {
        if (gun.system !== 'defense' || !gun.alive || gun.hacked > 0) continue
        if (gun.p.distanceToSquared(point) <= limit && flakLine(gun, this.contact, fleet))
          this.cover.push(gun)
      }
    }
  }
}
