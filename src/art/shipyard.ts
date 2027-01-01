import { type BufferGeometry } from 'three'
import { Foundry, glass, lit, metal, trim, windowLight, type Outline } from './foundry'
import { Capital, type Section, type System } from '../game/capital'
import { random, type Side } from '../game/data'

const dark = metal(0x171e2a),
  pit = trim(0x070b13),
  rim = metal(0x697386),
  bone = 0xafb8c2
const safety = 0xff7b24,
  lamp = lit(0xffb97b),
  aqua = lit(0x42ebff),
  red = lit(0xff3443)
const base = 0x384557
const chrome = 0x758599
const sunlit = 0xd9e3ec

/** Flight structures are built around the same sections used for collision.
 * The two longitudinal halves separate during the terminal hull breach. */
function forge(cap: Capital, low = false) {
  const ally = cap.team === 0,
    station = cap.station
  const main = ally ? 0xc4cbd2 : station ? 0x747b9e : 0x888b95
  const shell = ally ? 0x7a879e : station ? 0x484f69 : 0x4c5362
  const lower = ally ? 0x47546a : station ? 0x2c344f : 0x303442
  const livery = ally ? 0xeb5d19 : station ? 0x772641 : 0x9b202b
  const emissive = ally ? aqua : red
  const windows = windowLight(ally ? 0x91ddff : station ? 0xffd4c4 : 0xffc995)
  const rng = random(11 + cap.sections.length * 47)
  const halves = [new Foundry(78), new Foundry(78)]
  let f = halves[0]

  /** Service spine with staggered plating, recessed floor and trace lighting. */
  function channel(x: number, y: number, z: number, w: number, length: number) {
    const left = x - w * 0.5,
      right = x + w * 0.5
    f.deck(x, y, z, w, 2.7, length, dark, lower, 0)
    f.deck(left + 1.6, y + 1, z, 2.7, 3, length, rim, base, 0)
    f.deck(right - 1.6, y + 1, z, 2.7, 3, length, rim, base, 0)
    const steps = Math.max(2, Math.ceil(length / 57))
    for (let i = 0; i < steps; i++) {
      const a = z - length * 0.5 + ((i + 0.5) * length) / steps
      f.deck(x, y + 2, a, w * 0.62, 4.2, (length / steps) * 0.76, i % 2 ? shell : lower, dark, 0)
      f.deck(x, y + 4.34, a, w * 0.38, 0.98, (length / steps) * 0.16, windows, dark, 0)
    }
  }
  function stripes(x: number, y: number, z: number, extent: number, w: number) {
    f.plate(
      [
        [x - w * 0.5, z - extent * 0.5],
        [x + w * 0.26, z - extent * 0.5],
        [x + w * 0.46, z + extent * 0.44],
        [x - w * 0.33, z + extent * 0.44],
      ],
      y,
      1.05,
      livery,
      livery,
    )
    f.plate(
      [
        [x + w * 0.365, z - extent * 0.5],
        [x + w * 0.48, z - extent * 0.5],
        [x + w * 0.69, z + extent * 0.44],
        [x + w * 0.56, z + extent * 0.44],
      ],
      y,
      1.1,
      livery,
      livery,
    )
  }

  function flank(half: number, y: number, z: number, h: number, d: number, sign: number) {
    const x = half * sign
    const bands = Math.max(1, Math.ceil(h / 40))
    const rows = Math.max(1, Math.floor(d / 79))
    for (let j = 0; j < bands; j++) {
      const b = y + h * ((j + 0.5) / bands - 0.5)
      f.deck(x + sign * 1.1, b, z, 4, (h / bands) * 0.66, d * 0.93, lower, dark, 0)
      for (let i = 0; i < rows; i++) {
        const section = d / rows
        const a = z + (i - (rows - 1) * 0.5) * section
        const width = section * (0.52 + rng() * 0.34)
        const height = (h / bands) * (0.35 + rng() * 0.23)
        const xp = x + sign * (3.8 + rng() * 2.1)
        f.deck(xp, b, a, 6.9, height, width, rng() > 0.7 ? chrome : shell, shell, 0)
        const ya = b - height * 0.13
        if (rng() < 0.79) {
          const xf = xp + sign * 3.55
          f.face(
            [
              [xf, ya, a - width * 0.41],
              [xf, ya + 2.4, a - width * 0.41],
              [xf, ya + 2.4, a + width * 0.41],
              [xf, ya, a + width * 0.41],
            ],
            windows,
            [sign, 0, 0],
          )
          f.face(
            [
              [xf, ya - 3.4, a - width * 0.26],
              [xf, ya - 1.9, a - width * 0.26],
              [xf, ya - 1.9, a + width * 0.41],
              [xf, ya - 3.4, a + width * 0.41],
            ],
            windows,
            [sign, 0, 0],
          )
        }
      }
    }
  }

  function segment(b: Section, w: number, h: number, d: number) {
    const a = w * 0.5,
      top = h * 0.5,
      z = d * 0.5
    switch (b.kind) {
      case 'ring': {
        // Citadel: deep layered facets and a continuous lightway visible
        // between the two bands, with an inset strip along the outside.
        f.loft(
          [
            [-z, 0, 0, w * 0.93, h * 0.92],
            [z, 0, 0, w * 1.08, h],
          ],
          shell,
          lower,
          dark,
          0.23,
          main,
        )
        f.loft(
          [
            [-z, 0, -2, w * 0.99, h * 0.56],
            [z + 0.74, 0, -2, w * 1.09, h * 0.56],
          ],
          lower,
          base,
          dark,
          0.17,
        )
        f.loft(
          [
            [-z, 0, 0, w, h * 0.15],
            [z + 2, 0, 0, w * 1.1, h * 0.15],
          ],
          pit,
          pit,
          pit,
          0.11,
        )
        f.face(
          [
            [-a * 0.98, -2, z + 2.22],
            [a * 0.98, -2, z + 2.22],
            [a * 0.98, 2, z + 2.22],
            [-a * 0.98, 2, z + 2.22],
          ],
          windows,
          [0, 0, 1],
        )
        f.deck(0, top - 1, 0, w * 0.58, 10, d * 0.88, main, lower, 0.19)
        f.deck(0, top + 4, 0, w * 0.34, 4.3, d * 0.72, lower, dark, 0)
        f.deck(0, top + 6.63, 0, w * 0.21, 1, d * 0.53, windows, pit, 0)
        if (rng() < 0.4) stripes(-w * 0.19, top + 4.71, 0, d * 0.78, w * 0.077)
        break
      }
      case 'tower':
        f.loft(
          [
            [-z, 0, 0, w * 0.62, h * 0.76],
            [-z * 0.46, 0, 0, w * 0.97, h],
            [z * 0.73, 0, 0, w, h],
            [z, 0, 0, w * 0.73, h * 0.83],
          ],
          main,
          shell,
          lower,
          0.32,
        )
        for (let i = 0; i < 4; i++) {
          const y = h * (-0.31 + i * 0.18)
          f.deck(
            0,
            y,
            0,
            w * (1.03 - i * 0.04),
            h * 0.11,
            d * (0.96 - i * 0.063),
            i === 2 ? livery : main,
            lower,
            0.17,
          )
          f.deck(
            0,
            y + h * 0.061,
            0,
            w * (1.04 - i * 0.04),
            2.3,
            d * (0.94 - i * 0.061),
            windows,
            windows,
            0.16,
          )
        }
        f.deck(0, top, 0, w * 0.69, 7, d * 0.62, main, shell, 0.21)
        for (let s = -1; s <= 1; s += 2) {
          const x = s * a * 0.57
          f.lathe(
            x,
            z * 0.21,
            [
              [top - 4, 5],
              [top + 9, 3.4],
              [top + 24, 1.5],
              [top + 45, 0.4],
            ],
            [dark, rim, rim, emissive],
            6,
            true,
          )
          f.lathe(
            x,
            z * 0.21,
            [
              [top + 42, 0.88],
              [top + 46, 0.68],
            ],
            emissive,
            5,
            true,
          )
        }
        break
      case 'bow':
        f.loft(
          [
            [-z, 0, -top * 0.13, w * 0.49, h * 0.62],
            [-z * 0.03, 0, 0, w * 0.89, h * 0.92],
            [z, 0, 0, w, h],
          ],
          main,
          shell,
          lower,
          0.26,
        )
        f.loft(
          [
            [-z * 1.04, 0, -top * 0.16, w * 0.46, h * 0.34],
            [0, 0, 0, w * 0.92, h * 0.27],
            [z, 0, 0, w * 1.07, h * 0.33],
          ],
          livery,
          dark,
          lower,
          0.11,
        )
        for (const s of [-1, 1]) {
          f.lathe(
            s * w * 0.11,
            -top * 0.16,
            [
              [-z - 22, 3],
              [-z - 4, 5],
              [z * 0.12, 7],
            ],
            [rim, dark],
            7,
          )
          f.lathe(
            s * w * 0.11,
            -top * 0.16,
            [
              [-z - 24, 3],
              [-z - 22, 3.4],
            ],
            emissive,
            7,
          )
        }
        break
      case 'motor':
        f.loft(
          [
            [-z, 0, 0, w * 0.89, h * 0.9],
            [0, 0, 0, w, h],
            [z, 0, 0, w * 0.91, h * 0.97],
          ],
          shell,
          lower,
          dark,
          0.37,
        )
        for (let i = 0; i < 4; i++) {
          const k = z * (-0.66 + i * 0.39)
          f.loft(
            [
              [k, 0, 0, w * 1.03, h * 1.01],
              [k + 8, 0, 0, w * 1.04, h * 1.02],
            ],
            i === 0 ? livery : main,
            lower,
            dark,
            0.39,
          )
        }
        break
      case 'deck':
        f.deck(0, 0, 0, w, h, d, main, shell, 0.1)
        f.plate(
          [
            [-a * 0.85, -z * 0.92],
            [-a * 0.22, -z * 0.93],
            [-a * 0.42, z * 0.86],
            [-a * 0.81, z * 0.93],
          ],
          top + 0.86,
          2.3,
          shell,
          lower,
          0.014,
        )
        channel(a * 0.36, top + 0.74, 0, w * 0.21, d * 0.83)
        if (d > 152) stripes(-a * 0.56, top + 2.67, -d * 0.1, d * 0.6, w * 0.11)
        break
      case 'wall':
        f.loft(
          [
            [-z, 0, 0, w * 0.7, h * 0.88],
            [-z * 0.89, 0, 0, w, h],
            [z * 0.89, 0, 0, w, h],
            [z, 0, 0, w * 0.7, h * 0.88],
          ],
          shell,
          lower,
          dark,
          0.19,
          main,
        )
        f.mirror(() => {
          flank(a, 6, 0, h * 0.62, d * 0.84, 1)
          for (let i = 0; i < 16; i++) {
            const z1 = -z * 0.84 + i * d * 0.056
            f.deck(a - 1, 17, z1, 14, h * 0.68, 11, rim, base, 0)
            f.deck(a + 7.9, 30, z1, 2.9, 28, 3.6, i % 3 ? windows : emissive, dark, 0)
          }
        })
        channel(0, top, 0, w * 0.44, d * 0.88)
        break
      case 'arm': {
        const strut: Outline = [
          [-a, -z * 0.62],
          [-a * 0.7, -z],
          [a * 0.7, -z],
          [a, -z * 0.67],
          [a, z * 0.67],
          [a * 0.74, z],
          [-a * 0.74, z],
          [-a, z * 0.74],
        ]
        f.plate(strut, 0, h * 0.96, main, lower, 0.14)
        f.deck(0, 0, 0, w * 1.01, h * 0.28, d * 1.05, livery, dark, 0.18)
        for (let i = -2; i <= 2; i++) {
          f.deck(i * w * 0.15, top - 6, 0, w * 0.071, 22, d * 0.73, shell, lower, 0.03)
          f.deck(i * w * 0.15, top + 6, 0, w * 0.044, 4, d * 0.33, windows, dark, 0)
        }
        break
      }
      default: {
        const keel = b.kind === 'keel'
        const narrow = keel ? 0.84 : 0.56
        f.loft(
          [
            [-z, 0, 0, w * narrow, h * 0.78],
            [-z * 0.76, 0, 0, w * 0.92, h * 0.99],
            [z * 0.25, 0, 0, w, h],
            [z, 0, 0, w * 0.82, h * 0.86],
          ],
          main,
          shell,
          lower,
          0.31,
        )
        f.loft(
          [
            [-z, 0, -1, w * narrow, h * 0.36],
            [-z * 0.61, 0, -1, w, h * 0.46],
            [z * 0.6, 0, -1, w * 1.03, h * 0.46],
            [z, 0, -1, w * 0.87, h * 0.43],
          ],
          lower,
          dark,
          lower,
          0.16,
        )
        // A central service trench with alternating panels and raised ribs.
        const steps = Math.max(3, Math.floor(d / 82))
        const length = (d * 0.79) / steps
        for (let i = 0; i < steps; i++) {
          const front = -z * 0.81 + i * length
          const x = (i % 2 === 0 ? 1 : -1) * w * 0.039
          const y = top - 6.8 + rng() * 3
          const paint = i === 1 || (i === steps - 2 && steps > 5) ? livery : rng() < 0.47 ? main : shell
          f.loft(
            [
              [front, x, y, w * 0.77, 14],
              [front + length * 0.16, x, y + 2.8, w * 0.8, 19],
              [front + length * 0.94, x, y, w * 0.78, 17],
            ],
            paint,
            lower,
            dark,
            0.24,
          )
          f.deck(x, y + 13, front + length * 0.36, w * 0.26, 4.1, length * 0.31, shell, lower, 0)
          if (i % 3 === 1)
            f.deck(x, y + 15.8, front + length * 0.38, w * 0.16, 1.7, length * 0.12, windows, windows, 0)
        }
        for (const s of [-1, 1]) flank(a, -1, 0, h * 0.56, d * 0.79, s)
        if (!keel) {
          f.fin(
            [
              [-top * 0.13, -z * 0.71],
              [top * 0.83, -z * 0.66],
              [top * 0.63, z * 0.82],
              [-top * 0.36, z * 0.68],
            ],
            a * 0.95,
            6,
            main,
            shell,
          )
          if (!ally) {
            f.plate(
              [
                [-a * 0.46, -z * 1.05],
                [a * 0.27, -z * 1.02],
                [a * 0.59, -z * 0.18],
                [-a * 0.66, -z * 0.47],
              ],
              -top * 0.65,
              h * 0.65,
              livery,
              lower,
              0.09,
            )
          }
        }
        break
      }
    }
  }
  function coarse(b: Section, w: number, h: number, d: number) {
    const a = w * 0.5,
      top = h * 0.5,
      z = d * 0.5
    switch (b.kind) {
      case 'ring':
        f.loft(
          [
            [-z, 0, 0, w * 0.93, h * 0.92],
            [z, 0, 0, w * 1.08, h],
          ],
          shell,
          lower,
          dark,
          0.23,
          main,
        )
        f.face(
          [
            [-a * 0.98, -2, z + 1],
            [a * 0.98, -2, z + 1],
            [a * 0.98, 2, z + 1],
            [-a * 0.98, 2, z + 1],
          ],
          windows,
          [0, 0, 1],
        )
        f.deck(0, top, 0, w * 0.59, 10, d * 0.82, main, lower, 0)
        f.deck(0, top + 5.9, 0, w * 0.21, 1, d * 0.53, windows, pit, 0)
        break
      case 'tower':
        f.loft(
          [
            [-z, 0, 0, w * 0.62, h * 0.76],
            [-z * 0.46, 0, 0, w * 0.97, h],
            [z * 0.73, 0, 0, w, h],
            [z, 0, 0, w * 0.73, h * 0.83],
          ],
          main,
          shell,
          lower,
          0.32,
        )
        for (let i = 0; i < 3; i++)
          f.deck(
            0,
            h * (-0.2 + i * 0.21),
            0,
            w * (1.03 - i * 0.054),
            h * 0.1,
            d * (0.96 - i * 0.06),
            main,
            i === 1 ? livery : windows,
            0,
          )
        f.mirror(() => f.pipe([a * 0.57, top - 3, z * 0.21], [a * 0.57, top + 43, z * 0.21], 2.31, rim, 4))
        break
      case 'bow':
        f.loft(
          [
            [-z, 0, -top * 0.13, w * 0.49, h * 0.62],
            [-z * 0.03, 0, 0, w * 0.89, h * 0.92],
            [z, 0, 0, w, h],
          ],
          main,
          shell,
          lower,
          0.26,
        )
        f.loft(
          [
            [-z * 1.04, 0, -top * 0.16, w * 0.46, h * 0.34],
            [z, 0, 0, w * 1.07, h * 0.33],
          ],
          livery,
          dark,
          lower,
          0.11,
        )
        f.mirror(() => f.pipe([w * 0.11, -top * 0.16, -z - 22], [w * 0.11, -top * 0.16, -z], 4, rim, 4))
        break
      case 'motor':
        f.loft(
          [
            [-z, 0, 0, w * 0.89, h * 0.9],
            [0, 0, 0, w, h],
            [z, 0, 0, w * 0.91, h * 0.97],
          ],
          shell,
          lower,
          dark,
          0.37,
        )
        for (let i = 0; i < 3; i++)
          f.deck(0, h * 0.47, z * (-0.63 + i * 0.55), w * 0.75, 12, 12, i ? main : livery, lower, 0)
        break
      case 'deck':
        f.deck(0, 0, 0, w, h, d, main, shell, 0.1)
        f.deck(a * 0.36, top, 0, w * 0.21, 4, d * 0.83, lower, dark, 0)
        f.deck(a * 0.36, top + 2.2, 0, w * 0.049, 1, d * 0.66, windows, pit, 0)
        break
      case 'wall':
        f.loft(
          [
            [-z, 0, 0, w * 0.7, h * 0.88],
            [-z * 0.89, 0, 0, w, h],
            [z * 0.89, 0, 0, w, h],
            [z, 0, 0, w * 0.7, h * 0.88],
          ],
          shell,
          lower,
          dark,
          0.19,
          main,
        )
        f.mirror(() => {
          f.deck(a, 10, 0, 12, h * 0.4, d * 0.8, dark, base, 0)
          for (let i = 0; i < 8; i++) {
            const z1 = -z * 0.84 + i * d * 0.115
            f.deck(a + 1, 17, z1, 14, h * 0.68, 11, rim, i % 2 ? windows : emissive, 0)
          }
        })
        f.deck(0, top, 0, w * 0.39, 6, d * 0.87, rim, dark, 0)
        break
      case 'arm':
        f.loft(
          [
            [-z, 0, 0, w * 0.75, h],
            [-z * 0.6, 0, 0, w, h],
            [z * 0.74, 0, 0, w, h],
            [z, 0, 0, w * 0.75, h],
          ],
          main,
          lower,
          dark,
          0.18,
        )
        f.deck(0, 0, 0, w * 1.012, h * 0.18, d * 0.86, livery, livery, 0)
        for (let i = -1; i <= 1; i++)
          f.deck(i * w * 0.27, top - 6, 0, w * 0.08, 22, d * 0.72, shell, lower, 0)
        break
      default: {
        const narrow = b.kind === 'keel' ? 0.84 : 0.56
        f.loft(
          [
            [-z, 0, 0, w * narrow, h * 0.78],
            [-z * 0.76, 0, 0, w * 0.92, h * 0.99],
            [z * 0.25, 0, 0, w, h],
            [z, 0, 0, w * 0.82, h * 0.86],
          ],
          main,
          shell,
          lower,
          0.31,
        )
        f.loft(
          [
            [-z, 0, -1, w * narrow, h * 0.36],
            [-z * 0.61, 0, -1, w, h * 0.46],
            [z * 0.6, 0, -1, w * 1.03, h * 0.46],
            [z, 0, -1, w * 0.87, h * 0.43],
          ],
          lower,
          dark,
          lower,
          0.16,
        )
        f.deck(0, top - 2, 0, w * 0.53, 16, d * 0.64, shell, lower, 0)
        f.deck(0.04 * w, top + 6, -d * 0.08, w * 0.23, 3, d * 0.21, livery, dark, 0)
        f.mirror(() => {
          const steps = Math.max(2, Math.ceil(d * 0.006))
          for (let i = 0; i < steps; i++) {
            const a0 = (i / steps - 0.42) * d * 0.71,
              z0 = a0 + (d / steps) * 0.62
            const xp = a * 1.016 + 3
            f.face(
              [
                [xp, 0.22, a0],
                [xp, 0.22, z0],
                [xp, 5.4, z0],
                [xp, 5.4, a0],
              ],
              windows,
              [1, 0, 0],
            )
          }
        })
      }
    }
  }
  for (const b of cap.sections) {
    const w = b.half.x * 2,
      h = b.half.y * 2,
      d = b.half.z * 2
    f = halves[b.center.x > 0 || (b.center.x === 0 && b.center.z > 0) ? 1 : 0]
    f.place(b.center.toArray(), [0, b.angle, 0], () => (low ? coarse(b, w, h, d) : segment(b, w, h, d)))
  }
  if (!station && !low) {
    const n = cap.kind === 'dreadnought' ? 12 : cap.kind === 'corvette' ? 5 : 9
    // Recessed maintenance piers below the long keel.
    for (let i = 0; i < n; i++) {
      const z = (i / (n - 1) - 0.5) * cap.shieldSize.z * 1.12
      f = halves[z < 0 ? 0 : 1]
      f.deck(0, -cap.sections[0].half.y, z, cap.sections[0].half.x * 1.55, 39, 42, shell, lower, 0.11)
      f.deck(0, -cap.sections[0].half.y - 22, z, cap.sections[0].half.x * 0.6, 8, 31, lower, dark, 0)
    }
  }
  if (ally) {
    f = halves[0]
    // Directional guidance lights and a wrap-around catapult aperture.
    for (const s of [-1, 1]) {
      f.deck(s * 62, 87, -374, 9, 107, 15, base, dark)
      f.deck(s * 59, 87, -383, 5, 86, 5, aqua, aqua, 0)
      f.deck(s * 44, 39, -295, 3.1, 3, 217, aqua, aqua, 0)
      for (let j = 0; j < 7; j++) {
        f.deck(s * 54, 117, -360 + j * 31, 4, 6, 17, windows, windows, 0)
        f.deck(s * 47, 46, -360 + j * 31, 9, 9, 7, base, dark, 0)
      }
    }
    f.deck(0, 137, -373, 139, 13, 25, shell, lower)
    f.deck(0, 132, -387, 124, 4, 6, aqua, aqua)
    for (let i = -2; i <= 2; i++) f.deck(i * 21, 157, -378, 12, 9, 10, lamp, lamp, 0)
  }
  if (cap.kind === 'dreadnought') {
    // Paired armored prows and the spine around the reactor housing.
    for (const s of [-1, 1]) {
      f = halves[s < 0 ? 0 : 1]
      f.loft(
        [
          [-687, s * 68, -5, 19, 79],
          [-428, s * 118, 21, 101, 166],
          [-258, s * 135, 14, 88, 177],
        ],
        main,
        shell,
        lower,
        0.37,
        livery,
      )
      f.loft(
        [
          [-658, s * 65, 0.7, 16, 22],
          [-477, s * 132, 23, 104, 31],
          [-392, s * 157, 36, 61, 29],
        ],
        dark,
        enemyLight(),
        lower,
        0.19,
      )
      if (!low) channel(s * 74, 111, 172, 42, 290)
      f.loft(
        [
          [135, s * 202, 4, 71, 103],
          [330, s * 243, 4, 67, 209],
          [594, s * 207, 27, 41, 139],
        ],
        livery,
        shell,
        dark,
        0.52,
      )
      f.pipe([s * 186, 63, 225], [s * 214, 88, 553], 9, rim)
    }
  }
  return halves.map((m) => m.compile())
}
function enemyLight() {
  return lit(0xff392c)
}

export type Part = System | 'wreck' | 'armor'

/** All module sockets take an interchangeable unit-radius insert. Small
 * beveled surfaces keep the same texel density as the larger hulls. */
function insert(type: Part, team: Side) {
  const f = new Foundry(1.85)
  const main = team ? 0x94949f : sunlit
  const bars = team ? 0xc12c34 : safety
  const energy = team ? lit(0xff3828) : aqua
  const ion = team ? lit(0xff6377) : lit(0x99f6ff)
  const glow = team ? lit(0xff9c82) : lit(0xe0fbff)
  const bank = team ? windowLight(0xffb394) : windowLight(0xacf9ff)
  function socket(r = 1) {
    f.lathe(
      0,
      0,
      [
        [-0.99, r * 0.69],
        [-0.52, r * 0.94],
        [-0.41, r],
        [-0.29, r],
        [-0.21, r * 0.88],
      ],
      [base, rim, dark, bone, base],
      10,
      true,
    )
  }
  switch (type) {
    case 'shield': {
      socket()
      // Three pylons cradle a luminous, faceted flux spindle.
      f.lathe(
        0,
        0,
        [
          [-0.27, 0.76],
          [-0.04, 0.69],
          [0.004, 0.68],
          [0.039, 0.63],
          [0.079, 0.51],
        ],
        [dark, bars, ion, pit, rim],
        12,
        true,
      )
      f.lathe(
        0,
        0,
        [
          [0.06, 0.13],
          [0.45, 0.43],
          [0.54, 0.43],
          [0.91, 0.05],
        ],
        [ion, glow, energy, glow],
        8,
        true,
      )
      for (let i = 0; i < 3; i++) {
        f.place([0, 0, 0], [0, (2 * Math.PI * i) / 3, 0], () => {
          f.fin(
            [
              [-0.36, -0.21],
              [0.23, -0.17],
              [0.83, -0.085],
              [0.83, 0.085],
              [0.19, 0.18],
              [-0.36, 0.25],
            ],
            0.736,
            0.22,
            main,
            base,
          )
          f.fin(
            [
              [-0.11, -0.12],
              [0.63, -0.064],
              [0.56, 0.045],
              [-0.14, 0.12],
            ],
            0.858,
            0.041,
            bars,
            bars,
          )
          f.pipe([0.736, 0.88, 0], [0.736, 0.68, 0], 0.078, ion)
          f.pipe([0.85, 0.45, 0.066], [0.85, 0.023, 0.145], 0.029, glow)
        })
      }
      break
    }
    case 'battery':
    case 'defense': {
      socket(0.96)
      const heavy = type === 'battery'
      f.lathe(
        0,
        0,
        [
          [-0.29, 0.72],
          [-0.18, 0.78],
          [-0.08, 0.67],
        ],
        [dark, bars, base],
        10,
        true,
      )
      f.loft(
        [
          [-0.49, 0, 0.14, 0.91, 0.48],
          [-0.18, 0, 0.19, 1.38, 0.83],
          [0.58, 0, 0.16, 1.3, 0.76],
          [0.82, 0, 0.1, 0.73, 0.51],
        ],
        main,
        base,
        dark,
        0.32,
        rim,
      )
      f.deck(0, 0.59, 0.2, 0.44, 0.091, 0.55, dark, dark, 0)
      f.deck(0, 0.64, 0.2, 0.29, 0.028, 0.41, bank, base, 0)
      f.mirror(() => {
        const x = heavy ? 0.4 : 0.45
        f.place([x, 0.23, -0.28], [heavy ? 0.18 : 0.28, 0, 0], () => {
          f.lathe(
            0,
            0,
            [
              [-1.33, 0.103],
              [-1.25, 0.138],
              [-1.21, 0.133],
              [-1.18, 0.079],
              [-0.63, 0.091],
              [-0.44, 0.182],
              [0.08, 0.184],
            ],
            [ion, dark, bars, base, chrome, rim],
            8,
          )
          f.lathe(
            0,
            0,
            [
              [-1.015, 0.091],
              [-0.92, 0.097],
            ],
            energy,
            8,
          )
          f.lathe(
            0,
            0,
            [
              [-0.85, 0.092],
              [-0.68, 0.113],
            ],
            dark,
            8,
          )
          if (heavy) {
            f.lathe(
              0,
              0.24,
              [
                [-1.07, 0.073],
                [-0.89, 0.092],
                [-0.36, 0.091],
                [0, 0.121],
              ],
              [energy, base, chrome],
              7,
            )
          }
        })
        f.deck(0.67, 0.255, 0.21, 0.23, 0.64, 0.69, bars, base, 0.08)
        f.deck(0.677, 0.582, 0.27, 0.145, 0.04, 0.42, main, main, 0)
        f.deck(0.72, 0.29, -0.16, 0.07, 0.14, 0.069, energy, energy, 0)
      })
      break
    }
    case 'bridge': {
      socket()
      f.loft(
        [
          [-0.7, 0, 0.18, 1.1, 0.42],
          [-0.43, 0, 0.15, 2, 0.64],
          [0.39, 0, 0.14, 1.77, 0.71],
          [0.67, 0, 0.19, 0.97, 0.57],
        ],
        main,
        base,
        dark,
        0.33,
        chrome,
      )
      f.loft(
        [
          [-0.716, 0, 0.21, 1.18, 0.12],
          [-0.46, 0, 0.22, 2.07, 0.13],
          [0.38, 0, 0.22, 1.81, 0.14],
          [0.58, 0, 0.22, 1.24, 0.09],
        ],
        glass(0x273341),
        bank,
        bank,
        0.12,
      )
      f.deck(0, 0.5, 0, 1.21, 0.17, 0.85, main, base, 0.12)
      f.mirror(() => {
        f.lathe(
          0.43,
          0.211,
          [
            [0.51, 0.06],
            [0.77, 0.049],
            [0.86, 0.033],
            [1.29, 0.014],
          ],
          [base, rim, base],
          6,
          true,
        )
        f.lathe(
          0.43,
          0.211,
          [
            [1.26, 0.027],
            [1.37, 0.025],
          ],
          energy,
          6,
          true,
        )
        f.deck(0.35, 0.611, -0.12, 0.081, 0.044, 0.35, bars, bars, 0)
      })
      break
    }
    case 'engine': {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const x = 0.65 * s,
            y = -0.46 + i * 0.98,
            r = i ? 0.58 : 0.41
          f.place(
            [x, y, 0],
            [0, 0, 0],
            () => {
              f.lathe(
                0,
                0,
                [
                  [-1.65, 1.14],
                  [-0.22, 1.03],
                  [-0.17, 1],
                  [0.12, 0.98],
                  [0.17, 0.93],
                  [0.58, 0.87],
                  [0.66, 0.8],
                  [0.68, 0.73],
                  [0.33, 0.59],
                ],
                [rim, dark, bars, dark, chrome, main, base, dark, ion],
                12,
              )
              f.lathe(
                0,
                0,
                [
                  [0.34, 0.55],
                  [0.52, 0.47],
                  [0.57, 0.26],
                ],
                [energy, ion, glow],
                12,
              )
            },
            [r, r, r],
          )
        }
      }
      break
    }
    case 'hangar': {
      for (const s of [-1, 1]) {
        f.deck(1.06 * s, 0, 0, 0.31, 1.58, 1.05, main, base, 0.09)
        f.deck(0.913 * s, 0, -0.54, 0.087, 1.37, 0.099, energy, energy, 0)
        f.deck(1.075 * s, 0.18, -0.56, 0.132, 0.61, 0.07, bars, bars, 0)
        f.deck(0, 0.79 * s, 0, 2.52, 0.22, 1.23, main, rim, 0.08)
        f.deck(0, 0.69 * s, -0.62, 1.93, 0.076, 0.075, ion, ion, 0)
        f.deck(s * 0.661, -0.661, -0.013, 0.067, 0.04, 1.16, energy, energy, 0)
      }
      for (let i = -2; i <= 2; i++) f.deck(i * 0.41, 0.97, -0.16, 0.236, 0.13, 0.52, base, base, 0)
      if (team) {
        f.deck(0, 0, 0.32, 1.85, 1.57, 0.24, pit, pit, 0)
        f.deck(0, 0, 0.17, 1.33, 0.39, 0.093, energy, energy, 0)
      }
      break
    }
    case 'core': {
      socket()
      f.lathe(
        0,
        0,
        [
          [-0.28, 0.74],
          [-0.16, 0.71],
          [-0.12, 0.61],
        ],
        [base, energy, dark],
        12,
        true,
      )
      f.lathe(
        0,
        0,
        [
          [-0.14, 0.34],
          [0.24, 0.61],
          [0.43, 0.57],
          [0.68, 0.32],
          [0.73, 0.19],
        ],
        [energy, glow, lit(0xffb139), glow, lit(0xffefd8)],
        10,
        true,
      )
      for (let i = 0; i < 8; i++) {
        f.place([0, 0, 0], [0, (Math.PI * i) / 4, 0], () => {
          f.pipe([0.78, -0.31, 0], [0.69, 0.61, 0], 0.068, base)
          f.pipe([0.69, 0.61, 0], [0.48, 0.82, 0], 0.043, main)
          f.pipe([0.48, 0.82, 0], [0.43, 0.84, 0], 0.048, lamp)
        })
      }
      break
    }
    case 'armor': {
      socket()
      f.lathe(
        0,
        0,
        [
          [-0.36, 0.91],
          [-0.04, 0.94],
          [0.09, 0.93],
          [0.66, 0.62],
          [0.78, 0.5],
        ],
        [rim, bars, base, main, rim],
        10,
        true,
      )
      f.lathe(
        0,
        0,
        [
          [0.76, 0.37],
          [0.84, 0.3],
          [0.88, 0.29],
        ],
        [base, dark, bars],
        10,
        true,
      )
      for (let i = 0; i < 10; i++) {
        f.place([0, 0, 0], [0, (Math.PI * i) / 5, 0], () => {
          f.pipe([0.91, 0.06, 0], [0.59, 0.68, 0], 0.072, rim)
          f.pipe([0.59, 0.68, 0], [0.39, 0.75, 0], 0.059, main)
        })
      }
      break
    }
    case 'wreck': {
      const burnt = metal(0x1f1b1d),
        char = trim(0x100d14)
      const rng = random(402)
      f.lathe(
        0,
        0,
        [
          [-0.9, 0.7],
          [-0.36, 0.94],
          [-0.21, 1],
          [-0.12, 0.8],
          [-0.22, 0.57],
        ],
        [dark, burnt, dark, burnt, char],
        10,
        true,
      )
      for (let i = 0; i < 12; i++) {
        f.place([0, 0, 0], [0, (Math.PI * i) / 6, 0], () => {
          f.pipe(
            [0.76, -0.41, 0],
            [0.65 + rng() * 0.47, rng() * 0.59 - 0.18, rng() * 0.39],
            rng() * 0.147 + 0.043,
            i % 3 ? burnt : base,
            5,
          )
          f.deck(0.45 * rng(), -0.19 + rng() * 0.08, 0, 0.34, 0.061, 0.069, lit(0xf7520e), char, 0)
        })
      }
      break
    }
  }
  return f.compile()
}

// Distant modules retain the glowing sockets, moving twin barrels, colors
// and silhouette of each target without drawing its recessed fittings.
function distantInsert(type: Part, team: Side) {
  const f = new Foundry(1.8)
  const main = team ? 0x94949f : sunlit
  const bars = team ? 0xc12c34 : safety
  const energy = team ? lit(0xff3828) : aqua
  const glow = team ? lit(0xffcab5) : lit(0xdeffff)
  const bank = team ? windowLight(0xffb394) : windowLight(0xacf9ff)
  if (type !== 'hangar' && type !== 'engine' && type !== 'wreck') {
    f.lathe(
      0,
      0,
      [
        [-0.84, 0.72],
        [-0.32, 0.98],
        [-0.16, 0.89],
      ],
      [base, bars, dark],
      6,
      true,
    )
  }
  switch (type) {
    case 'shield':
      f.lathe(
        0,
        0,
        [
          [-0.21, 0.64],
          [0.42, 0.49],
          [0.85, 0.08],
        ],
        [energy, glow],
        6,
        true,
      )
      for (let i = 0; i < 3; i++)
        f.place([0, 0, 0], [0, i * 2.0944, 0], () => {
          f.plate(
            [
              [-0.25, -0.23],
              [0.82, -0.08],
              [0.82, 0.08],
              [-0.26, 0.23],
            ],
            0.71,
            0.22,
            main,
            base,
            0,
            true,
          )
        })
      break
    case 'battery':
    case 'defense':
      f.loft(
        [
          [-0.48, 0, 0.15, 1.19, 0.7],
          [0.43, 0, 0.17, 1.48, 0.82],
          [0.78, 0, 0.1, 0.87, 0.43],
        ],
        main,
        base,
        dark,
        0.27,
        bars,
      )
      f.mirror(() => {
        const heavy = type === 'battery'
        f.place([0.41, 0.26, -0.22], [heavy ? 0.18 : 0.28, 0, 0], () => {
          f.lathe(
            0,
            0,
            [
              [-1.33, 0.125],
              [-1.12, 0.113],
              [0.01, 0.17],
            ],
            [energy, chrome],
            5,
          )
          if (heavy) f.pipe([0, 0.22, -1.09], [0, 0.22, 0], 0.085, base, 4)
        })
      })
      break
    case 'bridge':
      f.loft(
        [
          [-0.68, 0, 0.17, 1.23, 0.51],
          [-0.2, 0, 0.18, 1.98, 0.79],
          [0.61, 0, 0.14, 1.62, 0.57],
        ],
        main,
        base,
        dark,
        0.21,
        rim,
      )
      f.deck(0, 0.23, -0.49, 1.84, 0.12, 0.47, bank, bank, 0)
      f.mirror(() => f.pipe([0.42, 0.5, 0.11], [0.42, 1.3, 0.11], 0.05, main, 4))
      break
    case 'engine':
      f.mirror(() => {
        for (let i = 0; i < 2; i++) {
          const r = i ? 0.58 : 0.41
          f.lathe(
            0.65,
            -0.46 + i * 0.98,
            [
              [-r * 1.65, 1.05 * r],
              [0.22 * r, 0.94 * r],
              [0.68 * r, 0.73 * r],
            ],
            [rim, base, energy],
            7,
          )
        }
      })
      break
    case 'hangar':
      f.mirror(() => {
        f.deck(1.06, 0, 0, 0.31, 1.58, 1.05, main, base, 0)
        f.deck(0.918, 0, -0.54, 0.091, 1.37, 0.099, energy, energy, 0)
      })
      for (const s of [-1, 1]) {
        f.deck(0, 0.79 * s, 0, 2.52, 0.22, 1.23, main, rim, 0)
        f.deck(0, 0.69 * s, -0.62, 1.93, 0.076, 0.075, glow, glow, 0)
      }
      if (team) {
        f.deck(0, 0, 0.32, 1.85, 1.57, 0.24, pit, pit, 0)
        f.deck(0, 0, 0.17, 1.33, 0.39, 0.093, energy, energy, 0)
      }
      break
    case 'core':
      f.lathe(
        0,
        0,
        [
          [-0.14, 0.59],
          [0.41, 0.61],
          [0.81, 0.27],
        ],
        [energy, glow, lamp],
        8,
        true,
      )
      for (let i = 0; i < 6; i++)
        f.place([0, 0, 0], [0, (Math.PI * i) / 3, 0], () =>
          f.pipe([0.76, -0.26, 0], [0.57, 0.77, 0], 0.085, base, 4),
        )
      break
    case 'armor':
      f.lathe(
        0,
        0,
        [
          [-0.26, 0.94],
          [0.03, 0.9],
          [0.66, 0.62],
          [0.82, 0.3],
        ],
        [bars, main, rim, base],
        8,
        true,
      )
      break
    case 'wreck':
      f.lathe(
        0,
        0,
        [
          [-0.78, 0.69],
          [-0.18, 0.97],
          [-0.14, 0.69],
        ],
        [dark, trim(0x271b15), pit],
        7,
        true,
      )
      for (let i = 0; i < 6; i++)
        f.place([0, 0, 0], [0, i * 1.047, 0], () =>
          f.pipe(
            [0.78, -0.39, 0],
            [0.84, 0.14 + Math.sin(i * 75) * 0.34, 0.17],
            0.09,
            i % 2 ? base : dark,
            4,
          ),
        )
      break
  }
  return f.compile()
}

export class Shipyard {
  private cache = new Map<string, BufferGeometry[]>()
  private modules = new Map<string, BufferGeometry>()
  hull(cap: Capital, low = false) {
    const key = low ? cap.kind + 'lod' : cap.kind
    let hull = this.cache.get(key)
    if (!hull) {
      hull = forge(cap, low)
      this.cache.set(key, hull)
    }
    return hull
  }
  part(type: Part, team: Side, low = false) {
    const key = type + team + (low ? 'lod' : '')
    let part = this.modules.get(key)
    if (!part) {
      part = low ? distantInsert(type, team) : insert(type, team)
      this.modules.set(key, part)
    }
    return part
  }
}
