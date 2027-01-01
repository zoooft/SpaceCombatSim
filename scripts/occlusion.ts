/**
 * Unwrap the showcase meshes into per-panel charts, then integrate irradiance
 * using software depth maps over the unit sphere. Bakes one static occlusion
 * lookup per ship so in-flight shading costs a single additional texture read.
 * Usage: npx tsx scripts/occlusion.ts [strike|bomber|interceptor|gunship]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { BufferGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Shipyard } from '../src/art/shipyard'
import { sector } from '../src/game/capital'
import { makeCraft } from '../src/art/fighters'
import { classes } from '../src/game/data'

const capital = process.argv.includes('fleet')
const size = capital ? 2048 : 1024
const N = size * size
const depthSize = capital ? 2560 : 1280
const file = 'public/textures/'
mkdirSync(file, { recursive: true })
mkdirSync('.cache', { recursive: true })

function layout(mesh: BufferGeometry, scale: number) {
  const p = mesh.getAttribute('position'),
    norm = mesh.getAttribute('normal')
  const verts = mesh.userData.polygons as number[]
  let off = 0
  // Polygons passed as fans by the foundry. Parameterize each using its normal.
  const result = new Uint16Array(p.count * 2)
  const panels = verts
    .map((count) => {
      const origin = new Vector3().fromBufferAttribute(p, off)
      const n = new Vector3().fromBufferAttribute(norm, off).normalize()
      let u = new Vector3()
        .fromBufferAttribute(p, off + 1)
        .sub(origin)
        .normalize()
      if (u.lengthSq() < 0.1) u = new Vector3(1, 0, 0)
      const v = new Vector3().crossVectors(n, u).normalize()
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity
      const pts = []
      for (let i = off; i < off + count; i++) {
        const a = new Vector3().fromBufferAttribute(p, i).sub(origin)
        const x = a.dot(u) * scale,
          y = a.dot(v) * scale
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
        pts.push({ x, y, i })
      }
      let w = Math.ceil(right - left) + 4,
        h = Math.ceil(bottom - top) + 4
      const turn = w < h
      if (turn) [w, h] = [h, w]
      off += count
      return { left, top, w, h, turn, pts, count }
    })
    .sort((a, b) => b.h - a.h || b.w - a.w)
  let x = 0,
    y = 0,
    row = 0
  for (const panel of panels) {
    const { left, top, w, h, turn, pts } = panel
    if (w > size) return null
    if (x + w > size) {
      x = 0
      y += row
      row = 0
    }
    if (y + h > size) return null
    for (const q of pts) {
      const u = q.x - left,
        v = q.y - top
      result[2 * q.i] = Math.round(((x + 2 + (turn ? v : u)) * 65535) / size)
      result[2 * q.i + 1] = Math.round(((y + 2 + (turn ? u : v)) * 65535) / size)
    }
    x += w
    row = Math.max(row, h)
  }
  return result
}

function bake(kind: string, mesh: BufferGeometry) {
  const p = mesh.getAttribute('position')
  const norm = mesh.getAttribute('normal')
  // Search the packing scale. The 7 km ship needs a much lower texel
  // density than a small escort, while each face still needs its gutters.
  let scale = 0,
    upper = capital ? 1.84 : 68
  let uv: Uint16Array | null = null
  for (let i = 0; i < 10; i++) {
    const attempt = (scale + upper) / 2
    const packed = layout(mesh, attempt)
    if (packed) {
      scale = attempt
      uv = packed
    } else upper = attempt
  }
  if (!uv) throw Error('Atlas overflow')
  console.log(kind, scale, 'texels / m', p.count / 3, 'triangles')
  writeFileSync(file + kind + '.uv', Buffer.from(uv.buffer))

  // Gather the emitting point and normal of every atlas sample.
  const pos = new Float32Array(N * 3)
  const normal = new Float32Array(N * 3)
  const occupied = new Uint8Array(N)
  const indices: number[] = []
  function raster(vertices: Float32Array, stride: number, res: number, pass: 'atlas' | 'depth') {
    const r = res - 1
    for (let i = 0; i < p.count; i += 3) {
      const a = i * stride,
        b = a + stride,
        c = b + stride
      const ax = vertices[a],
        ay = vertices[a + 1],
        bx = vertices[b],
        by = vertices[b + 1],
        cx = vertices[c],
        cy = vertices[c + 1]
      const u = bx - ax,
        v = by - ay,
        s = cx - ax,
        t = cy - ay
      const det = u * t - v * s
      if (Math.abs(det) < 1e-7) continue
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        x1 = Math.min(r, Math.ceil(Math.max(ax, bx, cx)))
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))),
        y1 = Math.min(r, Math.ceil(Math.max(ay, by, cy)))
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const X = x - ax + 0.5,
            Y = y - ay + 0.5
          const j = (X * t - Y * s) / det,
            k = (Y * u - X * v) / det,
            m = 1 - j - k
          if (j < 0 || k < 0 || m < 0) continue
          const h = x + res * y
          if (pass === 'depth') {
            const z = vertices[a + 2] * m + vertices[b + 2] * j + vertices[c + 2] * k
            if (z > depth[h]) depth[h] = z
          } else {
            if (!occupied[h]) indices.push(h)
            occupied[h] = 1
            const out = h * 3
            pos[out] = p.getX(i) * m + p.getX(i + 1) * j + p.getX(i + 2) * k
            pos[out + 1] = p.getY(i) * m + p.getY(i + 1) * j + p.getY(i + 2) * k
            pos[out + 2] = p.getZ(i) * m + p.getZ(i + 1) * j + p.getZ(i + 2) * k
            normal[out] = norm.getX(i)
            normal[out + 1] = norm.getY(i)
            normal[out + 2] = norm.getZ(i)
          }
        }
      }
    }
  }
  const depth = new Float32Array(depthSize * depthSize)
  const screen = new Float32Array(p.count * 3)
  const axis = new Vector3(0, 1, 0)
  const ray = new Vector3()
  const u = new Vector3(),
    v = new Vector3()
  const blocked = new Float32Array(N),
    weights = new Float32Array(N)
  const half = depthSize / 2
  const density = half / (mesh.boundingSphere!.radius * 1.13)
  const steps = capital ? 112 : 144
  const radius = capital ? mesh.boundingSphere!.radius / 16 : 0.75
  raster(
    Float32Array.from(uv, (k) => (k * size) / 65535),
    2,
    size,
    'atlas',
  )
  console.log(indices.length, 'visible texels')
  for (let k = 0; k < steps; k++) {
    const a = k * 2.3999632297,
      h = 1 - 2 * ((k + 0.5) / steps),
      r = Math.sqrt(1 - h * h)
    ray.set(r * Math.cos(a), h, r * Math.sin(a))
    u.crossVectors(ray, axis).normalize().multiplyScalar(density)
    v.crossVectors(u, ray)
    for (let i = 0; i < p.count; i++) {
      const q = i * 3,
        x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      screen[q] = half + x * u.x + y * u.y + z * u.z
      screen[q + 1] = half + x * v.x + y * v.y + z * v.z
      screen[q + 2] = x * ray.x + y * ray.y + z * ray.z
    }
    depth.fill(-1e5)
    raster(screen, 3, depthSize, 'depth')
    for (let j = 0; j < indices.length; j++) {
      const i = indices[j],
        q = i * 3
      const w = ray.x * normal[q] + ray.y * normal[q + 1] + ray.z * normal[q + 2]
      if (w <= 0) continue
      const x = pos[q],
        y = pos[q + 1],
        z = pos[q + 2]
      const sx = (half + x * u.x + y * u.y + z * u.z) | 0,
        sy = (half + x * v.x + y * v.y + z * v.z) | 0
      const d = depth[sx + sy * depthSize] - (x * ray.x + y * ray.y + z * ray.z)
      weights[i] += w
      if (d > radius * (0.012 + 0.016 / w)) blocked[i] += w / (1 + (0.11 * d) / radius)
    }
  }
  const pixels = new Uint8Array(N)
  for (const i of indices) pixels[i] = Math.round(255 * (1 - blocked[i] / Math.max(0.01, weights[i])))
  for (let j = 1; j <= 3; j++) {
    for (let i = size + 1; i < N - size - 1; i++) {
      if (occupied[i]) continue
      let s = 0,
        n = 0
      for (let a = -size; a <= size; a += size) {
        for (let b = -1; b <= 1; b++) {
          const t = i + a + b
          if (occupied[t] && occupied[t] <= j) {
            s += pixels[t]
            n++
          }
        }
      }
      if (n > 0) {
        pixels[i] = s / n
        occupied[i] = j + 1
      }
    }
  }
  for (let i = 0; i < N; i++) if (!occupied[i]) pixels[i] = 255
  const pgm = '.cache/' + kind + '-ao.pgm'
  writeFileSync(pgm, Buffer.concat([Buffer.from('P5\n' + size + ' ' + size + '\n255\n'), pixels]))
  execFileSync('convert', [pgm, '-quality', '91', file + kind + '-ao.webp'])
}
if (capital) {
  const yard = new Shipyard()
  for (const cap of [...sector(1), sector(2)[1], sector(3)[1]]) {
    if (process.argv.length > 3 && !process.argv.includes(cap.kind)) continue
    const halves = yard.hull(cap)
    const mesh = mergeGeometries(halves)
    mesh.userData.polygons = halves.flatMap((half) => half.userData.polygons)
    mesh.computeBoundingSphere()
    bake(cap.kind, mesh)
  }
} else {
  for (const kind of classes)
    if (process.argv.length < 3 || process.argv.includes(kind)) bake(kind, makeCraft(kind, 0, 2).mesh)
}
