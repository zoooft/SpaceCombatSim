import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { random } from '../game/data'

/** A wraparound strip of bus ducts, heat exchangers, hydraulic rams and
 * maintenance rooms. Draw the height field once, then differentiate it on
 * the CPU. The packed map needs just one fetch for metal, normals and lamps. */
export function millMachinery() {
  const w = 1024,
    h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  const rng = random(29137)
  const int = (a: number, b: number) => Math.floor(a + rng() * (b - a))
  const material = (l: number, z: number, lamp = 0) => 'rgb(' + l + ',' + z + ',' + lamp + ')'
  function box(x: number, y: number, width: number, height: number, l: number, z: number, lamp = 0) {
    c.fillStyle = material(l, z, lamp)
    c.fillRect(x, y, width, height)
  }
  function conduit(x: number, y: number, length: number, d: number, z: number, l: number) {
    box(x - 2, y, length + 4, d + 2, 18, z - 15)
    const grad = c.createLinearGradient(x, y, x, y + d)
    grad.addColorStop(0, material(l * 0.42, z))
    grad.addColorStop(0.23, material(l * 1.18, z + 27))
    grad.addColorStop(0.48, material(l, z + 40))
    grad.addColorStop(1, material(l * 0.3, z))
    c.fillStyle = grad
    c.fillRect(x, y, length, d)
    for (let i = int(5, 26); i < length - 5; i += int(25, 89)) {
      box(x + i, y - 2, 5, d + 4, 30, z + 43)
      box(x + i, y - 2, 2, d + 3, 154, z + 53)
    }
  }
  function panel(x: number, y: number, a: number, b: number, z: number, mode: number) {
    if (a <= 4 || b <= 4) return
    const l = int(76, 193)
    box(x - 2, y - 1, a + 3, b + 3, 14, z - 22)
    box(x, y, a, b, l * 0.45, z - 2)
    box(x, y, a - 1, b - 1, l, z)
    box(x, y, a - 2, 1, l * 1.48, z + 2)
    box(x, y, 1, b - 1, l * 1.19, z + 2)
    if (mode === 0) {
      // A cable tie down the centre of a bank of pipes.
      box(x + 2, y + 2, a - 4, b - 4, 27, z - 10)
      const diam = int(3, 9)
      for (let i = 3; i <= b - diam - 1; i += diam + 2)
        conduit(x + 3, y + i, a - 6, diam, z + 2, int(87, 203))
    } else if (mode === 1) {
      // Air fins behind a deep rim, and colored service lights.
      box(x + 3, y + 3, a - 7, b - 7, 17, z - 15)
      for (let i = 5; i < a - 7; i += 4) box(x + i, y + 4, 2, b - 10, l, z + 13)
      for (let i = 6; i < a - 11; i += 11) if (rng() > 0.42) box(x + i, y + 5, 5, 2, 240, z + 22, 225)
    } else if (mode === 2) {
      const r = Math.min(23, Math.min(a, b) * 0.39)
      const mid = x + a * 0.5,
        level = y + b * 0.47
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        c.arc(mid, level, r * (1 - i * 0.19), 0, 2 * Math.PI)
        c.fillStyle = material([28, 187, 53, 132][i], z + 11 * i)
        c.fill()
      }
      box(mid - 1, level - r, 3, r * 2, 127, z + 38)
    } else {
      if (a > 21 && b > 18) {
        box(x + 4, y + 5, a * 0.53, b * 0.49, 35, z - 14)
        box(x + 6, y + 6, a * 0.53 - 3, b * 0.49 - 3, l * 1.09, z + 6)
        for (let i = 6; i < b - 7; i += 6) box(x + a * 0.69, y + i, a * 0.2, 3, 56, z - 9)
        if (rng() < 0.26) box(x + 3, y + b - 7, a * 0.48, 2.6, 225, z, 243)
      }
    }
  }
  box(0, 0, w, h, 38, 72)
  for (let i = 0; i < 260; i++) conduit(int(-50, w), int(0, h), int(28, 182), int(2, 9), 74, int(40, 109))
  for (let layer = 0; layer < 2; layer++) {
    for (let y = 1; y < h - 16;) {
      const dy = int(18, layer ? 51 : 95)
      for (let x = 0; x < w - 12;) {
        const dx = int(21, layer ? 88 : 137)
        if (!layer || rng() < 0.42) panel(x + 2, y + 2, dx - 5, dy - 6, layer ? 165 : 112, int(0, 6))
        x += dx
      }
      y += dy
    }
  }
  for (let i = 0; i < 50; i++) {
    const x = int(0, w - 74),
      y = int(8, h - 12),
      a = int(44, 185)
    conduit(x, y, a, int(4, 11), 184, int(84, 173))
    if (rng() < 0.6) conduit(x + 4, y - 7, a - 8, 3, 185, 212)
  }
  for (let i = 0; i < 19; i++) {
    const x = int(5, w - 75),
      y = int(3, h - 14),
      a = int(5, 16)
    box(x, y, a * 7 + 3, 8, 14, 125)
    for (let j = 0; j < a; j++) if (rng() > 0.22) box(x + 2 + j * 7, y + 2, 5, 3, 206, 130, 253)
  }
  const img = c.getImageData(0, 0, w, h).data
  const data = new Uint8Array(w * h * 4)
  const at = (x: number, y: number) => img[((x & (w - 1)) + (y & (h - 1)) * w) * 4 + 1]
  const slope = (v: number) => 128 + Math.min(123, Math.max(-123, v * 2.25))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 4 * (x + w * y)
      data[i] = Math.min(255, img[i] + rng() * 10)
      data[i + 1] = slope(at(x - 1, y) - at(x + 1, y))
      data[i + 2] = slope(at(x, y - 1) - at(x, y + 1))
      data[i + 3] = img[i + 2]
    }
  const texture = new DataTexture(data, w, h)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
