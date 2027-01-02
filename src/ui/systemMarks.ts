import type { SightLayout } from './sightLayout'
import type { Battle } from '../game/battle'
import type { System, Hardpoint } from '../game/capital'
import { visible } from '../game/aim'
import { clamp } from '../game/data'
import { Scope, mint, hot, red, cool, steel, bright, TAU, dark, xs, sm, font } from './scope'

// Shared symbols on the hull, tactical plot and the selected system readout.
// The silhouettes can be read without relying on hue or color perception.
const glyphs: Record<System, Path2D> = {
  shield: new Path2D('M0 -6 5 -4 5 0Q5 4 0 6Q-5 4 -5 0V-4ZM0 -3V3'),
  battery: new Path2D('M-5 4V1H2L5 4ZM-3 0V-3H1V0M1 -3L6 -6M2 -1L7 -4'),
  defense: new Path2D('M-5 3H5M-3 3V0L0 -2 3 0V3M-1 -2L-3 -6M1 -2L3 -6M-6 6H6'),
  hangar: new Path2D('M-6 5V-2L-3 -5H3L6 -2V5M-3 4H3M0 -3V2M-2 0L0 2L2 0'),
  engine: new Path2D('M-4 -6H4L3 0H-3ZM-3 3V4M0 2V6M3 3V4'),
  bridge: new Path2D('M-6 -4H6L4 0H-4ZM0 0V5M-4 5H4M-2 -3V-2M2 -3V-2'),
  core: new Path2D('M-6 0L-3 -5H3L6 0L3 5H-3ZM-2 0L0 -2L2 0L0 2Z'),
}
const amber = '#ffd072'
const selected = font(16)

export function systemGlyph(d: Scope, sys: System, x: number, y: number, hue: string, scale = 1) {
  const c = d.c
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.lineWidth = 1.6
  c.strokeStyle = hue
  c.stroke(glyphs[sys])
  c.restore()
}

export function impact(p: Hardpoint) {
  const c = p.cap
  switch (p.system) {
    case 'shield':
      return 'FIELD CAP  −' + Math.round(100 / c.generators) + '%'
    case 'engine':
      return c.live('engine') > 1 ? 'SLOWS ' + c.name.toUpperCase() : 'LEAVES HULL ADRIFT'
    case 'hangar':
      return 'STOPS BAY LAUNCHES'
    case 'defense':
      return p.ventral ? 'CLEARS LOWER FLAK' : 'CLEARS LOCAL FLAK'
    case 'bridge':
      return c.level === 4 ? 'STOPS LANCE + GUNS' : 'STOPS BROADSIDES'
    case 'core':
      return 'DESTROYS ' + c.name.toUpperCase()
    case 'battery':
      return 'CANCELS THIS GUN'
  }
}

export function fieldNote(p: Hardpoint, b: Battle) {
  const c = p.cap
  if (c.warded) return 'RESERVE'
  if (c.shield > 0) return c.inside(b.flight.sightOrigin) ? 'IN FIELD' : 'OUTSIDE'
  return c.recharge > 0 ? 'RESET ' + Math.ceil(c.recharge) + 's' : 'OFFLINE'
}

/** Keep the closest identified contacts readable. A name can move off a
 * mount, but the pip is always pinned to the real collision geometry. */
export class SystemMarks {
  private count = 0
  constructor(private space: SightLayout) {}
  draw(d: Scope, b: Battle, sx: number, sy: number, t: number) {
    const p = b.player,
      c = d.c,
      goal = b.objective
    const limit = d.touch || d.narrow ? 2 : 4
    this.count = 0
    let external = false
    // Chargers, the mission mark and recently destroyed hardware get first
    // choice of screen space. Quiet hardware uses what remains.
    for (let pass = 0; pass < 2; pass++)
      for (const cap of b.caps) {
        if (!cap.team || !cap.active || cap.warded) continue
        for (const h of cap.points) {
          if (h === p.target) continue
          const recent = !h.alive && b.time - h.destroyedAt < 3.4
          if (!h.vulnerable && !recent) continue
          const incoming = h.trackingPilot > 0 && h.trackingGen === p.gen
          const charging = h.system === 'battery' && h.charge > 0
          const lance = h.system === 'bridge' && b.encounter.charging
          const urgent = incoming || charging || h === goal || lance || recent
          if ((pass === 0) !== urgent) continue
          const dist = h.p.distanceTo(p.p)
          const important = urgent || h.required || h.system === 'core'
          if (h !== goal && dist > (urgent ? 3480 : important ? 2060 : 1490)) continue
          if (!d.project(h.p)) {
            if (!p.target && h === goal) external = true
            continue
          }
          const x = d.x,
            y = d.y
          if (d.z < 12 || !this.space.room(x, y, 12, 12)) continue
          const offset = (x - sx) ** 2 + (y - sy) ** 2
          if (offset < 28 ** 2 && !recent) continue
          const blocked = !recent && !visible(b.flight.sightOrigin, h, b.caps)
          if (blocked && !urgent) continue
          const hue = recent
            ? steel
            : blocked
              ? '#a4aabe'
              : h.hacked
                ? mint
                : incoming
                  ? red
                  : charging || lance
                    ? hot
                    : important
                      ? amber
                      : '#ff9283'
          const large = dist < 1240 || urgent
          const r = large ? (d.touch ? 10 : 11.8) : 7
          c.globalAlpha = recent
            ? clamp(3.4 - b.time + h.destroyedAt)
            : blocked
              ? 0.48
              : urgent
                ? 1
                : large
                  ? 0.86
                  : 0.6
          d.dot(x, y, r, dark)
          if (recent) {
            d.line(x - 5, y - 5, x + 5, y + 5, hue, 2)
            d.line(x - 5, y + 5, x + 5, y - 5, hue, 2)
          } else if (large) {
            systemGlyph(d, h.system, x, y, hue, d.touch ? 0.92 : 1.08)
          } else d.diamond(x, y, r - 1, hue, 1.35)
          if (large) {
            const start = -Math.PI / 2
            d.arc(x, y, r, '#415468', 2)
            d.arc(x, y, r, h.ratio < 0.34 ? red : hue, 1.55, start, start + h.ratio * TAU)
            if (h === goal) d.diamond(x, y, r + 5.5 + Math.cos(t * 4), hue, 1.12)
            if (incoming || charging) d.arc(x, y, r + 4, red, 2, start, start + TAU * (h.charge || 1))
            if (h.ventral) d.line(x - 4, y + r + 4, x + 4, y + r + 4, hue, 1.6)
          }
          if (this.count >= limit || (!urgent && (dist > 1090 || (offset > 330 ** 2 && dist > 630)))) continue
          const textX = clamp(x, 91, d.w - 91)
          let textY = y - r - 15
          if (!this.space.room(textX, textY, 68, 12)) textY = y + r + 16
          if (!this.space.claim(textX, textY, 68, 12)) continue
          this.count++
          const name = recent
            ? 'OFFLINE'
            : incoming
              ? 'FLAK ON YOU'
              : charging
                ? 'FIRING  ' + h.timer.toFixed(1) + 's'
                : h.label
          d.text(
            name,
            textX,
            textY,
            recent || incoming ? selected : urgent ? sm : xs,
            recent ? bright : incoming ? '#ff907a' : hue,
            'center',
            true,
            131,
          )
        }
      }
    c.globalAlpha = 1
    if (
      b.atlas.live('hangar') &&
      d.project(b.atlas.bay) &&
      p.p.distanceToSquared(b.atlas.bay) < 1750 ** 2 &&
      d.z > 20
    ) {
      const x = d.x,
        y = d.y
      if (!this.space.room(x, y, 14, 14)) return external
      d.diamond(x, y, 13, dark, 4)
      d.diamond(x, y, 13, cool, 1.9)
      d.line(x - 5, y, x + 5, y, cool, 2.2)
      d.line(x, y - 5, x, y + 5, cool, 2.2)
      if (!b.flight.nearBay && this.space.claim(x, y + 29, 58, 10))
        d.text('ATLAS  /  BAY', x, y + 29, sm, cool, 'center', true)
    }
    return external
  }
}
