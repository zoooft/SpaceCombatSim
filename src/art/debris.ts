import {
  DynamicDrawUsage,
  type Frustum,
  IcosahedronGeometry,
  InstancedMesh,
  type Matrix4,
  Object3D,
  type Scene,
  Sphere,
  Vector3,
} from 'three'
import { Foundry } from './foundry'
import type { PaintShop } from './materials'
import { random, clamp, type Level } from '../game/data'
import type { Lights } from './light'
import type { Battle } from '../game/battle'

/** Fractured Cinder Reach rocks beyond the playable volume. A shared noise
 * displacement keeps welded edges coincident, even with flat face normals. */
function rock(seed: number, detail: number) {
  const raw = new IcosahedronGeometry(1, detail)
  const g = new Foundry(0.37)
  const p = raw.getAttribute('position')
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    d = new Vector3()
  const rng = random(9839 + seed)
  function displace(v: Vector3, i: number) {
    v.fromBufferAttribute(p, i)
    const k =
      1 +
      0.19 * Math.sin(v.x * 5.76 + seed) +
      0.17 * Math.cos(v.z * 6.3 + v.y * 2.13 + seed * 3) +
      0.077 * Math.sin(v.y * 17 - v.z * 7.14 + seed)
    v.multiplyScalar(k)
    v.z *= 0.75
    v.y *= 0.82
  }
  for (let i = 0; i < p.count; i += 3) {
    displace(a, i)
    displace(b, i + 1)
    displace(c, i + 2)
    d.copy(a).add(b).add(c)
    const paint = rng() > 0.36 ? 0x504742 : rng() > 0.59 ? 0x352e2c : 0x645956
    g.face([a.toArray(), b.toArray(), c.toArray()], paint, d.toArray())
  }
  raw.dispose()
  return g.compile()
}

const at = new Vector3(),
  end = new Vector3()
export class Debris {
  private belt: { mesh: InstancedMesh; pieces: { sphere: Sphere; matrix: Matrix4 }[] }[] = []
  private grains = new Float32Array(540 * 3)
  private outer?: ReturnType<typeof rock>
  private inner?: ReturnType<typeof rock>
  constructor(
    readonly level: Level,
    paint: PaintShop,
    scene: Scene,
  ) {
    const rng = random(410 + level)
    if (level === 2) {
      const obj = new Object3D()
      this.inner = rock(0, 2)
      this.outer = rock(0, 0)
      for (let i = 0; i < 3; i++) {
        const count = i === 0 ? 68 : 169
        const mesh = new InstancedMesh(i === 0 ? this.inner : rock(i, 0), paint.marking, count)
        mesh.instanceMatrix.setUsage(DynamicDrawUsage)
        mesh.frustumCulled = false
        const pieces: { sphere: Sphere; matrix: Matrix4 }[] = []
        for (let j = 0; j < count; j++) {
          const az = rng() * Math.PI * 2
          const radius = 3360 + 2110 * rng()
          const z = radius * Math.cos(az),
            x = radius * Math.sin(az)
          const y = x * 0.26 + z * 0.13 + (rng() - 0.5) * 1740
          obj.position.set(x, y, z)
          obj.rotation.set(rng() * 6, rng() * 6, rng() * 6)
          obj.scale.setScalar(i === 0 ? 41 + 172 * rng() ** 3 : 7 + 48 * rng() ** 2)
          obj.updateMatrix()
          pieces.push({
            sphere: new Sphere(obj.position.clone(), obj.scale.x * 1.47),
            matrix: obj.matrix.clone(),
          })
        }
        this.belt.push({ mesh, pieces })
        scene.add(mesh)
      }
    }
    for (let i = 0; i < this.grains.length; i++) this.grains[i] = rng() * 400
  }
  draw(b: Battle, l: Lights, lite: boolean, frustum: Frustum) {
    // One draw per rock family, only uploading transforms that pass the
    // camera test. Whole-belt bounds would render all 406 every frame.
    for (let i = 0; i < this.belt.length; i++) {
      const { mesh, pieces } = this.belt[i]
      if (lite && i > 0) {
        mesh.visible = false
        continue
      }
      if (i === 0) mesh.geometry = lite ? this.outer! : this.inner!
      let n = 0
      for (const rock of pieces) {
        if (frustum.intersectsSphere(rock.sphere)) mesh.setMatrixAt(n++, rock.matrix)
      }
      mesh.visible = n > 0
      mesh.count = n
      if (n) mesh.instanceMatrix.needsUpdate = true
    }
    if (!b.controlsEnabled) return
    const p = b.player,
      pos = p.p
    const dust = this.grains
    const drifting = this.level === 3 ? b.time * 11 : 0
    const color = this.level === 4 ? 0xff8e5e : this.level === 2 ? 0xffd0a1 : 0xbae6ff
    const amount = lite ? 400 : this.level === 1 ? 996 : dust.length
    const k = clamp(p.v.length() / 250 + 0.14)
    const span = p.boosting ? 0.057 : 0.021
    for (let i = 0; i < amount; i += 3) {
      const dx = ((dust[i] - pos.x + 5400) % 400) - 200
      const dy = ((dust[i + 1] - pos.y - drifting + 5400) % 400) - 200
      const dz = ((dust[i + 2] - pos.z + 5400) % 400) - 200
      const r2 = dx * dx + dy * dy + dz * dz
      if (r2 > 36200 || r2 < 400 || dx * p.dir.x + dy * p.dir.y + dz * p.dir.z < 5) continue
      at.set(dx + pos.x, dy + pos.y, dz + pos.z)
      end.copy(at).addScaledVector(p.v, -span)
      const intensity = clamp(1 - r2 / 36000)
      l.draw(7, at, end, 0.163, 0.093, color, intensity * (0.17 + k * 0.42))
      if (!lite && this.level === 3 && i % 4 === 0) l.glow(at, 0.73, 0xa386ff, intensity * 0.66)
    }
  }
  /** The inactive asteroid LOD can also have buffers in the old context. */
  releaseLods() {
    this.inner?.dispose()
    this.outer?.dispose()
  }
  dispose() {
    for (const { mesh } of this.belt) {
      mesh.removeFromParent()
      if (mesh.geometry !== this.outer && mesh.geometry !== this.inner) mesh.geometry.dispose()
      mesh.dispose()
    }
    this.releaseLods()
  }
}
