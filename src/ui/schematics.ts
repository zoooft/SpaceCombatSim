import type { Capital, HullType } from '../game/capital'
import { hullPlans, hullLengths } from '../game/hullPlans'
import { clamp } from '../game/data'
import { Scope, line, red, cool, steel, white, mint, hot } from './scope'

const plans: Partial<Record<HullType, Diagram>> = {}
interface Diagram {
  bulk: Path2D
  detail: Path2D
  span: number
  length: number
  offset: number
}

/** Project the actual longitudinal ribs and station collision volumes onto
 * their keel plane. The mini display, subsystem view and sector plot share
 * these paths. Local Z is plotted horizontally and local X vertically. */
function plan(c: Capital): Diagram {
  const ready = plans[c.kind]
  if (ready) return ready
  const bulk = new Path2D(),
    detail = new Path2D()
  let span = 0,
    front = 0,
    rear = 0
  const add = (path: Path2D, first: boolean, z: number, x: number) => {
    front = Math.min(front, z)
    rear = Math.max(rear, z)
    span = Math.max(span, 2 * Math.abs(x))
    if (first) path.moveTo(z, x)
    else path.lineTo(z, x)
  }
  const mesh = hullPlans[c.kind]
  if (mesh) {
    for (const run of mesh) {
      const path = run.kind === 'deck' || run.kind === 'tower' ? detail : bulk
      const ribs = run.ribs
      for (let i = 0; i < ribs.length; i++) {
        const r = ribs[i]
        add(path, i === 0, r[0], r[1] - r[3] * 0.5)
      }
      for (let i = ribs.length - 1; i >= 0; i--) {
        const r = ribs[i]
        add(path, false, r[0], r[1] + r[3] * 0.5)
      }
      path.closePath()
    }
  } else {
    for (const section of c.sections) {
      const path =
        section.kind === 'deck' ||
        section.kind === 'tower' ||
        section.kind === 'motor' ||
        section.kind === 'spindle'
          ? detail
          : bulk
      const x = section.half.x,
        z = section.half.z,
        cut = 0.18 * Math.min(x, z)
      const outline = [
        [-z, -x + cut],
        [-z + cut, -x],
        [z - cut, -x],
        [z, -x + cut],
        [z, x - cut],
        [z - cut, x],
        [-z + cut, x],
        [-z, x - cut],
      ]
      for (let i = 0; i < outline.length; i++) {
        const [d, w] = outline[i]
        add(
          path,
          i === 0,
          section.center.z + d * section.c - w * section.s,
          section.center.x + d * section.s + w * section.c,
        )
      }
      path.closePath()
    }
  }
  const result = {
    bulk,
    detail,
    span,
    length: Math.max(rear - front, hullLengths[c.kind]),
    offset: (front + rear) * 0.5,
  }
  plans[c.kind] = result
  return result
}

export const scaleLabel = (c: Capital) =>
  hullLengths[c.kind] >= 1000 ? (hullLengths[c.kind] / 1000).toFixed(2) + ' KM' : hullLengths[c.kind] + ' M'

function hull(d: Scope, c: Capital, k: number, mini: boolean) {
  const pen = d.c,
    shape = plan(c),
    foe = c.team
  const live = c.active
  pen.lineWidth = (mini ? 0.72 : 1.21) / k
  pen.strokeStyle = !live ? '#5e7588' : foe ? '#ff817fc7' : '#76e5ffdc'
  pen.fillStyle = !live ? '#182432' : foe ? '#772e3ba8' : '#174b6edb'
  pen.fill(shape.bulk)
  pen.stroke(shape.bulk)
  if (!mini) {
    pen.strokeStyle = live ? (foe ? '#ff947285' : '#5bc8e8bd') : '#476280'
    pen.lineWidth = 0.89 / k
    pen.fillStyle = live ? (foe ? '#ff625c30' : '#39c6fc39') : '#27354a'
    pen.fill(shape.detail)
    pen.stroke(shape.detail)
  }
}

export function mapHull(
  d: Scope,
  c: Capital,
  x: number,
  y: number,
  w: number,
  h: number,
  focus: number,
  mini = false,
  plot?: import('./mapCursor').MapCursor,
) {
  const pen = d.c,
    shape = plan(c)
  const base = c.team ? red : cool
  const k = Math.min(w / (shape.length * 1.06), h / (1.08 * shape.span))
  const u = x - shape.offset * k
  pen.save()
  pen.translate(u, y)
  pen.scale(k, k)
  hull(d, c, k, mini)
  pen.restore()
  if (!mini) {
    const left = x - w * 0.5,
      right = x + w * 0.5,
      top = y - h * 0.5,
      bottom = y + h * 0.5
    pen.beginPath()
    for (let sign = -1; sign <= 1; sign += 2) {
      const edge = sign > 0 ? right : left
      pen.moveTo(edge - sign * 12, top)
      pen.lineTo(edge, top)
      pen.lineTo(edge, top + 10)
      pen.moveTo(edge - sign * 12, bottom)
      pen.lineTo(edge, bottom)
      pen.lineTo(edge, bottom - 10)
    }
    pen.strokeStyle = line
    pen.lineWidth = 1.2
    pen.stroke()
  }
  if (!c.active) return
  const r = mini ? 1.37 : clamp(w * 0.0142, 2.6, 5.25)
  for (const pt of c.points) {
    const px = u + pt.local.z * k,
      py = y + pt.local.x * k
    const active = pt.id === focus
    if (plot && pt.vulnerable && pt.team) plot.pin(pt, px, py, d.touch ? 24 : 14)
    if (!pt.alive) {
      if (mini) continue
      d.line(px - r, py - r, px + r, py + r, steel, 1.48)
      d.line(px - r, py + r, px + r, py - r, steel, 1.48)
      continue
    }
    if (mini && !active && !pt.vulnerable && pt.system !== 'shield') continue
    const shade = pt.hacked > 0 ? mint : active ? white : pt.team && pt.vulnerable && pt.required ? hot : base
    if (active) d.arc(px, py, r * 2.19, hot, mini ? 1.06 : 1.79)
    if (pt.system === 'core')
      d.diamond(px, py, r * 1.15, pt.vulnerable ? white : steel, mini ? 1 : 1.6, pt.vulnerable)
    else if (pt.system === 'shield') d.diamond(px, py, r * 1.16, shade, 1, true)
    else if (pt.system === 'defense') d.dot(px, py, r * 0.716, shade)
    else d.rect(px - r * 0.784, py - r * 0.784, r * 1.568, r * 1.568, shade)
  }
}

/** A true north-up plot. The switch of axes matches Capital.toWorld exactly. */
export function worldHull(d: Scope, c: Capital, x: number, y: number, k: number) {
  const pen = d.c
  pen.save()
  pen.transform(k * c.s, k * c.c, k * c.c, -k * c.s, x, y)
  hull(d, c, k, k * c.bound < 48)
  if (c.active && c.shield > 0) {
    pen.strokeStyle = c.team ? '#ff696959' : '#6bdaff75'
    pen.fillStyle = c.team ? '#ff553b0e' : '#42d2ff12'
    pen.lineWidth = 1.1 / k
    pen.beginPath()
    pen.ellipse(0, 0, c.shieldSize.z, c.shieldSize.x, 0, 0, Math.PI * 2)
    pen.fill()
    pen.stroke()
  }
  pen.restore()
}
