import { InstancedMesh, Mesh, Points, ShaderMaterial, Texture, type Object3D } from 'three'

/** Retire all listeners that still own buffers in a lost WebGL context.
 * A Three dispose event releases GPU handles only. Vertex arrays, pixels
 * and transforms survive, so the next render can upload the same scene.
 * Run during loss, while the obsolete handles still belong to this context. */
export function releaseBindings(root?: Object3D) {
  root?.traverse((node) => {
    if (node instanceof InstancedMesh) node.dispose()
    if (!(node instanceof Mesh || node instanceof Points)) return
    node.geometry.dispose()
    const material = node.material
    if (!(material instanceof ShaderMaterial)) return
    for (const { value } of Object.values(material.uniforms)) {
      if (value instanceof Texture) value.dispose()
    }
    material.dispose()
  })
}
