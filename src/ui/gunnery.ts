import { Vector3 } from 'three'
import type { Battle } from '../game/battle'
import type { SightLayout } from './sightLayout'
import { BOMB_CONE, BOMB_RANGE } from '../game/bombs'
import { clamp } from '../game/data'
import { rangeText } from './telemetry'
import { Scope, bright, mint, red, cool, sm, xs, font, steel, hot, TAU, dark } from './scope'

const gold = '#ffca6c'
const label = font(16)
const glass = '#020d1dea'

/** Draw the actual 3D drop solution. The last cross marks the first piece
 * of metal (or field) along the curve, not the center of the target. */
export function bombCue(d: Scope, b: Battle, x: number, y: number, time: number, pad: boolean) {
  const p = b.player,
    s = b.flight.bombs,
    t = p.target
  if (s.count < 2) return
  const hit = !!s.hit.cap
  const field = s.hit.field
  const ambush = field && b.level === 1 && s.hit.cap === b.caps[1]
  const selected = !!t && t.type === 'system'
  const complete = !!s.target
  const right = hit && !!s.hit.part && s.hit.part === t
  const release = hit && !field && (!complete || right)
  const live = release && p.ammo > 0 && p.secondaryCd <= 0
  const tint = ambush ? gold : field ? hot : live ? mint : hit ? gold : steel
  const c = d.c
  let visible = false,
    lastX = 0,
    lastY = 0
  c.save()
  c.beginPath()
  for (let n = 1; n < s.count; n++) {
    if (!d.project(s.points[n]) || d.z < 7 || (d.x - x) ** 2 + (d.y - y) ** 2 < 25 ** 2) {
      visible = false
      continue
    }
    if (visible) c.lineTo(d.x, d.y)
    else c.moveTo(d.x, d.y)
    visible = true
    lastX = d.x
    lastY = d.y
  }
  c.globalAlpha = hit || complete ? 0.87 : 0.43
  c.lineWidth = 4.3
  c.strokeStyle = dark
  c.stroke()
  c.lineWidth = 2.1
  c.setLineDash(dots)
  c.lineDashOffset = b.settings.reducedMotion ? 0 : -time * 26
  c.strokeStyle = tint
  c.stroke()
  c.restore()
  if (visible && lastY < d.h - 115 && lastY > 90) {
    const r = hit ? 12 : 7
    d.arc(lastX, lastY, r, dark, 4.6)
    d.arc(lastX, lastY, r, tint, 2.0)
    d.dot(lastX, lastY, 2.4, tint)
    d.line(lastX - r - 6, lastY, lastX - r + 4, lastY, tint, 1.9)
    d.line(lastX + r + 6, lastY, lastX + r - 4, lastY, tint, 1.9)
    if (!d.touch && Math.abs(lastY - y) > 76) {
      const where = field ? 'FIELD' : s.hit.part ? s.hit.part.label : hit ? 'HULL' : 'FREE DROP'
      const str = where + (hit ? '  ' + s.time.toFixed(1) + 's' : '')
      d.text(str, lastX, lastY > y ? lastY + r + 15 : lastY - r - 15, xs, tint, 'center', true, 167)
    }
  }

  const range = selected ? p.p.distanceTo(t.p) : Infinity
  const near = range <= BOMB_RANGE
  const aligned = near && !b.flight.obscured && p.focusAngle > BOMB_CONE
  const tracking = selected && (near || range < BOMB_RANGE + 550) && p.focusAngle > 0.79
  if (!tracking && !hit) return
  // Four marks show the actual angular tolerance of the release window.
  if (selected && near && p.lock < 1 && !b.flight.obscured && !d.touch) {
    const radius = Math.min(d.cy * 0.49, (d.pixels * Math.sqrt(1 - BOMB_CONE ** 2)) / BOMB_CONE)
    for (let j = 0; j < 4; j++) {
      const a = (TAU * (j + 0.5)) / 4
      d.arc(x, y, radius, dark, 3.5, a - 0.093, a + 0.093)
      d.arc(x, y, radius, aligned ? gold : steel, 1.75, a - 0.093, a + 0.093)
    }
  }
  const cd = p.secondaryCd > 0 ? p.secondaryCd : 0
  const tag = !p.ammo
    ? 'BAY EMPTY'
    : ambush
      ? 'HIT FIELD'
      : field
        ? 'SHIELD IN PATH'
        : complete && right
          ? cd > 0
            ? 'LOCKED   ' + cd.toFixed(1) + 's'
            : 'LOCKED   ' + (d.touch ? 'DROP' : pad ? 'LT DROP' : 'RMB DROP')
          : complete
            ? 'CHECK ARC'
            : aligned
              ? 'LOCK   ' + Math.floor(p.lock * 100) + '%'
              : release
                ? 'FREE DROP  ·  HIT'
                : b.flight.obscured
                  ? 'MOUNT BLOCKED'
                  : near
                    ? 'CENTER TARGET'
                    : 'LOCK AT 1.06 KM'
  const tone = !p.ammo || field ? hot : live && (!aligned || complete) ? mint : aligned || hit ? gold : steel
  const rise =
    selected && near && p.focusAngle > 0.983
      ? clamp(((d.pixels * t.radius) / Math.max(1, range)) * 1.2 + 39, 67, d.h * 0.14 + 31)
      : 63
  const y0 = y - (d.touch ? 52 : rise)
  d.slant(x - 71, y0 - 13, 142, 25, glass, 7)
  d.text(tag, x, y0, d.touch ? xs : sm, tone, 'center', false, 132)
  if (near && p.lock > 0 && !complete) {
    d.rect(x - 52, y0 + 10, 104, 3, '#304764')
    d.rect(x - 52, y0 + 10, 104 * p.lock, 3, gold)
    const a = -TAU * 0.25
    d.arc(x, y, 39, dark, 4.2, a, a + TAU * p.lock)
    d.arc(x, y, 39, gold, 2.35, a, a + TAU * p.lock)
  }
}

const dots = [6, 6]
const courseVector = new Vector3()

export function turretSight(d: Scope, b: Battle, x: number, y: number, pad: boolean, layout: SightLayout) {
  const g = b.gunner,
    p = b.player
  const tint = g.bow ? mint : gold
  const compact = d.small || d.narrow || d.touch
  const n = g.zoom ? 2 : 1
  const name = g.bow ? 'BOW   /   TWIN CANNON' : 'AFT   /   ROTARY'
  for (let s = -1; s <= 1; s += 2) {
    const px = x + s * (compact ? 78 : 102)
    d.line(px, y - 22, px, y + 22, '#aacbe18f')
    for (let j = -2; j <= 2; j++)
      d.line(px, y + j * 11, px - (j ? 4 : 9) * s, y + j * 11, j ? tint : bright, j ? 1.35 : 2)
    if (!compact)
      d.text(
        s < 0 ? n + '×' : p.overheat > 0 ? 'HOT' : Math.round(clamp(p.heat) * 100) + '%',
        px,
        y + 36,
        xs,
        p.overheat > 0 ? red : tint,
        'center',
        true,
      )
  }
  // Show the airframe's nose as a cyan bug on the gun traverse scale.
  const yaw = Math.atan2(p.dir.dot(g.right), p.dir.dot(g.forward))
  const bearing = Math.round((Math.abs(yaw) * 180) / Math.PI)
  const length = d.touch && d.narrow ? clamp(d.cx - 219, 82, 117) : compact ? 122 : 188
  const top = y + (d.touch && d.narrow ? 85 : compact ? 98 : 119)
  const bx = x + (length * yaw) / Math.PI
  d.line(x - length, top, x + length, top, '#8ba4c78f', 1.3)
  for (let j = -4; j <= 4; j++) {
    const a = x + (j * length) / 4
    d.line(a, top + 1, a, top - (j % 2 === 0 ? 6 : 3), j === 0 ? bright : steel, j === 0 ? 2 : 1.12)
  }
  // The hull and the navigation mark are separate bearings. The gunner
  // can track a fighter and still tell which way to turn back to the run.
  courseVector.subVectors(g.destination, g.eye)
  const rAngle = Math.atan2(courseVector.dot(g.right), courseVector.dot(g.forward))
  const tick = x + (length * rAngle) / Math.PI
  const side = courseVector.dot(g.up) < 0 ? -1 : 1
  const ty = top - 13
  for (let sign = -1; sign <= 1; sign += 2) {
    d.line(tick + sign * 6, ty + side * 3, tick, ty - side * 3, dark, 4)
    d.line(tick + sign * 6, ty + side * 3, tick, ty - side * 3, mint, 1.9)
  }
  d.diamond(bx, top, 5.5, dark, 3.3)
  d.diamond(bx, top, 4.2, cool, 1.6, true)
  d.text(name, x - length, top + 16, label, tint, 'left', true, Math.min(length * 1.35, 2 * length - 92))
  d.text(
    'HELM  ' + (bearing > 0 ? (yaw < 0 ? '‹ ' : '› ') : '') + bearing + '°',
    x + length,
    top + 16,
    xs,
    cool,
    'right',
    true,
    86,
  )
  const div = g.maneuver === 'Divert'
  const color = div ? hot : mint
  const course = g.destinationName.toUpperCase()
  const text = (div ? 'AVOIDING HULL' : g.maneuver.toUpperCase()) + '  /  ' + course
  const at = top + 41
  d.slant(x - length - 6, at - 12, 2 * length + 12, 25, glass, 8)
  d.text(text, x - length + 5, at, sm, color, 'left', false, length * 2 - 82)
  d.text(rangeText(g.distance), x + length - 4, at, xs, bright, 'right')
  if (!compact)
    d.text(
      (pad ? 'RS' : 'W/S') +
        '   ORBIT ' +
        Math.round(g.orbit) +
        ' M       ' +
        (pad ? 'VIEW + ←' : 'N') +
        '   APPROACH',
      x,
      at + 24,
      xs,
      steel,
      'center',
      true,
    )
  if (
    (g.mark !== p.target || !g.mark) &&
    d.project(g.destination) &&
    d.z > 10 &&
    Math.abs(d.x - x) + Math.abs(d.y - y) > 62 &&
    layout.claim(d.x, d.y + 7, 28, 21)
  ) {
    d.diamond(d.x, d.y, 9, dark, 4)
    d.diamond(d.x, d.y, 9, mint, 1.85)
    d.dot(d.x, d.y, 2, mint)
    d.text('HELM', d.x, d.y + 21, xs, mint, 'center', true)
  }
}
