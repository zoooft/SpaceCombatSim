import type { Battle } from '../game/battle'
import { orderNames } from '../game/director'
import { systemNames, type Capital, type HullType, type System } from '../game/capital'
import { clamp, distinctions, missions } from '../game/data'
import { cool, font, hot, bright, line, md, mint, mono, red, Scope, sm, steel, white, xs } from './scope'

const blueprints: Record<HullType, Path2D> = {
  atlas: new Path2D(
    'M-512 -39 -472 -69 -380 -81 -381 -123 -306 -169 311 -164 329 -178 486 -174 486 -48 521 -43 521 43 486 48 486 174 329 178 311 164 -306 169 -381 123 -380 81 -472 69 -512 39Z M-352 -63V63H-127V-63ZM202 -47H41V47H202Z',
  ),
  corvette: new Path2D(
    'M-258 -21 -197 -48 -83 -54 -76 -66 121 -108 170 -116 251 -99 248 -31 264 -28 264 28 248 31 251 99 170 116 121 108 -76 66 -83 54 -197 48 -258 21Z M-158 -12H112V12H-158Z',
  ),
  carrier: new Path2D(
    'M-461 -83 -464 -135 -394 -183 308 -186 344 -202 469 -188 467 -40 449 -37 449 37 467 40 469 188 344 202 308 186 -394 183 -464 135 -461 83 -275 59 -275 -59Z M-197 -46H181V46H-197Z',
  ),
  dreadnought: new Path2D(
    'M-694 -36 -671 -77 -558 -88 -503 -163 -329 -196 -188 -164 -110 -204 122 -221 148 -257 307 -281 598 -224 643 -177 631 -50 658 -47 658 47 631 50 643 177 598 224 307 281 148 257 122 221 -110 204 -188 164 -329 196 -503 163 -558 88 -671 77 -694 36Z M-491 -37 295 -69 410 -26 410 26 295 69 -491 37Z',
  ),
  citadel: new Path2D(
    'M-346 -202H344V-81H-346Z M-346 202H344V81H-346Z M-65 -201V-690H65V-201Z M-65 201V690H65V201Z',
  ),
}
const extents: Record<HullType, number> = {
  atlas: 1090,
  carrier: 981,
  corvette: 552,
  dreadnought: 1426,
  citadel: 1535,
}
const types: System[] = ['shield', 'defense', 'battery', 'hangar', 'engine', 'bridge', 'core']
const captions: Record<System, string> = {
  shield: 'Shields',
  defense: 'Flak grid',
  battery: 'Batteries',
  hangar: 'Hangars',
  engine: 'Drives',
  bridge: 'Bridge',
  core: 'Reactor',
}
const big = font(26),
  small = font(17),
  missionTitle = font(30),
  tag = mono(13)
const rings = [385, 647]

/** Project real hardpoint offsets into a common z/x plan view. */
export function mapHull(
  d: Scope,
  c: Capital,
  x: number,
  y: number,
  w: number,
  h: number,
  focus: number,
  mini = false,
) {
  const pen = d.c,
    base = c.team ? red : cool
  const shape = blueprints[c.kind]
  const k = Math.min(w / extents[c.kind], h / extents[c.kind] / (c.station ? 1 : 0.407))
  pen.save()
  pen.translate(x, y)
  pen.scale(k, k)
  pen.strokeStyle = c.team ? '#ff767ac2' : '#68deffd9'
  pen.fillStyle = c.team ? '#cd38382f' : '#399bde40'
  pen.lineWidth = (mini ? 0.85 : 1.42) / k
  pen.fill(shape, 'evenodd')
  pen.stroke(shape)
  if (c.station) {
    for (const radius of rings) {
      d.arc(0, 0, radius, '#e5474939', 83)
      d.arc(0, 0, radius - 41, base, 1 / k)
      d.arc(0, 0, radius + 41, base, 1 / k)
    }
  }
  pen.restore()
  if (!mini) {
    for (let j = -1; j <= 1; j += 2) {
      d.line(x + j * w * 0.5, y - h * 0.5, x + j * (w * 0.5 - 12), y - h * 0.5, line)
      d.line(x + j * w * 0.5, y + h * 0.5, x + j * (w * 0.5 - 12), y + h * 0.5, line)
      d.line(x + j * w * 0.5, y + h * 0.5, x + j * w * 0.5, y + h * 0.5 - 12, line)
      d.line(x + j * w * 0.5, y - h * 0.5, x + j * w * 0.5, y - h * 0.5 + 12, line)
    }
  }
  for (const pt of c.points) {
    const px = x + pt.local.z * k,
      py = y + pt.local.x * k
    const r = mini ? 1.42 : clamp(w * 0.0135, 3.6, 6.1)
    if (!pt.alive) {
      d.line(px - r, py - r, px + r, py + r, '#8192a5', mini ? 1 : 1.47)
      d.line(px - r, py + r, px + r, py - r, '#8192a5', mini ? 1 : 1.47)
      continue
    }
    const color =
      pt.hacked > 0 ? mint : pt.id === focus ? white : pt.team && pt.vulnerable && pt.required ? hot : base
    if (pt.id === focus) d.arc(px, py, r * 1.94, hot, mini ? 1 : 1.8)
    if (pt.system === 'core') {
      d.diamond(px, py, r * 1.12, pt.vulnerable ? white : steel, mini ? 0.86 : 1.66, pt.vulnerable)
    } else if (pt.system === 'shield') d.diamond(px, py, r * 1.1, color, 1, true)
    else if (pt.system === 'defense') d.dot(px, py, r * 0.77, color)
    else d.rect(px - r * 0.77, py - r * 0.77, r * 1.54, r * 1.54, color)
  }
}

export function capitalStatus(d: Scope, b: Battle, c: Capital, x: number, y: number, w: number) {
  const color = c.team ? red : cool,
    tint = c.integrity < 0.35 ? red : bright
  d.slant(x, y, w, 49, '#020b17ba', 10, true)
  d.rect(x + w - 2, y, 2, 49, color)
  mapHull(d, c, x + 41, y + 24.5, 66, 39, b.player.target?.id ?? -1, true)
  const barX = x + 86,
    barW = w - 100
  d.text(c.name.toUpperCase(), barX, y + 14, small, color)
  d.text(Math.ceil(c.integrity * 100) + '%', x + w - 14, y + 14, sm, tint, 'right')
  d.rect(barX, y + 28, barW, 4, '#2d4056')
  if (c.shield > 0) d.rect(barX, y + 28, (c.shield / c.maxShield) * barW, 4, c.team ? '#ff9a65' : cool)
  d.rect(barX, y + 36, barW, 4, '#2d4056')
  d.rect(barX, y + 36, c.integrity * barW, 4, tint)
}

function column(d: Scope, b: Battle, c: Capital, x: number, y: number, w: number, h: number, short = false) {
  const base = c.team ? red : cool
  const compact = w < 326
  const txt = compact ? xs : tag
  const gap = short ? 26 : 31
  const title = c.name.toUpperCase()
  d.rect(x, y, w, h, '#061426d7')
  d.rect(x, y, w, 2, c.active ? base : line)
  d.text(title, x + 16, y + 23, big, c.active ? base : steel)
  d.text(
    c.active ? (c.warded ? 'WARDED' : c.team ? 'HOSTILE' : 'ALLIED') : c.jumped ? 'JUMPED' : 'DESTROYED',
    x + w - 16,
    y + 23,
    txt,
    steel,
    'right',
  )
  d.text(c.label.toUpperCase(), x + 16, y + 48, sm, steel)
  const pictureHeight = h - 7 * gap - 168
  const size = Math.min(Math.max(38, pictureHeight), 206)
  mapHull(d, c, x + w / 2, y + 68 + size * 0.5, w - 48, size, b.player.target?.id ?? -1)
  let row = y + 79 + size
  d.text('SHIELD', x + 16, row, txt, steel)
  d.text(Math.ceil(c.shield) + ' / ' + c.maxShield, x + w - 16, row, txt, base, 'right')
  row += 22
  d.text('HULL', x + 16, row, txt, steel)
  d.text(Math.ceil(c.hull) + ' / ' + c.maxHull, x + w - 16, row, txt, bright, 'right')
  row += 22
  d.line(x + 16, row, x + w - 16, row, line)
  row += 17
  for (const system of types) {
    const n = c.live(system)
    let total = 0,
      damaged = 0,
      selected = false,
      required = false
    for (const p of c.points)
      if (p.system === system) {
        total++
        if (p.hp > 0 && p.hp < p.maxHp * 0.5) damaged++
        if (b.player.target === p) selected = true
        if (p.required) required = true
      }
    if (!total) continue
    const owned = c.active && n
    d.text(
      (compact ? captions[system] : systemNames[system]).toUpperCase(),
      x + 16,
      row,
      txt,
      owned ? (selected ? hot : bright) : steel,
    )
    const label = !owned
      ? 'OFFLINE'
      : c.team && c.warded
        ? 'SEALED'
        : system === 'core'
          ? c.coreOpen
            ? 'EXPOSED'
            : 'ARMORED'
          : n + ' / ' + total
    d.text(label, x + w - 16, row, txt, !owned ? steel : damaged || selected ? hot : base, 'right')
    if (owned && required && c.team) d.rect(x + 7, row - 3, 3, 6, hot)
    row += gap
  }
  if (!short) {
    const t = c.broadside
    const bridgeOffline = !c.station && c.kind !== 'corvette' && !c.live('bridge')
    const danger = t < 4 && c.active && !c.warded && !bridgeOffline
    const note = c.active
      ? bridgeOffline || !Number.isFinite(t)
        ? 'BATTERY SILENT'
        : c.warded
          ? 'HOLDING POSITION'
          : danger
            ? 'BEAM CHARGING'
            : 'BROADSIDE IN ' + Math.max(0, Math.ceil(t)) + 's'
      : c.jumped
        ? 'SIGNAL LOST'
        : 'NO SIGNAL'
    d.text(note, x + 16, y + h - 18, sm, danger ? red : steel)
  }
}

export function tactical(d: Scope, b: Battle, pad = false) {
  const small = d.h < 696 || d.narrow
  const list = b.caps
  const w = Math.min(d.w - d.edge * 2, 1303)
  const left = d.cx - w * 0.5
  const count = list.length
  const gap = small ? 13 : 24
  const stacked = d.w < 858 && count > 2
  const columns = stacked ? 2 : count
  const width = (w - gap * (columns - 1)) / columns
  const h = clamp((d.h - (small ? 178 : 247) - (stacked ? gap : 0)) / (stacked ? 2 : 1), 356, 618)
  const top = d.cy - h * (stacked ? 1 : 0.5) + 4
  d.rect(0, 0, d.w, d.h, '#020a16ee')
  d.text('TACTICAL DISPLAY', left, top - 65, missionTitle, bright)
  d.text(missions[b.level].name.toUpperCase(), left, top - 34, md, hot)
  d.text('FLEET SLOTS', left + w, top - 70, sm, steel, 'right')
  d.text(
    b.roster.slots(0, false) + ' / 20    •    ' + b.roster.slots(1, false) + ' / 20',
    left + w,
    top - 36,
    big,
    white,
    'right',
  )
  for (let i = 0; i < count; i++) {
    const cap = list[i]
    const row = stacked && i > 1 ? 1 : 0
    column(d, b, cap, left + (width + gap) * (i % columns), top + (h + gap) * row, width, h, small)
  }
  const bottom = top + h * (stacked ? 2 : 1) + (stacked ? gap : 0)
  let responding = 0
  for (const unit of b.roster.teams[0]) if (unit.alive && b.ai.commanded(unit)) responding++
  const key = d.touch ? 'WING' : pad ? 'L3' : 'C'
  if (!stacked) {
    d.text('WING   ' + responding + ' / 4', d.cx, top - 70, sm, cool, 'center')
    d.text(key + '   ' + orderNames[b.ai.order].toUpperCase(), d.cx, top - 36, big, bright, 'center')
  }
  d.text('Required systems', left + 13, bottom + 31, md, steel)
  d.rect(left, bottom + 27, 5, 9, hot)
  if (!d.touch)
    d.text(pad ? '←   Cycle hardpoints' : 'H   Cycle hardpoints', left + w, bottom + 31, md, steel, 'right')
  const prize = distinctions[b.level]
  const earned = b.progress.ribbons.includes(b.level)
  const instruction = earned
    ? prize.name + '  /  Earned'
    : b.bonus
      ? prize.name + '  /  Win for +2 TP'
      : 'Bonus  /  ' + prize.objective + '   +2 TP'
  if (!stacked)
    d.text(instruction, d.cx, bottom + 31, md, b.bonus || earned ? mint : hot, 'center', false, w * 0.42)
  if (stacked) {
    const x = left + width + gap,
      y = top + h + gap
    d.text('OBJECTIVE', x + 8, y + 23, sm, hot)
    d.text(instruction, x + 8, y + 256, sm, b.bonus || earned ? mint : hot, 'left', false, width - 16)
    d.text('WING   ' + responding + ' / 4', x + 8, y + 148, sm, cool)
    d.text(key + '   ' + orderNames[b.ai.order].toUpperCase(), x + 8, y + 179, big, bright)
    d.text(b.primary, x + 8, y + 58, small ? md : big, white, 'left', false, width - 15)
    d.text(b.detail, x + 8, y + 89, sm, steel, 'left', false, width - 15)
  }
}
