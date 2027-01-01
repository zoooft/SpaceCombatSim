import type { ShipClass, Side } from '../game/data'
import { Foundry, type Point, lit } from './foundry'

/**
 * Projected far-field meshes for fill- and transform-limited adapters.
 * At a radius of a few pixels these retain the opening between enemy prongs,
 * the swept allied wings, a raised canopy and the various nacelle layouts.
 * Exhaust and weapons still use the original airframe's sockets.
 */
export function outline(kind: ShipClass, side: Side) {
  const f = new Foundry(9, true)
  const heavy = kind === 'gunship',
    bomb = kind === 'bomber',
    swift = kind === 'interceptor'
  const w = heavy ? 14.7 : bomb ? 9.8 : swift ? 7.9 : 8.6
  const z = heavy ? 12.4 : bomb ? 8 : swift ? 6.92 : 7.99
  const h = heavy ? 3 : bomb ? 1.78 : 1.05
  const x = w * (heavy ? 0.34 : bomb ? 0.29 : 0.185)
  const hull = side ? 0x8f2330 : 0xe8e8df
  const dark = side ? 0x453044 : 0x586475
  const glass = side ? 0xff4938 : 0x263a4f
  const signal = side ? lit(0xff2537) : 0xff5823

  // Two longitudinal ridges give each fuselage and engine pod its volume.
  function pod(cx: number, width: number, height: number, front: number, back: number, roof: number) {
    const nose: Point = [cx, 0, front],
      rear: Point = [cx, 0, back]
    const shoulder = front + (back - front) * 0.61
    const a: Point = [cx - width, 0, shoulder],
      b: Point = [cx + width, 0, shoulder]
    const top: Point = [cx, height, shoulder - 0.7],
      belly: Point = [cx, -height * 0.75, shoulder]
    f.face([nose, a, top], roof)
    f.face([nose, top, b], roof)
    f.face([a, top, rear], hull)
    f.face([b, rear, top], hull)
    f.face([a, belly, nose], dark, [0, -1, 0])
    f.face([b, nose, belly], dark, [0, -1, 0])
    f.face([a, rear, belly], dark, [0, -1, 0])
    f.face([b, belly, rear], dark, [0, -1, 0])
  }
  pod(0, x, h * 1.6, -z, z * 0.98, hull)
  pod(0, x * 0.51, h * 2.21, -z * 0.64, z * 0.24, glass)
  f.mirror(() => {
    if (side) {
      const tip = swift ? -z : bomb ? -0.27 * z : -0.77 * z
      f.plate(
        [
          [0.03 * w, -z * 0.4],
          [0.75 * w, -z * 0.18],
          [0.61 * w, 0.62 * z],
          [0.04 * w, 0.51 * z],
        ],
        0,
        h * 0.76,
        hull,
        dark,
      )
      f.plate(
        [
          [w, tip],
          [0.94 * w, 0.26 * z],
          [0.52 * w, 0.68 * z],
          [0.54 * w, 0.03 * z],
        ],
        0,
        h * 1.19,
        dark,
        hull,
      )
      f.face(
        [
          [w, h * 0.64, tip],
          [0.93 * w, h * 0.65, 0.18 * z],
          [0.74 * w, h * 0.66, 0.33 * z],
        ],
        signal,
      )
      pod(0.52 * w, 0.17 * w, h * 1.97, -z * 0.37, z * 0.53, hull)
    } else {
      const tail = (swift ? 0.88 : heavy ? 0.64 : 0.48) * z
      f.plate(
        [
          [0.08 * w, -0.45 * z],
          [w, tail - h * 0.61],
          [w, tail + h * 0.61],
          [0.08 * w, 0.61 * z],
        ],
        0,
        0.52 * h,
        hull,
        dark,
      )
      f.face(
        [
          [0.54 * w, h * 0.28, -0.1 * z],
          [0.77 * w, h * 0.28, 0.5 * tail],
          [0.85 * w, h * 0.28, tail],
          [0.62 * w, h * 0.28, tail],
        ],
        signal,
      )
      pod(0.319 * w, 0.17 * w, h * 1.22, -z * 0.54, z * 0.94, dark)
      const k = w * (heavy || bomb ? 0.82 : 0.34)
      f.face(
        [
          [k, 0, z * 0.12],
          [k, h * 2.28, z * 0.64],
          [k, 0, z * 0.62],
        ],
        hull,
        [1, 0, 0],
      )
      f.face(
        [
          [k, 0, z * 0.12],
          [k, h * 2.28, z * 0.64],
          [k, 0, z * 0.62],
        ],
        hull,
        [-1, 0, 0],
      )
    }
    if (heavy || bomb) pod(0.55 * w, 0.17 * w, h * 1.41, -0.84 * z, 0.91 * z, side ? hull : 0xb7bfcc)
  })
  return f.compile()
}
