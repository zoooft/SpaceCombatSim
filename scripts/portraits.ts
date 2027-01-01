import { Euler, Mesh, Quaternion, Vector3, WebGLRenderer } from 'three'
import { Battle } from '../src/game/battle'
import type { Level, ShipClass } from '../src/game/data'
import { BattleView } from '../src/art/battleview'
import { Effects } from '../src/art/effects'
import { Airframes } from '../src/art/library'
import { PaintShop } from '../src/art/materials'
import { Capitals } from '../src/art/capitals'
import { Space } from '../src/art/space'

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
const paint = new PaintShop(),
  library = new Airframes(paint),
  sky = new Space(),
  yard = new Capitals(paint)
const w = 680,
  h = 1160
renderer.setSize(w, h)
document.body.appendChild(renderer.domElement)
const axis = new Quaternion()
const config = [
  { orientation: -0.33, elevation: 0.34, distance: 1310, bank: -0.23, sky: [0.27, 0.26, 0.11], lift: 0.05 },
  { orientation: 0, elevation: 0.33, distance: 1810, bank: 0.19, sky: [-0.075, -0.052, -0.31], lift: 0.04 },
  { orientation: -0.51, elevation: 0.79, distance: 1630, bank: -0.43, sky: [0.12, 0.025, 0.31], lift: 0.009 },
  { orientation: -0.18, elevation: 0.29, distance: 1380, bank: 0.31, sky: [0.087, 0.32, 0.13], lift: 0.04 },
]
async function compose(level: Level, overrides = {}) {
  const setup = { ...config[level - 1], ...overrides }
  const b = new Battle(level),
    c = b.enemy,
    e = new Effects()
  const view = new BattleView(b, library, yard, sky, e)
  await view.init()
  view.enter()
  view.resize(w / h)
  const { camera: cam } = view
  const { orientation: yaw, elevation: el, distance: radius, bank } = setup
  const focus = level === 2 ? new Vector3(0, 0, -500) : c.p
  cam.position
    .set(Math.cos(el) * Math.sin(yaw), Math.sin(el), Math.cos(el) * Math.cos(yaw))
    .multiplyScalar(radius)
    .add(focus)
  cam.lookAt(focus.clone().add(new Vector3(0, setup.lift * radius, 0)))
  cam.rotateZ(bank)
  cam.fov = 65
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  axis.setFromEuler(new Euler(...(setup.sky as [number, number, number])))
  sky.root.quaternion.copy(cam.quaternion).multiply(axis)
  sky.tick(2, 1.5, 1)
  view.projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  view.frustum.setFromProjectionMatrix(view.projection)
  b.atlas.visible = false
  for (const cap of b.caps) cap.shield = 0
  if (level === 1) {
    b.caps[2].p.set(-228, 595, -1256)
    b.caps[2].yaw = 1.07
    b.caps[2].recompute()
  }
  if (level === 2) {
    c.p.set(-193, -149, -234)
    c.yaw = 2.21
    c.recompute()
    const d = b.caps[2]
    d.p.set(197, 135, -922)
    d.yaw = 2.33
    d.recompute()
  }
  if (level === 4) b.caps[2].visible = false
  const lights = e.lights
  lights.begin()
  view.fleet.frame(2, view.frustum, lights)
  function flight(
    x: number,
    y: number,
    d: number,
    rot: number,
    roll: number,
    kind: ShipClass = 'strike',
    side: 0 | 1 = 0,
  ) {
    const frame = library.get(kind, side, 1)
    const mesh = new Mesh(frame.mesh, paint.hull)
    view.scene.add(mesh)
    mesh.position.set(x * d, y * d, -d).applyMatrix4(cam.matrixWorld)
    mesh.rotation.set(0.22, rot, roll, 'ZXY')
    mesh.quaternion.premultiply(cam.quaternion)
    mesh.updateMatrixWorld()
    lights.engines(frame, mesh, 0, 1.12, !!side, true, 53)
  }
  if (level === 1) {
    flight(0.062, -0.23, 77, 0.61, 0.21)
    flight(0.21, -0.198, 141, 0.65, 0.19, 'interceptor')
    flight(-0.12, 0.23, 155, -1.43, -0.25, 'interceptor', 1)
  } else if (level === 2) {
    flight(-0.106, 0.212, 126, -1.2, -0.38, 'gunship')
    flight(0.081, 0.228, 204, -0.99, -0.34, 'bomber')
  } else if (level === 3) {
    flight(-0.139, -0.146, 92, -0.27, -0.71, 'bomber')
    flight(-0.191, -0.023, 167, -0.33, -0.65, 'strike')
  } else {
    flight(0.205, 0.18, 124, 1.01, 0.21, 'interceptor', 1)
    flight(0.013, 0.214, 215, 0.86, 0.26, 'interceptor', 1)
    flight(-0.053, -0.19, 84, -0.72, -0.47, 'strike')
  }
  lights.endFrame(h)
  renderer.render(view.scene, cam)
  const data = renderer.domElement.toDataURL('image/webp', 0.91)
  view.dispose()
  return data
}
Object.assign(window, { compose })
