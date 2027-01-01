import { asset } from '../assets'
import { BufferAttribute, Mesh, TextureLoader, LinearFilter, type Texture } from 'three'
import type { BufferGeometry } from 'three'
import { ships, type ShipClass, type Side } from '../game/data'
import { makeCraft, type Airframe, type Fidelity } from './fighters'
import { PaintShop } from './materials'
import { chaseHull } from './chaseHull'
import { outline } from './silhouettes'

/** Geometry and materials persist across launches, view changes and missions. */
export class Airframes {
  private trailing = new WeakMap<BufferGeometry, BufferGeometry>()
  private cache = new Map<string, Airframe>()
  private profiles = new Map<string, BufferGeometry>()
  private detailed = new Map<ShipClass, Promise<Mesh>>()
  constructor(readonly paint: PaintShop) {}
  get(kind: ShipClass, side: Side, lod: Fidelity) {
    const id = kind + side + lod
    let frame = this.cache.get(id)
    if (!frame) {
      frame = makeCraft(kind, side, lod)
      this.cache.set(id, frame)
    }
    return frame
  }
  tail(mesh: BufferGeometry, kind: ShipClass) {
    let geometry = this.trailing.get(mesh)
    if (!geometry) {
      geometry = chaseHull(mesh, ships[kind].radius)
      this.trailing.set(mesh, geometry)
    }
    return geometry
  }
  outline(kind: ShipClass, side: Side) {
    const key = kind + side
    let geometry = this.profiles.get(key)
    if (!geometry) {
      geometry = outline(kind, side)
      this.profiles.set(key, geometry)
    }
    return geometry
  }
  async hero(kind: ShipClass) {
    let flight = this.detailed.get(kind)
    if (!flight) {
      flight = this.load(kind)
      this.detailed.set(kind, flight)
    }
    return flight
  }
  private async load(kind: ShipClass) {
    const { mesh } = this.get(kind, 0, 2)
    const surface = await coating(this.paint, kind, [mesh])
    return new Mesh(mesh, surface)
  }
}

export async function coating(paint: PaintShop, kind: string, surfaces: BufferGeometry[]) {
  const path = `textures/${kind}`
  const [uv, ao] = await Promise.all([
    fetch(asset(path + '.uv')).then((r) => r.arrayBuffer()),
    new TextureLoader().loadAsync(asset(path + '-ao.webp')),
  ])
  let offset = 0
  for (const mesh of surfaces) {
    const count = mesh.getAttribute('position').count * 2
    mesh.setAttribute('coatUV', new BufferAttribute(new Uint16Array(uv, offset, count), 2, true))
    offset += count * 2
  }
  if (uv.byteLength !== offset) throw Error('Rebake occlusion for ' + kind + ' with scripts/occlusion.ts')
  const surface = paint.make(true)
  ao.flipY = false
  ao.generateMipmaps = false
  ao.minFilter = LinearFilter
  surface.uniforms.occlusion.value = ao as Texture
  return surface
}
