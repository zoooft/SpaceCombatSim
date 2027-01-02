import { BufferAttribute, type BufferGeometry } from 'three'
import { Foundry, glass, lit, metal, trim, windowLight, machinery, plasma } from './foundry'
import type { Capital, System } from '../game/capital'
import { hullPlans } from '../game/hullPlans'
import { Skin, bay } from './skin'
import { pairedDrive, gunMechanism, gunCrown } from './hardware'
import { atlas } from './atlas'
import { citadel } from './citadel'
import { warship } from './warships'
import { random, type Side } from '../game/data'

const dark = metal(0x171e2a),
  pit = trim(0x070b13),
  rim = metal(0x697386),
  bone = 0xafb8c2
const safety = 0xff7b24,
  lamp = lit(0xffb97b),
  aqua = lit(0x42ebff)
const base = 0x384557
const chrome = 0x758599
const sunlit = 0xd9e3ec

/** Flight structures are built around the same sections used for collision.
 * The two longitudinal halves separate during the terminal hull breach. */
function forge(cap: Capital, low = false) {
  if (cap.station) return citadel(cap, low)
  const plans = hullPlans[cap.kind]
  if (plans) return warship(cap, plans, low)
  return atlas(cap, low)
}

export type Part = System | 'wreck' | 'armor' | 'pairedDrive'

/** A pair of interleaved barrels rotates about two coaxial trunnions.
 * Tag just their vertices, so the pedestal yaws with the mount while only
 * the guns elevate. The same tags work at both detail levels. */
function moduleGeometry(f: Foundry, ranges: number[], low: boolean, heavy: boolean) {
  const geo = f.compile()
  const pivot = new Float32Array(f.vertices * 3)
  for (let j = 0; j < ranges.length; j += 2) {
    for (let i = ranges[j]; i < ranges[j + 1]; i++) {
      pivot[i * 3] = low ? 0.26 : 0.23
      pivot[i * 3 + 1] = low ? -0.22 : -0.28
      pivot[i * 3 + 2] = heavy ? 0.18 : 0.28
    }
  }
  geo.setAttribute('pivot', new BufferAttribute(pivot, 3))
  return geo
}

/** All module sockets take an interchangeable unit-radius insert. Small
 * beveled surfaces keep the same texel density as the larger hulls. */
function insert(type: Part, team: Side) {
  const f = new Foundry(1.85)
  const barrels: number[] = []
  const main = team ? 0x94949f : sunlit
  const bars = team ? 0xc12c34 : safety
  const energy = team ? lit(0xff3828) : aqua
  const ion = team ? lit(0xff6377) : lit(0x99f6ff)
  const glow = team ? lit(0xff9c82) : lit(0xe0fbff)
  const bank = team ? windowLight(0xffb394) : windowLight(0xacf9ff)
  const power = plasma(team ? 0xff220e : 0x038cff)
  const grating = machinery(0x565e6c)
  const coreLight = plasma(0xff6016)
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
      12,
      true,
    )
    // Recessed power feed and repeated reference marks down the collar.
    for (let i = 0; i < 12; i++) {
      f.place([0, 0, 0], [0, (Math.PI * i) / 6, 0], () => {
        bay(f, 0, -0.359, -r * 0.969, r * 0.395, 0.088, grating, 0.65)
        if (i % 3 === 0) {
          f.deck(0, -0.357, -r * 0.994, 0.265, 0.183, 0.112, base, dark, 0)
          f.deck(0, -0.326, -r * 1.051, 0.165, 0.052, 0.014, bars, bars, 0)
        } else {
          bay(f, 0, -0.356, -r * 0.975, 0.226, 0.023, i % 2 ? bank : energy, 0.31)
        }
      })
    }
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
        [power, power, power, glow],
        16,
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
          // Pointed emitter blades with sloped heatsinks flanking the field.
          f.pipe([0.632, 0.335, 0.145], [0.722, 0.72, 0.074], 0.041, dark, 5)
          f.pipe([0.606, 0.33, -0.136], [0.706, 0.72, -0.066], 0.032, rim, 5)
          f.deck(0.749, 0.729, 0, 0.266, 0.112, 0.21, base, dark, 0.091)
          f.deck(0.756, 0.783, 0, 0.148, 0.028, 0.17, ion, ion, 0)
          for (let i = 0; i < 4; i++) {
            f.deck(0.875, 0.089 + i * 0.093, 0.015, 0.081, 0.042, 0.219, i === 2 ? bars : chrome, base, 0)
          }
          f.pipe([0.586, 0.464, 0.06], [0.513, 0.464, -0.01], 0.063, ion, 5)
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
      gunCrown(f, heavy, team)
      f.mirror(() => {
        const x = heavy ? 0.4 : 0.45
        barrels.push(f.vertices)
        f.place([x, 0.23, -0.28], [heavy ? 0.18 : 0.28, 0, 0], () => {
          gunMechanism(f, heavy, team)
          if (heavy) return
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
        })
        barrels.push(f.vertices)
        f.deck(0.67, 0.255, 0.21, 0.23, 0.64, 0.69, bars, base, 0.08)
        f.deck(0.677, 0.582, 0.27, 0.145, 0.04, 0.42, main, main, 0)
        f.deck(0.72, 0.29, -0.16, 0.07, 0.14, 0.069, energy, energy, 0)
        f.lathe(
          0.283,
          0.11,
          [
            [0.64, 0.163],
            [0.767, 0.173],
            [0.822, 0.153],
            [0.87, 0.107],
            [0.87, 0.061],
          ],
          [base, chrome, rim, dark, energy],
          8,
        )
        f.deck(0.396, 0.525, 0.367, 0.18, 0.102, 0.551, base, dark, 0.105)
        f.deck(0.399, 0.582, 0.352, 0.13, 0.043, 0.214, rim, base, 0.08)
        const plate = new Skin(
          f,
          [
            [0.79, 0.469, 0.51],
            [0.79, 0.469, -0.097],
            [0.79, 0.014, -0.097],
            [0.79, 0.014, 0.51],
          ],
          [1, 0, 0],
        )
        plate.band(0, 1, 0, 1, grating, 0, 0, 0.65)
        plate.band(0.17, 0.79, 0.391, 0.597, heavy ? lamp : energy, 0.015)
        for (let i = 0; i < 4; i++) f.deck(0.804, 0.253, 0.386 - i * 0.127, 0.045, 0.539, 0.051, main, rim, 0)
        f.pipe([0.643, 0.512, 0.422], [0.51, 0.61, 0.59], 0.04, bars)
        f.pipe([0.48, 0.529, 0.58], [0.42, 0.21, 0.763], 0.036, base)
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
      f.deck(0, 0.654, 0.076, 0.771, 0.178, 0.518, rim, dark, 0.053)
      f.deck(0, 0.761, 0.107, 0.514, 0.117, 0.319, main, base, 0.099)
      bay(f, 0, 0.632, -0.187, 0.69, 0.081, bank, 0.43)
      bay(f, 0, 0.654, 0.347, 0.636, 0.086, bank, 0.43, true)
      bay(f, 0, 0.222, -0.708, 0.925, 0.15, grating, 0.53)
      bay(f, 0, 0.258, -0.713, 0.778, 0.046, bank, 0.339)
      f.deck(0, 0.36, -0.684, 0.979, 0.053, 0.122, base, dark, 0.16)
      for (let i = -3; i <= 3; i++) {
        f.deck(i * 0.124, 0.371, -0.735, 0.053, 0.049, 0.055, i % 2 === 0 ? energy : chrome, dark, 0)
      }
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
    case 'pairedDrive':
      pairedDrive(f, team, false)
      break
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
              for (let j = 0; j < 12; j++)
                f.place([0, 0, 0], [0, 0, (Math.PI * j) / 6], () => {
                  f.pipe([0.988, 0, 0.172], [0.886, 0, 0.59], 0.063, j % 3 ? rim : bars, 5)
                  f.deck(0.827, 0, 0.641, 0.124, 0.152, 0.075, j % 2 ? base : ion, dark, 0)
                })
              f.lathe(
                0,
                0,
                [
                  [0.34, 0.55],
                  [0.52, 0.47],
                  [0.57, 0.26],
                ],
                [energy, power, glow],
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
        [energy, coreLight, coreLight, coreLight, lit(0xffefd8)],
        16,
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
          const facet = new Skin(
            f,
            [
              [0.91, 0.108, -0.223],
              [0.91, 0.108, 0.223],
              [0.61, 0.665, 0.119],
              [0.61, 0.665, -0.119],
            ],
            [1, 1, 0],
          )
          facet.band(0.074, 0.926, 0.058, 0.966, grating, 0, 0, 0.449)
          facet.panel(0.136, 0.529, 0.045, 0.866, i % 2 ? rim : main, 0.042, base)
          facet.band(0.613, 0.849, 0.201, 0.766, i % 2 ? bars : base, 0.017)
          facet.band(0.646, 0.804, 0.29, 0.384, i % 2 ? lamp : rim, 0.029)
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
          const a = 0.74 + rng() * 0.23
          f.place([a, -0.06, 0], [rng() * 0.4, rng() * 0.33, rng() * 0.7 - 0.21], () => {
            f.fin(
              [
                [-0.235, -0.172],
                [0.16, -0.17],
                [0.25 * rng(), 0.038],
                [0.404 * rng(), 0.083],
                [0.063, 0.21],
                [-0.219, 0.167],
              ],
              0,
              0.113,
              burnt,
              char,
            )
            f.pipe([-0.061, 0.01, -0.14], [0.049, 0.18, 0.05], 0.023, i % 3 ? burnt : lamp, 4)
          })
        })
      }
      break
    }
  }
  return moduleGeometry(f, barrels, false, type === 'battery')
}

// Distant modules retain the glowing sockets, moving twin barrels, colors
// and silhouette of each target without drawing its recessed fittings.
function distantInsert(type: Part, team: Side) {
  const f = new Foundry(1.8)
  const barrels: number[] = []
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
        barrels.push(f.vertices)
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
          if (heavy) {
            f.loft(
              [
                [-1.25, 0, 0, 0.368, 0.34],
                [0, 0, 0, 0.423, 0.507],
              ],
              main,
              base,
              dark,
              0.31,
              bars,
            )
            f.pipe([0, 0.22, -1.09], [0, 0.22, 0], 0.085, base, 4)
          }
        })
        barrels.push(f.vertices)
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
    case 'pairedDrive':
      pairedDrive(f, team, true)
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
  return moduleGeometry(f, barrels, true, type === 'battery')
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
