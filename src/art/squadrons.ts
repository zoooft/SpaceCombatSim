import {
  Color,
  Frustum,
  Mesh,
  Object3D,
  Quaternion,
  type Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
} from 'three'
import type { Battle } from '../game/battle'
import { type Craft, droneOffset } from '../game/actors'
import { classes, clamp, lerp, type ShipClass } from '../game/data'
import { boom, centered, onTail } from './chaseHull'
import { Batch } from './batches'
import type { Chase } from './camera'
import type { Airframe } from './fighters'
import { Foundry, lit, metal } from './foundry'
import type { Airframes } from './library'
import type { Lights } from './light'
import { Payloads } from './payload'
import { Cockpit } from './cockpit'
import { barrierShader } from './materials'

const at = new Vector3(),
  q = new Quaternion(),
  end = new Vector3()
const tint = new Color(),
  obj = new Object3D(),
  temp = new Sphere()
const shieldBall = new SphereGeometry(1, 24, 16)
const lowBall = new SphereGeometry(1, 14, 10)

function droneFrame() {
  const f = new Foundry(2)
  f.loft(
    [
      [-1.82, 0, 0, 0.69, 0.66],
      [-0.39, 0, 0, 1.05, 0.87],
      [1.07, 0, 0, 0.76, 0.66],
    ],
    0xdce2ed,
    metal(0x293040),
    metal(0x141d2d),
  )
  f.mirror(() => {
    f.deck(0.851, 0, 0.45, 1.23, 0.217, 0.62, 0xed6210, 0x47515f)
    f.lathe(
      1.22,
      0.014,
      [
        [-0.64, 0.14],
        [0.24, 0.35],
        [1.16, 0.27],
      ],
      [0xa8bdd6, metal(0x354456), lit(0x79ffe4)],
      7,
    )
  })
  f.deck(0, 0.43, -0.48, 0.76, 0.085, 0.65, lit(0x3fffe4))
  return f.compile()
}

interface Squadron {
  near: Batch
  far: Batch
  small: Batch
  close: Airframe
  distant: Airframe
}
const droneGeo = droneFrame()

/** A ribbon records a small number of recent world-space samples. A respawn
 * invalidates its generation so trails can never bridge destroyed craft. */
class Ribbon {
  private generation = 0
  private history = Array.from({ length: 8 }, () => new Vector3())
  private idx = 0
  private at = 0
  sample(p: Craft, time: number) {
    if (p.gen !== this.generation || time - this.at > 0.19) {
      this.generation = p.gen
      this.idx = 0
      for (let i = 0; i < 8; i++) this.history[i].copy(p.p).addScaledVector(p.v, -0.061 * i)
      this.at = time
    }
    if (time - this.at < 0.058) return
    this.idx = (this.idx + 7) & 7
    this.history[this.idx].copy(p.p)
    this.at = time
  }
  draw(start: Vector3, l: Lights, color: number, r: number, power: number) {
    let prev = start
    for (let j = 1; j < 8; j++) {
      const next = this.history[(this.idx + j) & 7]
      const k = (8 - j) * 0.125
      l.draw(8, prev, next, r * (0.65 + k), r * (0.5 + k), color, power * k * k)
      prev = next
    }
  }
}

export class Squadrons {
  private list: Batch[] = []
  private wings: Record<ShipClass, Squadron>[] = []
  private drones: Batch
  private drops: Payloads
  private hero = new Mesh()
  private cockpit: Cockpit
  private flagship = new Mesh(shieldBall, barrierShader())
  private frames = {} as Partial<Record<ShipClass, Mesh>>
  private ribbons = Array.from({ length: 40 }, () => new Ribbon())
  visible = 0
  private focalLength = 1
  constructor(
    readonly library: Airframes,
    readonly scene: Scene,
  ) {
    this.cockpit = new Cockpit(scene, library.paint)
    this.drops = new Payloads(scene, library.paint)
    for (let i = 0; i < 2; i++) {
      const fleet = {} as Record<ShipClass, Squadron>
      for (const kind of classes) {
        const close = library.get(kind, i === 0 ? 0 : 1, 1)
        const distant = library.get(kind, i === 0 ? 0 : 1, 0)
        const near = new Batch(scene, close.mesh, library.paint.hull, 20, true)
        const far = new Batch(scene, distant.mesh, library.paint.cruise, 20, true)
        const small = new Batch(
          scene,
          library.outline(kind, i === 0 ? 0 : 1),
          library.paint.marking,
          20,
          true,
        )
        this.list.push(near, far, small)
        fleet[kind] = { near, far, small, close, distant }
      }
      this.wings.push(fleet)
    }
    this.drones = new Batch(scene, droneGeo, library.paint.hull, 2)
    this.list.push(this.drones)
    this.flagship.renderOrder = 2
    this.hero.visible = this.flagship.visible = false
    scene.add(this.hero, this.flagship)
  }
  async prepare(kind: ShipClass) {
    this.cockpit.prepare(kind)
    const high = (this.frames[kind] = await this.library.hero(kind))
    this.library.tail(high.geometry, kind)
    this.library.tail(this.library.get(kind, 0, 1).mesh, kind)
  }
  frame(
    game: Battle,
    cam: PerspectiveCamera,
    chase: Chase,
    f: Frustum,
    l: Lights,
    t: number,
    alpha: number,
    lite: boolean,
    height: number,
  ) {
    this.cockpit.frame(game, cam, (chase.nose && !chase.rear) || game.gunner.active)
    this.focalLength = height * 0.5 * cam.projectionMatrix.elements[5]
    for (const b of this.list) b.begin()
    this.drops.begin()
    this.visible = 0
    this.hero.visible = this.flagship.visible = false
    if (game.controlsEnabled) {
      for (const u of game.units) {
        if (!u.alive) continue
        if (u.player) {
          this.pilot(game, chase, l, t, lite)
          continue
        }
        temp.center.lerpVectors(u.previous, u.p, alpha)
        temp.radius = 3 * u.radius
        const ribbon = this.ribbons[u.id]
        if (!lite) ribbon.sample(u, game.time)
        if (!f.intersectsSphere(temp)) continue
        this.visible++
        this.aircraft(u, temp.center.distanceToSquared(cam.position), l, t, ribbon, alpha, lite)
      }
      this.bolts(game, f, l, alpha, lite, cam.position)
    }
    for (const b of this.list) b.end()
    this.drops.end()
  }
  private pilot(g: Battle, chase: Chase, l: Lights, t: number, lite: boolean) {
    const p = g.player
    const hero = this.hero
    const { kind } = p
    const high = this.frames[kind]
    const active = p.overdrive > 0 || g.flight.skim
    if (!chase.hidePilot) {
      hero.visible = true
      const frame = this.library.get(kind, 0, high && !lite ? 2 : 1)
      at.subVectors(chase.camera.position, chase.origin).applyQuaternion(q.copy(chase.ship).invert())
      hero.geometry = onTail(at, p.radius)
        ? this.library.tail(frame.mesh, kind, centered(at, boom[kind]))
        : frame.mesh
      hero.material = high && !lite ? high.material : this.library.paint.cruise
      if (high && !lite) {
        const paint = hero.material as ShaderMaterial
        paint.uniforms.power.value = active ? 1.9 : p.boosting ? 1.5 : 1.08
        paint.uniforms.damage.value = p.flash * 0.49
        if (paint.uniforms.rack) {
          const rack = paint.uniforms.rack.value as Float32Array
          rack[1] = frame.mesh.userData.rack[p.ammo]
          rack[2] = p.lock
        }
        if (paint.uniforms.gunAngles && this.rotateBattery(g, paint.uniforms.gunAngles.value))
          hero.geometry = frame.mesh
      }
      hero.position.copy(chase.origin)
      hero.quaternion.copy(chase.ship)
      hero.updateMatrixWorld()
      if (p.kind === 'gunship') this.vectoring(g, l, t)
      if (p.kind === 'gunship' || p.kind === 'bomber') {
        for (const gun of g.combat.guns) {
          const age = g.time - gun.time
          if (age > 0.084 || p.gen !== gun.gen) continue
          at.copy(gun.tip).applyMatrix4(hero.matrixWorld)
          l.hot(at, 1.61, 0x64d8ff, 1 - age * 11.86)
          l.flare(at, 4.82, 0x33afff, 0.86 - age * 10.2)
        }
      }
      const power = clamp(p.v.length() / p.spec.speed, 0.26, 1.8)
      l.engines(frame, hero, t, power, p.team === 1, true, p.boosting ? 10 : 0)
      if (active || p.fired)
        for (const gun of frame.guns) {
          at.set(...gun).applyMatrix4(hero.matrixWorld)
          l.glow(at, active ? 2.01 : 1.12, active ? 0x26ffcb : 0x10b7ff, active ? 0.78 : 0.53)
        }
      if (g.flight.skim) {
        l.glow(p.p, p.radius * 1.57, 0x6cedff, 0.28)
        l.flare(p.p, p.radius * 2.45, 0x72f7ff, 0.49)
      }
      const ball = this.flagship
      ball.geometry = lite ? lowBall : shieldBall
      ball.visible = p.brace > 0 || p.shieldFlash > 0.014 || (p.invuln > 0 && p.ttl > 0.21) || p.fieldCd > 1
      if (ball.visible) {
        ball.position.copy(chase.origin)
        ball.scale.set(1.36, 0.77, 1.52).multiplyScalar(p.radius)
        ball.quaternion.copy(chase.ship)
        const uniforms = ball.material.uniforms
        uniforms.time.value = t
        uniforms.pulse.value = p.shieldFlash
        uniforms.impact.value.copy(p.lastHitDir).applyQuaternion(q.copy(chase.ship).invert())
        uniforms.strength.value = p.shieldFlash > 0.01 ? 0.92 : p.fieldCd > 1 ? 0.52 : 0.31
        uniforms.tint.value.set(0.09, p.fieldCd > 1 ? 1 : 0.66, 1)
        if (p.brace > 0) {
          uniforms.strength.value = 0.89 + 0.12 * Math.sin(t * 12)
          uniforms.tint.value.set(0.92, 0.58, 0.18)
        }
      }
    }
    if (g.has('drones'))
      for (let i = 0; i < 2; i++) {
        const a = p.ttl * 1.31 + Math.PI * i
        droneOffset(obj.position, p, i).applyQuaternion(chase.ship).add(chase.origin)
        obj.quaternion.copy(chase.ship)
        obj.rotateZ(0.32 * Math.sin(a))
        obj.updateMatrixWorld()
        this.drones.push(obj.matrixWorld)
        for (let side = -1; side <= 1; side += 2) {
          at.set(1.22 * side, 0.01, 1.14).applyMatrix4(obj.matrixWorld)
          end.set(1.22 * side, 0.01, 4.43).applyMatrix4(obj.matrixWorld)
          l.glow(at, 1.21, 0x13ffc7, 0.84)
          l.draw(3, at, end, 0.42, 0.13, 0x19ffd8, 1.4)
        }
      }
  }
  private rotateBattery(g: Battle, angles: Float32Array) {
    let active = false
    for (let i = 0; i < angles.length / 2; i++) {
      const gun = g.combat.guns[i],
        age = g.time - gun.time
      const weight = gun.gen === g.player.gen ? clamp((0.81 - age) * 3.1) : 0
      if (weight > 0) active = true
      const yaw = gun.yaw * weight * weight * (3 - 2 * weight)
      angles[i * 2] = Math.cos(yaw)
      angles[i * 2 + 1] = Math.sin(yaw)
    }
    // A slewing barrel can expose faces normally culled by the chase wedge.
    return active
  }
  private vectoring(g: Battle, l: Lights, t: number) {
    const p = g.player,
      m = this.hero.matrixWorld
    const power = clamp(Math.abs(g.inputs.roll))
    if (power > 0.017) {
      const sign = g.inputs.roll > 0 ? -1 : 1
      at.set(sign * 12.239, -0.443, -3.014).applyMatrix4(m)
      end.set(sign * (13.38 + power * 4), -0.443, -3.014).applyMatrix4(m)
      l.draw(3, at, end, 1.28, 0.27, 0x20eafc, power * 1.46)
      l.glow(at, 4.91, 0x18ffea, power * 0.75)
      l.hot(at, 1.9, 0x90efff, power)
    }
    if (p.fieldCd > 0 || p.brace > 0 || p.screenCd > 2.53) {
      at.set(0, 5.37, 3.51).applyMatrix4(m)
      const flash = p.brace > 0 ? 0xff9742 : 0x31ffda
      l.glow(at, 7.2, flash, 0.55 + 0.18 * Math.sin(t * 9.6))
      l.flare(at, 9.434, flash, 0.71)
      if (p.fieldCd > 0 || p.brace > 0) {
        for (let i = 0; i < 3; i++) {
          const angle = t * 4 + i * 2.094
          end.set(Math.cos(angle) * 2.33, 5.172, 3.51 + Math.sin(angle) * 2.33).applyMatrix4(m)
          l.hot(end, 0.71, flash, 0.8)
          l.ray(at, end, 0.31, flash, 0.47)
        }
      }
    }
  }
  private aircraft(u: Craft, d2: number, l: Lights, t: number, ribbon: Ribbon, alpha: number, lite: boolean) {
    const projected = (this.focalLength * u.radius) / Math.max(1, Math.sqrt(d2))
    const detail = projected > (lite ? 30 : 23)
    const wing = this.wings[u.team][u.kind]
    const batch = detail ? wing.near : projected < (lite ? 12 : 6) ? wing.small : wing.far
    const frame = detail ? wing.close : wing.distant
    const color = u.elite ? 0xff942e : u.team ? 0xff1d32 : 0x18c2ff
    obj.position.copy(temp.center)
    obj.quaternion.slerpQuaternions(u.previousQ, u.q, alpha)
    obj.rotateZ(lerp(u.lastBank, u.bank, alpha) + u.roll)
    obj.updateMatrixWorld()
    const brightness = 1 + u.flash * 1.61 + (u.overdrive > 0 ? 0.37 : 0)
    tint.setRGB(brightness, brightness, brightness)
    if (u.elite) tint.setRGB(brightness * 0.81, brightness * 1.31, brightness * 0.573)
    else if (u.ace) tint.setRGB(brightness * 1.44, brightness * 0.91, brightness * 0.82)
    // A sub-pixel silhouette is conveyed by the same engine glow and trail.
    // The pilot and all 39 AI entities continue to simulate at full rate.
    if (!lite || projected > 2.5 || u.ace || u.kind === 'gunship') batch.push(obj.matrixWorld, tint)
    if (d2 < 930 * 930 && (!lite || projected > 4.7)) {
      l.engines(frame, obj, t, u.throttle, !!u.team, detail, detail ? 16 : 0)
    }
    const fwd = u.kind === 'gunship' ? 11 : 6
    at.set(0, 0, fwd).applyMatrix4(obj.matrixWorld)
    if (!lite && d2 < 940 ** 2) ribbon.draw(at, l, color, u.radius * 0.131, u.boosting ? 0.78 : 0.51)
    else {
      end.copy(at).addScaledVector(u.v, -0.31)
      l.draw(4, at, end, u.radius * 0.38, u.radius * 0.18, color, 0.67)
    }
    l.glow(at, u.radius * (d2 > 760 ** 2 ? 2.2 : 0.93), color, 0.67)
    if (u.elite && d2 < 1110 ** 2) {
      // Twin outriders distinguish a Talon trail from ordinary red drives.
      for (let s = -1; s <= 1; s += 2) {
        at.set(s * 3.883, 0.59, 5.163).applyMatrix4(obj.matrixWorld)
        end.set(s * 4.383, 0.59, u.boosting ? 23.202 : 16.34).applyMatrix4(obj.matrixWorld)
        l.draw(4, at, end, 1.447, 0.258, 0xff9d1a, 1.32)
        l.hot(at, 2.12, 0xffc142, 0.889)
      }
    }
    if (u.shieldFlash > 0) {
      l.ring(obj.position, u.radius * (1.98 - 0.65 * u.shieldFlash), color, u.shieldFlash * 0.64)
      l.glow(obj.position, u.radius * 2.45, color, 0.71 * u.shieldFlash)
    }
    if (u.overdrive > 0 || u.fieldCd > 1)
      l.glow(obj.position, u.radius * 2.54, u.team ? 0xff5a34 : 0x4fffc8, 0.38)
    if (u.fired) {
      at.set(0, 0.1, -fwd).applyMatrix4(obj.matrixWorld)
      l.hot(at, u.radius * 0.74, color, 0.98)
    }
  }
  private bolts(b: Battle, f: Frustum, l: Lights, alpha: number, lite: boolean, eye: Vector3) {
    for (const m of b.ordnance.active) {
      if (!m.active) continue
      const mode = m.mode
      const laser = mode === 'laser' || mode === 'turret' || mode === 'lance' || mode === 'ion'
      temp.center.lerpVectors(m.prev, m.p, alpha)
      temp.radius = laser ? 51 : 84
      if (!f.intersectsSphere(temp)) continue
      const origin = temp.center
      if (m.ballistic) {
        this.drops.draw(m, eye, l, origin, alpha, lite)
        continue
      }
      const w = m.size
      const color = m.team
        ? laser
          ? 0xff2939
          : 0xff7041
        : mode === 'ion'
          ? 0x4effdd
          : laser
            ? 0x24caff
            : 0x94e7ff
      if (laser) {
        const time = m.player ? 0.029 : 0.038
        end.copy(origin).addScaledVector(m.v, -Math.min(time, m.age))
        l.draw(2, origin, end, w, w * 0.8, color, 1.22)
        if (!lite || m.player) l.draw(2, origin, end, w * 3.21, w * 2.73, color, 0.25)
        if (mode === 'lance') l.hot(origin, 8.7, 0xffffff, 1.3)
      } else {
        const flak = mode === 'flak'
        end.copy(origin).addScaledVector(m.v, -Math.min(flak ? 0.071 : 0.17, m.age))
        l.draw(4, origin, end, w * 2.12, w * 0.88, color, 1.18)
        l.hot(origin, w * 1.87, color, 1.36)
        l.glow(origin, w * 4.8, color, flak ? 0.52 : 0.73)
        if (!lite && !flak) l.flare(origin, w * 6.56, color, 0.81)
      }
    }
  }
  dispose() {
    for (const batch of this.list) batch.dispose()
    this.drops.dispose()
    this.cockpit.dispose()
    this.flagship.material.dispose()
    this.hero.removeFromParent()
    this.flagship.removeFromParent()
  }
}
