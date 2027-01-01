import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  type BufferGeometry,
  type Material,
  type Matrix4,
  type Scene,
} from 'three'

const neutral = new Color(1, 1, 1)
/** A palette + transform stream for one model. Callers do sphere culling
 * before writing, so an empty batch costs no draw and no GPU upload. */
export class Batch {
  readonly mesh: InstancedMesh
  // Three clears updateRanges after upload. Retain the range objects so
  // each frame only changes the prefix length in this transform stream.
  private transforms = { start: 0, count: 0 }
  private colors = { start: 0, count: 0 }
  constructor(scene: Scene, geometry: BufferGeometry, material: Material, limit: number, tinted = false) {
    const node = (this.mesh = new InstancedMesh(geometry, material, limit))
    node.instanceMatrix.setUsage(DynamicDrawUsage)
    if (tinted) {
      node.setColorAt(0, neutral)
      node.instanceColor!.setUsage(DynamicDrawUsage)
    }
    node.frustumCulled = false
    node.count = 0
    scene.add(node)
  }
  begin() {
    this.mesh.count = 0
  }
  push(matrix: Matrix4, color?: Color) {
    const i = this.mesh.count++
    this.mesh.setMatrixAt(i, matrix)
    if (this.mesh.instanceColor) this.mesh.setColorAt(i, color || neutral)
  }
  end() {
    const m = this.mesh
    if (!(m.visible = !!m.count)) return
    this.transforms.count = m.count * 16
    m.instanceMatrix.updateRanges[0] = this.transforms
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) {
      this.colors.count = m.count * 3
      m.instanceColor.updateRanges[0] = this.colors
      m.instanceColor.needsUpdate = true
    }
  }
  dispose() {
    this.mesh.removeFromParent()
    // Ownership of the geometry and material stays with the asset library.
    this.mesh.dispose()
  }
}
