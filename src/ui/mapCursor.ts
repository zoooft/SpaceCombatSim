import { Vector3 } from 'three'
import type { Target } from '../game/actors'
import type { Battle } from '../game/battle'
import { clamp } from '../game/data'

type Mark = Target | 'guard'
export interface PlotContact {
  mark: Mark | null
  gen: number
  x: number
  y: number
  rx: number
  ry: number
  panel: boolean
}

// Draw and hit-test the very same marks. A locked mouse gets a relative
// virtual pointer. Touch and the absolute flight stick supply screen UVs.
// Revalidate on press because a fighter can be replaced between frames.
export class MapCursor {
  private readonly course = {
    point: new Vector3(),
    x: 0,
    y: 0,
    fromX: 0,
    fromY: 0,
    radius: 0,
    clipped: false,
  }
  private u = 0.5
  private v = 0.5
  private ox = 0
  private oy = 0
  private worldScale = 0
  private readonly bounds = { left: 0, top: 0, right: 0, bottom: 0 }
  private width = 1
  private height = 1
  visible = false
  count = 0
  private lastCount = 0
  private picked: Mark | null = null
  private acknowledged = 0
  readonly points: PlotContact[] = Array.from({ length: 128 }, () => ({
    mark: null,
    gen: 0,
    x: 0,
    y: 0,
    rx: 0,
    ry: 0,
    panel: false,
  }))
  get x() {
    return this.u * this.width
  }
  get y() {
    return this.v * this.height
  }
  begin(width: number, height: number) {
    this.worldScale = 0
    this.lastCount = Math.max(this.count, this.lastCount)
    this.count = 0
    this.width = width
    this.height = height
  }
  chart(x: number, y: number, w: number, h: number, ox: number, oy: number, scale: number) {
    this.ox = ox
    this.oy = oy
    this.worldScale = scale
    this.bounds.left = x
    this.bounds.top = y
    this.bounds.right = x + w
    this.bounds.bottom = y + h
  }
  get onChart() {
    const box = this.bounds
    return (
      this.worldScale > 0 &&
      this.visible &&
      this.x >= box.left &&
      this.x <= box.right &&
      this.y >= box.top &&
      this.y <= box.bottom
    )
  }
  close() {
    this.worldScale = 0
    const limit = Math.max(this.count, this.lastCount)
    for (let i = 0; i < limit; i++) this.points[i].mark = null
    this.picked = null
    this.lastCount = this.count = 0
    this.visible = false
    this.u = this.v = 0.5
  }
  move(u: number, v: number, relative: boolean) {
    if (!Number.isFinite(u) || !Number.isFinite(v)) return
    this.picked = null
    this.u = clamp((relative ? this.u : 0) + u)
    this.v = clamp((relative ? this.v : 0) + v)
    this.visible = true
  }
  pin(mark: Mark, x: number, y: number, rx: number, ry = rx, panel = false) {
    const entry = this.points[this.count]
    if (!entry) return
    this.count++
    entry.mark = mark
    entry.gen = mark !== 'guard' && mark.type === 'craft' ? mark.gen : 0
    entry.x = x
    entry.y = y
    entry.rx = rx
    entry.ry = ry
    entry.panel = panel
  }
  hover() {
    if (!this.visible) return null
    let best = Infinity,
      pick: PlotContact | null = null
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i],
        t = a.mark
      if (!t) continue
      const dx = Math.abs(this.x - a.x) / a.rx,
        dy = Math.abs(this.y - a.y) / a.ry
      if (dx > 1 || dy > 1) continue
      const priority = a.panel ? 1.01 : dx * dx + dy * dy
      if ((!a.panel && priority > 1) || priority >= best) continue
      if (t !== 'guard' && (!t.team || !t.alive || (t.type === 'system' ? !t.vulnerable : t.gen !== a.gen)))
        continue
      pick = a
      best = priority
    }
    return pick
  }
  feedback(b: Battle, touch: boolean) {
    const t = this.picked
    if (!t || (!touch && b.time > this.acknowledged)) return null
    return t === 'guard'
      ? b.ai.order === 'guard'
        ? t
        : null
      : t.alive &&
          t === b.player.target &&
          (t.type === 'system' ? t.vulnerable : t.gen === b.player.targetGen)
        ? t
        : null
  }
  preview(b: Battle) {
    if (!this.onChart || !b.gunner.active || this.hover()) return null
    const x = (this.x - this.ox) / this.worldScale,
      z = (this.y - this.oy) / this.worldScale
    const c = this.course
    if (!b.gunner.plotWaypoint(c.point, x, z)) return null
    c.x = this.ox + c.point.x * this.worldScale
    c.y = this.oy + c.point.z * this.worldScale
    c.fromX = this.ox + b.player.p.x * this.worldScale
    c.fromY = this.oy + b.player.p.z * this.worldScale
    c.radius = b.gunner.orbit * this.worldScale
    c.clipped = (c.point.x - x) ** 2 + (c.point.z - z) ** 2 > 4
    return c
  }
  choose(b: Battle, focus: boolean) {
    if (!b.controlsEnabled) return false
    const item = this.hover()
    if (!item?.mark) {
      if (!this.onChart || !b.gunner.active) return false
      return b.gunner.waypoint((this.x - this.ox) / this.worldScale, (this.y - this.oy) / this.worldScale)
    }
    const t = item.mark
    this.picked = t
    this.acknowledged = b.time + 0.8
    b.inputs.order = false
    if (b.gunner.active) b.gunner.order(t)
    if (t === 'guard') b.ai.orderWing('guard')
    else {
      b.inputs.select = ''
      b.flight.target(t)
      if (focus) b.ai.orderWing('focus')
      else if (!b.gunner.active) {
        const generation = item.gen
        b.events.notice(
          'Target set  ·  ' +
            (t.type === 'system' ? t.cap.name + ' / ' + t.designation : t.elite ? 'Talon' : t.spec.name),
          'normal',
          () =>
            b.player.target === t && (t.type === 'system' ? t.vulnerable : t.alive && t.gen === generation),
        )
      }
    }
    return true
  }
}
