import type { Skin } from './skin'
import type { Outline } from './foundry'

// Single-line shop alphabet, in a six-by-eight cell. Coordinates read
// from upper left. All marks become hull triangles, including the counters.
const alphabet: Record<string, string> = {
  A: '171321516367 1565',
  B: '171117 1151616364441464675717',
  C: '6111211315175166',
  D: '17115163655717',
  E: '61111757 1444',
  F: '611117 1444',
  G: '612112162757666444',
  H: '1117 6167 1464',
  I: '1161 3137 1767',
  J: '6166572716',
  K: '1117 611467',
  L: '111757',
  M: '1711346167',
  N: '17116761',
  O: '215162665727161221',
  P: '17115162645414',
  Q: '215162665727161221 4467',
  R: '17115162645414 3467',
  S: '61211213245465665717',
  T: '1161 3137',
  U: '111627576661',
  V: '11376761',
  W: '1117346761',
  X: '1167 1761',
  Y: '113461 3437',
  Z: '11611767',
  '0': '215162665727161221 1662',
  '1': '123137 1757',
  '2': '112151626354151767',
  '3': '11516263545566675717 2454',
  '4': '41151565 5357',
  '5': '6111145465665717',
  '6': '51111216275766655414',
  '7': '116127',
  '8': '215162635424131221 2415162757666554',
  '9': '6454241312215162665717',
  '-': '1464',
  '/': '1761',
}

export function stencil(
  p: Skin,
  label: string,
  x1: number,
  x2: number,
  y1: number,
  y2: number,
  paint: number,
  h: number,
  weight = 1.22,
) {
  const w = (x2 - x1) / (label.length * 7),
    v = (y2 - y1) / 8
  for (let i = 0; i < label.length; i++) {
    const glyph = alphabet[label[i]]
    if (!glyph) continue
    for (const path of glyph.split(' ')) {
      let a = Number(path[0]),
        b = Number(path[1])
      for (let j = 2; j < path.length; j += 2) {
        const x = Number(path[j]),
          y = Number(path[j + 1])
        const len = Math.hypot(x - a, y - b)
        if (len > 0.001) {
          const ux = (x - a) / len,
            uy = (y - b) / len
          const corner = (s: number, t: number, sign: number, end: number): [number, number] => [
            x1 + (i * 7 + s + weight * (ux * 0.34 * end - uy * 0.5 * sign)) * w,
            y1 + (t + weight * (uy * 0.34 * end + ux * 0.5 * sign)) * v,
          ]
          const shape: Outline = [
            corner(a, b, -1, -1),
            corner(x, y, -1, 1),
            corner(x, y, 1, 1),
            corner(a, b, 1, -1),
          ]
          p.motif(shape, paint, h)
        }
        a = x
        b = y
      }
    }
  }
}
