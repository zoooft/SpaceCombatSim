import { Vector3 } from 'three'
import type { Battle } from '../game/battle'
import { clamp } from '../game/data'
import { type Scope, bright, cool, dark, hot, md, sm, steel, xs } from './scope'

const degrees = 180 / Math.PI
const velocity = new Vector3()
const directions = ['N', 'E', 'S', 'W']

/** The compass is aligned to the sector plot. The hollow flight path marker
 * shows actual momentum during drift, regardless of where the guns point. */
export function navigation(d: Scope, b: Battle) {
  if (d.touch || d.narrow || d.small) return
  const p = b.player
  const hdg = Math.atan2(p.dir.x, -p.dir.z) * degrees
  const key = hdg + 360
  const low = Math.floor((key - 30) / 5)
  const x = d.cx,
    y = d.h * 0.181
  const w = 141
  d.slant(x - w - 11, y - 17, 2 * w + 22, 36, '#030c1c8c', 13)
  d.line(x - w, y - 11, x + w, y - 11, '#6dacc988')
  for (let i = low; i <= low + 13; i++) {
    const deg = i * 5
    const at = (deg - key) * 4.56
    if (Math.abs(at) > w || Math.abs(at) < 24) continue
    d.rect(x + at - 0.7, y - 11, 1.4, i % 2 ? 4 : 8, i % 2 ? steel : cool)
    if (i % 2) continue
    const mark = deg % 360
    d.text(
      mark % 90 ? String(mark) : directions[mark / 90],
      x + at,
      y + 9,
      xs,
      mark % 90 ? steel : bright,
      'center',
      true,
    )
  }
  d.slant(x - 23, y - 11, 46, 28, dark, 4)
  d.line(x - 21, y - 11, x + 21, y - 11, cool, 1.4)
  d.text(String(Math.round(key) % 360).padStart(3, '0'), x, y + 3, md, bright, 'center')
  const t = p.target
  if (t?.alive) {
    const az = Math.atan2(t.p.x - p.p.x, p.p.z - t.p.z) * degrees
    const delta = ((az - hdg + 540) % 360) - 180
    const dx = x + clamp(delta * 4.56, -w, w)
    if (Math.abs(delta) < 31) d.diamond(dx, y - 14, 4.55, hot, 1.6, true)
    else {
      const dir = Math.sign(delta)
      d.line(dx, y - 14, dx - 6 * dir, y - 18, hot, 2)
      d.line(dx, y - 14, dx - 6 * dir, y - 10, hot, 2)
    }
  }
  if (!b.inputs.brake && p.stagger <= 0 && p.kind !== 'gunship') return
  if (p.v.lengthSq() < 54) return
  velocity.copy(p.v).normalize()
  if (velocity.dot(p.dir) > 0.995 || !d.direction(p.p, velocity, 521)) return
  const u = d.x,
    v = d.y
  if (v < 186 || v > d.h - 192 || u < 97 || u > d.w - 97) return
  d.arc(u, v, 8.6, dark, 4)
  d.arc(u, v, 8.6, cool, 1.74)
  d.line(u, v - 14, u, v - 8, cool, 1.54)
  d.line(u - 16, v, u - 8, v, cool, 1.54)
  d.line(u + 16, v, u + 8, v, cool, 1.54)
  d.text('V', u, v + 22, sm, cool, 'center', true)
}
