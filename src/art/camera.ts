import { Euler, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { type Battle } from '../game/battle'
import { type Craft, FORWARD, UP } from '../game/actors'
import { clamp, lerp, smooth } from '../game/data'
import { boom } from './chaseHull'
import { sphereCast } from '../game/aim'
import type { Effects } from './effects'

const offset = new Vector3(),
  focus = new Vector3()
const shake = new Euler()
const tiny = new Quaternion()
const axis = new Vector3(0, 0, 1)

function fov(cam: PerspectiveCamera, deg: number) {
  if (Math.abs(cam.fov - deg) > 0.008) {
    cam.fov = deg
    cam.updateProjectionMatrix()
  }
}

export class Chase {
  readonly origin = new Vector3()
  readonly dir = new Vector3()
  readonly facing = new Quaternion()
  readonly ship = new Quaternion()
  readonly up = new Vector3()
  readonly lagged = new Quaternion()
  private bank = 0
  private axialRoll = 0
  private distance = 1
  private generation = -1
  private station = 'pilot'
  private resetNeeded = true
  private lens = 61
  nose = false
  hidePilot = false
  rear = false
  constructor(
    readonly camera: PerspectiveCamera,
    readonly effects: Effects,
  ) {}
  reset() {
    this.resetNeeded = true
  }
  /** The camera trails steering slightly. Aim and lead symbology always use
   * the interpolated muzzle line, even on a heavily banked brake turn. */
  frame(b: Battle, t: number, dt: number, alpha: number) {
    const p = b.player,
      cam = this.camera
    this.sample(p, alpha)
    if (b.phase === 'warp' || b.phase === 'finale' || !b.live) {
      this.cinematic(b, t)
      this.resetNeeded = true
      return
    }
    if (!p.alive) {
      this.resetNeeded = true
      return
    }
    const gun = b.gunner
    const reset = this.resetNeeded || this.generation !== p.gen || this.station !== gun.seat
    this.station = gun.seat
    this.generation = p.gen
    this.resetNeeded = false
    if (gun.active) {
      this.hidePilot = true
      this.rear = false
      this.facing.slerpQuaternions(gun.previous, gun.facing, alpha)
      this.dir.copy(FORWARD).applyQuaternion(this.facing)
      this.up.copy(UP).applyQuaternion(this.facing)
      cam.position.copy(gun.mount).applyQuaternion(this.ship).add(this.origin).addScaledVector(this.up, 0.62)
      cam.quaternion.copy(this.facing)
      const zoom = gun.zoom ? 40 : 72
      const steady = b.settings.reducedMotion
      this.lens = reset || steady ? zoom : lerp(this.lens, zoom, smooth(12, dt))
      fov(cam, this.lens)
      if (!steady) {
        const power = (this.effects.shake * 0.012 + this.effects.recoil * 0.0036) * b.settings.shake
        cam.rotateX(Math.sin(t * 121) * power)
        cam.rotateY(Math.sin(t * 93) * power * 0.7)
      }
      cam.updateMatrixWorld()
      return
    }
    this.hidePilot = this.nose && !this.rear
    const speed = p.v.length() / p.spec.speed
    const steady = b.settings.reducedMotion
    const targetFov = steady
      ? this.hidePilot
        ? 69
        : 62
      : (this.hidePilot ? 68 : 57) + speed * 5 + (p.boosting ? 8 : 0) - b.flight.skid * 2
    this.lens = reset ? targetFov : lerp(this.lens, targetFov, smooth(5.82, dt))
    fov(cam, this.lens)
    if (reset) this.lagged.copy(this.facing)
    else this.lagged.slerp(this.facing, smooth(this.hidePilot ? 62 : 24, dt))
    this.bank =
      reset || steady ? 0 : lerp(this.bank, p.bank * (this.hidePilot ? 0.19 : 0.285), smooth(6.4, dt))
    cam.quaternion.copy(this.lagged)
    cam.rotateZ(this.bank + (this.hidePilot && !steady ? this.axialRoll : 0))
    if (this.rear) cam.rotateY(Math.PI)
    const boost = p.boosting ? 0.096 : 0.032
    const k = this.effects.shake
    const q = steady ? 0 : this.effects.recoil
    const strength = steady ? 0 : (0.0098 * k + 0.0008 * q + 0.006 * boost) * b.settings.shake
    shake.set(
      (Math.sin(t * 121) + 0.63 * Math.cos(t * 87)) * strength - 0.0019 * q * b.settings.shake,
      Math.sin(t * 93) * strength * 0.76,
      Math.cos(t * 61) * strength * 0.61,
      'YXZ',
    )
    cam.quaternion.multiply(tiny.setFromEuler(shake))
    if (this.hidePilot) {
      cam.position.copy(this.origin).addScaledVector(this.up, 0.83)
    } else {
      const length = boom[p.kind] * Math.max(1, 1.05 / cam.aspect)
      const pull = (steady ? 1.04 : 1 + 0.05 * clamp(speed) + q * 0.006) * length
      const height = (steady ? 0.242 : 0.254 - 0.016 * clamp(speed) + 0.009 * b.flight.skid) * length
      offset.set(0, height, pull).applyQuaternion(cam.quaternion)
      let clear = 1
      // Shorten the boom before it crosses a deck, drive or gun mount.
      for (const c of b.caps) {
        if (!c.active || c.p.distanceToSquared(this.origin) > (c.bound + pull) ** 2) continue
        clear = Math.min(clear, c.cast(this.origin, offset, 2.04))
        for (const socket of c.points)
          if (socket.alive && socket.system !== 'hangar') {
            clear = Math.min(clear, sphereCast(this.origin, offset, socket.p, socket.radius * 0.83 + 1.26))
          }
      }
      this.distance = reset ? clear : Math.min(clear, lerp(this.distance, clear, smooth(8, dt)))
      if (this.distance < 0.54) {
        // A close obstruction temporarily moves the view to the nose.
        this.hidePilot = true
        cam.position.copy(this.origin).addScaledVector(this.up, 0.86)
      } else cam.position.copy(this.origin).addScaledVector(offset, this.distance)
    }
    cam.updateMatrixWorld()
  }
  private sample(p: Craft, a: number) {
    this.origin.lerpVectors(p.previous, p.p, a)
    this.facing.slerpQuaternions(p.previousQ, p.q, a)
    this.dir.copy(FORWARD).applyQuaternion(this.facing)
    this.up.copy(UP).applyQuaternion(this.facing)
    const roll =
      p.lastRoll === 0 && p.roll === 0
        ? 0
        : p.lastRoll + Math.atan2(Math.sin(p.roll - p.lastRoll), Math.cos(p.roll - p.lastRoll)) * a
    this.axialRoll = roll
    this.ship.copy(this.facing).multiply(tiny.setFromAxisAngle(axis, lerp(p.lastBank, p.bank, a) + roll))
  }
  private cinematic(b: Battle, t: number) {
    const jump = b.phase === 'warp'
    const c = jump ? b.caps[1] : b.finale || b.caps[1]
    const cam = this.camera,
      s = b.elapsed
    const steady = b.settings.reducedMotion
    const azimuth = steady ? c.yaw - 1.19 : jump ? c.yaw - 1.39 + 0.136 * s : c.yaw - 1.01 - 0.095 * s
    const size = c.bound
    const radius = steady ? 1.98 : jump ? 1.91 - 0.081 * s : 1.74 + 0.102 * s
    const lift = c.station ? 0.84 : c.kind === 'corvette' ? 0.55 : 0.44
    cam.position
      .set(Math.sin(azimuth) * radius, lift + (steady ? 0.12 : 0.065 * s), Math.cos(azimuth) * radius)
      .multiplyScalar(size)
      .add(c.p)
    focus.copy(c.p)
    focus.y += size * (jump ? 0.07 : -s * s * 0.005)
    if (jump && !steady) focus.addScaledVector(offset.set(-c.s, 0, -c.c), size * clamp((s - 3) / 1.1) * 0.68)
    cam.up.copy(UP)
    cam.lookAt(focus)
    const k = steady ? 0 : this.effects.shake * b.settings.shake * 0.016
    cam.rotateX(k * Math.sin(t * 66))
    if (!steady) cam.rotateZ(0.062 + 0.014 * s + k * Math.sin(t * 51))
    const lens = steady
      ? 46
      : jump
        ? 46 + (s > 3.3 ? Math.sin(clamp((s - 3.3) / 1.47) * Math.PI) * 16 : 0)
        : 41 + Math.min(s * 0.5, 3.1)
    fov(cam, Math.max(lens, (lens * 1.15) / cam.aspect))
    cam.updateMatrixWorld()
  }
}
