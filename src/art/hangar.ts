import {
  CanvasTexture,
  DoubleSide,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  type ShaderMaterial,
} from 'three'
import { Foundry, lit, metal, trim, windowLight } from './foundry'
import { type Airframes, parkTurrets } from './library'
import type { Space } from './space'
import { ServiceView, type Fitting } from './service'
import { Lights } from './light'
import { clamp, random, smooth, type Level, type ShipClass } from '../game/data'

const cinder = 0xb04c26,
  ceramic = 0x5b6a78,
  iron = 0x313c50,
  ink = 0x121e2b
const recess = trim(0x04090e),
  alloy = metal(0x1d2531),
  titanium = metal(0x6a7988)
const strip = lit(0x9fe6ff),
  blue = lit(0x21c5ff),
  caution = lit(0xff7419),
  white = lit(0xffe2cb)
const windows = windowLight(0x6a8999)
const sun = new Vector3(-0.34, 0.83, 0.49),
  key = new Vector3(1.04, 1.12, 1.16)
const rim = new Vector3(0.29, 0.91, 1.51),
  fill = new Vector3(0.52, 0.69, 0.99),
  fog = new Vector3(0.04, 0.07, 0.13)
const at = new Vector3()
const benchSun = new Vector3(-0.194, -0.119, 0.975)
const lamp = new Vector3()
const scaling: Record<ShipClass, number> = { interceptor: 1.03, strike: 1, bomber: 0.9, gunship: 0.57 }

/** High-contrast industrial ribs, cranes and a real open pressure door frame.
 * Small repeats compile into one static model rather than a node per brace. */
function building() {
  const f = new Foundry(10.5)
  f.deck(0, -0.56, 0, 88, 1, 84, alloy, recess, 0)
  f.deck(0, 20.7, 0, 86, 1.64, 94, iron, alloy, 0)
  f.deck(0, 1.05, -34, 88, 2.88, 6, iron, ink, 0)
  f.deck(0, 2.41, -30.91, 72, 0.069, 0.24, blue, blue, 0)
  f.deck(0, 18, -34, 88, 4, 6, alloy, iron, 0)
  f.deck(0, 15.96, -31.12, 72, 0.124, 0.31, strip, strip, 0)
  f.mirror(() => {
    f.deck(32, 9, -33, 32, 23, 5.91, metal(0x3b4656), ink, 0.1)
    for (let i = 0; i < 6; i++) {
      const z = 28 - i * 10.72
      f.deck(23, 9, z, 2.2, 22, 2.9, iron, alloy, 0.13)
      f.deck(21.79, 10.1, z, 0.32, 18, 2.17, ceramic, iron, 0.09)
      f.deck(21.59, 9, z, 0.53, 8, 0.272, alloy, blue, 0)
      f.deck(24, 2.6, z, 3.67, 4.7, 9.84, titanium, ink, 0)
      f.deck(25, 7.7, z, 2.83, 7.9, 8.16, iron, alloy, 0)
      f.deck(23, 6.8, z, 1.94, 0.89, 8.11, alloy, windows, 0)
      f.deck(23, 9.1, z, 2.1, 1.37, 8.11, iron, windows, 0)
      f.deck(23, 8.5, z, 2.3, 0.31, 8.11, ink, recess, 0)
      f.deck(23, 4.2, z, 2.4, 0.11, 6.26, white, white, 0)
      f.deck(21.83, 1.9, z, 2, 0.84, 7.12, alloy, cinder, 0)
      for (let j = 0; j < 6; j++)
        f.deck(19.51 + j * 0.42, 17 + j * 0.22, z, 0.21, 2.41, 0.23, metal(0x2d3d4d), alloy, 0)
      f.loft(
        [
          [z - 1.45, 12.74, 18.21, 18.3, 1.1],
          [z - 0.41, 12.74, 18.21, 18.3, 1.78],
          [z + 0.61, 12.74, 18.21, 18.3, 1.39],
        ],
        titanium,
        ink,
        alloy,
      )
      f.deck(13.86, 17.39, z, 9.4, 0.156, 0.492, strip, strip, 0)
      f.pipe([23.17, 12.9, z], [14, 18.64, z], 0.6, alloy, 7)
      f.pipe([22.42, 12, z], [17, 17.63, z], 0.291, ceramic, 7)
      f.pipe([22.4, 12.6, z], [16, 17.84, z], 0.079, strip, 5)
      f.pipe([23, 4.7, z - 3.5], [23, 6, z - 3.5], 0.08, titanium, 4)
    }
    for (let j = 0; j < 4; j++) {
      const x = 16.11 + 0.73 * j,
        z = -31.06 + j * 1.07
      f.deck(x, 8.1, z, 1.11, 19, 1.16, iron, j % 2 ? ink : ceramic, 0.11)
      f.deck(x - 0.63, 8.43, z, 0.161, 13.69, 0.36, j === 0 ? blue : alloy, j === 0 ? blue : alloy, 0)
      f.deck(x, 7.92, z + 0.6, 0.92, 4.71, 0.11, ceramic, j % 2 ? iron : cinder, 0)
      for (let i = 0; i < 7; i++) {
        f.deck(x, 2.04 + i * 0.23, z + 0.64, 0.93, 0.118, 0.18, alloy, ink, 0)
      }
    }
    f.pipe([16.23, 10.3, -30.5], [11.81, 16.32, -30.5], 1.18, iron, 8)
    f.pipe([15.98, 10.1, -29.65], [11.67, 16.05, -29.65], 0.22, blue, 6)
    for (let j = 0; j < 5; j++) {
      f.deck(2.68 + j * 2.74, 15.53, -30.2, 1.88, 0.76, 2.13, alloy, ink, 0.12)
      f.deck(2.68 + j * 2.74, 15.48, -29.11, 1.49, 0.145, 0.096, strip, strip, 0)
      f.deck(2.68 + j * 2.74, 1.66, -30.6, 1.78, 2.96, 0.68, iron, ink, 0.03)
      f.deck(2.68 + j * 2.74, 2.91, -30.23, 0.67, 0.082, 0.097, caution, caution, 0)
    }
    // Retracted service gantry and gantry cab.
    const X = 13.83
    f.deck(X, 7.16, -15, 2.41, 14.9, 3.16, ink, alloy, 0.13)
    f.deck(X - 1.23, 7.2, -15, 0.24, 14.48, 1.72, ceramic, cinder, 0)
    f.deck(X - 1.38, 7.2, -15, 0.118, 13.91, 0.44, ink, titanium, 0)
    f.deck(X, 9.17, -14.1, 3.12, 3.61, 3.19, iron, alloy, 0.12)
    f.deck(X, 9.24, -12.5, 2.86, 0.61, 0.58, alloy, windows, 0)
    for (let j = 0; j < 5; j++) {
      f.deck(X - 0.88 + j * 0.45, 7.96, -12.43, 0.23, 0.126, 0.44, caution, caution, 0)
      f.deck(X + 0.17, 1.67 + j * 0.91, -13.44, 1.48, 0.175, 0.162, ink, ceramic, 0)
    }
    f.pipe([X + 0.14, 11.42, -13.3], [7.1, 15.8, -12.12], 0.51, iron)
    f.pipe([X - 0.14, 10.19, -13.3], [7.1, 15.48, -12.12], 0.31, cinder)
    f.deck(7.34, 15.38, -12.01, 3.36, 1.33, 2.42, ceramic, ink, 0.09)
    f.deck(7.28, 14.7, -12.01, 2.76, 0.12, 1.09, strip, strip, 0)
    f.deck(5.68, 14.94, -10.96, 0.54, 0.13, 0.216, caution, caution, 0)
    // Catwalk on the far side of the lift.
    f.deck(15, 0.38, -10.18, 11.46, 0.95, 1.91, alloy, recess, 0.11)
    f.pipe([8.99, 1.64, -10.47], [20.09, 1.64, -10.47], 0.04, cinder)
    for (let i = 0; i < 11; i++) f.deck(i + 9.6, 1.26, -10.47, 0.082, 1.06, 0.09, cinder, cinder, 0)
    // Launch lane inset lamps.
    for (let j = 0; j < 18; j++) {
      const z = -29 + j * 2.3
      f.deck(7.53, 0.021, z, 0.17, 0.022, 1.45, strip, strip, 0)
      f.deck(7.95, 0.02, z, 0.19, 0.03, 1.45, cinder, alloy, 0)
    }
  })
  f.deck(0, 15.61, -29.84, 2.21, 0.82, 2.76, iron, ink, 0)
  f.deck(0, 15.39, -28.29, 1.64, 0.125, 0.31, caution, caution, 0)
  f.lathe(
    0,
    0,
    [
      [-1.1, 11.33],
      [0.03, 11.33],
      [0.16, 11.13],
      [0.21, 10.74],
      [0.21, 10.54],
      [0.21, 10.05],
    ],
    [ink, alloy, cinder, metal(0x354657), strip, iron],
    64,
    true,
  )
  return f.compile()
}

/** Rotary catapult markings are baked at startup. */
function pad() {
  const canvas = document.createElement('canvas')
  const res = 1536
  canvas.width = canvas.height = res
  const c = canvas.getContext('2d')!
  const rng = random(147)
  c.translate(768, 768)
  function ring(r: number, width: number, ink: string, start = 0, span = 2 * Math.PI) {
    c.strokeStyle = ink
    c.lineWidth = width
    c.beginPath()
    c.arc(0, 0, r, start, start + span)
    c.stroke()
  }
  c.fillStyle = '#1d2d40'
  c.beginPath()
  c.arc(0, 0, 767, 0, Math.PI * 2)
  c.fill()
  const steps = [0, 130, 308, 415, 576, 656, 693, 744, 766]
  for (let i = 1; i < steps.length; i++) {
    const radius = (steps[i] + steps[i - 1]) * 0.5,
      width = steps[i] - steps[i - 1]
    const n = i < 2 ? 8 : i < 5 ? 16 : 48
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n
      const k = (rng() * 8) | 0
      ring(
        radius,
        width - 5,
        'rgb(' + (31 + k) + ',' + (51 + k) + ',' + (66 + k) + ')',
        a,
        (0.997 * Math.PI * 2) / n,
      )
      ring(steps[i] - 4, 1, '#546b86', a, 5.89 / n)
      if (!(j % 4)) ring(radius - 7, 2.8, '#9fb6c4', a, 0.36 / n)
    }
  }
  ring(584, 12, '#cc622d')
  ring(653, 1.1, '#8dabb9')
  ring(11, 3, '#709baf')
  ring(445, 3.2, '#96aec7')
  for (let j = 0; j < 48; j++) {
    const a = (Math.PI * j) / 24
    c.save()
    c.rotate(a)
    c.fillStyle = '#050c16'
    c.fillRect(701, -24, 29, 48)
    c.fillStyle = j % 3 === 0 ? '#b1ecff' : '#75869d'
    c.fillRect(709, -15, 8, 30)
    c.fillStyle = '#c4d6d9'
    c.fillRect(604, -2, j % 3 ? 13 : 32, 4)
    if (!(j % 6)) {
      c.fillStyle = '#a8bbd0'
      c.font = '700 18px monospace'
      c.fillText('RW 0' + (j / 6 + 1), 460, -11)
      c.fillStyle = '#080f15'
      c.fillRect(457, 8, 87, 12)
      c.fillRect(457, 23, 87, 7)
    }
    c.restore()
  }
  const shadow = c.createRadialGradient(0, 0, 31, 0, 0, 551)
  shadow.addColorStop(0, '#020914fa')
  shadow.addColorStop(0.62, '#010617b9')
  shadow.addColorStop(1, '#01091600')
  c.fillStyle = shadow
  c.fillRect(-610, -610, 1220, 1220)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = 'srgb'
  tex.anisotropy = 4
  const floor = new Mesh(
    new PlaneGeometry(20.08, 20.08),
    new MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = 0.222
  floor.renderOrder = 1
  return floor
}

export class Hangar {
  readonly inspection = new ServiceView()
  private lighting = 0
  private homeAngles = new Euler(0, 0, 0, 'ZXY')
  readonly camera = new PerspectiveCamera(42, 1, 0.22, 990)
  readonly scene = new Scene()
  private turntable = new Group()
  private lights = new Lights(172)
  private kind: ShipClass = 'strike'
  private ship?: Mesh
  private seq = 0
  private yaw = 0
  private pitch = 0
  private fast = 0
  private lift = 0
  private shift = 0
  private ring: Mesh
  dragging = false
  constructor(
    readonly library: Airframes,
    readonly sky: Space,
  ) {
    const deck = library.paint.make(false)
    deck.defines.BAY = 1
    const bay = new Mesh(building(), deck)
    this.ring = pad()
    this.scene.add(this.turntable, this.lights.mesh, bay, this.ring)
  }
  async prepare(kind: ShipClass, level: Level) {
    await Promise.all([this.select(kind), this.sky.load(level)])
  }
  async select(kind: ShipClass) {
    const n = ++this.seq
    const ship = await this.library.hero(kind)
    if (n !== this.seq) return
    if (this.ship) this.turntable.remove(this.ship)
    this.kind = kind
    this.inspection.reset()
    this.ship = ship.clone()
    this.turntable.add(this.ship)
    parkTurrets(this.ship.material)
    this.ship.scale.setScalar(scaling[kind])
    ;(ship.material as ShaderMaterial).uniforms.damage.value = 0
    ;(ship.material as ShaderMaterial).uniforms.power.value = 0.84
    this.yaw = 0
    this.pitch = 0
    this.fast = 0
    this.lift = 1
  }
  enter() {
    this.library.paint.light(sun, key, rim, fill, fog, 1.06)
    this.scene.add(this.sky.root)
    this.sky.root.rotation.set(0.099, 0.24, 0.053)
    this.dragging = false
  }
  drag(x: number, y: number) {
    this.yaw += x * 0.009
    this.fast = clamp(x * 0.003, -0.09, 0.09)
    this.pitch = clamp(this.pitch + y * 0.005, -0.36, 0.51)
  }
  resize(aspect: number) {
    const portrait = aspect < 1.09
    this.camera.aspect = aspect
    this.camera.fov = portrait
      ? (2 * Math.atan((0.3839 * Math.max(42.8, 29.8 / aspect)) / 33.2) * 180) / Math.PI
      : 42
    if (portrait) this.camera.setViewOffset(aspect * 1000, 1000, 0, 199, aspect * 1000, 1000)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }
  frame(t: number, dt: number, ratio: number, height: number, fitting: Fitting = 0, reduced = false) {
    const cam = this.camera
    const a = cam.aspect
    const portrait = a < 1.09
    const z = portrait ? 33.2 : clamp(46.8 / a, 26.9, 43)
    const yaw = 2.329 + this.yaw + 0.155 * Math.sin(t * 0.28) - this.lift * 0.29
    this.inspection.home.setFromEuler(
      this.homeAngles.set(0.072 + this.pitch * 0.38, yaw, 0.034 * Math.sin(t * 0.37) + this.pitch),
    )
    const focus = this.inspection.orient(this.turntable, this.kind, fitting, dt, reduced)
    const rise = focus * 5.32
    const underside =
      this.kind !== 'interceptor' && (fitting === 2 || (fitting === 3 && this.kind !== 'gunship'))
    this.lighting += ((underside ? 1 : 0) - this.lighting) * (reduced ? 1 : smooth(9.6, dt))
    this.library.paint.light(
      lamp.lerpVectors(sun, benchSun, this.lighting),
      key,
      rim,
      fill,
      fog,
      1.06 + this.lighting * 0.21,
    )
    const width = z * 0.7678 * a
    const aim = 4.17 + rise
    this.ship?.scale.setScalar(scaling[this.kind] * (portrait ? 0.93 : 1))
    this.shift = portrait ? 0 : -width * 0.12
    // Let the inspection cradle rise while the camera stays under the
    // gantry. Keep orbit radius fixed as the elevation changes.
    const liftAngle = 0.315 - focus * 0.172
    cam.position.set(this.shift, aim + z * liftAngle, z * Math.sqrt(1 - liftAngle * liftAngle))
    cam.lookAt(this.shift, aim, 0)
    cam.updateMatrixWorld()
    const l = this.lights
    this.library.paint.tick(t)
    this.sky.tick(t, ratio, 0.73)
    this.lift += -this.lift * smooth(9, dt)
    if (!this.dragging) {
      this.yaw += this.fast * dt * 51
      this.fast += -this.fast * smooth(6.41, dt)
    }
    this.turntable.position.set(0, 4.04 + rise + 0.103 * Math.sin(t * 0.98) - this.lift * 1.2, 0)
    this.ring.rotation.z = -this.turntable.rotation.y
    this.turntable.updateMatrixWorld()
    if (this.ship && fitting) this.inspection.project(this.ship, cam)
    l.begin()
    if (this.ship)
      l.engines(this.library.get(this.kind, 0, 2), this.ship, t, 0.11, false, false, 0, scaling[this.kind])
    for (let s = -1; s <= 1; s += 2) {
      at.set(s * 5.68, 14.94, -10.73)
      l.flare(at, 3.45, 0xff9a32, 0.97)
      l.glow(at, 1.4, 0xff6309, 0.89)
      for (let j = 0; j < 5; j++) {
        at.set((2.68 + j * 2.74) * s, 15.46, -28.85)
        l.glow(at, 4.46, 0x70c9ff, 0.61)
        l.flare(at, 6.44, 0x7ddaff, 0.69)
        at.set((2.68 + j * 2.74) * s, 2.93, -30.08)
        l.flare(at, 2.75, 0xff7433, 0.98)
        l.glow(at, 2.39, 0xff660a, 0.84)
      }
      for (let j = 0; j < 9; j++) {
        at.set(7.53 * s, 0.196, -26.2 + j * 2.3)
        l.glow(at, 1.02, 0x138eff, 0.6)
      }
      at.set(15.973 * s, 8.521, -29.988)
      l.glow(at, 6.45, 0x15adff, 0.29)
    }
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4 + this.turntable.rotation.y
      at.set(Math.sin(angle) * 10.37, 0.256, Math.cos(angle) * 10.37)
      l.glow(at, 2.5, 0x26b8ff, 0.31)
    }
    l.endFrame(height)
  }
}
