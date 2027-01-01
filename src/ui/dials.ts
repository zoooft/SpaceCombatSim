import type { ShipClass } from '../game/data'
import { clamp } from '../game/data'
import type { Scope } from './scope'
import { line, dark } from './scope'

const symbols = {
  shield: new Path2D('M0-8 7-5V-1Q7 5 0 9Q-7 5-7-1V-5ZM0-4 4-2V0Q4 3 0 5'),
  hull: new Path2D('M0-8 7-3 5 5 0 8-5 5-7-3ZM0-4 3 1 0 4-3 1Z'),
  throttle: new Path2D('M-7 0 0-6 7 0M-7 6 0 0 7 6'),
  heat: new Path2D('M-5 7C-10 1-2-3-6-8M0 7C-5 1 3-3-1-8M5 7C0 1 8-3 4-8'),
  evade: new Path2D('M5-6A8 8 0 1 0 8 0M1-7 6-6 5-1M-1-3 2 0-1 3'),
  brace: new Path2D('M-9-4 0-8 9-4V3L0 8-9 3ZM-6-2 0-4 6-2V1L0 4-6 1Z'),
  repair: new Path2D('M-3-3H-8V3H-3V8H3V3H8V-3H3V-8H-3Z'),
  charge: new Path2D('M-1 8 6-2H2L3-8-6 2H-1Z'),
  interceptor: new Path2D(
    'M-9 0H-5M5 0H9M0-9V-5M0 5V9M-7-5A9 9 0 0 1-3-8M7 5A9 9 0 0 1 3 8M0-3 3 0 0 3-3 0Z',
  ),
  strike: new Path2D(
    'M-3-3 5-11 10-11 10-6 3 2-2 1ZM-1-5-9-4-6-1-6 4-1 4 2 8 3 2M-9 10-5 6M-11 7-9 5M0 8-2 10',
  ),
  bomber: new Path2D('M-5-7 0-12 5-7V5L8 10H-8L-5 5ZM-5-3H5M-5 3H5M0 1V-1M-3 10V12M3 10V12'),
  gunship: new Path2D('M-10-6-6-10-2-6V7L-6 10-10 7ZM10-6 6-10 2-6V7L6 10 10 7ZM-9 3H-3M9 3H3'),
  salvo: new Path2D('M-8 6-6-4-4 6M-2 3 0-8 2 3M4 6 6-4 8 6'),
  cluster: new Path2D('M-8 4-5 1-2 4-5 7ZM2 4 5 1 8 4 5 7ZM-3-4 0-7 3-4 0-1Z'),
  surge: new Path2D('M-7 4 0-8 7 4 0 1ZM-4 7 0 5 4 7'),
}
export const skills: Record<ShipClass, keyof typeof symbols> = {
  interceptor: 'surge',
  strike: 'salvo',
  bomber: 'cluster',
  gunship: 'repair',
}
export function symbol(d: Scope, kind: keyof typeof symbols, x: number, y: number, color: string, size = 1) {
  const c = d.c
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  c.strokeStyle = color
  c.lineWidth = 1.7 / size
  c.stroke(symbols[kind])
  c.restore()
}

/** Fractional last segment lets a single damaging hit move the meter. A
 * trailing amber band preserves the scale of sudden impacts during turns. */
export function meter(
  d: Scope,
  x: number,
  y: number,
  w: number,
  h: number,
  fraction: number,
  color: string,
  count = 12,
  flash = 0,
) {
  const span = w / count
  const n = clamp(fraction)
  d.rect(x, y, w, h, '#223950')
  if (flash > 0 && n < 1) d.rect(x + w * n, y, Math.min(1 - n, 0.25 * flash) * w, h, '#ffad64')
  if (n > 0) d.rect(x, y, w * n, h, color)
  for (let i = 1; i < count; i++) d.rect(x + i * span - 0.82, y, 1.64, h, dark)
}

export function tape(d: Scope, x: number, y: number, w: number, throttle: number, color: string) {
  d.line(x, y, x + w, y, line)
  for (let i = 0; i <= 10; i++) {
    const dx = x + w * 0.1 * i
    const h = i === 5 || i % 10 === 0 ? 7 : 4
    d.rect(dx - 0.7, y - h, 1.4, h, i <= throttle * 10 ? color : line)
  }
  const at = x + throttle * w
  d.rect(at - 1.72, y - 8, 3.44, 10, color)
  d.line(at - 2.4, y - 10, at + 2.4, y - 10, color, 1.5)
}
