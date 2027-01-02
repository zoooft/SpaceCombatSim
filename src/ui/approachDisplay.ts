import type { Survey } from '../art/survey'
import type { AttackLane } from '../game/planning'
import type { Hardpoint } from '../game/capital'
import { clamp } from '../game/data'

const gold = '#ffbc6b',
  danger = '#ff776e',
  mint = '#72f5d3'

/** Recon is orthographic. A ship flying in from the viewer would appear at
 * the reticle, so draw the flak bearings out to their actual sockets.
 * Clip off-screen bearings to the inside edge of the instrument glass. */
export function approachDisplay(
  d: CanvasRenderingContext2D,
  w: number,
  h: number,
  m: Survey,
  live: Hardpoint,
  lane: AttackLane,
) {
  const { state, cover } = lane
  const k = clamp(h / 550, 0.8, 1.52)
  const contact = m.pins.find((q) => q.point === m.point)!
  const x = contact.x,
    y = contact.y
  d.save()
  const r = clamp(Math.min(w, h) * 0.11, 25, 66 * k)
  if (state === 'clear' && x > 0 && x < w && y > 0 && y < h) {
    for (const gun of cover) {
      if (gun.cap.index !== live.cap.index || gun.id === live.id) continue
      const q = m.pins.find((q) => q.point.id === gun.id)
      if (!q) continue
      const dx = q.x - x,
        dy = q.y - y,
        length = Math.hypot(dx, dy)
      if (length < 36 * k) continue
      const limit = Math.min(
        1,
        dx > 0 ? (w - 17 - x) / dx : dx < 0 ? (17 - x) / dx : 1,
        dy > 0 ? (h - 42 * k - y) / dy : dy < 0 ? (28 * k - y) / dy : 1,
      )
      const reach = length * limit
      if (reach < 34 * k) continue
      d.save()
      d.translate(x, y)
      d.rotate(Math.atan2(dy, dx))
      d.strokeStyle = '#ffc7719c'
      d.lineWidth = 1.25
      d.setLineDash([4 * k, 5 * k])
      d.beginPath()
      d.moveTo(Math.min(r, 30 * k), 0)
      d.lineTo(reach - 10 * k, 0)
      d.stroke()
      d.setLineDash([])
      d.strokeStyle = gold
      d.lineWidth = 1.8 * k
      if (limit >= 1) {
        d.beginPath()
        d.arc(reach, 0, 10 * k, 0, Math.PI * 2)
        d.stroke()
      } else {
        d.beginPath()
        d.moveTo(reach - 8 * k, -5 * k)
        d.lineTo(reach, 0)
        d.lineTo(reach - 8 * k, 5 * k)
        d.stroke()
      }
      d.restore()
    }
  }

  const good = state === 'clear'
  const tint = good ? mint : state === 'tight' ? gold : danger
  const title =
    state === 'offline'
      ? 'MOUNT OFFLINE'
      : state === 'blocked'
        ? 'HULL BLOCKS SHOT'
        : state === 'tight'
          ? 'TIGHT APPROACH'
          : 'CLEAR SHOT   ' + Math.floor(lane.range) + ' M'
  const safety =
    cover.length === 0 ? 'NO FLAK' : cover.length === 1 ? '1 FLAK GUN' : cover.length + ' FLAK GUNS'
  const field = live.cap.shield > 0 ? 'INSIDE FIELD' : 'FIELD DOWN'
  const note =
    state === 'offline' ? 'DESIGN VIEW' : !good ? 'ROTATE TO CHECK ANGLE' : safety + '  /  ' + field
  d.translate(13 * k, 13 * k)
  d.scale(k, k)
  const width = Math.min(192, Math.max(126, w / k - 155))
  d.beginPath()
  d.moveTo(0, 0)
  d.lineTo(width, 0)
  d.lineTo(width, 44)
  d.lineTo(width - 9, 53)
  d.lineTo(0, 53)
  d.closePath()
  d.fillStyle = '#031121f2'
  d.fill()
  d.fillStyle = tint
  d.fillRect(0, 0, 3, 53)
  d.font = '600 17px "Barlow Condensed", sans-serif'
  d.fillText(title, 12, 22, width - 22)
  d.font = '500 11px "IBM Plex Mono",monospace'
  d.fillStyle = good && cover.length ? gold : '#c2def7'
  d.fillText(note, 12, 40, width - 22)
  d.restore()
}
