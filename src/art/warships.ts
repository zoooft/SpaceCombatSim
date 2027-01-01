import type { Capital } from '../game/capital'
import { random } from '../game/data'
import type { HullPlan, Rib } from '../game/hullPlans'
import { Foundry, lit, metal, trim, windowLight, machinery, type Point } from './foundry'
import { Skin, bay } from './skin'

const basalt = metal(0x242937),
  graphite = metal(0x434957),
  seal = trim(0x080c14)
const silver = metal(0x8a96aa),
  tin = metal(0x626e80),
  porcelain = 0xd4d6d3
const crimson = 0xb52335,
  signal = lit(0xff3629),
  lamp = lit(0xffc995),
  phosphor = lit(0xff7658)
const cabins = windowLight(0xffcd95),
  lab = windowLight(0xb3e2ff),
  cells = windowLight(0xff8071)
const equipment = machinery(0x676979),
  service = machinery(0x454b5d)
const signs = [-1, 1] as const
type Halves = [Foundry, Foundry]

/** Raised belt, chamfers, dorsal and ventral armor between a pair of ribs.
 * Gaps in the plating expose integral service corridors, with their own
 * equipment map and layered window strips measured in world metres. */
function armor(f: Foundry, cap: Capital, plan: HullPlan, a: Rib, b: Rib, i: number, low: boolean) {
  const dread = cap.kind === 'dreadnought',
    carrier = cap.kind === 'carrier'
  const { name, kind, bevel } = plan
  const length = b[0] - a[0]
  const tower = kind === 'tower',
    bow = kind === 'bow'
  const primary = carrier ? 0xc7c5bb : dread ? 0x828695 : 0xb2b6b9
  const shell = carrier ? 0x868a93 : dread ? 0x555c70 : 0x797e8e
  const shade = dread ? 0x343b4d : 0x495061
  const accent = dread ? 0x9d2031 : crimson
  const rng = random(i * 79 + name.length * 947 + Math.round(Math.abs(a[1])))
  const beam = (a[3] + b[3]) * 0.5
  const depth = (a[4] + b[4]) * 0.5
  const rise = dread ? 3.7 : carrier ? 1.94 : 0.97
  const scale = dread ? 131 : carrier ? 90 : 53
  const lip = bevel * 1.42
  const frame = (r: Rib, x: number, y: number): Point => [r[1] + r[3] * 0.5 * x, r[2] + r[4] * 0.5 * y, r[0]]
  function surface(x: number, y: number, X: number, Y: number): Skin {
    return new Skin(f, [frame(a, x, y), frame(b, x, y), frame(b, X, Y), frame(a, X, Y)], [x + X, y + Y, 0])
  }
  const top = surface(-1 + bevel, 1, 1 - bevel, 1)
  const bottom = surface(-1 + bevel, -1, 1 - bevel, -1)
  const motor = kind === 'motor',
    spine = name === 'spine' || name === 'neck'
  const marked =
    name === 'strake' ||
    name === 'mandible' ||
    name === 'jaw' ||
    name === 'catapult' ||
    name === 'outrigger' ||
    name === 'truss'
  const dorsal = marked || bow || tower ? primary : shell
  const upper = name === 'runway' ? basalt : dorsal
  const angled = marked || name === 'dorsal' ? accent : spine ? primary : shade
  f.loft([a, b], upper, basalt, shade, bevel, angled)

  if (name === 'runway') runway(top, length, low, rise, a[0])
  else {
    // Heavy overlapping dorsal and ventral belts. Keep the service run
    // uninterrupted across the individual plates.
    const mid = spine || name === 'citadel' || motor
    if (mid) {
      top.band(0, 1, 0.34, 0.66, service, rise * 0.37, 0, scale * 1.21)
      if (!low) {
        top.band(0, 1, 0.388, 0.427, graphite, rise * 0.82)
        top.band(0, 1, 0.562, 0.606, graphite, rise * 0.82)
        top.band(0.15, 0.74, 0.487, 0.513, seal, rise * 0.91)
      }
    }
    const step = Math.min(6, Math.max(1, Math.round(length / (scale * 1.48))))
    for (const s of signs) {
      const edge = s < 0 ? 0 : 1
      const inner = mid ? 0.353 : marked ? 0.231 : 0.414
      const v = edge - s * inner
      const u = edge - s * 0.023
      const left = Math.min(v, u),
        right = Math.max(v, u)
      if (!low) {
        for (let j = 0; j < step; j++) {
          const start = (j + 0.016) / step,
            end = (j + 0.988) / step
          const plate = j % 3 === 2 ? shell : dorsal
          const h = rise * (0.81 + rng() * 0.39)
          top.panel(start, end, left, right, plate, h, graphite, 0.019)
          if (length / step > 65 && beam > 115) {
            const index = (j + 0.78) / step
            const line = s < 0 ? right - 0.096 : left + 0.053
            top.band(index, index + 0.102 / step, line, line + 0.041, basalt, h + rise * 0.35)
            top.band(
              index + 0.014 / step,
              index + 0.076 / step,
              line + 0.007,
              line + 0.032,
              rng() < 0.26 ? lamp : tin,
              h + rise * 0.59,
            )
          }
        }
      }
    }
    if (marked) {
      top.band(0, 1, 0.248, 0.75, accent, rise * 0.58)
      top.band(0, 1, 0.442, 0.557, basalt, rise * 0.94)
      if (i === 1 || (name === 'strake' && i === 4)) {
        top.band(0.25, 0.38, 0.102, 0.898, porcelain, rise * 1.72, 0.2)
        top.band(0.439, 0.477, 0.102, 0.898, porcelain, rise * 1.72, 0.2)
      }
    } else if (tower) {
      top.band(0.05, 0.94, 0.452, 0.552, tin, rise * 1.42)
    } else if (!mid && !low && length > 75) {
      top.band(0, 1, 0.417, 0.586, equipment, rise * 0.42, 0, scale)
      top.band(0.184, 0.9, 0.473, 0.526, shade, rise)
    }
    if (!low) {
      bottom.band(0, 1, 0.312, 0.69, service, rise * 0.71, 0, scale)
      bottom.band(0.083, 0.935, 0.364, 0.639, basalt, rise * 1.11)
      if (spine || motor) bottom.band(0, 1, 0.428, 0.57, accent, rise * 1.57)
    }
  }

  // Vertical habitation belts. Most of the lit apertures are resolved by
  // the shader, so entire city blocks fit in a few indexed strips.
  for (const s of signs) {
    const side = surface(s, -1 + lip, s, 1 - lip)
    const rim = surface(s * (1 - bevel), 1, s, 1 - lip)
    const inner = !!a[1] && Math.sign(a[1]) !== s
    const high = dread || tower
    const tall = depth * (1 - lip)
    const periods = Math.min(6, Math.max(1, Math.round(length / (scale * (tower ? 0.93 : 1.31)))))
    const main = high ? 0.14 : 0.25
    const highBand = high ? 0.85 : 0.742
    const tint = carrier ? lab : i % 3 ? cabins : cells
    if (inner && low && name !== 'catapult' && name !== 'runway' && name !== 'trench') continue
    side.band(0, 1, main, highBand, inner ? service : equipment, rise * 0.32, 0, scale)
    side.band(0, 1, highBand, 1, shade, rise * 0.42)
    if (!low) {
      side.band(0, 1, 0, main, graphite, rise * 0.49)
      if (tall > 55) side.band(0, 1, 0.48, 0.548, seal, rise * 0.88)
      if (high && !inner) {
        rim.band(0, 1, 0.36, 0.67, marked ? primary : tin, rise * 0.48)
        rim.band(0.003, 0.997, 0.751, 0.882, service, rise * 0.71, 0, scale)
      }
    }
    if (low) {
      if (tall > 23 && length > 44) side.band(0.093, 0.89, 0.573, 0.722, tint, rise * 0.88, 0, 76)
      if (tall > 82 && !inner) side.band(0.23, 0.815, 0.295, 0.376, cabins, rise * 0.81, 0, 61)
      continue
    }
    for (let j = 0; j < periods; j++) {
      const start = j / periods
      const edge = (j + 0.913) / periods
      if (tall > 24) {
        const y = 0.576 + rng() * 0.04
        const height = Math.min(0.182, 6.4 / tall)
        side.band(start + 0.056 / periods, edge, y, y + height, tint, rise * 1.05, 0, 65)
        if (tall > 49) {
          const y2 = 0.26 + rng() * 0.057
          side.band(
            start + (0.053 + rng() * 0.13) / periods,
            edge - 0.281 / periods,
            y2,
            y2 + height * 0.83,
            rng() < 0.24 ? lab : cabins,
            rise * 1.03,
            0,
            49,
          )
          if (j % 2 === 0)
            side.band(
              edge - 0.22 / periods,
              edge - 0.117 / periods,
              y2,
              y2 + height * 0.35,
              signal,
              rise * 1.05,
            )
        }
      }
      if (!inner && length > 62) {
        const thick = rise * (1.17 + rng() * 1.42)
        side.panel(edge, (j + 0.997) / periods, 0.038, 0.959, shell, thick, basalt, 0.079)
        rim.band((j + 0.79) / periods, edge, 0.027, 0.94, marked ? accent : shade, rise)
        if (tall > 58 && length / periods > 83) {
          side.band(edge + 0.015 / periods, edge + 0.064 / periods, 0.58, 0.789, accent, thick + rise * 0.42)
          side.band(start + 0.026 / periods, start + 0.075 / periods, 0.84, 0.92, phosphor, rise)
        }
      }
    }
    if (name === 'catapult' || name === 'strake' || name === 'hammer') {
      side.band(0.023, 0.292, 0.828, 0.995, accent, rise * 1.72)
      side.band(0.324, 0.398, 0.828, 0.995, accent, rise * 1.72)
    }
  }
}

/** Carrier cradles. Catapult tracks are recessed between a painted verge
 * and serrated touchdown markings. Both rails lead toward the open bow. */
function runway(top: Skin, length: number, low: boolean, h: number, z: number) {
  for (const side of [0, 1]) {
    const inset = side ? 0.843 : 0
    top.band(0, 1, inset, inset + 0.157, porcelain, h * 0.48)
    top.band(0, 1, inset + 0.039, inset + 0.126, crimson, h)
    const stripe = side ? 0.737 : 0.222
    top.band(0.012, 0.988, stripe, stripe + 0.045, signal, h * 0.81)
    if (low) continue
    const n = Math.round(length / 24)
    for (let j = 0; j < n; j++)
      top.band((j + 0.19) / n, (j + 0.63) / n, stripe - 0.035, stripe + 0.08, porcelain, h * 1.16)
    top.band(0, 1, stripe + 0.005, stripe + 0.018, lamp, h * 1.39)
  }
  top.band(0, 1, 0.44, 0.56, service, h * 0.48, 0, 77)
  const n = Math.max(1, Math.round(length / 91))
  for (let i = 0; i < n; i++) {
    const s = (i + 0.17) / n
    const paint = i === 0 && z < 0 ? phosphor : porcelain
    top.band(s, s + 0.178 / n, 0.303, 0.5, paint, h * 1.42, -0.146 / n)
    top.band(s - 0.146 / n, s + 0.032 / n, 0.5, 0.697, paint, h * 1.42, 0.146 / n)
  }
}

/** Staggered bridge balconies, behind an uninterrupted band of windows. */
function terrace(
  f: Foundry,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  low: boolean,
  paint = 0x7c8496,
) {
  f.loft(
    [
      [z - d * 0.5, x, y, w * 0.69, h * 0.65],
      [z - d * 0.27, x, y, w, h],
      [z + d * 0.31, x, y, w, h],
      [z + d * 0.5, x, y, w * 0.77, h * 0.8],
    ],
    paint,
    graphite,
    basalt,
    0.24,
  )
  bay(f, x, y, z - d * 0.5 - 0.76, w * 0.51, h * 0.19, cabins, 62)
  for (const s of signs) {
    const a = x + s * (w * 0.501 + 0.6)
    f.face(
      [
        [a, y, z - d * 0.268],
        [a, y, z + d * 0.3],
        [a, y + h * 0.167, z + d * 0.3],
        [a, y + h * 0.167, z - d * 0.268],
      ],
      cabins,
      [s, 0, 0],
    )
  }
  if (low) return
  f.deck(x, y + h * 0.45, z, w * 0.66, h * 0.38, d * 0.77, tin, basalt, 0.13)
  f.deck(x, y + h * 0.65, z, w * 0.48, h * 0.18, d * 0.54, graphite, seal, 0.09)
  for (const s of signs)
    f.deck(x + s * w * 0.258, y + h * 0.663, z, w * 0.028, h * 0.06, d * 0.45, signal, signal, 0)
}

/** Transmission masts, folded array and a red tipsafe lamp. */
function aerial(f: Foundry, x: number, y: number, z: number, h: number, low: boolean) {
  f.lathe(
    x,
    z,
    [
      [y - h * 0.09, h * 0.109],
      [y + h * 0.47, h * 0.064],
      [y + h * 0.72, h * 0.021],
      [y + h, h * 0.013],
    ],
    [graphite, tin, silver],
    low ? 4 : 6,
    true,
  )
  f.deck(x, y + h, z, h * 0.045, h * 0.057, h * 0.045, signal, signal, 0)
  if (low) return
  f.deck(x, y + h * 0.43, z, h * 0.31, h * 0.046, h * 0.101, silver, basalt, 0.2)
  for (const s of signs) {
    f.pipe(
      [x + s * h * 0.135, y + h * 0.42, z],
      [x + s * h * 0.127, y + h * 0.66, z + h * 0.12],
      h * 0.013,
      tin,
      4,
    )
    f.deck(x + s * h * 0.132, y + h * 0.33, z, h * 0.048, h * 0.17, h * 0.044, basalt, graphite, 0)
  }
}

// Spine-side maintenance district. Raised clusters leave narrow, cross-lit
// streets, at a much smaller scale than the massive armor above them.
function district(
  f: Foundry,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  seed: number,
  low: boolean,
) {
  const rng = random(seed)
  f.deck(x, y, z, w, 12, d, basalt, graphite, 0)
  const rows = low ? 1 : 3
  const stacks = low ? 3 : 7
  for (let j = 0; j < rows; j++)
    for (let k = 0; k < stacks; k++) {
      const left = x + w * ((j + 0.5) / rows - 0.5)
      const deep = z + d * ((k + 0.5) / stacks - 0.5)
      const height = 19 + Math.pow(rng(), 1.74) * 48
      const a = (w / rows) * (0.68 + rng() * 0.25),
        b = (d / stacks) * (0.52 + rng() * 0.39)
      const coat = rng() < 0.29 ? 0x8d94a3 : rng() < 0.54 ? 0x676b7e : 0x404555
      f.deck(left, y + height * 0.33, deep, a, height, b, coat, graphite, 0)
      const out = left + Math.sign(x) * (a * 0.5 + 1.2)
      if (!low && rng() > 0.47) {
        f.deck(left, y + height * 0.86, deep, a * 0.6, 9, b * 0.7, tin, basalt, 0)
        if (rng() < 0.15) aerial(f, left, y + height * 0.9, deep, 56, true)
      }
      if (height < 31 && !low) continue
      const a0 = deep - b * 0.44,
        b0 = deep + b * 0.44
      const v = y + height * 0.36
      f.face(
        [
          [out, v, a0],
          [out, v, b0],
          [out, v + 7, b0],
          [out, v + 7, a0],
        ],
        rng() < 0.69 ? cabins : lab,
        [Math.sign(x), 0, 0],
      )
      if (!low) bay(f, left, v, deep - b * 0.5 - 1.4, a * 0.76, 5, lab, 68)
    }
}

function fan(f: Foundry, x: number, y: number, z: number, r: number, low: boolean) {
  f.lathe(
    x,
    z,
    [
      [y - 10, r * 1.04],
      [y + 2, r],
      [y + 3, r * 0.89],
      [y + 3, r * 0.73],
      [y + 1, r * 0.67],
    ],
    [graphite, silver, basalt, tin, seal],
    low ? 8 : 14,
    true,
  )
  if (low) return
  f.lathe(
    x,
    z,
    [
      [y + 1, r * 0.29],
      [y + 6, r * 0.22],
      [y + 7, r * 0.14],
    ],
    [graphite, tin, silver],
    9,
    true,
  )
  for (let i = 0; i < 13; i++) {
    const a = (i * 2 * Math.PI) / 13
    f.place([x, y + 2, z], [0, a, 0], () => {
      f.face(
        [
          [r * 0.238, 0.3, 0],
          [r * 0.64, 1, r * 0.08],
          [r * 0.576, 2, r * 0.227],
          [r * 0.21, 1, r * 0.062],
        ],
        tin,
      )
    })
  }
}

/** Illuminated service line beneath the long axial cannon. */
function ribbon(f: Foundry, a: Point, b: Point, w: number, paint: number) {
  f.face(
    [
      [a[0] - w, a[1], a[2]],
      [a[0] + w, a[1], a[2]],
      [b[0] + w, b[1], b[2]],
      [b[0] - w, b[1], b[2]],
    ],
    paint,
  )
}

function flagship([fore, aft]: Halves, low: boolean) {
  // Dorsal rail. The two parallel arms frame the reactor and the forward lance.
  const path: Point[] = [
    [48, 87, -2735],
    [97, 115, -2370],
    [126, 128, -1600],
    [183, 159, -440],
    [193, 174, 0],
    [232, 207, 904],
  ]
  for (const s of signs) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        f = a[2] < 0 ? fore : aft
      const p: Point = [a[0] * s, a[1], a[2]],
        q: Point = [b[0] * s, b[1], b[2]]
      f.pipe(p, q, 14.2, basalt, low ? 4 : 7)
      ribbon(f, [p[0], p[1] + 14.5, p[2]], [q[0], q[1] + 14.5, q[2]], 4.4, signal)
      if (!low) {
        for (let j = 1; j < 5; j++) {
          const t = j * 0.2
          const x = p[0] * (1 - t) + q[0] * t,
            y = p[1] * (1 - t) + q[1] * t,
            z = p[2] * (1 - t) + q[2] * t
          f.deck(x, y, z, 52, 34, 24, tin, graphite, 0)
          f.deck(x, y + 19, z, 23, 6, 9, phosphor, phosphor, 0)
        }
      }
    }
    // Split prow. Dense underslung lance hardware sits inside the forks.
    fore.loft(
      [
        [-3740, s * 53, 23, 26, 64],
        [-3511, s * 52, 14, 78, 95],
        [-3180, s * 81, 13, 113, 97],
      ],
      tin,
      basalt,
      graphite,
      0.27,
    )
    fore.loft(
      [
        [-3750, s * 45, 23, 12, 16],
        [-3530, s * 22, 23, 24, 30],
        [-3170, s * 33, 17, 55, 73],
      ],
      crimson,
      signal,
      basalt,
      0.16,
    )
    bay(fore, s * 75, 26, -3761.8, 34, 7, signal, 58)
    if (!low) {
      fore.pipe([s * 81, 8, -3787], [s * 96, 7, -3500], 8, graphite)
      fore.pipe([s * 111, -19, -3630], [s * 144, -3, -3400], 6, silver)
    }
    // Long, flared red flanks flank a network of lit streets. The
    // darkest decks sit down in the gap between the spine and strakes.
    district(fore, s * 296, 75, -1711, 79, 336, 124, low)
    district(fore, s * 413, 97, -839, 122, 580, 32, low)
    district(fore, s * 461, 123, -207, 108, 383, 116, low)
    district(aft, s * 487, 139, 223, 112, 386, 121, low)
    district(aft, s * 574, 159, 665, 87, 337, 87, low)
    district(aft, s * 1029, 148, 1500, 86, 690, 362, low)
    district(aft, s * 1123, 138, 2185, 124, 582, 412, low)
    district(aft, s * 390, 177, 2700, 162, 700, 755, low)
    // Vented housings above the rear drive. Exposed conduits disappear
    // below the last armor courses and reappear behind the drive collar.
    aft.loft(
      [
        [2360, s * 684, 159, 126, 87],
        [2530, s * 698, 179, 294, 129],
        [2697, s * 677, 201, 331, 106],
        [3053, s * 694, 222, 318, 96],
        [3240, s * 669, 201, 266, 112],
      ],
      0x797c89,
      graphite,
      basalt,
      0.22,
      crimson,
    )
    for (let i = 0; i < (low ? 3 : 8); i++) {
      const z = 2655 + i * (low ? 192 : 71),
        y = 248 + (z - 2655) * 0.053
      aft.deck(s * 693, y, z, 212, 28, 42, graphite, basalt, 0)
      if (!low) aft.deck(s * 693, y + 13, z, 174, 6, 14, i % 3 ? seal : crimson, seal, 0)
    }
    if (!low) {
      for (let k = 0; k < 3; k++) {
        const x = s * (468 + k * 38)
        aft.pipe([x, 162, 2473], [x, 223, 3011], 14, k === 1 ? graphite : silver, 7)
        aft.pipe([x, 223, 3011], [x, 188, 3300], 14, graphite, 7)
        aft.pipe([s * (868 + k * 34), 189, 2824], [s * (897 + k * 34), 164, 3288], 12, graphite, 7)
      }
      fan(aft, s * 652, 231, 2510, 64, false)
      fan(aft, s * 241, 224, 2438, 91, false)
      fan(aft, s * 1214, 121, 1753, 65, false)
    }
    // Sponson hangars. One of these blisters holds the functional bay,
    // the starboard side carries a ventral heat exchanger and sidelight.
    for (const j of [-1, 1]) {
      const y = -18 + j * 94
      aft.deck(s * 1584, y, 1952, 217, 42, 337, 0x6d7280, graphite, 0)
      aft.deck(s * 1686, y, 1952, 26, 25, 311, crimson, crimson, 0)
      aft.deck(s * 1701, y, 1952, 8, 7, 239, signal, signal, 0)
    }
    if (s > 0) {
      aft.place([1695, -17, 1950], [0, -Math.PI * 0.5, 0], () => {
        bay(aft, 0, 0, -1, 241, 126, equipment, 131)
        for (let i = -2; i <= 2; i++) aft.deck(i * 48, 0, -4, 12, 138, 14, tin, basalt, 0)
      })
    }
    // Grand stair leading to the command island, with high masts offset
    // from the central battery's sightline.
    terrace(aft, s * 187, 325, 1158, 196, 66, 227, low)
    terrace(aft, s * 345, 367, 1492, 181, 61, 279, low)
    terrace(aft, s * 397, 383, 1806, 207, 69, 223, low)
    terrace(aft, s * 310, 486, 1980, 165, 68, 272, low)
    aerial(aft, s * 303, 512, 2024, 149, low)
    aerial(aft, s * 455, 388, 1693, 102, true)
    if (!low) {
      aerial(aft, s * 375, 412, 1448, 83, false)
      aerial(aft, s * 211, 332, 1180, 72, true)
      aerial(aft, s * 479, 382, 1889, 173, true)
      district(aft, s * 195, 437, 1612, 94, 201, 450, false)
    }
    // A trailing array of swept stabilizers just inside the outer armor.
    aft.fin(
      [
        [114, 2110],
        [143, 2220],
        [219, 2707],
        [203, 2845],
        [79, 2613],
        [46, 2380],
      ],
      s * 1447,
      52,
      crimson,
      graphite,
    )
    aft.fin(
      [
        [173, 2571],
        [245, 2731],
        [235, 2809],
        [161, 2644],
      ],
      s * 1447,
      27,
      silver,
      tin,
    )
    if (!low) {
      aft.pipe([s * 1454, 165, 2457], [s * 1454, 246, 2809], 5.5, basalt)
      aft.deck(s * 1454, 246, 2809, 9, 11, 22, signal, signal, 0)
      aft.pipe([s * 1143, -120, 1238], [s * 1311, -202, 2322], 18, tin, 7)
    }
  }
  terrace(aft, 0, 513, 1845, 422, 79, 196, low, 0x888b9c)
  terrace(aft, 0, 580, 1886, 325, 66, 208, low, 0x747988)
  terrace(aft, 0, 392, 1448, 359, 61, 183, low)
  // An axial observation slit and the thick, stepped overhang of the
  // bridge are readable from more than a kilometre down the bow.
  aft.deck(0, 526, 1704, 304, 42, 139, graphite, basalt, 0.13)
  bay(aft, 0, 528, 1633, 281, 16, lab, 49)
  aft.deck(0, 552, 1709, 339, 16, 172, tin, basalt, 0.085)
  aft.deck(0, 555, 1636, 242, 12, 13, crimson, crimson, 0)
  for (const s of signs) {
    aft.deck(s * 155, 527, 1669, 32, 97, 65, crimson, graphite, 0.18)
    aerial(aft, s * 142, 594, 2058, 127, low)
  }
  // Deep structural rings at the break line and a shadowed axial radiator
  // between the two drive blocks, all visible on the trailing shot.
  for (const f of [fore, aft]) {
    const s = f === fore ? -1 : 1
    f.deck(0, -107, 32 * s, 1082, 96, 59, graphite, basalt, 0.03)
    f.deck(0, -146, 32 * s, 439, 46, 63, tin, basalt, 0.03)
    for (const x of signs) f.deck(x * 383, -158, 32 * s, 41, 19, 57, signal, basalt, 0)
  }
  bay(aft, 0, -47, 3372, 633, 180, service, 196, true)
  for (let j = -4; j <= 4; j++) {
    aft.deck(j * 71, -36, 3374, 23, 225, 54, graphite, basalt, 0)
    if (j % 2 === 0) aft.deck(j * 71, -26, 3404, 6, 151, 8, j === 0 ? phosphor : crimson, graphite, 0)
  }
  if (!low)
    for (let j = 0; j < 6; j++) {
      const z = 1105 + j * 267
      aft.deck(0, -175 - j * 7, z, 479, 46, 137, graphite, basalt, 0.12)
      aft.deck(0, -203 - j * 7, z, 353, 12, 81, tin, basalt, 0.11)
      if (j % 2) aft.deck(0, -211 - j * 7, z, 248, 11, 25, cabins, graphite, 0)
    }
}

function catamaran([fore, aft]: Halves, low: boolean) {
  for (const s of signs) {
    // Exposed hanging launch catapults, under the split head of each hull.
    fore.loft(
      [
        [-915, s * 227, -43, 68, 65],
        [-788, s * 218, -76, 134, 76],
        [-442, s * 215, -93, 141, 87],
        [-289, s * 216, -86, 104, 82],
      ],
      graphite,
      0x838390,
      basalt,
      0.19,
      crimson,
    )
    bay(fore, s * 237, 8, -931, 85, 49, service, 62)
    bay(fore, s * 237, 9, -932, 67, 6, signal, 61)
    bay(fore, s * 238, 77, -887.5, 123, 17, graphite, 51)
    for (const j of signs) {
      fore.deck(s * 237 + j * 39, 74, -890, 23, 16, 11, lamp, graphite, 0)
      fore.pipe([s * 230 + j * 28, -88, -837], [s * 213 + j * 41, -126, -426], 9, graphite)
      if (!low) {
        fore.pipe([s * 230 + j * 28, -93, -837], [s * 213 + j * 41, -131, -426], 6, crimson)
        fore.deck(s * 239 + j * 43, 0, -930, 11, 76, 25, tin, basalt, 0)
      }
    }
    // Color and light along *inner* surfaces lead into the actual bay.
    fore.loft(
      [
        [-765, s * 124, -33, 22, 91],
        [-428, s * 113, -14, 31, 127],
        [-279, s * 118, -6, 32, 140],
      ],
      0x8c8f99,
      basalt,
      graphite,
      0.12,
      crimson,
    )
    const wall = new Skin(
      fore,
      [
        [s * 112, -72, -765],
        [s * 96, -72, -286],
        [s * 96, 47, -286],
        [s * 112, 11, -765],
      ],
      [-s, 0, 0],
    )
    wall.band(0, 1, 0.1, 0.88, equipment, 1, 0, 87)
    wall.band(0.03, 0.982, 0.801, 0.894, signal, 2.7)
    for (let i = 0; i < (low ? 6 : 18); i++) {
      const q = i / (low ? 6 : 18)
      wall.band(q + 0.012, q + 0.043, 0.19, 0.34, lamp, 3.1)
      if (!low) wall.panel(q + 0.017, q + 0.031, 0.45, 0.96, porcelain, 5, basalt)
    }
    // High outriggers with external feed rails and deployable deflectors.
    aft.fin(
      [
        [36, 188],
        [67, 197],
        [175, 412],
        [153, 473],
        [49, 440],
        [17, 317],
      ],
      s * 468,
      48,
      crimson,
      basalt,
    )
    aft.fin(
      [
        [137, 338],
        [188, 416],
        [168, 452],
        [127, 412],
      ],
      s * 468,
      49,
      porcelain,
      tin,
    )
    aft.deck(s * 471, 187, 421, 23, 8, 24, signal, signal, 0)
    aft.pipe([s * 487, 64, 108], [s * 507, 37, 371], 11, graphite)
    if (!low) {
      for (let i = 0; i < 9; i++) {
        const z = 36 + i * 43
        aft.fin(
          [
            [-73, z],
            [44, z + 9],
            [46, z + 34],
            [-82, z + 28],
          ],
          s * (478 + i * 3),
          23,
          0x949398,
          graphite,
        )
      }
      fan(aft, s * 387, 76, 394, 44, false)
      for (let i = 0; i < 3; i++) {
        const x = s * (288 + i * 34)
        aft.pipe([x, 61, 348], [x, 115, 644], 7, tin)
        aft.pipe([x, 115, 644], [x, 27, 785], 7, graphite)
      }
      fore.pipe([s * 356, -19, -31], [s * 378, -53, -363], 4.5, silver)
      aft.pipe([s * 356, -19, 24], [s * 374, 129, 215], 7, tin)
    }
    // The aft caps contain honeycombed magazines around the drive.
    bay(aft, s * 218, 21, 828.3, 172, 118, equipment, 83, true)
    for (let i = -2; i <= 2; i++) {
      aft.deck(s * 223 + i * 32, 20, 831, 9, 123, 11, graphite, basalt, 0)
      if (i % 2 === 0) aft.deck(s * 223 + i * 32, 17, 838, 4, 91, 8, crimson, graphite, 0)
    }
  }
  // Port island is lower and carries the communications array. Starboard
  // island has the attackable bridge and is capped with rangefinders.
  terrace(aft, -261, 213, 202, 161, 28, 137, low, porcelain)
  terrace(aft, -256, 241, 225, 103, 29, 93, low, crimson)
  aerial(aft, -269, 259, 236, 107, low)
  aerial(aft, -248, 221, 147, 67, true)
  terrace(aft, 264, 268, 189, 164, 43, 139, low, porcelain)
  aerial(aft, 291, 277, 306, 109, low)
  if (!low) {
    aerial(aft, 317, 232, 144, 61, true)
    aerial(aft, -322, 182, 126, 78, true)
    for (const s of signs) {
      aft.deck(s * 196, 190, 437, 62, 45, 133, 0x77767e, basalt)
      aft.deck(s * 191, 217, 457, 39, 22, 82, porcelain, basalt)
      aft.deck(s * 191, 230, 459, 8, 8, 74, crimson, crimson, 0)
    }
  }
  // Deck numbers and a split diamond. A launch sequence travels down
  // the central gallery from the gantry to the bows during battle.
  fore.deck(0, 188, -61, 233, 25, 71, porcelain, graphite, 0.21)
  fore.deck(0, 208, -55, 118, 24, 67, crimson, graphite, 0.23)
  bay(fore, 0, 162, -126, 373, 25, service, 82)
  bay(fore, 0, 167, -128, 321, 6, cabins, 47)
  for (const s of signs) {
    fore.pipe([s * 238, 127, -1], [s * 145, 195, -55], 9, graphite)
    fore.deck(s * 149, 202, -54, 19, 26, 89, crimson, basalt, 0.1)
    fore.deck(s * 152, 216, -74, 18, 5, 13, lamp, lamp, 0)
    fore.deck(s * 103, -52, -344, 8, 18, 182, crimson, basalt, 0)
    fore.deck(s * 96, -50, -356, 3, 9, 124, lamp, lamp, 0)
  }
  const pad = new Skin(
    fore,
    [
      [-97, -64, -446],
      [-97, -34, -260],
      [97, -34, -260],
      [97, -64, -446],
    ],
    [0, 1, 0],
  )
  pad.band(0, 0.99, 0, 1, basalt, 1.3)
  for (let i = 0; i < 4; i++) {
    const a = i * 0.231
    pad.band(a + 0.143, a + 0.192, 0.19, 0.5, phosphor, 3, -0.11)
    pad.band(a + 0.033, a + 0.082, 0.5, 0.81, phosphor, 3, 0.11)
  }
  aft.deck(0, -228, 342, 258, 31, 338, basalt, graphite)
  if (!low)
    for (let i = 0; i < 9; i++) {
      aft.deck(0, -244, 218 + i * 33, 176, 24, 16, i % 3 === 0 ? crimson : tin, basalt, 0)
      aft.deck(0, -259, 218 + i * 33, 43, 8, 9, cabins, basalt, 0)
    }
}

/** Corvette. Forward slab prow on a reinforced open truss. Alternating
 * circular pressure collars and exposed armored conduits emphasize the
 * thin neck between the turret blister and the heavy drive pack. */
function hammerhead([fore, aft]: Halves, low: boolean) {
  bay(fore, 0, 12, -323, 83, 31, equipment, 36)
  bay(fore, 0, 18, -324, 76, 5, cabins, 23)
  fore.deck(0, 36, -322, 69, 7, 21, 0xbfc4ca, basalt, 0.14)
  fore.deck(0, 3, -322, 78, 6, 18, crimson, basalt, 0.13)
  for (const s of signs) {
    fore.loft(
      [
        [-327, s * 66, 16, 29, 39],
        [-306, s * 103, 14, 71, 57],
        [-276, s * 122, 2, 67, 83],
        [-232, s * 119, 1, 43, 68],
      ],
      0xc7c6c1,
      graphite,
      basalt,
      0.27,
      crimson,
    )
    fore.lathe(
      s * 93,
      6,
      [
        [-326, 8],
        [-317, 10],
        [-311, 10],
        [-305, 13],
        [-285, 15],
      ],
      [seal, crimson, graphite, silver],
      low ? 6 : 10,
    )
    bay(fore, s * 93, 6, -326.6, 11, 3, signal, 38)
    fore.deck(s * 47, 18, -320, 13, 57, 24, tin, basalt)
    fore.deck(s * 47, 8, -334, 6, 20, 8, crimson, crimson, 0)
    if (!low) {
      // Magazine shutters on the hammer.
      for (let i = 0; i < 5; i++)
        fore.fin(
          [
            [-21, -282 + 12 * i],
            [16, -276 + 12 * i],
            [17, -269 + 12 * i],
            [-24, -274 + 12 * i],
          ],
          s * (150 - i * 0.74),
          12,
          i % 3 ? graphite : silver,
          basalt,
        )
      fore.pipe([s * 89, -24, -281], [s * 149, -18, -212], 3.2, tin)
      fore.pipe([s * 86, 26, -289], [s * 142, 24, -215], 4, graphite)
      fore.deck(s * 75, 51, -267, 44, 9, 62, graphite, basalt, 0.17)
      fan(fore, s * 83, 57, -267, 14, false)
    }
    for (const j of signs) {
      const f = j < 0 ? fore : aft
      const end = j < 0 ? -194 : 144
      f.pipe([s * 57, 19, 0], [s * (j < 0 ? 61 : 91), 28, end], 5.7, tin)
      f.pipe([s * 53, -26, 0], [s * (j < 0 ? 51 : 83), -44, end], 5.3, basalt)
      if (!low) {
        f.pipe([s * 49, 16, 0], [s * (j < 0 ? 53 : 81), 11, end], 4.3, crimson)
        f.pipe([s * 52, -11, 0], [s * 68, -31, end], 3.6, silver)
      }
      for (let i = 0; i < 4; i++) {
        const u = i / 4,
          v = (i + 1) / 4
        const l = j < 0 ? 6 : 31
        const y = i % 2 ? 25 : -27
        f.pipe(
          [s * (56 + l * u), y, end * u],
          [s * (56 + l * v), -y, end * v],
          3.9,
          i % 2 ? tin : graphite,
          4,
        )
      }
    }
    // Ribbed nacelles with swept fins and engine shrouds. Hot nozzles
    // are attached to the live engine subsystem in Formation.
    aft.fin(
      [
        [33, 128],
        [58, 155],
        [99, 249],
        [78, 274],
        [17, 232],
      ],
      s * 108,
      21,
      crimson,
      graphite,
    )
    aft.fin(
      [
        [58, 191],
        [108, 253],
        [102, 274],
        [69, 244],
      ],
      s * 108,
      12,
      silver,
      graphite,
    )
    aft.deck(s * 108, 104, 262, 9, 7, 17, signal, signal, 0)
    for (const j of signs) {
      aft.lathe(
        s * 95,
        j * 32,
        [
          [235, 33],
          [270, 34],
          [291, 32],
          [294, 29],
          [298, 27],
          [303, 26],
          [303, 20],
          [297, 17],
        ],
        [graphite, tin, crimson, graphite, silver, tin, basalt, seal],
        low ? 6 : 11,
      )
      if (!low) {
        aft.lathe(
          s * 95,
          j * 32,
          [
            [297, 16],
            [299, 13],
            [299, 8],
          ],
          [tin, basalt, seal],
          10,
        )
        aft.pipe([s * 116, j * 57, 199], [s * 124, j * 41, 277], 5.4, graphite)
      }
    }
    aerial(aft, s * 45, 98, 74, 49, true)
  }
  for (const z of [-143, -75, -9, 64]) {
    const f = z < 0 ? fore : aft
    f.lathe(
      0,
      -3,
      [
        [z - 8, 44],
        [z - 6, 51],
        [z + 3, 51],
        [z + 5, 47],
        [z + 8, 44],
      ],
      [basalt, tin, crimson, graphite],
      low ? 7 : 12,
    )
  }
  terrace(aft, 0, 107, 88, 103, 27, 76, low, 0xa1a0a1)
  aerial(aft, 33, 84, 143, 64, low)
  if (!low) {
    aerial(aft, -44, 97, 123, 48, true)
    fan(aft, 0, 91, 201, 31, false)
    for (let j = 0; j < 6; j++) {
      const z = 134 + j * 21
      aft.deck(0, -73, z, 88, 32, 14, j % 2 ? tin : graphite, basalt, 0.12)
      aft.deck(0, -89, z, 51, 11, 9, basalt, graphite, 0)
    }
  }
}

export function warship(cap: Capital, plans: HullPlan[], low: boolean) {
  const tile = cap.kind === 'dreadnought' ? 173 : cap.kind === 'carrier' ? 99 : 56
  const halves: Halves = [new Foundry(tile, low), new Foundry(tile, low)]
  // Front and rear are separate compiled meshes. Keep the separation at
  // a rib, splitting the rare spanning plate exactly at its interpolant.
  for (const plan of plans)
    for (let i = 1; i < plan.ribs.length; i++) {
      const a = plan.ribs[i - 1],
        b = plan.ribs[i]
      if (a[0] < 0 && b[0] > 0) {
        const middle = a.map((v, j) => v + (b[j] - v) * (-a[0] / (b[0] - a[0]))) as Rib
        middle[0] = 0
        armor(halves[0], cap, plan, a, middle, i, low)
        armor(halves[1], cap, plan, middle, b, i, low)
      } else armor(halves[b[0] > 0 ? 1 : 0], cap, plan, a, b, i, low)
    }
  if (cap.kind === 'dreadnought') flagship(halves, low)
  else if (cap.kind === 'carrier') catamaran(halves, low)
  else hammerhead(halves, low)
  return halves.map((f) => f.compile())
}
