import type { Hardpoint } from '../game/capital'
import type { Side } from '../game/data'
import { Foundry, lit, metal, plasma, trim } from './foundry'

/** The two outer nacelles on the small hulls have a vertical pair of
 * nozzles. Their shrouds are part of the hull. Only the hot internals and
 * the short vectoring collars come away when the bank is shot out. */
export function twinBank(p: Hardpoint) {
  return p.system === 'engine' && p.local.x !== 0 && (p.cap.kind === 'atlas' || p.cap.kind === 'corvette')
}
export const jetOffset = 0.629
const steel = metal(0x657182),
  pit = trim(0x070d16),
  iron = metal(0x282936)
export function pairedDrive(f: Foundry, team: Side, low: boolean) {
  const accent = team ? 0xaa2435 : 0xf36a27,
    lip = team ? 0xa0a0ac : 0xdfe9ee,
    seam = team ? lit(0xff5948) : lit(0x71e6ff),
    burn = plasma(team ? 0xff340a : 0x1dbaff),
    core = lit(team ? 0xffecd9 : 0xe6fbff)
  for (const sign of [-1, 1]) {
    const y = sign * jetOffset
    if (low) {
      f.lathe(
        0,
        y,
        [
          [-0.14, 0.51],
          [0.22, 0.47],
          [0.28, 0.405],
          [0.25, 0.29],
        ],
        [steel, lip, iron, seam],
        6,
      )
      continue
    }
    f.lathe(
      0,
      y,
      [
        [-0.26, 0.474],
        [0.014, 0.488],
        [0.05, 0.52],
        [0.13, 0.507],
        [0.18, 0.469],
        [0.251, 0.472],
        [0.281, 0.434],
        [0.281, 0.391],
        [0.121, 0.31],
      ],
      [iron, lip, steel, accent, iron, steel, lip, pit, iron],
      14,
    )
    f.lathe(
      0,
      y,
      [
        [0.118, 0.314],
        [0.187, 0.306],
        [0.197, 0.244],
        [0.267, 0.18],
        [0.25, 0.105],
      ],
      [iron, seam, burn, burn, core],
      14,
    )
    f.place([0, y, 0], [0, 0, 0], () => {
      for (let j = 0; j < 12; j++)
        f.place([0, 0, 0], [0, 0, (j * Math.PI) / 6], () => {
          f.deck(0.458, 0, 0.245, 0.096, 0.088, 0.146, j % 3 === 0 ? lip : iron, steel, 0)
          if (j % 3 === 0) {
            f.pipe([0.546, 0, 0.018], [0.492, 0, 0.217], 0.044, accent, 6)
            f.deck(0.45, 0, 0.325, 0.079, 0.061, 0.02, seam, iron, 0)
          }
        })
    })
  }
  f.deck(0, 0, 0.078, 0.544, 0.179, 0.194, iron, steel, 0)
  if (!low) {
    f.deck(0, 0, 0.207, 0.381, 0.107, 0.098, accent, pit, 0)
    for (const sign of [-1, 1]) {
      f.deck(0.234 * sign, 0, 0.227, 0.117, 0.171, 0.09, lip, iron, 0)
      f.deck(0.088 * sign, 0, 0.268, 0.097, 0.039, 0.021, seam, seam, 0)
    }
  }
}

/** A heavy gun has a pair of long armored rails and a feed bus. The
 * smaller autocannon has a vented muzzle brake and an exposed recoil ram.
 * All parts here elevate with the barrel, including the nested bore. */
export function gunMechanism(f: Foundry, heavy: boolean, team: Side) {
  const rail = team ? 0xa32a32 : 0xca5b20,
    lip = team ? 0xb3b4ba : 0xe0e5f3
  const ember = team ? lit(0xff6554) : lit(0x4dd9ff)
  const hot = team ? lit(0xffb985) : lit(0xc6fdff)
  if (heavy) {
    f.loft(
      [
        [-1.31, 0, 0, 0.371, 0.378],
        [-1.21, 0, 0, 0.398, 0.413],
        [-1.09, 0, 0, 0.355, 0.389],
        [-0.57, 0, 0, 0.354, 0.406],
        [-0.41, 0, 0, 0.421, 0.484],
        [-0.07, 0, 0, 0.43, 0.495],
      ],
      steel,
      iron,
      pit,
      0.347,
      lip,
    )
    f.deck(0, 0.226, -0.689, 0.128, 0.071, 1.01, rail, iron, 0)
    f.deck(0, 0.273, -0.723, 0.075, 0.032, 0.784, ember, pit, 0)
    f.deck(0.19, 0.026, -0.907, 0.058, 0.158, 0.588, iron, pit, 0)
    f.deck(0.226, 0.026, -0.894, 0.021, 0.054, 0.512, ember, ember, 0)
    for (let k = 0; k < 4; k++) {
      const z = -0.68 - k * 0.148
      f.deck(0.238, 0.046, z, 0.032, 0.228, 0.043, k === 3 ? rail : steel, pit, 0)
      f.deck(-0.107, 0.213, z, 0.086, 0.04, 0.076, steel, iron, 0)
    }
    f.deck(0, -0.223, -0.772, 0.216, 0.087, 0.613, iron, steel, 0)
    f.lathe(
      0,
      0,
      [
        [-1.332, 0.16],
        [-1.269, 0.171],
      ],
      pit,
      10,
    )
    f.lathe(
      0,
      0,
      [
        [-1.35, 0.128],
        [-1.313, 0.135],
      ],
      rail,
      10,
    )
    f.lathe(
      0,
      0,
      [
        [-1.369, 0.094],
        [-1.326, 0.11],
      ],
      ember,
      10,
    )
    f.lathe(
      0,
      0,
      [
        [-1.38, 0.051],
        [-1.36, 0.055],
      ],
      hot,
      8,
    )
  } else {
    f.lathe(
      0,
      0,
      [
        [-1.351, 0.12],
        [-1.307, 0.153],
        [-1.245, 0.153],
        [-1.195, 0.106],
      ],
      [iron, steel, rail],
      8,
    )
    f.lathe(
      0,
      0,
      [
        [-1.36, 0.083],
        [-1.342, 0.094],
      ],
      pit,
      8,
    )
    f.lathe(
      0,
      0,
      [
        [-1.37, 0.046],
        [-1.354, 0.054],
      ],
      ember,
      8,
    )
    f.pipe([0, 0.082, -0.894], [0, 0.157, -0.403], 0.041, steel, 6)
    f.pipe([0, 0.132, -0.588], [0, 0.177, -0.162], 0.064, rail, 6)
    f.deck(0.12, 0.041, -0.55, 0.088, 0.205, 0.38, steel, iron, 0)
    for (let j = 0; j < 3; j++) f.deck(0.165, 0.036, -0.665 + j * 0.102, 0.02, 0.148, 0.052, pit, pit, 0)
    for (let j = 0; j < 4; j++)
      f.place([0, 0, 0], [0, 0, (Math.PI * j) / 2], () => {
        f.deck(0.151, 0, -1.272, 0.022, 0.066, 0.133, pit, iron, 0)
      })
  }
}

/** Distinguish gun families even when looking down on the turntable. */
export function gunCrown(f: Foundry, heavy: boolean, team: Side) {
  const plate = team ? 0x969ab0 : 0xe4e9f3,
    accent = team ? 0xc2323a : 0xf38730
  const lens = team ? lit(0xffb742) : lit(0x5cedff)
  if (heavy) {
    f.mirror(() => {
      f.loft(
        [
          [0.029, 0.42, 0.635, 0.215, 0.068],
          [0.176, 0.42, 0.664, 0.334, 0.217],
          [0.779, 0.42, 0.553, 0.311, 0.328],
        ],
        plate,
        steel,
        iron,
        0.26,
        accent,
      )
      for (let j = 0; j < 4; j++) {
        const y = 0.773 - 0.009 * j,
          z = 0.233 + 0.114 * j
        f.deck(0.42, y, z, 0.226, 0.03, 0.058, j === 0 ? accent : pit, iron, 0)
      }
      f.pipe([0.577, 0.687, 0.556], [0.683, 0.22, 0.743], 0.043, steel, 6)
    })
  } else {
    f.lathe(
      0,
      0.274,
      [
        [0.526, 0.216],
        [0.655, 0.22],
        [0.681, 0.188],
      ],
      [iron, steel, pit],
      8,
      true,
    )
    f.loft(
      [
        [0.043, 0, 0.763, 0.313, 0.165],
        [0.138, 0, 0.763, 0.488, 0.268],
        [0.412, 0, 0.75, 0.454, 0.221],
        [0.547, 0, 0.702, 0.303, 0.194],
      ],
      plate,
      iron,
      steel,
      0.267,
      accent,
    )
    f.deck(0, 0.774, 0.034, 0.248, 0.093, 0.071, lens, lens, 0)
    f.pipe([0.324, 0.384, 0.563], [0.324, 0.985, 0.563], 0.027, iron, 6)
    f.pipe([0.324, 0.965, 0.563], [0.324, 1.034, 0.563], 0.032, lens, 5)
    f.deck(0, 0.9, 0.29, 0.182, 0.013, 0.165, accent, steel, 0)
  }
}
