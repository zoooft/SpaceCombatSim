import type { Battle } from '../game/battle'
import { orderNames } from '../game/director'
import { clamp, missions } from '../game/data'
import { supportRecharge, overchargeRecharge } from '../game/combat'
import { SIEGE, LINK_PERIOD, LANCE_TIME } from '../game/encounter'
import { evadeCooldown } from '../game/flight'
import {
  Scope,
  TAU,
  bright,
  cool,
  red,
  hot,
  steel,
  line,
  md,
  sm,
  font,
  mono,
  xs,
  mint,
  white,
  ink,
  orange,
  body,
} from './scope'
import { capitalStatus } from './tactical'
import { clock, number } from './structure'

const large = font(36),
  medium = font(23),
  tight = font(17),
  key = mono(13),
  descriptor = body(14),
  title = font(25)
const strip = '#05101fd6'
const speedLimit = '#90ffeb'
const slots = '#ff8073'
const actionName = { interceptor: 'SURGE', strike: 'SALVO', bomber: 'CLUSTER', gunship: 'REPAIR' }
const charge = { interceptor: 13, strike: 11, bomber: 13.5, gunship: supportRecharge }
const relative = new Float32Array(2)

function frontPanel(d: Scope, x: number, y: number, w: number, h: number, flip = false) {
  d.slant(x, y, w, h, strip, 13, flip)
  d.line(x + (flip ? 14 : 0), y, x + w - (flip ? 0 : 14), y, line, 1.22)
  d.line(x, y + h, x + w, y + h, line)
}

export function objectives(d: Scope, b: Battle, pad = false) {
  const y = d.small ? 21 : 32,
    x = d.edge
  const stage = missions[b.level]
  const move = d.narrow
  const textWidth = move ? d.w * 0.56 : Math.min(d.w * 0.314, 502)
  d.rect(x, y, 3, move ? 59 : 71, orange)
  d.text(
    '0' + b.level + '   /   ' + stage.name.toUpperCase(),
    x + 14,
    y + 7,
    sm,
    hot,
    'left',
    true,
    textWidth - 10,
  )
  d.text(b.primary.toUpperCase(), x + 14, y + 34, title, bright, 'left', true, textWidth - 21)
  d.text(b.detail, x + 14, y + (move ? 58 : 61), descriptor, '#cae1f4', 'left', true, textWidth - 21)

  const encounter = b.encounter
  const link = encounter.linked
  const gun = encounter.siegeTime
  const siege = Number.isFinite(gun)
  const countdown = siege
    ? gun
    : link
      ? encounter.linkTime
      : encounter.charging
        ? encounter.lanceTime
        : Infinity
  if (Number.isFinite(countdown) && (!d.narrow || !d.touch)) {
    const ty = y + (move ? 85 : 87)
    const x1 = x + 14
    const hue = link ? '#ff9fa1' : countdown < (siege ? 3.6 : 9) ? red : hot
    const title = siege
      ? 'SIEGE GUN   ' + Math.ceil(countdown) + 's'
      : link
        ? 'BAY LINK   +' + Math.ceil(countdown) + 's'
        : 'BRIDGE LANCE   ' + Math.ceil(countdown) + 's'
    d.text(title, x1, ty, sm, hue, 'left', true, textWidth * 0.58)
    const span = Math.min(128, textWidth * 0.32)
    const start = x1 + Math.min(164, textWidth * 0.59)
    d.rect(start, ty - 2, span, 4, '#273d53')
    d.rect(
      start,
      ty - 2,
      clamp(1 - countdown / (siege ? SIEGE.max : link ? LINK_PERIOD : LANCE_TIME)) * span,
      4,
      hue,
    )
  }

  const compact = d.narrow || d.small
  const capWidth = move ? Math.min(d.w * 0.35, 265) : compact ? 239 : 276
  const capX = d.w - x - capWidth
  const top = d.touch && !move ? y + 66 : y
  if (!(d.touch && !move && d.h < 651)) {
    capitalStatus(d, b, b.enemy, capX, top, capWidth)
    capitalStatus(d, b, b.atlas, capX, top + 54, capWidth)
  } else {
    d.text('ATLAS  ' + Math.ceil(b.atlas.integrity * 100) + '%', d.w - x, top + 9, md, cool, 'right', true)
    d.text(
      b.enemy.name.toUpperCase() + '  ' + Math.ceil(b.enemy.integrity * 100) + '%',
      d.w - x,
      top + 32,
      md,
      red,
      'right',
      true,
    )
  }
  const allies = b.roster.slots(0, false),
    foes = b.roster.slots(1, false)
  const mid = d.cx
  const span = d.small ? 72 : clamp(d.w * 0.081, 80, 135)
  const ty = move ? y + 124 : y + 5
  if (move && d.touch) {
    d.text('ALLIED ' + allies + '  /  20', x + 12, y + 97, key, cool, 'left', true)
    d.text('ENEMY ' + foes + '  /  20', x + 12, y + 118, key, red, 'left', true)
    return
  }
  d.text(clock(b.time), mid, ty + 4, md, bright, 'center', true)
  d.ticks(mid - 45 - span, ty, span, 9, allies, 20, cool, 1.62)
  d.ticks(mid + 45, ty, span, 9, foes, 20, slots, 1.62)
  d.text(number(allies), mid - 53 - span, ty + 3, medium, cool, 'right', true)
  d.text(number(foes), mid + 53 + span, ty + 3, medium, slots, 'left', true)
  const width = clamp(span * 2 + 120, 235, 396)
  if (b.level >= 2 && b.roster.rebuild[0] > 0)
    d.text('GUNSHIP REBUILD   ' + Math.ceil(b.roster.rebuild[0]) + 's', mid, ty + 30, sm, hot, 'center', true)
  else if (!d.touch) {
    const key = pad ? '[VIEW]  TACTICAL     [L3]  ' : '[TAB]  TACTICAL     [C]  '
    const order = b.ai.order
    d.text(
      key + (order === 'auto' ? 'WING' : orderNames[order].toUpperCase()),
      mid,
      ty + 28,
      xs,
      order === 'auto' ? steel : mint,
      'center',
      true,
      width,
    )
  }
  if (!compact && b.level === 2 && b.caps[1].active && b.caps[2].active) {
    const other = b.enemy === b.caps[1] ? b.caps[2] : b.caps[1]
    d.text(
      other.name.toUpperCase() + '  ' + Math.ceil(other.integrity * 100) + '%',
      d.w - x,
      top + 124,
      sm,
      slots,
      'right',
      true,
    )
  }
}

const shipArrow = new Path2D('M0-6 4 5 0 3-4 5Z')
function radar(d: Scope, b: Battle, x: number, y: number, r: number) {
  const p = b.player,
    c = d.c
  d.dot(x, y, r, '#020a17ae')
  d.arc(x, y, r, '#79b8da7a', 1.2)
  const support = p.kind === 'gunship' ? b.combat.radius : 0
  if (support) d.arc(x, y, (r - 5) * Math.sqrt(support / 1430), '#6cf7cc91', 1.6)
  else d.arc(x, y, r * 0.54, '#70b2da54', 1)
  d.line(x - r + 2, y, x + r - 2, y, '#779abb50')
  d.line(x, y, x - r * 0.53, y - r * 0.83, '#6b9abe81')
  d.line(x, y, x + r * 0.53, y - r * 0.83, '#6b9abe81')
  d.arc(x, y, r + 2.4, cool, 2.2, TAU * 0.667, TAU * 0.833)
  for (let j = 0; j < 8; j++) {
    const a = j * 0.125 * TAU
    d.line(
      x + r * Math.cos(a),
      y + r * Math.sin(a),
      x + (r - 3) * Math.cos(a),
      y + (r - 3) * Math.sin(a),
      line,
    )
  }
  for (const u of b.units) {
    if (!u.alive || u.player) continue
    const dx = u.p.x - p.p.x,
      dy = u.p.y - p.p.y,
      dz = u.p.z - p.p.z
    const dist = dx * dx + dy * dy + dz * dz
    const locked = u === p.target
    if (dist > 1500 ** 2 && !locked) continue
    relative[0] = dx * p.right.x + dy * p.right.y + dz * p.right.z
    relative[1] = -(dx * p.dir.x + dy * p.dir.y + dz * p.dir.z)
    const mag = Math.sqrt(relative[0] ** 2 + relative[1] ** 2)
    const k = ((r - 5) * clamp(Math.sqrt(mag / 1430))) / Math.max(0.01, mag)
    const px = x + relative[0] * k,
      py = y + relative[1] * k
    if (locked) d.arc(px, py, 5, white, 1.34)
    if (support && !u.team && u.ratio < 0.38) {
      const color = dist <= support * support ? mint : hot
      d.line(px - 3.5, py, px + 3.5, py, color, 2.2)
      d.line(px, py - 3.5, px, py + 3.5, color, 2.2)
    } else if (u.ace || u.kind === 'gunship') d.diamond(px, py, 3.4, u.team ? hot : cool, 1, true)
    else d.dot(px, py, u.target === p ? 2.71 : 1.91, u.team ? red : cool)
  }
  const home = b.atlas.bay
  const hx = home.x - p.p.x,
    hy = home.y - p.p.y,
    hz = home.z - p.p.z
  const homeAngle = Math.atan2(
    -hx * p.dir.x - hy * p.dir.y - hz * p.dir.z,
    hx * p.right.x + hy * p.right.y + hz * p.right.z,
  )
  const homeX = x + (r - 3) * Math.cos(homeAngle),
    homeY = y + (r - 3) * Math.sin(homeAngle)
  const base = b.highAlert > 0 ? hot : cool
  d.line(homeX - 4, homeY - 4, homeX - 4, homeY + 4, base, 1.9)
  d.line(homeX + 4, homeY - 4, homeX + 4, homeY + 4, base, 1.9)
  d.line(homeX - 4, homeY, homeX + 4, homeY, base, 1.9)
  const t = b.objective
  if (t?.alive) {
    const dx = t.p.x - p.p.x,
      dy = t.p.y - p.p.y,
      dz = t.p.z - p.p.z
    const a = Math.atan2(
      -dx * p.dir.x - dy * p.dir.y - dz * p.dir.z,
      dx * p.right.x + dy * p.right.y + dz * p.right.z,
    )
    const r1 = r - 2.7
    d.diamond(x + r1 * Math.cos(a), y + r1 * Math.sin(a), 4.9, hot, 2)
  }
  c.save()
  c.translate(x, y)
  c.fillStyle = white
  c.fill(shipArrow)
  c.restore()
}

export function flight(d: Scope, b: Battle) {
  const p = b.player,
    s = p.spec
  const velocity = Math.round(p.v.length())
  const speedColor = p.boosting ? speedLimit : b.inputs.brake ? hot : bright
  const low = p.ratio < 0.31
  const x = d.edge,
    y = d.h - d.edge
  if (d.touch) {
    const w = Math.min(d.w * 0.27, 244)
    const x1 = d.narrow ? x : d.cx - w - 33
    const y1 = d.h - 24
    d.text(velocity + ' M/S', x1, y1 - 36, md, speedColor, 'left', true)
    d.text('HULL ' + Math.ceil(p.ratio * 100) + '%', x1 + w, y1 - 36, md, low ? red : white, 'right', true)
    d.rect(x1, y1 - 20, w, 4, line)
    d.rect(x1, y1 - 20, (w * p.shield) / p.maxShield, 4, cool)
    d.rect(x1, y1 - 11, w, 5, line)
    d.rect(x1, y1 - 11, w * p.ratio, 5, low ? red : white)
    d.rect(x1, y1, w * p.boost, 3, hot)
    return
  }
  const w = d.narrow ? 252 : 284
  frontPanel(d, x, y - 111, w, 111)
  d.rect(x, y - 111, 3, 111, low ? red : cool)
  d.text(String(velocity), x + 17, y - 80, large, speedColor)
  d.text('M/S', x + 17 + String(velocity).length * 17.8, y - 75, xs, steel)
  d.text(s.frame.toUpperCase(), x + w - 17, y - 82, tight, bright, 'right')
  const barX = x + 63,
    barW = w - 128
  const hullValue = Math.ceil(p.hp)
  d.text('SHD', x + 17, y - 48, sm, cool)
  d.text('HULL', x + 17, y - 23, sm, low ? red : bright)
  d.text(String(Math.ceil(p.shield)), x + w - 16, y - 48, md, cool, 'right')
  d.text(String(hullValue), x + w - 16, y - 23, md, low ? red : bright, 'right')
  d.ticks(barX, y - 53, barW, 8, Math.ceil((12 * p.shield) / p.maxShield), 12, cool)
  d.ticks(barX, y - 28, barW, 8, Math.ceil(12 * p.ratio), 12, low ? red : bright)
  const boostX = x + 78,
    bw = w - 96
  d.text(b.inputs.brake ? 'DRIFT' : 'BOOST', x + 16, y - 134, sm, b.inputs.brake ? hot : steel, 'left', true)
  d.rect(boostX, y - 137, bw, 6, ink)
  d.rect(boostX, y - 137, bw * p.boost, 5, p.boost < 0.22 ? orange : cool)
  if (d.w > 1275 && d.h > 716) radar(d, b, x + w + 84, y - 57, 56)
}

function ability(
  d: Scope,
  keycode: string,
  label: string,
  x: number,
  y: number,
  w: number,
  cooldown: number,
  span: number,
  accent = false,
) {
  const shade = cooldown > 0 ? steel : accent ? mint : bright
  const fill = cooldown > 0 ? cool : accent ? mint : bright
  d.rect(x, y, w, 35, '#061322c9')
  d.rect(x, y + 33, w, 2, '#485b70')
  d.rect(x, y + 33, w * clamp(1 - cooldown / span), 2, fill)
  if (!d.touch) {
    d.rect(x + 6, y + 7, 19, 19, '#193149')
    d.text(keycode, x + 15.5, y + 16.5, key, cool, 'center')
  }
  const shift = d.touch ? 0 : 12
  d.text(cooldown > 0 ? Math.ceil(cooldown) + 's' : label, x + w * 0.5 + shift, y + 17, sm, shade, 'center')
}

function supportLine(d: Scope, b: Battle, x: number, y: number, w: number) {
  const r = b.combat.support(),
    p = b.player
  const compact = w < 225
  const ready = p.specialCd <= 0
  const priority = ready && (r.critical > 0 || (r.carrier && b.atlas.integrity < 0.5))
  const accent = priority ? hot : mint
  d.slant(x, y - 13, w, 26, '#041721cc', 8, true)
  const icon = x + 16
  d.line(icon, y - 4.5, icon, y + 4.5, accent, 2.4)
  d.line(icon - 4.5, y, icon + 4.5, y, accent, 2.4)
  d.text(r.radius + ' M', x + (compact ? 25 : 30), y, compact ? xs : sm, accent)
  const middle = r.wing + (r.wing === 1 ? ' ALLY' : ' ALLIES')
  d.text(middle, x + w * (compact ? 0.48 : 0.45), y, compact ? xs : sm, bright, 'center', false, w * 0.29)
  const call = r.carrier
    ? 'ATLAS'
    : r.critical
      ? r.critical + ' CRITICAL'
      : r.hurt
        ? r.hurt + ' HURT'
        : 'STABLE'
  d.text(
    call,
    x + w - (compact ? 6 : 11),
    y,
    compact ? xs : sm,
    priority ? hot : r.hurt || r.carrier ? mint : steel,
    'right',
    false,
    w * 0.32,
  )
}

export function armament(d: Scope, b: Battle, pad = false) {
  const p = b.player,
    gun = p.kind === 'gunship'
  const name = actionName[p.kind]
  const status = p.lock >= 1 && !b.flight.obscured ? mint : bright
  const color = p.ammo === 0 ? orange : status
  const y = d.h - d.edge
  if (d.touch) {
    const w = Math.min(d.w * 0.27, 244)
    const x = d.narrow ? d.w - d.edge - w : d.cx + 33
    const y1 = d.h - 24
    d.text('AMMO  ' + p.ammo, x, y1 - 36, md, color, 'left', true)
    d.ticks(x, y1 - 17, w, 8, p.ammo, p.spec.payload, color)
    d.rect(x, y1, w * clamp(1 - p.heat), 3, p.heat > 0.7 ? orange : bright)
    if (gun) supportLine(d, b, x, y1 - 64, w)
    if (!d.narrow)
      d.text(
        p.evadeCd > 0 ? 'EVADE ' + Math.ceil(p.evadeCd) + 's' : 'EVADE OK',
        x + w,
        y1 - 36,
        sm,
        steel,
        'right',
        true,
      )
    return
  }
  const w = d.narrow ? 252 : 304
  const x = d.w - d.edge - w
  frontPanel(d, x, y - 111, w, 111, true)
  d.rect(x + w - 3, y - 111, 3, 111, p.overheat > 0 ? red : hot)
  d.text(p.spec.secondary.toUpperCase(), x + 17, y - 82, medium, bright)
  d.text(String(p.ammo), x + w - 17, y - 82, large, color, 'right')
  const span = w - 36
  d.ticks(x + 17, y - 60, span, 8, p.ammo, p.spec.payload, color, 4)
  if (p.ammo < p.spec.payload) {
    const slot = (span + 4) / p.spec.payload
    d.rect(x + 17 + slot * p.ammo, y - 60, (slot - 4) * clamp(p.reload / p.spec.reload), 8, '#829bb5')
  }
  const heat = p.overheat > 0 ? 'COOLING' : p.overdrive > 0 ? 'OVERDRIVE' : 'HEAT'
  d.text(heat, x + 17, y - 25, sm, p.overdrive > 0 ? mint : p.overheat > 0 ? red : steel)
  const offset = x + 17 + (heat.length > 4 ? 96 : 58)
  d.rect(offset, y - 28, x + w - 20 - offset, 6, '#273d53')
  if (p.overdrive > 0) d.rect(offset, y - 28, (x + w - 20 - offset) * clamp(p.overdrive / 8), 6, mint)
  else d.rect(offset, y - 28, (x + w - 20 - offset) * p.heat, 6, p.heat > 0.72 ? red : orange)
  if (gun) supportLine(d, b, x, y - 175, w)
  const space = gun ? (w - 14) / 3 : (w - 7) / 2
  ability(d, pad ? 'A' : 'E', 'EVADE', x, y - 157, space, p.evadeCd, evadeCooldown)
  ability(d, pad ? 'X' : 'F', name, x + space + 7, y - 157, space, p.specialCd, charge[p.kind], gun)
  if (gun)
    ability(
      d,
      pad ? 'B' : 'R',
      'CHARGE',
      x + 2 * space + 14,
      y - 157,
      space,
      p.pulseCd,
      overchargeRecharge,
      true,
    )
}
