import type { MapCursor } from './mapCursor'
import { talonName } from '../game/airCover'
import type { Battle } from '../game/battle'
import { orderNames } from '../game/director'
import { type Capital, type System } from '../game/capital'
import { clamp, distinctions, missions, type Side } from '../game/data'
import { FIELD_RESET } from '../game/capital'
import { CHARGE } from '../game/fleet'
import { COVER_COST } from '../game/airCover'
import { mapHull, scaleLabel } from './schematics'
import { sectorPlot } from './sectorPlot'
import { clock } from './structure'
import { hullValue, percent, rangeText, scopeText } from './telemetry'
import {
  cool,
  font,
  hot,
  bright,
  line,
  md,
  mint,
  red,
  Scope,
  sm,
  steel,
  white,
  xs,
  orange,
  body,
} from './scope'

const types: System[] = ['shield', 'defense', 'battery', 'hangar', 'engine', 'bridge', 'core']
const captions: Record<System, string> = {
  shield: 'GENERATORS',
  defense: 'FLAK GRID',
  battery: 'BATTERIES',
  hangar: 'HANGARS',
  engine: 'ENGINES',
  bridge: 'BRIDGE',
  core: 'REACTOR',
}
const affected: Record<System, string> = {
  shield: 'GEN',
  battery: 'GUN',
  defense: 'FLAK',
  hangar: 'BAY',
  engine: 'DRIVE',
  bridge: 'BRIDGE',
  core: 'CORE',
}
const big = font(26),
  small = font(18),
  entry = font(16),
  missionTitle = font(30)
const prompt = body(15)
const dead = '#7893aa',
  gold = '#ffc45b',
  fill = '#030f1fde'

/** Read hull and screen independently. In particular, an intact keel with
 * collapsing primary shields must never present as a single "100%" readout. */
export function capitalStatus(d: Scope, b: Battle, c: Capital, x: number, y: number, w: number) {
  const shield = c.shield / c.maxShield
  const compact = d.touch || d.small || d.narrow
  const color = c.team ? red : cool
  const h = compact ? 53 : 63
  const art = compact ? Math.min(74, w * 0.297) : 96
  const bar = x + art + 12,
    span = x + w - 12 - bar
  const value = !c.team && shield < 0.25 ? hot : color
  const tint = c.integrity < 0.32 ? red : white
  d.slant(x, y, w, h, fill, 13, true)
  d.rect(x + w - 2.4, y, 2.4, h, color)
  d.line(x + 14, y, x + w - 4, y, '#638cb04f', 1.12)
  d.line(x + art + 2, y + 8, x + art + 2, y + h - 8, '#6286a845')
  const log = c.gunnery
  const alert = b.fleet.warning
  const gun = alert?.cap === c ? alert : c.nextBattery
  const shot = gun?.timer ?? Infinity
  const stopped = log.stopped >= log.fired && b.time - log.stopped < 1.45 ? log.canceled : null
  const recent = b.time - log.fired < 0.92 ? log.gun : null
  const charging = shot <= CHARGE && !stopped && (!recent || shot < 1.35 || gun === alert)
  const indicator = stopped || (charging ? gun : recent)
  const label = indicator?.system === 'bridge' ? 'LANCE' : indicator ? 'GUN ' + indicator.number : ''
  const status = stopped
    ? label + ' STOPPED'
    : charging
      ? label + '  ' + Math.max(0, shot).toFixed(1) + 's'
      : recent
        ? label + ' FIRED'
        : ''
  const readout = stopped ? (c.team ? mint : hot) : charging || recent ? color : tint
  const flash = b.time - log.received
  const center = x + art * 0.5 + 3
  if (flash < 1.36 && log.from) {
    const module = log.mount
    const hit = log.field
      ? 'FIELD'
      : module
        ? affected[module.system] + (module.designation !== module.name ? ' ' + module.number : '')
        : 'HULL'
    const result =
      log.damage > 0 ? '−' + Math.max(1, Math.round(log.damage)) : module?.sealed ? 'SEALED' : 'BLOCKED'
    const hue = c.team ? mint : hot
    d.text(hit, center, y + h * 0.32, compact ? xs : sm, hue, 'center', false, art - 12)
    d.text(result, center, y + h * 0.63, compact ? entry : small, white, 'center', false, art - 12)
    d.rect(x + 12, y + h - 7, (art - 17) * clamp(1 - flash / 1.36), 1.7, hue)
  } else
    mapHull(d, c, center, y + 0.49 * h, art - 9, h - 12, indicator?.id ?? b.player.target?.id ?? -1, true)
  if (charging) d.rect(x + art + 2, y, (w - art - 4) * clamp(1 - shot / CHARGE), 2.4, color)
  const header = y + (compact ? 11 : 13)
  d.text(
    c.name.toUpperCase(),
    bar,
    header,
    compact ? entry : small,
    color,
    'left',
    false,
    span * (status ? 0.45 : 0.61),
  )
  d.text(
    status || percent(c.integrity),
    bar + span,
    header,
    compact ? xs : sm,
    readout,
    'right',
    false,
    span * (status ? 0.52 : 0.36),
  )
  const baseY = y + (compact ? 27 : 32)
  const offset = compact ? 31 : 34
  const meter = span - offset
  const ft = compact ? xs : sm
  d.text('SHD', bar, baseY, ft, shield > 0 ? value : dead)
  d.text('HUL', bar, baseY + (compact ? 14 : 17), ft, tint)
  for (let i = 0; i < 2; i++) {
    const yy = baseY + i * (compact ? 14 : 17) - 2.8
    const length = i ? meter : meter - (compact ? 34 : 39)
    const fill = i ? c.integrity : shield
    d.rect(bar + offset, yy, length, 5.6, '#263f54')
    if (fill > 0) d.rect(bar + offset, yy, length * fill, 5.6, i ? tint : value)
    if (!i) {
      const cap = c.capacity / c.maxShield
      if (cap < 1) d.rect(bar + offset + length * cap, yy, length * (1 - cap), 5.6, '#131e30')
      if (c.recharge > 0)
        d.rect(bar + offset, yy + 3, length * cap * clamp(1 - c.recharge / FIELD_RESET), 2.6, hot)
      for (let j = 1; j < c.generators; j++)
        d.rect(bar + offset + (j * length) / c.generators - 0.9, yy, 1.8, 6.1, '#030f1f')
      d.text(
        fill ? percent(fill) : c.recharge > 0 ? Math.ceil(c.recharge) + 's' : 'OFF',
        bar + span,
        yy + 2.9,
        ft,
        fill ? value : c.recharge > 0 ? hot : dead,
        'right',
      )
    }
  }
}

function HP(
  d: Scope,
  x: number,
  y: number,
  w: number,
  caption: string,
  n: number,
  limit: number,
  color: string,
) {
  d.text(caption, x, y, sm, color)
  d.text(hullValue(n) + ' / ' + hullValue(limit), x + w, y, scopeText, bright, 'right', false, w * 0.52)
  d.rect(x, y + 12, w, 4.5, '#273d51')
  if (n > 0 && limit > 0) d.rect(x, y + 12, (n / limit) * w, 4.5, color)
}

function column(
  d: Scope,
  b: Battle,
  c: Capital,
  x: number,
  y: number,
  w: number,
  h: number,
  plot: MapCursor,
) {
  const compact = w < 304 || h < 466
  const base = c.team ? red : cool
  const gap = compact ? 21 : 27
  const room = h - 7 * gap - (compact ? 154 : 182)
  const size = clamp(room, 35, c.station ? 216 : 177)
  const inset = compact ? 12 : 17
  const left = x + inset,
    right = x + w - inset
  const tag = compact ? xs : scopeText
  const alert = b.fleet.warning
  const next = alert?.cap === c ? alert : c.nextBattery
  const charging = next && next.timer <= CHARGE ? next : null
  d.slant(x, y, w, h, fill, 15, !!c.team)
  d.line(x + (c.team ? 15 : 0), y, x + w - (c.team ? 0 : 15), y, base, 2.26)
  d.text(c.name.toUpperCase(), left, y + 23, compact ? small : big, base)
  d.text(c.holding ? 'PICKET' : scaleLabel(c), right, y + 23, tag, steel, 'right')
  d.text(c.label.toUpperCase(), left, y + 47, sm, steel, 'left', false, w * 0.578)
  d.text(rangeText(c.p.distanceTo(b.player.p)), right, y + 47, tag, base, 'right')
  mapHull(d, c, x + w * 0.5, y + 65 + size * 0.5, w - 2 * inset, size, b.player.target?.id ?? -1, false, plot)
  if (!c.team) plot.pin('guard', x + w * 0.5, y + 32.5 + size * 0.5, w * 0.5, 32.5 + size * 0.5, true)
  else {
    const first = b.pickObjective(b.player.p, c)
    if (first) plot.pin(first, x + w * 0.5, y + 31, w * 0.5, 31, true)
  }
  let row = y + 84 + size
  if (h > 388) {
    const reset =
      c.recharge > 0 ? 'RESET ' + Math.ceil(c.recharge) + 's' : c.capacity ? 'SHIELD' : 'FIELD OFF'
    HP(d, left, row, right - left, reset, c.shield, c.capacity, c.recharge > 0 ? hot : base)
    if (c.recharge > 0) d.rect(left, row + 13, clamp(1 - c.recharge / FIELD_RESET) * (right - left), 3, hot)
    HP(d, left, row + 32, right - left, 'HULL', c.hull, c.maxHull, c.integrity < 0.34 ? red : bright)
    row += 66
  } else {
    d.text(
      c.recharge > 0 ? 'RESET ' + Math.ceil(c.recharge) + 's' : 'SHD ' + percent(c.shield / c.maxShield),
      left,
      row,
      sm,
      base,
    )
    d.text('HULL ' + percent(c.integrity), right, row, sm, white, 'right')
    row += 21
  }
  for (const system of types) {
    let total = 0,
      active = 0,
      required = false,
      selected = false,
      seals = 0
    for (const p of c.points) {
      if (p.system !== system) continue
      total++
      if (p.alive) active++
      if (b.player.target === p) selected = true
      required ||= p.required
      seals += p.seals
    }
    if (!total) continue
    if (c.team && active) {
      // Clicking a multi-mount row again walks the surviving emplacements.
      let first = null,
        after = null,
        urgent = system === 'battery' ? charging : null,
        seen = false
      for (const part of c.points) {
        if (!part.vulnerable || part.system !== system) continue
        if (!first) first = part
        if (part.trackingPilot > 0 && part.trackingGen === b.player.gen && !urgent) urgent = part
        if (seen && !after) after = part
        if (b.player.target === part) seen = true
      }
      // The first selection follows a broadcast warning. Once a mount in
      // the row is selected, subsequent clicks visit every survivor.
      if (first) plot.pin((seen ? after : urgent) ?? first, x + w * 0.5, row, w * 0.493, gap * 0.5, true)
    }
    if (selected) d.rect(x + 1, row - gap * 0.441, w - 2, gap * 0.904, '#f58c2723')
    if (
      active &&
      required &&
      c.team &&
      !c.holding &&
      (b.level !== 1 || c.kind !== 'dreadnought' || system === 'shield')
    )
      d.rect(x + 5, row - 4.5, 3, 9, hot)
    const tint = active ? (selected ? hot : bright) : dead
    d.text(c.station && system === 'shield' ? 'PYLONS' : captions[system], left, row, tag, tint)
    const start = left + (compact ? 76 : 103)
    const width = clamp((right - start - (compact ? 57 : 84)) / total - 3, 3, 17)
    if (right - start >= 84 && system !== 'core') {
      let i = 0
      for (const p of c.points) {
        if (p.system !== system) continue
        const u = start + i++ * (width + 3)
        if (p === charging) d.rect(u - 1, row - 5.5, width + 2, 11, white)
        d.rect(u, row - 3.47, width, 6.94, '#233c56')
        if (p.alive)
          d.rect(
            u,
            row - 3.47,
            width * p.ratio,
            6.94,
            p.hacked > 0 ? mint : p.sealed ? gold : p.ratio < 0.43 ? hot : base,
          )
        else d.line(u, row + 3, u + width, row - 3, steel)
      }
    }
    let status = active ? active + ' / ' + total : 'OFFLINE'
    if (system === 'engine') status = active ? active + '/' + total + '  ' + percent(c.thrust) : 'DRIFT'
    if (system === 'hangar' && !active) status = 'NO LAUNCH'
    if (active && c.holding && system === 'core') status = 'JUMP LOCK'
    else if (active && system === 'core') status = c.coreOpen ? 'EXPOSED' : 'ARMORED'
    if (active && seals && c.team && !c.holding && (system === 'shield' || c.coreOpen))
      status = seals + (seals === 1 ? ' SEAL' : ' SEALS')
    d.text(
      status,
      right,
      row,
      tag,
      !active ? dead : seals && status.includes('SEAL') ? gold : base,
      'right',
      false,
      compact ? 57 : 82,
    )
    row += gap
  }
  if (y + h - row > 11) {
    const t = next?.timer ?? Infinity
    const hazard = !!charging
    if (charging && c.team && y + h - row > 15) {
      d.rect(x + 6, y + h - 29, w - 12, 24, '#ff805522')
      plot.pin(charging, x + w * 0.5, y + h - 17, w * 0.49, 12, true)
    }
    const text = c.holding
      ? 'CORE SEALED UNTIL JUMP'
      : !Number.isFinite(t)
        ? 'BATTERIES SILENT'
        : hazard && next
          ? next.label + '   /   FIRE IN ' + Math.max(t, 0).toFixed(1) + 's'
          : 'BROADSIDE IN ' + Math.ceil(t) + 's'
    d.text(text, left, y + h - 17, sm, hazard ? base : steel, 'left', false, w - inset * 2)
  }
}

function strength(d: Scope, b: Battle, x: number, y: number, w: number, team: Side) {
  let interceptors = 0,
    bombers = 0,
    heavies = 0,
    fighters = 0
  for (const u of b.roster.teams[team]) {
    if (!u.alive) continue
    if (u.kind === 'interceptor') interceptors++
    else if (u.kind === 'bomber') bombers++
    else if (u.kind === 'gunship') heavies++
    else fighters++
  }
  const base = team ? red : cool
  d.text((team ? 'HOSTILE' : 'ALLIED') + '    ' + b.roster.slots(team, false) + ' / 20', x, y, sm, base)
  if (b.level >= 2 && b.roster.rebuild[team] > 0)
    d.text('REFIT ' + Math.ceil(b.roster.rebuild[team]) + 's', x + w, y, sm, hot, 'right')
  d.text(
    'IX ' + interceptors + '   SF ' + fighters + '   TB ' + bombers + '   AG ' + heavies,
    x,
    y + 23,
    sm,
    bright,
    'left',
    false,
    w,
  )
}

function order(d: Scope, b: Battle, x: number, y: number, w: number, pad: boolean) {
  let ready = 0
  for (const u of b.roster.teams[0]) if (u.alive && b.ai.commanded(u)) ready++
  const key = d.touch ? 'WING' : pad ? 'L3' : 'C'
  d.text(key + '   ' + orderNames[b.ai.order].toUpperCase(), x, y, small, cool)
  d.text(ready + ' / 4', x + w, y, sm, bright, 'right')
  const cover = b.cover
  const info =
    cover.dominance && !cover.ready
      ? 'AIR CONTROL'
      : cover.awaitingWing
        ? 'NO BOMBER IN RANGE'
        : cover.ready
          ? cover.source.toUpperCase() + ' IN ' + Math.ceil(cover.untilShot) + 's'
          : cover.source.toUpperCase() + ' SALVO'
  d.text(info, x, y + 27, sm, steel, 'left', false, w - 80)
  for (let i = 0; i < COVER_COST * 2; i++)
    d.diamond(
      x + w - 58 + i * 14 + (i >= COVER_COST ? 10 : 0),
      y + 27,
      4.14,
      i < cover.charge ? mint : '#365169',
      1.1,
      true,
    )
}

export function tactical(d: Scope, b: Battle, plot: MapCursor, pad = false) {
  plot.begin(d.w, d.h)
  const width = Math.min(1540, d.w - 2 * d.edge),
    left = d.cx - width / 2,
    right = left + width
  const held = b.player.target,
    enemy = held?.type === 'system' && held.team && held.alive ? held.cap : b.enemy
  const other = b.caps.length < 3 ? null : b.caps[1] === enemy ? b.caps[2] : b.caps[1]
  const thin = d.h < 700,
    portrait = d.w < 938 || d.narrow
  const compact = thin || portrait,
    sep = compact ? 11 : 21
  const limit = portrait ? Math.min(1240, width + 692) : 680
  const clearance = portrait && d.touch ? 126 : thin ? 66 : 83
  const top = Math.max(82, (d.h - limit) * 0.5),
    height = Math.min(limit, d.h - top - clearance)
  const columnWidth = portrait ? (width - sep) * 0.5 : clamp(width * 0.25, 240, 371)
  const footer = top + height
  const mapHeight = portrait ? clamp(height * 0.49, 138, height - 384) : height
  d.rect(0, 0, d.w, d.h, '#020814ed')
  const mission = missions[b.level]
  d.rect(left, top - 58, 3, 41, orange)
  d.text('TACTICAL DISPLAY', left + 13, top - 42, compact ? big : missionTitle, white)
  d.text('0' + b.level + '   /   ' + mission.name.toUpperCase(), left + 14, top - 16, sm, hot)
  d.text(mission.place.toUpperCase(), right, top - 43, big, steel, 'right')
  d.text(clock(b.time) + '   /   LIVE', right, top - 16, sm, mint, 'right')
  if (!portrait && width > 960) {
    d.text(b.primary.toUpperCase(), d.cx, top - 44, small, bright, 'center', false, width * 0.35)
    d.text(b.detail, d.cx, top - 18, prompt, steel, 'center', false, width * 0.39)
  }
  const mapX = portrait ? left : left + columnWidth + sep
  const mapWidth = portrait ? width : width - 2 * (columnWidth + sep)
  const y = portrait ? top + mapHeight + sep : top
  const remaining = portrait ? height - mapHeight - sep : height
  const showStats = remaining > 547
  const cellH = Math.max(334, remaining - (showStats ? 137 : 0))
  sectorPlot(d, b, mapX, top, mapWidth, mapHeight, plot)
  column(d, b, b.atlas, left, y, columnWidth, cellH, plot)
  const second = right - columnWidth
  column(d, b, enemy, second, y, columnWidth, cellH, plot)
  if (showStats) {
    const base = footer - 112
    for (let i = 0; i < 2; i++) {
      const xx = i ? second : left
      d.rect(xx, base - 9, columnWidth, 57, fill)
      strength(d, b, xx + 14, base + 6, columnWidth - 28, i as Side)
      d.line(xx, base + 56, xx + columnWidth, base + 56, line)
    }
    order(d, b, left + 14, base + 76, columnWidth - 28, pad)
    if (other) {
      if (other.active) {
        capitalStatus(d, b, other, second, footer - 62, columnWidth)
        const first = b.pickObjective(b.player.p, other)
        if (first) plot.pin(first, second + columnWidth * 0.5, footer - 31, columnWidth * 0.5, 31, true)
      } else {
        d.text(other.name.toUpperCase(), second + 14, base + 86, small, steel)
        d.text(other.jumped ? 'JUMPED' : 'DESTROYED', right - 13, base + 86, sm, steel, 'right')
      }
    } else {
      d.text(
        'TRENCH  /  ' + (enemy.coreOpen ? 'OPEN' : 'SEALED'),
        second + 14,
        base + 77,
        small,
        enemy.coreOpen ? mint : hot,
      )
      d.text('APPROACH FROM EITHER POLE', second + 14, base + 101, xs, steel)
    }
  }
  const ribbon = distinctions[b.level],
    earned = b.progress.ribbons.includes(b.level)
  const bonus = earned
    ? ribbon.name + '   /   Earned'
    : b.bonus
      ? ribbon.name + '   /   Win for +2 TP'
      : 'Bonus   /   ' + ribbon.objective + '   +2 TP'
  if (!portrait && height > 420) {
    d.text(bonus, d.cx, footer + 27, prompt, b.bonus || earned ? mint : hot, 'center', false, width * 0.413)
    d.text('REQUIRED SYSTEMS', left + 12, footer + 27, sm, steel)
    d.rect(left, footer + 22, 4, 10, hot)
    if (!d.touch)
      d.text(
        b.gunner.active
          ? pad
            ? 'RT  SET COURSE   LT  + WING'
            : 'LMB  SET COURSE    RMB  + WING'
          : pad
            ? 'RT  TARGET    LT  FOCUS WING'
            : 'LMB  TARGET    RMB  FOCUS WING',
        right,
        footer + 27,
        sm,
        steel,
        'right',
      )
  }
  if (!showStats) {
    d.text(
      'SLOTS    ' + b.roster.slots(0, false) + ' / 20    ' + b.roster.slots(1, false) + ' / 20',
      left,
      footer + (portrait ? 20 : 53),
      sm,
      steel,
    )
    d.text(
      (d.touch ? 'WING' : pad ? 'L3' : 'C') + '   ' + orderNames[b.ai.order].toUpperCase(),
      right - (d.touch && !portrait ? 234 : 0),
      footer + (portrait ? 20 : 53),
      sm,
      cool,
      'right',
    )
  }
  if (portrait)
    d.text(
      bonus,
      d.cx,
      footer + (showStats ? 24 : 48),
      md,
      b.bonus || earned ? mint : hot,
      'center',
      false,
      width,
    )
  drawContact(d, b, plot, mapX, top, mapWidth, mapHeight, pad)
}

const routeDots = [4, 5]
const pointer = new Path2D('M0 0L15 11L8 12L5 19Z')
function drawContact(
  d: Scope,
  b: Battle,
  plot: MapCursor,
  x: number,
  y: number,
  w: number,
  h: number,
  pad: boolean,
) {
  const picked = plot.feedback(b, d.touch)
  const contact = picked ? null : plot.hover(),
    t = picked ?? contact?.mark
  const c = d.c
  const touch = d.touch
  const hint = b.gunner.active
    ? touch
      ? 'TAP A CONTACT OR EMPTY SPACE'
      : 'SELECT CONTACT OR SET ORBIT'
    : touch
      ? 'TAP A CONTACT OR SYSTEM'
      : pad
        ? 'L STICK   MOVE CURSOR'
        : 'SELECT CONTACT OR SYSTEM'
  const width = w - (w > 433 ? 229 : 22)
  const baseline = y + (w > 433 ? 16 : 38)
  if (t) {
    const color = t === 'guard' ? cool : picked ? mint : gold
    if (contact?.panel) {
      c.strokeStyle = color
      c.lineWidth = 1.63
      c.strokeRect(
        contact.x - contact.rx + 2,
        contact.y - contact.ry + 1,
        contact.rx * 2 - 4,
        contact.ry * 2 - 2,
      )
    } else if (contact) {
      d.arc(contact.x, contact.y, 14, '#050d18', 3.8)
      d.arc(contact.x, contact.y, 14, color, 1.84)
    }
    const guard = b.ai.order === 'guard'
    const selected = t !== 'guard' && t === b.player.target
    const title =
      t === 'guard'
        ? guard
          ? 'DEFENDING ATLAS'
          : 'GUARD ATLAS'
        : (selected ? (picked && b.ai.order === 'focus' ? 'WING  /  ' : '◆ ') : '') +
          (t.type === 'system'
            ? t.cap.name + ' / ' + t.designation
            : t.elite
              ? talonName(t)
              : t.spec.name
          ).toUpperCase()
    const details =
      t === 'guard'
        ? guard
          ? 'GUARD ORDER ACTIVE'
          : 'ASSIGN FOUR PILOTS'
        : rangeText(t.p.distanceTo(b.player.p)) +
          '   /   ' +
          hullValue(t.hp) +
          ' HP' +
          (t.type === 'system' && t.seals ? '   /   ' + t.seals + (t.seals === 1 ? ' SEAL' : ' SEALS') : '')
    const size = Math.min(w - 22, Math.max(275, width))
    const mid = x + w * 0.5
    const below = Math.abs(plot.y - y) < 69 && Math.abs(plot.x - mid) < size * 0.6
    const yy = below ? y + h - 64 : y + 32
    d.slant(mid - size * 0.5, yy - 5, size, 48, '#04101ef5', 9)
    d.line(mid - size * 0.5, yy - 5, mid + size * 0.5 - 9, yy - 5, color, 1.42)
    d.text(title, mid, yy + 9, small, color, 'center', false, size - 20)
    d.text(details, mid, yy + 30, sm, bright, 'center', false, size - 22)
  } else {
    const g = b.gunner,
      course = !touch && g.active && plot.preview(b)
    if (course) {
      const { x: gx, y: gy, fromX, fromY, radius, point } = course
      const near = g.course === 'waypoint' && point.distanceToSquared(g.destination) < 40 ** 2
      const hue = course.clipped ? hot : near ? cool : mint
      if (!near) {
        c.save()
        c.beginPath()
        c.rect(x + 1, y + 1, w - 2, h - 2)
        c.clip()
        c.globalAlpha = 0.82
        c.setLineDash(routeDots)
        d.line(fromX, fromY, gx, gy, hue, 1.32)
        d.arc(gx, gy, Math.max(12, radius), hue, 1.65)
        c.restore()
        d.diamond(gx, gy, 6, hue, 1.4)
      }
      const right = gx < x + w * 0.5
      const tw = Math.min(206, w * 0.45),
        bx = clamp(gx + (right ? 23 : -23 - tw), x + 5, x + w - tw - 5)
      const by = clamp(gy - 42, y + 39, y + h - 78)
      d.slant(bx, by, tw, 48, '#04101ef5', 8)
      d.line(bx, by, bx + tw - 8, by, hue, 1.4)
      d.text(
        near ? 'ORBIT SET' : (pad ? 'RT' : 'LMB') + (course.clipped ? '  /  LIMIT' : '  /  SET ORBIT'),
        bx + 10,
        by + 14,
        sm,
        hue,
        'left',
        false,
        tw * 0.58,
      )
      d.text(
        rangeText(b.player.p.distanceTo(point)),
        bx + tw - 10,
        by + 14,
        sm,
        bright,
        'right',
        false,
        tw * 0.32,
      )
      d.text(
        'ALT ' + Math.round(point.y) + ' M    R ' + Math.round(g.orbit) + ' M',
        bx + 10,
        by + 34,
        xs,
        steel,
        'left',
        false,
        tw - 20,
      )
    } else if (w >= 402 || h > 267) d.text(hint, x + w * 0.5, baseline, xs, steel, 'center', true, width)
  }
  if (!plot.visible || touch) return
  c.save()
  c.translate(plot.x, plot.y)
  c.strokeStyle = '#031427'
  c.lineWidth = 3.21
  c.stroke(pointer)
  c.fillStyle = t ? gold : bright
  c.fill(pointer)
  c.restore()
}
