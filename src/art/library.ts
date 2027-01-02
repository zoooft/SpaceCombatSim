import { asset } from '../assets'
import { BufferAttribute, Mesh, TextureLoader, LinearFilter } from 'three'
import type { BufferGeometry, Material, ShaderMaterial } from 'three'
import { ships, type ShipClass, type Side } from '../game/data'
import { makeCraft, type Airframe, type Fidelity } from './fighters'
import { PaintShop } from './materials'
import { boom, chaseHull } from './chaseHull'
import { outline } from './silhouettes'

/** Geometry and materials persist across launches, view changes and missions. */
export class Airframes {
  private trailing = new WeakMap<BufferGeometry, { wide: BufferGeometry; center: BufferGeometry }>()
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
  tail(mesh: BufferGeometry, kind: ShipClass, centered = false) {
    let geometry = this.trailing.get(mesh)
    if (!geometry) {
      const radius = ships[kind].radius
      const wide = chaseHull(mesh, radius)
      geometry = { wide, center: chaseHull(wide, radius, boom[kind]) }
      this.trailing.set(mesh, geometry)
    }
    return centered ? geometry.center : geometry.wide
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
    const rack = mesh.userData.rack as Float32Array | undefined
    if (rack) {
      surface.defines.GLIDERS = 1
      surface.uniforms.rack = { value: new Float32Array([rack[0], rack[rack.length - 1], 0]) }
    }
    const ranges = mesh.userData.mounts as Float32Array | undefined
    if (ranges) {
      surface.defines.MOUNTS = ranges.length / 4
      surface.uniforms.gunPorts = { value: ranges }
      surface.uniforms.gunAngles = { value: new Float32Array(ranges.length / 2) }
      parkTurrets(surface)
    }
    return new Mesh(mesh, surface)
  }
}

export function parkTurrets(surface: Material | Material[]) {
  const rack = (surface as ShaderMaterial).uniforms.rack?.value as Float32Array | undefined
  if (rack) {
    rack[1] = 1e6
    rack[2] = 0
  }
  const angles = (surface as ShaderMaterial).uniforms.gunAngles?.value as Float32Array | undefined
  if (!angles) return
  for (let i = 0; i < angles.length; i += 2) {
    angles[i] = 1
    angles[i + 1] = 0
  }
}

export async function coating(paint: PaintShop, kind: string, surfaces: BufferGeometry[]) {
  const path = `textures/${kind}`
  const [uv, ao] = await Promise.all([
    fetch(asset(path + '.uv'))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null),
    new TextureLoader().loadAsync(asset(path + '-ao.webp')).catch(() => null),
  ])
  // The mesh, panel coordinates and faction finish are procedural. Lose
  // only baked shadows when a host omits binary files or returns an HTML
  // fallback. The geometry tests still require exact vertex counts.
  const bytes = surfaces.reduce((sum, mesh) => sum + mesh.getAttribute('position').count * 4, 0)
  if (!ao || uv?.byteLength !== bytes) {
    ao?.dispose()
    console.warn('Using dynamic hull lighting without baked occlusion for ' + kind)
    return paint.make(false)
  }
  let offset = 0
  for (const mesh of surfaces) {
    const count = mesh.getAttribute('position').count * 2
    mesh.setAttribute('coatUV', new BufferAttribute(new Uint16Array(uv, offset, count), 2, true))
    offset += count * 2
  }
  const surface = paint.make(true, surfaces.length === 2)
  ao.flipY = false
  ao.generateMipmaps = false
  ao.minFilter = LinearFilter
  surface.uniforms.occlusion.value = ao
  return surface
}
