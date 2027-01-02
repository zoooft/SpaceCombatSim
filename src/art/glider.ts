import { type Foundry, lit, metal } from './foundry'

/** The same ordnance sits beneath the Osprey and falls away on release. */
export function glider(f: Foundry, folded = false) {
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
  if (folded) {
    // Hinged wings lay along the bomb body until the drop. Leave a gap
    // between neighboring fins in the two-channel cassette.
    f.mirror(() => {
      f.plate(
        [
          [0.43, -1.15],
          [0.604, -0.898],
          [0.622, 1.26],
          [0.491, 1.12],
          [0.39, 0.7],
        ],
        0,
        0.236,
        dark,
        edge,
      )
      f.plate(
        [
          [0.536, -0.74],
          [0.648, -0.587],
          [0.652, 0.748],
          [0.557, 0.659],
        ],
        0,
        0.152,
        edge,
        white,
      )
      f.fin(
        [
          [-0.636, 1.55],
          [-0.421, 0.692],
          [0.29, 0.61],
          [0.56, 1.683],
        ],
        0.304,
        0.116,
        edge,
        dark,
      )
    })
    f.lathe(
      0,
      0,
      [
        [-0.86, 0.597],
        [-0.774, 0.597],
      ],
      dark,
      8,
    )
    f.lathe(
      0,
      0,
      [
        [0.387, 0.604],
        [0.564, 0.605],
      ],
      amber,
      8,
    )
    return
  }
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
}
