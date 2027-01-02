import { Vector3 } from 'three'
import type { Battle } from '../game/battle'
import { type Capital } from '../game/capital'
import { clamp } from '../game/data'
import type { Lights } from './light'

const a = new Vector3(),
  b = new Vector3(),
  p = new Vector3(),
  q = new Vector3(),
  v = new Vector3()
const TAU = Math.PI * 2

/** With the exception of the physical shield front, the live encounter cues
 * share the existing exhaust/ordnance batch. No new materials per effect. */
export function signals(g: Battle, l: Lights, t: number, lite: boolean) {
  if (g.phase !== 'combat') return
  const e = g.encounter
  if (g.atlas.active && g.atlas.bay.distanceToSquared(g.player.p) < 1450 ** 2) recovery(g.atlas, l, t, lite)
  if (e.linked) {
    const start = g.caps[1].find('hangar')!,
      end = g.caps[2].find('hangar')!
    a.copy(start.p)
    a.y += 67
    b.copy(end.p)
    b.y += 67
    const energy = clamp(1 - e.linkTime / 4) + e.linkFlash
    const intensity = 0.38 + energy * 0.73
    const segments = lite ? 11 : 25
    p.copy(a)
    for (let i = 1; i <= segments; i++) {
      const u = i / segments
      q.lerpVectors(a, b, u)
      q.y += Math.sin(u * Math.PI) * (186 + Math.sin(u * 24 - t * 4) * 2.6)
      const packet = Math.pow(0.5 + 0.5 * Math.cos(12.56 * u - t * 5.95), 9)
      l.ray(p, q, 4.2 + energy * 7, 0xff438d, intensity)
      l.ray(p, q, 1.61 + packet * 2.5, 0xff9683, 0.17 + intensity * packet)
      if (packet > 0.42) l.glow(q, 28 + energy * 33, 0xff4e98, packet)
      p.copy(q)
    }
    l.glow(a, 103, 0xff4563, intensity)
    l.glow(b, 103, 0xff4563, intensity)
    l.ring(a, 49 + energy * 37, 0xff6d88, intensity)
    l.ring(b, 49 + energy * 37, 0xff6d88, intensity)
  }

  if (g.level === 3) {
    const c = g.caps[1]
    if (c.coreOpen) guide(c, l, t, lite)
    else if (e.pulseGrid && e.pulseTime < 5.7) {
      const level = clamp(1 - e.pulseTime / 5.7)
      const core = c.find('core')!
      p.copy(core.p)
      p.y += 64
      for (const turret of c.points) {
        if (!turret.alive || turret.system !== 'defense' || turret.ventral) continue
        q.copy(turret.p)
        q.y += 21
        l.ray(q, p, 4 + level * 4.3, 0xdf60ff, 0.25 + level * 0.56)
        l.glow(q, 96, 0xf274ff, level)
        v.lerpVectors(q, p, (t * 1.43 + turret.id * 0.28) % 1)
        l.hot(v, 16, 0xffcbff, 0.81 * level)
      }
      l.glow(p, 88 + 147 * level, 0xff36ff, level)
      l.ring(p, 200 - level * 158, 0xce85ff, level)
      l.flare(p, 450, 0xf678ff, level)
    }
  }

  if (e.charging) {
    const c = g.caps[1]
    const bridge = c.find('bridge')!
    const k = bridge.charge
    a.copy(bridge.p)
    a.y += 48
    b.copy(g.atlas.p)
    b.y += 83
    const peak = clamp(1 - e.lanceTime / 9)
    l.ray(a, b, 1.68 + peak * 5, 0xff2e19, peak * 0.65)
    l.hot(a, 25 + k * 52, 0xff6f2c, k * 1.29)
    l.flare(a, 410 + k * 335, 0xff4e28, k * (0.42 + 0.96 * peak))
    for (let i = 0; i < 3; i++) {
      const s = (t * 0.95 + i / 3) % 1
      l.ring(a, 39 + 119 * (1 - s), 0xff7619, k * (1 - s))
    }
    for (let i = 0; i < 6; i++) {
      const f = (t * 0.62 + i * 0.245) % 1
      const y = i * 1.047 + t * 0.42
      const span = 85 - 65 * f
      q.copy(a)
      q.x += span * Math.cos(y)
      q.y += span * Math.sin(y)
      q.z += 15 * (1 - f)
      v.lerpVectors(q, a, f)
      l.ray(q, v, 3, 0xff781c, k)
      l.glow(v, 24, 0xff531a, k)
    }
  }
}

// The navigation lane projects away from the open face. Every pair of
// running lights brackets the real return volume above the forward gun.
function recovery(c: Capital, l: Lights, t: number, lite: boolean) {
  const x = c.bayLocal.x,
    y = c.bayLocal.y,
    z = c.bayLocal.z
  const steps = lite ? 5 : 9
  for (let i = 0; i < steps; i++) {
    const k = i / steps,
      depth = z - 26 - 425 * k
    const pulse = Math.pow(0.5 + 0.5 * Math.cos(TAU * (k * 1.315 + t * 1.064)), 4)
    const power = (0.24 + 0.76 * pulse) * (1 - 0.58 * k)
    const r = 34 + 29 * k
    for (let s = -1; s <= 1; s += 2) {
      c.toWorld(v.set(x + s * r, y - 19, depth), p)
      c.toWorld(v.set(x + s * (r - 11), y - 19, depth - 12), q)
      l.ray(p, q, 2.3, 0x23efff, power)
      c.toWorld(v.set(x + s * (r + 11), y - 19, depth - 12), q)
      l.ray(p, q, 2.3, 0x23efff, power)
      if (!lite) l.glow(p, 12, 0x119cff, 0.64 * power)
      if (i === 0 || i === steps - 1) {
        c.toWorld(v.set(x + s * r, y + 22, depth), q)
        l.ray(p, q, 1.3, 0x32cfff, 0.5 * power)
        l.hot(q, 6, 0xc4fcff, power)
      }
    }
  }
}

function guide(c: Capital, l: Lights, t: number, lite: boolean) {
  const n = lite ? 5 : 9
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1,
      end = i < 2 ? 1 : -1
    for (let j = 0; j < n; j++) {
      const u = j / n
      const z = end * (95 + u * 306)
      const power = (0.31 + 0.91 * Math.pow(0.5 + 0.5 * Math.cos(TAU * (u * 1.55 + t * 1.56)), 4)) * c.gate
      c.toWorld(v.set(84 * side, 74, z), p)
      c.toWorld(v.set(84 * side, 74, z - end * 19), q)
      l.ray(p, q, 3.61, 0x32ffce, power)
      if (j === n - 1) {
        c.toWorld(v.set(84 * side, 137, z), q)
        l.ray(p, q, 4, 0x4effdd, 0.79 * c.gate)
        l.flare(q, 121, 0x4dffd1, power)
      }
    }
  }
}
