import type { Capital, Section } from '../game/capital'
import { random } from '../game/data'
import { Foundry, lit, metal, trim, windowLight, machinery } from './foundry'
import { Skin, bay } from './skin'

const cold = metal(0x63718e),
  carbon = metal(0x252c42),
  joint = metal(0x393f57),
  black = trim(0x090e1a)
const ice = 0xa4afbb,
  coat = 0x757e9b,
  purple = 0x574270,
  ochre = 0xd88b47,
  stripe = 0xa32449
const hot = lit(0xff4338),
  violet = lit(0xc06cff),
  amber = lit(0xffb25c),
  mint = lit(0x42ffce)
const staff = windowLight(0xffd6a6),
  labs = windowLight(0xc3ddff),
  bus = machinery(0x676b82),
  duct = machinery(0x414456)
const signs = [-1, 1] as const
const pi = Math.PI

/** The ring is a city seen in cross section. Each pressure compartment
 * follows the circumference with a slightly wider outer face. Two breaks
 * line up exactly with the ends of the pilot trench. */
function ring(f: Foundry, section: Section, lite: boolean) {
  const a = section.half.x,
    b = section.half.y,
    c = section.half.z
  const outer = section.center.y < 0
  const index = Math.round((section.angle * (outer ? 18 : 12)) / pi)
  const rng = random(index + 714)
  const marked = index % 3 === 1
  const panel = marked ? ochre : outer ? coat : ice
  const window = outer ? staff : labs
  f.loft(
    [
      [-c, 0, 0, 1.845 * a, 1.87 * b],
      [c, 0, 0, a * 2.1, b * 2],
    ],
    cold,
    carbon,
    carbon,
    0.17,
    marked ? stripe : purple,
  )
  // Two narrow light rails sit inside the otherwise dark habitation belt.
  for (const s of signs) {
    const z = s * (c + 1.5)
    const width = a * (s > 0 ? 2.066 : 1.78)
    bay(f, 0, -1, z, width, b * 1.1, bus, 118, s > 0)
    bay(f, 0, 14, z + 1.7 * s, width * 0.844, 7, window, 54, s > 0)
    bay(f, 0, -b * 0.45, z + 1.7 * s, width * 0.97, 4, outer ? violet : amber, 64, s > 0)
    if (lite) continue
    bay(f, -width * 0.16, -13, z + 2 * s, width * 0.39, 5.4, labs, 43, s > 0)
    bay(f, width * 0.31, -11, z + 2 * s, width * 0.28, 4, staff, 52, s > 0)
    f.deck(a * 0.79, 0, z, 16, b * 1.46, 15, panel, joint, 0)
    f.deck(a * 0.79, b * 0.326, z + s * 8.7, 6.5, 21, 5, hot, hot, 0)
  }
  const deck = new Skin(
    f,
    [
      [-a * 0.76, b * 0.935, -c],
      [a * 0.76, b * 0.935, -c],
      [a * 0.87, b, c],
      [-a * 0.87, b, c],
    ],
    [0, 1, 0],
  )
  deck.band(0, 1, 0.04, 0.93, duct, 1, 0, 104)
  deck.band(0, 1, 0.71, 0.773, outer ? violet : hot, 1.9)
  if (lite) {
    deck.band(0.052, 0.41, 0.13, 0.66, panel, 3.2, 0.045)
    deck.band(0.46, 0.936, 0.13, 0.66, coat, 3.2, 0.045)
    return
  }
  const count = marked ? 2 : 3
  for (let k = 0; k < count; k++) {
    const start = (k + 0.04) / count,
      end = (k + 0.96) / count
    const rise = 5 + (marked ? 8 : 2) + 8 * rng()
    deck.panel(start, end, 0.08, 0.653, k === 0 ? panel : coat, rise, joint)
    deck.band(start + 0.09 / count, end - 0.09 / count, 0.273, 0.453, duct, rise + 1.42, 0, 76)
    deck.band(
      end - 0.25 / count,
      end - 0.09 / count,
      0.21,
      0.555,
      k === 0 ? stripe : cold,
      rise + 2.1,
      0.046 / count,
    )
    deck.band(start + 0.061 / count, end - 0.35 / count, 0.48, 0.512, window, rise + 1.47, 0, 48)
  }
  if (marked) {
    f.deck(0, b + 6, c * 0.72, a * 0.81, 16, c * 0.33, ochre, carbon, 0.12)
    f.deck(0, b + 16, c * 0.73, a * 0.63, 5, c * 0.15, black, carbon, 0)
    f.deck(0, b + 20, c * 0.74, a * 0.36, 4, 5, amber, amber, 0)
  } else {
    // A small skyline of airlocks and maintenance cabins inside each rim.
    for (let i = -2; i <= 2; i++) {
      const x = i * a * 0.284,
        h = 7 + rng() * 19
      f.deck(x, b + 0.38 * h, c * 0.756, 28, h, 23, rng() > 0.5 ? joint : coat, carbon, 0)
      bay(f, x, b + 0.44 * h, c * 0.756 + 12, 22, 4, window, 48, true)
    }
  }
  f.deck(0, -b + 1, 0, a * 1.27, 16, c * 1.28, joint, carbon, 0)
  f.deck(0, -b - 6, 3, a * 0.71, 7, c * 0.83, panel, carbon, 0)
}

// Four umbilicals and a motorized inner ring channel the ion pulse.
function spar(f: Foundry, a: number, b: number, z: number, lite: boolean) {
  f.loft(
    [
      [-z, 0, 0, a * 1.8, b * 1.53],
      [0, 0, 0, 1.26 * a, b * 0.79],
      [z, 0, 0, 1.9 * a, 1.3 * b],
    ],
    joint,
    carbon,
    carbon,
    0.19,
    ochre,
  )
  for (const s of signs) {
    f.pipe([s * a * 0.77, 19, -z], [s * a * 0.77, 19, z], 10, cold, lite ? 4 : 7)
    f.pipe([s * a * 0.77, -19, -z], [s * a * 0.77, -19, z], 12, carbon, lite ? 4 : 7)
    f.pipe([s * a * 0.74, 26, -z], [s * a * 0.74, 26, z], 5, violet, 4)
    if (lite) continue
    for (let j = 0; j < 10; j++) {
      const y = j % 2 ? 18 : -18
      const x = s * a * 0.79
      f.pipe([x, y, z * (j * 0.2 - 1)], [x, -y, z * ((j + 1) * 0.2 - 1)], 6, coat, 4)
    }
  }
  for (let i = 0; i < (lite ? 3 : 6); i++) {
    const v = (i + 0.5) / (lite ? 3 : 6)
    f.deck(0, 0, z * (v * 2 - 1), 2 * a, 2 * b, 19, coat, joint, 0)
    if (!lite) f.deck(0, b, 2 * z * v - z, a * 0.73, 6, 13, i % 2 ? hot : amber, carbon, 0)
  }
}

function mast(f: Foundry, r: number, h: number, lite: boolean) {
  // Vertical diameter decreases with each section of the spindle. The
  // gold field collars and purple corona can also be seen from below.
  f.lathe(
    0,
    0,
    [
      [-h, r * 0.77],
      [-h * 0.55, r * 0.96],
      [0, r * 0.88],
      [h, r * 1.04],
    ],
    [carbon, cold, joint, carbon],
    lite ? 8 : 12,
    true,
  )
  f.lathe(
    0,
    0,
    [
      [-h * 0.64, r * 0.958],
      [-h * 0.54, r * 1.065],
      [-h * 0.31, r * 1.065],
      [-h * 0.24, r * 0.924],
    ],
    [joint, ochre, carbon, carbon],
    lite ? 8 : 12,
    true,
  )
  f.lathe(
    0,
    0,
    [
      [h * 0.33, r * 1.06],
      [h * 0.4, r * 1.059],
    ],
    [violet, carbon],
    lite ? 8 : 12,
    true,
  )
  if (lite) return
  for (let i = 0; i < 12; i++) {
    f.place([0, 0, 0], [0, (pi * i) / 6, 0], () => {
      bay(f, 0, -2, -r, 0.32 * r, h * 0.38, bus, 66)
      f.pipe([-r * 0.154, -h * 0.61, -r], [-r * 0.154, h, -r], 0.038 * r, cold, 5)
      f.deck(0, -h * 0.194, -r * 1.025, r * 0.16, 5, 4, hot, hot, 0)
    })
  }
}

function turretBase(f: Foundry, r: number, h: number, lite: boolean) {
  const n = lite ? 6 : 10
  f.lathe(
    0,
    0,
    [
      [-h, r * 0.793],
      [-h * 0.72, r * 1.025],
      [-h * 0.39, r],
      [h * 0.64, r * 0.919],
      [h * 0.85, r * 1.043],
      [h, r * 0.875],
    ],
    [carbon, joint, cold, carbon, ochre, joint],
    n,
    true,
  )
  f.lathe(
    0,
    0,
    [
      [h * 0.46, r * 0.994],
      [h * 0.55, r * 0.99],
    ],
    [staff, carbon],
    n,
    true,
  )
  for (let i = 0; i < (lite ? 4 : 8); i++) {
    f.place([0, 0, 0], [0, (i * pi) / (lite ? 2 : 4), 0], () => {
      f.deck(0, -0.09 * h, -r * 0.93, r * 0.31, h * 1.37, r * 0.216, i % 2 ? ice : coat, joint, 0)
      f.deck(0, 0.148 * h, -r * 1.064, r * 0.122, h * 0.715, 4, violet, violet, 0)
      if (!lite) {
        f.deck(0, -0.196 * h, -r, r * 0.49, h * 0.199, 0.21 * r, ochre, stripe, 0)
        f.pipe([-r * 0.238, -h * 0.601, -r * 0.9], [-r * 0.31, h * 0.59, -r * 0.88], 6, joint)
        bay(f, 0, h * 0.338, -r * 1.076, r * 0.138, h * 0.31, bus, 49)
      }
    })
  }
}

function trenchWall(f: Foundry, a: number, b: number, z: number, lite: boolean) {
  f.loft(
    [
      [-z, 0, 0, 1.57 * a, 1.88 * b],
      [-z * 0.892, 0, 0, 2 * a, 2 * b],
      [z * 0.892, 0, 0, 2 * a, 2 * b],
      [z, 0, 0, 1.57 * a, 1.88 * b],
    ],
    coat,
    joint,
    carbon,
    0.18,
    cold,
  )
  for (const s of signs) {
    const x = s * (a + 1)
    const w = new Skin(
      f,
      [
        [x, -b * 0.72, -z * 0.891],
        [x, -b * 0.72, z * 0.891],
        [x, b * 0.72, z * 0.891],
        [x, b * 0.72, -z * 0.891],
      ],
      [s, 0, 0],
    )
    w.band(0, 1, 0.017, 0.99, duct, 0, 0, 106)
    w.band(0, 1, 0.64, 0.69, labs, 1, 0, 63)
    w.band(0, 1, 0.019, 0.05, mint, 1)
    const count = lite ? 9 : 21
    for (let i = 0; i < count; i++) {
      const start = i / count
      const h = i % 5 === 0 ? 11 : 6.4
      w.panel(start + 0.093 / count, start + 0.25 / count, 0.03, 0.99, i % 5 === 0 ? ochre : cold, h, carbon)
      if (lite) continue
      w.panel(start + 0.275 / count, start + 0.982 / count, 0.19, 0.594, joint, 4.3, carbon)
      w.band(start + 0.41 / count, start + 0.824 / count, 0.419, 0.48, i % 3 ? labs : mint, 5, 0, 43)
      w.band(start + 0.305 / count, start + 0.951 / count, 0.24, 0.31, bus, 5, 0, 53)
      w.band(start + 0.291 / count, start + 0.93 / count, 0.831, 0.862, staff, 1.4, 0, 45)
      if (i % 3 === 0) w.band(start + 0.111 / count, start + 0.232 / count, 0.11, 0.282, mint, h + 0.81)
    }
    bay(f, 0, 0, s * (z + 1), a * 1.44, b * 1.306, duct, 74, s > 0)
    for (const j of signs) {
      f.deck(j * a * 0.686, 0, s * z, a * 0.174, b * 1.63, 16, ochre, carbon, 0.11)
      f.deck(j * a * 0.686, 0, s * (z + 9), a * 0.064, b * 1.11, 7, mint, mint, 0)
    }
    for (let i = 0; i < 3; i++) {
      const y = -41 + i * 43
      f.deck(0, y, s * (z + 6), 64, 25, 9, carbon, joint, 0)
      f.deck(0, y, s * (z + 12), 43, 6, 7, i === 1 ? amber : labs, carbon, 0)
    }
  }
  const track = new Skin(
    f,
    [
      [-a * 0.72, b, -z * 0.791],
      [-a * 0.72, b, z * 0.791],
      [a * 0.72, b, z * 0.791],
      [a * 0.72, b, -z * 0.791],
    ],
    [0, 1, 0],
  )
  track.band(0, 1, 0.06, 0.94, bus, 1.2, 0, 97)
  track.band(0.04, 0.96, 0.42, 0.58, stripe, 2.4)
  track.band(0.03, 0.971, 0.482, 0.52, violet, 3.4)
  if (!lite)
    for (let i = 0; i < 11; i++) track.panel((i + 0.05) / 11, (i + 0.255) / 11, 0.03, 0.972, ice, 7, carbon)
}

function causeway(f: Foundry, a: number, b: number, z: number, lite: boolean) {
  const short = a < 250
  f.loft(
    [
      [-z, 0, 0, a * 1.9, b * 1.58],
      [-z * 0.76, 0, 0, 2 * a, b * 1.993],
      [z * 0.75, 0, 0, 2 * a, b * 1.993],
      [z, 0, 0, a * 1.92, b * 1.6],
    ],
    coat,
    joint,
    carbon,
    0.119,
    cold,
  )
  for (const s of signs) {
    bay(f, 0, 0, s * (z + 1), a * 1.81, b * 1.04, bus, 106, s > 0)
    bay(f, 0, 13, s * (z + 2), a * 1.73, 8, labs, 47, s > 0)
    bay(f, 0, -23, s * (z + 2), a * 1.55, 5, hot, 53, s > 0)
    f.pipe([-a * 0.981, b * 0.58, s * z], [a * 0.981, b * 0.58, s * z], 12, carbon, lite ? 4 : 7)
    if (!short) {
      f.deck(0, b * 0.97, s * z * 0.6, a * 1.72, 17, z * 0.37, purple, carbon, 0)
      f.deck(0, b * 1.066, s * z * 0.6, a * 1.73, 8, 8, violet, violet, 0)
    }
    if (lite) continue
    const count = short ? 3 : 11
    for (let j = 0; j < count; j++) {
      const x = a * 1.66 * ((j + 0.5) / count - 0.5)
      f.deck(x, -7, s * (z + 0.92), j % 3 === 0 ? 31 : 18, 142, 33, j % 3 === 0 ? ochre : cold, carbon, 0.06)
      f.deck(x, -35, s * (z + 18), 11, 21, 8, staff, joint, 0)
    }
  }
  const runway = new Skin(
    f,
    [
      [-a * 0.862, b, -z * 0.71],
      [a * 0.862, b, -z * 0.71],
      [a * 0.862, b, z * 0.71],
      [-a * 0.862, b, z * 0.71],
    ],
    [0, 1, 0],
  )
  runway.band(0, 1, 0.209, 0.791, duct, 1, 0, 142)
  const n = short ? 3 : 11
  for (let j = 0; j < n; j++) {
    const paint = j % 4 ? ice : ochre
    if (lite) runway.band((j + 0.08) / n, (j + 0.807) / n, 0.266, 0.721, paint, 5)
    else {
      runway.panel((j + 0.09) / n, (j + 0.835) / n, 0.221, 0.779, paint, 11, carbon)
      runway.band((j + 0.26) / n, (j + 0.69) / n, 0.359, 0.65, bus, 12, 0, 76)
    }
  }
  if (short) {
    for (const s of signs) {
      f.deck(s * a * 0.666, b - 6, 0, a * 0.39, 39, z * 1.59, coat, carbon, 0.06)
      f.deck(s * a * 0.666, b + 14, 0, a * 0.17, 9, z * 1.456, stripe, carbon, 0.06)
      f.deck(s * a * 0.666, b + 19, 0, a * 0.04, 6, z * 1.27, hot, hot, 0)
    }
  }
}

function portico(f: Foundry, a: number, b: number, z: number, lite: boolean) {
  f.loft(
    [
      [-z, 0, 0, 1.55 * a, 1.24 * b],
      [-z * 0.26, 0, 0, 2 * a, 2 * b],
      [z * 0.535, 0, 0, 1.686 * a, 1.914 * b],
      [z, 0, 0, 1.37 * a, 1.02 * b],
    ],
    ice,
    joint,
    carbon,
    0.22,
    ochre,
  )
  f.deck(0, b * 0.84, z * 0.132, a * 1.24, b * 0.368, z * 0.614, coat, joint, 0.127)
  f.deck(0, b * 1.114, z * 0.129, a * 0.78, 12, z * 0.452, stripe, carbon, 0)
  f.deck(0, b * 1.21, z * 0.126, a * 0.34, 7, z * 0.218, hot, hot, 0)
  for (const s of signs) {
    bay(f, 0, -9, (z + 0.82) * s, a * 1.24, b * 0.64, bus, 84, s > 0)
    bay(f, 0, 6, (z + 2) * s, a * 1.17, 6, staff, 53, s > 0)
    if (lite) continue
    f.pipe([s * a * 0.623, -b, -z * 0.784], [s * a * 0.744, b * 0.76, 11], 5, carbon, 5)
    f.pipe([s * a * 0.714, b * 0.78, 14], [s * a * 0.694, 1.24 * b, z * 0.6], 2.8, cold, 5)
    f.deck(s * a * 0.69, b * 1.21, z * 0.602, 5, 8, 5, hot, hot, 0)
  }
}

function trenchDeck(f: Foundry, a: number, b: number, z: number, lite: boolean, roof: boolean) {
  f.loft(
    [
      [-z, 0, 0, a * 1.8, b * 1.92],
      [-z * 0.811, 0, 0, 2 * a, b * 2],
      [z * 0.811, 0, 0, 2 * a, 2 * b],
      [z, 0, 0, a * 1.8, b * 1.92],
    ],
    cold,
    carbon,
    joint,
    0.18,
    coat,
  )
  const sign = roof ? -1 : 1
  const edge = roof ? 0.95 : 0.31
  const plane = new Skin(
    f,
    [
      [-a * edge, b * sign, -z],
      [-a * edge, b * sign, z],
      [a * edge, b * sign, z],
      [a * edge, b * sign, -z],
    ],
    [0, sign, 0],
  )
  plane.band(0, 1, 0, 1, duct, 1, 0, 123)
  plane.band(0, 1, 0.124, 0.881, joint, 1.8)
  for (const s of signs) {
    const track = s > 0 ? 0.177 : 0.8
    plane.band(0, 1, track, track + 0.032, mint, 2.7)
    if (roof) {
      f.deck(s * a * 0.711, b + 2, 0, a * 0.24, 26, z * 1.896, ice, carbon, 0.072)
      f.deck(s * a * 0.69, b + 16, 0, a * 0.121, 7, z * 1.53, ochre, carbon, 0)
      f.deck(s * a * 0.69, b + 22, 0, a * 0.034, 5, z * 1.25, hot, hot, 0)
    }
    if (lite) continue
    for (let j = 0; j < 5; j++) {
      const t = s === 1 ? j * 0.084 : 0.83 - j * 0.084
      const k = s === 1 ? 0.032 : -0.032
      plane.band(t + 0.067, t + 0.091, 0.246, 0.496, roof ? violet : ice, 3.16, k)
      plane.band(t + 0.067 + k, t + 0.091 + k, 0.505, 0.754, roof ? violet : ice, 3.16, -k)
    }
  }
  if (roof) {
    f.lathe(
      0,
      0,
      [
        [b, 136],
        [b + 6, 121],
        [b + 9, 110],
        [b + 11, 83],
        [b + 12, 65],
        [b + 13, 44],
      ],
      [joint, ochre, carbon, violet, carbon, bus],
      lite ? 8 : 19,
      true,
    )
    for (const s of signs) bay(f, 0, 0, s * (z + 1.3), a * 1.61, b * 1.24, staff, 55, s > 0)
  } else
    for (const s of signs) {
      bay(f, 0, 0, s * (z + 1.28), a * 1.45, b * 1.035, bus, 112, s > 0)
      bay(f, 0, 37, s * (z + 3), a * 1.35, 6, windowLight(0xc3ddff), 71, s > 0)
    }
}

export function citadel(c: Capital, lite: boolean) {
  const parts = [new Foundry(123, lite), new Foundry(123, lite)]
  for (const s of c.sections) {
    const f = parts[s.center.x > 0 || (s.center.x === 0 && s.center.z > 0) ? 1 : 0]
    f.place(s.center.toArray(), [0, s.angle, 0], () => {
      const { x: a, y: b, z } = s.half
      switch (s.kind) {
        case 'ring':
          ring(f, s, lite)
          break
        case 'tower':
          turretBase(f, a, b, lite)
          break
        case 'spindle':
          mast(f, a, b, lite)
          break
        case 'fin':
          portico(f, a, b, z, lite)
          break
        case 'spar':
          spar(f, a, b, z, lite)
          break
        case 'arm':
          causeway(f, a, b, z, lite)
          break
        case 'wall':
          trenchWall(f, a, b, z, lite)
          break
        case 'deck':
        case 'keel':
          trenchDeck(f, a, b, z, lite, s.kind === 'deck')
          break
      }
    })
  }
  return parts.map((f) => f.compile())
}
