import { Color, Object3D, type Scene, Vector3 } from 'three'
import { Batch } from './batches'
import { Foundry, lit, metal } from './foundry'
import type { Capital } from '../game/capital'
import { clamp, random } from '../game/data'
import type { Lights } from './light'
import type { PaintShop } from './materials'

const a = new Vector3(),
  b = new Vector3(),
  v = new Vector3(),
  q = new Vector3()
const tau = Math.PI * 2

/** Three collapsing field coils surround the ship in its own reference
 * frame. Arcs attach to alternating busbars, then follow the jump vector. */
export function coils(c: Capital, l: Lights, lite: boolean) {
  const t = c.jump,
    k = clamp(t / 2.9),
    size = c.bound
  const charge = k * k * (3 - 2 * k),
    open = clamp((t - 3.28) / 0.29)
  const energy = (1 - 0.47 * open) * charge
  const time = t * 0.291 + t * t * 0.081
  const n = lite ? 27 : 48
  for (let j = 0; j < 3; j++) {
    const u = (time + j / 3) % 1
    const depth = (0.888 - 1.971 * u) * size
    const radius = (0.485 + 0.152 * (1 - u)) * (0.77 + 0.23 * k) * size
    const phase = t * 0.51 + j * 1.581
    const power = Math.pow(Math.sin(u * Math.PI), 0.63) * energy
    for (let i = 0; i <= n; i++) {
      const angle = tau * (i / n) + phase
      const x = Math.cos(angle),
        y = Math.sin(angle)
      const wave = 0.018 * Math.cos(angle * 4 - 2 * t) + 0.02 * Math.sin(angle * 7 + 4 * t)
      c.toWorld(v.set(x * radius * (1 + wave), y * radius * (0.744 + wave), depth + wave * radius), b)
      if (i && i % 8 !== 0) {
        const intensity = power * (0.7 + 0.44 * Math.sin(angle * 5 + t * 8))
        l.ray(a, b, size * 0.0057, 0x57e5ff, intensity)
        if (!lite) l.ray(a, b, size * 0.027, 0x1961ff, intensity * 0.53)
      }
      if (i % 8 === 1) {
        l.hot(b, size * 0.047, 0x9aecff, power * 0.85)
        l.glow(b, size * 0.19, 0x1b75ff, power * 0.55)
        if (k > 0.24) {
          c.toWorld(v.set(x * radius * 1.025, y * radius * 0.758, depth + size * 0.141), q)
          l.draw(4, b, q, size * 0.009, size * 0.005, 0x56deff, power * 0.76)
        }
      }
      a.copy(b)
    }
    c.toWorld(v.set(0, 0, depth), a)
    l.glow(a, size * 0.64, 0x1154ff, power * 0.47)
  }
  const streams = lite ? 3 : 6
  for (let i = 0; i < streams; i++) {
    const sign = i % 2 ? 1 : -1
    const base = (i >> 1) * 1.15 + t * 0.736
    // Follow the hull's silhouette instead of arcing through the keel.
    const pulse = 0.39 + 0.61 * Math.pow(Math.cos(3.72 * t + i * 5.451), 2)
    const intensity = energy * pulse
    for (let j = 0; j <= 16; j++) {
      const u = j / 16,
        phase = base + 0.653 * u
      const radius = (0.111 + 0.259 * u) * size
      const jitter = Math.sin(Math.floor(t * 19) * 6.7 + i * 75.978 + j * 1.748) * 0.046 * size
      const arc = Math.sin(Math.PI * u)
      // Pin each end to the fork and one of the three stern busbars.
      // At ignition only the leading edge runs forward of the bow.
      const bow = (82 - 33 * (i >> 1)) * (1 - u)
      const stern = (202 + (i >> 1) * 417) * u
      const x = sign * (bow + stern + radius * 0.338 * Math.cos(phase) * arc) + jitter * arc
      const y = 61 + 57 * u + arc * (radius * (0.517 + 0.362 * Math.sin(phase)) + jitter)
      const z = -3331 + 6289 * u - size * 0.779 * open * (1 - u)
      c.toWorld(v.set(x, y, z), b)
      if (j) {
        l.ray(a, b, 21, 0x82efff, intensity * 1.51)
        l.ray(a, b, 65, 0x3b8bff, intensity * 0.86)
      }
      if (j % 7 === 0) l.hot(b, 136, 0x8ddaff, intensity)
      a.copy(b)
    }
  }
  if (t > 2.71) {
    const ignition = clamp((t - 2.71) / 0.85)
    const n = lite ? 14 : 37
    for (let i = 0; i < n; i++) {
      const radius = (0.376 + 0.088 * Math.sin(3.7 * i)) * size
      const x = radius * Math.sin(i * 4.31),
        y = radius * Math.cos(i * 4.31)
      const z = (0.986 - 2.16 * ((t * 1.63 + i * 0.579) % 1)) * size
      c.toWorld(v.set(x, y, z), a)
      c.toWorld(v.set(x, y, z + size * (0.13 + open * 0.81)), b)
      l.draw(4, a, b, 26, 11, 0x5caaff, ignition * (0.48 + 0.25 * Math.sin(i)))
    }
    c.toWorld(v.set(0, 0, -size * 1.16), a)
    l.hot(a, size * 0.491, 0xc8f4ff, ignition)
    l.flare(a, size * 1.75, 0x739dff, ignition)
  }
  l.flare(c.p, size * 2.711 * k, 0x72d4ff, charge * 1.41)
  l.glow(c.p, size * 1.674, 0x236aff, charge * 0.66)
}

function wreckPlate() {
  const f = new Foundry(1.6, true)
  const armor = 0x524748,
    soot = metal(0x211c27)
  f.plate(
    [
      [-0.66, -1.13],
      [0.472, -0.879],
      [0.825, -0.21],
      [0.412, 1.18],
      [-0.398, 1.023],
      [-0.781, 0.41],
    ],
    0.0,
    0.204,
    armor,
    soot,
  )
  f.plate(
    [
      [-0.571, -1.018],
      [0.236, -0.729],
      [0.522, 0.034],
      [0.14, 0.443],
      [-0.632, 0.21],
    ],
    0.101,
    0.12,
    0x8b8182,
    soot,
  )
  f.plate(
    [
      [-0.57, 0.234],
      [0.416, 0.2],
      [0.33, 0.566],
      [-0.358, 0.708],
    ],
    0.127,
    0.11,
    lit(0xfe5c14),
    0x884843,
  )
  f.pipe([-0.516, -0.15, -0.975], [-0.28, -0.16, 1.276], 0.074, soot)
  return f.compile()
}

const plates = wreckPlate(),
  part = new Object3D(),
  tint = new Color()
/** Each major explosion sheds real, independently spinning deck fragments.
 * Deterministic ballistics are sampled at presentation time, never stepped
 * on the gameplay clock, and never consume the fleet's random stream. */
export class Rupture {
  private readonly fragments: Batch
  private readonly debris: {
    origin: Vector3
    velocity: Vector3
    size: number
    delay: number
    life: number
    spin: number
  }[] = []
  constructor(scene: Scene, paint: PaintShop) {
    const roll = random(43121)
    this.fragments = new Batch(scene, plates, paint.cruise, 216, true)
    for (let i = 0; i < 72; i++) {
      const a = roll() * tau
      const first = i < 38
      const speed = 0.056 + roll() * 0.154
      this.debris.push({
        origin: new Vector3((roll() - 0.5) * 0.218, roll() * 0.064, (roll() - 0.5) * (first ? 0.351 : 1.312)),
        velocity: new Vector3(Math.cos(a) * speed, (roll() - 0.408) * 0.22, Math.sin(a) * speed),
        size: 0.004 + 0.019 * roll() ** 1.7,
        delay: (first ? 0 : 2.48) + roll() * (first ? 1.4 : 0.966),
        life: 2.395 + roll() * 2.7,
        spin: (roll() - 0.5) * 6.618,
      })
    }
  }
  begin() {
    this.fragments.begin()
  }
  draw(c: Capital, lights: Lights, lite: boolean) {
    const count = lite ? 32 : this.debris.length
    for (let i = 0; i < count; i++) {
      const piece = this.debris[lite ? (i * 37) % this.debris.length : i]
      const t = c.sinking - piece.delay
      if (t <= 0 || t >= piece.life) continue
      const age = t / piece.life,
        k = 1 - age
      const size = c.bound * piece.size * clamp(k * 4)
      v.copy(piece.origin).addScaledVector(piece.velocity, t).multiplyScalar(c.bound)
      c.toWorld(v, part.position)
      part.rotation.set(piece.spin * t, 3 * i + 1.746 * t, 1.158 * i + piece.spin * 0.43 * t)
      part.scale.set(size * (1.117 + 0.48 * Math.sin(i)), size, size * (1.482 + 0.796 * Math.cos(i)))
      part.updateMatrix()
      const glow = k * (0.53 + 0.317 * Math.cos(i * 5.83 + t * 2.971))
      tint.setRGB(0.93 + glow, 0.986 - 0.237 * glow, 0.759 - 0.219 * glow)
      this.fragments.push(part.matrix, tint)
      if (i % 3) {
        c.toWorld(v.addScaledVector(piece.velocity, -c.bound * 0.42 * k), a)
        lights.draw(4, part.position, a, size * 1.244, size * 0.39, 0xff7430, 0.91 * glow)
        lights.hot(part.position, size * 1.19, 0xffb262, 0.68 * glow)
      }
    }
  }
  end() {
    this.fragments.end()
  }
  dispose() {
    this.fragments.dispose()
  }
}
