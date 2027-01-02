import type { ShipClass } from '../game/data'
import {
  type Foundry,
  type Point,
  type Outline,
  lit,
  metal,
  trim,
  turbine,
  machinery,
  glass,
  plasma,
} from './foundry'
import { Skin } from './skin'
import { stencil } from './stencil'

const black = metal(0x0b1121),
  iron = metal(0x394357),
  steel = metal(0x8591a2),
  shadow = trim(0x141d2b),
  navy = 0x25324a,
  pearl = 0xedece6,
  ceramic = 0xb9c6ce,
  white = trim(0xf2f3f2),
  rust = 0xb53308,
  orange = 0xfc5713,
  copper = metal(0xcd7543),
  yellow = trim(0xffae28),
  red = lit(0xff3c15),
  ice = lit(0x64e9ff),
  mint = lit(0x39ffce),
  amber = lit(0xff8f13)
const stages = { strike: 16, interceptor: 12, bomber: 10, gunship: 8 }
const ion = { strike: 0x17afff, interceptor: 0x1edaff, bomber: 0x538aff, gunship: 0x1bdeff }

/** Radiator vanes and a vectoring bell, built as an annulus so a side
 * view sees the edge of the iris instead of a glowing solid cylinder. */
export function nozzle(
  f: Foundry,
  kind: ShipClass,
  high: boolean,
  x: number,
  y: number,
  z: number,
  r: number,
) {
  const swift = kind === 'interceptor',
    heavy = kind === 'gunship',
    armor = kind === 'bomber'
  const n = high ? stages[kind] : 8
  const offset = swift ? 0.44 : heavy ? 0.24 : armor ? 0.31 : 0.21
  const outside = heavy ? 0.944 : swift ? 0.804 : 0.856
  f.place(
    [x, y, z],
    [0, 0, 0],
    () => {
      const disk: Point[] = [],
        map: Outline = []
      function at(i: number, radius: number, depth: number): Point {
        const a = (Math.PI * 2 * (i + 0.5)) / n
        return [Math.sin(a) * radius, Math.cos(a) * radius, depth]
      }
      for (let i = 0; i < n; i++) {
        const a = at(i, 1, 0)
        disk.push(at(i, 0.694, 0.084))
        map.push([a[0], a[1]])
        const edge = at(i + 0.5, 1, 0)
        const inside = at(i + 0.5, -1, 0.3)
        const depth = offset
        function strip(leading: number, r1: number, back: number, r2: number, color: number, normal: Point) {
          f.face(
            [at(i, r1, leading), at(i + 1, r1, leading), at(i + 1, r2, back), at(i, r2, back)],
            color,
            normal,
          )
        }
        strip(-0.27, 0.926, depth, outside, i % 2 === 0 ? iron : black, edge)
        strip(depth, outside, depth, 0.72, i % 2 === 0 ? steel : navy, [0, 0, 1])
        strip(depth, 0.72, 0.066, 0.68, iron, inside)
        if (!high) continue
        strip(0.103, 0.685, 0.118, 0.693, lit(ion[kind]), inside)
        f.place([0, 0, 0], [0, 0, (-(i + 1) * Math.PI * 2) / n], () => {
          const w = heavy ? 0.227 : swift ? 0.185 : armor ? 0.211 : 0.125
          const height = outside * Math.cos(Math.PI / n) + 0.046
          const lift = swift && i % 2 === 0 ? 0.14 : 0.028
          const fence = new Skin(
            f,
            [
              [-w, 0.979, -0.67],
              [w, 0.979, -0.67],
              [w * 0.74, height, depth + lift],
              [-w * 0.74, height, depth + lift],
            ],
            [0, 1, 0],
          )
          for (const edge of [-1, 1])
            f.face(
              [
                [w * edge, 0.979, -0.67],
                [w * 0.74 * edge, height, depth + lift],
                [w * 0.735 * edge, height - 0.106, depth],
                [w * edge, 0.872, -0.67],
              ],
              navy,
              [edge, 0, 0.09],
            )
          fence.band(0, 1, 0, 1, heavy ? (i % 2 === 0 ? ceramic : steel) : i % 3 === 0 ? steel : iron)
          fence.band(0.04, 0.96, 0.18, 0.42, black, 0.012)
          fence.band(0.24, 0.76, 0.21, 0.33, i % 2 === 0 ? lit(ion[kind]) : copper, 0.018)
          if (!armor) fence.band(0.34, 0.66, 0.58, 0.9, navy, 0.015)
          else fence.band(0.13, 0.87, 0.68, 0.95, orange, 0.015)
          f.face(
            [
              [-w * 0.74, height, depth + lift],
              [w * 0.74, height, depth + lift],
              [w * 0.735, height - 0.106, depth],
              [-w * 0.735, height - 0.106, depth],
            ],
            i % 2 === 0 ? steel : iron,
            [0, 0, 1],
          )
          if (i % 2 === 0) {
            f.pipe([0, 0.982, -1.27], [0, 0.983, -0.71], 0.058, swift ? ice : copper, 5)
            f.deck(0, 1.013, -1.09, w * 1.47, 0.085, 0.195, iron, black, 0)
          }
        })
      }
      f.face(disk, turbine(ion[kind]), [0, 0, 1], map)
    },
    [r, r, r],
  )
  return z + (offset + 0.01) * r
}

// Faces are defined in the part's own axes. A single set of local coordinates
// keeps serials straight even when the airframe uses swept or canted panels.
function top(f: Foundry, x: number, y: number, z: number, w: number, d: number) {
  const a = w / 2,
    b = d / 2
  return new Skin(
    f,
    [
      [x - a, y, z - b],
      [x + a, y, z - b],
      [x + a, y, z + b],
      [x - a, y, z + b],
    ],
    [0, 1, 0],
  )
}
function side(f: Foundry, x: number, y: number, z: number, w: number, d: number) {
  const a = w / 2,
    b = d / 2
  return new Skin(
    f,
    [
      [x, y + b, z + a],
      [x, y + b, z - a],
      [x, y - b, z - a],
      [x, y - b, z + a],
    ],
    [1, 0, 0],
  )
}
function nameplate(s: Skin, label: string, flip = false, color = shadow) {
  s.band(0.02, 0.98, 0, 0.064, color, 0.001)
  s.band(0.03, 0.32, 0.865, 0.947, orange, 0.005)
  s.band(0.36, 0.94, 0.865, 0.905, color, 0.005)
  stencil(
    s,
    label,
    flip ? 0.96 : 0.04,
    flip ? 0.04 : 0.96,
    flip ? 0.796 : 0.126,
    flip ? 0.126 : 0.796,
    color,
    0.003,
    1.32,
  )
}
function hazard(s: Skin, n: number, col = yellow) {
  s.band(0, 1, 0, 1, shadow)
  for (let i = 0; i < n; i++) s.band((i + 0.48) / n, (i + 0.95) / n, 0.022, 0.978, col, 0.006, -0.413 / n)
}
function service(s: Skin, col = ceramic) {
  s.motif(
    [
      [0, 0.13],
      [0.08, 0],
      [1, 0],
      [1, 0.85],
      [0.88, 1],
      [0, 1],
    ],
    shadow,
    0.003,
  )
  s.motif(
    [
      [0.044, 0.17],
      [0.123, 0.071],
      [0.955, 0.071],
      [0.955, 0.813],
      [0.841, 0.922],
      [0.044, 0.922],
    ],
    col,
    0.008,
  )
  s.band(0.09, 0.63, 0.17, 0.358, navy, 0.013)
  s.band(0.128, 0.26, 0.193, 0.337, orange, 0.018)
  s.band(0.697, 0.881, 0.126, 0.329, iron, 0.017)
  for (let i = 0; i < 4; i++)
    s.band(0.126, 0.316 + i * 0.079, 0.526 + i * 0.089, 0.561 + i * 0.089, shadow, 0.02)
  s.band(0.8, 0.894, 0.5, 0.8, rust, 0.025)
}
function induction(
  f: Foundry,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  n: number,
  spark: number,
) {
  f.deck(x, y, z, w, 0.109 * w, d, iron, black, 0.083)
  const skin = top(f, x, y + 0.058 * w, z, w * 0.925, d * 0.914)
  skin.band(0, 1, 0, 1, machinery(0x6b7179), 0, 0, d * 1.5)
  for (let i = 0; i < n; i++) {
    const t = 0.09 + (i * 0.861) / n
    skin.band(0.09, 0.91, t, t + 0.46 / n, black, 0.013)
    skin.band(0.137, 0.859, t + 0.13 / n, t + 0.32 / n, spark, 0.017)
    skin.band(0.052, 0.954, t + 0.42 / n, t + 0.54 / n, steel, 0.019)
  }
  skin.band(0.35, 0.389, 0, 1, iron, 0.022)
  skin.band(0.61, 0.65, 0, 1, iron, 0.022)
}
function rail(f: Foundry, x: number, y: number, z: number, length: number, r: number, litTip = red) {
  const h = length * 0.5
  f.lathe(
    x,
    y,
    [
      [z - h, r * 0.165],
      [z - length * 0.178, r * 0.36],
      [z - length * 0.151, r * 0.864],
      [z + length * 0.32, r],
      [z + h, r * 0.52],
    ],
    [steel, navy, iron, black, litTip],
    8,
  )
  f.lathe(
    x,
    y,
    [
      [z - h - r * 0.31, r * 0.21],
      [z - h + r * 0.52, r * 0.25],
    ],
    litTip,
    6,
  )
  f.lathe(
    x,
    y,
    [
      [z + length * 0.16, r * 1.04],
      [z + length * 0.236, r * 1.08],
    ],
    ice,
    8,
  )
}
function clasps(f: Foundry, x: number, y: number, z: number, s: number) {
  for (let i = 0; i < 3; i++) {
    const p = z + i * s * 0.163
    f.deck(x, y, p, s * 0.248, s * 0.124, 0.132 * s, iron, black, 0)
    f.deck(x, y + s * 0.081, p, s * 0.138, s * 0.063, s * 0.081, i === 0 ? red : steel, navy, 0)
  }
}
function aerial(f: Foundry, x: number, y: number, z: number, h: number) {
  f.pipe([x, y, z], [x, y + h * 0.18, z + h * 0.11], h * 0.076, black)
  f.pipe([x, y + h * 0.14, z + h * 0.085], [x, y + h, z + h * 0.65], h * 0.019, steel)
  f.pipe([x, y + 0.9 * h, z + h * 0.59], [x, y + h, z + h * 0.65], h * 0.028, red)
}

// Meridian: missile rack fairings, stepped control surfaces, tall rudders
// and the target designator in the long white radome.
export function meridian(f: Foundry, high: boolean) {
  const radome = new Skin(
    f,
    [
      [0.305, 0.309, -7.9],
      [-0.305, 0.309, -7.9],
      [-0.529, 0.819, -4],
      [0.529, 0.819, -4],
    ],
    [0, 1, 0],
  )
  if (high) {
    radome.motif(
      [
        [0.36, 0.05],
        [0.64, 0.05],
        [0.76, 0.37],
        [0.7, 0.82],
        [0.3, 0.82],
        [0.24, 0.37],
      ],
      navy,
      0.016,
    )
    radome.motif(
      [
        [0.4, 0.07],
        [0.6, 0.07],
        [0.69, 0.42],
        [0.31, 0.42],
      ],
      iron,
      0.028,
    )
    radome.band(0.383, 0.617, 0.15, 0.42, glass(0x063452), 0.041)
    radome.band(0.44, 0.56, 0.255, 0.41, ice, 0.048)
    radome.band(0.281, 0.719, 0.44, 0.473, copper, 0.028)
    for (let i = 0; i < 5; i++) radome.band(0.311, 0.689, 0.498 + i * 0.056, 0.528 + i * 0.056, steel, 0.026)
    radome.band(0.31, 0.69, 0.846, 0.96, orange, 0.025)
    const id = new Skin(
      f,
      [
        [-0.323, 1.186, 4.761],
        [0.323, 1.186, 4.761],
        [0.289, 0.991, 5.302],
        [-0.289, 0.991, 5.302],
      ],
      [0, 1, 0],
    )
    nameplate(id, '07')
  }
  f.mirror(() => {
    // A raised rail overhangs each wing root. Dense innards are baked as
    // normal-mapped bands and remain in the same draw as the wing.
    f.loft(
      [
        [-0.375, 4.8, 0.227, 0.115, 0.107],
        [0.46, 4.91, 0.336, 0.49, 0.316],
        [2.63, 5.047, 0.37, 0.564, 0.38],
        [3.78, 5.13, 0.194, 0.32, 0.244],
      ],
      iron,
      navy,
      black,
      0.318,
      ceramic,
    )
    f.plate(
      [
        [4.84, 0.67],
        [5.07, 0.73],
        [5.326, 2.19],
        [5.302, 2.76],
        [4.84, 2.71],
      ],
      0.514,
      0.11,
      pearl,
      iron,
      0.056,
    )
    f.plate(
      [
        [5.278, 3.89],
        [8.111, 4.18],
        [8.353, 4.928],
        [5.305, 4.59],
      ],
      -0.035,
      0.196,
      navy,
      black,
      0.067,
    )
    // Instrumented wing fence and dual position lamps.
    f.place([8.299, 0.213, 3.917], [0, 0, -0.44], () => {
      f.fin(
        [
          [0, -0.913],
          [0.6, 0.12],
          [0.54, 0.931],
          [0, 0.83],
        ],
        0,
        0.106,
        ceramic,
        navy,
      )
      f.fin(
        [
          [0.28, -0.334],
          [0.599, 0.126],
          [0.577, 0.49],
          [0.34, 0.427],
        ],
        0,
        0.127,
        orange,
        rust,
      )
      if (high) {
        f.pipe([0.0, 0.576, 0.11], [0, 0.55, 0.892], 0.043, steel)
        f.pipe([0.0, 0.574, 0.224], [0.0, 0.564, 0.475], 0.06, amber)
      }
    })
    f.deck(4.07, 0.58, -0.207, 0.413, 0.235, 0.47, navy, black, 0.06)
    if (!high) return
    f.pipe([3.62, 0.18, -2.25], [3.544, 0.17, -0.82], 0.072, steel)
    f.pipe([3.73, 0.228, -2.14], [3.74, 0.36, -0.857], 0.051, copper)
    f.lathe(
      3.92,
      -0.11,
      [
        [-3.97, 0.168],
        [-3.85, 0.251],
        [-3.23, 0.237],
        [-2.57, 0.293],
      ],
      [iron, black, steel],
      10,
    )
    f.lathe(
      3.92,
      -0.11,
      [
        [-3.83, 0.255],
        [-3.757, 0.266],
      ],
      orange,
      10,
    )
    f.lathe(
      3.92,
      -0.11,
      [
        [-3.413, 0.251],
        [-3.337, 0.254],
      ],
      ice,
      10,
    )
    clasps(f, 4.073, 0.714, -0.223, 0.72)
    induction(f, 5.051, 0.584, 1.709, 0.321, 1.409, 5, copper)
    hazard(top(f, 5.156, 0.573, 2.556, 0.27, 0.097), 3)
    f.plate(
      [
        [5.46, 4.193],
        [6.526, 4.329],
        [6.557, 4.657],
        [5.501, 4.532],
      ],
      0.069,
      0.075,
      ceramic,
      navy,
      0.02,
    )
    for (let i = 0; i < 5; i++) {
      const x = 6.769 + i * 0.264
      f.deck(x, 0.092, 4.559 + 0.035 * i, 0.203, 0.065, 0.392, steel, iron, 0)
      f.deck(x, 0.14, 4.674 + 0.035 * i, 0.157, 0.065, 0.087, i === 4 ? ice : iron, black, 0)
    }
    f.plate(
      [
        [0.925, -5.51],
        [1.275, -4.516],
        [1.914, -3.82],
        [2.45, -2.76],
        [1.84, -2.805],
        [1.135, -3.716],
      ],
      0.234,
      0.147,
      navy,
      black,
      0.051,
    )
    f.plate(
      [
        [1.361, -4.256],
        [1.74, -3.956],
        [2.37, -2.83],
        [2.07, -2.89],
      ],
      0.325,
      0.042,
      orange,
      rust,
    )
    const shoulder = new Skin(
      f,
      [
        [1.963, 1.223, -1.341],
        [3.031, 1.223, -1.341],
        [3.048, 1.413, -0.117],
        [1.883, 1.413, -0.117],
      ],
      [0, 1, 0],
    )
    shoulder.band(0.066, 0.934, 0.12, 0.196, iron)
    shoulder.band(0.086, 0.354, 0.217, 0.247, rust)
    shoulder.band(0.397, 0.912, 0.224, 0.274, navy)
    shoulder.band(0.283, 0.716, 0.391, 0.815, ceramic, 0.015)
    shoulder.band(0.371, 0.629, 0.417, 0.648, navy, 0.024)
    shoulder.band(0.41, 0.591, 0.46, 0.566, red, 0.032)
    shoulder.band(0.17, 0.83, 0.867, 0.904, steel, 0.013)
    const port = new Skin(
      f,
      [
        [3.07, 1.401, -0.1],
        [3.116, 1.427, 2.34],
        [3.403, 0.945, 2.34],
        [3.472, 0.951, -0.1],
      ],
      [1, 1, 0],
    )
    port.band(0.062, 0.254, 0.161, 0.924, shadow, 0.02)
    port.band(0.074, 0.246, 0.186, 0.911, machinery(0x967c6d), 0.026, 0, 1.7)
    port.band(0.607, 0.935, 0.102, 0.928, shadow, 0.017)
    port.band(0.612, 0.913, 0.153, 0.898, machinery(0x8899b2), 0.028, 0, 1.82)
    f.place([2.79, 1.06, 2.4], [0, 0, -0.44], () => {
      f.fin(
        [
          [0.289, -0.761],
          [0.927, -0.071],
          [0.731, 1.474],
          [0.252, 1.298],
        ],
        0,
        0.275,
        ceramic,
        navy,
      )
      f.fin(
        [
          [0.411, -0.413],
          [0.58, -0.205],
          [0.53, 1.157],
          [0.283, 1.112],
        ],
        0,
        0.302,
        navy,
        navy,
      )
      f.fin(
        [
          [2.25, 1.238],
          [2.429, 1.346],
          [2.402, 1.893],
          [2.181, 1.843],
        ],
        0,
        0.324,
        ice,
        iron,
      )
    })
    f.pipe([2.64, 1.312, 3.175], [2.549, 1.412, 5.2], 0.079, iron)
    f.pipe([2.459, 1.38, 3.383], [2.354, 1.522, 5.2], 0.044, copper)
    f.pipe([1.994, 1.187, 3.628], [1.915, 1.56, 5.214], 0.082, steel)
    const flap = new Skin(
      f,
      [
        [0.782, 1.324, 3.423],
        [1.256, 1.324, 3.423],
        [1.143, 0.776, 5.422],
        [0.68, 0.776, 5.422],
      ],
      [0, 1, 0],
    )
    flap.band(0, 1, 0, 1, navy, 0.013)
    flap.band(0.115, 0.885, 0.019, 0.982, machinery(0xa09c99), 0.028, 0, 1.44)
    flap.band(0, 1, 0.55, 0.701, ceramic, 0.046)
    f.deck(1.941, 1.525, 3.683, 0.251, 0.158, 0.413, navy, iron)
    aerial(f, 1.95, 1.552, 3.726, 0.72)
    f.lathe(
      5.702,
      -0.831,
      [
        [3.625, 0.164],
        [3.671, 0.153],
      ],
      black,
      8,
    )
    f.pipe([4.61, -0.488, 1.716], [5.113, -0.66, 1.641], 0.087, copper)
  })
  if (!high) return
  for (const s of [-1, 1]) {
    f.place([2.79 * s, 1.06, 2.4], [0, 0, -0.44 * s], () => {
      const p = side(f, 0.145 * s, 1.117, 0.979, s * 1.013, 0.411)
      nameplate(p, '07', false, white)
      if (s === -1) {
        const q = new Skin(
          f,
          [
            [-0.147, 0.882, 1.47],
            [-0.147, 0.882, -0.038],
            [-0.147, 0.731, -0.057],
            [-0.147, 0.731, 1.47],
          ],
          [-1, 0, 0],
        )
        q.band(0, 1, 0, 1, orange)
      }
    })
    const label = top(f, s * 5.823, 0.283, 2.602, 0.828, 0.49)
    if (s === -1) nameplate(label, '07', true, white)
    else service(label)
    const gun = top(f, s * 3.991, 0.685, 0.537, 0.212, 0.48)
    gun.band(0.2, 0.9, 0, 1, shadow)
    gun.band(0.3, 0.75, 0, 0.4, orange, 0.012)
  }
  nameplate(top(f, -2.448, 1.513, 0.905, 0.98, 0.475), 'SF-07', true, white)
  hazard(top(f, 2.434, 1.514, 0.933, 0.719, 0.155), 6, white)
}

// Kestrel: long, separated wing blades and exposed boost rails. Its tiny
// fuselage tapers away between the engines instead of supporting a tail gun.
export function kestrel(f: Foundry, high: boolean) {
  f.mirror(() => {
    const teal = 0x118598
    // A second, negatively canted plane continues beyond the knife wing.
    f.place([5.915, -0.073, 4.516], [0, 0, -0.515], () => {
      f.plate(
        [
          [-0.815, -1.04],
          [0.01, -1.457],
          [2.675, 2.182],
          [3.042, 4.01],
          [1.027, 1.89],
        ],
        0,
        0.175,
        navy,
        black,
        0.09,
      )
      f.plate(
        [
          [-0.665, -0.81],
          [0.029, -1.27],
          [2.487, 2.106],
          [2.725, 3.531],
          [0.873, 1.541],
        ],
        0.09,
        0.109,
        ceramic,
        iron,
        0.043,
      )
      f.plate(
        [
          [0.422, 0.917],
          [0.317, 0.257],
          [2.493, 2.685],
          [2.748, 3.634],
        ],
        0.155,
        0.069,
        orange,
        rust,
        0.031,
      )
      f.plate(
        [
          [1.44, 0.93],
          [1.96, 1.575],
          [2.225, 2.281],
          [1.736, 1.833],
        ],
        0.143,
        0.042,
        teal,
        iron,
      )
      if (high) {
        f.pipe([0.284, 0.172, -0.418], [1.733, 0.184, 1.521], 0.057, black)
        f.pipe([1.727, 0.174, 1.511], [2.224, 0.151, 2.404], 0.054, ice)
        f.pipe([2.452, 0.163, 2.516], [2.832, 0.122, 3.67], 0.041, iron)
        f.pipe([2.809, 0.141, 3.552], [2.921, 0.109, 3.843], 0.06, red)
      }
    })
    f.plate(
      [
        [1.388, -3.371],
        [1.605, -4.269],
        [2.131, -5.311],
        [2.323, -4.488],
        [2.226, -3.413],
      ],
      0.359,
      0.153,
      navy,
      black,
      0.037,
    )
    f.plate(
      [
        [1.653, -4.306],
        [2.092, -5.143],
        [2.221, -4.793],
        [1.927, -4.179],
      ],
      0.442,
      0.068,
      orange,
      rust,
      0.041,
    )
    f.plate(
      [
        [3.102, 0.518],
        [3.544, -0.116],
        [4.039, 2.546],
        [4.046, 4.191],
        [3.284, 3.248],
      ],
      0.259,
      0.246,
      navy,
      black,
      0.027,
    )
    f.plate(
      [
        [3.341, 0.645],
        [3.629, 1.679],
        [3.874, 3.365],
        [3.448, 3.092],
      ],
      0.415,
      0.177,
      teal,
      navy,
    )
    // Stretch the dorsal strakes out, a direct continuation of the intakes.
    f.place([2.99, 1.07, 2.88], [0, 0, -0.61], () => {
      f.fin(
        [
          [0.161, 0.342],
          [1.48, 2.679],
          [1.817, 4.17],
          [0.001, 2.459],
        ],
        0,
        0.157,
        navy,
        iron,
      )
      f.fin(
        [
          [0.06, 1.325],
          [0.782, 2.45],
          [0.875, 2.899],
          [0.101, 2.266],
        ],
        0,
        0.222,
        teal,
        teal,
      )
      f.fin(
        [
          [1.243, 2.667],
          [1.603, 3.194],
          [1.656, 3.568],
          [1.057, 2.802],
        ],
        0,
        0.207,
        ice,
        navy,
      )
    })
    f.loft(
      [
        [-4.081, 2.431, 0.121, 0.38, 0.3],
        [-3.563, 2.427, 0.28, 1.057, 0.869],
        [-2.677, 2.416, 0.526, 1.217, 0.871],
      ],
      navy,
      iron,
      black,
      0.39,
      steel,
    )
    f.loft(
      [
        [-3.997, 2.433, 0.214, 0.474, 0.089],
        [-3.888, 2.433, 0.279, 0.687, 0.119],
      ],
      ice,
      ice,
    )
    if (!high) return
    const front = new Skin(
      f,
      [
        [1.82, 1.541, -1.156],
        [3.066, 1.541, -1.156],
        [3.116, 1.634, 0.715],
        [1.756, 1.634, 0.715],
      ],
      [0, 1, 0],
    )
    for (const s of [-1, 1]) {
      const a = 0.507 + s * 0.322
      front.band(a - 0.083, a + 0.083, 0.084, 0.872, iron)
      front.band(a - 0.067, a + 0.067, 0.11, 0.861, machinery(0xc9d1da), 0.008, 0, 1.38)
      for (let i = 0; i < 4; i++) {
        front.band(a - 0.087, a + 0.087, 0.19 + i * 0.167, 0.237 + i * 0.167, navy, 0.022)
        front.band(a - 0.043, a + 0.043, 0.2 + i * 0.167, 0.222 + i * 0.167, i === 0 ? amber : ice, 0.033)
      }
    }
    const dash = new Skin(
      f,
      [
        [2.758, 0.828, -3.158],
        [2.97, 1.532, -1.154],
        [3.437, 1.131, -1.154],
        [2.999, 0.691, -3.151],
      ],
      [1, 1, 0],
    )
    dash.band(0.239, 0.943, 0.071, 0.944, shadow, 0.027)
    dash.band(0.284, 0.917, 0.141, 0.836, machinery(0xd2bda2), 0.034, 0, 1.82)
    dash.band(0.312, 0.897, 0.657, 0.714, ice, 0.056)
    dash.band(0.77, 0.817, 0.083, 0.961, orange, 0.061)
    rail(f, 7.876, 0.234, 5.461, 3.757, 0.153)
    f.plate(
      [
        [7.315, 4.254],
        [7.831, 4.776],
        [7.835, 6.23],
        [7.66, 5.971],
      ],
      0.299,
      0.113,
      navy,
      iron,
    )
    // Vectored roll jets in the exposed wing roots.
    f.pipe([3.38, 0.709, -1.06], [3.509, 0.711, 1.626], 0.069, copper)
    f.pipe([3.414, 0.479, -0.72], [3.71, 0.522, 2.231], 0.083, steel)
    f.pipe([3.491, 0.651, -0.794], [3.617, 0.702, 0.979], 0.077, ice)
    f.pipe([3.518, 0.544, -0.75], [3.678, 0.659, 0.811], 0.054, iron)
    induction(f, 4.278, 0.186, 2.17, 0.484, 1.125, 4, copper)
    clasps(f, 3.592, 0.577, 1.87, 0.741)
    for (let i = 0; i < 3; i++) {
      const z = 2.284 + i * 0.31
      f.lathe(
        3.107,
        z,
        [
          [0.623, 0.13],
          [0.85, 0.114],
          [1, 0.153],
          [1.08, 0.109],
        ],
        [steel, iron, black, ice],
        8,
        true,
      )
    }
    f.deck(1.286, 1.111, 2.736, 0.318, 0.178, 1.983, navy, iron, 0.089)
    f.pipe([1.228, 0.559, 4.179], [1.165, 1.018, 3.427], 0.095, copper)
    f.pipe([1.397, 0.476, 4.134], [1.346, 1.132, 3.37], 0.079, steel)
    induction(f, 1.264, 1.22, 2.832, 0.295, 1.345, 6, ice)
    f.deck(2.425, 1.69, 3.53, 0.643, 0.18, 0.51, pearl, iron)
    hazard(top(f, 2.426, 1.783, 3.536, 0.561, 0.179), 6, orange)
    f.pipe([3.617, 0.078, -5.322], [3.692, 0.089, -4.071], 0.059, copper)
    f.pipe([3.615, 0.212, -5.322], [3.746, 0.234, -4.151], 0.046, iron)
    f.pipe([0.759, 0.281, -4.76], [1.185, 0.561, -3.499], 0.061, steel)
    f.pipe([1.267, 0.486, -4.17], [1.552, 0.737, -3.011], 0.043, navy)
    f.deck(1.465, 0.513, -3.593, 0.269, 0.138, 0.456, iron, black, 0)
    f.deck(1.465, 0.604, -3.593, 0.171, 0.049, 0.358, amber, iron, 0)
  })
  if (high) {
    const core = new Skin(
      f,
      [
        [0.174, -0.002, -7.648],
        [-0.174, -0.002, -7.648],
        [-0.357, 0.723, -3.982],
        [0.357, 0.723, -3.982],
      ],
      [0, 1, 0],
    )
    core.band(0.298, 0.701, 0.07, 0.892, navy)
    core.band(0.461, 0.539, 0.124, 0.742, orange, 0.012)
    core.band(0.324, 0.676, 0.717, 0.836, steel, 0.021)
    for (let i = 0; i < 3; i++) core.band(0.337, 0.663, 0.751 + i * 0.029, 0.762 + i * 0.029, shadow, 0.03)
    const id = new Skin(
      f,
      [
        [2.22, 1.573, -1.106],
        [2.668, 1.573, -1.106],
        [2.723, 1.66, 0.464],
        [2.16, 1.66, 0.464],
      ],
      [0, 1, 0],
    )
    stencil(id, '03', 0.958, 0.042, 0.551, 0.223, white, 0.037, 1.29)
    const marking = new Skin(
      f,
      [
        [-5.029, 0.239, 0.768],
        [-4.631, 0.239, 0.769],
        [-5.27, 0.239, 2.161],
        [-5.563, 0.239, 2.159],
      ],
      [0, 1, 0],
    )
    marking.band(0, 1, 0.242, 0.283, white)
    marking.band(0, 1, 0.412, 0.46, white)
    marking.band(0, 1, 0.58, 0.642, white)
    nameplate(top(f, -5.537, 0.24, 3.625, 0.777, 0.492), '03', true, white)
    nameplate(top(f, 5.537, 0.24, 3.625, 0.777, 0.492), '03', false, white)
    service(top(f, 0.038, 1.707, 1.878, 0.347, 0.46))
    f.pipe([0, 1.57, 1.59], [0, 1.694, 1.992], 0.09, iron)
    f.deck(0, 1.634, 1.885, 0.379, 0.147, 0.49, ceramic, iron)
    aerial(f, 0, 1.24, 2.186, 0.736)
  }
}

/** A plated saddle around the barrels and sight, in turret space. */
export function sight(f: Foundry, hot: number) {
  f.deck(0, 0.824, -0.281, 0.322, 0.245, 0.796, iron, black, 0.143)
  f.deck(0, 0.839, -0.694, 0.214, 0.112, 0.082, hot, navy, 0)
  f.deck(0, 0.985, -0.353, 0.239, 0.078, 0.477, ceramic, iron)
  f.mirror(() => {
    f.fin(
      [
        [0.386, -0.607],
        [0.724, -0.567],
        [0.956, 0.132],
        [0.772, 0.669],
        [0.383, 0.593],
      ],
      0.696,
      0.28,
      ceramic,
      iron,
    )
    f.fin(
      [
        [0.46, -0.36],
        [0.656, -0.31],
        [0.763, 0.364],
        [0.436, 0.383],
      ],
      0.752,
      0.23,
      navy,
      black,
    )
    f.pipe([0.867, 0.594, -0.231], [0.886, 0.622, 0.289], 0.038, copper)
    f.deck(0.438, 0.936, 0.304, 0.288, 0.155, 0.476, navy, iron)
    f.deck(0.441, 1.013, 0.255, 0.216, 0.097, 0.141, orange, rust, 0)
  })
  f.pipe([0.357, 0.889, 0.547], [0.443, 1.368, 0.656], 0.037, iron)
  f.pipe([0.431, 1.317, 0.635], [0.456, 1.421, 0.667], 0.047, amber)
}

export function osprey(f: Foundry, high: boolean) {
  // Squared-off keel radome, optical rangefinder and a high centerline gun.
  f.loft(
    [
      [-8.921, 0, 0.018, 0.867, 0.516],
      [-8.517, 0, 0.148, 1.274, 0.751],
      [-7.898, 0, 0.385, 1.318, 0.873],
    ],
    iron,
    black,
    navy,
    0.27,
    steel,
  )
  f.loft(
    [
      [-8.958, 0, 0.049, 0.617, 0.153],
      [-8.886, 0, 0.049, 0.748, 0.296],
    ],
    ice,
    ice,
  )
  f.pipe([0, 0.322, -8.521], [0, 0.387, -8.868], 0.095, copper)
  const nose = new Skin(
    f,
    [
      [0.89, 0.883, -7.793],
      [-0.89, 0.883, -7.793],
      [-1.054, 1.342, -6.957],
      [1.054, 1.342, -6.957],
    ],
    [0, 1, 0],
  )
  if (high) {
    nose.band(0.015, 0.985, 0.104, 0.26, iron, 0.015)
    nose.band(0.216, 0.784, 0.295, 0.37, navy, 0.017)
    stencil(nose, 'TB-12', 0.803, 0.197, 0.891, 0.391, navy, 0.022, 1.48)
    hazard(top(f, 0.0, 2.824, 2.149, 1.243, 0.158), 8)
  }
  f.mirror(() => {
    // Recessed cooler with an orange crash bar and single optical slit.
    f.loft(
      [
        [-5.563, 5.46, -0.955, 1.632, 0.228],
        [-5.357, 5.46, -0.931, 1.985, 0.326],
      ],
      steel,
      navy,
      iron,
      0.23,
      orange,
    )
    f.deck(5.46, -1.106, -5.489, 1.337, 0.158, 0.253, orange, rust, 0.08)
    f.deck(5.46, -0.918, -5.578, 0.792, 0.105, 0.095, amber, amber)
    for (let i = 0; i < 5; i++) {
      f.place([4.691 + i * 0.382, -0.421, -5.433], [0, -0.321, 0], () => {
        f.deck(0, 0, 0, 0.103, 0.503, 0.221, steel, iron, 0)
      })
    }
    for (let i = -1; i <= 1; i += 2) {
      f.loft(
        [
          [-5.554, 5.46 + 0.986 * i, -0.581, 0.162, 0.509],
          [-5.331, 5.46 + 1.049 * i, -0.592, 0.249, 0.856],
          [-5.028, 5.46 + 1.126 * i, -0.549, 0.284, 1.001],
        ],
        ceramic,
        orange,
        rust,
      )
      if (high) f.deck(5.46 + 0.982 * i, -0.581, -5.556, 0.101, 0.28, 0.032, white, navy, 0)
    }
    if (high) {
      // Telescoping release pistons and braided umbilicals.
      for (let i = 0; i < 2; i++) {
        const x = 4.69 + 1.43 * i
        for (const z of [-1.815, 0.806]) {
          f.pipe([x, -1.678, z], [x, -1.946, z], 0.216, steel)
          f.deck(x, -1.841, z, 0.914, 0.23, 0.254, iron, ceramic, 0)
          f.deck(x, -1.929, z, 0.327, 0.195, 0.182, orange, orange, 0)
          f.pipe([x + 0.376, -1.704, z], [x + 0.427, -1.992, z + 0.286], 0.071, copper)
        }
      }
      f.loft(
        [
          [-3.018, 6.928, -0.679, 0.285, 0.554],
          [-1.624, 7.137, -0.562, 0.481, 0.847],
          [1.864, 7.021, -0.622, 0.529, 0.972],
          [2.482, 6.892, -0.716, 0.317, 0.618],
        ],
        steel,
        iron,
        black,
      )
      for (let i = 0; i < 5; i++)
        f.deck(7.297, -0.558, -0.827 + i * 0.504, 0.128, 0.558, 0.26, ceramic, i === 0 ? orange : steel, 0)
      f.pipe([6.512, -1.189, 0.197], [6.534, -1.503, 4.468], 0.097, copper)
      f.pipe([6.748, -1.116, -2.341], [6.646, -1.23, 3.118], 0.083, steel)
    }
    f.loft(
      [
        [-4.952, 5.562, 0.194, 1.383, 0.33],
        [-4.125, 5.508, 0.44, 1.714, 0.348],
        [-2.881, 5.419, 0.419, 1.918, 0.296],
      ],
      ceramic,
      navy,
      iron,
      0.26,
      pearl,
    )
    f.deck(5.772, 0.624, -3.811, 0.782, 0.3, 1.118, iron, black)
    f.lathe(
      5.773,
      0.693,
      [
        [-4.755, 0.164],
        [-4.498, 0.187],
        [-4.041, 0.213],
      ],
      [navy, steel, iron],
      8,
    )
    f.lathe(
      5.773,
      0.693,
      [
        [-4.789, 0.105],
        [-4.731, 0.123],
      ],
      amber,
      8,
    )
    f.plate(
      [
        [5.613, -2.818],
        [6.398, -2.998],
        [7.41, -1.749],
        [7.476, 1.376],
        [6.144, 1.741],
      ],
      0.511,
      0.691,
      iron,
      navy,
      0.07,
    )
    f.plate(
      [
        [6.613, -2.431],
        [7.332, -1.614],
        [7.359, 0.467],
        [6.559, -0.115],
      ],
      0.893,
      0.284,
      pearl,
      steel,
      0.083,
    )
    // Rear chaff cassette, crossed trim vanes and service lights.
    f.loft(
      [
        [4.592, 5.454, -0.861, 2.619, 1.772],
        [5.412, 5.584, -0.76, 2.334, 1.623],
        [6.064, 5.737, -0.599, 2.048, 1.297],
      ],
      navy,
      iron,
      black,
      0.32,
      steel,
    )
    f.deck(6.77, 0.056, 5.746, 1.828, 0.423, 0.924, ceramic, iron, 0.102)
    f.place([9.44, 0.77, 3.05], [0, 0, -0.14], () => {
      f.fin(
        [
          [-2.423, 2.353],
          [-1.93, 0.776],
          [-0.379, -0.231],
          [0.287, 2.832],
          [-1.814, 3.21],
        ],
        0,
        0.719,
        navy,
        black,
      )
      f.fin(
        [
          [-2.247, 2.227],
          [-1.792, 0.953],
          [-1.233, 0.553],
          [-1.668, 3.058],
        ],
        0,
        0.762,
        orange,
        rust,
      )
      f.fin(
        [
          [1.911, 1.463],
          [2.472, 2.029],
          [2.228, 3.491],
          [1.921, 3.486],
        ],
        0,
        0.668,
        navy,
        iron,
      )
      if (high) {
        f.pipe([0, 3.188, 1.226], [0, 2.95, 3.267], 0.091, steel)
        f.pipe([0, 3.164, 1.974], [0, 3.036, 2.775], 0.104, ice)
      }
    })
    if (!high) return

    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const p = 5.737 + i * 0.483,
          q = -0.599 + j * 0.303
        f.lathe(
          p,
          q,
          [
            [6.061, 0.171],
            [6.213, 0.145],
            [6.228, 0.087],
          ],
          [steel, iron, i === 0 && j === 0 ? red : black],
          6,
        )
      }
    for (let i = 0; i < 5; i++) {
      f.deck(6.88, 1.077, 5.212 + i * 0.203, 1.754, 0.163, 0.194, iron, black, 0.058)
      f.deck(6.946, 1.167, 5.23 + i * 0.203, 1.339, 0.057, 0.129, i === 0 ? orange : steel, navy, 0)
    }
    // Armored shutters over the exposed conduits.
    const belt = new Skin(
      f,
      [
        [0.92, 2.519, -1.946],
        [1.966, 2.529, 0.291],
        [2.017, 2.159, 0.283],
        [1.492, 1.962, -2.218],
      ],
      [1, 1, 0],
    )
    belt.band(0.12, 0.94, 0.062, 0.941, navy)
    belt.band(0.16, 0.907, 0.102, 0.826, machinery(0xb99882), 0.015, 0, 1.237)
    const gear = new Skin(
      f,
      [
        [4.86, 2.323, 0.478],
        [5.042, 2.138, 4.305],
        [5.652, 1.43, 4.296],
        [5.615, 1.507, 0.423],
      ],
      [1, 1, 0],
    )
    gear.band(0.015, 0.971, 0.103, 0.907, navy, 0.023)
    gear.band(0.023, 0.955, 0.141, 0.872, machinery(0x9c9696), 0.041, 0, 1.949)
    for (let j = 0; j < 4; j++) {
      const u = 0.061 + j * 0.25
      gear.band(u, u + 0.119, 0.082, 0.942, steel, 0.072, 0.018)
      gear.band(u + 0.03, u + 0.093, 0.092, 0.942, ceramic, 0.087, 0.018)
      gear.band(u + 0.048, u + 0.075, 0.146, 0.406, navy, 0.101, 0.005)
    }
    f.pipe([2.845, 1.53, -3.149], [2.354, 2.12, -1.58], 0.152, steel)
    f.pipe([2.302, 1.532, -3.34], [2.22, 2.08, -1.34], 0.108, copper)
    f.deck(2.268, 1.892, -1.919, 0.64, 0.379, 0.36, iron, black, 0.043)
    f.deck(2.389, 2.11, -1.831, 0.23, 0.146, 0.459, orange, rust, 0.063)
    induction(f, 6.841, 1.066, -1.386, 0.396, 1.132, 6, copper)
    induction(f, 5.078, 0.728, -3.609, 0.396, 1.076, 6, amber)
    f.pipe([5.847, 0.778, -3.226], [5.881, 0.819, -1.903], 0.135, copper)
    f.pipe([6.288, 0.57, -3.58], [6.248, 0.52, -2.236], 0.094, steel)
    const stripe = new Skin(
      f,
      [
        [3.091, 2.306, -1.825],
        [4.659, 2.306, -1.825],
        [4.731, 2.35, -0.602],
        [3.1, 2.35, -0.602],
      ],
      [0, 1, 0],
    )
    stripe.band(0.106, 0.868, 0.296, 0.364, white, 0.002)
    stripe.band(0.172, 0.828, 0.159, 0.201, navy, 0.004)
    stripe.band(0.332, 0.661, 0.411, 0.776, shadow, 0.007)
    stripe.band(0.363, 0.651, 0.468, 0.772, ceramic, 0.012)
    stripe.band(0.407, 0.588, 0.48, 0.61, navy, 0.016)
    f.pipe([2.005, 1.04, 6.202], [1.398, 1.139, 7.785], 0.121, iron)
    f.pipe([2.752, 1.416, 5.446], [2.083, 1.069, 6.437], 0.124, copper)
    rail(f, 9.438, 0.803, -1.67, 3.979, 0.175, ice)
    f.deck(9.441, 0.851, -1.259, 0.53, 0.36, 0.714, navy, iron)
    aerial(f, 2.219, 1.835, 4.311, 1.619)
  })
  if (high) {
    for (const s of [-1, 1]) {
      f.place([9.44 * s, 0.77, 3.05], [0, 0, -0.14 * s], () => {
        const stencilSite = side(f, 0.351 * s, 1.277, 1.798, s * 2.059, 0.669)
        nameplate(stencilSite, '12', false, white)
        service(side(f, 0.385 * s, -1.121, 1.79, s * 1.184, 0.723), steel)
      })
      nameplate(top(f, 7.97 * s, 1.518, 3.51, 0.624, 0.822), '12', s < 0, white)
      const number = new Skin(
        f,
        [
          [3.054 * s, 2.087, 4.496],
          [4.879 * s, 2.087, 4.496],
          [4.728 * s, 2.109, 6.29],
          [3.284 * s, 2.109, 6.29],
        ],
        [0, 1, 0],
      )
      number.band(0.024, 0.985, 0.043, 0.799, navy)
      number.band(0.024, 0.985, 0.847, 0.986, orange)
      number.band(0.057, 0.951, 0.127, 0.746, machinery(0xb5b9c1), 0.017, 0, 1.37)
      number.band(0.361, 0.741, 0.097, 0.774, ceramic, 0.051)
      number.band(0.451, 0.643, 0.194, 0.682, navy, 0.06)
      number.band(0.493, 0.565, 0.272, 0.601, ice, 0.067)
    }
    const cover = new Skin(
      f,
      [
        [-1.427, 1.74, 6.786],
        [1.427, 1.74, 6.786],
        [0.964, 1.146, 8.308],
        [-0.964, 1.146, 8.308],
      ],
      [0, 1, 0],
    )
    cover.band(0.04, 0.96, 0.06, 0.931, iron)
    cover.band(0.082, 0.918, 0.133, 0.847, machinery(0x91725f), 0.017, 0, 2.163)
    cover.band(0.24, 0.76, 0.05, 0.919, ceramic, 0.04)
    stencil(cover, '12', 0.282, 0.718, 0.181, 0.755, navy, 0.055)
    const tail = new Skin(
      f,
      [
        [-0.875, 0.916, 8.413],
        [0.875, 0.916, 8.413],
        [0.875, 0.29, 8.413],
        [-0.875, 0.29, 8.413],
      ],
      [0, 0, 1],
    )
    tail.band(0, 1, 0, 1, navy)
    tail.band(0.031, 0.969, 0.134, 0.446, machinery(0x989ba2), 0.021, 0, 1.32)
    hazard(
      new Skin(
        f,
        [
          [-0.801, 0.57, 8.444],
          [0.801, 0.57, 8.444],
          [0.801, 0.356, 8.444],
          [-0.801, 0.356, 8.444],
        ],
        [0, 0, 1],
      ),
      8,
    )
  }
}

// Bastion: broadside maneuvering engines, flared armor skirts, all-round
// turret baskets and an illuminated fleet uplink between the nacelles.
export function bastion(f: Foundry, high: boolean) {
  // Bridge windscreen mullions terminate on a reinforced brow.
  f.loft(
    [
      [-12.553, 0, -0.41, 3.185, 0.998],
      [-11.502, 0, 0.091, 5.142, 1.732],
      [-10.609, 0, 0.131, 6.367, 2.003],
    ],
    navy,
    black,
    iron,
    0.273,
    ceramic,
  )
  f.loft(
    [
      [-12.579, 0, -0.286, 2.143, 0.292],
      [-12.489, 0, -0.251, 2.488, 0.514],
    ],
    steel,
    iron,
    navy,
  )
  f.loft(
    [
      [-12.605, 0, -0.269, 1.687, 0.136],
      [-12.552, 0, -0.239, 2.077, 0.193],
    ],
    mint,
    mint,
  )
  f.loft(
    [
      [-8.052, 0, 3.479, 5.76, 0.393],
      [-7.48, 0, 3.511, 5.954, 0.734],
      [-6.43, 0, 3.57, 6.14, 0.736],
    ],
    navy,
    black,
    steel,
    0.35,
    ceramic,
  )
  f.deck(0, 3.89, -7.179, 2.031, 0.247, 0.942, iron, navy)
  f.deck(0, 4.082, -7.294, 1.627, 0.147, 0.248, mint, iron, 0.042)
  // Around the repair projector the caged torus is always visible in chase.
  f.lathe(
    0,
    3.51,
    [
      [4.562, 1.276],
      [4.857, 1.143],
      [5.042, 0.851],
      [5.137, 0.567],
    ],
    plasma(0x08bcab),
    16,
    true,
  )
  f.lathe(
    0,
    3.51,
    [
      [5.094, 0.562],
      [5.147, 0.53],
      [5.306, 0.48],
    ],
    [navy, steel, mint],
    12,
    true,
  )
  for (let i = 0; i < 8; i++) {
    f.place([0, 4.68, 3.51], [0, (i + 0.5) * Math.PI * 0.25, 0], () => {
      f.pipe([-0.617, 0, 1.508], [0.617, 0, 1.508], 0.094, iron)
      f.pipe([-0.56, 0.12, 1.483], [0.56, 0.12, 1.483], 0.058, mint)
      if (high) {
        f.pipe([0, -0.267, 1.301], [0, 0.149, 1.541], 0.126, steel)
        f.deck(0, 0.191, 1.553, 0.263, 0.128, 0.331, orange, navy, 0)
        f.pipe([0.596, -0.108, 1.552], [0.818, 0.275, 1.944], 0.104, iron)
        f.pipe([0.613, -0.105, 1.143], [0.679, 0.307, 1.48], 0.075, steel)
        f.deck(0, -0.559, 1.953, 0.987, 0.141, 0.311, iron, black, 0.08)
      }
    })
  }
  f.mirror(() => {
    f.pipe([0.514, 1.866, -10.823], [0.612, 3.271, -9.119], 0.106, iron)
    f.pipe([0.612, 3.271, -9.119], [0.689, 3.384, -7.836], 0.094, navy)
    f.pipe([2.421, 1.784, -10.771], [2.701, 3.083, -9.139], 0.145, navy)
    f.pipe([2.681, 3.083, -9.147], [2.768, 3.262, -7.726], 0.168, iron)
    // Stand-off armor protects each exposed strafe jet.
    f.loft(
      [
        [-5.263, 10.404, -0.663, 1.547, 1.974],
        [-3.973, 10.613, -0.466, 2.226, 3.147],
        [0.615, 10.796, -0.267, 2.873, 3.392],
        [4.735, 11.278, -0.49, 3.226, 2.493],
      ],
      iron,
      navy,
      black,
      0.266,
      steel,
    )
    f.loft(
      [
        [-5.061, 10.521, 0.025, 1.54, 0.784],
        [-3.179, 10.736, 0.66, 2.163, 1.239],
        [-1.05, 10.884, 0.848, 2.181, 1.047],
      ],
      ceramic,
      iron,
      navy,
      0.234,
      pearl,
    )
    f.place([11.442, -0.443, -3.014], [0, Math.PI / 2, 0], () => {
      f.lathe(
        0,
        0,
        [
          [-0.229, 1.225],
          [0.311, 1.191],
          [0.622, 0.998],
          [0.688, 0.914],
        ],
        [steel, iron, ceramic, black],
        10,
      )
      f.lathe(
        0,
        0,
        [
          [0.698, 0.769],
          [0.727, 0.732],
          [0.771, 0.438],
        ],
        [mint, navy, ice],
        10,
      )
      if (high) {
        for (let i = 0; i < 5; i++) {
          f.place([0, 0, 0.01], [0, 0, i * Math.PI * 0.4], () => {
            f.deck(0, 1.004, 0.39, 0.471, 0.344, 0.783, pearl, navy, 0.161)
            f.deck(0, 1.203, 0.39, 0.331, 0.078, 0.432, orange, rust, 0.074)
            f.pipe([0, 0.43, 0.814], [0, 0.946, 0.803], 0.085, navy)
          })
        }
      }
    })
    f.loft(
      [
        [-9.452, 7.65, 0.367, 2.175, 0.998],
        [-8.157, 7.481, 1.177, 2.996, 1.93],
        [-6.04, 7.346, 1.846, 3.647, 1.152],
      ],
      ceramic,
      navy,
      iron,
      0.289,
      pearl,
    )
    f.loft(
      [
        [-9.533, 7.63, 0.375, 1.373, 0.29],
        [-9.417, 7.612, 0.395, 1.491, 0.474],
      ],
      black,
      black,
    )
    f.deck(7.659, 0.369, -9.563, 0.993, 0.11, 0.08, amber, black, 0)
    // Outer stance is wide even at medium detail.
    f.plate(
      [
        [12.582, -0.616],
        [14.517, 0.864],
        [15.693, 3.345],
        [15.672, 6.335],
        [14.562, 7.519],
        [12.012, 5.845],
      ],
      -0.127,
      2.521,
      navy,
      black,
      0.084,
    )
    f.plate(
      [
        [12.931, 0.049],
        [14.246, 1.026],
        [15.534, 3.23],
        [15.503, 6.353],
        [14.17, 5.797],
      ],
      0.867,
      0.827,
      ceramic,
      iron,
      0.062,
    )
    f.plate(
      [
        [13.428, 0.589],
        [14.156, 1.051],
        [15.574, 3.48],
        [15.529, 4.11],
      ],
      1.278,
      0.185,
      orange,
      rust,
      0.021,
    )
    f.place([13.56, 0.64, 5.97], [0, 0, -0.29], () => {
      f.fin(
        [
          [0.944, 1.084],
          [0.898, -0.982],
          [1.724, -1.363],
          [1.63, 1.126],
        ],
        0,
        1.118,
        iron,
        navy,
      )
      f.fin(
        [
          [-1.731, 0.404],
          [-0.376, -0.746],
          [0.008, 2.404],
          [-1.832, 2.173],
        ],
        0,
        1.051,
        ceramic,
        navy,
      )
      if (high) {
        f.pipe([0.02, 4.87, 0.864], [0.02, 4.571, 3.428], 0.142, navy)
        f.pipe([0.02, 4.817, 1.337], [0.02, 4.76, 1.919], 0.158, mint)
        f.pipe([0.031, 3.129, -2.054], [0.03, 1.576, -1.74], 0.104, steel)
      }
    })
    if (!high) return

    induction(f, 11.472, 2.699, 2.112, 1.16, 2.125, 6, mint)
    induction(f, 10.652, 1.421, -2.328, 0.831, 1.397, 4, steel)
    f.loft(
      [
        [-6.688, 4.142, 0.852, 1.124, 1.562],
        [-3.621, 4.297, 1.746, 1.179, 1.522],
        [1.317, 4.318, 1.633, 1.033, 1.726],
      ],
      iron,
      black,
      navy,
      0.297,
      steel,
    )
    f.lathe(
      4.211,
      0.976,
      [
        [-7.12, 0.412],
        [-6.612, 0.587],
        [-6.311, 0.714],
      ],
      [iron, navy, black],
      8,
    )
    f.lathe(
      4.211,
      0.976,
      [
        [-7.217, 0.256],
        [-7.196, 0.302],
      ],
      ice,
      8,
    )
    // Reinforcing spars to keep the forward guns visually anchored.
    f.pipe([4.34, -0.448, -12.581], [4.173, 0.218, -8.115], 0.147, copper)
    f.pipe([4.234, -0.437, -12.636], [4.263, -0.241, -8.961], 0.21, iron)
    f.pipe([4.777, -1.5, -12.389], [4.822, -1.691, -8.746], 0.13, steel)
    for (let j = 0; j < 3; j++) {
      const z = -12.75 + j * 1.072
      f.lathe(
        4.47,
        -0.866,
        [
          [z, 0.531],
          [z + 0.142, 0.629],
          [z + 0.263, 0.592],
        ],
        [iron, steel, navy],
        10,
      )
      f.lathe(
        4.47,
        -1.69,
        [
          [z + 0.363, 0.36],
          [z + 0.474, 0.415],
        ],
        [steel, navy],
        8,
      )
      f.pipe([5.233, 1.043, -7.831 + j * 0.776], [4.927, 0.08, -7.645 + j * 0.776], 0.127, steel)
    }
    const nose = new Skin(
      f,
      [
        [6.953, 0.902, -9.401],
        [8.381, 0.902, -9.401],
        [8.536, 2.166, -8.114],
        [6.459, 2.166, -8.114],
      ],
      [0, 1, 0],
    )
    nose.band(0.081, 0.919, 0.091, 0.824, navy)
    nose.band(0.109, 0.891, 0.124, 0.781, machinery(0xaaa497), 0.017, 0, 2.091)
    nose.band(0.185, 0.815, 0.323, 0.497, pearl, 0.043)
    nose.band(0.227, 0.773, 0.354, 0.44, orange, 0.062)
    const engine = new Skin(
      f,
      [
        [5.767, 3.025, 0.409],
        [5.815, 2.989, 5.944],
        [4.762, 1.607, 5.903],
        [4.524, 1.688, 0.367],
      ],
      [-1, 1, 0],
    )
    engine.band(0.02, 0.974, 0.053, 0.849, machinery(0xaa8978), 0.042, 0, 2.79)
    for (let j = 0; j < 6; j++) {
      const u = 0.033 + j * 0.16
      engine.band(u, u + 0.093, 0, 0.905, ceramic, 0.115)
      engine.band(u + 0.014, u + 0.071, 0.146, 0.767, iron, 0.128)
      engine.band(u + 0.015, u + 0.066, 0.204, 0.39, amber, 0.157)
    }
    f.pipe([4.172, 3.017, 0.844], [4.382, 2.776, 7.383], 0.106, copper)
    f.pipe([4.406, 2.954, 0.107], [4.586, 2.764, 6.713], 0.166, steel)
    f.deck(4.402, 2.708, 7.614, 1.462, 0.471, 1.309, navy, black)
    service(top(f, 4.382, 2.957, 7.628, 1.159, 1.064))
    clasps(f, 5.498, 2.71, 5.064, 1.613)
    f.pipe([3.292, 2.144, 7.441], [1.971, 1.627, 11.068], 0.22, iron)
    f.pipe([3.437, 1.993, 7.413], [2.266, 1.552, 11.049], 0.157, copper)
    f.deck(3.551, 2.636, 7.862, 0.553, 0.472, 1.923, iron, black)
    aerial(f, 3.517, 2.718, 7.532, 2.529)
    aerial(f, 3.636, 2.588, 8.573, 1.428)
    f.deck(4.31, 0.63, 9.532, 1.778, 2.256, 2.193, navy, black)
    for (let j = 0; j < 3; j++) {
      f.deck(4.261, 0.034 + j * 0.61, 10.712, 1.353, 0.486, 0.357, steel, navy)
      f.deck(4.261, 0.034 + j * 0.61, 10.951, 1.136, 0.349, 0.188, black, iron)
      f.deck(4.266, 0.034 + j * 0.61, 11.078, 0.905, 0.149, 0.143, j === 2 ? mint : amber, navy)
    }
    f.deck(9.928, 1.161, 6.943, 1.027, 2.147, 2.689, iron, black)
    induction(f, 9.966, 2.237, 6.94, 0.851, 1.989, 6, copper)
    rail(f, 14.832, 1.153, 3.467, 6.284, 0.232, ice)
    hazard(top(f, 7.553, 2.871, -4.019, 2.138, 0.471), 8, orange)
  })

  if (!high) return
  const snoot = new Skin(
    f,
    [
      [-1.064, 0.159, -12.543],
      [1.064, 0.159, -12.543],
      [1.601, 0.986, -11.484],
      [-1.601, 0.986, -11.484],
    ],
    [0, 1, 0],
  )
  nameplate(snoot, 'AG-91', true, white)
  const spine = new Skin(
    f,
    [
      [-1.278, 2.868, 7.062],
      [1.278, 2.868, 7.062],
      [1.289, 1.994, 10.995],
      [-1.289, 1.994, 10.995],
    ],
    [0, 1, 0],
  )
  spine.band(0.015, 0.985, 0.017, 0.927, navy)
  spine.band(0.045, 0.955, 0.041, 0.96, machinery(0x999793), 0.024, 0, 2.514)
  spine.band(0.18, 0.82, 0.106, 0.819, pearl, 0.057)
  spine.band(0.12, 0.88, 0.202, 0.296, orange, 0.066)
  stencil(spine, '91', 0.218, 0.782, 0.452, 0.769, navy, 0.071, 1.43)
  for (const s of [-1, 1]) {
    f.place([13.56 * s, 0.64, 5.97], [0, 0, -0.29 * s], () => {
      nameplate(side(f, 0.491 * s, 2.443, 1.141, s * 3.377, 1.144), 'AG-91', false, white)
      service(side(f, 0.563 * s, 1.226, 0.149, s * 1.123, 0.58))
    })
    const stripe = new Skin(
      f,
      [
        [6.184 * s, 2.619, -5.376],
        [8.679 * s, 2.619, -5.376],
        [8.673 * s, 2.819, -3.49],
        [6.187 * s, 2.819, -3.49],
      ],
      [0, 1, 0],
    )
    if (s < 0) stencil(stripe, '91', 0.24, 0.762, 0.597, 0.113, white, 0.037, 1.48)
    else
      service(
        new Skin(
          f,
          [
            [6.841, 2.664, -5.242],
            [8.023, 2.664, -5.242],
            [8.023, 2.759, -4.485],
            [6.841, 2.759, -4.485],
          ],
          [0, 1, 0],
        ),
      )
  }
}
