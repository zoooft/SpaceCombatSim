import type { Capital, Section } from '../game/capital'
import { Foundry, lit, metal, trim, machinery, windowLight } from './foundry'
import { Skin, bay } from './skin'
import { stencil } from './stencil'

const carbon = metal(0x192436),
  rail = metal(0x3c4b61),
  joint = metal(0x647184),
  silver = metal(0x96aabc)
const white = 0xe1e2d8,
  ceramic = 0xb5c3d3,
  black = trim(0x0b121e),
  orange = 0xea5914
const blue = lit(0x27cdff),
  ice = lit(0xa2f6ff),
  beacon = lit(0xff8222)
const staff = windowLight(0xaadaff),
  cabin = windowLight(0xffd18f)
const bus = machinery(0x607283)
const signs = [-1, 1] as const

function flightDeck(f: Foundry, low: boolean) {
  // Hull opening is 131 metres across. The turquoise centerline guides
  // ships over the lower forward battery and through the blue dock marker.
  f.loft(
    [
      [-482, 0, -16, 142, 91],
      [-406, 0, -16, 162, 99],
      [-314, 0, -16, 174, 104],
      [164, 0, -16, 174, 104],
      [446, 0, -16, 167, 103],
      [482, 0, -16, 152, 92],
    ],
    ceramic,
    rail,
    carbon,
    0.152,
    joint,
  )
  const pad = new Skin(
    f,
    [
      [-64, 36, -378],
      [-64, 36, -71],
      [64, 36, -71],
      [64, 36, -378],
    ],
    [0, 1, 0],
  )
  pad.band(0.001, 0.979, 0, 1, rail, 0.7)
  pad.band(0.001, 0.984, 0.093, 0.907, carbon, 1)
  for (const s of signs) {
    const edge = s < 0 ? 0.053 : 0.912
    pad.band(0, 1, edge, edge + 0.032, blue, 1.6)
    for (let i = 0; i < (low ? 5 : 13); i++) {
      const t = i / (low ? 5 : 13)
      pad.band(t, t + 0.031, edge - 0.017, edge + 0.049, ice, 2)
    }
    f.pipe([s * 56, 36, -417], [s * 56, 39, -69], 3.5, joint)
    // Stacked storage tanks and two manifolds along the underside.
    f.loft(
      [
        [-326, s * 54, -54, 48, 32],
        [-261, s * 56, -62, 52, 36],
        [227, s * 56, -63, 49, 35],
        [365, s * 49, -53, 46, 38],
      ],
      joint,
      rail,
      carbon,
      0.26,
    )
    if (!low)
      for (let i = 0; i < 12; i++) {
        const z = i * 48 - 256
        f.deck(s * 56, -66, z, 57, 36, 15, i % 4 === 0 ? orange : joint, carbon, 0.07)
        f.deck(s * 56, -85, z, 37, 5, 9, rail, rail, 0)
      }
  }
  for (let i = 0; i < 4; i++) {
    const t = i * 0.21 + 0.023
    pad.band(t, t + 0.052, 0.21, 0.499, white, 1.6, 0.085)
    pad.band(t + 0.085, t + 0.137, 0.5, 0.79, white, 1.6, -0.085)
  }
  // The clear aft end of the runway opens onto a reinforced blast shield.
  f.deck(0, 18, -84, 132, 42, 19, ceramic, joint, 0.07)
  f.deck(0, 42, -84, 131, 7, 23, orange, carbon, 0)
  // Belly doors, pump jets and the recovery ship's orange spine line.
  f.deck(0, -59, 16, 81, 33, 732, joint, carbon, 0.081)
  f.deck(0, -79, 22, 17, 12, 653, orange, carbon, 0)
  if (!low) {
    for (const s of signs) {
      f.pipe([s * 21, -74, -378], [s * 21, -74, 378], 6.5, rail)
      for (let i = 0; i < 7; i++) f.deck(s * 28, -79, i * 86 - 260, 36, 13, 29, silver, rail, 0.05)
    }
  }
}

function hangar(f: Foundry, s: number, low: boolean) {
  // Pillars with a chamfered throat and a pair of tall illuminated jambs.
  f.loft(
    [
      [-382, s * 93, 81, 46, 102],
      [-339, s * 93, 78, 55, 108],
      [-169, s * 93, 78, 55, 108],
      [-116, s * 93, 72, 48, 94],
    ],
    white,
    joint,
    carbon,
    0.177,
    ceramic,
  )
  const x = s * 64
  const wall = new Skin(
    f,
    [
      [x, 47, -378],
      [x, 47, -144],
      [x, 111, -144],
      [x, 111, -378],
    ],
    [-s, 0, 0],
  )
  wall.band(0, 1, 0, 1, bus, 1, 0, 63)
  wall.band(0.02, 0.98, 0.796, 0.86, blue, 2.2)
  wall.band(0.02, 0.98, 0.28, 0.351, cabin, 2.2, 0, 27)
  for (let i = 0; i < (low ? 4 : 9); i++) {
    const u = i / (low ? 4 : 9)
    wall.panel(u + 0.009, u + 0.067, 0.08, 0.97, white, 5, carbon)
    if (!low) wall.band(u + 0.017, u + 0.059, 0.47, 0.69, orange, 6)
  }
  const xf = s * 94
  bay(f, xf, 83, -383, 36, 69, bus, 46)
  f.deck(xf, 82, -386, 25, 63, 8, white, rail, 0.113)
  f.deck(xf, 65, -392, 24, 20, 6, orange, joint, 0)
  f.deck(xf, 106, -390, 12, 8, 4, blue, blue, 0)
  f.deck(s * 63, 90, -379, 13, 106, 29, rail, carbon, 0.14)
  f.deck(s * 62, 92, -395, 7, 94, 6, blue, blue, 0)
  if (!low) {
    f.deck(s * 61, 91, -398, 3, 73, 4, ice, ice, 0)
    for (let j = 0; j < 6; j++) {
      f.deck(s * 73, 49 + 15 * j, -392, 8, 4, 9, j % 2 ? beacon : ceramic, carbon, 0)
      f.deck(s * 92, 85 + 3 * j, -391, 14, 1, 2, carbon, carbon, 0)
    }
  }
}

function canopy(f: Foundry, low: boolean) {
  f.loft(
    [
      [-383, 0, 147, 209, 27],
      [-351, 0, 150, 251, 31],
      [-166, 0, 150, 246, 31],
      [-123, 0, 147, 207, 28],
    ],
    ceramic,
    rail,
    carbon,
    0.16,
    white,
  )
  f.deck(0, 133, -380, 141, 15, 24, rail, joint, 0.07)
  f.deck(0, 129, -395, 127, 5.8, 8, ice, blue, 0)
  const sign = new Skin(
    f,
    [
      [-98, 159, -384],
      [98, 159, -384],
      [98, 135, -384],
      [-98, 135, -384],
    ],
    [0, 0, -1],
  )
  sign.band(0, 1, 0.06, 0.94, carbon, 0.8)
  stencil(sign, 'ATLAS', 0.722, 0.278, 0.111, 0.91, ice, 1.77, 1.25)
  for (const s of signs) {
    const x = s * 86
    f.deck(x, 155, -254, 34, 41, 180, white, joint, 0.09)
    f.deck(x, 176, -278, 19, 6, 104, orange, rail, 0.12)
    f.deck(x, 179, -321, 24, 7, 12, beacon, carbon, 0)
    f.deck(s * 78, 148, -382, 26, 31, 18, orange, rail, 0.13)
    f.deck(s * 78, 148, -393, 13, 8, 9, blue, carbon, 0)
    if (low) continue
    f.pipe([s * 111, 148, -356], [s * 117, 146, -141], 6, joint)
    for (let j = 0; j < 7; j++) {
      f.deck(s * 121, 147, -334 + 26 * j, 21, 31, 12, j % 3 ? joint : orange, carbon, 0.077)
      f.deck(s * 123, 147, -334 + 26 * j, 23, 9, 6, staff, staff, 0)
      f.deck(s * 51, 133, -338 + 31 * j, 11, 8, 23, ice, carbon, 0)
    }
  }
  const pad = new Skin(
    f,
    [
      [-61, 166, -153],
      [61, 166, -153],
      [61, 166, -339],
      [-61, 166, -339],
    ],
    [0, 1, 0],
  )
  pad.band(0, 1, 0.02, 0.97, joint, 0.51)
  pad.band(0.084, 0.92, 0.063, 0.87, carbon, 1.22)
  pad.band(0.11, 0.888, 0.094, 0.142, orange, 1.74)
  stencil(pad, '01', 0.792, 0.219, 0.19, 0.561, white, 2, 1.63)
  stencil(pad, 'ATLAS', 0.84, 0.163, 0.65, 0.8, ceramic, 2.1)
}

function outrigger(f: Foundry, s: number, low: boolean) {
  f.loft(
    [
      [-298, 116 * s, 1, 64, 93],
      [-238, 118 * s, 2, 91, 119],
      [27, s * 119, 1, 92, 121],
      [291, s * 119, 1, 91, 121],
      [394, s * 118, 1, 83, 108],
    ],
    white,
    rail,
    carbon,
    0.217,
    ceramic,
  )
  f.loft(
    [
      [-302, s * 115, 4, 57, 48],
      [-239, s * 119, 4, 96, 74],
      [172, s * 119, 4, 98, 73],
      [346, s * 112, 4, 107, 84],
    ],
    orange,
    carbon,
    rail,
    0.19,
  )
  const face = s * 169.5
  const plate = new Skin(
    f,
    [
      [face, 31, -229],
      [face, 31, 157],
      [face, -21, 157],
      [face, -21, -229],
    ],
    [s, 0, 0],
  )
  plate.band(0, 1, 0.08, 1, bus, 0.43, 0, 65)
  plate.band(0.02, 0.907, 0.819, 0.902, staff, 1.5, 0, 34)
  plate.panel(0.113, 0.721, 0.148, 0.75, carbon, 1.8, rail)
  plate.band(0.739, 0.84, 0.164, 0.76, orange, 2.1, 0.054)
  plate.band(0.859, 0.893, 0.164, 0.76, white, 2.1, 0.054)
  if (s > 0) stencil(plate, 'ACS ATLAS', 0.686, 0.143, 0.197, 0.684, white, 3.41)
  else stencil(plate, 'ACS ATLAS', 0.143, 0.686, 0.197, 0.684, white, 3.41)
  bay(f, s * 115, 3, -303.5, 31, 32, bus, 49)
  bay(f, s * 115, 8, -306, 28, 6, blue, 38)
  f.pipe([s * 135, 53, -245], [s * 145, 59, 334], 6, rail, 6)
  for (let j = 0; j < (low ? 5 : 12); j++) {
    const z = -208 + j * (low ? 108 : 45)
    f.deck(s * 119, 56, z, 58, 19, low ? 79 : 39, j % 5 === 2 ? orange : ceramic, rail, low ? 0 : 0.12)
    if (low) continue
    f.deck(s * 114, 66, z, 29, 8, 31, rail, carbon, 0)
    f.deck(s * 121, 71, z - 3, 5, 3, 19, staff, staff, 0)
  }
  // Deep fins beneath the landing rails. Running lights trace the
  // reinforced bridge to the main engine block.
  f.loft(
    [
      [-255, 108 * s, -43, 29, 26],
      [-177, 123 * s, -48, 67, 38],
      [275, 124 * s, -53, 84, 32],
      [396, 106 * s, -44, 92, 38],
    ],
    joint,
    ceramic,
    rail,
    0.19,
    orange,
  )
  if (!low) {
    for (let i = 0; i < 12; i++) {
      const z = -221 + i * 44
      f.fin(
        [
          [-56, z],
          [-24, z + 4],
          [-19, z + 27],
          [-52, z + 33],
        ],
        s * 162,
        9,
        i % 4 ? joint : orange,
        rail,
      )
      f.deck(s * 168, -41, z + 18, 5, 5, 17, luminous(i), carbon, 0)
    }
    for (const j of signs)
      f.pipe([s * (126 + j * 17), -54, -257], [s * (143 + j * 16), -68, 299], 4.7, rail, 6)
  }
}

function luminous(i: number) {
  return i % 3 === 0 ? blue : staff
}

function bow(f: Foundry, low: boolean) {
  f.loft(
    [
      [-512, 0, 0, 82, 74],
      [-479, 0, -2, 110, 96],
      [-416, 0, -2, 114, 99],
      [-388, 0, 0, 112, 86],
    ],
    white,
    rail,
    carbon,
    0.21,
    ceramic,
  )
  bay(f, 0, 0, -513.2, 75, 39, bus, 44)
  bay(f, 0, 14, -515.2, 57, 4, staff, 43)
  for (const s of signs) {
    f.loft(
      [
        [-518, s * 29, 18, 17, 32],
        [-480, s * 43, 24, 21, 41],
        [-399, s * 49, 14, 26, 49],
      ],
      orange,
      joint,
      carbon,
      0.21,
      white,
    )
    f.pipe([s * 29, 16, -527], [s * 34, 16, -473], 5.2, joint, low ? 4 : 7)
    f.deck(s * 29, 15, -527, 6, 5, 5, blue, blue, 0)
    f.deck(s * 32, 42, -419, 15, 9, 68, ceramic, rail, 0.13)
    if (!low) {
      f.lathe(
        s * 18,
        -17,
        [
          [-534, 2.4],
          [-519, 3],
          [-509, 7],
          [-489, 7],
        ],
        [ice, rail, joint],
      )
      f.deck(s * 47, -27, -469, 18, 18, 49, orange, joint)
      for (let j = 0; j < 6; j++) f.deck(s * 57, 4, -469 + 12 * j, 5, 35, 10, ceramic, rail, 0)
    }
  }
}

function command(f: Foundry, low: boolean) {
  f.loft(
    [
      [73, 0, 72, 118, 117],
      [111, 0, 83, 141, 143],
      [197, 0, 87, 139, 141],
      [255, 0, 64, 104, 116],
    ],
    white,
    joint,
    carbon,
    0.26,
    ceramic,
  )
  bay(f, 0, 80, 71, 83, 50, bus, 57)
  bay(f, 0, 90, 69, 88, 11, cabin, 33)
  for (let i = 0; i < 3; i++) {
    const y = 94 + 21 * i
    f.deck(0, y, 157 + i * 5, 143 - i * 7, 19, 139 - i * 17, i === 1 ? orange : ceramic, rail, 0.147)
    bay(f, 0, y, 86 + i * 13.5, 101 - i * 7, 5, staff, 33)
    if (low) continue
    for (const s of signs) {
      const x = s * (72 - i * 3.5)
      f.face(
        [
          [x, y - 2, 116],
          [x, y + 3, 116],
          [x, y + 3, 205],
          [x, y - 2, 205],
        ],
        staff,
        [s, 0, 0],
      )
    }
  }
  for (const s of signs) {
    f.lathe(
      s * 44,
      184,
      [
        [145, 7],
        [165, 7],
        [189, 3],
        [216, 1.25],
      ],
      [joint, ceramic, rail],
      6,
      true,
    )
    f.deck(s * 44, 217, 184, 4, 7, 4, beacon, beacon, 0)
    f.deck(s * 41, 138, 188, 29, 42, 66, white, rail)
    f.deck(s * 107, 44, 283, 54, 57, 62, orange, joint, 0.139)
    if (!low) {
      f.lathe(
        s * 56,
        122,
        [
          [147, 7],
          [161, 4],
          [191, 1.5],
        ],
        [silver, rail],
        6,
        true,
      )
      f.pipe([s * 44, 141, 179], [s * 60, 198, 205], 2.5, joint)
    }
  }
}

function drive(f: Foundry, s: number, low: boolean) {
  const x = s * 81
  f.loft(
    [
      [299, x, 7, 119, 114],
      [344, x, 9, 134, 152],
      [434, x, 8, 136, 153],
      [482, x, 11, 126, 144],
    ],
    ceramic,
    joint,
    carbon,
    0.227,
    white,
  )
  for (let i = 0; i < 4; i++) {
    const z = 348 + 33 * i
    f.loft(
      [
        [z, x, 9, 138, 157],
        [z + 12, x, 9, 139, 158],
      ],
      i % 2 ? orange : rail,
      carbon,
      rail,
      0.227,
      i % 2 ? orange : rail,
    )
  }
  f.deck(x, 86, 405, 81, 13, 123, rail, carbon, 0.153)
  for (let j = 0; j < (low ? 4 : 10); j++) {
    const z = 358 + j * (low ? 29 : 10.6)
    f.deck(x, 94, z, 59, 6, 5, j === 2 ? blue : joint, rail, 0)
  }
  for (const j of signs) {
    f.lathe(
      s * 107,
      j * 34 + 9,
      [
        [448, 37],
        [474, 36],
        [478, 31],
        [483, 31],
        [493, 34],
        [498, 33],
        [498, 24],
        [493, 18],
      ],
      [rail, silver, orange, joint, rail, ceramic, carbon, black],
      low ? 7 : 12,
    )
    if (low) continue
    f.pipe([s * (81 + j * 36), 77, 296], [s * (92 + j * 33), 70, 348], 5.4, rail, 5)
    f.pipe([s * 148, j * 31, 335], [s * 151, j * 35, 463], 6.7, rail, 6)
  }
  f.fin(
    [
      [41, 319],
      [112, 417],
      [119, 455],
      [76, 444],
      [25, 389],
    ],
    s * 139,
    16,
    orange,
    rail,
  )
  f.deck(s * 139, 115, 441, 16, 8, 24, blue, rail, 0)
}

function section(f: Foundry, q: Section, low: boolean) {
  const s = Math.sign(q.center.x)
  switch (q.kind) {
    case 'keel':
      flightDeck(f, low)
      break
    case 'bow':
      bow(f, low)
      break
    case 'tower':
      command(f, low)
      break
    case 'deck':
      if (!s) canopy(f, low)
      else hangar(f, s, low)
      break
    case 'wing':
      outrigger(f, s, low)
      break
    case 'motor':
      drive(f, s, low)
      break
  }
}

export function atlas(c: Capital, low: boolean) {
  const halves = [new Foundry(69, low), new Foundry(69, low)]
  for (const q of c.sections) {
    const i = q.center.x > 0 || (!q.center.x && q.center.z > 0) ? 1 : 0
    section(halves[i], q, low)
  }
  return halves.map((f) => f.compile())
}
