import { BufferGeometry, Vector3 } from 'three'

// In the regular trailing view the eye lies well above the engine axis.
// A fast roll, rear view or collision pull-in can leave this wedge. The
// unfiltered mesh is always used for those frames.
export function onTail(eye: Vector3, radius: number) {
  return (
    eye.z >= radius * 2.5 && Math.abs(eye.x) < eye.z * 0.24 && eye.y > eye.z * 0.035 && eye.y < eye.z * 0.5
  )
}

/**
 * Conservative index buffer for the chase view. A face can only contribute
 * when dot(eye-a,n) > 0 for a point a on its plane. Maximise over the wedge
 * by taking the extreme x/z and y/z in the direction of the normal. If the
 * resulting slope is negative, its maximum occurs at the near end z=2.5r.
 * Vertex data, UV seams and the high-resolution occlusion atlas stay shared.
 */
export function chaseHull(source: BufferGeometry, radius: number) {
  const a = new Vector3(),
    u = new Vector3(),
    v = new Vector3(),
    normal = new Vector3()
  const position = source.getAttribute('position')
  const indices = source.index!.array
  const kept: number[] = []
  for (let i = 0; i < indices.length; i += 3) {
    a.fromBufferAttribute(position, indices[i])
    u.fromBufferAttribute(position, indices[i + 1]).sub(a)
    v.fromBufferAttribute(position, indices[i + 2]).sub(a)
    normal.crossVectors(u, v).normalize()
    const slope = normal.z + 0.24 * Math.abs(normal.x) + (normal.y > 0 ? 0.5 : 0.035) * normal.y
    if (slope < 0 && slope * radius * 2.5 < a.dot(normal) - 0.0001) continue
    kept.push(indices[i], indices[i + 1], indices[i + 2])
  }
  const mesh = new BufferGeometry()
  for (const key of Object.keys(source.attributes)) mesh.setAttribute(key, source.getAttribute(key))
  mesh.setIndex(kept)
  mesh.boundingSphere = source.boundingSphere
  return mesh
}
