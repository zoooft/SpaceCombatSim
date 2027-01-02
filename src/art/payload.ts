import { Color, Matrix4, Vector3, type Scene } from 'three'
import type { Projectile } from '../game/actors'
import { STEP, clamp } from '../game/data'
import { Batch } from './batches'
import { Foundry, lit, metal } from './foundry'
import type { PaintShop } from './materials'
import type { Lights } from './light'

const position = new Vector3(),
  from = new Vector3(),
  to = new Vector3(),
  rear = new Vector3()
const right = new Vector3(),
  up = new Vector3(),
  scale = new Vector3(),
  mount = new Matrix4()
const cool = new Color(1, 1, 1),
  warm = new Color(1, 0.39, 0.26)

export function glideAssembly() {
  const f = new Foundry(2)
  const dark = metal(0x263344),
    edge = metal(0x94a3b6),
    white = 0xe1e5df
  const amber = 0xff761f
  f.lathe(
    0,
    0,
    [
      [-2.24, 0.14],
      [-1.81, 0.52],
      [-1.58, 0.56],
      [-1.39, 0.59],
      [0.64, 0.59],
      [1.03, 0.51],
      [1.65, 0.42],
      [1.78, 0.39],
    ],
    [dark, edge, amber, white, edge, dark, amber, white],
    8,
  )
  f.lathe(
    0,
    0,
    [
      [1.78, 0.21],
      [1.86, 0.23],
    ],
    lit(0x91eaff),
    8,
  )
  f.mirror(() => {
    f.plate(
      [
        [0.37, -1.1],
        [0.61, -0.92],
        [1.89, 0.67],
        [1.95, 0.99],
        [0.31, 0.53],
      ],
      0,
      0.16,
      dark,
      edge,
    )
    f.plate(
      [
        [0.7, -0.53],
        [1.76, 0.74],
        [0.59, 0.37],
      ],
      0,
      0.18,
      white,
      dark,
    )
    f.plate(
      [
        [1.31, 0.06],
        [1.63, 0.47],
        [1.67, 0.9],
        [1.42, 0.84],
      ],
      0,
      0.19,
      amber,
      dark,
    )
    f.fin(
      [
        [-0.92, 1.67],
        [-0.32, 0.47],
        [0.4, 0.47],
        [0.91, 1.69],
      ],
      0.27,
      0.13,
      edge,
      dark,
    )
  })
  return f.compile()
}

const shell = glideAssembly()

/** Near ordnance is a finned glide bomb. Curved exposure streaks use
 * the known acceleration to reconstruct the preceding fraction of flight.
 * Distant rounds share light sprites, with no extra geometry draws. */
export class Payloads {
  private readonly glide: Batch
  constructor(scene: Scene, paint: PaintShop) {
    this.glide = new Batch(scene, shell, paint.cruise, 64, true)
  }
  begin() {
    this.glide.begin()
  }
  draw(m: Projectile, eye: Vector3, l: Lights, origin: Vector3, alpha: number, lite: boolean) {
    const size = m.mode === 'bomb' ? 1 : 0.42
    const hue = m.team ? 0xff5722 : 0x4ffcd4
    const range = eye.distanceTo(origin)
    const near = range < (lite ? 280 : 660) * size && this.glide.mesh.count < 64
    const phase = (1 - alpha) * STEP
    position.copy(origin)
    rear.copy(m.v).negate().addScaledVector(m.acceleration, phase).normalize()
    if (near) {
      // The bank of the glide plane stays tied to the ejection path.
      right.crossVectors(m.acceleration, rear).normalize()
      if (!right.lengthSq()) right.set(1, 0, 0)
      up.crossVectors(rear, right).normalize()
      mount.makeBasis(right, up, rear).scale(scale.setScalar(size)).setPosition(position)
      this.glide.push(mount, m.team ? warm : cool)
      position.addScaledVector(rear, 1.8 * size)
    }
    const tiny = clamp((range - 28) / 420)
    const w = (near ? 0.48 + tiny * 1.98 : 3.4) * size
    l.glow(position, w * 2.39, hue, 0.79)
    l.hot(position, w * 1.04, hue, 1.28)
    if (!lite || near) {
      l.flare(position, w * 3.08, hue, 0.54)
      if (near && !lite) {
        to.copy(position).addScaledVector(rear, -1.05 * size)
        from.copy(to).addScaledVector(right, 1.89 * size)
        l.hot(from, 0.39 * size, hue, 1.1)
        from.copy(to).addScaledVector(right, -1.89 * size)
        l.hot(from, 0.39 * size, hue, 1.1)
      }
    }
    const time = Math.min(m.age, 0.36 + 0.26 * size)
    const steps = m.player && m.mode === 'bomb' ? 7 : lite ? 2 : 4
    from.copy(position)
    for (let j = 1; j <= steps; j++) {
      const k = j / steps,
        age = k * time
      to.copy(position)
        .addScaledVector(m.v, -age)
        .addScaledVector(m.acceleration, age * (0.5 * age + phase))
      l.draw(8, from, to, w * (1.38 - k + 1 / steps), w * (1.38 - k), hue, (1.07 - k) * (near ? 0.73 : 0.98))
      from.copy(to)
    }
  }
  end() {
    this.glide.end()
  }
  dispose() {
    this.glide.dispose()
  }
}
