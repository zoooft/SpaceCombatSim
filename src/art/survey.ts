import {
  Color,
  Mesh,
  OrthographicCamera,
  Scene,
  Vector2,
  Vector3,
  type BufferGeometry,
  type ShaderMaterial,
  type WebGLRenderer,
} from 'three'
import type { Capital, Hardpoint } from '../game/capital'
import { clamp } from '../game/data'
import { twinBank } from './hardware'
import type { Capitals } from './capitals'

const screen = new Vector2(),
  axis = new Vector3()
const local = new Vector3()
const initial = {
  dreadnought: [1.94, 0.66],
  corvette: [2.22, 0.48],
  carrier: [2.48, 0.67],
  atlas: [2.23, 0.51],
  citadel: [2.69, 0.66],
}

/** Orthographic inspection of the same mesh buffers used in combat. Only
 * the transforms live here. The library owns every geometry and material. */
export class Survey {
  private readonly scene = new Scene()
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 1, 35000)
  private readonly axes: Vector3[] = []
  readonly outward = new Vector3()
  private skin?: ShaderMaterial
  private yaw = 0
  private pitch = 0
  zoom = 1
  private selected: Hardpoint
  readonly pins: { x: number; y: number; point: Hardpoint }[]
  ppm = 1

  constructor(
    readonly ship: Capital,
    yard: Capitals,
    refresh: () => void,
  ) {
    this.scene.background = new Color(0x071320)
    this.selected = ship.find('shield')!
    this.pins = ship.points.map((point) => ({ x: 0, y: 0, point }))
    this.reset()
    const hull = yard.yard.hull(ship).map((g: BufferGeometry) => {
      const m = new Mesh(g, yard.paint.hull)
      this.scene.add(m)
      return m
    })
    // Fit the projected silhouette at every angle. Compute a small set
    // of support points once, rather than scanning the plated mesh on drag.
    const dir = new Vector3()
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      for (let j = -4; j <= 4; j++) {
        const e = (j * Math.PI) / 8
        dir.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))
        const extent = new Vector3()
        let best = -Infinity
        for (const g of yard.yard.hull(ship, true)) {
          const v = g.getAttribute('position')
          for (let n = 0; n < v.count; n++) {
            local.fromBufferAttribute(v, n)
            const d = local.dot(dir)
            if (d > best) {
              extent.copy(local)
              best = d
            }
          }
        }
        this.axes.push(extent)
      }
    }
    for (const p of ship.points) {
      const m = new Mesh(yard.yard.part(twinBank(p) ? 'pairedDrive' : p.system, p.team), yard.paint.hull)
      m.position.copy(p.local)
      m.scale.setScalar(p.radius)
      if (p.system === 'hangar')
        m.rotation.y = ship.station
          ? Math.PI
          : ship.kind === 'corvette' || ship.kind === 'dreadnought'
            ? Math.PI / 2
            : 0
      if (p.ventral) m.rotation.z = Math.PI
      if (p.system === 'battery') m.rotation.y = Math.PI * 0.05
      this.scene.add(m)
    }
    void yard.plated(ship).then((skin) => {
      this.skin = skin
      for (const m of hull) m.material = skin
      refresh()
    })
  }
  reset() {
    ;[this.yaw, this.pitch] = initial[this.ship.kind]
    this.zoom = 1
  }
  orbit(yaw: number, pitch: number) {
    this.yaw += yaw
    this.pitch = clamp(this.pitch + pitch, -1.51, 1.51)
  }
  magnify(factor: number) {
    this.zoom = clamp(this.zoom * factor, 1, 9)
  }
  get plated() {
    return !!this.skin
  }
  get point() {
    return this.selected
  }
  set point(p: Hardpoint) {
    if (p.cap !== this.ship) return
    this.selected = p
    if (this.zoom > 1.05) this.focus()
  }
  private focus() {
    const p = this.point,
      c = this.ship
    // Look into the thrusters from astern and into the bay through its
    // flight path. A top-down inspection would show plating over both.
    if (p.system === 'engine') {
      this.yaw = p.local.x < 0 ? -0.24 : 0.24
      this.pitch = 0.21
    } else if (p.system === 'hangar') {
      this.yaw = c.station ? 0.18 : c.kind === 'corvette' || c.kind === 'dreadnought' ? -1.78 : 2.99
      this.pitch = 0.09
    } else {
      this.yaw = p.local.x < 0 ? -2.26 : 2.26
      this.pitch = p.ventral ? -0.91 : c.station && p.system === 'core' ? 1.29 : 0.77
    }
    this.zoom = clamp(c.bound / (p.radius * 8), 2.1, 6.5)
  }
  inspect() {
    if (this.zoom > 1.05) this.reset()
    else this.focus()
  }
  nearest(x: number, y: number) {
    let best = 22 * 22,
      point: Hardpoint | undefined
    for (const pin of this.pins) {
      const d = (x - pin.x) ** 2 + (y - pin.y) ** 2
      if (d < best) {
        best = d
        point = pin.point
      }
    }
    return point
  }
  bearing() {
    const a = this.yaw,
      e = this.pitch
    return this.outward.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
  }
  render(renderer: WebGLRenderer, bounds: DOMRect) {
    const cam = this.cam,
      { width: w, height: h } = bounds
    if (w <= 0 || h <= 0) return
    cam.position.copy(this.bearing()).multiplyScalar(13500)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    const inverse = cam.matrixWorldInverse
    let left = Infinity,
      right = -Infinity,
      top = -Infinity,
      bottom = Infinity
    function fit(v: Vector3, r = 0) {
      axis.copy(v).applyMatrix4(inverse)
      left = Math.min(left, axis.x - r)
      right = Math.max(right, axis.x + r)
      top = Math.max(top, axis.y + r)
      bottom = Math.min(bottom, axis.y - r)
    }
    for (const v of this.axes) fit(v)
    for (const p of this.ship.points) fit(p.local, 1.2 * p.radius)
    const density = (this.ppm = Math.min((0.9 * w) / (right - left), (0.73 * h) / (top - bottom)) * this.zoom)
    const follow = clamp((this.zoom - 1) * 1.24)
    axis.copy(this.point.local).applyMatrix4(inverse)
    const x = (left + right) * 0.5 * (1 - follow) + axis.x * follow
    const y = (top + bottom) * 0.5 * (1 - follow) + axis.y * follow
    cam.left = x - (w * 0.5) / density
    cam.right = x + (w * 0.5) / density
    cam.top = y + (h * 0.5) / density
    cam.bottom = y - (h * 0.5) / density
    cam.updateProjectionMatrix()
    for (const pin of this.pins) {
      axis.copy(pin.point.local).project(cam)
      pin.x = (axis.x + 1) * w * 0.5
      pin.y = (1 - axis.y) * h * 0.5
    }
    const u = this.skin?.uniforms
    if (u?.marks) {
      u.marks.value = 0
      u.rupture.value = 0
    }
    // The renderer's logical size changes with the resolution budget. Restore
    // its full viewport before returning to the ship turntable or flight.
    renderer.getSize(screen)
    const sx = screen.x / innerWidth,
      sy = screen.y / innerHeight
    renderer.setViewport(bounds.left * sx, (innerHeight - bounds.bottom) * sy, w * sx, h * sy)
    try {
      renderer.render(this.scene, cam)
    } finally {
      renderer.setViewport(0, 0, screen.x, screen.y)
    }
  }
}
