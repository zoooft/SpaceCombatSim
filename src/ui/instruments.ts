import { COVER_COST } from '../game/airCover'
import type { Battle } from '../game/battle'
import { orderNames } from '../game/director'
import { BRACE_COOLDOWN, BRACE_DURATION, SHIELD_DELAY, clamp, missions } from '../game/data'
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
  dark,
  orange,
  body,
} from './scope'
import { capitalStatus } from './tactical'
import { clock, number } from './structure'
import { meter, skills, symbol, tape } from './dials'
import { rangeText, percent } from './telemetry'
import { lockRange } from '../game/arsenal'

const large = font(36),
  medium = font(23),
  tight = font(17),
  key = mono(13),
  descriptor = body(14),
  title = font(25)
const strip = '#061221df'
const plate = '#030b16d4'
const amber = '#ffc85c'
const thin = mono(12)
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
  const textWidth = move ? d.w * 0.525 : Math.min(d.w * 0.314, 502)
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
  const capWidth = move ? Math.min(d.w * 0.38, 265) : compact ? 239 : 294
  const capX = d.w - x - capWidth
  const top = d.touch && !move ? y + 66 : y
  if (!(d.touch && !move && d.h < 651)) {
    capitalStatus(d, b, b.enemy, capX, top, capWidth)
    capitalStatus(d, b, b.atlas, capX, top + (compact || d.touch ? 59 : 69), capWidth)
  } else {
    d.text('ATLAS  ' + percent(b.atlas.integrity), d.w - x, top + 9, md, cool, 'right', true)
    d.text(
      b.enemy.name.toUpperCase() + '  ' + percent(b.enemy.integrity),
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
  const ty = move ? y + 134 : y + 6
  if (move && d.touch) {
    d.text('ALLIED ' + allies + '  /  20', x + 12, y + 97, key, cool, 'left', true)
    d.text('ENEMY ' + foes + '  /  20', x + 12, y + 118, key, red, 'left', true)
    return
  }
  if (!d.touch) {
    const nw = span + 92
    d.slant(mid - nw, ty - 16, nw * 2, 38, plate, 10)
    d.line(mid - nw, ty + 22, mid + nw, ty + 22, line)
    d.rect(mid - 36, ty - 16, 72, 3, steel)
  }
  d.text(clock(b.time), mid, ty + 4, md, bright, 'center', true)
  d.ticks(mid - 45 - span, ty, span, 9, allies, 20, cool, 1.62)
  d.ticks(mid + 45, ty, span, 9, foes, 20, slots, 1.62)
  d.text(number(allies), mid - 53 - span, ty + 3, medium, cool, 'right', true)
  d.text(number(foes), mid + 53 + span, ty + 3, medium, slots, 'left', true)
  const width = clamp(span * 2 + 136, 241, 419)
  const cover = b.cover
  if (!d.touch) {
    const order = b.ai.order
    const method = pad ? 'VIEW   MAP     L3   ' : 'TAB   MAP     C   '
    const orders = method + (order === 'auto' ? 'WING ORDERS' : orderNames[order].toUpperCase())
    const refill = b.level >= 2 && b.roster.rebuild[0] > 0
    const run = cover.escort
    const status =
      run?.target && !b.finishField && (!refill || Math.floor(b.time / 3) % 2 === 0)
        ? 'BOMBER   /   ' + rangeText(run.p.distanceTo(run.target.p)) + ' TO SEAL'
        : ''
    const info = status || (refill ? 'GUNSHIP REBUILD   ' + Math.ceil(b.roster.rebuild[0]) + 's' : orders)
    d.text(
      info,
      mid,
      ty + 37,
      sm,
      status ? mint : refill ? hot : order === 'auto' ? steel : mint,
      'center',
      true,
      width,
    )
    if (!compact || cover.charge || cover.strength) {
      const y1 = ty + 61
      const ready = cover.ready
      const readyColor = cover.awaitingWing ? hot : ready || cover.coverRun ? mint : steel
      const elite = cover.airborne
      const a = mid - (elite ? 154 : 99)
      const label =
        cover.dominance && !ready
          ? 'AIR CONTROL'
          : cover.awaitingWing
            ? 'ESCORT BOMBERS'
            : cover.source.toUpperCase() + ' SALVO' + (ready ? '  ' + Math.ceil(cover.untilShot) + 's' : '')
      d.slant(a, y1 - 11, elite ? 308 : 198, 23, plate, 7, true)
      for (let i = 0; i < 2 * COVER_COST; i++) {
        const full = i < cover.charge
        d.diamond(
          a + 16 + i * 14.8 + (i >= COVER_COST ? 9 : 0),
          y1,
          4.84,
          full ? mint : '#587590',
          1.12,
          full,
        )
      }
      d.text(label, a + 89, y1, xs, readyColor, 'left', false, 102)
      if (elite) {
        d.line(a + 196, y1 - 7, a + 196, y1 + 7, line)
        d.text((pad ? 'VIEW + ↑' : 'X') + '  TALON  ' + elite, a + 251, y1, sm, amber, 'center', false, 99)
      }
    }
  }
  if (!compact && !d.touch && b.level === 2 && b.caps[1].active && b.caps[2].active) {
    const other = b.enemy === b.caps[1] ? b.caps[2] : b.caps[1]
    const rate =
      other.shield > 0 ? 'SHD ' + percent(other.shield / other.maxShield) : 'HULL ' + percent(other.integrity)
    d.text(other.name.toUpperCase() + '  /  ' + rate, d.w - x, top + 149, sm, slots, 'right', true)
  }
}

const shipArrow = new Path2D('M0-6 4 5 0 3-4 5Z')
function radar(d: Scope, b: Battle, x: number, y: number, r: number) {
  const p = b.player,
    c = d.c
  const right = b.flight.sightRight,
    dir = b.flight.sightDir
  let warnings = 0,
    flak = 0
  d.dot(x, y, r, '#020a17de')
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
  // Active pursuers are drawn last. The ring remains legible when a
  // whole bomber formation and a pilot's escort occupy the same bearing.
  const escort = b.cover.escort
  for (let urgent = 0; urgent < 2; urgent++)
    for (const u of b.units) {
      if (!u.alive || u.player) continue
      const close = b.flight.closeAttack(u)
      if (close !== !!urgent) continue
      const dx = u.p.x - p.p.x,
        dy = u.p.y - p.p.y,
        dz = u.p.z - p.p.z
      const dist = dx * dx + dy * dy + dz * dz
      const locked = u === p.target
      const ace = b.flight.hunting && u.ace && !!u.team
      if (dist > 1500 ** 2 && !locked && !ace && u !== escort) continue
      relative[0] = dx * right.x + dy * right.y + dz * right.z
      relative[1] = -(dx * dir.x + dy * dir.y + dz * dir.z)
      const mag = Math.sqrt(relative[0] ** 2 + relative[1] ** 2)
      const k = ((r - 5) * clamp(Math.sqrt(mag / 1430))) / Math.max(0.01, mag)
      const px = x + relative[0] * k,
        py = y + relative[1] * k
      if (close) {
        warnings++
        const pulse = b.settings.reducedMotion ? 0 : (b.time * 1.33) % 1
        d.dot(px, py, 7.5, '#5b0e1f')
        d.arc(px, py, 7.3, white, 1.25)
        d.arc(px, py, 9.1 + pulse * 3, red, 2.54 - pulse * 1.68)
        const up = dx * b.flight.sightUp.x + dy * b.flight.sightUp.y + dz * b.flight.sightUp.z
        if (Math.abs(up) > 31) {
          const sign = up > 0 ? -1 : 1
          d.line(px - 3, py + 10 * sign, px, py + 14 * sign, white, 1.6)
          d.line(px + 3, py + 10 * sign, px, py + 14 * sign, white, 1.6)
        }
      } else if (u === escort) {
        d.diamond(px, py, 7.4, dark, 4)
        d.diamond(px, py, 7.4, mint, 1.75)
      } else if (u.elite || ace) d.arc(px, py, 6.7, amber, 1.46)
      if (locked) d.arc(px, py, 5, white, 1.34)
      if (support && !u.team && u.ratio < 0.38) {
        const color = dist <= support * support ? mint : hot
        d.line(px - 3.5, py, px + 3.5, py, color, 2.2)
        d.line(px, py - 3.5, px, py + 3.5, color, 2.2)
      } else if (u.ace || u.kind === 'gunship')
        d.diamond(px, py, 3.4, u.team ? (u.elite ? amber : hot) : cool, 1, true)
      else d.dot(px, py, close ? 3.5 : 1.91, u.team ? red : cool)
    }
  for (const cap of b.caps) {
    if (!cap.team || !cap.active) continue
    for (const gun of cap.points) {
      if (!gun.alive || gun.trackingPilot <= 0 || gun.trackingGen !== p.gen) continue
      flak++
      const dx = gun.p.x - p.p.x,
        dy = gun.p.y - p.p.y,
        dz = gun.p.z - p.p.z
      const a = Math.atan2(-dx * dir.x - dy * dir.y - dz * dir.z, dx * right.x + dy * right.y + dz * right.z)
      d.arc(x, y, r + 4, dark, 7, a - 0.14, a + 0.14)
      d.arc(x, y, r + 4, hot, 4, a - 0.14, a + 0.14)
    }
  }
  const home = b.atlas.bay
  const hx = home.x - p.p.x,
    hy = home.y - p.p.y,
    hz = home.z - p.p.z
  const homeAngle = Math.atan2(
    -hx * dir.x - hy * dir.y - hz * dir.z,
    hx * right.x + hy * right.y + hz * right.z,
  )
  const homeX = x + (r - 3) * Math.cos(homeAngle),
    homeY = y + (r - 3) * Math.sin(homeAngle)
  const base = !b.atlas.live('hangar') ? steel : b.highAlert > 0 ? hot : cool
  d.line(homeX - 4, homeY - 4, homeX - 4, homeY + 4, base, 1.9)
  d.line(homeX + 4, homeY - 4, homeX + 4, homeY + 4, base, 1.9)
  d.line(homeX - 4, homeY, homeX + 4, homeY, base, 1.9)
  const t = b.objective
  if (t?.alive) {
    const dx = t.p.x - p.p.x,
      dy = t.p.y - p.p.y,
      dz = t.p.z - p.p.z
    const a = Math.atan2(-dx * dir.x - dy * dir.y - dz * dir.z, dx * right.x + dy * right.y + dz * right.z)
    const r1 = r - 2.7
    d.diamond(x + r1 * Math.cos(a), y + r1 * Math.sin(a), 4.9, hot, 2)
  }
  c.save()
  c.translate(x, y)
  if (b.gunner.active) c.rotate(Math.atan2(p.dir.dot(right), p.dir.dot(dir)))
  c.fillStyle = white
  c.fill(shipArrow)
  c.restore()
  const threat = warnings > 0
  d.text(
    threat ? 'TAIL  ×' + warnings : flak ? 'FLAK  ×' + flak : '1.5 KM',
    x,
    y - r - 16,
    threat || flak ? sm : xs,
    threat ? red : flak ? hot : steel,
    'center',
    true,
  )
}

export function flight(d: Scope, b: Battle) {
  const p = b.player,
    s = p.spec
  const velocity = Math.round(p.v.length())
  const speedColor = p.boosting
    ? speedLimit
    : (b.gunner.active ? b.gunner.drive : b.inputs).brake
      ? hot
      : bright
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
    if (d.w > 580 && d.h > 470) radar(d, b, d.cx, d.h - 108, 36)
    return
  }
  const w = d.narrow ? Math.min(262, d.w * 0.444) : 300
  const shield = p.shield / p.maxShield
  const guard = p.brace > 0
  const regen = SHIELD_DELAY - (b.time - p.lastDamage)
  const recovering = shield < 0.998
  const hit = low || (!p.shield && p.ratio < 0.67)
  const alert = hit ? red : guard ? mint : cool
  const hullTint = low ? red : p.ratio < 0.5 ? hot : bright
  const shieldTint = guard ? mint : !p.shield ? red : shield < 0.25 ? hot : cool
  frontPanel(d, x, y - 124, w, 124)
  d.rect(x, y - 124, 3, 124, alert)
  const cap = guard
    ? 'BRACED'
    : p.stagger > 0
      ? 'IMPACT'
      : p.cruise > 0.44
        ? 'CRUISE'
        : p.boosting
          ? 'BOOST'
          : b.inputs.brake
            ? 'DRIFT'
            : s.frame.toUpperCase()
  d.text(String(velocity), x + 18, y - 94, large, speedColor)
  d.text('M/S', x + 80, y - 88, xs, steel)
  const right = x + w - 16
  tape(d, x + 121, y - 88, w - 229, p.throttle, p.boosting ? mint : bright)
  d.text(cap, right, y - 94, tight, guard ? mint : p.stagger > 0 ? red : speedColor, 'right', false, 72)
  const bx = x + 91,
    bw = w - 156
  const info = x + 40
  const sy = y - 53,
    hy = y - 25
  d.line(x + 16, y - 73, right, y - 73, line)
  symbol(d, 'shield', x + 24, sy, shieldTint, 0.85)
  symbol(d, 'hull', x + 24, hy, hullTint, 0.85)
  d.text('SHD', info, sy, thin, shieldTint)
  d.text('HULL', info, hy, thin, hullTint)
  d.text(String(Math.ceil(p.shield)), right, sy, md, shieldTint, 'right')
  d.text(String(Math.ceil(p.hp)), right, hy, md, hullTint, 'right')
  meter(d, bx, sy - 4, bw, 8, shield, shieldTint, 12, p.shieldFlash)
  meter(d, bx, hy - 4, bw, 8, p.ratio, hullTint, 12, !p.shield ? p.flash : 0)
  const boostTint = p.boost < 0.2 ? hot : p.cruise > 0.44 ? mint : cool
  const top = y - 146
  d.slant(x, top - 15, w, 31, plate, 11)
  symbol(d, 'throttle', x + 19, top, boostTint, 0.77)
  d.text('BOOST', x + 35, top, sm, boostTint)
  d.rect(bx, top - 2.5, bw, 5, '#223950')
  d.rect(bx, top - 2.5, bw * p.boost, 5, boostTint)
  d.text(percent(p.boost), right, top, sm, boostTint, 'right')
  if (recovering && !d.narrow) {
    const title = guard
      ? 'BRACE  ' + p.brace.toFixed(1) + 's'
      : regen > 0
        ? 'REGEN IN  ' + regen.toFixed(1) + 's'
        : 'RECHARGING'
    const emphasis = guard || regen <= 0 ? mint : shieldTint
    const x1 = x + 1
    d.slant(x1, top - 46, 149, 26, plate, 8)
    d.text(title, x1 + 14, top - 33, sm, emphasis)
    if (guard || regen > 0)
      d.rect(
        x1,
        top - 21,
        144 * clamp(guard ? p.brace / BRACE_DURATION : 1 - regen / SHIELD_DELAY),
        2,
        emphasis,
      )
  }
  if (d.w > 1275 && d.h > 716) {
    const lx = x + w + 83,
      ly = y - 66
    radar(d, b, lx, ly, 59)
  } else if (d.h > 522 && d.w > 599) radar(d, b, x + w - 46, y - 201, 39)
}

function ability(
  d: Scope,
  keycode: string,
  label: string,
  icon: Parameters<typeof symbol>[1],
  x: number,
  y: number,
  w: number,
  cooldown: number,
  span: number,
  accent = false,
) {
  const shade = cooldown > 0 ? steel : accent ? mint : bright
  const fill = cooldown > 0 ? cool : accent ? mint : bright
  d.slant(x, y, w, 37, plate, 8, true)
  d.rect(x, y + 35, w, 2, '#364a60')
  d.rect(x, y + 35, w * clamp(1 - cooldown / span), 2, fill)
  d.rect(x + 7, y + 8, 19, 19, cool + '28')
  d.text(keycode, x + 16.5, y + 17.5, key, cool, 'center')
  const drawIcon = w >= 99
  if (drawIcon) symbol(d, icon, x + 40, y + 17, shade, 0.85)
  const start = x + (drawIcon ? 51 : 28)
  const text = cooldown > 0 ? cooldown.toFixed(1) + 's' : label
  const spanText = x + w - start - 5
  d.text(text, start + spanText * 0.5, y + 18, sm, shade, 'center', false, spanText)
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
        (gun ? 'BRACE ' : 'EVADE ') + (p.evadeCd > 0 ? Math.ceil(p.evadeCd) + 's' : 'OK'),
        x + w,
        y1 - 36,
        sm,
        steel,
        'right',
        true,
      )
    return
  }
  const w = d.narrow ? Math.min(261, d.w * 0.444) : gun ? 322 : 300
  const x = d.w - d.edge - w
  frontPanel(d, x, y - 124, w, 124, true)
  d.rect(x + w - 3, y - 124, 3, 124, p.overheat > 0 ? red : hot)
  const left = x + 17,
    right = x + w - 18
  const size = w - 35
  symbol(d, p.kind, left + 11, y - 95, color, 1.11)
  d.text(p.spec.secondary.toUpperCase(), left + 35, y - 96, medium, bright, 'left', false, w - 126)
  d.text(String(p.ammo), right, y - 94, large, color, 'right')
  d.ticks(left, y - 70, size, 8, p.ammo, p.spec.payload, color, 4)
  if (p.ammo < p.spec.payload) {
    const slot = (size + 4) / p.spec.payload
    d.rect(left + slot * p.ammo, y - 70, (slot - 4) * clamp(p.reload / p.spec.reload), 8, steel)
  }
  const guide = p.lock >= 1 && !b.flight.obscured
  const tag = guide ? 'LOCKED' : p.lock > 0 && !b.flight.obscured ? 'TRACKING' : 'LOCK RANGE'
  const range = rangeText(lockRange(p.kind))
  const loading = p.ammo < p.spec.payload
  d.text(tag + '   ' + range, left, y - 46, xs, guide ? mint : steel)
  const more = loading
    ? '+' + Math.max(0, p.spec.reload - p.reload).toFixed(1) + 's'
    : (pad ? 'LT' : 'RMB') + '   FIRE'
  d.text(more, right, y - 46, xs, loading ? hot : steel, 'right')
  const heat = p.overheat > 0 ? 'COOLING' : p.overdrive > 0 ? 'OVERDRIVE' : 'HEAT'
  const tint = p.overheat > 0 ? red : p.overdrive > 0 ? mint : p.heat > 0.71 ? hot : steel
  symbol(d, 'heat', left + 6, y - 21, tint, 0.76)
  d.text(heat, left + 23, y - 21, sm, tint)
  const at = left + (heat === 'HEAT' ? 72 : 105)
  meter(d, at, y - 24, right - at, 6, p.heat, p.heat > 0.72 ? red : orange, 10)
  if (gun) supportLine(d, b, x, y - 190, w)
  const space = gun ? (w - 14) / 3 : (w - 7) / 2,
    base = y - 167
  ability(
    d,
    pad ? 'A' : 'E',
    gun ? 'BRACE' : 'EVADE',
    gun ? 'brace' : 'evade',
    x,
    base,
    space,
    p.evadeCd,
    gun ? BRACE_COOLDOWN : evadeCooldown,
  )
  ability(
    d,
    pad ? 'X' : 'F',
    name,
    skills[p.kind],
    x + space + 7,
    base,
    space,
    p.specialCd,
    charge[p.kind],
    gun,
  )
  if (gun)
    ability(
      d,
      pad ? 'B' : 'R',
      'CHARGE',
      'charge',
      x + 2 * space + 14,
      base,
      space,
      p.pulseCd,
      overchargeRecharge,
      true,
    )
}
