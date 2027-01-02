import { Euler, Quaternion, Vector3, type Group, type Mesh, type PerspectiveCamera } from 'three'
import { type ShipClass, smooth } from '../game/data'

// Local inspection points on the actual weapons, magazines and emitters.
// Yaw and elevation are in camera space so the pilot sees the underside
// of the ship when inspecting an ejector, even after a manual drag.
export type Fitting = 0 | 1 | 2 | 3
type Pose = [number, number, number, number, number, number]
const views: Record<ShipClass, Pose[]> = {
  strike: [
    [-3.92, -0.11, -6.25, 2.54, -0.192, -0.09],
    [-5.01, -0.83, -1.74, 2.26, -0.89, -0.23],
    [-5.7, -0.83, -1.12, 2.84, -1.179, -0.06],
  ],
  interceptor: [
    [-3.58, 0.22, -6.89, 2.53, -0.025, -0.13],
    [-1.264, 1.22, 2.832, 0.701, 0.54, 0.11],
    [-2.46, 0.56, 5.92, 0.433, -0.09, -0.191],
  ],
  bomber: [
    [-1.78, -0.06, -9.36, 2.482, -0.208, -0.15],
    [-6.12, -2.34, -2.156, 2.39, -1.037, -0.202],
    [0, -2.84, -0.51, 2.764, -1.256, 0.174],
  ],
  gunship: [
    [-4.47, -0.87, -14.31, 2.557, -0.097, -0.157],
    [-7.56, -0.86, -9.55, 2.348, -0.453, -0.116],
    [0, 5.26, 3.51, 0.8, 0.566, 0.17],
  ],
}

export class ServiceView {
  readonly pin = new Vector3()
  readonly home = new Quaternion()
  private destination = new Quaternion()
  private tilt = new Euler(0, 0, 0, 'ZXY')
  private framing = 0
  private initialized = false
  reset() {
    this.initialized = false
    this.framing = 0
  }
  orient(model: Group, kind: ShipClass, index: Fitting, dt: number, reduced: boolean) {
    const w = reduced ? 1 : smooth(9.6, dt)
    if (!this.initialized) {
      model.quaternion.copy(this.home)
      this.initialized = true
    }
    if (index) {
      const [x, y, z, yaw, pitch, bank] = views[kind][index - 1]
      this.pin.set(x, y, z)
      this.destination.setFromEuler(this.tilt.set(pitch + 0.151, yaw, bank))
    } else this.destination.copy(this.home)
    if (!index && this.framing < 0.0001) {
      this.framing = 0
      model.quaternion.copy(this.home)
    } else {
      model.quaternion.slerp(this.destination, w)
      this.framing += ((index ? 1 : 0) - this.framing) * w
    }
    return this.framing
  }
  project(ship: Mesh, cam: PerspectiveCamera) {
    this.pin.applyMatrix4(ship.matrixWorld).project(cam)
  }
}
