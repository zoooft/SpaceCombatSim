import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { type BufferGeometry, Vector3 } from 'three'
import { boom, centered, chaseHull, onTail } from '../src/art/chaseHull'
import { glideAssembly } from '../src/art/payload'
import { twinBank, jetOffset } from '../src/art/hardware'
import { CapitalTrace } from '../src/game/trace'
import { makeCraft } from '../src/art/fighters'
import { outline } from '../src/art/silhouettes'
import { Shipyard } from '../src/art/shipyard'
import { indexHull } from '../src/game/hullIndex'
import { sector } from '../src/game/capital'
import { classes, ships } from '../src/game/data'

function checkFan(geometry: BufferGeometry) {
  const n = geometry.getAttribute('position').count
  assert.equal(n % 3, 0)
  const indices = geometry.index!.array
  assert.equal(indices.length, n)
  for (const attribute of ['position', 'normal', 'paint', 'uv']) {
    const { array, itemSize } = geometry.getAttribute(attribute)
    for (let i = 0; i < n; i++) {
      const j = indices[i]
      if (j > i) assert.fail('An indexed face reads from a later polygon')
      if (i === j) continue
      for (let k = 0; k < itemSize; k++)
        if (array[i * itemSize + k] !== array[j * itemSize + k])
          assert.fail('Weld crossed a ' + attribute + ' seam')
    }
  }
  return n / 3
}

function checkCoating(id: string, meshes: BufferGeometry[]) {
  const uv = readFileSync('public/textures/' + id + '.uv')
  const coords = new Uint32Array(uv.buffer, uv.byteOffset, uv.length / 4)
  let offset = 0
  for (const mesh of meshes) {
    const a = mesh.index!.array
    for (let i = 0; i < a.length; i++)
      if (coords[offset + i] !== coords[offset + a[i]]) assert.fail('Occlusion seam on ' + id)
    offset += a.length
  }
  assert.equal(coords.length, offset, 'Rebuild the occlusion map for ' + id)
  assert.ok(statSync('public/textures/' + id + '-ao.webp').size > 1000)
}

test('the deployed wings and fins on a glide bomb fit its swept contact radius', () => {
  const bomb = glideAssembly()
  assert.ok(checkFan(bomb) > 100)
  bomb.computeBoundingSphere()
  assert.ok(bomb.boundingSphere!.radius < 3.5)
})
test('each Osprey rail and its wing lamp can be culled together at a complete triangle boundary', () => {
  const frame = makeCraft('bomber', 0, 2).mesh
  const edges = frame.userData.rack as Float32Array
  assert.equal(edges.length, ships.bomber.payload + 1)
  const index = frame.index!.array,
    vertices = frame.getAttribute('position')
  assert.equal(edges[ships.bomber.payload], vertices.count)
  for (let bay = 0; bay < ships.bomber.payload; bay++) {
    const first = edges[bay],
      last = edges[bay + 1]
    assert.equal(first % 3, 0)
    assert.ok(last - first > 300)
    let ventral = false,
      lamp = false
    for (let i = first; i < last; i++) {
      const v = index[i]
      assert.ok(v >= first && v < last)
      if (vertices.getY(v) < -1.8) ventral = true
      if (vertices.getY(v) > 1 && vertices.getZ(v) > 5) lamp = true
      assert.equal(Math.sign(vertices.getX(v)), bay & 1 ? -1 : 1)
    }
    assert.ok(ventral && lamp)
  }
})
test('all faction airframes retain their face normals, coatings and engine sockets', () => {
  for (const kind of classes) {
    for (const team of [0, 1] as const) {
      const count = []
      const distant = outline(kind, team)
      const projected = checkFan(distant)
      assert.ok(projected <= 100 && projected >= 52)
      distant.computeBoundingSphere()
      assert.ok(Number.isFinite(distant.boundingSphere!.radius))
      for (const lod of [0, 1, 2] as const) {
        const frame = makeCraft(kind, team, lod)
        count.push(checkFan(frame.mesh))
        assert.ok(frame.jets.length >= 1)
        if (lod === 2 && team === 0) checkCoating(kind, [frame.mesh])
      }
      assert.ok(count[1] >= count[0] && count[2] >= count[1] && count[0] > projected)
    }
  }
})
test('capital LODs, sockets and hull breakup sections match the authored mesh data', () => {
  const yard = new Shipyard()
  for (const c of [...sector(1), sector(2)[1], sector(3)[1]]) {
    const h = yard.hull(c),
      low = yard.hull(c, true)
    const triangles = h.map(checkFan)
    assert.equal(h.length, 2)
    assert.ok(low.map(checkFan).reduce((x, y) => x + y) < triangles[0] + triangles[1])
    checkCoating(c.kind, h)
    for (const p of [...c.points.map((p) => p.system), 'pairedDrive', 'wreck', 'armor'] as const) {
      const hi = checkFan(yard.part(p, c.team))
      assert.ok(checkFan(yard.part(p, c.team, true)) < hi)
    }
  }
})

for (const narrow of [false, true])
  test(
    'chase indices only omit back faces in the ' + (narrow ? 'centered camera volume' : 'trailing wedge'),
    () => {
      const a = new Vector3(),
        u = new Vector3(),
        v = new Vector3(),
        n = new Vector3(),
        eye = new Vector3()
      for (const kind of classes) {
        const r = ships[kind].radius
        assert.ok(onTail(eye.set(0, r, 4 * r), r))
        for (const xyz of [
          [0, 1, -4],
          [0, 0, 4],
          [2, 1, 4],
          [0, 3, 4],
          [0, 0.3, 2],
        ]) {
          assert.equal(onTail(eye.fromArray(xyz).multiplyScalar(r), r), false)
        }
        for (const lod of [1, 2] as const) {
          const source = makeCraft(kind, 0, lod).mesh
          const length = boom[kind]
          assert.equal(centered(eye.set(0, 0.244 * length, length), length), true)
          assert.equal(centered(eye.set(0, 0.244 * length, 1.09 * length), length), false)
          assert.equal(centered(eye.set(0, 0.165 * length, length), length), false)
          assert.equal(centered(eye.set(0.056 * length, 0.244 * length, length), length), false)
          const wide = chaseHull(source, r)
          const cut = narrow ? chaseHull(wide, r, length) : wide
          const full = source.index!.array
          const kept = cut.index!.array
          const vertices = source.getAttribute('position')
          assert.equal(cut.getAttribute('position'), vertices)
          assert.ok(kept.length < full.length * (narrow ? 0.62 : 0.85))
          let j = 0
          for (let i = 0; i < full.length; i += 3) {
            if (kept[j] === full[i] && kept[j + 1] === full[i + 1] && kept[j + 2] === full[i + 2]) {
              j += 3
              continue
            }
            a.fromBufferAttribute(vertices, full[i])
            u.fromBufferAttribute(vertices, full[i + 1]).sub(a)
            v.fromBufferAttribute(vertices, full[i + 2]).sub(a)
            n.crossVectors(u, v)
            for (const z of narrow ? [0.969 * length, 1.078 * length] : [2.5 * r, 8 * r, 120 * r])
              for (const x of narrow ? [-0.055, 0.055] : [-0.24, 0.24])
                for (const y of narrow ? [0.18, 0.31] : [0.035, 0.5]) {
                  const scale = narrow ? length : z
                  if (
                    eye
                      .set(x * scale, y * scale, z)
                      .sub(a)
                      .dot(n) > 0
                  )
                    assert.fail('Visible triangle removed for ' + kind)
                }
          }
          assert.equal(j, kept.length)
        }
      }
    },
  )

test('each glowing nozzle of a side drive leads to the same live bank at the end of its nacelle', () => {
  let count = 0
  for (const c of sector(1)) {
    for (const p of c.points) {
      if (!twinBank(p)) continue
      const side = Math.sign(p.local.x)
      for (const sign of [-1, 1]) {
        const e = p.local.clone()
        e.y += sign * p.radius * jetOffset
        // Centers machined into the base hull in atlas.ts and warships.ts.
        assert.equal(e.x, side * (c.team ? 95 : 107))
        assert.ok(Math.abs(e.y - (c.team ? 32 * sign : 9 + 34 * sign)) < 0.15)
        const from = c.toWorld(e.clone().add(new Vector3(0, 0, 121)), new Vector3())
        const delta = c.toWorld(e, new Vector3()).sub(from)
        assert.ok(c.inside(from))
        const sweep = new CapitalTrace()
        assert.ok(sweep.sweep([c], from, delta, 1, c.team ? 0 : 1))
        assert.equal(sweep.part?.id, p.id)
        count++
      }
    }
  }
  assert.equal(count, 8)
})

test('skip nodes preserve hull order and enclose every inflated corner, including rotated ring blocks', () => {
  for (const c of [...sector(1), sector(2)[1], sector(3)[1]]) {
    const spans = indexHull(c.sections)
    assert.equal(spans[0].skip, spans.length)
    const order: number[] = []
    for (const [cursor, span] of spans.entries()) {
      assert.ok(span.skip > cursor && span.skip <= spans.length)
      for (let i = span.start; i < span.end; i++) order.push(i)
      const end = spans[span.skip - 1].end
      assert.ok(end > span.start && end <= c.sections.length)
      if (span.end === span.start) assert.equal(spans[cursor + 1].start, span.start)
      for (let i = span.start; i < end; i++) {
        const { center: p, half: h, c: cos, s: sin } = c.sections[i]
        for (const pad of [0, 52]) {
          for (const side of [-1, 1])
            for (const fore of [-1, 1]) {
              const x = side * (h.x + pad),
                z = fore * (h.z + pad)
              const X = p.x + x * cos + z * sin,
                Z = p.z - x * sin + z * cos
              assert.ok(Math.abs(X - span.x) <= span.hx + pad * Math.SQRT2)
              assert.ok(Math.abs(Z - span.z) <= span.hz + pad * Math.SQRT2)
              assert.ok(Math.abs(p.y - span.y) + h.y <= span.hy)
            }
        }
      }
    }
    assert.deepEqual(
      order,
      c.sections.map((_, i) => i),
    )
  }
})
