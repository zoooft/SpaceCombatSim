import { Vector3 } from 'three'
import type { BattleView } from '../art/battleview'
import type { Battle } from '../game/battle'
import { flightTime } from '../game/aim'
import { gunLife, lockRange, penetration } from '../game/arsenal'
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
  ink,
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
import type { PilotInput } from '../input'

const point = new Vector3()
const reticle = new Path2D(
  'M-37 0h17M37 0H20M0-29v8M-9 24l9-5 9 5 M-21-12A24 24 0 0 1-7-23M7-23A24 24 0 0 1 21-12M-22 10A24 24 0 0 0-11 21M22 10A24 24 0 0 1 11 21',
)
const fine = new Path2D('M-10 0h4m12 0h4M0-10v4m0 12v4')
const marker = new Path2D('M-5-3 0 1 5-3')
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

  draw(d: Scope, v: BattleView, input: PilotInput, t: number, hit: number, kill: number) {
    const b = v.battle,
      p = b.player,
      target = p.target
    const range = target?.alive ? target.p.distanceTo(p.p) : 500
    this.aimDistance = range
    const chase = v.chase
    d.direction(chase.origin, chase.dir, clamp(range, 90, 1800))
    this.sx = d.x
    this.sy = d.y
    this.contacts(d, b, t)
    this.guideX = this.guideY = -1
    this.targetVisible = false
    this.inGunRange = false
    if (!input.rear) {
      if (target?.alive) this.track(d, b, target, t)
      if (b.flight.approach.active) this.flankMarker(d, b, t)
      if (!d.touch && input.steering && input.guide === 'keyboard') this.virtualStick(d, input)
      this.crosshair(d, b, hit, kill)
    } else {
      d.text('REAR VIEW', d.cx, d.cy * 0.44, md, bright, 'center', true)
    }
  }
  private flankMarker(d: Scope, b: Battle, time: number) {
    const point = b.flight.approach.point
    const dist = Math.round(b.player.p.distanceTo(point))
    const on = d.project(point)
    const x = d.x,
      y = d.y
    if (!on || x < 65 || x > d.w - 65 || y < 92 || y > d.h - 98) {
      // Retain the target bearing as the only edge arrow when looking away.
      if (this.targetVisible) this.arrow(d, cool, 'FLANK', dist)
      return
    }
    if (this.targetVisible && Math.hypot(this.targetX - x, this.targetY - y) < 62) return
    const above = y < this.sy
    const labelY = y + (above ? -31 : 32)
    const r = 1 + 0.08 * Math.sin(5.4 * time)
    if (Math.hypot(this.sx - x, this.sy - y) > 35) path(d, flank, x, y, r, cool, 2, 2.5)
    this.flankLabel(d, x, labelY, dist)
  }
  private flankLabel(d: Scope, x: number, y: number, dist: number) {
    if (Math.abs(this.sx - x) < 80 && Math.abs(this.sy - y) < 48) return
    d.slant(x - 61, y - 11, 122, 22, shade)
    d.text('FLANK  /  ' + rangeText(dist), x, y, sm, cool, 'center')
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
    for (const e of b.units) {
      if (!e.alive || e === p || e === p.target) continue
      const dist = p.p.distanceToSquared(e.p)
      if (!d.project(e.p) || d.z < 4 || d.y < 85 || d.y > d.h - 88) continue
      const r = clamp((e.radius * 1.21 * d.pixels) / d.z, 3, 57)
      const x = d.x,
        y = d.y - 5 - r
      const center = (x - this.sx) ** 2 + (y - this.sy) ** 2
      if (center < 31 ** 2 || (center < 59 ** 2 && !e.team)) continue
      const hostile = !!e.team,
        focus = e.target === p,
        important = e.ace || e.kind === 'gunship'
      if (!hostile && !important && dist > 810 * 810) continue
      c.globalAlpha =
        (important || focus ? 1 : hostile ? 0.76 : 0.54) * clamp(1.33 - Math.sqrt(dist) / 2100, 0.38, 1)
      if (important || focus) {
        d.diamond(x, y - 4, important ? 5 : 4, shade, 4)
        d.diamond(x, y - 4, important ? 5 : 4, hostile ? (important ? amber : red) : mint, 1.6)
        if (important && dist < (e.elite ? 1520 : 820) ** 2)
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
    const objective = b.objective
    for (const cap of b.caps) {
      if (!cap.team || !cap.active || cap.warded) continue
      for (const h of cap.points) {
        if (!h.vulnerable || h === p.target) continue
        const goal = h === objective
        const lance = h.system === 'bridge' && b.encounter.charging
        const important = lance || h.required || h.system === 'core'
        const dist = h.p.distanceTo(p.p)
        if (!goal && ((!important && dist > 956) || dist > 1950)) continue
        const on = d.project(h.p)
        if (!on) {
          if (goal && !p.target) this.arrow(d, hot, 'OBJECTIVE', Math.round(dist))
          continue
        }
        if (d.z < 12) continue
        const x = d.x,
          y = d.y
        if ((x - this.sx) ** 2 + (y - this.sy) ** 2 < 28 * 28) continue
        const r = (important ? 7.1 : 5.6) + (goal ? 1.41 * Math.sin(t * 4) : 0)
        c.globalAlpha = goal ? 0.9 : important ? 0.65 : 0.51
        const hue = h.hacked ? mint : important ? amber : red
        d.diamond(x, y, r, shade, 4)
        d.diamond(x, y, r, hue, 1.63)
        if (goal) d.diamond(x, y, r * 0.37, hue, 1, true)
        if (lance && b.encounter.lanceTime < 18) d.text('BRIDGE', x, y - r - 18, small, red, 'center', true)
        else if (!p.target && goal) d.text(h.name.toUpperCase(), x, y - r - 18, small, hot, 'center', true)
      }
    }
    c.globalAlpha = 1
    if (d.project(b.atlas.bay) && p.p.distanceToSquared(b.atlas.bay) < 1750 * 1750 && d.z > 20) {
      const x = d.x,
        y = d.y
      d.diamond(x, y, 13, ink, 4)
      d.diamond(x, y, 13, cool, 1.9)
      d.line(x - 5, y, x + 5, y, cool, 2.2)
      d.line(x, y - 5, x, y + 5, cool, 2.2)
      if (!b.flight.nearBay) d.text('ATLAS  /  BAY', x, y + 29, sm, cool, 'center', true)
    }
  }
  private track(d: Scope, b: Battle, t: Target, time: number) {
    const p = b.player
    const module = t.type === 'system'
    const gen = t.type === 'craft' ? t.gen : 0
    const elite = !module && t.elite
    if (this.id !== t.id || this.generation !== gen || this.elite !== elite || this.owner !== t) {
      this.elite = elite
      this.owner = t
      this.id = t.id
      this.generation = gen
      this.label = module ? t.name.toUpperCase() : craftLabel(t)
    }
    const on = d.project(t.p)
    const x = (this.targetX = d.x),
      y = (this.targetY = d.y)
    const inBounds = on && x > 40 && x < d.w - 40 && y > 57 && y < d.h - 54
    const dist = Math.round(this.aimDistance)
    const flipped = module && t.hacked > 0
    const color = flipped ? mint : module ? hot : elite ? amber : red
    this.blocked = b.flight.obscured
    const cueColor = this.blocked ? steel : color
    if (!inBounds) {
      this.arrow(d, color, this.label, dist)
      return
    }
    this.targetVisible = true
    const lock = p.lock,
      complete = lock >= 1 && !this.blocked
    const projected = (d.pixels * t.radius) / Math.max(1, d.z)
    const size = clamp(projected * 1.19 + 7, module ? 23 : 18, Math.min(d.h * 0.14, 102))
    const expansion = clamp(1 - lock) * 4
    const edge = size + expansion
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
    const solution = flightTime(p.p, t.p, t.v, p.spec.shot)
    this.inGunRange = solution <= gunLife(p.kind)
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
    const penetrates = shell < 0.01 ? (shell * 100).toFixed(1) : String(Math.round(shell * 100))
    const guideRange = dist <= lockRange(p.kind)
    const frozen = module && t.sealed
    const state = this.blocked
      ? 'BLOCKED'
      : frozen
        ? 'SEALED'
        : complete
          ? 'LOCKED'
          : lock > 0.05
            ? 'TRACKING'
            : this.inGunRange
              ? 'GUN RANGE'
              : guideRange
                ? 'CAN LOCK'
                : 'CLOSE IN'
    const colorState = this.blocked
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
    const h = aux ? 84 : 65
    d.slant(left, labelY - 13, width, h, '#061220c4', 9, side === -1)
    d.rect(labelX - (side === 1 ? 0 : 2), labelY - 13, 2, h, cueColor)
    d.text(
      flipped ? 'CAPTURED  ' + Math.ceil(t.hacked) + 's' : this.label,
      bar,
      labelY + 2,
      title,
      flipped ? mint : elite ? amber : white,
      'left',
      false,
      span,
    )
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
      const note = flash
        ? module
          ? 'SEAL BREACHED'
          : 'ION DISRUPTION'
        : frozen
          ? 'ESCORT OUR BOMBERS'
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
    if (hasLead && !this.blocked && p.focusAngle > 0.36 && this.inGunRange) {
      const lx = (this.guideX = leadX),
        ly = (this.guideY = leadY)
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
    path(d, reticle, x, y, r, tone, 1.88, 2.72)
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
