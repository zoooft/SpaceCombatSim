import type { Section } from './capital'

/**
 * Local-space bounding volume hierarchy for the static structure of one
 * capital ship. The cut is always between neighbouring sections. A contact
 * exactly on a seam therefore keeps the same surface normal and priority as
 * a linear walk in shipyard order. Neither turns nor thrust require refits.
 */
export type HullNode = {
  x: number
  y: number
  z: number
  hx: number
  hy: number
  hz: number
  start: number
  end: number
  skip: number
}
export function indexHull(sections: readonly Section[]) {
  const nodes: HullNode[] = []
  function build(start: number, end: number) {
    const node = { x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 0, start, end, skip: 0 }
    nodes.push(node)
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity
    for (let i = start; i < end; i++) {
      const box = sections[i],
        p = box.center,
        h = box.half
      const a = Math.abs(box.c),
        b = Math.abs(box.s)
      const dx = a * h.x + b * h.z,
        dz = b * h.x + a * h.z
      minX = Math.min(minX, p.x - dx)
      minY = Math.min(minY, p.y - h.y)
      minZ = Math.min(minZ, p.z - dz)
      maxX = Math.max(maxX, p.x + dx)
      maxY = Math.max(maxY, p.y + h.y)
      maxZ = Math.max(maxZ, p.z + dz)
    }
    // Leave a sub-millimetre margin for points on shared planes.
    node.x = (maxX + minX) * 0.5
    node.y = (maxY + minY) * 0.5
    node.z = (maxZ + minZ) * 0.5
    node.hx = (maxX - minX) * 0.5 + 1e-6
    node.hy = (maxY - minY) * 0.5 + 1e-6
    node.hz = (maxZ - minZ) * 0.5 + 1e-6
    if (end - start > 6) {
      node.end = start
      const split = (start + end) >>> 1
      build(start, split)
      build(split, end)
    }
    // Depth-first layout. A miss skips this branch without a traversal
    // stack or a temporary array in the physics loop.
    node.skip = nodes.length
  }
  if (sections.length) build(0, sections.length)
  return nodes
}
