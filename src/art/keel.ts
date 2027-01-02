import { type Foundry, lit, metal, trim } from './foundry'
import type { ShipClass } from '../game/data'
import { Skin } from './skin'
import { stencil } from './stencil'

const carbon = metal(0x101829),
  lining = metal(0x395069),
  dark = 0x313d53,
  slate = 0x67778e
const edge = metal(0xa3b1ba),
  white = 0xe1e6e2,
  orange = 0xff691b,
  umber = 0xb13610,
  copper = metal(0xdb813c)
const ice = lit(0x66ecff),
  amber = lit(0xff801b),
  yellow = trim(0xffb127)

// Bevels face out from the keel. Draw all the details on the positive
// surface and reflect once to build the entire lower assembly.
export function keel(f: Foundry, kind: ShipClass) {
  if (kind === 'interceptor') return
  f.place(
    [0, 0, 0],
    [0, 0, 0],
    () => {
      if (kind === 'bomber') dispenser(f)
      else if (kind === 'strike') wingRoots(f)
      else ventralArmor(f)
    },
    [1, -1, 1],
  )
}

function stripes(f: Foundry, x: number, y: number, z: number, count: number) {
  f.deck(x, y, z, 0.208, 0.054, 0.35 * count, carbon, lining, 0)
  for (let i = 0; i < count; i++) {
    const a = z - count * 0.175 + 0.35 * i
    f.plate(
      [
        [x - 0.101, a + 0.025],
        [x + 0.101, a + 0.151],
        [x + 0.101, a + 0.312],
        [x - 0.101, a + 0.186],
      ],
      y + 0.038,
      0.025,
      yellow,
      umber,
    )
  }
}
function cover(f: Foundry, x: number, y: number, z: number, w: number, d: number, count: number) {
  f.deck(x, y, z, w, 0.16, d, lining, carbon, 0.061)
  f.deck(x, y + 0.085, z, w * 0.87, 0.04, d * 0.88, carbon, dark, 0)
  const step = (d * 0.79) / count
  for (let i = 0; i < count; i++) {
    const v = z + 0.5 * (step - d * 0.79) + step * i
    f.place([x, y + 0.128, v], [0.49, 0, 0], () =>
      f.deck(0, 0, 0, w * 0.84, 0.055, 0.732 * step, i === 0 ? orange : edge, slate, 0),
    )
  }
}
function dispenser(f: Foundry) {
  // A single protected cassette of eleven bomblets. A 2-3-3-3 stagger
  // leaves space for the igniter lead in the forward corner.
  f.loft(
    [
      [-4.611, 0, 1.925, 1.324, 0.381],
      [-3.574, 0, 2.185, 2.412, 0.525],
      [2.44, 0, 2.225, 2.435, 0.431],
      [3.82, 0, 1.965, 1.92, 0.37],
    ],
    lining,
    dark,
    carbon,
  )
  f.deck(0, 2.409, -0.411, 2.067, 0.23, 5.418, carbon, slate, 0.082)
  f.deck(0, 2.534, -0.321, 1.9, 0.08, 4.878, carbon, lining)
  for (let i = 1; i < 12; i++) {
    const x = 0.56 * ((i % 3) - 1),
      z = -2.021 + Math.floor(i / 3) * 1.128
    f.deck(x, 2.581, z, 0.482, 0.12, 0.918, lining, dark, 0)
    f.lathe(
      x,
      2.697,
      [
        [z - 0.503, 0.078],
        [z - 0.322, 0.21],
        [z - 0.236, 0.222],
        [z + 0.248, 0.222],
        [z + 0.354, 0.193],
        [z + 0.438, 0.146],
      ],
      [dark, orange, white, orange, slate, carbon],
      8,
    )
    f.deck(x, 2.887, z + 0.054, 0.116, 0.042, 0.266, slate, lining, 0)
  }
  f.deck(-0.56, 2.692, -2.025, 0.391, 0.265, 0.742, orange, dark)
  f.deck(-0.56, 2.831, -2.021, 0.241, 0.061, 0.506, carbon, lining, 0)
  f.deck(-0.56, 2.866, -2.021, 0.074, 0.038, 0.363, amber, amber, 0)
  f.mirror(() => {
    f.loft(
      [
        [-4.332, 0.937, 1.85, 0.263, 0.655],
        [-3.08, 1.223, 2.232, 0.685, 0.751],
        [2.381, 1.235, 2.269, 0.69, 0.692],
        [3.487, 1.132, 2.033, 0.46, 0.543],
      ],
      slate,
      dark,
      carbon,
      0.24,
      edge,
    )
    f.deck(1.311, 2.618, -0.391, 0.451, 0.169, 4.342, white, slate, 0.07)
    f.pipe([1.041, 2.578, -2.608], [1.041, 2.61, 1.919], 0.078, copper)
    f.deck(1.304, 2.729, -1.825, 0.527, 0.132, 1.055, orange, umber, 0.083)
    stripes(f, 1.302, 2.737, 0.598, 5)
    for (const z of [-2.723, 2.029]) {
      f.deck(1.287, 2.558, z, 0.841, 0.349, 0.348, lining, carbon)
      f.deck(1.287, 2.736, z, 0.572, 0.095, 0.192, edge, slate, 0)
      f.deck(1.287, 2.793, z, 0.338, 0.059, 0.077, ice, ice, 0)
    }
    f.plate(
      [
        [2.74, -2.41],
        [3.68, -1.827],
        [4.088, 1.762],
        [3.616, 4.357],
        [2.879, 4.786],
        [2.503, 2.614],
      ],
      0.538,
      0.353,
      dark,
      lining,
      0.07,
    )
    cover(f, 3.341, 0.762, 1.717, 1.049, 2.657, 8)
    f.plate(
      [
        [6.897, 0.059],
        [7.714, 0.311],
        [9.015, 1.513],
        [8.876, 4.677],
        [7.416, 4.83],
        [6.954, 3.828],
      ],
      0.132,
      0.248,
      slate,
      lining,
      0.055,
    )
    f.plate(
      [
        [7.47, 0.506],
        [8.261, 1.068],
        [8.334, 4.443],
        [7.593, 4.517],
      ],
      0.283,
      0.101,
      orange,
      umber,
    )
    f.deck(8.615, 0.254, 3.192, 0.212, 0.11, 1.987, white, dark, 0.023)
    f.pipe([1.772, 1.736, 3.297], [2.271, 0.94, 5.734], 0.141, copper)
  })
  cover(f, 0, 2.229, 3.396, 1.391, 1.982, 6)
}

function wingRoots(f: Foundry) {
  // Reinforce the missile rails with flexible power runs, a skid on
  // either side of the central avionics tray and segmented heat sinks.
  f.loft(
    [
      [-7.05, 0, 0.488, 0.695, 0.312],
      [-4.007, 0, 0.748, 1.536, 0.381],
      [-0.475, 0, 0.942, 1.685, 0.517],
      [2.83, 0, 0.894, 1.531, 0.47],
      [4.684, 0, 0.747, 1.122, 0.292],
    ],
    slate,
    dark,
    carbon,
    0.305,
    white,
  )
  f.loft(
    [
      [-6.477, 0, 0.619, 0.372, 0.164],
      [-4.103, 0, 0.921, 0.793, 0.153],
      [-1.717, 0, 1.099, 0.778, 0.181],
    ],
    white,
    dark,
    lining,
    0.138,
  )
  f.deck(0, 1.159, -0.141, 1.054, 0.202, 2.769, white, slate, 0.119)
  const stamp = new Skin(
    f,
    [
      [0.475, 1.26, 0.532],
      [-0.475, 1.26, 0.532],
      [-0.475, 1.26, -0.655],
      [0.475, 1.26, -0.655],
    ],
    [0, 1, 0],
  )
  stamp.band(0.056, 0.944, 0.084, 0.924, carbon, 0.007)
  stencil(stamp, '07', 0.126, 0.874, 0.782, 0.234, white, 0.023)
  cover(f, 0, 1.107, 2.067, 0.911, 1.281, 5)
  f.deck(0, 1.006, 3.21, 0.823, 0.166, 0.301, lining, carbon)
  f.deck(0, 1.112, 3.207, 0.512, 0.086, 0.095, ice, ice, 0)
  f.mirror(() => {
    f.plate(
      [
        [1.52, -2.45],
        [4.81, -0.146],
        [4.811, 3.414],
        [2.439, 4.193],
        [1.319, 3.658],
      ],
      0.616,
      0.234,
      slate,
      dark,
      0.064,
    )
    f.plate(
      [
        [4.49, 0.067],
        [5.46, 0.067],
        [8.327, 3.409],
        [8.041, 4.35],
        [4.26, 3.872],
      ],
      0.59,
      0.153,
      white,
      slate,
      0.041,
    )
    f.plate(
      [
        [5.841, 0.639],
        [6.391, 1.173],
        [7.517, 4.267],
        [6.774, 4.181],
      ],
      0.689,
      0.069,
      orange,
      umber,
    )
    f.plate(
      [
        [6.678, 1.544],
        [6.908, 1.824],
        [7.896, 4.308],
        [7.687, 4.287],
      ],
      0.691,
      0.063,
      umber,
      dark,
    )
    f.deck(5.371, 0.674, 1.48, 1.424, 0.172, 2.918, lining, carbon)
    for (let i = 0; i < 2; i++) {
      const x = 5.01 + i * 0.69
      f.deck(x, 0.778, 0.986, 0.342, 0.168, 2.12, edge, lining, 0)
      f.pipe([x - 0.348, 0.833, 0.25], [x - 0.348, 0.811, 2.659], 0.067, copper)
    }
    f.loft(
      [
        [-2.671, 1.543, 0.552, 0.746, 0.338],
        [-0.407, 1.949, 0.729, 1.341, 0.487],
        [3.591, 2.12, 0.648, 1.441, 0.614],
        [4.41, 2.226, 0.472, 1.201, 0.386],
      ],
      white,
      slate,
      dark,
      0.27,
    )
    f.deck(2.077, 0.935, 1.921, 1.055, 0.152, 2.391, dark, lining, 0.07)
    cover(f, 2.073, 1.021, 2.1, 0.944, 1.598, 6)
    f.deck(2.042, 1.007, 1.017, 1.089, 0.111, 0.397, orange, umber, 0.103)
    f.pipe([1.016, 0.906, -1.87], [1.178, 0.959, 3.898], 0.112, edge)
    f.pipe([1.183, 0.837, -1.551], [1.419, 0.83, 2.834], 0.083, copper)
    for (const z of [-0.777, 0.14, 1.833]) {
      f.deck(1.112, 0.982, z, 0.661, 0.194, 0.224, dark, lining, 0)
      f.deck(1.11, 1.087, z, 0.37, 0.056, 0.107, slate, lining, 0)
    }
    f.deck(3.87, 0.722, 0.876, 1.106, 0.186, 2.189, white, slate)
    f.deck(3.87, 0.787, 0.217, 1.11, 0.106, 0.404, orange, umber, 0)
    cover(f, 3.779, 0.798, 1.129, 0.684, 1.136, 4)
    stripes(f, 4.46, 0.743, 2.239, 5)
    f.deck(3.517, 0.746, 3.491, 1.206, 0.14, 0.184, lining, carbon)
    f.deck(3.517, 0.837, 3.491, 0.818, 0.067, 0.098, amber, amber, 0)
  })
}

function ventralArmor(f: Foundry) {
  f.loft(
    [
      [-11.512, 0, 1.446, 2.821, 0.632],
      [-6.311, 0, 2.109, 4.228, 0.831],
      [1.165, 0, 2.109, 4.833, 1.231],
      [7.946, 0, 1.935, 3.447, 0.668],
    ],
    slate,
    dark,
    lining,
    0.241,
    edge,
  )
  f.deck(0, 2.705, -0.24, 2.853, 0.234, 5.283, dark, carbon)
  cover(f, 0, 2.849, -0.371, 1.813, 3.541, 9)
  f.mirror(() => {
    f.loft(
      [
        [-8.611, 2.314, 1.786, 0.718, 0.831],
        [-4.811, 2.691, 2.071, 1.173, 1.107],
        [4.633, 2.681, 1.938, 1.238, 1.047],
        [6.922, 2.457, 1.733, 0.916, 0.731],
      ],
      white,
      slate,
      carbon,
      0.338,
    )
    f.deck(2.633, 2.546, -3.81, 1.31, 0.256, 1.449, orange, umber)
    f.pipe([1.907, 2.431, -7.208], [1.974, 2.446, 5.731], 0.137, copper)
    f.deck(5.098, 1.667, -1.36, 1.604, 0.631, 7.847, lining, dark)
    cover(f, 5.108, 1.97, -2.993, 1.326, 2.551, 7)
    stripes(f, 5.692, 1.979, 0.428, 6)
    for (let i = 0; i < 4; i++) {
      f.deck(5.147, 2.036, -0.658 + 0.52 * i, 0.732, 0.159, 0.291, edge, slate, 0)
    }
    f.deck(4.963, 1.837, -5.934, 1.825, 0.638, 0.689, dark, carbon)
    f.deck(4.951, 2.126, -5.971, 1.281, 0.188, 0.297, amber, copper)
  })
}
