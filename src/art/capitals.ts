import {
  type BufferGeometry,
  Color,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector3,
} from 'three'
import type { Capital, Hardpoint, HullType } from '../game/capital'
import { PULSE_LIMIT } from '../game/encounter'
import { clamp } from '../game/data'
import { Batch } from './batches'
import { coating } from './library'
import { barrierShader, type PaintShop } from './materials'
import { Shipyard, type Part } from './shipyard'
import type { Lights } from './light'

const at = new Vector3(),
  tip = new Vector3(),
  center = new Vector3()
const socket = new Matrix4(),
  mat = new Matrix4()
const temp = new Sphere()
const color = new Color()
const sphere = new SphereGeometry(1, 44, 26)
const lowSphere = new SphereGeometry(1, 24, 14)
const kinds: Part[] = ['shield', 'engine', 'core', 'armor', 'bridge', 'battery', 'defense', 'hangar', 'wreck']
type Racks = Record<Part, Batch>
interface Display {
  c: Capital
  group: Group
  halves: Mesh<BufferGeometry, ShaderMaterial>[]
  detail: BufferGeometry[]
  coarse: BufferGeometry[]
  skin: ShaderMaterial
  bubble: Mesh<SphereGeometry, ShaderMaterial>
}

/** Long-lived plated hulls. Two identical fleet carriers share one atlas. */
export class Capitals {
  private surfaces = new Map<HullType, Promise<ShaderMaterial>>()
  readonly yard = new Shipyard()
  constructor(readonly paint: PaintShop) {}
  plated(c: Capital) {
    let result = this.surfaces.get(c.kind)
    if (!result) {
      result = coating(this.paint, c.kind, this.yard.hull(c))
      this.surfaces.set(c.kind, result)
    }
    return result
  }
}

export class Formation {
  readonly displays: Display[] = []
  private racks: Racks[] = []
  private batches: Batch[] = []
  constructor(
    readonly library: Capitals,
    readonly scene: Scene,
  ) {}
  async init(fleet: Capital[]) {
    const caps = this.library
    for (let i = 0; i < 4; i++) {
      const coarse = i >= 2,
        team = i % 2
      const racks = {} as Racks
      for (const kind of kinds) {
        const geo = caps.yard.part(kind, team ? 1 : 0, coarse)
        racks[kind] = new Batch(this.scene, geo, coarse ? caps.paint.cruise : caps.paint.hull, 36, true)
        this.batches.push(racks[kind])
      }
      this.racks[i] = racks
    }
    for (const c of fleet) {
      const group = new Group()
      const detail = caps.yard.hull(c),
        coarse = caps.yard.hull(c, true)
      const halves = detail.map((geo) => new Mesh(geo, caps.paint.hull))
      const bubble = new Mesh(sphere, barrierShader())
      bubble.renderOrder = 1
      bubble.scale.copy(c.shieldSize)
      bubble.material.uniforms.tint.value.set(c.team ? 1 : 0.085, c.team ? 0.15 : 0.64, c.team ? 0.21 : 1)
      group.add(...halves, bubble)
      this.displays.push({ c, group, halves, bubble, detail, coarse, skin: caps.paint.hull })
      this.scene.add(group)
    }
    await Promise.all(
      this.displays.map(async (d) => {
        const skin = await caps.plated(d.c)
        d.skin = skin
      }),
    )
  }
  frame(t: number, frustum: Frustum, lights: Lights, lite = false, eye?: Vector3, radius = 0) {
    for (const b of this.batches) b.begin()
    for (const d of this.displays) {
      const { group, c, bubble, halves } = d
      temp.center.copy(c.p)
      const front = c.station && radius > 0 && !c.sinking
      temp.radius = front ? Math.max(radius, c.bound) : c.bound
      group.visible = c.visible && (!!c.jump || !!c.sinking || frustum.intersectsSphere(temp))
      if (!group.visible) continue
      group.position.copy(c.p)
      group.rotation.y = c.yaw
      if (c.jump) this.warp(c, group, lights)
      if (c.sinking) {
        const s = c.sinking
        const crack = 0.017 * s + 0.17 * clamp((s - 2.3) / 3)
        for (let i = 0; i < 2; i++) {
          const sign = i * 2 - 1
          halves[i].position.set(crack * c.bound * 0.58 * sign, -s * s * (i ? 9 : 5), sign * crack * c.bound)
          halves[i].rotation.set(-sign * crack * 0.93, sign * crack * 0.79, crack * (i ? 1.69 : -1.42))
          halves[i].scale.setScalar(1 - 0.64 * clamp((s - 3.11) / 3) ** 2)
        }
      }
      for (let i = 0; i < halves.length; i++) {
        halves[i].geometry = lite ? d.coarse[i] : d.detail[i]
        halves[i].material = lite ? this.library.paint.cruise : d.skin
      }
      bubble.geometry = lite ? lowSphere : sphere
      group.updateMatrixWorld()
      const flux = bubble.material.uniforms
      bubble.visible = front || ((c.shield > 0 || c.warded) && !c.sinking && !c.jump)
      if (front) {
        bubble.scale.setScalar(radius)
        flux.time.value = t
        flux.front.value = clamp((PULSE_LIMIT - radius) * 0.011)
      } else if (bubble.visible) {
        bubble.scale.copy(c.shieldSize)
        flux.front.value = 0
        flux.time.value = t
        flux.strength.value = (c.warded ? 0.53 : 0.75 + (0.25 * c.shield) / c.maxShield) * (lite ? 0.64 : 1)
        flux.pulse.value = c.shieldFlash
        flux.impact.value.copy(c.impact)
      }
      for (const p of c.points) {
        temp.center.copy(p.p)
        temp.radius = p.radius * 2
        if (c.sinking > 3.01 || (!(c.sinking || c.jump) && !frustum.intersectsSphere(temp))) continue
        const scale = lite ? 10 : 68
        const lod = eye && eye.distanceToSquared(p.p) > (p.radius * scale) ** 2
        this.part(p, d, t, lights, !!lod)
      }
    }
    for (const b of this.batches) b.end()
  }
  private part(p: Hardpoint, d: Display, t: number, lights: Lights, low: boolean) {
    const c = p.cap,
      x = p.local
    const type: Part = p.hp <= 0 ? 'wreck' : p.system === 'core' && !c.coreOpen ? 'armor' : p.system
    const r = p.radius
    const friendly = !p.team || p.hacked > 0
    const beam = friendly ? 0x00cdff : 0xff311c
    const flare = friendly ? 0x59fcff : 0xff7133
    const half = d.halves[x.x > 0 || (x.x === 0 && x.z > 0) ? 1 : 0]
    let yaw = p.bearing
    if (type === 'battery') yaw = Math.atan2(p.p.x, p.p.z - 1390) - c.yaw + (p.team ? 0 : Math.PI)
    if (type === 'hangar')
      yaw = c.station ? Math.PI : c.kind === 'corvette' || c.kind === 'dreadnought' ? Math.PI / 2 : 0
    socket.makeRotationY(yaw).scale(at.setScalar(r)).setPosition(x)
    mat.multiplyMatrices(half.matrixWorld, socket)
    const tint = 1 + p.flash * 0.78
    color.setRGB(tint, tint, tint)
    if (p.hacked > 0) color.setRGB(0.51, 1.79, 1.84)
    const rack = this.racks[c.team + (low ? 2 : 0)]
    rack[type].push(mat, color)
    if (c.sinking) return
    if (type === 'core' && c.gate < 1) {
      // The spent reactor cap retracts into its collar. It vanishes below
      // deck just before the guide lights finish their sweep inward.
      const k = c.gate * c.gate * (3 - 2 * c.gate)
      socket.makeRotationY(k * 2.61).scale(at.set(r * (1 - 0.24 * k), r * (1 - 0.66 * k), r * (1 - 0.24 * k)))
      socket.setPosition(x.x, x.y - k * 1.04 * r, x.z)
      rack.armor.push(mat.multiplyMatrices(half.matrixWorld, socket), color)
      socket.makeTranslation(x.x, x.y, x.z).scale(at.setScalar(r))
      mat.multiplyMatrices(half.matrixWorld, socket)
    }
    switch (type) {
      case 'shield': {
        center.set(0, 0.54, 0).applyMatrix4(mat)
        lights.glow(center, r * 2.22, beam, 0.78 + 0.16 * Math.sin(t * 6.5 + p.id))
        lights.flare(center, r * 3.06, flare, 0.74)
        if (c.shieldFlash > 0.02 && p.flash > 0) lights.ring(center, r * (2 - p.flash), flare, p.flash)
        break
      }
      case 'engine': {
        const jump = clamp(c.jump * 0.4)
        for (let j = -1; j <= 1; j += 2) {
          at.set(j * 0.68, 0.46, 0.37).applyMatrix4(mat)
          tip.set(j * 0.68, 0.46, 2.86 + jump * 12).applyMatrix4(mat)
          lights.glow(at, r * (2.17 + jump), jump > 0.2 ? 0x71aaff : beam, 1.3)
          lights.hot(at, r * 1.04, flare, 1.37)
          lights.draw(3, at, tip, r * 0.79, r * 0.23, jump > 0.2 ? 0x8ddaff : beam, 1 + jump)
          at.set(j * 0.68, -0.46, 0.32).applyMatrix4(mat)
          tip.set(j * 0.68, -0.46, 1.47 + jump * 9).applyMatrix4(mat)
          lights.glow(at, r * 1.6, beam, 1)
          lights.draw(3, at, tip, r * 0.54, r * 0.16, beam, 1.31)
        }
        break
      }
      case 'core': {
        at.set(0, 0.87, 0).applyMatrix4(mat)
        lights.glow(at, r * 2.74, 0xff6024, 1.11 + 0.29 * Math.sin(t * 13))
        lights.flare(at, r * 5.4, 0xffbe54, 1.27)
        lights.hot(at, r * 0.81, 0xffefae, 1.4)
        break
      }
      case 'battery':
        if (p.charge > 0) {
          at.set(0, 0.47, -1.41).applyMatrix4(mat)
          lights.glow(at, r * 2.7, beam, 2 * p.charge)
          lights.hot(at, r * 0.96, flare, p.charge)
          lights.ring(at, r * (2 - p.charge * 1.29), flare, p.charge)
        }
        break
      case 'wreck': {
        const k = t * 8.9 + p.id
        at.set(0.17 * Math.cos(k), 0.02, 0).applyMatrix4(mat)
        lights.glow(at, r * 1.34, 0xff4209, 0.44 + 0.16 * Math.sin(k * 2))
        lights.hot(at, r * 0.37, 0xff6f1e, 0.5 + 0.21 * Math.cos(k))
        break
      }
      case 'hangar':
        at.set(0, 0.68, -0.62).applyMatrix4(mat)
        lights.flare(at, r * 2.4, flare, 0.81)
        lights.glow(at, r * 1.77, beam, 0.41)
        break
    }
    if (p.flash > 0) lights.glow(p.p, r * 2, 0xffb163, p.flash)
    if (p.hacked) lights.ring(p.p, r * 1.82, 0x5dffe5, 0.7)
  }
  private warp(c: Capital, group: Group, lights: Lights) {
    const t = c.jump,
      k = clamp(t * 0.33),
      warp = clamp((t - 3.33) / 0.31) ** 3
    group.position.addScaledVector(at.set(-c.s, 0, -c.c), warp * 3370)
    group.scale.set(1 - warp * 0.76, 1 - warp * 0.76, 1 + warp * 4.8)
    for (let i = 0; i < 3; i++) {
      const phase = (t * 0.84 + i / 3) % 1
      at.copy(c.p).addScaledVector(tip.set(c.s, 0, c.c), (phase - 0.5) * 1410)
      lights.ring(at, k * (463 + 366 * phase), 0x52aaff, Math.sin(phase * Math.PI) * 0.49 * k)
      lights.glow(at, k * 797, 0x1359ff, k * 0.47)
    }
    lights.flare(c.p, 2860 * k, 0x80dbff, k * k * 1.75)
    lights.glow(c.p, 1750, 0x266aff, k * k * 0.74)
  }
  dispose() {
    for (const b of this.batches) b.dispose()
    for (const d of this.displays) {
      d.group.removeFromParent()
      d.bubble.material.dispose()
    }
  }
}
