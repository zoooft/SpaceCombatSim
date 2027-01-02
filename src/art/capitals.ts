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
import { FIELD_RESET, type Capital, type Hardpoint, type HullType } from '../game/capital'
import { PULSE_LIMIT } from '../game/encounter'
import { clamp } from '../game/data'
import { hullPlans } from '../game/hullPlans'
import { Batch } from './batches'
import { coils, Rupture } from './destruction'
import { coating } from './library'
import { barrierShader, type PaintShop } from './materials'
import { twinBank, jetOffset } from './hardware'
import { Shipyard, type Part } from './shipyard'
import type { Lights } from './light'

const at = new Vector3(),
  tip = new Vector3(),
  center = new Vector3()
const socket = new Matrix4(),
  mat = new Matrix4()
const temp = new Sphere()
const invert = new Matrix4().makeRotationZ(Math.PI)
const color = new Color()
const sphere = new SphereGeometry(1, 44, 26)
const lowSphere = new SphereGeometry(1, 24, 14)
const kinds: Part[] = [
  'shield',
  'engine',
  'pairedDrive',
  'core',
  'armor',
  'bridge',
  'battery',
  'defense',
  'hangar',
  'wreck',
]
type Racks = Record<Part, Batch>
// Position on the outer rail, lamp radius, and blink phase. Local positions
// mirror onto the second side without allocating per-frame scene objects.
type Beacon = [number, number, number, number, number]
const lamps: Record<HullType, Beacon[]> = {
  dreadnought: [
    [79, 52, -3760, 18, 0],
    [395, 125, -1619, 18, 0.2],
    [768, 143, 145, 17, 0.34],
    [1321, 147, 1340, 24, 0.5],
    [1454, 246, 2809, 28, 0.8],
    [303, 664, 2024, 31, 0.85],
    [953, 128, 3411, 25, 0.92],
  ],
  carrier: [
    [238, 83, -893, 14, 0],
    [327, 147, -707, 9, 0.16],
    [446, 68, -6, 11, 0.45],
    [471, 187, 421, 13, 0.78],
    [316, 128, 673, 13, 0.98],
  ],
  corvette: [
    [103, 45, -304, 6, 0],
    [134, 43, -220, 5, 0.24],
    [45, 149, 74, 7, 0.53],
    [108, 104, 262, 8, 0.8],
  ],
  atlas: [
    [32, 47, -500, 6, 0],
    [92, 176, -340, 9, 0.25],
    [143, 76, -166, 7, 0.4],
    [44, 217, 184, 9, 0.2],
    [139, 115, 441, 11, 0.75],
  ],
  citadel: [
    [268, 131, 1530, 12, 0.37],
    [261, 131, -1530, 12, 0.48],
    [196, 352, -424, 19, 0.66],
    [196, 352, 424, 19, 0.8],
    [1540, 90, 177, 14, 0.91],
  ],
}
interface Display {
  c: Capital
  group: Group
  halves: Mesh<BufferGeometry, ShaderMaterial>[]
  detail: BufferGeometry[]
  coarse: BufferGeometry[]
  far: boolean
  skin: ShaderMaterial
  bubble: Mesh<SphereGeometry, ShaderMaterial>
  pulse?: Mesh<SphereGeometry, ShaderMaterial>
}

/** Long-lived plated hulls. Two identical fleet carriers share one atlas. */
export class Capitals {
  private surfaces = new Map<HullType, Promise<ShaderMaterial>>()
  readonly yard = new Shipyard()
  private twin?: ShaderMaterial
  constructor(readonly paint: PaintShop) {}
  plated(c: Capital) {
    let result = this.surfaces.get(c.kind)
    if (!result) {
      result = coating(this.paint, c.kind, this.yard.hull(c))
      this.surfaces.set(c.kind, result)
    }
    if (c.kind === 'carrier' && c.index === 2) {
      return result.then((first) => {
        if (!this.twin) {
          this.twin = this.paint.make(!!first.defines.DETAIL, true)
          this.twin.uniforms.occlusion.value = first.uniforms.occlusion.value
        }
        return this.twin
      })
    }
    return result
  }
}

export class Formation {
  readonly displays: Display[] = []
  private readonly breakup: Rupture
  private racks: Racks[] = []
  private batches: Batch[] = []
  constructor(
    readonly library: Capitals,
    readonly scene: Scene,
  ) {
    this.breakup = new Rupture(scene, library.paint)
  }
  async init(fleet: Capital[]) {
    const caps = this.library
    for (let i = 0; i < 4; i++) {
      const coarse = i >= 2,
        team = i % 2
      const racks = {} as Racks
      for (const kind of kinds) {
        const geo = caps.yard.part(kind, team ? 1 : 0, coarse)
        racks[kind] = new Batch(
          this.scene,
          geo,
          coarse ? caps.paint.farEquipment : caps.paint.equipment,
          36,
          true,
        )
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
      // Once the station fires up its pulse grid the expanding wave may
      // coexist with a restored shield. These are independent surfaces.
      const pulse = c.station ? new Mesh(sphere, barrierShader()) : undefined
      if (pulse) {
        pulse.visible = false
        pulse.renderOrder = 2
        group.add(pulse)
      }
      this.displays.push({
        c,
        group,
        halves,
        bubble,
        pulse,
        detail,
        coarse,
        far: false,
        skin: caps.paint.hull,
      })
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
    this.breakup.begin()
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
      if (c.jump) this.warp(c, group, lights, lite)
      if (c.sinking) {
        const s = c.sinking
        this.breakup.draw(c, lights, lite)
        const crack = 0.036 * s + 0.186 * clamp((s - 1.98) / 3)
        for (let i = 0; i < 2; i++) {
          const sign = i * 2 - 1
          halves[i].position.set(
            crack * c.bound * 0.58 * sign,
            -s * s * c.bound * (i ? 0.005 : 0.0024),
            sign * crack * c.bound,
          )
          halves[i].rotation.set(-sign * crack * 0.93, sign * crack * 0.79, crack * (i ? 1.69 : -1.42))
          halves[i].scale.setScalar(1 - 0.319 * clamp((s - 3.11) / 3) ** 2)
        }
      }
      // Keep the two thresholds apart to avoid swapping LOD on every frame
      // when crossing the carrier's orbital radius near a wing tip.
      const distance = eye ? c.p.distanceToSquared(eye) : 0
      d.far = !c.sinking && !c.jump && distance > ((d.far ? 8.2 : 9.15) * c.bound) ** 2
      const reduced = lite || d.far
      for (let i = 0; i < halves.length; i++) {
        halves[i].geometry = reduced ? d.coarse[i] : d.detail[i]
        halves[i].material = reduced ? this.library.paint.cruise : d.skin
      }
      if (!reduced && d.skin.uniforms.marks) this.markHull(d)
      bubble.geometry = reduced ? lowSphere : sphere
      group.updateMatrixWorld()
      if (!c.jump && !c.sinking && !d.far) this.runningLights(c, t, lights, lite)
      const flux = bubble.material.uniforms
      if (d.pulse) {
        d.pulse.visible = front && radius < PULSE_LIMIT
        if (d.pulse.visible) {
          d.pulse.geometry = bubble.geometry
          d.pulse.scale.setScalar(radius)
          d.pulse.material.uniforms.time.value = t
          d.pulse.material.uniforms.front.value = clamp((PULSE_LIMIT - radius) * 0.011)
        }
      }
      bubble.visible = c.shield > 0 && !c.sinking && !c.jump
      if (bubble.visible) {
        bubble.scale.copy(c.shieldSize)
        flux.front.value = 0
        flux.time.value = t
        flux.strength.value = (0.75 + (0.25 * c.shield) / c.maxShield) * (lite ? 0.64 : 1)
        flux.pulse.value = c.shieldFlash
        flux.impact.value.copy(c.impact)
      }
      for (const p of c.points) {
        temp.center.copy(p.p)
        temp.radius = p.radius * 2
        if (c.sinking > 3.01 || (!(c.sinking || c.jump) && !frustum.intersectsSphere(temp))) continue
        const scale = lite ? (p.system === 'shield' ? 13 : 8) : 47
        const lod = eye && eye.distanceToSquared(p.p) > (p.radius * scale) ** 2
        this.part(p, d, t, lights, !!lod)
      }
    }
    this.breakup.end()
    for (const b of this.batches) b.end()
  }
  private markHull(d: Display) {
    const uniforms = d.skin.uniforms
    const data = uniforms.damageSites.value as Float32Array
    let offset = 0
    for (const burn of d.c.burns) {
      if (!burn.radius) continue
      burn.at.toArray(data, offset)
      data[offset + 3] = burn.hot > 0.18 ? 1 / (burn.radius * (1.1 + burn.hot)) : -1 / burn.radius
      offset += 4
    }
    for (const p of d.c.points) {
      if (offset === 64) break
      const flash = p.flash >= 0.083
      const scar = p.ratio < 0.79 && (!flash || !p.hp)
      if (!flash && !scar) continue
      data[offset++] = p.local.x
      data[offset++] = p.local.y
      data[offset++] = p.local.z
      data[offset++] = scar
        ? -1 / (p.radius * (2.36 - 1.13 * p.ratio))
        : 1 / (p.radius * (1 + p.flash * 1.64))
    }
    uniforms.marks.value = offset / 4
    uniforms.rupture.value = d.c.sinking
    uniforms.splitAxis.value.set(
      d.c.station || d.c.kind === 'atlas' ? 1 / d.c.bound : 0,
      0,
      d.c.station || d.c.kind === 'atlas' ? 0 : 1 / d.c.bound,
    )
  }
  private part(p: Hardpoint, d: Display, t: number, lights: Lights, low: boolean) {
    const c = p.cap,
      x = p.local
    const type: Part =
      p.hp <= 0
        ? 'wreck'
        : p.system === 'core' && !c.coreOpen
          ? 'armor'
          : twinBank(p)
            ? 'pairedDrive'
            : p.system
    const r = p.radius
    const friendly = !p.team || p.hacked > 0
    const beam = friendly ? 0x00cdff : 0xff311c
    const flare = friendly ? 0x59fcff : 0xff7133
    const rear = hullPlans[c.kind] ? x.z > 0 : x.x > 0 || (x.x === 0 && x.z > 0)
    const half = d.halves[rear ? 1 : 0]
    let yaw = p.bearing
    if (type === 'hangar')
      yaw = c.station ? Math.PI : c.kind === 'corvette' || c.kind === 'dreadnought' ? Math.PI / 2 : 0
    if (type === 'wreck' && p.system === 'engine') socket.makeRotationX(Math.PI * 0.5)
    else socket.makeRotationY(yaw)
    if (p.ventral) socket.multiply(invert)
    socket.scale(at.setScalar(r)).setPosition(x)
    mat.multiplyMatrices(half.matrixWorld, socket)
    const pitch = clamp(p.elevation * (p.ventral ? -1 : 1), -0.27, 1.53)
    // The barrel slides back in its cradle along the current bore, then
    // returns to battery over 225 ms. The socket shader decodes both
    // incoming hits and recoil independently, even on a hijacked gun.
    const recoil = Math.round(p.muzzleFlash * 127)
    color.setRGB((p.hacked ? -1 : 1) * (1 + p.flash + 2 * recoil), type === 'wreck' ? 1 : p.ratio, pitch)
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
        const recovering = c.recharge > 0
        const gain = recovering ? 0.23 + 0.46 * (1 - c.recharge / FIELD_RESET) : 1
        const energy = recovering ? 0xffab35 : beam
        lights.glow(center, r * 2.22, energy, gain * (0.78 + 0.16 * Math.sin(t * 6.5 + p.id)))
        lights.flare(center, r * 3.06, flare, gain * 0.74)
        if (recovering) {
          const fill = 1 - (c.recharge % 1)
          lights.ring(center, r * (1.43 - fill * 0.87), energy, (0.36 + gain) * fill)
        }
        if (!low)
          for (let j = 0; j < 3; j++) {
            const a = j * 2.09439 + t * 2
            at.set(0.49 * Math.cos(a), 0.517 + 0.17 * Math.sin(3 * a + t), 0.49 * Math.sin(a)).applyMatrix4(
              mat,
            )
            lights.hot(at, r * 0.168, flare, 0.78 * gain)
            if (p.flash > 0.22) lights.ray(at, center, 1.6, flare, p.flash)
          }
        if (c.shieldFlash > 0.02 && p.flash > 0) lights.ring(center, r * (2 - p.flash), flare, p.flash)
        break
      }
      case 'pairedDrive':
      case 'engine': {
        const jump = clamp(c.jump * 0.4)
        const wear = clamp(1.56 - 2.29 * p.ratio)
        const throttle = 1 - wear * (0.33 + 0.21 * Math.sin(t * 17.6 + p.id) + 0.11 * Math.cos(t * 31.1))
        for (let j = -1; j <= 1; j += 2) {
          if (type === 'pairedDrive') {
            at.set(0, j * jetOffset, 0.257).applyMatrix4(mat)
            tip.set(0, j * jetOffset, 0.44 + 1.72 * throttle).applyMatrix4(mat)
            lights.glow(at, r * 1.74, beam, 1.22 * throttle)
            lights.hot(at, r * 0.89, flare, 1.21 * throttle)
            lights.draw(3, at, tip, r * 0.67, r * 0.14, beam, throttle)
            continue
          }
          at.set(j * 0.65, 0.52, 0.37).applyMatrix4(mat)
          tip.set(j * 0.65, 0.52, 0.44 + 2.42 * throttle + jump * 12).applyMatrix4(mat)
          lights.glow(at, r * (2.17 + jump), jump > 0.2 ? 0x71aaff : beam, 1.3 * throttle)
          lights.hot(at, r * 1.04, flare, 1.37 * throttle)
          lights.draw(3, at, tip, r * 0.79, r * 0.23, jump > 0.2 ? 0x8ddaff : beam, throttle + jump)
          at.set(j * 0.65, -0.46, 0.32).applyMatrix4(mat)
          tip.set(j * 0.65, -0.46, 0.4 + 1.07 * throttle + jump * 9).applyMatrix4(mat)
          lights.glow(at, r * 1.6, beam, throttle)
          lights.draw(3, at, tip, r * 0.54, r * 0.16, beam, 1.31 * throttle)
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
      case 'defense':
        if (p.charge > 0) {
          const danger = p.trackingPilot > 0
          at.set(0, 0.23 + 1.29 * Math.sin(pitch), -0.28 - 1.29 * Math.cos(pitch)).applyMatrix4(mat)
          tip.set(0, 0.23 + 8.4 * Math.sin(pitch), -0.28 - 8.4 * Math.cos(pitch)).applyMatrix4(mat)
          lights.glow(at, r * 1.66, beam, p.charge * 1.51)
          lights.ring(at, r * (1.7 - 1.02 * p.charge), flare, p.charge)
          if (danger) {
            lights.ray(at, tip, r * 0.048, 0xff5531, p.charge * 0.86)
            lights.flare(at, r * 3.52, 0xffb666, p.charge)
          }
        }
        break
      case 'battery':
        if (p.charge > 0) {
          const rise = Math.sin(pitch),
            run = Math.cos(pitch)
          const coil = 1.69 + 0.24 * p.charge
          at.set(0, 0.23 + coil * rise, -0.28 - coil * run).applyMatrix4(mat)
          lights.glow(at, r * 2.24, beam, 1.32 * p.charge)
          lights.hot(at, r * 0.59, flare, p.charge)
          lights.ring(at, r * (2 - p.charge * 1.29), flare, p.charge)
          if (!low)
            for (let j = -1; j <= 1; j += 2) {
              tip.set(j * 0.4, 0.23 + 1.35 * rise, -0.28 - 1.35 * run).applyMatrix4(mat)
              lights.hot(tip, r * 0.28, flare, p.charge * 0.94)
              lights.ray(tip, at, r * 0.078, flare, p.charge * (0.85 + 0.15 * Math.sin(t * 32 + j)))
            }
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
    if (p.alive && p.ratio < 0.78) {
      const damage = (0.78 - p.ratio) / 0.78
      const k = t * (2.9 + damage * 4.2) + p.id * 17
      const hot = (0.6 + Math.cos(k) * 0.25 + Math.sin(k * 3.54) * 0.21) * damage
      const drive = p.system === 'engine'
      at.set(-0.57, drive ? 0.23 : 0.48, drive ? 0.55 : 0.01).applyMatrix4(mat)
      lights.glow(at, r * (0.96 + hot), 0xff440b, hot * 1.4)
      lights.hot(at, r * (0.21 + hot * 0.24), 0xffb64e, hot * 1.03)
      if (!low && damage > 0.33) {
        tip.set(0.37, drive ? 0.42 : 0.65, drive ? 0.53 : -0.39).applyMatrix4(mat)
        lights.glow(tip, 1.1 * r, 0xff6b1b, damage * 0.66)
        if (Math.cos(k * 2.31) > 0.68) {
          center.lerpVectors(at, tip, 0.55)
          center.y += r * Math.sin(k * 3.13) * 0.42 * (p.ventral ? -1 : 1)
          lights.ray(at, center, r * 0.053, 0x80ddff, damage)
          lights.ray(center, tip, r * 0.052, 0x9ddcff, damage)
        }
      }
    }
    if (p.flash > 0) lights.glow(p.p, r * 2, 0xffb163, p.flash)
    if (p.muzzleFlash > 0 && p.alive) {
      const k = p.muzzleFlash,
        rim = p.system === 'battery' ? 1.25 : 0.8,
        span = low ? 0.41 : p.system === 'battery' ? 0.4 : 0.45,
        length = 1.36 - recoil * 0.0014,
        rise = Math.sin(pitch),
        run = Math.cos(pitch)
      for (let j = -1; j <= 1; j += 2) {
        at.set(j * span, 0.23 + length * rise, -0.28 - length * run).applyMatrix4(mat)
        tip.set(j * span, 0.23 + 2.41 * rise, -0.28 - 2.41 * run).applyMatrix4(mat)
        lights.hot(at, r * rim, flare, k * 1.6)
        lights.glow(at, r * 2.31 * rim, beam, k * 0.85)
        lights.draw(3, at, tip, r * 0.39, r * 0.12, flare, k)
      }
    }
    if (p.seals > 0 && p.vulnerable && !low) this.seal(p, t, lights)
    if (p.breachFlash > 0) {
      lights.ring(p.p, r * (3.15 - p.breachFlash * 1.37), 0x6ffcfe, p.breachFlash * 0.76)
      lights.flare(p.p, r * 4.6, 0x7eeaff, p.breachFlash * 0.77)
    }
    if (p.hacked) lights.ring(p.p, r * 1.82, 0x5dffe5, 0.7)
  }
  private seal(p: Hardpoint, t: number, l: Lights) {
    const hot = p.sealed
    for (let j = 0; j < p.seals; j++) {
      const sign = j % 2 ? -1 : 1
      const h = 0.335 + j * 0.194
      const start = sign * t * 1.31 + 0.8 * j
      const radius = 1.204 - 0.087 * j
      for (let i = 0; i <= 18; i++) {
        const a = start + i * 0.349066
        tip
          .set(Math.cos(a) * radius, h + 0.107 * Math.sin(2 * a + start), Math.sin(a) * radius)
          .applyMatrix4(mat)
        if (i && i % 6 !== 0) {
          l.ray(at, tip, p.radius * (hot ? 0.066 : 0.041), hot ? 0xffce62 : 0xff677a, hot ? 1.34 : 0.85)
          if (i % 6 === 1) l.hot(tip, p.radius * 0.159, 0xffb768, 0.78)
        }
        at.copy(tip)
      }
    }
  }
  private runningLights(c: Capital, t: number, l: Lights, lite: boolean) {
    const lights = lamps[c.kind]
    for (let i = 0; i < lights.length; i++) {
      const b = lights[i]
      const phase = (t * 0.52 + 1 - b[4]) % 1
      const power =
        0.16 +
        0.84 * Math.max(0, 1 - Math.pow((phase - 0.1) * 13, 2)) +
        0.47 * Math.max(0, 1 - Math.pow((phase - 0.19) * 26, 2))
      if (lite && power < 0.43) continue
      const color = c.team ? 0xff5639 : 0x3cf4ff
      for (let s = -1; s <= 1; s += 2) {
        c.toWorld(at.set(s * b[0], b[1], b[2]), at)
        l.hot(at, b[3], color, power)
        l.glow(at, b[3] * 3.37, color, power * 0.72)
      }
    }
    if (c.kind === 'carrier' && c.live('hangar')) {
      // A synchronized wavefront races out along both launches.
      for (let i = 0; i < (lite ? 2 : 5); i++) {
        const u = (t * 0.58 + 0.037 * i) % 1
        const z = -135 - u * 745
        const y = z < -744 ? 151 - (Math.abs(z) - 744) * 0.199 : 155
        for (let s = -1; s <= 1; s += 2) {
          c.toWorld(at.set(s * 229, y, z), at)
          c.toWorld(tip.set(s * 229, y, z - 33), tip)
          l.ray(at, tip, 9, 0xff6045, (1 - i * 0.17) * 0.86)
          if (i === 0) l.glow(at, 82, 0xff4034, 0.77)
        }
      }
    }
  }
  private warp(c: Capital, group: Group, lights: Lights, lite: boolean) {
    const t = c.jump,
      warp = clamp((t - 3.33) / 0.31) ** 3
    group.position.addScaledVector(at.set(-c.s, 0, -c.c), warp * c.bound * 4.47)
    group.scale.set(1 - warp * 0.76, 1 - warp * 0.76, 1 + warp * 4.8)
    coils(c, lights, lite)
  }
  dispose() {
    this.breakup.dispose()
    for (const b of this.batches) b.dispose()
    for (const d of this.displays) {
      d.group.removeFromParent()
      d.bubble.material.dispose()
      d.pulse?.material.dispose()
    }
  }
}
