import { Foundry, lit, metal, type Point } from './foundry'

const seam = metal(0x09111b),
  blue = metal(0x21394c),
  armor = metal(0x394f60),
  edge = metal(0x88a3b2),
  silver = metal(0xbecad6),
  gasket = metal(0x101b27)
const amber = lit(0xff9b52),
  mint = lit(0x72fff6),
  strip = lit(0x76bfff)

/** The pressure hatch is the outer half of a gimbal. The inboard gun
 * jackets slide in a fixed cradle. Tag moving metal in the spare high
 * bits of the paint channel so both guns and the ring use one draw. */
export function buildEmplacement(rotary: boolean) {
  const f = new Foundry(0.29)
  const accent = rotary ? amber : mint
  f.mirror(() => {
    const x = rotary ? 0.676 : 0.637,
      y = -0.906
    // Rotary fire comes from a three-tube breech on each side.
    if (rotary) {
      for (let j = 0; j < 3; j++) {
        const a = (j * Math.PI * 2) / 3
        f.lathe(
          x + Math.sin(a) * 0.102,
          y + Math.cos(a) * 0.109,
          [
            [-2.715, 0.064],
            [-2.618, 0.067],
            [-2.581, 0.064],
            [-2.568, 0.05],
            [-1.206, 0.052],
          ],
          [blue, edge, seam, armor],
          8,
        )
      }
      for (let i = 0; i < 3; i++) {
        const z = -2.46 + i * 0.405
        f.lathe(
          x,
          y,
          [
            [z, 0.175],
            [z + 0.044, 0.186],
            [z + 0.107, 0.185],
            [z + 0.14, 0.161],
          ],
          [edge, blue, gasket],
          10,
        )
        f.lathe(
          x,
          y,
          [
            [z + 0.074, 0.187],
            [z + 0.086, 0.187],
          ],
          i ? edge : accent,
          10,
        )
      }
    } else {
      f.lathe(
        x,
        y,
        [
          [-3.04, 0.114],
          [-3.024, 0.133],
          [-2.84, 0.133],
          [-2.81, 0.149],
          [-2.771, 0.148],
          [-2.74, 0.12],
          [-2.377, 0.12],
          [-2.356, 0.151],
          [-1.58, 0.15],
          [-1.42, 0.18],
        ],
        [silver, armor, edge, blue, gasket, blue, edge, gasket, seam],
        12,
      )
      for (let j = 0; j < 7; j++) {
        const z = -2.73 + j * 0.055
        f.lathe(
          x,
          y,
          [
            [z, 0.125],
            [z + 0.014, 0.138],
            [z + 0.029, 0.136],
            [z + 0.034, 0.124],
          ],
          [blue, j === 1 ? accent : edge, gasket],
          12,
        )
      }
      for (let k = 0; k < 5; k++) {
        const a = (k - 2) * 0.81
        f.place([x, y, 0], [0, 0, a], () => {
          f.deck(0, 0.149, -2.028, 0.096, 0.063, 0.637, armor, blue, 0.19)
          f.deck(0, 0.184, -2.069, 0.035, 0.015, 0.501, gasket)
          f.deck(0, 0.194, -2.091, 0.013, 0.012, 0.399, accent)
        })
      }
    }
    f.lathe(
      x,
      y,
      [
        [-1.674, 0.186],
        [-1.644, 0.216],
        [-1.59, 0.214],
        [-1.57, 0.201],
        [-1.266, 0.199],
        [-1.237, 0.22],
        [-0.768, 0.22],
      ],
      [edge, blue, seam, armor, edge, blue],
      12,
    )
    for (let j = 0; j < 5; j++) {
      f.deck(x, y + 0.203, -1.514 + j * 0.046, 0.109, 0.019, 0.029, j === 1 ? accent : seam)
    }
  })
  const piston = f.vertices
  f.mirror(() => {
    const x = rotary ? 0.676 : 0.637
    // Hydraulic lock, glow strips and folded armor around the breech.
    f.deck(x, -0.89, -1.042, 0.6, 0.45, 0.43, blue, seam)
    f.deck(x, -0.681, -1.047, 0.562, 0.083, 0.32, armor, gasket)
    f.deck(x, -0.637, -1.034, 0.362, 0.021, 0.209, seam, gasket)
    for (let i = 0; i < 7; i++)
      f.deck(x - 0.137 + i * 0.046, -0.625, -1.038, 0.028, 0.011, 0.137, i === 1 ? accent : armor)
    f.pipe([x - 0.23, -0.91, -1.478], [x - 0.23, -0.9, -0.83], 0.059, edge)
    f.pipe([x - 0.23, -0.91, -1.337], [x - 0.23, -0.9, -0.83], 0.077, blue)
    for (let j = 0; j < 7; j++) {
      const a0 = (j - 3.5) * 0.35,
        a1 = a0 + 0.347
      const at = (a: number, r: number, z: number): Point => [
        (0.955 + r) * Math.cos(a) * z,
        (1.26 + r) * Math.sin(a) * z,
        -z,
      ]
      const band = (lo: number, hi: number, z0: number, z1: number, tone: number) => {
        f.face([at(a0, lo, z0), at(a0, hi, z1), at(a1, hi, z1), at(a1, lo, z0)], tone, [0, 0, 1])
      }
      band(0, 0.009, 1.09, 1.08, edge)
      band(0.009, 0.091, 1.08, 1.08, blue)
      band(0.091, 0.32, 1.08, 1.18, seam)
      band(0.021, 0.071, 1.07, 1.07, seam)
      band(0.045, 0.05, 1.061, 1.061, j % 2 ? accent : strip)
      f.pipe(at(a0, 0.004, 1.063), at(a0, 0.106, 1.063), 0.026, armor)
      const [ax, ay, az] = at(a0, 0.018, 1.051)
      f.lathe(
        ax,
        ay,
        [
          [az - 0.012, 0.018],
          [az + 0.023, 0.017],
          [az + 0.025, 0.009],
        ],
        [edge, seam],
        6,
      )
    }
    f.deck(0.294, -1.107, -1.051, 0.571, 0.222, 0.155, gasket, seam)
    f.deck(0.294, -0.985, -1.051, 0.52, 0.032, 0.155, armor, blue)
    f.deck(0.294, -0.982, -1.037, 0.461, 0.05, 0.032, strip)
  })
  const geo = f.compile()
  const paint = geo.getAttribute('paint').array
  for (let i = 0; i < piston; i++) paint[i * 4 + 3] += 8
  return geo
}
