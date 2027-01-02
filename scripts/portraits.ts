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
  { orientation: -0.38, elevation: 0.52, distance: 5790, bank: -0.23, sky: [0.27, 0.26, 0.11], lift: 0.05 },
  { orientation: 0, elevation: 0.33, distance: 2800, bank: 0.19, sky: [-0.075, -0.052, -0.31], lift: 0.04 },
  { orientation: -0.51, elevation: 0.67, distance: 3620, bank: -0.43, sky: [0.12, 0.025, 0.31], lift: 0.009 },
  { orientation: 0.22, elevation: 0.24, distance: 5900, bank: 0.15, sky: [0.087, 0.32, 0.13], lift: 0.04 },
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
    b.caps[2].p.set(-261, 659, -1940).applyMatrix4(cam.matrixWorld)
    b.caps[2].holding = false
    b.caps[2].yaw = 1.07
    b.caps[2].recompute()
  }
  if (level === 2) {
    c.p.set(-243, -333, 59)
    c.yaw = 2.71
    c.recompute()
    const d = b.caps[2]
    d.p.set(413, 238, -1193)
    d.yaw = 2.72
    d.recompute()
  }
  if (level === 4) b.caps[2].visible = false
  const lights = e.lights
  lights.begin()
  view.fleet.frame(2, view.frustum, lights)
  async function flight(
    x: number,
    y: number,
    d: number,
    rot: number,
    roll: number,
    kind: ShipClass = 'strike',
    side: 0 | 1 = 0,
  ) {
    const frame = library.get(kind, side, 2)
    const mesh = side ? new Mesh(frame.mesh, paint.hull) : (await library.hero(kind)).clone()
    view.scene.add(mesh)
    mesh.position.set(x * d, y * d, -d).applyMatrix4(cam.matrixWorld)
    mesh.rotation.set(0.22, rot, roll, 'ZXY')
    mesh.quaternion.premultiply(cam.quaternion)
    mesh.updateMatrixWorld()
    lights.engines(frame, mesh, 0, 1.12, !!side, true, 53)
  }
  if (level === 1) {
    await flight(0.062, -0.23, 77, 0.61, 0.21)
    await flight(0.21, -0.198, 141, 0.65, 0.19, 'interceptor')
    await flight(-0.12, 0.23, 155, -1.43, -0.25, 'interceptor', 1)
  } else if (level === 2) {
    await flight(-0.093, 0.282, 108, -0.76, -0.69, 'gunship')
    await flight(0.105, 0.296, 171, -0.79, -0.45, 'bomber')
  } else if (level === 3) {
    await flight(-0.148, -0.14, 79, -0.27, -0.71, 'bomber')
    await flight(-0.191, -0.023, 167, -0.33, -0.65, 'strike')
  } else {
    await flight(0.205, 0.18, 124, 1.01, 0.21, 'interceptor', 1)
    await flight(0.013, 0.214, 215, 0.86, 0.26, 'interceptor', 1)
    await flight(-0.105, -0.177, 65, -0.81, -0.47, 'strike')
  }
  // Incoming fire passes across the frame at different depths. Define
  // each tracer in camera space and let Three test it against actual hulls.
  const screen = (x: number, y: number, d: number) =>
    new Vector3(x * d, y * d, -d).applyMatrix4(cam.matrixWorld)
  const bolt = (x: number, y: number, d: number, dx: number, dy: number, hostile: boolean, width = 1) => {
    const color = hostile ? 0xff2416 : 0x22bcff
    const a = screen(x, y, d)
    const z = hostile ? 0.92 : 1.09
    const b = screen(x + dx, y + dy, d * z)
    lights.ray(a, b, width * d * 0.0041, color, 1.55)
    lights.glow(b, d * 0.023 * width, color, 0.72)
    lights.hot(b, d * 0.0053 * width, color, 0.92)
  }
  if (level === 1) {
    bolt(-0.246, 0.044, 252, 0.071, -0.045, true)
    bolt(-0.18, 0.055, 680, 0.049, -0.032, true, 0.84)
    bolt(-0.057, -0.164, 166, -0.056, 0.037, false, 0.73)
    bolt(-0.076, -0.184, 166, -0.056, 0.037, false, 0.73)
    bolt(0.257, 0.19, 639, -0.085, -0.051, true, 0.6)
  } else if (level === 2) {
    bolt(0.293, 0.022, 548, -0.096, 0.058, true)
    bolt(0.252, 0.008, 552, -0.056, 0.033, true, 0.67)
    bolt(0.151, 0.194, 150, 0.071, -0.056, false, 0.89)
    bolt(-0.29, 0.054, 324, 0.096, -0.052, false)
    bolt(0.131, -0.194, 285, -0.052, 0.04, true, 0.78)
  } else if (level === 3) {
    bolt(-0.085, 0.041, 357, 0.078, 0.066, false, 0.92)
    bolt(-0.101, 0.069, 378, 0.067, 0.052, false, 0.82)
    bolt(0.248, 0.147, 446, -0.076, -0.053, true)
    bolt(0.21, 0.151, 466, -0.039, -0.028, true, 0.52)
    bolt(-0.18, 0.239, 507, 0.054, -0.021, true, 0.73)
  } else {
    bolt(0.224, 0.057, 558, -0.059, -0.07, true, 0.71)
    bolt(0.305, 0.047, 389, -0.104, -0.117, true, 1.26)
    bolt(-0.168, 0.097, 253, 0.061, -0.064, true, 0.83)
    bolt(-0.028, -0.086, 164, 0.057, 0.058, false, 0.89)
    bolt(0.002, -0.123, 162, 0.054, 0.056, false, 0.84)
  }
  paint.tick(2)
  lights.endFrame(h)
  renderer.render(view.scene, cam)
  const data = renderer.domElement.toDataURL('image/webp', 0.91)
  view.dispose()
  return data
}
Object.assign(window, { compose })
