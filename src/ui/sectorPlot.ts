import type { Battle } from '../game/battle'
import type { MapCursor } from './mapCursor'
import type { Craft } from '../game/actors'
import { clamp, PERIMETER } from '../game/data'
import { scopeText, rangeText } from './telemetry'
import { Scope, bright, cool, hot, line, mint, red, sm, steel, white, xs } from './scope'
import { worldHull } from './schematics'

const chevron = new Path2D('M0-6 4.5 5 0 3 -4.5 5Z')
const bomber = new Path2D('M-1 -5H1L2 -1 5 0V3H1V5H-1V3H-5V0L-2-1Z')
const heavy = new Path2D('M0-7 5-3 6 4 0 6-6 4-5-3ZM0-4-2 2H2Z')
const scout = new Path2D('M0-5 3 3 0 0-3 3Z')
const self = new Path2D('M0-11 8 8 0 5 -8 8ZM0-5-2 3 0 2 2 3Z')
const colors = ['#48d4ed', '#ff7067']
const elite = '#ffbc38'
const panel = '#031022cc'
const dash = [4, 6],
  empty: number[] = []
const dimGrid = '#6598be26'
const headings = ['N', 'E', 'S', 'W']

function blip(d: Scope, u: Craft, px: number, py: number, locked: boolean, focus: boolean) {
  const ctx = d.c
  const tint = u.player ? white : u.elite ? elite : u.kind === 'gunship' && !u.team ? mint : colors[u.team]
  ctx.save()
  ctx.translate(px, py)
  ctx.rotate(Math.atan2(u.dir.x, -u.dir.z))
  if (u.player) {
    d.arc(0, 0, 14.72, cool, 1.37)
    ctx.strokeStyle = '#439dbfa1'
    ctx.fillStyle = '#35c7ff1a'
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(24, -42)
    ctx.lineTo(-24, -42)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  if (locked || focus || u.elite)
    d.arc(0, 0, locked ? 10 : 7.7, locked ? hot : u.elite ? elite : mint, u.elite ? 1.46 : 0.9)
  const icon = u.player
    ? self
    : u.kind === 'gunship'
      ? heavy
      : u.kind === 'bomber'
        ? bomber
        : u.kind === 'interceptor'
          ? scout
          : chevron
  ctx.strokeStyle = '#04101f'
  ctx.lineWidth = 2.2
  ctx.stroke(icon)
  ctx.fillStyle = tint
  ctx.fill(icon, 'evenodd')
  ctx.restore()
}

/** Project all contacts orthographically in sector space. Zoom follows the
 * active ships and objective so that a long chase never loses the pilot. */
export function sectorPlot(d: Scope, b: Battle, x: number, y: number, w: number, h: number, plot: MapCursor) {
  const c = d.c,
    p = b.player,
    target = p.target
  d.rect(x, y, w, h, panel)
  d.line(x, y, x + w, y, line)
  d.line(x, y + h, x + w, y + h, line)
  const cx = x + w * 0.5,
    cy = y + h * 0.5,
    dimension = Math.min(h, w)
  let minX = -2400,
    maxX = 2400,
    minZ = -4140,
    maxZ = 3470
  for (const ship of b.caps) {
    if (!ship.active) continue
    const radius = Math.max(390, ship.bound * 0.91)
    minX = Math.min(minX, ship.p.x - radius)
    maxX = Math.max(maxX, ship.p.x + radius)
    minZ = Math.min(minZ, ship.p.z - radius)
    maxZ = Math.max(maxZ, ship.p.z + radius)
  }
  for (const u of b.units) {
    if (!u.alive) continue
    minX = Math.min(minX, u.p.x - 196)
    maxX = Math.max(maxX, u.p.x + 196)
    minZ = Math.min(minZ, u.p.z - 196)
    maxZ = Math.max(maxZ, u.p.z + 196)
  }
  if (b.gunner.active) {
    const g = b.gunner
    const m = g.orbit + 75
    minX = Math.min(minX, g.destination.x - m)
    maxX = Math.max(maxX, g.destination.x + m)
    minZ = Math.min(minZ, g.destination.z - m)
    maxZ = Math.max(maxZ, g.destination.z + m)
  }
  const k = Math.min((w - 82) / (maxX - minX), (h - 85) / (maxZ - minZ))
  const ox = cx - (minX + maxX) * 0.5 * k,
    oy = cy - (minZ + maxZ) * 0.5 * k
  plot.chart(x, y, w, h, ox, oy, k)
  c.save()
  c.beginPath()
  c.rect(x + 1, y + 1, w - 2, h - 2)
  c.clip()
  const grid = k * 1000
  c.beginPath()
  for (let i = -14; i <= 14; i++) {
    const xx = ox + i * grid,
      yy = oy + i * grid
    c.moveTo(xx, y)
    c.lineTo(xx, y + h)
    c.moveTo(x, yy)
    c.lineTo(x + w, yy)
  }
  c.strokeStyle = dimGrid
  c.lineWidth = 0.94
  c.stroke()
  c.setLineDash(dash)
  d.arc(ox, oy, k * PERIMETER, '#ff603995', 1.44)
  for (let i = 2; i < 10; i += 2) d.arc(ox, oy, k * i * 1000, '#71accc3a')
  d.line(ox, y, ox, y + h, line)
  d.line(x, oy, x + w, oy, line)
  c.setLineDash(empty)
  for (let i = 0; i < 4; i++) {
    const theta = (i - 1) * Math.PI * 0.5
    const px = cx + Math.cos(theta) * (w * 0.5 - 15),
      py = cy + Math.sin(theta) * (h * 0.5 - 15)
    d.text(headings[i], px, py, sm, steel, 'center', true)
  }
  for (const cap of b.caps) {
    if (!cap.active) continue
    const xx = ox + cap.p.x * k,
      yy = oy + cap.p.z * k
    worldHull(d, cap, xx, yy, k)
    const tint = cap.team ? red : cool
    const left = xx > cx
    const tx = left ? Math.max(x + 58, xx - 47) : Math.min(x + w - 58, xx + 47)
    const ty = clamp(yy - 36, y + 22, y + h - 29)
    d.line(xx, yy, tx, ty, tint, 1)
    d.line(tx, ty, tx + (left ? -20 : 20), ty, tint, 1.38)
    d.text(
      cap.name.toUpperCase(),
      tx + (left ? -8 : 8),
      ty - 10,
      scopeText,
      tint,
      left ? 'right' : 'left',
      true,
    )
    const labelX = tx + (left ? -1 : 1) * (8 + 3.82 * cap.name.length)
    if (cap.team) {
      const main = b.pickObjective(p.p, cap)
      if (main) plot.pin(main, labelX, ty - 10, cap.name.length * 4.6 + 7, 12, true)
      for (const pt of cap.points) {
        if (!pt.vulnerable) continue
        const sx = ox + pt.p.x * k,
          sy = oy + pt.p.z * k
        d.diamond(sx, sy, 4.3, '#061525', 3)
        d.diamond(sx, sy, 3.9, pt.sealed ? elite : pt.required ? hot : bright, 1.5, pt.required)
        plot.pin(pt, sx, sy, d.touch ? 24 : 15)
      }
    }
    if (cap === b.atlas) {
      plot.pin('guard', labelX, ty - 10, cap.name.length * 4.6 + 7, 12, true)
      plot.pin('guard', xx, yy, 22)
      const gx = ox + k * cap.bay.x,
        gy = oy + k * cap.bay.z
      d.diamond(gx, gy, 6.5, cool, 1.72)
    }
  }
  const px = ox + k * p.p.x,
    py = oy + k * p.p.z
  const lane = b.flight.approach
  if (lane.entry && p.target?.type === 'system') {
    const ex = ox + k * lane.point.x,
      ey = oy + k * lane.point.z
    c.setLineDash(dash)
    d.line(px, py, ex, ey, '#6dcfffb8', 1.75)
    c.setLineDash(empty)
    d.line(ex, ey, ox + p.target.p.x * k, oy + p.target.p.z * k, cool, 1.7)
    d.diamond(ex, ey, 8, cool, 1.95)
    d.text(
      'ENTRY',
      clamp(ex, x + 33, x + w - 33),
      clamp(ey + 20, y + 12, y + h - 12),
      sm,
      cool,
      'center',
      true,
    )
  }
  if (p.kind === 'gunship') d.arc(px, py, b.combat.radius * k, '#88ffe762', 1.3)
  if (b.gunner.active) {
    const helm = b.gunner
    const tx = ox + helm.destination.x * k,
      ty = oy + helm.destination.z * k
    c.setLineDash(dash)
    c.lineDashOffset = -(b.time * 18) % 10
    d.line(px, py, tx, ty, '#5afaff', 2.1)
    d.arc(tx, ty, Math.max(12, k * helm.orbit), '#5afaff', 1.5)
    c.lineDashOffset = 0
    c.setLineDash(empty)
    d.diamond(tx, ty, 7.5, '#7dfff2', 2)
    d.text('HELM', tx, ty + 31, sm, cool, 'center', true)
  }
  if (b.encounter.radius > 0) {
    const ring = b.caps[1].p
    d.arc(ox + ring.x * k, oy + ring.z * k, k * b.encounter.radius, '#cb93ff', 1.81)
  }
  if (b.encounter.linked) {
    const a = b.caps[1].bay,
      q = b.caps[2].bay
    d.line(ox + k * a.x, oy + k * a.z, ox + k * q.x, oy + k * q.z, '#ff769ddd', 2.54)
  }
  const escort = b.cover.escort
  if (escort?.target) {
    const ex = ox + escort.p.x * k,
      ey = oy + escort.p.z * k
    const fx = ox + escort.target.p.x * k,
      fy = oy + escort.target.p.z * k
    c.setLineDash(dash)
    c.lineDashOffset = -(b.time * 32) % 10
    d.line(ex, ey, fx, fy, '#63ffcccf', 2.06)
    c.lineDashOffset = 0
    c.setLineDash(empty)
    d.diamond(ex, ey, 11.7, mint, 1.88)
    d.text(
      'COVER',
      clamp(ex, x + 35, x + w - 35),
      clamp(ey - 24, y + 16, y + h - 15),
      sm,
      mint,
      'center',
      true,
    )
    const foe = b.cover.pursuer
    if (foe) {
      const ax = ox + foe.p.x * k,
        ay = oy + foe.p.z * k
      d.line(ex, ey, ax, ay, '#ff704ac9', 1.96)
      d.arc(ax, ay, 9.8, red, 1.76)
    }
  }
  if (b.ai.order !== 'auto') {
    // Commanded wing paths are distinct from the pilot's orange track.
    // Draw only live assigned ships. Do not invent marks for reserve slots.
    const guard = b.ai.order === 'guard'
    const flag = guard ? b.atlas : target?.alive ? target : b.objective
    if (flag) {
      const fx = ox + k * flag.p.x,
        fy = oy + k * flag.p.z
      c.setLineDash(dash)
      c.lineDashOffset = -(b.time * 31) % 10
      for (const wing of b.roster.teams[0]) {
        if (!wing.alive || !b.ai.commanded(wing)) continue
        const wx = ox + k * wing.p.x,
          wy = oy + k * wing.p.z
        d.line(wx, wy, fx, fy, '#70ffcd70', 1.24)
      }
      if (guard) d.arc(fx, fy, k * 917, '#6bf5c8a3', 1.64)
      c.lineDashOffset = 0
      c.setLineDash(empty)
    }
  }
  for (const u of b.units) {
    if (!u.alive || u.player) continue
    const xx = ox + u.p.x * k,
      yy = oy + u.p.z * k
    if (u.team) plot.pin(u, xx, yy, d.touch ? 22 : u.elite ? 17 : 12)
    blip(d, u, xx, yy, u === target, !u.team && b.ai.commanded(u))
  }
  blip(d, p, px, py, false, false)
  const t = target?.alive ? target : b.objective
  if (t?.alive) {
    const xx = ox + k * t.p.x,
      yy = oy + k * t.p.z
    c.setLineDash(dash)
    d.line(px, py, xx, yy, '#ffb563ce', 1.64)
    c.setLineDash(empty)
    d.diamond(xx, yy, 9.6, hot, 1.87)
    d.text(rangeText(t.p.distanceTo(p.p)), (px + xx) * 0.5, (py + yy) * 0.5 + 16, sm, bright, 'center', true)
  }
  c.restore()
  d.text('SECTOR  /  XZ', x + 13, y + 16, xs, steel)
  d.text('ALT  ' + Math.round(p.p.y) + ' M', x + w - 13, y + 16, xs, steel, 'right')
  d.rect(x + 14, y + h - 17, grid, 2, cool)
  d.rect(x + 14, y + h - 20, 1, 8, cool)
  d.rect(x + 14 + grid, y + h - 20, 1, 8, cool)
  d.text('1 KM', x + 19 + grid, y + h - 17, xs, steel)
  if (dimension > 354)
    d.text(
      '◆ TALON  ' +
        b.cover.airborne +
        (b.cover.strength > b.cover.airborne ? '    IN BAY ' + (b.cover.strength - b.cover.airborne) : ''),
      x + w - 13,
      y + h - 17,
      sm,
      b.cover.airborne ? elite : steel,
      'right',
    )
}
