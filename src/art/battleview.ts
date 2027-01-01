import { Frustum, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three'
import type { Battle } from '../game/battle'
import type { Level } from '../game/data'
import type { Airframes } from './library'
import type { Space } from './space'
import { Capitals, Formation } from './capitals'
import { Squadrons } from './squadrons'
import { Chase } from './camera'
import { Debris } from './debris'
import { Effects } from './effects'
import { signals } from './signals'

const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
const light = {
  1: [
    vec(-0.65, 0.86, 0.31),
    vec(1.16, 1.05, 0.9),
    vec(0.29, 0.69, 1.25),
    vec(0.59, 0.78, 1.07),
    vec(0.14, 0.22, 0.34),
  ],
  2: [
    vec(-0.73, 0.45, -0.23),
    vec(1.47, 1.08, 0.71),
    vec(0.9, 0.59, 0.44),
    vec(0.59, 0.66, 0.98),
    vec(0.19, 0.139, 0.138),
  ],
  3: [
    vec(0.14, 0.92, 0.35),
    vec(0.91, 1.04, 1.23),
    vec(0.78, 0.53, 1.29),
    vec(0.74, 0.7, 1.03),
    vec(0.16, 0.11, 0.26),
  ],
  4: [
    vec(0.69, 0.32, -0.22),
    vec(1.73, 0.81, 0.54),
    vec(0.39, 0.65, 0.92),
    vec(0.76, 0.76, 0.99),
    vec(0.25, 0.119, 0.129),
  ],
} satisfies Record<Level, Vector3[]>
const horizon = {
  1: [0.012, -0.025, 0.02, 1],
  2: [-0.119, -0.055, -0.06, 0.93],
  3: [-0.211, 0.072, 0.11, 0.94],
  4: [-0.224, -0.07, 0.04, 1],
}

export class BattleView {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(61, 1, 0.56, 29500)
  readonly chase: Chase
  readonly fleet: Formation
  readonly squadrons: Squadrons
  readonly debris: Debris
  readonly frustum = new Frustum()
  readonly projection = new Matrix4()
  constructor(
    readonly battle: Battle,
    readonly frames: Airframes,
    readonly yard: Capitals,
    readonly sky: Space,
    readonly effects: Effects,
  ) {
    this.chase = new Chase(this.camera, effects)
    this.squadrons = new Squadrons(frames, this.scene)
    this.fleet = new Formation(yard, this.scene)
    this.debris = new Debris(battle.level, frames.paint, this.scene)
    this.scene.add(effects.gas.mesh, effects.lights.mesh)
  }
  async init() {
    // Portrait wingspans could leave both carriers outside a phone screen
    // on launch. Choose a bearing once and leave steering to the pilot.
    const b = this.battle,
      p = b.player,
      t = p.target
    const aim = Math.min(0.84, Math.max(0, (1.17 - this.camera.aspect) * 1.43))
    if (aim && t?.alive && b.time === 0) {
      const along = p.p.clone().addScaledVector(p.dir, t.p.distanceTo(p.p)).lerp(t.p, aim)
      const speed = p.v.length()
      p.aimAt(along.x, along.y, along.z)
      p.v.copy(p.dir).multiplyScalar(speed)
      p.snapshot()
    }
    await Promise.all([
      this.fleet.init(this.battle.caps),
      this.squadrons.prepare(this.battle.player.kind),
      this.sky.load(this.battle.level),
    ])
  }
  enter() {
    const level = this.battle.level
    const [sun, key, rim, fill, fog] = light[level]
    this.frames.paint.light(sun, key, rim, fill, fog, level === 4 ? 1.21 : 1.12)
    const [pitch, yaw, bank] = horizon[level]
    this.sky.root.rotation.set(pitch, yaw, bank)
    this.scene.add(this.sky.root)
    this.chase.reset()
  }
  resize(aspect: number) {
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
  frame(t: number, dt: number, alpha: number, height: number, ratio: number, lite: boolean) {
    const b = this.battle,
      c = this.camera,
      e = this.effects,
      l = e.lights
    this.frames.paint.tick(t)
    this.sky.tick(t, ratio, horizon[b.level][3], lite)
    this.chase.frame(b, t, dt, alpha)
    this.projection.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projection)
    e.lite = lite
    l.begin()
    this.fleet.frame(t, this.frustum, l, lite, c.position, b.encounter.radius)
    signals(b, l, t, lite)
    this.squadrons.frame(b, c, this.chase, this.frustum, l, t, alpha, lite, height)
    this.debris.draw(b, l, lite, this.frustum)
    e.draw(this.frustum, c.position)
    l.endFrame(height)
  }
  dispose() {
    this.squadrons.dispose()
    this.fleet.dispose()
    this.debris.dispose()
    this.effects.dispose()
  }
}
