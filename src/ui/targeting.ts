import { Vector3 } from 'three'
import type { BattleView } from '../art/battleview'
import type { Battle } from '../game/battle'
import { flightTime } from '../game/aim'
import { gunLife, gunRange, lockRange, penetration } from '../game/arsenal'
import { SightLayout } from './sightLayout'
import { talonName } from '../game/airCover'
import { hullValue, rangeText } from './telemetry'
import { clamp } from '../game/data'
import type { Craft, Target } from '../game/actors'
import {
  bright,
  cool,
  dark,
  font,
  hot,
  md,
  mint,
  orange,
  red,
  Scope,
  sm,
  steel,
  TAU,
  white,
  xs,
} from './scope'
import { bombCue, turretSight } from './gunnery'
import { SystemMarks, impact, systemGlyph, fieldNote } from './systemMarks'
import type { PilotInput } from '../input'

const point = new Vector3()
const reticle = new Path2D(
  'M-37 0h17M37 0H20M0-29v8M-9 24l9-5 9 5 M-21-12A24 24 0 0 1-7-23M7-23A24 24 0 0 1 21-12M-22 10A24 24 0 0 0-11 21M22 10A24 24 0 0 1 11 21',
)
const fine = new Path2D('M-10 0h4m12 0h4M0-10v4m0 12v4')
const badge = new Path2D('M-16 -2H-8L0 4L8 -2H16M-10 -6H-5L0 -2L5 -6H10')
const spike = new Path2D('M-11 -7L-1 0L-11 7M-18 -5L-11 0L-18 5')
const mountCue = new Path2D('M-43 -11V-3H-22 M43 -11V-3H22 M-24 11L-16 18H-8 M24 11L16 18H8 M0 -28V-17')
const marker = new Path2D('M-5-3 0 1 5-3')
const escortShield = new Path2D('M0 -11L9 -8 8 1Q6 7 0 10Q-6 7 -8 1L-9 -8Z M0 -6V4 M-4 -1H4')
const friendly = new Path2D('M-4 2 0-1l4 3')
const flank = new Path2D('M-13-5 0-13 13-5M-13 5 0 13 13 5M-5-1 0-4 5-1')
const bracket = new Path2D('M-1-.55V-1h.45 M.55-1H1v.45 M1 .55V1H.55M-.55 1H-1V.55')
const cue = new Path2D('M0 0 -14 8 -10 0 -14-8Z')
const contact = new Path2D('M-13-13 -6-6M13-13 6-6M-13 13 -6 6M13 13 6 6')
const small = font(16),
  title = font(18)
const amber = '#ffb455',
  green = '#76ffc8',
  shade = '#000b14cc'

function path(
  d: Scope,
  glyph: Path2D,
  x: number,
  y: number,
  scale: number,
  color: string,
  width: number,
  edge = 0,
) {
  const c = d.c
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  if (edge) {
    c.strokeStyle = shade
    c.lineWidth = (width + edge) / scale
    c.stroke(glyph)
  }
  c.strokeStyle = color
  c.lineWidth = width / scale
  c.stroke(glyph)
  c.restore()
}

function craftLabel(u: Craft) {
  if (u.elite) return talonName(u).toUpperCase() + '  /  ELITE'
  if (u.kind === 'gunship') return 'HEAVY GUNSHIP'
  if (u.ace) return 'ACE  /  ' + u.spec.name.toUpperCase()
  return u.spec.name.toUpperCase()
}
export class Targeting {
  private layout = new SightLayout()
  private marks = new SystemMarks(this.layout)
  sx = 0
  sy = 0
  guideX = 0
  guideY = 0
  targetX = 0
  targetY = 0
  targetVisible = false
  private label = ''
  private elite = false
  private owner: Target | null = null
  private id = -1
  private generation = -1
  private blocked = false
  private aimDistance = 0
  inGunRange = false

  draw(d: Scope, v: BattleView, input: PilotInput, t: number, hit: number, kill: number, notices: number) {
    const b = v.battle,
      p = b.player,
      target = p.target
    const range = target?.alive ? target.p.distanceTo(p.p) : 500
    this.aimDistance = range
    const chase = v.chase
    d.direction(b.gunner.active ? chase.camera.position : chase.origin, chase.dir, clamp(range, 90, 1800))
    this.sx = d.x
    this.sy = d.y
    this.layout.begin(d, this.sx, this.sy, b.gunner.active, p.kind === 'bomber', notices)
    this.guideX = this.guideY = -1
    this.targetVisible = false
    this.inGunRange = false
    if (!input.rear) {
      if (p.kind === 'bomber') bombCue(d, b, this.sx, this.sy, t, input.guide === 'controller')
      if (target?.alive) this.track(d, b, target, t)
      if (b.gunner.active) turretSight(d, b, this.sx, this.sy, input.guide === 'controller', this.layout)
      if (b.flight.approach.active) this.flankMarker(d, b, t)
      this.contacts(d, b, t)
      if (!d.touch && input.steering && input.guide === 'keyboard') this.virtualStick(d, input)
      this.crosshair(d, b, hit, kill)
    } else {
      this.contacts(d, b, t)
      d.text('REAR VIEW', d.cx, d.cy * 0.44, md, bright, 'center', true)
    }
  }
  private flankMarker(d: Scope, b: Battle, time: number) {
    const exiting = b.flight.approach.exiting,
      entry = b.flight.approach.entry
    const role = exiting ? 'EXIT' : entry ? 'ENTRY' : 'FLANK'
    const point = b.flight.approach.point
    const dist = Math.round(b.player.p.distanceTo(point))
    const on = d.project(point)
    const x = d.x,
      y = d.y
    if (!on || x < 65 || x > d.w - 65 || y < 92 || y > d.h - 98) {
      // Retain the target bearing as the only edge arrow when looking away.
      if (this.targetVisible || exiting) this.arrow(d, cool, exiting ? 'EXIT FIELD' : role, dist)
      return
    }
    if (this.targetVisible && Math.hypot(this.targetX - x, this.targetY - y) < 62) return
    const above = y < this.sy
    const labelY = y + (above ? -31 : 32)
    const r = 1 + 0.08 * Math.sin(5.4 * time)
    if (Math.hypot(this.sx - x, this.sy - y) > 35) path(d, flank, x, y, r, cool, 2, 2.5)
    this.flankLabel(d, x, labelY, dist, role)
  }
  private flankLabel(d: Scope, x: number, y: number, dist: number, role: string) {
    if (Math.abs(this.sx - x) < 80 && Math.abs(this.sy - y) < 48) return
    if (!this.layout.claim(x, y, 62, 12)) return
    d.slant(x - 61, y - 11, 122, 22, shade)
    d.text(role + '  /  ' + rangeText(dist), x, y, sm, cool, 'center')
  }
  private virtualStick(d: Scope, input: PilotInput) {
    const x = d.cx + input.stickOffsetX / d.scale,
      y = d.cy + input.stickOffsetY / d.scale
    const distance = Math.hypot(x - d.cx, y - d.cy)
    if (distance < 13) return
    const l = clamp(distance * 0.7, 24, 118) / distance
    d.line(d.cx, d.cy, d.cx + (x - d.cx) * l, d.cy + (y - d.cy) * l, '#9adfff61', 1.6)
    d.arc(x, y, 7, dark, 4)
    d.arc(x, y, 7, cool, 1.8)
    d.dot(x, y, 1.69, white)
  }
  private contacts(d: Scope, b: Battle, t: number) {
    const p = b.player
    const c = d.c
    const escort = b.cover.escort
    for (const e of b.units) {
      if (!e.alive || e === p || e === p.target) continue
      const dist = p.p.distanceToSquared(e.p)
      const urgent = b.flight.closeAttack(e)
      const priority = e.team === 1 && e.ace && b.flight.hunting
      if (!d.project(e.p) || d.z < 4 || !this.layout.room(d.x, d.y, 10, 10, true)) {
        if (urgent || priority || e === escort) this.pursuit(d, e, urgent, t)
        continue
      }
      const r = clamp((e.radius * 1.21 * d.pixels) / d.z, 3, 57)
      const x = d.x,
        y = d.y - 5 - r
      const center = (x - this.sx) ** 2 + (y - this.sy) ** 2
      if (center < 31 ** 2 || (center < 59 ** 2 && !e.team)) continue
      const hostile = !!e.team,
        focus = urgent || e.target === p,
        important = e.ace || e.kind === 'gunship'
      if (e === escort) {
        if (this.layout.claim(x, y - 11, 14, 14)) {
          c.globalAlpha = 1
          path(d, escortShield, x, y - 11, 0.92, mint, 1.91, 2.9)
          if (this.layout.claim(x, y - 36, 52, 9))
            d.text('COVER  ' + rangeText(Math.sqrt(dist)), x, y - 36, xs, mint, 'center', true, 99)
          continue
        }
      }
      if (!hostile && !important && dist > 810 * 810) continue
      if (!this.layout.room(x, y, priority ? 16 : 6, priority ? 14 : 6)) continue
      c.globalAlpha =
        priority || urgent
          ? 1
          : (important || focus ? 1 : hostile ? 0.76 : 0.54) * clamp(1.33 - Math.sqrt(dist) / 2100, 0.38, 1)
      if (urgent) {
        const rd = r + 10
        const pulse = 1.2 * Math.sin(t * 7)
        d.arc(x, d.y, rd + pulse, shade, 5, 0.49, 2.65)
        d.arc(x, d.y, rd + pulse, red, 2.8, 0.49, 2.65)
      }
      if (priority) {
        path(d, badge, x, y - 7, 1, amber, 2.2, 2.7)
        if ((dist < 4400 ** 2 || e.elite) && this.layout.claim(x, y - 27, e.elite ? 49 : 20, 10))
          d.text(e.elite ? talonName(e).toUpperCase() : 'ACE', x, y - 27, small, amber, 'center', true, 95)
      } else if (important || focus) {
        d.diamond(x, y - 4, important ? 5 : 4, shade, 4)
        d.diamond(x, y - 4, important ? 5 : 4, hostile ? (important ? amber : red) : mint, 1.6)
        if (important && dist < (e.elite ? 1520 : 820) ** 2 && this.layout.claim(x, y - 21, 25, 9))
          d.text(
            e.elite ? 'TALON' : e.ace ? 'ACE' : 'HEAVY',
            x,
            y - 21,
            xs,
            hostile ? amber : mint,
            'center',
            true,
          )
      }
      if (!hostile && p.kind === 'gunship' && e.ratio < 0.38) {
        const ready = dist <= b.combat.radius ** 2
        const hue = ready ? mint : hot
        c.globalAlpha = 0.98
        d.arc(x, y - 12, 7, dark, 5)
        d.line(x, y - 17, x, y - 7, hue, 2.8)
        d.line(x - 5, y - 12, x + 5, y - 12, hue, 2.8)
      }
      const commanded = b.ai.order !== 'auto' && b.ai.commanded(e)
      path(
        d,
        hostile ? marker : friendly,
        x,
        y + 1,
        hostile ? 1.08 : commanded ? 1.19 : 0.89,
        hostile ? red : commanded || e.role === 'wingman' ? mint : cool,
        1.88,
        1.66,
      )
    }
    c.globalAlpha = 1
    const goal = b.objective
    if (this.marks.draw(d, b, this.sx, this.sy, t) && goal) {
      d.project(goal.p)
      this.arrow(d, hot, 'OBJECTIVE', Math.round(goal.p.distanceTo(p.p)))
    }
  }
  private pursuit(d: Scope, e: Craft, urgent: boolean, time: number) {
    const vx = d.x - d.cx,
      vy = d.y - d.cy
    const angle = Math.atan2(vy, vx)
    const rx = Math.max(142, d.cx * (d.touch ? 0.71 : 0.89))
    const ry = Math.max(116, d.cy * (d.touch ? 0.58 : 0.754))
    const lean = Math.cos(angle),
      lift = Math.sin(angle)
    let k = 1 / Math.sqrt((lean / rx) ** 2 + (lift / ry) ** 2)
    const limit = k * 0.58
    while (k > limit && !this.layout.claim(d.cx + (k - 9) * lean, d.cy + (k - 9) * lift, 13, 12)) k -= 19
    if (k <= limit) return
    const x = d.cx + k * lean,
      y = d.cy + k * lift
    const cover = !e.team
    const hue = cover ? mint : urgent ? red : amber
    const c = d.c
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.globalAlpha = urgent ? 0.84 + 0.16 * Math.sin(time * 8) : cover || e.elite ? 0.95 : 0.7
    path(d, spike, 0, 0, urgent ? 1.16 : 0.84, hue, urgent ? 2.6 : 1.89, 2.8)
    c.restore()
    if (
      (urgent || e.elite || cover) &&
      !d.touch &&
      !d.small &&
      Math.abs(lift) < 0.88 &&
      this.layout.claim(x - lean * 40, y - lift * 36, cover ? 21 : urgent ? 15 : 10, 8)
    ) {
      d.text(
        cover ? 'COVER' : urgent ? 'TAIL' : e.slot === 7 ? 'T1' : e.slot === 10 ? 'T2' : 'T3',
        x - lean * 40,
        y - lift * 36,
        xs,
        hue,
        'center',
        true,
      )
    }
  }

  private track(d: Scope, b: Battle, t: Target, time: number) {
    const p = b.player
    const module = t.type === 'system'
    const gen = t.type === 'craft' ? t.gen : 0
    const elite = !module && (t.elite || t.ace)
    if (this.id !== t.id || this.generation !== gen || this.elite !== elite || this.owner !== t) {
      this.elite = elite
      this.owner = t
      this.id = t.id
      this.generation = gen
      this.label = module ? t.label : craftLabel(t)
    }
    const on = d.project(t.p)
    const x = (this.targetX = d.x),
      y = (this.targetY = d.y)
    const inBounds = on && this.layout.room(x, y, 30, 25, true)
    const dist = Math.round(this.aimDistance)
    const flipped = module && t.hacked > 0
    const color = flipped ? mint : module ? hot : elite ? amber : red
    const fieldAttack = b.flight.fieldAttack
    this.blocked = b.flight.obscured && !fieldAttack
    const cueColor = this.blocked ? steel : color
    if (!inBounds) {
      if (!b.flight.approach.exiting || !b.flight.approach.active) this.arrow(d, color, this.label, dist)
      return
    }
    this.targetVisible = true
    const lock = b.flight.obscured ? 0 : p.lock,
      complete = lock >= 1 && !this.blocked
    const projected = (d.pixels * t.radius) / Math.max(1, d.z)
    const size = clamp(projected * 1.19 + 7, module ? 23 : 18, Math.min(d.h * 0.14, 102))
    const expansion = clamp(1 - lock) * 4
    const edge = size + expansion
    this.layout.reserve(x - edge - 6, y - edge - 6, x + edge + 6, y + edge + 6)
    path(d, bracket, x, y, edge, cueColor, 2.21, 2.73)
    if (!this.blocked && lock > 0) {
      const radius = size + 6.7
      const offset = complete ? 0 : -Math.PI / 2
      d.arc(x, y, radius, shade, 3.8, offset, offset + lock * TAU)
      d.arc(x, y, radius, complete ? green : amber, 1.56, offset, offset + lock * TAU)
      if (complete) {
        const pulse = 1.7 * Math.cos(time * 5.6)
        d.line(x - 3, y - radius - 2 - pulse, x + 3, y - radius - 2 - pulse, mint, 2.5)
      }
    }
    const close = Math.abs(x - this.sx) < 200 && Math.abs(y - this.sy) < 100
    // Keep the label on the side opposite a fast-moving lead solution.
    const solution = flightTime(b.flight.sightOrigin, t.p, t.v, p.spec.shot)
    this.inGunRange = fieldAttack ? b.flight.fieldRange < gunRange(p.kind) : solution <= gunLife(p.kind)
    point.copy(t.p).addScaledVector(t.v, Number.isFinite(solution) ? solution : 0)
    const hasLead = d.project(point)
    const leadX = d.x,
      leadY = d.y
    const deltaX = d.x - x,
      deltaY = d.y - y
    let side =
      (x > d.w - 222 || (close && x > d.cx + 48) || (!module && deltaX > 20 && x > 200)) && x > 224 ? -1 : 1
    // A blocked target has no lead pip. Leave the approach side of the
    // bracket free for the blue bearing and its range readout.
    if (this.blocked && b.flight.approach.active && d.project(b.flight.approach.point)) {
      if (Math.abs(d.y - y) < edge + 116 && Math.abs(d.x - x) < edge + 245) {
        if (d.x > x && x > edge + 226) side = -1
        if (d.x < x && x < d.w - edge - 226) side = 1
      }
    }
    // Select the free side first. Moving the plate vertically keeps the
    // reticle clear during a crossing, even with the target near a corner.
    const compact = d.narrow || d.touch
    const width = compact ? 148 : 178
    if (x + edge + width + 42 > d.w) side = -1
    if (x - edge - width - 42 < 0) side = 1
    const gap = compact ? 17 : 27
    const labelX = clamp(
      x + side * (edge + gap),
      side > 0 ? 13 : width + 13,
      d.w - (side > 0 ? width + 13 : 13),
    )
    const left = labelX - (side === 1 ? 0 : width)
    let labelY = y - edge - 54
    const roof = compact ? 121 : 163
    if (labelY < roof) labelY = y + edge + 23
    if (labelY > d.h - 170) labelY = y - edge - 65
    if (
      this.sx > left - 52 &&
      this.sx < left + width + 52 &&
      this.sy > labelY - 47 &&
      this.sy < labelY + 100
    ) {
      labelY = this.sy - 120
    }
    const center = left < d.cx + 164 && left + width > d.cx - 164
    const roofline = center ? 0.304 : 0.212
    labelY = clamp(
      labelY,
      Math.min(d.h * roofline, compact ? 94 : center ? 254 : 169),
      d.h - (compact ? 134 : 214),
    )
    const hookX = x + side * edge,
      hookY = y + (labelY < y ? -1 : 1) * edge
    d.line(hookX, hookY, labelX - side * 6, labelY + 5, shade, 3.8)
    d.line(hookX, hookY, labelX - side * 6, labelY + 5, cueColor, 1.54)
    const right = left + width
    const bar = left + 10,
      span = width - 20
    const weight = module ? 0 : t.shield
    const maximum = module ? t.maxHp : t.maxHp + t.maxShield
    const shell = module ? penetration(p.kind, t.cap.kind, t, 'laser') : 1
    const penetrates = String(Math.round(shell * 1000) / 10)
    const guideRange = dist <= lockRange(p.kind)
    const frozen = module && t.sealed
    const field = module && t.cap.shield > 0 && !t.cap.inside(b.flight.sightOrigin)
    const state = fieldAttack
      ? this.inGunRange
        ? 'FIRE GUNS'
        : 'CLOSE IN'
      : this.blocked
        ? 'BLOCKED'
        : frozen
          ? 'SEALED'
          : complete
            ? field
              ? 'FIELD LOCK'
              : 'LOCKED'
            : lock > 0.05
              ? 'TRACKING'
              : this.inGunRange
                ? 'GUN RANGE'
                : guideRange
                  ? 'CAN LOCK'
                  : 'CLOSE IN'
    const colorState = field
      ? hot
      : this.blocked
        ? steel
        : frozen
          ? amber
          : complete
            ? green
            : lock > 0.05
              ? amber
              : this.inGunRange
                ? green
                : steel
    const flash = module ? t.breachFlash > 0 : t.disrupted > 0
    const aux = module || flash
    const lineY = labelY + 15
    const h = module ? (compact ? 100 : 106) : aux ? 84 : 71
    this.layout.reserve(left - 6, labelY - 17, left + width + 6, labelY + h - 8)
    d.slant(left, labelY - 13, width, h, '#061220e5', 9, side === -1)
    d.rect(labelX - (side === 1 ? 0 : 2), labelY - 13, 2, h, cueColor)
    d.text(
      flipped ? 'CAPTURED  ' + Math.ceil(t.hacked) + 's' : this.label,
      bar + (module ? 19 : 0),
      labelY + 2,
      title,
      flipped ? mint : elite ? amber : white,
      'left',
      false,
      span - (module ? 19 : 0),
    )
    if (module) systemGlyph(d, t.system, bar + 6, labelY + 2, cueColor, 1.09)
    d.rect(bar, lineY, span, 5, '#354a63')
    d.rect(bar, lineY, (span * t.hp) / maximum, 5, cueColor)
    if (weight > 0) d.rect(bar + (span * t.hp) / maximum, lineY, (span * weight) / maximum, 5, '#8fd7ff')
    if (module && t.seals) {
      for (let i = 0; i < t.seals; i++) d.rect(bar + i * 0.17 * span, lineY, 0.17 * span - 2, 5, '#ffdc74')
    }
    d.text(hullValue(t.hp) + ' HP', bar, labelY + 33, sm, bright)
    if (weight > 0) d.text(hullValue(weight) + ' SHD', right - 10, labelY + 33, sm, cool, 'right')
    if (module && t.seals)
      d.text(t.seals + (t.seals === 1 ? ' SEAL' : ' SEALS'), right - 10, labelY + 33, xs, amber, 'right')
    d.text(rangeText(dist), bar, labelY + 50, sm, white)
    d.text(state, right - 10, labelY + 50, xs, colorState, 'right')
    if (aux) {
      const note =
        module && field
          ? 'FIELD  ' + hullValue(t.cap.shield) + ' / ' + hullValue(t.cap.capacity)
          : flash
            ? module
              ? 'SEAL BREACHED'
              : 'ION DISRUPTION'
            : frozen
              ? 'ESCORT OUR BOMBERS'
              : p.kind === 'gunship'
                ? 'USE SIEGE ROCKETS'
                : p.kind === 'bomber'
                  ? 'USE GLIDE BOMBS'
                  : shell < 0.15
                    ? 'GLANCING  /  ' + penetrates + '%'
                    : 'GUN PEN.    ' + penetrates + '%'
      d.text(
        note,
        bar,
        labelY + 65,
        xs,
        flash ? mint : shell < 0.15 || frozen ? amber : steel,
        'left',
        false,
        span,
      )
    }
    if (module) {
      const external = t.cap.shield > 0 && !t.cap.inside(b.flight.sightOrigin)
      const text = external
        ? fieldAttack
          ? 'HIT FIELD  ' + rangeText(b.flight.fieldRange)
          : 'FLY INSIDE TO BYPASS'
        : b.flight.approach.exiting
          ? 'EXIT TO HIT FIELD'
          : t.seals && t.cap.shield && !t.sealed
            ? 'INSIDE  /  DIRECT HIT'
            : t.charge > 0 && t.system === 'battery'
              ? 'CHARGE   ' + t.timer.toFixed(1) + 's'
              : t.trackingPilot > 0 && t.trackingGen === p.gen
                ? 'FLAK ON YOU'
                : impact(t)
      d.text(
        text,
        bar,
        labelY + (compact ? 80 : 83),
        xs,
        external ? hot : t.charge ? red : t.seals && t.cap.shield ? mint : cool,
        'left',
        false,
        span,
      )
      if (!t.seals) d.text(fieldNote(t, b), right - 10, labelY + 33, xs, external ? hot : mint, 'right')
    }
    if (hasLead && !fieldAttack && !this.blocked && p.focusAngle > 0.36 && this.inGunRange) {
      const lx = (this.guideX = leadX),
        ly = (this.guideY = leadY)
      this.layout.reserve(lx - 19, ly - 19, lx + 19, ly + 19)
      const delta = Math.sqrt(deltaX * deltaX + deltaY * deltaY)
      if (delta > edge + 17) {
        const a = (edge + 7) / delta,
          k = 9 / delta
        d.line(x + deltaX * a, y + deltaY * a, lx - deltaX * k, ly - deltaY * k, '#8ce1f6ae', 1.25)
      }
      if (!module || delta > 4) {
        const r = module ? 5.4 : 8.44
        d.arc(lx, ly, r, dark, 3.66)
        d.arc(lx, ly, r, green, 1.87)
        d.dot(lx, ly, 2, white)
      }
    }
  }

  private arrow(d: Scope, color: string, label: string, dist: number) {
    const c = d.c
    let dx = d.x - d.cx,
      dy = d.y - d.cy
    // For a directly rearward target, choose a steady turn direction.
    if (Math.abs(dx) + Math.abs(dy) < 0.63) {
      dx = 1
      dy = 0
    }
    const angle = Math.atan2(dy, dx)
    const lean = Math.cos(angle),
      lift = Math.sin(angle)
    const rX = Math.min(d.cx * (d.touch ? 0.67 : 0.78), d.cx - 118)
    const rY = d.cy * (d.touch ? 0.52 : 0.613)
    const k = 1 / Math.sqrt((lean / rX) ** 2 + (lift / rY) ** 2)
    const x = d.cx + k * lean,
      y = d.cy + k * lift
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.fillStyle = color
    c.strokeStyle = dark
    c.lineWidth = 3
    c.stroke(cue)
    c.fill(cue)
    c.restore()
    const align = lean < -0.3 ? 'left' : lean > 0.3 ? 'right' : 'center'
    const tx = x - 23 * lean,
      ty = y - 26 * lift
    const weight = clamp(label.length * 9.5, 66, 182)
    const left = align === 'left' ? tx : align === 'right' ? tx - weight : tx - weight / 2
    this.layout.reserve(left - 6, ty - 13, left + weight + 6, ty + 31)
    d.text(label, tx, ty, title, color, align, true)
    d.text(rangeText(dist), tx, ty + 19, sm, bright, align, true)
  }
  private crosshair(d: Scope, b: Battle, hit: number, kill: number) {
    const p = b.player
    const x = this.sx,
      y = this.sy
    const over = p.overheat > 0
    const tone = over ? red : b.flight.skim || p.overdrive > 0 ? cool : bright
    const r = d.touch ? 0.84 : 1
    path(d, b.gunner.active ? mountCue : reticle, x, y, r, tone, 1.88, 2.72)
    if (p.heat > 0.025) {
      const start = 0.66 * Math.PI
      d.arc(x, y, r * 30, '#0a1827c2', 4, start, start + 0.68 * Math.PI)
      d.arc(x, y, r * 30, p.heat > 0.76 ? orange : cool, 2.3, start, start + p.heat * 0.68 * Math.PI)
    }
    const aligned = this.guideX > 0 && (this.guideX - x) ** 2 + (this.guideY - y) ** 2 < 68
    d.dot(x, y, 3.58, dark)
    d.dot(x, y, 2.39, aligned ? mint : white)
    if (aligned) path(d, fine, x, y, 0.8, mint, 1.42, 1.2)
    if (hit > 0 || kill > 0) {
      d.c.globalAlpha = clamp(Math.max(hit, kill) * 1.48)
      path(
        d,
        contact,
        x,
        y,
        kill > 0 ? 1.53 : 0.88 + 0.24 * hit,
        kill > 0 ? red : bright,
        kill > 0 ? 3.6 : 2.25,
        2.01,
      )
      d.c.globalAlpha = 1
    }
    if (over) d.text('COOLING', x, y + 51, md, orange, 'center', true)
  }
}
